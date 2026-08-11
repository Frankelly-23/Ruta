import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { COLORS } from '../theme/colors.js';
import { FONTS } from '../theme/typography.js';

const LEAFLET_MAP_HTML = `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
    <meta
      http-equiv="Content-Security-Policy"
      content="default-src 'none'; style-src 'unsafe-inline' https://unpkg.com; script-src 'unsafe-inline' https://unpkg.com; img-src data: https://tile.openstreetmap.org"
    />
    <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
    <style>
      html, body, #map { width: 100%; height: 100%; margin: 0; background: #eef2f6; }
      .leaflet-container { font-family: system-ui, -apple-system, sans-serif; }
      .leaflet-control-attribution { font-size: 10px; }
      .ruta-marker { background: transparent; border: 0; }
      .ruta-marker__bubble {
        width: 30px;
        height: 30px;
        display: flex;
        align-items: center;
        justify-content: center;
        box-sizing: border-box;
        border: 2px solid #0e0857;
        border-radius: 50%;
        background: #ffffff;
        box-shadow: 0 2px 5px rgba(0, 0, 0, 0.24);
        color: #0e0857;
      }
      .ruta-marker__bubble--driver {
        width: 34px;
        height: 34px;
        border-color: #00a86b;
        color: #00a86b;
      }
      .ruta-marker__bubble--destination {
        width: 32px;
        height: 32px;
        border-color: #dc2626;
        background: #dc2626;
        color: #ffffff;
      }
      .ruta-marker__bubble--user {
        width: 28px;
        height: 28px;
        border-color: #2563eb;
        background: #2563eb;
        color: #ffffff;
        box-shadow: 0 0 0 4px rgba(37, 99, 235, 0.25);
      }
      .ruta-marker__bubble--snap {
        width: 16px;
        height: 16px;
        border: 2px solid #dc2626;
        background: #ffffff;
      }
      .ruta-marker__bubble--snap-user {
        border-color: #2563eb;
      }
      .ruta-marker__svg { width: 19px; height: 19px; display: block; }
      .ruta-marker__bubble--driver .ruta-marker__svg { width: 21px; height: 21px; }
      .ruta-marker__bubble--destination .ruta-marker__svg { width: 18px; height: 18px; }
      .leaflet-popup-content { margin: 10px 12px; line-height: 1.35; }
    </style>
  </head>
  <body>
    <div id="map" role="img" aria-label="Mapa de rutas de transporte"></div>
    <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
    <script>
      (function () {
        const send = (message) => {
          if (window.ReactNativeWebView) {
            window.ReactNativeWebView.postMessage(JSON.stringify(message));
          }
        };

        const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#039;',
        })[character]);

        // Nearest-point-on-segment math for destination distance calculation
        function nearestPointOnSegment(px, py, ax, ay, bx, by) {
          const dx = bx - ax, dy = by - ay;
          const lenSq = dx * dx + dy * dy;
          let t = lenSq === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / lenSq;
          t = Math.max(0, Math.min(1, t));
          return { lat: ay + t * dy, lng: ax + t * dx };
        }

        // Haversine distance in meters
        function haversineMeters(lat1, lon1, lat2, lon2) {
          const R = 6371000;
          const dLat = (lat2 - lat1) * Math.PI / 180;
          const dLon = (lon2 - lon1) * Math.PI / 180;
          const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
          return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        }

        try {
          const map = L.map('map', {
            attributionControl: false,
            preferCanvas: true,
            zoomControl: false,
          }).setView([18.459, -69.3], 12);

          L.control.zoom({ position: 'bottomleft' }).addTo(map);
          L.control.attribution({ position: 'bottomleft', prefix: false }).addTo(map);

          L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
            maxZoom: 19,
          }).addTo(map);

          const routeLayer = L.layerGroup().addTo(map);
          const stopLayer = L.layerGroup().addTo(map);
          const driverLayer = L.layerGroup().addTo(map);
          const destinationLayer = L.layerGroup().addTo(map);
          const userLayer = L.layerGroup().addTo(map);

          // Track current route coordinates for distance recalculation
          let currentRouteLatLngs = [];

          const markerSvg = (type) => {
            if (type === 'user') {
              return '<svg class="ruta-marker__svg" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
                '<circle cx="12" cy="12" r="6" fill="white"/>' +
                '</svg>';
            }
            if (type === 'stop') {
              return '<svg class="ruta-marker__svg" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
                '<rect x="7" y="3" width="10" height="8" rx="2" stroke="currentColor" stroke-width="2"/>' +
                '<path d="M10 7h4M12 11v10M9 21h6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
                '</svg>';
            }
            if (type === 'destination') {
              return '<svg class="ruta-marker__svg" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
                '<path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" fill="currentColor"/>' +
                '<circle cx="12" cy="9" r="2.5" fill="#dc2626" stroke="white" stroke-width="1.5"/>' +
                '</svg>';
            }
            if (type === 'bus') {
              return '<svg class="ruta-marker__svg" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
                '<rect x="5" y="3" width="14" height="16" rx="3" stroke="currentColor" stroke-width="2"/>' +
                '<path d="M7 7h10v5H7zM8 19v2M16 19v2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
                '<circle cx="8.5" cy="15.5" r="1" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1" fill="currentColor"/>' +
                '</svg>';
            }
            return '<svg class="ruta-marker__svg" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
              '<path d="M5 11l2-5h10l2 5v7H5v-7z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>' +
              '<path d="M7 11h10M7 18v2M17 18v2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
              '<circle cx="8.5" cy="14.5" r="1" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1" fill="currentColor"/>' +
              '</svg>';
          };

          const createIcon = (type, isDriver) => L.divIcon({
            className: 'ruta-marker',
            html: '<div class="ruta-marker__bubble' +
              (isDriver ? ' ruta-marker__bubble--driver' : '') +
              (type === 'destination' ? ' ruta-marker__bubble--destination' : '') +
              (type === 'user' ? ' ruta-marker__bubble--user' : '') +
              '">' + markerSvg(type) + '</div>',
            iconSize: isDriver ? [34, 34] : (type === 'destination' ? [32, 32] : (type === 'user' ? [28, 28] : [30, 30])),
            iconAnchor: isDriver ? [17, 17] : (type === 'destination' ? [16, 32] : (type === 'user' ? [14, 14] : [15, 15])),
            popupAnchor: [0, -18],
          });

          const createSnapIcon = (type) => L.divIcon({
            className: 'ruta-marker',
            html: '<div class="ruta-marker__bubble ruta-marker__bubble--snap' +
              (type === 'user' ? ' ruta-marker__bubble--snap-user' : '') + '"></div>',
            iconSize: [16, 16],
            iconAnchor: [8, 8],
          });

          const validPoint = (point) =>
            Number.isFinite(Number(point?.latitude)) && Number.isFinite(Number(point?.longitude));

          const nearestPointOnRoute = (lat, lng, routeLatLngs) => {
            if (!routeLatLngs || routeLatLngs.length < 2) return null;

            let nearest = null;
            let distanceMeters = Infinity;

            for (let i = 0; i < routeLatLngs.length - 1; i++) {
              const ax = routeLatLngs[i][1], ay = routeLatLngs[i][0];
              const bx = routeLatLngs[i + 1][1], by = routeLatLngs[i + 1][0];
              const projected = nearestPointOnSegment(lng, lat, ax, ay, bx, by);
              const candidateDistance = haversineMeters(lat, lng, projected.lat, projected.lng);

              if (candidateDistance < distanceMeters) {
                distanceMeters = candidateDistance;
                nearest = projected;
              }
            }

            return nearest ? { ...nearest, distanceMeters } : null;
          };

          // Draw destination pin, dashed line to nearest route point, and snap marker
          function drawDestination(destLat, destLng, routeLatLngs, shouldFocus) {
            destinationLayer.clearLayers();

            // Place destination marker
            L.marker([destLat, destLng], {
              icon: createIcon('destination', false),
              title: 'Tu destino',
            })
              .bindPopup('<strong>Tu destino</strong>')
              .addTo(destinationLayer);

            const nearest = nearestPointOnRoute(destLat, destLng, routeLatLngs);

            if (nearest) {
              // Draw dashed line from destination to nearest route point
              L.polyline([[destLat, destLng], [nearest.lat, nearest.lng]], {
                color: '#dc2626',
                weight: 2,
                opacity: 0.7,
                dashArray: '8, 8',
              }).addTo(destinationLayer);

              // Place snap point marker on the route
              L.marker([nearest.lat, nearest.lng], {
                icon: createSnapIcon('destination'),
                title: 'Punto más cercano en la ruta',
              }).addTo(destinationLayer);

              // Send distance back to React Native
              send({
                type: 'destination-distance',
                distanceMeters: Math.round(nearest.distanceMeters),
                nearestLat: nearest.lat,
                nearestLng: nearest.lng,
              });
            }

            // Focus/pan map to destination marker when requested
            if (shouldFocus) {
              if (nearest) {
                const bounds = L.latLngBounds([
                  [destLat, destLng],
                  [nearest.lat, nearest.lng],
                ]);
                map.fitBounds(bounds, { animate: true, maxZoom: 16, padding: [60, 60] });
              } else {
                map.setView([destLat, destLng], 15, { animate: true });
              }
            }
          }

          // Map tap event — send destination coordinates to React Native
          map.on('click', function(e) {
            send({
              type: 'map-tap-destination',
              latitude: e.latlng.lat,
              longitude: e.latlng.lng,
            });
          });

          const updateMap = (payload) => {
            routeLayer.clearLayers();
            stopLayer.clearLayers();
            driverLayer.clearLayers();

            const routeCoordinates = (payload.routeCoords || [])
              .filter(validPoint)
              .map((point) => [Number(point.latitude), Number(point.longitude)]);

            currentRouteLatLngs = routeCoordinates;

            if (routeCoordinates.length > 0) {
              L.polyline(routeCoordinates, {
                color: '#0e0857',
                opacity: 0.95,
                weight: 5,
              }).addTo(routeLayer);
            }

            (payload.routeStops || []).filter(validPoint).forEach((stop) => {
              L.marker([Number(stop.latitude), Number(stop.longitude)], {
                icon: createIcon('stop', false),
                title: String(stop.name || 'Parada autorizada'),
              })
                .bindPopup('<strong>' + escapeHtml(stop.name || 'Parada autorizada') + '</strong><br>Parada autorizada')
                .addTo(stopLayer);
            });

            (payload.activeDrivers || []).filter(validPoint).forEach((driver) => {
              const isBus = driver.vehicleType === 'guaguita';
              const vehicleName = isBus ? 'Guagua' : 'Carro';
              L.marker([Number(driver.latitude), Number(driver.longitude)], {
                icon: createIcon(isBus ? 'bus' : 'car', true),
                title: String(driver.fullName || vehicleName),
              })
                .bindPopup(
                  '<strong>' + escapeHtml(driver.fullName || vehicleName) + '</strong><br>' +
                  escapeHtml(vehicleName) + ' · Placa: ' + escapeHtml(driver.vehiclePlate || 'No disponible')
                )
                .addTo(driverLayer);
            });

            userLayer.clearLayers();

            if (payload.passengerCoords &&
                Number.isFinite(payload.passengerCoords.latitude) &&
                Number.isFinite(payload.passengerCoords.longitude)) {
              const uLat = Number(payload.passengerCoords.latitude);
              const uLng = Number(payload.passengerCoords.longitude);

              L.marker([uLat, uLng], {
                icon: createIcon('user', false),
                title: 'Tu ubicación',
              })
                .bindPopup('<strong>Tu ubicación</strong>')
                .addTo(userLayer);

              const nearestUserPoint = nearestPointOnRoute(uLat, uLng, routeCoordinates);
              if (nearestUserPoint) {
                L.polyline([[uLat, uLng], [nearestUserPoint.lat, nearestUserPoint.lng]], {
                  color: '#2563eb',
                  weight: 2,
                  opacity: 0.75,
                  dashArray: '8, 8',
                }).addTo(userLayer);

                L.marker([nearestUserPoint.lat, nearestUserPoint.lng], {
                  icon: createSnapIcon('user'),
                  title: 'Punto de la ruta más cercano a tu ubicación',
                }).addTo(userLayer);

                send({
                  type: 'user-route-distance',
                  distanceMeters: Math.round(nearestUserPoint.distanceMeters),
                  nearestLat: nearestUserPoint.lat,
                  nearestLng: nearestUserPoint.lng,
                });
              } else {
                send({ type: 'user-route-distance', distanceMeters: null });
              }

              if (payload.centerUserLocation) {
                map.setView([uLat, uLng], 14, { animate: true });
              }
            }

            // Redraw destination if coordinates are provided
            if (payload.destinationCoords &&
                Number.isFinite(payload.destinationCoords.latitude) &&
                Number.isFinite(payload.destinationCoords.longitude)) {
              drawDestination(
                payload.destinationCoords.latitude,
                payload.destinationCoords.longitude,
                routeCoordinates,
                Boolean(payload.focusDestination)
              );
            }

            if (payload.fitRoute && routeCoordinates.length > 0) {
              if (routeCoordinates.length === 1) {
                map.setView(routeCoordinates[0], 15, { animate: true });
              } else {
                map.fitBounds(routeCoordinates, {
                  animate: true,
                  maxZoom: 16,
                  padding: [44, 44],
                });
              }
            }

            window.setTimeout(() => map.invalidateSize(false), 0);
          };

          const receiveMessage = (event) => {
            try {
              const message = JSON.parse(event.data);
              if (message.type === 'update-map') updateMap(message.payload || {});
              if (message.type === 'resize-map') {
                window.setTimeout(() => map.invalidateSize({ animate: false }), 80);
              }
              if (message.type === 'set-destination') {
                drawDestination(
                  message.latitude,
                  message.longitude,
                  currentRouteLatLngs,
                  true
                );
              }
              if (message.type === 'clear-destination') {
                destinationLayer.clearLayers();
              }
            } catch (error) {
              send({ type: 'map-error', message: error.message });
            }
          };

          document.addEventListener('message', receiveMessage);
          window.addEventListener('message', receiveMessage);
          send({ type: 'map-ready' });
        } catch (error) {
          send({ type: 'map-error', message: error.message });
        }
      })();
    </script>
  </body>
</html>`;

export default function LeafletMap({
  activeDrivers,
  destinationCoords,
  expanded,
  onDestinationDistance,
  onMapTapDestination,
  onUserRouteDistance,
  passengerCoords,
  recenterRequest = 0,
  routeCoords,
  routeStops,
  selectedRouteId,
  style,
}) {
  const webViewRef = useRef(null);
  const lastFittedRouteRef = useRef(null);
  const lastFocusedDestinationRef = useRef(null);
  const hasCenteredInitialLocationRef = useRef(false);
  const lastRecenterRequestRef = useRef(recenterRequest);
  const [isReady, setIsReady] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const sendMapUpdate = useCallback(() => {
    if (!isReady || !webViewRef.current) return;

    const shouldFitRoute =
      Boolean(selectedRouteId) &&
      routeCoords.length > 0 &&
      lastFittedRouteRef.current !== selectedRouteId;

    const destKey = destinationCoords && Number.isFinite(destinationCoords.latitude) && Number.isFinite(destinationCoords.longitude)
      ? `${destinationCoords.latitude.toFixed(6)},${destinationCoords.longitude.toFixed(6)}`
      : null;

    const shouldFocusDestination =
      Boolean(destKey) &&
      lastFocusedDestinationRef.current !== destKey;

    const hasUserLocation = passengerCoords &&
      Number.isFinite(passengerCoords.latitude) &&
      Number.isFinite(passengerCoords.longitude);

    const hasExplicitRecenterRequest =
      hasUserLocation && lastRecenterRequestRef.current !== recenterRequest;

    const shouldCenterUserLocation =
      hasExplicitRecenterRequest || (
        hasUserLocation &&
        !hasCenteredInitialLocationRef.current &&
        !shouldFitRoute &&
        !shouldFocusDestination
      );

    webViewRef.current.postMessage(JSON.stringify({
      type: 'update-map',
      payload: {
        activeDrivers,
        destinationCoords,
        focusDestination: shouldFocusDestination,
        passengerCoords,
        centerUserLocation: shouldCenterUserLocation,
        fitRoute: shouldFitRoute,
        routeCoords,
        routeStops,
      },
    }));

    if (shouldFitRoute) lastFittedRouteRef.current = selectedRouteId;
    if (shouldFocusDestination) {
      lastFocusedDestinationRef.current = destKey;
    } else if (!destKey) {
      lastFocusedDestinationRef.current = null;
    }
    if (hasUserLocation && shouldCenterUserLocation) {
      hasCenteredInitialLocationRef.current = true;
      lastRecenterRequestRef.current = recenterRequest;
    }
  }, [activeDrivers, destinationCoords, isReady, passengerCoords, recenterRequest, routeCoords, routeStops, selectedRouteId]);

  useEffect(() => {
    sendMapUpdate();
  }, [sendMapUpdate]);

  useEffect(() => {
    if (!isReady || !webViewRef.current) return;
    webViewRef.current.postMessage(JSON.stringify({ type: 'resize-map' }));
  }, [expanded, isReady]);

  const handleMessage = useCallback((event) => {
    try {
      const message = JSON.parse(event.nativeEvent.data);
      if (message.type === 'map-ready') {
        lastFittedRouteRef.current = null;
        setErrorMessage('');
        setIsReady(true);
      }
      if (message.type === 'map-error') {
        setErrorMessage('No se pudo cargar el mapa. Verifica tu conexión.');
      }
      if (message.type === 'map-tap-destination' && onMapTapDestination) {
        onMapTapDestination({
          latitude: message.latitude,
          longitude: message.longitude,
        });
      }
      if (message.type === 'destination-distance' && onDestinationDistance) {
        onDestinationDistance({
          distanceMeters: message.distanceMeters,
          nearestLat: message.nearestLat,
          nearestLng: message.nearestLng,
        });
      }
      if (message.type === 'user-route-distance' && onUserRouteDistance) {
        onUserRouteDistance({
          distanceMeters: message.distanceMeters,
          nearestLat: message.nearestLat,
          nearestLng: message.nearestLng,
        });
      }
    } catch {
      setErrorMessage('No se pudo iniciar el mapa.');
    }
  }, [onMapTapDestination, onDestinationDistance, onUserRouteDistance]);

  return (
    <View style={[styles.container, style]}>
      <WebView
        ref={webViewRef}
        source={{ html: LEAFLET_MAP_HTML }}
        style={styles.webView}
        originWhitelist={['*']}
        javaScriptEnabled
        domStorageEnabled
        nestedScrollEnabled
        scrollEnabled={false}
        setSupportMultipleWindows={false}
        userAgent="RUTA/1.0 (React Native map client)"
        onMessage={handleMessage}
        onError={() => setErrorMessage('No se pudo cargar el mapa. Verifica tu conexión.')}
        accessible
        accessibilityLabel="Mapa interactivo de rutas, paradas y vehículos activos"
      />

      {!isReady && !errorMessage && (
        <View style={styles.statusOverlay} pointerEvents="none">
          <ActivityIndicator size="small" color={COLORS.primary} />
          <Text style={styles.statusText}>Cargando mapa...</Text>
        </View>
      )}

      {Boolean(errorMessage) && (
        <View style={styles.statusOverlay} pointerEvents="none">
          <Text style={styles.errorText}>{errorMessage}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#eef2f6',
  },
  webView: {
    flex: 1,
    backgroundColor: '#eef2f6',
  },
  statusOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: 'rgba(250, 252, 255, 0.94)',
  },
  statusText: {
    fontFamily: FONTS.families.carroisGothic,
    color: COLORS.textSecondary,
    fontSize: 12,
  },
  errorText: {
    maxWidth: 240,
    fontFamily: FONTS.families.carroisGothic,
    color: COLORS.error,
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
});
