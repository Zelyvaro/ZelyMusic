// Garde l'interface disponible hors connexion ; les fichiers audio passent toujours par le réseau.
const CACHE = 'zelymusic-2';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/audio/')) return;
  // Le code est toujours revalidé : jamais un module neuf avec un module ancien
  const code = e.request.mode === 'navigate' || /\.(js|css|json|webmanifest)$/.test(u.pathname);
  e.respondWith(fetch(e.request, code ? { cache: 'no-cache' } : {}).then(r => {
    if (r.status === 200) { const c = r.clone(); caches.open(CACHE).then(k => k.put(e.request, c)); }
    return r;
  }).catch(() => caches.match(e.request).then(r => r || Response.error())));
});
