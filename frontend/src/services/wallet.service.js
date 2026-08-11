import api from './api.js';

export const getBalance = async () => {
  const response = await api.get('/api/wallet/balance');
  return response.data;
};

export const createPayment = async (amount) => {
  const response = await api.post('/api/wallet/create-payment', {
    amount
  });
  return response.data;
};

export const getTransactions = async (type) => {
  const response = await api.get('/api/wallet/transactions', {
    params: type ? { type } : undefined
  });
  return response.data;
};
