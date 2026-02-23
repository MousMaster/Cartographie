// ─── InventoryModule — Types ──────────────────────────────────────────────────

export type ItemCategory =
  | 'vehicule_militaire'
  | 'armement'
  | 'munitions'
  | 'equipement_combat'
  | 'troupes'
  | 'infrastructure'
  | 'ravitaillement'
  | 'communication';

export interface InventoryItem {
  id:          string;
  name:        string;
  category:    ItemCategory;
  quantity:    number;
  lat:         number;
  lng:         number;
  description: string;
  createdAt:   string;
}

export interface CmdAdd    { lat: number; lng: number }
export interface CmdRemove { id: string }
export interface CmdUpdate { id: string; patch: Partial<Omit<InventoryItem, 'id' | 'createdAt'>> }

export const CATEGORY_CONFIG: Record<ItemCategory, { label: string; emoji: string; color: string }> = {
  vehicule_militaire:  { label: 'Véhicules Militaires',     emoji: '🚙', color: '#2c5530' },
  armement:            { label: 'Armement',                  emoji: '🔫', color: '#7c2d12' },
  munitions:           { label: 'Munitions',                 emoji: '💥', color: '#92400e' },
  equipement_combat:   { label: 'Équipement de Combat',      emoji: '🎖️', color: '#065f46' },
  troupes:             { label: 'Troupes',                   emoji: '👨‍✈️', color: '#1e3a8a' },
  infrastructure:      { label: 'Infrastructures',           emoji: '🏛️', color: '#991b1b' },
  ravitaillement:      { label: 'Ravitaillement',            emoji: '📦', color: '#ea580c' },
  communication:       { label: 'Communication',             emoji: '📡', color: '#0369a1' },
};

export const STORAGE_KEY = 'geo-inventory-data';
