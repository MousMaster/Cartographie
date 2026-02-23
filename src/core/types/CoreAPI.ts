// ─── CoreAPI — Public Contract Exposed to Every Module ───────────────────────
// Modules ONLY interact with the platform through this interface.
// CoreEngine internals are never directly accessible.

import type L from 'leaflet';
import type { EventHandler } from './Events';

/** Manage Leaflet layers — IDs are automatically namespaced per module */
export interface LayerAPI {
  add(id: string, layer: L.Layer): void;
  remove(id: string): void;
  get(id: string): L.Layer | undefined;
  /** Remove every layer owned by this module */
  clearAll(): void;
}

/** Publish / subscribe to platform-wide events */
export interface EventsAPI {
  emit(event: string, payload?: unknown): void;
  /** Returns an unsubscribe function */
  on<T = unknown>(event: string, handler: EventHandler<T>): () => void;
  off<T = unknown>(event: string, handler: EventHandler<T>): void;
}

/** Namespaced persistent state — backed by Zustand (React-reactive) */
export interface StateAPI {
  get<T = unknown>(key: string): T | undefined;
  set<T = unknown>(key: string, value: T): void;
  /** Returns an unsubscribe function */
  subscribe<T = unknown>(key: string, handler: (value: T) => void): () => void;
}

/** Read-only access to the Leaflet map instance */
export interface MapAPI {
  getInstance(): L.Map | null;
  getCenter(): L.LatLng | null;
  getZoom(): number | null;
}

/** Cross-module management through the engine */
export interface ModulesAPI {
  isActive(moduleId: string): boolean;
  getActive(): string[];
  activate(moduleId: string): Promise<void>;
  deactivate(moduleId: string): Promise<void>;
}

/** The complete frozen API object injected into every module on init */
export interface CoreAPI {
  readonly moduleId: string;
  readonly layers:  LayerAPI;
  readonly events:  EventsAPI;
  readonly state:   StateAPI;
  readonly map:     MapAPI;
  readonly modules: ModulesAPI;
}
