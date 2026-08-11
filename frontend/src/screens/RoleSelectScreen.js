import React from 'react';
import { StyleSheet, Text, View, TouchableOpacity, SafeAreaView } from 'react-native';
import { useAuth } from '../context/AuthContext.js';
import AppIcon from '../components/AppIcon.js';
import { COLORS } from '../theme/colors.js';
import { FONTS } from '../theme/typography.js';

export default function RoleSelectScreen({ navigation }) {
  const { setRole, setPendingDriverRegistration } = useAuth();

  const selectPassenger = () => {
    setPendingDriverRegistration(false);
    setRole('passenger');
    navigation.navigate('Login');
  };

  const selectDriver = () => {
    setPendingDriverRegistration(true);
    setRole('driver');
    navigation.navigate('Login');
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <View style={styles.headerContainer}>
          <Text style={styles.title}>RUTA</Text>
          <Text style={styles.subtitle}>¿Cómo quieres usar la app?</Text>
        </View>

        <View style={styles.cardsContainer}>
          <TouchableOpacity
            style={[styles.card, styles.passengerCard]}
            activeOpacity={0.855}
            onPress={selectPassenger}
          >
            <View style={[styles.cardIcon, styles.passengerIcon]}>
              <AppIcon name="account" size={34} color={COLORS.primary} />
            </View>
            <View style={styles.cardTextContainer}>
              <Text style={styles.cardTitle}>Soy Pasajero</Text>
              <Text style={styles.cardSubtitle}>Paga tu viaje con QR</Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.card, styles.driverCard]}
            activeOpacity={0.855}
            onPress={selectDriver}
          >
            <View style={[styles.cardIcon, styles.driverIcon]}>
              <AppIcon name="bus" size={34} color={COLORS.success} />
            </View>
            <View style={styles.cardTextContainer}>
              <Text style={styles.cardTitle}>Soy Chofer</Text>
              <Text style={styles.cardSubtitle}>Cobra pasajes escaneando</Text>
            </View>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    justifyContent: 'center',
  },
  headerContainer: {
    alignItems: 'center',
    marginBottom: 48,
  },
  title: {
    fontFamily: FONTS.families.fredokaBold,
    fontSize: FONTS.sizes.hero,
    color: COLORS.primary,
    marginBottom: 8,
  },
  subtitle: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: FONTS.sizes.md,
    color: COLORS.textSecondary,
  },
  cardsContainer: {
    gap: 20,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 24,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  passengerCard: {
    borderLeftWidth: 6,
    borderLeftColor: COLORS.primary,
  },
  driverCard: {
    borderLeftWidth: 6,
    borderLeftColor: COLORS.success,
  },
  cardIcon: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 20,
  },
  passengerIcon: {
    backgroundColor: '#efeff7',
  },
  driverIcon: {
    backgroundColor: '#e8f7f1',
  },
  cardTextContainer: {
    flex: 1,
  },
  cardTitle: {
    fontFamily: FONTS.families.fredokaSemiBold,
    fontSize: FONTS.sizes.lg,
    color: COLORS.text,
    marginBottom: 4,
  },
  cardSubtitle: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: FONTS.sizes.sm,
    color: COLORS.textSecondary,
  },
});
