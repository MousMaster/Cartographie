// ─── PyloneModule ─────────────────────────────────────────────────────────────
// Manages pylône markers with configurable coverage circles and a HQ marker.
//
// Communication model:
//   map:click           → handled if placementMode !== 'none'
//   pylone:cmd:*        → commands from PylonePanel via event bus
//   api.state.set(...)  → syncs state to Zustand for reactive UI

import L from 'leaflet';
import type { CoreAPI }   from '../../core/types/CoreAPI';
import type { GeoModule } from '../../core/types/Module';
import type {
  Pylone,
  HQSettings,
  PyloneSettings,
  PlacementMode,
  PyloneSaveData,
  CmdAdd,
  CmdRemove,
  CmdRename,
  CmdSetHQ,
  CmdSetPlacement,
  CmdUpdateSettings,
  CmdLoad,
} from './types';
import { DEFAULT_SETTINGS } from './types';
import { createPyloneIcon, createHQIcon } from './utils/icons';
import { exportDistancesForPylone, exportFullDistanceMatrix } from './utils/csvExport';
import { downloadExportHTML } from './utils/exportHTML';
import PylonePanel from './components/PylonePanel';

class PyloneModule implements GeoModule {
  readonly id      = 'pylone';
  readonly name    = 'Pylônes & Couverture';
  readonly version = '1.0.0';
  readonly ui      = { panel: PylonePanel };

  private api!: CoreAPI;
  private cleanups: Array<() => void> = [];

  // ── Module-internal state (source of truth) ────────────────────────────────
  private pylones:       Pylone[]       = [];
  private hq:            HQSettings | null = null;
  private settings:      PyloneSettings = { ...DEFAULT_SETTINGS };
  private placementMode: PlacementMode  = 'none';

  // ── Lifecycle ──────────────────────────────────────────────────────────────

  init(api: CoreAPI): void {
    this.api = api;

    // Push initial state into Zustand so the panel has something to render
    this.syncState();

    // Re-render layers when map becomes available (e.g. after page navigation)
    this.cleanups = [
      api.events.on('map:ready', () => this.renderAll()),
    ];

    // Subscribe to command events emitted by PylonePanel
    this.cleanups.push(
      api.events.on<CmdAdd>          ('pylone:cmd:add',             this.onAdd),
      api.events.on<CmdRemove>       ('pylone:cmd:remove',          this.onRemove),
      api.events.on<CmdRename>       ('pylone:cmd:rename',          this.onRename),
      api.events.on<CmdSetHQ>        ('pylone:cmd:set-hq',          this.onSetHQ),
      api.events.on                  ('pylone:cmd:remove-hq',       this.onRemoveHQ),
      api.events.on<CmdSetPlacement> ('pylone:cmd:set-placement-mode', this.onSetPlacementMode),
      api.events.on<CmdUpdateSettings>('pylone:cmd:update-settings', this.onUpdateSettings),
      api.events.on                  ('pylone:cmd:save',            this.onSave),
      api.events.on<CmdLoad>         ('pylone:cmd:load',            this.onLoad),
      api.events.on                  ('pylone:cmd:export-csv',      this.onExportCsv),
      api.events.on<{ id: string }>  ('pylone:cmd:export-csv-single', this.onExportCsvSingle),
      api.events.on                  ('pylone:cmd:export-html',     this.onExportHtml),
      api.events.on<{ lat: number; lng: number }>('map:click',      this.onMapClick),
    );
  }

  destroy(): void {
    this.cleanups.forEach(fn => fn());
    this.cleanups    = [];
    this.placementMode = 'none';
    this.api.layers.clearAll();
  }

  // ── Command handlers ───────────────────────────────────────────────────────

  private readonly onAdd = ({ lat, lng, name }: CmdAdd): void => {
    const idx       = this.pylones.length + 1;
    const pyloneName = name ?? `${this.settings.pylonePrefix} ${idx}`;

    const pylone: Pylone = {
      id:    `pylone_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      lat,
      lng,
      name:  pyloneName,
      color: this.settings.selectedColor,
    };

    this.pylones = [...this.pylones, pylone];
    this.renderAll();
    this.syncState();

    // If placed via click-mode, disable mode automatically
    if (this.placementMode === 'pylone') {
      this.placementMode = 'none';
      this.syncState();
    }
  };

  private readonly onRemove = ({ id }: CmdRemove): void => {
    this.pylones = this.pylones.filter(p => p.id !== id);
    this.renderAll();
    this.syncState();
  };

  private readonly onRename = ({ id, name }: CmdRename): void => {
    this.pylones = this.pylones.map(p => (p.id === id ? { ...p, name } : p));
    this.renderAll();
    this.syncState();
  };

  private readonly onSetHQ = ({ lat, lng, name }: CmdSetHQ): void => {
    this.hq = { lat, lng, name: name ?? this.hq?.name ?? 'Commandement' };
    this.renderAll();
    this.syncState();

    if (this.placementMode === 'hq') {
      this.placementMode = 'none';
      this.syncState();
    }
  };

  private readonly onRemoveHQ = (): void => {
    this.hq = null;
    this.renderAll();
    this.syncState();
  };

  private readonly onSetPlacementMode = ({ mode }: CmdSetPlacement): void => {
    this.placementMode = mode;
    this.syncState();
  };

  private readonly onUpdateSettings = ({ settings }: CmdUpdateSettings): void => {
    this.settings = { ...this.settings, ...settings };
    this.renderAll();
    this.syncState();
  };

  private readonly onSave = (): void => {
    const data: PyloneSaveData = {
      version:  '1.0.0',
      pylones:  this.pylones,
      hq:       this.hq,
      settings: this.settings,
      savedAt:  new Date().toISOString(),
    };

    const json      = JSON.stringify(data, null, 2);
    const blob      = new Blob([json], { type: 'application/json' });
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
    const url       = URL.createObjectURL(blob);
    const link      = document.createElement('a');
    link.href       = url;
    link.download   = `pylones_${timestamp}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  private readonly onLoad = ({ data }: CmdLoad): void => {
    if (!Array.isArray(data.pylones)) return;

    this.pylones  = data.pylones;
    this.hq       = data.hq ?? null;
    this.settings = data.settings ? { ...DEFAULT_SETTINGS, ...data.settings } : { ...DEFAULT_SETTINGS };

    this.renderAll();
    this.syncState();
  };

  private readonly onExportCsv = (): void => {
    if (this.pylones.length < 2) return;
    exportFullDistanceMatrix(this.pylones);
  };

  private readonly onExportCsvSingle = ({ id }: { id: string }): void => {
    const src = this.pylones.find(p => p.id === id);
    if (!src) return;
    exportDistancesForPylone(src, this.pylones);
  };

  private readonly onExportHtml = (): void => {
    downloadExportHTML(this.pylones, this.hq, this.settings);
  };

  private readonly onMapClick = ({ lat, lng }: { lat: number; lng: number }): void => {
    if (this.placementMode === 'pylone') {
      this.onAdd({ lat, lng });
      return;
    }

    if (this.placementMode === 'hq') {
      this.onSetHQ({ lat, lng });
      return;
    }
  };

  // ── Rendering ──────────────────────────────────────────────────────────────

  private renderAll(): void {
    this.api.layers.clearAll();

    const cat = this.settings.categories[this.settings.activeCategory];

    for (const pylone of this.pylones) {
      // Marker
      const icon   = createPyloneIcon(pylone.color);
      const marker = L.marker([pylone.lat, pylone.lng], { icon })
        .bindTooltip(pylone.name, { permanent: false, direction: 'top' });
      this.api.layers.add(`pylone_marker_${pylone.id}`, marker);

      // Coverage circles
      if (this.settings.showCircles) {
        const circles: Array<{ rs: { radius: number; color: string; description: string }; suffix: string }> = [
          { rs: cat.radius1, suffix: 'r1' },
          { rs: cat.radius2, suffix: 'r2' },
          { rs: cat.radius3, suffix: 'r3' },
        ];

        for (const { rs, suffix } of circles) {
          const circle = L.circle([pylone.lat, pylone.lng], {
            radius:      rs.radius,
            color:       rs.color,
            weight:      2,
            fillColor:   rs.color,
            fillOpacity: 0.08,
            dashArray:   '5,5',
          }).bindTooltip(`${rs.description} — ${rs.radius >= 1000
            ? `${(rs.radius / 1000).toFixed(1)} km`
            : `${rs.radius} m`}`,
          { direction: 'top' });

          this.api.layers.add(`pylone_circle_${pylone.id}_${suffix}`, circle);
        }
      }
    }

    // HQ marker
    if (this.hq) {
      const hqIcon   = createHQIcon();
      const hqMarker = L.marker([this.hq.lat, this.hq.lng], { icon: hqIcon })
        .bindTooltip(this.hq.name, { permanent: true, direction: 'top', className: 'hq-tooltip' });
      this.api.layers.add('hq_marker', hqMarker);
    }
  }

  // ── State sync ─────────────────────────────────────────────────────────────

  private syncState(): void {
    this.api.state.set<Pylone[]>      ('pylones',       this.pylones);
    this.api.state.set<HQSettings | null>('hq',         this.hq);
    this.api.state.set<PyloneSettings>('settings',      this.settings);
    this.api.state.set<PlacementMode> ('placementMode', this.placementMode);
  }
}

// Singleton export — one instance per app lifecycle
export default new PyloneModule();
