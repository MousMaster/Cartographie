// ─── Global Event Types ───────────────────────────────────────────────────────
// Strongly-typed event map for the internal Event Bus.
// Extend this interface to add new platform-wide events.

export interface AppEvents {
  'map:click':      { lat: number; lng: number };
  'map:ready':      { zoom: number; center: { lat: number; lng: number } };
  'module:activated':   { moduleId: string };
  'module:deactivated': { moduleId: string };
  'module:error':       { moduleId: string; error: string };
  [key: string]: unknown; // allows module-specific events
}

export type EventName    = string;
export type EventHandler<T = unknown> = (payload: T) => void;
