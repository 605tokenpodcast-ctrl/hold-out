// Hold Out's service worker. The build (vite.config.ts) puts CACHE and FILES above this line.
//
// - Every file of this version is cached on install, so practice runs work offline from the home screen.
// - Hashed files never change, so a copy the last version already cached is reused instead of
//   downloaded again: an update fetches only the game's own changed code, not Phaser.
// - Pages: network first (always the newest version when online), the cached copy when offline.
// - Other sites (the online leaderboard) are never touched.
// Lookups ignore Vary: servers send "Vary: Origin", and a module script's request carries an Origin
// header that the install-time request didn't, which would otherwise miss the cache offline.
/* global CACHE, FILES */
const scope = self.registration.scope;
const home = new URL('./', scope).href;

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    for (const f of FILES) {
      const url = new URL(f, scope).href;
      const old = f.startsWith('assets/') ? await caches.match(url, { ignoreVary: true }) : undefined;
      try { if (old) await cache.put(url, old); else await cache.add(url); } catch { /* fetched on first use instead */ }
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    // Keep the one before too, so a tab still open on the last version can finish loading.
    const old = (await caches.keys()).filter((k) => k.startsWith('holdout-') && k !== CACHE);
    for (const k of old.slice(0, -1)) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((r) => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(home, copy)); }
      return r;
    }).catch(async () => (await caches.match(home, { ignoreSearch: true, ignoreVary: true })) || Response.error()));
    return;
  }
  if (url.pathname.endsWith('/version.json')) {
    e.respondWith(fetch(req).catch(async () => (await caches.match(req, { ignoreSearch: true, ignoreVary: true })) || Response.error()));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true, ignoreVary: true }).then((hit) => hit || fetch(req).then((r) => {
    if (r.ok && url.pathname.includes('/assets/')) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return r;
  })));
});
