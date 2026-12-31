// Les pages : accueil, recherche, liste, titre, artiste, bibliothèque. Chacune rend { titre, noeuds, teinte, ... }.
import { el, icone, combien, dureeLongue, minutes, mobile, memoire, melange } from './base.js';
import { titres, parId, genres, selections, playlists, liste, genre, TOUS, ARTISTE, ecoutes, listesRecentes, chercher, creerPlaylist, ajouterA, image } from './donnees.js';
import { etat, basculerListe, jouerDans, changerAlea, lancer } from './lecteur.js';
import { possible, listesGardees, titresGardes } from './horsligne.js';
import { flip } from './mouvement.js';
import { creerParoles } from './paroles.js';
import { pochette, carte, rayon, piste, tableau, boutonJouer, boutonCoeur, boutonGarder, menuDe, ouvrirMenu, renommer, partager, cleVoyage, lien, nom, eq, peindre, peindreCoeurs, barreOnde, compact, choisirAffichage, aimesPar } from './composants.js';
import { appli, LIENS, proposee, boutonInstaller } from './appli.js';

import { insigne } from './porte.js';
import { estAdmin } from './compte.js';
import { pageStats } from './stats.js';

const VIOLET = '#3d2a86';
const pied = () => el('footer.pied', {}, el('a', { href: 'https://zelyvaro.github.io/ZelyHub/', textContent: 'ZelyHub' }),
  appli ? el('span', { textContent: 'Version ' + appli.version }) : [el('a', { href: LIENS.windows, textContent: 'Application Windows' }), el('a', { href: LIENS.android, textContent: 'Application Android' })],
  el('span', { textContent: `Musiques de ${ARTISTE}, créées avec Suno` }));
const portrait = () => el('span.pochette.portrait', {}, icone('logo'));
/** Suite d'informations séparées par des points, comme sous un titre de playlist. */
const infos = (...l) => el('p.infos', {}, ...l.filter(Boolean).flatMap((x, k) => (k ? [el('i.point', { 'aria-hidden': 'true', textContent: '•' }), x] : [x])));
const auteur = () => el('span', { style: { display: 'flex', alignItems: 'center' } }, portrait(), el('a', { href: '#/artiste', textContent: ARTISTE }));
const total = l => `${combien(l.length)}${l.length ? `, ${dureeLongue(l.reduce((a, i) => a + titres[i].duree, 0))}` : ''}`;
const pageTitreTel = (texte, avecLogo = true) => el('h1.page-titre', {}, avecLogo ? insigne() : null, texte);

/** Grand titre : 96 px, réduit jusqu'à tenir dans la place. */
function grandTitre(texte, props = {}) {
  const { geant, ...reste } = props, h = el('h1.grand-titre', { ...reste, textContent: texte });
  const ajuster = () => {
    const L = h.clientWidth;
    if (!L) return;
    let k = 0;
    const tailles = mobile.matches ? (geant ? [56, 48, 40] : [28, 24, 22]) : L > 640 ? [96, 72, 56, 48, 40, 32] : [64, 48, 40, 32, 28];
    const tient = t => { h.style.fontSize = t + 'px'; return h.scrollWidth <= L + 1 && h.offsetHeight < t * (t > 60 ? 1.5 : 2.5); };
    while (k < tailles.length - 1 && !tient(tailles[k])) k++;
    h.style.fontSize = tailles[k] + 'px';
  };
  new ResizeObserver(ajuster).observe(h);
  document.fonts.ready.then(ajuster);
  return h;
}
function entete(o, { type, sous, agir }) {
  const p = pochette(o, true);
  p.dataset.voyage = cleVoyage(o);
  return { noeud: el('header.entete', {}, el('div.entete-image', {}, p), el('div.entete-texte', {}, el('span.type', { textContent: type }), grandTitre(nom(o), agir ? { onclick: agir, class: 'grand-titre modifiable' } : {}), sous)), pochette: p };
}
const boutonAlea = () => el('button.rond.mode', { data: { mode: 'alea' }, 'aria-label': 'Lecture aléatoire', 'aria-pressed': String(etat.alea), onclick: () => changerAlea() }, icone('alea'));
function boutonAffichage() {
  const texte = el('span'), b = el('button.affichage', { 'aria-haspopup': 'menu' }, texte), dessiner = () => { texte.textContent = compact() ? 'Compact' : 'Liste'; b.querySelector('svg')?.remove(); b.append(icone(compact() ? 'compact' : 'tri')); };
  const choix = (n, v, ic) => ({ icone: ic, nom: n, choisi: compact() === v, faire: () => { choisirAffichage(v); dessiner(); } });
  b.onclick = () => ouvrirMenu(b, null, [choix('Compact', true, 'compact'), choix('Liste', false, 'tri')]);
  dessiner();
  return b;
}
function actions(o, { source, contexte }) {
  const estT = typeof o === 'number', plein = source().length;
  const b = boutonJouer('.grand', { data: { ...(estT ? { titre: o } : { source: o.id }), nom: nom(o) }, onclick: () => (estT ? jouerDans(source(), o, contexte) : basculerListe(source(), contexte)) });
  return el('div.actions', {}, plein ? b : null, estT ? boutonCoeur(o) : plein ? boutonAlea() : null, estT || plein ? boutonGarder(o) : null,
    el('button.rond', { 'aria-label': `Options de ${nom(o)}`, onclick: e => menuDe(o, e.currentTarget, { source: source(), contexte }) }, icone('points')),
    !estT && plein ? boutonAffichage() : null);
}
/** Rangée de pastilles : une seule choisie. */
function filtres(noms, choisir, { tel } = {}) {
  let actif = noms[0];
  const b = noms.map(n => el('button.puce', { textContent: n, 'aria-pressed': String(n === actif), onclick: () => { actif = n; for (const x of b) x.setAttribute('aria-pressed', x.textContent === actif); choisir(actif); } }));
  return { noeud: el('div.filtres', { role: 'group', 'aria-label': 'Filtrer' }, tel ? insigne() : null, b), get actif() { return actif; } };
}

/* ───────── Accueil ───────── */
function accueil() {
  const zone = el('div.accueil');
  const defaut = [liste('aimes'), ...selections, ...genres];
  const vus = new Set();
  const raccourcis = [liste('aimes'), ...listesRecentes(), ...defaut].filter(l => l && !vus.has(l.id) && vus.add(l.id)).slice(0, 8);
  const deListe = l => () => ({ source: l.titres, contexte: l.id });
  const parGenre = genres.filter(g => g.titres.length).sort((a, b) => b.titres.length - a.titres.length);
  const recents = ecoutes();
  const grille = () => el('div.raccourcis', {}, raccourcis.map(l => {
    const p = pochette(l);
    p.dataset.voyage = cleVoyage(l);
    const r = el('div.raccourci', { data: { source: l.id } }, p, el('a', { href: lien(l), textContent: l.nom }), eq(),
      l.titres.length ? boutonJouer('.flottant', { data: { source: l.id, nom: l.nom }, onclick: () => basculerListe(liste(l.id).titres, l.id) }) : null);
    r.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') r.closest('.vue')?.style.setProperty('--teinte', l.couleur); });
    r.oncontextmenu = e => { e.preventDefault(); menuDe(l, e); };
    return r;
  }));
  const communaute = () => { const l = liste('communaute'); return l.titres.length ? rayon('Les plus aimés par la communauté', l.titres.slice(0, 12), { href: lien(l), options: i => ({ ...deListe(l)(), sousTitre: aimesPar(i) }) }) : null; };
  const contenus = {
    Tout: () => [grille(), communaute(), rayon('Genres', genres), recents.length > 2 ? rayon('Écoutés récemment', recents, { options: () => ({ source: recents, contexte: 'recents' }) }) : null, ...parGenre.map(g => rayon(g.nom, g.titres, { href: lien(g), options: deListe(g) }))],
    Genres: () => genres.filter(g => g.titres.length).map(g => rayon(g.nom, g.titres, { href: lien(g), options: deListe(g) })),
    Titres: () => [tableau(TOUS, { contexte: 'collection' }).noeud],
  };
  const poser = n => { zone.replaceChildren(...contenus[n]().filter(Boolean)); zone.dataset.filtre = n; zone.closest('.vue')?.scrollTo(0, 0); peindre(zone); peindreCoeurs(zone); };
  const f = filtres(Object.keys(contenus), poser, { tel: true });
  poser('Tout');
  if (proposee === 'android') f.noeud.append(boutonInstaller('.installer-tel'));
  return { titre: 'ZelyMusic', nom: 'Accueil', teinte: VIOLET, classe: 'accueil', noeuds: [f.noeud, zone, pied()], rafraichir(quoi) { if (quoi === 'communaute' && f.actif === 'Tout') { const y = zone.closest('.vue')?.scrollTop || 0; poser('Tout'); zone.closest('.vue')?.scrollTo(0, y); } } };
}

/* ───────── Recherche ───────── */
const TUILES = ['#7a3cf0', '#d81e78', '#1e4fd8', '#0b7a75', '#8d3bb8', '#c2410c', '#503aa8', '#2d6a4f', '#b0277a', '#3056d3', '#a3324a', '#5f7010'];
function recherche(texte = '') {
  const zone = el('div.resultats');
  const tuiles = () => {
    const pris = new Set();
    return el('section.parcourir', {}, el('h2', { textContent: 'Tout parcourir' }), el('div.tuiles', {}, [...genres, ...selections].map((l, k) => {
      const i = l.titres.find(x => !pris.has(x)) ?? l;
      pris.add(i);
      return el('a.tuile', { href: lien(l), style: { '--c': TUILES[k % TUILES.length] } }, el('strong', { textContent: l.nom }), pochette(i, true));
    })));
  };
  let dernier = null, r = null, filtre = 'Tout';
  const compactes = (l, contexte = 'recherche') => el('ol.pistes.sans-numero', {}, l.map((i, n) => piste(i, { n, ordre: () => r.titres, contexte, sansGenre: true })));
  function montrer() {
    const { tete } = r, cle = tete === 'artiste' ? 'artiste' : cleVoyage(tete), deja = zone.querySelector('.meilleur');
    const f = zone.querySelector('.filtres') || filtres(['Tout', 'Titres', 'Genres et playlists'], n => { filtre = n; montrer(); }).noeud;
    const blocs = filtre === 'Titres' ? [r.titres.length ? tableau(r.titres, { contexte: 'recherche' }).noeud : el('p.rien', { textContent: 'Aucun titre' })]
      : filtre !== 'Tout' ? [r.listes.length ? rayon('Genres et playlists', r.listes) : el('p.rien', { textContent: 'Aucun genre ni playlist' })]
        : [el('div.haut-resultats', {}, el('section', {}, el('h2', { textContent: 'Meilleur résultat' }), deja?.dataset.quoi === cle ? deja : meilleur(tete, r.titres, cle)),
          r.titres.length ? el('section', {}, el('h2', { textContent: 'Titres' }), compactes(r.titres.slice(0, 4))) : null),
        r.listes.length ? rayon('Genres et playlists', r.listes) : null];
    flip(zone, () => zone.replaceChildren(f, ...blocs.filter(Boolean)));
    peindre(zone); peindreCoeurs(zone);
  }
  const remplir = q => {
    q = q.trim();
    if (q === dernier) return;
    dernier = q;
    if (!q) { filtre = 'Tout'; zone.replaceChildren(tuiles()); return; }
    r = chercher(q);
    if (!r.titres.length && !r.listes.length) { zone.replaceChildren(el('p.rien', { textContent: `Aucun résultat pour « ${q} »` })); return; }
    montrer();
  };
  remplir(texte);
  return { titre: 'Rechercher', nom: 'Rechercher', teinte: '#121212', classe: 'recherche', noeuds: [zone, pied()], chercher: remplir };
}
function meilleur(o, source, cle) {
  if (o === 'artiste') {
    return el('div.meilleur', { data: { quoi: cle, source: 'artiste' } }, portrait(), el('a.carte-nom', { href: '#/artiste', textContent: ARTISTE }), el('span.carte-info', { textContent: 'Artiste' }),
      boutonJouer('.flottant', { data: { source: 'artiste', nom: ARTISTE }, onclick: () => basculerListe(TOUS, 'artiste') }));
  }
  const estT = typeof o === 'number', p = pochette(o, true);
  p.dataset.voyage = cleVoyage(o);
  return el('div.meilleur', { data: { quoi: cle, ...(estT ? { titre: o } : { source: o.id }) } }, p, el('a.carte-nom', { href: lien(o), textContent: nom(o) }), el('span.carte-info', { textContent: estT ? `Titre • ${ARTISTE}` : `${o.type} • ${combien(o.titres.length)}` }),
    boutonJouer('.flottant', { data: { ...(estT ? { titre: o } : { source: o.id }), nom: nom(o) }, onclick: () => (estT ? jouerDans([o, ...source.filter(i => i !== o)], o, 'recherche') : basculerListe(o.titres, o.id)) }));
}

/* ───────── Liste : genre, sélection, titres aimés, playlist ───────── */
function pageListe(id) {
  let l = liste(id);
  if (!l) return null;
  const zone = el('div.zone-liste');
  let t;
  const corps = () => {
    t = tableau(l.titres, { contexte: l.id, playlist: l.perso ? l.id : undefined, sansGenre: l.type === 'Genre', aimes: l.communaute });
    const conseils = l.perso ? melange(TOUS.filter(i => !l.titres.includes(i))).slice(0, 6) : [];
    return [l.titres.length ? t.noeud : l.type === 'Genre' || l.communaute ? el('p.rien', { textContent: 'Aucun titre' }) : null,
      conseils.length ? el('section.conseils', {}, el('h2', { textContent: 'Recommandés' }), el('ol.pistes.sans-numero', {}, conseils.map((i, n) => {
        const r = piste(i, { n, ordre: () => conseils, contexte: `titre:${titres[i].id}`, sansGenre: true });
        r.querySelector('.plus').replaceWith(el('button.ajouter', { textContent: 'Ajouter', 'aria-label': `Ajouter ${titres[i].titre}`, onclick: e => { e.stopPropagation(); ajouterA(l.id, i); } }));
        return r;
      }))) : null].filter(Boolean);
  };
  const faire = () => {
    const e = entete(l, { type: l.type, sous: infos(l.perso || l.aimes ? null : auteur(), el('span', { textContent: total(l.titres) })), agir: l.perso ? () => renommer(l) : null });
    return { e, a: actions(l, { source: () => (t ? t.ordre() : l.titres), contexte: l.id }) };
  };
  const contenu = corps();
  let { e, a } = faire();
  zone.append(...contenu);
  return {
    titre: l.nom, nom: l.nom, teinte: l.couleur, classe: 'liste', pochette: e.pochette, noeuds: [e.noeud, a, zone, pied()],
    jouer: () => basculerListe(t.ordre(), l.id), source: l.titres.length ? l.id : null,
    rafraichir(quoi) {
      if (quoi === 'aimes' ? id !== 'aimes' : quoi === 'communaute' ? !l.communaute : !l.perso) return;
      l = liste(id);
      if (!l) return;
      flip(zone, () => zone.replaceChildren(...corps()));
      const n = faire();
      e.noeud.replaceWith(n.e.noeud); a.replaceWith(n.a);
      e = n.e; a = n.a;
      peindre(); peindreCoeurs();
    },
  };
}

/* ───────── Titre ───────── */
function pageTitre(id) {
  const i = parId.get(id);
  if (i === undefined) return null;
  const t = titres[i], g = liste(t.style), voisins = g.titres.filter(x => x !== i);
  const source = () => [i, ...voisins], contexte = `titre:${id}`;
  const e = entete(i, { type: 'Titre', sous: infos(auteur(), el('a', { href: lien(g), textContent: g.nom }), el('span', { textContent: minutes(t.duree) })) });
  const hote = el('div.grande-onde');
  let onde;
  const autres = melange(TOUS.filter(x => x !== i && titres[x].style !== t.style)).slice(0, 10);
  return {
    titre: `${t.titre}, ${ARTISTE}`, nom: t.titre, teinte: t.fond, classe: 'titre', pochette: e.pochette,
    noeuds: [e.noeud, actions(i, { source, contexte }), hote,
      voisins.length ? el('section.suite-titres', {}, el('h2', { textContent: `Aussi en ${g.nom}` }), tableau(voisins, { contexte: t.style, entete: false, sansGenre: true }).noeud) : null,
      autres.length ? rayon('À découvrir', autres, { options: () => ({ source: autres, contexte: 'decouvrir' }) }) : null, pied()],
    jouer: () => jouerDans(source(), i, contexte), titreCible: i,
    pret() { onde = barreOnde(hote, { ouverte: true, titre: i }); }, temps() { onde?.peindre(); }, fin() { onde?.fermer(); },
  };
}

/* ───────── Artiste ───────── */
function artiste() {
  const mur = TOUS.length < 8 ? el('div.mur-seul', { 'aria-hidden': 'true' }, el('img', { src: image(titres[0]), alt: '' })) : el('div.mur', { 'aria-hidden': 'true' }, [0, 1, 2, 3].map(r => {
    const l = TOUS.filter(i => i % 4 === r);
    return el('div.mur-rang', { style: { '--r': r } }, [...l, ...l, ...l].map(i => el('img', { src: image(titres[i]), alt: '', loading: 'lazy' })));
  }));
  let tout = false;
  const ordre = TOUS;
  const l = el('ol.pistes');
  const bouton = el('button.voir', { textContent: 'Voir plus' });
  const poser = () => l.replaceChildren(...ordre.slice(0, tout ? 99 : 5).map((i, n) => piste(i, { n, ordre: () => ordre, contexte: 'artiste' })));
  bouton.onclick = () => { tout = !tout; flip(l, poser); bouton.textContent = tout ? 'Voir moins' : 'Voir plus'; peindre(); peindreCoeurs(); };
  poser();
  return {
    titre: ARTISTE, nom: ARTISTE, teinte: VIOLET, classe: 'artiste',
    noeuds: [el('header.entete-artiste', {}, mur, el('div.entete-texte', {}, grandTitre(ARTISTE, { geant: true }), infos(el('span', { textContent: total(TOUS) })))),
      el('div.actions', {}, boutonJouer('.grand', { data: { source: 'artiste', nom: ARTISTE }, onclick: () => basculerListe(ordre, 'artiste') }), boutonAlea(),
        el('button.rond', { 'aria-label': 'Partager', onclick: () => partager(liste('collection')) }, icone('partager'))),
      el('section', {}, el('h2', { textContent: 'Titres', style: { marginBottom: '12px' } }), l, ordre.length > 5 ? bouton : null),
      rayon('Genres', genres), pied()],
    jouer: () => basculerListe(ordre, 'artiste'), source: 'artiste',
  };
}

/* ───────── Bibliothèque : colonne de gauche et onglet du téléphone ───────── */
export function creerBiblio() {
  let filtre = null, tri = memoire.lire('tri', 'recents'), cherche = '';
  const puces = el('div.puces', { role: 'group', 'aria-label': 'Filtrer la bibliothèque' });
  const l = el('ol.biblio-liste');
  const champ = el('input', { type: 'search', placeholder: 'Rechercher', 'aria-label': 'Rechercher dans la bibliothèque', autocomplete: 'off', oninput: () => { cherche = champ.value; loupe.classList.toggle('plein-champ', !!cherche); remplir(true); } });
  const loupe = el('label.biblio-champ', {}, icone('chercher'), champ);
  const ordre = el('button.biblio-tri', { onclick: () => { const c = (n, v) => ({ icone: tri === v ? 'ok' : 'tri', nom: n, choisi: tri === v, faire: () => { tri = v; memoire.ecrire('tri', v); remplir(true); } }); ouvrirMenu(ordre, null, [c('Récents', 'recents'), c('Alphabétique', 'alpha')]); } }, el('span'), icone('tri'));
  function objets() {
    const tous = liste('communaute'), base = [liste('aimes'), ...playlists(), ...(tous.titres.length ? [tous] : []), ...selections, ...genres];
    let r = filtre === 'Titres' ? TOUS : filtre === 'Genres' ? genres : filtre === 'Playlists' ? base.filter(x => x.type !== 'Genre') : filtre === 'Téléchargés' ? [...listesGardees(), ...titresGardes()] : base;
    if (cherche.trim()) { const c = chercher(cherche); r = r.filter(x => (typeof x === 'number' ? c.titres.includes(x) : c.listes.some(y => y.id === x.id) || (x.id === 'aimes' && 'titres aimes'.includes(cherche.trim().toLowerCase())))); }
    const haut = x => (x.id === 'aimes' ? 0 : 1);
    if (tri === 'alpha') return [...r].sort((a, b) => haut(a) - haut(b) || nom(a).localeCompare(nom(b), 'fr'));
    const rec = filtre === 'Titres' ? ecoutes() : listesRecentes().map(x => x.id), rang = x => { const k = rec.indexOf(typeof x === 'number' ? x : x.id); return k < 0 ? 99 : k; };
    return [...r].sort((a, b) => haut(a) - haut(b) || rang(a) - rang(b));
  }
  const article = o => {
    const estT = typeof o === 'number', p = pochette(o);
    p.dataset.voyage = cleVoyage(o);
    const x = el('li', { data: { cle: cleVoyage(o), ...(estT ? { titre: o } : { source: o.id }) } },
      el('a.biblio-article', { href: lien(o), 'data-lien': lien(o) }, p, el('span.quoi', {}, el('span.nom', { textContent: nom(o) }), el('span.par', {}, icone('garde', 'marque-garde'), o.aimes ? icone('epingle') : null, estT ? `Titre • ${genre(o)}` : `${o.type} • ${combien(o.titres.length)}`)), eq()));
    x.ondblclick = () => (estT ? jouerDans(TOUS, o, 'collection') : o.titres.length && lancer(liste(o.id).titres, undefined, o.id));
    x.oncontextmenu = e => { e.preventDefault(); menuDe(o, e); };
    return x;
  };
  function peindrePuces() {
    flip(puces, () => puces.replaceChildren(...(filtre ? [el('button.rond.effacer', { data: { cle: 'x' }, 'aria-label': 'Effacer le filtre', onclick: () => choisir(null) }, icone('fermer'))] : []),
      ...['Playlists', 'Genres', 'Titres', ...(possible && (filtre === 'Téléchargés' || listesGardees().length || titresGardes().length) ? ['Téléchargés'] : [])].filter(n => !filtre || n === filtre).map(n => el('button.puce', { data: { cle: n }, 'aria-pressed': String(filtre === n), textContent: n, onclick: () => choisir(filtre === n ? null : n) }))));
  }
  const choisir = n => { filtre = n; peindrePuces(); remplir(true); };
  function remplir(anime) {
    ordre.firstChild.textContent = tri === 'recents' ? 'Récents' : 'Alphabétique';
    const o = objets(), poser = () => l.replaceChildren(...o.map(article));
    anime ? flip(l, poser) : poser();
    if (!o.length) l.append(el('li.rien', { textContent: cherche.trim() ? `Aucun résultat pour « ${cherche.trim()} »` : 'Aucun téléchargement' }));
    peindre(l); marquer();
  }
  const marquer = () => { for (const a of l.querySelectorAll('[data-lien]')) a.dataset.lien === location.hash ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); };
  peindrePuces();
  // La pastille et le filtre des téléchargements suivent les choix
  let vus = '';
  const suivre = () => { const n = [...listesGardees().map(x => x.id), ...titresGardes()].join(); if (n === vus) return; vus = n; if (n || filtre !== 'Téléchargés') peindrePuces(); if (filtre === 'Téléchargés') remplir(true); };
  vus = [...listesGardees().map(x => x.id), ...titresGardes()].join();
  return { suivre, puces, outils: el('div.biblio-outils', {}, loupe, ordre), liste: l, remplir, marquer };
}
export const nouvellePlaylist = () => { location.hash = `#/liste/${creerPlaylist()}`; };

function bibliotheque() {
  const b = creerBiblio();
  b.remplir();
  return { titre: 'Bibliothèque', nom: 'Bibliothèque', teinte: '#121212', classe: 'bibliotheque', noeuds: [el('div.biblio-haut', {}, pageTitreTel('Bibliothèque'), el('button.rond', { 'aria-label': 'Créer une playlist', onclick: nouvellePlaylist }, icone('plus'))), b.puces, b.outils, b.liste, pied()], suivre: b.suivre, rafraichir: () => b.remplir(true) };
}

/* ───────── Paroles du titre en cours ───────── */
function pageParoles() {
  const cadre = el('div.paroles-cadre');
  let v;
  return { titre: 'Paroles', nom: 'Paroles', teinte: '#121212', classe: 'paroles', noeuds: [cadre], pret() { v = creerParoles(cadre); }, fin() { v.fermer(); } };
}

export function construire(chemin) {
  const [, page, ...reste] = chemin.split('/');
  const arg = decodeURIComponent(reste.join('/'));
  return (page === 'recherche' ? recherche(arg) : page === 'liste' ? pageListe(arg) : page === 'titre' ? pageTitre(arg) : page === 'paroles' ? pageParoles() : page === 'artiste' ? artiste() : page === 'bibliotheque' ? bibliotheque() : page === 'stats' && estAdmin() ? pageStats() : null) || accueil();
}
export { carte };
