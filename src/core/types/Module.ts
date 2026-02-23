// ─── GeoModule Interface — The Plugin Contract ────────────────────────────────
// Every module MUST implement this interface.
// The platform never depends on a concrete module class.

import type React from 'react';
import type { CoreAPI } from './CoreAPI';

/** Props injected into every module UI component */
export interface ModuleUIProps {
  /** The frozen CoreAPI bound to this module */
  api: CoreAPI;
}

export interface GeoModule {
  /** Unique machine-readable identifier (e.g. "distance", "heatmap") */
  readonly id: string;
  /** Human-readable display name */
  readonly name: string;
  readonly version: string;
  /** IDs of modules that must be active before this one can init */
  readonly dependencies?: readonly string[];

  /**
   * Called by CoreEngine when the module is activated.
   * The module receives its namespaced CoreAPI here.
   * Must set up all listeners and state here.
   */
  init(api: CoreAPI): void | Promise<void>;

  /**
   * Called by CoreEngine on deactivation.
   * Must clean up ALL listeners, layers, and subscriptions.
   */
  destroy(): void | Promise<void>;

  /** Optional: receive events forwarded by the engine (unused in event-bus approach) */
  onEvent?(event: string, payload: unknown): void;

  /** Optional UI panels or toolbar controls contributed by the module */
  readonly ui?: {
    readonly panel?:   React.ComponentType<ModuleUIProps>;
    readonly toolbar?: React.ComponentType<ModuleUIProps>;
  };
}
