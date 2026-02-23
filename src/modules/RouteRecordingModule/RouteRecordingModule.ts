// ─── RouteRecordingModule ──────────────────────────────────────────────────────
// Records GPS tracks, saves/lists/exports routes.
//
// Communication model:
//   UI commands → api.events.on('route:cmd:*')
//   State       → api.state.set() → read reactively by RouteRecordingPanel
//   Layers      → api.layers (namespaced)

import L from 'leaflet';
import type { CoreAPI }   from '../../core/types/CoreAPI';
import type { GeoModule } from '../../core/types/Module';
import type { GpsPosition, SavedRoute } from './types';
import { GeolocationService }       from './services/geolocation';
import {
  loadRoutes,
  saveRoute as persistRoute,
  deleteRoute as deletePersistedRoute,
  exportRouteAsGeoJSON,
  importFromGeoJSON,
} from './services/persistence';
import RouteRecordingPanel from './components/RouteRecordingPanel';

// ─── Haversine (inline) ───────────────────────────────────────────────────────

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R  = 6_371;
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;
  const a  =
    Math.sin(Δφ / 2) ** 2 +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function totalDistanceKm(positions: GpsPosition[]): number {
  let km = 0;
  for (let i = 1; i < positions.length; i++) {
    km += haversineKm(
      positions[i - 1].lat, positions[i - 1].lng,
      positions[i].lat,     positions[i].lng,
    );
  }
  return km;
}

// ─── Label markers ────────────────────────────────────────────────────────────

function makeLabelIcon(label: string, color: string): L.DivIcon {
  return L.divIcon({
    html: `<div style="
      background:${color};color:white;width:26px;height:26px;
      border-radius:50%;display:flex;align-items:center;justify-content:center;
      font-weight:700;font-size:12px;border:2px solid white;
      box-shadow:0 2px 8px rgba(0,0,0,0.3);
    ">${label}</div>`,
    className:  '',
    iconSize:   [26, 26],
    iconAnchor: [13, 13],
  });
}

// ─── Module class ──────────────────────────────────────────────────────────────

class RouteRecordingModule implements GeoModule {
  readonly id      = 'route-recording';
  readonly name    = 'Enregistrement GPS';
  readonly version = '1.0.0';
  readonly ui      = { panel: RouteRecordingPanel };

  private api!: CoreAPI;
  private cleanups: Array<() => void> = [];

  // Services
  private readonly geoService = new GeolocationService();

  // Internal state (source of truth)
  private routes:        SavedRoute[]  = [];
  private activeRouteId: string | null = null;
  private isRecording:   boolean       = false;
  private positions:     GpsPosition[] = [];
  private recordingStart: number | null = null;

  // ── Lifecycle ────────────────────────────────────────────────────────────────

  init(api: CoreAPI): void {
    this.api = api;

    // Load persisted routes
    this.routes        = loadRoutes();
    this.activeRouteId = null;
    this.isRecording   = false;
    this.positions     = [];
    this.recordingStart = null;

    this.syncState();

    this.cleanups = [
      api.events.on('route:cmd:start',              this.onStart),
      api.events.on<{ name: string }>('route:cmd:stop',   this.onStop),
      api.events.on('route:cmd:cancel',             this.onCancel),
      api.events.on<{ id: string }>('route:cmd:select',   this.onSelect),
      api.events.on<{ id: string }>('route:cmd:delete',   this.onDelete),
      api.events.on<{ id: string }>('route:cmd:export',   this.onExport),
      api.events.on<{ geojson: string }>('route:cmd:import', this.onImport),
    ];
  }

  destroy(): void {
    this.geoService.stop();
    this.cleanups.forEach(fn => fn());
    this.cleanups    = [];
    this.isRecording = false;
    this.positions   = [];
  }

  // ── Command handlers ──────────────────────────────────────────────────────────

  private readonly onStart = (): void => {
    if (this.isRecording) return;

    this.positions      = [];
    this.isRecording    = true;
    this.recordingStart = Date.now();
    this.syncState();

    this.geoService.start(
      (pos) => this.handleNewPosition(pos),
      (err) => {
        this.api.events.emit('route:geo-error', { error: err });
        this.isRecording    = false;
        this.recordingStart = null;
        this.syncState();
      },
    );
  };

  private readonly onStop = ({ name }: { name: string }): void => {
    if (!this.isRecording) return;

    this.geoService.stop();
    this.isRecording = false;

    if (this.positions.length < 2) {
      this.positions      = [];
      this.recordingStart = null;
      this.api.layers.remove('current-track');
      this.syncState();
      return;
    }

    const route: SavedRoute = {
      id:         `route-${Date.now()}`,
      name:       name.trim() || `Route ${new Date().toLocaleString('fr-FR')}`,
      positions:  [...this.positions],
      distanceKm: totalDistanceKm(this.positions),
      durationMs: this.recordingStart !== null ? Date.now() - this.recordingStart : 0,
      createdAt:  Date.now(),
    };

    persistRoute(route);
    this.routes = [...this.routes, route];

    this.positions      = [];
    this.recordingStart = null;
    this.api.layers.remove('current-track');
    this.syncState();

    this.api.events.emit('route:saved', { route });
  };

  private readonly onCancel = (): void => {
    this.geoService.stop();
    this.isRecording    = false;
    this.positions      = [];
    this.recordingStart = null;
    this.api.layers.remove('current-track');
    this.syncState();
  };

  private readonly onSelect = ({ id }: { id: string }): void => {
    if (this.activeRouteId === id) {
      // Toggle off
      this.activeRouteId = null;
      this.api.layers.remove('selected-route');
    } else {
      this.activeRouteId = id;
      const route = this.routes.find(r => r.id === id);
      if (route) this.renderRoute(route);
    }
    this.syncState();
  };

  private readonly onDelete = ({ id }: { id: string }): void => {
    deletePersistedRoute(id);
    this.routes = this.routes.filter(r => r.id !== id);

    if (this.activeRouteId === id) {
      this.activeRouteId = null;
      this.api.layers.remove('selected-route');
    }
    this.syncState();
  };

  private readonly onExport = ({ id }: { id: string }): void => {
    const route = this.routes.find(r => r.id === id);
    if (!route) return;

    const geojsonStr = exportRouteAsGeoJSON(route);
    const blob       = new Blob([geojsonStr], { type: 'application/geo+json' });
    const url        = URL.createObjectURL(blob);
    const link       = document.createElement('a');
    link.href        = url;
    link.download    = `${route.name.replace(/\s+/g, '_')}.geojson`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  private readonly onImport = ({ geojson }: { geojson: string }): void => {
    const route = importFromGeoJSON(geojson);
    if (!route) {
      this.api.events.emit('route:import-error', { error: 'Fichier GeoJSON invalide' });
      return;
    }
    persistRoute(route);
    this.routes = [...this.routes, route];
    this.syncState();
    this.api.events.emit('route:imported', { route });
  };

  // ── GPS position callback ─────────────────────────────────────────────────────

  private handleNewPosition(pos: GpsPosition): void {
    this.positions = [...this.positions, pos];
    this.syncState();
    this.renderCurrentTrack(this.positions);
  }

  // ── Rendering ─────────────────────────────────────────────────────────────────

  private renderRoute(route: SavedRoute): void {
    this.api.layers.remove('selected-route');

    if (route.positions.length < 2) return;

    const group    = L.layerGroup();
    const latlngs  = route.positions.map(p => [p.lat, p.lng] as [number, number]);
    const polyline = L.polyline(latlngs, {
      color: '#3b82f6', weight: 4, opacity: 0.85,
    });
    group.addLayer(polyline);

    // Start marker (A)
    const first = route.positions[0];
    group.addLayer(
      L.marker([first.lat, first.lng], { icon: makeLabelIcon('A', '#22c55e') }),
    );

    // End marker (B)
    const last = route.positions[route.positions.length - 1];
    group.addLayer(
      L.marker([last.lat, last.lng], { icon: makeLabelIcon('B', '#ef4444') }),
    );

    this.api.layers.add('selected-route', group);

    // Pan map to route
    const mapInstance = this.api.map.getInstance();
    if (mapInstance) {
      mapInstance.fitBounds(polyline.getBounds(), { padding: [40, 40] });
    }
  }

  private renderCurrentTrack(positions: GpsPosition[]): void {
    this.api.layers.remove('current-track');

    if (positions.length < 2) return;

    const latlngs = positions.map(p => [p.lat, p.lng] as [number, number]);
    const group   = L.layerGroup();

    group.addLayer(
      L.polyline(latlngs, { color: '#f59e0b', weight: 4, opacity: 0.9 }),
    );

    // Current position dot
    const cur = positions[positions.length - 1];
    group.addLayer(
      L.circleMarker([cur.lat, cur.lng], {
        radius:      8,
        fillColor:   '#f59e0b',
        color:       'white',
        weight:      2,
        opacity:     1,
        fillOpacity: 1,
      }),
    );

    this.api.layers.add('current-track', group);
  }

  // ── State sync ────────────────────────────────────────────────────────────────

  private syncState(): void {
    this.api.state.set<SavedRoute[]>('routes',        this.routes);
    this.api.state.set<string | null>('activeRouteId', this.activeRouteId);
    this.api.state.set<boolean>('isRecording',         this.isRecording);
    this.api.state.set<GpsPosition[]>('positions',     this.positions);
    this.api.state.set<number | null>('recordingStart', this.recordingStart);
  }
}

export default new RouteRecordingModule();
