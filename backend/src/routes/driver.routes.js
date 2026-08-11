import { Router } from 'express';
import { updateDriverLocation, getActiveDrivers } from '../controllers/driver.controller.js';
import { requireAuth, requireDriver } from '../middleware/auth.middleware.js';

const router = Router();

// POST /api/drivers/location
router.post('/location', requireAuth, requireDriver, updateDriverLocation);

// GET /api/drivers/locations?routeId=san_pedro_ruta_a
router.get('/locations', requireAuth, getActiveDrivers);

export default router;
