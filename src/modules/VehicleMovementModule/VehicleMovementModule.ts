// ─── VehicleMovementModule ────────────────────────────────────────────────────
// Demonstrates how to add a NEW module without touching CoreEngine or any other
// existing module. Full lifecycle: init → handle events → destroy.
//
// To activate: emit 'vehicle:position-update' events from any data source
// (WebSocket, REST polling, simulation, etc.)
//
// Event contract (platform-level):
//   IN  'vehicle:position-update'  →  { id, lat, lng, heading?, timestamp }
//   OUT 'vehicle:trail-updated'    →  { vehicleId, trailLength }

import L from 'leaflet';
import type { CoreAPI }   from '../../core/types/CoreAPI';
import type { GeoModule } from '../../core/types/Module';

export interface VehiclePosition {
  id:        string;
  lat:       number;
  lng:       number;
  heading?:  number;
  timestamp: number;
}

const MAX_TRAIL = 50;

class VehicleMovementModule implements GeoModule {
  readonly id      = 'vehicle-movement';
  readonly name    = 'Mouvements Véhicules';
  readonly version = '1.0.0';

  private api!: CoreAPI;
  private cleanups: Array<() => void> = [];
  private trails = new Map<string, VehiclePosition[]>();

  // ── Lifecycle ──────────────────────────────────────────────────────────────

  init(api: CoreAPI): void {
    this.api = api;
    this.api.state.set('vehicleCount', 0);

    this.cleanups = [
      api.events.on<VehiclePosition>('vehicle:position-update', this.handleUpdate),
      api.events.on('vehicle:cmd:clearAll', this.clearAll),
    ];

    console.info('[VehicleMovementModule] Ready — emit "vehicle:position-update" to track vehicles');
  }

  destroy(): void {
    this.cleanups.forEach(fn => fn());
    this.cleanups = [];
    this.trails.clear();
  }

  // ── Event handlers ─────────────────────────────────────────────────────────

  private readonly handleUpdate = (pos: VehiclePosition): void => {
    const trail = this.trails.get(pos.id) ?? [];
    trail.push(pos);
    if (trail.length > MAX_TRAIL) trail.shift();
    this.trails.set(pos.id, trail);

    this.renderMarker(pos);
    this.renderTrail(pos.id, trail);

    this.api.state.set<number>('vehicleCount', this.trails.size);
    this.api.events.emit('vehicle:trail-updated', {
      vehicleId:   pos.id,
      trailLength: trail.length,
    });
  };

  private readonly clearAll = (): void => {
    this.trails.clear();
    this.api.layers.clearAll();
    this.api.state.set<number>('vehicleCount', 0);
  };

  // ── Rendering helpers ──────────────────────────────────────────────────────

  private renderMarker(pos: VehiclePosition): void {
    const id = `vehicle_${pos.id}_marker`;
    this.api.layers.remove(id);

    const icon = L.divIcon({
      className: '',
      html: `<div title="${pos.id}" style="
        background:#f59e0b;color:#fff;width:34px;height:34px;
        border-radius:50%;display:flex;align-items:center;justify-content:center;
        font-size:18px;border:2px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.3);
        transform:rotate(${pos.heading ?? 0}deg)
      ">🚗</div>`,
      iconSize:   [34, 34],
      iconAnchor: [17, 17],
    });

    const marker = L.marker([pos.lat, pos.lng], { icon })
      .bindTooltip(`${pos.id} · ${new Date(pos.timestamp).toLocaleTimeString()}`);

    this.api.layers.add(id, marker);
  }

  private renderTrail(vehicleId: string, trail: VehiclePosition[]): void {
    if (trail.length < 2) return;
    const id = `vehicle_${vehicleId}_trail`;
    this.api.layers.remove(id);

    const polyline = L.polyline(
      trail.map(p => [p.lat, p.lng] as [number, number]),
      { color: '#f59e0b', weight: 2, opacity: 0.5, dashArray: '4,3' }
    );
    this.api.layers.add(id, polyline);
  }
}

export default new VehicleMovementModule();
