// ─── OfflineTileLayer ─────────────────────────────────────────────────────────
// Drop-in replacement for react-leaflet <TileLayer />.
// Serves tiles from IndexedDB when available, falls back to network,
// and caches fetched tiles for offline use.
// Ported faithfully from the legacy OfflineTileLayer.jsx.

import { useEffect, useRef } from 'react';
import { useMap } from 'react-leaflet';
import L from 'leaflet';
import { getTile, putTile, buildTileUrl } from '../offline/tileStorage';

const GREY_PIXEL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mPMzc2vBwAELgG6jSApVQAAAABJRU5ErkJggg==';

const DEFAULT_ATTRIBUTION: Record<string, string> = {
  osm:           '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  'esri-imagery':'&copy; Esri, Maxar, Earthstar Geographics',
  'esri-topo':   '&copy; Esri, HERE, Garmin',
};

interface Props {
  provider?:    string;
  attribution?: string;
  maxZoom?:     number;
  [key: string]: unknown;
}

const OfflineTileLayer: React.FC<Props> = ({
  provider = 'osm',
  attribution,
  maxZoom = 19,
  ...rest
}) => {
  const map      = useMap();
  const layerRef = useRef<L.TileLayer | null>(null);

  useEffect(() => {
    if (!map) return;

    // Extend L.TileLayer to override tile creation
    const OfflineLayer = L.TileLayer.extend({
      createTile(
        coords: L.Coords,
        done: L.DoneCallback,
      ): HTMLImageElement {
        const tile = document.createElement('img');
        tile.alt = '';
        tile.setAttribute('role', 'presentation');

        const { x, y, z } = coords;

        getTile(provider, z, x, y)
          .then(blob => {
            if (blob) {
              const url    = URL.createObjectURL(blob);
              tile.onload  = () => URL.revokeObjectURL(url);
              tile.src     = url;
              done(undefined, tile);
            } else {
              const networkUrl = buildTileUrl(provider, z, x, y);
              return fetch(networkUrl)
                .then(res => {
                  if (!res.ok) throw new Error(`HTTP ${res.status}`);
                  return res.blob();
                })
                .then(fetchedBlob => {
                  putTile(provider, z, x, y, fetchedBlob).catch(() => {});
                  const url   = URL.createObjectURL(fetchedBlob);
                  tile.onload = () => URL.revokeObjectURL(url);
                  tile.src    = url;
                  done(undefined, tile);
                });
            }
          })
          .catch(() => {
            tile.src = GREY_PIXEL;
            tile.style.backgroundColor = '#e2e8f0';
            done(undefined, tile);
          });

        return tile;
      },
    });

    const LayerCtor = OfflineLayer as unknown as new (url: string, options?: L.TileLayerOptions) => L.TileLayer;
    const layer = new LayerCtor('', {
      attribution: attribution ?? DEFAULT_ATTRIBUTION[provider] ?? DEFAULT_ATTRIBUTION['osm'],
      maxZoom,
      ...rest,
    });

    layer.addTo(map);
    layerRef.current = layer;

    return () => {
      if (layerRef.current) {
        map.removeLayer(layerRef.current);
        layerRef.current = null;
      }
    };
  }, [map, provider, attribution, maxZoom]);

  return null;
};

export default OfflineTileLayer;
