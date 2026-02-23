// ─── AnnotationPanel ──────────────────────────────────────────────────────────
// UI panel for AnnotationModule.
// Design rule: NO direct import of AnnotationModule.ts.
// All actions sent via api.events.emit(), all state read from Zustand store.

import React, { useState } from 'react';
import { useAppStore } from '../../../core/StateManager';
import type { ModuleUIProps } from '../../../core/types/Module';
import type { Annotation, AnnotationType, LinePoint } from '../types';

const MODULE_ID = 'annotation';

// ─── Colour palette ────────────────────────────────────────────────────────────
const TOOL_COLORS: Record<AnnotationType | 'line', string> = {
  homme:    '#1e40af',
  vehicule: '#dc2626',
  barrage:  '#ea580c',
  line:     '#16a34a',
};

// ─── Sub-components ────────────────────────────────────────────────────────────

interface ToolButtonProps {
  label: string;
  emoji: string;
  toolKey: AnnotationType | 'line';
  activeTool: AnnotationType | 'line' | null;
  onClick: () => void;
}

const ToolButton: React.FC<ToolButtonProps> = ({ label, emoji, toolKey, activeTool, onClick }) => {
  const active = activeTool === toolKey;
  const color  = TOOL_COLORS[toolKey];

  return (
    <button
      onClick={onClick}
      style={{
        padding: '14px',
        backgroundColor: active ? color : 'white',
        color:           active ? 'white' : '#1e293b',
        border:          `2px solid ${active ? color : '#cbd5e1'}`,
        borderRadius:    '10px',
        cursor:          'pointer',
        fontWeight:      600,
        fontSize:        '14px',
        display:         'flex',
        alignItems:      'center',
        gap:             '10px',
        transition:      'all 0.2s',
        boxShadow:       active ? `0 4px 12px ${color}4d` : 'none',
        width:           '100%',
      }}
    >
      <span style={{ fontSize: '22px' }}>{emoji}</span>
      <span>{label}</span>
    </button>
  );
};

// ─── Main panel ────────────────────────────────────────────────────────────────

const AnnotationPanel: React.FC<ModuleUIProps> = ({ api }) => {
  const raw        = useAppStore(s => s.moduleStates[MODULE_ID] ?? {});
  const annotations = (raw.annotations as Annotation[] | undefined) ?? [];
  const activeTool  = (raw.activeTool  as AnnotationType | 'line' | null | undefined) ?? null;
  const linePoints  = (raw.linePoints  as LinePoint[] | undefined) ?? [];

  const [lineCount,   setLineCount]   = useState<number>(80);
  const [lineOffset,  setLineOffset]  = useState<number>(5);
  const [exportTitle, setExportTitle] = useState<string>('');
  const [showExport,  setShowExport]  = useState<boolean>(false);

  const stats = {
    hommes:    annotations.filter(a => a.type === 'homme').length,
    vehicules: annotations.filter(a => a.type === 'vehicule').length,
    barrages:  annotations.filter(a => a.type === 'barrage').length,
  };

  const setTool = (tool: AnnotationType | 'line' | null): void => {
    api.events.emit('annotation:cmd:set-tool', { tool });
  };

  const handleFinalizeLine = (): void => {
    api.events.emit('annotation:cmd:finalize-line', {
      count:  lineCount,
      offset: lineOffset,
    });
  };

  const handleClear = (): void => {
    if (window.confirm('Voulez-vous vraiment tout effacer ?')) {
      api.events.emit('annotation:cmd:clear');
    }
  };

  const handleExport = (): void => {
    api.events.emit('annotation:cmd:export-png', { title: exportTitle });
    setShowExport(false);
  };

  return (
    <div style={{
      background:    '#f8fafc',
      borderRadius:  '10px',
      padding:       '16px',
      userSelect:    'none',
      fontSize:      '14px',
      fontFamily:    '-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif',
    }}>

      {/* Header */}
      <div style={{ marginBottom: '20px' }}>
        <h2 style={{ margin: '0 0 4px', fontSize: '18px', fontWeight: 700, color: '#1e293b' }}>
          Annotation Tactique
        </h2>
        <p style={{ margin: 0, fontSize: '12px', color: '#64748b' }}>
          Placez des elements sur la carte
        </p>
      </div>

      {/* Tool selection */}
      <div style={{ marginBottom: '20px' }}>
        <h3 style={{
          fontSize: '11px', fontWeight: 700, color: '#475569',
          textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '10px',
        }}>
          Outils
        </h3>
        <div style={{ display: 'grid', gap: '8px' }}>
          <ToolButton
            label="Placer un homme" emoji="👤" toolKey="homme"
            activeTool={activeTool}
            onClick={() => setTool(activeTool === 'homme' ? null : 'homme')}
          />
          <ToolButton
            label="Placer un vehicule" emoji="🚗" toolKey="vehicule"
            activeTool={activeTool}
            onClick={() => setTool(activeTool === 'vehicule' ? null : 'vehicule')}
          />
          <ToolButton
            label="Placer un barrage" emoji="🚧" toolKey="barrage"
            activeTool={activeTool}
            onClick={() => setTool(activeTool === 'barrage' ? null : 'barrage')}
          />
          <ToolButton
            label="Tracer ligne d'hommes" emoji="📏" toolKey="line"
            activeTool={activeTool}
            onClick={() => setTool(activeTool === 'line' ? null : 'line')}
          />
        </div>
      </div>

      {/* Line configuration — always visible */}
      <div style={{
        padding:      '14px',
        background:   '#ecfdf5',
        borderRadius: '10px',
        border:       '2px solid #10b981',
        marginBottom: '20px',
      }}>
        <h4 style={{ margin: '0 0 10px', fontSize: '12px', fontWeight: 700, color: '#047857' }}>
          Configuration de la ligne
        </h4>

        <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#065f46', marginBottom: '4px' }}>
          Nombre total d'hommes: {lineCount}
        </label>
        <input
          type="range"
          min={20} max={500} step={2}
          value={lineCount}
          onChange={e => setLineCount(Number(e.target.value))}
          style={{ width: '100%', marginBottom: '10px', accentColor: '#16a34a' }}
        />

        <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#065f46', marginBottom: '4px' }}>
          Decalage perpendiculaire: {lineOffset} m
        </label>
        <input
          type="range"
          min={1} max={50} step={1}
          value={lineOffset}
          onChange={e => setLineOffset(Number(e.target.value))}
          style={{ width: '100%', marginBottom: '10px', accentColor: '#16a34a' }}
        />

        <div style={{
          padding: '8px', background: '#d1fae5', borderRadius: '6px',
          fontSize: '11px', color: '#047857', fontWeight: 600,
        }}>
          {Math.floor(lineCount / 2)} hommes de chaque cote de la ligne
        </div>

        {/* Line drawing controls — shown only when line tool is active */}
        {activeTool === 'line' && (
          <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid #6ee7b7' }}>
            <div style={{ fontSize: '12px', color: '#047857', fontWeight: 600, marginBottom: '8px' }}>
              Points places: {linePoints.length}
              {linePoints.length > 0 && linePoints.length < 2 && ' — ajoutez au moins 2 points'}
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                onClick={handleFinalizeLine}
                disabled={linePoints.length < 2}
                style={{
                  flex: 1, padding: '9px', borderRadius: '6px', border: 'none',
                  background: linePoints.length < 2 ? '#94a3b8' : '#16a34a',
                  color: 'white', fontWeight: 700, fontSize: '12px',
                  cursor: linePoints.length < 2 ? 'not-allowed' : 'pointer',
                }}
              >
                Finaliser
              </button>
              <button
                onClick={() => {
                  api.events.emit('annotation:cmd:set-tool', { tool: null });
                }}
                style={{
                  flex: 1, padding: '9px', borderRadius: '6px', border: 'none',
                  background: '#ef4444', color: 'white', fontWeight: 700,
                  fontSize: '12px', cursor: 'pointer',
                }}
              >
                Annuler
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Statistics */}
      <div style={{
        padding: '14px', background: 'white', borderRadius: '10px',
        border: '2px solid #e2e8f0', marginBottom: '20px',
        boxShadow: '0 2px 8px rgba(0,0,0,0.05)',
      }}>
        <h3 style={{
          fontSize: '11px', fontWeight: 700, color: '#475569',
          textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '10px',
        }}>
          Statistiques
        </h3>
        <div style={{ display: 'grid', gap: '8px' }}>
          <StatRow emoji="👤" label="Hommes"    value={stats.hommes}    color="#1e40af" bg="#eff6ff" />
          <StatRow emoji="🚗" label="Vehicules" value={stats.vehicules} color="#dc2626" bg="#fef2f2" />
          <StatRow emoji="🚧" label="Barrages"  value={stats.barrages}  color="#ea580c" bg="#fff7ed" />
        </div>
        <div style={{
          marginTop: '10px', padding: '10px', background: '#f1f5f9',
          borderRadius: '6px', textAlign: 'center',
        }}>
          <div style={{ fontSize: '10px', color: '#64748b', fontWeight: 600 }}>TOTAL</div>
          <div style={{ fontSize: '22px', fontWeight: 700, color: '#1e293b' }}>
            {annotations.length}
          </div>
        </div>
      </div>

      {/* Actions */}
      <div style={{ display: 'grid', gap: '8px' }}>
        <button
          onClick={() => setShowExport(true)}
          disabled={annotations.length === 0}
          style={{
            padding:       '12px',
            background:    annotations.length === 0 ? '#cbd5e1' : '#8b5cf6',
            color:         'white',
            border:        'none',
            borderRadius:  '10px',
            cursor:        annotations.length === 0 ? 'not-allowed' : 'pointer',
            fontWeight:    700,
            fontSize:      '13px',
            boxShadow:     annotations.length === 0 ? 'none' : '0 4px 12px rgba(139,92,246,0.3)',
            display:       'flex',
            alignItems:    'center',
            justifyContent: 'center',
            gap:           '8px',
          }}
        >
          <span>📸</span>
          <span>Exporter la carte</span>
        </button>

        <button
          onClick={handleClear}
          disabled={annotations.length === 0}
          style={{
            padding:       '12px',
            background:    annotations.length === 0 ? '#f1f5f9' : '#ef4444',
            color:         annotations.length === 0 ? '#94a3b8' : 'white',
            border:        'none',
            borderRadius:  '10px',
            cursor:        annotations.length === 0 ? 'not-allowed' : 'pointer',
            fontWeight:    700,
            fontSize:      '13px',
            display:       'flex',
            alignItems:    'center',
            justifyContent: 'center',
            gap:           '8px',
          }}
        >
          <span>🗑️</span>
          <span>Tout effacer</span>
        </button>
      </div>

      {/* Export dialog */}
      {showExport && (
        <div style={{
          position:        'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background:      'rgba(0,0,0,0.5)',
          display:         'flex', alignItems: 'center', justifyContent: 'center',
          zIndex:          10000, padding: '20px',
        }}>
          <div style={{
            background: 'white', borderRadius: '16px', padding: '24px',
            maxWidth: '480px', width: '100%',
            boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
          }}>
            <div style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              marginBottom: '16px', paddingBottom: '14px', borderBottom: '2px solid #f1f5f9',
            }}>
              <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#1e293b' }}>
                Exporter la carte
              </h2>
              <button
                onClick={() => setShowExport(false)}
                style={{
                  background: 'none', border: 'none', fontSize: '22px',
                  cursor: 'pointer', color: '#64748b', lineHeight: 1,
                }}
              >
                ×
              </button>
            </div>

            <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>
              Titre de la carte (optionnel)
            </label>
            <input
              type="text"
              value={exportTitle}
              onChange={e => setExportTitle(e.target.value)}
              placeholder="Ex: Dispositif de securite zone A"
              style={{
                width: '100%', padding: '10px', border: '2px solid #e2e8f0',
                borderRadius: '8px', fontSize: '14px', marginBottom: '16px',
                boxSizing: 'border-box',
              }}
            />

            <div style={{
              padding: '10px', background: '#eff6ff', borderRadius: '8px',
              marginBottom: '16px', fontSize: '12px', color: '#1e40af',
              border: '1px solid #bfdbfe',
            }}>
              L'export inclura la carte avec tous les elements et une legende detaillee
            </div>

            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                onClick={() => setShowExport(false)}
                style={{
                  flex: 1, padding: '11px', background: '#f1f5f9', color: '#475569',
                  border: '1px solid #cbd5e1', borderRadius: '8px',
                  fontWeight: 600, fontSize: '13px', cursor: 'pointer',
                }}
              >
                Annuler
              </button>
              <button
                onClick={handleExport}
                style={{
                  flex: 1, padding: '11px', background: '#8b5cf6', color: 'white',
                  border: 'none', borderRadius: '8px', fontWeight: 700,
                  fontSize: '13px', cursor: 'pointer',
                  boxShadow: '0 4px 12px rgba(139,92,246,0.3)',
                }}
              >
                Exporter
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ─── Stat row helper ───────────────────────────────────────────────────────────

interface StatRowProps {
  emoji: string;
  label: string;
  value: number;
  color: string;
  bg:    string;
}

const StatRow: React.FC<StatRowProps> = ({ emoji, label, value, color, bg }) => (
  <div style={{
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '8px', background: bg, borderRadius: '6px',
    borderLeft: `3px solid ${color}`,
  }}>
    <span style={{ fontSize: '13px', fontWeight: 600, color }}>
      {emoji} {label}
    </span>
    <span style={{ fontSize: '16px', fontWeight: 700, color }}>{value}</span>
  </div>
);

export default AnnotationPanel;
