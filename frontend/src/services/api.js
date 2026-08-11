import axios from 'axios';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { auth } from '../firebase/config.js';

const configuredApiUrl = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '');

const getBaseURL = () => {
  // Used by the two-device tunnel launcher. The URL is public only for the
  // current development session and lets a physical phone reach the WSL API.
  if (configuredApiUrl) return configuredApiUrl;

  if (Platform.OS === 'web') return 'http://localhost:2323';

  const hostUri = Constants.expoConfig?.hostUri || Constants.manifest?.debuggerHost || '';
  const hostIP = hostUri.split(':')[0];

  if (hostIP && hostIP !== 'localhost' && hostIP !== '127.0.0.1') {
    return `http://${hostIP}:2323`;
  }

  return Platform.OS === 'android' ? 'http://10.0.2.2:2323' : 'http://localhost:2323';
};

const api = axios.create({
  baseURL: getBaseURL(),
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 10000,
});

api.interceptors.request.use(async (config) => {
  const user = auth.currentUser;
  if (user) {
    const token = await user.getIdToken();
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default api;
