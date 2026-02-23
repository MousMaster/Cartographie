// ─── PylonePanel ──────────────────────────────────────────────────────────────
// UI panel for PyloneModule.
//
// Design rules:
//   • Does NOT import PyloneModule.ts (zero circular deps).
//   • All commands are sent via api.events.emit('pylone:cmd:*').
//   • All state is read reactively from Zustand (useAppStore).

import React, { useRef, useState } from 'react';
import { useAppStore } from '../../../core/StateManager';
import type { ModuleUIProps } from '../../../core/types/Module';
import type {
  Pylone,
  HQSettings,
  PyloneSettings,
  PlacementMode,
  PyloneSaveData,
  CategorySettings,
} from '../types';

const MODULE_ID = 'pylone';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const CATEGORY_KEYS: Array<'pieton' | 'leger' | 'lourd'> = ['pieton', 'leger', 'lourd'];

const CATEGORY_LABELS: Record<string, string> = {
  pieton: 'Piéton',
  leger:  'Léger',
  lourd:  'Lourd',
};

const CATEGORY_COLORS: Record<string, string> = {
  pieton: '#10b981',
  leger:  '#3b82f6',
  lourd:  '#f97316',
};

function haversineMetres(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R  = 6_371_000;
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lng2 - lng1) * Math.PI) / 180;
  const a  =
    Math.sin(Δφ / 2) ** 2 +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatDist(m: number): string {
  return m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`;
}

// ─── Sub-components ───────────────────────────────────────────────────────────

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}

const ToggleSwitch: React.FC<ToggleSwitchProps> = ({ checked, onChange, label }) => (
  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
    <span style={{ fontSize: 13, fontWeight: 600, color: '#1e293b' }}>{label}</span>
    <div
      onClick={() => onChange(!checked)}
      style={{
        width: 48, height: 26,
        backgroundColor: checked ? '#10b981' : '#cbd5e1',
        borderRadius: 13, cursor: 'pointer', position: 'relative',
        transition: 'background-color 0.2s',
      }}
    >
      <div style={{
        width: 22, height: 22, backgroundColor: 'white', borderRadius: '50%',
        position: 'absolute', top: 2,
        left: checked ? 24 : 2,
        transition: 'left 0.2s',
        boxShadow: '0 1px 3px rgba(0,0,0,0.3)',
      }} />
    </div>
  </div>
);

interface RadiusSectionProps {
  label:    string;
  rs:       { radius: number; color: string; description: string };
  onChange: (patch: Partial<{ radius: number; color: string; description: string }>) => void;
  bg:       string;
  border:   string;
  textColor: string;
}

const RadiusSection: React.FC<RadiusSectionProps> = ({ label, rs, onChange, bg, border, textColor }) => (
  <div style={{ marginBottom: 16, padding: 12, backgroundColor: bg, borderRadius: 8, border: `2px solid ${border}` }}>
    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: textColor, marginBottom: 6 }}>
      {label} (mètres):
    </label>
    <input
      type="number"
      value={rs.radius}
      min={10}
      onChange={e => onChange({ radius: Math.max(10, parseInt(e.target.value) || 10) })}
      style={{ width: '100%', padding: 8, borderRadius: 6, border: `2px solid ${border}`, fontSize: 13, marginBottom: 8, boxSizing: 'border-box' }}
    />
    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: textColor, marginBottom: 6 }}>
      Description:
    </label>
    <input
      type="text"
      value={rs.description}
      onChange={e => onChange({ description: e.target.value })}
      placeholder="Ex: Zone rapprochée"
      style={{ width: '100%', padding: 8, borderRadius: 6, border: `2px solid ${border}`, fontSize: 13, marginBottom: 8, boxSizing: 'border-box' }}
    />
    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: textColor, marginBottom: 6 }}>
      Couleur:
    </label>
    <input
      type="color"
      value={rs.color}
      onChange={e => onChange({ color: e.target.value })}
      style={{ width: '100%', height: 35, borderRadius: 6, border: `2px solid ${border}`, cursor: 'pointer' }}
    />
  </div>
);

// ─── Main Panel ───────────────────────────────────────────────────────────────

const PylonePanel: React.FC<ModuleUIProps> = ({ api }) => {
  const raw          = useAppStore(s => s.moduleStates[MODULE_ID] ?? {});
  const pylones      = (raw.pylones      as Pylone[]        | undefined) ?? [];
  const hq           = (raw.hq           as HQSettings | null | undefined) ?? null;
  const settings     = (raw.settings     as PyloneSettings  | undefined) ?? null;
  const placementMode = (raw.placementMode as PlacementMode  | undefined) ?? 'none';

  // Local form state
  const [inputLat, setInputLat]   = useState('');
  const [inputLng, setInputLng]   = useState('');
  const [hqLat, setHqLat]         = useState('');
  const [hqLng, setHqLng]         = useState('');
  const [hqName, setHqName]       = useState('Commandement');
  const [showHQForm, setShowHQForm] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ── Guard — wait for settings to be populated ──────────────────────────────
  if (!settings) {
    return (
      <div style={{ padding: 16, color: '#64748b', fontSize: 13 }}>
        Initialisation du module...
      </div>
    );
  }

  const activeCategory = settings.activeCategory;
  const cat            = settings.categories[activeCategory] as CategorySettings;

  // ── Helpers to emit update-settings ────────────────────────────────────────

  const emitSettings = (patch: Partial<PyloneSettings>) => {
    api.events.emit('pylone:cmd:update-settings', { settings: patch });
  };

  const emitCategoryPatch = (
    catKey: 'pieton' | 'leger' | 'lourd',
    radiusKey: 'radius1' | 'radius2' | 'radius3',
    patch: Partial<{ radius: number; color: string; description: string }>,
  ) => {
    const existing   = settings.categories[catKey][radiusKey];
    const updated    = { ...existing, ...patch };
    emitSettings({
      categories: {
        ...settings.categories,
        [catKey]: { ...settings.categories[catKey], [radiusKey]: updated },
      },
    });
  };

  // ── Add pylone by coordinates ──────────────────────────────────────────────

  const handleAddByCoords = () => {
    const lat = parseFloat(inputLat.replace(',', '.'));
    const lng = parseFloat(inputLng.replace(',', '.'));
    if (isNaN(lat) || isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      alert('Coordonnées invalides. Latitude: -90 à 90, Longitude: -180 à 180');
      return;
    }
    api.events.emit('pylone:cmd:add', { lat, lng });
    setInputLat('');
    setInputLng('');
  };

  // ── Place HQ by coordinates ────────────────────────────────────────────────

  const handlePlaceHQ = () => {
    const lat = parseFloat(hqLat.replace(',', '.'));
    const lng = parseFloat(hqLng.replace(',', '.'));
    if (isNaN(lat) || isNaN(lng)) {
      alert('Coordonnées invalides');
      return;
    }
    api.events.emit('pylone:cmd:set-hq', { lat, lng, name: hqName.trim() || 'Commandement' });
    setHqLat('');
    setHqLng('');
    setShowHQForm(false);
  };

  // ── Rename inline ──────────────────────────────────────────────────────────

  const handleRenameConfirm = (id: string) => {
    if (renameValue.trim()) {
      api.events.emit('pylone:cmd:rename', { id, name: renameValue.trim() });
    }
    setRenamingId(null);
    setRenameValue('');
  };

  // ── Load JSON ──────────────────────────────────────────────────────────────

  const handleFileLoad = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const data = JSON.parse(ev.target?.result as string) as PyloneSaveData;
        if (!Array.isArray(data.pylones)) {
          alert('Fichier JSON invalide');
          return;
        }
        api.events.emit('pylone:cmd:load', { data });
      } catch {
        alert('Erreur lors de la lecture du fichier');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // ── Styles helpers ─────────────────────────────────────────────────────────

  const btnBase: React.CSSProperties = {
    padding: '10px 0', borderRadius: 8, border: 'none',
    cursor: 'pointer', fontWeight: 700, fontSize: 13,
    width: '100%', marginBottom: 8,
  };

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <div style={{
      backgroundColor: '#f8fafc',
      border: '1px solid #e2e8f0',
      padding: 20, userSelect: 'none',
    }}>

      {/* ── Header ── */}
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ margin: '0 0 4px', fontSize: 20, fontWeight: 700, color: '#1e293b' }}>
          Pylônes & Couverture
        </h1>
        <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>
          Gérez vos pylônes et zones de couverture
        </p>
      </div>

      {/* ── Section: Institution / Direction ── */}
      <div style={{ marginBottom: 20, padding: 16, backgroundColor: 'white', borderRadius: 10, border: '2px solid #e2e8f0' }}>
        <h3 style={{ margin: '0 0 12px', fontSize: 13, fontWeight: 700, color: '#475569' }}>
          Informations
        </h3>
        <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#64748b', marginBottom: 4 }}>
          Institution:
        </label>
        <input
          type="text"
          value={settings.institution}
          onChange={e => emitSettings({ institution: e.target.value })}
          placeholder="Ex: SIGIM Mauritanie"
          style={{ width: '100%', padding: 8, borderRadius: 6, border: '2px solid #cbd5e1', fontSize: 13, marginBottom: 10, boxSizing: 'border-box' }}
        />
        <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#64748b', marginBottom: 4 }}>
          Direction:
        </label>
        <input
          type="text"
          value={settings.direction}
          onChange={e => emitSettings({ direction: e.target.value })}
          placeholder="Ex: Direction Générale"
          style={{ width: '100%', padding: 8, borderRadius: 6, border: '2px solid #cbd5e1', fontSize: 13, marginBottom: 10, boxSizing: 'border-box' }}
        />
        <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#64748b', marginBottom: 4 }}>
          Préfixe pylône:
        </label>
        <input
          type="text"
          value={settings.pylonePrefix}
          onChange={e => emitSettings({ pylonePrefix: e.target.value })}
          placeholder="Ex: Pylône"
          style={{ width: '100%', padding: 8, borderRadius: 6, border: '2px solid #cbd5e1', fontSize: 13, boxSizing: 'border-box' }}
        />
      </div>

      {/* ── Section: Mode de placement ── */}
      <div style={{ marginBottom: 20, padding: 16, backgroundColor: 'white', borderRadius: 10, border: '2px solid #e2e8f0' }}>
        <h3 style={{ margin: '0 0 12px', fontSize: 13, fontWeight: 700, color: '#475569' }}>
          Mode de placement
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginBottom: 10 }}>
          {(['none', 'pylone', 'hq'] as PlacementMode[]).map(mode => {
            const labels: Record<PlacementMode, string> = {
              none:   'Aucun',
              pylone: 'Pylône',
              hq:     'HQ',
            };
            const colors: Record<PlacementMode, string> = {
              none:   '#64748b',
              pylone: '#3b82f6',
              hq:     '#dc2626',
            };
            const isActive = placementMode === mode;
            return (
              <button
                key={mode}
                onClick={() => api.events.emit('pylone:cmd:set-placement-mode', { mode })}
                style={{
                  padding: '10px 4px', borderRadius: 8, cursor: 'pointer',
                  fontWeight: 600, fontSize: 12,
                  backgroundColor: isActive ? colors[mode] : 'white',
                  color:           isActive ? 'white' : '#475569',
                  border:          `2px solid ${isActive ? colors[mode] : '#cbd5e1'}`,
                }}
              >
                {labels[mode]}
              </button>
            );
          })}
        </div>
        {placementMode !== 'none' && (
          <div style={{ padding: '8px 12px', backgroundColor: '#eff6ff', borderRadius: 6, fontSize: 12, color: '#1d4ed8' }}>
            {placementMode === 'pylone'
              ? 'Cliquez sur la carte pour placer un pylône'
              : 'Cliquez sur la carte pour placer le Commandement'}
          </div>
        )}
      </div>

      {/* ── Section: Ajouter par coordonnées ── */}
      <div style={{ marginBottom: 20, padding: 16, backgroundColor: '#eff6ff', borderRadius: 10, border: '2px solid #bfdbfe' }}>
        <h3 style={{ margin: '0 0 10px', fontSize: 13, fontWeight: 700, color: '#1e40af' }}>
          Ajouter un pylône (coordonnées)
        </h3>
        <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#1e40af', marginBottom: 4 }}>Latitude:</label>
        <input
          type="text"
          value={inputLat}
          onChange={e => setInputLat(e.target.value)}
          placeholder="Ex: 18.0835"
          style={{ width: '100%', padding: 8, borderRadius: 6, border: '2px solid #93c5fd', fontSize: 13, marginBottom: 8, boxSizing: 'border-box' }}
        />
        <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#1e40af', marginBottom: 4 }}>Longitude:</label>
        <input
          type="text"
          value={inputLng}
          onChange={e => setInputLng(e.target.value)}
          placeholder="Ex: -15.9682"
          style={{ width: '100%', padding: 8, borderRadius: 6, border: '2px solid #93c5fd', fontSize: 13, marginBottom: 10, boxSizing: 'border-box' }}
          onKeyDown={e => { if (e.key === 'Enter') handleAddByCoords(); }}
        />
        <button
          onClick={handleAddByCoords}
          style={{ ...btnBase, backgroundColor: '#3b82f6', color: 'white', marginBottom: 0 }}
        >
          + Ajouter le pylône
        </button>
      </div>

      {/* ── Section: Couleur du pylône ── */}
      <div style={{ marginBottom: 20, padding: 16, backgroundColor: 'white', borderRadius: 10, border: '2px solid #e2e8f0' }}>
        <h3 style={{ margin: '0 0 10px', fontSize: 13, fontWeight: 700, color: '#475569' }}>
          Couleur du pylône
        </h3>
        {['#ef4444', '#f97316', '#eab308', '#10b981', '#3b82f6', '#6366f1', '#8b5cf6', '#ec4899'].map(c => (
          <button
            key={c}
            onClick={() => emitSettings({ selectedColor: c })}
            style={{
              display: 'inline-block', width: 36, height: 36,
              backgroundColor: c, borderRadius: 6, margin: '0 4px 4px 0',
              border: settings.selectedColor === c ? '3px solid #1e293b' : '2px solid white',
              cursor: 'pointer',
            }}
          />
        ))}
        <input
          type="color"
          value={settings.selectedColor}
          onChange={e => emitSettings({ selectedColor: e.target.value })}
          style={{ display: 'block', width: '100%', height: 38, marginTop: 8, borderRadius: 6, border: '2px solid #cbd5e1', cursor: 'pointer' }}
        />
      </div>

      {/* ── Section: Options d'affichage ── */}
      <div style={{ marginBottom: 20, padding: 16, backgroundColor: 'white', borderRadius: 10, border: '2px solid #e2e8f0' }}>
        <h3 style={{ margin: '0 0 12px', fontSize: 13, fontWeight: 700, color: '#475569' }}>
          Affichage
        </h3>
        <ToggleSwitch
          checked={settings.showCircles}
          onChange={v => emitSettings({ showCircles: v })}
          label="Afficher les rayons de couverture"
        />
        <p style={{ margin: 0, fontSize: 11, color: '#64748b' }}>
          {settings.showCircles
            ? 'Les cercles de couverture sont visibles sur la carte'
            : 'Les cercles de couverture sont masqués'}
        </p>
      </div>

      {/* ── Section: Catégories ── */}
      <div style={{ marginBottom: 20, padding: 16, backgroundColor: 'white', borderRadius: 10, border: '2px solid #e2e8f0' }}>
        <h3 style={{ margin: '0 0 12px', fontSize: 13, fontWeight: 700, color: '#475569' }}>
          Catégorie
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 12 }}>
          {CATEGORY_KEYS.map(key => {
            const isActive = activeCategory === key;
            const c        = CATEGORY_COLORS[key];
            return (
              <button
                key={key}
                onClick={() => emitSettings({ activeCategory: key })}
                style={{
                  padding: '10px 4px', borderRadius: 8, cursor: 'pointer',
                  fontWeight: 600, fontSize: 12,
                  backgroundColor: isActive ? c : 'white',
                  color:           isActive ? 'white' : '#1e293b',
                  border:          `2px solid ${isActive ? c : '#cbd5e1'}`,
                }}
              >
                {CATEGORY_LABELS[key]}
              </button>
            );
          })}
        </div>

        {/* Radius sub-sections for active category */}
        <RadiusSection
          label="Rayon 1"
          rs={cat.radius1}
          onChange={patch => emitCategoryPatch(activeCategory, 'radius1', patch)}
          bg="#fef2f2" border="#fecaca" textColor="#991b1b"
        />
        <RadiusSection
          label="Rayon 2"
          rs={cat.radius2}
          onChange={patch => emitCategoryPatch(activeCategory, 'radius2', patch)}
          bg="#fff7ed" border="#fed7aa" textColor="#9a3412"
        />
        <RadiusSection
          label="Rayon 3"
          rs={cat.radius3}
          onChange={patch => emitCategoryPatch(activeCategory, 'radius3', patch)}
          bg="#fefce8" border="#fde047" textColor="#854d0e"
        />
      </div>

      {/* ── Section: Commandement (HQ) ── */}
      <div style={{ marginBottom: 20, padding: 16, backgroundColor: '#fef2f2', borderRadius: 10, border: '2px solid #fecaca' }}>
        <h3 style={{ margin: '0 0 12px', fontSize: 13, fontWeight: 700, color: '#991b1b' }}>
          Commandement (HQ)
        </h3>

        {hq ? (
          <div>
            <div style={{ fontSize: 12, color: '#991b1b', marginBottom: 10, padding: 10, backgroundColor: 'white', borderRadius: 6 }}>
              <strong>Position:</strong><br />
              {hq.lat.toFixed(6)}, {hq.lng.toFixed(6)}<br />
              <strong>Nom:</strong> {hq.name}
            </div>

            {pylones.length > 0 && (
              <div style={{ fontSize: 11, color: '#991b1b', marginBottom: 12 }}>
                <strong>Distances vers pylônes:</strong>
                <div style={{ maxHeight: 140, overflowY: 'auto', marginTop: 6 }}>
                  {pylones.map(p => {
                    const dist = haversineMetres(hq.lat, hq.lng, p.lat, p.lng);
                    return (
                      <div key={p.id} style={{ padding: '5px 8px', backgroundColor: 'white', marginBottom: 3, borderRadius: 4 }}>
                        {p.name}: <strong>{formatDist(dist)}</strong>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <button
              onClick={() => {
                const newName = window.prompt('Nouveau nom du Commandement:', hq.name);
                if (newName?.trim()) {
                  api.events.emit('pylone:cmd:set-hq', { lat: hq.lat, lng: hq.lng, name: newName.trim() });
                }
              }}
              style={{ ...btnBase, backgroundColor: '#7c2d12', color: 'white', marginBottom: 8 }}
            >
              Renommer
            </button>
            <button
              onClick={() => api.events.emit('pylone:cmd:remove-hq')}
              style={{ ...btnBase, backgroundColor: '#ef4444', color: 'white', marginBottom: 0 }}
            >
              Supprimer le Commandement
            </button>
          </div>
        ) : (
          <div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 10 }}>
              <button
                onClick={() => api.events.emit('pylone:cmd:set-placement-mode', { mode: 'hq' })}
                style={{
                  padding: '10px 0', backgroundColor: '#dc2626', color: 'white',
                  border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 600, fontSize: 12,
                }}
              >
                Clic carte
              </button>
              <button
                onClick={() => setShowHQForm(v => !v)}
                style={{
                  padding: '10px 0', backgroundColor: '#7c2d12', color: 'white',
                  border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 600, fontSize: 12,
                }}
              >
                Coordonnées
              </button>
            </div>

            {showHQForm && (
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#991b1b', marginBottom: 4 }}>Nom HQ:</label>
                <input
                  type="text"
                  value={hqName}
                  onChange={e => setHqName(e.target.value)}
                  placeholder="Commandement"
                  style={{ width: '100%', padding: 8, borderRadius: 6, border: '2px solid #fca5a5', fontSize: 12, marginBottom: 8, boxSizing: 'border-box' }}
                />
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#991b1b', marginBottom: 4 }}>Latitude:</label>
                <input
                  type="text"
                  value={hqLat}
                  onChange={e => setHqLat(e.target.value)}
                  placeholder="Latitude"
                  style={{ width: '100%', padding: 8, borderRadius: 6, border: '2px solid #fca5a5', fontSize: 12, marginBottom: 8, boxSizing: 'border-box' }}
                />
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#991b1b', marginBottom: 4 }}>Longitude:</label>
                <input
                  type="text"
                  value={hqLng}
                  onChange={e => setHqLng(e.target.value)}
                  placeholder="Longitude"
                  style={{ width: '100%', padding: 8, borderRadius: 6, border: '2px solid #fca5a5', fontSize: 12, marginBottom: 8, boxSizing: 'border-box' }}
                />
                <button
                  onClick={handlePlaceHQ}
                  style={{ ...btnBase, backgroundColor: '#dc2626', color: 'white', marginBottom: 0 }}
                >
                  Placer le Commandement
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Section: Liste pylônes ── */}
      {pylones.length > 0 && (
        <div style={{ marginBottom: 20, padding: 16, backgroundColor: 'white', borderRadius: 10, border: '2px solid #e2e8f0' }}>
          <h3 style={{ margin: '0 0 12px', fontSize: 13, fontWeight: 700, color: '#475569' }}>
            Pylônes ({pylones.length})
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 280, overflowY: 'auto' }}>
            {pylones.map(p => (
              <div
                key={p.id}
                style={{
                  padding: '8px 10px', backgroundColor: '#f8fafc',
                  borderRadius: 6, border: '1px solid #e2e8f0',
                }}
              >
                {renamingId === p.id ? (
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      type="text"
                      autoFocus
                      value={renameValue}
                      onChange={e => setRenameValue(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter')  handleRenameConfirm(p.id);
                        if (e.key === 'Escape') { setRenamingId(null); setRenameValue(''); }
                      }}
                      style={{ flex: 1, padding: '4px 8px', borderRadius: 4, border: '1px solid #93c5fd', fontSize: 12 }}
                    />
                    <button
                      onClick={() => handleRenameConfirm(p.id)}
                      style={{ padding: '4px 8px', backgroundColor: '#3b82f6', color: 'white', border: 'none', borderRadius: 4, cursor: 'pointer', fontSize: 11, fontWeight: 600 }}
                    >
                      OK
                    </button>
                    <button
                      onClick={() => { setRenamingId(null); setRenameValue(''); }}
                      style={{ padding: '4px 8px', backgroundColor: '#64748b', color: 'white', border: 'none', borderRadius: 4, cursor: 'pointer', fontSize: 11 }}
                    >
                      X
                    </button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{ width: 12, height: 12, borderRadius: '50%', backgroundColor: p.color, flexShrink: 0 }} />
                    <span style={{ fontSize: 12, fontWeight: 600, color: '#1e293b', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {p.name}
                    </span>
                    <button
                      title="Renommer"
                      onClick={() => { setRenamingId(p.id); setRenameValue(p.name); }}
                      style={{ padding: '3px 7px', backgroundColor: '#e2e8f0', color: '#475569', border: 'none', borderRadius: 4, cursor: 'pointer', fontSize: 10, fontWeight: 600 }}
                    >
                      Renommer
                    </button>
                    <button
                      title="Supprimer"
                      onClick={() => api.events.emit('pylone:cmd:remove', { id: p.id })}
                      style={{ padding: '3px 7px', backgroundColor: '#fee2e2', color: '#dc2626', border: 'none', borderRadius: 4, cursor: 'pointer', fontSize: 10, fontWeight: 600 }}
                    >
                      X
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Section: Export distances CSV ── */}
      <div style={{ marginBottom: 20, padding: 16, backgroundColor: 'white', borderRadius: 10, border: '2px solid #e2e8f0' }}>
        <h3 style={{ margin: '0 0 12px', fontSize: 13, fontWeight: 700, color: '#475569' }}>
          Export distances CSV
        </h3>
        {pylones.length < 2 ? (
          <p style={{ margin: 0, fontSize: 12, color: '#94a3b8' }}>
            Ajoutez au moins 2 pylônes pour exporter les distances.
          </p>
        ) : (
          <>
            <button
              onClick={() => api.events.emit('pylone:cmd:export-csv')}
              style={{ ...btnBase, backgroundColor: '#6366f1', color: 'white' }}
            >
              Télécharger matrice complète
            </button>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 200, overflowY: 'auto' }}>
              {pylones.map(p => (
                <div
                  key={p.id}
                  style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '7px 10px', backgroundColor: '#f8fafc',
                    borderRadius: 6, border: '1px solid #e2e8f0',
                  }}
                >
                  <span style={{ fontSize: 12, fontWeight: 600, color: '#1e293b', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginRight: 8 }}>
                    {p.name}
                  </span>
                  <button
                    onClick={() => api.events.emit('pylone:cmd:export-csv-single', { id: p.id })}
                    style={{
                      padding: '4px 10px', backgroundColor: '#0ea5e9', color: 'white',
                      border: 'none', borderRadius: 6, cursor: 'pointer',
                      fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap', flexShrink: 0,
                    }}
                  >
                    Distances
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* ── Section: Inventaire ── */}
      {pylones.length > 0 && (
        <div style={{ marginBottom: 20, padding: 16, backgroundColor: 'white', borderRadius: 10, border: '2px solid #e2e8f0' }}>
          <h3 style={{ margin: '0 0 12px', fontSize: 13, fontWeight: 700, color: '#475569' }}>
            📋 Inventaire ({pylones.length} pylône{pylones.length > 1 ? 's' : ''})
          </h3>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
              <thead>
                <tr style={{ backgroundColor: '#f1f5f9' }}>
                  <th style={{ padding: '6px 8px', textAlign: 'left', fontWeight: 700, color: '#475569', borderBottom: '2px solid #e2e8f0' }}>#</th>
                  <th style={{ padding: '6px 8px', textAlign: 'left', fontWeight: 700, color: '#475569', borderBottom: '2px solid #e2e8f0' }}>Nom</th>
                  <th style={{ padding: '6px 8px', textAlign: 'left', fontWeight: 700, color: '#475569', borderBottom: '2px solid #e2e8f0' }}>Latitude</th>
                  <th style={{ padding: '6px 8px', textAlign: 'left', fontWeight: 700, color: '#475569', borderBottom: '2px solid #e2e8f0' }}>Longitude</th>
                  {hq && <th style={{ padding: '6px 8px', textAlign: 'left', fontWeight: 700, color: '#991b1b', borderBottom: '2px solid #e2e8f0' }}>Dist. HQ</th>}
                </tr>
              </thead>
              <tbody>
                {pylones.map((p, i) => {
                  const distHQ = hq ? haversineMetres(hq.lat, hq.lng, p.lat, p.lng) : null;
                  return (
                    <tr key={p.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '5px 8px', color: '#94a3b8', fontWeight: 600 }}>{i + 1}</td>
                      <td style={{ padding: '5px 8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                          <div style={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: p.color, flexShrink: 0 }} />
                          <span style={{ fontWeight: 600, color: '#1e293b' }}>{p.name}</span>
                        </div>
                      </td>
                      <td style={{ padding: '5px 8px', fontFamily: 'monospace', color: '#475569' }}>{p.lat.toFixed(5)}</td>
                      <td style={{ padding: '5px 8px', fontFamily: 'monospace', color: '#475569' }}>{p.lng.toFixed(5)}</td>
                      {hq && <td style={{ padding: '5px 8px', fontWeight: 700, color: '#dc2626' }}>{distHQ !== null ? formatDist(distHQ) : '—'}</td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Section: Exports ── */}
      <div style={{ marginBottom: 20, padding: 16, backgroundColor: 'white', borderRadius: 10, border: '2px solid #e2e8f0' }}>
        <h3 style={{ margin: '0 0 12px', fontSize: 13, fontWeight: 700, color: '#475569' }}>
          📤 Exports
        </h3>
        <div style={{ display: 'grid', gap: 8 }}>
          <button
            onClick={() => api.events.emit('pylone:cmd:export-html')}
            disabled={pylones.length === 0}
            style={{
              ...btnBase, marginBottom: 0,
              backgroundColor: pylones.length === 0 ? '#cbd5e1' : '#0ea5e9',
              color: 'white', cursor: pylones.length === 0 ? 'not-allowed' : 'pointer',
            }}
          >
            🗺️ Exporter carte HTML interactive
          </button>
          {pylones.length >= 2 && (
            <button
              onClick={() => api.events.emit('pylone:cmd:export-csv')}
              style={{ ...btnBase, marginBottom: 0, backgroundColor: '#6366f1', color: 'white' }}
            >
              📊 Matrice distances CSV
            </button>
          )}
        </div>
      </div>

      {/* ── Section: Persistance JSON ── */}
      <div style={{ marginBottom: 20, display: 'grid', gap: 8 }}>
        <button
          onClick={() => api.events.emit('pylone:cmd:save')}
          disabled={pylones.length === 0}
          style={{
            ...btnBase, marginBottom: 0,
            backgroundColor: pylones.length === 0 ? '#cbd5e1' : '#10b981',
            color: 'white',
            cursor: pylones.length === 0 ? 'not-allowed' : 'pointer',
          }}
        >
          💾 Sauvegarder JSON
        </button>

        <label
          style={{
            ...btnBase, marginBottom: 0,
            display: 'block', textAlign: 'center',
            backgroundColor: '#3b82f6', color: 'white',
            cursor: 'pointer', lineHeight: '1.6',
          }}
        >
          📂 Charger JSON
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            onChange={handleFileLoad}
            style={{ display: 'none' }}
          />
        </label>

        {(pylones.length > 0 || hq !== null) && (
          <button
            onClick={() => {
              if (window.confirm('Effacer tous les pylônes et le Commandement ?')) {
                pylones.forEach(p => api.events.emit('pylone:cmd:remove', { id: p.id }));
                if (hq) api.events.emit('pylone:cmd:remove-hq');
              }
            }}
            style={{ ...btnBase, marginBottom: 0, backgroundColor: '#ef4444', color: 'white' }}
          >
            🗑️ Effacer tout
          </button>
        )}
      </div>

    </div>
  );
};

export default PylonePanel;
