// ─── ModuleRenderer ───────────────────────────────────────────────────────────
// Right-side sidebar with tabs for every active module.
// Replaces floating cards with a proper ergonomic panel.

import React, { useState, useEffect } from 'react';
import { useAppStore } from '../core/StateManager';
import { CoreEngine }  from '../core/CoreEngine';

const SIDEBAR_W = 380;

const MODULE_ICONS: Record<string, string> = {
  'distance':         '📐',
  'vehicle-movement': '🚗',
  'pylone':           '📡',
  'annotation':       '🗂️',
  'route-recording':  '🛣️',
  'itinerary':        '🧭',
};

const ModuleRenderer: React.FC = () => {
  const activeModules = useAppStore(s => s.activeModules);
  const engine = CoreEngine.getInstance();

  const [open,       setOpen]       = useState(true);
  const [activeTab,  setActiveTab]  = useState<string | null>(null);

  // Keep activeTab in sync when modules change
  useEffect(() => {
    if (activeModules.length === 0) {
      setActiveTab(null);
      return;
    }
    // If current tab was removed, fall back to first active module
    if (!activeTab || !activeModules.includes(activeTab)) {
      setActiveTab(activeModules[0]);
    }
  }, [activeModules, activeTab]);

  // Only render modules that have a UI panel
  const renderableIds = activeModules.filter(id => !!engine.getModule(id)?.ui?.panel);

  if (renderableIds.length === 0) return null;

  const currentId = activeTab && renderableIds.includes(activeTab) ? activeTab : renderableIds[0];
  const mod       = engine.getModule(currentId);
  const Panel     = mod?.ui?.panel;
  const api       = engine.buildAPI(currentId);

  return (
    <>
      {/* Toggle button — always visible on the right edge */}
      <button
        onClick={() => setOpen(v => !v)}
        title={open ? 'Masquer les panneaux' : 'Afficher les panneaux'}
        style={{
          position: 'absolute',
          top: '50%',
          right: open ? SIDEBAR_W : 0,
          transform: 'translateY(-50%)',
          zIndex: 1100,
          width: 24,
          height: 56,
          border: 'none',
          borderRadius: '8px 0 0 8px',
          background: '#0f172a',
          color: '#f1f5f9',
          fontSize: 14,
          fontWeight: 700,
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '-2px 0 8px rgba(0,0,0,0.2)',
          transition: 'right 0.25s ease',
          pointerEvents: 'all',
        }}
      >
        {open ? '›' : '‹'}
      </button>

      {/* Sidebar panel */}
      <div style={{
        position:   'absolute',
        top:        0,
        right:      open ? 0 : -SIDEBAR_W,
        width:      SIDEBAR_W,
        height:     '100%',
        zIndex:     1000,
        display:    'flex',
        flexDirection: 'column',
        background: '#fff',
        boxShadow:  '-4px 0 20px rgba(0,0,0,0.15)',
        transition: 'right 0.25s ease',
        pointerEvents: 'all',
      }}>

        {/* Tab bar */}
        <div style={{
          display:         'flex',
          borderBottom:    '2px solid #e2e8f0',
          background:      '#f8fafc',
          overflowX:       'auto',
          flexShrink:      0,
        }}>
          {renderableIds.map(id => {
            const m      = engine.getModule(id);
            const icon   = MODULE_ICONS[id] ?? '🔌';
            const isActive = id === currentId;
            return (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                title={m?.name}
                style={{
                  padding:         '10px 14px',
                  border:          'none',
                  borderBottom:    isActive ? '3px solid #3b82f6' : '3px solid transparent',
                  background:      'transparent',
                  color:           isActive ? '#1e293b' : '#64748b',
                  fontWeight:      isActive ? 700 : 500,
                  fontSize:        12,
                  cursor:          'pointer',
                  whiteSpace:      'nowrap',
                  flexShrink:      0,
                  display:         'flex',
                  alignItems:      'center',
                  gap:             5,
                  transition:      'color 0.15s',
                }}
              >
                <span>{icon}</span>
                <span style={{ maxWidth: 90, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {m?.name ?? id}
                </span>
              </button>
            );
          })}
        </div>

        {/* Panel content */}
        <div style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden' }}>
          {Panel && <Panel api={api} />}
        </div>
      </div>
    </>
  );
};

export default ModuleRenderer;
