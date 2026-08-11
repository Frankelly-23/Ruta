import React, { useState, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '../../firebase/config.js';
import { useAuth } from '../../context/AuthContext.js';
import AppIcon from '../../components/AppIcon.js';
import { COLORS } from '../../theme/colors.js';
import { FONTS } from '../../theme/typography.js';

export default function ProfileScreen() {
  const { user, logout } = useAuth();
  const [earnings, setEarnings] = useState(0);
  const [loading, setLoading] = useState(true);

  const fetchEarnings = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const tripsRef = collection(db, 'trips');
      const q = query(tripsRef, where('choferId', '==', user.uid));
      const querySnapshot = await getDocs(q);

      let total = 0;
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        total += data.fareAmount || 0;
      });

      setEarnings(total);
    } catch (err) {
      console.error('Error fetching driver earnings in ProfileScreen:', err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      fetchEarnings();
    }, [fetchEarnings])
  );

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Brand Header */}
        <View style={styles.brandHeader}>
          <Text style={styles.brandTitle}>RUTA</Text>
          <Text style={styles.screenTitle}>Mi Perfil</Text>
        </View>

        {/* User Info Avatar Section */}
        <View style={styles.avatarSection}>
          <View style={styles.avatarCircle}>
            <AppIcon name="bus" size={48} color={COLORS.primary} />
          </View>
          <Text style={styles.userName}>{user?.displayName || 'Chofer de RUTA'}</Text>
          <Text style={styles.userRole}>chofer</Text>
          <Text style={styles.userDetail}>{user?.email}</Text>
        </View>

        {/* Box 1: Saldo Disponible */}
        <View style={styles.profileBox}>
          <View style={styles.boxHeaderRow}>
            <Text style={styles.boxTitle}>Saldo disponible</Text>
            <TouchableOpacity activeOpacity={0.7}>
              <Text style={styles.boxLink}>Retirar</Text>
            </TouchableOpacity>
          </View>
          {loading ? (
            <ActivityIndicator size="small" color="#ffffff" style={styles.loader} />
          ) : (
            <Text style={styles.boxAmount}>RD$ {earnings.toFixed(2)}</Text>
          )}
        </View>

        {/* Box 2: Historial de pagos */}
        <View style={styles.profileBox}>
          <Text style={styles.boxTitle}>Historial de pagos</Text>
          <Text style={styles.boxSubtext}>No hay pagos registrados</Text>
          <TouchableOpacity style={styles.boxActionBtn} activeOpacity={0.8}>
            <Text style={styles.boxActionBtnText}>+ Agregar método de retiro</Text>
          </TouchableOpacity>
        </View>

        {/* Logout Button */}
        <TouchableOpacity style={styles.logoutButton} activeOpacity={0.8} onPress={logout}>
          <Text style={styles.logoutButtonText}>Cerrar Sesión</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    paddingTop: 24,
  },
  scrollContent: {
    paddingHorizontal: 24,
    paddingBottom: 32,
    alignItems: 'center',
  },
  brandHeader: {
    alignItems: 'center',
    marginBottom: 28,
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
  avatarSection: {
    alignItems: 'center',
    marginBottom: 32,
  },
  avatarCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  userName: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 18,
    color: '#000000',
    marginBottom: 2,
    textAlign: 'center',
  },
  userRole: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 14,
    color: COLORS.primary,
    marginBottom: 4,
    textAlign: 'center',
    textTransform: 'lowercase',
  },
  userDetail: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  profileBox: {
    width: '100%',
    backgroundColor: COLORS.primary,
    borderRadius: 20,
    padding: 24,
    marginBottom: 20,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 3,
  },
  boxHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  boxTitle: {
    fontFamily: FONTS.families.fredokaMedium,
    fontSize: 18,
    color: '#ffffff',
  },
  boxLink: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 13,
    color: '#ffffff',
    textDecorationLine: 'underline',
  },
  boxAmount: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 32,
    color: '#ffffff',
    marginTop: 8,
  },
  boxSubtext: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.7)',
    marginVertical: 12,
  },
  boxActionBtn: {
    marginTop: 8,
    alignSelf: 'center',
  },
  boxActionBtnText: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 13,
    color: '#ffffff',
    fontWeight: 'bold',
  },
  loader: {
    marginVertical: 12,
    alignSelf: 'flex-start',
  },
  logoutButton: {
    width: '100%',
    height: 48,
    borderWidth: 1.5,
    borderColor: COLORS.error,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
    backgroundColor: '#ffffff',
  },
  logoutButtonText: {
    fontFamily: FONTS.families.fredokaMedium,
    color: COLORS.error,
    fontSize: 14,
  },
});
