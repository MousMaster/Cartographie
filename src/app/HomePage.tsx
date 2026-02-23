// ─── HomePage ─────────────────────────────────────────────────────────────────
// Welcome screen. The user selects which modules to activate before
// opening the map. No module logic runs until the user explicitly toggles one.

import React from 'react';
import { useAppStore } from '../core/StateManager';
import { CoreEngine }  from '../core/CoreEngine';

interface Props {
  onLaunch: () => void;
}

const MODULE_ICONS: Record<string, string> = {
  'distance':         '📐',
  'vehicle-movement': '🚗',
  'pylone':           '📡',
  'annotation':       '🗂️',
  'route-recording':  '🛣️',
  'itinerary':        '🧭',
  'inventory':        '📦',
};

const MODULE_DESC: Record<string, string> = {
  'distance':         'Mesurez la distance géodésique entre deux points sur la carte.',
  'vehicle-movement': 'Suivez les trajectoires et mouvements de véhicules en temps réel.',
  'pylone':           'Gérez les pylônes, zones de couverture et commandement (HQ) sur la carte.',
  'annotation':       'Placez des annotations tactiques — hommes, véhicules, barrages et lignes d\'hommes.',
  'route-recording':  'Enregistrez vos trajets GPS, gérez et exportez vos routes en GeoJSON.',
  'itinerary':        'Navigation GPS en temps réel avec guidage vocal et détection des virages.',
  'inventory':        'Inventaire géolocalisé d\'équipements militaires — véhicules, armement, troupes et plus.',
};

const HomePage: React.FC<Props> = ({ onLaunch }) => {
  const registeredIds = useAppStore(s => s.registeredModuleIds);
  const activeModules = useAppStore(s => s.activeModules);
  const engine = CoreEngine.getInstance();

  const toggle = (id: string) => {
    if (activeModules.includes(id)) {
      engine.deactivateModule(id).catch(console.error);
    } else {
      engine.activateModule(id).catch(console.error);
    }
  };

  return (
    <div style={{
      width: '100vw', height: '100vh',
      background: 'linear-gradient(135deg, #0f172a 0%, #1e3a5f 60%, #0f172a 100%)',
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', padding: '32px 16px', overflowY: 'auto',
    }}>

      {/* Header */}
      <div style={{ textAlign: 'center', marginBottom: 48 }}>
        <div style={{ fontSize: 48, marginBottom: 12 }}>🗺️</div>
        <h1 style={{
          margin: '0 0 10px', fontSize: 32, fontWeight: 800,
          color: '#f8fafc', letterSpacing: '-0.02em',
        }}>
          Geo Platform
        </h1>
        <p style={{ margin: 0, fontSize: 16, color: '#94a3b8', maxWidth: 420 }}>
          Sélectionnez les modules à activer, puis ouvrez la carte.
        </p>
      </div>

      {/* Module cards */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
        gap: 16, width: '100%', maxWidth: 860, marginBottom: 40,
      }}>
        {registeredIds.map(id => {
          const mod    = engine.getModule(id);
          if (!mod) return null;
          const active = activeModules.includes(id);
          const icon   = MODULE_ICONS[id] ?? '🔌';
          const desc   = MODULE_DESC[id]  ?? 'Module extensible.';

          return (
            <div
              key={id}
              onClick={() => toggle(id)}
              style={{
                background:   active ? 'rgba(59,130,246,0.15)' : 'rgba(255,255,255,0.05)',
                border:       `1.5px solid ${active ? '#3b82f6' : 'rgba(255,255,255,0.1)'}`,
                borderRadius: 14, padding: '20px 22px', cursor: 'pointer',
                transition:   'all 0.2s', userSelect: 'none',
                boxShadow:    active ? '0 0 0 3px rgba(59,130,246,0.2)' : 'none',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 10 }}>
                <span style={{ fontSize: 28 }}>{icon}</span>
                {/* Toggle pill */}
                <div style={{
                  width: 42, height: 24, borderRadius: 12,
                  background: active ? '#3b82f6' : 'rgba(255,255,255,0.15)',
                  position: 'relative', transition: 'background 0.2s', flexShrink: 0,
                }}>
                  <div style={{
                    position: 'absolute', top: 3,
                    left:       active ? 21 : 3,
                    width: 18, height: 18, borderRadius: '50%',
                    background: '#fff', transition: 'left 0.2s',
                    boxShadow: '0 1px 4px rgba(0,0,0,0.3)',
                  }} />
                </div>
              </div>

              <div style={{ fontSize: 15, fontWeight: 700, color: '#f1f5f9', marginBottom: 6 }}>
                {mod.name}
              </div>
              <div style={{ fontSize: 12, color: '#94a3b8', lineHeight: 1.5 }}>
                {desc}
              </div>
              <div style={{
                marginTop: 12, fontSize: 11, fontWeight: 600,
                color: active ? '#60a5fa' : '#475569',
                letterSpacing: '0.05em', textTransform: 'uppercase',
              }}>
                {active ? '✓ Activé' : 'Inactif'} · v{mod.version}
              </div>
            </div>
          );
        })}
      </div>

      {/* Launch button */}
      <button
        onClick={onLaunch}
        style={{
          padding: '14px 48px', borderRadius: 12, border: 'none',
          background: activeModules.length > 0
            ? 'linear-gradient(90deg, #3b82f6, #6366f1)'
            : 'rgba(255,255,255,0.1)',
          color:      activeModules.length > 0 ? '#fff' : '#64748b',
          fontSize: 16, fontWeight: 700, cursor: 'pointer',
          boxShadow:  activeModules.length > 0 ? '0 4px 20px rgba(99,102,241,0.4)' : 'none',
          transition: 'all 0.2s',
        }}
      >
        {activeModules.length > 0
          ? `Ouvrir la carte · ${activeModules.length} module${activeModules.length > 1 ? 's' : ''}`
          : 'Ouvrir la carte sans module'}
      </button>

      <p style={{ marginTop: 16, fontSize: 12, color: '#475569' }}>
        Vous pourrez modifier les modules depuis la carte
      </p>
    </div>
  );
};

export default HomePage;
