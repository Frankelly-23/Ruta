import React, { createContext, useCallback, useContext, useState, useEffect } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { auth } from '../firebase/config.js';
import { checkIsDriver, logoutUser } from '../services/auth.service.js';

const AuthContext = createContext(null);
const ROLE_STORAGE_KEY = '@ruta/auth-role';

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [role, setRoleState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [pendingDriverRegistration, setPendingDriverRegistration] = useState(false);

  const setRole = useCallback((nextRole) => {
    setRoleState(nextRole);
    if (nextRole) {
      AsyncStorage.setItem(ROLE_STORAGE_KEY, nextRole).catch((error) => {
        console.warn('Could not persist the selected role:', error);
      });
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setLoading(true);
      try {
        if (currentUser) {
          setUser(currentUser);
          const isDriver = await checkIsDriver(currentUser.uid);
          if (isDriver) {
            setRole('driver');
            setPendingDriverRegistration(false);
          } else {
            // If Firestore doesn't have driver profile, default role to passenger.
            // If pendingDriverRegistration was set to true on RoleSelect, it stays true,
            // which will prompt the app to show DriverRegisterScreen.
            setRole('passenger');
          }
        } else {
          setUser(null);
          setRoleState(null);
          setPendingDriverRegistration(false);
          await AsyncStorage.removeItem(ROLE_STORAGE_KEY);
        }
      } catch (error) {
        console.error('Error restoring the authenticated user:', error);
        // Keep the valid Firebase session and the last known role when offline.
        const cachedRole = await AsyncStorage.getItem(ROLE_STORAGE_KEY);
        setUser(currentUser);
        setRoleState(currentUser ? cachedRole || 'passenger' : null);
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const logout = async () => {
    setLoading(true);
    await logoutUser();
    setUser(null);
    setRoleState(null);
    setPendingDriverRegistration(false);
    await AsyncStorage.removeItem(ROLE_STORAGE_KEY);
    setLoading(false);
  };

  const value = {
    user,
    role,
    setRole,
    loading,
    pendingDriverRegistration,
    setPendingDriverRegistration,
    logout,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
