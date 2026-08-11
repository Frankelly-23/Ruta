import { admin, db } from '../services/firebase.service.js';

const getBearerToken = (req) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice('Bearer '.length).trim();
};

/** Require a valid, non-revoked Firebase ID token for every app API request. */
export const requireAuth = async (req, res, next) => {
  try {
    const token = getBearerToken(req);
    if (!token) {
      return res.status(401).json({ success: false, error: 'No autorizado. Inicia sesión de nuevo.' });
    }

    const decodedToken = await admin.auth().verifyIdToken(token, true);
    req.user = { uid: decodedToken.uid };
    return next();
  } catch (error) {
    console.warn('Rejected API request with an invalid Firebase token:', error.code || error.message);
    return res.status(401).json({ success: false, error: 'Sesión inválida o expirada.' });
  }
};

/** Require an active driver profile in addition to a valid Firebase session. */
export const requireDriver = async (req, res, next) => {
  try {
    const driverSnap = await db.collection('drivers').doc(req.user.uid).get();
    if (!driverSnap.exists) {
      return res.status(403).json({ success: false, error: 'Esta acción requiere una cuenta de chofer.' });
    }

    const driver = driverSnap.data();
    const approvalRequired = process.env.DRIVER_APPROVAL_REQUIRED === 'true';
    if (driver.status === 'suspended' || (approvalRequired && driver.status !== 'active')) {
      return res.status(403).json({ success: false, error: 'La cuenta de chofer no está autorizada para cobrar.' });
    }

    req.driver = driver;
    return next();
  } catch (error) {
    return next(error);
  }
};
