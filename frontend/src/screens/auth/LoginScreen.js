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
} from 'react-native';
import { useAuth } from '../../context/AuthContext.js';
import { checkIsDriver, loginUser, logoutUser } from '../../services/auth.service.js';
import { COLORS } from '../../theme/colors.js';
import { FONTS } from '../../theme/typography.js';

export default function LoginScreen({ navigation }) {
  const { role, setRole, setPendingDriverRegistration } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async () => {
    if (!email.trim() || !password.trim()) {
      setError('Por favor, ingresa tu correo y contraseña.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const credential = await loginUser(email.trim(), password);
      const accountIsDriver = await checkIsDriver(credential.user.uid);

      // The selector is an access gate, not a cosmetic preference. A driver
      // cannot enter the passenger experience (or vice versa) with the same
      // credentials; server APIs enforce the same roles independently.
      if (accountIsDriver !== isDriver) {
        await logoutUser();
        setError(accountIsDriver
          ? 'Esta cuenta es de chofer. Inicia sesión como chofer.'
          : 'Esta cuenta es de cliente. Inicia sesión como cliente.');
      }
    } catch (err) {
      console.error(err);
      let errorMsg = 'Ocurrió un error al iniciar sesión. Inténtalo de nuevo.';
      if (err.code === 'auth/invalid-email') {
        errorMsg = 'El correo electrónico no es válido.';
      } else if (
        err.code === 'auth/user-not-found' ||
        err.code === 'auth/wrong-password' ||
        err.code === 'auth/invalid-credential'
      ) {
        errorMsg = 'Correo o contraseña incorrectos.';
      }
      setError(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  const toggleRole = () => {
    if (role === 'driver') {
      setRole('passenger');
      setPendingDriverRegistration(false);
    } else {
      setRole('driver');
      setPendingDriverRegistration(true);
    }
    setError('');
  };

  const isDriver = role === 'driver';

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardView}
      >
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          {/* Brand Header */}
          <View style={styles.brandHeader}>
            <Text style={styles.brandTitle}>RUTA</Text>
            <View style={styles.roleContainer}>
              <Text style={styles.roleLabel}>{isDriver ? 'Chofer' : 'Cliente'}</Text>
            </View>
          </View>

          {/* Copy Title Section */}
          <View style={styles.titleSection}>
            <Text style={styles.screenTitle}>Inicio de sesión</Text>
            <Text style={styles.screenSubtitle}>¡Bienvenido/a!</Text>
          </View>

          {/* Form Fields */}
          <View style={styles.formContainer}>
            <View style={styles.fieldContainer}>
              <TextInput
                style={styles.input}
                placeholder="Email / Número de teléfono"
                placeholderTextColor={COLORS.textSecondary}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>

            <View style={styles.fieldContainer}>
              <TextInput
                style={styles.input}
                placeholder="Contraseña"
                placeholderTextColor={COLORS.textSecondary}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>

            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            {/* Switch to Register Pill Link */}
            <TouchableOpacity
              style={styles.registerLinkPill}
              activeOpacity={0.7}
              onPress={() => navigation.navigate('Register')}
            >
              <Text style={styles.registerLinkText}>Registrate aquí</Text>
            </TouchableOpacity>

            {/* Submit Button */}
            <TouchableOpacity
              style={[styles.primaryButton, loading && styles.buttonDisabled]}
              activeOpacity={0.8}
              onPress={handleLogin}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <Text style={styles.primaryButtonText}>Continuar</Text>
              )}
            </TouchableOpacity>

            {/* Divider "o" */}
            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>o</Text>
              <View style={styles.dividerLine} />
            </View>

            {/* Iniciar sesión como chofer/cliente Switch Pill */}
            <TouchableOpacity
              style={styles.switchRolePill}
              activeOpacity={0.8}
              onPress={toggleRole}
            >
              <Text style={styles.switchRolePillText}>
                {isDriver ? 'Iniciar sesión como cliente' : 'Iniciar sesión como chofer'}
              </Text>
            </TouchableOpacity>

            {/* Forgot password */}
            <TouchableOpacity style={styles.forgotPasswordButton} activeOpacity={0.7}>
              <Text style={styles.forgotPasswordText}>¿Olvidaste tu contraseña?</Text>
            </TouchableOpacity>

            {/* Terms Footer */}
            <Text style={styles.termsFooterText}>
              Al hacer clic en continuar, aceptas nuestros Términos de servicio y Política de privacidad.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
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
    justifyContent: 'center',
    paddingVertical: 32,
  },
  brandHeader: {
    alignItems: 'center',
    marginBottom: 24,
  },
  brandTitle: {
    fontFamily: FONTS.families.fredokaBold,
    fontSize: 28,
    color: '#000000',
    letterSpacing: -1,
  },
  roleContainer: {
    marginTop: 4,
  },
  roleLabel: {
    fontFamily: FONTS.families.fredokaSemiBold,
    fontSize: 16,
    color: COLORS.primary,
  },
  titleSection: {
    alignItems: 'center',
    marginBottom: 32,
  },
  screenTitle: {
    fontFamily: FONTS.families.fredokaSemiBold,
    fontSize: 16,
    color: '#000000',
    marginBottom: 4,
  },
  screenSubtitle: {
    fontFamily: FONTS.families.fredokaRegular,
    fontSize: 14,
    color: '#000000',
  },
  formContainer: {
    alignItems: 'center',
    width: '100%',
  },
  fieldContainer: {
    width: '100%',
    height: 48,
    backgroundColor: '#ffffff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    paddingHorizontal: 16,
    marginBottom: 16,
    justifyContent: 'center',
  },
  input: {
    fontSize: 14,
    color: '#000000',
    width: '100%',
    padding: 0,
  },
  errorText: {
    color: COLORS.error,
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 12,
    alignSelf: 'flex-start',
    marginBottom: 12,
  },
  registerLinkPill: {
    borderWidth: 1,
    borderColor: '#e6e6e6',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 6,
    alignSelf: 'center',
    marginBottom: 24,
    backgroundColor: '#ffffff',
  },
  registerLinkText: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 14,
    color: COLORS.primary,
    textDecorationLine: 'underline',
  },
  primaryButton: {
    width: '100%',
    height: 48,
    backgroundColor: COLORS.primary,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  primaryButtonText: {
    fontFamily: FONTS.families.fredokaMedium,
    fontSize: 14,
    color: '#ffffff',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    marginVertical: 16,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#e6e6e6',
  },
  dividerText: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 14,
    color: COLORS.textSecondary,
    marginHorizontal: 12,
  },
  switchRolePill: {
    borderWidth: 1,
    borderColor: '#e6e6e6',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    alignSelf: 'center',
    marginBottom: 24,
    backgroundColor: '#ffffff',
  },
  switchRolePillText: {
    fontFamily: FONTS.families.fredokaRegular,
    fontSize: 14,
    color: '#000000',
  },
  forgotPasswordButton: {
    marginBottom: 24,
  },
  forgotPasswordText: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 12,
    color: '#928a8a',
    textAlign: 'center',
  },
  termsFooterText: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 11,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 16,
    paddingHorizontal: 16,
  },
});
