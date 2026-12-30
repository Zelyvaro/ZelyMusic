// Écoute hors ligne : les titres et listes choisis sont gardés sur l'appareil, et une liste gardée reste à jour toute seule.
import { memoire, dire, quand } from './base.js';
import { titres, parId, liste, image, genres, selections } from './donnees.js';

const COFFRE = 'zelymusic-titres';
export const possible = isSecureContext && 'caches' in window && 'serviceWorker' in navigator;
const lireChoix = () => { const c = memoire.lire('horsligne', {}); return { listes: Array.isArray(c?.listes) ? c.listes : [], titres: Array.isArray(c?.titres) ? c.titres : [] }; };
let choix = lireChoix();
const gardes = new Map();   // id du titre → version présente sur l'appareil
const enCours = new Map();  // id du titre → { recu, arret }
let ecoute = null, reporte = false; // titre écouté : son fichier ne bouge pas avant le titre suivant
let servi = false;          // le service worker en place sait lire les titres gardés

/* ───────── État ───────── */
export const reseau = () => navigator.onLine;
export const estGarde = i => servi && gardes.has(titres[i].id);
export const jouable = i => reseau() || estGarde(i);
export const adresse = i => `${estGarde(i) ? 'hors-ligne' : 'audio'}/${titres[i].id}.mp3`;
const aJour = id => gardes.get(id) === titres[parId.get(id)]?.v;
/** Titres à garder : ceux choisis un par un, puis ceux des listes choisies. */
const voulus = () => [...new Set([...choix.titres.map(id => parId.get(id)), ...choix.listes.flatMap(id => liste(id)?.titres || [])])].filter(i => i !== undefined);
export const listesGardees = () => choix.listes.map(liste).filter(Boolean);
export const titresGardes = () => choix.titres.map(id => parId.get(id)).filter(i => i !== undefined);
export const listeQuiGarde = i => listesGardees().find(l => l.titres.includes(i)) || null;
export const choisi = o => (typeof o === 'number' ? voulus().includes(o) : choix.listes.includes(o.id));
export const poids = is => is.reduce((s, i) => s + (titres[i].poids || 0), 0);
/** { etat: 'non' | 'attente' | 'cours' | 'ok', part } pour un titre ou une liste. */
export function suivi(o) {
  if (!choisi(o)) return { etat: 'non', part: 0 };
  const is = typeof o === 'number' ? [o] : liste(o.id)?.titres || [];
  if (is.every(i => aJour(titres[i].id))) return { etat: 'ok', part: 1 };
  const recu = is.reduce((s, i) => s + (aJour(titres[i].id) ? titres[i].poids : enCours.get(titres[i].id)?.recu || 0), 0);
  return { etat: is.some(i => enCours.has(titres[i].id)) ? 'cours' : 'attente', part: recu / Math.max(1, poids(is)) };
}
let minuterie = 0;
const signaler = (vite = true) => { if (vite) { clearTimeout(minuterie); minuterie = 0; dire('gardes'); } else minuterie ||= setTimeout(signaler, 120); };

/* ───────── Choisir ───────── */
const ecrire = () => { memoire.ecrire('horsligne', choix); signaler(); };
export function garder(o) {
  if (typeof o === 'number') choix.titres = [titres[o].id, ...choix.titres.filter(x => x !== titres[o].id)];
  else choix.listes = [o.id, ...choix.listes.filter(x => x !== o.id)];
  ecrire();
  navigator.storage?.persist?.().catch(() => {});
  synchroniser();
}
export function oublier(o) {
  if (typeof o === 'number') choix.titres = choix.titres.filter(x => x !== titres[o].id);
  else choix.listes = choix.listes.filter(x => x !== o.id);
  const reste = new Set(voulus().map(i => titres[i].id));
  for (const [id, c] of enCours) if (!reste.has(id)) c.arret.abort();
  ecrire();
  synchroniser();
}

/* ───────── Synchroniser : retirer ce qui n'est plus voulu, télécharger ce qui manque ───────── */
const cle = t => `audio/${t.id}.mp3?v=${t.v}`;
const annexes = t => [image(t), image(t, true), `relief/${t.id}.bin`, ...(t.paroles ? [`paroles/${t.id}.json`] : [])];
const idDe = r => new URL(r.url).pathname.match(/\/(?:audio|relief|paroles|covers)\/(.+?)(?:-s)?\.\w+$/)?.[1];
async function relever() {
  const c = await caches.open(COFFRE);
  gardes.clear();
  for (const r of await c.keys()) if (r.url.includes('/audio/')) gardes.set(idDe(r), new URL(r.url).searchParams.get('v'));
}
async function telecharger(i) {
  const t = titres[i], c = await caches.open(COFFRE), moi = { recu: 0, arret: new AbortController() }, options = { signal: moi.arret.signal, cache: 'no-cache' };
  enCours.set(t.id, moi);
  signaler();
  try {
    await Promise.all(annexes(t).map(async u => { const r = await fetch(u, options); if (!r.ok) throw new Error(u); await c.put(u, r); }));
    const r = await fetch(cle(t), options);
    if (!r.ok) throw new Error(cle(t));
    const morceaux = [], flux = r.body.getReader();
    for (let m; !(m = await flux.read()).done;) { morceaux.push(m.value); moi.recu += m.value.length; signaler(false); }
    const b = new Blob(morceaux, { type: 'audio/mpeg' });
    if (b.size !== t.poids) throw new Error('Titre incomplet');
    // Le son est écrit en dernier : sa présence veut dire que tout le titre est là
    await c.put(cle(t), new Response(b, { headers: { 'Content-Type': 'audio/mpeg', 'Content-Length': String(b.size) } }));
    for (const x of await c.keys()) if (x.url.includes('/audio/') && idDe(x) === t.id && new URL(x.url).searchParams.get('v') !== t.v) await c.delete(x);
    gardes.set(t.id, t.v);
  } finally { enCours.delete(t.id); signaler(); }
}
let tache = null, encore = false, essais = 0;
export function synchroniser({ auto = false } = {}) {
  if (!possible) return;
  if (tache) { encore = true; return; }
  tache = (async () => {
    do { encore = false; await passer(auto); } while (encore);
  })().catch(() => {}).finally(() => { tache = null; signaler(); if (encore) synchroniser({ auto }); });
}
async function passer(auto) {
  choix = lireChoix();
  const c = await caches.open(COFFRE), reste = new Set(voulus().map(i => titres[i].id));
  let retire = false;
  reporte = false;
  for (const r of await c.keys()) { const id = idDe(r); if (id === ecoute && gardes.has(id) && !reste.has(id)) { reporte = true; continue; } if (id && !reste.has(id) && !(r.url.endsWith('-s.webp') && reste.size && parId.has(id))) { await c.delete(r); retire = gardes.delete(id) || retire; } }
  if (retire) signaler();
  // Une mise à jour automatique n'use pas le forfait mobile
  if (!reseau() || (auto && (navigator.connection?.type === 'cellular' || navigator.connection?.saveData))) return;
  // Les vignettes de tout le catalogue, quelques Ko chacune : hors ligne, aucune image ne manque
  if (reste.size) await Promise.all([...[...genres, ...selections].flatMap(l => [l.image, l.vignette]), ...titres.map(t => image(t, true))].map(async u => { if (!await c.match(u)) { const r = await fetch(u).catch(() => null); if (r?.ok) await c.put(u, r); } }));
  let bloque = null;
  const libre = id => !(id === ecoute && gardes.has(id)) || !(reporte = true);
  const suivant = () => voulus().find(i => !aJour(titres[i].id) && !enCours.has(titres[i].id) && libre(titres[i].id));
  const ouvrier = async () => {
    for (let i; !bloque && (i = suivant()) !== undefined;) {
      try { await telecharger(i); essais = 0; } catch (e) { if (e.name !== 'AbortError') bloque = e; }
    }
  };
  await Promise.all([ouvrier(), ouvrier()]);
  if (bloque?.name === 'QuotaExceededError') dire('coffre-plein');
  else if (bloque && reseau() && essais < 4) setTimeout(synchroniser, 4000 * 2 ** essais++, { auto });
}

/** Le lecteur annonce le titre qu'il ouvre ; ce qui attendait la fin du précédent se fait alors. */
export function occuper(i) { ecoute = titres[i].id; if (reporte) synchroniser({ auto: true }); }

/* ───────── Démarrage ───────── */
// Les titres gardés passent par le service worker ; on vérifie que celui en place sait les servir
async function verifier() {
  const avant = servi;
  servi = !!navigator.serviceWorker.controller && await Promise.race([fetch('hors-ligne/ici').then(r => r.status === 204), new Promise(r => setTimeout(r, 1500, false))]).catch(() => false);
  if (servi !== avant) signaler();
}
if (possible) {
  navigator.serviceWorker.addEventListener('controllerchange', verifier);
  await Promise.all([relever(), verifier()]).catch(() => {});
  setTimeout(synchroniser, 3000, { auto: true });
  addEventListener('online', () => { essais = 0; synchroniser({ auto: true }); });
  quand('aimes playlists', () => synchroniser());
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !tache) { choix = lireChoix(); relever().then(() => signaler()).catch(() => {}); } });
}
for (const n of ['online', 'offline']) addEventListener(n, () => dire('reseau'));
