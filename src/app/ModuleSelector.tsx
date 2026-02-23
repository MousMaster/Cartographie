// ─── ModuleSelector ───────────────────────────────────────────────────────────
// Floating panel (top-left) listing all registered modules.
// Activates / deactivates them by calling CoreEngine through CoreAPI.modules.

import React from 'react';
import { useAppStore } from '../core/StateManager';
import { CoreEngine }  from '../core/CoreEngine';

const ModuleSelector: React.FC = () => {
  // Both selectors subscribe to Zustand → component re-renders reactively
  const registeredIds = useAppStore(s => s.registeredModuleIds);
  const activeModules = useAppStore(s => s.activeModules);
  const engine  = CoreEngine.getInstance();
  // Resolve full descriptors from the registry (name, version, etc.)
  const modules = registeredIds.map(id => engine.getModule(id)).filter(Boolean) as ReturnType<typeof engine.getModule>[];

  const toggle = (id: string): void => {
    if (activeModules.includes(id)) {
      engine.deactivateModule(id).catch(console.error);
    } else {
      engine.activateModule(id).catch(console.error);
    }
  };

  return (
    <div style={{
      position: 'absolute', top: 16, left: 16, zIndex: 1000,
      background: '#fff', borderRadius: 10, padding: '12px 14px',
      boxShadow: '0 4px 14px rgba(0,0,0,0.12)', minWidth: 210,
    }}>
      <div style={{
        fontSize: 11, fontWeight: 700, color: '#94a3b8',
        letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 10,
      }}>
        Modules
      </div>

      {modules.length === 0 && (
        <div style={{ fontSize: 13, color: '#94a3b8' }}>Aucun module enregistré</div>
      )}

      {modules.map(mod => {
        if (!mod) return null;
        const active = activeModules.includes(mod.id);
        return (
          <button
            key={mod.id}
            onClick={() => toggle(mod.id)}
            style={{
              display: 'flex', alignItems: 'center', gap: 10,
              width: '100%', padding: '8px 10px', marginBottom: 4,
              borderRadius: 7, border: '1.5px solid',
              borderColor: active ? '#3b82f6' : '#e2e8f0',
              background:  active ? '#eff6ff' : '#fafafa',
              color:       active ? '#1d4ed8' : '#475569',
              fontWeight: 600, fontSize: 13, cursor: 'pointer', textAlign: 'left',
              transition: 'all 0.15s',
            }}
          >
            <span style={{
              width: 9, height: 9, borderRadius: '50%', flexShrink: 0,
              background: active ? '#3b82f6' : '#cbd5e1',
              boxShadow: active ? '0 0 0 3px rgba(59,130,246,0.2)' : 'none',
            }} />
            {mod.name}
            <span style={{ marginLeft: 'auto', fontSize: 11, color: '#94a3b8' }}>
              v{mod.version}
            </span>
          </button>
        );
      })}
    </div>
  );
};

export default ModuleSelector;
