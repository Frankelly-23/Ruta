import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { collection, getDocs } from 'firebase/firestore';
import * as Location from 'expo-location';
import { db } from '../../firebase/config.js';
import LeafletMap from '../../components/LeafletMap.js';
import AppIcon from '../../components/AppIcon.js';
import { useAuth } from '../../context/AuthContext.js';
import { getBalance } from '../../services/wallet.service.js';
import { getRouteCoordinates, getActiveDrivers } from '../../services/location.service.js';
import { COLORS } from '../../theme/colors.js';
import { FONTS } from '../../theme/typography.js';

// Bounding boxes for automatic location detection (Fix #3)
const LA_ROMANA_BOUNDS = { minLat: 18.38, maxLat: 18.48, minLng: -69.05, maxLng: -68.90 };
const SPM_BOUNDS = { minLat: 18.42, maxLat: 18.48, minLng: -69.35, maxLng: -69.28 };
const FRESH_LOCATION_MAX_AGE_MS = 15000;
const LOCATION_OPTIONS = {
  accuracy: Location.Accuracy.High,
  mayShowUserSettingsDialog: false,
};

const checkCityByCoords = (lat, lng) => {
  if (
    lat >= LA_ROMANA_BOUNDS.minLat &&
    lat <= LA_ROMANA_BOUNDS.maxLat &&
    lng >= LA_ROMANA_BOUNDS.minLng &&
    lng <= LA_ROMANA_BOUNDS.maxLng
  ) {
    return 'La Romana';
  }
  if (
    lat >= SPM_BOUNDS.minLat &&
    lat <= SPM_BOUNDS.maxLat &&
    lng >= SPM_BOUNDS.minLng &&
    lng <= SPM_BOUNDS.maxLng
  ) {
    return 'San Pedro';
  }
  return null;
};

// Haversine formula to compute straight-line distance in km
const getDistanceKm = (lat1, lon1, lat2, lon2) => {
  const R = 6371; // Radius of the earth in km
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) *
      Math.cos(lat2 * (Math.PI / 180)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c; // Distance in km
};

export default function HomeScreen({ navigation }) {
  const { user } = useAuth();
  const [balance, setBalance] = useState(0);
  const [loadingBalance, setLoadingBalance] = useState(true);
  const [balanceError, setBalanceError] = useState('');

  // Routes and Selection States
  const [routes, setRoutes] = useState([]);
  const [loadingRoutes, setLoadingRoutes] = useState(true);
  const [selectedRoute, setSelectedRoute] = useState(null);
  const [locationStatus, setLocationStatus] = useState('Detectando ubicación...');
  const [hasPermission, setHasPermission] = useState(null);

  // Map Coordinates, Stops & Active Drivers
  const [routeCoords, setRouteCoords] = useState([]);
  const [routeStops, setRouteStops] = useState([]);
  const [activeDrivers, setActiveDrivers] = useState([]);
  const [passengerCoords, setPassengerCoords] = useState(null);
  const [recenterRequest, setRecenterRequest] = useState(0);
  const [routeAccessDistance, setRouteAccessDistance] = useState(null);

  // Destination Search & Distance-to-Route
  const [destinationCoords, setDestinationCoords] = useState(null);
  const [destinationLabel, setDestinationLabel] = useState('');
  const [walkingDistance, setWalkingDistance] = useState(null);
  const [searchText, setSearchText] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const isSelectingSuggestionRef = useRef(false);
  const [mapExpanded, setMapExpanded] = useState(false); // Fix #8
  const locationSubscriptionRef = useRef(null);
  const loadedCityRef = useRef(undefined);

  // Fetch Passenger Wallet Balance
  const fetchBalance = useCallback(async () => {
    if (!user) return;
    setBalanceError('');
    try {
      const data = await getBalance();
      if (data && data.success) {
        setBalance(data.balance);
      }
    } catch (err) {
      console.error('Error fetching balance on passenger HomeScreen:', err);
      setBalanceError('Error al actualizar');
    } finally {
      setLoadingBalance(false);
    }
  }, [user]);

  const loadRoutesForCity = useCallback(async (detectedCity) => {
    setLoadingRoutes(true);
    try {
      const routesRef = collection(db, 'routes');
      const querySnapshot = await getDocs(routesRef);
      const allRoutes = [];

      querySnapshot.forEach((doc) => {
        allRoutes.push({
          id: doc.id,
          ...doc.data(),
        });
      });

      const filtered = detectedCity
        ? allRoutes.filter((route) => route.city === detectedCity)
        : [];

      if (filtered.length > 0) {
        filtered.sort((a, b) => a.name.localeCompare(b.name));
        setRoutes(filtered);
        setLocationStatus(`Ubicación: ${detectedCity === 'San Pedro' ? 'San Pedro de Macorís' : detectedCity}`);
      } else {
        allRoutes.sort((a, b) => a.city.localeCompare(b.city) || a.name.localeCompare(b.name));
        setRoutes(allRoutes);
        setLocationStatus('Mostrando todas las rutas');
      }
    } catch (error) {
      console.error('Error loading routes from Firestore:', error);
    } finally {
      setLoadingRoutes(false);
    }
  }, []);

  const applyFreshLocation = useCallback(async (location, force = false) => {
    if (Date.now() - location.timestamp > FRESH_LOCATION_MAX_AGE_MS) {
      console.warn('Ignoring stale location update:', location.timestamp);
      setLocationStatus('Esperando una señal GPS actualizada...');
      setLoadingRoutes(false);
      return false;
    }

    const coords = {
      latitude: location.coords.latitude,
      longitude: location.coords.longitude,
    };
    const detectedCity = checkCityByCoords(coords.latitude, coords.longitude);

    setPassengerCoords(coords);
    console.log('Device coordinates:', coords.latitude, coords.longitude);
    console.log('Detected city:', detectedCity || 'Fuera de cobertura');

    if (!force && loadedCityRef.current === detectedCity) {
      setLocationStatus(
        detectedCity
          ? `Ubicación: ${detectedCity === 'San Pedro' ? 'San Pedro de Macorís' : detectedCity}`
          : 'Mostrando todas las rutas'
      );
      setLoadingRoutes(false);
      return;
    }

    loadedCityRef.current = detectedCity;
    await loadRoutesForCity(detectedCity);
    return true;
  }, [loadRoutesForCity]);

  const startLocationWatch = useCallback(async () => {
    if (locationSubscriptionRef.current) return;

    locationSubscriptionRef.current = await Location.watchPositionAsync(
      {
        ...LOCATION_OPTIONS,
        timeInterval: 1000,
        distanceInterval: 1,
      },
      (location) => {
        // Ignore a provider's old cached event. A changed Emulator pin or
        // physical device reading must be recent before it can change the city.
        if (Date.now() - location.timestamp > FRESH_LOCATION_MAX_AGE_MS) return;
        applyFreshLocation(location).catch((error) => {
          console.warn('Could not apply the updated device location:', error);
        });
      }
    );
  }, [applyFreshLocation]);

  // Ask GPS for a current position and keep listening while Home is open.
  // An old cached city is never accepted as the passenger's current city.
  const fetchRoutesByLocation = useCallback(async (force = true) => {
    setLoadingRoutes(true);
    setLocationStatus('Actualizando ubicación...');

    try {
      let permission = await Location.getForegroundPermissionsAsync();
      if (!permission.granted) {
        permission = await Location.requestForegroundPermissionsAsync();
      }

      if (!permission.granted) {
        setHasPermission(false);
        setRoutes([]);
        setLocationStatus('Permiso de ubicación denegado');
        setLoadingRoutes(false);
        return;
      }

      setHasPermission(true);
      await startLocationWatch();

      const timeout = new Promise((_, reject) => {
        setTimeout(() => reject(new Error('Timed out waiting for a current GPS fix')), 10000);
      });
      const location = await Promise.race([
        Location.getCurrentPositionAsync(LOCATION_OPTIONS),
        timeout,
      ]);
      await applyFreshLocation(location, force);
    } catch (error) {
      console.warn('No current GPS fix yet; waiting for a fresh location update:', error.message);

      let recentLocation = null;
      try {
        recentLocation = await Location.getLastKnownPositionAsync({
          maxAge: FRESH_LOCATION_MAX_AGE_MS,
          requiredAccuracy: 100,
        });
      } catch (cacheError) {
        console.warn('Could not read a recent cached location:', cacheError.message);
      }

      if (recentLocation) {
        await applyFreshLocation(recentLocation, force);
      } else {
        setLocationStatus('Esperando una señal GPS actualizada...');
        setLoadingRoutes(false);
      }
    }
  }, [applyFreshLocation, startLocationWatch]);

  useFocusEffect(
    useCallback(() => {
      fetchBalance();
    }, [fetchBalance])
  );

  useEffect(() => {
    fetchRoutesByLocation();
    return () => {
      locationSubscriptionRef.current?.remove();
      locationSubscriptionRef.current = null;
    };
  }, [fetchRoutesByLocation]);

  // Interval query for active drivers on selected route (Stage 6.3)
  useEffect(() => {
    let intervalId = null;

    const fetchDrivers = async () => {
      if (!selectedRoute) return;
      try {
        const data = await getActiveDrivers(selectedRoute.id);
        if (data && data.success) {
          setActiveDrivers(data.drivers || []);
        }
      } catch (err) {
        console.error('Error fetching active drivers:', err);
      }
    };

    if (selectedRoute) {
      fetchDrivers(); // fetch immediately
      intervalId = setInterval(fetchDrivers, 12000); // query every 12 seconds
    } else {
      setActiveDrivers([]);
    }

    return () => {
      if (intervalId) clearInterval(intervalId);
    };
  }, [selectedRoute]);

  // Fetch coordinates when selectedRoute changes (Fix #5: Immediate Highlight Priority)
  const handleSelectRoute = async (route) => {
    setSelectedRoute(route);
    setRouteCoords([]);
    setRouteStops([]);
    setActiveDrivers([]);
    // Keep destinationCoords but reset distance — it recalculates on the new route
    setWalkingDistance(null);
    setRouteAccessDistance(null);

    try {
      const data = await getRouteCoordinates(route.id);
      if (data && data.success) {
        const coordinates = data.coordinates.map((pt) => ({
          latitude: Number(pt.latitude),
          longitude: Number(pt.longitude),
        }));
        const stops = data.stops.map((st) => ({
          name: st.name,
          latitude: Number(st.latitude),
          longitude: Number(st.longitude),
        }));

        setRouteCoords(coordinates);
        setRouteStops(stops);
      }
    } catch (err) {
      console.error('Error loading route coordinates:', err);
    }
  };

  // Handle map tap → place destination pin
  const handleMapTapDestination = useCallback((coords) => {
    setDestinationCoords(coords);
    setDestinationLabel('Destino seleccionado');
    setSearchText('Destino seleccionado');
    setWalkingDistance(null);
  }, []);

  // Handle distance calculation from Leaflet bridge
  const handleDestinationDistance = useCallback((data) => {
    const meters = data.distanceMeters;
    if (meters < 1000) {
      setWalkingDistance(`${meters}m`);
    } else {
      setWalkingDistance(`${(meters / 1000).toFixed(1)}km`);
    }
  }, []);

  const handleUserRouteDistance = useCallback((data) => {
    const meters = data.distanceMeters;
    if (!Number.isFinite(meters)) {
      setRouteAccessDistance(null);
      return;
    }

    setRouteAccessDistance(meters < 1000 ? `${meters}m` : `${(meters / 1000).toFixed(1)}km`);
  }, []);

  // Fetch typeahead search suggestions via Nominatim (debounced)
  useEffect(() => {
    const text = searchText.trim();
    if (isSelectingSuggestionRef.current) {
      isSelectingSuggestionRef.current = false;
      return;
    }
    if (!text || text.length < 2 || text === destinationLabel || text === 'Destino seleccionado') {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    setLoadingSuggestions(true);
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(
          `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(text)}&format=json&limit=5&countrycodes=do&viewbox=-69.4,18.55,-68.85,18.35`,
          { headers: { 'User-Agent': 'CarritoApp/1.0' } }
        );
        const results = await response.json();
        if (Array.isArray(results) && results.length > 0) {
          setSuggestions(results);
          setShowSuggestions(true);
        } else {
          setSuggestions([]);
          setShowSuggestions(false);
        }
      } catch (err) {
        console.error('Error fetching search suggestions:', err);
        setSuggestions([]);
        setShowSuggestions(false);
      } finally {
        setLoadingSuggestions(false);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [searchText, destinationLabel]);

  // Handle suggestion selection
  const handleSelectSuggestion = (item) => {
    isSelectingSuggestionRef.current = true;
    const shortName = item.display_name.split(',')[0];
    const coords = {
      latitude: parseFloat(item.lat),
      longitude: parseFloat(item.lon),
    };
    setDestinationCoords(coords);
    setDestinationLabel(shortName);
    setSearchText(shortName);
    setWalkingDistance(null);
    setSuggestions([]);
    setShowSuggestions(false);
  };

  // Geocode search text via Nominatim on explicit submit
  const handleSearchSubmit = async () => {
    setShowSuggestions(false);
    const text = searchText.trim();
    if (!text || text === 'Destino seleccionado') return;

    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(text)}&format=json&limit=1&countrycodes=do&viewbox=-69.4,18.55,-68.85,18.35&bounded=1`,
        { headers: { 'User-Agent': 'CarritoApp/1.0' } }
      );
      const results = await response.json();

      if (results && results.length > 0) {
        handleSelectSuggestion(results[0]);
      } else {
        setWalkingDistance('No encontrado');
      }
    } catch (err) {
      console.error('Geocoding error:', err);
      setWalkingDistance('Error de búsqueda');
    }
  };

  // Clear destination
  const handleClearDestination = () => {
    setDestinationCoords(null);
    setDestinationLabel('');
    setSearchText('');
    setWalkingDistance(null);
    setSuggestions([]);
    setShowSuggestions(false);
  };

  // Estimate arrival minutes to the passenger's waiting point
  const calculateETA = () => {
    if (activeDrivers.length === 0) return null;

    let targetCoords = passengerCoords;
    if (!targetCoords && routeStops.length > 0) {
      targetCoords = {
        latitude: routeStops[0].latitude,
        longitude: routeStops[0].longitude,
      };
    }

    if (!targetCoords) return null;

    let minTime = Infinity;

    activeDrivers.forEach((driver) => {
      const distance = getDistanceKm(
        driver.latitude,
        driver.longitude,
        targetCoords.latitude,
        targetCoords.longitude
      );
      // Average urban route transit speed: 30 km/h
      const timeMinutes = (distance / 30) * 60;
      if (timeMinutes < minTime) {
        minTime = timeMinutes;
      }
    });

    return minTime === Infinity ? null : Math.max(1, Math.round(minTime));
  };

  const etaMinutes = calculateETA();

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Brand Header */}
        <View style={styles.header}>
          <Text style={styles.brandTitle}>RUTA</Text>
          <Text style={styles.roleLabel}>Pasajero</Text>
        </View>

        {/* 1. Balance Summary Card (Top - Fix #7) */}
        <TouchableOpacity
          style={styles.balanceCard}
          activeOpacity={0.9}
          onPress={() => navigation.navigate('Wallet')}
        >
          <View style={styles.balanceInfo}>
            <Text style={styles.balanceLabel}>Tu Balance</Text>
            {loadingBalance ? (
              <ActivityIndicator size="small" color={COLORS.primary} style={styles.loader} />
            ) : balanceError ? (
              <Text style={styles.balanceError}>--</Text>
            ) : (
              <Text style={styles.balanceText}>RD$ {balance.toFixed(2)}</Text>
            )}
          </View>
          <TouchableOpacity
            style={styles.recargarButton}
            activeOpacity={0.8}
            onPress={() => navigation.navigate('Wallet', { screen: 'TopUp' })}
          >
            <Text style={styles.recargarButtonText}>Recargar</Text>
          </TouchableOpacity>
        </TouchableOpacity>

        {/* 2. Interactive Map View (Middle - Fix #4 & #7 & #8) */}
        <View style={[styles.mapContainer, { height: mapExpanded ? 540 : 320 }]}>
          <LeafletMap
            style={styles.map}
            activeDrivers={activeDrivers}
            destinationCoords={destinationCoords}
            expanded={mapExpanded}
            onDestinationDistance={handleDestinationDistance}
            onMapTapDestination={handleMapTapDestination}
            onUserRouteDistance={handleUserRouteDistance}
            passengerCoords={passengerCoords}
            recenterRequest={recenterRequest}
            routeCoords={routeCoords}
            routeStops={routeStops}
            selectedRouteId={selectedRoute?.id}
          />

          {passengerCoords && (
            <TouchableOpacity
              style={styles.recenterButton}
              activeOpacity={0.85}
              onPress={() => setRecenterRequest((request) => request + 1)}
              accessibilityRole="button"
              accessibilityLabel="Centrar el mapa en mi ubicación"
              accessibilityHint="Mueve el mapa al punto azul de tu ubicación actual"
            >
              <AppIcon name="crosshairs-gps" size={19} color={COLORS.primary} />
            </TouchableOpacity>
          )}

          {/* Absolute ETA Overlay Badge (Figma styled) */}
          {selectedRoute && (
            <View style={styles.etaBadgeContainer}>
              <Text style={styles.etaBadgeText}>
                {etaMinutes !== null ? (
                  <>
                    El transporte más cercano llegará en{' '}
                    <Text style={styles.etaBold}>{etaMinutes} min</Text>
                  </>
                ) : (
                  'No hay choferes activos en esta ruta'
                )}
              </Text>
            </View>
          )}

          {/* Expand/Collapse Map Controller Toggle Button (Fix #8) */}
          <TouchableOpacity
            style={styles.expandButton}
            activeOpacity={0.85}
            onPress={() => setMapExpanded(!mapExpanded)}
            accessibilityRole="button"
            accessibilityLabel={mapExpanded ? 'Contraer mapa' : 'Expandir mapa'}
          >
            <AppIcon
              name={mapExpanded ? 'fullscreen-exit' : 'fullscreen'}
              size={16}
              color={COLORS.primary}
            />
            <Text style={styles.expandButtonText}>
              {mapExpanded ? 'Contraer mapa' : 'Expandir mapa'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Destination Search Bar & Autocomplete Suggestions */}
        <View style={styles.searchWrapper}>
          <View style={styles.searchBarContainer}>
            <AppIcon name="map-marker" size={18} color={COLORS.primary} />
            <TextInput
              style={styles.searchBarInput}
              placeholder="¿A dónde quieres ir?"
              placeholderTextColor={COLORS.textMuted}
              value={searchText}
              onChangeText={(txt) => {
                setSearchText(txt);
                if (!txt) {
                  handleClearDestination();
                }
              }}
              onFocus={() => {
                if (suggestions.length > 0) setShowSuggestions(true);
              }}
              returnKeyType="search"
              onSubmitEditing={handleSearchSubmit}
              autoCapitalize="none"
              autoCorrect={false}
            />
            {loadingSuggestions && (
              <ActivityIndicator size="small" color={COLORS.primary} style={{ marginRight: 6 }} />
            )}
            {(destinationCoords || searchText.length > 0) && (
              <TouchableOpacity
                onPress={handleClearDestination}
                style={styles.searchBarClear}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={styles.searchBarClearText}>✕</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Autocomplete Suggestions Dropdown */}
          {showSuggestions && suggestions.length > 0 && (
            <View style={styles.suggestionsDropdown}>
              {suggestions.map((item, idx) => {
                const parts = item.display_name.split(',');
                const title = parts[0];
                const subtitle = parts.slice(1, 3).join(',').trim();
                return (
                  <TouchableOpacity
                    key={item.place_id || idx}
                    style={[
                      styles.suggestionItem,
                      idx < suggestions.length - 1 && styles.suggestionItemBorder,
                    ]}
                    activeOpacity={0.7}
                    onPress={() => handleSelectSuggestion(item)}
                  >
                    <View style={styles.suggestionIconBg}>
                      <AppIcon name="map-marker-outline" size={16} color={COLORS.primary} />
                    </View>
                    <View style={styles.suggestionTextContainer}>
                      <Text style={styles.suggestionTitle} numberOfLines={1}>
                        {title}
                      </Text>
                      {subtitle ? (
                        <Text style={styles.suggestionSubtitle} numberOfLines={1}>
                          {subtitle}
                        </Text>
                      ) : null}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>

        {/* Walking Distance Chip */}
        {walkingDistance && (
          <View style={styles.distanceChip}>
            <AppIcon name="walk" size={14} color={COLORS.textSecondary} />
            <Text style={styles.distanceChipText}>
              {walkingDistance === 'No encontrado' || walkingDistance === 'Error de búsqueda'
                ? walkingDistance
                : `Distancia caminando: ${walkingDistance}`}
            </Text>
          </View>
        )}
        {routeAccessDistance && (
          <View style={styles.distanceChip}>
            <AppIcon name="map-marker-distance" size={14} color="#2563eb" />
            <Text style={styles.distanceChipText}>
              Tu distancia a la ruta: {routeAccessDistance}
            </Text>
          </View>
        )}

        {/* 3. Available Routes List (Bottom - Fix #7) */}
        <View style={styles.sectionTitleRow}>
          <Text style={styles.sectionTitle}>Rutas disponibles</Text>
          <Text style={styles.locationStatusLabel}>{locationStatus}</Text>
        </View>

        <View style={styles.routesList}>
          {loadingRoutes ? (
            <ActivityIndicator size="small" color={COLORS.primary} style={styles.loader} />
          ) : hasPermission === false ? (
            <View style={styles.permissionCard}>
              <AppIcon
                name="map-marker-alert-outline"
                size={38}
                color={COLORS.primary}
                style={styles.permissionIcon}
              />
              <Text style={styles.permissionTitle}>Permiso de Ubicación Requerido</Text>
              <Text style={styles.permissionMessage}>
                Para mostrarte las rutas disponibles en tu zona de forma organizada y eficiente, necesitamos acceder a tu ubicación.
              </Text>
              <TouchableOpacity
                style={styles.permissionButton}
                activeOpacity={0.8}
                onPress={fetchRoutesByLocation}
              >
                <Text style={styles.permissionButtonText}>Habilitar Ubicación</Text>
              </TouchableOpacity>
            </View>
          ) : routes.length === 0 ? (
            <Text style={styles.emptyText}>
              {locationStatus.includes('no soportada')
                ? 'Actualmente RUTA solo opera en La Romana y San Pedro. No se encontraron rutas en tu ubicación.'
                : 'No hay rutas de transporte configuradas para tu área'}
            </Text>
          ) : (
            routes.map((route) => (
              <TouchableOpacity
                key={route.id}
                style={[
                  styles.routeCard,
                  selectedRoute?.id === route.id && styles.routeCardSelected,
                ]}
                activeOpacity={0.8}
                onPress={() => handleSelectRoute(route)}
              >
                <View style={styles.busIconContainer}>
                  <AppIcon
                    name={route.vehicleType === 'guaguita' ? 'bus' : 'car'}
                    size={26}
                    color={COLORS.primary}
                  />
                </View>
                <View style={styles.routeInfo}>
                  <Text style={styles.routeDestination}>{route.name}</Text>
                  <Text style={styles.routeDetails}>
                    {route.city} • {route.vehicleType === 'guaguita' ? 'Guagua' : 'Carro público'}
                  </Text>
                </View>
                {selectedRoute?.id === route.id && (
                  <View style={styles.activeRouteBadge}>
                    <Text style={styles.activeRouteText}>ACTIVA</Text>
                  </View>
                )}
              </TouchableOpacity>
            ))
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
  },
  scrollContent: {
    paddingHorizontal: 24,
    paddingVertical: 24,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 20,
  },
  brandTitle: {
    fontFamily: FONTS.families.fredokaBold,
    fontSize: 24,
    color: '#000000',
    letterSpacing: -1,
  },
  roleLabel: {
    fontFamily: FONTS.families.fredokaSemiBold,
    fontSize: 14,
    color: COLORS.primary,
  },
  balanceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 20,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  balanceInfo: {
    flex: 1,
  },
  balanceLabel: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 13,
    color: COLORS.textSecondary,
    marginBottom: 4,
  },
  balanceText: {
    fontFamily: FONTS.families.fredokaBold,
    fontSize: 24,
    color: '#000000',
  },
  balanceError: {
    fontFamily: FONTS.families.fredokaBold,
    fontSize: 24,
    color: COLORS.textSecondary,
  },
  loader: {
    alignSelf: 'flex-start',
    marginTop: 4,
  },
  recargarButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  recargarButtonText: {
    fontFamily: FONTS.families.fredokaMedium,
    color: '#ffffff',
    fontSize: 13,
  },
  selectorContainer: {
    width: '100%',
    marginBottom: 16,
    position: 'relative',
    zIndex: 10,
  },
  selectorButton: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    height: 48,
    paddingHorizontal: 16,
  },
  selectorButtonText: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 14,
    color: '#000000',
  },
  selectorArrow: {
    fontSize: 10,
    color: COLORS.textSecondary,
  },
  dropdownList: {
    position: 'absolute',
    top: 52,
    left: 0,
    right: 0,
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    paddingVertical: 8,
    maxHeight: 200,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 4,
    zIndex: 20,
  },
  dropdownItem: {
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  dropdownItemSelected: {
    backgroundColor: '#f1f2fa',
  },
  dropdownItemText: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 13,
    color: '#333333',
  },
  dropdownItemTextSelected: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 13,
    color: COLORS.primary,
    fontWeight: 'bold',
  },
  dropdownEmptyText: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: 'center',
    paddingVertical: 12,
  },
  pickerLoader: {
    paddingVertical: 12,
  },
  mapContainer: {
    width: '100%',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    overflow: 'hidden',
    marginBottom: 24,
    backgroundColor: '#fafcff',
    position: 'relative',
  },
  map: {
    ...StyleSheet.absoluteFillObject,
  },
  etaBadgeContainer: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 12,
    backgroundColor: 'rgba(14, 8, 87, 0.95)',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 3,
  },
  etaBadgeText: {
    color: '#ffffff',
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 12,
    textAlign: 'center',
  },
  etaBold: {
    fontFamily: FONTS.families.fredokaBold,
    color: '#ffffff',
    fontWeight: 'bold',
  },
  expandButton: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderRadius: 20,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#e6e6e6',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 3,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  expandButtonText: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 11,
    color: '#000000',
    fontWeight: 'bold',
  },
  recenterButton: {
    position: 'absolute',
    bottom: 52,
    right: 12,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 4,
    elevation: 4,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontFamily: FONTS.families.fredokaMedium,
    fontSize: 18,
    color: COLORS.primary,
  },
  locationStatusLabel: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 10,
    color: COLORS.textSecondary,
  },
  routesList: {
    gap: 12,
  },
  routeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 1,
  },
  routeCardSelected: {
    borderColor: COLORS.primary,
    borderWidth: 1.5,
    backgroundColor: '#fafcff',
  },
  busIconContainer: {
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
  routeDestination: {
    fontFamily: FONTS.families.fredokaBold,
    fontSize: 15,
    color: '#000000',
    marginBottom: 2,
  },
  routeDetails: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  activeRouteBadge: {
    backgroundColor: COLORS.primary,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  activeRouteText: {
    fontFamily: FONTS.families.fredokaMedium,
    fontSize: 10,
    color: '#ffffff',
    fontWeight: 'bold',
  },
  emptyText: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: 'center',
    paddingVertical: 16,
  },
  permissionCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
    marginVertical: 12,
  },
  permissionIcon: {
    marginBottom: 12,
  },
  permissionTitle: {
    fontFamily: FONTS.families.fredokaMedium,
    fontSize: 16,
    color: '#000000',
    marginBottom: 8,
    textAlign: 'center',
  },
  permissionMessage: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 20,
  },
  permissionButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 24,
  },
  permissionButtonText: {
    fontFamily: FONTS.families.fredokaMedium,
    color: '#ffffff',
    fontSize: 13,
    fontWeight: 'bold',
  },
  searchWrapper: {
    width: '100%',
    position: 'relative',
    zIndex: 50,
    marginVertical: 10,
  },
  searchBarContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    height: 46,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  searchBarInput: {
    flex: 1,
    fontSize: 13,
    color: COLORS.text,
    paddingHorizontal: 8,
    fontFamily: FONTS.families.carroisGothic,
  },
  searchBarClear: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: COLORS.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBarClearText: {
    fontSize: 11,
    color: COLORS.textSecondary,
    fontWeight: 'bold',
  },
  suggestionsDropdown: {
    position: 'absolute',
    top: 52,
    left: 0,
    right: 0,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 4,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 5,
    zIndex: 100,
  },
  suggestionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  suggestionItemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  suggestionIconBg: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#f1f2fa',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  suggestionTextContainer: {
    flex: 1,
  },
  suggestionTitle: {
    fontFamily: FONTS.families.fredokaMedium,
    fontSize: 13,
    color: '#000000',
  },
  suggestionSubtitle: {
    fontFamily: FONTS.families.carroisGothic,
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  distanceChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    backgroundColor: COLORS.surfaceLight,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    gap: 4,
    marginBottom: 8,
  },
  distanceChipText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    fontFamily: FONTS.families.carroisGothic,
  },
});
