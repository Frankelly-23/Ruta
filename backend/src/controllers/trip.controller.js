import { db } from '../services/firebase.service.js';
import { verifyQRToken } from '../services/qr.service.js';

/**
 * Charges the trip fare from the scanned QR token.
 * POST /api/trips/charge
 */
export const chargeFare = async (req, res, next) => {
  try {
    const { qrToken, fareAmount } = req.body;

    // 1. Validation
    if (typeof qrToken !== 'string' || !qrToken.trim()) {
      return res.status(400).json({ success: false, error: "qrToken es requerido" });
    }
    if (
      typeof fareAmount !== 'number' || !Number.isFinite(fareAmount) ||
      fareAmount <= 0 || fareAmount > 1000 || Math.round(fareAmount * 100) !== fareAmount * 100
    ) {
      return res.status(400).json({ success: false, error: "fareAmount debe ser un monto válido de hasta RD$ 1,000" });
    }

    const cleanChoferId = req.user.uid;
    const cleanToken = qrToken.trim();

    // 2. Verify QR Token
    const qrVerifyResult = verifyQRToken(cleanToken);
    if (!qrVerifyResult.valid) {
      return res.status(401).json({ success: false, error: qrVerifyResult.error });
    }

    const { passengerId, tokenId, fareAmount: voucherFare } = qrVerifyResult;
    if (
      typeof passengerId !== 'string' || typeof tokenId !== 'string' ||
      typeof voucherFare !== 'number' || fareAmount > voucherFare
    ) {
      return res.status(401).json({ success: false, error: 'QR inválido' });
    }

    // The fare was reserved when the passenger generated the voucher online.
    // Redeeming it is atomic, so replayed scans cannot create a second trip.
    const walletRef = db.collection('wallets').doc(passengerId);
    const usedTokenRef = db.collection('used_qr_tokens').doc(tokenId);
    const voucherRef = db.collection('offline_vouchers').doc(tokenId);
    const tripRef = db.collection('trips').doc();
    const transactionRef = db.collection('transactions').doc();
    const tripTimestamp = new Date().toISOString();
    let remainingPassengerBalance = null;

    await db.runTransaction(async (transaction) => {
      const [voucherSnap, usedTokenSnap, walletSnap] = await Promise.all([
        transaction.get(voucherRef),
        transaction.get(usedTokenRef),
        transaction.get(walletRef)
      ]);

      if (usedTokenSnap.exists) {
        const error = new Error('Este código QR ya fue utilizado. Genera uno nuevo.');
        error.status = 409;
        throw error;
      }
      if (!voucherSnap.exists || (voucherSnap.data().status !== 'active' && voucherSnap.data().status !== 'reserved')) {
        const error = new Error('El vale QR no está disponible para cobro.');
        error.status = 409;
        throw error;
      }
      const voucher = voucherSnap.data();
      if (voucher.passengerId !== passengerId || !walletSnap.exists) {
        const error = new Error('El vale QR no es válido para este cobro.');
        error.status = 400;
        throw error;
      }

      const currentBalance = Number(walletSnap.data().balance || 0);
      if (!Number.isFinite(currentBalance) || currentBalance < fareAmount) {
        const error = new Error('Saldo insuficiente en la billetera del pasajero.');
        error.status = 400;
        throw error;
      }

      remainingPassengerBalance = Math.round((currentBalance - fareAmount) * 100) / 100;

      transaction.update(walletRef, { balance: remainingPassengerBalance });
      transaction.update(voucherRef, { status: 'redeemed', choferId: cleanChoferId, fareAmount, redeemedAt: tripTimestamp });
      transaction.set(usedTokenRef, {
        passengerId,
        choferId: cleanChoferId,
        tripId: tripRef.id,
        redeemedAt: tripTimestamp
      });
      transaction.set(tripRef, {
        choferId: cleanChoferId,
        passengerId,
        fareAmount,
        timestamp: tripTimestamp,
        createdAt: tripTimestamp
      });
      transaction.set(transactionRef, {
        passengerId,
        choferId: cleanChoferId,
        amount: -fareAmount,
        type: 'fare',
        tripId: tripRef.id,
        timestamp: tripTimestamp
      });
    });

    // 8. Return response
    return res.status(200).json({
      success: true,
      message: "Tarifa cobrada exitosamente.",
      tripId: tripRef.id,
      remainingPassengerBalance
    });

  } catch (err) {
    return next(err);
  }
};
