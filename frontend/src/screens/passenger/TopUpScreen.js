import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  SafeAreaView,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TouchableWithoutFeedback,
  Keyboard,
} from 'react-native';
import { useAuth } from '../../context/AuthContext.js';
import AppIcon from '../../components/AppIcon.js';
import { createPayment } from '../../services/wallet.service.js';
import { COLORS } from '../../theme/colors.js';
import { FONTS } from '../../theme/typography.js';

const PRESET_AMOUNTS = [25, 50, 100, 200];

export default function TopUpScreen({ navigation }) {
  const { user } = useAuth();
  const [selectedPreset, setSelectedPreset] = useState(50);
  const [customAmount, setCustomAmount] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handlePresetSelect = (amount) => {
    setSelectedPreset(amount);
    setCustomAmount('');
    setError('');
  };

  const handleCustomAmountChange = (text) => {
    const cleanText = text.replace(/[^0-9]/g, '');
    setCustomAmount(cleanText);
    if (cleanText) {
      setSelectedPreset(null);
    }
    setError('');
  };

  const getFinalAmount = () => {
    if (customAmount) {
      return parseInt(customAmount, 10) || 0;
    }
    return selectedPreset || 0;
  };

  const handleContinuePayment = async () => {
    const amount = getFinalAmount();
    if (amount <= 0) {
      setError('Por favor, ingresa o selecciona un monto válido.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const data = await createPayment(amount);
      if (data && data.success && data.azulPaymentUrl) {
        navigation.navigate('PaymentWebView', {
          azulPaymentUrl: data.azulPaymentUrl,
          orderNumber: data.orderNumber,
          amount: amount,
        });
      } else {
        setError('No se pudo generar la orden de pago.');
      }
    } catch (err) {
      console.error(err);
      setError('Error al conectar con la pasarela de pago. Inténtalo de nuevo.');
    } finally {
      setLoading(false);
    }
  };

  const finalAmount = getFinalAmount();
  const isButtonDisabled = loading || finalAmount <= 0;

  return (
    <SafeAreaView style={styles.container}>
      <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.keyboardView}
        >
          <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
            <View style={styles.headerContainer}>
              <TouchableOpacity style={styles.backButton} activeOpacity={0.7} onPress={() => navigation.goBack()}>
                <AppIcon name="arrow-left" size={20} color={COLORS.primary} />
                <Text style={styles.backButtonText}>Volver</Text>
              </TouchableOpacity>
              <Text style={styles.screenTitle}>Recargar Saldo</Text>
            </View>

            <View style={styles.bodyCenterContainer}>
              <View style={styles.formContainer}>
                <Text style={styles.sectionLabel}>Selecciona un monto:</Text>
                <View style={styles.presetGrid}>
                  {PRESET_AMOUNTS.map((amount) => {
                    const isSelected = selectedPreset === amount;
                    return (
                      <TouchableOpacity
                        key={amount}
                        style={[
                          styles.presetCard,
                          isSelected && styles.presetCardSelected,
                        ]}
                        activeOpacity={0.8}
                        onPress={() => handlePresetSelect(amount)}
                      >
                        <Text
                          style={[
                            styles.presetText,
                            isSelected && styles.presetTextSelected,
                          ]}
                        >
                          RD$ {amount}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={styles.sectionLabel}>O ingresa otro monto:</Text>
                <View style={styles.inputContainer}>
                  <Text style={styles.currencyPrefix}>RD$</Text>
                  <TextInput
                    style={styles.customInput}
                    placeholder="Ej: 150"
                    placeholderTextColor={COLORS.textSecondary}
                    value={customAmount}
                    onChangeText={handleCustomAmountChange}
                    keyboardType="numeric"
                    maxLength={6}
                  />
                </View>

                {error ? <Text style={styles.errorText}>{error}</Text> : null}

                <TouchableOpacity
                  style={[styles.button, isButtonDisabled && styles.buttonDisabled]}
                  activeOpacity={0.8}
                  onPress={handleContinuePayment}
                  disabled={isButtonDisabled}
                >
                  {loading ? (
                    <ActivityIndicator color="#ffffff" />
                  ) : (
                    <Text style={styles.buttonText}>
                      Pagar RD$ {finalAmount}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </TouchableWithoutFeedback>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingVertical: 24,
  },
  headerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 32,
    position: 'relative',
    justifyContent: 'center',
    width: '100%',
  },
  backButton: {
    position: 'absolute',
    left: 0,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  backButtonText: {
    fontFamily: FONTS.families.fredokaMedium,
    color: COLORS.primary,
    fontSize: 14,
  },
  screenTitle: {
    fontFamily: FONTS.families.fredokaBold,
    fontSize: 18,
    color: '#000000',
  },
  bodyCenterContainer: {
    flex: 1,
    justifyContent: 'center',
    paddingBottom: 32,
  },
  formContainer: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  sectionLabel: {
    fontFamily: FONTS.families.fredokaMedium,
    fontSize: 14,
    color: COLORS.primary,
    marginBottom: 12,
    marginTop: 8,
  },
  presetGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 24,
    justifyContent: 'center',
  },
  presetCard: {
    width: '46%',
    backgroundColor: '#ffffff',
    borderRadius: 8,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  presetCardSelected: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  presetText: {
    fontFamily: FONTS.families.fredokaMedium,
    fontSize: 16,
    color: '#000000',
  },
  presetTextSelected: {
    color: '#ffffff',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    paddingHorizontal: 16,
    marginBottom: 24,
    height: 48,
  },
  currencyPrefix: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 14,
    color: COLORS.textSecondary,
    marginRight: 8,
  },
  customInput: {
    flex: 1,
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 14,
    color: '#000000',
    height: '100%',
    padding: 0,
  },
  errorText: {
    color: COLORS.error,
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 12,
    marginBottom: 16,
  },
  button: {
    backgroundColor: COLORS.primary,
    borderRadius: 8,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  buttonText: {
    color: '#ffffff',
    fontFamily: FONTS.families.fredokaMedium,
    fontSize: 14,
  },
});
