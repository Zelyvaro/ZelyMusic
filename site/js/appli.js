// Applications Windows et Android : elles ouvrent ce même site. Ici, la page parle à la fenêtre ou au téléphone ; sur le web, elle propose de les installer.
import { $, el, icone, quand, dire } from './base.js';
import { titres, image, ARTISTE } from './donnees.js';
import { audio, courant, joue, duree, suite, basculer, avancer, nomContexte } from './lecteur.js';
import { annoncer } from './mouvement.js';

const web = window.chrome?.webview, tel = window.ZelyAndroid;
/** { sorte: 'windows' | 'android', version } dans une application, null sur le web. */
export const appli = window.zelyAppli || (tel ? { sorte: 'android', version: tel.version() } : null);
export const envoyer = (quoi, infos = {}) => (web ? web.postMessage({ quoi, ...infos }) : tel?.recevoir(JSON.stringify({ quoi, ...infos })));

const FICHIERS = 'https://github.com/Zelyvaro/ZelyMusic/releases/latest/download/';
export const LIENS = { windows: FICHIERS + 'ZelyMusic-Setup.exe', android: FICHIERS + 'ZelyMusic.apk' };
/** L'application qui correspond à cet appareil, ou null. */
export const proposee = appli ? null : /Android/.test(navigator.userAgent) ? 'android' : /Windows NT/.test(navigator.userAgent) ? 'windows' : null;
export const boutonInstaller = classe => (proposee ? el('a' + classe, { href: LIENS[proposee], download: '' }, icone('garder'), el('span', { textContent: 'Installer l’application' })) : null);

const racine = document.documentElement;
if (appli) racine.classList.add('appli', 'appli-' + appli.sorte);
else if (proposee) document.querySelector('.haut-artiste').before(boutonInstaller('.installer'));

/* ───────── Ce qui joue, pour les commandes du système ───────── */
function raconter() {
  const i = courant();
  if (i < 0) return;
  envoyer('lecture', { titre: titres[i].titre, par: ARTISTE, contexte: nomContexte(), joue: joue(), position: audio.currentTime || 0, duree: duree() });
}
let dessinee = -1;
/** La pochette part en image toute faite : le téléphone l'affiche aussi sans réseau. */
async function montrer(i) {
  if (dessinee === i) return;
  dessinee = i;
  const im = new Image();
  im.src = image(titres[i]);
  await im.decode().catch(() => {});
  if (dessinee !== i || !im.naturalWidth) return;
  const c = el('canvas', { width: 334, height: 334 });
  c.getContext('2d').drawImage(im, 0, 0, 334, 334);
  envoyer('pochette', { image: c.toDataURL('image/jpeg', .88).split(',')[1] });
}

/* ───────── Mise à jour de l'application ───────── */
let carte = null;
function mettreAJour({ etat, version, part = 0 }) {
  if (etat === 'echec' || etat === 'rien') { carte?.remove(); carte = null; if (etat === 'echec') annoncer('Mise à jour impossible pour le moment'); return; }
  if (!carte) { carte = el('div.maj', { role: 'status' }, el('strong'), el('span.maj-piste', {}, el('i')), el('div.maj-bas', {}, el('button.texte', { textContent: 'Plus tard', onclick: () => { carte.remove(); carte = null; } }), el('button.maj-poser', { textContent: 'Installer', onclick: () => envoyer('installer') }))); document.body.append(carte); }
  carte.dataset.etat = etat;
  carte.firstChild.textContent = etat === 'cours' ? `Téléchargement de ZelyMusic ${version}` : etat === 'pose' ? `Installation de ZelyMusic ${version}` : `ZelyMusic ${version} est prêt`;
  carte.querySelector('i').style.transform = `scaleX(${etat === 'cours' ? part : 1})`;
}

if (appli) {
  quand('titre', ({ i }) => { raconter(); if (tel) montrer(i); });
  quand('lecture', raconter);
  for (const n of ['seeked', 'loadedmetadata', 'playing', 'waiting']) audio.addEventListener(n, raconter);
  addEventListener('appli', ({ detail: d }) => ({
    lire: () => { if (!joue()) basculer(); }, pause: () => audio.pause(), basculer,
    suivant: () => suite(1), precedent: () => suite(-1), aller: () => avancer(d.a),
    retour: () => dire('retour'),
    maj: () => mettreAJour(d), faite: () => annoncer(`Mis à jour : ${d.de} → ${d.vers}`), jeu: () => annoncer('Un jeu est ouvert, réessaie après'),
    fenetre: () => { racine.classList.toggle('agrandie', d.agrandie); $('cadre-taille')?.setAttribute('aria-label', d.agrandie ? 'Restaurer' : 'Agrandir'); },
    marges: () => poserMarges(d),
  })[d.quoi]?.());
}
function poserMarges({ haut, bas }) { racine.style.setProperty('--haut-tel', haut + 'px'); racine.style.setProperty('--sur', bas + 'px'); }

if (tel) {
  poserMarges(JSON.parse(tel.marges()));
  // Le partage d'Android remplace celui du navigateur, absent ici
  navigator.share = async ({ title, url }) => envoyer('partager', { titre: title, url });
}

/* ───────── Fenêtre Windows : la barre du haut la déplace, et porte ses trois boutons ───────── */
if (appli?.sorte === 'windows') {
  const trait = d => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(s.namespaceURI, 'path'); s.setAttribute('viewBox', '0 0 10 10'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', d); s.append(p); return s; };
  const bouton = (nom, quoi, ...traits) => el('button', { id: 'cadre-' + quoi, 'aria-label': nom, tabindex: -1, onclick: () => envoyer(quoi) }, traits);
  document.body.append(el('div.cadre-win', {}, bouton('Réduire', 'reduire', trait('M0 5.500h10')), bouton('Agrandir', 'taille', trait('M.5.5h9v9h-9z'), trait('M2.500 2.500v-2h7v7h-2M.5 2.500h7v7h-7z')), bouton('Fermer', 'fermer', trait('M0 0l10 10M10 0L0 10'))));
  document.addEventListener('mousedown', e => {
    if (e.button || !e.target.closest('.tete, .plein-haut, .porte') || e.target.closest('a, button, input, label, .champ, .porte-corps')) return;
    envoyer(e.detail === 2 ? 'taille' : 'deplacer');
  });
  addEventListener('contextmenu', e => { if (!e.target.closest('input, textarea')) e.preventDefault(); });
}
if (appli) envoyer('pret');
