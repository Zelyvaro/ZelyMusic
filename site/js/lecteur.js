// Lecture : un seul élément <audio> et une file unique [déjà lus, en cours, ajoutés à la main, suite].
import { $, memoire, dire, melange, borne } from './base.js';
import { titres, parId, image, liste, noter, ARTISTE, TOUS } from './donnees.js';
import { adresse, jouable, reseau, occuper } from './horsligne.js';

export const audio = $('audio');
let uid = 0;
const entree = (i, sorte = 'suite') => ({ i, sorte, u: ++uid });

export const etat = {
  file: [], pos: -1, source: [], contexte: null,
  alea: memoire.lire('alea', false), repeter: memoire.lire('repeter', 0),
  volume: memoire.lire('volume', 80), muet: false, attente: false,
};
export const courant = () => etat.file[etat.pos]?.i ?? -1;
export const joue = () => !audio.paused && courant() >= 0;
export const duree = () => (courant() >= 0 ? titres[courant()].duree : 0);
const NOMS = { recherche: 'Recherche', artiste: ARTISTE, recents: 'Écoutés récemment', decouvrir: 'À découvrir' };
export const nomContexte = () => {
  const c = etat.contexte;
  return NOMS[c] || (c?.startsWith('titre:') ? titres[parId.get(c.slice(6))]?.titre || '' : liste(c)?.nom || 'ZelyMusic');
};
export const lienContexte = () => {
  const c = etat.contexte;
  return c === 'recherche' ? '#/recherche' : c === 'artiste' ? '#/artiste' : c?.startsWith('titre:') ? `#/titre/${c.slice(6)}` : liste(c) ? `#/liste/${c}` : '#/';
};

function regler() {
  const g = courant() >= 0 ? 10 ** (titres[courant()].gain / 20) : 1;
  audio.volume = borne((etat.volume / 100) ** 1.7 * g, 0, 1);
  audio.muted = etat.muet;
}
/** Un titre resté en panne faute de réseau est rechargé là où il en était. */
export function recharger() {
  const t = audio.currentTime || attendu;
  audio.src = adresse(courant());
  if (t) audio.addEventListener('loadedmetadata', () => { audio.currentTime = t; }, { once: true });
}
let attendu = 0;
const demarrer = () => (audio.error && courant() >= 0 && recharger(), audio.play()).catch(e => { if (e.name === 'NotAllowedError') dire('lecture'); });

function charger({ jouer = true, a = 0, sens = 1 } = {}) {
  const i = courant(), t = titres[i];
  occuper(i);
  audio.src = adresse(i);
  regler();
  attendu = a;
  if (a) audio.addEventListener('loadedmetadata', () => { audio.currentTime = a; }, { once: true });
  prolonger();
  if (jouer) { noter(i, etat.contexte); demarrer(); }
  dire('titre', { i, sens });
  dire('file');
  dire('lecture');
  if ('mediaSession' in navigator) {
    const art = p => ({ src: new URL(image(t, p), document.baseURI).href, type: 'image/webp', sizes: p ? '160x160' : '334x334' });
    navigator.mediaSession.metadata = new MediaMetadata({ title: t.titre, artist: ARTISTE, album: nomContexte(), artwork: [art(true), art(false)] });
  }
  sauver();
}

/** Lance une liste ; sans titre précis, part du premier (ou d'un titre au hasard en aléatoire). */
export function lancer(l, i, contexte) {
  if (!l.length) return;
  const la = l.filter(jouable);
  if (!la.length || (i !== undefined && !jouable(i))) { dire('absent'); return; }
  const premier = i ?? (etat.alea ? melange(la)[0] : la[0]);
  etat.source = [...l];
  etat.contexte = contexte;
  const garde = etat.file.slice(etat.pos + 1).filter(e => e.sorte === 'main');
  const ordre = etat.alea ? [premier, ...melange(l.filter(x => x !== premier))] : l;
  etat.file = ordre.map(x => entree(x));
  etat.pos = ordre.indexOf(premier);
  etat.file.splice(etat.pos + 1, 0, ...garde);
  charger();
}
/** Bouton lecture d'une carte ou d'une page : reprend si c'est déjà ce qu'on écoute. */
export function basculerListe(l, contexte) {
  if (etat.contexte === contexte && courant() >= 0 && l.includes(courant())) basculer(); else lancer(l, undefined, contexte);
}
export function jouerDans(l, i, contexte) {
  if (i === courant() && etat.contexte === contexte) basculer(); else lancer(l, i, contexte);
}
export function basculer() {
  if (courant() < 0) { lancer(TOUS, undefined, 'collection'); return; }
  audio.paused ? demarrer() : audio.pause();
}

// Quand la source se termine, la lecture continue avec des titres proches
function prolonger() {
  if (etat.repeter || etat.pos < etat.file.length - 1) return;
  const style = titres[courant()].style, dejaLus = new Set(etat.file.slice(-12).map(e => e.i));
  const reste = melange(TOUS.filter(i => !dejaLus.has(i) && jouable(i)));
  etat.file.push(...[...reste.filter(i => titres[i].style === style), ...reste.filter(i => titres[i].style !== style)].slice(0, 10).map(i => entree(i, 'proche')));
}
export function suite(sens, auto = false) {
  if (!etat.file.length) return;
  if (auto && etat.repeter === 2) { audio.currentTime = 0; demarrer(); return; }
  if (sens < 0 && (audio.currentTime > 3 || (!etat.pos && !etat.repeter))) { avancer(0); return; }
  let p = etat.pos + sens;
  if (p >= etat.file.length) {
    const source = etat.source.length ? etat.source : TOUS, ordre = etat.alea ? melange(source) : source;
    etat.file = ordre.map(i => entree(i));
    p = 0;
  }
  if (p < 0) p = etat.file.length - 1;
  // Sans réseau, on passe les titres qui ne sont pas sur l'appareil
  if (!reseau()) {
    let n = etat.file.length;
    while (n-- && !jouable(etat.file[p].i)) p = (p + (sens < 0 ? -1 : 1) + etat.file.length) % etat.file.length;
    if (!jouable(etat.file[p].i)) { audio.pause(); dire('absent'); return; }
  }
  etat.pos = p;
  charger({ sens });
}
export function allerA(u) {
  const p = etat.file.findIndex(e => e.u === u);
  if (p < 0) return;
  if (p === etat.pos) { basculer(); return; }
  if (!jouable(etat.file[p].i)) { dire('absent'); return; }
  const sens = Math.sign(p - etat.pos);
  etat.pos = p;
  charger({ sens });
}
export function avancer(s) {
  if (courant() < 0) return;
  audio.currentTime = borne(s, 0, Math.max(0, duree() - .4));
  dire('temps');
}

/* ───────── File d'attente ───────── */
export const aSuivre = () => etat.file.slice(etat.pos + 1);
export function ajouterFile(is) {
  if (courant() < 0) { lancer(is, is[0], etat.contexte); return; }
  let p = etat.pos + 1;
  while (etat.file[p]?.sorte === 'main') p++;
  etat.file.splice(p, 0, ...is.map(i => entree(i, 'main')));
  dire('file'); sauver();
}
export function retirerFile(u) { etat.file = etat.file.filter((e, p) => p <= etat.pos || e.u !== u); prolonger(); dire('file'); sauver(); }
export function viderFile() { etat.file = etat.file.filter((e, p) => p <= etat.pos || e.sorte !== 'main'); prolonger(); dire('file'); sauver(); }
export function deplacerFile(u, avantU) {
  const e = etat.file.find(x => x.u === u);
  if (!e) return;
  const f = etat.file.filter(x => x.u !== u);
  let p = avantU === null ? f.length : f.findIndex(x => x.u === avantU);
  p = Math.max(p, etat.pos + 1);
  // Glissé parmi les titres ajoutés à la main, il en fait partie, et inversement
  e.sorte = f[p]?.sorte ?? f[p - 1]?.sorte ?? 'suite';
  f.splice(p, 0, e);
  etat.file = f;
  dire('file'); sauver();
}

/* ───────── Modes et volume ───────── */
export function changerAlea() {
  etat.alea = !etat.alea;
  memoire.ecrire('alea', etat.alea);
  if (courant() >= 0) {
    const ici = etat.file[etat.pos], main = aSuivre().filter(e => e.sorte === 'main');
    if (etat.alea) {
      const lus = etat.file.slice(0, etat.pos);
      const reste = melange(etat.source.filter(i => i !== ici.i && !lus.some(e => e.i === i)));
      etat.file = [...lus, ici, ...main, ...reste.map(i => entree(i))];
    } else {
      const p = etat.source.indexOf(ici.i);
      etat.file = p < 0 ? [ici, ...main, ...etat.source.map(i => entree(i))] : [...etat.source.slice(0, p).map(i => entree(i)), ici, ...main, ...etat.source.slice(p + 1).map(i => entree(i))];
      etat.pos = Math.max(0, p);
    }
    prolonger();
    dire('file'); sauver();
  }
  dire('modes');
}
export function changerRepeter() {
  etat.repeter = (etat.repeter + 1) % 3;
  memoire.ecrire('repeter', etat.repeter);
  if (courant() >= 0) {
    if (etat.repeter) etat.file = etat.file.filter((e, p) => p <= etat.pos || e.sorte !== 'proche');
    else prolonger();
    dire('file');
  }
  dire('modes');
}
export function changerVolume(v) { etat.volume = borne(Math.round(v), 0, 100); etat.muet = false; memoire.ecrire('volume', etat.volume); regler(); dire('volume'); }
export function changerMuet() { etat.muet = !etat.muet; regler(); dire('volume'); }

/* ───────── Événements audio ───────── */
const attendre = v => { if (etat.attente !== v) { etat.attente = v; dire('attente'); } };
audio.addEventListener('play', () => dire('lecture'));
audio.addEventListener('pause', () => { attendre(false); dire('lecture'); sauver(); });
audio.addEventListener('waiting', () => attendre(true));
for (const n of ['playing', 'canplay', 'error']) audio.addEventListener(n, () => attendre(false));
audio.addEventListener('timeupdate', () => {
  dire('temps');
  if (Date.now() - sauve > 5000) sauver();
});
audio.addEventListener('ended', () => suite(1, true));
audio.addEventListener('error', () => { if (audio.getAttribute('src')) { dire('panne'); dire('lecture'); } });

if ('mediaSession' in navigator) {
  const m = navigator.mediaSession, gerer = (a, f) => { try { m.setActionHandler(a, f); } catch { /* action inconnue du navigateur */ } };
  gerer('play', demarrer); gerer('pause', () => audio.pause());
  gerer('nexttrack', () => suite(1)); gerer('previoustrack', () => suite(-1));
  gerer('seekto', d => avancer(d.seekTime));
  gerer('seekforward', d => avancer(audio.currentTime + (d.seekOffset || 10)));
  gerer('seekbackward', d => avancer(audio.currentTime - (d.seekOffset || 10)));
  const position = () => {
    m.playbackState = joue() ? 'playing' : courant() >= 0 ? 'paused' : 'none';
    if (courant() >= 0) try { m.setPositionState({ duration: duree(), position: Math.min(duree(), audio.currentTime), playbackRate: 1 }); } catch { /* durée pas encore connue */ }
  };
  for (const n of ['play', 'pause', 'seeked', 'loadedmetadata']) audio.addEventListener(n, position);
}

/* ───────── Reprise à la prochaine visite ───────── */
let sauve = 0;
function sauver() {
  if (courant() < 0) return;
  sauve = Date.now();
  memoire.ecrire('reprise', { v: 2, t: Math.floor(audio.currentTime), pos: etat.pos, contexte: etat.contexte, file: etat.file.map(e => [titres[e.i].id, e.sorte]), source: etat.source.map(i => titres[i].id) });
}
addEventListener('pagehide', sauver);
export function reprendre() {
  const r = memoire.lire('reprise', null);
  if (r?.v !== 2) return false;
  const file = r.file.map(([id, sorte], p) => ({ e: parId.has(id) && entree(parId.get(id), sorte), p })).filter(x => x.e);
  const pos = file.findIndex(x => x.p === r.pos);
  if (pos < 0) return false;
  Object.assign(etat, { file: file.map(x => x.e), pos, contexte: r.contexte, source: r.source.map(id => parId.get(id)).filter(i => i !== undefined) });
  charger({ jouer: false, a: r.t });
  return true;
}
