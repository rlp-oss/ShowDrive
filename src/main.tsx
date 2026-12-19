import { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import type { DesktopAuthParams } from './components/DesktopGoogleAuthBridge.tsx';
import './index.css';

const DesktopGoogleAuthBridge = lazy(() =>
  import('./components/DesktopGoogleAuthBridge.tsx').then((m) => ({
    default: m.DesktopGoogleAuthBridge,
  }))
);

function readDesktopAuthParamsFromUrl(): DesktopAuthParams | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const rawPort = params.get('desktopAuthPort');
  const state = (params.get('desktopAuthState') || '').trim();
  if (!rawPort || !state) return null;
  const port = Number(rawPort);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) return null;
  return { port, state, connectDrive: params.get('desktopAuthConnectDrive') === '1' };
}

const desktopAuthParams = readDesktopAuthParamsFromUrl();

if (!desktopAuthParams && typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Service worker registration may be restricted in sandboxed preview iframes; fail silently.
    });
  });
}

createRoot(document.getElementById('root')!).render(
  desktopAuthParams ? (
    <Suspense
      fallback={
        <div className="min-h-screen bg-neutral-950 text-neutral-400 flex items-center justify-center text-sm">
          Preparing ShowDrive Desktop Sign-In…
        </div>
      }
    >
      <DesktopGoogleAuthBridge params={desktopAuthParams} />
    </Suspense>
  ) : (
    <App />
  )
);
