// ─── MapInitializer ───────────────────────────────────────────────────────────
// Headless component rendered INSIDE react-leaflet's MapContainer.
// useMap() gives us the native Leaflet map instance → injected into CoreEngine.
// This is the only bridge between react-leaflet and the Core.

import { useEffect } from 'react';
import { useMap } from 'react-leaflet';
import { CoreEngine } from '../core/CoreEngine';

const MapInitializer: React.FC = () => {
  const map = useMap();

  useEffect(() => {
    CoreEngine.getInstance().setMap(map);
  }, [map]);

  return null;
};

export default MapInitializer;
