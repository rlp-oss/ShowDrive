import type { MediaDatabase, MediaTrack, Playlist } from '../../types';

const DB_NAME = 'CrowdPilotMediaVaultV1';
const DB_VERSION = 1;
const STORE_DATABASES = 'databases';
const STORE_TRACKS = 'tracks';
const STORE_PLAYLISTS = 'playlists';

export interface StoredVaultTrack {
  key: string; // `${databaseId}::${filePath.toLowerCase()}`
  databaseId: string;
  title: string;
  artist: string;
  format: MediaTrack['format'];
  category?: MediaTrack['category'];
  filePath: string;
  keySignature?: string;
  bpm?: number;
  genre?: string;
  era?: string;
  durationSec?: number;
  discId?: string;
  fileSizeBytes?: number;
}

function openVaultDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_DATABASES)) {
          db.createObjectStore(STORE_DATABASES, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_TRACKS)) {
          const trackStore = db.createObjectStore(STORE_TRACKS, { keyPath: 'key' });
          trackStore.createIndex('by_databaseId', 'databaseId', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_PLAYLISTS)) {
          db.createObjectStore(STORE_PLAYLISTS, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function idbSaveDatabase(database: MediaDatabase): Promise<void> {
  const db = await openVaultDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_DATABASES, 'readwrite');
      tx.objectStore(STORE_DATABASES).put(database);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function idbSaveDatabases(databases: MediaDatabase[]): Promise<void> {
  const db = await openVaultDb();
  if (!db || databases.length === 0) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_DATABASES, 'readwrite');
      const store = tx.objectStore(STORE_DATABASES);
      for (const item of databases) {
        if (item?.id) store.put(item);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function idbGetAllDatabases(): Promise<MediaDatabase[]> {
  const db = await openVaultDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_DATABASES, 'readonly');
      const req = tx.objectStore(STORE_DATABASES).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function idbDeleteDatabasesAndTracks(databaseIds: string[], deleteTracks = true): Promise<void> {
  const db = await openVaultDb();
  if (!db || databaseIds.length === 0) return;
  const idSet = new Set(databaseIds.filter(Boolean));
  if (idSet.size === 0) return;

  await new Promise<void>((resolve) => {
    try {
      const stores = deleteTracks ? [STORE_DATABASES, STORE_TRACKS] : [STORE_DATABASES];
      const tx = db.transaction(stores, 'readwrite');
      const dbStore = tx.objectStore(STORE_DATABASES);
      for (const id of idSet) {
        dbStore.delete(id);
      }
      if (deleteTracks) {
        const trackStore = tx.objectStore(STORE_TRACKS);
        const index = trackStore.index('by_databaseId');
        for (const id of idSet) {
          const cursorReq = index.openKeyCursor(IDBKeyRange.only(id));
          cursorReq.onsuccess = () => {
            const cursor = cursorReq.result;
            if (cursor) {
              trackStore.delete(cursor.primaryKey);
              cursor.continue();
            }
          };
        }
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function idbSaveTracksBatch(
  databaseId: string,
  tracks: Array<Partial<MediaTrack>>
): Promise<void> {
  const db = await openVaultDb();
  if (!db || !databaseId || tracks.length === 0) return;

  const CHUNK_SIZE = 2500;
  for (let i = 0; i < tracks.length; i += CHUNK_SIZE) {
    const slice = tracks.slice(i, i + CHUNK_SIZE);
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_TRACKS, 'readwrite');
        const store = tx.objectStore(STORE_TRACKS);
        for (const t of slice) {
          const filePath = t.filePath || `${t.artist || 'Track'} - ${t.title || 'Song'}.${t.format || 'mp3'}`;
          const record: StoredVaultTrack = {
            key: `${databaseId}::${filePath.toLowerCase()}`,
            databaseId,
            title: t.title || 'Untitled Track',
            artist: t.artist || 'Unknown Artist',
            format: (t.format || 'mp3') as MediaTrack['format'],
            category: t.category,
            filePath,
            keySignature: t.key,
            bpm: t.bpm,
            genre: t.genre,
            era: t.era,
            durationSec: t.durationSec,
            discId: t.discId,
            fileSizeBytes: t.fileSizeBytes,
          };
          store.put(record);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
}

export async function idbGetTracksForDatabase(databaseId: string): Promise<StoredVaultTrack[]> {
  const db = await openVaultDb();
  if (!db || !databaseId) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_TRACKS, 'readonly');
      const index = tx.objectStore(STORE_TRACKS).index('by_databaseId');
      const req = index.getAll(IDBKeyRange.only(databaseId));
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function idbSavePlaylists(playlists: Playlist[]): Promise<void> {
  const db = await openVaultDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_PLAYLISTS, 'readwrite');
      const store = tx.objectStore(STORE_PLAYLISTS);
      for (const pl of playlists) {
        if (pl?.id) store.put(pl);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function idbGetAllPlaylists(): Promise<Playlist[]> {
  const db = await openVaultDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PLAYLISTS, 'readonly');
      const req = tx.objectStore(STORE_PLAYLISTS).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function getVaultSummary(): Promise<{
  databaseCount: number;
  trackCount: number;
  playlistCount: number;
}> {
  const db = await openVaultDb();
  if (!db) {
    return { databaseCount: 0, trackCount: 0, playlistCount: 0 };
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction([STORE_DATABASES, STORE_TRACKS, STORE_PLAYLISTS], 'readonly');
      const dbCountReq = tx.objectStore(STORE_DATABASES).count();
      const trackCountReq = tx.objectStore(STORE_TRACKS).count();
      const playlistCountReq = tx.objectStore(STORE_PLAYLISTS).count();
      let databaseCount = 0;
      let trackCount = 0;
      let playlistCount = 0;
      dbCountReq.onsuccess = () => {
        databaseCount = dbCountReq.result || 0;
      };
      trackCountReq.onsuccess = () => {
        trackCount = trackCountReq.result || 0;
      };
      playlistCountReq.onsuccess = () => {
        playlistCount = playlistCountReq.result || 0;
      };
      tx.oncomplete = () => resolve({ databaseCount, trackCount, playlistCount });
      tx.onerror = () => resolve({ databaseCount, trackCount, playlistCount });
    } catch {
      resolve({ databaseCount: 0, trackCount: 0, playlistCount: 0 });
    }
  });
}

const SAVED_PLAYLIST_TRACKS_CACHE_KEY = 'showdrive_saved_playlist_tracks_v1';

export function readCachedPlaylistTracks(playlistId: string): MediaTrack[] {
  if (typeof window === 'undefined' || !playlistId) return [];
  try {
    const raw = window.localStorage.getItem(SAVED_PLAYLIST_TRACKS_CACHE_KEY);
    if (!raw) return [];
    const map = JSON.parse(raw) as Record<string, MediaTrack[]>;
    return Array.isArray(map?.[playlistId]) ? map[playlistId] : [];
  } catch {
    return [];
  }
}

export function writeCachedPlaylistTracks(playlistId: string, tracks: MediaTrack[]): void {
  if (typeof window === 'undefined' || !playlistId) return;
  try {
    const raw = window.localStorage.getItem(SAVED_PLAYLIST_TRACKS_CACHE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, MediaTrack[]>) : {};
    map[playlistId] = tracks.slice(0, 500);
    window.localStorage.setItem(SAVED_PLAYLIST_TRACKS_CACHE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota limits
  }
}

