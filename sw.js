/* Service worker : garde l'application en mémoire pour qu'elle marche sans connexion.
   Les fichiers se mettent à jour seuls quand il y a du réseau (la nouvelle version s'affiche à l'ouverture suivante). */
const VERSION = 'objectifs-v1';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'bilan.js', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'sommet.jpg', 'photo-dunes.jpg', 'photo-ocean.jpg', 'photo-aube.jpg', 'photo-crepuscule.jpg', 'photo-nuit.jpg'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  // Réponse immédiate depuis la mémoire, puis mise à jour en arrière-plan quand il y a du réseau.
  e.respondWith(caches.open(VERSION).then(async c => {
    const hit = await c.match(e.request);
    const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => null);
    return hit || (await net) || c.match('index.html');
  }));
});
