import { Router } from 'express';
import { 
  createPayment, 
  paymentConfirmed, 
  paymentDeclined, 
  getBalance, 
  generateQR,
  getTransactions,
  getMockAzulPage,
  processMockAzul
} from '../controllers/wallet.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';

const router = Router();

// POST /api/wallet/create-payment
router.post('/create-payment', requireAuth, createPayment);

// GET /api/wallet/payment-confirmed (Redirection from Azul Page)
router.get('/payment-confirmed', paymentConfirmed);

// GET /api/wallet/payment-declined (Redirection from Azul Page)
router.get('/payment-declined', paymentDeclined);

// GET /api/wallet/balance?passengerId=psg_123456789
router.get('/balance', requireAuth, getBalance);

// GET /api/wallet/generate-qr?passengerId=psg_123456789
router.get('/generate-qr', requireAuth, generateQR);

// GET /api/wallet/transactions?passengerId=psg_123456789&type=deposit
router.get('/transactions', requireAuth, getTransactions);

// MVP payment simulation. It is inert unless PAYMENT_SIMULATION_ENABLED=true.
router.get('/mock-azul-page', getMockAzulPage);
router.post('/mock-azul-process', processMockAzul);

export default router;
