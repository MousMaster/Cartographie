// ─── InventoryModule ──────────────────────────────────────────────────────────
// Manages geolocated military inventory items on the map.

import L from 'leaflet';
import type { CoreAPI }   from '../../core/types/CoreAPI';
import type { GeoModule } from '../../core/types/Module';
import type { InventoryItem, ItemCategory, CmdAdd, CmdRemove, CmdUpdate } from './types';
import { CATEGORY_CONFIG, STORAGE_KEY } from './types';
import InventoryPanel from './components/InventoryPanel';

function createItemIcon(category: ItemCategory): L.DivIcon {
  const cfg = CATEGORY_CONFIG[category];
  return L.divIcon({
    html: `<div style="
      background:${cfg.color};color:white;width:32px;height:32px;
      border-radius:50%;display:flex;align-items:center;justify-content:center;
      font-size:16px;border:3px solid white;
      box-shadow:0 2px 8px rgba(0,0,0,0.35);
    ">${cfg.emoji}</div>`,
    className:  '',
    iconSize:   [32, 32],
    iconAnchor: [16, 32],
  });
}

function loadItems(): InventoryItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveItems(items: InventoryItem[]): void {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(items)); } catch { /* quota */ }
}

class InventoryModule implements GeoModule {
  readonly id      = 'inventory';
  readonly name    = 'Inventaire Militaire';
  readonly version = '1.0.0';
  readonly ui      = { panel: InventoryPanel };

  private api!: CoreAPI;
  private cleanups: Array<() => void> = [];
  private items: InventoryItem[] = [];
  private pendingCategory: ItemCategory = 'vehicule_militaire';
  private isPlacing = false;

  init(api: CoreAPI): void {
    this.api   = api;
    this.items = loadItems();
    this.syncState();

    this.cleanups = [
      api.events.on('map:ready', () => this.renderAll()),
      api.events.on<CmdAdd>('inventory:cmd:start-place',   this.onStartPlace),
      api.events.on('inventory:cmd:cancel-place',           this.onCancelPlace),
      api.events.on<CmdRemove>('inventory:cmd:remove',      this.onRemove),
      api.events.on<CmdUpdate>('inventory:cmd:update',      this.onUpdate),
      api.events.on('inventory:cmd:clear',                  this.onClear),
      api.events.on<{ category: ItemCategory }>('inventory:cmd:set-category', this.onSetCategory),
      api.events.on<{ lat: number; lng: number }>('map:click', this.onMapClick),
    ];
  }

  destroy(): void {
    this.cleanups.forEach(fn => fn());
    this.cleanups  = [];
    this.isPlacing = false;
    this.api.layers.clearAll();
  }

  private readonly onStartPlace = (): void => {
    this.isPlacing = true;
    this.syncState();
  };

  private readonly onCancelPlace = (): void => {
    this.isPlacing = false;
    this.syncState();
  };

  private readonly onSetCategory = ({ category }: { category: ItemCategory }): void => {
    this.pendingCategory = category;
    this.syncState();
  };

  private readonly onMapClick = ({ lat, lng }: { lat: number; lng: number }): void => {
    if (!this.isPlacing) return;
    const item: InventoryItem = {
      id:          `inv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name:        `${CATEGORY_CONFIG[this.pendingCategory].label} ${this.items.length + 1}`,
      category:    this.pendingCategory,
      quantity:    1,
      lat,
      lng,
      description: '',
      createdAt:   new Date().toISOString(),
    };
    this.items = [...this.items, item];
    this.isPlacing = false;
    saveItems(this.items);
    this.renderAll();
    this.syncState();
  };

  private readonly onRemove = ({ id }: CmdRemove): void => {
    this.items = this.items.filter(i => i.id !== id);
    saveItems(this.items);
    this.renderAll();
    this.syncState();
  };

  private readonly onUpdate = ({ id, patch }: CmdUpdate): void => {
    this.items = this.items.map(i => i.id === id ? { ...i, ...patch } : i);
    saveItems(this.items);
    this.renderAll();
    this.syncState();
  };

  private readonly onClear = (): void => {
    this.items = [];
    saveItems(this.items);
    this.renderAll();
    this.syncState();
  };

  private renderAll(): void {
    this.api.layers.clearAll();
    for (const item of this.items) {
      const icon   = createItemIcon(item.category);
      const cfg    = CATEGORY_CONFIG[item.category];
      const marker = L.marker([item.lat, item.lng], { icon })
        .bindPopup(`
          <div style="padding:8px;min-width:180px">
            <div style="font-weight:700;color:${cfg.color};font-size:14px;margin-bottom:6px">
              ${cfg.emoji} ${item.name}
            </div>
            <div style="font-size:12px;color:#475569;margin-bottom:4px">${cfg.label}</div>
            <div style="font-size:13px;font-weight:600">Quantité: ${item.quantity}</div>
            ${item.description ? `<div style="font-size:11px;color:#64748b;margin-top:4px">${item.description}</div>` : ''}
            <div style="font-size:10px;color:#94a3b8;margin-top:6px">${item.lat.toFixed(5)}, ${item.lng.toFixed(5)}</div>
          </div>
        `)
        .bindTooltip(item.name, { direction: 'top' });
      this.api.layers.add(`item_${item.id}`, marker);
    }
  }

  private syncState(): void {
    this.api.state.set('items',           this.items);
    this.api.state.set('isPlacing',       this.isPlacing);
    this.api.state.set('pendingCategory', this.pendingCategory);
  }
}

export default new InventoryModule();
