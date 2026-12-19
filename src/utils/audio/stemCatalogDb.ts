/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Persistent On-Device Stem Vault & Catalog (IndexedDB) for ShowDrive Live.
 *
 * Stores separated 5-stem Studio AI audio locally in the host's browser using compact
 * 16-bit stereo PCM (50% smaller than Float32 with CD-quality 44.1 kHz fidelity)
 * while maintaining a fast, lightweight, searchable metadata catalog that links every
 * generated stem back to its original track with unique identifiers.
 *
 * Strict BYOM compliance: all stem audio & catalog metadata stay private on the host's
 * own browser/device and are never uploaded or shared across user accounts.
 */

import { STEM_LIST, StemId } from './stemSeparationEngine';
import { SeparatedAiStemBuffers, primeCachedAiStems } from './aiStemSeparator';

export const STEM_SHORT_CODES: Record<StemId, string> = {
  vocals: 'VOC',
  drums: 'DRM',
  bass: 'BSS',
  guitars: 'GTR',
  keyboards: 'KEY',
};

export interface CatalogedStemItem {
  /** Unique identifier for this individual stem, e.g. "STEM-A4F2-VOC" */
  stemRecordId: string;
  stemId: StemId;
  code: string;
  label: string;
  /** Human-readable catalog slug linking stem type to original track */
  slug: string;
}

export interface SavedStemCatalogEntry {
  /** Human-readable unique pack identifier, e.g. "STEM-A4F2" */
  id: string;
  /** Stable lookup key matching DjDualDeckStudio's trackStemKey (filename::duration or trackId) */
  cacheKey: string;
  /** Identifier of the original track in the host's DJ crate/library */
  originalTrackId: string;
  /** Original audio file name on disk, if available */
  originalFileName?: string;
  title: string;
  artist: string;
  genre?: string;
  bpm?: number;
  musicalKey?: string;
  durationSec: number;
  sampleRate: number;
  backend: 'webgpu' | 'wasm';
  createdAt: number;
  updatedAt: number;
  tags: string[];
  notes: string;
  /** Total stored PCM audio byte footprint on device */
  storageBytes: number;
  /** Individual cataloged stem records linked back to the original track */
  stems: CatalogedStemItem[];
}

interface StoredStemPcmChannelPair {
  left: ArrayBuffer;  // Int16Array buffer
  right: ArrayBuffer; // Int16Array buffer
}

interface StoredStemAudioPayload {
  id: string;
  cacheKey: string;
  sampleRate: number;
  duration: number;
  length: number;
  backend: 'webgpu' | 'wasm';
  channels: Record<StemId, StoredStemPcmChannelPair>;
}

const DB_NAME = 'showdrive_stem_catalog_v1';
const DB_VERSION = 1;
const STORE_CATALOG = 'stem_catalog';
const STORE_AUDIO = 'stem_audio_blobs';

let dbPromise: Promise<IDBDatabase | null> | null = null;
const catalogListeners = new Set<() => void>();

export function subscribeToStemCatalog(listener: () => void): () => void {
  catalogListeners.add(listener);
  return () => {
    catalogListeners.delete(listener);
  };
}

function notifyStemCatalogChanged() {
  catalogListeners.forEach((fn) => {
    try {
      fn();
    } catch {}
  });
}

function openStemCatalogDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_CATALOG)) {
          const catalogStore = db.createObjectStore(STORE_CATALOG, { keyPath: 'id' });
          catalogStore.createIndex('cacheKey', 'cacheKey', { unique: false });
          catalogStore.createIndex('originalTrackId', 'originalTrackId', { unique: false });
          catalogStore.createIndex('createdAt', 'createdAt', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_AUDIO)) {
          db.createObjectStore(STORE_AUDIO, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

/**
 * Generates a short deterministic-yet-readable uppercase stem pack code (e.g. "STEM-7C4E")
 * from the track's cacheKey so re-saving the same track updates cleanly in place.
 */
export function buildStemPackId(cacheKey: string): string {
  let hash = 2166136261;
  for (let i = 0; i < cacheKey.length; i += 1) {
    hash ^= cacheKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const code = ((hash >>> 0) % 0xfffff).toString(36).toUpperCase().padStart(4, '0').slice(0, 4);
  return `STEM-${code}`;
}

export function buildTrackStemKey(track: {
  id: string;
  localFileName?: string;
  durationSec?: number;
  stemCacheKey?: string;
}): string {
  if (track.stemCacheKey) return track.stemCacheKey;
  return track.localFileName ? `${track.localFileName}::${track.durationSec || 0}` : track.id;
}

function float32ToInt16Buffer(input: Float32Array): ArrayBuffer {
  const out = new Int16Array(input.length);
  for (let i = 0; i < input.length; i += 1) {
    const s = Math.max(-1, Math.min(1, input[i]));
    out[i] = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
  }
  return out.buffer;
}

function int16BufferToFloat32(buffer: ArrayBuffer): Float32Array {
  const view = new Int16Array(buffer);
  const out = new Float32Array(view.length);
  for (let i = 0; i < view.length; i += 1) {
    const v = view[i];
    out[i] = v < 0 ? v / 0x8000 : v / 0x7fff;
  }
  return out;
}

function encodeStemBuffersToPayload(
  id: string,
  stems: SeparatedAiStemBuffers
): { payload: StoredStemAudioPayload; totalBytes: number } {
  let totalBytes = 0;
  const channels = {} as Record<StemId, StoredStemPcmChannelPair>;
  const refBuf = stems.buffers.vocals;

  STEM_LIST.forEach((meta) => {
    const buf = stems.buffers[meta.id];
    const leftData = buf.getChannelData(0);
    const rightData = buf.numberOfChannels > 1 ? buf.getChannelData(1) : leftData;
    const leftBuf = float32ToInt16Buffer(leftData);
    const rightBuf = float32ToInt16Buffer(rightData);
    totalBytes += leftBuf.byteLength + rightBuf.byteLength;
    channels[meta.id] = { left: leftBuf, right: rightBuf };
  });

  return {
    payload: {
      id,
      cacheKey: stems.cacheKey,
      sampleRate: stems.sampleRate,
      duration: stems.duration,
      length: refBuf.length,
      backend: stems.backend,
      channels,
    },
    totalBytes,
  };
}

function decodePayloadToStemBuffers(
  payload: StoredStemAudioPayload,
  audioCtx: AudioContext
): SeparatedAiStemBuffers {
  const buffers = {} as Record<StemId, AudioBuffer>;

  STEM_LIST.forEach((meta) => {
    const pair = payload.channels[meta.id];
    const left = int16BufferToFloat32(pair.left);
    const right = int16BufferToFloat32(pair.right);
    const buf = audioCtx.createBuffer(2, left.length, payload.sampleRate);
    buf.getChannelData(0).set(left);
    buf.getChannelData(1).set(right);
    buffers[meta.id] = buf;
  });

  return {
    cacheKey: payload.cacheKey,
    sampleRate: payload.sampleRate,
    duration: payload.duration,
    backend: payload.backend,
    buffers,
  };
}

export async function listStemCatalogEntries(): Promise<SavedStemCatalogEntry[]> {
  const db = await openStemCatalogDb();
  if (!db) return [];

  return new Promise<SavedStemCatalogEntry[]>((resolve) => {
    try {
      const tx = db.transaction(STORE_CATALOG, 'readonly');
      const store = tx.objectStore(STORE_CATALOG);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = (req.result as SavedStemCatalogEntry[]) || [];
        list.sort((a, b) => b.updatedAt - a.updatedAt);
        resolve(list);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function getStemCatalogEntryByCacheKey(
  cacheKey: string
): Promise<SavedStemCatalogEntry | null> {
  const db = await openStemCatalogDb();
  if (!db) return null;

  return new Promise<SavedStemCatalogEntry | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_CATALOG, 'readonly');
      const idx = tx.objectStore(STORE_CATALOG).index('cacheKey');
      const req = idx.get(cacheKey);
      req.onsuccess = () => resolve((req.result as SavedStemCatalogEntry) || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function getStemCatalogEntryById(
  id: string
): Promise<SavedStemCatalogEntry | null> {
  const db = await openStemCatalogDb();
  if (!db) return null;

  return new Promise<SavedStemCatalogEntry | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_CATALOG, 'readonly');
      const req = tx.objectStore(STORE_CATALOG).get(id);
      req.onsuccess = () => resolve((req.result as SavedStemCatalogEntry) || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveSeparatedStemsToCatalog(params: {
  stems: SeparatedAiStemBuffers;
  originalTrackId: string;
  originalFileName?: string;
  title: string;
  artist: string;
  genre?: string;
  bpm?: number;
  musicalKey?: string;
  tags?: string[];
  notes?: string;
}): Promise<SavedStemCatalogEntry> {
  const db = await openStemCatalogDb();
  if (!db) {
    throw new Error('Browser IndexedDB storage is unavailable in this session.');
  }

  const existing = await getStemCatalogEntryByCacheKey(params.stems.cacheKey);
  const id = existing?.id || buildStemPackId(params.stems.cacheKey);
  const now = Date.now();
  const baseSlug = slugify(`${params.artist || 'unknown'}-${params.title || 'track'}`) || id.toLowerCase();

  const stemItems: CatalogedStemItem[] = STEM_LIST.map((meta) => {
    const code = STEM_SHORT_CODES[meta.id];
    return {
      stemRecordId: `${id}-${code}`,
      stemId: meta.id,
      code,
      label: meta.label,
      slug: `${baseSlug}__${meta.id}`,
    };
  });

  const { payload, totalBytes } = encodeStemBuffersToPayload(id, params.stems);

  const entry: SavedStemCatalogEntry = {
    id,
    cacheKey: params.stems.cacheKey,
    originalTrackId: params.originalTrackId,
    originalFileName: params.originalFileName || existing?.originalFileName,
    title: params.title || existing?.title || 'Untitled Track',
    artist: params.artist || existing?.artist || 'Unknown Artist',
    genre: params.genre ?? existing?.genre,
    bpm: params.bpm ?? existing?.bpm,
    musicalKey: params.musicalKey ?? existing?.musicalKey,
    durationSec: Math.round(params.stems.duration),
    sampleRate: params.stems.sampleRate,
    backend: params.stems.backend,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
    tags: params.tags ?? existing?.tags ?? [],
    notes: params.notes ?? existing?.notes ?? '',
    storageBytes: totalBytes,
    stems: stemItems,
  };

  await new Promise<void>((resolve, reject) => {
    try {
      const tx = db.transaction([STORE_CATALOG, STORE_AUDIO], 'readwrite');
      tx.objectStore(STORE_CATALOG).put(entry);
      tx.objectStore(STORE_AUDIO).put(payload);
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(tx.error || new Error('Failed to save separated stems to local Stem Vault.'));
      tx.onabort = () =>
        reject(
          tx.error ||
            new Error('Local browser storage quota reached while saving stems. Delete unused stem packs to free space.')
        );
    } catch (err) {
      reject(err);
    }
  });

  // Prime in-memory LRU cache immediately too
  primeCachedAiStems(params.stems);
  notifyStemCatalogChanged();
  return entry;
}

export async function loadSeparatedStemsFromCatalog(
  idOrCacheKey: string,
  audioCtx: AudioContext
): Promise<{ entry: SavedStemCatalogEntry; stems: SeparatedAiStemBuffers } | null> {
  const db = await openStemCatalogDb();
  if (!db) return null;

  let entry = await getStemCatalogEntryById(idOrCacheKey);
  if (!entry) {
    entry = await getStemCatalogEntryByCacheKey(idOrCacheKey);
  }
  if (!entry) return null;

  const payload = await new Promise<StoredStemAudioPayload | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_AUDIO, 'readonly');
      const req = tx.objectStore(STORE_AUDIO).get(entry!.id);
      req.onsuccess = () => resolve((req.result as StoredStemAudioPayload) || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  if (!payload) return null;

  const stems = decodePayloadToStemBuffers(payload, audioCtx);
  primeCachedAiStems(stems);
  return { entry, stems };
}

export async function updateStemCatalogMetadata(
  id: string,
  patch: Partial<Pick<SavedStemCatalogEntry, 'title' | 'artist' | 'bpm' | 'musicalKey' | 'genre' | 'tags' | 'notes'>>
): Promise<SavedStemCatalogEntry | null> {
  const db = await openStemCatalogDb();
  if (!db) return null;

  const existing = await getStemCatalogEntryById(id);
  if (!existing) return null;

  const updated: SavedStemCatalogEntry = {
    ...existing,
    ...patch,
    updatedAt: Date.now(),
  };

  await new Promise<void>((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_CATALOG, 'readwrite');
      tx.objectStore(STORE_CATALOG).put(updated);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed to update stem metadata.'));
    } catch (err) {
      reject(err);
    }
  });

  notifyStemCatalogChanged();
  return updated;
}

export async function deleteStemCatalogEntry(id: string): Promise<void> {
  const db = await openStemCatalogDb();
  if (!db) return;

  await new Promise<void>((resolve, reject) => {
    try {
      const tx = db.transaction([STORE_CATALOG, STORE_AUDIO], 'readwrite');
      tx.objectStore(STORE_CATALOG).delete(id);
      tx.objectStore(STORE_AUDIO).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed to delete saved stem pack.'));
    } catch (err) {
      reject(err);
    }
  });

  notifyStemCatalogChanged();
}

export function formatStorageBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb < 1) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  return `${mb.toFixed(1)} MB`;
}

/**
 * Fast multi-token search across stem pack IDs, individual stem IDs (e.g. STEM-XXXX-VOC),
 * original track title/artist/filename/ID, stem types (vocals/acapella/drums/bass/guitars/keyboards),
 * BPM, key, tags, and host notes.
 */
export function searchStemCatalog(
  entries: SavedStemCatalogEntry[],
  query: string,
  stemFilter: 'all' | StemId = 'all'
): SavedStemCatalogEntry[] {
  const trimmed = query.trim().toLowerCase();
  const tokens = trimmed ? trimmed.split(/\s+/).filter(Boolean) : [];

  return entries.filter((entry) => {
    if (stemFilter !== 'all' && !entry.stems.some((s) => s.stemId === stemFilter)) {
      return false;
    }
    if (tokens.length === 0) return true;

    const stemHaystack = entry.stems
      .map((s) => `${s.stemRecordId} ${s.stemId} ${s.code} ${s.label} ${s.slug}`)
      .join(' ');

    const haystack = [
      entry.id,
      entry.originalTrackId,
      entry.originalFileName || '',
      entry.title,
      entry.artist,
      entry.genre || '',
      entry.bpm ? `${entry.bpm} bpm` : '',
      entry.musicalKey || '',
      entry.backend,
      entry.tags.join(' '),
      entry.notes,
      stemHaystack,
      // Common DJ synonyms so searching "acapella" or "instrumental" finds saved stem packs
      'acapella instrumental backing karaoke stems',
    ]
      .join(' ')
      .toLowerCase();

    return tokens.every((tok) => haystack.includes(tok));
  });
}
