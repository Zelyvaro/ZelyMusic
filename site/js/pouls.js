// Le pouls du site : l'énergie réelle du morceau (relief/<id>.bin, 16 bandes à 25 images/s), lue au temps exact de l'écoute.
// Une seule boucle anime tout ; elle dort dès que plus rien ne bouge.
import { calme, quand } from './base.js';
import { titres } from './donnees.js';
import { audio, courant, joue } from './lecteur.js';

export const BANDES = 16, IPS = 25;
const reliefs = new Map();
export function relief(i) {
  if (!reliefs.has(i)) {
    reliefs.set(i, null);
    fetch(`relief/${titres[i].id}.bin`).then(r => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
      .then(b => reliefs.set(i, new Uint8Array(b))).catch(() => setTimeout(() => reliefs.delete(i), 5000));
  }
  return reliefs.get(i);
}

export const son = { bandes: new Float32Array(BANDES), basses: 0, aigus: 0, energie: 0, joue: false };
const abonnes = new Set();
let marche = false, avant = 0, jusqua = 0;
export function chaqueImage(fn) { abonnes.add(fn); reveiller(400); return () => abonnes.delete(fn); }
export function reveiller(ms = 0) {
  jusqua = Math.max(jusqua, performance.now() + ms);
  if (!marche) { marche = true; avant = 0; requestAnimationFrame(tour); }
}

function tour(t) {
  const dt = avant ? Math.min(.05, (t - avant) / 1000) : .016;
  avant = t;
  const i = courant(), b = son.bandes;
  son.joue = joue();
  const d = i >= 0 && son.joue && !calme.matches ? relief(i) : null;
  let somme = 0;
  if (d) {
    // Interpolation entre deux images de relief pour rester fluide à 60 ou 144 Hz
    const f = audio.currentTime * IPS, n = Math.min(Math.floor(f), d.length / BANDES - 2), k = f - n;
    for (let j = 0; j < BANDES; j++) {
      const v = n < 0 ? 0 : (d[n * BANDES + j] * (1 - k) + d[(n + 1) * BANDES + j] * k) / 255;
      b[j] += (v - b[j]) * (v > b[j] ? Math.min(1, dt * 34) : Math.min(1, dt * 10));
      somme += b[j];
    }
  } else for (let j = 0; j < BANDES; j++) { b[j] *= Math.max(0, 1 - dt * 7); somme += b[j]; }
  const g = (b[0] + b[1] + b[2]) / 3, h = (b[8] + b[10] + b[12]) / 3;
  son.basses += (g - son.basses) * Math.min(1, dt * (g > son.basses ? 30 : 7));
  son.aigus += (h - son.aigus) * Math.min(1, dt * 8);
  son.energie = somme / BANDES;
  for (const fn of abonnes) fn(dt, t);
  if (son.joue || somme > .01 || t < jusqua) requestAnimationFrame(tour);
  else marche = false;
}
quand('lecture titre temps', () => reveiller(300));
document.addEventListener('visibilitychange', () => { if (!document.hidden) reveiller(300); });
