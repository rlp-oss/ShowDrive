import { useCallback, useEffect, useState } from 'react';

export type LocalBridgeConnectionState = 'web_mode' | 'checking' | 'connected';

export interface LocalBridgeSnapshot {
  state: LocalBridgeConnectionState;
  endpoint: string;
  bridgeVersion: string | null;
  checkedAt: number | null;
  dismissed: boolean;
}

const DISMISS_STORAGE_KEY = 'showdrive_local_bridge_notice_dismissed_v1';
const BRIDGE_HEALTH_ENDPOINT = 'http://127.0.0.1:47290/health';
const BRIDGE_STATE_EVENT = 'showdrive:local-bridge-state';
const OPEN_GUIDE_EVENT = 'showdrive:open-local-bridge-guide';

declare global {
  interface Window {
    __SHOWDRIVE_LOCAL_BRIDGE__?: {
      connected?: boolean;
      version?: string;
      endpoint?: string;
    };
  }
}

let sharedSnapshot: LocalBridgeSnapshot = {
  state: 'web_mode',
  endpoint: BRIDGE_HEALTH_ENDPOINT,
  bridgeVersion: null,
  checkedAt: null,
  dismissed: readDismissedFlag(),
};

let probeInFlight: Promise<LocalBridgeSnapshot> | null = null;

function readDismissedFlag(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(DISMISS_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function notifySubscribers(): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(BRIDGE_STATE_EVENT, { detail: sharedSnapshot }));
  } catch {
    // ignore dispatch errors
  }
}

export function getLocalBridgeSnapshot(): LocalBridgeSnapshot {
  return sharedSnapshot;
}

export function setLocalBridgeNoticeDismissed(dismissed: boolean): void {
  if (typeof window !== 'undefined') {
    try {
      if (dismissed) {
        window.localStorage.setItem(DISMISS_STORAGE_KEY, '1');
      } else {
        window.localStorage.removeItem(DISMISS_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }
  sharedSnapshot = {
    ...sharedSnapshot,
    dismissed,
  };
  notifySubscribers();
}

export function openLocalBridgeSetupGuide(initialSection?: 'download' | 'setup'): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(
      new CustomEvent(OPEN_GUIDE_EVENT, { detail: { section: initialSection || 'download' } })
    );
  } catch {
    // ignore
  }
}

export function subscribeToOpenLocalBridgeGuide(
  handler: (section: 'download' | 'setup') => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<{ section?: 'download' | 'setup' }>).detail;
    handler(detail?.section === 'setup' ? 'setup' : 'download');
  };
  window.addEventListener(OPEN_GUIDE_EVENT, listener);
  return () => window.removeEventListener(OPEN_GUIDE_EVENT, listener);
}

/**
 * Checks whether the ShowDrive Local Bridge desktop daemon is reachable.
 * Never throws or logs unhandled network failures.
 */
export async function probeLocalBridge(manualCheck = false): Promise<LocalBridgeSnapshot> {
  if (typeof window === 'undefined') return sharedSnapshot;

  // 1. Native desktop wrapper / injected bridge global
  if (window.__SHOWDRIVE_LOCAL_BRIDGE__?.connected) {
    sharedSnapshot = {
      ...sharedSnapshot,
      state: 'connected',
      bridgeVersion: window.__SHOWDRIVE_LOCAL_BRIDGE__.version || 'Desktop Native',
      endpoint: window.__SHOWDRIVE_LOCAL_BRIDGE__.endpoint || BRIDGE_HEALTH_ENDPOINT,
      checkedAt: Date.now(),
    };
    notifySubscribers();
    return sharedSnapshot;
  }

  // Avoid noisy background cross-origin probes from HTTPS web origins unless user clicks "Check Connection"
  // or the app is already running on localhost/127.0.0.1.
  const host = window.location.hostname;
  const isLoopbackOrigin = host === 'localhost' || host === '127.0.0.1' || host === '::1';

  if (!manualCheck && !isLoopbackOrigin) {
    sharedSnapshot = {
      ...sharedSnapshot,
      state: 'web_mode',
      checkedAt: Date.now(),
    };
    notifySubscribers();
    return sharedSnapshot;
  }

  if (probeInFlight) return probeInFlight;

  sharedSnapshot = {
    ...sharedSnapshot,
    state: 'checking',
  };
  notifySubscribers();

  probeInFlight = (async () => {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 1400);
    try {
      const res = await fetch(BRIDGE_HEALTH_ENDPOINT, {
        method: 'GET',
        mode: 'cors',
        cache: 'no-store',
        signal: controller.signal,
      });
      if (res.ok) {
        let version = '1.0';
        try {
          const data = (await res.json()) as { version?: string };
          if (data?.version) version = String(data.version);
        } catch {
          // plain-text OK health check is still valid
        }
        sharedSnapshot = {
          ...sharedSnapshot,
          state: 'connected',
          bridgeVersion: version,
          checkedAt: Date.now(),
        };
      } else {
        sharedSnapshot = {
          ...sharedSnapshot,
          state: 'web_mode',
          bridgeVersion: null,
          checkedAt: Date.now(),
        };
      }
    } catch {
      sharedSnapshot = {
        ...sharedSnapshot,
        state: 'web_mode',
        bridgeVersion: null,
        checkedAt: Date.now(),
      };
    } finally {
      window.clearTimeout(timeoutId);
      probeInFlight = null;
      notifySubscribers();
    }
    return sharedSnapshot;
  })();

  return probeInFlight;
}

export function useLocalBridgeStatus() {
  const [snapshot, setSnapshot] = useState<LocalBridgeSnapshot>(() => ({
    ...sharedSnapshot,
    dismissed: readDismissedFlag(),
  }));

  useEffect(() => {
    const handleState = (event: Event) => {
      const detail = (event as CustomEvent<LocalBridgeSnapshot>).detail;
      if (detail) setSnapshot(detail);
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key === DISMISS_STORAGE_KEY) {
        sharedSnapshot = {
          ...sharedSnapshot,
          dismissed: event.newValue === '1',
        };
        setSnapshot(sharedSnapshot);
      }
    };

    window.addEventListener(BRIDGE_STATE_EVENT, handleState);
    window.addEventListener('storage', handleStorage);

    // Run initial passive check once
    if (sharedSnapshot.checkedAt === null) {
      void probeLocalBridge(false);
    }

    return () => {
      window.removeEventListener(BRIDGE_STATE_EVENT, handleState);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const recheck = useCallback(() => {
    return probeLocalBridge(true);
  }, []);

  const dismissNotice = useCallback(() => {
    setLocalBridgeNoticeDismissed(true);
  }, []);

  const restoreNotice = useCallback(() => {
    setLocalBridgeNoticeDismissed(false);
  }, []);

  return {
    ...snapshot,
    isConnected: snapshot.state === 'connected',
    isChecking: snapshot.state === 'checking',
    recheck,
    dismissNotice,
    restoreNotice,
    openSetupGuide: openLocalBridgeSetupGuide,
  };
}
