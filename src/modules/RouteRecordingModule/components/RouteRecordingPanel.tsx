// ─── RouteRecordingPanel ──────────────────────────────────────────────────────
// UI panel for RouteRecordingModule.
// Reads Zustand state reactively. Sends commands via api.events.emit().

import React, { useRef, useState } from 'react';
import { useAppStore }  from '../../../core/StateManager';
import type { CoreAPI } from '../../../core/types/CoreAPI';
import type { SavedRoute, GpsPosition } from '../types';

interface Props { api: CoreAPI }

const MS = 'route-recording';

function formatDist(km: number): string {
  return km >= 1 ? `${km.toFixed(2)} km` : `${(km * 1000).toFixed(0)} m`;
}
function formatDuration(ms: number): string {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  return h > 0
    ? `${h}h${String(m % 60).padStart(2, '0')}m`
    : `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

// ─── Live chrono ──────────────────────────────────────────────────────────────

const Chrono: React.FC<{ startMs: number }> = ({ startMs }) => {
  const [, forceRender] = useState(0);
  React.useEffect(() => {
    const id = setInterval(() => forceRender(n => n + 1), 1000);
    return () => clearInterval(id);
  }, []);
  return <>{formatDuration(Date.now() - startMs)}</>;
};

// ─── Main Panel ───────────────────────────────────────────────────────────────

const RouteRecordingPanel: React.FC<Props> = ({ api }) => {
  const routes        = useAppStore(s => s.moduleStates[MS]?.['routes']        as SavedRoute[] | undefined) ?? [];
  const activeRouteId = useAppStore(s => s.moduleStates[MS]?.['activeRouteId'] as string | null | undefined) ?? null;
  const isRecording   = useAppStore(s => s.moduleStates[MS]?.['isRecording']   as boolean | undefined) ?? false;
  const positions     = useAppStore(s => s.moduleStates[MS]?.['positions']     as GpsPosition[] | undefined) ?? [];
  const recordingStart= useAppStore(s => s.moduleStates[MS]?.['recordingStart']as number | null | undefined) ?? null;

  const [routeName,  setRouteName]  = useState('');
  const [showStop,   setShowStop]   = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const emit = (event: string, payload?: unknown) => api.events.emit(event, payload);

  const liveDistKm = (() => {
    let km = 0;
    for (let i = 1; i < positions.length; i++) {
      const a = positions[i - 1], b = positions[i];
      const R = 6371;
      const dLat = ((b.lat - a.lat) * Math.PI) / 180;
      const dLng = ((b.lng - a.lng) * Math.PI) / 180;
      const x = Math.sin(dLat / 2) ** 2 +
        Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) *
        Math.sin(dLng / 2) ** 2;
      km += R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
    }
    return km;
  })();

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const geojson = ev.target?.result as string;
      emit('route:cmd:import', { geojson });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleStop = () => {
    emit('route:cmd:stop', { name: routeName });
    setRouteName('');
    setShowStop(false);
  };

  const label = (t: string) => (
    <div style={{ fontSize: 10, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 5 }}>
      {t}
    </div>
  );

  return (
    <div style={{
      background: '#fff', borderRadius: 12, padding: 16,
      boxShadow: '0 4px 14px rgba(0,0,0,0.1)', width: 270,
    }}>
      <h3 style={{ margin: '0 0 14px', fontSize: 14, fontWeight: 800, color: '#1e293b' }}>
        📍 Enregistrement GPS
      </h3>

      {/* Live recording stats */}
      {isRecording && (
        <div style={{
          background: '#fef3c7', border: '1px solid #fbbf24',
          borderRadius: 8, padding: '10px 12px', marginBottom: 12,
          display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8,
        }}>
          <div>
            <div style={{ fontSize: 10, color: '#92400e' }}>Distance</div>
            <div style={{ fontSize: 16, fontWeight: 800, color: '#d97706' }}>
              {formatDist(liveDistKm)}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 10, color: '#92400e' }}>Durée</div>
            <div style={{ fontSize: 16, fontWeight: 800, color: '#d97706' }}>
              {recordingStart ? <Chrono startMs={recordingStart} /> : '—'}
            </div>
          </div>
          <div style={{ gridColumn: '1/-1', fontSize: 11, color: '#92400e' }}>
            {positions.length} points · ● En cours
          </div>
        </div>
      )}

      {/* Controls */}
      {label('Contrôles')}
      {!isRecording ? (
        <button
          onClick={() => emit('route:cmd:start')}
          style={{
            width: '100%', padding: '9px 0', borderRadius: 8, border: 'none',
            background: '#16a34a', color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer',
            marginBottom: 8,
          }}
        >
          ▶ Démarrer l'enregistrement
        </button>
      ) : (
        <div style={{ marginBottom: 8 }}>
          {!showStop ? (
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                onClick={() => setShowStop(true)}
                style={{
                  flex: 1, padding: '9px 0', borderRadius: 8, border: 'none',
                  background: '#dc2626', color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer',
                }}
              >
                ⏹ Arrêter & Sauvegarder
              </button>
              <button
                onClick={() => emit('route:cmd:cancel')}
                style={{
                  padding: '9px 12px', borderRadius: 8,
                  border: '1px solid #e2e8f0', background: '#fff',
                  color: '#ef4444', fontWeight: 700, fontSize: 12, cursor: 'pointer',
                }}
              >
                ✕
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                value={routeName}
                onChange={e => setRouteName(e.target.value)}
                placeholder="Nom de la route…"
                onKeyDown={e => e.key === 'Enter' && handleStop()}
                style={{
                  flex: 1, padding: '8px 10px', borderRadius: 7,
                  border: '1px solid #e2e8f0', fontSize: 13, outline: 'none',
                }}
                autoFocus
              />
              <button onClick={handleStop} style={{
                padding: '8px 12px', borderRadius: 7, border: 'none',
                background: '#3b82f6', color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer',
              }}>✓</button>
            </div>
          )}
        </div>
      )}

      {/* Import */}
      <div style={{ marginBottom: 14 }}>
        <input ref={fileInputRef} type="file" accept=".geojson,.json" onChange={handleImport} style={{ display: 'none' }} />
        <button
          onClick={() => fileInputRef.current?.click()}
          style={{
            width: '100%', padding: '7px 0', borderRadius: 7,
            border: '1px dashed #cbd5e1', background: '#f8fafc',
            color: '#64748b', fontWeight: 600, fontSize: 12, cursor: 'pointer',
          }}
        >
          ↑ Importer GeoJSON
        </button>
      </div>

      {/* Saved routes list */}
      {routes.length > 0 && (
        <>
          {label(`Routes sauvegardées (${routes.length})`)}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 220, overflowY: 'auto' }}>
            {[...routes].reverse().map(route => {
              const isActive = route.id === activeRouteId;
              return (
                <div
                  key={route.id}
                  style={{
                    border: `1.5px solid ${isActive ? '#3b82f6' : '#e2e8f0'}`,
                    borderRadius: 8, padding: '8px 10px',
                    background: isActive ? '#eff6ff' : '#fafafa',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 4 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: '#1e293b', flex: 1, marginRight: 6 }}>
                      {route.name}
                    </div>
                    <button
                      onClick={() => emit('route:cmd:delete', { id: route.id })}
                      style={{
                        width: 20, height: 20, borderRadius: '50%', border: 'none',
                        background: '#fee2e2', color: '#ef4444',
                        fontWeight: 700, fontSize: 11, cursor: 'pointer', flexShrink: 0,
                      }}
                    >×</button>
                  </div>
                  <div style={{ fontSize: 11, color: '#64748b', marginBottom: 6 }}>
                    {formatDist(route.distanceKm)} · {formatDuration(route.durationMs)}
                    {' · '}{new Date(route.createdAt).toLocaleDateString('fr-FR')}
                  </div>
                  <div style={{ display: 'flex', gap: 5 }}>
                    <button
                      onClick={() => emit('route:cmd:select', { id: route.id })}
                      style={{
                        padding: '4px 10px', borderRadius: 6, border: 'none',
                        background: isActive ? '#3b82f6' : '#e2e8f0',
                        color:      isActive ? '#fff'     : '#475569',
                        fontWeight: 600, fontSize: 11, cursor: 'pointer',
                      }}
                    >
                      {isActive ? '✓ Affiché' : '👁 Voir'}
                    </button>
                    <button
                      onClick={() => emit('route:cmd:export', { id: route.id })}
                      style={{
                        padding: '4px 10px', borderRadius: 6,
                        border: '1px solid #e2e8f0', background: '#fff',
                        color: '#475569', fontWeight: 600, fontSize: 11, cursor: 'pointer',
                      }}
                    >
                      ↓ GeoJSON
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};

export default RouteRecordingPanel;
