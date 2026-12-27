// Offline app shell (#254). The sky data itself is saved by the page (src/services/savedSky.ts).
//
// To remove this worker from devices that have it, deploy this file as /sw.js:
//   self.addEventListener('install', () => self.skipWaiting());
//   self.addEventListener('activate', event => event.waitUntil(
//     caches.keys().then(names => Promise.all(names.map(name => caches.delete(name))))
//       .then(() => self.registration.unregister())));
// and stop registering it in src/main.tsx.

// Written by the build (vite.config.ts): self.BUILD and self.PRECACHE, so each deploy has its own cache.
importScripts('/precache.js');
const { BUILD, PRECACHE } = self;

const PREFIX = 'panchangam-shell-';
const CACHE = PREFIX + BUILD;
/** Never served from a cache: live data, the deploy's settings, and this worker. */
const NEVER = /^\/(api\/|health$|runtime-config\.js$|sw\.js$|precache\.js$)/;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE)
    .then(cache => cache.addAll(PRECACHE.map(url => new Request(url, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(names => Promise.all(names
      .filter(name => name.startsWith(PREFIX) && name !== CACHE)
      .map(name => caches.delete(name))))
    .then(() => self.clients.claim()));
});

const isHtml = response => (response.headers.get('content-type') || '').includes('text/html');

async function keep(key, response) {
  try {
    await (await caches.open(CACHE)).put(key, response);
  } catch {
    // a full disk must not break the page
  }
}

const kept = async key => (await caches.open(CACHE)).match(key, { ignoreVary: true });

/** The newest from the network; the saved copy only when that fails. */
async function networkFirst(request, key, wanted) {
  try {
    const response = await fetch(request);
    if (response.ok && wanted(response)) await keep(key, response.clone());
    else if (response.status >= 500) return await kept(key) || response;
    return response;
  } catch (error) {
    const found = await kept(key);
    if (found) return found;
    throw error;
  }
}

/** For files under /assets/, whose names change with their contents. */
async function cacheFirst(request) {
  const found = await kept(request);
  if (found) return found;
  const response = await fetch(request);
  // the server answers a missing file with the page itself
  if (response.ok && !isHtml(response)) await keep(request, response.clone());
  return response;
}

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || NEVER.test(url.pathname)) return;
  if (request.mode === 'navigate') event.respondWith(networkFirst(request, '/', isHtml));
  else if (url.pathname.startsWith('/assets/')) event.respondWith(cacheFirst(request));
  else event.respondWith(networkFirst(request, request, response => !isHtml(response)));
});
