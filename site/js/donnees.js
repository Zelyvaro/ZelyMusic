// Catalogue, titres aimés, playlists de l'auditeur et historique (gardés sur l'appareil, et sur son compte par js/compte.js).
import { memoire, dire, nu, fonce } from './base.js';

export const ARTISTE = 'ZELYVARO';
const catalogue = await fetch('catalogue.json').then(r => r.json());
export const titres = catalogue.titres.map(t => ({ ...t, fond: fonce(t.couleur) }));
export const parId = new Map(titres.map((t, i) => [t.id, i]));
const enIndices = ids => ids.map(id => parId.get(id)).filter(i => i !== undefined);
export const nomStyle = new Map(catalogue.styles.map(s => [s.id, s.nom]));
export const image = (t, petite) => `covers/${t.id}${petite ? '-s' : ''}.webp`;
export const genre = i => nomStyle.get(titres[i].style);

const fixes = catalogue.listes.map(l => ({ ...l, couleur: fonce(l.couleur), titres: enIndices(l.titres), image: `listes/${l.id}.webp`, vignette: `listes/${l.id}-s.webp` }));
export const genres = fixes.filter(l => l.type === 'Genre');
export const selections = fixes.filter(l => l.type !== 'Genre');
export const TOUS = titres.map((_, i) => i);

/* ───────── Bibliothèque de l'auditeur : chaque choix porte sa date, pour réunir plusieurs appareils sans rien perdre ─────────
   aimes : { id: date }, date négative une fois retiré. recents et contextes : { id: date }.
   listes : { id: { n: nom, m: date du nom, t: { id du titre: date, négative une fois retiré }, x: 1 si supprimée } }. */
const CARTES = ['aimes', 'recents', 'contextes'], LIMITES = { recents: 16, contextes: 8 };
const parDate = carte => Object.entries(carte).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(x => x[0]);
/** Pour chaque élément, le choix le plus récent l'emporte. L'ordre des deux ne compte pas. */
function reunirDates(a, b) {
  const r = {};
  for (const source of [a, b]) for (const [id, v] of Object.entries(source || {})) if (Number.isFinite(v) && (!(id in r) || Math.abs(v) > Math.abs(r[id]) || (v === -r[id] && v > 0))) r[id] = v;
  return r;
}
export function reunir(a, b) {
  const r = { listes: {} };
  for (const c of CARTES) {
    const x = reunirDates(a?.[c], b?.[c]);
    r[c] = LIMITES[c] ? Object.fromEntries(parDate(x).slice(0, LIMITES[c]).map(id => [id, x[id]])) : x;
  }
  for (const source of [a?.listes, b?.listes]) for (const [id, v] of Object.entries(source || {})) {
    if (!Number.isFinite(v?.m) || typeof v.n !== 'string') continue;
    const w = r.listes[id], neuf = !w || v.m > w.m || (v.m === w.m && v.n > w.n) ? v : w;
    r.listes[id] = { n: neuf.n, m: neuf.m, t: reunirDates(w?.t, v.t), ...(v.x || w?.x ? { x: 1 } : {}) };
  }
  return r;
}
const trier = o => Object.keys(o).sort().map(k => [k, o[k] && typeof o[k] === 'object' ? trier(o[k]) : o[k]]);
const pareil = (a, b) => JSON.stringify(trier(a)) === JSON.stringify(trier(b));
/** Premières versions du site : quatre listes simples, sans dates. */
function reprendreAncienne() {
  const t = Date.now(), dater = l => Object.fromEntries(l.map((id, k) => [id, t - k]));
  return { aimes: dater(memoire.lire('favoris', [])), recents: dater(memoire.lire('recents', [])), contextes: dater(memoire.lire('contextes', [])),
    listes: Object.fromEntries(memoire.lire('playlists', []).filter(p => p?.id && Array.isArray(p.titres)).map(p => [p.id, { n: String(p.nom), m: t, t: dater([...p.titres].reverse()) }])) };
}
let biblio = reunir(memoire.lire('biblio', null) || reprendreAncienne());
let aimes, perso, recents, contextes;
function deplier() {
  aimes = parDate(biblio.aimes).filter(id => parId.has(id));
  perso = Object.entries(biblio.listes).filter(([, v]) => !v.x).map(([id, v]) => ({ id, nom: v.n, titres: parDate(v.t).reverse() })).sort((a, b) => parseInt(b.id.slice(1), 36) - parseInt(a.id.slice(1), 36));
  recents = parDate(biblio.recents).filter(id => parId.has(id));
  contextes = parDate(biblio.contextes);
}
deplier();
let derniere = 0;
const maintenant = () => (derniere = Math.max(Date.now(), derniere + 1));
/** Un choix fait ici : gardé sur l'appareil, puis envoyé au compte (js/compte.js). */
function retenir(carte, faire) {
  biblio = reunir(memoire.lire('biblio', null), biblio);
  faire(maintenant(), biblio[carte]);
  biblio = reunir(biblio);
  memoire.ecrire('biblio', biblio);
  deplier();
  dire('choix', carte);
}
const noterDate = (carte, id) => retenir(carte, (t, c) => { c[id] = t; });
/** Écrit une playlist : seuls les titres ajoutés ou retirés, et le nom s'il change, prennent une nouvelle date. */
function ecrireListe(id, nom, ids, supprimee) {
  retenir('listes', (t, c) => {
    const v = c[id] || { n: '', m: 0, t: {} }, date = d => Math.max(t, Math.abs(d || 0) + 1), dates = { ...v.t };
    for (const x of Object.keys(dates)) if (dates[x] > 0 && !ids.includes(x)) dates[x] = -date(dates[x]);
    ids.forEach((x, k) => { if (!(dates[x] > 0)) dates[x] = date(dates[x]) + k; });
    c[id] = { n: nom, m: nom === v.n && !supprimee ? v.m : date(v.m), t: dates, ...(supprimee ? { x: 1 } : {}) };
  });
  dire('playlists');
}
export const bibliotheque = {
  contenu: () => biblio,
  /** Ajoute ce qui vient du compte. Rend vrai s'il manque quelque chose au compte. */
  recevoir(compte) {
    const avant = biblio, venu = reunir(compte);
    biblio = reunir(biblio, venu);
    if (!pareil(avant, biblio)) {
      memoire.ecrire('biblio', biblio);
      deplier();
      if (!pareil(avant.listes, biblio.listes)) dire('playlists');
      if (!pareil(avant.aimes, biblio.aimes)) dire('aimes', {});
    }
    return !pareil(biblio, venu);
  },
  vider() { for (const k of ['favoris', 'playlists', 'recents', 'contextes', 'reprise']) memoire.oublier(k); biblio = reunir(); memoire.ecrire('biblio', biblio); deplier(); },
};

/* ───────── Titres aimés : les plus récents d'abord ───────── */
export const estAime = i => i >= 0 && aimes.includes(titres[i].id);
export function aimer(i) {
  const id = titres[i].id, oui = !aimes.includes(id);
  retenir('aimes', (t, c) => { c[id] = Math.max(t, Math.abs(c[id] || 0) + 1) * (oui ? 1 : -1); });
  dire('aimes', { i, oui });
  return oui;
}

/* ───────── Playlists de l'auditeur ───────── */
const vers = p => ({ id: p.id, nom: p.nom, type: 'Playlist', perso: true, titres: enIndices(p.titres), couleur: p.titres.length ? titres[enIndices(p.titres)[0] ?? 0].fond : '#3a3a3a' });
export const playlists = () => perso.map(vers);
export function creerPlaylist(ids = [], nom) {
  let n = perso.length + 1;
  while (perso.some(p => p.nom === `Ma playlist ${n}`)) n++;
  const id = 'p' + maintenant().toString(36);
  ecrireListe(id, nom || `Ma playlist ${n}`, ids.map(i => titres[i].id));
  return id;
}
export function changerPlaylist(id, fn) {
  const p = perso.find(x => x.id === id);
  if (!p) return;
  const q = { ...p, titres: [...p.titres] };
  fn(q);
  ecrireListe(id, q.nom, q.titres);
}
export function ajouterA(id, i) {
  const p = perso.find(x => x.id === id);
  if (!p || p.titres.includes(titres[i].id)) return false;
  changerPlaylist(id, q => q.titres.push(titres[i].id));
  return true;
}
export const supprimerPlaylist = id => ecrireListe(id, perso.find(p => p.id === id)?.nom || '', [], true);

/* ───────── Les plus aimés par la communauté : [[id, nombre]], du plus au moins aimé ───────── */
let communaute = memoire.lire('communaute', []);
const classement = () => communaute.filter(([id, n]) => n > 0 && parId.has(id)).slice(0, 20);
export const nombreAimes = i => communaute.find(([id]) => id === titres[i].id)?.[1] || 0;
export function poserCommunaute(l) {
  if (String(l) === String(communaute)) return;
  communaute = l;
  memoire.ecrire('communaute', l);
  dire('communaute');
}

/* ───────── Toutes les listes, par identifiant ───────── */
export function liste(id) {
  if (id === 'communaute') { const t = classement().map(x => parId.get(x[0])); return { id, nom: 'Les plus aimés', type: 'Communauté', titres: t, couleur: t.length ? titres[t[0]].fond : '#5a2a6e', communaute: true }; }
  if (id === 'aimes') return { id, nom: 'Titres aimés', type: 'Playlist', titres: enIndices(aimes), couleur: '#4a35a8', aimes: true };
  return fixes.find(l => l.id === id) || playlists().find(p => p.id === id) || null;
}

/* ───────── Historique d'écoute ───────── */
export const ecoutes = () => enIndices(recents);
export const listesRecentes = () => contextes.map(liste).filter(l => l && l.titres.length);
export function noter(i, contexte) {
  noterDate('recents', titres[i].id);
  if (contexte && liste(contexte)) noterDate('contextes', contexte);
}

/* ───────── Recherche, tolérante aux accents et aux fautes ───────── */
function ecart(a, b) {
  let l = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const n = [i];
    for (let j = 1; j <= b.length; j++) n[j] = Math.min(l[j] + 1, n[j - 1] + 1, l[j - 1] + (a[i - 1] !== b[j - 1]));
    l = n;
  }
  return l[b.length];
}
function note(texte, q) {
  const t = nu(texte);
  if (t === q) return 100;
  if (t.startsWith(q)) return 80;
  const mots = t.split(' ');
  let total = 0;
  for (const m of q.split(' ')) {
    let n = 0;
    for (const x of mots) {
      if (x === m) n = Math.max(n, 60);
      else if (x.startsWith(m)) n = Math.max(n, 50);
      else if (m.length > 2 && x.includes(m)) n = Math.max(n, 30);
      else if (m.length > 3 && ecart(m, x.slice(0, m.length + 1)) <= (m.length > 5 ? 2 : 1)) n = Math.max(n, 20);
    }
    if (!n) return 0;
    total += n;
  }
  return total / q.split(' ').length;
}
export function chercher(texte) {
  const q = nu(texte);
  if (!q) return { titres: [], listes: [], artiste: false, tete: null };
  const trier = (l, f) => l.map(x => [x, f(x)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).map(x => x[0]);
  const artiste = note(ARTISTE, q) > 0;
  const noteTitre = i => Math.max(note(titres[i].titre, q), note(genre(i), q) * .4);
  const parTitre = trier(TOUS, noteTitre), parListe = trier([...(classement().length ? [liste('communaute')] : []), ...selections, ...genres, ...playlists()], l => note(l.nom, q));
  // Le meilleur résultat : l'artiste, sinon le nom le plus proche
  const tete = artiste ? 'artiste' : parListe[0] && (!parTitre.length || note(parListe[0].nom, q) > noteTitre(parTitre[0])) ? parListe[0] : parTitre[0] ?? null;
  return {
    titres: artiste ? TOUS : parTitre,
    listes: parListe,
    artiste,
    tete,
  };
}
