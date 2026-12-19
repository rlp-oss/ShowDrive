/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Persistent Local Music Folder Storage using the File System Access API + IndexedDB.
 * Designed for massive DJ libraries (50,000–500,000+ local tracks) on older PCs:
 * scans directory entries lazily WITHOUT calling handle.getFile() or creating blob URLs
 * until a track is actually loaded onto Deck A or Deck B.
 */

const DB_NAME = 'crowdpilot_local_dj_folders_db';
const DB_VERSION = 1;
const STORE_NAME = 'directory_handles';
const PRIMARY_KEY = 'primary_music_folder';

const ACCEPTED_MEDIA_REGEX = /\.(mp3|wav|flac|m4a|ogg|aac|mp4|webm|avi|wmv|mkv|opus|wma|aiff|aif)$/i;
const VIDEO_MEDIA_REGEX = /\.(mp4|webm|avi|wmv|mkv)$/i;
const MAX_SCAN_FILES = 500000;
const MAX_RECURSION_DEPTH = 40;

export interface SavedFolderInfo {
  name: string;
  savedAt: number;
}

export interface ScannedLocalMediaEntry {
  name: string;
  relativePath: string;
  handle: FileSystemFileHandle;
  isVideo: boolean;
}

export interface FolderScanProgress {
  scannedFiles: number;
  foldersScanned: number;
  currentFolder: string;
}

export interface FolderScanOptions {
  onProgress?: (progress: FolderScanProgress) => void;
  signal?: { cancelled: boolean };
}

interface StoredFolderRecord {
  id: string;
  name: string;
  handle: FileSystemDirectoryHandle;
  savedAt: number;
}

interface DirectoryHandleWithPermission extends FileSystemDirectoryHandle {
  queryPermission?: (descriptor?: { mode?: 'read' | 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission?: (descriptor?: { mode?: 'read' | 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
}

export function isPersistentFolderSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof indexedDB !== 'undefined' &&
    'showDirectoryPicker' in window
  );
}

function openFolderDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

async function saveFolderRecord(record: StoredFolderRecord): Promise<void> {
  const db = await openFolderDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Failed to persist directory handle'));
    };
  });
}

async function loadFolderRecord(): Promise<StoredFolderRecord | null> {
  if (typeof indexedDB === 'undefined') return null;
  try {
    const db = await openFolderDb();
    return await new Promise<StoredFolderRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(PRIMARY_KEY);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as StoredFolderRecord | undefined) || null);
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {
    return null;
  }
}

export async function clearSavedMusicFolder(): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  try {
    const db = await openFolderDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(PRIMARY_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // ignore cleanup failures
  }
}

export async function getSavedMusicFolderInfo(): Promise<SavedFolderInfo | null> {
  const record = await loadFolderRecord();
  if (!record || !record.handle) return null;
  return {
    name: record.name || record.handle.name || 'Local Music Folder',
    savedAt: record.savedAt || Date.now(),
  };
}

export function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, 0);
  });
}

/**
 * Recursively scans a directory for supported media files using lightweight FileSystemFileHandle
 * references only (no eager getFile() disk opens), yielding periodically so 50,000+ track libraries
 * scan smoothly even on older hardware.
 */
async function scanDirectoryMediaEntries(
  rootHandle: DirectoryHandleWithPermission,
  options?: FolderScanOptions
): Promise<ScannedLocalMediaEntry[]> {
  const results: ScannedLocalMediaEntry[] = [];
  const queue: Array<{ handle: DirectoryHandleWithPermission; prefix: string; depth: number }> = [
    { handle: rootHandle, prefix: '', depth: 0 },
  ];

  let foldersScanned = 0;
  let entriesSinceYield = 0;
  let lastProgressAt = 0;

  while (queue.length > 0 && results.length < MAX_SCAN_FILES) {
    if (options?.signal?.cancelled) break;
    const current = queue.shift()!;
    if (current.depth > MAX_RECURSION_DEPTH) continue;

    foldersScanned += 1;
    const currentFolderLabel = current.prefix || rootHandle.name || 'Music Folder';

    try {
      for await (const entry of current.handle.values()) {
        if (options?.signal?.cancelled || results.length >= MAX_SCAN_FILES) break;
        entriesSinceYield += 1;

        const name = entry.name;
        const relPath = current.prefix ? `${current.prefix}/${name}` : name;

        if (entry.kind === 'file') {
          if (ACCEPTED_MEDIA_REGEX.test(name)) {
            results.push({
              name,
              relativePath: relPath,
              handle: entry as FileSystemFileHandle,
              isVideo: VIDEO_MEDIA_REGEX.test(name),
            });
          }
        } else if (entry.kind === 'directory' && current.depth < MAX_RECURSION_DEPTH) {
          // Skip common hidden/system folders to speed up large drives
          if (!name.startsWith('.') && name !== '$RECYCLE.BIN' && name !== 'System Volume Information') {
            queue.push({
              handle: entry as DirectoryHandleWithPermission,
              prefix: relPath,
              depth: current.depth + 1,
            });
          }
        }

        if (entriesSinceYield >= 500) {
          entriesSinceYield = 0;
          const now = performance.now();
          if (options?.onProgress && now - lastProgressAt >= 120) {
            lastProgressAt = now;
            options.onProgress({
              scannedFiles: results.length,
              foldersScanned,
              currentFolder: currentFolderLabel,
            });
          }
          await yieldToMainThread();
        }
      }
    } catch {
      // skip unreadable subdirectories
    }
  }

  if (options?.onProgress) {
    options.onProgress({
      scannedFiles: results.length,
      foldersScanned,
      currentFolder: rootHandle.name || 'Music Folder',
    });
  }

  return results;
}

export async function resolveLocalMediaFile(entry: File | FileSystemFileHandle): Promise<File> {
  if (typeof File !== 'undefined' && entry instanceof File) {
    return entry;
  }
  return (entry as FileSystemFileHandle).getFile();
}

export async function pickAndPersistMusicFolder(options?: FolderScanOptions): Promise<{
  folderName: string;
  entries: ScannedLocalMediaEntry[];
  cancelled: boolean;
} | null> {
  if (!isPersistentFolderSupported()) return null;

  const picker = (window as unknown as {
    showDirectoryPicker: (opts?: { mode?: 'read' | 'readwrite'; id?: string }) => Promise<DirectoryHandleWithPermission>;
  }).showDirectoryPicker;

  const handle = await picker({ mode: 'read', id: 'crowdpilot-dj-library' });
  const folderName = handle.name || 'Local Music Folder';

  await saveFolderRecord({
    id: PRIMARY_KEY,
    name: folderName,
    handle,
    savedAt: Date.now(),
  });

  const entries = await scanDirectoryMediaEntries(handle, options);
  return { folderName, entries, cancelled: Boolean(options?.signal?.cancelled) };
}

export async function restoreSavedMusicFolder(
  requestPermissionIfNeeded = true,
  options?: FolderScanOptions
): Promise<{
  status: 'restored' | 'needs_permission' | 'empty' | 'unsupported';
  folderName?: string;
  entries: ScannedLocalMediaEntry[];
  cancelled?: boolean;
}> {
  if (!isPersistentFolderSupported()) {
    return { status: 'unsupported', entries: [] };
  }

  const record = await loadFolderRecord();
  if (!record || !record.handle) {
    return { status: 'empty', entries: [] };
  }

  const handle = record.handle as DirectoryHandleWithPermission;
  try {
    let permission: 'granted' | 'denied' | 'prompt' = 'granted';
    if (typeof handle.queryPermission === 'function') {
      permission = await handle.queryPermission({ mode: 'read' });
    }
    if (permission !== 'granted') {
      if (!requestPermissionIfNeeded || typeof handle.requestPermission !== 'function') {
        return {
          status: 'needs_permission',
          folderName: record.name || handle.name,
          entries: [],
        };
      }
      permission = await handle.requestPermission({ mode: 'read' });
    }
    if (permission !== 'granted') {
      return {
        status: 'needs_permission',
        folderName: record.name || handle.name,
        entries: [],
      };
    }

    const entries = await scanDirectoryMediaEntries(handle, options);
    return {
      status: 'restored',
      folderName: record.name || handle.name,
      entries,
      cancelled: Boolean(options?.signal?.cancelled),
    };
  } catch {
    return {
      status: 'needs_permission',
      folderName: record.name || handle.name,
      entries: [],
    };
  }
}
