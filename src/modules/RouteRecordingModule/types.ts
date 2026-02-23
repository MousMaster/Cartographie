// ─── RouteRecordingModule — Local Types ───────────────────────────────────────

export interface GpsPosition {
  lat:       number;
  lng:       number;
  timestamp: number;
}

export interface SavedRoute {
  id:         string;
  name:       string;
  positions:  GpsPosition[];
  distanceKm: number;
  durationMs: number;
  createdAt:  number;
}
