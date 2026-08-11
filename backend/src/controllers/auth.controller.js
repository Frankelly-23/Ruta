import { db } from '../services/firebase.service.js';
import { resolveRoute } from '../services/route.service.js';

// Regex patterns for validation
const UID_REGEX = /^[a-zA-Z0-9_-]{28,128}$/;
const FULL_NAME_REGEX = /^[a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s'\-\.]{3,100}$/;
const PLATE_REGEX = /^[A-Z]{1,2}\d{4,7}$/;
const ROUTE_REGEX = /^[a-zA-ZáéíóúÁÉÍÓÚñÑüÜ0-9\s'\-\.\/]{5,100}$/;

const VALID_VEHICLE_TYPES = new Set(['guaguita', 'carrito']);

/**
 * Registra un chofer en la colección "drivers" de Firestore con estrictas validaciones de seguridad.
 * @param {} req
 * @param {object} res 
 * @param {function} next 
 */
export const registerDriver = async (req, res, next) => {
  try {
    const { fullName, vehiclePlate, vehicleType, assignedRoute, city } = req.body;

    // 1. Validate presence and basic type check
    if (
      typeof fullName !== 'string' ||
      typeof vehiclePlate !== 'string' ||
      typeof vehicleType !== 'string' ||
      typeof assignedRoute !== 'string' ||
      typeof city !== 'string'
    ) {
      return res.status(400).json({
        success: false,
        error: "Campos requeridos: fullName, vehiclePlate, vehicleType, assignedRoute, city (todos deben ser texto)"
      });
    }

    const cleanUid = req.user.uid;
    const cleanFullName = fullName.trim();
    const cleanPlate = vehiclePlate.replace(/[\s-]/g, '').toUpperCase();
    const cleanVehicleType = vehicleType.trim().toLowerCase();
    const cleanRoute = assignedRoute.trim();
    const cleanCity = city.trim();

    // 2. Firebase UID validation. The ID always comes from the verified token,
    // never from the request body.
    if (!UID_REGEX.test(cleanUid)) {
      return res.status(400).json({
        success: false,
        error: "Formato de UID inválido. Debe ser una clave alfanumérica de Firebase."
      });
    }

    // 3. Name validation (no special characters or numbers allowed)
    if (!FULL_NAME_REGEX.test(cleanFullName)) {
      return res.status(400).json({
        success: false,
        error: "El nombre completo debe tener entre 3 y 100 caracteres y solo contener letras, espacios, guiones o puntos."
      });
    }

    // 4. Dominican Republic Plate validation (letters followed by digits)
    if (!PLATE_REGEX.test(cleanPlate)) {
      return res.status(400).json({
        success: false,
        error: "Formato de placa inválido. Debe corresponder a una placa dominicana válida (ej. A123456 o PP123456)."
      });
    }

    // 5. Vehicle Type validation (closed enum set check)
    if (!VALID_VEHICLE_TYPES.has(cleanVehicleType)) {
      return res.status(400).json({
        success: false,
        error: `Tipo de vehículo inválido. Tipos admitidos: ${Array.from(VALID_VEHICLE_TYPES).join(', ')}.`
      });
    }

    // 6. Assigned Route validation (no injections, basic letters, accents, numbers, dashes and slashes)
    if (!ROUTE_REGEX.test(cleanRoute)) {
      return res.status(400).json({
        success: false,
        error: "La ruta asignada debe tener entre 5 y 100 caracteres y no contener caracteres especiales extraños."
      });
    }

    // 7. City validation
    if (cleanCity !== 'La Romana' && cleanCity !== 'San Pedro') {
      return res.status(400).json({
        success: false,
        error: "Ciudad inválida. Ciudades permitidas: La Romana, San Pedro."
      });
    }

    // The route name is useful to show to the driver, but it is not unique
    // across cities. Persist the canonical route document ID for map lookups.
    const route = await resolveRoute({ routeName: cleanRoute, city: cleanCity });
    if (!route) {
      return res.status(400).json({
        success: false,
        error: 'La ruta seleccionada no existe para la ciudad indicada.'
      });
    }

    // Profiles created before the unique plate index existed may not have an
    // index document yet. Check them once before relying on the transaction
    // below; concurrent new registrations are still protected by the index.
    const legacyPlateMatch = await db.collection('drivers')
      .where('vehiclePlate', '==', cleanPlate)
      .limit(1)
      .get();
    if (!legacyPlateMatch.empty) {
      return res.status(409).json({
        success: false,
        error: 'La placa ya está registrada en otra cuenta de chofer.'
      });
    }

    const driverRef = db.collection('drivers').doc(cleanUid);
    const plateRef = db.collection('driver_plates').doc(cleanPlate);
    const approvalRequired = process.env.DRIVER_APPROVAL_REQUIRED === 'true';

    // The plate document is a unique index. A Firestore transaction makes the
    // constraint safe even when two registrations arrive at the same time.
    await db.runTransaction(async (transaction) => {
      const [existingDriver, plateOwner] = await Promise.all([
        transaction.get(driverRef),
        transaction.get(plateRef)
      ]);

      if (existingDriver.exists) {
        const error = new Error('Esta cuenta ya tiene un perfil de chofer.');
        error.status = 409;
        throw error;
      }
      if (plateOwner.exists) {
        const error = new Error('La placa ya está registrada en otra cuenta de chofer.');
        error.status = 409;
        throw error;
      }

      const createdAt = new Date().toISOString();
      transaction.set(driverRef, {
        fullName: cleanFullName,
        vehiclePlate: cleanPlate,
        vehicleType: cleanVehicleType,
        assignedRoute: route.name,
        assignedRouteId: route.id,
        city: route.city,
        status: approvalRequired ? 'pending' : 'active',
        createdAt
      });
      transaction.set(plateRef, { driverId: cleanUid, createdAt });
    });

    return res.status(201).json({
      success: true,
      message: "Driver profile registered successfully.",
      driverId: cleanUid,
      pendingApproval: approvalRequired
    });
  } catch (err) {
    return next(err);
  }
};

// TODOS: (Frankelly) check if the plate exits on the Rep. Dom registries, check if the driver has a licence,
// basicly check if the driver is really a driver, and not a passenger or something else, check the formats of everything.
// need an enum for the routes. resume more checks.
