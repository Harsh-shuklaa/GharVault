// GharVault Progressive Web App Service Worker
// Version: 3.0.0 (Low-Data Cache-First Assets + Offline Document Vault)

const CACHE_NAME = 'dastavej-cache-v3';
const DOC_DATA_CACHE = 'dastavej-docs-v1';
const PRECACHE_ASSETS = [
  '/',
  '/manifest.json',
  '/favicon-blue.svg',
  '/icon-192.png',
  '/icon-512.png',
];

// Install Event — precache core shell
self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(PRECACHE_ASSETS).catch((err) => {
        console.warn('[SW] Precache partial error:', err);
      });
    })
  );
});

// Activate Event — cleanup old app shell caches (keep DOC_DATA_CACHE unless cleared on logout)
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => {
            if (key !== CACHE_NAME && key !== DOC_DATA_CACHE) {
              return caches.delete(key);
            }
            return null;
          })
        )
      )
      .then(() => self.clients.claim())
  );
});

// Security: Clear offline document files on logout
self.addEventListener('message', (event) => {
  if (event.data?.type === 'CLEAR_OFFLINE_CACHE') {
    caches.delete(DOC_DATA_CACHE).catch(() => {});
  }
});

// Fetch Event — Low-Data Cache-First for immutable assets + Offline Document Raw Files
self.addEventListener('fetch', (event) => {
  if (
    event.request.method !== 'GET' ||
    event.request.url.startsWith('chrome-extension:')
  ) {
    return;
  }

  const url = new URL(event.request.url);
  const isDocRawFile =
    url.pathname.includes('/api/documents/') && url.pathname.endsWith('/raw');

  // 1. Viewed Document Files (/raw): Network-First + Offline Cache Fallback
  if (isDocRawFile) {
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const clone = networkResponse.clone();
            caches.open(DOC_DATA_CACHE).then((cache) => {
              cache.put(event.request, clone).catch(() => {});
            });
          }
          return networkResponse;
        })
        .catch(async () => {
          const cachedDoc = await caches.match(event.request);
          return cachedDoc || Response.error();
        })
    );
    return;
  }

  // Let api.js handle JSON /api/ calls (has scoped localStorage offline cache)
  if (url.pathname.includes('/api/')) {
    return;
  }

  // 2. Immutable Hashed Production Assets (/assets/*, icons, manifest): Cache-First (~90% less data!)
  const isImmutableAsset =
    url.origin === self.location.origin &&
    (url.pathname.startsWith('/assets/') ||
      /\.(svg|png|jpg|jpeg|webp|woff2?|css|json)$/i.test(url.pathname));

  if (isImmutableAsset) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, clone).catch(() => {});
            });
          }
          return networkResponse;
        });
      })
    );
    return;
  }

  // 3. HTML Navigation & Dev Modules: Network-First with Offline Cache Fallback
  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
          const clone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, clone).catch(() => {});
            if (event.request.mode === 'navigate') {
              cache.put('/', clone.clone()).catch(() => {});
            }
          });
        }
        return networkResponse;
      })
      .catch(async () => {
        const cached = await caches.match(event.request);
        if (cached) return cached;
        if (event.request.mode === 'navigate') {
          const fallback = (await caches.match('/')) || (await caches.match('/index.html'));
          if (fallback) return fallback;
        }
        return Response.error();
      })
  );
});

// Handle incoming Web Push Notifications from server
self.addEventListener('push', (event) => {
  let data = {
    title: '🔔 GharVault Update',
    body: 'Update aa gaye hain, check karein!',
    url: '/dashboard',
  };

  if (event.data) {
    try {
      data = event.data.json();
    } catch (e) {
      data.body = event.data.text() || data.body;
    }
  }

  const title = data.title || '🔔 GharVault Update';
  const options = {
    body: data.body || 'Update aa gaye hain, abhi check karein!',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: data.tag || 'gharvault-update-' + Date.now(),
    renotify: true,
    vibrate: [200, 100, 200, 100, 250],
    data: {
      url: data.url || '/dashboard',
      timestamp: data.timestamp || Date.now(),
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

// Handle notification tap / click
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || '/dashboard';

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url && 'focus' in client) {
          if ('navigate' in client) {
            client.navigate(targetUrl);
          }
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});

// Background push subscription change handler
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    self.registration.pushManager
      .subscribe(event.oldSubscription.options)
      .then((newSubscription) => {
        return fetch('/api/push/subscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ subscription: newSubscription }),
        });
      })
      .catch((err) => {
        console.error('[SW] pushsubscriptionchange failed:', err);
      })
  );
});
