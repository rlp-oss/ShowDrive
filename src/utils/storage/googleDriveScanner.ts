/**
 * Google Drive Client-Side Auth (Google Identity Services OAuth2 + Public Link-Shared API key mode)
 * & Deep Recursive Folder Scanner.
 * Traverses arbitrarily deep subdirectory trees, folder shortcuts, Shared Drives,
 * and multi-page folders using the Google Drive v3 API with in-memory token caching only.
 */

export const GOOGLE_DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive.readonly',
];

const FOLDER_MIME_TYPE = 'application/vnd.google-apps.folder';
const SHORTCUT_MIME_TYPE = 'application/vnd.google-apps.shortcut';

const SUPPORTED_MEDIA_EXTS = [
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

export interface GoogleDriveSessionUser {
  email?: string | null;
  displayName?: string | null;
  photoURL?: string | null;
}

type AuthSubscriber = {
  onSuccess?: (user: GoogleDriveSessionUser, token: string) => void;
  onFailure?: () => void;
};

const authSubscribers = new Set<AuthSubscriber>();

let isSigningIn = false;
// In-memory access token cache ONLY (never persisted to localStorage/sessionStorage)
let cachedAccessToken: string | null = null;
let cachedDriveScopeGranted = false;
let cachedUser: GoogleDriveSessionUser | null = null;

let runtimeOAuthClientId: string | null = null;
let runtimeDriveApiKey: string | null = null;
let runtimeConfigLoaded = false;
let runtimeConfigPromise: Promise<{ googleOAuthClientId: string; googleDriveApiKey: string }> | null = null;

function sanitizePublicKey(val: unknown): string {
  return String(val || '').replace(/['"\s]+/g, '');
}

function getConfiguredOAuthClientId(): string {
  if (runtimeOAuthClientId !== null && runtimeOAuthClientId.length > 0) {
    return runtimeOAuthClientId;
  }
  return sanitizePublicKey(import.meta.env.VITE_GOOGLE_OAUTH_CLIENT_ID);
}

function getConfiguredDriveApiKey(): string {
  if (runtimeDriveApiKey !== null && runtimeDriveApiKey.length > 0) {
    return runtimeDriveApiKey;
  }
  return sanitizePublicKey(import.meta.env.VITE_GOOGLE_DRIVE_API_KEY);
}

export function isGoogleOAuthConfigured(): boolean {
  return getConfiguredOAuthClientId().length > 0;
}

export function isGoogleDrivePublicKeyConfigured(): boolean {
  return getConfiguredDriveApiKey().length > 0;
}

/**
 * Loads public Google OAuth client configuration from the backend at runtime
 * so environment variables set in Canner work even if they were not present during `vite build`.
 */
export async function loadRuntimeGoogleConfig(): Promise<{
  googleOAuthClientId: string;
  googleDriveApiKey: string;
}> {
  if (runtimeConfigLoaded) {
    return {
      googleOAuthClientId: getConfiguredOAuthClientId(),
      googleDriveApiKey: getConfiguredDriveApiKey(),
    };
  }
  if (runtimeConfigPromise) return runtimeConfigPromise;

  runtimeConfigPromise = (async () => {
    try {
      if (typeof window !== 'undefined') {
        const res = await fetch('/api/auth/public-config', {
          method: 'GET',
          credentials: 'same-origin',
          cache: 'no-store',
        });
        if (res.ok) {
          const data = (await res.json()) as {
            googleOAuthClientId?: string | null;
            googleDriveApiKey?: string | null;
          };
          const cleanClientId = sanitizePublicKey(data.googleOAuthClientId);
          const cleanDriveKey = sanitizePublicKey(data.googleDriveApiKey);
          if (cleanClientId) {
            runtimeOAuthClientId = cleanClientId;
            runtimeConfigLoaded = true;
          }
          if (cleanDriveKey) {
            runtimeDriveApiKey = cleanDriveKey;
          }
        }
      }
    } catch {
      // Fall back silently to build-time Vite env vars
    } finally {
      runtimeConfigPromise = null;
    }
    return {
      googleOAuthClientId: getConfiguredOAuthClientId(),
      googleDriveApiKey: getConfiguredDriveApiKey(),
    };
  })();

  return runtimeConfigPromise;
}

function notifyAuthSubscribers(): void {
  if (cachedUser && cachedAccessToken && cachedDriveScopeGranted) {
    authSubscribers.forEach((sub) => sub.onSuccess?.(cachedUser!, cachedAccessToken!));
  } else {
    authSubscribers.forEach((sub) => sub.onFailure?.());
  }
}

export class GoogleDriveAuthError extends Error {
  constructor(message = 'Google Drive authorization expired or missing. Please sign in with Google again.') {
    super(message);
    this.name = 'GoogleDriveAuthError';
  }
}

export class GoogleDriveDomainError extends Error {
  public readonly hostname: string;
  public readonly settingsUrl: string;

  constructor(hostname: string, settingsUrl: string) {
    super(
      `Domain "${hostname}" is not yet authorized in your Google Cloud OAuth Client. Add it under Google Cloud Console → APIs & Services → Credentials → Authorized JavaScript origins, OR share your Google Drive folder as "Anyone with the link (Viewer)" to scan all subdirectories immediately.`
    );
    this.name = 'GoogleDriveDomainError';
    this.hostname = hostname;
    this.settingsUrl = settingsUrl;
  }
}

export function getGoogleOAuthSettingsUrl(): string {
  return 'https://console.cloud.google.com/apis/credentials';
}

export function getCurrentOriginHostname(): string {
  if (typeof window === 'undefined') return '';
  return window.location.hostname || '';
}

export interface GoogleDriveScannedFile {
  id: string;
  name: string;
  relativePath: string;
  mimeType: string;
  fileSizeBytes?: number;
  webViewLink?: string;
}

export interface GoogleDriveScanProgress {
  filesFound: number;
  foldersScanned: number;
  foldersQueued: number;
  maxDepthSeen: number;
  currentPath: string;
}

export function initGoogleDriveAuth(
  onAuthSuccess?: (user: GoogleDriveSessionUser, token: string) => void,
  onAuthFailure?: () => void
): () => void {
  const subscriber: AuthSubscriber = { onSuccess: onAuthSuccess, onFailure: onAuthFailure };
  authSubscribers.add(subscriber);

  // Immediately hydrate if user already signed in with Google + Drive during login
  if (cachedUser && cachedAccessToken && cachedDriveScopeGranted) {
    onAuthSuccess?.(cachedUser, cachedAccessToken);
  } else if (!isSigningIn) {
    onAuthFailure?.();
  }

  return () => {
    authSubscribers.delete(subscriber);
  };
}

let gisScriptPromise: Promise<void> | null = null;
function loadGoogleIdentityServicesScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('Browser environment required'));
  if ((window as any).google?.accounts?.oauth2) return Promise.resolve();
  if (gisScriptPromise) return gisScriptPromise;

  gisScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if (existing) {
      const check = window.setInterval(() => {
        if ((window as any).google?.accounts?.oauth2) {
          window.clearInterval(check);
          resolve();
        }
      }, 150);
      window.setTimeout(() => {
        window.clearInterval(check);
        if ((window as any).google?.accounts?.oauth2) resolve();
        else reject(new Error('Google Identity Services failed to initialize.'));
      }, 6000);
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisScriptPromise = null;
      reject(new Error('Failed to load Google Identity Services script.'));
    };
    document.head.appendChild(script);
  });

  return gisScriptPromise;
}

async function fetchGoogleUserInfo(accessToken: string): Promise<GoogleDriveSessionUser> {
  try {
    const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return {};
    const data = await res.json();
    return {
      email: typeof data?.email === 'string' ? data.email : null,
      displayName: typeof data?.name === 'string' ? data.name : null,
      photoURL: typeof data?.picture === 'string' ? data.picture : null,
    };
  } catch {
    return {};
  }
}

/**
 * Unified Google Sign-In / Sign-Up via Google Identity Services OAuth2 (client-side).
 * Optionally requests Google Drive read-only access in the same single popup so hosts
 * never have to sign in twice to scan their karaoke & music Drive folders.
 */
export async function signInWithGoogleAccount(options?: {
  connectDrive?: boolean;
  forceBrowserPopup?: boolean;
}): Promise<{
  user: GoogleDriveSessionUser;
  accessToken: string;
  driveConnected: boolean;
}> {
  const connectDrive = options?.connectDrive === true;
  const desktopBridge =
    typeof window !== 'undefined' ? window.__SHOWDRIVE_DESKTOP__ : undefined;

  // Inside Electron desktop, Google blocks embedded Chromium OAuth popups.
  // Hand off cleanly to the user's real system browser (Chrome/Edge/Safari) and return the token via loopback.
  const isEmbeddedElectron =
    typeof window !== 'undefined' &&
    (Boolean(desktopBridge?.isElectron) || /\belectron\b/i.test(window.navigator?.userAgent || ''));

  if (!options?.forceBrowserPopup && desktopBridge?.startDesktopGoogleAuth) {
    try {
      isSigningIn = true;
      const result = await desktopBridge.startDesktopGoogleAuth({ connectDrive });
      const user: GoogleDriveSessionUser = {
        displayName: result.user?.displayName || 'Google Account',
        email: result.user?.email || null,
        photoURL: result.user?.photoURL || null,
      };
      cachedUser = user;
      if (connectDrive && result.accessToken) {
        cachedAccessToken = result.accessToken;
        cachedDriveScopeGranted = true;
        notifyAuthSubscribers();
      }
      return {
        user,
        accessToken: result.accessToken,
        driveConnected: Boolean(result.driveConnected),
      };
    } finally {
      isSigningIn = false;
    }
  }

  if (!options?.forceBrowserPopup && isEmbeddedElectron) {
    throw new Error(
      'Google blocks signing in directly inside older Desktop app windows. Reinstall the latest ShowDrive Desktop build (which opens Google Sign-In in Chrome/Edge automatically), or sign in with Email & Password.'
    );
  }

  if (!getConfiguredOAuthClientId()) {
    await loadRuntimeGoogleConfig();
  }
  const clientId = getConfiguredOAuthClientId();
  if (!clientId) {
    throw new Error(
      'Google Sign-In is not configured on this server. Set VITE_GOOGLE_OAUTH_CLIENT_ID (or GOOGLE_OAUTH_CLIENT_ID) in server environment variables, or sign in with Email & Password.'
    );
  }

  try {
    isSigningIn = true;
    await loadGoogleIdentityServicesScript();
    const oauth2 = (window as any).google?.accounts?.oauth2;
    if (!oauth2?.initTokenClient) {
      throw new Error('Google Identity Services OAuth2 client unavailable.');
    }

    const scopes = ['openid', 'email', 'profile'];
    if (connectDrive) {
      scopes.push(...GOOGLE_DRIVE_SCOPES);
    }

    const token = await new Promise<string>((resolve, reject) => {
      const tokenClient = oauth2.initTokenClient({
        client_id: clientId,
        scope: scopes.join(' '),
        callback: (response: { access_token?: string; error?: string; error_description?: string }) => {
          if (response?.error) {
            reject(new Error(response.error_description || response.error));
            return;
          }
          if (!response?.access_token) {
            reject(new Error('No Google access token returned.'));
            return;
          }
          resolve(response.access_token);
        },
        error_callback: (err: { type?: string; message?: string }) => {
          reject(new Error(err?.message || err?.type || 'Google sign-in popup could not complete.'));
        },
      });
      tokenClient.requestAccessToken({ prompt: 'select_account' });
    });

    const info = await fetchGoogleUserInfo(token);
    const user: GoogleDriveSessionUser = {
      displayName: info.displayName || 'Google Account',
      email: info.email || null,
      photoURL: info.photoURL || null,
    };

    cachedUser = user;
    if (connectDrive) {
      cachedAccessToken = token;
      cachedDriveScopeGranted = true;
      notifyAuthSubscribers();
    }
    return { user, accessToken: token, driveConnected: connectDrive };
  } catch (err: any) {
    const gisMsg = String(err?.message || '').toLowerCase();
    if (gisMsg.includes('popup_failed_to_open')) {
      throw new Error('Your browser blocked the Google sign-in popup. Please allow popups for this site and try again.');
    }
    if (gisMsg.includes('popup_closed') || gisMsg.includes('access_denied')) {
      throw new Error('Google sign-in was cancelled or denied.');
    }
    if (gisMsg.includes('origin_mismatch') || gisMsg.includes('redirect_uri_mismatch')) {
      const origin = typeof window !== 'undefined' ? window.location.origin : getCurrentOriginHostname();
      throw new GoogleDriveDomainError(origin, getGoogleOAuthSettingsUrl());
    }
    throw err;
  } finally {
    isSigningIn = false;
  }
}

export async function signInWithGoogleDrive(): Promise<{
  user: GoogleDriveSessionUser;
  accessToken: string;
}> {
  const res = await signInWithGoogleAccount({ connectDrive: true });
  return { user: res.user, accessToken: res.accessToken };
}

export function getGoogleDriveAccessToken(): string | null {
  return cachedDriveScopeGranted ? cachedAccessToken : null;
}

export function getGoogleDriveUser(): GoogleDriveSessionUser | null {
  return cachedDriveScopeGranted ? cachedUser : null;
}

export async function signOutGoogleDrive(): Promise<void> {
  const tokenToRevoke = cachedAccessToken;
  cachedAccessToken = null;
  cachedDriveScopeGranted = false;
  cachedUser = null;
  notifyAuthSubscribers();
  if (tokenToRevoke && typeof window !== 'undefined' && (window as any).google?.accounts?.oauth2?.revoke) {
    try {
      (window as any).google.accounts.oauth2.revoke(tokenToRevoke, () => {});
    } catch {
      // ignore revoke errors
    }
  }
}

/**
 * Extracts a Google Drive folder ID from any standard share URL or raw folder ID.
 */
export function extractGoogleDriveFolderId(input: string): string | null {
  const trimmed = (input || '').trim();
  if (!trimmed) return null;

  // Match /folders/<ID> (handles /drive/folders/, /drive/u/0/folders/, query params like ?usp=drive_link)
  const folderPathMatch = trimmed.match(/\/folders\/([a-zA-Z0-9_-]{10,})/);
  if (folderPathMatch?.[1]) return folderPathMatch[1];

  // Match ?id=<ID> or &id=<ID> (handles /open?id=... and /folderview?id=...)
  const queryIdMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  if (queryIdMatch?.[1]) return queryIdMatch[1];

  // Accept raw Drive folder ID directly if pasted without URL wrapper
  if (/^[a-zA-Z0-9_-]{15,64}$/.test(trimmed) && !trimmed.includes('/') && !trimmed.includes(' ')) {
    return trimmed;
  }

  return null;
}

function isSupportedDriveMediaName(name: string, mimeType?: string): boolean {
  const lower = (name || '').toLowerCase();
  for (let i = 0; i < SUPPORTED_MEDIA_EXTS.length; i++) {
    if (lower.endsWith(SUPPORTED_MEDIA_EXTS[i])) return true;
  }
  const mt = (mimeType || '').toLowerCase();
  if (
    mt.startsWith('audio/') ||
    mt.startsWith('video/') ||
    mt === 'application/zip' ||
    mt === 'application/x-zip-compressed'
  ) {
    return true;
  }
  return false;
}

interface DriveApiFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  webViewLink?: string;
  shortcutDetails?: {
    targetId?: string;
    targetMimeType?: string;
  };
}

async function driveApiFetchJson<T>(
  url: string,
  accessToken: string | null,
  maxRetries = 4
): Promise<T> {
  let requestUrl = url;
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  } else {
    const apiKey = getConfiguredDriveApiKey();
    if (!apiKey) {
      throw new GoogleDriveAuthError('Sign in with Google to scan this Drive folder.');
    }
    const sep = requestUrl.includes('?') ? '&' : '?';
    requestUrl = `${requestUrl}${sep}key=${encodeURIComponent(apiKey)}`;
  }

  let attempt = 0;
  while (true) {
    const res = await fetch(requestUrl, { headers });

    if (res.status === 401) {
      if (accessToken) {
        cachedAccessToken = null;
      }
      throw new GoogleDriveAuthError();
    }

    if ((res.status === 429 || res.status === 500 || res.status === 503) && attempt < maxRetries) {
      attempt += 1;
      const delayMs = Math.min(4000, 350 * Math.pow(2, attempt - 1) + Math.floor(Math.random() * 200));
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      continue;
    }

    if (!res.ok) {
      let errDetail = `Google Drive API error (${res.status})`;
      try {
        const body = await res.json();
        if (body?.error?.message) errDetail = body.error.message;
      } catch {
        // ignore non-JSON error bodies
      }
      if (!accessToken && (res.status === 403 || res.status === 404)) {
        throw new GoogleDriveAuthError(errDetail);
      }
      throw new Error(errDetail);
    }

    return (await res.json()) as T;
  }
}

async function listAllChildrenInFolder(
  folderId: string,
  accessToken: string | null,
  shouldCancel?: () => boolean
): Promise<DriveApiFile[]> {
  const children: DriveApiFile[] = [];
  let pageToken: string | undefined;

  const safeId = folderId.replace(/'/g, "\\'");
  const q = `'${safeId}' in parents and trashed = false`;
  const fields = 'nextPageToken,files(id,name,mimeType,size,webViewLink,shortcutDetails(targetId,targetMimeType))';

  do {
    if (shouldCancel?.()) break;
    const params = new URLSearchParams({
      q,
      fields,
      pageSize: '1000',
      supportsAllDrives: 'true',
      includeItemsFromAllDrives: 'true',
      corpora: 'allDrives',
    });
    if (pageToken) params.set('pageToken', pageToken);

    const data = await driveApiFetchJson<{
      files?: DriveApiFile[];
      nextPageToken?: string;
    }>(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, accessToken);

    if (Array.isArray(data.files) && data.files.length > 0) {
      for (let i = 0; i < data.files.length; i++) {
        children.push(data.files[i]);
      }
    }
    pageToken = data.nextPageToken;
  } while (pageToken);

  return children;
}

/**
 * Recursively traverses a Google Drive folder across ALL nested subdirectories (unlimited branch depth),
 * resolving folder shortcuts and paginating every folder completely.
 * Works with either an OAuth access token (private/shared/Shared Drives) OR null (public/link-shared folders).
 */
export async function scanGoogleDriveFolderRecursively(
  folderUrlOrId: string,
  accessToken: string | null,
  options?: {
    onProgress?: (progress: GoogleDriveScanProgress) => void;
    shouldCancel?: () => boolean;
    concurrency?: number;
  }
): Promise<{
  rootFolderId: string;
  rootFolderName: string;
  files: GoogleDriveScannedFile[];
  foldersScanned: number;
  maxDepthSeen: number;
}> {
  const extractedId = extractGoogleDriveFolderId(folderUrlOrId);
  if (!extractedId) {
    throw new Error('Could not find a valid Google Drive folder ID in that link.');
  }

  let rootFolderId = extractedId;
  let rootFolderName = 'Google Drive Folder';
  try {
    const metaParams = new URLSearchParams({
      fields: 'id,name,mimeType,shortcutDetails(targetId,targetMimeType)',
      supportsAllDrives: 'true',
    });
    const meta = await driveApiFetchJson<DriveApiFile>(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(extractedId)}?${metaParams.toString()}`,
      accessToken
    );
    if (meta?.name) rootFolderName = meta.name;
    if (meta?.mimeType === SHORTCUT_MIME_TYPE && meta.shortcutDetails?.targetId) {
      rootFolderId = meta.shortcutDetails.targetId;
    }
  } catch (err) {
    if (err instanceof GoogleDriveAuthError) throw err;
    throw new Error(
      `Cannot access Google Drive folder (${(err as Error).message}). Make sure your Google account has view access to this folder.`
    );
  }

  const visitedFolderIds = new Set<string>([rootFolderId]);
  const visitedFileIds = new Set<string>();
  const queue: Array<{ folderId: string; path: string; depth: number }> = [
    { folderId: rootFolderId, path: '', depth: 0 },
  ];

  const foundFiles: GoogleDriveScannedFile[] = [];
  let foldersScanned = 0;
  let maxDepthSeen = 0;
  let activeWorkers = 0;
  let fatalError: Error | null = null;
  let lastProgressAt = 0;

  const reportProgress = (currentPath: string, force = false) => {
    const now = Date.now();
    if (!force && now - lastProgressAt < 180) return;
    lastProgressAt = now;
    options?.onProgress?.({
      filesFound: foundFiles.length,
      foldersScanned,
      foldersQueued: queue.length,
      maxDepthSeen,
      currentPath: currentPath || rootFolderName,
    });
  };

  reportProgress(rootFolderName, true);

  const concurrency = Math.max(1, Math.min(6, options?.concurrency ?? 4));

  await new Promise<void>((resolve, reject) => {
    const scheduleNext = () => {
      if (fatalError) {
        if (activeWorkers === 0) reject(fatalError);
        return;
      }

      if (options?.shouldCancel?.()) {
        if (activeWorkers === 0) resolve();
        return;
      }

      while (activeWorkers < concurrency && queue.length > 0 && !options?.shouldCancel?.() && !fatalError) {
        const nextFolder = queue.shift()!;
        activeWorkers += 1;

        listAllChildrenInFolder(nextFolder.folderId, accessToken, options?.shouldCancel)
          .then((children) => {
            foldersScanned += 1;
            if (nextFolder.depth > maxDepthSeen) {
              maxDepthSeen = nextFolder.depth;
            }

            for (let i = 0; i < children.length; i++) {
              const item = children[i];
              const itemPath = nextFolder.path ? `${nextFolder.path}/${item.name}` : item.name;

              if (item.mimeType === FOLDER_MIME_TYPE) {
                if (!visitedFolderIds.has(item.id)) {
                  visitedFolderIds.add(item.id);
                  queue.push({
                    folderId: item.id,
                    path: itemPath,
                    depth: nextFolder.depth + 1,
                  });
                }
                continue;
              }

              if (item.mimeType === SHORTCUT_MIME_TYPE && item.shortcutDetails?.targetId) {
                const targetId = item.shortcutDetails.targetId;
                const targetMime = item.shortcutDetails.targetMimeType || '';
                if (targetMime === FOLDER_MIME_TYPE) {
                  if (!visitedFolderIds.has(targetId)) {
                    visitedFolderIds.add(targetId);
                    queue.push({
                      folderId: targetId,
                      path: itemPath,
                      depth: nextFolder.depth + 1,
                    });
                  }
                } else if (isSupportedDriveMediaName(item.name, targetMime) && !visitedFileIds.has(targetId)) {
                  visitedFileIds.add(targetId);
                  foundFiles.push({
                    id: targetId,
                    name: item.name,
                    relativePath: itemPath,
                    mimeType: targetMime,
                    fileSizeBytes: item.size ? Number(item.size) || undefined : undefined,
                    webViewLink: item.webViewLink || `https://drive.google.com/file/d/${targetId}/view`,
                  });
                }
                continue;
              }

              if (isSupportedDriveMediaName(item.name, item.mimeType) && !visitedFileIds.has(item.id)) {
                visitedFileIds.add(item.id);
                foundFiles.push({
                  id: item.id,
                  name: item.name,
                  relativePath: itemPath,
                  mimeType: item.mimeType,
                  fileSizeBytes: item.size ? Number(item.size) || undefined : undefined,
                  webViewLink: item.webViewLink || `https://drive.google.com/file/d/${item.id}/view`,
                });
              }
            }

            reportProgress(nextFolder.path || rootFolderName);
          })
          .catch((err: unknown) => {
            if (err instanceof GoogleDriveAuthError) {
              fatalError = err;
            } else {
              console.warn('[GoogleDriveScanner] Skipping unreadable subfolder:', nextFolder.path, err);
            }
          })
          .finally(() => {
            activeWorkers -= 1;
            if (fatalError) {
              if (activeWorkers === 0) reject(fatalError);
              return;
            }
            if (options?.shouldCancel?.()) {
              if (activeWorkers === 0) resolve();
              return;
            }
            if (queue.length === 0 && activeWorkers === 0) {
              reportProgress(rootFolderName, true);
              resolve();
            } else {
              scheduleNext();
            }
          });
      }

      if (queue.length === 0 && activeWorkers === 0) {
        resolve();
      }
    };

    scheduleNext();
  });

  return {
    rootFolderId,
    rootFolderName,
    files: foundFiles,
    foldersScanned,
    maxDepthSeen,
  };
}
