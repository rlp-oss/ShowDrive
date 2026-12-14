/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Persistent Local Music Folder Storage using the File System Access API + IndexedDB.
 * Allows DJs to mount a local music directory once and restore all local audio/video
 * blob URLs across browser refreshes (F5) with a single click, avoiding dead object URLs.
 */

const DB_NAME = 'crowdpilot_local_dj_folders_db';
const DB_VERSION = 1;
const STORE_NAME = 'directory_handles';
const PRIMARY_KEY = 'primary_music_folder';

const ACCEPTED_MEDIA_REGEX = /\.(mp3|wav|flac|m4a|ogg|aac|mp4|webm|avi|wmv|mkv)$/i;
const MAX_SCAN_FILES = 5000;
const MAX_RECURSION_DEPTH = 30;

export interface SavedFolderInfo {
  name: string;
  savedAt: number;
}

export interface ScannedLocalMediaFile {
  file: File;
  relativePath: string;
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

async function scanDirectoryMediaFiles(
  rootHandle: DirectoryHandleWithPermission
): Promise<ScannedLocalMediaFile[]> {
  const results: ScannedLocalMediaFile[] = [];
  const queue: Array<{ handle: DirectoryHandleWithPermission; prefix: string; depth: number }> = [
    { handle: rootHandle, prefix: '', depth: 0 },
  ];

  while (queue.length > 0 && results.length < MAX_SCAN_FILES) {
    const current = queue.shift()!;
    if (current.depth > MAX_RECURSION_DEPTH) continue;

    try {
      for await (const entry of current.handle.values()) {
        if (results.length >= MAX_SCAN_FILES) break;
        const relPath = current.prefix ? `${current.prefix}/${entry.name}` : entry.name;

        if (entry.kind === 'file') {
          if (ACCEPTED_MEDIA_REGEX.test(entry.name)) {
            try {
              const file = await (entry as FileSystemFileHandle).getFile();
              if (
                file.type.startsWith('audio/') ||
                file.type.startsWith('video/') ||
                ACCEPTED_MEDIA_REGEX.test(file.name)
              ) {
                results.push({ file, relativePath: relPath });
              }
            } catch {
              // skip unreadable files
            }
          }
        } else if (entry.kind === 'directory' && current.depth < MAX_RECURSION_DEPTH) {
          queue.push({
            handle: entry as DirectoryHandleWithPermission,
            prefix: relPath,
            depth: current.depth + 1,
          });
        }
      }
    } catch {
      // skip unreadable subdirectories
    }
  }

  return results;
}

export async function pickAndPersistMusicFolder(): Promise<{
  folderName: string;
  files: ScannedLocalMediaFile[];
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

  const files = await scanDirectoryMediaFiles(handle);
  return { folderName, files };
}

export async function restoreSavedMusicFolder(requestPermissionIfNeeded = true): Promise<{
  status: 'restored' | 'needs_permission' | 'empty' | 'unsupported';
  folderName?: string;
  files: ScannedLocalMediaFile[];
}> {
  if (!isPersistentFolderSupported()) {
    return { status: 'unsupported', files: [] };
  }

  const record = await loadFolderRecord();
  if (!record || !record.handle) {
    return { status: 'empty', files: [] };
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
          files: [],
        };
      }
      permission = await handle.requestPermission({ mode: 'read' });
    }
    if (permission !== 'granted') {
      return {
        status: 'needs_permission',
        folderName: record.name || handle.name,
        files: [],
      };
    }

    const files = await scanDirectoryMediaFiles(handle);
    return {
      status: 'restored',
      folderName: record.name || handle.name,
      files,
    };
  } catch {
    return {
      status: 'needs_permission',
      folderName: record.name || handle.name,
      files: [],
    };
  }
}
