// ─── InventoryPanel ───────────────────────────────────────────────────────────
import React, { useState } from 'react';
import { useAppStore }  from '../../../core/StateManager';
import type { CoreAPI } from '../../../core/types/CoreAPI';
import type { InventoryItem, ItemCategory } from '../types';
import { CATEGORY_CONFIG } from '../types';

interface Props { api: CoreAPI }
const MS = 'inventory';

const ALL_CATEGORIES = Object.keys(CATEGORY_CONFIG) as ItemCategory[];

const InventoryPanel: React.FC<Props> = ({ api }) => {
  const raw              = useAppStore(s => s.moduleStates[MS] ?? {});
  const items            = (raw.items            as InventoryItem[] | undefined) ?? [];
  const isPlacing        = (raw.isPlacing        as boolean         | undefined) ?? false;
  const pendingCategory  = (raw.pendingCategory  as ItemCategory    | undefined) ?? 'vehicule_militaire';

  const [filterCat, setFilterCat] = useState<ItemCategory | 'all'>('all');
  const [editingId,  setEditingId] = useState<string | null>(null);
  const [editName,   setEditName]  = useState('');
  const [editQty,    setEditQty]   = useState(1);
  const [editDesc,   setEditDesc]  = useState('');

  const emit = (event: string, payload?: unknown) => api.events.emit(event, payload);

  const filtered = filterCat === 'all' ? items : items.filter(i => i.category === filterCat);

  const stats: Record<string, number> = {};
  for (const item of items) {
    stats[item.category] = (stats[item.category] ?? 0) + item.quantity;
  }

  const startEdit = (item: InventoryItem) => {
    setEditingId(item.id);
    setEditName(item.name);
    setEditQty(item.quantity);
    setEditDesc(item.description);
  };

  const confirmEdit = (id: string) => {
    emit('inventory:cmd:update', { id, patch: { name: editName.trim() || 'Item', quantity: editQty, description: editDesc } });
    setEditingId(null);
  };

  return (
    <div style={{ backgroundColor: '#f8fafc', padding: 16, userSelect: 'none', fontSize: 13 }}>
      <div style={{ marginBottom: 16 }}>
        <h1 style={{ margin: '0 0 4px', fontSize: 18, fontWeight: 700, color: '#1e293b' }}>
          Inventaire Militaire
        </h1>
        <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>
          {items.length} article{items.length !== 1 ? 's' : ''} · {Object.keys(stats).length} catégorie{Object.keys(stats).length !== 1 ? 's' : ''}
        </p>
      </div>

      {/* Placement mode */}
      <div style={{ marginBottom: 16, padding: 14, backgroundColor: isPlacing ? '#eff6ff' : 'white', borderRadius: 10, border: `2px solid ${isPlacing ? '#3b82f6' : '#e2e8f0'}` }}>
        <h3 style={{ margin: '0 0 10px', fontSize: 12, fontWeight: 700, color: '#475569' }}>Placer un article</h3>

        {/* Category selector */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 10 }}>
          {ALL_CATEGORIES.map(cat => {
            const cfg    = CATEGORY_CONFIG[cat];
            const active = pendingCategory === cat;
            return (
              <button
                key={cat}
                onClick={() => emit('inventory:cmd:set-category', { category: cat })}
                style={{
                  padding: '7px 6px', borderRadius: 7, cursor: 'pointer',
                  fontSize: 11, fontWeight: 600, textAlign: 'left',
                  background: active ? cfg.color : 'white',
                  color:      active ? 'white'   : '#475569',
                  border:     `2px solid ${active ? cfg.color : '#cbd5e1'}`,
                  display:    'flex', alignItems: 'center', gap: 5,
                }}
              >
                <span>{cfg.emoji}</span>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {cfg.label}
                </span>
              </button>
            );
          })}
        </div>

        {!isPlacing ? (
          <button
            onClick={() => emit('inventory:cmd:start-place')}
            style={{ width: '100%', padding: '9px 0', borderRadius: 8, border: 'none', background: '#3b82f6', color: 'white', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}
          >
            📍 Cliquez sur la carte
          </button>
        ) : (
          <div>
            <div style={{ padding: '8px 12px', background: '#dbeafe', borderRadius: 7, fontSize: 12, color: '#1d4ed8', marginBottom: 8 }}>
              {CATEGORY_CONFIG[pendingCategory].emoji} Cliquez sur la carte pour placer
            </div>
            <button
              onClick={() => emit('inventory:cmd:cancel-place')}
              style={{ width: '100%', padding: '8px 0', borderRadius: 8, border: 'none', background: '#ef4444', color: 'white', fontWeight: 600, fontSize: 12, cursor: 'pointer' }}
            >
              Annuler
            </button>
          </div>
        )}
      </div>

      {/* Stats */}
      {items.length > 0 && (
        <div style={{ marginBottom: 14, padding: 12, background: 'white', borderRadius: 10, border: '2px solid #e2e8f0' }}>
          <h3 style={{ margin: '0 0 8px', fontSize: 12, fontWeight: 700, color: '#475569' }}>Résumé</h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5 }}>
            {Object.entries(stats).map(([cat, qty]) => {
              const cfg = CATEGORY_CONFIG[cat as ItemCategory];
              return (
                <div key={cat} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11 }}>
                  <span>{cfg.emoji}</span>
                  <span style={{ flex: 1, color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{cfg.label}</span>
                  <strong style={{ color: cfg.color }}>{qty}</strong>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Filter */}
      {items.length > 0 && (
        <div style={{ marginBottom: 12 }}>
          <select
            value={filterCat}
            onChange={e => setFilterCat(e.target.value as ItemCategory | 'all')}
            style={{ width: '100%', padding: '7px 10px', borderRadius: 7, border: '2px solid #e2e8f0', fontSize: 12, background: 'white' }}
          >
            <option value="all">Toutes les catégories ({items.length})</option>
            {ALL_CATEGORIES.filter(c => stats[c]).map(c => (
              <option key={c} value={c}>{CATEGORY_CONFIG[c].emoji} {CATEGORY_CONFIG[c].label} ({stats[c] ?? 0})</option>
            ))}
          </select>
        </div>
      )}

      {/* Item list */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {filtered.length === 0 && (
          <div style={{ padding: 16, textAlign: 'center', color: '#94a3b8', fontSize: 12 }}>
            Aucun article. Cliquez sur la carte pour en ajouter.
          </div>
        )}
        {filtered.map(item => {
          const cfg = CATEGORY_CONFIG[item.category];
          return editingId === item.id ? (
            <div key={item.id} style={{ padding: 12, background: '#eff6ff', borderRadius: 8, border: '2px solid #93c5fd' }}>
              <input value={editName} onChange={e => setEditName(e.target.value)}
                style={{ width: '100%', marginBottom: 6, padding: '6px 8px', borderRadius: 6, border: '1px solid #93c5fd', fontSize: 12, boxSizing: 'border-box' }}
                placeholder="Nom" />
              <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
                <label style={{ fontSize: 11, color: '#64748b', display: 'flex', alignItems: 'center', gap: 4 }}>
                  Qté:
                  <input type="number" min={1} value={editQty} onChange={e => setEditQty(parseInt(e.target.value) || 1)}
                    style={{ width: 60, padding: '5px 6px', borderRadius: 5, border: '1px solid #93c5fd', fontSize: 12 }} />
                </label>
              </div>
              <input value={editDesc} onChange={e => setEditDesc(e.target.value)}
                style={{ width: '100%', marginBottom: 8, padding: '6px 8px', borderRadius: 6, border: '1px solid #93c5fd', fontSize: 12, boxSizing: 'border-box' }}
                placeholder="Description (optionnel)" />
              <div style={{ display: 'flex', gap: 6 }}>
                <button onClick={() => confirmEdit(item.id)}
                  style={{ flex: 1, padding: '6px 0', background: '#3b82f6', color: 'white', border: 'none', borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                  ✓ OK
                </button>
                <button onClick={() => setEditingId(null)}
                  style={{ padding: '6px 10px', background: '#e2e8f0', color: '#475569', border: 'none', borderRadius: 6, fontSize: 12, cursor: 'pointer' }}>
                  ✕
                </button>
              </div>
            </div>
          ) : (
            <div key={item.id} style={{ padding: '8px 10px', background: 'white', borderRadius: 8, border: '1px solid #e2e8f0', display: 'flex', alignItems: 'flex-start', gap: 8 }}>
              <div style={{ width: 28, height: 28, borderRadius: '50%', background: cfg.color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, flexShrink: 0 }}>
                {cfg.emoji}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 700, color: '#1e293b', fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.name}</div>
                <div style={{ fontSize: 11, color: '#64748b' }}>{cfg.label} · Qté: <strong>{item.quantity}</strong></div>
                {item.description && <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>{item.description}</div>}
              </div>
              <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                <button onClick={() => startEdit(item)}
                  style={{ padding: '3px 7px', background: '#e2e8f0', color: '#475569', border: 'none', borderRadius: 4, fontSize: 10, cursor: 'pointer' }}>✏️</button>
                <button onClick={() => emit('inventory:cmd:remove', { id: item.id })}
                  style={{ padding: '3px 7px', background: '#fee2e2', color: '#dc2626', border: 'none', borderRadius: 4, fontSize: 10, cursor: 'pointer' }}>✕</button>
              </div>
            </div>
          );
        })}
      </div>

      {items.length > 0 && (
        <button
          onClick={() => { if (window.confirm('Effacer tout l\'inventaire ?')) emit('inventory:cmd:clear'); }}
          style={{ width: '100%', marginTop: 14, padding: '9px 0', borderRadius: 8, border: 'none', background: '#ef4444', color: 'white', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}
        >
          🗑️ Effacer tout l'inventaire
        </button>
      )}
    </div>
  );
};

export default InventoryPanel;
