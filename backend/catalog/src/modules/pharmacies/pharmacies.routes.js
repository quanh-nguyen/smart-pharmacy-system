const router = require('express').Router();
const c = require('./pharmacies.controller');
const { asyncHandler } = require('../../utils/helpers');
const { requireAdmin, requireOwner } = require('../../middlewares/auth');

// Cong khai
router.get('/', asyncHandler(c.list));
router.get('/nearby', asyncHandler(c.nearby)); // phai dat truoc '/:id'
router.get('/:id', asyncHandler(c.getById));

router.post('/', requireOwner, asyncHandler(c.create));

// Khi co Auth + phan quyen thi doi thanh "admin hoac chu nha thuoc do".
router.put('/:id', requireAdmin, asyncHandler(c.update));
router.delete('/:id', requireAdmin, asyncHandler(c.remove));

module.exports = router;
