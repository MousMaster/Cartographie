// ─── DistancePanel ────────────────────────────────────────────────────────────
// UI panel for the DistanceModule.
//
// Design rule: this component does NOT import DistanceModule.ts.
// All commands are sent through api.events (Event Bus) → zero circular deps.
// All state is read from the Zustand store (React-reactive).

import React from 'react';
import { useAppStore } from '../../core/StateManager';
import type { ModuleUIProps } from '../../core/types/Module';
import type { DistanceModuleState, DistancePoint } from './types';

const MODULE_ID = 'distance';

const DistancePanel: React.FC<ModuleUIProps> = ({ api }) => {
  const raw       = useAppStore(s => s.moduleStates[MODULE_ID] ?? {});
  const status    = (raw.status     as DistanceModuleState['status']) ?? 'idle';
  const distanceKm = raw.distanceKm as number | null;
  const pointA    = raw.pointA      as DistancePoint | null;
  const pointB    = raw.pointB      as DistancePoint | null;

  const isSelecting = status !== 'idle';

  const statusMessage: Record<DistanceModuleState['status'], string> = {
    'idle':      '',
    'waiting-a': 'Cliquez sur la carte pour placer le point A',
    'waiting-b': 'Cliquez pour placer le point B',
  };

  return (
    <div style={{
      background: '#fff', borderRadius: '10px', padding: '16px',
      boxShadow: '0 4px 12px rgba(0,0,0,0.1)', userSelect: 'none',
    }}>
      <h3 style={{ margin: '0 0 12px', fontSize: '14px', fontWeight: 700, color: '#1e293b' }}>
        📐 Calculateur de distance
      </h3>

      {/* Status banner */}
      {status !== 'idle' && (
        <div style={{
          marginBottom: 12, padding: '8px 12px',
          background: '#eff6ff', border: '1px solid #bfdbfe',
          borderRadius: 6, fontSize: 13, color: '#1d4ed8',
        }}>
          {statusMessage[status]}
        </div>
      )}

      {/* Result */}
      {distanceKm !== null && (
        <div style={{
          marginBottom: 12, padding: 12,
          background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8,
        }}>
          <div style={{ fontSize: 11, color: '#166534', marginBottom: 4 }}>Distance calculée</div>
          <div style={{ fontSize: 26, fontWeight: 800, color: '#15803d' }}>
            {distanceKm.toFixed(3)} km
          </div>
          <div style={{ fontSize: 12, color: '#166534', marginTop: 2 }}>
            {(distanceKm * 1000).toFixed(0)} m
          </div>
        </div>
      )}

      {/* Coordinates */}
      {pointA && (
        <div style={{ fontSize: 12, color: '#64748b', marginBottom: 3 }}>
          <strong>A:</strong> {pointA.lat.toFixed(5)}, {pointA.lng.toFixed(5)}
        </div>
      )}
      {pointB && (
        <div style={{ fontSize: 12, color: '#64748b', marginBottom: 12 }}>
          <strong>B:</strong> {pointB.lat.toFixed(5)}, {pointB.lng.toFixed(5)}
        </div>
      )}

      {/* Actions — emit events instead of calling module methods directly */}
      <div style={{ display: 'flex', gap: 8 }}>
        <button
          onClick={() => api.events.emit('distance:cmd:start')}
          disabled={isSelecting}
          style={{
            flex: 1, padding: '8px 0', borderRadius: 6, border: 'none',
            background: isSelecting ? '#94a3b8' : '#3b82f6',
            color: '#fff', fontWeight: 700, fontSize: 13,
            cursor: isSelecting ? 'not-allowed' : 'pointer',
            transition: 'background 0.2s',
          }}
        >
          {isSelecting ? 'Sélection…' : 'Mesurer'}
        </button>

        <button
          onClick={() => api.events.emit('distance:cmd:reset')}
          style={{
            padding: '8px 14px', borderRadius: 6,
            border: '1px solid #e2e8f0', background: '#fff',
            color: '#475569', fontWeight: 600, fontSize: 13, cursor: 'pointer',
          }}
        >
          Reset
        </button>
      </div>
    </div>
  );
};

export default DistancePanel;
