import React, { useState, useEffect } from 'react';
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
  Alert,
} from 'react-native';
import { collection, query, where, getDocs, doc, getDoc } from 'firebase/firestore';
import { db } from '../../firebase/config.js';
import { useAuth } from '../../context/AuthContext.js';
import AppIcon from '../../components/AppIcon.js';
import { registerUser, registerDriver, logoutUser } from '../../services/auth.service.js';
import { COLORS } from '../../theme/colors.js';
import { FONTS } from '../../theme/typography.js';

// Regex patterns for validation (matching backend)
const FULL_NAME_REGEX = /^[a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s'\-\.]{3,100}$/;
const PLATE_REGEX = /^[A-Z]{1,2}\d{4,7}$/;
const ROUTE_REGEX = /^[a-zA-ZáéíóúÁÉÍÓÚñÑüÜ0-9\s'\-\.\/]{5,100}$/;

const FALLBACK_ROUTES = {
  'La Romana': [
    { name: 'Ruta A', vehicleType: 'carrito' },
    { name: 'Ruta B', vehicleType: 'carrito' },
    { name: 'Ruta C', vehicleType: 'guaguita' },
  ],
  'San Pedro': [
    { name: 'Ruta A', vehicleType: 'guaguita' },
    { name: 'Ruta B', vehicleType: 'guaguita' },
    { name: 'Ruta C', vehicleType: 'guaguita' },
  ]
};

export default function RegisterScreen({ navigation }) {
  const { role, setRole, setPendingDriverRegistration } = useAuth();
  
  // Base Auth credentials
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  
  // Driver specific fields
  const [fullName, setFullName] = useState('');
  const [vehiclePlate, setVehiclePlate] = useState('');
  const [city, setCity] = useState('La Romana');
  const [assignedRoute, setAssignedRoute] = useState('Ruta A');
  const [vehicleType, setVehicleType] = useState('carrito');
  const [routesList, setRoutesList] = useState(FALLBACK_ROUTES['La Romana']);
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const isDriverFlow = role === 'driver';

  // 1. Fetch routes from Firestore based on selected City
  useEffect(() => {
    if (!isDriverFlow) return;

    let active = true;
    const fetchRoutes = async () => {
      try {
        const q = query(collection(db, 'routes'), where('city', '==', city));
        const querySnapshot = await getDocs(q);
        const fetched = [];
        querySnapshot.forEach((doc) => {
          fetched.push(doc.data());
        });

        if (active) {
          if (fetched.length > 0) {
            fetched.sort((a, b) => a.name.localeCompare(b.name));
            setRoutesList(fetched);
            setAssignedRoute(fetched[0].name);
          } else {
            setRoutesList(FALLBACK_ROUTES[city]);
            setAssignedRoute(FALLBACK_ROUTES[city][0].name);
          }
        }
      } catch (err) {
        console.warn('Error fetching routes from Firestore:', err);
        if (active) {
          setRoutesList(FALLBACK_ROUTES[city]);
          setAssignedRoute(FALLBACK_ROUTES[city][0].name);
        }
      }
    };

    fetchRoutes();
    return () => {
      active = false;
    };
  }, [city, isDriverFlow]);

  // 2. Automatically derive Vehicle Type based on selected Route and City
  useEffect(() => {
    if (!isDriverFlow) return;

    const currentRouteObj = routesList.find(r => r.name === assignedRoute);
    if (currentRouteObj) {
      setVehicleType(currentRouteObj.vehicleType);
    } else {
      if (city === 'La Romana') {
        if (assignedRoute === 'Ruta C') {
          setVehicleType('guaguita');
        } else {
          setVehicleType('carrito');
        }
      } else {
        setVehicleType('guaguita');
      }
    }
  }, [assignedRoute, routesList, city, isDriverFlow]);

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

  const handleRegister = async () => {
    if (!email.trim() || !password.trim()) {
      setError('Por favor, ingresa un correo y contraseña.');
      return;
    }

    if (password.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    if (!isDriverFlow && password !== confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    let cleanFullName = '';
    let cleanPlate = '';
    let cleanRoute = '';

    if (isDriverFlow) {
      cleanFullName = fullName.trim();
      cleanPlate = vehiclePlate.replace(/[\s-]/g, '').toUpperCase();
      cleanRoute = assignedRoute.trim();

      if (!cleanFullName || !cleanPlate || !cleanRoute || !city) {
        setError('Por favor, completa todos los campos de chofer.');
        return;
      }

      if (!FULL_NAME_REGEX.test(cleanFullName)) {
        setError('El nombre completo debe tener entre 3 y 100 caracteres y solo contener letras.');
        return;
      }

      if (!PLATE_REGEX.test(cleanPlate)) {
        setError('Formato de placa inválido. Ej. A123456');
        return;
      }

      if (!ROUTE_REGEX.test(cleanRoute)) {
        setError('La ruta asignada no cumple con el formato de caracteres esperado.');
        return;
      }
    }

    setLoading(true);
    setError('');

    let createdUserCredential = null;
    try {
      if (isDriverFlow) {
        // 1. Pre-check if vehicle plate is already registered in Firestore
        const plateDocRef = doc(db, 'driver_plates', cleanPlate);
        const plateDocSnap = await getDoc(plateDocRef);
        if (plateDocSnap.exists()) {
          throw new Error(`La placa ${cleanPlate} ya está registrada en otra cuenta de chofer.`);
        }

        const qPlate = query(collection(db, 'drivers'), where('vehiclePlate', '==', cleanPlate));
        const qPlateSnap = await getDocs(qPlate);
        if (!qPlateSnap.empty) {
          throw new Error(`La placa ${cleanPlate} ya está registrada en otra cuenta de chofer.`);
        }
      }

      createdUserCredential = await registerUser(email.trim(), password);

      if (isDriverFlow) {
        try {
          await registerDriver(
            cleanFullName,
            cleanPlate,
            vehicleType,
            cleanRoute,
            city
          );
          setPendingDriverRegistration(false);
          setRole('driver');
        } catch (apiErr) {
          console.error('Backend driver registration failed:', apiErr);

          // ROLLBACK: Delete newly created Firebase Auth user if driver profile registration fails!
          if (createdUserCredential && createdUserCredential.user) {
            try {
              await createdUserCredential.user.delete();
              await logoutUser();
            } catch (deleteErr) {
              console.warn('Failed to rollback created auth user:', deleteErr);
            }
          }

          setPendingDriverRegistration(false);
          const serverError = apiErr.response?.data?.error || apiErr.message || 'Hubo un error al guardar los datos de chofer.';
          const customErr = new Error(serverError);
          customErr.response = apiErr.response;
          throw customErr;
        }
      }
    } catch (err) {
      console.error('Registration error caught:', err);
      let errorMsg = err.response?.data?.error || err.message || 'Ocurrió un error al crear la cuenta. Inténtalo de nuevo.';
      if (err.code === 'auth/invalid-email') {
        errorMsg = 'El correo electrónico no es válido.';
      } else if (err.code === 'auth/email-already-in-use') {
        errorMsg = 'El correo electrónico ya está registrado.';
      } else if (err.code === 'auth/weak-password') {
        errorMsg = 'La contraseña es demasiado débil.';
      }
      setError(errorMsg);
      Alert.alert('Error de Registro', errorMsg);
    } finally {
      setLoading(false);
    }
  };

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
              <Text style={styles.roleLabel}>{isDriverFlow ? 'Chofer' : 'Cliente'}</Text>
            </View>
          </View>

          {/* Copy Title Section */}
          <View style={styles.titleSection}>
            <Text style={styles.screenSubtitle}>¡Bienvenido/a!</Text>
          </View>

          {/* Form Fields */}
          <View style={styles.formContainer}>
            {/* Common Fields */}
            <View style={styles.fieldContainer}>
              <TextInput
                style={styles.input}
                placeholder="Email / Número de Teléfono"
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

            {!isDriverFlow && (
              <View style={styles.fieldContainer}>
                <TextInput
                  style={styles.input}
                  placeholder="Repetir Contraseña"
                  placeholderTextColor={COLORS.textSecondary}
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>
            )}

            {/* Driver Specific Fields */}
            {isDriverFlow && (
              <>
                <View style={styles.fieldContainer}>
                  <TextInput
                    style={styles.input}
                    placeholder="Nombre Completo"
                    placeholderTextColor={COLORS.textSecondary}
                    value={fullName}
                    onChangeText={setFullName}
                    autoCapitalize="words"
                    autoCorrect={false}
                  />
                </View>

                <View style={styles.fieldContainer}>
                  <TextInput
                    style={styles.input}
                    placeholder="Placa del Vehículo"
                    placeholderTextColor={COLORS.textSecondary}
                    value={vehiclePlate}
                    onChangeText={setVehiclePlate}
                    autoCapitalize="characters"
                    autoCorrect={false}
                  />
                </View>

                {/* City Selection */}
                <Text style={styles.sectionLabel}>Ciudad</Text>
                <View style={styles.selectorContainer}>
                  <TouchableOpacity
                    style={[
                      styles.selectorOption,
                      city === 'La Romana' && styles.selectorOptionSelected
                    ]}
                    activeOpacity={0.8}
                    onPress={() => setCity('La Romana')}
                  >
                    <Text style={[
                      styles.selectorText,
                      city === 'La Romana' && styles.selectorTextSelected
                    ]}>La Romana</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.selectorOption,
                      city === 'San Pedro' && styles.selectorOptionSelected
                    ]}
                    activeOpacity={0.8}
                    onPress={() => setCity('San Pedro')}
                  >
                    <Text style={[
                      styles.selectorText,
                      city === 'San Pedro' && styles.selectorTextSelected
                    ]}>San Pedro</Text>
                  </TouchableOpacity>
                </View>

                {/* Route Selection */}
                <Text style={styles.sectionLabel}>Ruta Asignada</Text>
                <View style={styles.selectorContainer}>
                  {routesList.map((route) => (
                    <TouchableOpacity
                      key={route.name}
                      style={[
                        styles.selectorOption,
                        assignedRoute === route.name && styles.selectorOptionSelected
                      ]}
                      activeOpacity={0.8}
                      onPress={() => setAssignedRoute(route.name)}
                    >
                      <Text style={[
                        styles.selectorText,
                        assignedRoute === route.name && styles.selectorTextSelected
                      ]}>{route.name}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {/* Derived Vehicle Type Badge */}
                <View style={styles.badgeContainer}>
                  <Text style={styles.badgeLabel}>Vehículo Autorizado:</Text>
                  <View style={[styles.badge, vehicleType === 'carrito' ? styles.badgeCarrito : styles.badgeGuaguita]}>
                    <AppIcon
                      name={vehicleType === 'carrito' ? 'car' : 'bus'}
                      size={18}
                      color={vehicleType === 'carrito' ? COLORS.primary : COLORS.success}
                    />
                    <Text style={styles.badgeText}>
                      {vehicleType === 'carrito' ? 'Carrito' : 'Guaguita'}
                    </Text>
                  </View>
                </View>
              </>
            )}

            {error ? (
              <View style={styles.errorBanner}>
                <AppIcon name="alert-circle-outline" size={20} color={COLORS.error} />
                <Text style={styles.errorBannerText}>{error}</Text>
              </View>
            ) : null}

            {/* Switch to Login Pill Link */}
            <TouchableOpacity
              style={styles.loginLinkPill}
              activeOpacity={0.7}
              onPress={() => navigation.navigate('Login')}
            >
              <Text style={styles.loginLinkText}>Inicia Sesión</Text>
            </TouchableOpacity>

            {/* Submit Button */}
            <TouchableOpacity
              style={[styles.primaryButton, loading && styles.buttonDisabled]}
              activeOpacity={0.8}
              onPress={handleRegister}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <Text style={styles.primaryButtonText}>Registrarse</Text>
              )}
            </TouchableOpacity>

            {/* Divider "o" */}
            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>o</Text>
              <View style={styles.dividerLine} />
            </View>

            {/* Registrarse como chofer/cliente Switch Pill */}
            <TouchableOpacity
              style={styles.switchRolePill}
              activeOpacity={0.8}
              onPress={toggleRole}
            >
              <Text style={styles.switchRolePillText}>
                {isDriverFlow ? 'Registrarse como cliente' : 'Registrarse como chofer'}
              </Text>
            </TouchableOpacity>

            {/* Terms Footer */}
            <Text style={styles.termsFooterText}>
              Al hacer clic en registrarse, aceptas nuestros Términos de servicio y Política de privacidad.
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
    marginBottom: 16,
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
    marginBottom: 24,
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
  sectionLabel: {
    fontFamily: FONTS.families.fredokaMedium,
    fontSize: 14,
    color: COLORS.primary,
    alignSelf: 'flex-start',
    marginTop: 8,
    marginBottom: 8,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fca5a5',
    borderRadius: 8,
    padding: 12,
    marginVertical: 12,
    width: '100%',
    gap: 8,
  },
  errorBannerText: {
    fontFamily: FONTS.families.fredokaMedium,
    fontSize: 13,
    color: COLORS.error,
    flex: 1,
  },
  errorText: {
    color: COLORS.error,
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 12,
    alignSelf: 'flex-start',
    marginBottom: 12,
  },
  loginLinkPill: {
    borderWidth: 1,
    borderColor: '#e6e6e6',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 6,
    alignSelf: 'center',
    marginBottom: 24,
    backgroundColor: '#ffffff',
  },
  loginLinkText: {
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
  termsFooterText: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 11,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 16,
    paddingHorizontal: 16,
  },
  selectorContainer: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
    width: '100%',
  },
  selectorOption: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  selectorOptionSelected: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  selectorText: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 14,
    color: '#000000',
  },
  selectorTextSelected: {
    color: '#ffffff',
  },
  badgeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    backgroundColor: '#ffffff',
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    marginBottom: 16,
  },
  badgeLabel: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 14,
    color: COLORS.textSecondary,
    marginRight: 12,
  },
  badge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  badgeCarrito: {
    backgroundColor: 'rgba(14, 8, 87, 0.1)',
  },
  badgeGuaguita: {
    backgroundColor: 'rgba(0, 168, 107, 0.1)',
  },
  badgeText: {
    fontFamily: FONTS.families.fredokaMedium,
    fontSize: 14,
    color: '#000000',
  },
});
