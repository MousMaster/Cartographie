// ─── AnnotationModule ─────────────────────────────────────────────────────────
// Tactical annotation: place hommes, véhicules, barrages on the map.
// Supports "ligne d'hommes": draw a polyline → generate hommes on both sides.
//
// Communication model:
//   Map clicks  → api.events.on('map:click')
//   UI commands → api.events.on('annotation:cmd:*')
//   State       → api.state.set() → read reactively by AnnotationPanel
//   Layers      → api.layers (namespaced)

import L from 'leaflet';
import html2canvas from 'html2canvas';
import type { CoreAPI } from '../../core/types/CoreAPI';
import type { GeoModule } from '../../core/types/Module';
import type { Annotation, AnnotationType, LinePoint } from './types';
import { computePerpendicularPoints } from './utils/lineOfMen';
import AnnotationPanel from './components/AnnotationPanel';

// ─── SVG icon definitions ──────────────────────────────────────────────────────

const ICON_HTML: Record<AnnotationType, string> = {
  homme: `
    <svg width="20" height="20" viewBox="0 0 20 20">
      <circle cx="10" cy="6" r="3" fill="#1e40af" stroke="white" stroke-width="1"/>
      <path d="M 10 9 L 10 14 M 7 12 L 13 12 M 10 14 L 7.5 19 M 10 14 L 12.5 19"
            stroke="#1e40af" stroke-width="1.5" stroke-linecap="round" fill="none"/>
    </svg>
  `,
  vehicule: `
    <svg width="40" height="40" viewBox="0 0 50 50">
      <rect x="8" y="20" width="34" height="18" rx="3" fill="#dc2626" stroke="white" stroke-width="2"/>
      <rect x="12" y="15" width="26" height="8" rx="2" fill="#dc2626" stroke="white" stroke-width="2"/>
      <circle cx="15" cy="38" r="4" fill="#1f2937" stroke="white" stroke-width="2"/>
      <circle cx="35" cy="38" r="4" fill="#1f2937" stroke="white" stroke-width="2"/>
      <rect x="16" y="23" width="6" height="5" fill="#60a5fa" opacity="0.8"/>
      <rect x="28" y="23" width="6" height="5" fill="#60a5fa" opacity="0.8"/>
    </svg>
  `,
  barrage: `
    <svg width="45" height="45" viewBox="0 0 50 50">
      <rect x="5" y="22" width="40" height="6" fill="#ea580c" stroke="white" stroke-width="2"/>
      <rect x="3" y="18" width="5" height="14" fill="#78350f" stroke="white" stroke-width="1"/>
      <rect x="42" y="18" width="5" height="14" fill="#78350f" stroke="white" stroke-width="1"/>
      <rect x="7" y="24" width="8" height="2" fill="white"/>
      <rect x="17" y="24" width="8" height="2" fill="white"/>
      <rect x="27" y="24" width="8" height="2" fill="white"/>
      <rect x="37" y="24" width="8" height="2" fill="white"/>
    </svg>
  `,
};

const ICON_CONFIG: Record<AnnotationType, { iconSize: [number, number]; iconAnchor: [number, number] }> = {
  homme:    { iconSize: [20, 20], iconAnchor: [10, 20] },
  vehicule: { iconSize: [40, 40], iconAnchor: [20, 40] },
  barrage:  { iconSize: [45, 45], iconAnchor: [22, 40] },
};

function createDivIcon(type: AnnotationType): L.DivIcon {
  const cfg = ICON_CONFIG[type];
  return L.divIcon({
    html: ICON_HTML[type],
    className: 'annotation-marker-icon',
    iconSize:   cfg.iconSize,
    iconAnchor: cfg.iconAnchor,
  });
}

// ─── Module class ──────────────────────────────────────────────────────────────

class AnnotationModule implements GeoModule {
  readonly id      = 'annotation';
  readonly name    = 'Annotation Tactique';
  readonly version = '1.0.0';
  readonly ui      = { panel: AnnotationPanel };

  private api!: CoreAPI;
  private cleanups: Array<() => void> = [];

  // Internal state (source of truth — mirrored to api.state for UI reactivity)
  private annotations: Annotation[] = [];
  private activeTool:  AnnotationType | 'line' | null = null;
  private linePoints:  LinePoint[] = [];

  // ── Lifecycle ────────────────────────────────────────────────────────────────

  init(api: CoreAPI): void {
    this.api = api;

    this.annotations = [];
    this.activeTool  = null;
    this.linePoints  = [];
    this.syncState();

    this.cleanups = [
      api.events.on<{ lat: number; lng: number }>('map:click',                   this.onMapClick),
      api.events.on<{ tool: AnnotationType | 'line' | null }>('annotation:cmd:set-tool',    this.onSetTool),
      api.events.on<{ id: string }>('annotation:cmd:remove',                     this.onRemove),
      api.events.on('annotation:cmd:clear',                                       this.onClear),
      api.events.on<{ count: number; offset: number }>('annotation:cmd:finalize-line', this.onFinalizeLine),
      api.events.on<{ title: string }>('annotation:cmd:export-png',               this.onExportPng),
    ];
  }

  destroy(): void {
    this.cleanups.forEach(fn => fn());
    this.cleanups = [];
    this.annotations = [];
    this.activeTool  = null;
    this.linePoints  = [];
  }

  // ── Event handlers ────────────────────────────────────────────────────────────

  private readonly onMapClick = ({ lat, lng }: { lat: number; lng: number }): void => {
    if (!this.activeTool) return;

    if (this.activeTool === 'line') {
      this.linePoints = [...this.linePoints, { lat, lng }];
      this.syncState();
      this.renderLinePreview();
      return;
    }

    const annotation: Annotation = {
      id:   `annotation-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      type: this.activeTool,
      lat,
      lng,
    };
    this.annotations = [...this.annotations, annotation];
    this.syncState();
    this.renderAll();
  };

  private readonly onSetTool = ({ tool }: { tool: AnnotationType | 'line' | null }): void => {
    this.activeTool = tool;
    // Clear line preview when switching away from line tool
    if (tool !== 'line') {
      this.linePoints = [];
      this.api.layers.remove('line-preview');
    }
    this.syncState();
  };

  private readonly onRemove = ({ id }: { id: string }): void => {
    this.annotations = this.annotations.filter(a => a.id !== id);
    this.syncState();
    this.renderAll();
  };

  private readonly onClear = (): void => {
    this.annotations = [];
    this.linePoints  = [];
    this.activeTool  = null;
    this.api.layers.clearAll();
    this.syncState();
  };

  private readonly onFinalizeLine = ({ count, offset }: { count: number; offset: number }): void => {
    if (this.linePoints.length < 2) return;

    const positions = computePerpendicularPoints(this.linePoints, count, offset);

    const newAnnotations: Annotation[] = positions.map((pos, i) => ({
      id:   `homme-line-${Date.now()}-${i}`,
      type: 'homme' as AnnotationType,
      lat:  pos.lat,
      lng:  pos.lng,
    }));

    this.annotations = [...this.annotations, ...newAnnotations];
    this.linePoints  = [];
    this.api.layers.remove('line-preview');
    this.syncState();
    this.renderAll();

    this.api.events.emit('annotation:line-finalized', { count: newAnnotations.length });
  };

  private readonly onExportPng = ({ title }: { title: string }): void => {
    void this.doExport(title);
  };

  // ── Rendering ─────────────────────────────────────────────────────────────────

  /** Re-render every annotation marker from scratch */
  renderAll(): void {
    // Remove all existing annotation layers (keep line-preview if any)
    this.annotations.forEach(a => this.api.layers.remove(`ann-${a.id}`));
    this.api.layers.remove('line-preview');

    this.annotations.forEach(annotation => {
      const marker = L.marker([annotation.lat, annotation.lng], {
        icon: createDivIcon(annotation.type),
      });
      marker.on('click', () => {
        this.api.events.emit('annotation:cmd:remove', { id: annotation.id });
      });
      this.api.layers.add(`ann-${annotation.id}`, marker);
    });

    // Re-render line preview if still drawing
    if (this.linePoints.length > 0) {
      this.renderLinePreview();
    }
  }

  /** Render the in-progress line as a dashed polyline with point markers */
  private renderLinePreview(): void {
    this.api.layers.remove('line-preview');

    if (this.linePoints.length === 0) return;

    const group = L.layerGroup();

    if (this.linePoints.length >= 2) {
      const polyline = L.polyline(
        this.linePoints.map(p => [p.lat, p.lng] as [number, number]),
        { color: '#16a34a', weight: 3, dashArray: '10,10' },
      );
      group.addLayer(polyline);
    }

    this.linePoints.forEach((pt, idx) => {
      const dot = L.marker([pt.lat, pt.lng], {
        icon: L.divIcon({
          html: `<div style="width:12px;height:12px;background:#16a34a;border:2px solid white;border-radius:50%;"></div>`,
          className: 'line-point-dot',
          iconSize:   [12, 12],
          iconAnchor: [6, 6],
        }),
      });
      group.addLayer(dot);
      // suppress unused variable warning
      void idx;
    });

    this.api.layers.add('line-preview', group);
  }

  // ── State sync ────────────────────────────────────────────────────────────────

  private syncState(): void {
    this.api.state.set<Annotation[]>('annotations', this.annotations);
    this.api.state.set<AnnotationType | 'line' | null>('activeTool', this.activeTool);
    this.api.state.set<LinePoint[]>('linePoints', this.linePoints);
  }

  // ── Export ────────────────────────────────────────────────────────────────────

  private async doExport(title: string): Promise<void> {
    const mapInstance = this.api.map.getInstance();
    if (!mapInstance) return;

    const container = mapInstance.getContainer();

    const counts = {
      hommes:   this.annotations.filter(a => a.type === 'homme').length,
      vehicules: this.annotations.filter(a => a.type === 'vehicule').length,
      barrages:  this.annotations.filter(a => a.type === 'barrage').length,
    };

    // Capture map
    const mapImageData = await html2canvas(container, {
      useCORS: true,
      allowTaint: true,
      backgroundColor: '#e5e7eb',
      logging: false,
      scale: 2,
    }).then(c => c.toDataURL('image/png'));

    // Build export container
    const exportEl = document.createElement('div');
    exportEl.style.cssText = [
      'position:absolute',
      'left:-9999px',
      'top:0',
      `width:${container.offsetWidth}px`,
      'background:white',
      'padding:20px',
      'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif',
    ].join(';');

    let html = '';

    if (title.trim()) {
      html += `
        <div style="
          background:linear-gradient(135deg,#003d82 0%,#0051a8 100%);
          color:white;padding:16px 20px;border-radius:12px 12px 0 0;
          margin-bottom:16px;box-shadow:0 2px 8px rgba(0,61,130,0.2);
        ">
          <h1 style="margin:0;font-size:20px;font-weight:700;">${title}</h1>
          <div style="font-size:11px;opacity:0.9;margin-top:4px;">
            Annotation Tactique &mdash; ${new Date().toLocaleString('fr-FR')}
          </div>
        </div>
      `;
    }

    html += `
      <div style="position:relative;background:white;border-radius:8px;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,0.1);">
        <img src="${mapImageData}" style="display:block;width:100%;height:auto;"/>
        <div style="
          position:absolute;top:16px;right:16px;background:white;
          padding:16px;border-radius:8px;box-shadow:0 4px 12px rgba(0,0,0,0.15);min-width:200px;
        ">
          <div style="font-weight:700;margin-bottom:12px;font-size:14px;color:#1e293b;
            border-bottom:2px solid #e2e8f0;padding-bottom:8px;">Legende</div>
          <div style="display:flex;align-items:center;gap:10px;margin:8px 0;
            padding:8px;background:#eff6ff;border-radius:6px;border-left:3px solid #1e40af;">
            <div>
              <div style="font-weight:600;font-size:13px;color:#1e293b;">Hommes</div>
              <div style="font-size:18px;font-weight:700;color:#1e40af;">${counts.hommes}</div>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:10px;margin:8px 0;
            padding:8px;background:#fef2f2;border-radius:6px;border-left:3px solid #dc2626;">
            <div>
              <div style="font-weight:600;font-size:13px;color:#1e293b;">Vehicules</div>
              <div style="font-size:18px;font-weight:700;color:#dc2626;">${counts.vehicules}</div>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:10px;margin:8px 0;
            padding:8px;background:#fff7ed;border-radius:6px;border-left:3px solid #ea580c;">
            <div>
              <div style="font-weight:600;font-size:13px;color:#1e293b;">Barrages</div>
              <div style="font-size:18px;font-weight:700;color:#ea580c;">${counts.barrages}</div>
            </div>
          </div>
        </div>
      </div>
    `;

    exportEl.innerHTML = html;
    document.body.appendChild(exportEl);

    await new Promise<void>(resolve => setTimeout(resolve, 500));

    const canvas = await html2canvas(exportEl, {
      backgroundColor: '#ffffff',
      scale: 2,
      logging: false,
      useCORS: true,
      allowTaint: true,
    });

    document.body.removeChild(exportEl);

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
    const safeName  = title.replace(/[^a-z0-9]/gi, '_').toLowerCase() || 'carte';
    const link      = document.createElement('a');
    link.download   = `annotation_${safeName}_${timestamp}.png`;
    link.href       = canvas.toDataURL('image/png', 1.0);
    link.click();

    this.api.events.emit('annotation:export-done');
  }
}

export default new AnnotationModule();
