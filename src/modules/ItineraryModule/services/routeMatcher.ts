// ─── routeMatcher.ts ──────────────────────────────────────────────────────────
// Geodesic route-snapping utilities using @turf/turf.
// All coordinates are [lng, lat] (GeoJSON convention).

import * as turf from '@turf/turf';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface SnapResult {
  /** [lng, lat] of the projected point on the route */
  snapped: [number, number];
  /** Index of the nearest segment */
  index: number;
  /** Distance along the route from start to snapped point, in metres */
  locationOnRoute: number;
  /** Straight-line distance from GPS position to route, in metres */
  distanceToRoute: number;
}

// ─── snapToRoute ──────────────────────────────────────────────────────────────

/**
 * Projects a GPS position onto the nearest segment of the route.
 *
 * @param position     - [lng, lat] current GPS position
 * @param routeCoords  - [lng, lat][] route coordinates
 */
export function snapToRoute(
  position: [number, number],
  routeCoords: [number, number][],
): SnapResult | null {
  if (routeCoords.length < 2) return null;

  const line    = turf.lineString(routeCoords);
  const pt      = turf.point(position);
  const snapped = turf.nearestPointOnLine(line, pt, { units: 'meters' });

  const coords = snapped.geometry.coordinates as [number, number];
  const dist   = snapped.properties.dist   ?? 0;
  const idx    = snapped.properties.index  ?? 0;
  const loc    = snapped.properties.location ?? 0;

  return {
    snapped:         coords,
    index:           idx,
    locationOnRoute: loc,
    distanceToRoute: dist,
  };
}

// ─── remainingDistance ────────────────────────────────────────────────────────

/**
 * Remaining distance from a point along the route to the end, in metres.
 *
 * @param locationOnRoute - metres from start to current position
 * @param routeCoords     - [lng, lat][]
 */
export function remainingDistance(
  locationOnRoute: number,
  routeCoords: [number, number][],
): number {
  if (routeCoords.length < 2) return 0;
  const total = turf.length(turf.lineString(routeCoords), { units: 'meters' });
  return Math.max(0, total - locationOnRoute);
}

// ─── progressPercent ─────────────────────────────────────────────────────────

/**
 * Progress along the route, 0–100 %.
 *
 * @param locationOnRoute - metres from start
 * @param totalLength     - total route length in metres
 */
export function progressPercent(
  locationOnRoute: number,
  totalLength: number,
): number {
  if (totalLength === 0) return 0;
  return Math.min(100, Math.max(0, (locationOnRoute / totalLength) * 100));
}

// ─── isDeviated ──────────────────────────────────────────────────────────────

/**
 * Returns true when the GPS position is farther from the route than the threshold.
 *
 * @param distanceToRoute - metres between GPS and route
 * @param thresholdM      - deviation threshold in metres
 */
export function isDeviated(distanceToRoute: number, thresholdM: number): boolean {
  return distanceToRoute > thresholdM;
}

// ─── reverseRoute ─────────────────────────────────────────────────────────────

/**
 * Reverses the order of route coordinates (for navigating back).
 */
export function reverseRoute(coords: [number, number][]): [number, number][] {
  return [...coords].reverse();
}

// ─── routeLength ─────────────────────────────────────────────────────────────

/**
 * Total length of a route in metres.
 */
export function routeLength(coords: [number, number][]): number {
  if (coords.length < 2) return 0;
  return turf.length(turf.lineString(coords), { units: 'meters' });
}

// ─── bearingTo ───────────────────────────────────────────────────────────────

/**
 * Compass bearing from `from` to `to`, normalised to [0, 360).
 *
 * @param from - [lng, lat]
 * @param to   - [lng, lat]
 */
export function bearingTo(from: [number, number], to: [number, number]): number {
  const b = turf.bearing(turf.point(from), turf.point(to));
  return (b + 360) % 360;
}
