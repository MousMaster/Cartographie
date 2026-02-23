// ─── ItineraryPanel ───────────────────────────────────────────────────────────
import React, { useRef } from 'react';
import { useAppStore }   from '../../../core/StateManager';
import type { CoreAPI }  from '../../../core/types/CoreAPI';
import type { RouteInfo, NavState, UpcomingTurn } from '../types';
import { turnTypeArrow, turnTypeLabel } from '../services/turnDetector';

interface Props { api: CoreAPI }

const MS = 'itinerary';

function bearingToCardinal(deg: number): string {
  const dirs = ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSO','SO','OSO','O','ONO','NO','NNO'];
  return dirs[Math.round(deg / 22.5) % 16] ?? 'N';
}
function formatDist(m: number): string {
  return m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`;
}

// ─── Compass ──────────────────────────────────────────────────────────────────

const Compass: React.FC<{ bearing: number }> = ({ bearing }) => (
  <div style={{ position: 'relative', width: 64, height: 64, flexShrink: 0 }}>
    <svg viewBox="0 0 64 64" style={{ width: 64, height: 64 }}>
      <circle cx="32" cy="32" r="30" fill="#1e293b" stroke="#334155" strokeWidth="2" />
      {(['N','E','S','O'] as const).map((d, i) => (
        <text key={d} x="32" y="32" textAnchor="middle" dominantBaseline="central"
          fill={d === 'N' ? '#ef4444' : '#94a3b8'} fontSize="10" fontWeight="700"
          transform={`rotate(${i * 90} 32 32) translate(0 -20)`}>{d}</text>
      ))}
      <g transform={`rotate(${bearing} 32 32)`}>
        <polygon points="32,8 29,32 32,36 35,32" fill="#ef4444" />
        <polygon points="32,56 29,32 32,36 35,32" fill="#64748b" />
      </g>
    </svg>
  </div>
);

// ─── Turn display ─────────────────────────────────────────────────────────────

const TurnDisplay: React.FC<{ upcoming: UpcomingTurn | null }> = ({ upcoming }) => {
  if (!upcoming) return null;
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 10,
      background: '#1e293b', borderRadius: 8, padding: '10px 14px', marginTop: 8,
    }}>
      <span style={{ fontSize: 28 }}>{turnTypeArrow(upcoming.type)}</span>
      <div>
        <div style={{ fontSize: 13, fontWeight: 700, color: '#f1f5f9' }}>
          {turnTypeLabel(upcoming.type)}
        </div>
        <div style={{ fontSize: 12, color: '#94a3b8' }}>dans {formatDist(upcoming.distanceAhead)}</div>
      </div>
    </div>
  );
};

// ─── Main Panel ───────────────────────────────────────────────────────────────

const ItineraryPanel: React.FC<Props> = ({ api }) => {
  const ms = useAppStore(s => s.moduleStates[MS] ?? {});

  const routes         = (ms['routes']          as RouteInfo[]      | undefined) ?? [];
  const selectedId     = (ms['selectedRouteId'] as string | null    | undefined) ?? null;
  const isNavigating   = (ms['isNavigating']    as boolean          | undefined) ?? false;
  const isReversed     = (ms['isReversed']      as boolean          | undefined) ?? false;
  const deviation      = (ms['deviationThreshold'] as number        | undefined) ?? 50;
  const navState       = (ms['navState']        as NavState | null  | undefined) ?? null;
  const upcomingTurn   = (ms['upcomingTurn']    as UpcomingTurn | null | undefined) ?? null;
  const audioEnabled   = (ms['audioEnabled']    as boolean          | undefined) ?? true;
  const audioSupported = (ms['audioSupported']  as boolean          | undefined) ?? false;
  const loading        = (ms['loading']         as boolean          | undefined) ?? false;
  const source         = (ms['source']          as string | null    | undefined) ?? null;

  const stopNameRef = useRef<HTMLInputElement>(null);

  const emit = (event: string, payload?: unknown) => api.events.emit(event, payload);

  return (
    <div style={{
      background: '#0f172a', borderRadius: 12, padding: 16,
      boxShadow: '0 4px 20px rgba(0,0,0,0.4)', color: '#f1f5f9', width: 280,
    }}>
      <h3 style={{ margin: '0 0 14px', fontSize: 14, fontWeight: 800 }}>🧭 Navigation GPS</h3>

      {/* Routes list */}
      <div style={{ marginBottom: 12 }}>
        <div style={{ fontSize: 10, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>
          Itinéraires {source && <span style={{ color: '#475569' }}>· {source === 'api' ? '🌐 API' : '💾 Local'}</span>}
        </div>
        <button onClick={() => emit('itinerary:cmd:load-routes')} style={{
          padding: '5px 10px', borderRadius: 6, border: 'none', marginBottom: 6,
          background: '#1e293b', color: '#94a3b8', fontSize: 11, fontWeight: 600, cursor: 'pointer',
        }}>↻ Actualiser</button>

        {loading && <div style={{ fontSize: 12, color: '#475569' }}>Chargement…</div>}

        <div style={{ maxHeight: 160, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
          {routes.length === 0 && !loading && (
            <div style={{ fontSize: 12, color: '#475569' }}>Aucun itinéraire</div>
          )}
          {routes.map(r => (
            <button key={r.id} onClick={() => emit('itinerary:cmd:select', { id: r.id })} style={{
              padding: '8px 10px', borderRadius: 7, border: '1px solid',
              borderColor:  r.id === selectedId ? '#6366f1' : '#1e293b',
              background:   r.id === selectedId ? '#312e81' : '#1e293b',
              color:        r.id === selectedId ? '#e0e7ff' : '#94a3b8',
              textAlign: 'left', fontSize: 12, fontWeight: 600, cursor: 'pointer',
            }}>
              {r.id === selectedId ? '▶ ' : ''}{r.name}
            </button>
          ))}
        </div>
      </div>

      {/* Options */}
      {selectedId && (
        <div style={{ marginBottom: 12 }}>
          <button onClick={() => emit('itinerary:cmd:reverse')} style={{
            padding: '6px 12px', borderRadius: 7,
            border: `1px solid ${isReversed ? '#a855f7' : '#334155'}`,
            background: isReversed ? '#581c87' : '#1e293b',
            color: isReversed ? '#e9d5ff' : '#94a3b8',
            fontSize: 12, fontWeight: 600, cursor: 'pointer',
          }}>⇄ Sens inverse</button>
        </div>
      )}

      {/* Deviation */}
      {selectedId && (
        <div style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 11, color: '#64748b', marginBottom: 4 }}>Seuil déviation: {deviation} m</div>
          <input type="range" min={10} max={200} step={5} value={deviation}
            onChange={e => emit('itinerary:cmd:set-deviation', { threshold: Number(e.target.value) })}
            style={{ width: '100%', accentColor: '#6366f1' }}
          />
        </div>
      )}

      {/* Navigation controls */}
      {selectedId && (
        <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
          {!isNavigating
            ? <button onClick={() => emit('itinerary:cmd:start')} style={{
                padding: '8px 16px', borderRadius: 7, border: 'none',
                background: '#16a34a', color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer',
              }}>▶ Démarrer</button>
            : <button onClick={() => emit('itinerary:cmd:stop')} style={{
                padding: '8px 16px', borderRadius: 7, border: 'none',
                background: '#dc2626', color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer',
              }}>⏹ Arrêter</button>
          }
          {audioSupported && (
            <button onClick={() => emit('itinerary:cmd:toggle-audio')} style={{
              padding: '8px 12px', borderRadius: 7, border: 'none',
              background: audioEnabled ? '#0369a1' : '#334155',
              color: '#fff', fontWeight: 600, fontSize: 12, cursor: 'pointer',
            }}>{audioEnabled ? '🔊' : '🔇'}</button>
          )}
        </div>
      )}

      {/* Navigation stats */}
      {isNavigating && navState && (
        <>
          {navState.isDeviated && (
            <div style={{
              background: '#7f1d1d', border: '1px solid #ef4444', borderRadius: 8,
              padding: '8px 12px', marginBottom: 8, fontSize: 12, color: '#fca5a5',
            }}>
              ⚠️ Déviation : {formatDist(navState.distanceToRouteM)} hors route
            </div>
          )}

          <div style={{
            background: '#1e293b', borderRadius: 8, padding: 10,
            display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 8,
          }}>
            <div>
              <div style={{ fontSize: 10, color: '#64748b', marginBottom: 2 }}>Restant</div>
              <div style={{ fontSize: 16, fontWeight: 800, color: '#22c55e' }}>
                {formatDist(navState.remainingDistanceM)}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 10, color: '#64748b', marginBottom: 2 }}>Progression</div>
              <div style={{ fontSize: 16, fontWeight: 800, color: '#6366f1' }}>
                {navState.progressPercent.toFixed(0)} %
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
            <Compass bearing={navState.bearing} />
            <div>
              <div style={{ fontSize: 11, color: '#64748b' }}>Cap</div>
              <div style={{ fontSize: 18, fontWeight: 800 }}>
                {Math.round(navState.bearing)}° {bearingToCardinal(navState.bearing)}
              </div>
            </div>
          </div>

          <TurnDisplay upcoming={upcomingTurn} />

          {navState.arrived && (
            <div style={{
              marginTop: 8, background: '#14532d', border: '1px solid #22c55e',
              borderRadius: 8, padding: '10px 14px',
              fontSize: 13, fontWeight: 700, color: '#4ade80', textAlign: 'center',
            }}>✓ Vous êtes arrivé !</div>
          )}
        </>
      )}

      <input ref={stopNameRef} style={{ display: 'none' }} />
    </div>
  );
};

export default ItineraryPanel;
