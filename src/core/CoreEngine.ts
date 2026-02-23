// ─── CoreEngine ───────────────────────────────────────────────────────────────
// The heart of the platform. Single responsibility: orchestrate everything.
//
// Responsibilities:
//   • Hold and initialize the Leaflet map reference
//   • Register and lifecycle-manage modules
//   • Build and expose a frozen CoreAPI to each module
//   • Bridge Leaflet map events → internal EventBus
//
// Constraints:
//   • Singleton (one engine per app instance)
//   • Modules NEVER receive a reference to CoreEngine — only to CoreAPI
//   • CoreEngine does not know about individual module implementations

import L from 'leaflet';
import { EventBus }      from './EventBus';
import { LayerManager }  from './LayerManager';
import { StateManager, useAppStore } from './StateManager';
import { ModuleRegistry } from './ModuleRegistry';
import type { GeoModule }  from './types/Module';
import type {
  CoreAPI, LayerAPI, EventsAPI, StateAPI, MapAPI, ModulesAPI,
} from './types/CoreAPI';
import type { EventHandler } from './types/Events';

export class CoreEngine {
  // ── Singleton ──────────────────────────────────────────────────────────────
  private static instance: CoreEngine | null = null;

  static getInstance(): CoreEngine {
    if (!CoreEngine.instance) CoreEngine.instance = new CoreEngine();
    return CoreEngine.instance;
  }

  // ── Internal services ──────────────────────────────────────────────────────
  private readonly bus      = new EventBus();
  private readonly layers   = new LayerManager();
  private readonly state    = new StateManager();
  private readonly registry = new ModuleRegistry();

  private mapInstance: L.Map | null = null;
  private mapClickCleanup: (() => void) | null = null;

  private constructor() {}

  // ── Map initialization ─────────────────────────────────────────────────────

  /** Called once by MapInitializer when the Leaflet map mounts */
  setMap(map: L.Map): void {
    this.mapInstance = map;
    this.layers.setMap(map);

    // Bridge Leaflet native events → unified EventBus
    const handler = (e: L.LeafletMouseEvent) =>
      this.bus.emit('map:click', { lat: e.latlng.lat, lng: e.latlng.lng });

    map.on('click', handler);
    this.mapClickCleanup = () => map.off('click', handler);

    this.bus.emit('map:ready', {
      zoom:   map.getZoom(),
      center: { lat: map.getCenter().lat, lng: map.getCenter().lng },
    });
  }

  // ── Module management ──────────────────────────────────────────────────────

  registerModule(module: GeoModule): void {
    this.registry.register(module);
    // Notify the Zustand store so UI components re-render reactively
    useAppStore.getState().addRegisteredModule(module.id);
  }

  async activateModule(moduleId: string): Promise<void> {
    const module = this.registry.get(moduleId);
    if (!module) throw new Error(`[CoreEngine] Module "${moduleId}" not found`);

    const { activeModules } = useAppStore.getState();
    if (activeModules.includes(moduleId)) return;

    // Enforce dependency order
    if (module.dependencies) {
      for (const dep of module.dependencies) {
        if (!activeModules.includes(dep)) {
          throw new Error(
            `[CoreEngine] "${moduleId}" requires "${dep}" to be active first`
          );
        }
      }
    }

    await module.init(this.buildAPI(moduleId));
    useAppStore.getState().activateModule(moduleId);
    this.bus.emit('module:activated', { moduleId });
    console.info(`[CoreEngine] Activated: ${moduleId}`);
  }

  async deactivateModule(moduleId: string): Promise<void> {
    const module = this.registry.get(moduleId);
    if (!module) return;
    if (!useAppStore.getState().activeModules.includes(moduleId)) return;

    await module.destroy();
    this.layers.clearModule(moduleId);
    useAppStore.getState().deactivateModule(moduleId);
    this.bus.emit('module:deactivated', { moduleId });
    console.info(`[CoreEngine] Deactivated: ${moduleId}`);
  }

  // ── Public read-only accessors (for UI components) ─────────────────────────

  getModules(): GeoModule[] {
    return this.registry.getAll();
  }

  getModule(id: string): GeoModule | undefined {
    return this.registry.get(id);
  }

  // ── CoreAPI factory ────────────────────────────────────────────────────────
  // Builds a frozen, namespaced API object for a specific module.
  // Every sub-API is a closure; the module cannot escape the sandbox.

  buildAPI(moduleId: string): CoreAPI {
    const pfx = (id: string) => `${moduleId}:${id}`;

    const layerAPI: LayerAPI = {
      add:      (id, layer) => this.layers.add(pfx(id), layer),
      remove:   (id)        => this.layers.remove(pfx(id)),
      get:      (id)        => this.layers.get(pfx(id)),
      clearAll: ()          => this.layers.clearModule(moduleId),
    };

    const eventsAPI: EventsAPI = {
      emit: (event, payload) => this.bus.emit(event, payload),
      on:   <T>(event: string, handler: EventHandler<T>) =>
              this.bus.on<T>(event, handler),
      off:  <T>(event: string, handler: EventHandler<T>) =>
              this.bus.off<T>(event, handler),
    };

    const stateAPI: StateAPI = {
      get:       <T>(key: string)                       => this.state.get<T>(moduleId, key),
      set:       <T>(key: string, value: T)             => this.state.set<T>(moduleId, key, value),
      subscribe: <T>(key: string, h: (v: T) => void)   => this.state.subscribe<T>(moduleId, key, h),
    };

    const mapAPI: MapAPI = {
      getInstance: () => this.mapInstance,
      getCenter:   () => this.mapInstance?.getCenter() ?? null,
      getZoom:     () => this.mapInstance?.getZoom()   ?? null,
    };

    const modulesAPI: ModulesAPI = {
      isActive:   (id) => useAppStore.getState().activeModules.includes(id),
      getActive:  ()   => [...useAppStore.getState().activeModules],
      activate:   (id) => this.activateModule(id),
      deactivate: (id) => this.deactivateModule(id),
    };

    // Object.freeze prevents modules from mutating the API object itself
    return Object.freeze<CoreAPI>({
      moduleId,
      layers:  layerAPI,
      events:  eventsAPI,
      state:   stateAPI,
      map:     mapAPI,
      modules: modulesAPI,
    });
  }

  // ── Teardown ───────────────────────────────────────────────────────────────

  destroy(): void {
    this.mapClickCleanup?.();
    this.bus.clear();
    this.layers.clearAll();
    CoreEngine.instance = null;
  }
}
