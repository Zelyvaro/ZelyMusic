// Lecteur plein écran : la pochette au centre, qu'on fait glisser pour changer de titre. La scène 3D s'active à la demande.
import { $, el, minutes, quand, dire, memoire, borne, mobile } from './base.js';
import { titres, image, ARTISTE } from './donnees.js';
import { audio, etat, courant, joue, duree, basculer, allerA, nomContexte } from './lecteur.js';
import { animer, voyager, remplacerTexte, POSE } from './mouvement.js';
import { barreLigne, pochette, peindreCoeurs, menuDe } from './composants.js';
import { creerScene } from './scene.js';
import { creerParoles, aParoles } from './paroles.js';

const plein = $('plein'), carrousel = $('plein-piste');
let scene, ligne = null, vu = -1, retour = null, enVol = null, en3d = false;
export const pleinOuvert = () => !plein.inert;

/* ───────── Pochettes : la précédente, celle en cours, la suivante ───────── */
const voisine = s => etat.file[etat.pos + s];
const page = (e, p) => el('div.plein-page', { style: { '--p': p } }, pochette(e.i, true));
const centrale = () => carrousel.querySelector('[data-ici] .pochette');
function poser() {
  carrousel.replaceChildren(...[-1, 0, 1].filter(s => voisine(s)).map(s => { const n = page(voisine(s), s); if (!s) n.dataset.ici = ''; return n; }));
}
function montrer(sens = 0, depart = 0) {
  const i = courant();
  if (i < 0) return;
  const t = titres[i], type = etat.contexte?.startsWith('titre:') || etat.contexte === 'recherche' ? 'Lecture depuis' : 'Lecture en cours';
  $('plein-type').textContent = type;
  $('plein-contexte').textContent = nomContexte();
  if (vu !== i) {
    plein.style.setProperty('--teinte', t.fond);
    remplacerTexte($('plein-titre'), t.titre, sens || 1); remplacerTexte($('plein-infos'), ARTISTE, sens || 1);
    $('plein-coeur').dataset.aimer = i;
    peindreCoeurs(plein);
  }
  vu = i;
  carrousel.style.setProperty('--dx', 0);
  poser();
  if (sens) animer(carrousel, [{ transform: `translateX(${sens * carrousel.clientWidth + depart}px)` }, { transform: 'none' }], { duration: 420, easing: POSE });
}

/* ───────── Gestes : à l'horizontale on change de titre, vers le bas on ferme ───────── */
let geste = null, elan = 0;
const tirer = dy => { plein.style.transform = `translateY(${dy}px)`; };
function lacherBas(dy, v) {
  if (dy > innerHeight * .22 || (v > .5 && dy > 40)) fermerPlein({ glisse: true });
  else { plein.style.transform = ''; animer(plein, [{ transform: `translateY(${Math.max(0, dy)}px)` }, { transform: 'none' }], { duration: 320, easing: POSE }); }
}
const zone = $('plein-scene');
zone.addEventListener('pointerdown', e => { if (!e.button) { geste = { x: e.clientX, y: e.clientY, t: e.timeStamp, axe: null, dx: 0 }; zone.setPointerCapture(e.pointerId); } });
zone.addEventListener('pointermove', e => {
  if (!geste) return;
  const dx = e.clientX - geste.x, dy = e.clientY - geste.y;
  if (!geste.axe && Math.hypot(dx, dy) > 7) geste.axe = e.pointerType !== 'mouse' && Math.abs(dy) > Math.abs(dx) ? 'y' : 'x';
  if (geste.axe === 'y') tirer(Math.max(0, dy));
  // Au bout de la file, la pochette résiste
  if (geste.axe === 'x') { geste.dx = voisine(-Math.sign(dx)) ? dx : dx * .25; carrousel.style.setProperty('--dx', geste.dx); }
});
const lacher = e => {
  if (!geste) return;
  const k = geste, v = (e.clientX - k.x) / Math.max(1, e.timeStamp - k.t);
  geste = null;
  if (k.axe === 'y') { lacherBas(e.clientY - k.y, (e.clientY - k.y) / Math.max(1, e.timeStamp - k.t)); return; }
  if (!k.axe) { if (e.type === 'pointerup' && e.target.closest('#plein-scene') && !mobile.matches) basculer(); return; }
  const cible = voisine(-Math.sign(k.dx));
  if (cible && e.type === 'pointerup' && (Math.abs(k.dx) > zone.clientWidth * .22 || (Math.abs(v) > .35 && Math.abs(k.dx) > 30))) { elan = k.dx; allerA(cible.u); }
  else { carrousel.style.setProperty('--dx', 0); animer(carrousel, [{ transform: `translateX(${k.dx}px)` }, { transform: 'none' }], { duration: 320, easing: POSE }); }
};
zone.addEventListener('pointerup', lacher);
zone.addEventListener('pointercancel', lacher);

/* ───────── Scène 3D ───────── */
const branche = () => scene?.source({ u: etat.file[etat.pos]?.u, temps: () => audio.currentTime, joue: joue() });
function mode3d(oui) {
  if (oui && scene === undefined) {
    scene = creerScene($('toile'), titres, {
      image, activer: basculer, survoler() {},
      choisir: e => { if (e.u !== etat.file[etat.pos]?.u) allerA(e.u); },
      vertical: { bouge: tirer, fin: lacherBas },
    });
  }
  en3d = oui && !!scene;
  if (en3d) modeParoles(false);
  plein.classList.toggle('en3d', en3d);
  $('plein-3d').setAttribute('aria-pressed', en3d);
  if (en3d && pleinOuvert()) { scene.definir(etat.file, etat.pos, true); branche(); scene.ouvrir(); scene.centre(true); }
  if (scene === null) $('plein-3d').hidden = true;
}
$('plein-3d').onclick = () => { mode3d(!en3d); memoire.ecrire('scene3d', en3d); if (en3d) memoire.ecrire('karaoke', false); };

/* ───────── Paroles : à côté de la pochette sur ordinateur, à sa place sur téléphone ───────── */
let texte = null;
function modeParoles(oui) {
  oui &&= aParoles(courant());
  if (oui && en3d) mode3d(false);
  plein.classList.toggle('enparoles', oui);
  $('plein-paroles').setAttribute('aria-pressed', oui);
  if (oui) texte ||= creerParoles($('plein-texte'));
  else { texte?.fermer(); texte = null; }
}
$('plein-paroles').onclick = () => {
  const oui = !texte, de = !mobile.matches && !en3d && centrale()?.getBoundingClientRect();
  modeParoles(oui);
  memoire.ecrire('karaoke', !!texte);
  if (texte) memoire.ecrire('scene3d', false);
  // La pochette glisse vers sa nouvelle place, les paroles arrivent en fondu
  const n = de ? centrale() : null, a = n?.getBoundingClientRect();
  if (a?.width) { plein.classList.add('passage'); animer(n, [{ transform: `translate(${de.x + de.width / 2 - a.x - a.width / 2}px,${de.y + de.height / 2 - a.y - a.height / 2}px) scale(${de.width / a.width})` }, { transform: 'none' }], { duration: 480, easing: POSE }).fini.then(() => plein.classList.remove('passage')); }
  if (texte) animer($('plein-texte'), [{ opacity: 0, transform: mobile.matches ? 'translateY(24px)' : 'translateX(32px)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: POSE });
};

/* ───────── Ouvrir et fermer ───────── */
export function ouvrirPlein(de) {
  if (pleinOuvert() || courant() < 0) return;
  retour = document.activeElement;
  plein.inert = false;
  plein.classList.add('ouvert');
  plein.classList.toggle('sonne', joue());
  ligne ||= barreLigne($('plein-onde'), { surGlisse: s => { $('plein-ecoule').textContent = minutes(s); } });
  document.body.classList.add('plein-ouvert');
  dire('plein', true);
  montrer();
  mode3d(memoire.lire('scene3d', false));
  modeParoles(!en3d && memoire.lire('karaoke', false));
  peindreTemps();
  if (mobile.matches) animer(plein, [{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: 420, easing: POSE });
  else {
    animer(plein, [{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' });
    if (!en3d) enVol = voyager(de, centrale(), { rayonDe: 4, duree: 520, arc: false });
  }
  reposer();
  $('plein-fermer').focus({ preventScroll: true });
}
export function fermerPlein({ glisse = false } = {}) {
  if (!pleinOuvert()) return;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  enVol?.remove();
  const bas = glisse || mobile.matches, dy = glisse ? new DOMMatrix(getComputedStyle(plein).transform).m42 : 0, de = en3d || bas ? null : centrale()?.getBoundingClientRect();
  plein.inert = true;
  document.body.classList.remove('plein-ouvert', 'repos');
  dire('plein', false);
  const fin = () => { if (plein.inert) { plein.classList.remove('ouvert'); plein.style.transform = ''; texte?.fermer(); texte = null; } plein.getAnimations().forEach(a => a.cancel()); };
  if (bas) animer(plein, [{ transform: `translateY(${dy}px)` }, { transform: 'translateY(100%)' }], { duration: 300, easing: 'cubic-bezier(.3,.6,.4,1)', fill: 'forwards' }).fini.then(fin);
  else {
    if (de) voyager(de, $('barre-image'), { rayonDe: 8, duree: 420, arc: false });
    animer(plein, [{ opacity: 1 }, { opacity: 0 }], { duration: 240, easing: 'ease', fill: 'forwards' }).fini.then(fin);
  }
  retour?.focus?.({ preventScroll: true });
}

/* ───────── L'interface s'efface pendant l'écoute, sur ordinateur ───────── */
let repos = 0;
function reposer() {
  document.body.classList.remove('repos');
  clearTimeout(repos);
  if (pleinOuvert() && !mobile.matches) repos = setTimeout(() => { if (joue() && pleinOuvert() && !ligne.glisse && !document.querySelector('.menu, .droite.ouverte') && !plein.querySelector(':focus-visible')) document.body.classList.add('repos'); }, 5000);
}
for (const n of ['pointermove', 'pointerdown', 'keydown']) addEventListener(n, () => { if (pleinOuvert()) reposer(); }, { passive: true });

function peindreTemps() {
  if (!pleinOuvert() || courant() < 0) return;
  ligne?.peindre();
  if (!ligne?.glisse) $('plein-ecoule').textContent = minutes(borne(audio.currentTime, 0, duree()));
  $('plein-total').textContent = minutes(duree());
}
quand('temps', peindreTemps);
quand('titre', ({ sens }) => {
  if (!pleinOuvert()) return;
  montrer(sens, elan);
  elan = 0;
  if (en3d) { scene.definir(etat.file, etat.pos); branche(); }
  if (texte && !aParoles(courant())) modeParoles(false); else if (!texte && !en3d && memoire.lire('karaoke', false)) modeParoles(true);
  peindreTemps();
});
quand('file', () => { if (!pleinOuvert()) return; if (!carrousel.getAnimations().length) poser(); if (en3d) scene.definir(etat.file, etat.pos); });
quand('lecture', () => { plein.classList.toggle('sonne', joue()); if (!pleinOuvert()) return; if (en3d) { branche(); if (joue()) scene.impulsion(); } reposer(); });

$('plein-fermer').onclick = () => fermerPlein();
$('plein-menu').onclick = e => menuDe(courant(), e.currentTarget, { source: etat.source, contexte: etat.contexte });
$('plein-ecran').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())?.catch(() => {});
if (!document.fullscreenEnabled) $('plein-ecran').hidden = true;
