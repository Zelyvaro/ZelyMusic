// Assemble le site : navigation entre pages, bibliothèque, barre de lecture, panneau de droite, raccourcis.
import { $, el, icone, changerIcone, memoire, minutes, borne, calme, mobile, tactile, quand, combien } from './base.js';
import { titres, parId, genre, genres, liste, image, TOUS, ARTISTE } from './donnees.js';
import { recharger, audio, etat, courant, joue, duree, basculer, suite, allerA, avancer, aSuivre, retirerFile, viderFile, deplacerFile, changerAlea, changerRepeter, changerVolume, changerMuet, nomContexte, lienContexte, reprendre } from './lecteur.js';
import { reveiller } from './pouls.js';
import { animer, voyager, visible, remplacerTexte, flip, annoncer, recenser, POSE } from './mouvement.js';
import { pochette, peindre, peindreCoeurs, basculerAime, boutonCoeur, menuDe, menuOuvert, fermerMenu, partager, barreLigne, eq, lien } from './composants.js';
import { construire, creerBiblio, nouvellePlaylist } from './pages.js';
import { aParoles } from './paroles.js';
import { reseau, jouable } from './horsligne.js';
import { ouvrirPlein, fermerPlein, pleinOuvert } from './plein.js';
import { envoyer } from './appli.js';
import { demarrer, porteFermee } from './compte.js';
import { ouvrirPorte, porteOuverte, poserInsignes } from './porte.js';

/* ───────── Navigation : chaque page garde sa position, et la pochette fait le lien entre les deux ───────── */
const vues = $('vues'), haut = $('haut'), champ = $('recherche');
const positions = new Map();
let page = null, vue = null, rang = 0, sommet = 0, depart = null;
const chemin = () => decodeURI(location.hash.slice(1)) || '/';
const nomPage = c => c.split('/')[1] || 'accueil';

function afficher({ retour = false } = {}) {
  const c = chemin(), ancienne = vue, avant = page;
  if (ancienne && avant && nomPage(c) === 'recherche' && avant.classe === 'recherche' && !retour) { const q = decodeURIComponent(c.split('/').slice(2).join('/')); champ.value = q; $('effacer').hidden = !q; avant.chercher(q); return; }
  // Rectangles de départ, lus avant de toucher à la page
  const cleAvant = avant?.pochette?.dataset.voyage, rectAvant = avant?.pochette?.getBoundingClientRect();
  const p = construire(c), cle = p.pochette?.dataset.voyage;
  let de = null, rayonDe = 8;
  if (cle && !retour) {
    const e = depart?.dataset.voyage === cle ? depart : [...document.querySelectorAll(`[data-voyage="${CSS.escape(cle)}"]`)].find(x => visible(x.getBoundingClientRect()));
    if (e) { de = e.getBoundingClientRect(); rayonDe = parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0; }
  }
  depart = null;
  avant?.fin?.();
  page = p;
  vue = el(`div.vue.p-${p.classe}`, { tabindex: '-1', style: { '--teinte': p.teinte } }, el('div.vue-fond'), ...p.noeuds.filter(Boolean));
  if (retour) vue.classList.add('deja');
  vues.append(vue);
  vue.scrollTop = retour ? positions.get(rang) || 0 : 0;
  vue.addEventListener('scroll', defile, { passive: true });
  p.pret?.();
  mesureVue.disconnect();
  for (const x of [vue, ...vue.children]) mesureVue.observe(x);
  peindre(); peindreCoeurs(vue);
  peindreHaut(c);
  document.title = titreOnglet();
  if (ancienne) {
    ancienne.inert = true;
    ancienne.style.zIndex = 2;
    animer(ancienne, [{ opacity: 1 }, { opacity: 0 }], { duration: 120, easing: 'ease', fill: 'forwards' }).fini.then(() => ancienne.remove());
  }
  if (de) voyager(de, p.pochette, { rayonDe });
  else if (retour && cleAvant && visible(rectAvant)) {
    const e = [...vue.querySelectorAll(`[data-voyage="${CSS.escape(cleAvant)}"]`)].find(x => { const r = x.getBoundingClientRect(); return visible(r) && r.top > 40; });
    if (e) voyager(rectAvant, e, { rayonDe: 8, duree: 520, arc: false });
  }
  if (nomPage(c) === 'recherche') { if (!tactile.matches) champ.focus({ preventScroll: true }); } else if (ancienne) vue.focus({ preventScroll: true });
  reveiller(900);
}
const titreOnglet = () => (courant() >= 0 && joue() ? `${titres[courant()].titre}, ${ARTISTE}` : page?.titre === 'ZelyMusic' ? 'ZelyMusic' : `${page.titre}, ZelyMusic`);

function peindreHaut(c) {
  const n = nomPage(c), cherche = n === 'recherche';
  for (const a of document.querySelectorAll('[data-page]')) a.dataset.page === n ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  $('app').dataset.pageIci = n;
  if (cherche) { const q = decodeURIComponent(c.split('/').slice(2).join('/')); if (champ.value.trim() !== q) champ.value = q; } else champ.value = '';
  $('effacer').hidden = !champ.value;
  $('voir-paroles').setAttribute('aria-pressed', n === 'paroles');
  $('reculer').disabled = rang <= 0;
  $('avancer').disabled = rang >= sommet;
  haut.style.setProperty('--teinte', page.teinte);
  $('haut-nom').replaceChildren(...(page.source || page.titreCible !== undefined ? [el('button.jouer', { data: { ...(page.source ? { source: page.source } : { titre: page.titreCible }), nom: page.nom }, onclick: () => page.jouer() }, el('span.disque'), el('span.glyphe'))] : []), el('span', { textContent: page.nom }));
  defile();
  biblio.marquer();
  peindre(haut);
}
function defile() {
  if (!vue) return;
  const y = vue.scrollTop, tete = vue.querySelector('.entete, .entete-artiste'), seuil = tete ? tete.offsetHeight - 64 : 0;
  // La barre se remplit quand l'en-tête s'en va ; le nom et le bouton arrivent quand le grand bouton passe dessous
  haut.style.setProperty('--s', tete ? borne((y - seuil * .55) / (seuil * .45), 0, 1).toFixed(3) : 0);
  haut.classList.toggle('colle', !!tete && y > seuil + 74);
  vue.classList.toggle('descendue', y > 8);
  if (tete && !calme.matches && (mobile.matches || tete.matches('.entete-artiste'))) vue.style.setProperty('--y', Math.min(y, 700) + 'px');
  positions.set(rang, y);
  peindreAscenseur();
}

// Barre de défilement posée par-dessus la page, pour que son dégradé aille d'un bord à l'autre
const ascenseur = $('ascenseur');
const course = () => { const h = vue.clientHeight, H = vue.scrollHeight, t = Math.max(44, (h - 64) * h / H); return { h, H, t, place: h - 64 - t }; };
function peindreAscenseur() {
  const { h, H, t, place } = course();
  ascenseur.hidden = H <= h + 2;
  ascenseur.style.height = t + 'px';
  ascenseur.style.transform = `translateY(${64 + place * (vue.scrollTop / Math.max(1, H - h))}px)`;
}
const mesureVue = new ResizeObserver(() => vue && peindreAscenseur());
ascenseur.onpointerdown = e => {
  e.preventDefault();
  ascenseur.setPointerCapture(e.pointerId);
  ascenseur.classList.add('pris');
  const y0 = e.clientY, s0 = vue.scrollTop, { h, H, place } = course();
  ascenseur.onpointermove = m => { vue.scrollTop = s0 + (m.clientY - y0) / Math.max(1, place) * (H - h); };
  ascenseur.onpointerup = ascenseur.onpointercancel = () => { ascenseur.onpointermove = null; ascenseur.classList.remove('pris'); };
};

history.scrollRestoration = 'manual';
function aller(h) {
  if (h === (location.hash || '#/')) { vue?.scrollTo({ top: 0, behavior: calme.matches ? 'auto' : 'smooth' }); return; }
  rang++; sommet = rang;
  history.pushState({ rang }, '', h);
  afficher();
}
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#/"]');
  if (!a || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
  e.preventDefault();
  const hote = a.closest('.carte, .piste, .raccourci, .tuile, .biblio-article, .meilleur');
  depart = hote?.querySelector('[data-voyage]') || (hote?.matches('[data-voyage]') ? hote : null);
  if (pleinOuvert()) fermerPlein();
  if (document.body.classList.contains('feuille-ouverte')) panneau(null);
  aller(a.getAttribute('href'));
});
// Toute la carte est cliquable, pas seulement son nom
document.addEventListener('click', e => { if (e.target.closest('a, button, input')) return; e.target.closest('.carte, .raccourci, .meilleur')?.querySelector('a')?.click(); });
addEventListener('popstate', e => {
  const r = e.state?.rang;
  fermerMenu(false);
  if (r === undefined) { rang++; sommet = rang; history.replaceState({ rang }, ''); normaliser(); afficher(); return; }
  const retour = r < rang;
  rang = r;
  afficher({ retour });
});
for (const b of document.querySelectorAll('[data-recule]')) b.onclick = () => (rang > 0 ? history.back() : aller('#/'));
$('avancer').onclick = () => history.forward();
$('voir-paroles').onclick = () => (nomPage(chemin()) !== 'paroles' ? aller('#/paroles') : rang > 0 ? history.back() : aller('#/'));
function normaliser() {
  const h = decodeURIComponent(location.hash.slice(1));
  if (parId.has(h)) history.replaceState(history.state, '', `#/titre/${h}`); // anciens liens partagés
  else if (!location.hash.startsWith('#/')) history.replaceState(history.state, '', '#/');
}

/* ───────── Recherche ───────── */
champ.oninput = () => {
  $('effacer').hidden = !champ.value;
  if (nomPage(chemin()) !== 'recherche') { if (champ.value.trim()) aller('#/recherche/' + encodeURIComponent(champ.value.trim())); return; }
  history.replaceState({ rang }, '', '#/recherche' + (champ.value.trim() ? '/' + encodeURIComponent(champ.value.trim()) : ''));
  page?.chercher?.(champ.value);
  vue.scrollTop = 0;
};
$('effacer').onclick = () => { champ.value = ''; champ.oninput(); champ.focus(); };

/* ───────── Colonne de gauche ───────── */
const gauche = $('gauche'), biblio = creerBiblio();
$('biblio-puces').append(biblio.puces);
$('biblio-defile').append(biblio.outils, biblio.liste);
$('creer').onclick = $('creer-tel').onclick = nouvellePlaylist;
const largeurs = { gauche: memoire.lire('largeur', 340), reduite: memoire.lire('reduite', false) };
function peindreGauche() {
  const etroit = innerWidth < 1080, r = largeurs.reduite || etroit;
  document.body.classList.toggle('gauche-reduite', r);
  $('app').style.setProperty('--lg', (r ? 72 : largeurs.gauche) + 'px');
  $('reduire').setAttribute('aria-expanded', !r);
  $('reduire').dataset.bulle = r ? 'Agrandir la bibliothèque' : 'Réduire la bibliothèque';
}
$('reduire').onclick = () => { if (innerWidth < 1080) { aller('#/bibliotheque'); return; } largeurs.reduite = !largeurs.reduite; memoire.ecrire('reduite', largeurs.reduite); peindreGauche(); };
$('poignee').onpointerdown = e => {
  const p = $('poignee');
  p.setPointerCapture(e.pointerId);
  document.body.classList.add('redimensionne');
  p.onpointermove = m => { const x = m.clientX - 12; largeurs.reduite = x < 190; if (!largeurs.reduite) largeurs.gauche = Math.round(borne(x, 280, 420)); peindreGauche(); };
  p.onpointerup = p.onpointercancel = () => { p.onpointermove = null; document.body.classList.remove('redimensionne'); memoire.ecrire('largeur', largeurs.gauche); memoire.ecrire('reduite', largeurs.reduite); };
};

/* ───────── Panneau de droite : en cours, ou file d'attente ───────── */
const droite = $('droite');
let mode = null, voulu = memoire.lire('panneau', 'encours'), nPanneau = -1;
const flottant = () => innerWidth < 1240 || pleinOuvert();
function panneau(m, garder = true) {
  if (courant() < 0) m = null;
  if (garder && !flottant()) { voulu = m; memoire.ecrire('panneau', m); }
  const change = m !== mode;
  mode = m;
  droite.classList.toggle('ouverte', !!m);
  droite.inert = !m;
  document.body.classList.toggle('droite-ouverte', !!m);
  document.body.classList.toggle('feuille-ouverte', !!m && mobile.matches);
  droite.setAttribute('aria-label', m === 'file' ? 'File d’attente' : 'En cours de lecture');
  $('voir-encours').setAttribute('aria-pressed', m === 'encours');
  $('voir-file').setAttribute('aria-pressed', m === 'file');
  if (m && change) { nPanneau = -1; m === 'file' ? peindreFile(true) : peindreEnCours(true); }
}
const tetePanneau = (titre, ...plus) => el('header.droite-tete', {}, titre, ...plus, el('button.rond', { 'aria-label': 'Fermer', onclick: () => panneau(null) }, icone(mobile.matches ? 'bas' : 'fermer')));
function rangFile(e, { fixe } = {}) {
  const l = el('li.rang-file', { data: { cle: 'f' + e.u, u: e.u, ...(fixe ? { titre: e.i } : {}) } },
    el('button.rang-lire', { 'aria-label': `Lire ${titres[e.i].titre}`, onclick: () => { if (!glisseFile) allerA(e.u); } }, pochette(e.i), el('span.glyphe'), eq()),
    el('span.quoi', {}, el('a.nom', { href: lien(e.i), textContent: titres[e.i].titre }), el('span.par', { textContent: genre(e.i) })),
    fixe ? boutonCoeur(e.i) : el('button.rond.retirer', { 'aria-label': `Retirer ${titres[e.i].titre} de la file`, 'data-bulle': 'Retirer', onclick: () => retirerFile(e.u) }, icone('fermer')),
    fixe ? null : el('span.attrape', { 'aria-hidden': 'true' }, icone('attrape')));
  l.oncontextmenu = x => { x.preventDefault(); menuDe(e.i, x, { source: [e.i] }); };
  if (!fixe) l.onpointerdown = x => saisir(x, l, e.u);
  l.ondragstart = x => x.preventDefault();
  l.addEventListener('click', x => { if (glisseFile) { x.preventDefault(); x.stopPropagation(); } }, true);
  l.onclick = x => { if (mobile.matches && !x.target.closest('button, a, .attrape') && !glisseFile) allerA(e.u); };
  return l;
}
function peindreFile(neuf) {
  if (mode !== 'file') return;
  let corps = droite.querySelector('.file-corps');
  if (neuf || !corps) { corps = el('ol.file-corps.defile'); droite.replaceChildren(tetePanneau(el('h2', { textContent: 'File d’attente' })), corps); }
  const s = aSuivre(), blocs = [];
  const section = (texte, cle, bouton) => el('li.file-section', { data: { cle } }, el('h3', { textContent: texte }), bouton || null);
  blocs.push(section('En cours', 's0'), rangFile(etat.file[etat.pos], { fixe: true }));
  const main = s.filter(e => e.sorte === 'main'), apres = s.filter(e => e.sorte === 'suite'), proches = s.filter(e => e.sorte === 'proche');
  if (main.length) blocs.push(section('Ajoutés à la file', 's1', el('button.texte', { textContent: 'Vider', onclick: viderFile })), ...main.map(e => rangFile(e)));
  if (apres.length) blocs.push(section(`À suivre : ${nomContexte()}`, 's2'), ...apres.map(e => rangFile(e)));
  if (proches.length) blocs.push(section('Dans le même esprit', 's3'), ...proches.map(e => rangFile(e)));
  const poser = () => corps.replaceChildren(...blocs);
  neuf ? poser() : flip(corps, poser);
  peindre(corps); peindreCoeurs(corps);
}
// Glisser un titre pour changer l'ordre
let glisseFile = false;
function saisir(d, l, u) {
  if (d.button || (d.pointerType !== 'mouse' && !d.target.closest('.attrape')) || d.target.closest('.retirer')) return;
  const corps = l.parentElement, tous = [...corps.querySelectorAll('.rang-file')].slice(1), autres = tous.filter(x => x !== l);
  const y0 = d.clientY, s0 = corps.scrollTop, h = l.offsetHeight, c0 = l.getBoundingClientRect().top + h / 2, k = tous.indexOf(l), milieux = autres.map(x => { const r = x.getBoundingClientRect(); return r.top + r.height / 2; });
  let en = false, place = k;
  const bouge = m => {
    const dy = m.clientY - y0 + corps.scrollTop - s0;
    if (!en) { if (Math.abs(dy) < 6) return; en = glisseFile = true; l.classList.add('tenu'); corps.classList.add('range'); }
    const r = corps.getBoundingClientRect();
    if (m.clientY > r.bottom - 50) corps.scrollTop += 8; else if (m.clientY < r.top + 50) corps.scrollTop -= 8;
    l.style.transform = `translateY(${dy}px)`;
    const centre = c0 + m.clientY - y0, ds = corps.scrollTop - s0;
    place = milieux.filter(y => y - ds < centre).length;
    autres.forEach((x, j) => { x.style.transform = j >= k && j < place ? `translateY(${-h}px)` : j < k && j >= place ? `translateY(${h}px)` : ''; });
  };
  const fin = () => {
    removeEventListener('pointermove', bouge); removeEventListener('pointerup', fin); removeEventListener('pointercancel', fin);
    if (!en) return;
    const r = new Map([l, ...autres].map(x => [x.dataset.cle, x.getBoundingClientRect().top]));
    corps.classList.remove('range');
    deplacerFile(u, autres[place] ? +autres[place].dataset.u : null);
    // flip() repart des places vues à l'écran : on neutralise son décalage
    for (const x of corps.querySelectorAll('.rang-file')) { x.getAnimations().forEach(a => a.cancel()); const t = r.get(x.dataset.cle), n = x.getBoundingClientRect().top; if (t !== undefined && Math.abs(t - n) > 1) animer(x, [{ transform: `translateY(${t - n}px)` }, { transform: 'none' }], { duration: 300 }); }
    setTimeout(() => { glisseFile = false; }, 50);
  };
  addEventListener('pointermove', bouge); addEventListener('pointerup', fin); addEventListener('pointercancel', fin);
}
function peindreEnCours(neuf, sens = 1) {
  if (mode !== 'encours') return;
  const i = courant(), t = titres[i];
  if (neuf || !droite.querySelector('.encours')) {
    droite.replaceChildren(tetePanneau(el('a.contexte', { id: 'd-contexte' })), el('div.encours.defile', {},
      el('div.encours-image', { id: 'd-image' }, el('button.cadre', { 'aria-label': 'Ouvrir le lecteur plein écran', onclick: () => ouvrirPlein($('d-image').querySelector('.pochette')) })),
      el('div.encours-titre', {}, el('div', {}, el('a.ligne-texte', { id: 'd-titre' }), el('a.ligne-texte.par', { id: 'd-par', href: '#/artiste' })), el('span', { id: 'd-coeur' })),
      el('a.encart.artiste-carte', { href: '#/artiste' }, el('span.artiste-image', {}, TOUS.slice(0, TOUS.length < 8 ? 1 : 8).map(k => el('img', { src: image(titres[k], TOUS.length > 7), alt: '', loading: 'lazy' })), el('strong', { textContent: 'À propos de l’artiste' })), el('span.artiste-texte', {}, el('strong', { textContent: ARTISTE }), `${combien(TOUS.length)} • ${genres.length} genres`)),
      el('section.encart', {}, el('h3', { textContent: 'Crédits' }), el('dl', {}, el('dt', { textContent: ARTISTE }), el('dd', { textContent: 'Artiste' }), el('dt', { textContent: 'Suno' }), el('dd', { textContent: 'Création musicale' }), el('dt', { id: 'd-genre' }), el('dd', { textContent: 'Genre' }))),
      el('section.encart', { id: 'd-suite' })));
    nPanneau = -1;
  }
  $('d-contexte').textContent = nomContexte(); $('d-contexte').href = lienContexte();
  if (nPanneau !== i) {
    changerPochette(droite.querySelector('.cadre'), i, sens, true);
    remplacerTexte($('d-titre'), t.titre, sens); remplacerTexte($('d-par'), ARTISTE, sens);
    $('d-titre').href = lien(i);
    $('d-coeur').replaceChildren(boutonCoeur(i));
    $('d-genre').textContent = genre(i);
    peindreCoeurs(droite);
    nPanneau = i;
  }
  const s = aSuivre()[0];
  $('d-suite').hidden = !s;
  if (s && +$('d-suite').dataset.u !== s.u) {
    $('d-suite').dataset.u = s.u;
    $('d-suite').replaceChildren(el('header', {}, el('h3', { textContent: 'Titre suivant' }), el('button.texte', { textContent: 'Ouvrir la file', onclick: () => panneau('file') })), el('ol', {}, rangFile(s)));
  }
  recenser();
}
$('voir-encours').onclick = () => panneau(mode === 'encours' ? null : 'encours');
$('voir-file').onclick = $('plein-file').onclick = () => panneau(mode === 'file' ? null : 'file');
document.addEventListener('pointerdown', e => { if (mode && flottant() && !mobile.matches && !e.target.closest('.droite, #voir-file, #voir-encours, #plein-file, .menu, .menu-fond, .annonce')) panneau(null, false); });

/* ───────── Barre de lecture et mini-lecteur ───────── */
let clic = null;
document.addEventListener('click', e => {
  const h = e.target.closest('.carte, .piste, .raccourci, .meilleur, .rang-file, .entete, .actions, .biblio-liste li, .tuile');
  const p = h?.matches('.actions') ? page?.pochette : h?.querySelector('.pochette');
  clic = p ? { p, t: performance.now() } : null;
}, true);
function changerPochette(hote, i, sens, grande = false) {
  const vieille = hote.querySelector('.pochette:not(.sort)'), neuve = pochette(i, grande);
  for (const x of hote.querySelectorAll('.sort')) x.remove();
  hote.append(neuve);
  if (vieille) {
    vieille.classList.add('sort');
    animer(vieille, [{ transform: 'none' }, { transform: `translateX(${-sens * 105}%)` }], { duration: 480, easing: POSE, fill: 'forwards' }).fini.then(() => vieille.remove());
    animer(neuve, [{ transform: `translateX(${sens * 105}%)` }, { transform: 'none' }], { duration: 480, easing: POSE });
  }
  return neuve;
}
const onde = barreLigne($('barre-onde'), { surGlisse: s => { $('ecoule').textContent = minutes(s); } });
quand('titre', ({ i }) => { for (const id of ['voir-paroles', 'plein-paroles']) $(id).disabled = !aParoles(i); });
quand('titre', ({ i, sens }) => {
  const t = titres[i], premiere = !document.body.classList.contains('a-lecture');
  document.body.classList.add('a-lecture');
  document.documentElement.style.setProperty('--ct', t.fond);
  // Lancé d'un clic : la pochette vole jusqu'au lecteur. Sinon elle glisse dans le sens de la lecture.
  const source = clic && performance.now() - clic.t < 400 && clic.p.isConnected ? clic.p : null, bas = mobile.matches ? 'mini-image' : 'barre-image';
  clic = null;
  for (const id of ['barre-image', 'mini-image']) {
    if (source && id === bas && !pleinOuvert()) { $(id).replaceChildren(pochette(i)); voyager(source, $(id).firstChild, { rayonDe: 6, duree: 680 }); }
    else changerPochette($(id), i, sens);
  }
  remplacerTexte($('barre-titre'), t.titre, sens); remplacerTexte($('barre-par'), ARTISTE, sens);
  remplacerTexte($('mini-titre'), t.titre, sens); $('mini-par').textContent = ARTISTE;
  $('barre-titre').href = lien(i);
  $('total').textContent = minutes(t.duree);
  for (const id of ['barre-coeur', 'mini-coeur', 'plein-coeur']) $(id).dataset.aimer = i;
  peindreCoeurs();
  if (premiere && voulu && !flottant()) panneau(voulu, false); else if (mode === 'encours') peindreEnCours(false, sens);
  peindreTemps();
});
quand('file', () => { if (mode === 'file') peindreFile(); else if (mode === 'encours') peindreEnCours(); });
function peindreTemps() {
  onde.peindre();
  if (!onde.glisse) $('ecoule').textContent = minutes(audio.currentTime);
  $('mini-avance').style.transform = `scaleX(${duree() ? borne(audio.currentTime / duree(), 0, 1).toFixed(4) : 0})`;
  page?.temps?.();
}
quand('temps', peindreTemps);
quand('lecture', () => {
  const oui = joue();
  document.body.classList.toggle('en-lecture', oui);
  for (const b of document.querySelectorAll('[data-lecture]')) { b.classList.toggle('joue', oui); b.setAttribute('aria-label', oui ? 'Pause' : 'Lire'); }
  document.title = titreOnglet();
});
quand('attente', () => document.body.classList.toggle('charge', etat.attente && !audio.paused));
const sansReseau = () => document.documentElement.classList.toggle('hors-ligne', !reseau());
quand('gardes', () => { biblio.suivre(); page?.suivre?.(); });
quand('reseau', () => { sansReseau(); if (reseau() && audio.error && courant() >= 0) recharger(); });
quand('absent', () => annoncer('Titre non téléchargé'));
quand('coffre-plein', () => annoncer('Plus assez de place sur cet appareil'));
sansReseau();
quand('panne', () => (!jouable(courant()) ? !audio.paused && annoncer('Titre non téléchargé') : annoncer('Lecture impossible, vérifie ta connexion', { nom: 'Réessayer', faire: () => { const t = audio.currentTime; audio.load(); audio.currentTime = t; audio.play().catch(() => {}); } })));
for (const b of document.querySelectorAll('[data-lecture]')) b.onclick = basculer;
for (const b of document.querySelectorAll('[data-va]')) b.onclick = () => { const s = +b.dataset.va; suite(s); animer(b.querySelector('svg'), [{ transform: 'none' }, { transform: `translateX(${s * 5}px)` }, { transform: 'none' }], { duration: 320 }); };
for (const id of ['barre-coeur', 'mini-coeur', 'plein-coeur']) $(id).onclick = () => { if (courant() >= 0) basculerAime(courant(), $(id)); };

function peindreModes() {
  const r = etat.repeter;
  for (const b of document.querySelectorAll('[data-mode=alea]')) { b.setAttribute('aria-pressed', etat.alea); b.dataset.bulle = etat.alea ? 'Désactiver la lecture aléatoire' : 'Activer la lecture aléatoire'; }
  for (const b of document.querySelectorAll('[data-mode=repeter]')) { b.setAttribute('aria-pressed', r > 0); b.setAttribute('aria-label', ['Répéter', 'Répéter la liste, activé', 'Répéter ce titre, activé'][r]); b.dataset.bulle = ['Répéter', 'Répéter ce titre', 'Ne plus répéter'][r]; changerIcone(b, r === 2 ? 'repeter-un' : 'repeter'); }
}
quand('modes', peindreModes);
for (const b of document.querySelectorAll('.commandes [data-mode]')) b.onclick = () => {
  const s = b.querySelector('svg');
  if (b.dataset.mode === 'alea') { changerAlea(); animer(s, [{ transform: 'scaleY(1)' }, { transform: 'scaleY(-1)', offset: .5 }, { transform: 'scaleY(1)' }], { duration: 420 }); }
  else { changerRepeter(); animer(s, [{ transform: 'rotate(0)' }, { transform: 'rotate(180deg)' }], { duration: 520 }); }
};

function peindreVolume() {
  const v = etat.muet ? 0 : etat.volume;
  $('volume').value = v;
  $('volume').parentElement.style.setProperty('--v', v / 100);
  $('muet').setAttribute('aria-pressed', etat.muet);
  $('muet').setAttribute('aria-label', etat.muet ? 'Rétablir le son' : 'Couper le son');
  changerIcone($('muet'), v > 45 ? 'son' : v ? 'son-bas' : 'muet');
}
quand('volume', peindreVolume);
$('volume').oninput = e => changerVolume(+e.target.value);
$('muet').onclick = changerMuet;
$('bloc-volume').addEventListener('wheel', e => { e.preventDefault(); changerVolume(etat.volume - Math.sign(e.deltaY) * 5); }, { passive: false });

// Le plein écran prend toute la place ; le panneau revient ensuite tel qu'il était
quand('plein', oui => { if (!mobile.matches || !oui) panneau(oui || flottant() ? null : voulu, false); else panneau(null, false); });
$('voir-plein').onclick = $('barre-image').onclick = () => ouvrirPlein($('barre-image').firstElementChild);
$('plein-partager').onclick = () => partager(courant());
// Mini-lecteur : un appui l'ouvre, un glissement change de titre
{
  const m = $('mini'), textes = m.querySelector('.mini-textes');
  let d = null, bouge = false;
  m.addEventListener('pointerdown', e => { if (!e.target.closest('.coeur, .jouer')) { d = { x: e.clientX, y: e.clientY }; bouge = false; } });
  m.addEventListener('pointermove', e => { if (!d) return; const dx = e.clientX - d.x; if (Math.abs(dx) > 8) bouge = true; if (bouge) textes.style.transform = `translateX(${dx * .6}px)`; });
  const fin = e => {
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    d = null;
    textes.style.transform = '';
    if (bouge && Math.abs(dx) > 56) suite(dx < 0 ? 1 : -1);
    else { if (bouge) animer(textes, [{ transform: `translateX(${dx * .6}px)` }, { transform: 'none' }], { easing: POSE }); if (dy < -30) { bouge = true; ouvrirPlein($('mini-image').firstElementChild); } }
  };
  m.addEventListener('pointerup', fin);
  m.addEventListener('pointercancel', fin);
  $('mini-ouvrir').onclick = () => { if (!bouge) ouvrirPlein($('mini-image').firstElementChild); bouge = false; };
}

/* ───────── Mises à jour de la bibliothèque et des pages ───────── */
quand('playlists', () => { biblio.remplir(true); page?.rafraichir?.('playlists'); if (page?.nom && page.source) $('haut-nom').lastChild.textContent = liste(page.source)?.nom || page.nom; });
quand('aimes', () => { biblio.remplir(true); page?.rafraichir?.('aimes'); });
quand('communaute', () => { biblio.remplir(); page?.rafraichir?.('communaute'); });

/* ───────── Clavier ───────── */
const chercherIci = () => { if (mobile.matches && nomPage(chemin()) !== 'recherche') aller('#/recherche'); champ.focus(); champ.select(); };
addEventListener('keydown', e => {
  if (porteOuverte()) return;
  if (e.key === 'Escape') { if (menuOuvert()) fermerMenu(); else if (mode && flottant()) panneau(null, false); else if (pleinOuvert()) fermerPlein(); return; }
  if (e.target.closest?.('dialog')) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (pleinOuvert()) fermerPlein(); chercherIci(); return; }
  const texte = e.target.matches?.('input:not([type=range]), textarea');
  if (texte) return;
  if (e.ctrlKey || e.metaKey || e.shiftKey) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); suite(e.key === 'ArrowRight' ? 1 : -1); }
    if (e.ctrlKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); changerVolume(etat.volume + (e.key === 'ArrowUp' ? 5 : -5)); }
    return;
  }
  if (e.altKey) return;
  const curseur = e.target.matches?.('input[type=range]');
  const f = {
    ' ': () => basculer(), k: () => basculer(),
    ArrowRight: () => avancer(audio.currentTime + 5), ArrowLeft: () => avancer(audio.currentTime - 5),
    m: changerMuet, s: changerAlea, r: changerRepeter, q: () => $('voir-file').click(), p: () => { if (mobile.matches && !pleinOuvert()) ouvrirPlein($('mini-image').firstElementChild); $(pleinOuvert() ? 'plein-paroles' : 'voir-paroles').click(); },
    l: () => { if (courant() >= 0) basculerAime(courant(), pleinOuvert() ? $('plein-coeur') : mobile.matches ? $('mini-coeur') : $('barre-coeur')); },
    f: () => (pleinOuvert() ? fermerPlein() : ouvrirPlein((mobile.matches ? $('mini-image') : $('barre-image')).firstElementChild)),
    '/': chercherIci,
  }[e.key.length === 1 ? e.key.toLowerCase() : e.key];
  if (!f || (curseur && e.key.startsWith('Arrow')) || (e.key === ' ' && e.target.closest?.('button, a, [role=menuitem]'))) return;
  e.preventDefault();
  f();
});

// Bouton retour du téléphone, dans l'application : ferme ce qui est ouvert, puis revient en arrière, puis rend la main
quand('retour', () => {
  const d = document.querySelector('dialog[open]');
  if (porteOuverte()) envoyer('quitter');
  else if (d) d.dispatchEvent(new Event('cancel', { cancelable: true })) && d.close();
  else if (menuOuvert()) fermerMenu();
  else if (mode && flottant()) panneau(null, false);
  else if (pleinOuvert()) fermerPlein();
  else if (rang > 0) history.back();
  else envoyer('quitter');
});

/* ───────── Départ ───────── */
let etroit = null;
function adapter() {
  peindreGauche();
  const f = innerWidth < 1240;
  if (f !== etroit) { etroit = f; panneau(f ? null : voulu, false); }
  if (mobile.matches === false) document.body.classList.remove('feuille-ouverte');
}
history.replaceState({ rang }, '');
normaliser();
biblio.remplir();
adapter();
addEventListener('resize', adapter);
peindreModes(); peindreVolume();
poserInsignes();
afficher();
if (porteFermee()) ouvrirPorte();
demarrer();
if (!reprendre()) onde.peindre();
// Pendant le logo, la carte graphique prépare les effets des pages : la première ouverture ne saccade pas
const chauffe = el('div.chauffe', { 'aria-hidden': 'true' }, el('div.vue.p-liste', {}, el('div.vue-fond'), el('div.entete', {}, el('div.entete-image', {}, pochette(0, true)), el('div.jouer.grand', {}, el('span.disque'), el('span.glyphe')))),
  el('div.vol', { style: { left: '40px', top: '40px', width: '160px', height: '160px' } }, pochette(0, true)), el('div.ligne-texte.deborde', { textContent: 'ZelyMusic' }));
if (!calme.matches) {
  document.body.append(chauffe);
  for (const x of chauffe.querySelectorAll('.pochette, .jouer')) x.animate([{ transform: 'translateX(-30px) scale(.8)', opacity: .5 }, { transform: 'scale(1.1) rotateY(8deg)', opacity: 1 }], { duration: 700 });
}
await Promise.race([document.fonts.load('800 40px Figtree'), new Promise(r => setTimeout(r, 1200))]);
await new Promise(r => setTimeout(r, calme.matches ? 0 : Math.max(0, 620 - performance.now())));
document.body.classList.add('pret');
chauffe.remove();
setTimeout(() => $('demarrage').remove(), 400);
if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js');
export { combien };
