// ─── turnDetector.ts ──────────────────────────────────────────────────────────
// Analyses the geometry of a route to detect, classify, and announce turns.
// All coordinates are [lng, lat] (GeoJSON convention).

import * as turf from '@turf/turf';
import type { Turn, TurnType, UpcomingTurn } from '../types';

// ─── computeTurnAngle ─────────────────────────────────────────────────────────

/**
 * Computes the signed turning angle at point `p2` formed by the sequence
 * p1 → p2 → p3.
 *
 * Positive = right turn, negative = left turn.
 * Result is normalised to [-180, +180].
 *
 * @param p1 - [lng, lat] previous point
 * @param p2 - [lng, lat] vertex point (the turn)
 * @param p3 - [lng, lat] next point
 */
export function computeTurnAngle(
  p1: [number, number],
  p2: [number, number],
  p3: [number, number],
): number {
  const bearingAB = turf.bearing(turf.point(p1), turf.point(p2));
  const bearingBC = turf.bearing(turf.point(p2), turf.point(p3));

  let angle = bearingBC - bearingAB;
  if (angle >  180) angle -= 360;
  if (angle < -180) angle += 360;
  return angle;
}

// ─── classifyTurn ─────────────────────────────────────────────────────────────

/**
 * Maps a signed angle (degrees) to a `TurnType`.
 *
 * |angle| < 15°   → STRAIGHT
 * |angle| < 45°   → SLIGHT_LEFT / SLIGHT_RIGHT
 * |angle| < 120°  → (mapped to SLIGHT or SHARP)
 * |angle| >= 120° → SHARP_LEFT / SHARP_RIGHT
 * |angle| >= 150° → U_TURN
 */
export function classifyTurn(angle: number): TurnType {
  const abs = Math.abs(angle);

  if (abs < 15)  return 'STRAIGHT';
  if (abs >= 150) return 'U_TURN';

  if (abs < 45) {
    return angle > 0 ? 'SLIGHT_RIGHT' : 'SLIGHT_LEFT';
  }

  // 45° ≤ abs < 150°
  return angle > 0 ? 'SHARP_RIGHT' : 'SHARP_LEFT';
}

// ─── analyzeRouteTurns ───────────────────────────────────────────────────────

/**
 * Pre-computes all significant turns along a route.
 * Filters out STRAIGHT segments.
 *
 * @param coords   - [lng, lat][]
 * @returns Array of `Turn` objects sorted by distance from start.
 */
export function analyzeRouteTurns(coords: [number, number][]): Turn[] {
  if (coords.length < 3) return [];

  const line  = turf.lineString(coords);
  const turns: Turn[] = [];

  for (let i = 1; i < coords.length - 1; i++) {
    const angle = computeTurnAngle(coords[i - 1], coords[i], coords[i + 1]);

    if (Math.abs(angle) < 15) continue; // skip STRAIGHT

    const sliced = turf.lineSlice(
      turf.point(coords[0]),
      turf.point(coords[i]),
      line,
    );
    const distanceFromStart = turf.length(sliced, { units: 'meters' });

    turns.push({
      index:            i,
      lat:              coords[i][1],
      lng:              coords[i][0],
      type:             classifyTurn(angle),
      distanceFromStart,
    });
  }

  return turns;
}

// ─── findUpcomingTurn ─────────────────────────────────────────────────────────

/**
 * Returns the next turn within `lookAheadM` metres of the current position.
 *
 * @param turns          - Output of `analyzeRouteTurns`
 * @param locationOnRoute - Metres from start to current position
 * @param lookAheadM     - Search window in metres (default 500)
 */
export function findUpcomingTurn(
  turns: Turn[],
  locationOnRoute: number,
  lookAheadM = 500,
): UpcomingTurn | null {
  for (const turn of turns) {
    const distanceAhead = turn.distanceFromStart - locationOnRoute;
    if (distanceAhead > 0 && distanceAhead <= lookAheadM) {
      return { ...turn, distanceAhead };
    }
  }
  return null;
}

// ─── turnTypeLabel ───────────────────────────────────────────────────────────

/**
 * Returns a human-readable French label for a turn type.
 */
export function turnTypeLabel(type: TurnType): string {
  const labels: Record<TurnType, string> = {
    STRAIGHT:    'Tout droit',
    SLIGHT_LEFT:  'Légère à gauche',
    SLIGHT_RIGHT: 'Légère à droite',
    SHARP_LEFT:   'Tournez à gauche',
    SHARP_RIGHT:  'Tournez à droite',
    U_TURN:       'Demi-tour',
  };
  return labels[type] ?? type;
}

// ─── turnToVoiceInstruction ──────────────────────────────────────────────────

/**
 * Builds a spoken French instruction for a turn at a given distance.
 *
 * Returns null for STRAIGHT (no voice instruction needed).
 */
export function turnToVoiceInstruction(type: TurnType, distanceM: number): string | null {
  const distText =
    distanceM >= 1000
      ? `${(distanceM / 1000).toFixed(1)} kilomètres`
      : `${Math.round(distanceM / 10) * 10} mètres`;

  const directionLabels: Partial<Record<TurnType, string>> = {
    SLIGHT_LEFT:  'tournez légèrement à gauche',
    SLIGHT_RIGHT: 'tournez légèrement à droite',
    SHARP_LEFT:   'tournez à gauche',
    SHARP_RIGHT:  'tournez à droite',
    U_TURN:       'faites demi-tour',
  };

  const direction = directionLabels[type];
  if (!direction) return null;

  return `Dans ${distText}, ${direction}`;
}

// ─── turnTypeArrow ───────────────────────────────────────────────────────────

/**
 * Returns a Unicode arrow character representing the turn direction.
 */
export function turnTypeArrow(type: TurnType): string {
  const arrows: Record<TurnType, string> = {
    STRAIGHT:    '\u2191', // ↑
    SLIGHT_LEFT:  '\u2196', // ↖
    SLIGHT_RIGHT: '\u2197', // ↗
    SHARP_LEFT:   '\u2190', // ←
    SHARP_RIGHT:  '\u2192', // →
    U_TURN:       '\u21BA', // ↺
  };
  return arrows[type] ?? '\u2191';
}
