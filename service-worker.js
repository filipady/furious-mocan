/* Furious Mocan: la fiecare actualizare a jocului schimbă VERSIUNE, ca telefoanele să ia fișierele proaspete. */
const VERSIUNE = '3.0.0';
const CACHE = 'furious-mocan-' + VERSIUNE;
const CDN_THREE = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
const ESENTIALE = ['./index.html', './modele.bin', './manifest.webmanifest'];
const OPTIONALE = ['./', './confidentialitate.html', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-180.png', './icons/icoana.svg'];

const pune = async (cache, url) => {
  const r = await fetch(new Request(url, { cache: 'reload' }));
  if (!r.ok) throw new Error(url + ' ' + r.status);
  await cache.put(url, r);
};

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(ESENTIALE.map(u => pune(cache, u)));
    /* Three.js: copia locală sau, dacă lipsește de pe server, cea de pe CDN */
    await pune(cache, './three.module.min.js').catch(() => pune(cache, CDN_THREE));
    await Promise.allSettled(OPTIONALE.map(u => pune(cache, u)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('furious-mocan-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

const cuLimita = (p, ms) => Promise.race([p, new Promise((_, nu) => setTimeout(() => nu(new Error('timp depășit')), ms))]);

self.addEventListener('fetch', e => {
  const cerere = e.request, url = new URL(cerere.url);
  if (cerere.method !== 'GET') return;
  const alNostru = url.origin === self.location.origin && url.href.startsWith(self.registration.scope);
  if (!alNostru && url.href !== CDN_THREE) return;

  if (cerere.mode === 'navigate') {
    /* pagini: întâi rețeaua (4 s), apoi copia salvată */
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const r = await cuLimita(fetch(cerere), 4000);
        if (r.ok) e.waitUntil(cache.put(cerere, r.clone()));
        return r;
      } catch {
        return (await cache.match(cerere, { ignoreSearch: true })) || (await cache.match('./index.html')) || Response.error();
      }
    })());
    return;
  }
  /* restul: întâi copia salvată, apoi rețeaua */
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const salvat = await cache.match(cerere, { ignoreSearch: true });
    if (salvat) return salvat;
    const r = await fetch(cerere);
    if (r.ok && !url.pathname.includes('/capturi/')) e.waitUntil(cache.put(cerere, r.clone()));
    return r;
  })());
});
