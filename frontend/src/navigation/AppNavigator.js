import React from 'react';
import { View, Text, ActivityIndicator, StyleSheet } from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext.js';
import RoleSelectScreen from '../screens/RoleSelectScreen.js';
import LoginScreen from '../screens/auth/LoginScreen.js';
import RegisterScreen from '../screens/auth/RegisterScreen.js';
import DriverRegisterScreen from '../screens/driver/DriverRegisterScreen.js';
import PassengerTabs from './PassengerTabs.js';
import DriverStack from './DriverStack.js';
import { COLORS } from '../theme/colors.js';
import { FONTS } from '../theme/typography.js';

const Stack = createNativeStackNavigator();

export default function AppNavigator() {
  const { user, role, loading, pendingDriverRegistration } = useAuth();

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.brandTitle}>RUTA</Text>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      {user === null ? (
        // Auth Stack
        <>
          <Stack.Screen name="RoleSelect" component={RoleSelectScreen} />
          <Stack.Screen name="Login" component={LoginScreen} />
          <Stack.Screen name="Register" component={RegisterScreen} />
        </>
      ) : pendingDriverRegistration && role !== 'driver' ? (
        // Driver Profile Registration
        <Stack.Screen name="DriverRegister" component={DriverRegisterScreen} />
      ) : role === 'driver' ? (
        // Driver Flow
        <Stack.Screen name="Driver" component={DriverStack} />
      ) : (
        // Passenger Flow
        <Stack.Screen name="Passenger" component={PassengerTabs} />
      )}
    </Stack.Navigator>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
  brandTitle: {
    fontSize: FONTS.sizes.hero,
    fontWeight: FONTS.weights.bold,
    color: COLORS.primary,
    marginBottom: 20,
  },
});
