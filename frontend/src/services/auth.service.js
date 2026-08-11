import { createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../firebase/config.js';
import api from './api.js';

export const registerUser = async (email, password) => {
  return await createUserWithEmailAndPassword(auth, email, password);
};

export const loginUser = async (email, password) => {
  return await signInWithEmailAndPassword(auth, email, password);
};

export const logoutUser = async () => {
  return await signOut(auth);
};

export const registerDriver = async (fullName, vehiclePlate, vehicleType, assignedRoute, city) => {
  const response = await api.post('/api/auth/register-driver', {
    fullName,
    vehiclePlate,
    vehicleType,
    assignedRoute,
    city,
  });
  return response.data;
};

export const checkIsDriver = async (uid) => {
  const docRef = doc(db, 'drivers', uid);
  const docSnap = await getDoc(docRef);
  return docSnap.exists();
};
