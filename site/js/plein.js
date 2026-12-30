// Lecteur plein écran : la scène 3D, le titre dont chaque lettre suit une bande de fréquences, et les commandes.
import { $, el, calme, mobile, minutes, quand, dire } from './base.js';
import { titres, image, genre, ARTISTE } from './donnees.js';
import { audio, etat, courant, joue, duree, basculer, allerA, nomContexte } from './lecteur.js';
import { animer, voyager, POSE, VIF } from './mouvement.js';
import { barreOnde, pochette, peindreCoeurs } from './composants.js';
import { creerScene } from './scene.js';

const plein = $('plein');
let scene = null, essaye = false, onde = null, lettres = [], naissance = 0, vu = -1, retour = null, enVol = null;
export const pleinOuvert = () => !plein.inert;

/* ───────── Titre ───────── */
const mesure = document.createElement('canvas').getContext('2d');
function composer() {
  if (vu < 0) return;
  const h = $('plein-titre'), t = titres[vu].titre, dispo = h.clientWidth, max = mobile.matches ? 46 : Math.min(innerHeight * .15, 124);
  if (!dispo) return;
  mesure.font = '800 100px Outfit';
  const taille = x => dispo / (mesure.measureText(x).width * .985) * 100;
  let lignes = [t], s = Math.min(taille(t), max);
  if (s < max * .72 && t.includes(' ')) {
    const mots = t.split(' ');
    let mieux = null;
    for (let k = 1; k < mots.length; k++) { const l = [mots.slice(0, k).join(' '), mots.slice(k).join(' ')], v = Math.min(...l.map(taille)); if (!mieux || v > mieux.v) mieux = { l, v }; }
    if (Math.min(mieux.v, max * .86) > s) { lignes = mieux.l; s = Math.min(mieux.v, max * .86); }
  }
  h.style.fontSize = s.toFixed(1) + 'px';
  h.setAttribute('aria-label', t);
  lettres = [];
  h.replaceChildren(...lignes.map(l => el('span.ligne', { 'aria-hidden': 'true' }, l.split(' ').flatMap((mot, m) => [m ? ' ' : null, el('span.mot', {}, [...mot].map(c => { const x = el('span', { textContent: c }); lettres.push(x); return x; }))]))));
  if (!calme.matches && scene) for (const x of lettres) x.style.transform = 'scaleY(0)';
}
function animerTitre(bandes) {
  if (calme.matches) return;
  const t = performance.now() - naissance, n = Math.max(1, lettres.length - 1);
  for (let k = 0; k < lettres.length; k++) {
    const p = Math.min(1, Math.max(0, (t - 90 - k * 20) / 600)), r = 1 - (1 - p) ** 4;
    const v = (p < 1 ? r * (1 + .2 * Math.sin(p * Math.PI)) : 1) * (1 + bandes[Math.round(k / n * 11)] * .34);
    if (Math.abs(v - (lettres[k].v ?? -1)) > .003) { lettres[k].v = v; lettres[k].style.transform = `scaleY(${v.toFixed(3)})`; }
  }
}
function montrer(i) {
  if (i < 0) return;
  $('plein-contexte').textContent = nomContexte();
  if (vu === i) return;
  vu = i;
  naissance = performance.now();
  plein.style.setProperty('--teinte', titres[i].couleur);
  $('plein-infos').textContent = `${ARTISTE}, ${genre(i)}`;
  $('plein-secours').src = image(titres[i]);
  $('plein-coeur').dataset.aimer = i;
  peindreCoeurs(plein);
  composer();
}

/* ───────── Ouvrir et fermer ───────── */
function preparer() {
  if (essaye) return;
  essaye = true;
  scene = creerScene($('toile'), titres, {
    image,
    choisir: e => { if (e.u !== etat.file[etat.pos]?.u) allerA(e.u); },
    survoler: e => montrer(e.i),
    activer: basculer,
    vertical: {
      bouge(dy) { plein.style.transition = 'none'; plein.style.transform = `translateY(${dy}px)`; },
      fin(dy, v) {
        plein.style.transition = '';
        if (dy > innerHeight * .22 || (v > .5 && dy > 40)) fermerPlein({ glisse: true });
        else { plein.style.transform = ''; animer(plein, [{ transform: `translateY(${Math.max(0, dy)}px)` }, { transform: 'none' }], { duration: 420, easing: POSE }); }
      },
    },
  });
  document.body.classList.toggle('sans-gl', !scene);
  scene?.chaqueImage(animerTitre);
  onde = barreOnde($('plein-onde'), { ouverte: true, surGlisse: s => { $('plein-ecoule').textContent = minutes(s); } });
  new ResizeObserver(composer).observe(plein);
}
const branche = () => scene?.source({ u: etat.file[etat.pos]?.u, temps: () => audio.currentTime, joue: joue() });

export async function ouvrirPlein(de) {
  if (pleinOuvert() || courant() < 0) return;
  retour = document.activeElement;
  plein.inert = false;
  plein.classList.add('ouvert');
  preparer();
  document.body.classList.add('plein-ouvert');
  dire('plein', true);
  vu = -1;
  await document.fonts.load('800 100px Outfit').catch(() => {});
  montrer(courant());
  onde.peindre(); peindreTemps();
  animer(plein, [{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' });
  animer($('plein-bas'), [{ transform: 'translateY(60px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 760, delay: 140, fill: 'backwards', easing: VIF });
  if (scene) {
    scene.definir(etat.file, etat.pos, true);
    branche();
    scene.ouvrir();
    const cadre = scene.cadre();
    scene.centre(false);
    const pret = scene.prete();
    enVol = voyager(de, { cadre, modele: pochette(courant(), true), rayon: cadre.width * .035 }, {
      rayonDe: 6, duree: 700, fini: async () => { await pret; scene.centre(true); await new Promise(f => setTimeout(f, 60)); enVol = null; },
    });
  }
  reposer();
  $('plein-fermer').focus({ preventScroll: true });
}
export function fermerPlein({ glisse = false, vers } = {}) {
  if (!pleinOuvert()) return;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  enVol?.remove();
  const cible = vers || [$('mini-image'), $('barre-image')].find(x => x.offsetParent) || $('barre-image');
  const dy = glisse ? new DOMMatrix(getComputedStyle(plein).transform).m42 : 0;
  plein.inert = true;
  document.body.classList.remove('plein-ouvert', 'repos');
  dire('plein', false);
  const fin = () => { plein.classList.remove('ouvert'); plein.style.transform = ''; };
  if (glisse) animer(plein, [{ transform: `translateY(${dy}px)` }, { transform: 'translateY(100%)' }], { duration: 300, easing: 'cubic-bezier(.3,.6,.4,1)', fill: 'forwards' }).fini.then(function () { fin(); plein.getAnimations().forEach(a => a.cancel()); });
  else {
    if (scene) { const c = scene.cadre(); scene.centre(false); voyager(c, cible, { rayonDe: c.width * .035, duree: 560, arc: false }); }
    animer(plein, [{ opacity: 1 }, { opacity: 0 }], { duration: 320, easing: 'ease', fill: 'forwards' }).fini.then(() => { if (plein.inert) fin(); plein.getAnimations().forEach(a => a.cancel()); });
  }
  retour?.focus?.({ preventScroll: true });
}

/* ───────── L'interface s'efface pendant l'écoute ───────── */
let repos = 0;
function reposer() {
  document.body.classList.remove('repos');
  clearTimeout(repos);
  if (pleinOuvert()) repos = setTimeout(() => { if (joue() && pleinOuvert() && !onde.glisse && !document.querySelector('.menu, .droite.ouverte') && !plein.querySelector(':focus-visible')) document.body.classList.add('repos'); }, 5000);
}
for (const n of ['pointermove', 'pointerdown', 'keydown']) addEventListener(n, () => { if (pleinOuvert()) reposer(); }, { passive: true });

function peindreTemps() {
  if (!pleinOuvert() || courant() < 0) return;
  onde?.peindre();
  if (!onde?.glisse) $('plein-ecoule').textContent = minutes(audio.currentTime);
  $('plein-total').textContent = minutes(duree());
}
quand('temps', peindreTemps);
quand('titre file', () => { if (!pleinOuvert()) return; scene?.definir(etat.file, etat.pos); branche(); montrer(courant()); peindreTemps(); });
quand('lecture', () => { if (!pleinOuvert()) return; branche(); if (joue()) scene?.impulsion(); reposer(); });

$('plein-fermer').onclick = () => fermerPlein();
$('plein-ecran').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())?.catch(() => {});
if (!document.fullscreenEnabled) $('plein-ecran').hidden = true;
