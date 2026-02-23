// ─── ItineraryModule — Domain Types ───────────────────────────────────────────

export interface RouteInfo {
  id: string;
  name: string;
  source: 'api' | 'local';
}

export interface NavState {
  snappedLat: number;
  snappedLng: number;
  distanceToRouteM: number;
  remainingDistanceM: number;
  progressPercent: number;
  bearing: number;
  isDeviated: boolean;
  arrived: boolean;
}

export type TurnType =
  | 'STRAIGHT'
  | 'SLIGHT_LEFT'
  | 'SLIGHT_RIGHT'
  | 'SHARP_LEFT'
  | 'SHARP_RIGHT'
  | 'U_TURN';

export interface Turn {
  index: number;
  lat: number;
  lng: number;
  type: TurnType;
  distanceFromStart: number;
}

export interface UpcomingTurn extends Turn {
  distanceAhead: number;
}
