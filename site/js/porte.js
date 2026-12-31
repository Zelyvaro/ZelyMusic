// Page de connexion, et photo du compte en haut de l'écran avec son menu.
import { $, el, icone, quand, melange, calme } from './base.js';
import { titres, TOUS, image, ARTISTE } from './donnees.js';
import { monCompte, estAdmin, connecter, deconnecter, saitConnecter } from './compte.js';
import { appli, LIENS } from './appli.js';
import { animer, annoncer } from './mouvement.js';
import { ouvrirMenu, fenetre } from './composants.js';

/* ───────── Page de connexion : le mur des pochettes, le nom, un bouton ───────── */
const G = [['#4285F4', 'M45.12 24.5c0-1.56-.14-3.06-.4-4.5H24v8.51h11.84c-.51 2.75-2.06 5.08-4.39 6.64v5.52h7.11c4.16-3.83 6.56-9.47 6.56-16.17z'], ['#34A853', 'M24 46c5.940 0 10.920-1.970 14.560-5.330l-7.110-5.520c-1.970 1.320-4.490 2.100-7.450 2.100-5.730 0-10.580-3.870-12.310-9.070H4.340v5.700C7.960 41.070 15.400 46 24 46z'], ['#FBBC05', 'M11.690 28.180C11.250 26.860 11 25.450 11 24s.25-2.860.69-4.180v-5.700H4.340C2.850 17.090 2 20.450 2 24c0 3.550.85 6.910 2.340 9.880l7.350-5.700z'], ['#EA4335', 'M24 10.750c3.230 0 6.130 1.110 8.410 3.290l6.310-6.310C34.910 4.180 29.930 2 24 2 15.400 2 7.960 6.930 4.340 14.120l7.350 5.700c1.730-5.200 6.580-9.070 12.310-9.070z']];
function logoGoogle() {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 48 48'); s.setAttribute('aria-hidden', 'true');
  for (const [c, d] of G) { const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('fill', c); p.setAttribute('d', d); s.append(p); }
  return s;
}
let porte = null;
export const porteOuverte = () => !!porte;
export function ouvrirPorte() {
  if (porte) return;
  const pochettes = melange(TOUS), erreur = el('p.porte-erreur', { role: 'alert' }), texte = el('span', { textContent: 'Continuer avec Google' });
  const bouton = !saitConnecter ? el('a.porte-google', { href: LIENS[appli.sorte] }, icone('garder'), 'Mettre à jour ZelyMusic') : el('button.porte-google', { onclick: () => { erreur.textContent = ''; bouton.classList.add('attend'); connecter(); } }, logoGoogle(), texte);
  porte = el('section.porte', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Connexion à ZelyMusic' },
    el('div.porte-mur', { 'aria-hidden': 'true' }, [0, 1, 2, 3, 4].map(r => { const l = pochettes.filter((_, k) => k % 5 === r); return el('div.mur-rang', { style: { '--r': r } }, [...l, ...l, ...l, ...l].map(i => el('img', { src: image(titres[i]), alt: '' }))); })),
    el('div.porte-corps', {}, el('p.porte-marque', {}, icone('logo'), 'ZelyMusic'), el('h1', { textContent: `Toute la musique de ${ARTISTE}` }), bouton, erreur));
  document.body.append(porte);
  $('app').inert = true;
  document.body.classList.add('porte-ouverte');
  bouton.focus({ preventScroll: true });
  porte.rater = m => { bouton.classList.remove('attend'); erreur.textContent = m; };
}
function fermerPorte() {
  if (!porte) return;
  const p = porte;
  porte = null;
  $('app').inert = false;
  document.body.classList.remove('porte-ouverte');
  p.inert = true;
  animer(p, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: calme.matches ? 'none' : 'scale(1.06)' }], { duration: 420, fill: 'forwards' }).fini.then(() => p.remove());
}
quand('connexion-ratee', m => { if (porte) porte.rater(m); else if (m) annoncer(m); });
// Revenu dans l'application sans s'être connecté : le bouton redevient libre
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(() => porte?.rater(''), 4000); });

/* ───────── Photo du compte ───────── */
export function avatar(nom, photo) {
  const a = el('span.avatar', { style: { '--t': [...nom].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 360, 7) } }, nom.trim()[0]?.toUpperCase() || '?');
  if (/^https:\/\//.test(photo)) a.append(el('img', { src: photo, alt: '', referrerpolicy: 'no-referrer', draggable: 'false', onerror: e => e.target.remove() }));
  return a;
}
function menuCompte(b) {
  const c = monCompte();
  ouvrirMenu(b, el('div.menu-tete', {}, avatar(c.nom, c.photo), el('span', {}, el('strong', { textContent: c.nom }))), [
    estAdmin() && { icone: 'stats', nom: 'Statistiques', faire: () => { location.hash = '#/stats'; } },
    { icone: 'personne', nom: ARTISTE, faire: () => { location.hash = '#/artiste'; } },
    { icone: 'sortie', nom: 'Se déconnecter', faire: () => fenetre('Se déconnecter ?', el('p', { textContent: c.nom }), f => [el('button.texte', { textContent: 'Annuler', onclick: f }), el('button.primaire', { textContent: 'Se déconnecter', onclick: () => { f(); deconnecter(); } })]) },
  ]);
}
/** En haut à gauche sur téléphone, en haut à droite sur PC : la photo du compte, ou le logo sans compte. */
export function insigne(classe = 'logo-page') {
  const c = monCompte();
  if (!c) return el('a.' + classe, { href: '#/artiste', 'aria-label': ARTISTE }, el('span', {}, icone('logo')));
  const b = el('button.' + classe + '.a-compte', { 'aria-label': `Compte de ${c.nom}`, 'data-bulle': c.nom, 'aria-haspopup': 'menu', onclick: () => menuCompte(b) }, avatar(c.nom, c.photo));
  return b;
}
export const poserInsignes = () => { for (const c of ['logo-page', 'haut-artiste']) for (const x of document.querySelectorAll('.' + c)) x.replaceWith(insigne(c)); };
quand('compte', () => { poserInsignes(); if (monCompte()) fermerPorte(); });
