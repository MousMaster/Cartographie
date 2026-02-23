// ─── IndexedDB Singleton ──────────────────────────────────────────────────────
// Lazy-initialised database shared by OfflineTileLayer and RouteRecordingModule.
// Ported from the legacy db.js.

import { openDB, type IDBPDatabase } from 'idb';

const DB_NAME    = 'sigim-offline';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase> | null = null;

export function getDB(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('tiles')) {
          const ts = db.createObjectStore('tiles', { keyPath: 'key' });
          ts.createIndex('provider',    'provider');
          ts.createIndex('z',           'z');
          ts.createIndex('region',      'region');
          ts.createIndex('downloadedAt','downloadedAt');
        }
        if (!db.objectStoreNames.contains('routes')) {
          const rs = db.createObjectStore('routes', { keyPath: 'id' });
          rs.createIndex('syncStatus', 'syncStatus');
          rs.createIndex('savedAt',    'savedAt');
        }
        if (!db.objectStoreNames.contains('sync-queue')) {
          const sq = db.createObjectStore('sync-queue', { keyPath: 'id', autoIncrement: true });
          sq.createIndex('type',      'type');
          sq.createIndex('createdAt', 'createdAt');
        }
        if (!db.objectStoreNames.contains('metadata')) {
          db.createObjectStore('metadata', { keyPath: 'key' });
        }
      },
    });
  }
  return dbPromise;
}
