// ─── MapToolbar ───────────────────────────────────────────────────────────────
// Minimal top-left bar on the map.
// Shows active modules + back button to return to the home page.

import React from 'react';
import { useAppStore } from '../core/StateManager';
import { CoreEngine }  from '../core/CoreEngine';

interface Props {
  onBack: () => void;
}

const MapToolbar: React.FC<Props> = ({ onBack }) => {
  const activeModules = useAppStore(s => s.activeModules);
  const engine = CoreEngine.getInstance();

  const deactivate = (id: string) =>
    engine.deactivateModule(id).catch(console.error);

  return (
    <div style={{
      position: 'absolute', top: 16, left: 16, zIndex: 1000,
      display: 'flex', flexDirection: 'column', gap: 8,
    }}>
      {/* Back button */}
      <button
        onClick={onBack}
        style={{
          display: 'flex', alignItems: 'center', gap: 8,
          padding: '9px 14px', borderRadius: 10, border: 'none',
          background: '#0f172a', color: '#f1f5f9',
          fontWeight: 700, fontSize: 13, cursor: 'pointer',
          boxShadow: '0 2px 10px rgba(0,0,0,0.25)',
        }}
      >
        ← Accueil
      </button>

      {/* Active modules badges */}
      {activeModules.length > 0 && (
        <div style={{
          background: '#fff', borderRadius: 10, padding: '10px 12px',
          boxShadow: '0 2px 10px rgba(0,0,0,0.12)',
          display: 'flex', flexDirection: 'column', gap: 6,
        }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            Modules actifs
          </div>
          {activeModules.map(id => {
            const mod = engine.getModule(id);
            if (!mod) return null;
            return (
              <div key={id} style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
              }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: '#1e293b' }}>
                  {mod.name}
                </span>
                <button
                  onClick={() => deactivate(id)}
                  title="Désactiver"
                  style={{
                    width: 20, height: 20, borderRadius: '50%', border: 'none',
                    background: '#fee2e2', color: '#ef4444',
                    fontWeight: 700, fontSize: 12, cursor: 'pointer', lineHeight: 1,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}
                >
                  ×
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default MapToolbar;
