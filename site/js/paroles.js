// Paroles en karaoké : paroles/<id>.json donne le début et la fin de chaque mot, calés sur la voix par paroles.py.
import { el, borne, calme, fonce, quand } from './base.js';
import { titres } from './donnees.js';
import { audio, courant, joue, avancer, basculer } from './lecteur.js';
import { chaqueImage, reveiller } from './pouls.js';

const textes = new Map(), vues = new Set();
export const aParoles = i => i >= 0 && !!titres[i].paroles;
function charger(i) {
  if (!textes.has(i)) textes.set(i, fetch(`paroles/${titres[i].id}.json`).then(r => (r.ok ? r.json() : Promise.reject(r.status))).catch(() => { textes.delete(i); return null; }));
  return textes.get(i);
}
/** Teinte de la pochette, à la clarté où le blanc et les lignes sombres se lisent tous les deux. */
function teinte(hex) {
  const [h, s] = fonce(hex).match(/[\d.]+/g).map(Number), S = s / 100;
  const lum = l => {
    const c = k => { const m = (k + h / 30) % 12, v = l - S * Math.min(l, 1 - l) * Math.max(-1, Math.min(m - 3, 9 - m, 1)); return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
    return .2126 * c(0) + .7152 * c(8) + .0722 * c(4);
  };
  let l = .15;
  while (lum(l) < .175 && l < .8) l += .005;
  return `hsl(${h} ${s}% ${(l * 100).toFixed(1)}%)`;
}
const PAUSE = 5, AVANCE = .12; // silence qui mérite les trois points ; la ligne s'allume juste avant la voix

/** Pose les paroles du titre en cours dans hote ; elles suivent la lecture jusqu'à fermer(). */
export function creerParoles(hote) {
  const liste = el('div.paroles', { tabindex: '-1' }), suivre = el('button.paroles-suivre', { textContent: 'Synchroniser', hidden: true, onclick: () => { libre = false; suivre.hidden = true; centrer(); } });
  hote.append(liste, suivre);
  let lignes = [], ici = -2, libre = false, titre = -1, vivant = true;

  function centrer(doux = true) {
    const l = lignes[Math.max(0, ici)];
    if (l) liste.scrollTo({ top: l.n.offsetTop - liste.clientHeight * .4 + l.n.offsetHeight / 2, behavior: doux && !calme.matches ? 'smooth' : 'auto' });
  }
  const lacher = () => { if (lignes.length) { libre = true; suivre.hidden = false; } };
  liste.addEventListener('wheel', lacher, { passive: true });
  liste.addEventListener('touchmove', lacher, { passive: true });

  const pause = (t, fin) => ({ t, fin, mots: [], n: el('div.parole.pause', { 'aria-hidden': 'true' }, el('i'), el('i'), el('i')) });
  function poser(texte) {
    lignes = []; ici = -2; libre = false; suivre.hidden = true;
    let avant = 0;
    for (const l of texte || []) {
      const t = l[0][0], mots = l.map(([a, b, m]) => ({ a, b, k: -1, n: el('span', { textContent: m }) }));
      if (t - avant > PAUSE) lignes.push(pause(avant ? avant + .4 : 0, t - .5));
      lignes.push({ t, fin: l.at(-1)[1], mots, n: el('button.parole', { onclick: () => { libre = false; suivre.hidden = true; avancer(t); if (!joue()) basculer(); } }, mots.flatMap((m, k) => (k ? [' ', m.n] : [m.n]))) });
      avant = l.at(-1)[1];
    }
    liste.replaceChildren(...(lignes.length ? lignes.map(l => l.n) : [el('p.rien', { textContent: titre < 0 ? 'Aucune lecture en cours' : 'Pas de paroles pour ce titre' })]));
    liste.scrollTop = 0;
    peindre();
  }
  function peindre() {
    if (!lignes.length || !hote.clientHeight) return;
    const T = audio.currentTime;
    let k = -1;
    while (k + 1 < lignes.length && lignes[k + 1].t <= T + AVANCE) k++;
    if (k !== ici) {
      const premier = ici === -2;
      ici = k;
      lignes.forEach((l, j) => { l.n.classList.toggle('passee', j < k); l.n.classList.toggle('ici', j === k); if (j !== k) for (const m of l.mots) if (m.k !== -1) { m.k = -1; m.n.style.removeProperty('--k'); } });
      if (!libre) centrer(!premier);
    }
    const l = lignes[k];
    if (!l) return;
    for (const m of l.mots) {
      const v = Math.round(borne((T - m.a + .03) / Math.max(.12, m.b - m.a), 0, 1) * 200) / 200;
      if (v !== m.k) { m.k = v; m.n.style.setProperty('--k', v); }
    }
    if (l.n.classList.contains('pause')) l.n.style.setProperty('--k', borne((T - l.t) / Math.max(.1, l.fin - l.t), 0, 1).toFixed(3));
  }
  function changer() {
    const i = courant();
    if (i === titre && i >= 0) return;
    titre = i;
    if (i >= 0) (hote.closest('.plein') || hote).style.setProperty('--fond', teinte(titres[i].couleur));
    if (!aParoles(i)) { poser(null); return; }
    lignes = []; liste.replaceChildren();
    charger(i).then(t => { if (vivant && titre === i) poser(t); });
  }
  const taille = new ResizeObserver(() => { if (!libre && ici !== -2) centrer(false); else peindre(); });
  taille.observe(liste);
  const v = { peindre, changer, fermer() { vivant = false; vues.delete(v); taille.disconnect(); hote.replaceChildren(); } };
  vues.add(v);
  changer();
  reveiller(300);
  return v;
}
chaqueImage(() => { for (const v of vues) v.peindre(); });
quand('titre', () => { for (const v of vues) v.changer(); });
