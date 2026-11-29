const express = require('express');
const { authenticate, authorize } = require('./identity');
const User = require('../auth/src/models/User');
const ApiError = require('../auth/src/utils/ApiError');
const { lookupNationalPrescription } = require('./national-prescriptions');
const { pool } = require('../catalog/src/config/db');

const router = express.Router();
router.get('/v1/me', authenticate, async (req, res) => {
  const user = await User.findById(req.user.id);
  res.json({ success: true, data: { user: user.toPublicJSON() } });
});

router.get('/owner/workspace', authenticate, authorize('pharmacy'), async (req, res) => {
  const [stores] = await pool.query('SELECT id FROM pharmacies WHERE owner_id = ? AND is_active = 1', [req.user.id]);
  const pharmacy = stores.length
    ? await require('../catalog/src/modules/pharmacies/pharmacies.service').getById(stores[0].id)
    : null;
  res.json({ pharmacy });
});

router.post('/owner/national-prescriptions/lookup', authenticate, authorize('pharmacy'), async (req, res) => {
  const [stores] = await pool.execute(
    "SELECT id FROM pharmacies WHERE owner_id = ? AND is_active = 1 AND verification_status = 'approved' LIMIT 1",
    [req.user.id],
  );
  if (!stores.length) throw new ApiError(403, 'Chỉ nhà thuốc đã được duyệt mới có thể tra cứu đơn.');
  const data = await lookupNationalPrescription(req.body?.code);
  if (!data) {
    return res.status(503).json({ success: false, message: 'Máy chủ chưa được cấu hình quyền tra cứu Đơn thuốc Quốc gia.' });
  }
  res.json({ success: true, data });
});

router.get('/admin/accounts', authenticate, authorize('admin'), async (req, res) => {
  const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
  const limit = 50;
  const [[{ total }]] = await pool.query('SELECT COUNT(*) AS total FROM users');
  const [data] = await pool.query(`SELECT u.id, v.name, u.email, u.role,
    JSON_EXTRACT(u.payload, '$.isActive') AS is_active,
    JSON_UNQUOTE(JSON_EXTRACT(u.payload, '$.createdAt')) AS created_at
    FROM users u JOIN business_user_profiles v ON v.id = u.id ORDER BY u.id LIMIT ? OFFSET ?`, [limit, (page - 1) * limit]);
  res.json({ success: true, data, pagination: { page, limit, total, total_pages: Math.ceil(total / limit) } });
});
module.exports = router;
