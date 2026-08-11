import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ActivityIndicator,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import QRCode from 'react-native-qrcode-svg';
import AppIcon from '../../components/AppIcon.js';
import { useAuth } from '../../context/AuthContext.js';
import { generateQR } from '../../services/qr.service.js';
import { COLORS } from '../../theme/colors.js';
import { FONTS } from '../../theme/typography.js';

const QR_TTL_SECONDS = 300; // 5 minutes

export default function QRScreen({ navigation }) {
  const { user } = useAuth();
  const [qrToken, setQrToken] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [noWallet, setNoWallet] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(QR_TTL_SECONDS);

  const timerRef = useRef(null);
  const pulseAnim = useRef(new Animated.Value(1)).current;

  // --- Pulse animation ---
  useEffect(() => {
    if (!qrToken) return;

    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.03,
          duration: 1200,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1200,
          useNativeDriver: true,
        }),
      ])
    );
    pulse.start();

    return () => pulse.stop();
  }, [qrToken, pulseAnim]);

  // --- Countdown timer ---
  useEffect(() => {
    if (!qrToken) return;

    timerRef.current = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timerRef.current);
          setQrToken(null);
          setError('Tu QR ha expirado.');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [qrToken]);

  // --- Fetch QR token ---
  const fetchQR = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError('');
    setNoWallet(false);
    setQrToken(null);

    try {
      const data = await generateQR();
      if (data && data.success && data.qrToken) {
        setQrToken(data.qrToken);
        setSecondsLeft(QR_TTL_SECONDS);
      } else {
        setError('No se pudo generar el QR.');
      }
    } catch (err) {
      if (err.response && err.response.status === 404) {
        setNoWallet(true);
      } else {
        console.error('QR generation error:', err);
        setError(err.response?.data?.error || 'Error de conexión. Inténtalo de nuevo.');
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  // --- Format countdown ---
  const formatTime = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const countdownColor =
    secondsLeft <= 30
      ? COLORS.error
      : secondsLeft <= 60
      ? COLORS.warning
      : COLORS.success;

  const renderContent = () => {
    if (loading) {
      return (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Generando QR...</Text>
        </View>
      );
    }

    if (noWallet) {
      return (
        <View style={styles.centerBox}>
          <AppIcon name="credit-card-off-outline" size={58} color={COLORS.primary} style={styles.emptyIcon} />
          <Text style={styles.emptyTitle}>Sin billetera</Text>
          <Text style={styles.emptyMessage}>
            Deposita fondos primero para generar tu código QR de viaje.
          </Text>
          <TouchableOpacity
            style={styles.ctaButton}
            activeOpacity={0.8}
            onPress={() => navigation.navigate('Wallet', { screen: 'TopUp' })}
          >
            <Text style={styles.ctaButtonText}>RECARGAR AHORA</Text>
          </TouchableOpacity>
        </View>
      );
    }

    if (error) {
      return (
        <View style={styles.centerBox}>
          <AppIcon name="alert-circle-outline" size={58} color={COLORS.error} style={styles.emptyIcon} />
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity
            style={styles.refreshButton}
            activeOpacity={0.8}
            onPress={fetchQR}
          >
            <Text style={styles.refreshButtonText}>GENERAR NUEVO QR</Text>
          </TouchableOpacity>
        </View>
      );
    }

    if (qrToken) {
      return (
        <View style={styles.centerBox}>
          <Text style={styles.passengerName}>
            {user.displayName || user.email || 'Pasajero'}
          </Text>
          <Text style={styles.passengerSub}>Código de abordaje</Text>

          <Animated.View
            style={[
              styles.qrCard,
              { transform: [{ scale: pulseAnim }] },
            ]}
          >
            <QRCode
              value={qrToken}
              size={220}
              color="#000000"
              backgroundColor="#ffffff"
            />
          </Animated.View>

          <View style={styles.countdownContainer}>
            <View style={[styles.countdownDot, { backgroundColor: countdownColor }]} />
            <Text style={[styles.countdownText, { color: countdownColor }]}>
              Expira en {formatTime(secondsLeft)}
            </Text>
          </View>

          <TouchableOpacity
            style={styles.refreshButtonOutline}
            activeOpacity={0.7}
            onPress={fetchQR}
          >
            <AppIcon name="refresh" size={18} color={COLORS.primary} />
            <Text style={styles.refreshButtonOutlineText}>RENOVAR QR</Text>
          </TouchableOpacity>
        </View>
      );
    }

    return (
      <View style={styles.centerBox}>
        <AppIcon name="qrcode" size={120} color={COLORS.textSecondary} style={styles.emptyIcon} />
        <TouchableOpacity style={styles.ctaButton} activeOpacity={0.8} onPress={fetchQR}>
          <Text style={styles.ctaButtonText}>GENERAR QR</Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.brandHeader}>
        <Text style={styles.brandTitle}>RUTA</Text>
        <Text style={styles.screenTitle}>Código QR</Text>
      </View>
      {renderContent()}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    paddingHorizontal: 24,
    paddingTop: 24,
  },
  brandHeader: {
    alignItems: 'center',
    marginBottom: 16,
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
  centerBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingBottom: 48,
  },
  loadingText: {
    marginTop: 16,
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 14,
    color: COLORS.textSecondary,
  },
  emptyIcon: {
    marginBottom: 16,
  },
  emptyTitle: {
    fontFamily: FONTS.families.fredokaBold,
    fontSize: 18,
    color: '#000000',
    marginBottom: 8,
  },
  emptyMessage: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
    paddingHorizontal: 16,
  },
  ctaButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 8,
    paddingVertical: 14,
    paddingHorizontal: 32,
  },
  ctaButtonText: {
    color: '#ffffff',
    fontFamily: FONTS.families.fredokaMedium,
    fontSize: 14,
  },
  errorText: {
    color: COLORS.error,
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 24,
    paddingHorizontal: 16,
  },
  passengerName: {
    fontFamily: FONTS.families.fredokaSemiBold,
    fontSize: 18,
    color: '#000000',
    marginBottom: 4,
  },
  passengerSub: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 13,
    color: COLORS.textSecondary,
    marginBottom: 28,
  },
  qrCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 3,
    marginBottom: 24,
  },
  countdownContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
  },
  countdownDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
  },
  countdownText: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 14,
  },
  refreshButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 8,
    paddingVertical: 14,
    paddingHorizontal: 32,
  },
  refreshButtonText: {
    color: '#ffffff',
    fontFamily: FONTS.families.fredokaMedium,
    fontSize: 14,
  },
  refreshButtonOutline: {
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 28,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  refreshButtonOutlineText: {
    color: COLORS.primary,
    fontFamily: FONTS.families.fredokaMedium,
    fontSize: 13,
  },
});
