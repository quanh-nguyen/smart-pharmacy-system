const { authenticate, authorize } = require('../../../src/identity');
const { pool } = require('../config/db');
const { ApiError } = require('../utils/helpers');

async function inventoryAccess(req, res, next) {
  if (req.user.role === 'admin') return next();
  const [rows] = await pool.execute(
    "SELECT id FROM pharmacies WHERE id=? AND owner_id=? AND verification_status='approved' AND is_active=1",
    [req.params.pharmacyId, req.user.id]);
  if (!rows.length) throw new ApiError(403, 'Không có quyền cập nhật kho.');
  next();
}
module.exports = {
  requireAdmin: [authenticate, authorize('admin')],
  requireOwner: [authenticate, authorize('pharmacy')],
  requireInventory: [authenticate, authorize('admin', 'pharmacy'), inventoryAccess],
};
