import api from './api.js';
import AsyncStorage from '@react-native-async-storage/async-storage';

const OFFLINE_CHARGE_QUEUE_KEY = '@ruta/offline-charge-queue';

export const chargeFare = async (qrToken, fareAmount) => {
  const response = await api.post('/api/trips/charge', {
    qrToken,
    fareAmount,
  });
  return response.data;
};

export const queueOfflineCharge = async (qrToken, fareAmount) => {
  const rawQueue = await AsyncStorage.getItem(OFFLINE_CHARGE_QUEUE_KEY);
  const queue = rawQueue ? JSON.parse(rawQueue) : [];
  queue.push({ qrToken, fareAmount, queuedAt: new Date().toISOString() });
  await AsyncStorage.setItem(OFFLINE_CHARGE_QUEUE_KEY, JSON.stringify(queue));
};

/** Retries offline scans when the driver opens the scanner with connectivity. */
export const syncOfflineCharges = async () => {
  const rawQueue = await AsyncStorage.getItem(OFFLINE_CHARGE_QUEUE_KEY);
  const queue = rawQueue ? JSON.parse(rawQueue) : [];
  const remaining = [];
  let settled = 0;

  for (const charge of queue) {
    try {
      await chargeFare(charge.qrToken, charge.fareAmount);
      settled += 1;
    } catch (error) {
      // Network failures must remain queued. A server response is final: the
      // voucher was rejected, expired, or already redeemed elsewhere.
      if (!error.response) remaining.push(charge);
    }
  }

  await AsyncStorage.setItem(OFFLINE_CHARGE_QUEUE_KEY, JSON.stringify(remaining));
  return { settled, pending: remaining.length };
};
