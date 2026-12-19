declare global {
  interface Window {
    __SHOWDRIVE_DESKTOP__?: {
      isElectron?: boolean;
      platform?: string;
      openWindow?: (url: string, target: string, features?: string) => boolean;
      openExternal?: (url: string) => void;
      startDesktopGoogleAuth?: (options?: { connectDrive?: boolean }) => Promise<{
        user: {
          displayName: string;
          email: string | null;
          photoURL: string | null;
        };
        accessToken: string;
        driveConnected: boolean;
      }>;
    };
  }
}

/**
 * Centralized window launcher ready for future Electron (.exe / .dmg) desktop packaging.
 * Uses the native desktop handler when injected, otherwise falls back cleanly to browser windows.
 */
export function openAppWindow(
  url: string,
  target = '_blank',
  features?: string
): Window | null {
  if (typeof window === 'undefined') return null;

  const safeTarget = target || '_blank';
  const desktopBridge = window.__SHOWDRIVE_DESKTOP__;
  if (desktopBridge?.openWindow) {
    try {
      const handled = desktopBridge.openWindow(url, safeTarget, features);
      if (handled) return null;
    } catch {
      // fall through to standard browser popup
    }
  }

  return window.open(url, safeTarget, features);
}

/**
 * Opens an external link or downloadable file safely with noopener/noreferrer.
 */
export function openSafeDownloadOrLink(url: string): void {
  if (typeof window === 'undefined') return;
  const desktopBridge = window.__SHOWDRIVE_DESKTOP__;
  if (desktopBridge?.openExternal && /^https?:\/\//i.test(url)) {
    try {
      desktopBridge.openExternal(url);
      return;
    } catch {
      // fall through to browser link
    }
  }

  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  window.setTimeout(() => {
    try {
      document.body.removeChild(link);
    } catch {
      // ignore
    }
  }, 150);
}

/**
 * Opens Stripe Checkout, Billing Portal, or Stripe Connect onboarding URLs.
 * Inside ShowDrive Desktop (Electron), opens the URL in the user's real browser (Chrome/Edge)
 * so Stripe's Google Sign-In / banking OAuth popups never freeze inside Electron, and returns true.
 * In a standard web browser, navigates directly and returns false.
 */
export function openExternalPaymentUrl(url: string): boolean {
  if (typeof window === 'undefined' || !/^https?:\/\//i.test(url)) return false;
  const desktopBridge = window.__SHOWDRIVE_DESKTOP__;
  if (desktopBridge?.openExternal) {
    try {
      desktopBridge.openExternal(url);
      return true;
    } catch {
      // fall through to normal browser navigation
    }
  }
  window.location.assign(url);
  return false;
}
