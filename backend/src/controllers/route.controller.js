import { db } from '../services/firebase.service.js';

/**
 * Retrieves the coordinates path and stop points for a given route.
 * GET /api/routes/coordinates
 */
export const getRouteCoordinates = async (req, res, next) => {
  try {
    const { routeId } = req.query;

    // 1. Validation
    if (typeof routeId !== 'string' || !routeId.trim()) {
      return res.status(400).json({
        success: false,
        error: "Parámetro requerido: routeId"
      });
    }

    const cleanRouteId = routeId.trim();

    // 2. Fetch route document from Firestore
    const routeSnap = await db.collection('routes').doc(cleanRouteId).get();
    if (!routeSnap.exists) {
      return res.status(404).json({
        success: false,
        error: "Ruta no encontrada"
      });
    }

    const routeData = routeSnap.data();

    // 3. Return coordinates, stops, and price
    return res.status(200).json({
      success: true,
      routeId: cleanRouteId,
      price: routeData.price || (routeData.city === 'La Romana' ? 50 : 40),
      coordinates: routeData.coordinates || [],
      stops: routeData.stops || []
    });
  } catch (err) {
    return next(err);
  }
};
