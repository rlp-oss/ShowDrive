import type {
  HostSubscriptionStatus,
  RoomState,
  SingerProfile,
  User,
  UserRole,
  Venue,
} from '../types';
import { socketClient } from './socket';

export interface StoredUserProfile {
  uid: string;
  displayName: string;
  email: string;
  role: 'host' | 'player' | 'guest';
  avatar?: string;
  createdAt: string;
  updatedAt: string;
  caslMarketingOptIn?: boolean;
}

export interface StorageHealthStatus {
  ok: boolean;
  database: {
    mode: 'postgres' | 'local-memory';
    connected: boolean;
  };
  timestamp: number;
}

export interface AuthSessionResponse {
  user: User;
  isMasterAdmin?: boolean;
  subscription?: HostSubscriptionStatus;
}

function getAuthToken(explicitToken?: string): string | null {
  if (explicitToken && explicitToken !== 'demo_guest_token') {
    return explicitToken;
  }
  if (typeof window === 'undefined') return null;
  const saved = window.localStorage.getItem('pulsebeat_token');
  if (!saved || saved === 'demo_guest_token') return null;
  return saved;
}

function buildAuthHeaders(explicitToken?: string): Record<string, string> {
  const token = getAuthToken(explicitToken);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function requestJson<T>(
  url: string,
  options?: RequestInit & { token?: string }
): Promise<{ ok: boolean; status: number; data: T | null }> {
  const { token, headers, ...rest } = options || {};
  try {
    const res = await fetch(url, {
      credentials: 'same-origin',
      ...rest,
      headers: {
        'X-Requested-With': 'XMLHttpRequest',
        ...(rest.body ? { 'Content-Type': 'application/json' } : {}),
        ...buildAuthHeaders(token),
        ...(headers as Record<string, string> | undefined),
      },
    });
    const text = await res.text();
    const parsed = text ? (JSON.parse(text) as T) : null;
    return { ok: res.ok, status: res.status, data: parsed };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

let healthChecked = false;

/**
 * Verifies connectivity to the ShowDrive backend storage engine (Canner PostgreSQL / local disk fallback).
 */
export async function checkStorageHealth(force = false): Promise<StorageHealthStatus | null> {
  if (healthChecked && !force) return null;
  healthChecked = true;
  const res = await requestJson<StorageHealthStatus>('/api/storage/health');
  if (!res.ok || !res.data) {
    console.warn('[ShowDrive Storage] Backend storage health check unreachable.');
    return null;
  }
  return res.data;
}

/**
 * Validates the active bearer JWT or HttpOnly session cookie against `/api/auth/me`
 * and returns the hydrated user session.
 */
export async function getCurrentUserSession(token?: string): Promise<AuthSessionResponse | null> {
  const activeToken = getAuthToken(token) ?? undefined;
  const res = await requestJson<AuthSessionResponse>('/api/auth/me', {
    method: 'GET',
    token: activeToken,
  });
  if (!res.ok || !res.data?.user) return null;
  return res.data;
}

/**
 * Clears the server-managed HttpOnly session cookie via `POST /api/auth/logout`.
 */
export async function logoutSession(): Promise<boolean> {
  const res = await requestJson<{ ok?: boolean }>('/api/auth/logout', {
    method: 'POST',
    body: '{}',
  });
  return Boolean(res.ok);
}

/**
 * Loads the authenticated user's persisted profile from `/api/users/me`.
 */
export async function loadUserProfile(token?: string): Promise<StoredUserProfile | null> {
  const activeToken = getAuthToken(token) ?? undefined;
  const res = await requestJson<{ profile?: StoredUserProfile }>('/api/users/me', {
    method: 'GET',
    token: activeToken,
  });
  return res.ok && res.data?.profile ? res.data.profile : null;
}

/**
 * Updates the authenticated user's persisted profile via `PUT /api/users/me`.
 */
export async function saveUserProfile(
  profile: {
    displayName?: string;
    role?: UserRole;
    avatar?: string | null;
    caslMarketingOptIn?: boolean;
  },
  token?: string
): Promise<StoredUserProfile | null> {
  const activeToken = getAuthToken(token) ?? undefined;
  const res = await requestJson<{ profile?: StoredUserProfile }>('/api/users/me', {
    method: 'PUT',
    token: activeToken,
    body: JSON.stringify(profile),
  });
  return res.ok && res.data?.profile ? res.data.profile : null;
}

/**
 * Permanently deletes the authenticated user's persisted profile via `DELETE /api/users/me`.
 */
export async function deleteUserProfile(token?: string): Promise<boolean> {
  const activeToken = getAuthToken(token) ?? undefined;
  const res = await requestJson<{ deleted?: boolean }>('/api/users/me', {
    method: 'DELETE',
    token: activeToken,
  });
  return Boolean(res.ok && res.data?.deleted);
}

/**
 * Reads all persisted singer profiles from `/api/storage/singers`.
 */
export async function getSingerProfiles(): Promise<Record<string, SingerProfile>> {
  const res = await requestJson<{ singerProfiles?: Record<string, SingerProfile> }>(
    '/api/storage/singers',
    { method: 'GET' }
  );
  return res.ok && res.data?.singerProfiles ? res.data.singerProfiles : {};
}

/**
 * Creates or updates a singer profile via `PUT /api/storage/singers/:singerId`.
 */
export async function saveSingerProfile(
  singerId: string,
  profile: Partial<SingerProfile>,
  token?: string
): Promise<SingerProfile | null> {
  const res = await requestJson<{ profile?: SingerProfile }>(
    `/api/storage/singers/${encodeURIComponent(singerId)}`,
    {
      method: 'PUT',
      token,
      body: JSON.stringify(profile),
    }
  );
  return res.ok && res.data?.profile ? res.data.profile : null;
}

/**
 * Deletes a singer profile via `DELETE /api/storage/singers/:singerId`.
 */
export async function deleteSingerProfile(singerId: string, token?: string): Promise<boolean> {
  const res = await requestJson<{ deleted?: boolean }>(
    `/api/storage/singers/${encodeURIComponent(singerId)}`,
    {
      method: 'DELETE',
      token,
    }
  );
  return Boolean(res.ok && res.data?.deleted);
}

/**
 * Fetches all persisted venues from `/api/venues`.
 */
export async function getVenues(): Promise<Venue[]> {
  const res = await requestJson<{ venues?: Venue[] }>('/api/venues', { method: 'GET' });
  return res.ok && Array.isArray(res.data?.venues) ? res.data.venues : [];
}

/**
 * Creates a venue via `POST /api/venues`.
 */
export async function createVenue(
  payload: Partial<Venue>,
  token?: string
): Promise<Venue | null> {
  const res = await requestJson<{ venue?: Venue }>('/api/venues', {
    method: 'POST',
    token,
    body: JSON.stringify(payload),
  });
  return res.ok && res.data?.venue ? res.data.venue : null;
}

/**
 * Updates a venue via `PUT /api/venues/:id`.
 */
export async function updateVenue(
  venueId: string,
  payload: Partial<Venue>,
  token?: string
): Promise<Venue | null> {
  const res = await requestJson<{ venue?: Venue }>(
    `/api/venues/${encodeURIComponent(venueId)}`,
    {
      method: 'PUT',
      token,
      body: JSON.stringify(payload),
    }
  );
  return res.ok && res.data?.venue ? res.data.venue : null;
}

/**
 * Deletes a venue via `DELETE /api/venues/:id`.
 */
export async function deleteVenue(venueId: string, token?: string): Promise<boolean> {
  const res = await requestJson<{ success?: boolean }>(
    `/api/venues/${encodeURIComponent(venueId)}`,
    {
      method: 'DELETE',
      token,
    }
  );
  return Boolean(res.ok);
}

/**
 * Fetches a fresh full room state snapshot via `GET /api/storage/room-state`.
 */
export async function getRoomStateSnapshot(): Promise<RoomState | null> {
  const res = await requestJson<{ roomState?: RoomState }>('/api/storage/room-state', {
    method: 'GET',
  });
  return res.ok && res.data?.roomState ? res.data.roomState : null;
}

/**
 * Subscribes to live room updates over WebSockets with an automatic REST polling fallback
 * whenever the WebSocket connection is offline.
 */
export function subscribeToRoomUpdates(
  onUpdate: (state: RoomState) => void,
  pollIntervalMs = 8000
): () => void {
  const unsubscribeWs = socketClient.onState((state) => {
    onUpdate(state);
  });

  const pollTimer =
    typeof window !== 'undefined'
      ? window.setInterval(async () => {
          if (socketClient.isConnected) return;
          const snapshot = await getRoomStateSnapshot();
          if (snapshot) onUpdate(snapshot);
        }, pollIntervalMs)
      : null;

  return () => {
    unsubscribeWs();
    if (pollTimer !== null) {
      window.clearInterval(pollTimer);
    }
  };
}
