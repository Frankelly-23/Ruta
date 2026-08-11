import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { db } from './services/firebase.service.js';

// Bounding boxes to filter stray LineString features from wrong cities
const CITY_BOUNDS = {
  'La Romana': { minLat: 18.38, maxLat: 18.48, minLng: -69.05, maxLng: -68.85 },
  'San Pedro': { minLat: 18.42, maxLat: 18.50, minLng: -69.35, maxLng: -69.25 }
};

function parseGeoJSONRoute(filename, expectedCity) {
  const filePath = path.join(process.cwd(), '../Rutas', filename);
  const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  let stops = [];
  let segments = []; // collect LineString segments separately
  const bounds = expectedCity ? CITY_BOUNDS[expectedCity] : null;

  data.features.forEach(feature => {
    if (!feature.geometry) return;

    if (feature.geometry.type === 'Point') {
      const [lng, lat] = feature.geometry.coordinates;
      stops.push({
        name: feature.properties?.name || 'Parada',
        latitude: lat,
        longitude: lng
      });
    } else if (feature.geometry.type === 'LineString' || feature.geometry.type === 'MultiLineString') {
      let pts = feature.geometry.type === 'LineString'
        ? feature.geometry.coordinates
        : [].concat(...feature.geometry.coordinates);

      // Skip LineString features whose first coordinate falls outside the expected city
      if (bounds && pts.length > 0) {
        const [firstLng, firstLat] = pts[0];
        if (firstLat < bounds.minLat || firstLat > bounds.maxLat ||
            firstLng < bounds.minLng || firstLng > bounds.maxLng) {
          console.log(`  ⚠️ Skipping stray LineString in ${filename} (first point ${firstLat},${firstLng} outside ${expectedCity} bounds)`);
          return;
        }
      }

      if (pts.length > 0) {
        segments.push(pts);
      }
    }
  });

  // Chain segments in connected order by matching endpoints
  let coords = [];
  if (segments.length === 1) {
    // Single segment — use directly
    segments[0].forEach(pt => {
      coords.push({ longitude: pt[0], latitude: pt[1] });
    });
  } else if (segments.length > 1) {
    const used = new Set();
    // Start with the first segment
    let chain = [...segments[0]];
    used.add(0);

    const dist = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);

    while (used.size < segments.length) {
      const chainEnd = chain[chain.length - 1];
      let bestIdx = -1;
      let bestDist = Infinity;
      let bestReverse = false;

      for (let i = 0; i < segments.length; i++) {
        if (used.has(i)) continue;
        const seg = segments[i];
        const dStart = dist(chainEnd, seg[0]);
        const dEnd = dist(chainEnd, seg[seg.length - 1]);

        if (dStart < bestDist) {
          bestDist = dStart;
          bestIdx = i;
          bestReverse = false;
        }
        if (dEnd < bestDist) {
          bestDist = dEnd;
          bestIdx = i;
          bestReverse = true;
        }
      }

      if (bestIdx === -1) break;
      used.add(bestIdx);
      const seg = bestReverse ? [...segments[bestIdx]].reverse() : segments[bestIdx];
      chain.push(...seg);
    }

    // Deduplicate consecutive points
    chain.forEach(pt => {
      const last = coords[coords.length - 1];
      if (!last || last.longitude !== pt[0] || last.latitude !== pt[1]) {
        coords.push({ longitude: pt[0], latitude: pt[1] });
      }
    });
  }

  return { coords, stops };
}

const laRomanaA = parseGeoJSONRoute('Ruta-A-LRM.geojson', 'La Romana');
const laRomanaB = parseGeoJSONRoute('Ruta-B-LRM.geojson', 'La Romana');
const sanPedroA = parseGeoJSONRoute('Ruta-A-Subiendo-SPM.geojson', 'San Pedro');
const sanPedroB = parseGeoJSONRoute('Ruta-B-SPM.geojson', 'San Pedro');
const sanPedroC = parseGeoJSONRoute('Ruta-C-SPM.geojson', 'San Pedro');

const routesToSeed = [
  {
    id: "la_romana_ruta_a",
    city: "La Romana",
    name: "Ruta A",
    vehicleType: "carrito",
    price: 50,
    coordinates: laRomanaA.coords,
    stops: laRomanaA.stops
  },
  {
    id: "la_romana_ruta_b",
    city: "La Romana",
    name: "Ruta B",
    vehicleType: "carrito",
    price: 50,
    coordinates: laRomanaB.coords,
    stops: laRomanaB.stops
  },
  {
    id: "san_pedro_ruta_a",
    city: "San Pedro",
    name: "Ruta A",
    vehicleType: "guaguita",
    price: 40,
    coordinates: sanPedroA.coords,
    stops: sanPedroA.stops
  },
  {
    id: "san_pedro_ruta_b",
    city: "San Pedro",
    name: "Ruta B",
    vehicleType: "guaguita",
    price: 40,
    coordinates: sanPedroB.coords,
    stops: sanPedroB.stops
  },
  {
    id: "san_pedro_ruta_c",
    city: "San Pedro",
    name: "Ruta C",
    vehicleType: "guaguita",
    price: 40,
    coordinates: sanPedroC.coords,
    stops: sanPedroC.stops
  }
];

async function seed() {
  console.log('🌱 Seeding definitive routes in Firestore with GeoJSON data and prices...');
  
  // Delete legacy/deprecated route if present
  console.log('🗑️ Removing deprecated route la_romana_ruta_c if present...');
  await db.collection('routes').doc('la_romana_ruta_c').delete();

  const batch = db.batch();

  for (const route of routesToSeed) {
    const docRef = db.collection('routes').doc(route.id);
    batch.set(docRef, {
      city: route.city,
      name: route.name,
      vehicleType: route.vehicleType,
      price: route.price,
      coordinates: route.coordinates,
      stops: route.stops,
      updatedAt: new Date().toISOString()
    });
  }

  await batch.commit();
  console.log('✅ Seeding completed successfully. Definitive routes and prices written to database.');
  process.exit(0);
}

seed().catch(err => {
  console.error('❌ Seeding failed:', err);
  process.exit(1);
});
