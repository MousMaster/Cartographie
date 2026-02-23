// ─── MapView ──────────────────────────────────────────────────────────────────
// Renders the Leaflet map and mounts the headless MapInitializer bridge.
// Centered on Mauritania by default — change center/zoom as needed.

import React from 'react';
import { MapContainer, TileLayer } from 'react-leaflet';
import MapInitializer from './MapInitializer';
import 'leaflet/dist/leaflet.css';

const MapView: React.FC = () => (
  <MapContainer
    center={[18.0735, -15.9582]}
    zoom={7}
    style={{ width: '100%', height: '100%' }}
  >
    <TileLayer
      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    />
    <MapInitializer />
  </MapContainer>
);

export default MapView;
