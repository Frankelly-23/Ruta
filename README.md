# RUTA

RUTA es una plataforma de movilidad urbana para consultar rutas de transporte público, localizar unidades activas y digitalizar el cobro de pasajes con una billetera y códigos QR. La aplicación atiende dos perfiles: pasajero y chofer.

El proyecto está orientado inicialmente a rutas de La Romana y San Pedro de Macorís, República Dominicana, y está preparado para recibir contribuciones de otras ciudades.

## Pantallas

<p align="center">
  <img src="imagenes/seleccion-de-rol.jpg" alt="Selección de pasajero o chofer" width="22%" />
  <img src="imagenes/mapa-y-rutas.jpg" alt="Mapa con trazado de ruta, paradas y destino" width="22%" />
  <img src="imagenes/panel-del-chofer.jpg" alt="Panel operativo del chofer" width="22%" />
  <img src="imagenes/cobro-qr.jpg" alt="Confirmación de cobro mediante QR" width="22%" />
</p>

## Funcionalidades

- Consulta de rutas, paradas y tarifas desde un mapa interactivo.
- Ubicación del pasajero y cálculo de la distancia al punto más cercano de la ruta.
- Visualización de choferes activos que comparten su ubicación.
- Billetera digital, historial de movimientos y recargas.
- Pago de pasajes con códigos QR de corta duración.
- Perfil de chofer con ruta asignada, transmisión de ubicación y escáner QR.
- Panel administrativo para la gestión operativa de rutas y tarifas.

## Arquitectura

```mermaid
flowchart LR
    A[Aplicación móvil React Native] -->|HTTPS / REST| B[API Node.js / Express]
    C[Panel administrativo web] -->|HTTPS / REST| B
    B --> D[Firebase Authentication]
    B --> E[Cloud Firestore]
    A --> F[Leaflet en WebView]
    F --> G[OpenStreetMap]
    B --> H[Pasarela Azul]
```

La aplicación móvil utiliza React Native. El mapa se renderiza con Leaflet dentro de un WebView y consume mosaicos de OpenStreetMap. El backend en Express concentra autenticación, billetera, cobro QR, conductores, viajes y rutas. Firebase Authentication y Cloud Firestore administran identidad y persistencia.

## Estructura del repositorio

```text
.
├── backend/          API REST con Node.js, Express y Firebase Admin
├── frontend/         Aplicación móvil React Native
├── Rutas/            Trazados y paradas en formato GeoJSON
├── imagenes/         Capturas curadas que se publican en GitHub y este README
├── admin-panel.html  Panel administrativo
└── docker-compose.yml
```

## Ejecutar el proyecto

### Requisitos

- Node.js 20 o superior
- Docker y Docker Compose
- Android Studio o un dispositivo Android configurado para desarrollo móvil
- Un proyecto de Firebase con credenciales de Firebase Admin

### Backend

1. Cree el archivo de configuración local a partir del ejemplo:

   ```bash
   cp backend/.env.example backend/.env
   ```

2. Complete en `backend/.env` las credenciales de Firebase, los secretos QR y la configuración de pagos que corresponda.

3. Inicie la API:

   ```bash
   docker compose up --build
   ```

4. Compruebe el servicio en `http://localhost:2323/health`.

### Aplicación móvil

```bash
npm --prefix frontend install
npm --prefix frontend run android:tunnel
```

El comando de desarrollo prepara la conexión del dispositivo Android con la API. Consulte los scripts de `frontend/package.json` para las variantes disponibles.

## Contribuir rutas de tu ciudad

Las contribuciones de rutas son bienvenidas. Cualquier persona puede aportar los recorridos de su ciudad en la carpeta [`Rutas/`](Rutas/).

1. Cree un archivo GeoJSON con un nombre claro, siguiendo la convención existente, por ejemplo: `Ruta-A-SDQ.geojson`.
2. Use un `FeatureCollection` que contenga:
   - Uno o más `LineString` o `MultiLineString` para el recorrido.
   - `Point` para cada parada, con `properties.name`.
   - Coordenadas GeoJSON en el orden `[longitud, latitud]`.
3. Incluya la ciudad, el nombre de la ruta, el tipo de vehículo y la tarifa propuesta en la descripción del pull request.
4. Actualice `backend/src/seed.js` para registrar el archivo, los límites geográficos de la ciudad y los metadatos de la ruta antes de cargarla en Firestore.
5. Verifique visualmente el trazado, las paradas y el sentido de circulación antes de abrir el pull request.

Ejemplo mínimo:

```json
{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "properties": { "name": "Parada principal" },
      "geometry": {
        "type": "Point",
        "coordinates": [-69.0, 18.42]
      }
    },
    {
      "type": "Feature",
      "properties": {},
      "geometry": {
        "type": "LineString",
        "coordinates": [
          [-69.0, 18.42],
          [-68.99, 18.43]
        ]
      }
    }
  ]
}
```

No incluya ubicaciones privadas, datos personales o archivos exportados por el sistema operativo. Los archivos `*:Zone.Identifier` se ignoran automáticamente.

## Variables de entorno

Use [`backend/.env.example`](backend/.env.example) como referencia. Los valores de `FIREBASE_PRIVATE_KEY`, `QR_SECRET`, credenciales de Azul y cualquier archivo de cuenta de servicio son secretos: no deben subirse a GitHub.

## Créditos de cartografía

Los mapas se muestran con Leaflet y datos cartográficos de OpenStreetMap y sus colaboradores.

## Licencia

Este repositorio no incluye una licencia todavía. Antes de reutilizar o distribuir el código, confirme los términos con las personas mantenedoras del proyecto.
