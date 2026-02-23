// ─── Geometric Utilities ──────────────────────────────────────────────────────
// Perpendicular offset computation for tactical "line of men" annotation.
// Uses Haversine bearing + rhumb-line projection for short distances.

const EARTH_R = 6_371_000; // metres

export interface GeoPoint { lat: number; lng: number }

function toRad(deg: number) { return (deg * Math.PI) / 180; }
function toDeg(rad: number) { return (rad * 180) / Math.PI; }

/** Compass bearing (degrees, 0–360) from point A to point B. */
function bearing(a: GeoPoint, b: GeoPoint): number {
  const φ1 = toRad(a.lat), φ2 = toRad(b.lat);
  const Δλ = toRad(b.lng - a.lng);
  const x   = Math.sin(Δλ) * Math.cos(φ2);
  const y   = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return (toDeg(Math.atan2(x, y)) + 360) % 360;
}

/** Project a point `distM` metres in direction `bearingDeg` from `origin`. */
function project(origin: GeoPoint, bearingDeg: number, distM: number): GeoPoint {
  const δ   = distM / EARTH_R;
  const θ   = toRad(bearingDeg);
  const φ1  = toRad(origin.lat);
  const λ1  = toRad(origin.lng);
  const φ2  = Math.asin(Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ));
  const λ2  = λ1 + Math.atan2(Math.sin(θ) * Math.sin(δ) * Math.cos(φ1), Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2));
  return { lat: toDeg(φ2), lng: toDeg(λ2) };
}

/**
 * Interpolate `count` evenly-spaced points along a polyline.
 */
export function interpolateAlongLine(points: GeoPoint[], count: number): GeoPoint[] {
  if (points.length < 2 || count <= 0) return [];

  // Build cumulative-distance table
  const distances: number[] = [0];
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const d    = EARTH_R * 2 * Math.asin(Math.sqrt(
      Math.sin(toRad((curr.lat - prev.lat) / 2)) ** 2 +
      Math.cos(toRad(prev.lat)) * Math.cos(toRad(curr.lat)) *
      Math.sin(toRad((curr.lng - prev.lng) / 2)) ** 2,
    ));
    distances.push(distances[i - 1] + d);
  }

  const total  = distances[distances.length - 1];
  const result: GeoPoint[] = [];

  for (let k = 0; k < count; k++) {
    const target = count === 1 ? total / 2 : (k / (count - 1)) * total;
    let segIdx = 0;
    for (let i = 1; i < distances.length; i++) {
      if (distances[i] >= target) { segIdx = i - 1; break; }
    }
    const segStart = distances[segIdx];
    const segEnd   = distances[segIdx + 1] ?? segStart;
    const segLen   = segEnd - segStart;
    const t        = segLen > 0 ? (target - segStart) / segLen : 0;
    const a        = points[segIdx];
    const b        = points[segIdx + 1] ?? a;
    result.push({
      lat: a.lat + (b.lat - a.lat) * t,
      lng: a.lng + (b.lng - a.lng) * t,
    });
  }

  return result;
}

/**
 * Compute positions for a "line of men" annotation.
 * Distributes `count` points perpendicular to each segment,
 * alternating left/right of the line at `offsetMeters` distance.
 */
export function computePerpendicularPoints(
  linePoints: GeoPoint[],
  count: number,
  offsetMeters: number,
): GeoPoint[] {
  if (linePoints.length < 2 || count <= 0) return [];

  // Half on each side — leftover goes to right
  const rightCount = Math.ceil(count / 2);
  const leftCount  = count - rightCount;

  const rightAnchors = interpolateAlongLine(linePoints, rightCount);
  const leftAnchors  = interpolateAlongLine(linePoints, leftCount);

  // Perpendicular bearing at each anchor point
  const perp = (pts: GeoPoint[], side: 'left' | 'right'): GeoPoint[] => {
    return pts.map((anchor, i) => {
      // Use nearest segment to get bearing
      const segIdx = Math.min(i, linePoints.length - 2);
      const segBear = bearing(linePoints[segIdx], linePoints[segIdx + 1]);
      const perpBear = (segBear + (side === 'right' ? 90 : -90) + 360) % 360;
      return project(anchor, perpBear, offsetMeters);
    });
  };

  return [...perp(rightAnchors, 'right'), ...perp(leftAnchors, 'left')];
}
