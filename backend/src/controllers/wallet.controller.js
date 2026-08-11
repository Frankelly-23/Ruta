import crypto from 'crypto';
import { db } from '../services/firebase.service.js';
import {
  buildAzulPaymentUrl,
  isPaymentSimulationEnabled,
  signMockAzulResponse,
  verifyAzulResponse
} from '../services/azul.service.js';
import { generateQRToken, verifyQRToken } from '../services/qr.service.js';

const validAmount = (amount) => (
  typeof amount === 'number' && Number.isFinite(amount) && amount > 0 &&
  amount <= 50000 && Math.round(amount * 100) === amount * 100
);

const secureEqual = (left, right) => {
  if (typeof left !== 'string' || typeof right !== 'string') return false;
  const first = Buffer.from(left, 'utf8');
  const second = Buffer.from(right, 'utf8');
  return first.length === second.length && crypto.timingSafeEqual(first, second);
};

/** Creates an authenticated passenger's pending Azul top-up session. */
export const createPayment = async (req, res, next) => {
  try {
    const { amount } = req.body;
    if (!validAmount(amount)) {
      return res.status(400).json({ success: false, error: 'El monto debe ser válido y no superar RD$ 50,000.' });
    }

    const passengerId = req.user.uid;
    const orderNumber = `ORD_${crypto.randomUUID()}`;
    const createdAt = new Date().toISOString();
    const simulationToken = isPaymentSimulationEnabled()
      ? crypto.randomBytes(32).toString('hex')
      : null;
    await db.collection('pending_payments').doc(orderNumber).set({
      passengerId,
      amount,
      status: 'pending',
      createdAt,
      ...(simulationToken ? { simulationToken } : {})
    });

    return res.status(201).json({
      success: true,
      azulPaymentUrl: buildAzulPaymentUrl({ passengerId, amount, orderNumber, simulationToken }),
      orderNumber
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Handles Azul's signed callback. Values that determine the credit are checked
 * against the server-created pending payment and committed atomically.
 */
export const paymentConfirmed = async (req, res) => {
  try {
    const verification = verifyAzulResponse(req.query);
    if (!verification.valid) {
      return res.redirect('carrito://payment-failed?reason=invalid_signature');
    }

    const { orderNumber, amount, authorizationCode, passengerId } = verification;
    const pendingRef = db.collection('pending_payments').doc(orderNumber);
    const walletRef = db.collection('wallets').doc(passengerId);
    const depositRef = db.collection('transactions').doc();
    let creditedAmount = 0;

    await db.runTransaction(async (transaction) => {
      const pendingSnap = await transaction.get(pendingRef);
      if (!pendingSnap.exists) {
        const error = new Error('Pago pendiente no encontrado');
        error.status = 404;
        throw error;
      }

      const pending = pendingSnap.data();
      if (pending.passengerId !== passengerId || pending.amount !== amount) {
        const error = new Error('Los datos de confirmación no coinciden con el pago pendiente');
        error.status = 400;
        throw error;
      }
      creditedAmount = pending.amount;
      if (pending.status === 'completed') return;
      if (pending.status !== 'pending') {
        const error = new Error('El pago no está disponible para acreditarse');
        error.status = 409;
        throw error;
      }

      const walletSnap = await transaction.get(walletRef);
      const balance = walletSnap.exists ? Number(walletSnap.data().balance || 0) : 0;
      if (!Number.isFinite(balance)) {
        throw new Error('Saldo de billetera inválido');
      }

      const completedAt = new Date().toISOString();
      transaction.set(walletRef, {
        balance: Math.round((balance + pending.amount) * 100) / 100,
        ...(walletSnap.exists ? {} : { createdAt: completedAt })
      }, { merge: true });
      transaction.update(pendingRef, {
        status: 'completed',
        azulAuthCode: authorizationCode,
        completedAt
      });
      transaction.set(depositRef, {
        passengerId,
        amount: pending.amount,
        type: 'deposit',
        orderNumber,
        timestamp: completedAt
      });
    });

    return res.redirect(`carrito://payment-success?order=${encodeURIComponent(orderNumber)}&amount=${creditedAmount}`);
  } catch (error) {
    console.error('Payment confirmation rejected:', error.message);
    return res.redirect('carrito://payment-failed?reason=confirmation_rejected');
  }
};

/** A declined browser redirect must not mutate a pending payment without a signed provider callback. */
export const paymentDeclined = (req, res) => {
  const orderNumber = typeof req.query.OrderNumber === 'string' ? req.query.OrderNumber : '';
  return res.redirect(`carrito://payment-failed?order=${encodeURIComponent(orderNumber)}&reason=declined`);
};

export const getBalance = async (req, res, next) => {
  try {
    const passengerId = req.user.uid;
    const walletSnap = await db.collection('wallets').doc(passengerId).get();
    return res.json({
      success: true,
      passengerId,
      balance: walletSnap.exists ? Number(walletSnap.data().balance || 0) : 0
    });
  } catch (error) {
    return next(error);
  }
};

export const generateQR = async (req, res, next) => {
  try {
    const passengerId = req.user.uid;
    const walletRef = db.collection('wallets').doc(passengerId);
    const availableWallet = await walletRef.get();
    if (!availableWallet.exists) {
      return res.status(404).json({ success: false, error: 'Billetera no encontrada. Deposita fondos primero.' });
    }
    const availableBalance = Number(availableWallet.data().balance || 0);
    if (!Number.isFinite(availableBalance) || availableBalance < 50) {
      return res.status(400).json({ success: false, error: 'Necesitas al menos RD$ 50 disponibles para generar un QR.' });
    }

    // Generate QR based on maximum available balance in wallet (capped at RD$1,000)
    const maxAmount = Math.min(availableBalance, 1000);
    const qrToken = generateQRToken(passengerId, maxAmount);
    const tokenId = verifyQRToken(qrToken).tokenId;
    const voucherRef = db.collection('offline_vouchers').doc(tokenId);
    const createdAt = new Date().toISOString();

    // Store active voucher record WITHOUT deducting money from wallet
    await voucherRef.set({
      passengerId,
      maxAmount,
      fareAmount: maxAmount,
      status: 'active',
      createdAt,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
    });

    return res.json({ success: true, qrToken, maxAmount, remainingBalance: availableBalance });
  } catch (error) {
    return next(error);
  }
};

export const getTransactions = async (req, res, next) => {
  try {
    const passengerId = req.user.uid;
    const requestedType = typeof req.query.type === 'string' ? req.query.type.trim() : '';
    if (requestedType && !['deposit', 'fare'].includes(requestedType)) {
      return res.status(400).json({ success: false, error: 'Tipo de transacción inválido.' });
    }

    const snapshot = await db.collection('transactions').where('passengerId', '==', passengerId).get();
    const transactions = snapshot.docs
      .map((document) => ({ id: document.id, ...document.data() }))
      .filter((transaction) => !requestedType || transaction.type === requestedType)
      .sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0));

    return res.json({ success: true, passengerId, transactions });
  } catch (error) {
    return next(error);
  }
};

/**
 * MVP-only simulated Azul page. Its amount and passenger come exclusively
 * from the server-side pending payment; the browser only carries an opaque
 * one-time payment link token.
 */
export const getMockAzulPage = async (req, res, next) => {
  try {
    if (!isPaymentSimulationEnabled()) return res.sendStatus(404);
    const { order, token } = req.query;
    if (typeof order !== 'string' || typeof token !== 'string') return res.sendStatus(400);

    const pendingSnap = await db.collection('pending_payments').doc(order).get();
    if (!pendingSnap.exists || !secureEqual(token, pendingSnap.data().simulationToken)) {
      return res.sendStatus(404);
    }
    const pending = pendingSnap.data();
    if (pending.status !== 'pending') return res.status(409).send('Este pago ya no está disponible.');

    const amount = new Intl.NumberFormat('es-DO', { style: 'currency', currency: 'DOP' }).format(pending.amount);
    const escapedOrder = encodeURIComponent(order);
    const escapedToken = encodeURIComponent(token);
    return res.type('html').send(`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pago de prueba</title><style>body{font-family:system-ui;margin:0;min-height:100vh;display:grid;place-items:center;background:#f4f6f8}.card{width:min(92vw,380px);background:#fff;padding:28px;border-radius:14px;box-shadow:0 4px 24px #0002}button{width:100%;border:0;border-radius:8px;padding:13px;font-size:16px;font-weight:700;margin-top:12px;background:#002d72;color:#fff}.decline{background:#b42318}.note{color:#475467;font-size:13px}</style></head><body><main class="card"><h1>Pago de prueba</h1><p>Monto: <strong>${amount}</strong></p><p class="note">Simulación MVP: no se procesará una tarjeta real.</p><form method="post" action="/api/wallet/mock-azul-process"><input type="hidden" name="order" value="${escapedOrder}"><input type="hidden" name="token" value="${escapedToken}"><button name="status" value="approved">Simular pago aprobado</button><button class="decline" name="status" value="declined">Simular rechazo</button></form></main></body></html>`);
  } catch (error) {
    return next(error);
  }
};

export const processMockAzul = async (req, res, next) => {
  try {
    if (!isPaymentSimulationEnabled()) return res.sendStatus(404);
    const { order, token, status } = req.body;
    if (typeof order !== 'string' || typeof token !== 'string' || !['approved', 'declined'].includes(status)) {
      return res.sendStatus(400);
    }
    const pendingSnap = await db.collection('pending_payments').doc(order).get();
    if (!pendingSnap.exists || !secureEqual(token, pendingSnap.data().simulationToken)) {
      return res.sendStatus(404);
    }
    const pending = pendingSnap.data();
    const baseUrl = process.env.BACKEND_URL;
    if (status === 'declined') {
      return res.redirect(`${baseUrl}/api/wallet/payment-declined?OrderNumber=${encodeURIComponent(order)}`);
    }
    if (pending.status !== 'pending') return res.status(409).send('Este pago ya no está disponible.');

    const authorizationCode = crypto.randomBytes(8).toString('hex');
    const dateTime = new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);
    const responseCode = 'ISO8583';
    const isoCode = '00';
    const rrn = crypto.randomBytes(8).toString('hex');
    const amount = Math.round(pending.amount * 100).toString();
    const authHash = signMockAzulResponse({
      orderNumber: order,
      amount,
      authorizationCode,
      dateTime,
      responseCode,
      isoCode,
      rrn,
      passengerId: pending.passengerId
    });
    const query = new URLSearchParams({
      OrderNumber: order,
      Amount: amount,
      AuthorizationCode: authorizationCode,
      DateTime: dateTime,
      ResponseCode: responseCode,
      IsoCode: isoCode,
      RRN: rrn,
      CustomOrderId: pending.passengerId,
      PaymentSimulation: '1',
      AuthHash: authHash
    });
    return res.redirect(`${baseUrl}/api/wallet/payment-confirmed?${query.toString()}`);
  } catch (error) {
    return next(error);
  }
};
