// ─── Module Auto-Registry ─────────────────────────────────────────────────────
// THIS is the ONLY file you touch when adding a new module.
// No Core file, no App file, no other module file is modified.
//
// To add a new module:
//   1. Create /modules/YourModule/YourModule.ts  (implements GeoModule)
//   2. Export a singleton: export default new YourModule()
//   3. Create /modules/YourModule/index.ts
//   4. Import it below and push it into MODULES
//   Done. CoreEngine will detect and manage it automatically.

import type { GeoModule } from '../../core/types/Module';

// ─── Import modules ───────────────────────────────────────────────────────────
import distanceModule        from '../DistanceModule';
import vehicleMovementModule from '../VehicleMovementModule';
import pyloneModule          from '../PyloneModule';
import annotationModule      from '../AnnotationModule';
import routeRecordingModule  from '../RouteRecordingModule';
import itineraryModule       from '../ItineraryModule';
import inventoryModule       from '../InventoryModule';

// ─── The auto-registration manifest ──────────────────────────────────────────
const MODULES: GeoModule[] = [
  distanceModule,
  vehicleMovementModule,
  pyloneModule,
  annotationModule,
  routeRecordingModule,
  itineraryModule,
  inventoryModule,
];

export default MODULES;
