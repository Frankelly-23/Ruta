import { db } from '../services/firebase.service.js';
import { resolveRoute } from '../services/route.service.js';

const getDriverRouteFields = async (driverData) => {
  const route = await resolveRoute({
    routeId: driverData.assignedRouteId,
    routeName: driverData.assignedRoute,
    city: driverData.city
  });

  if (!route) {
    const error = new Error('La ruta asignada al chofer ya no existe o no corresponde a su ciudad.');
    error.status = 409;
    throw error;
  }

  return {
    assignedRoute: route.name,
    assignedRouteId: route.id,
    city: route.city
  };
};

/**
 * Updates the real-time coordinates of an active driver.
 * Uses denormalization and conditional queries to minimize database read operations.
 * POST /api/drivers/location
 */
export const updateDriverLocation = async (req, res, next) => {
  try {
    const { latitude, longitude, isTracking } = req.body;

    // 1. Validation check
    if (
      typeof latitude !== 'number' || latitude < -90 || latitude > 90 ||
      typeof longitude !== 'number' || longitude < -180 || longitude > 180 ||
      typeof isTracking !== 'boolean'
    ) {
      return res.status(400).json({
        success: false,
        error: "Campos requeridos o en formato inválido: latitude, longitude, isTracking"
      });
    }

    const cleanChoferId = req.user.uid;
    const activeDriverRef = db.collection('active_drivers').doc(cleanChoferId);
    const activeSnap = await activeDriverRef.get();

    // 2. Conditional Read Optimization
    if (!activeSnap.exists) {
      // First update of shift - verify driver exists in drivers profile collection and copy profile info
      console.log(`[Firestore Read] Active driver session not found for ${cleanChoferId}. Verifying profile...`);
      const driverData = req.driver;
      const routeFields = await getDriverRouteFields(driverData);

      // Write complete profile details + coordinates + tracking status
      await activeDriverRef.set({
        fullName: driverData.fullName,
        ...routeFields,
        vehicleType: driverData.vehicleType,
        vehiclePlate: driverData.vehiclePlate,
        latitude,
        longitude,
        isTracking,
        updatedAt: new Date().toISOString()
      });
    } else {
      const activeDriver = activeSnap.data();
      const update = {
        latitude,
        longitude,
        isTracking,
        updatedAt: new Date().toISOString()
      };

      // Upgrade records written before assignedRouteId existed. This makes an
      // already-active legacy driver visible again on its next location ping.
      if (!activeDriver.assignedRouteId || !activeDriver.city) {
        Object.assign(update, await getDriverRouteFields(req.driver));
      }

      await activeDriverRef.update(update);
    }

    return res.status(200).json({
      success: true,
      message: "Ubicación del chofer actualizada."
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * Retrieves the list of active tracking drivers on a specific route.
 * Optimized with a single database query to avoid N+1 reads.
 * GET /api/drivers/locations
 */
export const getActiveDrivers = async (req, res, next) => {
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

    // Look up the route first. "Ruta B" exists in more than one city, so a
    // display name alone cannot safely identify the passenger's route.
    const routeSnap = await db.collection('routes').doc(cleanRouteId).get();
    if (!routeSnap.exists) {
      return res.status(404).json({ success: false, error: 'Ruta no encontrada' });
    }
    const route = { id: routeSnap.id, ...routeSnap.data() };

    // Canonical records use assignedRouteId. The label query supports the
    // legacy active documents while they are migrated below. Both queries use
    // a single equality filter, avoiding a new composite Firestore index.
    const [canonicalSnap, legacySnap] = await Promise.all([
      db.collection('active_drivers').where('assignedRouteId', '==', cleanRouteId).get(),
      db.collection('active_drivers').where('assignedRoute', '==', route.name).get()
    ]);

    if (canonicalSnap.empty && legacySnap.empty) {
      return res.status(200).json({
        success: true,
        drivers: []
      });
    }

    const activeDrivers = [];
    const seenDrivers = new Set();
    const twoMinutesAgo = Date.now() - 120000;

    // Resolve legacy records through their driver profile so a San Pedro
    // "Ruta B" cannot leak into La Romana's map. The resolved ID is saved so
    // this compatibility path is only needed once per active session.
    const addDriverIfCurrent = async (doc) => {
      const data = doc.data();
      if (!data.isTracking || !data.updatedAt || seenDrivers.has(doc.id)) return;

      const updatedAtMs = Date.parse(data.updatedAt);
      if (!Number.isFinite(updatedAtMs) || updatedAtMs < twoMinutesAgo) return;

      let matchesRoute = data.assignedRouteId === cleanRouteId;
      if (!matchesRoute && !data.assignedRouteId && data.assignedRoute === route.name) {
        const driverSnap = await db.collection('drivers').doc(doc.id).get();
        if (driverSnap.exists) {
          const routeFields = await getDriverRouteFields(driverSnap.data());
          matchesRoute = routeFields.assignedRouteId === cleanRouteId;
          if (matchesRoute) {
            await doc.ref.update(routeFields);
          }
        }
      }

      if (!matchesRoute) return;
      seenDrivers.add(doc.id);
      activeDrivers.push({
        choferId: doc.id,
        fullName: data.fullName,
        latitude: data.latitude,
        longitude: data.longitude,
        vehicleType: data.vehicleType,
        vehiclePlate: data.vehiclePlate
      });
    };

    await Promise.all([
      ...canonicalSnap.docs.map(addDriverIfCurrent),
      ...legacySnap.docs.map(addDriverIfCurrent)
    ]);

    return res.status(200).json({
      success: true,
      drivers: activeDrivers
    });
  } catch (err) {
    return next(err);
  }
};
