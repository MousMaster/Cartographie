// ─── exportHTML.ts ────────────────────────────────────────────────────────────
// Generates a standalone interactive HTML map file for all pylônes.
// Ported from geo-location-system/src/apps/pylone/exports/exportHTML.js

import type { Pylone, HQSettings, PyloneSettings } from '../types';

export function generateExportHTML(params: {
  pylones:     Pylone[];
  hq:          HQSettings | null;
  settings:    PyloneSettings;
  title?:      string;
}): string | null {
  const { pylones, hq, settings, title = 'Carte des Pylônes' } = params;
  if (pylones.length === 0) return null;

  // Compute auto-bounds
  const allLats = pylones.map(p => p.lat);
  const allLngs = pylones.map(p => p.lng);
  const minLat  = Math.min(...allLats) - 0.05;
  const maxLat  = Math.max(...allLats) + 0.05;
  const minLng  = Math.min(...allLngs) - 0.05;
  const maxLng  = Math.max(...allLngs) + 0.05;

  // Build serialisable data for the embedded JS
  const pylonesData = pylones.map(p => ({
    id: p.id, name: p.name, lat: p.lat, lng: p.lng, color: p.color,
  }));

  const hqData = hq ? { lat: hq.lat, lng: hq.lng, name: hq.name } : null;

  const catData = {
    pieton: settings.categories.pieton,
    leger:  settings.categories.leger,
    lourd:  settings.categories.lourd,
  };

  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title} — ${settings.institution}</title>
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"><\/script>
  <style>
    * { margin:0; padding:0; box-sizing:border-box; }
    body { font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif; background:#f8fafc; }
    .header {
      background:white; padding:16px 24px; box-shadow:0 2px 8px rgba(0,0,0,.1);
      display:flex; align-items:center; justify-content:center; gap:16px;
    }
    .header h1 { font-size:22px; font-weight:800; color:#1e293b; margin:0; }
    .header p  { font-size:13px; color:#64748b; margin:0; }
    #map { height: calc(100vh - 70px); }
    .legend {
      position:absolute; bottom:20px; right:20px; background:white;
      padding:14px; border-radius:10px; box-shadow:0 4px 16px rgba(0,0,0,.18);
      z-index:1000; min-width:240px; max-width:320px;
    }
    .legend h3 { font-size:14px; font-weight:700; color:#1e293b; margin:0 0 10px; }
    .cat-btns { display:grid; grid-template-columns:1fr 1fr 1fr; gap:6px; margin-bottom:10px; }
    .cat-btn { padding:7px 4px; border-radius:7px; font-size:11px; font-weight:700; cursor:pointer; border:2px solid #cbd5e1; background:white; color:#1e293b; }
    .cat-btn.active { color:white; border-color:transparent; }
    .legend-item { display:flex; align-items:center; gap:10px; margin-bottom:8px; }
    .swatch { width:22px; height:22px; border-radius:50%; flex-shrink:0; }
    .swatch-label .km  { font-size:14px; font-weight:700; color:#1e293b; }
    .swatch-label .lbl { font-size:11px; color:#64748b; }
    .stats { margin-top:10px; padding-top:10px; border-top:1px solid #e2e8f0; font-size:12px; color:#475569; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1>📡 ${title}</h1>
      <p>${settings.institution} · ${settings.direction}</p>
    </div>
  </div>
  <div id="map"></div>
  <div class="legend" id="legend">
    <h3>🎯 Zones de couverture</h3>
    <div class="cat-btns">
      <button class="cat-btn active" id="btn-pieton" onclick="switchCat('pieton')" style="background:#10b981;">🚶 Piéton</button>
      <button class="cat-btn" id="btn-leger" onclick="switchCat('leger')">🚗 Léger</button>
      <button class="cat-btn" id="btn-lourd" onclick="switchCat('lourd')">🚛 Lourd</button>
    </div>
    <div id="legend-items"></div>
    <div class="stats">
      <strong>${pylones.length}</strong> pylône${pylones.length > 1 ? 's' : ''}
      ${hq ? ` · Cmd: <strong>${hq.name}</strong>` : ''}
    </div>
  </div>
  <script>
    const pylones = ${JSON.stringify(pylonesData)};
    const hq      = ${JSON.stringify(hqData)};
    const cats    = ${JSON.stringify(catData)};
    let activeCat = '${settings.activeCategory}';
    let circlesLayerGroup = L.layerGroup();
    let distancesGroup    = L.layerGroup();

    const map = L.map('map').fitBounds([[${minLat},${minLng}],[${maxLat},${maxLng}]]);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap'
    }).addTo(map);
    circlesLayerGroup.addTo(map);
    distancesGroup.addTo(map);

    function pyloneIcon(color) {
      return L.divIcon({
        html: \`<svg width="32" height="48" viewBox="0 0 32 48">
          <polygon points="16,4 12,16 12,40 20,40 20,16" fill="\${color}" stroke="white" stroke-width="2"/>
          <line x1="12" y1="12" x2="4" y2="20" stroke="\${color}" stroke-width="2"/>
          <line x1="20" y1="12" x2="28" y2="20" stroke="\${color}" stroke-width="2"/>
          <line x1="12" y1="22" x2="4" y2="30" stroke="\${color}" stroke-width="2"/>
          <line x1="20" y1="22" x2="28" y2="30" stroke="\${color}" stroke-width="2"/>
          <rect x="14" y="40" width="4" height="6" fill="#4b5563" stroke="white" stroke-width="1"/>
        </svg>\`,
        className: '', iconSize:[32,48], iconAnchor:[16,46]
      });
    }

    function hqIcon() {
      return L.divIcon({
        html: '<svg width="40" height="40" viewBox="0 0 40 40"><circle cx="20" cy="20" r="16" fill="#dc2626" stroke="white" stroke-width="3"/><text x="20" y="27" font-size="18" font-weight="bold" fill="white" text-anchor="middle">★</text></svg>',
        className: '', iconSize:[40,40], iconAnchor:[20,20]
      });
    }

    function fmt(m) { return m >= 1000 ? (m/1000).toFixed(2)+' km' : Math.round(m)+' m'; }

    function haversine(la1,ln1,la2,ln2){
      const R=6371e3,p1=la1*Math.PI/180,p2=la2*Math.PI/180,
            dp=(la2-la1)*Math.PI/180,dl=(ln2-ln1)*Math.PI/180,
            a=Math.sin(dp/2)**2+Math.cos(p1)*Math.cos(p2)*Math.sin(dl/2)**2;
      return R*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a));
    }

    function popupContent(p) {
      let html = \`<div style="padding:8px;min-width:220px">
        <b style="color:\${p.color};font-size:14px">📡 \${p.name}</b><br>
        <small style="color:#64748b">\${p.lat.toFixed(6)}, \${p.lng.toFixed(6)}</small>\`;
      if (hq) {
        const d = haversine(p.lat,p.lng,hq.lat,hq.lng);
        html += \`<div style="margin-top:6px;color:#dc2626;font-weight:700">★ \${hq.name}: \${fmt(d)}</div>\`;
      }
      const others = pylones.filter(o => o.id !== p.id);
      if (others.length > 0) {
        html += '<div style="margin-top:6px;max-height:100px;overflow-y:auto">';
        others.forEach(o => {
          html += \`<div style="font-size:11px">📡 \${o.name}: <b>\${fmt(haversine(p.lat,p.lng,o.lat,o.lng))}</b></div>\`;
        });
        html += '</div>';
      }
      html += '</div>';
      return html;
    }

    // Place pylone markers
    pylones.forEach(p => {
      L.marker([p.lat,p.lng], {icon:pyloneIcon(p.color)})
        .bindPopup(popupContent(p))
        .addTo(map);
    });

    // Place HQ
    if (hq) {
      let hqHtml = \`<div style="padding:8px"><b style="color:#dc2626;font-size:14px">★ \${hq.name}</b><br>
        <small>\${hq.lat.toFixed(6)}, \${hq.lng.toFixed(6)}</small>\`;
      pylones.forEach(p => {
        hqHtml += \`<div style="font-size:11px">📡 \${p.name}: <b>\${fmt(haversine(hq.lat,hq.lng,p.lat,p.lng))}</b></div>\`;
      });
      hqHtml += '</div>';
      L.marker([hq.lat,hq.lng], {icon:hqIcon()}).bindPopup(hqHtml).addTo(map);
      // Lines HQ → pylones
      pylones.forEach(p => {
        L.polyline([[hq.lat,hq.lng],[p.lat,p.lng]], {color:'#dc2626',weight:2,dashArray:'8,4',opacity:.6}).addTo(distancesGroup);
        const mid = [(hq.lat+p.lat)/2,(hq.lng+p.lng)/2];
        L.marker(mid, {icon:L.divIcon({
          html:\`<div style="background:#dc2626;color:white;padding:2px 6px;border-radius:4px;font-size:10px;font-weight:700;white-space:nowrap">\${fmt(haversine(hq.lat,hq.lng,p.lat,p.lng))}</div>\`,
          className:'',iconSize:[60,18],iconAnchor:[30,9]
        })}).addTo(distancesGroup);
      });
    }

    function drawCircles(cat) {
      circlesLayerGroup.clearLayers();
      const c = cats[cat];
      const rings = [
        {radius:c.radius1.radius, color:c.radius1.color},
        {radius:c.radius2.radius, color:c.radius2.color},
        {radius:c.radius3.radius, color:c.radius3.color},
      ];
      pylones.forEach(p => {
        rings.forEach(r => {
          L.circle([p.lat,p.lng], {radius:r.radius,color:r.color,weight:2,fillColor:r.color,fillOpacity:.08,dashArray:'5,5'})
            .addTo(circlesLayerGroup);
        });
      });
    }

    function updateLegend(cat) {
      const c = cats[cat];
      const items = [
        {r:c.radius1, color:c.radius1.color, desc:c.radius1.description},
        {r:c.radius2, color:c.radius2.color, desc:c.radius2.description},
        {r:c.radius3, color:c.radius3.color, desc:c.radius3.description},
      ];
      document.getElementById('legend-items').innerHTML = items.map(i => \`
        <div class="legend-item">
          <div class="swatch" style="background:\${i.color}"></div>
          <div class="swatch-label">
            <div class="km">\${i.r.radius >= 1000 ? (i.r.radius/1000).toFixed(1)+' km' : i.r.radius+' m'}</div>
            <div class="lbl">\${i.desc}</div>
          </div>
        </div>\`).join('');
    }

    function switchCat(cat) {
      activeCat = cat;
      ['pieton','leger','lourd'].forEach(c => {
        const btn = document.getElementById('btn-'+c);
        const clr = c==='pieton'?'#10b981':c==='leger'?'#3b82f6':'#f97316';
        if (c===cat) { btn.style.background=clr; btn.style.color='white'; btn.style.borderColor='transparent'; }
        else         { btn.style.background='white'; btn.style.color='#1e293b'; btn.style.borderColor='#cbd5e1'; }
      });
      drawCircles(cat);
      updateLegend(cat);
    }

    switchCat(activeCat);
  <\/script>
</body>
</html>`;
}

export function downloadExportHTML(
  pylones:  Pylone[],
  hq:       HQSettings | null,
  settings: PyloneSettings,
  title     = 'Carte des Pylônes',
): void {
  const html = generateExportHTML({ pylones, hq, settings, title });
  if (!html) { alert('Ajoutez au moins un pylône avant d\'exporter.'); return; }

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const ts   = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
  const name = `carte_pylones_${ts}.html`;
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
