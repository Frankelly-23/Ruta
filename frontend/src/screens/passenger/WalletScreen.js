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
import { useAuth } from '../../context/AuthContext.js';
import { getBalance, getTransactions } from '../../services/wallet.service.js';
import AppIcon from '../../components/AppIcon.js';
import { COLORS } from '../../theme/colors.js';
import { FONTS } from '../../theme/typography.js';

const formatDate = (isoString) => {
  if (!isoString) return '';
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return isoString;
    return d.toLocaleString('es-DO', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch (e) {
    return isoString;
  }
};

export default function WalletScreen({ navigation }) {
  const { user } = useAuth();
  const [balance, setBalance] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [transactions, setTransactions] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [historyError, setHistoryError] = useState('');

  const fetchData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setLoadingHistory(true);
    setError('');
    setHistoryError('');

    try {
      const balanceData = await getBalance();
      if (balanceData && balanceData.success) {
        setBalance(balanceData.balance);
      } else {
        setError('No se pudo obtener el balance.');
      }
    } catch (err) {
      console.error('Error fetching balance:', err);
      setError('Error de conexión al obtener el balance.');
    } finally {
      setLoading(false);
    }

    try {
      const txData = await getTransactions();
      if (txData && txData.success) {
        setTransactions(txData.transactions || []);
      } else {
        setHistoryError('No se pudo obtener el historial.');
      }
    } catch (err) {
      console.error('Error fetching transaction history:', err);
      setHistoryError('Error al cargar el historial de pagos.');
    } finally {
      setLoadingHistory(false);
    }
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      fetchData();
    }, [fetchData])
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.brandHeader}>
        <Text style={styles.brandTitle}>RUTA</Text>
        <Text style={styles.screenTitle}>Billetera</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.balanceCard}>
          <Text style={styles.cardLabel}>Tu Balance</Text>
          {loading ? (
            <ActivityIndicator size="large" color={COLORS.primary} style={styles.loader} />
          ) : error ? (
            <Text style={styles.errorText}>{error}</Text>
          ) : (
            <Text style={styles.balanceText}>RD$ {balance.toFixed(2)}</Text>
          )}
        </View>

        <TouchableOpacity
          style={styles.button}
          activeOpacity={0.8}
          onPress={() => navigation.navigate('TopUp')}
        >
          <Text style={styles.buttonText}>RECARGAR SALDO</Text>
        </TouchableOpacity>

        {!loading && !error && balance === 0 && (
          <View style={styles.hintRow}>
            <AppIcon name="bus" size={18} color={COLORS.textSecondary} />
            <Text style={styles.hintText}>Recarga tu saldo para empezar a viajar</Text>
          </View>
        )}

        <View style={styles.historyCard}>
          <View style={styles.historyHeaderRow}>
            <Text style={styles.historyTitle}>Historial de Pagos y Recargas</Text>
          </View>

          {loadingHistory ? (
            <ActivityIndicator size="small" color={COLORS.primary} style={styles.historyLoader} />
          ) : historyError ? (
            <Text style={styles.historyErrorText}>{historyError}</Text>
          ) : transactions.length === 0 ? (
            <View style={styles.historyBodyRow}>
              <AppIcon name="history" size={20} color={COLORS.textSecondary} />
              <Text style={styles.historyEmptyText}>No hay movimientos registrados</Text>
            </View>
          ) : (
            <View style={styles.transactionsList}>
              {transactions.map((item, idx) => {
                const isDeposit = item.type === 'deposit';
                const isFare = item.type === 'fare';
                const amountVal = Number(item.amount || 0);

                return (
                  <View
                    key={item.id || idx}
                    style={[
                      styles.txItem,
                      idx < transactions.length - 1 && styles.txItemBorder,
                    ]}
                  >
                    <View
                      style={[
                        styles.txIconBg,
                        isDeposit ? styles.txIconBgDeposit : styles.txIconBgFare,
                      ]}
                    >
                      <AppIcon
                        name={isDeposit ? 'wallet-plus-outline' : 'bus'}
                        size={18}
                        color={isDeposit ? '#16a34a' : COLORS.primary}
                      />
                    </View>

                    <View style={styles.txInfo}>
                      <Text style={styles.txTitle}>
                        {isDeposit ? 'Recarga de Saldo' : isFare ? 'Pago de Pasaje' : 'Movimiento'}
                      </Text>
                      <Text style={styles.txSubtitle}>
                        {formatDate(item.timestamp)}
                      </Text>
                    </View>

                    <Text
                      style={[
                        styles.txAmount,
                        isDeposit ? styles.txAmountDeposit : styles.txAmountFare,
                      ]}
                    >
                      {isDeposit ? `+RD$ ${amountVal.toFixed(2)}` : `-RD$ ${Math.abs(amountVal).toFixed(2)}`}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}
        </View>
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
  scrollContent: {
    paddingHorizontal: 24,
    justifyContent: 'flex-start',
    alignItems: 'center',
    paddingTop: 24,
    paddingBottom: 48,
  },
  balanceCard: {
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 20,
    paddingVertical: 36,
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  cardLabel: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 13,
    color: COLORS.textSecondary,
    marginBottom: 12,
  },
  balanceText: {
    fontFamily: FONTS.families.fredokaBold,
    fontSize: 32,
    color: '#000000',
  },
  loader: {
    marginVertical: 10,
  },
  errorText: {
    color: COLORS.error,
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 14,
    textAlign: 'center',
  },
  button: {
    width: '100%',
    height: 48,
    backgroundColor: COLORS.primary,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  buttonText: {
    color: '#ffffff',
    fontFamily: FONTS.families.fredokaMedium,
    fontSize: 14,
  },
  hintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    marginBottom: 24,
  },
  hintText: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 13,
    textAlign: 'center',
  },
  historyCard: {
    width: '100%',
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 20,
    marginTop: 8,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  historyHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  historyTitle: {
    fontFamily: FONTS.families.fredokaMedium,
    fontSize: 16,
    color: COLORS.primary,
  },
  historyBodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
  },
  historyEmptyText: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  historyLoader: {
    paddingVertical: 16,
  },
  historyErrorText: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 13,
    color: COLORS.error,
    textAlign: 'center',
    paddingVertical: 12,
  },
  transactionsList: {
    width: '100%',
  },
  txItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
  },
  txItemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  txIconBg: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  txIconBgDeposit: {
    backgroundColor: '#f0fdf4',
  },
  txIconBgFare: {
    backgroundColor: '#f1f2fa',
  },
  txInfo: {
    flex: 1,
  },
  txTitle: {
    fontFamily: FONTS.families.fredokaMedium,
    fontSize: 14,
    color: '#000000',
  },
  txSubtitle: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  txAmount: {
    fontFamily: FONTS.families.fredokaBold,
    fontSize: 14,
  },
  txAmountDeposit: {
    color: '#16a34a',
  },
  txAmountFare: {
    color: COLORS.primary,
  },
});
