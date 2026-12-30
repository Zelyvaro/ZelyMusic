// Tout ce qui bouge par réponse à un geste : vol des pochettes, titres qui changent, listes réordonnées, inclinaison.
import { $, el, calme, tactile, borne } from './base.js';
import { chaqueImage, son } from './pouls.js';

export const RESSORT = 'linear(0,.05,.171,.328,.493,.649,.784,.893,.974,1.03,1.064,1.08,1.083,1.078,1.067,1.053,1.04,1.027,1.016,1.007,1.001,.997,.994,.993,.995,1)';
export const POSE = 'linear(0,.051,.167,.308,.449,.576,.685,.774,.843,.895,.933,.96,.979,.991,.998,1.002,1.005,1.004,1.002,1)';
export const VIF = 'cubic-bezier(.16,1,.3,1)';
const linear = CSS.supports('transition-timing-function', 'linear(0, 1)');
const courbe = c => (linear ? c : VIF);
export function animer(e, images, options = {}) {
  const a = e.animate(images, { duration: 420, easing: VIF, fill: 'none', ...options, ...(options.easing ? { easing: courbe(options.easing) } : {}), ...(calme.matches ? { duration: 1, delay: 0 } : {}) });
  // Onglet en arrière-plan : les animations dorment, la suite ne doit pas attendre
  const { duration = 0, delay = 0 } = a.effect.getTiming();
  a.fini = Promise.race([a.finished.then(() => true, () => false), new Promise(f => setTimeout(f, duration + delay + 250, true))]);
  return a;
}

export const visible = r => r && r.width > 4 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;

/** Une pochette quitte sa place et se pose ailleurs, en courbe. `vers` reste caché pendant le vol. */
export function voyager(de, vers, { rayonDe = 8, duree = 620, arc = true, fini, montrer = true } = {}) {
  const a = de instanceof Element ? de.getBoundingClientRect() : de;
  const b = vers instanceof Element ? vers.getBoundingClientRect() : vers.cadre;
  if (calme.matches || !visible(a) || !visible(b)) { fini?.(); return null; }
  const modele = vers instanceof Element ? vers : vers.modele;
  const copie = modele.cloneNode(true);
  copie.removeAttribute('id');
  const rayon = vers instanceof Element ? parseFloat(getComputedStyle(vers).borderTopLeftRadius) || 0 : vers.rayon;
  const s = a.width / b.width, dx = a.left + a.width / 2 - b.left - b.width / 2, dy = a.top + a.height / 2 - b.top - b.height / 2;
  Object.assign(copie.style, { position: 'absolute', inset: 0, width: '100%', height: '100%', margin: 0, opacity: 1, transform: 'none', animation: 'none', visibility: 'visible' });
  const cadre = el('div.vol', { 'aria-hidden': 'true' }, copie);
  Object.assign(cadre.style, { left: b.left + 'px', top: b.top + 'px', width: b.width + 'px', height: b.height + 'px' });
  document.body.append(cadre);
  if (vers instanceof Element) vers.style.visibility = 'hidden';
  // Deux axes, deux courbes : la trajectoire s'arrondit toute seule
  animer(cadre, [{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: duree, easing: arc ? 'cubic-bezier(.5,0,.1,1)' : POSE });
  const vol = animer(copie, [{ transform: `translateX(${dx}px) scale(${s})`, borderRadius: rayonDe / s + 'px' }, { transform: 'none', borderRadius: rayon + 'px' }], { duration: duree, easing: arc ? 'cubic-bezier(.22,.9,.24,1)' : POSE });
  vol.fini.then(async () => {
    if (vers instanceof Element && montrer) vers.style.visibility = '';
    await fini?.();
    cadre.remove();
  });
  return cadre;
}

/** Remplace un texte : l'ancien sort, le nouveau entre, dans le sens de la lecture. */
export function remplacerTexte(hote, texte, sens = 1) {
  const avant = hote.querySelector('.txt:not(.sort)');
  if (avant?.textContent === texte) return;
  const neuf = el('span.txt', { textContent: texte });
  for (const x of hote.querySelectorAll('.sort')) x.remove();
  if (avant) {
    avant.classList.add('sort');
    avant.getAnimations().forEach(a => a.cancel());
    animer(avant, [{ transform: 'none', opacity: 1 }, { transform: `translateY(${-sens * 90}%)`, opacity: 0 }], { duration: 260, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' }).fini.then(() => avant.remove());
  }
  hote.append(neuf);
  if (avant) animer(neuf, [{ transform: `translateY(${sens * 100}%)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 480, delay: 90, fill: 'backwards' });
  setTimeout(() => defiler(hote, neuf), 700);
}
/** Titre trop long : il défile doucement, puis revient. */
function defiler(hote, txt) {
  const trop = txt.scrollWidth - hote.clientWidth;
  hote.classList.toggle('deborde', trop > 2);
  if (trop <= 2 || calme.matches || !txt.isConnected) return;
  const d = 3200 + trop * 42, k = 1200 / d;
  txt.animate([{ transform: 'none' }, { transform: 'none', offset: k }, { transform: `translateX(${-trop - 6}px)`, offset: 1 - k }, { transform: `translateX(${-trop - 6}px)` }], { duration: d, iterations: Infinity, direction: 'alternate', easing: 'linear' });
}

/** Réordonne sans saut : chaque élément glisse de son ancienne place à la nouvelle (clé : data-cle). */
export function flip(hote, changer) {
  const avant = new Map([...hote.querySelectorAll('[data-cle]')].map(e => [e.dataset.cle, e.getBoundingClientRect()]));
  changer();
  if (calme.matches) return;
  let n = 0;
  for (const e of hote.querySelectorAll('[data-cle]')) {
    const a = avant.get(e.dataset.cle), b = e.getBoundingClientRect();
    if (b.top > innerHeight || b.bottom < 0) continue;
    if (!a) animer(e, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: Math.min(n++, 10) * 22, fill: 'backwards' });
    else if (Math.abs(a.top - b.top) > 1 || Math.abs(a.left - b.left) > 1) animer(e, [{ transform: `translate(${a.left - b.left}px,${a.top - b.top}px)` }, { transform: 'none' }], { duration: 480, easing: POSE });
  }
}

export function eclater(b) {
  if (calme.matches) return;
  const c = b.getBoundingClientRect(), hote = el('div.eclats', { style: { left: c.left + c.width / 2 + 'px', top: c.top + c.height / 2 + 'px' } });
  document.body.append(hote);
  const fins = [];
  for (let k = 0; k < 12; k++) {
    const a = k / 12 * 360 + (k % 2) * 9, x = el('i');
    hote.append(x);
    fins.push(animer(x, [{ transform: `rotate(${a}deg) translateY(-9px) scaleY(.4)`, opacity: 1 }, { transform: `rotate(${a}deg) translateY(${k % 2 ? -22 : -32}px) scaleY(${k % 2 ? .5 : 1})`, opacity: 0 }], { duration: 560 }).fini);
  }
  const coeur = b.querySelector('svg');
  if (coeur) animer(coeur, [{ transform: 'scale(.4)' }, { transform: 'none' }], { duration: 620, easing: RESSORT });
  Promise.all(fins).then(() => hote.remove());
}

/* ───────── Pochettes qui s'inclinent sous la souris ───────── */
let incline = null;
document.addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse' || calme.matches) return;
  const c = e.target.closest?.('.carte, .incline');
  if (incline && incline !== c) { incline.style.setProperty('--rx', '0deg'); incline.style.setProperty('--ry', '0deg'); incline = null; }
  if (!c) return;
  incline = c;
  const p = c.querySelector('.pochette') || c, r = p.getBoundingClientRect();
  const x = borne((e.clientX - r.left) / r.width, 0, 1), y = borne((e.clientY - r.top) / r.height, 0, 1);
  c.style.setProperty('--ry', ((x - .5) * 13).toFixed(1) + 'deg');
  c.style.setProperty('--rx', ((.5 - y) * 13).toFixed(1) + 'deg');
  c.style.setProperty('--lx', (x * 100).toFixed(0) + '%');
  c.style.setProperty('--ly', (y * 100).toFixed(0) + '%');
}, { passive: true });

/* ───────── Bulles des boutons ───────── */
let bulle = null, attente = 0;
function cacherBulle() { clearTimeout(attente); if (bulle) { const b = bulle; bulle = null; animer(b, [{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards' }).fini.then(() => b.remove()); } }
function montrerBulle(b) {
  const texte = b.dataset.bulle || b.getAttribute('aria-label');
  if (!texte || !b.isConnected) return;
  const n = el('div.bulle', { 'aria-hidden': 'true' }, texte, b.dataset.touche ? el('kbd', { textContent: b.dataset.touche }) : null);
  document.body.append(n);
  const r = b.getBoundingClientRect(), w = n.offsetWidth, h = n.offsetHeight, dessus = r.top > h + 18;
  n.style.left = borne(r.left + r.width / 2 - w / 2, 8, innerWidth - w - 8) + 'px';
  n.style.top = (dessus ? r.top - h - 8 : r.bottom + 8) + 'px';
  animer(n, [{ opacity: 0, transform: `translateY(${dessus ? 6 : -6}px) scale(.94)` }, { opacity: 1, transform: 'none' }], { duration: 260 });
  bulle = n;
}
if (!tactile.matches) {
  document.addEventListener('pointerover', e => {
    const b = e.target.closest?.('[data-bulle], .rond[aria-label]');
    if (b && b.contains(e.relatedTarget)) return;
    cacherBulle();
    if (b && !b.disabled) attente = setTimeout(montrerBulle, 420, b);
  });
  for (const n of ['pointerdown', 'keydown', 'wheel', 'blur']) addEventListener(n, cacherBulle, { passive: true, capture: true });
}

/* ───────── Égaliseurs, logo et halos suivent le son ───────── */
let barres = [], logos = [], halos = [], boutons = [];
/** À rappeler quand le contenu affiché change. */
export function recenser() {
  barres = [...document.querySelectorAll('.joue .eq i')];
  logos = [...document.querySelectorAll('.logo-vif')].map(l => [...l.querySelectorAll('g[data-b]')]);
  halos = [...document.querySelectorAll('.halo')];
  boutons = [...document.querySelectorAll('.jouer.grand.joue .onde-son')];
}
const BANDE_EQ = [1, 5, 9, 3];
chaqueImage(() => {
  if (calme.matches) return;
  const b = son.bandes;
  for (let k = 0; k < barres.length; k++) barres[k].style.transform = `scaleY(${(.18 + b[BANDE_EQ[k & 3]] * .82).toFixed(3)})`;
  for (const l of logos) for (let k = 0; k < l.length; k++) {
    // Au repos la barre est entière ; avec le son, elle respire autour du Z
    const v = 1 - son.energie * .5 + b[k * 2 + 1] * .62 * (son.energie > .01 ? 1 : 0);
    l[k].style.transform = `scaleY(${borne(v, .45, 1.18).toFixed(3)})`;
  }
  for (const h of halos) { h.style.transform = `scale(${(1 + son.basses * .16).toFixed(3)})`; h.style.opacity = (.42 + son.basses * .5).toFixed(3); }
  for (const h of boutons) h.style.transform = `scale(${(1 + son.basses * .34).toFixed(3)})`;
});

/* ───────── Annonces ───────── */
let minuterie = 0;
export function annoncer(texte, action) {
  const a = $('annonce');
  a.replaceChildren(el('span', { textContent: texte }), ...(action ? [el('button', { textContent: action.nom, onclick: () => { a.classList.remove('la'); action.faire(); } })] : []));
  a.classList.add('la');
  clearTimeout(minuterie);
  minuterie = setTimeout(() => a.classList.remove('la'), 2800);
}
