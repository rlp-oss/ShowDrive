import { useCallback, useEffect, useState } from 'react';

export type LocalBridgeConnectionState = 'web_mode' | 'checking' | 'launching' | 'connected';

export interface LocalBridgeSnapshot {
  state: LocalBridgeConnectionState;
  endpoint: string;
  bridgeVersion: string | null;
  checkedAt: number | null;
  dismissed: boolean;
  installedBefore: boolean;
  launchTimedOut: boolean;
}

const DISMISS_STORAGE_KEY = 'showdrive_local_bridge_notice_dismissed_v1';
const INSTALLED_STORAGE_KEY = 'showdrive_local_bridge_installed_v2';
const BRIDGE_HEALTH_ENDPOINT = 'http://127.0.0.1:47290/health';
const BRIDGE_PROTOCOL_URL = 'showdrive-bridge://start';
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

function readStorageFlag(key: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function writeStorageFlag(key: string, value: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (value) {
      window.localStorage.setItem(key, '1');
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {
    // ignore storage errors
  }
}

let sharedSnapshot: LocalBridgeSnapshot = {
  state: 'web_mode',
  endpoint: BRIDGE_HEALTH_ENDPOINT,
  bridgeVersion: null,
  checkedAt: null,
  dismissed: readStorageFlag(DISMISS_STORAGE_KEY),
  installedBefore: readStorageFlag(INSTALLED_STORAGE_KEY),
  launchTimedOut: false,
};

let probeInFlight: Promise<LocalBridgeSnapshot> | null = null;
let activePollTimer: number | null = null;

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

export function markLocalBridgeInstalled(installed = true): void {
  writeStorageFlag(INSTALLED_STORAGE_KEY, installed);
  sharedSnapshot = {
    ...sharedSnapshot,
    installedBefore: installed,
  };
  notifySubscribers();
}

export function setLocalBridgeNoticeDismissed(dismissed: boolean): void {
  writeStorageFlag(DISMISS_STORAGE_KEY, dismissed);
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

export function stopBridgeAutoPolling(): void {
  if (activePollTimer !== null && typeof window !== 'undefined') {
    window.clearInterval(activePollTimer);
    activePollTimer = null;
  }
}

async function pingBridgeOnce(timeoutMs = 1200): Promise<{ connected: boolean; version: string | null }> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(BRIDGE_HEALTH_ENDPOINT, {
      method: 'GET',
      mode: 'cors',
      cache: 'no-store',
      signal: controller.signal,
    });
    if (res.ok) {
      let version = '2.0';
      try {
        const data = (await res.json()) as { version?: string };
        if (data?.version) version = String(data.version);
      } catch {
        // plain-text OK health check is still valid
      }
      return { connected: true, version };
    }
    return { connected: false, version: null };
  } catch {
    return { connected: false, version: null };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

/**
 * Checks whether the ShowDrive Local Bridge background service is reachable.
 * Never throws or logs unhandled network failures.
 */
export async function probeLocalBridge(manualCheck = false): Promise<LocalBridgeSnapshot> {
  if (typeof window === 'undefined') return sharedSnapshot;

  // 1. Native desktop wrapper / injected bridge global
  if (window.__SHOWDRIVE_LOCAL_BRIDGE__?.connected) {
    writeStorageFlag(INSTALLED_STORAGE_KEY, true);
    sharedSnapshot = {
      ...sharedSnapshot,
      state: 'connected',
      bridgeVersion: window.__SHOWDRIVE_LOCAL_BRIDGE__.version || 'Desktop Native',
      endpoint: window.__SHOWDRIVE_LOCAL_BRIDGE__.endpoint || BRIDGE_HEALTH_ENDPOINT,
      installedBefore: true,
      launchTimedOut: false,
      checkedAt: Date.now(),
    };
    notifySubscribers();
    return sharedSnapshot;
  }

  // Only auto-probe passively for host views when running locally OR if previously installed/connected
  const host = window.location.hostname;
  const isLoopbackOrigin = host === 'localhost' || host === '127.0.0.1' || host === '::1';
  const viewParam = new URLSearchParams(window.location.search).get('view');
  const isGuestOrStageView = viewParam === 'guest' || viewParam === 'stage';
  const previouslyInstalled = readStorageFlag(INSTALLED_STORAGE_KEY);

  if (!manualCheck && (isGuestOrStageView || (!isLoopbackOrigin && !previouslyInstalled))) {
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
    state: sharedSnapshot.state === 'launching' ? 'launching' : 'checking',
    launchTimedOut: false,
  };
  notifySubscribers();

  probeInFlight = (async () => {
    const result = await pingBridgeOnce(1400);
    if (result.connected) {
      stopBridgeAutoPolling();
      writeStorageFlag(INSTALLED_STORAGE_KEY, true);
      sharedSnapshot = {
        ...sharedSnapshot,
        state: 'connected',
        bridgeVersion: result.version,
        installedBefore: true,
        launchTimedOut: false,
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
    probeInFlight = null;
    notifySubscribers();
    return sharedSnapshot;
  })();

  return probeInFlight;
}

/**
 * Fires the registered `showdrive-bridge://start` protocol to wake the silent background
 * bridge without navigating away from ShowDrive, then auto-polls until connected.
 */
export async function launchLocalBridgeSilent(): Promise<LocalBridgeSnapshot> {
  if (typeof window === 'undefined') return sharedSnapshot;

  // Step 1: Quick check — maybe it's already running silently in the background!
  const quick = await pingBridgeOnce(900);
  if (quick.connected) {
    stopBridgeAutoPolling();
    writeStorageFlag(INSTALLED_STORAGE_KEY, true);
    sharedSnapshot = {
      ...sharedSnapshot,
      state: 'connected',
      bridgeVersion: quick.version,
      installedBefore: true,
      launchTimedOut: false,
      checkedAt: Date.now(),
    };
    notifySubscribers();
    return sharedSnapshot;
  }

  // Step 2: Invoke the registered OS protocol handler cleanly without replacing the SPA page
  sharedSnapshot = {
    ...sharedSnapshot,
    state: 'launching',
    launchTimedOut: false,
  };
  notifySubscribers();

  try {
    const link = document.createElement('a');
    link.href = BRIDGE_PROTOCOL_URL;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    window.setTimeout(() => {
      try {
        document.body.removeChild(link);
      } catch {
        // ignore
      }
    }, 150);
  } catch {
    // ignore protocol invocation errors
  }

  // Step 3: Poll quietly every 700ms for up to 7 seconds so the UI turns green automatically
  const deadline = Date.now() + 7000;
  while (Date.now() < deadline) {
    await new Promise((r) => window.setTimeout(r, 700));
    const check = await pingBridgeOnce(900);
    if (check.connected) {
      stopBridgeAutoPolling();
      writeStorageFlag(INSTALLED_STORAGE_KEY, true);
      sharedSnapshot = {
        ...sharedSnapshot,
        state: 'connected',
        bridgeVersion: check.version,
        installedBefore: true,
        launchTimedOut: false,
        checkedAt: Date.now(),
      };
      notifySubscribers();
      return sharedSnapshot;
    }
  }

  sharedSnapshot = {
    ...sharedSnapshot,
    state: 'web_mode',
    bridgeVersion: null,
    launchTimedOut: true,
    checkedAt: Date.now(),
  };
  notifySubscribers();
  return sharedSnapshot;
}

/**
 * Starts quiet background polling after a user downloads the one-time setup file so the
 * moment they double-click it, ShowDrive automatically turns green with zero extra clicks.
 */
export function startWaitingForBridgeInstall(maxDurationMs = 90000): void {
  if (typeof window === 'undefined') return;
  stopBridgeAutoPolling();
  const expiresAt = Date.now() + maxDurationMs;

  activePollTimer = window.setInterval(async () => {
    if (Date.now() > expiresAt) {
      stopBridgeAutoPolling();
      return;
    }
    const check = await pingBridgeOnce(900);
    if (check.connected) {
      stopBridgeAutoPolling();
      writeStorageFlag(INSTALLED_STORAGE_KEY, true);
      sharedSnapshot = {
        ...sharedSnapshot,
        state: 'connected',
        bridgeVersion: check.version,
        installedBefore: true,
        launchTimedOut: false,
        checkedAt: Date.now(),
      };
      notifySubscribers();
    }
  }, 2000);
}

export function useLocalBridgeStatus() {
  const [snapshot, setSnapshot] = useState<LocalBridgeSnapshot>(() => ({
    ...sharedSnapshot,
    dismissed: readStorageFlag(DISMISS_STORAGE_KEY),
    installedBefore: readStorageFlag(INSTALLED_STORAGE_KEY),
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
      } else if (event.key === INSTALLED_STORAGE_KEY) {
        sharedSnapshot = {
          ...sharedSnapshot,
          installedBefore: event.newValue === '1',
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

  const launchBridge = useCallback(() => {
    return launchLocalBridgeSilent();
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
    isLaunching: snapshot.state === 'launching',
    recheck,
    launchBridge,
    dismissNotice,
    restoreNotice,
    openSetupGuide: openLocalBridgeSetupGuide,
  };
}
