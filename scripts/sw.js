// Hold Out's service worker. The build (vite.config.ts) puts CACHE and FILES above this line.
//
// - Every file of this version is cached on install, so practice runs work offline from the home screen.
//   All of them or none: a version that arrives in part leaves the one before in charge, with its own
//   whole copy, and the next visit fetches the rest.
// - Hashed files never change, so a copy the last version already cached is reused instead of
//   downloaded again: an update fetches only the game's own changed code, not Phaser.
// - Pages: network first (always the newest version when online), this version's own page when offline.
//   Only the install stores that page: one kept from a visit could be a newer one whose code never came,
//   or not the game at all (a picture opened by itself is a page too).
// - Other sites (the online leaderboard) are never touched, nor is version.json, which must be fresh (#23).
// Lookups ignore Vary: servers send "Vary: Origin", and a module script's request carries an Origin
// header that the install-time request didn't, which would otherwise miss the cache offline.
/* global CACHE, FILES */
const scope = self.registration.scope;
const home = new URL('./', scope).href;
const LOOSE = { ignoreSearch: true, ignoreVary: true };
/** This version's copy, or else the last one's: a tab still open on that needs its files. */
const kept = async (what) => (await (await caches.open(CACHE)).match(what, LOOSE)) || caches.match(what, LOOSE);
/** A file, and not the page the site answers with (as if all were well) for a file it doesn't have. */
const real = (r) => r.ok && !(r.headers.get('content-type') || '').includes('text/html');

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    for (const f of FILES) {
      const url = new URL(f, scope).href;
      if (await cache.match(url, LOOSE)) continue; // from a try that was cut off
      const old = f.startsWith('assets/') ? await caches.match(url, LOOSE) : undefined;
      const r = old && real(old) ? old : await fetch(url);
      if (!(f === './' ? r.ok : real(r))) throw new Error(`${f} is not there`);
      await cache.put(url, r);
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
  if (url.origin !== location.origin || url.pathname.endsWith('/version.json')) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(async () => (await kept(home)) || Response.error()));
    return;
  }
  e.respondWith(kept(req).then((hit) => hit || fetch(req).then((r) => {
    if (real(r) && url.pathname.includes('/assets/')) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return r;
  })));
});
