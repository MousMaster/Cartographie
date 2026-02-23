// ─── DistanceModule — Local Types ─────────────────────────────────────────────

export interface DistancePoint {
  lat: number;
  lng: number;
}

/** Keys stored in the module's namespaced Zustand state */
export interface DistanceModuleState {
  status:     'idle' | 'waiting-a' | 'waiting-b';
  pointA:     DistancePoint | null;
  pointB:     DistancePoint | null;
  distanceKm: number | null;
}
