import { creerScene } from './scene.js';

const $ = id => document.getElementById(id);
const calme = matchMedia('(prefers-reduced-motion: reduce)');
const memoire = {
  lire(k, d) { try { return JSON.parse(localStorage.getItem('zelymusic.' + k)) ?? d; } catch { return d; } },
  ecrire(k, v) { try { localStorage.setItem('zelymusic.' + k, JSON.stringify(v)); } catch { /* stockage refusé */ } },
};
const el = (nom, props = {}, ...enfants) => {
  const e = document.createElement(nom);
  for (const [k, v] of Object.entries(props)) k in e && k !== 'style' ? (e[k] = v) : e.setAttribute(k, v);
  e.append(...enfants);
  return e;
};
const icone = (nom, classe) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  u.setAttribute('href', '#i-' + nom); s.setAttribute('aria-hidden', 'true');
  if (classe) s.setAttribute('class', classe);
  s.append(u);
  return s;
};
const minutes = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const nu = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ').toLowerCase();
const image = (t, petite) => `covers/${t.id}${petite ? '-s' : ''}.webp`;
const melange = l => { l = [...l]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };

const { styles, titres } = await fetch('catalogue.json').then(r => r.json());
const parId = new Map(titres.map((t, i) => [t.id, i]));
const nomStyle = new Map(styles.map(s => [s.id, s.nom]));
const TOUS = titres.map((_, i) => i);

function formeOnde(t) {
  const n = t.onde.length, s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', `0 0 ${n * 2} 100`); s.setAttribute('preserveAspectRatio', 'none'); s.setAttribute('aria-hidden', 'true');
  const d = t.onde.map((v, i) => `M${i * 2 + 1} ${50 - v / 2}V${50 + v / 2}`).join('');
  for (const c of ['reste', 'joue']) { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); p.setAttribute('class', c); s.append(p); }
  return s;
}

/* ───────── Lecture ───────── */
const audio = $('audio');
const etat = {
  i: -1, file: [], pos: -1, source: [],
  alea: memoire.lire('alea', false), repeter: memoire.lire('repeter', 0),
  volume: memoire.lire('volume', 80), muet: false,
  favoris: new Set(memoire.lire('favoris', []).filter(id => parId.has(id))),
};
let scene = null, glisse = false;

function regler() {
  const g = etat.i >= 0 ? 10 ** (titres[etat.i].gain / 20) : 1;
  audio.volume = Math.min(1, (etat.volume / 100) ** 1.7 * g);
  audio.muted = etat.muet;
}
function charger(i, { jouer = true, a = 0 } = {}) {
  const change = etat.i !== i;
  etat.i = i;
  const t = titres[i];
  if (change || !audio.src) audio.src = `audio/${t.id}.mp3`;
  regler();
  if (a) audio.addEventListener('loadedmetadata', () => { audio.currentTime = a; }, { once: true });
  else if (!change) audio.currentTime = 0;
  scene?.source({ i, temps: () => audio.currentTime, joue: !audio.paused });
  scene?.aller(i);
  if (!scene) montrer(i);
  peindreBarre();
  if (jouer) audio.play().catch(e => { if (e.name === 'NotAllowedError') peindreLecture(); });
}
function lancer(liste, i) {
  etat.source = liste;
  etat.file = etat.alea ? [i, ...melange(liste.filter(x => x !== i))] : [...liste];
  etat.pos = etat.file.indexOf(i);
  charger(i);
  peindreFile();
}
function suite(sens, auto = false) {
  if (!etat.file.length) return;
  if (sens < 0 && audio.currentTime > 3) { audio.currentTime = 0; return; }
  let p = etat.pos + sens;
  if (p < 0) p = etat.repeter ? etat.file.length - 1 : 0;
  if (p >= etat.file.length) {
    if (auto && !etat.repeter) { audio.currentTime = 0; audio.pause(); return; }
    p = 0;
    if (etat.alea) etat.file = melange(etat.file);
  }
  etat.pos = p;
  charger(etat.file[p]);
  peindreFile();
}
function basculer() {
  if (etat.i < 0) { lancer(TOUS, scene ? scene.focus : vu); return; }
  audio.paused ? audio.play().catch(() => {}) : audio.pause();
}
function activer(i) { i === etat.i ? basculer() : lancer(TOUS, i); }
function ensuite(i) {
  if (etat.i < 0) { lancer([i], i); return; }
  if (i === etat.i) return;
  const deja = etat.file.indexOf(i, etat.pos + 1);
  if (deja >= 0) etat.file.splice(deja, 1);
  etat.file.splice(etat.pos + 1, 0, i);
  peindreFile();
  annoncer(`${titres[i].titre} sera lu ensuite`);
}
function aimer(i) {
  const id = titres[i].id, oui = !etat.favoris.has(id);
  oui ? etat.favoris.add(id) : etat.favoris.delete(id);
  memoire.ecrire('favoris', [...etat.favoris]);
  peindreFavoris();
  return oui;
}

/* ───────── Titre géant : chaque lettre suit une bande de fréquences ───────── */
let vu = -1, lettres = [], naissance = 0;
const mesure = document.createElement('canvas').getContext('2d');
function composer() {
  if (vu < 0) return;
  const h = $('titre'), t = titres[vu].titre, dispo = $('scene').clientWidth - Math.min(80, $('scene').clientWidth * .1), haut = $('scene').clientHeight;
  mesure.font = '800 100px Outfit';
  const taille = x => dispo / (mesure.measureText(x).width * 1.01) * 100;
  let lignes = [t], s = Math.min(taille(t), haut * .17, 168);
  if (s < 58 && t.includes(' ')) {
    const mots = t.split(' ');
    let mieux = null;
    for (let k = 1; k < mots.length; k++) { const l = [mots.slice(0, k).join(' '), mots.slice(k).join(' ')], v = Math.min(...l.map(taille)); if (!mieux || v > mieux.v) mieux = { l, v }; }
    lignes = mieux.l; s = Math.min(mieux.v, haut * .1, 84);
  }
  h.style.fontSize = s + 'px';
  h.setAttribute('aria-label', t);
  lettres = [];
  h.replaceChildren(...lignes.map(l => el('span', { className: 'ligne', ariaHidden: 'true' }, ...l.split(' ').flatMap((mot, m) => {
    const w = el('span', { className: 'mot' }, ...[...mot].map(c => { const x = el('span', { textContent: c }); lettres.push(x); return x; }));
    return m ? [' ', w] : [w];
  }))));
  if (!scene || calme.matches) return;
  for (const x of lettres) x.style.transform = 'scaleY(0)';
}
function animerTitre(bandes) {
  if (calme.matches) return;
  const t = performance.now() - naissance, n = Math.max(1, lettres.length - 1);
  for (let k = 0; k < lettres.length; k++) {
    const p = Math.min(1, Math.max(0, (t - 90 - k * 22) / 620)), r = 1 - (1 - p) ** 4;
    const pousse = p < 1 ? r * (1 + .22 * Math.sin(p * Math.PI)) : 1;
    const v = pousse * (1 + bandes[Math.round(k / n * 11)] * .42);
    if (Math.abs(v - (lettres[k].v ?? -1)) > .003) { lettres[k].v = v; lettres[k].style.transform = `scaleY(${v.toFixed(3)})`; }
  }
}
function montrer(i) {
  if (vu === i) return;
  vu = i;
  const t = titres[i];
  naissance = performance.now();
  document.documentElement.style.setProperty('--c', t.couleur);
  composer();
  $('infos').textContent = `${nomStyle.get(t.style)}, ${minutes(t.duree)}`;
  $('secours').src = image(t);
  peindreLecture();
  peindreFavoris();
}

/* ───────── Affichage ───────── */
const surBoutonLire = (b, joue) => { b.classList.toggle('joue', joue); b.setAttribute('aria-label', joue ? 'Pause' : 'Lire'); };
function peindreLecture() {
  const joue = !audio.paused && etat.i >= 0;
  surBoutonLire($('lire-barre'), joue);
  surBoutonLire($('lire-scene'), joue && vu === etat.i);
  $('scene').classList.toggle('ecoute', vu === etat.i);
  document.body.classList.toggle('en-lecture', joue);
  for (const r of document.querySelectorAll('.piste')) {
    const ici = +r.dataset.i === etat.i;
    r.classList.toggle('active', ici);
    r.classList.toggle('joue', ici && joue);
    r.querySelector('.jouer').setAttribute('aria-label', `${ici && joue ? 'Mettre en pause' : 'Lire'} ${titres[+r.dataset.i].titre}`);
  }
  if (etat.i >= 0) scene?.source({ i: etat.i, temps: () => audio.currentTime, joue });
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = joue ? 'playing' : 'paused';
}
function peindreBarre() {
  const t = titres[etat.i], b = $('barre');
  b.inert = false;
  document.body.classList.add('a-barre');
  b.style.setProperty('--ct', t.couleur);
  $('barre-img').src = image(t, true);
  $('barre-titre').textContent = t.titre;
  $('en-cours').setAttribute('aria-label', `Voir ${t.titre} dans la scène`);
  $('total').textContent = minutes(t.duree);
  $('onde').querySelector('svg')?.remove();
  $('onde').prepend(formeOnde(t));
  document.title = `${t.titre}, ZELYVARO`;
  peindreLecture();
  peindreFavoris();
  peindreTemps();
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: t.titre, artist: 'ZELYVARO', album: 'ZelyMusic', artwork: [{ src: new URL(image(t), location.href).href, type: 'image/webp', sizes: '512x512' }] });
  }
}
function peindreTemps() {
  if (etat.i < 0) return;
  const d = titres[etat.i].duree, s = glisse ? $('avance').value / 1000 * d : audio.currentTime, p = Math.min(1, s / d);
  document.documentElement.style.setProperty('--p', p.toFixed(4));
  $('ecoule').textContent = minutes(s);
  if (!glisse) $('avance').value = Math.round(p * 1000);
  $('avance').setAttribute('aria-valuetext', `${minutes(s)} sur ${minutes(d)}`);
}
function peindreFavoris() {
  const dire = (b, i) => {
    const oui = i >= 0 && etat.favoris.has(titres[i].id);
    b.setAttribute('aria-pressed', oui);
    b.setAttribute('aria-label', oui ? 'Retirer des favoris' : 'Ajouter aux favoris');
  };
  dire($('aimer-scene'), vu);
  dire($('aimer-barre'), etat.i);
  for (const r of document.querySelectorAll('.piste')) dire(r.querySelector('.coeur'), +r.dataset.i);
}
function peindreModes() {
  for (const b of document.querySelectorAll('[data-action=alea]')) b.setAttribute('aria-pressed', etat.alea);
  const nom = ['Répéter', 'Répéter la file, activé', 'Répéter ce titre, activé'][etat.repeter];
  for (const b of document.querySelectorAll('[data-action=repeter]')) { b.setAttribute('aria-label', nom); b.classList.toggle('actif', etat.repeter > 0); b.querySelector('b').textContent = etat.repeter === 2 ? '1' : ''; }
}
function peindreFile() {
  const l = $('file-liste');
  l.replaceChildren(...etat.file.slice(Math.max(0, etat.pos)).map((i, k) => {
    const t = titres[i], ou = etat.pos + k;
    const b = el('button', { type: 'button', className: 'aller' }, el('img', { src: image(t, true), alt: '', width: 48, height: 48 }), el('span', { textContent: t.titre }), el('time', { textContent: minutes(t.duree) }));
    b.onclick = () => { if (k) { etat.pos = ou; charger(i); peindreFile(); } else basculer(); };
    const li = el('li', { className: k ? '' : 'courant' }, b);
    if (k) {
      const x = el('button', { type: 'button', className: 'rond', ariaLabel: `Retirer ${t.titre} de la file` }, icone('fermer'));
      x.onclick = () => { etat.file.splice(ou, 1); peindreFile(); };
      li.append(x);
    }
    return li;
  }));
  const reste = etat.file.length - etat.pos - 1;
  const p = document.querySelector('.tete .pastille');
  p.hidden = reste <= 0 || etat.i < 0;
  p.textContent = reste;
  sauver();
}
let minuterie;
function annoncer(texte) {
  const a = $('annonce');
  a.textContent = texte;
  a.classList.add('la');
  clearTimeout(minuterie);
  minuterie = setTimeout(() => a.classList.remove('la'), 2600);
}
function voler(img) {
  if (calme.matches || !img) return;
  const a = img.getBoundingClientRect(), cible = $('barre-img');
  requestAnimationFrame(() => {
    const b = cible.getBoundingClientRect();
    if (!b.width || b.top > innerHeight) return;
    const f = el('img', { src: img.src, className: 'vol', alt: '' });
    Object.assign(f.style, { left: b.left + 'px', top: b.top + 'px', width: b.width + 'px', height: b.height + 'px' });
    document.body.append(f);
    const dx = a.left - b.left, dy = a.top - b.top, s = a.width / b.width;
    f.animate([
      { transform: `translate(${dx}px,${dy}px) scale(${s})`, easing: 'cubic-bezier(.3,0,.2,1)' },
      { transform: `translate(${dx * .35}px,${dy * .55 - 60}px) scale(${s * 1.5}) rotate(-7deg)`, offset: .45, easing: 'cubic-bezier(.5,0,.1,1)' },
      { transform: 'none' }], { duration: 640 }).finished.then(() => f.remove(), () => f.remove());
  });
}
function eclat(b) {
  if (calme.matches) return;
  for (let k = 0; k < 9; k++) {
    const a = k / 9 * Math.PI * 2, x = el('i', { className: 'eclat' });
    b.append(x);
    x.animate([{ transform: `rotate(${a}rad) translateY(-8px) scaleY(.3)`, opacity: 1 }, { transform: `rotate(${a}rad) translateY(-27px) scaleY(1)`, opacity: 0 }], { duration: 520, easing: 'cubic-bezier(.1,.7,.2,1)' }).finished.then(() => x.remove(), () => x.remove());
  }
}

/* ───────── Bibliothèque ───────── */
let filtre = 'tous', cherche = '';
const entree = new IntersectionObserver(l => { for (const e of l) if (e.isIntersecting) { e.target.classList.add('vu'); entree.unobserve(e.target); } }, { rootMargin: '0px 0px -6% 0px' });
const visibles = () => [...document.querySelectorAll('.piste:not([hidden])')].map(r => +r.dataset.i);
function piste(i) {
  const t = titres[i];
  const img = el('img', { src: image(t, true), alt: '', width: 56, height: 56, loading: 'lazy', decoding: 'async' });
  const jouer = el('button', { type: 'button', className: 'jouer' }, el('span', { className: 'vignette' }, img, icone('lire', 'p'), icone('pause', 's')), el('strong', { textContent: t.titre }));
  jouer.onclick = () => { if (i === etat.i) basculer(); else { voler(img); lancer(visibles(), i); } };
  const onde = el('span', { className: 'mini' }, formeOnde(t));
  const plus = el('button', { type: 'button', className: 'rond ensuite', ariaLabel: `Lire ${t.titre} ensuite`, title: 'Lire ensuite' }, icone('ensuite'));
  plus.onclick = () => ensuite(i);
  const coeur = el('button', { type: 'button', className: 'rond coeur' }, icone('coeur'));
  coeur.onclick = () => { if (aimer(i)) eclat(coeur); if (filtre === 'favoris') filtrer(); };
  const li = el('li', { className: 'piste' }, jouer, onde, el('time', { textContent: minutes(t.duree) }), plus, coeur);
  li.dataset.i = i;
  li.style.setProperty('--ct', t.couleur);
  entree.observe(li);
  return li;
}
$('listes').append(...styles.map(s => {
  const ids = s.titres.map(id => parId.get(id)), total = ids.reduce((a, i) => a + titres[i].duree, 0);
  const b = el('button', { type: 'button', className: 'lire petit', ariaLabel: `Lire ${s.nom}` }, icone('lire', 'p'));
  b.onclick = () => { const l = visibles().filter(i => titres[i].style === s.id); lancer(l, etat.alea ? melange(l)[0] : l[0]); };
  const sec = el('section', { className: 'style' }, el('div', { className: 'style-tete' }, el('div', {}, el('h3', { textContent: s.nom }), el('p', { textContent: `${ids.length} titre${ids.length > 1 ? 's' : ''}, ${Math.round(total / 60)} min` })), b), el('ol', {}, ...ids.map(piste)));
  sec.dataset.style = s.id;
  return sec;
}));
$('puces').append(...[['tous', 'Tous'], ['favoris', 'Favoris'], ...styles.map(s => [s.id, s.nom])].map(([id, nom]) => {
  const b = el('button', { type: 'button', textContent: nom });
  b.dataset.f = id;
  b.setAttribute('aria-pressed', id === 'tous');
  b.onclick = () => { filtre = id; filtrer(); b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: calme.matches ? 'auto' : 'smooth' }); };
  return b;
}));
function filtrer() {
  const mots = nu(cherche).split(/\s+/).filter(Boolean);
  let n = 0;
  for (const r of document.querySelectorAll('.piste')) {
    const t = titres[+r.dataset.i], texte = nu(`${t.titre} ${nomStyle.get(t.style)}`);
    const oui = (filtre === 'tous' || (filtre === 'favoris' ? etat.favoris.has(t.id) : t.style === filtre)) && mots.every(m => texte.includes(m));
    r.hidden = !oui;
    if (oui) n++;
  }
  for (const s of document.querySelectorAll('.style')) s.hidden = !s.querySelector('.piste:not([hidden])');
  for (const b of $('puces').children) b.setAttribute('aria-pressed', b.dataset.f === filtre);
  $('vide').textContent = n ? '' : cherche ? `Aucun titre pour « ${cherche} »` : 'Aucun favori';
  const haut = $('bibliotheque').offsetTop;
  if (scrollY > haut) scrollTo({ top: haut, behavior: 'instant' });
}
$('recherche').oninput = e => { cherche = e.target.value.trim(); filtrer(); };

/* ───────── Commandes ───────── */
$('lire-scene').onclick = () => activer(vu);
$('lire-barre').onclick = basculer;
$('suivant').onclick = () => suite(1);
$('precedent').onclick = () => suite(-1);
$('avant').onclick = () => naviguer(-1);
$('apres').onclick = () => naviguer(1);
$('aimer-scene').onclick = e => { if (aimer(vu)) eclat(e.currentTarget); };
$('aimer-barre').onclick = e => { if (etat.i >= 0 && aimer(etat.i)) eclat(e.currentTarget); };
const enHaut = () => scrollTo({ top: 0, behavior: calme.matches ? 'auto' : 'smooth' });
$('en-cours').onclick = () => { enHaut(); tiroir(false); scene ? scene.aller(etat.i) : montrer(etat.i); };
$('accueil').onclick = e => { e.preventDefault(); enHaut(); };
$('vers-recherche').onclick = () => { $('bibliotheque').scrollIntoView({ behavior: calme.matches ? 'auto' : 'smooth' }); $('recherche').focus({ preventScroll: true }); };
function naviguer(s) { const i = ((scene ? scene.focus : vu) + s + titres.length) % titres.length; scene ? scene.aller(i) : montrer(i); }

let ouvreur = null;
function tiroir(ouvert) {
  const t = $('file');
  if (ouvert === !t.inert) return;
  t.inert = !ouvert;
  t.classList.toggle('ouvert', ouvert);
  document.querySelector('.tete [data-action=file]').setAttribute('aria-expanded', ouvert);
  if (ouvert) { ouvreur = document.activeElement; t.querySelector('[data-action=file]').focus(); } else ouvreur?.focus({ preventScroll: true });
}
for (const b of document.querySelectorAll('[data-action]')) b.onclick = () => {
  if (b.dataset.action === 'file') tiroir($('file').inert);
  if (b.dataset.action === 'repeter') { etat.repeter = (etat.repeter + 1) % 3; memoire.ecrire('repeter', etat.repeter); peindreModes(); }
  if (b.dataset.action === 'alea') {
    etat.alea = !etat.alea;
    memoire.ecrire('alea', etat.alea);
    if (etat.i >= 0) {
      if (etat.alea) { etat.file = [etat.i, ...melange(etat.file.filter(x => x !== etat.i))]; etat.pos = 0; }
      else { etat.file = [...new Set([...etat.source, etat.i])]; etat.pos = etat.file.indexOf(etat.i); }
      peindreFile();
    }
    peindreModes();
  }
};
document.addEventListener('pointerdown', e => { if (!$('file').inert && !e.target.closest('.tiroir, [data-action=file]')) tiroir(false); });

$('partager').onclick = async e => {
  const b = e.currentTarget, t = titres[vu], url = `${location.origin}${location.pathname}#${t.id}`;
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ title: `${t.titre}, ZELYVARO`, url }); return; }
    await navigator.clipboard.writeText(url);
    b.querySelector('use').setAttribute('href', '#i-ok');
    annoncer('Lien copié');
    setTimeout(() => b.querySelector('use').setAttribute('href', '#i-partager'), 1800);
  } catch (x) { if (x.name !== 'AbortError') annoncer('Impossible de copier le lien'); }
};

$('avance').oninput = () => { glisse = true; peindreTemps(); };
$('avance').onchange = e => { audio.currentTime = e.target.value / 1000 * titres[etat.i].duree; glisse = false; peindreTemps(); };
function peindreVolume() {
  regler();
  $('volume').value = etat.volume;
  $('volume').style.setProperty('--v', etat.muet ? 0 : etat.volume / 100);
  $('muet').setAttribute('aria-pressed', etat.muet);
  $('muet').querySelector('use').setAttribute('href', etat.muet || !etat.volume ? '#i-muet' : '#i-son');
}
$('volume').oninput = e => { etat.volume = +e.target.value; etat.muet = false; memoire.ecrire('volume', etat.volume); peindreVolume(); };
$('muet').onclick = () => { etat.muet = !etat.muet; peindreVolume(); };

audio.addEventListener('play', () => { peindreLecture(); scene?.impulsion(); reposer(); });
audio.addEventListener('pause', () => { peindreLecture(); sauver(); reposer(); });
audio.addEventListener('timeupdate', () => { if (!glisse) peindreTemps(); });
audio.addEventListener('ended', () => { if (etat.repeter === 2) { audio.currentTime = 0; audio.play(); } else suite(1, true); });
audio.addEventListener('error', () => { if (audio.src) annoncer('Lecture impossible. Vérifie ta connexion.'); peindreLecture(); });

if ('mediaSession' in navigator) {
  const gerer = (a, f) => { try { navigator.mediaSession.setActionHandler(a, f); } catch { /* action inconnue du navigateur */ } };
  gerer('play', () => audio.play()); gerer('pause', () => audio.pause());
  gerer('nexttrack', () => suite(1)); gerer('previoustrack', () => suite(-1));
  gerer('seekto', d => { audio.currentTime = d.seekTime; });
}

addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'Escape') { tiroir(false); return; }
  const champ = e.target.closest('input'), haut = scrollY < innerHeight * .6;
  if (champ) return;
  if (e.key === ' ' && !e.target.closest('button, a')) { e.preventDefault(); haut ? activer(vu) : basculer(); }
  else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    const s = e.key === 'ArrowRight' ? 1 : -1;
    if (haut) naviguer(s); else if (etat.i >= 0) audio.currentTime = Math.max(0, audio.currentTime + s * 5);
  } else if (e.key === 'm') $('muet').click();
  else if (e.key === '/') { e.preventDefault(); $('vers-recherche').click(); }
});

// Pendant l'écoute, l'interface s'efface et laisse la scène seule
let repos;
function reposer() {
  document.body.classList.remove('repos');
  clearTimeout(repos);
  repos = setTimeout(() => {
    if (!audio.paused && scrollY < 40 && $('file').inert && !document.querySelector(':focus-visible')) document.body.classList.add('repos');
  }, 4500);
}
for (const n of ['pointermove', 'pointerdown', 'keydown', 'scroll', 'touchstart']) addEventListener(n, reposer, { passive: true });
addEventListener('scroll', () => document.body.classList.toggle('descendu', scrollY > innerHeight * .55), { passive: true });

let sauve = 0;
function sauver() { if (etat.i >= 0) memoire.ecrire('reprise', { id: titres[etat.i].id, t: Math.floor(audio.currentTime), file: etat.file.map(i => titres[i].id), pos: etat.pos }); }
audio.addEventListener('timeupdate', () => { if (Date.now() - sauve > 5000) { sauve = Date.now(); sauver(); } });
addEventListener('pagehide', sauver);

/* ───────── Départ ───────── */
await Promise.race([document.fonts.load('800 100px Outfit'), new Promise(r => setTimeout(r, 1500))]);
const reprise = memoire.lire('reprise', null), lien = parId.get(decodeURIComponent(location.hash.slice(1)));
const depart = lien ?? parId.get(reprise?.id) ?? Math.floor(Math.random() * titres.length);
scene = creerScene($('toile'), titres, { choisir: montrer, activer, image });
document.body.classList.toggle('sans-gl', !scene);
scene?.chaqueImage(animerTitre);
scene?.sauter(depart);
montrer(depart);
peindreModes();
peindreVolume();
if (reprise && parId.has(reprise.id) && (lien === undefined || lien === parId.get(reprise.id))) {
  etat.file = (reprise.file || []).map(id => parId.get(id)).filter(i => i !== undefined);
  etat.source = [...etat.file];
  etat.pos = Math.max(0, etat.file.indexOf(parId.get(reprise.id)));
  if (!etat.file.length) etat.file = [parId.get(reprise.id)];
  charger(etat.file[etat.pos], { jouer: false, a: reprise.t });
  peindreFile();
}
addEventListener('hashchange', () => { const i = parId.get(decodeURIComponent(location.hash.slice(1))); if (i !== undefined) { enHaut(); scene ? scene.aller(i) : montrer(i); } });
new ResizeObserver(composer).observe($('scene'));
document.body.classList.add('pret');
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
