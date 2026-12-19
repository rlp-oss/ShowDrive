import type { RoomState, SongRequest, TriviaQuestion, WsMessage } from '../../types';
import { TRIVIA_DATABASE } from '../../data/triviaPacks';
import {
  getVaultSummary,
  idbGetAllDatabases,
  idbGetTracksForDatabase,
} from './localMediaVaultDb';

const DB_NAME = 'CrowdPilotOfflineResilienceV1';
const DB_VERSION = 1;
const STORE_OUTBOX = 'outbox';
const STORE_SNAPSHOTS = 'snapshots';

const NETWORK_CONFIG_STORAGE_KEY = 'crowdpilot_offline_network_config_v1';
const NETWORK_CONFIG_CHANNEL = 'crowdpilot_offline_network_cfg';
export const OFFLINE_ROOM_SYNC_CHANNEL = 'crowdpilot_offline_room_sync_v1';

export type VenueNetworkMode = 'cloud_resilient' | 'local_lan' | 'offline_standalone';

export interface OfflineNetworkConfig {
  networkMode: VenueNetworkMode;
  simulateOffline: boolean;
  lanServerUrl: string;
  routerSsid: string;
  routerPassword: string;
  routerSecurity: 'WPA' | 'nopass';
  showStageWifiQr: boolean;
  kioskPin: string;
  kioskAutoResetSec: number;
  lastPreGigPrepAt: number | null;
  storagePersisted: boolean;
  updatedAt: number;
}

export interface PersistentOutboxEntry {
  clientMutationId: string;
  actionType: WsMessage['type'];
  message: WsMessage;
  label: string;
  sourceRole: 'host' | 'guest' | 'kiosk';
  createdAt: number;
  retryCount: number;
  status: 'pending' | 'syncing' | 'failed';
  lastError?: string;
}

export interface OfflineSongbookEntry {
  id: string;
  title: string;
  artist: string;
  genre?: string;
  format?: string;
  source: 'local_vault' | 'venue_catalog' | 'starter_hits';
}

export interface PreGigReadinessStep {
  id: 'app_shell' | 'storage_persist' | 'game_packs' | 'media_songbook' | 'venue_snapshot';
  title: string;
  status: 'ready' | 'warning' | 'pending';
  metric: string;
  detail: string;
}

export interface PreGigReadinessReport {
  completedAt: number;
  allCriticalReady: boolean;
  cachedShellEntries: number;
  storagePersisted: boolean;
  storageUsageMb: number;
  storageQuotaMb: number;
  triviaQuestionCount: number;
  vaultTrackCount: number;
  songbookCount: number;
  steps: PreGigReadinessStep[];
}

export const DEFAULT_OFFLINE_NETWORK_CONFIG: OfflineNetworkConfig = {
  networkMode: 'cloud_resilient',
  simulateOffline: false,
  lanServerUrl: '',
  routerSsid: 'ShowDrive-Venue-WiFi',
  routerPassword: '',
  routerSecurity: 'WPA',
  showStageWifiQr: false,
  kioskPin: '1234',
  kioskAutoResetSec: 10,
  lastPreGigPrepAt: null,
  storagePersisted: false,
  updatedAt: 0,
};

function openOfflineDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
          const outbox = db.createObjectStore(STORE_OUTBOX, { keyPath: 'clientMutationId' });
          outbox.createIndex('by_createdAt', 'createdAt', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
          db.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

// --- CONFIG PERSISTENCE & CROSS-TAB SYNC ---

export function loadOfflineNetworkConfig(): OfflineNetworkConfig {
  if (typeof window === 'undefined') return { ...DEFAULT_OFFLINE_NETWORK_CONFIG };
  try {
    const raw = window.localStorage.getItem(NETWORK_CONFIG_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_OFFLINE_NETWORK_CONFIG };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_OFFLINE_NETWORK_CONFIG,
      ...parsed,
      kioskPin:
        typeof parsed.kioskPin === 'string' && /^\d{4,6}$/.test(parsed.kioskPin)
          ? parsed.kioskPin
          : DEFAULT_OFFLINE_NETWORK_CONFIG.kioskPin,
      kioskAutoResetSec:
        typeof parsed.kioskAutoResetSec === 'number' && parsed.kioskAutoResetSec >= 5 && parsed.kioskAutoResetSec <= 60
          ? parsed.kioskAutoResetSec
          : DEFAULT_OFFLINE_NETWORK_CONFIG.kioskAutoResetSec,
    };
  } catch {
    return { ...DEFAULT_OFFLINE_NETWORK_CONFIG };
  }
}

export function saveOfflineNetworkConfig(
  patch: Partial<OfflineNetworkConfig>
): OfflineNetworkConfig {
  const current = loadOfflineNetworkConfig();
  const next: OfflineNetworkConfig = {
    ...current,
    ...patch,
    updatedAt: Date.now(),
  };

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(NETWORK_CONFIG_STORAGE_KEY, JSON.stringify(next));
    } catch {}
    try {
      if ('BroadcastChannel' in window) {
        const bc = new BroadcastChannel(NETWORK_CONFIG_CHANNEL);
        bc.postMessage({ type: 'CONFIG_UPDATED', config: next });
        bc.close();
      }
    } catch {}
    try {
      window.dispatchEvent(new CustomEvent('crowdpilot:offline-config', { detail: next }));
    } catch {}
  }

  return next;
}

export function subscribeToOfflineNetworkConfig(
  listener: (config: OfflineNetworkConfig) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  const handleStorage = (e: StorageEvent) => {
    if (e.key === NETWORK_CONFIG_STORAGE_KEY) {
      listener(loadOfflineNetworkConfig());
    }
  };
  const handleCustom = (e: Event) => {
    const detail = (e as CustomEvent<OfflineNetworkConfig>).detail;
    listener(detail || loadOfflineNetworkConfig());
  };

  window.addEventListener('storage', handleStorage);
  window.addEventListener('crowdpilot:offline-config', handleCustom);

  let bc: BroadcastChannel | null = null;
  try {
    if ('BroadcastChannel' in window) {
      bc = new BroadcastChannel(NETWORK_CONFIG_CHANNEL);
      bc.onmessage = (event) => {
        if (event.data?.type === 'CONFIG_UPDATED' && event.data?.config) {
          listener(event.data.config as OfflineNetworkConfig);
        }
      };
    }
  } catch {}

  return () => {
    window.removeEventListener('storage', handleStorage);
    window.removeEventListener('crowdpilot:offline-config', handleCustom);
    if (bc) {
      try {
        bc.close();
      } catch {}
    }
  };
}

// --- STANDARD WIFI QR ENCODER (Step 1 of 2-Step Venue Wi-Fi QR) ---

function escapeWifiQrField(val: string): string {
  return val.replace(/([\\;,:"])/g, '\\$1');
}

export function buildWifiQrPayload(
  ssid: string,
  password: string,
  security: 'WPA' | 'nopass' = 'WPA'
): string {
  const safeSsid = escapeWifiQrField(ssid.trim() || 'ShowDrive-Venue-WiFi');
  if (security === 'nopass' || !password.trim()) {
    return `WIFI:T:nopass;S:${safeSsid};;`;
  }
  const safePass = escapeWifiQrField(password.trim());
  return `WIFI:T:WPA;S:${safeSsid};P:${safePass};;`;
}

export function resolveLocalGuestJoinUrl(config: OfflineNetworkConfig): string {
  const raw = config.lanServerUrl.trim().replace(/\/+$/, '');
  if (raw) {
    return `${raw}/?view=guest`;
  }
  if (typeof window !== 'undefined') {
    return `${window.location.origin}/?view=guest`;
  }
  return 'http://192.168.8.100:3000/?view=guest';
}

// --- PERSISTENT OUTBOX (INDEXEDDB) ---

const outboxListeners = new Set<(entries: PersistentOutboxEntry[]) => void>();

async function notifyOutboxSubscribers(): Promise<void> {
  if (outboxListeners.size === 0) return;
  const entries = await getAllOutboxEntries();
  outboxListeners.forEach((fn) => fn(entries));
}

export function subscribeToOutbox(listener: (entries: PersistentOutboxEntry[]) => void): () => void {
  outboxListeners.add(listener);
  void getAllOutboxEntries().then((entries) => listener(entries));
  return () => {
    outboxListeners.delete(listener);
  };
}

export function generateMutationId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `mut_${crypto.randomUUID()}`;
  }
  return `mut_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function describeMutationForUi(msg: WsMessage): string {
  switch (msg.type) {
    case 'SUBMIT_SONG':
      return `Song Request: ${msg.payload.songTitle} (${msg.payload.singerName})`;
    case 'UPVOTE_SONG':
      return 'Song Queue Upvote';
    case 'UPDATE_SONG_STATUS':
      return `Queue Status → ${msg.payload.status}`;
    case 'LOAD_TO_DECK':
      return `Load Deck: ${msg.payload.song?.songTitle || msg.payload.songId || 'Track'}`;
    case 'REORDER_QUEUE':
      return `Reorder Queue (${msg.payload.direction})`;
    case 'REMOVE_SONG':
      return 'Remove Song from Queue';
    case 'SUBMIT_ANSWER':
      return `Trivia Answer (${msg.payload.username})`;
    case 'START_TRIVIA':
      return `Start Trivia Round (${msg.payload.topic || 'Mix'})`;
    case 'REVEAL_ANSWER':
      return 'Reveal Trivia Answer';
    case 'VOTE_POLL':
      return 'Live Poll Vote';
    case 'START_POLL':
      return `Start Poll: ${msg.payload.question}`;
    case 'CLAIM_BINGO':
      return `Bingo Claim (${msg.payload.playerUsername})`;
    case 'SET_ANNOUNCEMENT':
      return `Stage Banner: ${msg.payload.text.slice(0, 32)}`;
    case 'SET_MODE':
      return `Stage Mode → ${msg.payload.mode}`;
    default:
      return msg.type.replace(/_/g, ' ').toLowerCase();
  }
}

export async function enqueueOutboxMutation(
  entry: Omit<PersistentOutboxEntry, 'retryCount' | 'status' | 'createdAt'> & {
    createdAt?: number;
  }
): Promise<PersistentOutboxEntry> {
  const fullEntry: PersistentOutboxEntry = {
    ...entry,
    createdAt: entry.createdAt ?? Date.now(),
    retryCount: 0,
    status: 'pending',
  };

  const db = await openOfflineDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_OUTBOX, 'readwrite');
        tx.objectStore(STORE_OUTBOX).put(fullEntry);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
  await notifyOutboxSubscribers();
  return fullEntry;
}

export async function getAllOutboxEntries(): Promise<PersistentOutboxEntry[]> {
  const db = await openOfflineDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_OUTBOX, 'readonly');
      const req = tx.objectStore(STORE_OUTBOX).getAll();
      req.onsuccess = () => {
        const list = Array.isArray(req.result) ? (req.result as PersistentOutboxEntry[]) : [];
        list.sort((a, b) => a.createdAt - b.createdAt);
        resolve(list);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function removeOutboxEntries(mutationIds: string[]): Promise<void> {
  if (mutationIds.length === 0) return;
  const db = await openOfflineDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_OUTBOX, 'readwrite');
      const store = tx.objectStore(STORE_OUTBOX);
      for (const id of mutationIds) {
        store.delete(id);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
  await notifyOutboxSubscribers();
}

export async function updateOutboxEntryStatus(
  clientMutationId: string,
  status: PersistentOutboxEntry['status'],
  lastError?: string
): Promise<void> {
  const db = await openOfflineDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_OUTBOX, 'readwrite');
      const store = tx.objectStore(STORE_OUTBOX);
      const getReq = store.get(clientMutationId);
      getReq.onsuccess = () => {
        const existing = getReq.result as PersistentOutboxEntry | undefined;
        if (existing) {
          store.put({
            ...existing,
            status,
            retryCount: status === 'failed' ? existing.retryCount + 1 : existing.retryCount,
            lastError,
          });
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
  await notifyOutboxSubscribers();
}

export async function clearAllOutboxEntries(): Promise<void> {
  const db = await openOfflineDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_OUTBOX, 'readwrite');
      tx.objectStore(STORE_OUTBOX).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
  await notifyOutboxSubscribers();
}

// --- SNAPSHOTS (ROOM STATE, GAME PACKS, SONGBOOK) ---

async function putSnapshot(key: string, data: unknown): Promise<void> {
  const db = await openOfflineDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_SNAPSHOTS, 'readwrite');
      tx.objectStore(STORE_SNAPSHOTS).put({ key, data, savedAt: Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function getSnapshot<T>(key: string): Promise<{ data: T; savedAt: number } | null> {
  const db = await openOfflineDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_SNAPSHOTS, 'readonly');
      const req = tx.objectStore(STORE_SNAPSHOTS).get(key);
      req.onsuccess = () => {
        if (req.result && req.result.data !== undefined) {
          resolve({ data: req.result.data as T, savedAt: req.result.savedAt || Date.now() });
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveRoomStateSnapshot(state: RoomState): Promise<void> {
  await putSnapshot('room_state', state);
}

export async function loadRoomStateSnapshot(): Promise<RoomState | null> {
  const snap = await getSnapshot<RoomState>('room_state');
  return snap ? snap.data : null;
}

export async function saveOfflineSongbook(entries: OfflineSongbookEntry[]): Promise<void> {
  await putSnapshot('songbook_catalog', entries);
}

export async function loadOfflineSongbook(): Promise<OfflineSongbookEntry[]> {
  const snap = await getSnapshot<OfflineSongbookEntry[]>('songbook_catalog');
  if (snap && Array.isArray(snap.data) && snap.data.length > 0) {
    return snap.data;
  }
  return buildStarterSongbook();
}

const STARTER_KARAOKE_HITS: Array<{ id: string; title: string; artist: string; genre: string }> = [
  { id: 'hit_1', title: "Don't Stop Believin'", artist: 'Journey', genre: 'Classic Rock' },
  { id: 'hit_2', title: 'Sweet Caroline', artist: 'Neil Diamond', genre: 'Sing-Along' },
  { id: 'hit_3', title: 'Bohemian Rhapsody', artist: 'Queen', genre: 'Classic Rock' },
  { id: 'hit_4', title: 'Mr. Brightside', artist: 'The Killers', genre: '2000s Rock' },
  { id: 'hit_5', title: 'I Wanna Dance with Somebody', artist: 'Whitney Houston', genre: '80s Pop' },
  { id: 'hit_6', title: 'Livin’ on a Prayer', artist: 'Bon Jovi', genre: '80s Rock' },
  { id: 'hit_7', title: 'Friends in Low Places', artist: 'Garth Brooks', genre: 'Country' },
  { id: 'hit_8', title: 'Before He Cheats', artist: 'Carrie Underwood', genre: 'Country' },
  { id: 'hit_9', title: 'Summer of ’69', artist: 'Bryan Adams', genre: 'Canadian Rock' },
  { id: 'hit_10', title: 'Man! I Feel Like a Woman!', artist: 'Shania Twain', genre: 'Country Pop' },
  { id: 'hit_11', title: 'Shallow', artist: 'Lady Gaga & Bradley Cooper', genre: 'Pop Duet' },
  { id: 'hit_12', title: 'Uptown Funk', artist: 'Mark Ronson ft. Bruno Mars', genre: 'Pop / Funk' },
];

export function buildStarterSongbook(): OfflineSongbookEntry[] {
  return STARTER_KARAOKE_HITS.map((s) => ({
    id: `starter_${s.id}`,
    title: s.title,
    artist: s.artist,
    genre: s.genre,
    format: 'karaoke',
    source: 'starter_hits',
  }));
}

export async function rebuildOfflineSongbookFromVault(
  roomState?: RoomState
): Promise<OfflineSongbookEntry[]> {
  const entries: OfflineSongbookEntry[] = [];
  const seen = new Set<string>();

  const pushUnique = (entry: OfflineSongbookEntry) => {
    const sig = `${entry.title.trim().toLowerCase()}::${entry.artist.trim().toLowerCase()}`;
    if (!entry.title.trim() || seen.has(sig)) return;
    seen.add(sig);
    entries.push(entry);
  };

  // 1. Local IndexedDB Media Vault tracks (cap to 12,000 for instant kiosk search performance)
  try {
    const dbs = await idbGetAllDatabases();
    for (const dbItem of dbs) {
      if (entries.length >= 12000) break;
      const tracks = await idbGetTracksForDatabase(dbItem.id);
      for (const track of tracks) {
        if (entries.length >= 12000) break;
        pushUnique({
          id: track.key,
          title: track.title,
          artist: track.artist,
          genre: track.genre,
          format: track.format,
          source: 'local_vault',
        });
      }
    }
  } catch {}

  // 2. Active Venue dedicated catalog songs
  if (roomState?.activeVenue?.catalogTracks) {
    for (const track of roomState.activeVenue.catalogTracks) {
      pushUnique({
        id: `venue_${track.id}`,
        title: track.title,
        artist: track.artist,
        genre: track.genre,
        format: 'karaoke',
        source: 'venue_catalog',
      });
    }
  }

  // 3. Built-in crowd hits fallback so the Kiosk always has searchable classics even before scanning a hard drive
  for (const starter of buildStarterSongbook()) {
    pushUnique(starter);
  }

  await saveOfflineSongbook(entries);
  return entries;
}

// --- 1-CLICK PRE-GIG OFFLINE PREP RUNNER ---

async function warmServiceWorkerShell(): Promise<number> {
  if (typeof window === 'undefined' || !('caches' in window)) return 0;

  const discoveredUrls = new Set<string>([
    '/',
    '/index.html',
    '/site.webmanifest',
    '/favicon-192.png',
    '/logo-512.png',
    '/apple-touch-icon.png',
  ]);

  // Discover all currently loaded same-origin scripts, stylesheets, and icons
  document.querySelectorAll('script[src], link[href]').forEach((el) => {
    const raw = el.getAttribute('src') || el.getAttribute('href');
    if (!raw) return;
    try {
      const parsed = new URL(raw, window.location.origin);
      if (parsed.origin === window.location.origin && !parsed.pathname.startsWith('/api/')) {
        discoveredUrls.add(parsed.href);
      }
    } catch {}
  });

  // Trigger SW active warming when registered
  if ('serviceWorker' in navigator) {
    try {
      const registration = await navigator.serviceWorker.ready;
      const worker = registration.active || navigator.serviceWorker.controller;
      if (worker) {
        const swCount = await new Promise<number>((resolve) => {
          const channel = new MessageChannel();
          const timer = window.setTimeout(() => resolve(0), 6000);
          channel.port1.onmessage = (event) => {
            window.clearTimeout(timer);
            resolve(Number(event.data?.totalCachedEntries || event.data?.cachedCount || 0));
          };
          worker.postMessage(
            { type: 'WARM_OFFLINE_CACHE', urls: Array.from(discoveredUrls) },
            [channel.port2]
          );
        });
        if (swCount > 0) return swCount;
      }
    } catch {}
  }

  // Direct Cache Storage count fallback
  try {
    const cacheNames = await caches.keys();
    let total = 0;
    for (const name of cacheNames) {
      const cache = await caches.open(name);
      const keys = await cache.keys();
      total += keys.length;
    }
    return total;
  } catch {
    return 0;
  }
}

export async function runPreGigOfflinePrep(
  roomState: RoomState
): Promise<PreGigReadinessReport> {
  // Step 1: Warm PWA App Shell & Assets
  const cachedShellEntries = await warmServiceWorkerShell();

  // Step 2: Lock Persistent Browser Storage
  let storagePersisted = false;
  let storageUsageMb = 0;
  let storageQuotaMb = 0;
  if (typeof navigator !== 'undefined' && navigator.storage) {
    try {
      const alreadyPersisted = await navigator.storage.persisted?.();
      storagePersisted = alreadyPersisted ? true : Boolean(await navigator.storage.persist?.());
    } catch {}
    try {
      const est = await navigator.storage.estimate?.();
      if (est) {
        storageUsageMb = Number(((est.usage || 0) / (1024 * 1024)).toFixed(1));
        storageQuotaMb = Number(((est.quota || 0) / (1024 * 1024)).toFixed(0));
      }
    } catch {}
  }

  // Step 3: Snapshot Built-In & Custom Offline Game Packs
  await putSnapshot('game_packs', {
    triviaQuestions: TRIVIA_DATABASE,
    bingoState: roomState.singoBingoState || null,
    wheelPrizes: roomState.wheelGameState?.prizeLadder || [],
    savedAt: Date.now(),
  });

  // Step 4: Index Local Media Vault + Searchable Kiosk Songbook
  const vaultSummary = await getVaultSummary();
  const songbook = await rebuildOfflineSongbookFromVault(roomState);

  // Step 5: Snapshot Active Room State, Venues & Settings
  await saveRoomStateSnapshot(roomState);

  const completedAt = Date.now();
  saveOfflineNetworkConfig({
    lastPreGigPrepAt: completedAt,
    storagePersisted,
  });

  const steps: PreGigReadinessStep[] = [
    {
      id: 'app_shell',
      title: 'PWA App Shell & Static Assets',
      status: cachedShellEntries > 0 ? 'ready' : 'warning',
      metric: `${cachedShellEntries} cached files`,
      detail:
        cachedShellEntries > 0
          ? 'Host console, Stage Displays, and Booth Kiosk can reload with zero internet.'
          : 'Install ShowDrive as an app and reload once online to lock service worker shell.',
    },
    {
      id: 'storage_persist',
      title: 'Browser Storage Persistence Lock',
      status: storagePersisted ? 'ready' : 'warning',
      metric: `${storageUsageMb} MB used${storageQuotaMb ? ` / ${storageQuotaMb} MB` : ''}`,
      detail: storagePersisted
        ? 'OS eviction protection granted — cached gig data stays locked.'
        : 'Standard browser storage active — install as PWA for permanent OS lock.',
    },
    {
      id: 'game_packs',
      title: 'Offline Crowd Game Packs',
      status: 'ready',
      metric: `${TRIVIA_DATABASE.length} trivia questions cached`,
      detail: 'Trivia, Music Bingo, Wheel, and Polls cached locally.',
    },
    {
      id: 'media_songbook',
      title: 'Local Media Vault & Kiosk Songbook',
      status: vaultSummary.trackCount > 0 ? 'ready' : 'warning',
      metric: `${vaultSummary.trackCount.toLocaleString()} vault tracks · ${songbook.length.toLocaleString()} kiosk songs`,
      detail:
        vaultSummary.trackCount > 0
          ? `${vaultSummary.databaseCount} local database(s) indexed for zero-WiFi playback & Kiosk search.`
          : 'Starter hits loaded for Kiosk search. Link your hard drive in Master Library for offline tracks.',
    },
    {
      id: 'venue_snapshot',
      title: 'Venue Config, Queue & Leaderboard Snapshot',
      status: 'ready',
      metric: `Room #${roomState.roomCode} · ${roomState.songQueue.length} queued`,
      detail: 'Active venue settings, singer rotation, and scores snapshotted to IndexedDB.',
    },
  ];

  return {
    completedAt,
    allCriticalReady: cachedShellEntries > 0 && songbook.length > 0,
    cachedShellEntries,
    storagePersisted,
    storageUsageMb,
    storageQuotaMb,
    triviaQuestionCount: TRIVIA_DATABASE.length,
    vaultTrackCount: vaultSummary.trackCount,
    songbookCount: songbook.length,
    steps,
  };
}

// --- LOCAL AUTHORITATIVE OFFLINE ROOM STATE ENGINE ---
// Keeps Host Console, Multi-Monitor Stage Displays, and Booth Kiosk fully operational with ZERO internet.

export function applyOfflineRoomMutation(state: RoomState, msg: WsMessage): RoomState {
  const now = Date.now();
  switch (msg.type) {
    case 'JOIN_ROOM': {
      const { playerId, username } = msg.payload;
      const exists = state.leaderboard.some((p) => p.playerId === playerId);
      if (exists) return state;
      return {
        ...state,
        leaderboard: [
          ...state.leaderboard,
          {
            playerId,
            username,
            score: 0,
            streak: 0,
            avatarSeed: username.toLowerCase().replace(/[^a-z0-9]/g, '') || 'guest',
          },
        ],
      };
    }

    case 'SUBMIT_SONG': {
      const newSong: SongRequest = {
        ...msg.payload,
        id: `offline_song_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        upvotes: 1,
        upvotedBy: [msg.payload.singerId || 'kiosk_guest'],
        status: 'pending',
        requestedAt: now,
      };
      return {
        ...state,
        songQueue: [...state.songQueue, newSong],
      };
    }

    case 'UPVOTE_SONG': {
      const { songId, playerId } = msg.payload;
      return {
        ...state,
        songQueue: state.songQueue.map((song) => {
          if (song.id !== songId) return song;
          const already = song.upvotedBy.includes(playerId);
          return {
            ...song,
            upvotes: already ? Math.max(0, song.upvotes - 1) : song.upvotes + 1,
            upvotedBy: already
              ? song.upvotedBy.filter((id) => id !== playerId)
              : [...song.upvotedBy, playerId],
          };
        }),
      };
    }

    case 'REMOVE_SONG': {
      const { songId } = msg.payload;
      return {
        ...state,
        songQueue: state.songQueue.filter((s) => s.id !== songId),
        currentSong: state.currentSong?.id === songId ? null : state.currentSong,
      };
    }

    case 'REORDER_QUEUE': {
      const { songId, direction } = msg.payload;
      const idx = state.songQueue.findIndex((s) => s.id === songId);
      if (idx === -1) return state;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= state.songQueue.length) return state;
      const nextQueue = [...state.songQueue];
      const [moved] = nextQueue.splice(idx, 1);
      nextQueue.splice(targetIdx, 0, moved);
      return { ...state, songQueue: nextQueue };
    }

    case 'UPDATE_SONG_STATUS': {
      const { songId, status } = msg.payload;
      if (status === 'playing') {
        const target = state.songQueue.find((s) => s.id === songId) || state.currentSong;
        if (!target) return state;
        return {
          ...state,
          currentSong: { ...target, status: 'playing', playedAt: now },
          songQueue: state.songQueue.filter((s) => s.id !== songId),
        };
      }
      if (status === 'completed' || status === 'skipped') {
        if (state.currentSong?.id === songId) {
          return { ...state, currentSong: null };
        }
        return {
          ...state,
          songQueue: state.songQueue.filter((s) => s.id !== songId),
        };
      }
      return {
        ...state,
        songQueue: state.songQueue.map((s) => (s.id === songId ? { ...s, status } : s)),
      };
    }

    case 'LOAD_TO_DECK': {
      if (msg.payload.songId) {
        const found = state.songQueue.find((s) => s.id === msg.payload.songId);
        if (!found) return state;
        return {
          ...state,
          currentSong: { ...found, status: 'playing', playedAt: now },
          songQueue: state.songQueue.filter((s) => s.id !== found.id),
        };
      }
      if (msg.payload.song) {
        const loaded: SongRequest = {
          ...msg.payload.song,
          id: `offline_deck_${now.toString(36)}`,
          upvotes: 1,
          upvotedBy: [msg.payload.song.singerId || 'host'],
          status: 'playing',
          requestedAt: now,
          playedAt: now,
        };
        return { ...state, currentSong: loaded };
      }
      return state;
    }

    case 'SET_MODE':
      return { ...state, activeMode: msg.payload.mode };

    case 'SET_ANNOUNCEMENT':
      return {
        ...state,
        activeAnnouncement: {
          id: `ann_${now}`,
          text: msg.payload.text,
          category: msg.payload.category,
          timestamp: now,
          active: true,
        },
      };

    case 'CLEAR_ANNOUNCEMENT':
      return { ...state, activeAnnouncement: null };

    case 'START_TRIVIA': {
      const { topic, era, questionId } = msg.payload || {};
      let pool: TriviaQuestion[] = TRIVIA_DATABASE;
      if (questionId) {
        const match = TRIVIA_DATABASE.find((q) => q.id === questionId);
        if (match) pool = [match];
      } else {
        const filtered = TRIVIA_DATABASE.filter((q) => {
          const topicOk = !topic || q.topic === topic;
          const eraOk = !era || era === 'all' || q.era === era;
          return topicOk && eraOk;
        });
        if (filtered.length > 0) pool = filtered;
      }
      const chosen = pool[Math.floor(Math.random() * pool.length)] || TRIVIA_DATABASE[0];
      if (!chosen) return state;
      const durationSec = chosen.timeLimitSec || 15;
      return {
        ...state,
        activeMode: state.activeMode === 'karaoke' ? 'mixed' : state.activeMode,
        triviaState: {
          ...state.triviaState,
          status: 'round_active',
          currentQuestion: chosen,
          startedAt: now,
          endsAt: now + durationSec * 1000,
          durationSec,
          roundNumber: (state.triviaState.roundNumber || 0) + 1,
          answersCount: 0,
          answersDistribution: chosen.options.map(() => 0),
        },
      };
    }

    case 'SUBMIT_ANSWER': {
      const { playerId, username, optionIndex, timeElapsedMs } = msg.payload;
      const q = state.triviaState.currentQuestion;
      if (!q || state.triviaState.status !== 'round_active') return state;
      const isCorrect = optionIndex === q.correctAnswerIndex;
      const speedBonus = isCorrect ? Math.max(0, Math.round((15000 - timeElapsedMs) / 150)) : 0;
      const pointsEarned = isCorrect ? (q.points || 100) + speedBonus : 0;

      const updatedLeaderboard = [...state.leaderboard];
      const existingIdx = updatedLeaderboard.findIndex((p) => p.playerId === playerId);
      if (existingIdx >= 0) {
        const p = updatedLeaderboard[existingIdx];
        updatedLeaderboard[existingIdx] = {
          ...p,
          score: p.score + pointsEarned,
          streak: isCorrect ? p.streak + 1 : 0,
          lastAnswerIndex: optionIndex,
          lastAnswerTimeMs: timeElapsedMs,
          isCorrect,
        };
      } else {
        updatedLeaderboard.push({
          playerId,
          username,
          score: pointsEarned,
          streak: isCorrect ? 1 : 0,
          lastAnswerIndex: optionIndex,
          lastAnswerTimeMs: timeElapsedMs,
          isCorrect,
          avatarSeed: username.toLowerCase().replace(/[^a-z0-9]/g, '') || 'player',
        });
      }

      const nextDist = [...(state.triviaState.answersDistribution || q.options.map(() => 0))];
      if (optionIndex >= 0 && optionIndex < nextDist.length) {
        nextDist[optionIndex] = (nextDist[optionIndex] || 0) + 1;
      }

      return {
        ...state,
        leaderboard: updatedLeaderboard,
        triviaState: {
          ...state.triviaState,
          answersCount: (state.triviaState.answersCount || 0) + 1,
          answersDistribution: nextDist,
        },
      };
    }

    case 'REVEAL_ANSWER':
      return {
        ...state,
        triviaState: {
          ...state.triviaState,
          status: 'revealed',
          endsAt: now,
        },
      };

    case 'RESET_TRIVIA':
    case 'CLEAR_TRIVIA_DECK':
      return {
        ...state,
        triviaState: {
          ...state.triviaState,
          status: 'idle',
          currentQuestion: null,
          answersCount: 0,
          answersDistribution: [0, 0, 0, 0],
        },
      };

    case 'START_POLL':
      return {
        ...state,
        activePoll: {
          id: `poll_${now}`,
          question: msg.payload.question,
          options: [...msg.payload.options],
          votes: msg.payload.options.map(() => 0),
          totalVotes: 0,
          voters: {},
          status: 'active',
          createdAt: now,
        },
      };

    case 'VOTE_POLL': {
      if (!state.activePoll || state.activePoll.status !== 'active') return state;
      const { playerId, optionIndex } = msg.payload;
      if (optionIndex < 0 || optionIndex >= state.activePoll.options.length) return state;
      if (state.activePoll.voters[playerId] !== undefined) return state;
      const nextVotes = [...state.activePoll.votes];
      nextVotes[optionIndex] = (nextVotes[optionIndex] || 0) + 1;
      return {
        ...state,
        activePoll: {
          ...state.activePoll,
          votes: nextVotes,
          totalVotes: state.activePoll.totalVotes + 1,
          voters: {
            ...state.activePoll.voters,
            [playerId]: optionIndex,
          },
        },
      };
    }

    case 'CLOSE_POLL':
      if (!state.activePoll) return state;
      return {
        ...state,
        activePoll: { ...state.activePoll, status: 'closed', closedAt: now },
      };

    case 'CLEAR_POLL':
      return { ...state, activePoll: null };

    case 'UPDATE_VDJ_STAGE': {
      const nextYt =
        msg.payload.youtubeId !== undefined
          ? msg.payload.youtubeId
          : state.vdjStageState?.youtubeId ?? null;
      const nextStream =
        msg.payload.streamUrl !== undefined
          ? msg.payload.streamUrl
          : state.vdjStageState?.streamUrl ?? null;
      const nextActive =
        msg.payload.active !== undefined
          ? msg.payload.active
          : state.vdjStageState?.active ?? false;
      return {
        ...state,
        vdjStageState: {
          mode: 'vdj',
          title: '',
          artist: '',
          isPlaying: false,
          positionSec: 0,
          ...(state.vdjStageState || {}),
          ...msg.payload,
          youtubeId: nextYt,
          streamUrl: nextStream,
          active: Boolean(nextActive && (nextYt || nextStream)),
          updatedAt: now,
        },
      };
    }

    default:
      return state;
  }
}

export function broadcastOfflineRoomState(state: RoomState): void {
  if (typeof window === 'undefined') return;
  void saveRoomStateSnapshot(state);
  try {
    if ('BroadcastChannel' in window) {
      const bc = new BroadcastChannel(OFFLINE_ROOM_SYNC_CHANNEL);
      bc.postMessage({ type: 'OFFLINE_ROOM_STATE', payload: state, sentAt: Date.now() });
      bc.close();
    }
  } catch {}
}
