import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
  Switch,
  Alert,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { collection, query, where, getDocs, doc, getDoc } from 'firebase/firestore';
import * as Location from 'expo-location';
import { db } from '../../firebase/config.js';
import { useAuth } from '../../context/AuthContext.js';
import AppIcon from '../../components/AppIcon.js';
import { updateDriverLocation } from '../../services/location.service.js';
import { COLORS } from '../../theme/colors.js';
import { FONTS } from '../../theme/typography.js';

export default function DriverHomeScreen({ navigation }) {
  const { user, logout } = useAuth();
  const [tripCount, setTripCount] = useState(0);
  const [totalEarnings, setTotalEarnings] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isTracking, setIsTracking] = useState(false);
  const [assignedRoute, setAssignedRoute] = useState('Cargando...');

  const subscriptionRef = useRef(null);
  const heartbeatRef = useRef(null);
  const latestCoords = useRef(null);

  const clearLiveLocationListeners = () => {
    if (subscriptionRef.current) {
      subscriptionRef.current.remove();
      subscriptionRef.current = null;
    }
    if (heartbeatRef.current) {
      clearInterval(heartbeatRef.current);
      heartbeatRef.current = null;
    }
  };

  const transmitLocation = async (coords, tracking) => {
    if (!user || !coords) return;

    const { latitude, longitude } = coords;
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return;

    await updateDriverLocation(latitude, longitude, tracking);
  };

  // Fetch today's stats and driver profile (assigned route)
  const fetchDriverData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      // 1. Fetch Today's Stats from Firestore
      const tripsRef = collection(db, 'trips');
      const q = query(tripsRef, where('choferId', '==', user.uid));
      const querySnapshot = await getDocs(q);

      const todayStr = new Date().toISOString().split('T')[0]; // YYYY-MM-DD
      let count = 0;
      let earnings = 0;

      querySnapshot.forEach((docSnap) => {
        const data = docSnap.data();
        const dateStr = data.createdAt || data.timestamp;
        if (dateStr && dateStr.startsWith(todayStr)) {
          count++;
          earnings += data.fareAmount || 0;
        }
      });

      setTripCount(count);
      setTotalEarnings(earnings);

      // 2. Fetch Driver Profile for assignedRoute
      const driverRef = doc(db, 'drivers', user.uid);
      const driverSnap = await getDoc(driverRef);
      if (driverSnap.exists()) {
        const driverData = driverSnap.data();
        setAssignedRoute(driverData.assignedRoute || 'No asignada');
      } else {
        setAssignedRoute('No registrado');
      }
    } catch (err) {
      console.error('Error fetching driver info:', err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      fetchDriverData();
    }, [fetchDriverData])
  );

  // Stop tracking helper
  const stopTracking = async () => {
    clearLiveLocationListeners();
    setIsTracking(false);

    try {
      await transmitLocation(latestCoords.current, false);
    } catch (err) {
      console.error('Error stopping driver tracking:', err);
    }
  };

  // Start tracking helper
  const startTracking = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Permiso Denegado',
          'Se necesita acceso a la ubicación para transmitir tu posición en ruta.'
        );
        return;
      }

      setIsTracking(true);

      const sub = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.Balanced,
          timeInterval: 15000, // Update location every 15 seconds
          distanceInterval: 10, // Or every 10 meters
        },
        async (location) => {
          try {
            const { latitude, longitude } = location.coords;
            latestCoords.current = { latitude, longitude };
            await transmitLocation(latestCoords.current, true);
          } catch (err) {
            console.error('Error updating live location:', err);
          }
        }
      );

      subscriptionRef.current = sub;

      // A stationary emulator/device may not emit another watch callback.
      // Send once immediately, then keep the active-driver timestamp fresh
      // while the driver remains online without moving.
      try {
        const currentPosition = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        latestCoords.current = currentPosition.coords;
        await transmitLocation(latestCoords.current, true);
      } catch (currentPositionError) {
        const cachedPosition = await Location.getLastKnownPositionAsync();
        if (cachedPosition) {
          latestCoords.current = cachedPosition.coords;
          await transmitLocation(latestCoords.current, true);
        } else {
          console.warn('No se pudo obtener una ubicación inicial del chofer:', currentPositionError.message);
        }
      }

      heartbeatRef.current = setInterval(() => {
        transmitLocation(latestCoords.current, true)
          .catch((err) => console.error('Error refreshing driver location:', err));
      }, 30000);
    } catch (err) {
      clearLiveLocationListeners();
      console.error('Error starting live tracking:', err);
      setIsTracking(false);
      Alert.alert('Error', 'No se pudo iniciar el servicio de localización.');
    }
  };

  // Toggle tracking switch
  const handleToggleTracking = async (value) => {
    if (value) {
      await startTracking();
    } else {
      await stopTracking();
    }
  };

  // Cleanup tracking subscription on unmount
  useEffect(() => {
    return () => {
      clearLiveLocationListeners();
    };
  }, []);

  // Intercept logout to make sure we report offline state
  const handleLogout = async () => {
    if (isTracking) {
      clearLiveLocationListeners();
      try {
        await transmitLocation(latestCoords.current, false);
      } catch (err) {
        console.warn('Silent location disable failed on logout:', err);
      }
    }
    logout();
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Brand Header */}
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <Text style={styles.brandTitle}>RUTA</Text>
            <TouchableOpacity style={styles.logoutButton} activeOpacity={0.7} onPress={handleLogout}>
              <Text style={styles.logoutText}>Salir</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.roleLabel}>Chofer</Text>
        </View>

        {/* Driver info subheader */}
        <View style={styles.driverSubHeader}>
          <Text style={styles.driverWelcome}>¡Hola, Chofer!</Text>
          <Text style={styles.driverEmail}>{user?.displayName || user?.email}</Text>
        </View>

        {/* Stats Row */}
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Viajes Hoy</Text>
            {loading ? (
              <ActivityIndicator size="small" color={COLORS.primary} style={styles.loader} />
            ) : (
              <Text style={styles.statNumber}>{tripCount}</Text>
            )}
          </View>

          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Ganancia Hoy</Text>
            {loading ? (
              <ActivityIndicator size="small" color={COLORS.success} style={styles.loader} />
            ) : (
              <Text style={[styles.statNumber, styles.earningsText]}>
                RD$ {totalEarnings}
              </Text>
            )}
          </View>
        </View>

        {/* Transmit location switch toggle card (Figma styled) */}
        <View style={styles.trackingCard}>
          <View style={styles.trackingInfo}>
            <AppIcon
              name={isTracking ? 'map-marker-radius' : 'map-marker-off-outline'}
              size={27}
              color={isTracking ? COLORS.success : COLORS.primary}
            />
            <View>
              <Text style={styles.trackingTitle}>Transmitir Ubicación</Text>
              <Text style={styles.trackingSubtitle}>
                {isTracking ? 'Transmitiendo en tiempo real' : 'Ubicación apagada'}
              </Text>
            </View>
          </View>
          <Switch
            value={isTracking}
            onValueChange={handleToggleTracking}
            trackColor={{ false: '#e6e6e6', true: COLORS.primary }}
            thumbColor={isTracking ? '#ffffff' : '#f4f3f4'}
          />
        </View>

        {/* Route Confirmation Card (Figma styled - Fix #2 & #6) */}
        <View style={styles.routeCard}>
          <View style={styles.routeIconContainer}>
            <AppIcon name="bus" size={27} color={COLORS.primary} />
          </View>
          <View style={styles.routeInfo}>
            <Text style={styles.routeLabelTitle}>Tu Ruta Asignada</Text>
            <Text style={styles.routeValue}>{assignedRoute}</Text>
            <Text style={styles.routeNotice}>
              Solo se cobrarán pasajes válidos para esta ruta.
            </Text>
          </View>
        </View>

        {/* Big Action Scanner Button */}
        <TouchableOpacity
          style={styles.scanButton}
          activeOpacity={0.8}
          onPress={() => navigation.navigate('Scanner')}
        >
          <AppIcon name="qrcode-scan" size={42} color="#ffffff" style={styles.scanIcon} />
          <Text style={styles.scanButtonText}>ESCANEAR PASAJERO</Text>
          <Text style={styles.scanSubtext}>Cobrar pasaje de forma segura</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollContent: {
    paddingHorizontal: 24,
    paddingVertical: 24,
    flexGrow: 1,
  },
  header: {
    marginBottom: 20,
  },
  brandRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  brandTitle: {
    fontFamily: FONTS.families.fredokaBold,
    fontSize: 24,
    color: '#000000',
    letterSpacing: -1,
  },
  logoutButton: {
    paddingVertical: 4,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: COLORS.error,
    borderRadius: 12,
    backgroundColor: '#ffffff',
  },
  logoutText: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 12,
    color: COLORS.error,
    fontWeight: 'bold',
  },
  roleLabel: {
    fontFamily: FONTS.families.fredokaSemiBold,
    fontSize: 14,
    color: COLORS.primary,
    marginTop: 2,
  },
  driverSubHeader: {
    marginBottom: 24,
  },
  driverWelcome: {
    fontFamily: FONTS.families.fredokaMedium,
    fontSize: 18,
    color: '#000000',
    marginBottom: 2,
  },
  driverEmail: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 16,
    marginBottom: 24,
  },
  statCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  statLabel: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 12,
    color: COLORS.textSecondary,
    marginBottom: 8,
    textTransform: 'uppercase',
  },
  statNumber: {
    fontFamily: FONTS.families.fredokaBold,
    fontSize: 20,
    color: '#000000',
  },
  earningsText: {
    color: COLORS.success,
  },
  loader: {
    marginVertical: 4,
  },
  trackingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 24,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  trackingInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  trackingTitle: {
    fontFamily: FONTS.families.fredokaMedium,
    fontSize: 14,
    color: '#000000',
  },
  trackingSubtitle: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  routeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 32,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  routeIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#f1f2fa',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
  },
  routeInfo: {
    flex: 1,
  },
  routeLabelTitle: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 12,
    color: COLORS.textSecondary,
    marginBottom: 2,
    textTransform: 'uppercase',
  },
  routeValue: {
    fontFamily: FONTS.families.fredokaBold,
    fontSize: 18,
    color: COLORS.primary,
    marginBottom: 4,
  },
  routeNotice: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  scanButton: {
    width: '100%',
    backgroundColor: COLORS.primary,
    borderRadius: 20,
    paddingVertical: 28,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 3,
    marginTop: 'auto',
    marginBottom: 10,
  },
  scanIcon: {
    marginBottom: 8,
  },
  scanButtonText: {
    fontFamily: FONTS.families.fredokaBold,
    color: '#ffffff',
    fontSize: 16,
    letterSpacing: 0.5,
  },
  scanSubtext: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 12,
    marginTop: 4,
  },
});
