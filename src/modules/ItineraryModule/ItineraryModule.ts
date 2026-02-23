// ─── ItineraryModule ──────────────────────────────────────────────────────────
// GPS navigation module: loads routes, snaps position to route, guides via audio.
//
// Communication model (no circular deps):
//   UI emits 'itinerary:cmd:*' events → Module reacts
//   Module writes state via api.state.set() → UI reads via Zustand (reactive)
//   Leaflet layers managed via api.layers

import L from 'leaflet';
import type { CoreAPI }    from '../../core/types/CoreAPI';
import type { GeoModule }  from '../../core/types/Module';
import type { RouteInfo, NavState, Turn, UpcomingTurn } from './types';
import { snapToRoute, remainingDistance, progressPercent, isDeviated, reverseRoute, routeLength, bearingTo } from './services/routeMatcher';
import { analyzeRouteTurns, findUpcomingTurn } from './services/turnDetector';
import { AudioEngine, generateInstructions }   from './services/audioGuidance';
import ItineraryPanel from './components/ItineraryPanel';

// ─── Constants ────────────────────────────────────────────────────────────────

const STORAGE_KEY  = 'geo-routes-data';
const API_BASE_URL = (import.meta as unknown as Record<string, Record<string, string>>).env?.VITE_API_URL ?? 'http://localhost:5000/api';

const GPS_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  timeout:            10_000,
  maximumAge:         1_000,
};

// ─── LocalStorage route shape ─────────────────────────────────────────────────

interface StoredPosition {
  lat: number;
  lng: number;
  timestamp?: number;
}

interface StoredRoute {
  id:        string;
  name:      string;
  positions: StoredPosition[];
  distance?: number;
  duration?: number;
  savedAt?:  string;
}

// ─── ItineraryModule ──────────────────────────────────────────────────────────

class ItineraryModule implements GeoModule {
  readonly id      = 'itinerary';
  readonly name    = 'Navigation GPS';
  readonly version = '1.0.0';
  readonly ui      = { panel: ItineraryPanel };

  // ── Injected API ───────────────────────────────────────────────────────────
  private api!: CoreAPI;

  // ── Private state ─────────────────────────────────────────────────────────
  private routes:             RouteInfo[]           = [];
  private selectedRouteId:    string | null         = null;
  private routeCoords:        [number, number][]    = [];   // [lng, lat]
  private turns:              Turn[]                = [];
  private isNavigating:       boolean               = false;
  private isReversed:         boolean               = false;
  private deviationThreshold: number                = 50;   // metres
  private positionHistory:    [number, number][]    = [];   // [lng, lat]
  private navState:           NavState | null       = null;
  private watchId:            number | null         = null;
  private audioEngine         = new AudioEngine();

  // ── Source tracking for GeoJSON fetch ─────────────────────────────────────
  private currentSource: 'api' | 'local' | null = null;

  // ── Event unsubs ──────────────────────────────────────────────────────────
  private cleanups: Array<() => void> = [];

  // ── Lifecycle ──────────────────────────────────────────────────────────────

  init(api: CoreAPI): void {
    this.api = api;

    // Initial Zustand state
    this.syncState();

    // Pre-load voices (Chrome lazy-loads them)
    if (this.audioEngine.isSupported()) {
      window.speechSynthesis.getVoices();
      window.speechSynthesis.onvoiceschanged = () => {
        window.speechSynthesis.getVoices();
      };
    }

    // Register command listeners
    this.cleanups = [
      api.events.on('itinerary:cmd:load-routes',  this.cmdLoadRoutes),
      api.events.on<{ id: string }>('itinerary:cmd:select',         this.cmdSelect),
      api.events.on('itinerary:cmd:reverse',       this.cmdReverse),
      api.events.on<{ threshold: number }>('itinerary:cmd:set-deviation', this.cmdSetDeviation),
      api.events.on('itinerary:cmd:start',         this.cmdStart),
      api.events.on('itinerary:cmd:stop',          this.cmdStop),
      api.events.on('itinerary:cmd:toggle-audio',  this.cmdToggleAudio),
    ];

    // Auto-load routes on init
    this.loadRoutes().catch(() => undefined);
  }

  destroy(): void {
    this.stopNavigation();
    this.audioEngine.cancel();
    this.api.layers.clearAll();
    this.cleanups.forEach(fn => fn());
    this.cleanups = [];
  }

  // ─── Command handlers (arrow functions = stable reference) ────────────────

  private readonly cmdLoadRoutes = (): void => {
    this.loadRoutes().catch(() => undefined);
  };

  private readonly cmdSelect = ({ id }: { id: string }): void => {
    // Deselect if same route
    if (id === this.selectedRouteId) {
      this.resetRouteState();
      return;
    }
    this.loadRouteById(id).catch(() => undefined);
  };

  private readonly cmdReverse = (): void => {
    this.isReversed = !this.isReversed;
    const effectiveCoords = this.effectiveCoords();
    this.turns = analyzeRouteTurns(effectiveCoords);
    this.updateNavLayers();
    this.syncState();
  };

  private readonly cmdSetDeviation = ({ threshold }: { threshold: number }): void => {
    this.deviationThreshold = threshold;
    this.syncState();
  };

  private readonly cmdStart = (): void => {
    if (!this.routeCoords.length) return;
    this.stopNavigation(); // clear any existing watch
    this.isNavigating    = true;
    this.positionHistory = [];
    this.navState        = null;
    this.audioEngine.cancel(); // reset cooldowns

    if (!navigator.geolocation) {
      this.api.events.emit('itinerary:error', { message: 'Géolocalisation non supportée' });
      this.isNavigating = false;
      this.syncState();
      return;
    }

    this.watchId = navigator.geolocation.watchPosition(
      this.handlePosition,
      this.handleGpsError,
      GPS_OPTIONS,
    );

    this.syncState();
  };

  private readonly cmdStop = (): void => {
    this.stopNavigation();
    this.syncState();
  };

  private readonly cmdToggleAudio = (): void => {
    const enabled = this.audioEngine.toggle();
    this.api.state.set<boolean>('audioEnabled', enabled);
  };

  // ─── GPS handlers ─────────────────────────────────────────────────────────

  private readonly handlePosition = (pos: GeolocationPosition): void => {
    const gpsPos: [number, number] = [pos.coords.longitude, pos.coords.latitude];
    this.positionHistory.push(gpsPos);

    const coords = this.effectiveCoords();
    if (coords.length < 2) return;

    const snap = snapToRoute(gpsPos, coords);
    if (!snap) return;

    const total     = routeLength(coords);
    const remaining = remainingDistance(snap.locationOnRoute, coords);
    const progress  = progressPercent(snap.locationOnRoute, total);
    const deviated  = isDeviated(snap.distanceToRoute, this.deviationThreshold);
    const arrived   = remaining < 20;

    // Bearing toward next point on route
    const nextIdx   = Math.min(snap.index + 1, coords.length - 1);
    const nextPoint = coords[nextIdx];
    const bearing   = bearingTo(gpsPos, nextPoint);

    this.navState = {
      snappedLat:        snap.snapped[1],
      snappedLng:        snap.snapped[0],
      distanceToRouteM:  snap.distanceToRoute,
      remainingDistanceM: remaining,
      progressPercent:   progress,
      bearing,
      isDeviated:        deviated,
      arrived,
    };

    // Audio instructions
    const upcoming = findUpcomingTurn(this.turns, snap.locationOnRoute);
    const instructions = generateInstructions(this.navState, upcoming);
    for (const instr of instructions) {
      this.audioEngine.speak(instr.text, instr.key, instr.cooldown);
    }

    this.updateNavLayers(gpsPos, snap.snapped as [number, number]);
    this.syncState();
  };

  private readonly handleGpsError = (err: GeolocationPositionError): void => {
    this.api.events.emit('itinerary:error', { message: err.message });
  };

  // ─── Route loading ────────────────────────────────────────────────────────

  private async loadRoutes(): Promise<void> {
    this.api.state.set<boolean>('loading', true);

    // Try API first
    try {
      const res = await fetch(`${API_BASE_URL}/itinerary/routes`);
      if (res.ok) {
        const data = (await res.json()) as Array<{
          id: string; name: string;
        }>;
        this.routes = data.map(r => ({ id: String(r.id), name: r.name, source: 'api' as const }));
        this.currentSource = 'api';
        this.syncState();
        this.api.state.set<boolean>('loading', false);
        return;
      }
    } catch {
      // Fall through to localStorage
    }

    // Fallback: localStorage
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed: StoredRoute[] = JSON.parse(stored) as StoredRoute[];
        if (Array.isArray(parsed)) {
          this.routes = parsed.map(r => ({
            id:     String(r.id),
            name:   r.name,
            source: 'local' as const,
          }));
          this.currentSource = 'local';
          this.syncState();
          this.api.state.set<boolean>('loading', false);
          return;
        }
      }
    } catch {
      // Ignore parse errors
    }

    this.routes = [];
    this.currentSource = null;
    this.syncState();
    this.api.state.set<boolean>('loading', false);
  }

  private async loadRouteById(id: string): Promise<void> {
    this.selectedRouteId = id;
    this.isNavigating    = false;
    this.stopNavigation();
    this.positionHistory = [];
    this.navState        = null;
    this.routeCoords     = [];
    this.turns           = [];
    this.api.layers.clearAll();
    this.syncState();

    const result = await this.fetchRouteGeoJSON(id);
    if (!result) return;

    this.routeCoords = result;
    this.turns = analyzeRouteTurns(this.effectiveCoords());
    this.updateNavLayers();
    this.fitBounds(this.effectiveCoords());
    this.syncState();
  }

  private async fetchRouteGeoJSON(id: string): Promise<[number, number][] | null> {
    // Try API
    if (this.currentSource === 'api') {
      try {
        const res = await fetch(`${API_BASE_URL}/itinerary/routes/${id}/geojson`);
        if (res.ok) {
          const geojson = (await res.json()) as {
            type: string;
            features?: Array<{ geometry: { type: string; coordinates: number[][] } }>;
            coordinates?: number[][];
            geometry?: { type: string; coordinates: number[][] };
          };
          return this.extractCoords(geojson);
        }
      } catch {
        // Fall through
      }
    }

    // From localStorage
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed: StoredRoute[] = JSON.parse(stored) as StoredRoute[];
        const route = parsed.find(r => String(r.id) === id);
        if (route?.positions) {
          return route.positions.map(p => [p.lng, p.lat]);
        }
      }
    } catch {
      // Ignore
    }

    return null;
  }

  private extractCoords(
    geojson: {
      type: string;
      features?: Array<{ geometry: { type: string; coordinates: number[][] } }>;
      coordinates?: number[][];
      geometry?: { type: string; coordinates: number[][] };
    },
  ): [number, number][] | null {
    if (geojson.type === 'LineString' && geojson.coordinates) {
      return geojson.coordinates as [number, number][];
    }
    if (geojson.type === 'Feature' && geojson.geometry?.type === 'LineString') {
      return geojson.geometry.coordinates as [number, number][];
    }
    if (geojson.type === 'FeatureCollection' && geojson.features) {
      const line = geojson.features.find(f => f.geometry?.type === 'LineString');
      if (line) return line.geometry.coordinates as [number, number][];
    }
    return null;
  }

  // ─── Map layers ───────────────────────────────────────────────────────────

  private updateNavLayers(
    gpsPos?:     [number, number], // [lng, lat]
    snappedPos?: [number, number], // [lng, lat]
  ): void {
    const coords = this.effectiveCoords();

    // Route polyline (violet)
    if (coords.length >= 2) {
      const latLngs = coords.map(c => [c[1], c[0]] as [number, number]);
      const polyline = L.polyline(latLngs, {
        color:   '#7c3aed',
        weight:  5,
        opacity: 0.85,
      });
      this.api.layers.add('route', polyline);
    }

    // Travelled trace (green)
    if (this.positionHistory.length >= 2) {
      const traceLatLngs = this.positionHistory.map(c => [c[1], c[0]] as [number, number]);
      const trace = L.polyline(traceLatLngs, {
        color:   '#16a34a',
        weight:  4,
        opacity: 0.7,
      });
      this.api.layers.add('trace', trace);
    }

    // Raw GPS marker (blue)
    if (gpsPos) {
      const gpsIcon = L.divIcon({
        className: '',
        html: `<div style="
          width:14px;height:14px;background:#2563eb;border:2px solid #fff;
          border-radius:50%;box-shadow:0 2px 6px rgba(0,0,0,0.4)
        "></div>`,
        iconSize:   [14, 14],
        iconAnchor: [7, 7],
      });
      this.api.layers.add('gps-marker', L.marker([gpsPos[1], gpsPos[0]], { icon: gpsIcon }));
    }

    // Snapped position marker (orange)
    if (snappedPos) {
      const snapIcon = L.divIcon({
        className: '',
        html: `<div style="
          width:12px;height:12px;background:#f97316;border:2px solid #fff;
          border-radius:50%;box-shadow:0 2px 6px rgba(0,0,0,0.3)
        "></div>`,
        iconSize:   [12, 12],
        iconAnchor: [6, 6],
      });
      this.api.layers.add('snap-marker', L.marker([snappedPos[1], snappedPos[0]], { icon: snapIcon }));
    }
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────

  private effectiveCoords(): [number, number][] {
    return this.isReversed ? reverseRoute(this.routeCoords) : this.routeCoords;
  }

  private stopNavigation(): void {
    if (this.watchId !== null) {
      navigator.geolocation.clearWatch(this.watchId);
      this.watchId = null;
    }
    this.isNavigating = false;
  }

  private resetRouteState(): void {
    this.stopNavigation();
    this.selectedRouteId = null;
    this.routeCoords     = [];
    this.turns           = [];
    this.navState        = null;
    this.positionHistory = [];
    this.isReversed      = false;
    this.api.layers.clearAll();
    this.syncState();
  }

  private fitBounds(coords: [number, number][]): void {
    if (coords.length < 2) return;
    const map = this.api.map.getInstance();
    if (!map) return;
    const latLngs = coords.map(c => L.latLng(c[1], c[0]));
    const bounds  = L.latLngBounds(latLngs);
    map.fitBounds(bounds, { padding: [50, 50] });
  }

  // ─── State sync ───────────────────────────────────────────────────────────

  private syncState(): void {
    const coords   = this.effectiveCoords();
    const upcoming = this.navState
      ? findUpcomingTurn(this.turns, this.navState.remainingDistanceM > 0
          ? routeLength(coords) - this.navState.remainingDistanceM
          : 0)
      : null;

    this.api.state.set<RouteInfo[]>('routes',          this.routes);
    this.api.state.set<string | null>('selectedRouteId', this.selectedRouteId);
    this.api.state.set<boolean>('isNavigating',        this.isNavigating);
    this.api.state.set<boolean>('isReversed',          this.isReversed);
    this.api.state.set<number>('deviationThreshold',   this.deviationThreshold);
    this.api.state.set<NavState | null>('navState',    this.navState);
    this.api.state.set<UpcomingTurn | null>('upcomingTurn', upcoming);
    this.api.state.set<boolean>('audioEnabled',        this.audioEngine.isEnabled());
    this.api.state.set<boolean>('audioSupported',      this.audioEngine.isSupported());
    this.api.state.set<string | null>('source',        this.currentSource);
  }
}

// Singleton — one instance per app lifecycle
export default new ItineraryModule();
