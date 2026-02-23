// ─── PyloneModule — Types & Constants ─────────────────────────────────────────

export interface Pylone {
  id: string;
  lat: number;
  lng: number;
  name: string;
  color: string;
}

export interface RadiusSettings {
  radius: number;
  color: string;
  description: string;
}

export interface CategorySettings {
  name: string;
  radius1: RadiusSettings;
  radius2: RadiusSettings;
  radius3: RadiusSettings;
}

export interface HQSettings {
  lat: number;
  lng: number;
  name: string;
}

export interface PyloneSettings {
  categories: {
    pieton: CategorySettings;
    leger: CategorySettings;
    lourd: CategorySettings;
  };
  activeCategory: 'pieton' | 'leger' | 'lourd';
  showCircles: boolean;
  institution: string;
  direction: string;
  pylonePrefix: string;
  selectedColor: string;
}

export type PlacementMode = 'none' | 'pylone' | 'hq';

// ─── Default values (mirrored from usePyloneState) ────────────────────────────

export const DEFAULT_SETTINGS: PyloneSettings = {
  categories: {
    pieton: {
      name: 'Piéton',
      radius1: { radius: 500,  color: '#ef4444', description: 'Détection'      },
      radius2: { radius: 1000, color: '#f97316', description: 'Reconnaissance'  },
      radius3: { radius: 1500, color: '#eab308', description: 'Identification'  },
    },
    leger: {
      name: 'Léger',
      radius1: { radius: 2000,  color: '#3b82f6', description: 'Détection'     },
      radius2: { radius: 5000,  color: '#6366f1', description: 'Reconnaissance' },
      radius3: { radius: 8000,  color: '#8b5cf6', description: 'Identification' },
    },
    lourd: {
      name: 'Lourd',
      radius1: { radius: 5000,  color: '#10b981', description: 'Détection'     },
      radius2: { radius: 10000, color: '#059669', description: 'Reconnaissance' },
      radius3: { radius: 15000, color: '#047857', description: 'Identification' },
    },
  },
  activeCategory: 'pieton',
  showCircles:    true,
  institution:    'SIGIM Mauritanie',
  direction:      'Direction Générale',
  pylonePrefix:   'Pylône',
  selectedColor:  '#ef4444',
};

// ─── Zustand state keys written by PyloneModule ───────────────────────────────
// api.state.set('pylones', ...)
// api.state.set('hq', ...)
// api.state.set('settings', ...)
// api.state.set('placementMode', ...)

/** Shape of the module's Zustand state namespace */
export interface PyloneModuleState {
  pylones:       Pylone[];
  hq:            HQSettings | null;
  settings:      PyloneSettings;
  placementMode: PlacementMode;
}

// ─── Command event payloads ────────────────────────────────────────────────────

export interface CmdAdd           { lat: number; lng: number; name?: string }
export interface CmdRemove        { id: string }
export interface CmdRename        { id: string; name: string }
export interface CmdSetHQ         { lat: number; lng: number; name?: string }
export interface CmdSetPlacement  { mode: PlacementMode }
export interface CmdUpdateSettings { settings: Partial<PyloneSettings> }
export interface CmdLoad          { data: PyloneSaveData }

// ─── Persistence format ────────────────────────────────────────────────────────

export interface PyloneSaveData {
  version:  string;
  pylones:  Pylone[];
  hq:       HQSettings | null;
  settings: PyloneSettings;
  savedAt:  string;
}
