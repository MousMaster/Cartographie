// ─── ModuleRegistry ───────────────────────────────────────────────────────────
// Stores registered GeoModule descriptors.
// Modules are registered once at startup (via _registry/index.ts).
// Activation / deactivation is managed by CoreEngine, not this class.

import type { GeoModule } from './types/Module';

export class ModuleRegistry {
  private readonly modules = new Map<string, GeoModule>();

  register(module: GeoModule): void {
    if (this.modules.has(module.id)) {
      console.warn(`[ModuleRegistry] "${module.id}" already registered — skipping.`);
      return;
    }
    this.modules.set(module.id, module);
    console.info(`[ModuleRegistry] Registered: ${module.id} v${module.version}`);
  }

  get(id: string): GeoModule | undefined {
    return this.modules.get(id);
  }

  getAll(): GeoModule[] {
    return [...this.modules.values()];
  }

  has(id: string): boolean {
    return this.modules.has(id);
  }
}
