import api from './api.js';

export const generateQR = async () => {
  const response = await api.get('/api/wallet/generate-qr');
  return response.data;
};
