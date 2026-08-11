import { Router } from 'express';
import { registerDriver } from '../controllers/auth.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';

const router = Router();

// POST /api/auth/register-driver
router.post('/register-driver', requireAuth, registerDriver);

export default router;
