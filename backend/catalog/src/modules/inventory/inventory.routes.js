const router = require('express').Router();
const c = require('./inventory.controller');
const { asyncHandler } = require('../../utils/helpers');
const { requireInventory } = require('../../middlewares/auth');

// Mount tai /api
router.get('/pharmacies/:pharmacyId/inventory', asyncHandler(c.listByPharmacy));
router.put('/pharmacies/:pharmacyId/inventory/:medicineId', requireInventory, asyncHandler(c.upsert));
router.delete('/pharmacies/:pharmacyId/inventory/:medicineId', requireInventory, asyncHandler(c.remove));
router.get('/medicines/:medicineId/availability', asyncHandler(c.availability));

module.exports = router;
