const express = require('express');
const ApiError = require('../auth/src/utils/ApiError');
const { authenticate, authorize } = require('./identity');
const { pool } = require('../catalog/src/config/db');

const router = express.Router();
const approvedPharmacy = "p.is_active = 1 AND p.verification_status = 'approved' AND p.owner_id IS NOT NULL";
const scope = user => user.role === 'customer' ? 't.customer_id = ?' : 'p.owner_id = ?';
const threadJoin = 'message_threads t JOIN pharmacies p ON p.id = t.pharmacy_id';

function positiveId(value) {
  if (!/^[1-9]\d{0,9}$/.test(String(value)) || Number(value) > 2147483647) {
    throw new ApiError(400, 'Mã hội thoại hoặc nhà thuốc không hợp lệ.');
  }
  return Number(value);
}

router.use(authenticate, authorize('customer', 'pharmacy'), express.json({ limit: '3mb' }));
router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

router.get('/pharmacies', authorize('customer'), async (req, res) => {
  const query = String(req.query.q || '').trim().slice(0, 120);
  const [data] = await pool.execute(
    `SELECT p.id, p.name, p.address FROM pharmacies p
     WHERE ${approvedPharmacy} AND (LOCATE(?, p.name) OR LOCATE(?, p.address))
     ORDER BY p.name, p.id LIMIT 25`,
    [query, query],
  );
  res.json({ data });
});

router.post('/threads', authorize('customer'), async (req, res) => {
  const pharmacyId = positiveId(req.body?.pharmacyId);
  const [result] = await pool.execute(
    `INSERT INTO message_threads (customer_id, pharmacy_id)
     SELECT ?, p.id FROM pharmacies p WHERE p.id = ? AND ${approvedPharmacy}
     ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(message_threads.id)`,
    [req.user.id, pharmacyId],
  );
  if (!result.insertId) throw new ApiError(404, 'Nhà thuốc này chưa thể nhận tin nhắn.');
  res.json({ data: { id: result.insertId } });
});

router.get('/threads', async (req, res) => {
  const [data] = await pool.execute(
    `SELECT t.id, p.id AS pharmacyId, p.name AS pharmacyName, p.address AS pharmacyAddress,
        CONCAT('Khách hàng #', UPPER(CONVERT(RIGHT(t.customer_id, 6) USING utf8mb4)) COLLATE utf8mb4_general_ci) AS customerName,
        NULLIF(m.body, '') AS latestMessage, m.created_at AS latestAt
     FROM ${threadJoin} LEFT JOIN thread_messages m ON m.id = (
       SELECT id FROM thread_messages WHERE thread_id = t.id ORDER BY id DESC LIMIT 1
     )
     WHERE ${scope(req.user)} AND ${approvedPharmacy} ORDER BY COALESCE(m.created_at, t.created_at) DESC, t.id DESC
     LIMIT 100`,
    [req.user.id],
  );
  res.json({ data });
});

router.get('/threads/:id/health', authorize('pharmacy'), async (req, res) => {
  const [[row]] = await pool.execute(
    `SELECT c.profile FROM ${threadJoin} LEFT JOIN customer_profiles c ON c.customer_id=t.customer_id
     WHERE t.id=? AND p.owner_id=? AND ${approvedPharmacy}
     AND EXISTS (SELECT 1 FROM thread_messages m WHERE m.thread_id=t.id AND m.sender_role='customer')`,
    [positiveId(req.params.id), req.user.id]);
  if (!row) throw new ApiError(404, 'Không tìm thấy thông tin khách hàng.');
  const { history, allergies } = row.profile || {};
  res.json({ data: { history, allergies } });
});

router.get('/threads/:id/messages', async (req, res) => {
  const id = positiveId(req.params.id);
  const before = req.query.before === undefined ? null : positiveId(req.query.before);
  const [rows] = await pool.execute(
    `SELECT t.id AS threadId, m.id, m.sender_role AS sender, m.body, m.created_at AS sentAt,
       EXISTS(SELECT 1 FROM message_images i WHERE i.message_id=m.id) AS hasImage
     FROM ${threadJoin}
     LEFT JOIN thread_messages m ON m.thread_id = t.id AND (? IS NULL OR m.id < ?)
     WHERE t.id = ? AND ${scope(req.user)} AND ${approvedPharmacy}
     ORDER BY m.id DESC LIMIT 51`,
    [before, before, id, req.user.id],
  );
  if (!rows.length) throw new ApiError(404, 'Không tìm thấy hội thoại.');
  const data = rows.slice(0, 50).filter(row => row.id !== null).reverse();
  res.json({ data, more: rows.length > 50 });
});

router.get('/images/:id', async (req, res) => {
  const [[row]] = await pool.execute(
    `SELECT i.image, i.mime FROM ${threadJoin}
     JOIN thread_messages m ON m.thread_id=t.id JOIN message_images i ON i.message_id=m.id
     WHERE i.message_id=? AND ${scope(req.user)} AND ${approvedPharmacy}`,
    [positiveId(req.params.id), req.user.id]);
  if (!row) throw new ApiError(404, 'Không tìm thấy ảnh.');
  res.json({ data: 'data:' + row.mime + ';base64,' + row.image.toString('base64') });
});

function parseImage(value) {
  if (!value) return null;
  const match = typeof value === 'string' && /^data:image\/(png|jpeg|gif|webp);base64,([a-zA-Z0-9+/]+=*)$/.exec(value);
  if (!match) throw new ApiError(400, 'Định dạng ảnh không hợp lệ.');
  const bytes = Buffer.from(match[2], 'base64');
  const signatures = { png: '89504e470d0a1a0a', jpeg: 'ffd8ff', gif: '47494638', webp: '52494646' };
  if (bytes.length > 2 * 1024 * 1024 || !bytes.subarray(0, 8).toString('hex').startsWith(signatures[match[1]]) ||
      (match[1] === 'webp' && bytes.toString('ascii', 8, 12) !== 'WEBP')) {
    throw new ApiError(400, 'Ảnh không hợp lệ hoặc lớn hơn 2 MB.');
  }
  return { bytes, mime: 'image/' + match[1] };
}

router.post('/threads/:id/messages', async (req, res) => {
  const id = positiveId(req.params.id);
  const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
  const image = parseImage(req.body?.image);
  if ((!body && !image) || body.length > 1000) throw new ApiError(400, 'Cần ảnh hoặc tin nhắn tối đa 1.000 ký tự.');
  const db = await pool.getConnection();
  try {
    await db.beginTransaction();
    const [result] = await db.execute(
      `INSERT INTO thread_messages (thread_id, sender_role, body)
       SELECT t.id, ?, ? FROM ${threadJoin} WHERE t.id = ? AND ${scope(req.user)} AND ${approvedPharmacy}`,
      [req.user.role, body, id, req.user.id]);
    if (!result.affectedRows) throw new ApiError(404, 'Không tìm thấy hội thoại.');
    if (image) await db.execute('INSERT INTO message_images(message_id,image,mime) VALUES (?,?,?)',
      [result.insertId, image.bytes, image.mime]);
    await db.commit();
    res.status(201).json({ data: { id: result.insertId } });
  } catch (error) {
    await db.rollback();
    throw error;
  } finally { db.release(); }
});

module.exports = router;
