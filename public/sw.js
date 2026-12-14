// ShowDrive Offline-First Venue Service Worker
// Caches the full PWA app shell, compiled JS/CSS/font bundles, and static assets
// so the host console, multi-monitor stage displays, and booth kiosk boot with zero internet.

const SHELL_CACHE = 'showdrive-shell-v3';
const RUNTIME_CACHE = 'showdrive-runtime-v3';

const CORE_PRECACHE_URLS = [
  '/',
  '/index.html',
  '/site.webmanifest',
  '/favicon-192.png',
  '/logo-512.png',
  '/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) =>
        Promise.allSettled(
          CORE_PRECACHE_URLS.map((url) =>
            fetch(url, { cache: 'no-cache' })
              .then((res) => (res.ok ? cache.put(url, res) : null))
              .catch(() => null)
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== SHELL_CACHE && key !== RUNTIME_CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

// Support Pre-Gig Offline Prep warming and cache inspection from the app UI
self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  if (data.type === 'WARM_OFFLINE_CACHE') {
    const urls = Array.isArray(data.urls) ? data.urls : [];
    const uniqueUrls = Array.from(new Set([...CORE_PRECACHE_URLS, ...urls])).filter(
      (u) => typeof u === 'string' && u.length > 0
    );

    event.waitUntil(
      (async () => {
        const cache = await caches.open(RUNTIME_CACHE);
        let cachedCount = 0;
        for (const rawUrl of uniqueUrls) {
          try {
            const parsed = new URL(rawUrl, self.location.origin);
            if (parsed.origin !== self.location.origin || parsed.pathname.startsWith('/api/')) {
              continue;
            }
            const response = await fetch(parsed.href, { cache: 'reload' });
            if (response && response.ok) {
              await cache.put(parsed.href, response.clone());
              cachedCount += 1;
            }
          } catch {
            // Skip individual URL failures gracefully
          }
        }

        const allKeys = [
          ...(await (await caches.open(SHELL_CACHE)).keys()),
          ...(await cache.keys()),
        ];

        const replyPayload = {
          type: 'WARM_OFFLINE_CACHE_RESULT',
          cachedCount,
          totalCachedEntries: allKeys.length,
          timestamp: Date.now(),
        };

        if (event.ports && event.ports[0]) {
          event.ports[0].postMessage(replyPayload);
        } else if (event.source && 'postMessage' in event.source) {
          event.source.postMessage(replyPayload);
        }
      })()
    );
  }
});

function isStaticAssetPath(pathname) {
  return (
    pathname.startsWith('/assets/') ||
    /\.(js|mjs|css|woff2?|ttf|otf|png|jpg|jpeg|webp|svg|ico|mp3|wav|ogg|json|webmanifest)$/i.test(
      pathname
    )
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Never intercept API endpoints, WebSockets, or cross-origin media streams (YouTube, CDNs)
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) {
    return;
  }

  // Navigation requests (Host, Stage Displays, Booth Kiosk, Guest): Network-first with offline index.html fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put('/index.html', copy)).catch(() => {});
          }
          return response;
        })
        .catch(async () => {
          const cachedExact = await caches.match(request);
          if (cachedExact) return cachedExact;
          const cachedIndex = await caches.match('/index.html');
          if (cachedIndex) return cachedIndex;
          return caches.match('/');
        })
    );
    return;
  }

  // Static JS/CSS/font/image/audio bundles: Stale-while-revalidate for instant zero-WiFi startup
  if (isStaticAssetPath(url.pathname)) {
    event.respondWith(
      caches.open(RUNTIME_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((response) => {
            if (response && response.ok) {
              cache.put(request, response.clone()).catch(() => {});
            }
            return response;
          })
          .catch(() => null);

        if (cached) {
          // Update cache silently in the background
          event.waitUntil(networkPromise);
          return cached;
        }

        const networkRes = await networkPromise;
        if (networkRes) return networkRes;
        return caches.match(request);
      })
    );
    return;
  }

  // Default same-origin GET: network-first with cache fallback
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(RUNTIME_CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
        }
        return response;
      })
      .catch(() => caches.match(request))
  );
});
