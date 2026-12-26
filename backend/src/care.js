const router = require('express').Router();
const { z } = require('zod');
const { randomUUID } = require('node:crypto');
const { authenticate, authorize } = require('./identity');
const { pool } = require('../catalog/src/config/db');
const ApiError = require('../auth/src/utils/ApiError');

router.use(authenticate);
const customer = authorize('customer');
const owner = authorize('pharmacy');
const admin = authorize('admin');
const participants = authorize('customer', 'pharmacy');
const text = max => z.string().trim().max(max).default('');
function parse(schema, body) {
  const result = schema.safeParse(body);
  if (!result.success) throw new ApiError(400, 'Thông tin không hợp lệ.');
  return result.data;
}

router.get('/profile', customer, async (req, res) => {
  const [[row]] = await pool.execute('SELECT profile FROM customer_profiles WHERE customer_id=?', [req.user.id]);
  res.json({ data: row?.profile || {} });
});
router.put('/profile', customer, async (req, res) => {
  const profile = parse(z.object({
    name: z.string().trim().min(1).max(80), phone: text(30), address: text(500),
    history: text(4000), allergies: text(4000),
  }), req.body);
  const json = JSON.stringify(profile);
  await pool.execute('INSERT INTO customer_profiles VALUES (?, ?) ON DUPLICATE KEY UPDATE profile=?',
    [req.user.id, json, json]);
  res.json({ data: profile });
});

router.post('/feedback', participants, async (req, res) => {
  const body = parse(z.string().trim().min(1).max(5000), req.body?.body);
  const [result] = await pool.execute('INSERT INTO feedback(author_id,body) VALUES (?,?)', [req.user.id, body]);
  res.status(201).json({ id: result.insertId });
});
router.get('/feedback', admin, async (req, res) => {
  const [data] = await pool.query(`SELECT f.id, u.email, u.role, f.body, f.created_at, f.resolved
    FROM feedback f JOIN users u ON u.id=f.author_id ORDER BY f.resolved, f.id DESC`);
  res.json({ data });
});
router.patch('/feedback/:id', admin, async (req, res) => {
  const resolved = parse(z.boolean(), req.body?.resolved);
  const [result] = await pool.execute('UPDATE feedback SET resolved=? WHERE id=?',
    [resolved, parse(z.coerce.number().int().positive(), req.params.id)]);
  if (!result.affectedRows) throw new ApiError(404, 'Không tìm thấy phản ánh.');
  res.sendStatus(204);
});

const draftSchema = z.object({
  customerEmail: z.string().trim().email().toLowerCase(), customer: text(150),
  pickupAddress: text(255),
  fulfillment: z.enum(['pickup','delivery']), address: text(500),
  invoiceDetails: z.object({ sellerTaxId: text(50), buyerTaxId: text(50), buyerAddress: text(500) }),
  items: z.array(z.object({
    product: z.string().trim().min(1).max(200), quantity: z.number().int().positive(),
    unitPrice: z.number().int().nonnegative(), vatRate: z.number().min(0).max(100),
  })).min(1).max(100),
});
router.post('/orders', owner, async (req, res) => {
  const draft = parse(draftSchema, req.body);
  const [[store]] = await pool.execute(
    'SELECT id,name,address,is_active,verification_status FROM pharmacies WHERE owner_id=?', [req.user.id]);
  if (store && (!store.is_active || store.verification_status === 'rejected'))
    throw new ApiError(403, 'Hồ sơ đã bị từ chối hoặc ngừng hoạt động.');
  const pharmacy = store
    ? { id: store.id, name: store.name, address: store.address }
    : { id: null, name: 'Chủ nhà thuốc', address: draft.pickupAddress };
  if (store?.verification_status !== 'approved') pharmacy.name += ' (chưa xác minh)';
  delete draft.pickupAddress;
  const [[recipient]] = await pool.execute("SELECT id FROM users WHERE email=? AND role='CUSTOMER'", [draft.customerEmail]);
  if (!recipient) throw new ApiError(404, 'Không tìm thấy khách hàng.');
  if (draft.fulfillment === 'pickup') draft.address = pharmacy.address;
  if (!draft.address) throw new ApiError(400, 'Thiếu địa chỉ.');
  let subtotal = 0, vat = 0;
  for (const item of draft.items) {
    const amount = item.quantity * item.unitPrice;
    item.vat = Math.round(amount * item.vatRate / 100);
    subtotal += amount;
    vat += item.vat;
  }
  const total = subtotal + vat;
  if (!Number.isSafeInteger(total)) throw new ApiError(400, 'Tổng tiền không hợp lệ.');
  const id = 'DH-' + randomUUID();
  const snapshot = { ...draft, pharmacy, subtotal, vat, total };
  await pool.execute('INSERT INTO manual_orders(id,customer_id,pharmacy_id,seller_id,snapshot) VALUES (?,?,?,?,?)',
    [id, recipient.id, pharmacy.id, req.user.id, JSON.stringify(snapshot)]);
  res.status(201).json({ id, order: { ...snapshot, id, state: 'awaiting_customer', createdAt: new Date().toISOString() } });
});

const join = 'manual_orders o LEFT JOIN pharmacies p ON p.id=o.pharmacy_id OR (o.pharmacy_id IS NULL AND p.owner_id=o.seller_id)';
const scope = role => role === 'customer' ? 'o.customer_id=?' : 'COALESCE(o.seller_id,p.owner_id)=?';
router.get('/orders', participants, async (req, res) => {
  const [rows] = await pool.execute(`SELECT o.id,o.snapshot,o.state,o.created_at AS createdAt,
    o.customer_confirmed_at AS customerConfirmedAt,o.issued_at AS confirmedAt
    FROM ${join} WHERE ${scope(req.user.role)} ORDER BY o.created_at DESC`, [req.user.id]);
  res.json({ data: rows.map(({ snapshot, ...row }) => ({ ...snapshot, ...row })) });
});

// Compare and update in one statement so concurrent confirmations cannot reissue an invoice.
router.post('/orders/:id/confirm', participants, async (req, res) => {
  const [from, to, column] = req.user.role === 'customer'
    ? ['awaiting_customer','customer_confirmed','customer_confirmed_at']
    : ['customer_confirmed','issued','issued_at'];
  const [result] = await pool.execute(`UPDATE ${join} SET o.state=?, o.${column}=NOW(3)
    WHERE o.id=? AND o.state=? AND ${scope(req.user.role)} AND
    ((o.pharmacy_id IS NULL AND p.id IS NULL) OR
     (p.is_active=1 AND p.verification_status IN ('pending','approved') AND
      (o.seller_id IS NULL OR p.owner_id=o.seller_id)))`,
    [to, req.params.id, from, req.user.id]);
  if (!result.affectedRows) throw new ApiError(409, 'Không thể xác nhận đơn này.');
  res.sendStatus(204);
});
module.exports = router;
