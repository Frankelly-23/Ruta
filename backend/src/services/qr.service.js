import jwt from 'jsonwebtoken';
import crypto from 'crypto';

const getSecret = () => {
  const secret = process.env.QR_SECRET;
  if (!secret || secret === 'cambia_este_secreto_por_una_cadena_aleatoria_muy_larga_aqui') {
    throw new Error('QR_SECRET is not configured in .env (or is still using the placeholder value)');
  }
  return secret;
};

/**
 * Generates a short-lived QR JWT with a unique ID. The ID is consumed in a
 * Firestore transaction during fare collection, preventing screenshot replay.
 * 
 * @param {string} passengerId - The unique ID of the passenger
 * @returns {string} The signed JWT token string
 */
export const generateQRToken = (passengerId, fareAmount) => {
  const secret = getSecret();
  
  return jwt.sign(
    { data: { passengerId, fareAmount }, jti: crypto.randomUUID() },
    secret,
    { expiresIn: '24h' }
  );
};

/**
 * Verifies a JWT QR token and extracts the passengerId.
 * 
 * @param {string} token - The JWT token to verify
 * @returns {object} Verification result containing validity status and passengerId or error message
 */
export const verifyQRToken = (token) => {
  try {
    const secret = getSecret();
    const decoded = jwt.verify(token, secret);
    return {
      valid: true,
      passengerId: decoded.data?.passengerId,
      tokenId: decoded.jti,
      fareAmount: decoded.data?.fareAmount
    };
  } catch (err) {
    if (err.message.includes('QR_SECRET')) {
      throw err; // Propagate configuration errors
    }
    if (err.name === 'TokenExpiredError') {
      return {
        valid: false,
        error: 'QR expirado'
      };
    }
    return {
      valid: false,
      error: 'QR inválido'
    };
  }
};
