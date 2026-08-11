import { Router } from 'express';
import { chargeFare } from '../controllers/trip.controller.js';
import { requireAuth, requireDriver } from '../middleware/auth.middleware.js';

const router = Router();

// POST /api/trips/charge
router.post('/charge', requireAuth, requireDriver, chargeFare);

export default router;
