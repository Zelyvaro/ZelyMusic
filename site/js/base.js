// Petits outils partagés par tous les modules.
export const $ = id => document.getElementById(id);
export const calme = matchMedia('(prefers-reduced-motion: reduce)');
export const tactile = matchMedia('(hover: none)');
export const mobile = matchMedia('(max-width: 819px)');

export const memoire = {
  lire(k, d) { try { return JSON.parse(localStorage.getItem('zelymusic.' + k)) ?? d; } catch { return d; } },
  ecrire(k, v) { try { localStorage.setItem('zelymusic.' + k, JSON.stringify(v)); } catch { /* stockage refusé */ } },
  oublier(k) { try { localStorage.removeItem('zelymusic.' + k); } catch { /* stockage refusé */ } },
};

const oreilles = new Map();
export function quand(noms, fn) { for (const n of noms.split(' ')) { if (!oreilles.has(n)) oreilles.set(n, []); oreilles.get(n).push(fn); } }
export function dire(nom, info) { for (const fn of oreilles.get(nom) || []) fn(info); }

/** el('button.rond', { onclick, data: { titre: 3 }, style: { color } }, ...enfants) */
export function el(nom, props = {}, ...enfants) {
  const [balise, ...classes] = nom.split('.');
  const e = document.createElement(balise);
  if (balise === 'button') e.type = 'button';
  if (classes.length) e.className = classes.join(' ');
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'data') Object.assign(e.dataset, v);
    else if (k === 'style') for (const [p, x] of Object.entries(v)) p.startsWith('--') ? e.style.setProperty(p, x) : (e.style[p] = x);
    else if (k.startsWith('on') || k === 'textContent' || k === 'value') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...enfants.flat().filter(x => x !== null && x !== undefined && x !== false));
  return e;
}
const SVG = 'http://www.w3.org/2000/svg';
export function icone(nom, classe) {
  const s = document.createElementNS(SVG, 'svg'), u = document.createElementNS(SVG, 'use');
  u.setAttribute('href', '#i-' + nom);
  s.setAttribute('aria-hidden', 'true');
  if (classe) s.setAttribute('class', classe);
  s.append(u);
  return s;
}
export const changerIcone = (hote, nom) => hote.querySelector('use').setAttribute('href', '#i-' + nom);

export const minutes = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const dureeLongue = s => { const m = Math.round(s / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; };
export const combien = n => `${n} titre${n > 1 ? 's' : ''}`;
export const nu = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’'\-,.&]/g, ' ').toLowerCase().replace(/\s+/g, ' ').trim();
/** Même couleur, assez profonde pour porter du texte blanc. */
export function fonce(hex, L = .3) {
  const [r, v, b] = [1, 3, 5].map(k => parseInt(hex.slice(k, k + 2), 16) / 255), M = Math.max(r, v, b), m = Math.min(r, v, b), d = M - m, l = (M + m) / 2;
  const h = !d ? 0 : M === r ? ((v - b) / d + 6) % 6 : M === v ? (b - r) / d + 2 : (r - v) / d + 4, s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  return `hsl(${Math.round(h * 60)} ${Math.round(Math.min(.72, s < .12 ? s : Math.max(.5, s)) * 100)}% ${Math.round(Math.min(l, L) * 100)}%)`;
}
export const borne = (v, a, b) => Math.min(b, Math.max(a, v));
export const melange = l => { l = [...l]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
