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

router.use(authenticate, authorize('customer', 'pharmacy'));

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
    `SELECT t.id, p.name AS pharmacyName, p.address AS pharmacyAddress,
        CONCAT('Khách hàng #', UPPER(CONVERT(RIGHT(t.customer_id, 6) USING utf8mb4)) COLLATE utf8mb4_general_ci) AS customerName,
        m.body AS latestMessage, m.created_at AS latestAt
     FROM ${threadJoin} LEFT JOIN thread_messages m ON m.id = (
       SELECT id FROM thread_messages WHERE thread_id = t.id ORDER BY id DESC LIMIT 1
     )
     WHERE ${scope(req.user)} AND ${approvedPharmacy} ORDER BY COALESCE(m.created_at, t.created_at) DESC, t.id DESC
     LIMIT 100`,
    [req.user.id],
  );
  res.json({ data });
});

router.get('/threads/:id/messages', async (req, res) => {
  const id = positiveId(req.params.id);
  const before = req.query.before === undefined ? null : positiveId(req.query.before);
  const [rows] = await pool.execute(
    `SELECT t.id AS threadId, m.id, m.sender_role AS sender, m.body, m.created_at AS sentAt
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

router.post('/threads/:id/messages', async (req, res) => {
  const id = positiveId(req.params.id);
  const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
  if (!body || body.length > 1000) throw new ApiError(400, 'Tin nhắn phải có từ 1 đến 1.000 ký tự.');
  const [result] = await pool.execute(
    `INSERT INTO thread_messages (thread_id, sender_role, body)
     SELECT t.id, ?, ? FROM ${threadJoin} WHERE t.id = ? AND ${scope(req.user)} AND ${approvedPharmacy}`,
    [req.user.role, body, id, req.user.id],
  );
  if (!result.affectedRows) throw new ApiError(404, 'Không tìm thấy hội thoại.');
  res.status(201).json({ data: { id: result.insertId } });
});

module.exports = router;
