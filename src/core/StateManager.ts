// ─── StateManager ─────────────────────────────────────────────────────────────
// Two-layer design:
//   1. useAppStore — Zustand store (React-reactive; used by UI components)
//   2. StateManager class — Plain-object adapter used by CoreEngine / CoreAPI
//
// Why Zustand?
//   • getState() / subscribe() work outside React (no hook restrictions)
//   • subscribeWithSelector enables fine-grained re-renders per module key
//   • Zero boilerplate compared to Redux; lighter than Context

import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';

// ─── Zustand store ────────────────────────────────────────────────────────────

interface AppStore {
  registeredModuleIds: string[];
  activeModules: string[];
  /** moduleStates[moduleId][key] = value */
  moduleStates: Record<string, Record<string, unknown>>;

  addRegisteredModule(id: string): void;
  activateModule(id: string): void;
  deactivateModule(id: string): void;
  setModuleState(moduleId: string, key: string, value: unknown): void;
  getModuleState(moduleId: string, key: string): unknown;
}

export const useAppStore = create<AppStore>()(
  subscribeWithSelector((set, get) => ({
    registeredModuleIds: [],
    activeModules: [],
    moduleStates:  {},

    addRegisteredModule(id) {
      set(s => ({
        registeredModuleIds: s.registeredModuleIds.includes(id)
          ? s.registeredModuleIds
          : [...s.registeredModuleIds, id],
      }));
    },

    activateModule(id) {
      set(s => ({
        activeModules: s.activeModules.includes(id)
          ? s.activeModules
          : [...s.activeModules, id],
      }));
    },

    deactivateModule(id) {
      set(s => ({ activeModules: s.activeModules.filter(m => m !== id) }));
    },

    setModuleState(moduleId, key, value) {
      set(s => ({
        moduleStates: {
          ...s.moduleStates,
          [moduleId]: { ...(s.moduleStates[moduleId] ?? {}), [key]: value },
        },
      }));
    },

    getModuleState(moduleId, key) {
      return get().moduleStates[moduleId]?.[key];
    },
  }))
);

// ─── Plain-object adapter (for CoreAPI.state) ─────────────────────────────────

export class StateManager {
  get<T = unknown>(moduleId: string, key: string): T | undefined {
    return useAppStore.getState().getModuleState(moduleId, key) as T | undefined;
  }

  set<T = unknown>(moduleId: string, key: string, value: T): void {
    useAppStore.getState().setModuleState(moduleId, key, value);
  }

  /** Reactively subscribe to a single module key. Returns unsubscribe fn. */
  subscribe<T = unknown>(
    moduleId: string,
    key: string,
    handler: (value: T) => void
  ): () => void {
    return useAppStore.subscribe(
      s => s.moduleStates[moduleId]?.[key] as T,
      handler
    );
  }
}
