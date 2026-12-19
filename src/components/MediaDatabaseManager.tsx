import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  MediaDatabase,
  MediaTrack,
  MediaDatabaseFolderTree,
  Playlist,
  TrackFormat,
  MediaSourceType,
  SongRequest,
  Venue,
} from '../types';
import { safeFetchJson } from '../utils/core/apiHelper';
import { readMigratedStorageItem } from '../utils/core/brandMigration';
import {
  buildTrackStemKey,
  listStemCatalogEntries,
  subscribeToStemCatalog,
} from '../utils/audio/stemCatalogDb';
import { TrackStatusPills } from './TrackStatusPill';
import { LocalBridgeCalloutBanner } from './LocalBridgeNotice';
import {
  initGoogleDriveAuth,
  signInWithGoogleDrive,
  signOutGoogleDrive,
  getGoogleDriveAccessToken,
  extractGoogleDriveFolderId,
  scanGoogleDriveFolderRecursively,
  GoogleDriveAuthError,
  GoogleDriveDomainError,
  isGoogleOAuthConfigured,
  loadRuntimeGoogleConfig,
} from '../utils/storage/googleDriveScanner';
import {
  FolderSync,
  HardDrive,
  Cloud,
  FileMusic,
  Plus,
  RefreshCw,
  Search,
  Play,
  ListPlus,
  Sparkles,
  Music,
  Video,
  Disc,
  Disc3,
  FolderOpen,
  CheckCircle2,
  Archive,
  FolderTree,
  UploadCloud,
  Layers,
  Loader2,
  Check,
  Youtube,
  Radio,
  Headphones,
  Trash2,
  RotateCcw,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  Info,
  ArchiveRestore,
  LogOut,
  AlertCircle,
  AlertTriangle,
  Pencil,
  Copy,
  ExternalLink,
  CheckSquare,
  Square,
  X,
  Link2,
  Maximize2,
  Minimize2,
  FolderPlus,
  Lock,
  GripVertical,
  PanelLeft,
} from 'lucide-react';

import { PendingLibraryTrackLoad } from './HostTrackLoadModal';
import { LibraryFolderTreeMenu } from './LibraryFolderTreeMenu';
import {
  AutoMixPlaylistWindow,
  AUTOMIX_DRAG_MIME,
  AutoMixDragPayload,
  AutoMixSortMode,
  sortAutoMixTracks,
} from './AutoMixPlaylistWindow';
import {
  idbSaveDatabase,
  idbSaveDatabases,
  idbGetAllDatabases,
  idbDeleteDatabasesAndTracks,
  idbSaveTracksBatch,
  idbGetTracksForDatabase,
  idbSavePlaylists,
  idbGetAllPlaylists,
  readCachedPlaylistTracks,
  writeCachedPlaylistTracks,
} from '../utils/storage/localMediaVaultDb';
import { yieldToMainThread } from '../utils/storage/localFolderStorage';
import { registerLocalMediaSource } from '../utils/storage/sharedLocalMediaRegistry';
import {
  LIBRARY_CODE_CHANGED_EVENT,
  buildLibraryScopeQueryParams,
  getDefaultVenueLibraryCode,
  matchesLibraryScope,
  normalizeLibraryCode,
  resolveActiveLibraryScope,
  setComputerLibraryCode,
} from '../utils/storage/libraryCode';

interface MediaDatabaseManagerProps {
  onQueueTrack: (song: Omit<SongRequest, 'id' | 'upvotes' | 'upvotedBy' | 'status' | 'requestedAt'>) => void;
  onLoadTrackToDeck?: (song: Omit<SongRequest, 'id' | 'upvotes' | 'upvotedBy' | 'status' | 'requestedAt'>) => void;
  onRequestLibraryTrackLoad?: (item: PendingLibraryTrackLoad) => void;
  activeVenue?: Venue | null;
  onUpdateVenue?: (venueId: string, updates: Partial<Venue>) => void;
  dockMode?: boolean;
  embeddedInTab?: boolean;
  externalTabRequest?: { tab: 'tracks' | 'databases' | 'playlists' | 'streaming'; nonce: number } | null;
  streamingSlot?: React.ReactNode;
  djDeckMode?: boolean;
  onLoadDjDeckTrack?: (deck: 'A' | 'B', track: MediaTrack) => void;
  libraryReadOnly?: boolean;
  playlistsReadOnly?: boolean;
}

const FORMAT_BADGES: Record<TrackFormat, { label: string; color: string; icon: React.ReactNode }> = {
  zip: { label: 'ZIP (CDG+MP3)', color: 'bg-amber-500/20 text-amber-300 border-amber-500/40', icon: <Archive className="w-3 h-3" /> },
  'cdg+mp3': { label: 'CDG+MP3', color: 'bg-purple-500/20 text-purple-300 border-purple-500/40', icon: <Disc className="w-3 h-3" /> },
  mp4: { label: 'MP4 Video', color: 'bg-rose-500/20 text-rose-300 border-rose-500/40', icon: <Video className="w-3 h-3" /> },
  mp3: { label: 'MP3 Track', color: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40', icon: <Music className="w-3 h-3" /> },
  wav: { label: 'WAV Master', color: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40', icon: <FileMusic className="w-3 h-3" /> },
  avi: { label: 'AVI Video', color: 'bg-blue-500/20 text-blue-300 border-blue-500/40', icon: <Video className="w-3 h-3" /> },
  wmv: { label: 'WMV Video', color: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40', icon: <Video className="w-3 h-3" /> },
  m4a: { label: 'M4A Audio', color: 'bg-teal-500/20 text-teal-300 border-teal-500/40', icon: <Music className="w-3 h-3" /> },
  flac: { label: 'FLAC Lossless', color: 'bg-violet-500/20 text-violet-300 border-violet-500/40', icon: <FileMusic className="w-3 h-3" /> },
};

interface ScannedFileItem {
  name: string;
  relativePath: string;
  fileSizeBytes?: number;
  driveFileId?: string;
  webViewLink?: string;
}

// Parses artist, title, discId, era, and genre from filename & directory structure
function parseKaraokeMetadata(fileName: string, relativePath: string): {
  title: string;
  artist: string;
  discId?: string;
  genre: string;
  era: string;
  key?: string;
  bpm?: number;
} {
  // Strip extension
  const cleanName = fileName.replace(/\.[^/.]+$/, '');

  // Check subfolders for hints (e.g., "80s Rock/Bon Jovi/Livin' on a Prayer.zip")
  const pathParts = relativePath.split('/').filter(Boolean);
  let era = '2000s';
  let genre = 'Karaoke Classic';

  for (const part of pathParts) {
    const lp = part.toLowerCase();
    if (lp.includes('70s')) era = '70s';
    else if (lp.includes('80s')) era = '80s';
    else if (lp.includes('90s')) era = '90s';
    else if (lp.includes('2000s') || lp.includes('00s')) era = '2000s';
    else if (lp.includes('2010s') || lp.includes('10s')) era = '2010s';
    else if (lp.includes('2020s') || lp.includes('20s')) era = '2020s';

    if (lp.includes('rock')) genre = 'Classic Rock';
    else if (lp.includes('pop')) genre = 'Pop Anthem';
    else if (lp.includes('country')) genre = 'Country';
    else if (lp.includes('disco')) genre = 'Disco / Funk';
    else if (lp.includes('hip') || lp.includes('rap')) genre = 'Hip-Hop';
    else if (lp.includes('r&b') || lp.includes('soul')) genre = 'R&B / Soul';
    else if (lp.includes('metal')) genre = 'Heavy Metal';
    else if (lp.includes('ballad')) genre = 'Power Ballad';
  }

  // Detect Disc ID prefix pattern: e.g. "SC8105-01 - Bon Jovi - Livin On A Prayer" or "CB9023-04 - Shania Twain"
  const discPattern = /^([A-Za-z0-9]+(?:-[A-Za-z0-9]+)?)\s*-\s*(.+)$/;
  let discId: string | undefined;
  let remaining = cleanName;

  const discMatch = cleanName.match(discPattern);
  if (discMatch && discMatch[1].length <= 10 && /\d/.test(discMatch[1])) {
    discId = discMatch[1].toUpperCase();
    remaining = discMatch[2];
  }

  // Split Artist - Title
  const dashParts = remaining.split(/\s+-\s+/);
  let artist = 'Unknown Artist';
  let title = remaining;

  if (dashParts.length >= 2) {
    artist = dashParts[0].trim();
    title = dashParts.slice(1).join(' - ').replace(/\s*\([^)]*cdg[^)]*\)/gi, '').replace(/\s*\([^)]*mp3[^)]*\)/gi, '').trim();
  } else if (pathParts.length >= 2) {
    // If no dash in filename, try using parent folder as artist if reasonable
    const parentFolder = pathParts[pathParts.length - 2];
    if (
      parentFolder &&
      !parentFolder.toLowerCase().includes('karaoke') &&
      !parentFolder.toLowerCase().includes('collection') &&
      !parentFolder.toLowerCase().includes('music')
    ) {
      artist = parentFolder.trim();
    }
  }

  return {
    title: title || cleanName,
    artist: artist || 'Karaoke Performer',
    discId,
    genre,
    era,
  };
}

const SUPPORTED_MEDIA_EXTENSIONS = [
  '.zip',
  '.cdg',
  '.mp3',
  '.mp4',
  '.mkv',
  '.webm',
  '.wav',
  '.m4a',
  '.flac',
  '.avi',
  '.wmv',
  '.ogg',
  '.aac',
  '.mov',
];

function isSupportedMediaFileName(name: string): boolean {
  const lower = name.toLowerCase();
  for (let i = 0; i < SUPPORTED_MEDIA_EXTENSIONS.length; i++) {
    if (lower.endsWith(SUPPORTED_MEDIA_EXTENSIONS[i])) return true;
  }
  return false;
}

// Processes raw files from all subfolders into organized karaoke tracks asynchronously without blocking the UI thread
async function processScannedFilesAsync(
  files: ScannedFileItem[],
  onProgress?: (message: string) => void,
  shouldCancel?: () => boolean
): Promise<Partial<MediaTrack>[]> {
  // Group by path without extension to detect paired .cdg + .mp3 files
  const cdgFiles = new Map<string, ScannedFileItem>();
  const mp3Files = new Map<string, ScannedFileItem>();
  const zipFiles: ScannedFileItem[] = [];
  const otherMediaFiles: ScannedFileItem[] = [];

  let lastReport = Date.now();
  for (let i = 0; i < files.length; i++) {
    if (i > 0 && i % 5000 === 0) {
      if (shouldCancel?.()) break;
      const now = Date.now();
      if (onProgress && now - lastReport > 200) {
        onProgress(`Grouping media files (${i.toLocaleString()} / ${files.length.toLocaleString()})...`);
        lastReport = now;
      }
      await yieldToMainThread();
    }

    const item = files[i];
    const lower = item.name.toLowerCase();
    if (!isSupportedMediaFileName(lower)) continue;

    if (lower.endsWith('.zip')) {
      zipFiles.push(item);
    } else if (lower.endsWith('.cdg')) {
      const dotIdx = item.relativePath.lastIndexOf('.');
      const basePath = dotIdx > 0 ? item.relativePath.substring(0, dotIdx) : item.relativePath;
      cdgFiles.set(basePath, item);
    } else if (lower.endsWith('.mp3')) {
      const dotIdx = item.relativePath.lastIndexOf('.');
      const basePath = dotIdx > 0 ? item.relativePath.substring(0, dotIdx) : item.relativePath;
      mp3Files.set(basePath, item);
    } else {
      otherMediaFiles.push(item);
    }
  }

  const tracks: Partial<MediaTrack>[] = [];
  let processed = 0;

  // 1. Process .ZIP karaoke files first (primary karaoke packages with cdg+mp3)
  for (let i = 0; i < zipFiles.length; i++) {
    const zf = zipFiles[i];
    const parsed = parseKaraokeMetadata(zf.name, zf.relativePath);
    tracks.push({
      title: parsed.title,
      artist: parsed.artist,
      discId: parsed.discId,
      format: 'zip',
      filePath: zf.relativePath,
      genre: parsed.genre,
      era: parsed.era,
      durationSec: 215,
      key: parsed.key || 'C Maj',
      bpm: parsed.bpm || 120,
      fileSizeBytes: zf.fileSizeBytes,
    });
    processed += 1;
    if (processed % 4000 === 0) {
      if (shouldCancel?.()) break;
      const now = Date.now();
      if (onProgress && now - lastReport > 200) {
        onProgress(`Parsed ${processed.toLocaleString()} karaoke tracks...`);
        lastReport = now;
      }
      await yieldToMainThread();
    }
  }

  // 2. Process paired CDG + MP3 files in same subfolder
  const pairedBasePaths = new Set<string>();
  for (const [basePath, cdgItem] of cdgFiles.entries()) {
    const mp3Item = mp3Files.get(basePath);
    pairedBasePaths.add(basePath);

    const parsed = parseKaraokeMetadata(cdgItem.name, cdgItem.relativePath);
    tracks.push({
      title: parsed.title,
      artist: parsed.artist,
      discId: parsed.discId,
      format: 'cdg+mp3',
      filePath: cdgItem.relativePath,
      genre: parsed.genre,
      era: parsed.era,
      durationSec: 220,
      key: parsed.key || 'D Min',
      bpm: parsed.bpm || 118,
      fileSizeBytes: (cdgItem.fileSizeBytes || 0) + (mp3Item?.fileSizeBytes || 0) || undefined,
    });
    processed += 1;
    if (processed % 4000 === 0) {
      if (shouldCancel?.()) break;
      const now = Date.now();
      if (onProgress && now - lastReport > 200) {
        onProgress(`Parsed ${processed.toLocaleString()} karaoke tracks...`);
        lastReport = now;
      }
      await yieldToMainThread();
    }
  }

  // 3. Standalone MP3 files (that didn't have a matching .cdg in same folder)
  for (const [basePath, mp3Item] of mp3Files.entries()) {
    if (pairedBasePaths.has(basePath)) continue;
    const parsed = parseKaraokeMetadata(mp3Item.name, mp3Item.relativePath);
    tracks.push({
      title: parsed.title,
      artist: parsed.artist,
      discId: parsed.discId,
      format: 'mp3',
      filePath: mp3Item.relativePath,
      genre: parsed.genre,
      era: parsed.era,
      durationSec: 210,
      key: parsed.key || 'G Maj',
      bpm: parsed.bpm || 110,
      fileSizeBytes: mp3Item.fileSizeBytes,
    });
    processed += 1;
    if (processed % 4000 === 0) {
      if (shouldCancel?.()) break;
      await yieldToMainThread();
    }
  }

  // 4. Standalone MP4, WAV, FLAC, M4A, AVI, WMV, and other media files
  for (let i = 0; i < otherMediaFiles.length; i++) {
    const rf = otherMediaFiles[i];
    const lower = rf.name.toLowerCase();
    const format: TrackFormat = lower.endsWith('.wav')
      ? 'wav'
      : lower.endsWith('.flac')
      ? 'flac'
      : lower.endsWith('.m4a') || lower.endsWith('.aac') || lower.endsWith('.ogg')
      ? 'm4a'
      : lower.endsWith('.avi')
      ? 'avi'
      : lower.endsWith('.wmv')
      ? 'wmv'
      : 'mp4';
    const parsed = parseKaraokeMetadata(rf.name, rf.relativePath);
    tracks.push({
      title: parsed.title,
      artist: parsed.artist,
      discId: parsed.discId,
      format,
      filePath: rf.relativePath,
      streamUrl: rf.webViewLink,
      genre: parsed.genre,
      era: parsed.era,
      durationSec: format === 'mp4' || format === 'avi' || format === 'wmv' ? 240 : 210,
      key: parsed.key || 'E Maj',
      bpm: parsed.bpm || 124,
      fileSizeBytes: rf.fileSizeBytes,
    });
    processed += 1;
    if (processed % 4000 === 0) {
      if (shouldCancel?.()) break;
      await yieldToMainThread();
    }
  }

  return tracks;
}

// Iteratively walks FileSystemDirectoryHandle through all nested subfolders.
// Avoids recursion stack overflow, array-spread crashes, and per-file getFile() disk handle exhaustion.
async function scanDirectoryHandleRecursively(
  rootDirHandle: any,
  initialPath = '',
  onProgress?: (count: number, currentDir: string) => void,
  shouldCancel?: () => boolean
): Promise<ScannedFileItem[]> {
  const items: ScannedFileItem[] = [];
  const stack: Array<{ handle: any; path: string }> = [{ handle: rootDirHandle, path: initialPath }];
  let visited = 0;
  let lastProgressAt = 0;

  while (stack.length > 0) {
    if (shouldCancel?.()) break;
    const current = stack.pop()!;
    const currentPath = current.path;
    const dirLabel = currentPath || current.handle.name || 'Root';

    try {
      for await (const entry of current.handle.values()) {
        if (shouldCancel?.()) break;
        visited += 1;
        const relPath = currentPath ? `${currentPath}/${entry.name}` : entry.name;

        if (entry.kind === 'file') {
          if (isSupportedMediaFileName(entry.name)) {
            registerLocalMediaSource({ name: entry.name, relativePath: relPath }, entry);
            items.push({
              name: entry.name,
              relativePath: relPath,
            });
          }
        } else if (entry.kind === 'directory') {
          stack.push({ handle: entry, path: relPath });
        }

        if (visited % 500 === 0) {
          const now = Date.now();
          if (onProgress && now - lastProgressAt >= 250) {
            onProgress(items.length, dirLabel);
            lastProgressAt = now;
          }
          await yieldToMainThread();
        }
      }
    } catch (err) {
      console.warn('Error reading directory handle:', dirLabel, err);
    }
  }

  if (onProgress) {
    onProgress(items.length, rootDirHandle?.name || 'Complete');
  }
  return items;
}

// Iteratively walks drag-and-drop webkit entries (folders & subfolders) without stack overflow
async function scanEntryRecursively(
  rootEntry: any,
  initialPath = '',
  onProgress?: (count: number, currentDir: string) => void,
  shouldCancel?: () => boolean
): Promise<ScannedFileItem[]> {
  const items: ScannedFileItem[] = [];
  if (!rootEntry) return items;

  const stack: Array<{ entry: any; path: string }> = [{ entry: rootEntry, path: initialPath }];
  let visited = 0;
  let lastProgressAt = 0;

  while (stack.length > 0) {
    if (shouldCancel?.()) break;
    const { entry, path } = stack.pop()!;
    if (!entry) continue;

    if (entry.isFile) {
      visited += 1;
      if (isSupportedMediaFileName(entry.name)) {
        const relPath = path ? `${path}/${entry.name}` : entry.name;
        if (typeof entry.file === 'function') {
          const lazyHandle = {
            kind: 'file',
            name: entry.name,
            getFile: () =>
              new Promise<File>((resolve, reject) => {
                entry.file(resolve, reject);
              }),
          } as unknown as FileSystemFileHandle;
          registerLocalMediaSource({ name: entry.name, relativePath: relPath }, lazyHandle);
        }
        items.push({
          name: entry.name,
          relativePath: relPath,
        });
      }
      if (visited % 500 === 0) {
        const now = Date.now();
        if (onProgress && now - lastProgressAt >= 250) {
          onProgress(items.length, path || entry.name);
          lastProgressAt = now;
        }
        await yieldToMainThread();
      }
    } else if (entry.isDirectory) {
      const dirPath = path ? `${path}/${entry.name}` : entry.name;
      const dirReader = entry.createReader();
      const readEntries = (): Promise<any[]> =>
        new Promise((resolve) => {
          dirReader.readEntries(
            (batch: any[]) => resolve(batch || []),
            () => resolve([])
          );
        });

      let batch = await readEntries();
      while (batch.length > 0) {
        if (shouldCancel?.()) break;
        for (let i = 0; i < batch.length; i++) {
          stack.push({ entry: batch[i], path: dirPath });
        }
        batch = await readEntries();
      }
      const now = Date.now();
      if (onProgress && now - lastProgressAt >= 250) {
        onProgress(items.length, dirPath);
        lastProgressAt = now;
      }
      await yieldToMainThread();
    }
  }

  return items;
}

export const MediaDatabaseManager: React.FC<MediaDatabaseManagerProps> = ({
  onQueueTrack,
  onLoadTrackToDeck,
  onRequestLibraryTrackLoad,
  activeVenue = null,
  onUpdateVenue,
  dockMode = false,
  embeddedInTab = false,
  externalTabRequest = null,
  streamingSlot,
  djDeckMode = false,
  onLoadDjDeckTrack,
  libraryReadOnly = false,
  playlistsReadOnly = false,
}) => {
  const getAuthHeaders = (includeJson = true): Record<string, string> => {
    const headers: Record<string, string> = {};
    if (includeJson) headers['Content-Type'] = 'application/json';
    try {
      const token = localStorage.getItem('pulsebeat_token') || '';
      if (token && token !== 'demo_guest_token') {
        headers.Authorization = `Bearer ${token}`;
      }
    } catch {}
    return headers;
  };
  const PAGE_SIZE = 100;
  const [activeTab, setActiveTab] = useState<'databases' | 'tracks' | 'playlists' | 'streaming'>('tracks');
  const [dockSize, setDockSize] = useState<'collapsed' | 'split' | 'expanded'>(() => {
    try {
      const saved = readMigratedStorageItem(window.localStorage, 'showdrive_library_dock_size', [
        'crowdpilot_library_dock_size',
      ]);
      if (saved === 'collapsed' || saved === 'split' || saved === 'expanded') return saved;
    } catch {}
    return 'split';
  });
  const [isDestinationModalOpen, setIsDestinationModalOpen] = useState(false);
  const dockContainerRef = useRef<HTMLDivElement>(null);

  const updateDockSize = (next: 'collapsed' | 'split' | 'expanded') => {
    setDockSize(next);
    try {
      localStorage.setItem('showdrive_library_dock_size', next);
    } catch {}
  };

  useEffect(() => {
    if (!externalTabRequest) return;
    setActiveTab(externalTabRequest.tab);
    if (dockMode && dockSize === 'collapsed') {
      updateDockSize('split');
    }
    setTimeout(() => {
      dockContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  }, [externalTabRequest?.nonce]);

  const [databases, setDatabases] = useState<MediaDatabase[]>([]);
  const [tracks, setTracks] = useState<MediaTrack[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [loading, setLoading] = useState(false);
  const [savedStemKeys, setSavedStemKeys] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    let active = true;
    const refreshStems = async () => {
      try {
        const entries = await listStemCatalogEntries();
        if (!active) return;
        setSavedStemKeys(new Set(entries.map((e) => e.cacheKey)));
      } catch {
        // ignore IndexedDB errors
      }
    };
    void refreshStems();
    const unsub = subscribeToStemCatalog(() => {
      void refreshStems();
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  // Server-backed pagination & counts (prevents rendering 250k DOM nodes at once)
  const [trackOffset, setTrackOffset] = useState(0);
  const [totalMatchedTracks, setTotalMatchedTracks] = useState(0);
  const [totalVaultCount, setTotalVaultCount] = useState(0);
  const [hasMoreTracks, setHasMoreTracks] = useState(false);
  const [trackSummary, setTrackSummary] = useState({
    activeCount: 0,
    archivedCount: 0,
    formatCounts: { all: 0, zip: 0, 'cdg+mp3': 0, mp4: 0, mp3: 0, wav: 0 },
    categoryCounts: { all: 0, karaoke: 0, music: 0, video: 0 },
  });

  // Filters & Folder Tree
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'karaoke' | 'music' | 'video'>('all');
  const [selectedFormat, setSelectedFormat] = useState<string>('all');
  const [selectedDbId, setSelectedDbId] = useState<string>('all');
  const [selectedFolderPrefix, setSelectedFolderPrefix] = useState<string | null>(null);
  const [folderTrees, setFolderTrees] = useState<MediaDatabaseFolderTree[]>([]);
  const [folderTreeLoading, setFolderTreeLoading] = useState(false);
  const [showFolderTree, setShowFolderTree] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const saved = window.localStorage.getItem('showdrive_show_folder_tree');
    return saved !== 'false';
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [expandedPlaylists, setExpandedPlaylists] = useState<Record<string, boolean>>({});

  // Multi-select tracks for batch drag-and-drop into AutoMix
  const [selectedTrackIds, setSelectedTrackIds] = useState<string[]>([]);
  const lastClickedTrackIdxRef = useRef<number | null>(null);

  // Hideable AutoMix Playlist Window state (persisted draft)
  const [showAutoMixWindow, setShowAutoMixWindow] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const saved = window.localStorage.getItem('showdrive_show_automix_window');
    return saved !== 'false';
  });
  const [autoMixTracks, setAutoMixTracks] = useState<MediaTrack[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem('showdrive_automix_draft');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed?.tracks) ? parsed.tracks : [];
    } catch {
      return [];
    }
  });
  const [autoMixName, setAutoMixName] = useState<string>(() => {
    if (typeof window === 'undefined') return 'AutoMix Set';
    try {
      const raw = window.localStorage.getItem('showdrive_automix_draft');
      const parsed = raw ? JSON.parse(raw) : null;
      return typeof parsed?.name === 'string' && parsed.name.trim() ? parsed.name : 'AutoMix Set';
    } catch {
      return 'AutoMix Set';
    }
  });
  const [autoMixPlaylistId, setAutoMixPlaylistId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem('showdrive_automix_draft');
      const parsed = raw ? JSON.parse(raw) : null;
      return typeof parsed?.playlistId === 'string' ? parsed.playlistId : null;
    } catch {
      return null;
    }
  });
  const [autoMixSortMode, setAutoMixSortMode] = useState<AutoMixSortMode>('custom');
  const [autoMixDirty, setAutoMixDirty] = useState(false);
  const [autoMixDropBusy, setAutoMixDropBusy] = useState(false);
  const [autoMixSaving, setAutoMixSaving] = useState(false);
  const [autoMixStatus, setAutoMixStatus] = useState<string | null>(null);
  const [autoMixBtnDragOver, setAutoMixBtnDragOver] = useState(false);

  // Modals & Forms
  const [isNewDbModalOpen, setIsNewDbModalOpen] = useState(false);
  const [newDbName, setNewDbName] = useState('');
  const [newDbFolderUrl, setNewDbFolderUrl] = useState('');
  const [newDbSource, setNewDbSource] = useState<MediaSourceType>('local');
  const [syncStatus, setSyncStatus] = useState<string | null>(null);

  // Scanning & Subfolder progress
  const [isScanning, setIsScanning] = useState(false);
  const [scanMessage, setScanMessage] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [pendingTracksToImport, setPendingTracksToImport] = useState<Partial<MediaTrack>[] | null>(null);
  const cancelScanRef = useRef(false);

  // Google Drive OAuth state (access token held in memory only via googleDriveScanner)
  const [googleUser, setGoogleUser] = useState<{ email?: string | null; displayName?: string | null } | null>(null);
  const [googleOAuthReady, setGoogleOAuthReady] = useState<boolean>(() => isGoogleOAuthConfigured());
  const [googleAuthBusy, setGoogleAuthBusy] = useState(false);
  const [googleAuthError, setGoogleAuthError] = useState<string | null>(null);
  const [googleDomainError, setGoogleDomainError] = useState<{ hostname: string; settingsUrl: string } | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);

  // Active Venue / Computer Library Code Isolation state
  const [libraryCodeTick, setLibraryCodeTick] = useState(0);
  useEffect(() => {
    const onChanged = () => setLibraryCodeTick((t) => t + 1);
    window.addEventListener(LIBRARY_CODE_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(LIBRARY_CODE_CHANGED_EVENT, onChanged);
  }, []);
  const activeLibraryScope = useMemo(
    () => resolveActiveLibraryScope(activeVenue),
    [activeVenue?.id, activeVenue?.code, activeVenue?.name, activeVenue?.libraryCode, libraryCodeTick]
  );
  const [showAllLibraryCodes, setShowAllLibraryCodes] = useState(false);
  const [unassignedDbCount, setUnassignedDbCount] = useState(0);
  const [editingActiveLibCode, setEditingActiveLibCode] = useState(false);
  const [activeLibCodeDraft, setActiveLibCodeDraft] = useState('');
  const effectiveFetchScope = showAllLibraryCodes ? null : activeLibraryScope;

  // Library Management state (selection, edit modal, cleanup/delete confirmation modal)
  const [selectedDbIds, setSelectedDbIds] = useState<string[]>([]);
  const [editingDb, setEditingDb] = useState<MediaDatabase | null>(null);
  const [editDbName, setEditDbName] = useState('');
  const [editDbUrl, setEditDbUrl] = useState('');
  const [editDbSource, setEditDbSource] = useState<MediaSourceType>('local');
  const [editDbLibraryCode, setEditDbLibraryCode] = useState('');
  const [savingEditDb, setSavingEditDb] = useState(false);
  const [cleanupModal, setCleanupModal] = useState<{
    mode: 'single' | 'bulk' | 'duplicates' | 'empty';
    targetDbs: MediaDatabase[];
    deleteTracks: boolean;
    title: string;
    description: string;
  } | null>(null);
  const [cleanupBusy, setCleanupBusy] = useState(false);

  useEffect(() => {
    void loadRuntimeGoogleConfig().then((cfg) => {
      setGoogleOAuthReady(Boolean(cfg.googleOAuthClientId));
    });
    const unsubscribe = initGoogleDriveAuth(
      (user) => {
        setGoogleUser({ email: user.email, displayName: user.displayName });
        setGoogleAuthError(null);
        setGoogleDomainError(null);
      },
      () => {
        setGoogleUser(null);
      }
    );
    return () => {
      unsubscribe();
    };
  }, []);

  const handleGoogleSignIn = useCallback(async (): Promise<string | null> => {
    setGoogleAuthBusy(true);
    setGoogleAuthError(null);
    setGoogleDomainError(null);
    try {
      const { user, accessToken } = await signInWithGoogleDrive();
      setGoogleUser(user);
      return accessToken;
    } catch (err: unknown) {
      if (err instanceof GoogleDriveDomainError) {
        setGoogleDomainError({ hostname: err.hostname, settingsUrl: err.settingsUrl });
        setGoogleAuthError(err.message);
      } else {
        const msg = err instanceof Error ? err.message : 'Google Drive sign-in failed.';
        setGoogleAuthError(msg);
      }
      return null;
    } finally {
      setGoogleAuthBusy(false);
    }
  }, []);

  const handleGoogleSignOut = useCallback(async () => {
    setGoogleAuthBusy(true);
    setGoogleAuthError(null);
    setGoogleDomainError(null);
    try {
      await signOutGoogleDrive();
      setGoogleUser(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not sign out of Google Drive.';
      setGoogleAuthError(msg);
    } finally {
      setGoogleAuthBusy(false);
    }
  }, []);

  // Rescan targeted database
  const [targetRescanDbId, setTargetRescanDbId] = useState<string | null>(null);

  // Generator
  const [isGeneratorOpen, setIsGeneratorOpen] = useState(false);
  const [genEra, setGenEra] = useState('all');
  const [genFormat, setGenFormat] = useState('all');
  const [genEnergy, setGenEnergy] = useState('Peak Party');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const karaokeFileInputRef = useRef<HTMLInputElement>(null);
  const musicFileInputRef = useRef<HTMLInputElement>(null);
  const videoFileInputRef = useRef<HTMLInputElement>(null);

  // Persistent folder addresses (persisted in localStorage and synced to databases)
  const LEGACY_FAKE_PATHS = new Set([
    'C:/Karaoke_Master/Collection_2026',
    'D:/DJ_Music/Master_Audio_Library',
    'D:/Music_Videos/Master_Videos',
  ]);
  const loadScopedPersistentFolders = useCallback(
    (code: string, includeLegacy: boolean) => {
      try {
        const scopedRaw = localStorage.getItem(`SHOWDRIVE_SAVED_MEDIA_FOLDERS::${code}`);
        const raw = scopedRaw || (includeLegacy ? localStorage.getItem('SHOWDRIVE_SAVED_MEDIA_FOLDERS') : null);
        if (raw) {
          const parsed = JSON.parse(raw);
          return {
            karaokeFolder: LEGACY_FAKE_PATHS.has(parsed?.karaokeFolder) ? '' : (parsed?.karaokeFolder || ''),
            musicFolder: LEGACY_FAKE_PATHS.has(parsed?.musicFolder) ? '' : (parsed?.musicFolder || ''),
            videoFolder: LEGACY_FAKE_PATHS.has(parsed?.videoFolder) ? '' : (parsed?.videoFolder || ''),
          };
        }
      } catch {}
      return { karaokeFolder: '', musicFolder: '', videoFolder: '' };
    },
    []
  );

  const [persistentFolders, setPersistentFolders] = useState<{
    karaokeFolder: string;
    musicFolder: string;
    videoFolder: string;
  }>(() => loadScopedPersistentFolders(activeLibraryScope.libraryCode, activeLibraryScope.includeUnassigned));
  const [editingFolderSlot, setEditingFolderSlot] = useState<'karaoke' | 'music' | 'video' | null>(null);

  useEffect(() => {
    setPersistentFolders(
      loadScopedPersistentFolders(activeLibraryScope.libraryCode, activeLibraryScope.includeUnassigned)
    );
  }, [activeLibraryScope.libraryCode, activeLibraryScope.includeUnassigned, loadScopedPersistentFolders]);

  const [savedFolderFeedback, setSavedFolderFeedback] = useState<string | null>(null);
  const hasAttemptedIdbRestoreRef = useRef(false);

  const savePersistentFolder = async (
    category: 'karaoke' | 'music' | 'video',
    newPath: string,
    registerOnServer = true
  ) => {
    const trimmedPath = newPath.trim();
    const key = category === 'karaoke' ? 'karaokeFolder' : category === 'music' ? 'musicFolder' : 'videoFolder';
    const updated = {
      ...persistentFolders,
      [key]: trimmedPath,
    };
    setPersistentFolders(updated);
    try {
      localStorage.setItem(
        `SHOWDRIVE_SAVED_MEDIA_FOLDERS::${activeLibraryScope.libraryCode}`,
        JSON.stringify(updated)
      );
    } catch {}

    const label = category === 'karaoke' ? 'Karaoke' : category === 'music' ? 'Strictly Music' : 'Music Videos';
    const driveFolderId = extractGoogleDriveFolderId(trimmedPath);
    const detectedSource: MediaSourceType = driveFolderId ? 'gdrive' : 'local';

    setSavedFolderFeedback(
      driveFolderId
        ? `✓ Saved ${label} Google Drive folder link for ${activeLibraryScope.libraryCode}. Scanning all nested subdirectories...`
        : `✓ Saved ${label} folder address for ${activeLibraryScope.libraryCode}: "${trimmedPath}"`
    );
    setTimeout(() => setSavedFolderFeedback(null), 4500);

    if (!registerOnServer || !trimmedPath) return;

    if (libraryReadOnly) {
      setSyncStatus('Protected Library Mode: Master libraries can only be changed by an Admin.');
      setTimeout(() => setSyncStatus(null), 4000);
      return;
    }

    // Also register or update database on server tagged with the active Library Code
    try {
      const res = await fetch('/api/media/databases', {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          name: `${label} Master Vault`,
          folderUrl: trimmedPath,
          source: detectedSource,
          libraryCode: activeLibraryScope.libraryCode,
        }),
      });
      const data = await res.json();
      if (data?.database) {
        setDatabases((prev) => {
          const map = new Map<string, MediaDatabase>();
          prev.forEach((d) => map.set(d.id, d));
          map.set(data.database.id, data.database);
          return Array.from(map.values());
        });
        void idbSaveDatabase(data.database);
        if (driveFolderId) {
          void handleScanGoogleDriveFolder(trimmedPath, data.database.name, data.database.id, category);
        }
      }
    } catch {}
  };

  // Debounce search query so typing doesn't hammer the server on 250k+ track vaults
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery);
      setTrackOffset(0);
    }, 200);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Persist Folder Tree & AutoMix visibility and draft queue
  useEffect(() => {
    try {
      window.localStorage.setItem('showdrive_show_folder_tree', String(showFolderTree));
    } catch {
      // ignore storage errors
    }
  }, [showFolderTree]);

  useEffect(() => {
    try {
      window.localStorage.setItem('showdrive_show_automix_window', String(showAutoMixWindow));
    } catch {
      // ignore storage errors
    }
  }, [showAutoMixWindow]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        'showdrive_automix_draft',
        JSON.stringify({
          name: autoMixName,
          playlistId: autoMixPlaylistId,
          tracks: autoMixTracks.slice(0, 500),
        })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [autoMixName, autoMixPlaylistId, autoMixTracks]);

  const showAutoMixNotice = useCallback((msg: string) => {
    setAutoMixStatus(msg);
    setTimeout(() => {
      setAutoMixStatus((curr) => (curr === msg ? null : curr));
    }, 3000);
  }, []);

  useEffect(() => {
    if (!syncStatus || isScanning) return;
    const t = window.setTimeout(() => setSyncStatus(null), 3000);
    return () => window.clearTimeout(t);
  }, [syncStatus, isScanning]);

  const fetchFolderTree = useCallback(async () => {
    setFolderTreeLoading(true);
    try {
      const treeParams = buildLibraryScopeQueryParams(effectiveFetchScope, new URLSearchParams());
      treeParams.set('archived', showArchived ? 'true' : 'false');
      const res = await safeFetchJson<{ trees: MediaDatabaseFolderTree[]; totalTracks?: number }>(
        `/api/media/folder-tree?${treeParams.toString()}`,
        undefined,
        { trees: [] }
      );
      if (Array.isArray(res.data?.trees)) {
        setFolderTrees(res.data.trees);
      }
    } finally {
      setFolderTreeLoading(false);
    }
  }, [showArchived, effectiveFetchScope?.libraryCode, effectiveFetchScope?.includeUnassigned, showAllLibraryCodes]);

  // Reset pagination & multi-selection when filters change
  useEffect(() => {
    setTrackOffset(0);
    setSelectedTrackIds([]);
    lastClickedTrackIdxRef.current = null;
  }, [selectedCategory, selectedFormat, selectedDbId, selectedFolderPrefix, showArchived]);

  // Fetch paginated tracks from server scoped to the active Library Code
  const fetchTrackPage = async (offsetOverride?: number) => {
    const activeOffset = offsetOverride !== undefined ? offsetOverride : trackOffset;
    const params = buildLibraryScopeQueryParams(effectiveFetchScope, new URLSearchParams());
    params.set('limit', String(PAGE_SIZE));
    params.set('offset', String(activeOffset));
    params.set('archived', showArchived ? 'true' : 'false');
    if (selectedCategory !== 'all') params.set('category', selectedCategory);
    if (selectedFormat !== 'all') params.set('format', selectedFormat);
    if (selectedDbId !== 'all') params.set('databaseId', selectedDbId);
    if (selectedFolderPrefix) params.set('folderPrefix', selectedFolderPrefix);
    if (debouncedQuery.trim()) params.set('query', debouncedQuery.trim());

    const trackRes = await safeFetchJson<{
      tracks: MediaTrack[];
      totalMatched?: number;
      totalCount?: number;
      hasMore?: boolean;
      summary?: {
        activeCount: number;
        archivedCount: number;
        formatCounts: { all: number; zip: number; 'cdg+mp3': number; mp4: number; mp3: number; wav: number };
        categoryCounts?: { all: number; karaoke: number; music: number; video: number };
      };
    }>(`/api/media/tracks?${params.toString()}`, undefined, { tracks: [] });

    if (trackRes.data?.tracks) {
      const uniqueTrackMap = new Map<string, MediaTrack>();
      trackRes.data.tracks.forEach((t) => {
        if (!uniqueTrackMap.has(t.id)) {
          uniqueTrackMap.set(t.id, t);
        }
      });
      setTracks(Array.from(uniqueTrackMap.values()));
      setTotalMatchedTracks(trackRes.data.totalMatched ?? uniqueTrackMap.size);
      setTotalVaultCount(trackRes.data.totalCount ?? uniqueTrackMap.size);
      setHasMoreTracks(Boolean(trackRes.data.hasMore));
      if (trackRes.data.summary) {
        setTrackSummary({
          ...trackRes.data.summary,
          categoryCounts: trackRes.data.summary.categoryCounts || {
            all: trackRes.data.summary.formatCounts.all,
            karaoke: 0,
            music: 0,
            video: 0,
          },
        });
      }
    }
  };

  // Load databases, paginated tracks, folder tree, and playlists scoped to the active Library Code
  const fetchData = async (offsetOverride?: number) => {
    try {
      setLoading(true);
      const dbParams = buildLibraryScopeQueryParams(effectiveFetchScope, new URLSearchParams());
      const dbEndpoint = dbParams.toString() ? `/api/media/databases?${dbParams.toString()}` : '/api/media/databases';

      const [dbRes, plRes] = await Promise.all([
        safeFetchJson<{ databases: MediaDatabase[]; unassignedCount?: number }>(dbEndpoint, undefined, {
          databases: [],
        }),
        safeFetchJson<{ playlists: Playlist[] }>('/api/playlists', undefined, { playlists: [] }),
        fetchTrackPage(offsetOverride),
        fetchFolderTree(),
      ]);

      const serverDbs = dbRes.data?.databases || [];
      setUnassignedDbCount(typeof dbRes.data?.unassignedCount === 'number' ? dbRes.data.unassignedCount : 0);
      const serverPlaylists = plRes.data?.playlists || [];

      if (serverDbs.length > 0) {
        const uniqueDbMap = new Map<string, MediaDatabase>();
        serverDbs.forEach((d) => {
          if (d?.id) uniqueDbMap.set(d.id, d);
        });
        const deduped = Array.from(uniqueDbMap.values());
        setDatabases(deduped);
        void idbSaveDatabases(deduped);
      } else if (!hasAttemptedIdbRestoreRef.current && !showAllLibraryCodes) {
        hasAttemptedIdbRestoreRef.current = true;
        // Only restore IndexedDB cached databases that match THIS active Library Code!
        const allCachedDbs = await idbGetAllDatabases();
        const cachedDbs = allCachedDbs.filter((d) => matchesLibraryScope(d.libraryCode, activeLibraryScope));
        if (cachedDbs.length > 0) {
          setSyncStatus(
            `Restoring ${cachedDbs.length} saved librar${cachedDbs.length === 1 ? 'y' : 'ies'} for ${activeLibraryScope.libraryCode}...`
          );
          let restoredTracksTotal = 0;
          for (const savedDb of cachedDbs) {
            try {
              const createRes = await safeFetchJson<{ database: MediaDatabase }>('/api/media/databases', {
                method: 'POST',
                headers: getAuthHeaders(true),
                body: JSON.stringify({
                  name: savedDb.name,
                  folderUrl: savedDb.folderUrl,
                  source: savedDb.source,
                  category: savedDb.category,
                  libraryCode: savedDb.libraryCode || activeLibraryScope.libraryCode,
                }),
              });
              const activeDb = createRes.data?.database;
              if (!activeDb) continue;

              const cachedTracks = await idbGetTracksForDatabase(savedDb.id);
              if (cachedTracks.length > 0) {
                const BATCH_SIZE = 2000;
                for (let i = 0; i < cachedTracks.length; i += BATCH_SIZE) {
                  const batch = cachedTracks.slice(i, i + BATCH_SIZE).map((t) => ({
                    title: t.title,
                    artist: t.artist,
                    format: t.format,
                    category: t.category || savedDb.category,
                    filePath: t.filePath,
                    key: t.keySignature,
                    bpm: t.bpm,
                    genre: t.genre,
                    era: t.era,
                    durationSec: t.durationSec,
                    discId: t.discId,
                    fileSizeBytes: t.fileSizeBytes,
                  }));
                  await safeFetchJson('/api/media/scan-folder', {
                    method: 'POST',
                    headers: getAuthHeaders(true),
                    body: JSON.stringify({
                      databaseId: activeDb.id,
                      category: savedDb.category,
                      tracks: batch,
                    }),
                  });
                }
                restoredTracksTotal += cachedTracks.length;
                // Re-key IndexedDB entries if backend assigned a new database ID
                if (activeDb.id !== savedDb.id) {
                  await idbDeleteDatabasesAndTracks([savedDb.id], true);
                  await idbSaveDatabase({ ...activeDb, trackCount: cachedTracks.length });
                  await idbSaveTracksBatch(
                    activeDb.id,
                    cachedTracks.map((t) => ({
                      title: t.title,
                      artist: t.artist,
                      format: t.format,
                      category: t.category || savedDb.category,
                      filePath: t.filePath,
                      key: t.keySignature,
                      bpm: t.bpm,
                      genre: t.genre,
                      era: t.era,
                      durationSec: t.durationSec,
                      discId: t.discId,
                      fileSizeBytes: t.fileSizeBytes,
                    }))
                  );
                }
              }
            } catch {
              // continue restoring remaining libraries
            }
          }

          // Re-fetch hydrated backend state
          const [refreshedDbRes, refreshedPlRes] = await Promise.all([
            safeFetchJson<{ databases: MediaDatabase[] }>(dbEndpoint, undefined, { databases: [] }),
            safeFetchJson<{ playlists: Playlist[] }>('/api/playlists', undefined, { playlists: [] }),
            fetchTrackPage(0),
            fetchFolderTree(),
          ]);
          const refreshedMap = new Map<string, MediaDatabase>();
          (refreshedDbRes.data?.databases || []).forEach((d) => {
            if (d?.id) refreshedMap.set(d.id, d);
          });
          setDatabases(Array.from(refreshedMap.values()));
          if (refreshedPlRes.data?.playlists) setPlaylists(refreshedPlRes.data.playlists);
          setSyncStatus(
            `Restored ${refreshedMap.size} saved folder${refreshedMap.size === 1 ? '' : 's'} (${restoredTracksTotal.toLocaleString()} tracks).`
          );
          setTimeout(() => setSyncStatus(null), 4000);
          return;
        } else {
          setDatabases([]);
        }
      } else {
        setDatabases([]);
      }

      if (serverPlaylists.length > 0) {
        setPlaylists(serverPlaylists);
        void idbSavePlaylists(serverPlaylists);
      } else {
        const cachedPlaylists = await idbGetAllPlaylists();
        if (cachedPlaylists.length > 0) {
          setPlaylists(cachedPlaylists);
        } else {
          setPlaylists([]);
        }
      }
    } catch (e) {
      console.warn('Notice: Offline or initializing media databases', e);
    } finally {
      setLoading(false);
    }
  };

  // Reload and cleanly isolate libraries whenever active Venue / Library Code changes
  useEffect(() => {
    hasAttemptedIdbRestoreRef.current = false;
    setSelectedDbId('all');
    setSelectedFolderPrefix(null);
    setSelectedDbIds([]);
    setTrackOffset(0);
    setDatabases([]);
    setTracks([]);
    setFolderTrees([]);
    void fetchData(0);
  }, [activeLibraryScope.libraryCode, activeLibraryScope.includeUnassigned, showAllLibraryCodes]);

  useEffect(() => {
    fetchTrackPage().catch(() => {});
  }, [
    trackOffset,
    selectedCategory,
    selectedFormat,
    selectedDbId,
    selectedFolderPrefix,
    debouncedQuery,
    showArchived,
    activeLibraryScope.libraryCode,
    activeLibraryScope.includeUnassigned,
    showAllLibraryCodes,
  ]);

  useEffect(() => {
    void fetchFolderTree();
  }, [fetchFolderTree]);

  // AutoMix Playlist Handlers (drag-and-drop folder/selection/single, sort, rename, save, load, deck launch)
  const appendTracksToAutoMix = useCallback(
    (incoming: MediaTrack[], sourceLabel?: string) => {
      if (!incoming || incoming.length === 0) {
        showAutoMixNotice('No playable tracks found to add.');
        return;
      }
      let addedCount = 0;
      setAutoMixTracks((prev) => {
        const existingIds = new Set(prev.map((t) => t.id));
        const uniqueNew = incoming.filter((t) => !existingIds.has(t.id));
        addedCount = uniqueNew.length;
        if (uniqueNew.length === 0) return prev;
        const combined = [...prev, ...uniqueNew];
        return autoMixSortMode === 'custom' ? combined : sortAutoMixTracks(combined, autoMixSortMode);
      });
      setShowAutoMixWindow(true);
      if (addedCount > 0) {
        setAutoMixDirty(true);
        showAutoMixNotice(
          sourceLabel
            ? `Added ${addedCount} ${addedCount === 1 ? 'track' : 'tracks'} from "${sourceLabel}"`
            : `Added ${addedCount} ${addedCount === 1 ? 'track' : 'tracks'} to AutoMix`
        );
      } else {
        showAutoMixNotice('Those tracks are already in AutoMix');
      }
    },
    [autoMixSortMode, showAutoMixNotice]
  );

  const handleAddFolderToAutoMix = useCallback(
    async (databaseId: string, folderPrefix: string | null, folderLabel: string) => {
      setShowAutoMixWindow(true);
      setAutoMixDropBusy(true);
      try {
        const params = buildLibraryScopeQueryParams(effectiveFetchScope, new URLSearchParams());
        params.set('limit', '500');
        params.set('offset', '0');
        params.set('archived', 'false');
        if (databaseId && databaseId !== 'all') params.set('databaseId', databaseId);
        if (folderPrefix) params.set('folderPrefix', folderPrefix);
        const res = await safeFetchJson<{ tracks: MediaTrack[]; totalMatched?: number }>(
          `/api/media/tracks?${params.toString()}`,
          undefined,
          { tracks: [] }
        );
        const fetched = res.data?.tracks || [];
        appendTracksToAutoMix(fetched, folderLabel);
      } finally {
        setAutoMixDropBusy(false);
      }
    },
    [appendTracksToAutoMix, effectiveFetchScope?.libraryCode, effectiveFetchScope?.includeUnassigned, showAllLibraryCodes]
  );

  const handleAutoMixDropPayload = useCallback(
    (payload: AutoMixDragPayload) => {
      if (payload.kind === 'folder') {
        void handleAddFolderToAutoMix(payload.databaseId, payload.folderPrefix, payload.label);
      } else if (payload.kind === 'tracks' && Array.isArray(payload.tracks)) {
        const label =
          payload.tracks.length === 1
            ? payload.tracks[0]?.title
            : `${payload.tracks.length} selected songs`;
        appendTracksToAutoMix(payload.tracks, label);
      }
    },
    [appendTracksToAutoMix, handleAddFolderToAutoMix]
  );

  const handleAutoMixSortChange = useCallback((mode: AutoMixSortMode) => {
    setAutoMixSortMode(mode);
    if (mode !== 'custom') {
      setAutoMixTracks((prev) => sortAutoMixTracks(prev, mode));
      setAutoMixDirty(true);
    }
  }, []);

  const handleAutoMixShuffle = useCallback(() => {
    setAutoMixSortMode('custom');
    setAutoMixTracks((prev) => {
      const next = [...prev];
      for (let i = next.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [next[i], next[j]] = [next[j], next[i]];
      }
      return next;
    });
    setAutoMixDirty(true);
    showAutoMixNotice('Shuffled AutoMix order');
  }, [showAutoMixNotice]);

  const handleAutoMixReverse = useCallback(() => {
    setAutoMixSortMode('custom');
    setAutoMixTracks((prev) => [...prev].reverse());
    setAutoMixDirty(true);
    showAutoMixNotice('Reversed AutoMix order');
  }, [showAutoMixNotice]);

  const handleAutoMixReorder = useCallback((fromIdx: number, toIdx: number) => {
    setAutoMixSortMode('custom');
    setAutoMixTracks((prev) => {
      if (fromIdx < 0 || toIdx < 0 || fromIdx >= prev.length || toIdx >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
    setAutoMixDirty(true);
  }, []);

  const handleAutoMixRemoveTrack = useCallback((trackId: string) => {
    setAutoMixTracks((prev) => prev.filter((t) => t.id !== trackId));
    setAutoMixDirty(true);
  }, []);

  const handleAutoMixClear = useCallback(() => {
    setAutoMixTracks([]);
    setAutoMixDirty(true);
  }, []);

  const handleAutoMixNew = useCallback(() => {
    setAutoMixPlaylistId(null);
    setAutoMixName(`AutoMix Set ${new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`);
    setAutoMixTracks([]);
    setAutoMixSortMode('custom');
    setAutoMixDirty(false);
    showAutoMixNotice('Started new AutoMix playlist');
  }, [showAutoMixNotice]);

  const handleSaveAutoMixPlaylist = useCallback(
    async (mode: 'save' | 'save_as') => {
      const trimmedName = autoMixName.trim();
      if (!trimmedName || autoMixTracks.length === 0) return;
      setAutoMixSaving(true);
      try {
        const totalDurationMin = Math.max(
          1,
          Math.round(autoMixTracks.reduce((acc, t) => acc + (t.durationSec || 0), 0) / 60)
        );
        const payload = {
          name: trimmedName,
          description: `AutoMix playlist (${autoMixTracks.length} tracks · ${totalDurationMin}m)`,
          trackIds: autoMixTracks.map((t) => t.id),
          tracks: autoMixTracks.slice(0, 500),
          targetDurationMin: totalDurationMin,
          tags: ['AutoMix'],
          sortMode: autoMixSortMode,
        };

        const isUpdating = mode === 'save' && Boolean(autoMixPlaylistId);
        const url = isUpdating ? `/api/playlists/${encodeURIComponent(autoMixPlaylistId!)}` : '/api/playlists';
        const res = await safeFetchJson<{ playlist?: Playlist; error?: string }>(url, {
          method: isUpdating ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        const saved = res.data?.playlist;
        if (saved) {
          const enrichedSaved: Playlist = {
            ...saved,
            tracks: saved.tracks && saved.tracks.length > 0 ? saved.tracks : autoMixTracks.slice(0, 500),
          };
          writeCachedPlaylistTracks(enrichedSaved.id, enrichedSaved.tracks || []);
          setAutoMixPlaylistId(enrichedSaved.id);
          setAutoMixDirty(false);
          setPlaylists((prev) => {
            const exists = prev.some((p) => p.id === enrichedSaved.id);
            const next = exists
              ? prev.map((p) => (p.id === enrichedSaved.id ? enrichedSaved : p))
              : [enrichedSaved, ...prev];
            void idbSavePlaylists(next);
            return next;
          });
          window.dispatchEvent(new CustomEvent('showdrive:playlists-changed'));
          showAutoMixNotice(isUpdating ? `Updated "${enrichedSaved.name}"` : `Saved "${enrichedSaved.name}"`);
        } else {
          showAutoMixNotice(res.data?.error || 'Could not save playlist');
        }
      } finally {
        setAutoMixSaving(false);
      }
    },
    [autoMixName, autoMixPlaylistId, autoMixSortMode, autoMixTracks, showAutoMixNotice]
  );

  const dispatchAutoMixPlayback = useCallback(
    (name: string, queueTracks: MediaTrack[]) => {
      if (queueTracks.length === 0) return;
      window.dispatchEvent(
        new CustomEvent('showdrive:load-automix-playlist', {
          detail: {
            name: name.trim() || 'AutoMix Playlist',
            tracks: queueTracks,
            autoplay: true,
          },
        })
      );
      showAutoMixNotice(`Playing "${name.trim() || 'AutoMix Playlist'}" (${queueTracks.length} tracks · AutoMix ON)`);
    },
    [showAutoMixNotice]
  );

  const handleLoadSavedPlaylistIntoAutoMix = useCallback(
    async (playlistId: string, autoPlay = false) => {
      const target = playlists.find((p) => p.id === playlistId);
      if (!target) {
        showAutoMixNotice('Saved playlist not found.');
        return;
      }
      setShowAutoMixWindow(true);
      setAutoMixDropBusy(true);
      try {
        let resolved: MediaTrack[] = [];
        if (target.trackIds && target.trackIds.length > 0) {
          const res = await safeFetchJson<{ tracks: MediaTrack[] }>('/api/media/tracks/resolve', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ trackIds: target.trackIds }),
          });
          if (Array.isArray(res.data?.tracks) && res.data.tracks.length > 0) {
            resolved = res.data.tracks;
          }
        }

        // Merge fallback track snapshots (playlist.tracks, localStorage snapshot, and currently loaded tracks)
        const cachedSnapshot = readCachedPlaylistTracks(target.id);
        const embeddedSnapshot = Array.isArray(target.tracks) ? target.tracks : [];
        const fallbackPool = new Map<string, MediaTrack>();
        [...embeddedSnapshot, ...cachedSnapshot, ...tracks].forEach((t) => {
          if (t?.id && !fallbackPool.has(t.id)) fallbackPool.set(t.id, t);
        });

        if (resolved.length < (target.trackIds?.length || 0)) {
          const resolvedById = new Map(resolved.map((t) => [t.id, t]));
          const merged: MediaTrack[] = [];
          const seen = new Set<string>();
          for (const id of target.trackIds || []) {
            const match = resolvedById.get(id) || fallbackPool.get(id);
            if (match && !seen.has(match.id)) {
              seen.add(match.id);
              merged.push(match);
            }
          }
          if (merged.length > resolved.length) {
            resolved = merged;
          }
        }

        if (resolved.length === 0) {
          resolved = embeddedSnapshot.length > 0 ? embeddedSnapshot : cachedSnapshot;
        }

        setAutoMixPlaylistId(target.id);
        setAutoMixName(target.name);
        setAutoMixSortMode((target.sortMode as AutoMixSortMode) || 'custom');
        setAutoMixTracks(resolved);
        setAutoMixDirty(false);

        if (resolved.length === 0) {
          showAutoMixNotice(
            `Playlist "${target.name}" has no matching tracks in the current vault. Re-scan its folder or drag tracks in and click Save.`
          );
          return;
        }

        writeCachedPlaylistTracks(target.id, resolved);

        if (autoPlay) {
          dispatchAutoMixPlayback(target.name, resolved);
        } else {
          showAutoMixNotice(`Loaded "${target.name}" (${resolved.length} tracks)`);
        }
      } finally {
        setAutoMixDropBusy(false);
      }
    },
    [dispatchAutoMixPlayback, playlists, showAutoMixNotice, tracks]
  );

  const handleDeleteSavedPlaylist = useCallback(
    async (playlistId: string) => {
      const res = await safeFetchJson<{ success?: boolean }>(`/api/playlists/${encodeURIComponent(playlistId)}`, {
        method: 'DELETE',
      });
      if (res.data?.success) {
        setPlaylists((prev) => {
          const next = prev.filter((p) => p.id !== playlistId);
          void idbSavePlaylists(next);
          return next;
        });
        if (autoMixPlaylistId === playlistId) {
          setAutoMixPlaylistId(null);
          setAutoMixDirty(true);
        }
        window.dispatchEvent(new CustomEvent('showdrive:playlists-changed'));
        showAutoMixNotice('Deleted saved playlist');
      }
    },
    [autoMixPlaylistId, showAutoMixNotice]
  );

  const handleStartAutoMixOnDecks = useCallback(() => {
    if (autoMixTracks.length === 0) return;
    dispatchAutoMixPlayback(autoMixName, autoMixTracks);
  }, [autoMixName, autoMixTracks, dispatchAutoMixPlayback]);

  // Multi-select helpers for Tracks list
  const selectedTrackIdSet = useMemo(() => new Set(selectedTrackIds), [selectedTrackIds]);

  const handleToggleSelectTrack = useCallback(
    (trackId: string, rowIndex: number, shiftKey: boolean) => {
      setSelectedTrackIds((prev) => {
        const next = new Set(prev);
        if (shiftKey && lastClickedTrackIdxRef.current !== null && lastClickedTrackIdxRef.current !== rowIndex) {
          const start = Math.min(lastClickedTrackIdxRef.current, rowIndex);
          const end = Math.max(lastClickedTrackIdxRef.current, rowIndex);
          for (let i = start; i <= end; i++) {
            const tr = tracks[i];
            if (tr && !tr.isArchived) next.add(tr.id);
          }
        } else if (next.has(trackId)) {
          next.delete(trackId);
        } else {
          next.add(trackId);
        }
        return Array.from(next);
      });
      lastClickedTrackIdxRef.current = rowIndex;
    },
    [tracks]
  );

  const handleSelectAllVisibleTracks = useCallback(() => {
    const activeVisibleIds = tracks.filter((t) => !t.isArchived).map((t) => t.id);
    if (activeVisibleIds.length > 0 && activeVisibleIds.every((id) => selectedTrackIdSet.has(id))) {
      setSelectedTrackIds([]);
    } else {
      setSelectedTrackIds(activeVisibleIds);
    }
  }, [selectedTrackIdSet, tracks]);

  const handleAddSelectedToAutoMix = useCallback(() => {
    if (selectedTrackIds.length === 0) return;
    const selected = tracks.filter((t) => selectedTrackIdSet.has(t.id));
    appendTracksToAutoMix(selected, `${selected.length} selected songs`);
    setSelectedTrackIds([]);
  }, [appendTracksToAutoMix, selectedTrackIdSet, selectedTrackIds.length, tracks]);

  const handleTrackRowDragStart = useCallback(
    (e: React.DragEvent, track: MediaTrack) => {
      const dragTracks =
        selectedTrackIdSet.has(track.id) && selectedTrackIds.length > 1
          ? tracks.filter((t) => selectedTrackIdSet.has(t.id))
          : [track];
      const payload: AutoMixDragPayload = {
        kind: 'tracks',
        tracks: dragTracks,
      };
      e.dataTransfer.setData(AUTOMIX_DRAG_MIME, JSON.stringify(payload));
      e.dataTransfer.setData(
        'text/plain',
        dragTracks.length === 1 ? `${track.artist} - ${track.title}` : `${dragTracks.length} selected tracks`
      );
      e.dataTransfer.effectAllowed = 'copy';
    },
    [selectedTrackIdSet, selectedTrackIds.length, tracks]
  );

  // Fallback folder trees built from connected databases if server tree hasn't hydrated yet
  const effectiveFolderTrees = useMemo<MediaDatabaseFolderTree[]>(() => {
    if (folderTrees.length > 0) return folderTrees;
    return databases.map((db) => ({
      databaseId: db.id,
      name: db.name,
      source: db.source,
      folderUrl: db.folderUrl,
      totalTracks: db.trackCount || 0,
      rootDirectTrackCount: db.trackCount || 0,
      children: [],
    }));
  }, [databases, folderTrees]);

  const activeFolderLabel = useMemo(() => {
    if (selectedDbId === 'all' && !selectedFolderPrefix) return null;
    const dbName = databases.find((d) => d.id === selectedDbId)?.name || 'Folder';
    if (!selectedFolderPrefix) return dbName;
    if (selectedFolderPrefix === '__root__') return `${dbName} / Root files`;
    return `${dbName} / ${selectedFolderPrefix.replace(/\//g, ' / ')}`;
  }, [databases, selectedDbId, selectedFolderPrefix]);

  // Process & save scanned tracks to database in safe memory-bounded batches
  const importScannedTracks = async (
    scannedItems: ScannedFileItem[],
    folderLabel: string,
    existingDbId?: string,
    category: 'karaoke' | 'music' | 'video' = 'karaoke',
    sourceOverride?: MediaSourceType,
    folderUrlOverride?: string
  ) => {
    setIsScanning(true);
    const catLabel = category === 'karaoke' ? 'Karaoke' : category === 'music' ? 'Strictly Music' : 'Music Videos';
    setScanMessage(`Parsing ${scannedItems.length.toLocaleString()} ${catLabel} files across all subfolders...`);

    const parsedTracks = await processScannedFilesAsync(
      scannedItems,
      (msg) => setScanMessage(msg),
      () => cancelScanRef.current
    );

    if (parsedTracks.length === 0) {
      setIsScanning(false);
      setScanMessage(null);
      setSyncStatus(`No valid media files found in ${folderLabel}. Checked ${scannedItems.length.toLocaleString()} files.`);
      setTimeout(() => setSyncStatus(null), 4000);
      return;
    }

    try {
      let dbId = existingDbId;

      // If no existing db target, create or find one
      if (!dbId) {
        const cleanName = folderLabel.replace(/^local:\/\//, '') || `${catLabel} Library`;
        const resolvedSource: MediaSourceType = sourceOverride || 'local';
        const resolvedFolderUrl = folderUrlOverride || `local://${cleanName}`;
        const createRes = await safeFetchJson<{ database: MediaDatabase }>('/api/media/databases', {
          method: 'POST',
          headers: getAuthHeaders(true),
          body: JSON.stringify({
            name: resolvedSource === 'gdrive' ? cleanName : `${cleanName} (${catLabel} Library)`,
            folderUrl: resolvedFolderUrl,
            source: resolvedSource,
            category,
            libraryCode: activeLibraryScope.libraryCode,
          }),
        });

        if (createRes.data?.database) {
          const createdDb = createRes.data.database;
          dbId = createdDb.id;
          setDatabases((prev) => {
            const map = new Map<string, MediaDatabase>();
            prev.forEach((d) => map.set(d.id, d));
            map.set(createdDb.id, createdDb);
            return Array.from(map.values());
          });
        }
      }

      if (dbId) {
        const categorizedTracks = parsedTracks.map((t) => ({ ...t, category }));
        const totalToIngest = categorizedTracks.length;
        setScanMessage(`Indexing ${totalToIngest.toLocaleString()} tracks into ${catLabel} vault in safe chunks...`);
        // Batch in chunks of 2,000 tracks (~300KB JSON each) to avoid 413/OOM and minimize HTTP round-trips
        const BATCH_SIZE = 2000;
        let lastUpdatedDb: MediaDatabase | null = null;
        let totalAdded = 0;

        const totalChunks = Math.ceil(totalToIngest / BATCH_SIZE);
        for (let i = 0; i < totalToIngest; i += BATCH_SIZE) {
          if (cancelScanRef.current) break;
          const chunkIdx = Math.floor(i / BATCH_SIZE);
          const chunk = categorizedTracks.slice(i, i + BATCH_SIZE);
          setScanMessage(
            `Indexing batch ${chunkIdx + 1} / ${totalChunks} (${Math.min(i + chunk.length, totalToIngest).toLocaleString()} / ${totalToIngest.toLocaleString()} tracks)...`
          );

          const scanRes = await safeFetchJson<{ database: MediaDatabase; addedCount: number }>(
            '/api/media/scan-folder',
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                databaseId: dbId,
                category,
                tracks: chunk,
              }),
            }
          );

          if (scanRes.data?.database) {
            lastUpdatedDb = scanRes.data.database;
            totalAdded += scanRes.data.addedCount || 0;
          }
          await yieldToMainThread();
        }

        const wasCancelled = cancelScanRef.current;

        // Mirror scanned database & tracks to browser IndexedDB so library survives refreshes & container restarts
        if (lastUpdatedDb) {
          await idbSaveDatabase(lastUpdatedDb);
        }
        setScanMessage(`Saving ${totalToIngest.toLocaleString()} tracks to local browser vault...`);
        await idbSaveTracksBatch(dbId, categorizedTracks);

        setSyncStatus(
          wasCancelled
            ? `Scan stopped early. Saved ${totalAdded.toLocaleString()} tracks to ${(lastUpdatedDb as any)?.name || 'Local Library'}.`
            : `Successfully indexed & saved ${totalAdded.toLocaleString()} tracks into ${(lastUpdatedDb as any)?.name || 'Local Library'}!`
        );
        setTrackOffset(0);
        await fetchData(0);
        setTimeout(() => setSyncStatus(null), 5000);
      } else {
        setPendingTracksToImport(parsedTracks.slice(0, 5000));
      }
    } catch (err) {
      console.warn('Notice during import:', err);
      setSyncStatus('Notice: Media scan encountered an interruption. Already-indexed tracks were saved.');
    } finally {
      cancelScanRef.current = false;
      setIsScanning(false);
      setScanMessage(null);
      setTargetRescanDbId(null);
    }
  };

  // Local folder picker using Directory Access API with full subfolder recursion
  const handlePickLocalDirectory = async (existingDbId?: string) => {
    if (existingDbId) setTargetRescanDbId(existingDbId);

    if ('showDirectoryPicker' in window) {
      try {
        cancelScanRef.current = false;
        setIsScanning(true);
        setScanMessage('Requesting folder permission...');
        const dirHandle = await (window as unknown as { showDirectoryPicker: () => Promise<any> }).showDirectoryPicker();

        setNewDbSource('local');
        setNewDbName(`${dirHandle.name} (Local Library)`);
        setNewDbFolderUrl(`local://${dirHandle.name}`);

        setScanMessage(`Scanning "${dirHandle.name}" and all subfolders...`);
        const items = await scanDirectoryHandleRecursively(
          dirHandle,
          '',
          (count, curDir) => {
            setScanMessage(`Scanning "${curDir}"... Found ${count.toLocaleString()} media files`);
          },
          () => cancelScanRef.current
        );

        await importScannedTracks(items, dirHandle.name, existingDbId);
      } catch (err: unknown) {
        setIsScanning(false);
        setScanMessage(null);
        if ((err as Error)?.name !== 'AbortError') {
          console.warn('Directory picker cancelled or unsupported, falling back to input:', err);
          fileInputRef.current?.click();
        }
      }
    } else {
      fileInputRef.current?.click();
    }
  };

  // Dedicated upload trigger for Karaoke, Strictly Music, or Music Videos
  const handleUploadCategoryFolder = async (category: 'karaoke' | 'music' | 'video') => {
    const label = category === 'karaoke' ? 'Karaoke' : category === 'music' ? 'Strictly Music' : 'Music Videos';
    if ('showDirectoryPicker' in window) {
      try {
        cancelScanRef.current = false;
        setIsScanning(true);
        setScanMessage(`Select your ${label} root folder (subfolders will be scanned)...`);
        const dirHandle = await (window as unknown as { showDirectoryPicker: () => Promise<any> }).showDirectoryPicker();

        // Update persistent folder address without duplicating DB creation before importScannedTracks
        void savePersistentFolder(category, `local://${dirHandle.name}`, false);

        setScanMessage(`Scanning ${label} folder "${dirHandle.name}" and all subfolders...`);
        const items = await scanDirectoryHandleRecursively(
          dirHandle,
          '',
          (count, curDir) => {
            setScanMessage(`Scanning "${curDir}"... Found ${count.toLocaleString()} media files`);
          },
          () => cancelScanRef.current
        );

        await importScannedTracks(items, dirHandle.name, undefined, category);
      } catch (err: unknown) {
        setIsScanning(false);
        setScanMessage(null);
        if ((err as Error)?.name !== 'AbortError') {
          // Fall back to hidden file input
          if (category === 'karaoke') karaokeFileInputRef.current?.click();
          else if (category === 'music') musicFileInputRef.current?.click();
          else videoFileInputRef.current?.click();
        }
      }
    } else {
      if (category === 'karaoke') karaokeFileInputRef.current?.click();
      else if (category === 'music') musicFileInputRef.current?.click();
      else videoFileInputRef.current?.click();
    }
  };

  // Dedicated category file input handler (chunked with main-thread yields for 250k+ libraries)
  const handleCategoryFileInputChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
    category: 'karaoke' | 'music' | 'video'
  ) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    cancelScanRef.current = false;
    const label = category === 'karaoke' ? 'Karaoke' : category === 'music' ? 'Strictly Music' : 'Music Videos';
    setIsScanning(true);
    setScanMessage(`Reading ${files.length.toLocaleString()} ${label} files across all subfolders...`);

    const items: ScannedFileItem[] = [];
    let rootFolderName = `${label} Library`;
    let lastReport = Date.now();

    for (let i = 0; i < files.length; i++) {
      if (cancelScanRef.current) break;
      const f = files[i];
      if (i === 0 && f.webkitRelativePath) {
        rootFolderName = f.webkitRelativePath.split('/')[0] || rootFolderName;
      }
      if (isSupportedMediaFileName(f.name)) {
        const relPath = f.webkitRelativePath || f.name;
        registerLocalMediaSource({ name: f.name, relativePath: relPath }, f);
        items.push({
          name: f.name,
          relativePath: relPath,
          fileSizeBytes: f.size,
        });
      }
      if (i > 0 && i % 4000 === 0) {
        const now = Date.now();
        if (now - lastReport >= 250) {
          setScanMessage(`Reading ${label} library (${i.toLocaleString()} / ${files.length.toLocaleString()} files, ${items.length.toLocaleString()} media)...`);
          lastReport = now;
        }
        await yieldToMainThread();
      }
    }

    // Persist folder address without duplicating DB creation before importScannedTracks
    void savePersistentFolder(category, `local://${rootFolderName}`, false);

    await importScannedTracks(items, rootFolderName, undefined, category);

    // Reset inputs
    if (category === 'karaoke' && karaokeFileInputRef.current) karaokeFileInputRef.current.value = '';
    if (category === 'music' && musicFileInputRef.current) musicFileInputRef.current.value = '';
    if (category === 'video' && videoFileInputRef.current) videoFileInputRef.current.value = '';
  };

  // HTML5 webkitdirectory change handler (chunked with main-thread yields for 250k+ libraries)
  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    cancelScanRef.current = false;
    setIsScanning(true);
    setScanMessage(`Reading ${files.length.toLocaleString()} files across subfolders...`);

    const items: ScannedFileItem[] = [];
    let rootFolderName = 'Imported Folder';
    let lastReport = Date.now();

    for (let i = 0; i < files.length; i++) {
      if (cancelScanRef.current) break;
      const f = files[i];
      if (i === 0 && f.webkitRelativePath) {
        rootFolderName = f.webkitRelativePath.split('/')[0] || rootFolderName;
      }
      if (isSupportedMediaFileName(f.name)) {
        const relPath = f.webkitRelativePath || f.name;
        registerLocalMediaSource({ name: f.name, relativePath: relPath }, f);
        items.push({
          name: f.name,
          relativePath: relPath,
          fileSizeBytes: f.size,
        });
      }
      if (i > 0 && i % 4000 === 0) {
        const now = Date.now();
        if (now - lastReport >= 250) {
          setScanMessage(`Reading folder (${i.toLocaleString()} / ${files.length.toLocaleString()} files, ${items.length.toLocaleString()} media)...`);
          lastReport = now;
        }
        await yieldToMainThread();
      }
    }

    setNewDbSource('local');
    setNewDbName(`${rootFolderName} (Local Library)`);
    setNewDbFolderUrl(`local://${rootFolderName}`);

    await importScannedTracks(items, rootFolderName, targetRescanDbId || undefined);

    // Reset input
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Drag and drop handler for folders with subfolders
  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);

    const items = e.dataTransfer.items;
    if (!items || items.length === 0) return;

    cancelScanRef.current = false;
    setIsScanning(true);
    setScanMessage('Scanning dropped folder hierarchy & subdirectories...');

    const scannedFiles: ScannedFileItem[] = [];
    let rootName = 'Dropped Karaoke Vault';

    for (let i = 0; i < items.length; i++) {
      if (cancelScanRef.current) break;
      const item = items[i];
      if (item.kind === 'file') {
        const entry = (item as any).webkitGetAsEntry ? (item as any).webkitGetAsEntry() : null;
        if (entry) {
          if (i === 0) rootName = entry.name;
          const subFiles = await scanEntryRecursively(
            entry,
            '',
            (count, curDir) => {
              setScanMessage(`Scanning "${curDir}"... Found ${count.toLocaleString()} media files`);
            },
            () => cancelScanRef.current
          );
          for (let j = 0; j < subFiles.length; j++) {
            scannedFiles.push(subFiles[j]);
          }
        } else {
          const f = item.getAsFile();
          if (f && isSupportedMediaFileName(f.name)) {
            scannedFiles.push({
              name: f.name,
              relativePath: f.name,
              fileSizeBytes: f.size,
            });
          }
        }
      }
    }

    await importScannedTracks(scannedFiles, rootName);
  };

  // Unlimited-depth recursive Google Drive folder & subdirectory scanner
  // Automatically supports link-shared folders ("Anyone with the link") without requiring a popup,
  // and seamlessly falls back to Google OAuth sign-in for private/restricted folders.
  const handleScanGoogleDriveFolder = async (
    folderUrlOrId: string,
    dbName: string,
    existingDbId?: string,
    category: 'karaoke' | 'music' | 'video' = 'karaoke'
  ) => {
    const folderId = extractGoogleDriveFolderId(folderUrlOrId);
    if (!folderId) {
      setSyncStatus('Please paste a valid Google Drive folder URL (e.g. https://drive.google.com/drive/folders/...).');
      setTimeout(() => setSyncStatus(null), 5000);
      return;
    }

    setGoogleAuthError(null);
    setGoogleDomainError(null);
    let accessToken = getGoogleDriveAccessToken();

    cancelScanRef.current = false;
    setIsScanning(true);
    setScanMessage(
      accessToken
        ? `Connecting to Google Drive folder "${dbName}" and traversing all nested subdirectories...`
        : `Checking link-shared access for "${dbName}" and traversing all nested subdirectories...`
    );
    setSyncStatus(null);

    const runRecursiveScan = async (tokenToUse: string | null) =>
      scanGoogleDriveFolderRecursively(folderUrlOrId, tokenToUse, {
        shouldCancel: () => cancelScanRef.current,
        onProgress: (p) => {
          const pathHint = p.currentPath ? ` · ${p.currentPath}` : '';
          setScanMessage(
            `Google Drive Deep Scan: ${p.foldersScanned.toLocaleString()} folders (max depth ${p.maxDepthSeen}) · ${p.filesFound.toLocaleString()} media files · ${p.foldersQueued.toLocaleString()} queued${pathHint}`
          );
        },
      });

    try {
      let result: Awaited<ReturnType<typeof runRecursiveScan>>;
      try {
        result = await runRecursiveScan(accessToken);
      } catch (firstErr: unknown) {
        // If link-shared scan hit 401/403/404 (private folder), prompt Google Sign-In and retry once
        if (firstErr instanceof GoogleDriveAuthError && !accessToken) {
          setIsScanning(false);
          setScanMessage(null);
          setSyncStatus('This Drive folder is private. Sign in with Google to authorize deep subdirectory scanning...');
          accessToken = await handleGoogleSignIn();
          if (!accessToken) {
            setSyncStatus(
              'Could not authorize Google Drive. Share the folder as "Anyone with the link (Viewer)" or authorize this origin in Google Cloud OAuth settings.'
            );
            setTimeout(() => setSyncStatus(null), 7000);
            return;
          }
          setIsScanning(true);
          setScanMessage(`Signed in! Traversing all nested subdirectories in "${dbName}"...`);
          result = await runRecursiveScan(accessToken);
        } else {
          throw firstErr;
        }
      }

      const scannedItems: ScannedFileItem[] = result.files.map((f) => ({
        name: f.name,
        relativePath: f.relativePath,
        fileSizeBytes: f.fileSizeBytes,
        driveFileId: f.id,
        webViewLink: f.webViewLink,
      }));

      if (scannedItems.length === 0) {
        setIsScanning(false);
        setScanMessage(null);
        setSyncStatus(
          `Scanned ${result.foldersScanned.toLocaleString()} Google Drive folder${result.foldersScanned === 1 ? '' : 's'} (depth ${result.maxDepthSeen}) in "${result.rootFolderName}" — no supported media files (.zip, .cdg, .mp3, .mp4, .wav, .flac, .m4a, .avi, .wmv) were found.`
        );
        setTimeout(() => setSyncStatus(null), 6500);
        return;
      }

      await importScannedTracks(
        scannedItems,
        dbName || result.rootFolderName,
        existingDbId,
        category,
        'gdrive',
        folderUrlOrId
      );

      setSyncStatus(
        `Google Drive scan complete: traversed ${result.foldersScanned.toLocaleString()} subfolders (depth ${result.maxDepthSeen}) and indexed ${scannedItems.length.toLocaleString()} media files from "${result.rootFolderName}".`
      );
      setTimeout(() => setSyncStatus(null), 7000);
    } catch (err: unknown) {
      setIsScanning(false);
      setScanMessage(null);
      if (err instanceof GoogleDriveAuthError) {
        setGoogleAuthError(err.message);
        setSyncStatus(err.message);
      } else {
        const msg = err instanceof Error ? err.message : 'Google Drive deep folder scan failed.';
        setSyncStatus(`Google Drive scan error: ${msg}`);
      }
      setTimeout(() => setSyncStatus(null), 7000);
    }
  };

  // Create new folder database manually
  const handleCreateDatabase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (libraryReadOnly) {
      setSyncStatus('Protected Library Mode: Master libraries are locked for Show Hosts.');
      setTimeout(() => setSyncStatus(null), 4000);
      return;
    }
    if (!newDbName || !newDbFolderUrl) return;

    const trimmedUrl = newDbFolderUrl.trim();
    const detectedDriveFolderId = extractGoogleDriveFolderId(trimmedUrl);
    const effectiveSource: MediaSourceType = detectedDriveFolderId ? 'gdrive' : newDbSource;

    try {
      const res = await fetch('/api/media/databases', {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          name: newDbName.trim(),
          folderUrl: trimmedUrl,
          source: effectiveSource,
          libraryCode: activeLibraryScope.libraryCode,
        }),
      });

      const data = await res.json();
      if (data.database) {
        setDatabases((prev) => {
          const map = new Map<string, MediaDatabase>();
          prev.forEach((d) => map.set(d.id, d));
          map.set(data.database.id, data.database);
          return Array.from(map.values());
        });
        setIsNewDbModalOpen(false);
        const createdDb = data.database as MediaDatabase;
        void idbSaveDatabase(createdDb);
        setNewDbName('');
        setNewDbFolderUrl('');
        setSyncStatus(
          data.deduplicated
            ? `Updated existing folder "${createdDb.name}" (duplicate prevented).`
            : `Database "${createdDb.name}" connected!`
        );

        // Automatically run unlimited-depth Google Drive recursive scan when connecting a Drive folder
        if (effectiveSource === 'gdrive' && detectedDriveFolderId) {
          void handleScanGoogleDriveFolder(trimmedUrl, createdDb.name, createdDb.id);
          return;
        }

        setTimeout(() => setSyncStatus(null), 3500);

        // If user already had pending tracks scanned, import in safe chunks
        if (pendingTracksToImport && pendingTracksToImport.length > 0) {
          const CHUNK_SIZE = 2000;
          for (let i = 0; i < pendingTracksToImport.length; i += CHUNK_SIZE) {
            const chunk = pendingTracksToImport.slice(i, i + CHUNK_SIZE);
            await fetch('/api/media/scan-folder', {
              method: 'POST',
              headers: getAuthHeaders(true),
              body: JSON.stringify({
                databaseId: createdDb.id,
                tracks: chunk,
              }),
            });
          }
          setPendingTracksToImport(null);
          fetchData();
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Rescan database button in UI
  const handleSyncDatabase = async (db: MediaDatabase) => {
    if (libraryReadOnly) {
      setSyncStatus('Protected Library Mode: Rescanning master folders requires Admin permissions.');
      setTimeout(() => setSyncStatus(null), 4000);
      return;
    }
    if (db.source === 'gdrive' || Boolean(extractGoogleDriveFolderId(db.folderUrl))) {
      await handleScanGoogleDriveFolder(db.folderUrl, db.name, db.id);
      return;
    }

    if (db.source === 'local') {
      // Trigger directory picker directly so it reads all actual subfolders
      handlePickLocalDirectory(db.id);
      return;
    }

    setSyncStatus(`Rescanning "${db.name}"...`);
    await fetchData();
    setTimeout(() => setSyncStatus(null), 3000);
  };

  // Smart Playlist Generator
  const handleGeneratePlaylist = async () => {
    if (playlistsReadOnly) {
      setSyncStatus('Protected Playlist Mode: Playlist editing is locked for Show Hosts.');
      setTimeout(() => setSyncStatus(null), 4000);
      return;
    }
    try {
      const res = await fetch('/api/playlists/generate', {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          era: genEra,
          format: genFormat,
          energyLevel: genEnergy,
          count: 5,
        }),
      });
      const data = await res.json();
      if (data.playlist) {
        setPlaylists((prev) => [data.playlist, ...prev]);
        window.dispatchEvent(new CustomEvent('showdrive:playlists-changed'));
        setIsGeneratorOpen(false);
        setActiveTab('playlists');
        setSyncStatus(`Generated playlist "${data.playlist.name}"!`);
        setTimeout(() => setSyncStatus(null), 3500);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const buildTrackSongPayload = (
    track: MediaTrack
  ): Omit<SongRequest, 'id' | 'upvotes' | 'upvotedBy' | 'status' | 'requestedAt'> => {
    const rawUrl = track.folderUrl || track.filePath || '';
    const ytMatch = rawUrl.match(
      /(?:youtube\.com\/(?:watch\?.*?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/
    );
    const youtubeId = ytMatch ? ytMatch[1] : undefined;
    return {
      songTitle: track.title,
      artist: track.artist,
      genre: track.genre,
      era: track.era,
      singerName: 'DJ Vault Selection',
      keyShift: 0,
      notes: `Source: ${track.format.toUpperCase()} (${track.filePath || track.folderUrl})`,
      streamUrl: track.streamUrl || (youtubeId ? `https://www.youtube.com/watch?v=${youtubeId}` : undefined),
      youtubeId,
      durationSec: track.durationSec,
      source:
        track.source === 'url'
          ? youtubeId
            ? 'youtube'
            : 'local'
          : track.source || 'local',
    };
  };

  // 1-Click Queue Track to Live Karaoke (opens Host Load Track Popup when available)
  const handleSendToLiveQueue = (track: MediaTrack) => {
    const payload = buildTrackSongPayload(track);
    if (onRequestLibraryTrackLoad) {
      onRequestLibraryTrackLoad({
        trackId: track.id,
        song: payload,
        librarySource: 'Media Vault',
        defaultAction: 'queue',
        formatLabel: track.format,
        bpm: track.bpm,
        musicalKey: track.key,
      });
      return;
    }
    onQueueTrack(payload);
    setSyncStatus(`Added "${track.title}" to queue.`);
    setTimeout(() => setSyncStatus(null), 3000);
  };

  const handleLoadTrackNext = (track: MediaTrack) => {
    const payload = buildTrackSongPayload(track);
    if (onRequestLibraryTrackLoad) {
      onRequestLibraryTrackLoad({
        trackId: track.id,
        song: payload,
        librarySource: 'Media Vault',
        defaultAction: 'deck',
        formatLabel: track.format,
        bpm: track.bpm,
        musicalKey: track.key,
      });
      return;
    }
    if (onLoadTrackToDeck) {
      onLoadTrackToDeck(payload);
      setSyncStatus(`Loaded "${track.title}" onto Master Deck.`);
    } else {
      onQueueTrack(payload);
      setSyncStatus(`Queued "${track.title}".`);
    }
    setTimeout(() => setSyncStatus(null), 3000);
  };

  // Soft-Archive Track (Non-Destructive)
  const handleArchiveTrack = async (trackId: string) => {
    if (libraryReadOnly) {
      setSyncStatus('Protected Library Mode: Tracks cannot be archived by Show Hosts.');
      setTimeout(() => setSyncStatus(null), 4000);
      return;
    }
    try {
      const res = await fetch('/api/media/tracks/archive', {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({ id: trackId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSyncStatus(data.error || 'Library modification blocked.');
        setTimeout(() => setSyncStatus(null), 4000);
        return;
      }
      if (data.track) {
        setSyncStatus(`Soft-removed "${data.track.title}" (Archived in Vault - can be restored anytime)`);
        fetchData();
        setTimeout(() => setSyncStatus(null), 3500);
      }
    } catch (err) {
      console.error('Error archiving track:', err);
    }
  };

  // Restore Soft-Archived Track
  const handleRestoreTrack = async (trackId: string) => {
    if (libraryReadOnly) {
      setSyncStatus('Protected Library Mode: Tracks cannot be restored by Show Hosts.');
      setTimeout(() => setSyncStatus(null), 4000);
      return;
    }
    try {
      const res = await fetch('/api/media/tracks/restore', {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({ id: trackId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSyncStatus(data.error || 'Library modification blocked.');
        setTimeout(() => setSyncStatus(null), 4000);
        return;
      }
      if (data.track) {
        setSyncStatus(`Restored track "${data.track.title}" back to active Media Vault!`);
        fetchData();
        setTimeout(() => setSyncStatus(null), 3500);
      }
    } catch (err) {
      console.error('Error restoring track:', err);
    }
  };

  // Non-Destructive Track Removal from Playlist
  const handleRemoveTrackFromPlaylist = async (playlistId: string, trackId: string) => {
    if (playlistsReadOnly) {
      setSyncStatus('Protected Playlist Mode: Master playlists are locked for Show Hosts.');
      setTimeout(() => setSyncStatus(null), 4000);
      return;
    }
    try {
      const res = await fetch('/api/playlists/remove-track', {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({ playlistId, trackId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSyncStatus(data.error || 'Playlist modification blocked.');
        setTimeout(() => setSyncStatus(null), 4000);
        return;
      }
      if (data.playlist) {
        setPlaylists((prev) => prev.map((p) => (p.id === playlistId ? data.playlist : p)));
        setSyncStatus(`Non-destructive removal: Track removed from playlist. Master track remains safe in library!`);
        setTimeout(() => setSyncStatus(null), 4000);
      }
    } catch (err) {
      console.error('Error removing track from playlist:', err);
    }
  };

  // Library Management helpers: detect duplicates, empty vaults, and malformed URLs
  const getDbDedupeKey = (db: MediaDatabase): string => {
    const raw = (db.folderUrl || '').trim();
    const driveId = extractGoogleDriveFolderId(raw);
    if (driveId) return `gdrive:${driveId}`;
    return `url:${raw.replace(/\/+$/, '').toLowerCase()}`;
  };

  const isMalformedFolderUrl = (url: string): boolean => {
    const trimmed = (url || '').trim();
    if (!trimmed) return true;
    if (trimmed.includes('YOUR_FOLDER_ID')) return true;
    const httpCount = (trimmed.match(/https?:\/\//gi) || []).length;
    return httpCount > 1;
  };

  const cleanMalformedUrl = (url: string): string => {
    const driveId = extractGoogleDriveFolderId(url);
    if (driveId) return `https://drive.google.com/drive/folders/${driveId}`;
    return (url || '').replace(/https?:\/\/drive\.google\.com\/drive\/folders\/YOUR_FOLDER_ID/gi, '').trim();
  };

  // Identify duplicate connected folders (keep the entry with the most tracks for each key)
  const duplicateDbIds = new Set<string>();
  {
    const groups = new Map<string, MediaDatabase[]>();
    databases.forEach((db) => {
      const key = getDbDedupeKey(db);
      const list = groups.get(key) || [];
      list.push(db);
      groups.set(key, list);
    });
    groups.forEach((group) => {
      if (group.length > 1) {
        const sorted = [...group].sort((a, b) => (b.trackCount || 0) - (a.trackCount || 0));
        sorted.slice(1).forEach((dup) => duplicateDbIds.add(dup.id));
      }
    });
  }

  const emptyDbs = databases.filter((db) => (db.trackCount || 0) === 0);
  const duplicateDbs = databases.filter((db) => duplicateDbIds.has(db.id));

  const toggleSelectDb = (dbId: string) => {
    setSelectedDbIds((prev) => (prev.includes(dbId) ? prev.filter((id) => id !== dbId) : [...prev, dbId]));
  };

  const toggleSelectAllDbs = () => {
    if (selectedDbIds.length === databases.length && databases.length > 0) {
      setSelectedDbIds([]);
    } else {
      setSelectedDbIds(databases.map((d) => d.id));
    }
  };

  const openEditDbModal = (db: MediaDatabase) => {
    setEditingDb(db);
    setEditDbName(db.name);
    setEditDbUrl(db.folderUrl);
    setEditDbSource(db.source);
    setEditDbLibraryCode(db.libraryCode || '');
  };

  const handleAssignDbLibraryCode = async (db: MediaDatabase, targetCode: string) => {
    const normalized = normalizeLibraryCode(targetCode);
    if (!normalized) return;
    try {
      const res = await fetch(`/api/media/databases/${encodeURIComponent(db.id)}`, {
        method: 'PATCH',
        headers: getAuthHeaders(true),
        body: JSON.stringify({ libraryCode: normalized }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not assign Library Code.');
      const updatedDb = data.database as MediaDatabase;
      void idbSaveDatabase(updatedDb);
      setSyncStatus(`Assigned "${updatedDb.name}" to Library Code ${normalized}.`);
      setTimeout(() => setSyncStatus(null), 3500);
      await fetchData(0);
    } catch (err: unknown) {
      setSyncStatus(err instanceof Error ? err.message : 'Failed to assign Library Code.');
      setTimeout(() => setSyncStatus(null), 4000);
    }
  };

  const handleSaveActiveLibraryCode = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeLibraryCode(activeLibCodeDraft);
    if (!cleaned) return;
    if (activeVenue && onUpdateVenue) {
      onUpdateVenue(activeVenue.id, { libraryCode: cleaned });
      setSyncStatus(`Active venue "${activeVenue.name}" switched to Library Code ${cleaned}.`);
    } else {
      setComputerLibraryCode(cleaned);
      setSyncStatus(`Computer Library Code updated to ${cleaned}.`);
    }
    setEditingActiveLibCode(false);
    setTimeout(() => setSyncStatus(null), 3500);
  };

  const handleSaveEditDb = async (rescanAfter = false) => {
    if (!editingDb || !editDbName.trim() || !editDbUrl.trim()) return;
    setSavingEditDb(true);
    try {
      const trimmedUrl = editDbUrl.trim();
      const detectedDrive = extractGoogleDriveFolderId(trimmedUrl);
      const effectiveSource: MediaSourceType = detectedDrive ? 'gdrive' : editDbSource;
      const normalizedLibCode = normalizeLibraryCode(editDbLibraryCode);
      const res = await fetch(`/api/media/databases/${encodeURIComponent(editingDb.id)}`, {
        method: 'PATCH',
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          name: editDbName.trim(),
          folderUrl: trimmedUrl,
          source: effectiveSource,
          libraryCode: normalizedLibCode || '',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not update folder.');
      }
      const updatedDb = data.database as MediaDatabase;
      void idbSaveDatabase(updatedDb);
      setEditingDb(null);
      setSyncStatus(`Updated folder "${updatedDb.name}".`);
      if (rescanAfter) {
        void handleSyncDatabase(updatedDb);
      } else {
        await fetchData(0);
        setTimeout(() => setSyncStatus(null), 3500);
      }
    } catch (err: unknown) {
      setSyncStatus(err instanceof Error ? err.message : 'Failed to update folder.');
      setTimeout(() => setSyncStatus(null), 4500);
    } finally {
      setSavingEditDb(false);
    }
  };

  const handleExecuteCleanup = async () => {
    if (!cleanupModal || libraryReadOnly) return;
    setCleanupBusy(true);
    try {
      let removedCount = 0;
      let removedTracksCount = 0;

      if (cleanupModal.mode === 'single' && cleanupModal.targetDbs.length === 1) {
        const target = cleanupModal.targetDbs[0];
        const query = cleanupModal.deleteTracks ? '' : '?keepTracks=true';
        const res = await fetch(`/api/media/databases/${encodeURIComponent(target.id)}${query}`, {
          method: 'DELETE',
          headers: getAuthHeaders(false),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not delete folder.');
        removedCount = 1;
        removedTracksCount = data.removedTrackCount || 0;
      } else {
        const payload =
          cleanupModal.mode === 'bulk'
            ? {
                mode: 'bulk_delete',
                ids: cleanupModal.targetDbs.map((d) => d.id),
                deleteTracks: cleanupModal.deleteTracks,
              }
            : {
                mode: cleanupModal.mode,
                deleteTracks: cleanupModal.deleteTracks,
              };

        const res = await fetch('/api/media/databases/cleanup', {
          method: 'POST',
          headers: getAuthHeaders(true),
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Cleanup failed.');
        removedCount = data.removedDatabaseCount || 0;
        removedTracksCount = data.removedTrackCount || 0;
      }

      const removedIds = new Set(cleanupModal.targetDbs.map((d) => d.id));
      await idbDeleteDatabasesAndTracks(Array.from(removedIds), cleanupModal.deleteTracks);
      setSelectedDbIds((prev) => prev.filter((id) => !removedIds.has(id)));
      if (removedIds.has(selectedDbId)) {
        setSelectedDbId('all');
      }
      setCleanupModal(null);
      await fetchData();
      setSyncStatus(
        `Cleaned up ${removedCount} connected folder${removedCount === 1 ? '' : 's'}${
          removedTracksCount > 0 ? ` and ${removedTracksCount.toLocaleString()} indexed track${removedTracksCount === 1 ? '' : 's'}` : ''
        }.`
      );
      setTimeout(() => setSyncStatus(null), 4500);
    } catch (err: unknown) {
      setSyncStatus(err instanceof Error ? err.message : 'Library cleanup failed.');
      setTimeout(() => setSyncStatus(null), 5000);
    } finally {
      setCleanupBusy(false);
    }
  };

  // Server already filters and paginates `tracks` to at most PAGE_SIZE (100) rows
  const filteredTracks = tracks;

  return (
    <div
      ref={dockContainerRef}
      onDragOver={(e) => {
        if (libraryReadOnly) return;
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={(e) => {
        if (libraryReadOnly) {
          e.preventDefault();
          setIsDragOver(false);
          setSyncStatus('Protected Library Mode: Drag-and-drop folder changes are restricted to Admins.');
          setTimeout(() => setSyncStatus(null), 4000);
          return;
        }
        handleDrop(e);
      }}
      className={`relative bg-neutral-900 border transition-all duration-200 shadow-xl ${
        embeddedInTab
          ? 'flex-1 min-h-0 h-full rounded-xl p-2.5 flex flex-col gap-2 overflow-hidden'
          : dockMode
            ? dockSize === 'collapsed'
              ? 'shrink-0 rounded-xl px-2.5 py-1.5'
              : dockSize === 'expanded'
                ? 'shrink-0 rounded-xl p-2.5 flex flex-col gap-1.5 lg:h-[400px] xl:h-[460px] lg:overflow-hidden'
                : 'shrink-0 rounded-xl p-2.5 flex flex-col gap-1.5 lg:h-[210px] xl:h-[238px] lg:overflow-hidden'
            : 'rounded-3xl p-5 md:p-6 space-y-4'
      } ${
        isDragOver && !libraryReadOnly ? 'border-amber-400 bg-neutral-900/95 ring-4 ring-amber-400/20' : 'border-neutral-800'
      }`}
    >
      {/* DRAG OVERLAY */}
      {isDragOver && !libraryReadOnly && (
        <div className="absolute inset-0 z-40 bg-black/85 backdrop-blur-md rounded-2xl flex flex-col items-center justify-center p-6 text-center border-2 border-dashed border-amber-400 animate-fadeIn pointer-events-none">
          <Archive className="w-12 h-12 text-amber-400 mb-2" />
          <h3 className="text-lg font-bold text-white font-display">Drop Media Folders &amp; Subfolders Here</h3>
          <p className="text-xs text-neutral-300 max-w-md mt-1">
            Auto-scans nested directories for .zip (CDG+MP3), paired .cdg + .mp3, audio, and video tracks.
          </p>
        </div>
      )}

      {/* PROTECTED LIBRARY MODE BANNER FOR ASSIGNED SHOW HOSTS */}
      {libraryReadOnly && (
        <div className="px-3.5 py-2 rounded-xl bg-amber-950/35 border border-amber-700/50 text-amber-200 text-xs flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>
              <strong className="text-white">Protected Library Mode (Show Host)</strong> — Full search, cue, deck loading, and playback enabled. Master folders and track deletion are locked by your Admin.
            </span>
          </div>
        </div>
      )}

      {/* LOCAL INSTALLATION NOTICE BANNER FOR LOCAL MEDIA VAULT */}
      {(activeTab === 'tracks' || activeTab === 'databases') &&
        !(dockMode && !embeddedInTab && dockSize === 'collapsed') && (
          <LocalBridgeCalloutBanner
            context="vault"
            compact={dockMode && !embeddedInTab}
          />
        )}

      {/* UNIFIED LIBRARY FILE DISPLAY HEADER BAR */}
      <div
        className={`shrink-0 flex flex-col xl:flex-row xl:items-center justify-between gap-2 ${
          dockMode && !embeddedInTab && dockSize === 'collapsed' ? '' : 'border-b border-neutral-800 pb-1.5'
        }`}
      >
        {/* Left: Brand Title & Segmented Library Views */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1.5 pr-1">
            <div className="w-7 h-7 rounded-lg bg-neutral-800 border border-neutral-700 flex items-center justify-center text-cyan-400 shrink-0">
              <FolderSync className="w-3.5 h-3.5" />
            </div>
            <div className="leading-tight">
              <h2 className="text-xs font-bold text-white whitespace-nowrap">Media Library</h2>
              <div className="text-[10px] text-neutral-400 font-mono tabular-nums whitespace-nowrap">
                {totalVaultCount.toLocaleString()} tracks · {databases.length} folders
              </div>
            </div>
          </div>

          <div className="flex items-center gap-0.5 p-0.5 bg-neutral-950 border border-neutral-800 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setActiveTab('tracks');
                if (dockMode && dockSize === 'collapsed') updateDockSize('split');
              }}
              className={`py-1.5 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer ${
                activeTab === 'tracks'
                  ? 'bg-neutral-800 text-white shadow-sm'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              <FileMusic className="w-3.5 h-3.5 text-cyan-400" />
              <span>Tracks</span>
              <span className="font-mono tabular-nums text-[11px] text-neutral-400">
                {totalVaultCount.toLocaleString()}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('playlists');
                if (dockMode && dockSize === 'collapsed') updateDockSize('split');
              }}
              className={`py-1.5 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer ${
                activeTab === 'playlists'
                  ? 'bg-neutral-800 text-white shadow-sm'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              <ListPlus className="w-3.5 h-3.5 text-fuchsia-400" />
              <span>Playlists</span>
              <span className="font-mono tabular-nums text-[11px] text-neutral-400">{playlists.length}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('databases');
                if (dockMode && dockSize === 'collapsed') updateDockSize('split');
              }}
              className={`py-1.5 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer ${
                activeTab === 'databases'
                  ? 'bg-neutral-800 text-white shadow-sm'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              <HardDrive className="w-3.5 h-3.5 text-amber-400" />
              <span>Folders</span>
              <span className="font-mono tabular-nums text-[11px] text-neutral-400">{databases.length}</span>
            </button>
            {streamingSlot && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('streaming');
                  if (dockMode && dockSize === 'collapsed') updateDockSize('split');
                }}
                className={`py-1.5 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer ${
                  activeTab === 'streaming'
                    ? 'bg-neutral-800 text-white shadow-sm'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                <Youtube className="w-3.5 h-3.5 text-rose-400" />
                <span>Streaming</span>
              </button>
            )}
          </div>
        </div>

        {/* Center: Always-Visible Unified Search Bar */}
        <div className="flex-1 min-w-[200px] relative">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-500 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              if (activeTab !== 'tracks') setActiveTab('tracks');
              if (dockMode && dockSize === 'collapsed') updateDockSize('split');
            }}
            placeholder="Search library by title, artist, subfolder, or disc ID..."
            className="w-full bg-neutral-950 border border-neutral-800 focus:border-cyan-500 rounded-lg pl-8 pr-7 py-1.5 text-xs text-white placeholder-neutral-500 focus:outline-none transition"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white cursor-pointer"
              title="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Right: Folder Tree Toggle, Hideable AutoMix Toggle, Folder/URL Button + Dock Height Toggle */}
        <div className="flex items-center gap-1.5 shrink-0">
          {activeTab === 'tracks' && (
            <>
              <button
                type="button"
                onClick={() => setShowFolderTree((v) => !v)}
                className={`h-7 px-2 rounded-lg text-[11px] font-semibold border flex items-center gap-1 whitespace-nowrap shrink-0 transition cursor-pointer ${
                  showFolderTree
                    ? 'bg-neutral-800 text-white border-neutral-600'
                    : 'bg-neutral-950 text-neutral-400 border-neutral-800 hover:text-white'
                }`}
                title={showFolderTree ? 'Hide Folder Tree' : 'Show Folder Tree'}
              >
                <PanelLeft className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden sm:inline">Folders</span>
              </button>

              <button
                type="button"
                onClick={() => setShowAutoMixWindow((v) => !v)}
                onDragOver={(e) => {
                  const types = Array.from(e.dataTransfer.types || []);
                  if (types.includes(AUTOMIX_DRAG_MIME)) {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'copy';
                    setAutoMixBtnDragOver(true);
                  }
                }}
                onDragLeave={() => setAutoMixBtnDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setAutoMixBtnDragOver(false);
                  const raw = e.dataTransfer.getData(AUTOMIX_DRAG_MIME);
                  if (raw) {
                    try {
                      const parsed = JSON.parse(raw) as AutoMixDragPayload;
                      handleAutoMixDropPayload(parsed);
                    } catch {
                      // ignore
                    }
                  }
                }}
                className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold border flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer ${
                  autoMixBtnDragOver
                    ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400 ring-1 ring-cyan-400/50'
                    : showAutoMixWindow
                    ? 'bg-neutral-800 text-white border-cyan-500/50'
                    : 'bg-neutral-950 text-neutral-300 border-neutral-800 hover:text-white hover:border-neutral-700'
                }`}
                title={
                  showAutoMixWindow
                    ? 'Hide AutoMix Playlist Window'
                    : 'Show AutoMix Playlist Window (or drop folders/tracks directly here)'
                }
              >
                <Disc3 className="w-3.5 h-3.5 text-cyan-400" />
                <span>AutoMix</span>
                <span className="font-mono tabular-nums text-[10px] text-neutral-400">{autoMixTracks.length}</span>
              </button>
            </>
          )}

          {!libraryReadOnly ? (
            <button
              type="button"
              onClick={() => setIsDestinationModalOpen(true)}
              className="sd-brand-cyan-solid h-7 px-2.5 rounded-lg font-black text-[11px] flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              title="Connect a local folder, Google Drive link, or streaming URL destination"
            >
              <FolderPlus className="w-3 h-3" />
              <span>Folder / URL</span>
            </button>
          ) : (
            <div
              className="h-7 px-2.5 rounded-lg bg-neutral-950 border border-neutral-800 text-amber-300 text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0"
              title="Master library editing is restricted to Admins"
            >
              <Lock className="w-3 h-3" />
              <span>Library Locked</span>
            </div>
          )}

          {dockMode && !embeddedInTab && (
            <div className="flex items-center bg-neutral-950 border border-neutral-800 rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => updateDockSize(dockSize === 'collapsed' ? 'split' : 'collapsed')}
                className={`h-6 px-2 rounded-md text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 transition cursor-pointer ${
                  dockSize === 'collapsed'
                    ? 'bg-neutral-800 text-cyan-300'
                    : 'text-neutral-400 hover:text-white'
                }`}
                title={dockSize === 'collapsed' ? 'Open Library' : 'Collapse to Search Bar'}
              >
                {dockSize === 'collapsed' ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                <span className="hidden sm:inline">{dockSize === 'collapsed' ? 'Open' : 'Hide'}</span>
              </button>
              <button
                type="button"
                onClick={() => updateDockSize(dockSize === 'expanded' ? 'split' : 'expanded')}
                className={`h-6 px-2 rounded-md text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 transition cursor-pointer ${
                  dockSize === 'expanded'
                    ? 'bg-neutral-800 text-cyan-300'
                    : 'text-neutral-400 hover:text-white'
                }`}
                title={dockSize === 'expanded' ? 'Normal Split Height' : 'Expand Library Height'}
              >
                {dockSize === 'expanded' ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* SCANNING ACTIVE BANNER */}
      {isScanning && (
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/40 text-amber-300 text-xs font-semibold flex items-center justify-between gap-3 animate-fadeIn">
          <div className="flex items-center gap-2.5 min-w-0">
            <Loader2 className="w-4 h-4 animate-spin text-amber-400 shrink-0" />
            <span className="truncate">{scanMessage || 'Scanning subfolders...'}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                cancelScanRef.current = true;
                setScanMessage('Stopping scan and saving already-indexed tracks...');
              }}
              className="px-2.5 py-1 rounded-lg bg-rose-600/80 hover:bg-rose-500 text-white text-[11px] font-semibold transition cursor-pointer"
            >
              Stop Scan
            </button>
          </div>
        </div>
      )}

      {/* SYNC STATUS BANNER */}
      {syncStatus && !isScanning && (
        <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 text-xs font-medium flex items-center justify-between gap-2 animate-fadeIn">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-cyan-400" />
            <span className="truncate">{syncStatus}</span>
          </div>
          <button
            type="button"
            onClick={() => setSyncStatus(null)}
            className="text-cyan-400/70 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ACTIVE LIBRARY CODE ISOLATION BAR */}
      <div className="shrink-0 px-2.5 py-1.5 rounded-lg bg-neutral-950/90 border border-neutral-800/90 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 font-mono font-bold">
            <HardDrive className="w-3 h-3 shrink-0" />
            <span>LIB: {activeLibraryScope.libraryCode}</span>
          </span>
          <span className="text-neutral-400 truncate">
            {activeVenue ? (
              <>
                Venue: <strong className="text-neutral-200">{activeVenue.name}</strong>
                {activeLibraryScope.mode === 'computer' ? ' (Shared PC Library)' : ' (Isolated Library)'}
              </>
            ) : (
              'Computer Library'
            )}
          </span>
          {showAllLibraryCodes && (
            <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-amber-300 font-semibold text-[10px]">
              Viewing All Library Codes
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {editingActiveLibCode ? (
            <form onSubmit={handleSaveActiveLibraryCode} className="flex items-center gap-1">
              <input
                type="text"
                maxLength={24}
                value={activeLibCodeDraft}
                onChange={(e) => setActiveLibCodeDraft(e.target.value.toUpperCase())}
                placeholder="e.g. LIB-PUB2"
                className="w-28 px-2 py-0.5 rounded bg-neutral-900 border border-cyan-500/50 text-[11px] font-mono text-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setActiveLibCodeDraft(activeLibraryScope.computerLibraryCode)}
                className="px-1.5 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-cyan-300 text-[10px] font-semibold cursor-pointer"
                title={`Use this computer's code (${activeLibraryScope.computerLibraryCode})`}
              >
                This PC
              </button>
              {activeVenue && (
                <button
                  type="button"
                  onClick={() => setActiveLibCodeDraft(getDefaultVenueLibraryCode(activeVenue.code))}
                  className="px-1.5 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-violet-300 text-[10px] font-semibold cursor-pointer"
                  title="Use dedicated venue library code"
                >
                  Venue Own
                </button>
              )}
              <button
                type="submit"
                className="px-2 py-0.5 rounded bg-cyan-600 hover:bg-cyan-500 text-white text-[10px] font-bold cursor-pointer"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => setEditingActiveLibCode(false)}
                className="px-1.5 py-0.5 rounded bg-neutral-800 text-neutral-400 hover:text-white text-[10px] cursor-pointer"
              >
                Cancel
              </button>
            </form>
          ) : (
            <>
              {!libraryReadOnly && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveLibCodeDraft(activeLibraryScope.libraryCode);
                    setEditingActiveLibCode(true);
                  }}
                  className="px-2 py-0.5 rounded bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 hover:text-cyan-300 text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                  title="Change this venue's Library Code or share this computer's library code"
                >
                  <Pencil className="w-2.5 h-2.5" />
                  <span>Change Code</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowAllLibraryCodes((v) => !v)}
                className={`px-2 py-0.5 rounded border text-[10px] font-semibold cursor-pointer transition ${
                  showAllLibraryCodes
                    ? 'bg-amber-500/20 border-amber-500/40 text-amber-200'
                    : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-white'
                }`}
                title="Toggle between this Library Code only vs. all libraries across all venues/PCs"
              >
                {showAllLibraryCodes
                  ? `Isolate (${activeLibraryScope.libraryCode})`
                  : unassignedDbCount > 0 && !activeLibraryScope.includeUnassigned
                  ? `Show All Codes (${unassignedDbCount} legacy)`
                  : 'All Codes'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* BODY (Hidden cleanly when Dock is collapsed to Search Bar; always visible in embedded tab mode) */}
      {(!dockMode || embeddedInTab || dockSize !== 'collapsed') && (
        <div className={dockMode || embeddedInTab ? 'flex-1 min-h-0 flex flex-col overflow-hidden' : ''}>
          {/* TAB 1: TRACKS ARCHIVE */}
          {activeTab === 'tracks' && (
            <div className={dockMode || embeddedInTab ? 'flex-1 min-h-0 flex flex-col gap-1.5 overflow-hidden' : 'space-y-3'}>
              {/* Compact Filter Strip: Category Filter + Format Filter */}
              <div className="shrink-0 flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {/* Primary Category Filter (Karaoke / Strictly Music / Music Videos) */}
                  <div className="inline-flex items-center p-0.5 rounded-lg bg-neutral-950 border border-neutral-800 gap-0.5">
                    {(
                      [
                        { id: 'all', label: `All (${trackSummary.categoryCounts.all.toLocaleString()})` },
                        { id: 'karaoke', label: `Karaoke (${trackSummary.categoryCounts.karaoke.toLocaleString()})` },
                        { id: 'music', label: `Strictly Music (${trackSummary.categoryCounts.music.toLocaleString()})` },
                        { id: 'video', label: `Music Videos (${trackSummary.categoryCounts.video.toLocaleString()})` },
                      ] as const
                    ).map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setSelectedCategory(cat.id);
                          setSelectedFormat('all');
                        }}
                        className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer font-mono tabular-nums ${
                          selectedCategory === cat.id
                            ? cat.id === 'karaoke'
                              ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                              : cat.id === 'music'
                                ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40'
                                : cat.id === 'video'
                                  ? 'bg-purple-500/20 text-purple-200 border border-purple-500/40'
                                  : 'bg-neutral-800 text-white border border-neutral-600'
                            : 'text-neutral-400 hover:text-white border border-transparent'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>

                  {/* Secondary Format Filter Chips */}
                  {[
                    { id: 'all', label: 'Any Format' },
                    { id: 'zip', label: `ZIP (${trackSummary.formatCounts.zip.toLocaleString()})` },
                    { id: 'cdg+mp3', label: `CDG+MP3 (${trackSummary.formatCounts['cdg+mp3'].toLocaleString()})` },
                    { id: 'mp4', label: `MP4 (${trackSummary.formatCounts.mp4.toLocaleString()})` },
                    { id: 'mp3', label: `MP3/WAV (${(trackSummary.formatCounts.mp3 + trackSummary.formatCounts.wav).toLocaleString()})` },
                  ].map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => setSelectedFormat(chip.id)}
                      className={`px-2 py-1 rounded-lg text-[11px] font-medium border whitespace-nowrap shrink-0 transition cursor-pointer font-mono tabular-nums ${
                        selectedFormat === chip.id
                          ? 'bg-neutral-800 text-white border-neutral-600'
                          : 'bg-neutral-950 text-neutral-400 border-neutral-800 hover:text-white'
                      }`}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={selectedDbId}
                    onChange={(e) => {
                      setSelectedDbId(e.target.value);
                      setSelectedFolderPrefix(null);
                    }}
                    className="bg-neutral-950 border border-neutral-800 rounded-lg px-2.5 py-1 text-xs text-neutral-200 focus:outline-none focus:border-cyan-500 max-w-[220px]"
                    title="Filter by connected folder"
                  >
                    <option value="all">All Connected Folders</option>
                    {databases.map((db) => (
                      <option key={db.id} value={db.id}>
                        {db.name}
                      </option>
                    ))}
                  </select>

                  <div className="flex items-center bg-neutral-950 border border-neutral-800 rounded-lg p-0.5">
                    <button
                      type="button"
                      onClick={() => setShowArchived(false)}
                      className={`py-1 px-2 rounded-md text-[11px] font-medium whitespace-nowrap transition cursor-pointer ${
                        !showArchived ? 'bg-neutral-800 text-white' : 'text-neutral-400 hover:text-white'
                      }`}
                    >
                      Active ({trackSummary.activeCount.toLocaleString()})
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowArchived(true)}
                      className={`py-1 px-2 rounded-md text-[11px] font-medium whitespace-nowrap transition cursor-pointer ${
                        showArchived ? 'bg-amber-500/20 text-amber-300' : 'text-neutral-400 hover:text-white'
                      }`}
                    >
                      Archived ({trackSummary.archivedCount.toLocaleString()})
                    </button>
                  </div>
                </div>
              </div>

              {/* Active Folder Breadcrumb & Multi-Select Action Bar */}
              {(activeFolderLabel || selectedTrackIds.length > 0 || (!showArchived && filteredTracks.length > 0)) && (
                <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-neutral-800 text-xs">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    {!showArchived && filteredTracks.length > 0 && (
                      <button
                        type="button"
                        onClick={handleSelectAllVisibleTracks}
                        className="flex items-center gap-1.5 text-[11px] text-neutral-300 hover:text-white whitespace-nowrap cursor-pointer"
                        title="Select or deselect all visible tracks (Shift+click for ranges)"
                      >
                        {selectedTrackIds.length > 0 &&
                        filteredTracks.filter((t) => !t.isArchived).every((t) => selectedTrackIdSet.has(t.id)) ? (
                          <CheckSquare className="w-3.5 h-3.5 text-cyan-400" />
                        ) : (
                          <Square className="w-3.5 h-3.5 text-neutral-500" />
                        )}
                        <span>
                          {selectedTrackIds.length > 0
                            ? `${selectedTrackIds.length} selected`
                            : 'Select tracks'}
                        </span>
                      </button>
                    )}

                    {activeFolderLabel && (
                      <div className="flex items-center gap-1.5 text-[11px] text-neutral-300 min-w-0">
                        <span className="text-neutral-600">·</span>
                        <FolderTree className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span className="truncate font-mono text-[11px] text-neutral-200">{activeFolderLabel}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDbId('all');
                            setSelectedFolderPrefix(null);
                          }}
                          className="text-neutral-400 hover:text-white cursor-pointer shrink-0"
                          title="Clear folder filter"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {activeFolderLabel && !showArchived && (
                      <button
                        type="button"
                        onClick={() =>
                          void handleAddFolderToAutoMix(
                            selectedDbId,
                            selectedFolderPrefix,
                            activeFolderLabel
                          )
                        }
                        className="h-6 px-2 rounded-md bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-cyan-300 text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer"
                        title="Add all tracks in this folder to AutoMix"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add Folder to AutoMix</span>
                      </button>
                    )}

                    {selectedTrackIds.length > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={handleAddSelectedToAutoMix}
                          className="h-6 px-2.5 rounded-md bg-cyan-500 hover:bg-cyan-400 text-neutral-950 text-[11px] font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Add {selectedTrackIds.length} to AutoMix</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedTrackIds([])}
                          className="h-6 px-2 rounded-md bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-400 hover:text-white text-[11px] whitespace-nowrap cursor-pointer"
                        >
                          Clear
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* 3-Pane Studio Workspace: Expandable Folder Tree | Tracks List | Hideable AutoMix Window */}
              <div
                className={`flex flex-col lg:flex-row gap-2 ${
                  dockMode || embeddedInTab ? 'flex-1 min-h-0 overflow-hidden' : ''
                }`}
              >
                {/* Left Pane: Expandable Folder Tree Menu */}
                {showFolderTree && (
                  <LibraryFolderTreeMenu
                    trees={effectiveFolderTrees}
                    totalVaultCount={totalVaultCount}
                    selectedDbId={selectedDbId}
                    selectedFolderPrefix={selectedFolderPrefix}
                    onSelectFolder={(dbId, prefix) => {
                      setSelectedDbId(dbId);
                      setSelectedFolderPrefix(prefix);
                    }}
                    onAddFolderToAutoMix={(dbId, prefix, label) => {
                      void handleAddFolderToAutoMix(dbId, prefix, label);
                    }}
                    onConnectFolder={() => setIsDestinationModalOpen(true)}
                    libraryReadOnly={libraryReadOnly}
                    loading={folderTreeLoading}
                  />
                )}

                {/* Center Pane: Draggable & Multi-Selectable Tracks List */}
                <div
                  className={`flex-1 min-w-0 flex flex-col ${
                    dockMode || embeddedInTab ? 'min-h-0 overflow-hidden' : ''
                  }`}
                >
                  <div
                    className={`space-y-1 overflow-y-auto pr-1 ${
                      dockMode || embeddedInTab ? 'flex-1 min-h-0' : 'max-h-[480px]'
                    }`}
                  >
                    {filteredTracks.length === 0 ? (
                      <div className="text-center py-12 border border-neutral-800/80 rounded-2xl bg-neutral-950/40 space-y-3">
                        <FolderTree className="w-10 h-10 text-neutral-600 mx-auto" />
                        <div className="text-sm font-bold text-neutral-300">
                          {showArchived ? 'No soft-archived tracks found' : 'No active tracks match your current filter'}
                        </div>
                        <p className="text-xs text-neutral-500 max-w-sm mx-auto">
                          {showArchived
                            ? 'Archived songs will appear here when you soft-remove them from active view.'
                            : 'Scan a local folder with subdirectories to discover .zip packages, CDG, and MP4 karaoke tracks.'}
                        </p>
                        {!showArchived && (
                          <button
                            onClick={() => handlePickLocalDirectory()}
                            className="py-1.5 px-3 rounded-xl bg-amber-500 text-neutral-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <FolderOpen className="w-3.5 h-3.5" /> Scan Local Folder
                          </button>
                        )}
                      </div>
                    ) : (
                      filteredTracks.map((track, trackIdx) => {
                        const badge = FORMAT_BADGES[track.format] || FORMAT_BADGES.mp3;
                        const pathParts = track.filePath ? track.filePath.replace(/\\/g, '/').split('/') : [];
                        const subfolderName = pathParts.length > 1 ? pathParts.slice(0, -1).join(' / ') : null;
                        const isTrackSelected = selectedTrackIdSet.has(track.id);

                        return (
                          <div
                            key={`${track.id}_${trackIdx}`}
                            draggable={!track.isArchived}
                            onDragStart={(e) => handleTrackRowDragStart(e, track)}
                            className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-2.5 p-2.5 rounded-xl border transition ${
                              isTrackSelected
                                ? 'bg-cyan-950/25 border-cyan-500/50'
                                : 'bg-neutral-950/70 border-neutral-800 hover:border-neutral-700'
                            }`}
                          >
                            <div className="flex items-start sm:items-center gap-2 min-w-0 flex-1">
                              {!track.isArchived && (
                                <div className="flex items-center gap-1 shrink-0 pt-0.5 sm:pt-0">
                                  <span
                                    className="inline-flex items-center cursor-grab shrink-0"
                                    title={
                                      isTrackSelected && selectedTrackIds.length > 1
                                        ? `Drag ${selectedTrackIds.length} selected tracks to AutoMix`
                                        : 'Drag track into AutoMix'
                                    }
                                  >
                                    <GripVertical className="w-3.5 h-3.5 text-neutral-600 hover:text-neutral-400" />
                                  </span>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleToggleSelectTrack(track.id, trackIdx, e.shiftKey);
                                    }}
                                    className="text-neutral-500 hover:text-cyan-300 cursor-pointer shrink-0"
                                    title="Select track (Shift+click for range)"
                                    aria-label={isTrackSelected ? `Deselect ${track.title}` : `Select ${track.title}`}
                                  >
                                    {isTrackSelected ? (
                                      <CheckSquare className="w-4 h-4 text-cyan-400" />
                                    ) : (
                                      <Square className="w-4 h-4" />
                                    )}
                                  </button>
                                </div>
                              )}

                              <span
                                className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold border flex items-center gap-1 shrink-0 whitespace-nowrap ${badge.color}`}
                              >
                                {badge.icon}
                                <span className="hidden xl:inline">{badge.label}</span>
                              </span>

                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-bold text-xs sm:text-sm text-white truncate max-w-full">
                                    {track.title}
                                  </span>
                                  <TrackStatusPills
                                    title={track.title}
                                    artist={track.artist}
                                    filePath={track.filePath}
                                    genre={track.genre}
                                    format={track.format}
                                    streamUrl={track.streamUrl}
                                    isLocalFile={true}
                                    hasSavedStems={savedStemKeys.has(
                                      buildTrackStemKey({
                                        id: track.id,
                                        localFileName: track.filePath,
                                        durationSec: track.durationSec,
                                      })
                                    )}
                                  />
                                  {track.discId && (
                                    <span className="text-[10px] text-amber-300 font-mono tabular-nums whitespace-nowrap shrink-0">
                                      {track.discId}
                                    </span>
                                  )}
                                  {track.key && (
                                    <span className="text-[10px] text-neutral-400 font-mono whitespace-nowrap shrink-0">
                                      · {track.key}
                                    </span>
                                  )}
                                  {track.bpm && (
                                    <span className="text-[10px] text-neutral-400 font-mono tabular-nums whitespace-nowrap shrink-0">
                                      · {track.bpm} BPM
                                    </span>
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-neutral-400 mt-0.5">
                                  <span className="text-neutral-300 font-medium truncate max-w-full">{track.artist}</span>
                                  <span>·</span>
                                  <span className="text-neutral-400">{track.genre}</span>
                                  {subfolderName && (
                                    <>
                                      <span>·</span>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSelectedDbId(track.databaseId);
                                          setSelectedFolderPrefix(subfolderName.replace(/ \/ /g, '/'));
                                        }}
                                        className="text-amber-400/85 hover:text-amber-300 text-[10px] font-mono inline-flex items-center gap-1 truncate max-w-[200px] cursor-pointer"
                                        title={`Filter to folder: ${subfolderName}`}
                                      >
                                        <FolderTree className="w-2.5 h-2.5 shrink-0" />
                                        <span className="truncate">{subfolderName}</span>
                                      </button>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 w-full sm:w-auto pt-2 sm:pt-0 border-t border-neutral-800/80 sm:border-t-0 shrink-0">
                              <span className="text-[11px] font-mono tabular-nums text-neutral-400 hidden sm:inline">
                                {Math.floor(track.durationSec / 60)}:{(track.durationSec % 60).toString().padStart(2, '0')}
                              </span>
                              {!track.isArchived ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => appendTracksToAutoMix([track], track.title)}
                                    className="flex-1 sm:flex-none min-h-[34px] sm:min-h-0 sm:h-7 px-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-cyan-300 border border-neutral-700 text-[11px] font-semibold flex items-center justify-center gap-1 whitespace-nowrap shrink-0 transition cursor-pointer"
                                    title="Add track to AutoMix playlist"
                                  >
                                    <Disc3 className="w-3 h-3 shrink-0" />
                                    <span>+ Mix</span>
                                  </button>
                                  {djDeckMode && onLoadDjDeckTrack && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => onLoadDjDeckTrack('A', track)}
                                        className="flex-1 sm:flex-none min-h-[34px] sm:min-h-0 sm:h-7 px-2 rounded-lg bg-fuchsia-600/20 hover:bg-fuchsia-600/35 text-fuchsia-300 border border-fuchsia-500/40 text-[11px] font-semibold flex items-center justify-center whitespace-nowrap shrink-0 transition cursor-pointer"
                                        title="Load track onto DJ Deck A"
                                      >
                                        Deck A
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => onLoadDjDeckTrack('B', track)}
                                        className="flex-1 sm:flex-none min-h-[34px] sm:min-h-0 sm:h-7 px-2 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/35 text-cyan-300 border border-cyan-500/40 text-[11px] font-semibold flex items-center justify-center whitespace-nowrap shrink-0 transition cursor-pointer"
                                        title="Load track onto DJ Deck B"
                                      >
                                        Deck B
                                      </button>
                                    </>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleLoadTrackNext(track)}
                                    className="flex-1 sm:flex-none min-h-[34px] sm:min-h-0 sm:h-7 px-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-cyan-300 border border-neutral-700 text-[11px] font-semibold flex items-center justify-center gap-1 whitespace-nowrap shrink-0 transition cursor-pointer"
                                    title="Open track cue modal (Load Next / Assign Singer / Add to Playlist)"
                                  >
                                    <span>Load Next</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleSendToLiveQueue(track)}
                                    className="flex-1 sm:flex-none min-h-[34px] sm:min-h-0 sm:h-7 px-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white border border-neutral-700 text-[11px] font-semibold flex items-center justify-center gap-1 whitespace-nowrap shrink-0 transition cursor-pointer"
                                    title="Open track cue modal to add to Singer Queue or Playlist"
                                  >
                                    <Plus className="w-3 h-3 shrink-0" />
                                    <span>Cue</span>
                                  </button>
                                  {!libraryReadOnly && (
                                    <button
                                      type="button"
                                      onClick={() => handleArchiveTrack(track.id)}
                                      className="flex-1 sm:flex-none min-h-[34px] sm:min-h-0 sm:h-7 px-2 rounded-lg bg-neutral-900 hover:bg-rose-500/20 text-neutral-400 hover:text-rose-300 text-[11px] font-medium flex items-center justify-center gap-1 border border-neutral-800 hover:border-rose-500/40 whitespace-nowrap shrink-0 transition cursor-pointer"
                                      title="Soft Remove: Move to Archived Vault without deleting from database"
                                    >
                                      <Trash2 className="w-3 h-3 shrink-0" />
                                    </button>
                                  )}
                                </>
                              ) : !libraryReadOnly ? (
                                <button
                                  onClick={() => handleRestoreTrack(track.id)}
                                  className="w-full sm:w-auto min-h-[34px] sm:min-h-0 py-1 px-2.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-xs font-bold flex items-center justify-center gap-1.5 border border-amber-500/40 whitespace-nowrap transition cursor-pointer"
                                  title="Restore track back to active Media Vault"
                                >
                                  <RotateCcw className="w-3.5 h-3.5 shrink-0" /> Restore to Vault
                                </button>
                              ) : null}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Pagination Bar for Large Local Libraries */}
                  {totalMatchedTracks > PAGE_SIZE && (
                    <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-800 text-xs text-neutral-400">
                      <span className="font-mono tabular-nums text-[11px]">
                        Showing {(trackOffset + 1).toLocaleString()}–{Math.min(trackOffset + filteredTracks.length, totalMatchedTracks).toLocaleString()} of {totalMatchedTracks.toLocaleString()} matching tracks
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={trackOffset === 0}
                          onClick={() => setTrackOffset((prev) => Math.max(0, prev - PAGE_SIZE))}
                          className="px-3 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40 text-white font-semibold transition cursor-pointer"
                        >
                          Previous {PAGE_SIZE}
                        </button>
                        <button
                          type="button"
                          disabled={!hasMoreTracks}
                          onClick={() => setTrackOffset((prev) => prev + PAGE_SIZE)}
                          className="px-3 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-white font-semibold transition cursor-pointer"
                        >
                          Next {PAGE_SIZE}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Right Pane: Hideable AutoMix Playlist Window */}
                {showAutoMixWindow && (
                  <AutoMixPlaylistWindow
                    tracks={autoMixTracks}
                    playlistName={autoMixName}
                    onPlaylistNameChange={(name) => {
                      setAutoMixName(name);
                      setAutoMixDirty(true);
                    }}
                    activePlaylistId={autoMixPlaylistId}
                    savedPlaylists={playlists}
                    sortMode={autoMixSortMode}
                    onChangeSortMode={handleAutoMixSortChange}
                    onShuffle={handleAutoMixShuffle}
                    onReverse={handleAutoMixReverse}
                    onReorderTrack={handleAutoMixReorder}
                    onRemoveTrack={handleAutoMixRemoveTrack}
                    onClearAll={handleAutoMixClear}
                    onDropPayload={handleAutoMixDropPayload}
                    onSavePlaylist={handleSaveAutoMixPlaylist}
                    onLoadSavedPlaylist={(id) => handleLoadSavedPlaylistIntoAutoMix(id, false)}
                    onLoadAndPlaySavedPlaylist={(id) => handleLoadSavedPlaylistIntoAutoMix(id, true)}
                    onNewPlaylist={handleAutoMixNew}
                    onDeleteSavedPlaylist={handleDeleteSavedPlaylist}
                    onStartAutoMixOnDecks={handleStartAutoMixOnDecks}
                    onHide={() => setShowAutoMixWindow(false)}
                    isDirty={autoMixDirty}
                    isBusyDropping={autoMixDropBusy}
                    isSaving={autoMixSaving}
                    statusMessage={autoMixStatus}
                    playlistsReadOnly={playlistsReadOnly}
                  />
                )}
              </div>
            </div>
          )}

      {/* TAB 2: CONNECTED FOLDERS & DATABASES */}
      {activeTab === 'databases' && (
        <div className={dockMode ? 'flex-1 min-h-0 overflow-y-auto pr-1 space-y-3' : 'space-y-4'}>
          {/* Google Drive Deep Subdirectory Auth Status Bar */}
          <div className="p-3.5 rounded-2xl bg-neutral-950 border border-blue-500/30 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Cloud className="w-5 h-5 text-blue-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white flex items-center gap-2 flex-wrap">
                    <span>Google Drive Deep Subdirectory Scanner</span>
                    {!googleOAuthReady && (
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-neutral-800 border border-neutral-700 text-neutral-400">
                        Optional · Disabled until configured
                      </span>
                    )}
                    {googleUser && getGoogleDriveAccessToken() && (
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                        Connected: {googleUser.email || googleUser.displayName || 'Google Account'}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-neutral-400">
                    {googleOAuthReady
                      ? 'Recursively traverses unlimited nested folders, shortcuts, and Shared Drives. Link-shared folders scan automatically; sign in once for private folders.'
                      : 'Optional cloud scanner. Private Google Drive folder sign-in is disabled until Google OAuth is configured; local folders and YouTube libraries work normally.'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {googleUser && getGoogleDriveAccessToken() ? (
                  <button
                    type="button"
                    disabled={googleAuthBusy}
                    onClick={handleGoogleSignOut}
                    className="py-1.5 px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Disconnect Google</span>
                  </button>
                ) : googleOAuthReady ? (
                  <button
                    type="button"
                    disabled={googleAuthBusy}
                    onClick={() => void handleGoogleSignIn()}
                    className="h-9 px-3.5 rounded-lg bg-white hover:bg-neutral-100 text-[#1f1f1f] border border-[#747775] text-xs font-medium flex items-center gap-2.5 shadow-sm transition cursor-pointer disabled:opacity-60"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                      />
                    </svg>
                    <span>{googleAuthBusy ? 'Signing in...' : 'Sign in with Google'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="h-9 px-3.5 rounded-lg bg-neutral-900 text-neutral-500 border border-neutral-800 text-xs font-medium flex items-center gap-2 cursor-not-allowed"
                  >
                    <Cloud className="w-3.5 h-3.5" />
                    <span>Google Drive Optional (Unconfigured)</span>
                  </button>
                )}
              </div>
            </div>

            {googleAuthError && (
              <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-[11px] space-y-2">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{googleAuthError}</span>
                </div>
                {googleDomainError && (
                  <div className="pl-5 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(googleDomainError.hostname);
                        setCopiedDomain(true);
                        setTimeout(() => setCopiedDomain(false), 2000);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-white text-[11px] font-mono inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedDomain ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3 text-cyan-400" />}
                      <span>{copiedDomain ? 'Copied!' : `Copy ${googleDomainError.hostname}`}</span>
                    </button>
                    <a
                      href={googleDomainError.settingsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-blue-300 text-[11px] font-semibold inline-flex items-center gap-1"
                    >
                      <span>Open Google Cloud OAuth Origins</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Library Management & Cleanup Toolbar */}
          {!libraryReadOnly && (
          <div className="p-3 rounded-2xl bg-neutral-950 border border-neutral-800 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={toggleSelectAllDbs}
                disabled={databases.length === 0}
                className="py-1.5 px-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-800 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-40"
              >
                {selectedDbIds.length > 0 && selectedDbIds.length === databases.length ? (
                  <CheckSquare className="w-3.5 h-3.5 text-cyan-400" />
                ) : (
                  <Square className="w-3.5 h-3.5 text-neutral-500" />
                )}
                <span>
                  {selectedDbIds.length > 0 && selectedDbIds.length === databases.length
                    ? 'Deselect All'
                    : `Select All (${databases.length})`}
                </span>
              </button>

              {selectedDbIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const targets = databases.filter((d) => selectedDbIds.includes(d.id));
                    setCleanupModal({
                      mode: 'bulk',
                      targetDbs: targets,
                      deleteTracks: true,
                      title: `Delete ${targets.length} Selected Folder${targets.length === 1 ? '' : 's'}?`,
                      description:
                        'Selected connected folder references will be permanently removed from your Media Vault.',
                    });
                  }}
                  className="py-1.5 px-3 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/40 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Selected ({selectedDbIds.length})</span>
                </button>
              )}

              {duplicateDbs.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setCleanupModal({
                      mode: 'duplicates',
                      targetDbs: duplicateDbs,
                      deleteTracks: true,
                      title: `Remove ${duplicateDbs.length} Duplicate Folder${duplicateDbs.length === 1 ? '' : 's'}?`,
                      description:
                        'Keeps the copy with the most indexed tracks for each folder URL or Google Drive ID and deletes the duplicate entries.',
                    })
                  }
                  className="py-1.5 px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/40 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Remove Duplicates ({duplicateDbs.length})</span>
                </button>
              )}

              {emptyDbs.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setCleanupModal({
                      mode: 'empty',
                      targetDbs: emptyDbs,
                      deleteTracks: true,
                      title: `Clear ${emptyDbs.length} Empty Folder${emptyDbs.length === 1 ? '' : 's'}?`,
                      description:
                        'Removes all connected folders that currently have 0 indexed tracks.',
                    })
                  }
                  className="py-1.5 px-3 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-neutral-300 hover:text-white border border-neutral-700 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5 text-neutral-400" />
                  <span>Clear Empty ({emptyDbs.length})</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setIsNewDbModalOpen(true)}
              className="py-1.5 px-3 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Connect Folder</span>
            </button>
          </div>
          )}

          {databases.length === 0 ? (
            <div className="p-8 rounded-2xl bg-neutral-950/60 border border-neutral-800 text-center space-y-2.5">
              <HardDrive className="w-8 h-8 text-cyan-400/70 mx-auto" />
              <div className="text-sm font-bold text-neutral-200">
                No Connected Folders for Library Code <span className="font-mono text-cyan-300">{activeLibraryScope.libraryCode}</span>
              </div>
              <p className="text-xs text-neutral-400 max-w-md mx-auto">
                This venue&apos;s library is isolated so other venues&apos; tracks won&apos;t mix in. Scan a new folder for this venue, or click <strong className="text-neutral-200">All Codes</strong> above to reassign an existing folder.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {databases.map((db) => {
                const isSelected = selectedDbIds.includes(db.id);
                const isDuplicate = duplicateDbIds.has(db.id);
                const isEmpty = (db.trackCount || 0) === 0;
                const isMalformed = isMalformedFolderUrl(db.folderUrl);

                return (
                  <div
                    key={db.id}
                    className={`p-4 rounded-2xl bg-neutral-950 border transition space-y-3 ${
                      isSelected
                        ? 'border-cyan-500/70 ring-1 ring-cyan-500/30'
                        : isMalformed
                        ? 'border-amber-500/40 hover:border-amber-500/70'
                        : 'border-neutral-800 hover:border-neutral-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => toggleSelectDb(db.id)}
                          className="mt-0.5 text-neutral-400 hover:text-cyan-400 transition cursor-pointer shrink-0"
                          aria-label={`Select ${db.name}`}
                        >
                          {isSelected ? (
                            <CheckSquare className="w-4 h-4 text-cyan-400" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            {db.source === 'gdrive' ? (
                              <Cloud className="w-4 h-4 text-blue-400 shrink-0" />
                            ) : db.source === 'youtube' ? (
                              <Youtube className="w-4 h-4 text-rose-500 shrink-0" />
                            ) : db.source === 'spotify' ? (
                              <Headphones className="w-4 h-4 text-emerald-400 shrink-0" />
                            ) : db.source === 'karafun' ? (
                              <Radio className="w-4 h-4 text-cyan-400 shrink-0" />
                            ) : (
                              <HardDrive className="w-4 h-4 text-amber-400 shrink-0" />
                            )}
                            <h4 className="font-bold text-sm text-white truncate">{db.name}</h4>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            {db.libraryCode ? (
                              <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 font-mono text-[10px] font-bold">
                                LIB: {db.libraryCode}
                              </span>
                            ) : (
                              <>
                                <span className="px-1.5 py-0.5 rounded bg-neutral-800 border border-neutral-700 text-neutral-300 font-mono text-[10px]">
                                  Unassigned (Legacy)
                                </span>
                                {!libraryReadOnly && (
                                  <button
                                    type="button"
                                    onClick={() => void handleAssignDbLibraryCode(db, activeLibraryScope.libraryCode)}
                                    className="px-1.5 py-0.5 rounded bg-cyan-600/25 hover:bg-cyan-600/40 border border-cyan-500/40 text-cyan-200 text-[10px] font-semibold cursor-pointer"
                                  >
                                    Assign to {activeLibraryScope.libraryCode}
                                  </button>
                                )}
                              </>
                            )}
                            {isDuplicate && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[10px] font-semibold">
                                Duplicate
                              </span>
                            )}
                            {isMalformed && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-500/40 text-rose-300 text-[10px] font-semibold flex items-center gap-1">
                                <AlertTriangle className="w-2.5 h-2.5" /> Fix URL
                              </span>
                            )}
                            {isEmpty && (
                              <span className="px-1.5 py-0.5 rounded bg-neutral-800 border border-neutral-700 text-neutral-400 text-[10px] font-medium">
                                Empty
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {!libraryReadOnly && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleSyncDatabase(db)}
                            className="py-1 px-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-[11px] font-semibold flex items-center gap-1 border border-neutral-700 transition cursor-pointer"
                            title="Rescan all subfolders and update tracks"
                          >
                            <RefreshCw className="w-3 h-3 text-cyan-400" />
                            <span className="hidden sm:inline">Rescan</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditDbModal(db)}
                            className="p-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-300 hover:text-white border border-neutral-800 transition cursor-pointer"
                            title="Edit folder name or fix URL"
                            aria-label={`Edit ${db.name}`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setCleanupModal({
                                mode: 'single',
                                targetDbs: [db],
                                deleteTracks: true,
                                title: `Delete "${db.name}"?`,
                                description: 'This removes the connected folder from your library.',
                              })
                            }
                            className="p-1.5 rounded-lg bg-neutral-900 hover:bg-rose-500/20 text-neutral-400 hover:text-rose-300 border border-neutral-800 hover:border-rose-500/40 transition cursor-pointer"
                            title="Delete connected folder"
                            aria-label={`Delete ${db.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div
                      className={`p-2 rounded-xl bg-neutral-900 border text-[11px] font-mono truncate flex items-center gap-1.5 ${
                        isMalformed ? 'border-amber-500/40 text-amber-200' : 'border-neutral-800/80 text-neutral-400'
                      }`}
                      title={db.folderUrl}
                    >
                      <FolderOpen className="w-3 h-3 text-neutral-500 shrink-0" />
                      <span className="truncate">{db.folderUrl}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="px-2 py-0.5 rounded-md bg-neutral-800 text-neutral-300 font-bold">
                        {db.trackCount} Total Tracks
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-300 border border-amber-500/20 font-medium">
                        {db.formatCounts.zip || 0} ZIP (CDG+MP3)
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-purple-500/10 text-purple-300 border border-purple-500/20 font-medium">
                        {db.formatCounts['cdg+mp3']} CDG
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-rose-500/10 text-rose-300 border border-rose-500/20 font-medium">
                        {db.formatCounts.mp4} MP4
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-cyan-500/10 text-cyan-300 border border-cyan-500/20 font-medium">
                        {db.formatCounts.mp3} MP3
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 font-medium">
                        {db.formatCounts.wav} WAV
                      </span>
                    </div>

                    <div className="pt-2 border-t border-neutral-900 flex items-center justify-between text-[11px] text-neutral-500">
                      <span>Last scanned: {new Date(db.lastSynced).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDbId(db.id);
                          setActiveTab('tracks');
                        }}
                        className="text-cyan-400 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        View Tracks &rarr;
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: PLAYLIST BUILDER */}
      {activeTab === 'playlists' && (
        <div className={dockMode ? 'flex-1 min-h-0 overflow-y-auto pr-1 space-y-3' : 'space-y-4'}>
          <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                <strong>Non-Destructive Removal:</strong> Removing songs from a playlist detaches them from that set. Master tracks in your Media Vault remain permanently safe.
              </span>
            </div>
            <span className="text-[10px] font-mono bg-emerald-500/20 px-2 py-0.5 rounded border border-emerald-500/30">
              Database Protected
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {playlists.map((pl) => {
              const isExpanded = expandedPlaylists[pl.id];
              return (
                <div
                  key={pl.id}
                  className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-sm text-white">{pl.name}</h4>
                    <span className="text-xs font-mono text-fuchsia-400">{pl.trackIds.length} Tracks</span>
                  </div>
                  <p className="text-xs text-neutral-400">{pl.description}</p>
                  {pl.tags && (
                    <div className="flex items-center gap-1.5">
                      {pl.tags.map((tag) => (
                        <span key={tag} className="px-2 py-0.5 rounded bg-neutral-800 text-[10px] text-neutral-400">
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="pt-2 border-t border-neutral-800/80 flex flex-wrap items-center justify-between gap-2">
                    <button
                      onClick={() => setExpandedPlaylists((prev) => ({ ...prev, [pl.id]: !prev[pl.id] }))}
                      className="py-1 px-2.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-300 text-[11px] font-semibold flex items-center gap-1 border border-neutral-800 transition cursor-pointer"
                    >
                      {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      {isExpanded ? 'Hide Tracks' : 'View Playlist Songs'}
                    </button>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab('tracks');
                          void handleLoadSavedPlaylistIntoAutoMix(pl.id, true);
                        }}
                        className="py-1 px-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-neutral-950 text-xs font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer transition"
                        title="Load this saved playlist into AutoMix and start playing immediately"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>Load &amp; Play AutoMix</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab('tracks');
                          void handleLoadSavedPlaylistIntoAutoMix(pl.id, false);
                        }}
                        className="py-1 px-2.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-cyan-300 border border-cyan-500/40 text-xs font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer"
                        title="Open this saved playlist in the AutoMix window to sort, rename, or edit"
                      >
                        <Disc3 className="w-3 h-3" />
                        <span>Edit</span>
                      </button>

                      <button
                        onClick={() => {
                          pl.trackIds.forEach((tId) => {
                            const tr = tracks.find((t) => t.id === tId);
                            if (tr) handleSendToLiveQueue(tr);
                          });
                        }}
                        className="sd-chrome-btn sd-chrome-play py-1 px-3 rounded-lg text-xs font-black flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <Play className="w-3 h-3 fill-current" /> Queue
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="mt-2 space-y-1.5 border-t border-neutral-900 pt-2.5 max-h-48 overflow-y-auto pr-1">
                      {pl.trackIds.length === 0 ? (
                        <p className="text-[11px] text-neutral-500 italic p-2 text-center">No tracks in playlist</p>
                      ) : (
                        pl.trackIds.map((tId, tIdx) => {
                          const tr = tracks.find((t) => t.id === tId);
                          return (
                            <div
                              key={`${pl.id}_${tId}_${tIdx}`}
                              className="flex items-center justify-between gap-2 p-2 rounded-xl bg-neutral-900/80 border border-neutral-800/80 text-xs"
                            >
                              <div className="min-w-0 pr-2">
                                <span className="font-bold text-neutral-200 truncate block">
                                  {tr?.title || `Track #${tId.slice(0, 6)}`}
                                </span>
                                <span className="text-[10px] text-neutral-400 truncate block">
                                  {tr?.artist || 'Master Vault Track'}
                                </span>
                              </div>
                              {!playlistsReadOnly && (
                                <button
                                  onClick={() => handleRemoveTrackFromPlaylist(pl.id, tId)}
                                  className="p-1.5 rounded-lg bg-neutral-800 hover:bg-rose-500/20 text-neutral-400 hover:text-rose-300 transition cursor-pointer shrink-0"
                                  title="Remove from playlist (Master track remains safe in database)"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

          {/* TAB 4: STREAMING (YOUTUBE / SPOTIFY PLAYLIST HUB) */}
          {activeTab === 'streaming' && streamingSlot && (
            <div className={dockMode ? 'flex-1 min-h-0 overflow-y-auto pr-1 pt-1' : 'pt-1'}>
              {streamingSlot}
            </div>
          )}
        </div>
      )}

      {/* MODAL: FOLDER & URL DESTINATIONS (Opened from Library Header) */}
      {isDestinationModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-fadeIn">
          <div className="relative w-full max-w-2xl bg-neutral-900 border border-neutral-800 rounded-2xl p-5 sm:p-6 shadow-2xl text-white space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 border-b border-neutral-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <FolderPlus className="w-4 h-4 text-cyan-400" />
                  <span>Folder &amp; URL Destinations</span>
                </h3>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Connect a Google Drive link, streaming URL, or local directory to index all nested subfolders into your library.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsDestinationModalOpen(false)}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Section 1: Cloud / URL & Local Folder Actions */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-neutral-300">Add Source or Scan Folder</span>
                <button
                  type="button"
                  onClick={() => {
                    setIsDestinationModalOpen(false);
                    setIsNewDbModalOpen(true);
                  }}
                  className="h-9 px-3.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>Connect Google Drive / URL</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsDestinationModalOpen(false);
                    handleUploadCategoryFolder('karaoke');
                  }}
                  className="p-3 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 hover:border-purple-500/50 text-left transition cursor-pointer space-y-1"
                >
                  <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <Disc className="w-3.5 h-3.5 text-purple-400" />
                    <span>Scan Karaoke Folder</span>
                  </div>
                  <p className="text-[11px] text-neutral-400">.ZIP (CDG+MP3), .CDG, karaoke .MP4</p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsDestinationModalOpen(false);
                    handleUploadCategoryFolder('music');
                  }}
                  className="p-3 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 hover:border-emerald-500/50 text-left transition cursor-pointer space-y-1"
                >
                  <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <Music className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Scan Music Folder</span>
                  </div>
                  <p className="text-[11px] text-neutral-400">MP3, WAV, FLAC, M4A audio tracks</p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsDestinationModalOpen(false);
                    handleUploadCategoryFolder('video');
                  }}
                  className="p-3 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 hover:border-rose-500/50 text-left transition cursor-pointer space-y-1"
                >
                  <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <Video className="w-3.5 h-3.5 text-rose-400" />
                    <span>Scan Music Videos</span>
                  </div>
                  <p className="text-[11px] text-neutral-400">MP4, AVI, WMV, MOV video files</p>
                </button>
              </div>
            </div>

            {/* Section 2: Permanent Saved Folder Paths */}
            <div className="space-y-3 border-t border-neutral-800 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <HardDrive className="w-4 h-4 text-amber-400" />
                  <span className="text-xs font-semibold text-white">Saved Folder Paths</span>
                </div>
                {savedFolderFeedback ? (
                  <span className="text-xs font-medium text-emerald-400">{savedFolderFeedback}</span>
                ) : (
                  <span className="text-[11px] text-neutral-500">Persisted automatically across sessions</span>
                )}
              </div>

              <div className="space-y-2.5 text-xs">
                {(
                  [
                    {
                      slot: 'karaoke' as const,
                      field: 'karaokeFolder' as const,
                      label: 'Default Karaoke Folder (.ZIP / CDG+MP3)',
                      placeholder: 'Default Karaoke Folder — enter local path or Google Drive URL',
                    },
                    {
                      slot: 'music' as const,
                      field: 'musicFolder' as const,
                      label: 'Default Music Folder (MP3 / WAV / FLAC)',
                      placeholder: 'Default Music Folder — enter local path or Google Drive URL',
                    },
                    {
                      slot: 'video' as const,
                      field: 'videoFolder' as const,
                      label: 'Default Music Video Folder (MP4 / AVI / HD)',
                      placeholder: 'Default Music Video Folder — enter local path or Google Drive URL',
                    },
                  ] as const
                ).map(({ slot, field, label, placeholder }) => {
                  const currentValue = persistentFolders[field];
                  const isEditing = editingFolderSlot === slot;
                  return (
                    <div key={slot} className="space-y-1">
                      <label className="text-[11px] font-medium text-neutral-300 flex items-center justify-between">
                        <span>{label}</span>
                        {!isEditing && (
                          <button
                            type="button"
                            onClick={() => setEditingFolderSlot(slot)}
                            className="inline-flex items-center gap-1 text-[10px] text-cyan-400 hover:text-cyan-300 transition cursor-pointer"
                            title={`Edit ${label}`}
                          >
                            <Pencil className="w-3 h-3" />
                            Edit
                          </button>
                        )}
                      </label>
                      {isEditing ? (
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            autoFocus
                            value={currentValue}
                            onChange={(e) =>
                              setPersistentFolders((prev) => ({ ...prev, [field]: e.target.value }))
                            }
                            placeholder={placeholder}
                            className="flex-1 bg-neutral-950 border border-cyan-500/60 rounded-lg px-2.5 py-2 text-xs text-white font-mono placeholder-neutral-500 focus:outline-none focus:border-cyan-400"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              savePersistentFolder(slot, persistentFolders[field]);
                              setEditingFolderSlot(null);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-xs transition cursor-pointer"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingFolderSlot(null)}
                            className="px-2.5 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs border border-neutral-700 transition cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2 bg-neutral-950 border border-neutral-800 rounded-lg px-2.5 py-2">
                          <span
                            className={`text-xs font-mono truncate ${
                              currentValue ? 'text-white' : 'text-neutral-500 italic'
                            }`}
                          >
                            {currentValue || label.split(' (')[0]}
                          </span>
                          <button
                            type="button"
                            onClick={() => setEditingFolderSlot(slot)}
                            className="p-1 rounded-md text-neutral-400 hover:text-cyan-400 hover:bg-neutral-800 transition cursor-pointer shrink-0"
                            title={`Edit ${label}`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-neutral-800">
              <button
                type="button"
                onClick={() => {
                  setIsDestinationModalOpen(false);
                  setActiveTab('databases');
                  if (dockMode && dockSize === 'collapsed') updateDockSize('split');
                }}
                className="text-xs text-cyan-400 hover:text-cyan-300 font-medium cursor-pointer"
              >
                Manage Connected Folders ({databases.length}) →
              </button>
              <button
                type="button"
                onClick={() => setIsDestinationModalOpen(false)}
                className="py-1.5 px-3.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CONNECT NEW FOLDER / GOOGLE DRIVE */}
      {isNewDbModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-fadeIn">
          <div className="relative w-full max-w-md bg-neutral-900 border border-neutral-800 rounded-3xl p-6 shadow-2xl text-white space-y-4">
            <h3 className="text-lg font-bold font-display">Connect Storage Folder URL</h3>
            <p className="text-xs text-neutral-400">
              Reference local directories, NAS paths, or Google Drive shared folder URLs. All subfolders are automatically scanned.
            </p>

            {/* Quick System Browse Button */}
            <div className="p-3.5 rounded-2xl bg-gradient-to-r from-amber-500/10 to-orange-500/10 border border-amber-500/30 space-y-2">
              <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                <FolderTree className="w-4 h-4 text-amber-400" /> System Folder Scanner (Subfolders Included)
              </div>
              <p className="text-[11px] text-neutral-400">
                Picks a directory and traverses every nested subdirectory, auto-importing .zip files, CDG+MP3 pairs, and video tracks.
              </p>
              <button
                type="button"
                onClick={() => {
                  setIsNewDbModalOpen(false);
                  handlePickLocalDirectory();
                }}
                className="w-full py-2 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 font-bold text-xs flex items-center justify-center gap-2 transition"
              >
                <FolderOpen className="w-3.5 h-3.5" /> Pick Directory &amp; Auto-Scan Subfolders
              </button>
            </div>

            <form onSubmit={handleCreateDatabase} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-neutral-300 mb-1">Database Name</label>
                <input
                  type="text"
                  required
                  value={newDbName}
                  onChange={(e) => setNewDbName(e.target.value)}
                  placeholder="e.g. 90s CDG & ZIP Karaoke Collection"
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-300 mb-1">Storage / Streaming Source</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setNewDbSource('local');
                      if (!newDbFolderUrl || newDbFolderUrl.startsWith('http')) setNewDbFolderUrl('C:/Karaoke/Collection/');
                    }}
                    className={`py-2 px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                      newDbSource === 'local'
                        ? 'border-amber-500 bg-amber-500/20 text-amber-300'
                        : 'border-neutral-800 bg-neutral-950 text-neutral-400 hover:text-white'
                    }`}
                  >
                    <HardDrive className="w-3.5 h-3.5" /> Local / NAS
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setNewDbSource('youtube');
                      if (!newDbFolderUrl || !newDbFolderUrl.includes('youtube')) setNewDbFolderUrl('https://www.youtube.com/@SingKingKaraoke');
                    }}
                    className={`py-2 px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                      newDbSource === 'youtube'
                        ? 'border-rose-500 bg-rose-500/20 text-rose-300'
                        : 'border-neutral-800 bg-neutral-950 text-neutral-400 hover:text-white'
                    }`}
                  >
                    <Youtube className="w-3.5 h-3.5" /> YouTube Embed
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setNewDbSource('spotify');
                      if (!newDbFolderUrl || !newDbFolderUrl.includes('spotify')) setNewDbFolderUrl('https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M');
                    }}
                    className={`py-2 px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                      newDbSource === 'spotify'
                        ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                        : 'border-neutral-800 bg-neutral-950 text-neutral-400 hover:text-white'
                    }`}
                  >
                    <Headphones className="w-3.5 h-3.5" /> Spotify / B2B
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setNewDbSource('gdrive');
                      if (newDbFolderUrl && !newDbFolderUrl.includes('drive.google')) {
                        setNewDbFolderUrl('');
                      }
                    }}
                    className={`py-2 px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                      newDbSource === 'gdrive'
                        ? 'border-blue-500 bg-blue-500/20 text-blue-300'
                        : 'border-neutral-800 bg-neutral-950 text-neutral-400 hover:text-white'
                    }`}
                  >
                    <Cloud className="w-3.5 h-3.5" /> Google Drive
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setNewDbSource('karafun');
                      if (!newDbFolderUrl || !newDbFolderUrl.includes('karafun')) setNewDbFolderUrl('https://www.karafun.com/business/');
                    }}
                    className={`py-2 px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                      newDbSource === 'karafun'
                        ? 'border-cyan-500 bg-cyan-500/20 text-cyan-300'
                        : 'border-neutral-800 bg-neutral-950 text-neutral-400 hover:text-white'
                    }`}
                  >
                    <Radio className="w-3.5 h-3.5" /> KaraFun Pro
                  </button>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-medium text-neutral-300">
                    {newDbSource === 'local'
                      ? 'Folder Path or Directory Reference'
                      : newDbSource === 'youtube'
                      ? 'YouTube Video, Playlist or Channel URL (IFrame API)'
                      : newDbSource === 'spotify'
                      ? 'Spotify Playlist Link or Soundtrack Station URL'
                      : newDbSource === 'karafun'
                      ? 'KaraFun Business Station / API URL'
                      : 'Google Drive Folder Link'}
                  </label>
                  {newDbSource === 'local' && (
                    <button
                      type="button"
                      onClick={() => handlePickLocalDirectory()}
                      className="text-[10px] text-cyan-400 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <FolderOpen className="w-3 h-3" /> Browse System
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  required
                  value={newDbFolderUrl}
                  onChange={(e) => setNewDbFolderUrl(e.target.value)}
                  placeholder={
                    newDbSource === 'gdrive'
                      ? 'https://drive.google.com/drive/folders/YOUR_FOLDER_ID'
                      : newDbSource === 'youtube'
                      ? 'https://www.youtube.com/watch?v=... or @Channel'
                      : newDbSource === 'spotify'
                      ? 'https://open.spotify.com/playlist/... or Soundtrack Station URL'
                      : newDbSource === 'karafun'
                      ? 'https://www.karafun.com/business/stream'
                      : 'C:/Karaoke/Collection/ or /Volumes/Audio'
                  }
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500 font-mono"
                />
                <p className="text-[10px] text-neutral-500 mt-1">
                  {newDbSource === 'youtube'
                    ? 'Official YouTube IFrame Player API embedding preserves Content ID monetization for song publishers and prevents copyright takedowns.'
                    : newDbSource === 'spotify'
                    ? 'Soundtrack Your Brand clears commercial public performance rights for bars and venues. Consumer Spotify is for home events only.'
                    : newDbSource === 'local'
                    ? 'Scans all nested subfolders recursively and auto-indexes .zip (CDG+MP3), .cdg, .mp4, and audio master stems.'
                    : newDbSource === 'karafun'
                    ? 'Syncs official commercial KaraFun backing tracks with synchronized scrolling lyrics.'
                    : 'Recursively scans every nested Google Drive subdirectory, folder shortcut, and Shared Drive to unlimited depth.'}
                </p>
              </div>

              {(newDbSource === 'gdrive' || Boolean(extractGoogleDriveFolderId(newDbFolderUrl))) && (
                <div className="p-3 rounded-2xl bg-blue-950/30 border border-blue-500/30 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-blue-200 flex items-center gap-1.5">
                      <Cloud className="w-3.5 h-3.5 text-blue-400" />
                      {googleUser && getGoogleDriveAccessToken()
                        ? `Google Drive Ready (${googleUser.email || 'Signed In'})`
                        : 'Authorize Google Drive Read Access'}
                    </span>
                    {googleUser && getGoogleDriveAccessToken() && (
                      <button
                        type="button"
                        onClick={handleGoogleSignOut}
                        className="text-[10px] text-neutral-400 hover:text-white underline cursor-pointer"
                      >
                        Sign out
                      </button>
                    )}
                  </div>
                  {(!googleUser || !getGoogleDriveAccessToken()) && (
                    <button
                      type="button"
                      disabled={googleAuthBusy}
                      onClick={() => void handleGoogleSignIn()}
                      className="w-full h-9 px-3.5 rounded-lg bg-white hover:bg-neutral-100 text-[#1f1f1f] border border-[#747775] text-xs font-medium flex items-center justify-center gap-2.5 shadow-sm transition cursor-pointer disabled:opacity-60"
                    >
                      <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fill="#4285F4"
                          d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                        />
                      </svg>
                      <span>{googleAuthBusy ? 'Signing in...' : 'Sign in with Google'}</span>
                    </button>
                  )}
                  {googleAuthError && (
                    <p className="text-[10px] text-rose-400">{googleAuthError}</p>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsNewDbModalOpen(false)}
                  className="py-2 px-3 rounded-xl bg-neutral-800 text-neutral-300 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="py-2 px-4 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition"
                >
                  {newDbSource === 'gdrive' || Boolean(extractGoogleDriveFolderId(newDbFolderUrl))
                    ? 'Connect & Deep-Scan Drive'
                    : 'Connect & Create Database'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: SMART PLAYLIST GENERATOR */}
      {isGeneratorOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-fadeIn">
          <div className="relative w-full max-w-md bg-neutral-900 border border-neutral-800 rounded-3xl p-6 shadow-2xl text-white space-y-4">
            <h3 className="text-lg font-bold font-display flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-fuchsia-400" /> Smart Playlist Generator
            </h3>
            <p className="text-xs text-neutral-400">
              Instantly compile curated sets matching the crowd demographic, format, and energy.
            </p>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-neutral-300 mb-1">Target Era Demographic</label>
                <select
                  value={genEra}
                  onChange={(e) => setGenEra(e.target.value)}
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white"
                >
                  <option value="all">All Eras Combined</option>
                  <option value="70s">70s Rock &amp; Disco</option>
                  <option value="80s">80s Power Pop &amp; Hair Metal</option>
                  <option value="90s">90s Singalongs &amp; Boy Bands</option>
                  <option value="2000s">2000s Y2K Pop &amp; Indie Rock</option>
                  <option value="2010s">2010s Streaming Hits</option>
                  <option value="2020s">2020s TikTok Viral Chart Toppers</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-300 mb-1">Format Filter</label>
                <select
                  value={genFormat}
                  onChange={(e) => setGenFormat(e.target.value)}
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white"
                >
                  <option value="all">Any Format (ZIP, CDG, MP4, MP3, WAV)</option>
                  <option value="zip">ZIP (CDG+MP3 Packages Only)</option>
                  <option value="cdg+mp3">CDG+MP3 Karaoke Only</option>
                  <option value="mp4">MP4 Video Karaoke Only</option>
                  <option value="mp3">MP3 Instrumental Only</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-300 mb-1">Energy Vibe</label>
                <select
                  value={genEnergy}
                  onChange={(e) => setGenEnergy(e.target.value)}
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white"
                >
                  <option value="Peak Party">🔥 Peak Party &amp; Jumpers</option>
                  <option value="Crowd Singalong">🎤 Big Crowd Singalongs</option>
                  <option value="Warmup">🍸 Smooth Warmup &amp; Chill</option>
                  <option value="Late Night">🌙 Late Night Deep Cuts</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsGeneratorOpen(false)}
                  className="py-2 px-3 rounded-xl bg-neutral-800 text-neutral-300 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleGeneratePlaylist}
                  className="py-2 px-4 rounded-xl bg-gradient-to-r from-fuchsia-600 to-amber-500 hover:from-fuchsia-500 hover:to-amber-400 text-white text-xs font-bold transition"
                >
                  Generate Playlist Now
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: EDIT CONNECTED FOLDER */}
      {editingDb && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
          <div className="relative w-full max-w-md bg-neutral-900 border border-neutral-800 rounded-3xl p-6 shadow-2xl text-white space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold font-display flex items-center gap-2">
                <Pencil className="w-4 h-4 text-cyan-400" /> Edit Connected Folder
              </h3>
              <button
                type="button"
                onClick={() => setEditingDb(null)}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-neutral-300 mb-1">Folder Name</label>
                <input
                  type="text"
                  value={editDbName}
                  onChange={(e) => setEditDbName(e.target.value)}
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-300 mb-1">Source Type</label>
                <select
                  value={editDbSource}
                  onChange={(e) => setEditDbSource(e.target.value as MediaSourceType)}
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                >
                  <option value="gdrive">Google Drive</option>
                  <option value="local">Local / NAS Directory</option>
                  <option value="youtube">YouTube Channel / Playlist</option>
                  <option value="spotify">Spotify / Soundtrack B2B</option>
                  <option value="karafun">KaraFun Pro</option>
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-medium text-neutral-300">Folder Path or URL</label>
                  {isMalformedFolderUrl(editDbUrl) && (
                    <button
                      type="button"
                      onClick={() => setEditDbUrl(cleanMalformedUrl(editDbUrl))}
                      className="text-[11px] font-semibold text-amber-300 hover:text-amber-200 underline cursor-pointer"
                    >
                      Auto-Clean Broken URL
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={editDbUrl}
                  onChange={(e) => setEditDbUrl(e.target.value)}
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-medium text-neutral-300">Library Code</label>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setEditDbLibraryCode(activeLibraryScope.libraryCode)}
                      className="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-200 text-[10px] font-semibold cursor-pointer"
                    >
                      Active ({activeLibraryScope.libraryCode})
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditDbLibraryCode(activeLibraryScope.computerLibraryCode)}
                      className="px-1.5 py-0.5 rounded bg-neutral-800 text-neutral-200 text-[10px] font-semibold cursor-pointer"
                    >
                      This PC ({activeLibraryScope.computerLibraryCode})
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  maxLength={24}
                  value={editDbLibraryCode}
                  onChange={(e) => setEditDbLibraryCode(e.target.value.toUpperCase())}
                  placeholder="e.g. LIB-PUB2 or PC-MAIN"
                  className="w-full bg-neutral-950 border border-cyan-500/40 rounded-xl px-3 py-2 text-xs font-mono text-cyan-200 focus:outline-none focus:border-cyan-400"
                />
                <p className="text-[10px] text-neutral-500 mt-1">
                  Only venues assigned this Library Code will display this folder and its tracks.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={savingEditDb}
                onClick={() => setEditingDb(null)}
                className="py-2 px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingEditDb || !editDbName.trim() || !editDbUrl.trim()}
                onClick={() => void handleSaveEditDb(false)}
                className="py-2 px-3.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
              >
                Save Only
              </button>
              <button
                type="button"
                disabled={savingEditDb || !editDbName.trim() || !editDbUrl.trim()}
                onClick={() => void handleSaveEditDb(true)}
                className="py-2 px-4 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
              >
                {savingEditDb ? 'Saving...' : 'Save & Rescan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CONFIRM LIBRARY CLEANUP / DELETE */}
      {cleanupModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
          <div className="relative w-full max-w-md bg-neutral-900 border border-rose-500/30 rounded-3xl p-6 shadow-2xl text-white space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400 shrink-0">
                  <Trash2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">{cleanupModal.title}</h3>
                  <p className="text-xs text-neutral-400">{cleanupModal.description}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCleanupModal(null)}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-40 overflow-y-auto space-y-1.5 p-2.5 rounded-xl bg-neutral-950 border border-neutral-800">
              {cleanupModal.targetDbs.map((db) => (
                <div key={db.id} className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-neutral-200 truncate">{db.name}</span>
                  <span className="text-[11px] font-mono text-neutral-400 shrink-0">
                    {db.trackCount} track{db.trackCount === 1 ? '' : 's'}
                  </span>
                </div>
              ))}
            </div>

            {cleanupModal.targetDbs.some((d) => (d.trackCount || 0) > 0) && (
              <label className="flex items-start gap-2 p-2.5 rounded-xl bg-neutral-950 border border-neutral-800 text-xs text-neutral-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={cleanupModal.deleteTracks}
                  onChange={(e) =>
                    setCleanupModal((prev) => (prev ? { ...prev, deleteTracks: e.target.checked } : null))
                  }
                  className="mt-0.5 rounded border-neutral-700 bg-neutral-900 text-rose-500 cursor-pointer shrink-0"
                />
                <span>
                  Also remove{' '}
                  <strong className="text-white">
                    {cleanupModal.targetDbs.reduce((sum, d) => sum + (d.trackCount || 0), 0).toLocaleString()}
                  </strong>{' '}
                  indexed track{cleanupModal.targetDbs.reduce((sum, d) => sum + (d.trackCount || 0), 0) === 1 ? '' : 's'} from the Track Archive (your original files on Google Drive or disk are never touched).
                </span>
              </label>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={cleanupBusy}
                onClick={() => setCleanupModal(null)}
                className="py-2 px-3.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={cleanupBusy}
                onClick={() => void handleExecuteCleanup()}
                className="py-2 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{cleanupBusy ? 'Removing...' : 'Confirm Remove'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hidden file input with webkitdirectory to support nested subfolders fallback */}
      <input
        ref={fileInputRef}
        type="file"
        webkitdirectory=""
        multiple
        className="hidden"
        onChange={handleFileInputChange}
      />

      {/* 1. Karaoke Folder & Subfolders Input */}
      <input
        ref={karaokeFileInputRef}
        type="file"
        webkitdirectory=""
        multiple
        className="hidden"
        onChange={(e) => handleCategoryFileInputChange(e, 'karaoke')}
      />

      {/* 2. Strictly Music Folder & Subfolders Input */}
      <input
        ref={musicFileInputRef}
        type="file"
        webkitdirectory=""
        multiple
        className="hidden"
        onChange={(e) => handleCategoryFileInputChange(e, 'music')}
      />

      {/* 3. Real Artist Music Videos Folder & Subfolders Input */}
      <input
        ref={videoFileInputRef}
        type="file"
        webkitdirectory=""
        multiple
        className="hidden"
        onChange={(e) => handleCategoryFileInputChange(e, 'video')}
      />
    </div>
  );
};
