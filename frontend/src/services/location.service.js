import api from './api.js';

/**
 * Sends real-time coordinate updates for the driver to the backend.
 * POST /api/drivers/location
 */
export const updateDriverLocation = async (latitude, longitude, isTracking) => {
  const response = await api.post(
    '/api/drivers/location',
    {
      latitude,
      longitude,
      isTracking
    }
  );
  return response.data;
};

/**
 * Retrieves the coordinates array and stops for a given route.
 * GET /api/routes/coordinates?routeId=X
 */
export const getRouteCoordinates = async (routeId) => {
  const response = await api.get(
    `/api/routes/coordinates?routeId=${encodeURIComponent(routeId)}`
  );
  return response.data;
};

/**
 * Retrieves the live active tracking drivers for a given route.
 * GET /api/drivers/locations?routeId=X
 */
export const getActiveDrivers = async (routeId) => {
  const response = await api.get(
    `/api/drivers/locations?routeId=${encodeURIComponent(routeId)}`
  );
  return response.data;
};
