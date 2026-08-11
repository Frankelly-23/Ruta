import { Router } from 'express';
import { getRouteCoordinates } from '../controllers/route.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';

const router = Router();

// GET /api/routes/coordinates?routeId=san_pedro_ruta_a
router.get('/coordinates', requireAuth, getRouteCoordinates);

export default router;
