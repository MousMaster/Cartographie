// ─── DistanceModule ───────────────────────────────────────────────────────────
// Measures the geodesic distance between two user-selected map points.
//
// Communication model (no circular deps):
//   Map clicks    → listened via api.events.on('map:click')
//   UI commands   → listened via api.events.on('distance:cmd:*')
//   State updates → written via api.state.set() → read reactively by DistancePanel
//   Layers        → managed via api.layers (auto-namespaced)

import L from 'leaflet';
import * as turf from '@turf/turf';
import type { CoreAPI }    from '../../core/types/CoreAPI';
import type { GeoModule }  from '../../core/types/Module';
import type { DistancePoint, DistanceModuleState } from './types';
import DistancePanel from './DistancePanel';

class DistanceModule implements GeoModule {
  readonly id      = 'distance';
  readonly name    = 'Distance';
  readonly version = '1.0.0';
  readonly ui      = { panel: DistancePanel };

  private api!: CoreAPI;
  private cleanups: Array<() => void> = [];
  private step: 0 | 1 | 2 = 0; // 0 = idle, 1 = waiting A, 2 = waiting B

  // ── Lifecycle ──────────────────────────────────────────────────────────────

  init(api: CoreAPI): void {
    this.api = api;
    this.writeState({ status: 'idle', pointA: null, pointB: null, distanceKm: null });

    this.cleanups = [
      api.events.on<{ lat: number; lng: number }>('map:click',          this.onMapClick),
      api.events.on('distance:cmd:start',  this.startSelection),
      api.events.on('distance:cmd:reset',  this.reset),
    ];
  }

  destroy(): void {
    this.cleanups.forEach(fn => fn());
    this.cleanups = [];
    this.step = 0;
  }

  // ── Event handlers (arrow functions = stable reference for off()) ──────────

  private readonly onMapClick = ({ lat, lng }: { lat: number; lng: number }): void => {
    if (this.step === 0) return;

    if (this.step === 1) {
      const point: DistancePoint = { lat, lng };
      this.api.state.set<DistancePoint>('pointA', point);
      this.addMarker('markerA', lat, lng, 'A', '#3b82f6');
      this.step = 2;
      this.api.state.set<DistanceModuleState['status']>('status', 'waiting-b');
      return;
    }

    if (this.step === 2) {
      const pointA = this.api.state.get<DistancePoint>('pointA');
      if (!pointA) return;
      const pointB: DistancePoint = { lat, lng };

      this.api.state.set<DistancePoint>('pointB', pointB);
      this.addMarker('markerB', lat, lng, 'B', '#ef4444');
      this.measure(pointA, pointB);
      this.step = 0;
      this.api.state.set<DistanceModuleState['status']>('status', 'idle');
    }
  };

  private readonly startSelection = (): void => {
    this.api.layers.clearAll();
    this.api.state.set<DistancePoint | null>('pointA',     null);
    this.api.state.set<DistancePoint | null>('pointB',     null);
    this.api.state.set<number | null>('distanceKm', null);
    this.api.state.set<DistanceModuleState['status']>('status', 'waiting-a');
    this.step = 1;
  };

  private readonly reset = (): void => {
    this.step = 0;
    this.api.layers.clearAll();
    this.writeState({ status: 'idle', pointA: null, pointB: null, distanceKm: null });
  };

  // ── Internal helpers ───────────────────────────────────────────────────────

  private measure(a: DistancePoint, b: DistancePoint): void {
    const from = turf.point([a.lng, a.lat]);
    const to   = turf.point([b.lng, b.lat]);
    const km   = turf.distance(from, to, { units: 'kilometers' });

    this.api.state.set<number>('distanceKm', km);

    const line = L.polyline([[a.lat, a.lng], [b.lat, b.lng]], {
      color: '#6366f1', weight: 2, dashArray: '6,4', opacity: 0.8,
    });
    this.api.layers.add('line', line);

    this.api.events.emit('distance:calculated', { distanceKm: km, pointA: a, pointB: b });
  }

  private addMarker(id: string, lat: number, lng: number, label: string, color: string): void {
    const icon = L.divIcon({
      className: '',
      html: `<div style="
        background:${color};color:#fff;width:28px;height:28px;
        border-radius:50%;display:flex;align-items:center;justify-content:center;
        font-weight:700;font-size:13px;border:2px solid #fff;
        box-shadow:0 2px 8px rgba(0,0,0,0.3)
      ">${label}</div>`,
      iconSize:   [28, 28],
      iconAnchor: [14, 14],
    });
    this.api.layers.add(id, L.marker([lat, lng], { icon }));
  }

  private writeState(patch: Partial<DistanceModuleState>): void {
    for (const [k, v] of Object.entries(patch)) {
      this.api.state.set(k, v);
    }
  }
}

// Singleton export — one instance per app lifecycle
export default new DistanceModule();
