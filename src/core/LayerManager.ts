// ─── LayerManager ─────────────────────────────────────────────────────────────
// Owns all Leaflet layers on the map.
// Layer IDs are prefixed by CoreEngine with "moduleId:" before reaching this class.
// This class is unaware of modules — it only manages a flat ID → Layer registry.

import L from 'leaflet';

export class LayerManager {
  private map: L.Map | null = null;
  private readonly layers = new Map<string, L.Layer>();

  /** Called once by CoreEngine when the Leaflet map is ready */
  setMap(map: L.Map): void {
    this.map = map;
  }

  /** Add or replace a layer on the map */
  add(id: string, layer: L.Layer): void {
    if (!this.map) {
      console.warn(`[LayerManager] Map not ready — layer "${id}" skipped`);
      return;
    }
    if (this.layers.has(id)) this.remove(id); // replace existing
    this.layers.set(id, layer);
    layer.addTo(this.map);
  }

  /** Remove a single layer by ID */
  remove(id: string): void {
    const layer = this.layers.get(id);
    if (layer) {
      this.map?.removeLayer(layer);
      this.layers.delete(id);
    }
  }

  get(id: string): L.Layer | undefined {
    return this.layers.get(id);
  }

  /**
   * Remove every layer whose ID starts with "moduleId:".
   * Called by CoreEngine.deactivateModule and when a module calls clearAll().
   */
  clearModule(moduleId: string): void {
    const prefix = `${moduleId}:`;
    for (const id of [...this.layers.keys()]) {
      if (id.startsWith(prefix)) this.remove(id);
    }
  }

  /** Remove every layer (CoreEngine.destroy) */
  clearAll(): void {
    for (const id of [...this.layers.keys()]) this.remove(id);
  }
}
