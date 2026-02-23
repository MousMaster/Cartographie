// ─── Persistence service ──────────────────────────────────────────────────────
// LocalStorage-backed CRUD for SavedRoute.
// Also handles GeoJSON import / export.

import type { GpsPosition, SavedRoute } from '../types';

export const STORAGE_KEY = 'geo-routes-data';

// ─── LocalStorage helpers ─────────────────────────────────────────────────────

export function loadRoutes(): SavedRoute[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as SavedRoute[];
  } catch {
    return [];
  }
}

function persistAll(routes: SavedRoute[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(routes));
  } catch (err) {
    console.error('[RouteRecordingModule] Failed to persist routes:', err);
  }
}

export function saveRoute(route: SavedRoute): void {
  const existing = loadRoutes();
  // Replace if same id, otherwise append
  const idx = existing.findIndex(r => r.id === route.id);
  if (idx !== -1) {
    existing[idx] = route;
  } else {
    existing.push(route);
  }
  persistAll(existing);
}

export function deleteRoute(id: string): void {
  const existing = loadRoutes().filter(r => r.id !== id);
  persistAll(existing);
}

// ─── GeoJSON export ───────────────────────────────────────────────────────────

export function exportRouteAsGeoJSON(route: SavedRoute): string {
  const geojson = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: {
          name:        route.name,
          distanceKm:  route.distanceKm,
          durationMs:  route.durationMs,
          createdAt:   route.createdAt,
        },
        geometry: {
          type: 'LineString',
          coordinates: route.positions.map(p => [p.lng, p.lat, p.timestamp]),
        },
      },
    ],
  };
  return JSON.stringify(geojson, null, 2);
}

// ─── GeoJSON import ───────────────────────────────────────────────────────────

interface GeoJSONFeatureCollection {
  type: string;
  features: GeoJSONFeature[];
}

interface GeoJSONFeature {
  type: string;
  properties: Record<string, unknown>;
  geometry: {
    type: string;
    coordinates: number[][];
  };
}

export function importFromGeoJSON(geojson: string): SavedRoute | null {
  try {
    const parsed = JSON.parse(geojson) as GeoJSONFeatureCollection;

    if (parsed.type !== 'FeatureCollection' || !Array.isArray(parsed.features)) {
      return null;
    }

    const feature = parsed.features.find(
      (f): f is GeoJSONFeature =>
        f.type === 'Feature' && f.geometry?.type === 'LineString',
    );

    if (!feature) return null;

    const positions: GpsPosition[] = feature.geometry.coordinates.map(coord => ({
      lng:       coord[0],
      lat:       coord[1],
      timestamp: coord[2] ?? Date.now(),
    }));

    const props = feature.properties;

    return {
      id:         `imported-${Date.now()}`,
      name:       (props['name'] as string | undefined) ?? 'Route importee',
      positions,
      distanceKm: (props['distanceKm'] as number | undefined) ?? 0,
      durationMs: (props['durationMs'] as number | undefined) ?? 0,
      createdAt:  (props['createdAt']  as number | undefined) ?? Date.now(),
    };
  } catch {
    return null;
  }
}
