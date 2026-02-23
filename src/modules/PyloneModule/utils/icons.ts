// ─── PyloneModule — Icon Factory ───────────────────────────────────────────────
// Generates Leaflet divIcon instances for pylônes and the HQ marker.
// SVG shapes are ported from the legacy icons.js.

import L from 'leaflet';

/**
 * Creates a Leaflet divIcon for a pylône marker.
 * @param color      — Fill / stroke colour of the SVG tower (e.g. '#ef4444')
 * @param customIcon — Optional base64 data-URL of a user-uploaded image
 */
export function createPyloneIcon(color: string, customIcon?: string | null): L.DivIcon {
  if (customIcon) {
    return L.divIcon({
      html: `<img
        src="${customIcon}"
        style="width:40px;height:50px;border-radius:6px;border:3px solid ${color};
               box-shadow:0 2px 8px rgba(0,0,0,0.3);object-fit:cover;"
      />`,
      className:  'pylone-icon',
      iconSize:   [40, 50],
      iconAnchor: [20, 50],
    });
  }

  return L.divIcon({
    html: `
      <svg width="40" height="60" viewBox="0 0 40 60" xmlns="http://www.w3.org/2000/svg">
        <polygon points="20,5 15,20 15,50 25,50 25,20"
                 fill="${color}" stroke="white" stroke-width="2"/>
        <line x1="15" y1="15" x2="5"  y2="25" stroke="${color}" stroke-width="2"/>
        <line x1="25" y1="15" x2="35" y2="25" stroke="${color}" stroke-width="2"/>
        <line x1="15" y1="25" x2="5"  y2="35" stroke="${color}" stroke-width="2"/>
        <line x1="25" y1="25" x2="35" y2="35" stroke="${color}" stroke-width="2"/>
        <line x1="15" y1="35" x2="5"  y2="45" stroke="${color}" stroke-width="2"/>
        <line x1="25" y1="35" x2="35" y2="45" stroke="${color}" stroke-width="2"/>
        <rect x="17" y="50" width="6" height="8"
              fill="#4b5563" stroke="white" stroke-width="1"/>
      </svg>
    `,
    className:  'pylone-icon',
    iconSize:   [40, 60],
    iconAnchor: [20, 58],
  });
}

/**
 * Creates a Leaflet divIcon for the HQ (Commandement) marker.
 * @param customIcon — Optional base64 data-URL of a user-uploaded image
 */
export function createHQIcon(customIcon?: string | null): L.DivIcon {
  if (customIcon) {
    return L.divIcon({
      html: `<img
        src="${customIcon}"
        style="width:50px;height:50px;border-radius:50%;border:3px solid white;
               box-shadow:0 2px 8px rgba(0,0,0,0.3);object-fit:cover;"
      />`,
      className:  'hq-icon',
      iconSize:   [50, 50],
      iconAnchor: [25, 25],
    });
  }

  return L.divIcon({
    html: `
      <svg width="50" height="50" viewBox="0 0 50 50" xmlns="http://www.w3.org/2000/svg">
        <circle cx="25" cy="25" r="20" fill="#dc2626" stroke="white" stroke-width="3"/>
        <text x="25" y="32" font-size="20" font-weight="bold"
              fill="white" text-anchor="middle">&#9733;</text>
      </svg>
    `,
    className:  'hq-icon',
    iconSize:   [50, 50],
    iconAnchor: [25, 25],
  });
}
