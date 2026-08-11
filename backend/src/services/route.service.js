import { db } from './firebase.service.js';

/**
 * Resolves a route to the Firestore document ID used by the passenger map.
 * Driver profiles created before route IDs were introduced only contain a
 * display name (for example, "Ruta B"), so the city is required to make that
 * legacy value unambiguous.
 */
export const resolveRoute = async ({ routeId, routeName, city }) => {
  const cleanRouteId = typeof routeId === 'string' ? routeId.trim() : '';
  const cleanRouteName = typeof routeName === 'string' ? routeName.trim() : '';
  const cleanCity = typeof city === 'string' ? city.trim() : '';

  if (cleanRouteId) {
    const routeSnap = await db.collection('routes').doc(cleanRouteId).get();
    if (routeSnap.exists) {
      const route = routeSnap.data();
      if (!cleanCity || route.city === cleanCity) {
        return { id: routeSnap.id, ...route };
      }
    }
  }

  if (!cleanRouteName || !cleanCity) {
    return null;
  }

  // Query only by city so no composite Firestore index is required.
  const cityRoutes = await db.collection('routes')
    .where('city', '==', cleanCity)
    .get();

  const matchingRoute = cityRoutes.docs.find((doc) => doc.data().name === cleanRouteName);
  return matchingRoute ? { id: matchingRoute.id, ...matchingRoute.data() } : null;
};
