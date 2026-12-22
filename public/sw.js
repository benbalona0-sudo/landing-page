/* Lumo — Service Worker léger (bonus hors ligne)
 * - Met uniquement en cache les fichiers locaux déjà chargés (shell + JSON de contenu).
 * - Ne met JAMAIS en cache les appels Supabase, l'authentification ou les requêtes externes.
 * - Doit être désactivé dans l'APK Capacitor (géré dans registerServiceWorker.ts).
 */

const CACHE_NAME = 'lumo-shell-v1';
const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => undefined))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('lumo-shell-') && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function isCacheableLocalRequest(request) {
  if (request.method !== 'GET') {
    return false;
  }
  try {
    const url = new URL(request.url);
    if (url.origin !== self.location.origin) {
      return false;
    }
    if (url.pathname.endsWith('/sw.js')) {
      return false;
    }
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

self.addEventListener('fetch', (event) => {
  const {request} = event;
  if (!isCacheableLocalRequest(request)) {
    return;
  }

  // Navigation HTML : réseau d'abord, puis cache en secours.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => undefined);
          }
          return response;
        })
        .catch(() =>
          caches
            .match(request)
            .then((cached) => cached || caches.match('./index.html'))
            .then((fallback) => fallback || Response.error()),
        ),
    );
    return;
  }

  // Fichiers statiques et banques JSON locales : cache immédiat + mise à jour en arrière-plan.
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => undefined);
          }
          return response;
        })
        .catch(() => cached || Response.error());

      return cached || networkFetch;
    }),
  );
});
