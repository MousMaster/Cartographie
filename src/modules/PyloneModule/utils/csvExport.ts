// ─── PyloneModule — CSV Export Utilities ──────────────────────────────────────
// Ported from the legacy csvExport.js.
// Haversine is implemented inline (no external distance dependency).

import type { Pylone } from '../types';

// ─── Haversine distance (metres) ──────────────────────────────────────────────

function haversine(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R  = 6_371_000; // Earth radius in metres
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lng2 - lng1) * Math.PI) / 180;

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);

  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// ─── Internal helpers ─────────────────────────────────────────────────────────

/** Wraps a field in double-quotes when it contains a comma, quote or newline. */
function escapeCsvField(value: string | number): string {
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/** Strips characters that are unsafe in file-names. */
function sanitiseFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9_\-À-ÿ]/g, '_');
}

/** Triggers a client-side download of a UTF-8 CSV file (BOM included). */
function downloadCsv(content: string, filename: string): void {
  const blob = new Blob(['\uFEFF' + content], { type: 'text/csv;charset=utf-8;' });
  const url  = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href     = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Downloads a CSV listing distances from `sourcePylone` to every other pylône.
 */
export function exportDistancesForPylone(
  sourcePylone: Pylone,
  allPylones:   Pylone[],
): void {
  const rows: string[] = ['Pylone Source,Pylone Destination,Distance (km)'];

  for (const dest of allPylones) {
    if (dest.id === sourcePylone.id) continue;

    const distM  = haversine(sourcePylone.lat, sourcePylone.lng, dest.lat, dest.lng);
    const distKm = (distM / 1000).toFixed(2);

    rows.push(
      `${escapeCsvField(sourcePylone.name)},${escapeCsvField(dest.name)},${distKm}`,
    );
  }

  downloadCsv(
    rows.join('\n'),
    `distances_${sanitiseFilename(sourcePylone.name)}.csv`,
  );
}

/**
 * Downloads a symmetric n×n distance-matrix CSV for all pylônes.
 */
export function exportFullDistanceMatrix(pylones: Pylone[]): void {
  const names  = pylones.map(p => escapeCsvField(p.name));
  const header = ['', ...names].join(',');
  const rows:   string[] = [header];

  pylones.forEach((rowPylone, i) => {
    const cells: string[] = [escapeCsvField(rowPylone.name)];

    pylones.forEach((colPylone, j) => {
      if (i === j) {
        cells.push('0');
      } else {
        const distM = haversine(rowPylone.lat, rowPylone.lng, colPylone.lat, colPylone.lng);
        cells.push((distM / 1000).toFixed(2));
      }
    });

    rows.push(cells.join(','));
  });

  downloadCsv(rows.join('\n'), 'matrice_complete_pylones.csv');
}
