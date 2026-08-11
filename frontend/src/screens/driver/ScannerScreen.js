import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ActivityIndicator,
  Vibration,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { doc, getDoc } from 'firebase/firestore';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { db } from '../../firebase/config.js';
import { useAuth } from '../../context/AuthContext.js';
import { chargeFare, queueOfflineCharge, syncOfflineCharges } from '../../services/trip.service.js';
import AppIcon from '../../components/AppIcon.js';
import { COLORS } from '../../theme/colors.js';
import { FONTS } from '../../theme/typography.js';

export default function ScannerScreen({ navigation }) {
  const { user } = useAuth();
  const [permission, requestPermission] = useCameraPermissions();

  const [phase, setPhase] = useState('select'); // 'select' | 'scan' | 'processing' | 'success' | 'error'
  const [basePrice, setBasePrice] = useState(50);
  const [selectedAmount, setSelectedAmount] = useState(50);
  const [scanned, setScanned] = useState(false);
  const [tripResult, setTripResult] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    syncOfflineCharges().catch((error) => console.warn('Offline charge sync failed:', error));
  }, []);

  useEffect(() => {
    let isMounted = true;
    const fetchRoutePrice = async () => {
      if (!user) return;
      try {
        const driverSnap = await getDoc(doc(db, 'drivers', user.uid));
        if (driverSnap.exists()) {
          const driverData = driverSnap.data();
          let price = null;

          if (driverData.assignedRouteId) {
            const routeSnap = await getDoc(doc(db, 'routes', driverData.assignedRouteId));
            if (routeSnap.exists() && typeof routeSnap.data().price === 'number') {
              price = routeSnap.data().price;
            }
          }

          if (!price && driverData.city) {
            price = driverData.city === 'San Pedro' ? 40 : 50;
          }

          if (isMounted && price) {
            setBasePrice(price);
            setSelectedAmount(price);
          }
        }
      } catch (err) {
        console.warn('Error fetching driver route price:', err);
      }
    };

    fetchRoutePrice();
    return () => { isMounted = false; };
  }, [user]);

  const presetAmounts = [1, 2, 3, 4, 5].map((mult) => basePrice * mult);

  if (!permission) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  const handleBarcodeScanned = async ({ data }) => {
    if (scanned || phase !== 'scan') return;
    setScanned(true);
    setPhase('processing');

    try {
      const result = await chargeFare(data, selectedAmount);
      if (result && result.success) {
        setTripResult(result);
        setPhase('success');
        Vibration.vibrate(200);
      } else {
        setErrorMessage(result.error || 'Ocurrió un error inesperado.');
        setPhase('error');
      }
    } catch (err) {
      console.error('Scan charge error:', err);
      if (!err.response) {
        await queueOfflineCharge(data, selectedAmount);
        setTripResult({ queued: true });
        setPhase('success');
        Vibration.vibrate(200);
        return;
      }
      const errMsg = err.response?.data?.error ||
        'Sin conexión: por seguridad no se puede cobrar sin validar el saldo. Reconéctate y escanea el QR nuevamente.';
      setErrorMessage(errMsg);
      setPhase('error');
    }
  };

  const resetScanner = () => {
    setScanned(false);
    setTripResult(null);
    setErrorMessage('');
  };

  if (phase === 'select') {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.brandHeader}>
          <Text style={styles.brandTitle}>RUTA</Text>
          <Text style={styles.screenTitle}>Lector QR</Text>
        </View>

        <View style={styles.content}>
          <Text style={styles.headerTitle}>¿Cuánto cobrar?</Text>

          <View style={styles.grid}>
            {presetAmounts.map((amount) => {
              const isSelected = selectedAmount === amount;
              return (
                <TouchableOpacity
                  key={amount}
                  style={[
                    styles.amountCard,
                    isSelected && styles.amountCardSelected,
                  ]}
                  activeOpacity={0.8}
                  onPress={() => setSelectedAmount(amount)}
                >
                  <Text
                    style={[
                      styles.amountCardText,
                      isSelected && styles.amountCardTextSelected,
                    ]}
                  >
                    RD$ {amount}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.confirmBox}>
            <Text style={styles.confirmLabel}>Monto a cobrar:</Text>
            <Text style={styles.confirmText}>RD$ {selectedAmount}</Text>
          </View>

          <TouchableOpacity
            style={styles.primaryButton}
            activeOpacity={0.8}
            onPress={() => {
              resetScanner();
              if (!permission.granted) {
                requestPermission().then((res) => {
                  if (res.granted) setPhase('scan');
                });
              } else {
                setPhase('scan');
              }
            }}
          >
            <Text style={styles.primaryButtonText}>ESCANEAR QR</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  if (phase === 'scan') {
    if (!permission.granted) {
      return (
        <SafeAreaView style={styles.container}>
          <View style={styles.centerContent}>
            <Text style={styles.errorText}>
              Se necesita acceso a la cámara para poder escanear el boleto QR.
            </Text>
            <TouchableOpacity style={styles.retryButton} onPress={requestPermission}>
              <Text style={styles.retryButtonText}>CONCEDER PERMISO</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.backLink} onPress={() => setPhase('select')}>
              <Text style={styles.backLinkText}>Volver a montos</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      );
    }

    return (
      <View style={styles.cameraContainer}>
        <CameraView
          style={StyleSheet.absoluteFillObject}
          barcodeScannerSettings={{
            barcodeTypes: ['qr'],
          }}
          onBarcodeScanned={scanned ? undefined : handleBarcodeScanned}
        />

        <View style={styles.overlayContainer}>
          <View style={styles.topOverlay}>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>Cobrando: RD$ {selectedAmount}</Text>
            </View>
          </View>
          <View style={styles.middleOverlay}>
            <View style={styles.sideOverlay} />
            <View style={styles.viewfinder}>
              <View style={[styles.corner, styles.topLeft]} />
              <View style={[styles.corner, styles.topRight]} />
              <View style={[styles.corner, styles.bottomLeft]} />
              <View style={[styles.corner, styles.bottomRight]} />
            </View>
            <View style={styles.sideOverlay} />
          </View>
          <View style={styles.bottomOverlay}>
            <TouchableOpacity
              style={styles.cancelScanButton}
              activeOpacity={0.8}
              onPress={() => setPhase('select')}
            >
              <AppIcon name="arrow-left" size={18} color="#ffffff" />
              <Text style={styles.cancelScanButtonText}>VOLVER</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  }

  if (phase === 'processing') {
    return (
      <View style={styles.overlayResult}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.resultLoadingText}>Procesando cobro...</Text>
      </View>
    );
  }

  if (phase === 'success') {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.resultContent}>
          <View style={styles.successCircle}>
            <AppIcon name="check-circle" size={62} color={COLORS.success} />
          </View>
          <Text style={styles.successTitle}>{tripResult?.queued ? 'Cobro guardado' : '¡Cobro exitoso!'}</Text>

          <View style={styles.resultCard}>
            <View style={styles.resultRow}>
              <Text style={styles.resultLabel}>{tripResult?.queued ? 'Tarifa reservada:' : 'Monto cobrado:'}</Text>
              <Text style={styles.resultValueHighlight}>RD$ {selectedAmount}</Text>
            </View>
            {tripResult?.queued ? (
              <Text style={styles.errorMessageText}>Se sincronizará automáticamente al abrir el lector con internet.</Text>
            ) : null}
          </View>

          <TouchableOpacity
            style={styles.successButton}
            activeOpacity={0.8}
            onPress={() => {
              resetScanner();
              setPhase('select');
            }}
          >
            <Text style={styles.successButtonText}>LISTO</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  if (phase === 'error') {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.resultContent}>
          <View style={styles.errorCircle}>
            <AppIcon name="close-circle" size={62} color={COLORS.error} />
          </View>
          <Text style={styles.errorTitle}>Cobro fallido</Text>
          <Text style={styles.errorMessageText}>{errorMessage}</Text>

          <TouchableOpacity
            style={styles.retryButton}
            activeOpacity={0.8}
            onPress={() => {
              setScanned(false);
              setPhase('scan');
            }}
          >
            <Text style={styles.retryButtonText}>REINTENTAR</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.changeAmountButton}
            activeOpacity={0.8}
            onPress={() => {
              resetScanner();
              setPhase('select');
            }}
          >
            <Text style={styles.changeAmountButtonText}>CAMBIAR MONTO</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return null;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    paddingTop: 24,
  },
  brandHeader: {
    alignItems: 'center',
    marginBottom: 8,
  },
  brandTitle: {
    fontFamily: FONTS.families.fredokaBold,
    fontSize: 24,
    color: '#000000',
    letterSpacing: -1,
  },
  screenTitle: {
    fontFamily: FONTS.families.fredokaSemiBold,
    fontSize: 16,
    color: COLORS.primary,
    marginTop: 4,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    paddingVertical: 24,
    justifyContent: 'space-between',
  },
  centerContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  headerTitle: {
    fontFamily: FONTS.families.fredokaMedium,
    fontSize: 18,
    color: '#000000',
    textAlign: 'center',
    marginBottom: 16,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 16,
    marginVertical: 12,
  },
  amountCard: {
    width: '45%',
    height: 80,
    backgroundColor: '#ffffff',
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e0e0e0',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  amountCardSelected: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  amountCardText: {
    fontFamily: FONTS.families.fredokaBold,
    fontSize: 20,
    color: '#000000',
  },
  amountCardTextSelected: {
    color: '#ffffff',
  },
  confirmBox: {
    alignItems: 'center',
    marginVertical: 16,
  },
  confirmLabel: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 13,
    color: COLORS.textSecondary,
    marginBottom: 4,
  },
  confirmText: {
    fontFamily: FONTS.families.fredokaBold,
    fontSize: 32,
    color: COLORS.primary,
  },
  primaryButton: {
    width: '100%',
    height: 48,
    backgroundColor: COLORS.primary,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  primaryButtonText: {
    color: '#ffffff',
    fontFamily: FONTS.families.fredokaMedium,
    fontSize: 14,
  },

  // --- Camera Scan View ---
  cameraContainer: {
    flex: 1,
    backgroundColor: '#000000',
  },
  overlayContainer: {
    flex: 1,
  },
  topOverlay: {
    flex: 1.2,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  badge: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    paddingHorizontal: 20,
    paddingVertical: 10,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 3,
  },
  badgeText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: COLORS.primary,
  },
  middleOverlay: {
    flexDirection: 'row',
    height: 250,
  },
  sideOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  viewfinder: {
    width: 250,
    height: 250,
    position: 'relative',
    backgroundColor: 'transparent',
  },
  corner: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderColor: '#ffffff',
  },
  topLeft: {
    top: 0,
    left: 0,
    borderTopWidth: 4,
    borderLeftWidth: 4,
    borderTopLeftRadius: 16,
  },
  topRight: {
    top: 0,
    right: 0,
    borderTopWidth: 4,
    borderRightWidth: 4,
    borderTopRightRadius: 16,
  },
  bottomLeft: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 4,
    borderLeftWidth: 4,
    borderBottomLeftRadius: 16,
  },
  bottomRight: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 4,
    borderRightWidth: 4,
    borderBottomRightRadius: 16,
  },
  bottomOverlay: {
    flex: 1.5,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelScanButton: {
    borderColor: '#ffffff',
    borderWidth: 1.5,
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  cancelScanButtonText: {
    color: '#ffffff',
    fontFamily: FONTS.families.fredokaMedium,
    fontSize: 13,
  },

  // --- Processing state ---
  overlayResult: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
  resultLoadingText: {
    marginTop: 16,
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 14,
    color: COLORS.textSecondary,
  },

  // --- Result Common ---
  resultContent: {
    flex: 1,
    paddingHorizontal: 24,
    paddingVertical: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // --- Success state ---
  successCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: 'rgba(0, 168, 107, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  successTitle: {
    fontFamily: FONTS.families.fredokaBold,
    fontSize: 22,
    color: COLORS.success,
    marginBottom: 32,
  },
  resultCard: {
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 24,
    marginBottom: 40,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  resultRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  resultLabel: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  resultValue: {
    fontFamily: FONTS.families.fredokaBold,
    fontSize: 15,
    color: '#000000',
  },
  resultValueHighlight: {
    fontFamily: FONTS.families.fredokaBold,
    fontSize: 18,
    color: COLORS.primary,
  },
  successButton: {
    width: '100%',
    height: 48,
    backgroundColor: COLORS.success,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  successButtonText: {
    color: '#ffffff',
    fontFamily: FONTS.families.fredokaMedium,
    fontSize: 14,
  },

  // --- Error state ---
  errorCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: 'rgba(220, 38, 38, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  errorTitle: {
    fontFamily: FONTS.families.fredokaBold,
    fontSize: 22,
    color: COLORS.error,
    marginBottom: 16,
  },
  errorMessageText: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 36,
    paddingHorizontal: 16,
  },
  retryButton: {
    width: '100%',
    height: 48,
    backgroundColor: COLORS.primary,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  retryButtonText: {
    color: '#ffffff',
    fontFamily: FONTS.families.fredokaMedium,
    fontSize: 14,
  },
  changeAmountButton: {
    width: '100%',
    height: 48,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  changeAmountButtonText: {
    color: COLORS.primary,
    fontFamily: FONTS.families.fredokaMedium,
    fontSize: 14,
  },
  backLink: {
    marginTop: 20,
  },
  backLinkText: {
    fontFamily: FONTS.families.fredokaMedium,
    color: COLORS.primary,
    fontSize: 13,
  },
  errorText: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginBottom: 24,
  },
});
