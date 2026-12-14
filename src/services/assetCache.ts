import { SoundPadAssignment, TriviaQuestion, TriviaTopic, EraTarget } from '../types';
import { TRIVIA_DATABASE } from '../data/triviaPacks';
import { safeFetchJson } from '../utils/apiHelper';

export const ASSET_CACHE_DB_NAME = 'crowdpilot_asset_cache';
export const ASSET_CACHE_DB_VERSION = 1;
export const ASSET_CACHE_SCHEMA_VERSION = '1.0.0';

export const STORE_UI_ICONS = 'ui_icons';
export const STORE_TRIVIA_DEFINITIONS = 'trivia_definitions';
export const STORE_SOUND_PAD_METADATA = 'sound_pad_metadata';

const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours for static definitions & icons

export interface CachedUiIconEntry {
  id: string;
  label: string;
  category: 'navigation' | 'karaoke' | 'dj' | 'games' | 'trivia' | 'soundpad' | 'remote';
  glyph?: string;
  svgPath?: string;
  svgViewBox?: string;
  dataUrl?: string;
  version: string;
  cachedAt: number;
  ttlMs: number;
}

export interface TriviaTopicMeta {
  id: TriviaTopic;
  label: string;
  icon: string;
  color: string;
}

export interface TriviaEraMeta {
  id: EraTarget;
  label: string;
}

export interface CachedTriviaEntry {
  key: string;
  questions: TriviaQuestion[];
  topicsMeta?: TriviaTopicMeta[];
  erasMeta?: TriviaEraMeta[];
  version: string;
  cachedAt: number;
  ttlMs: number;
}

export interface CachedSoundPadEntry {
  key: string;
  pads: SoundPadAssignment[];
  version: string;
  cachedAt: number;
  ttlMs: number;
}

export interface AssetCacheStats {
  indexedDbSupported: boolean;
  l1Hits: number;
  idbHits: number;
  networkFetches: number;
  networkRequestsAvoided: number;
  counts: {
    uiIcons: number;
    triviaDefinitions: number;
    soundPadMetadata: number;
  };
}

export const STATIC_TRIVIA_TOPICS_META: TriviaTopicMeta[] = [
  { id: 'music', label: 'Music Hits', icon: '🎵', color: 'from-pink-500 to-rose-600' },
  { id: 'movies', label: 'Movies & Cinema', icon: '🎬', color: 'from-amber-500 to-orange-600' },
  { id: 'pop_trivia', label: 'Pop Culture', icon: '⚡', color: 'from-purple-500 to-indigo-600' },
  { id: 'netflix_series', label: 'Netflix Shows', icon: '🍿', color: 'from-red-600 to-rose-700' },
  { id: 'tv_series', label: 'Iconic TV', icon: '📺', color: 'from-cyan-500 to-blue-600' },
  { id: 'eras', label: 'Era Decades', icon: '⏳', color: 'from-emerald-500 to-teal-600' },
];

export const STATIC_TRIVIA_ERAS_META: TriviaEraMeta[] = [
  { id: 'all', label: 'All Eras' },
  { id: '70s_80s', label: '70s & 80s Classics' },
  { id: '90s_00s', label: '90s & 2000s Millennials' },
  { id: '2010s_2020s', label: '2010s & 2020s Gen-Z' },
];

export const DEFAULT_SOUND_PAD_METADATA: SoundPadAssignment[] = [
  { id: 'pad_1', label: 'Air Horn', icon: '🎺', color: 'from-amber-500 to-orange-600', description: 'DJ Reggaeton Drop', soundType: 'synth', synthSoundId: 'airhorn', assignedAt: 0 },
  { id: 'pad_2', label: 'Scratch', icon: '💿', color: 'from-fuchsia-600 to-pink-600', description: 'Vinyl Rewind', soundType: 'synth', synthSoundId: 'scratch', assignedAt: 0 },
  { id: 'pad_3', label: 'Crowd Roar', icon: '👏', color: 'from-emerald-500 to-teal-600', description: 'Applause Swell', soundType: 'synth', synthSoundId: 'cheer', assignedAt: 0 },
  { id: 'pad_4', label: 'Wrong Buzz', icon: '❌', color: 'from-red-600 to-rose-700', description: 'Game Buzzer', soundType: 'synth', synthSoundId: 'buzzer', assignedAt: 0 },
  { id: 'pad_5', label: 'Correct Ding', icon: '✨', color: 'from-cyan-500 to-blue-600', description: 'Trivia Point', soundType: 'synth', synthSoundId: 'ding', assignedAt: 0 },
  { id: 'pad_6', label: 'Drumroll', icon: '🥁', color: 'from-purple-600 to-indigo-600', description: 'Suspense Build', soundType: 'synth', synthSoundId: 'drumroll', assignedAt: 0 },
  { id: 'pad_7', label: 'Fanfare', icon: '🏆', color: 'from-yellow-400 to-amber-600', description: 'Winner Anthem', soundType: 'synth', synthSoundId: 'fanfare', assignedAt: 0 },
  { id: 'pad_8', label: 'Urgent Tick', icon: '⏱️', color: 'from-violet-600 to-purple-800', description: 'Countdown Beat', soundType: 'synth', synthSoundId: 'clock', assignedAt: 0 },
];

const FREQUENT_UI_ICONS: Array<Omit<CachedUiIconEntry, 'version' | 'cachedAt' | 'ttlMs'>> = [
  {
    id: 'mic',
    label: 'Microphone / Karaoke',
    category: 'karaoke',
    glyph: '🎤',
    svgViewBox: '0 0 24 24',
    svgPath: 'M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3ZM19 10v2a7 7 0 0 1-14 0v-2M12 19v3',
  },
  {
    id: 'disc',
    label: 'DJ Turntable / Vinyl',
    category: 'dj',
    glyph: '💿',
    svgViewBox: '0 0 24 24',
    svgPath: 'M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm0 13a3 3 0 1 1 3-3 3 3 0 0 1-3 3Z',
  },
  {
    id: 'music',
    label: 'Music Track',
    category: 'dj',
    glyph: '🎵',
    svgViewBox: '0 0 24 24',
    svgPath: 'M9 18V5l12-2v13M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3Zm12-2a3 3 0 1 1-3-3 3 3 0 0 1 3 3Z',
  },
  {
    id: 'video',
    label: 'Music Video',
    category: 'karaoke',
    glyph: '🎬',
    svgViewBox: '0 0 24 24',
    svgPath: 'm22 8-6 4 6 4V8ZM14 6H4a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2Z',
  },
  {
    id: 'trophy',
    label: 'Trophy / Winner',
    category: 'games',
    glyph: '🏆',
    svgViewBox: '0 0 24 24',
    svgPath: 'M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22M18 2H6v7a6 6 0 0 0 12 0V2Z',
  },
  {
    id: 'zap',
    label: 'Trivia / Speed Trap',
    category: 'trivia',
    glyph: '⚡',
    svgViewBox: '0 0 24 24',
    svgPath: 'M13 2 3 14h9l-1 8 10-12h-9l1-8Z',
  },
  {
    id: 'volume',
    label: 'Soundboard Audio',
    category: 'soundpad',
    glyph: '🔊',
    svgViewBox: '0 0 24 24',
    svgPath: 'M11 5 6 9H2v6h4l5 4V5ZM15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14',
  },
  {
    id: 'sliders',
    label: 'Mixer & FX Controls',
    category: 'dj',
    glyph: '🎚️',
    svgViewBox: '0 0 24 24',
    svgPath: 'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M2 14h4M10 8h4M18 16h4',
  },
  {
    id: 'sparkles',
    label: 'FX Highlight',
    category: 'soundpad',
    glyph: '✨',
    svgViewBox: '0 0 24 24',
    svgPath: 'm12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z',
  },
  {
    id: 'clock',
    label: 'Countdown Timer',
    category: 'trivia',
    glyph: '⏱️',
    svgViewBox: '0 0 24 24',
    svgPath: 'M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm0 4v6l4 2',
  },
  {
    id: 'tv',
    label: 'Stage Screen / TV',
    category: 'navigation',
    glyph: '📺',
    svgViewBox: '0 0 24 24',
    svgPath: 'M2 7h20v13H2zM17 2l-5 5-5-5',
  },
  {
    id: 'wheel',
    label: 'Prize Wheel',
    category: 'games',
    glyph: '🎡',
    svgViewBox: '0 0 24 24',
    svgPath: 'M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm0 0v20M2 12h20',
  },
  {
    id: 'balloon',
    label: '12 Balloons Game',
    category: 'games',
    glyph: '🎈',
    svgViewBox: '0 0 24 24',
    svgPath: 'M12 2a6 6 0 0 0-6 6c0 4 3 7 6 9 3-2 6-5 6-9a6 6 0 0 0-6-6Zm0 15v5',
  },
  {
    id: 'airhorn',
    label: 'Air Horn Drop',
    category: 'soundpad',
    glyph: '🎺',
  },
  {
    id: 'cheer',
    label: 'Crowd Roar',
    category: 'soundpad',
    glyph: '👏',
  },
  {
    id: 'buzzer',
    label: 'Wrong Buzz',
    category: 'soundpad',
    glyph: '❌',
  },
  {
    id: 'drumroll',
    label: 'Drumroll',
    category: 'soundpad',
    glyph: '🥁',
  },
  {
    id: 'trivia_movies',
    label: 'Movies & Cinema',
    category: 'trivia',
    glyph: '🎬',
  },
  {
    id: 'trivia_netflix',
    label: 'Netflix Shows',
    category: 'trivia',
    glyph: '🍿',
  },
  {
    id: 'trivia_eras',
    label: 'Era Decades',
    category: 'trivia',
    glyph: '⏳',
  },
];

function isFresh(cachedAt: number, ttlMs: number, version: string): boolean {
  if (version !== ASSET_CACHE_SCHEMA_VERSION) return false;
  return Date.now() - cachedAt < ttlMs;
}

class ClientAssetCacheService {
  private dbPromise: Promise<IDBDatabase | null> | null = null;
  private l1Icons = new Map<string, CachedUiIconEntry>();
  private l1Trivia = new Map<string, CachedTriviaEntry>();
  private l1SoundPads = new Map<string, CachedSoundPadEntry>();
  private pendingRequests = new Map<string, Promise<unknown>>();
  private warmingPromise: Promise<void> | null = null;

  private metrics = {
    l1Hits: 0,
    idbHits: 0,
    networkFetches: 0,
    networkRequestsAvoided: 0,
  };

  private isIndexedDbSupported(): boolean {
    return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
  }

  private openDatabase(): Promise<IDBDatabase | null> {
    if (!this.isIndexedDbSupported()) {
      return Promise.resolve(null);
    }

    if (this.dbPromise) {
      return this.dbPromise;
    }

    this.dbPromise = new Promise((resolve) => {
      try {
        const request = window.indexedDB.open(ASSET_CACHE_DB_NAME, ASSET_CACHE_DB_VERSION);

        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(STORE_UI_ICONS)) {
            db.createObjectStore(STORE_UI_ICONS, { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains(STORE_TRIVIA_DEFINITIONS)) {
            db.createObjectStore(STORE_TRIVIA_DEFINITIONS, { keyPath: 'key' });
          }
          if (!db.objectStoreNames.contains(STORE_SOUND_PAD_METADATA)) {
            db.createObjectStore(STORE_SOUND_PAD_METADATA, { keyPath: 'key' });
          }
        };

        request.onsuccess = () => {
          const db = request.result;
          db.onversionchange = () => {
            db.close();
            this.dbPromise = null;
          };
          resolve(db);
        };

        request.onerror = () => {
          console.warn('[AssetCache] IndexedDB open failed, falling back to L1 memory cache:', request.error);
          this.dbPromise = null;
          resolve(null);
        };
      } catch (err) {
        console.warn('[AssetCache] IndexedDB unavailable:', err);
        this.dbPromise = null;
        resolve(null);
      }
    });

    return this.dbPromise;
  }

  private async idbGet<T>(storeName: string, key: string): Promise<T | null> {
    const db = await this.openDatabase();
    if (!db) return null;

    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const req = store.get(key);
        req.onsuccess = () => resolve((req.result as T) ?? null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  private async idbGetAll<T>(storeName: string): Promise<T[]> {
    const db = await this.openDatabase();
    if (!db) return [];

    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const req = store.getAll();
        req.onsuccess = () => resolve((req.result as T[]) || []);
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  }

  private async idbPut<T>(storeName: string, record: T): Promise<void> {
    const db = await this.openDatabase();
    if (!db) return;

    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        store.put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  private async idbPutMany<T>(storeName: string, records: T[]): Promise<void> {
    if (records.length === 0) return;
    const db = await this.openDatabase();
    if (!db) return;

    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        for (const rec of records) {
          store.put(rec);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  private async idbCount(storeName: string): Promise<number> {
    const db = await this.openDatabase();
    if (!db) return 0;

    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const req = store.count();
        req.onsuccess = () => resolve(req.result || 0);
        req.onerror = () => resolve(0);
      } catch {
        resolve(0);
      }
    });
  }

  private deduplicate<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const existing = this.pendingRequests.get(key) as Promise<T> | undefined;
    if (existing) {
      this.metrics.networkRequestsAvoided += 1;
      return existing;
    }

    const promise = fn().finally(() => {
      this.pendingRequests.delete(key);
    });
    this.pendingRequests.set(key, promise);
    return promise;
  }

  // =========================================================================
  // 1. UI ICONS CACHING
  // =========================================================================

  public async warmUiIcons(): Promise<CachedUiIconEntry[]> {
    const existingAll = await this.idbGetAll<CachedUiIconEntry>(STORE_UI_ICONS);
    const freshExisting = existingAll.filter((icon) => isFresh(icon.cachedAt, icon.ttlMs, icon.version));

    if (freshExisting.length >= FREQUENT_UI_ICONS.length) {
      for (const item of freshExisting) {
        this.l1Icons.set(item.id, item);
      }
      this.metrics.idbHits += 1;
      return freshExisting;
    }

    const now = Date.now();
    const entries: CachedUiIconEntry[] = FREQUENT_UI_ICONS.map((icon) => ({
      ...icon,
      version: ASSET_CACHE_SCHEMA_VERSION,
      cachedAt: now,
      ttlMs: DEFAULT_TTL_MS,
    }));

    for (const entry of entries) {
      this.l1Icons.set(entry.id, entry);
    }
    await this.idbPutMany(STORE_UI_ICONS, entries);
    return entries;
  }

  public getUiIconSync(id: string): CachedUiIconEntry | null {
    const cached = this.l1Icons.get(id);
    if (cached && isFresh(cached.cachedAt, cached.ttlMs, cached.version)) {
      this.metrics.l1Hits += 1;
      return cached;
    }
    const staticDef = FREQUENT_UI_ICONS.find((icon) => icon.id === id);
    if (!staticDef) return null;
    const entry: CachedUiIconEntry = {
      ...staticDef,
      version: ASSET_CACHE_SCHEMA_VERSION,
      cachedAt: Date.now(),
      ttlMs: DEFAULT_TTL_MS,
    };
    this.l1Icons.set(id, entry);
    return entry;
  }

  public async getUiIcon(id: string): Promise<CachedUiIconEntry | null> {
    const l1 = this.l1Icons.get(id);
    if (l1 && isFresh(l1.cachedAt, l1.ttlMs, l1.version)) {
      this.metrics.l1Hits += 1;
      this.metrics.networkRequestsAvoided += 1;
      return l1;
    }

    const fromDb = await this.idbGet<CachedUiIconEntry>(STORE_UI_ICONS, id);
    if (fromDb && isFresh(fromDb.cachedAt, fromDb.ttlMs, fromDb.version)) {
      this.l1Icons.set(id, fromDb);
      this.metrics.idbHits += 1;
      this.metrics.networkRequestsAvoided += 1;
      return fromDb;
    }

    const staticDef = FREQUENT_UI_ICONS.find((icon) => icon.id === id);
    if (staticDef) {
      const entry: CachedUiIconEntry = {
        ...staticDef,
        version: ASSET_CACHE_SCHEMA_VERSION,
        cachedAt: Date.now(),
        ttlMs: DEFAULT_TTL_MS,
      };
      this.l1Icons.set(id, entry);
      await this.idbPut(STORE_UI_ICONS, entry);
      return entry;
    }

    return null;
  }

  public async getCachedRemoteIconDataUrl(url: string): Promise<string> {
    const cacheKey = `remote:${url}`;
    const l1 = this.l1Icons.get(cacheKey);
    if (l1?.dataUrl && isFresh(l1.cachedAt, l1.ttlMs, l1.version)) {
      this.metrics.l1Hits += 1;
      this.metrics.networkRequestsAvoided += 1;
      return l1.dataUrl;
    }

    const fromDb = await this.idbGet<CachedUiIconEntry>(STORE_UI_ICONS, cacheKey);
    if (fromDb?.dataUrl && isFresh(fromDb.cachedAt, fromDb.ttlMs, fromDb.version)) {
      this.l1Icons.set(cacheKey, fromDb);
      this.metrics.idbHits += 1;
      this.metrics.networkRequestsAvoided += 1;
      return fromDb.dataUrl;
    }

    return this.deduplicate(cacheKey, async () => {
      try {
        this.metrics.networkFetches += 1;
        const response = await fetch(url);
        if (!response.ok) return url;
        const blob = await response.blob();
        const dataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : url);
          reader.onerror = () => resolve(url);
          reader.readAsDataURL(blob);
        });

        const entry: CachedUiIconEntry = {
          id: cacheKey,
          label: url,
          category: 'remote',
          dataUrl,
          version: ASSET_CACHE_SCHEMA_VERSION,
          cachedAt: Date.now(),
          ttlMs: DEFAULT_TTL_MS,
        };
        this.l1Icons.set(cacheKey, entry);
        await this.idbPut(STORE_UI_ICONS, entry);
        return dataUrl;
      } catch {
        return url;
      }
    });
  }

  // =========================================================================
  // 2. STATIC TRIVIA DEFINITIONS CACHING
  // =========================================================================

  public async getTriviaMetadata(): Promise<{ topicsMeta: TriviaTopicMeta[]; erasMeta: TriviaEraMeta[] }> {
    const metaKey = 'trivia_metadata';
    const l1 = this.l1Trivia.get(metaKey);
    if (l1?.topicsMeta && l1?.erasMeta && isFresh(l1.cachedAt, l1.ttlMs, l1.version)) {
      this.metrics.l1Hits += 1;
      return { topicsMeta: l1.topicsMeta, erasMeta: l1.erasMeta };
    }

    const fromDb = await this.idbGet<CachedTriviaEntry>(STORE_TRIVIA_DEFINITIONS, metaKey);
    if (fromDb?.topicsMeta && fromDb?.erasMeta && isFresh(fromDb.cachedAt, fromDb.ttlMs, fromDb.version)) {
      this.l1Trivia.set(metaKey, fromDb);
      this.metrics.idbHits += 1;
      return { topicsMeta: fromDb.topicsMeta, erasMeta: fromDb.erasMeta };
    }

    const record: CachedTriviaEntry = {
      key: metaKey,
      questions: [],
      topicsMeta: STATIC_TRIVIA_TOPICS_META,
      erasMeta: STATIC_TRIVIA_ERAS_META,
      version: ASSET_CACHE_SCHEMA_VERSION,
      cachedAt: Date.now(),
      ttlMs: DEFAULT_TTL_MS,
    };
    this.l1Trivia.set(metaKey, record);
    await this.idbPut(STORE_TRIVIA_DEFINITIONS, record);
    return { topicsMeta: STATIC_TRIVIA_TOPICS_META, erasMeta: STATIC_TRIVIA_ERAS_META };
  }

  private filterQuestions(questions: TriviaQuestion[], topic?: TriviaTopic | 'all', era?: EraTarget): TriviaQuestion[] {
    let filtered = questions;
    if (topic && topic !== 'all') {
      filtered = filtered.filter((q) => q.topic === topic);
    }
    if (era && era !== 'all') {
      filtered = filtered.filter((q) => q.era === era || q.era === 'all');
    }
    return filtered;
  }

  public async getTriviaQuestions(
    topic: TriviaTopic | 'all' = 'all',
    era: EraTarget = 'all'
  ): Promise<TriviaQuestion[]> {
    const packKey = `trivia:${topic}:${era}`;

    // 1. Check L1 exact match
    const l1Exact = this.l1Trivia.get(packKey);
    if (l1Exact && isFresh(l1Exact.cachedAt, l1Exact.ttlMs, l1Exact.version)) {
      this.metrics.l1Hits += 1;
      this.metrics.networkRequestsAvoided += 1;
      return l1Exact.questions;
    }

    // 2. Check L1 master pack ('trivia:all:all') to avoid extra fetches when filtering
    const l1Master = this.l1Trivia.get('trivia:all:all');
    if (l1Master && isFresh(l1Master.cachedAt, l1Master.ttlMs, l1Master.version)) {
      this.metrics.l1Hits += 1;
      this.metrics.networkRequestsAvoided += 1;
      return this.filterQuestions(l1Master.questions, topic, era);
    }

    // 3. Check IndexedDB exact match or master pack
    const idbExact = await this.idbGet<CachedTriviaEntry>(STORE_TRIVIA_DEFINITIONS, packKey);
    if (idbExact && isFresh(idbExact.cachedAt, idbExact.ttlMs, idbExact.version)) {
      this.l1Trivia.set(packKey, idbExact);
      this.metrics.idbHits += 1;
      this.metrics.networkRequestsAvoided += 1;
      return idbExact.questions;
    }

    const idbMaster = await this.idbGet<CachedTriviaEntry>(STORE_TRIVIA_DEFINITIONS, 'trivia:all:all');
    if (idbMaster && isFresh(idbMaster.cachedAt, idbMaster.ttlMs, idbMaster.version)) {
      this.l1Trivia.set('trivia:all:all', idbMaster);
      this.metrics.idbHits += 1;
      this.metrics.networkRequestsAvoided += 1;
      return this.filterQuestions(idbMaster.questions, topic, era);
    }

    // 4. Fetch from API once (deduplicated) or seed from bundled static definitions
    return this.deduplicate(packKey, async () => {
      const params = new URLSearchParams();
      if (topic && topic !== 'all') params.set('topic', topic);
      if (era && era !== 'all') params.set('era', era);
      const query = params.toString();
      const url = `/api/trivia/questions${query ? `?${query}` : ''}`;

      this.metrics.networkFetches += 1;
      const res = await safeFetchJson<{ questions?: TriviaQuestion[] }>(url);
      const fetchedQuestions =
        res.ok && Array.isArray(res.data?.questions) && res.data.questions.length > 0
          ? res.data.questions
          : this.filterQuestions(TRIVIA_DATABASE, topic, era);

      const entry: CachedTriviaEntry = {
        key: packKey,
        questions: fetchedQuestions,
        version: ASSET_CACHE_SCHEMA_VERSION,
        cachedAt: Date.now(),
        ttlMs: DEFAULT_TTL_MS,
      };
      this.l1Trivia.set(packKey, entry);
      await this.idbPut(STORE_TRIVIA_DEFINITIONS, entry);
      return fetchedQuestions;
    });
  }

  // =========================================================================
  // 3. SOUND PAD METADATA CACHING
  // =========================================================================

  public getSoundPadsSync(): SoundPadAssignment[] {
    const l1 = this.l1SoundPads.get('room_sound_pads');
    if (l1 && l1.pads.length > 0 && isFresh(l1.cachedAt, l1.ttlMs, l1.version)) {
      this.metrics.l1Hits += 1;
      return l1.pads;
    }
    return DEFAULT_SOUND_PAD_METADATA;
  }

  public async getSoundPadMetadata(forceRefresh = false): Promise<SoundPadAssignment[]> {
    const key = 'room_sound_pads';

    if (!forceRefresh) {
      const l1 = this.l1SoundPads.get(key);
      if (l1 && l1.pads.length > 0 && isFresh(l1.cachedAt, l1.ttlMs, l1.version)) {
        this.metrics.l1Hits += 1;
        this.metrics.networkRequestsAvoided += 1;
        return l1.pads;
      }

      const fromDb = await this.idbGet<CachedSoundPadEntry>(STORE_SOUND_PAD_METADATA, key);
      if (fromDb && fromDb.pads.length > 0 && isFresh(fromDb.cachedAt, fromDb.ttlMs, fromDb.version)) {
        this.l1SoundPads.set(key, fromDb);
        this.metrics.idbHits += 1;
        this.metrics.networkRequestsAvoided += 1;
        return fromDb.pads;
      }
    }

    return this.deduplicate(key, async () => {
      this.metrics.networkFetches += 1;
      const res = await safeFetchJson<{ soundPads?: SoundPadAssignment[] }>('/api/soundpads');
      const pads =
        res.ok && Array.isArray(res.data?.soundPads) && res.data.soundPads.length > 0
          ? res.data.soundPads
          : DEFAULT_SOUND_PAD_METADATA;

      await this.saveSoundPadMetadata(pads);
      return pads;
    });
  }

  public async saveSoundPadMetadata(pads: SoundPadAssignment[]): Promise<void> {
    if (!Array.isArray(pads) || pads.length === 0) return;

    const key = 'room_sound_pads';
    const existing = this.l1SoundPads.get(key);
    if (
      existing &&
      existing.pads.length === pads.length &&
      existing.pads.every(
        (p, idx) =>
          p.id === pads[idx]?.id &&
          p.label === pads[idx]?.label &&
          p.icon === pads[idx]?.icon &&
          p.soundType === pads[idx]?.soundType &&
          p.assignedAt === pads[idx]?.assignedAt
      )
    ) {
      return;
    }

    const entry: CachedSoundPadEntry = {
      key,
      pads,
      version: ASSET_CACHE_SCHEMA_VERSION,
      cachedAt: Date.now(),
      ttlMs: DEFAULT_TTL_MS,
    };
    this.l1SoundPads.set(key, entry);
    await this.idbPut(STORE_SOUND_PAD_METADATA, entry);
  }

  // =========================================================================
  // 4. BOOTSTRAP WARMING & DIAGNOSTICS
  // =========================================================================

  public warmClientAssetCache(): Promise<void> {
    if (this.warmingPromise) {
      return this.warmingPromise;
    }

    this.warmingPromise = (async () => {
      try {
        await Promise.all([
          this.warmUiIcons(),
          this.getTriviaMetadata(),
          this.seedTriviaPackIfMissing(),
          this.getSoundPadMetadata(false),
        ]);
      } catch (err) {
        console.warn('[AssetCache] Warmup error:', err);
      } finally {
        this.warmingPromise = null;
      }
    })();

    return this.warmingPromise;
  }

  private async seedTriviaPackIfMissing(): Promise<void> {
    const masterKey = 'trivia:all:all';
    const existing = await this.idbGet<CachedTriviaEntry>(STORE_TRIVIA_DEFINITIONS, masterKey);
    if (existing && existing.questions.length > 0 && isFresh(existing.cachedAt, existing.ttlMs, existing.version)) {
      this.l1Trivia.set(masterKey, existing);
      this.metrics.idbHits += 1;
      this.metrics.networkRequestsAvoided += 1;
      return;
    }

    // Seed bundled static trivia definitions directly into IndexedDB with zero network overhead
    const entry: CachedTriviaEntry = {
      key: masterKey,
      questions: TRIVIA_DATABASE,
      topicsMeta: STATIC_TRIVIA_TOPICS_META,
      erasMeta: STATIC_TRIVIA_ERAS_META,
      version: ASSET_CACHE_SCHEMA_VERSION,
      cachedAt: Date.now(),
      ttlMs: DEFAULT_TTL_MS,
    };
    this.l1Trivia.set(masterKey, entry);
    await this.idbPut(STORE_TRIVIA_DEFINITIONS, entry);
  }

  public async getStats(): Promise<AssetCacheStats> {
    const [uiIcons, triviaDefinitions, soundPadMetadata] = await Promise.all([
      this.idbCount(STORE_UI_ICONS),
      this.idbCount(STORE_TRIVIA_DEFINITIONS),
      this.idbCount(STORE_SOUND_PAD_METADATA),
    ]);

    return {
      indexedDbSupported: this.isIndexedDbSupported(),
      l1Hits: this.metrics.l1Hits,
      idbHits: this.metrics.idbHits,
      networkFetches: this.metrics.networkFetches,
      networkRequestsAvoided: this.metrics.networkRequestsAvoided,
      counts: {
        uiIcons: Math.max(uiIcons, this.l1Icons.size),
        triviaDefinitions: Math.max(triviaDefinitions, this.l1Trivia.size),
        soundPadMetadata: Math.max(soundPadMetadata, this.l1SoundPads.size),
      },
    };
  }

  public async clearAll(): Promise<void> {
    this.l1Icons.clear();
    this.l1Trivia.clear();
    this.l1SoundPads.clear();

    const db = await this.openDatabase();
    if (!db) return;

    await Promise.all(
      [STORE_UI_ICONS, STORE_TRIVIA_DEFINITIONS, STORE_SOUND_PAD_METADATA].map(
        (storeName) =>
          new Promise<void>((resolve) => {
            try {
              const tx = db.transaction(storeName, 'readwrite');
              tx.objectStore(storeName).clear();
              tx.oncomplete = () => resolve();
              tx.onerror = () => resolve();
            } catch {
              resolve();
            }
          })
      )
    );
  }
}

export const assetCache = new ClientAssetCacheService();
