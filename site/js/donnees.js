// Catalogue, titres aimés, playlists de l'auditeur et historique (tout reste sur son appareil).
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

/* ───────── Titres aimés : les plus récents d'abord ───────── */
let aimes = memoire.lire('favoris', []).filter(id => parId.has(id));
export const estAime = i => i >= 0 && aimes.includes(titres[i].id);
export function aimer(i) {
  const id = titres[i].id, oui = !aimes.includes(id);
  aimes = oui ? [id, ...aimes] : aimes.filter(x => x !== id);
  memoire.ecrire('favoris', aimes);
  dire('aimes', { i, oui });
  return oui;
}

/* ───────── Playlists de l'auditeur ───────── */
let perso = memoire.lire('playlists', []).filter(p => p?.id && Array.isArray(p.titres));
const ranger = () => { memoire.ecrire('playlists', perso); dire('playlists'); };
const vers = p => ({ id: p.id, nom: p.nom, type: 'Playlist', perso: true, titres: enIndices(p.titres), couleur: p.titres.length ? titres[enIndices(p.titres)[0] ?? 0].fond : '#3a3a3a' });
export const playlists = () => perso.map(vers);
export function creerPlaylist(ids = [], nom) {
  let n = perso.length + 1;
  while (perso.some(p => p.nom === `Ma playlist ${n}`)) n++;
  const p = { id: 'p' + Date.now().toString(36), nom: nom || `Ma playlist ${n}`, titres: ids.map(i => titres[i].id) };
  perso.unshift(p);
  ranger();
  return p.id;
}
export function changerPlaylist(id, fn) { const p = perso.find(x => x.id === id); if (p) { fn(p); ranger(); } }
export function ajouterA(id, i) {
  const p = perso.find(x => x.id === id);
  if (!p || p.titres.includes(titres[i].id)) return false;
  p.titres.push(titres[i].id);
  ranger();
  return true;
}
export function supprimerPlaylist(id) { perso = perso.filter(p => p.id !== id); ranger(); }

/* ───────── Toutes les listes, par identifiant ───────── */
export function liste(id) {
  if (id === 'aimes') return { id, nom: 'Titres aimés', type: 'Playlist', titres: enIndices(aimes), couleur: '#4a35a8', aimes: true };
  return fixes.find(l => l.id === id) || playlists().find(p => p.id === id) || null;
}

/* ───────── Historique d'écoute ───────── */
let recents = memoire.lire('recents', []).filter(id => parId.has(id));
let contextes = memoire.lire('contextes', []);
export const ecoutes = () => enIndices(recents);
export const listesRecentes = () => contextes.map(liste).filter(l => l && l.titres.length);
export function noter(i, contexte) {
  const id = titres[i].id;
  recents = [id, ...recents.filter(x => x !== id)].slice(0, 16);
  memoire.ecrire('recents', recents);
  if (contexte && liste(contexte)) { contextes = [contexte, ...contextes.filter(x => x !== contexte)].slice(0, 8); memoire.ecrire('contextes', contextes); }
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
  const parTitre = trier(TOUS, noteTitre), parListe = trier([...selections, ...genres, ...playlists()], l => note(l.nom, q));
  // Le meilleur résultat : l'artiste, sinon le nom le plus proche
  const tete = artiste ? 'artiste' : parListe[0] && (!parTitre.length || note(parListe[0].nom, q) > noteTitre(parTitre[0])) ? parListe[0] : parTitre[0] ?? null;
  return {
    titres: artiste ? TOUS : parTitre,
    listes: parListe,
    artiste,
    tete,
  };
}
