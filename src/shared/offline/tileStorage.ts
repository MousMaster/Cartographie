// ─── Tile Cache (IndexedDB) ───────────────────────────────────────────────────
// Ported from the legacy tileStorage.js.
// Caches map tiles locally for offline use.

import { getDB } from './db';

const TILE_PROVIDERS: Record<string, string> = {
  osm:           'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
  'esri-imagery':'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  'esri-topo':   'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
};

const SUBDOMAINS = ['a', 'b', 'c'];

export { TILE_PROVIDERS };

export function buildTileUrl(provider: string, z: number, x: number, y: number): string {
  const template = TILE_PROVIDERS[provider] ?? TILE_PROVIDERS['osm'];
  const s        = SUBDOMAINS[Math.abs(x + y) % SUBDOMAINS.length];
  return template
    .replace('{s}', s)
    .replace('{z}', String(z))
    .replace('{x}', String(x))
    .replace('{y}', String(y));
}

export function tileKey(provider: string, z: number, x: number, y: number): string {
  return `${provider}/${z}/${x}/${y}`;
}

export async function getTile(
  provider: string, z: number, x: number, y: number,
): Promise<Blob | null> {
  const db     = await getDB();
  const record = await db.get('tiles', tileKey(provider, z, x, y));
  return (record?.blob as Blob) ?? null;
}

export async function putTile(
  provider: string, z: number, x: number, y: number,
  blob: Blob, region = 'browse',
): Promise<void> {
  const db = await getDB();
  await db.put('tiles', {
    key:         tileKey(provider, z, x, y),
    provider, z, x, y, region,
    blob,
    size:        blob.size,
    downloadedAt: new Date().toISOString(),
  });
}

export async function deleteTilesByRegion(regionName: string): Promise<number> {
  const db    = await getDB();
  const tx    = db.transaction('tiles', 'readwrite');
  const index = tx.store.index('region');
  let cursor  = await index.openCursor(regionName);
  let count   = 0;
  while (cursor) {
    await cursor.delete();
    count++;
    cursor = await cursor.continue();
  }
  await tx.done;
  return count;
}

export async function getStorageStats(): Promise<{ totalSize: number; totalCount: number }> {
  const db     = await getDB();
  const tx     = db.transaction('tiles', 'readonly');
  let totalSize  = 0;
  let totalCount = 0;
  let cursor = await tx.store.openCursor();
  while (cursor) {
    totalSize  += (cursor.value.size as number) || 0;
    totalCount += 1;
    cursor = await cursor.continue();
  }
  return { totalSize, totalCount };
}
