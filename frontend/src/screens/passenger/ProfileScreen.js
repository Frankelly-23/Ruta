import React, { useState, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../../context/AuthContext.js';
import { getTransactions } from '../../services/wallet.service.js';
import AppIcon from '../../components/AppIcon.js';
import { COLORS } from '../../theme/colors.js';
import { FONTS } from '../../theme/typography.js';

const formatTimeSince = (dateString) => {
  if (!dateString) return '—';
  const created = new Date(dateString);
  if (isNaN(created.getTime())) return '—';

  const now = new Date();
  const diffMs = now - created;
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays < 1) return 'Hoy';
  if (diffDays === 1) return '1 día';
  if (diffDays < 30) return `${diffDays} días`;

  const diffMonths = Math.floor(diffDays / 30);
  if (diffMonths === 1) return '1 mes';
  if (diffMonths < 12) return `${diffMonths} meses`;

  const diffYears = Math.floor(diffMonths / 12);
  const remainingMonths = diffMonths % 12;
  if (remainingMonths === 0) return `${diffYears} año${diffYears > 1 ? 's' : ''}`;
  return `${diffYears} año${diffYears > 1 ? 's' : ''}, ${remainingMonths} mes${remainingMonths > 1 ? 'es' : ''}`;
};

export default function ProfileScreen() {
  const { user, logout } = useAuth();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    totalTrips: 0,
    totalSpent: 0,
    totalRecharges: 0,
    totalRecharged: 0,
    lastTrip: null,
  });

  const fetchProfileData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [txRes] = await Promise.all([
        getTransactions().catch(() => ({ transactions: [] })),
      ]);

      const transactions = txRes.transactions || [];
      let totalTrips = 0;
      let totalSpent = 0;
      let totalRecharges = 0;
      let totalRecharged = 0;
      let lastTrip = null;

      for (const tx of transactions) {
        if (tx.type === 'fare') {
          totalTrips++;
          totalSpent += Math.abs(tx.amount || 0);
          if (!lastTrip || new Date(tx.timestamp) > new Date(lastTrip)) {
            lastTrip = tx.timestamp;
          }
        } else if (tx.type === 'deposit') {
          totalRecharges++;
          totalRecharged += tx.amount || 0;
        }
      }

      setStats({ totalTrips, totalSpent, totalRecharges, totalRecharged, lastTrip });
    } catch (err) {
      console.error('Error fetching profile data:', err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      fetchProfileData();
    }, [fetchProfileData])
  );

  const memberSince = user?.metadata?.creationTime
    ? formatTimeSince(user.metadata.creationTime)
    : '—';

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Brand Header */}
        <View style={styles.brandHeader}>
          <Text style={styles.brandTitle}>RUTA</Text>
          <Text style={styles.screenTitle}>Mi Perfil</Text>
        </View>

        {/* User Email */}
        <Text style={styles.userEmail}>{user?.email}</Text>

        {/* Stats Grid */}
        <View style={styles.statsGrid}>
          <View style={styles.statCard}>
            <View style={[styles.statIconCircle, { backgroundColor: 'rgba(14, 8, 87, 0.08)' }]}>
              <AppIcon name="bus" size={22} color={COLORS.primary} />
            </View>
            <Text style={styles.statValue}>{loading ? '—' : stats.totalTrips}</Text>
            <Text style={styles.statLabel}>Viajes</Text>
          </View>

          <View style={styles.statCard}>
            <View style={[styles.statIconCircle, { backgroundColor: 'rgba(220, 38, 38, 0.08)' }]}>
              <AppIcon name="cash-minus" size={22} color={COLORS.error} />
            </View>
            <Text style={styles.statValue}>{loading ? '—' : `RD$ ${stats.totalSpent.toFixed(0)}`}</Text>
            <Text style={styles.statLabel}>Total gastado</Text>
          </View>

          <View style={styles.statCard}>
            <View style={[styles.statIconCircle, { backgroundColor: 'rgba(0, 168, 107, 0.08)' }]}>
              <AppIcon name="cash-plus" size={22} color={COLORS.success} />
            </View>
            <Text style={styles.statValue}>{loading ? '—' : stats.totalRecharges}</Text>
            <Text style={styles.statLabel}>Recargas</Text>
          </View>

          <View style={styles.statCard}>
            <View style={[styles.statIconCircle, { backgroundColor: 'rgba(245, 158, 11, 0.08)' }]}>
              <AppIcon name="calendar-clock" size={22} color={COLORS.warning} />
            </View>
            <Text style={styles.statValue}>{loading ? '—' : memberSince}</Text>
            <Text style={styles.statLabel}>Miembro desde</Text>
          </View>
        </View>

        {/* Activity Summary Card */}
        <View style={styles.activityCard}>
          <Text style={styles.activityTitle}>Resumen de actividad</Text>

          <View style={styles.activityRow}>
            <Text style={styles.activityLabel}>Total recargado</Text>
            <Text style={styles.activityValue}>
              {loading ? '—' : `RD$ ${stats.totalRecharged.toFixed(2)}`}
            </Text>
          </View>

          <View style={styles.divider} />

          <View style={styles.activityRow}>
            <Text style={styles.activityLabel}>Promedio por viaje</Text>
            <Text style={styles.activityValue}>
              {loading || stats.totalTrips === 0
                ? '—'
                : `RD$ ${(stats.totalSpent / stats.totalTrips).toFixed(2)}`}
            </Text>
          </View>

          <View style={styles.divider} />

          <View style={styles.activityRow}>
            <Text style={styles.activityLabel}>Último viaje</Text>
            <Text style={styles.activityValue}>
              {loading || !stats.lastTrip
                ? 'Sin viajes'
                : new Date(stats.lastTrip).toLocaleDateString('es-DO', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}
            </Text>
          </View>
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
    paddingBottom: 40,
    alignItems: 'center',
  },
  brandHeader: {
    alignItems: 'center',
    marginBottom: 24,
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

  // User Email
  userEmail: {
    fontFamily: FONTS.families.fredokaMedium,
    fontSize: 16,
    color: '#000000',
    textAlign: 'center',
    marginBottom: 24,
  },

  // Stats Grid (2x2)
  statsGrid: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  statCard: {
    width: '48%',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 1,
  },
  statIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  statValue: {
    fontFamily: FONTS.families.fredokaBold,
    fontSize: 16,
    color: '#000000',
    textAlign: 'center',
    marginBottom: 2,
  },
  statLabel: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 12,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },

  // Activity Summary Card
  activityCard: {
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 24,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 1,
  },
  activityTitle: {
    fontFamily: FONTS.families.fredokaMedium,
    fontSize: 16,
    color: '#000000',
    marginBottom: 16,
  },
  activityRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
  },
  activityLabel: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  activityValue: {
    fontFamily: FONTS.families.fredokaMedium,
    fontSize: 14,
    color: '#000000',
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
  },

  // Logout
  logoutButton: {
    width: '100%',
    height: 48,
    borderWidth: 1.5,
    borderColor: COLORS.error,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
  },
  logoutButtonText: {
    fontFamily: FONTS.families.fredokaMedium,
    color: COLORS.error,
    fontSize: 14,
  },
});
