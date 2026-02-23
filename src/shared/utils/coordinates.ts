// ─── Coordinate Utilities ─────────────────────────────────────────────────────
// Ported from the legacy coordinates.js.
// Supports decimal lat/lng, UTM (zone 28N), and simplified MGRS parsing.

export interface ParsedCoordinate {
  lat: number;
  lng: number;
  mgrsOriginal: string | null;
  error: string | null;
}

// UTM zone 28 constants (Mauritania / West Africa)
const UTM_ZONE             = 28;
const UTM_CENTRAL_MERIDIAN = (UTM_ZONE - 1) * 6 - 180 + 3; // 9°W → −9°
const SCALE_FACTOR         = 0.9996;
const SEMI_MAJOR           = 6_378_137;
const ECC_SQUARED          = 0.006_694_38;

// ─── Decimal → DMS ────────────────────────────────────────────────────────────

export function decimalToDMS(decimal: number, isLat: boolean): string {
  const abs  = Math.abs(decimal);
  const deg  = Math.floor(abs);
  const minD = (abs - deg) * 60;
  const min  = Math.floor(minD);
  const sec  = ((minD - min) * 60).toFixed(2);
  const dir  = isLat
    ? (decimal >= 0 ? 'N' : 'S')
    : (decimal >= 0 ? 'E' : 'W');
  return `${deg}° ${min}' ${sec}" ${dir}`;
}

// ─── Decimal → UTM (zone 28N) ─────────────────────────────────────────────────

export function decimalToUTM(lat: number, lng: number): string {
  const latR  = (lat * Math.PI) / 180;
  const lngR  = (lng * Math.PI) / 180;
  const cmR   = (UTM_CENTRAL_MERIDIAN * Math.PI) / 180;
  const N     = SEMI_MAJOR / Math.sqrt(1 - ECC_SQUARED * Math.sin(latR) ** 2);
  const T     = Math.tan(latR) ** 2;
  const C     = (ECC_SQUARED * Math.cos(latR) ** 2) / (1 - ECC_SQUARED);
  const A     = (lngR - cmR) * Math.cos(latR);
  const M     = SEMI_MAJOR * ((1 - ECC_SQUARED / 4 - (3 * ECC_SQUARED ** 2) / 64) * latR);
  const east  = SCALE_FACTOR * N * (A + (1 - T + C) * A ** 3 / 6) + 500_000;
  const north = SCALE_FACTOR * M;
  return `28N ${Math.round(east)} ${Math.round(north)}`;
}

// ─── Decimal → MGRS (zone 28) ─────────────────────────────────────────────────

export function decimalToMGRS(lat: number, lng: number): string {
  const latR    = (lat * Math.PI) / 180;
  const lngR    = (lng * Math.PI) / 180;
  const cmR     = (UTM_CENTRAL_MERIDIAN * Math.PI) / 180;
  const N       = SEMI_MAJOR / Math.sqrt(1 - ECC_SQUARED * Math.sin(latR) ** 2);
  const T       = Math.tan(latR) ** 2;
  const C       = (ECC_SQUARED * Math.cos(latR) ** 2) / (1 - ECC_SQUARED);
  const A       = (lngR - cmR) * Math.cos(latR);
  const M       = SEMI_MAJOR * ((1 - ECC_SQUARED / 4 - (3 * ECC_SQUARED ** 2) / 64) * latR);
  const east    = SCALE_FACTOR * N * (A + (1 - T + C) * A ** 3 / 6) + 500_000;
  const north   = SCALE_FACTOR * M;
  const bands   = 'CDEFGHJKLMNPQRSTUVWXX';
  const band    = bands[Math.max(0, Math.min(Math.floor((lat + 80) / 8), bands.length - 1))];
  const eastStr  = Math.round(east).toString().padStart(7, '0').slice(-6);
  const northStr = Math.round(north).toString().padStart(7, '0').slice(-7);
  return `${band} ${eastStr} ${northStr}`;
}

// ─── Parse input (decimal / UTM / MGRS) ──────────────────────────────────────

export function parseCoordinateInput(latInput: string, lngInput: string): ParsedCoordinate {
  const latStr = latInput.trim().toUpperCase();
  const lngStr = lngInput.trim();
  let lat: number, lng: number;
  let mgrsOriginal: string | null = null;

  // MGRS format: single letter + 6-digit easting (e.g. "Q 311674")
  if (/^[A-Z]\s+\d{6}$/.test(latStr)) {
    const parts   = latStr.split(/\s+/);
    const easting = parseFloat(parts[1]);
    const northing = parseFloat(lngStr);
    if (isNaN(easting) || isNaN(northing)) {
      return { lat: 0, lng: 0, mgrsOriginal: null, error: '⚠️ Coordonnées MGRS invalides' };
    }
    const x  = easting - 500_000;
    const mu = (northing / SCALE_FACTOR) / (SEMI_MAJOR * (1 - ECC_SQUARED / 4 - (3 * ECC_SQUARED ** 2) / 64));
    lat = (mu + (3 * ECC_SQUARED / 8) * Math.sin(2 * mu)) * (180 / Math.PI);
    lng = UTM_CENTRAL_MERIDIAN + (x / (SCALE_FACTOR * SEMI_MAJOR)) * (180 / Math.PI);
    mgrsOriginal = `${latStr} ${lngStr}`;

  // UTM format: large integer pair without letters or dots
  } else if (
    latStr.length >= 5 && lngStr.length >= 5 &&
    !latStr.includes('.') && !latStr.match(/[A-Z]/)
  ) {
    const easting  = parseFloat(lngStr);
    const northing = parseFloat(latStr);
    if (isNaN(easting) || isNaN(northing)) {
      return { lat: 0, lng: 0, mgrsOriginal: null, error: '⚠️ Coordonnées UTM invalides' };
    }
    const x  = easting - 500_000;
    const mu = (northing / SCALE_FACTOR) / (SEMI_MAJOR * (1 - ECC_SQUARED / 4 - (3 * ECC_SQUARED ** 2) / 64));
    lat = (mu + (3 * ECC_SQUARED / 8) * Math.sin(2 * mu)) * (180 / Math.PI);
    lng = UTM_CENTRAL_MERIDIAN + (x / (SCALE_FACTOR * SEMI_MAJOR)) * (180 / Math.PI);

  // Decimal format
  } else {
    lat = parseFloat(latStr.replace(',', '.'));
    lng = parseFloat(lngStr.replace(',', '.'));
    if (isNaN(lat) || isNaN(lng)) {
      return { lat: 0, lng: 0, mgrsOriginal: null, error: '⚠️ Veuillez entrer des coordonnées valides' };
    }
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return { lat: 0, lng: 0, mgrsOriginal: null, error: '⚠️ Latitude: -90 à 90 · Longitude: -180 à 180' };
    }
  }

  return { lat, lng, mgrsOriginal, error: null };
}
