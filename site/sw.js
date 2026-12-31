// Garde l'interface disponible hors connexion et sert les titres téléchargés ; l'écoute normale passe toujours par le réseau.
const CACHE = 'zelymusic-6', COFFRE = 'zelymusic-titres'; // le coffre est géré par js/horsligne.js, une mise à jour n'y touche jamais
const COQUILLE = ['./', 'style.css', 'catalogue.json', 'manifest.webmanifest', 'fonts/Figtree.woff2', 'icone-192.png',
  ...['app', 'appli', 'base', 'composants', 'donnees', 'horsligne', 'lecteur', 'mouvement', 'pages', 'paroles', 'plein', 'pouls', 'scene', 'compte', 'porte', 'stats', 'firebase/app', 'firebase/auth', 'firebase/firestore'].map(n => `js/${n}.js`)];
self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(COQUILLE.map(u => new Request(u, { cache: 'reload' })))));
});
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k !== CACHE && k !== COFFRE).map(k => caches.delete(k)))).then(() => self.clients.claim())));

/** Titre téléchargé, avec les demandes par morceaux des lecteurs audio. S'il vient d'être retiré, le réseau prend le relais. */
async function titreGarde(requete, nom) {
  if (nom === 'ici') return new Response(null, { status: 204 });
  const adresse = new URL(`audio/${nom}`, self.registration.scope).href, plage = requete.headers.get('range');
  const r = await (await caches.open(COFFRE)).match(adresse, { ignoreSearch: true });
  if (!r) return fetch(adresse, { headers: plage ? { range: plage } : {}, signal: requete.signal });
  const son = await r.blob(), tetes = { 'Content-Type': 'audio/mpeg', 'Accept-Ranges': 'bytes' }, m = /^bytes=(\d*)-(\d*)$/.exec(plage || '');
  if (!m || (!m[1] && !m[2])) return new Response(son, { headers: { ...tetes, 'Content-Length': String(son.size) } });
  const a = m[1] ? +m[1] : Math.max(0, son.size - m[2]), b = m[1] && m[2] ? Math.min(+m[2], son.size - 1) : son.size - 1;
  if (a > b) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${son.size}` } });
  return new Response(son.slice(a, b + 1, 'audio/mpeg'), { status: 206, headers: { ...tetes, 'Content-Length': String(b - a + 1), 'Content-Range': `bytes ${a}-${b}/${son.size}` } });
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const garde = u.pathname.split('/hors-ligne/')[1];
  if (garde) { e.respondWith(titreGarde(e.request, garde)); return; }
  if (u.pathname.includes('/audio/') || u.pathname.endsWith('/connexion.html')) return;
  // Le code est toujours revalidé : jamais un module neuf avec un module ancien
  const page = e.request.mode === 'navigate', code = page || /\.(js|css|json|webmanifest)$/.test(u.pathname);
  e.respondWith(fetch(e.request, code ? { cache: 'no-cache' } : {}).then(r => {
    if (r.status === 200) { const c = r.clone(); caches.open(CACHE).then(k => k.put(e.request, c)); }
    return r;
  }).catch(() => caches.match(page ? self.registration.scope : e.request, { ignoreSearch: true }).then(r => r || (u.pathname.includes('/covers/') && !u.pathname.endsWith('-s.webp') && caches.match(u.href.replace('.webp', '-s.webp'))) || Response.error())));
});
