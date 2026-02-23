// ─── lineOfMen — Perpendicular Line Generation Algorithm ──────────────────────
// Ported from TemplateApp.jsx (geo-location-system)
// Generates homme positions distributed evenly on both sides of a polyline.

import type { LinePoint } from '../types';

// Haversine distance (inline, no external dependency)
function haversineDistance(
  lat1: number, lon1: number,
  lat2: number, lon2: number,
): number {
  const R = 6_371_000; // Earth radius in metres
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);

  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// Project a point perpendicular to the bearing of a segment.
// side 'left'  → bearing + 90°
// side 'right' → bearing - 90°
function projectPerpendicular(
  baseLat: number, baseLng: number,
  segLat2: number, segLng2: number,
  distanceMetres: number,
  side: 'left' | 'right',
): { lat: number; lng: number } {
  const bearing = Math.atan2(
    Math.sin(((segLng2 - baseLng) * Math.PI) / 180) *
      Math.cos((segLat2 * Math.PI) / 180),
    Math.cos((baseLat * Math.PI) / 180) *
      Math.sin((segLat2 * Math.PI) / 180) -
      Math.sin((baseLat * Math.PI) / 180) *
        Math.cos((segLat2 * Math.PI) / 180) *
        Math.cos(((segLng2 - baseLng) * Math.PI) / 180),
  );

  const perpBearing = bearing + (side === 'left' ? Math.PI / 2 : -Math.PI / 2);

  const R = 6_371_000;
  const lat1Rad = (baseLat * Math.PI) / 180;
  const lon1Rad = (baseLng * Math.PI) / 180;

  const lat2Rad = Math.asin(
    Math.sin(lat1Rad) * Math.cos(distanceMetres / R) +
      Math.cos(lat1Rad) * Math.sin(distanceMetres / R) * Math.cos(perpBearing),
  );

  const lon2Rad =
    lon1Rad +
    Math.atan2(
      Math.sin(perpBearing) * Math.sin(distanceMetres / R) * Math.cos(lat1Rad),
      Math.cos(distanceMetres / R) - Math.sin(lat1Rad) * Math.sin(lat2Rad),
    );

  return {
    lat: (lat2Rad * 180) / Math.PI,
    lng: (lon2Rad * 180) / Math.PI,
  };
}

/**
 * Compute positions for `count` hommes distributed equally on both sides of
 * the polyline defined by `linePoints`, each offset by `offsetMeters` metres.
 *
 * Returns an array of {lat, lng} objects.
 * If fewer than 2 points are provided the function returns an empty array.
 */
export function computePerpendicularPoints(
  linePoints: LinePoint[],
  count: number,
  offsetMeters: number,
): Array<{ lat: number; lng: number }> {
  if (linePoints.length < 2) return [];

  // Build segment lengths
  const segments: number[] = [];
  let totalDistance = 0;

  for (let i = 0; i < linePoints.length - 1; i++) {
    const d = haversineDistance(
      linePoints[i].lat, linePoints[i].lng,
      linePoints[i + 1].lat, linePoints[i + 1].lng,
    );
    segments.push(d);
    totalDistance += d;
  }

  if (totalDistance === 0) return [];

  const personnelPerSide = Math.floor(count / 2);
  // Spacing between consecutive men on one side
  const spacing =
    personnelPerSide > 1 ? totalDistance / (personnelPerSide - 1) : totalDistance;

  const result: Array<{ lat: number; lng: number }> = [];

  for (const side of ['left', 'right'] as const) {
    for (let i = 0; i < personnelPerSide; i++) {
      const targetDist = i * spacing;

      // Find the segment containing targetDist
      let accumulated = 0;
      let segIdx = 0;
      let distInSeg = 0;

      for (let s = 0; s < segments.length; s++) {
        if (accumulated + segments[s] >= targetDist) {
          segIdx = s;
          distInSeg = targetDist - accumulated;
          break;
        }
        accumulated += segments[s];
      }

      if (segIdx >= linePoints.length - 1 || segments[segIdx] === 0) continue;

      const fraction = distInSeg / segments[segIdx];
      const baseLat =
        linePoints[segIdx].lat +
        (linePoints[segIdx + 1].lat - linePoints[segIdx].lat) * fraction;
      const baseLng =
        linePoints[segIdx].lng +
        (linePoints[segIdx + 1].lng - linePoints[segIdx].lng) * fraction;

      const pos = projectPerpendicular(
        baseLat, baseLng,
        linePoints[segIdx + 1].lat, linePoints[segIdx + 1].lng,
        offsetMeters,
        side,
      );

      result.push(pos);
    }
  }

  return result;
}
