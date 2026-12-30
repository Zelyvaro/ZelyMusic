// Les pages : accueil, recherche, liste, titre, artiste, bibliothèque. Chacune rend { titre, noeuds, teinte, ... }.
import { el, icone, combien, dureeLongue, minutes, calme, mobile, memoire, melange } from './base.js';
import { titres, parId, genres, selections, playlists, liste, genre, TOUS, ARTISTE, ecoutes, listesRecentes, chercher, creerPlaylist, ajouterA, image } from './donnees.js';
import { etat, lancer, basculerListe, jouerDans, changerAlea, courant } from './lecteur.js';
import { animer, flip } from './mouvement.js';
import { pochette, carte, rayon, piste, tableau, boutonJouer, boutonCoeur, menuDe, renommer, partager, cleVoyage, lien, nom, eq, peindre, peindreCoeurs, barreOnde } from './composants.js';

const VIOLET = '#5b36d6';
const pied = () => el('footer.pied', {}, el('a', { href: 'https://zelyvaro.github.io/ZelyHub/', textContent: 'ZelyHub' }), el('span', { textContent: `Musiques de ${ARTISTE}, créées avec Suno` }));

/** Grand titre : taille ajustée à la place, lettres qui montent une à une. */
function grandTitre(texte, props = {}) {
  let k = 0;
  const h = el('h1.grand-titre', { 'aria-label': texte, ...props }, texte.split(' ').flatMap((mot, m) => [m ? ' ' : null, el('span.mot', { 'aria-hidden': 'true' }, [...mot].map(c => el('span', { textContent: c, style: { '--k': k++ } })))]));
  const ajuster = () => {
    const L = h.clientWidth;
    if (!L) return;
    const max = mobile.matches ? 40 : L > 900 ? 96 : L > 560 ? 76 : 56;
    let t = max;
    h.style.fontSize = t + 'px';
    while (t > 24 && (h.scrollWidth > L + 1 || h.scrollHeight > t * 1.12 * (t > max * .74 ? 1.5 : 2.5))) { t -= 3; h.style.fontSize = t + 'px'; }
  };
  new ResizeObserver(ajuster).observe(h);
  return h;
}
function entete(o, { type, infos, gros, agir }) {
  const p = pochette(o, true);
  p.dataset.voyage = cleVoyage(o);
  p.classList.add('incline');
  const h = grandTitre(nom(o), agir ? { onclick: agir, class: 'grand-titre modifiable' } : {});
  return { noeud: el('header.entete', {}, el('div.entete-image', {}, el('div.halo'), p), el('div.entete-texte', {}, el('span.type', { textContent: type }), h, el('p.infos', {}, ...infos))), pochette: p, gros };
}
const point = () => el('i.point', { 'aria-hidden': 'true' });
const intercaler = l => l.flatMap((x, k) => (k ? [point(), x] : [x]));

function actions(o, { source, contexte }) {
  const estT = typeof o === 'number';
  const b = boutonJouer('.grand', { data: { ...(estT ? { titre: o } : { source: o.id }), nom: nom(o) }, onclick: () => (estT ? jouerDans(source(), o, contexte) : basculerListe(source(), contexte)) });
  const alea = el('button.rond.mode', { data: { mode: 'alea' }, 'aria-label': 'Lecture aléatoire', 'aria-pressed': String(etat.alea), onclick: () => changerAlea() }, icone('alea'));
  return el('div.actions', {}, source().length ? b : null, estT ? boutonCoeur(o) : source().length ? alea : null,
    o.perso || o.aimes ? null : el('button.rond', { 'aria-label': 'Partager', onclick: () => partager(o) }, icone('partager')),
    el('button.rond', { 'aria-label': 'Options', onclick: e => menuDe(o, e.currentTarget, { source: source(), contexte }) }, icone('points')));
}

/* ───────── Accueil ───────── */
function accueil() {
  const h = new Date().getHours();
  const salut = h < 6 || h >= 18 ? 'Bonsoir' : h < 13 ? 'Bonjour' : 'Bon après-midi';
  const defaut = ['aimes', 'collection', 'a-fond', 'electro-house', 'en-francais', 'hard-techno', 'retour-au-calme', 'dance-pop'].map(liste);
  const vus = new Set();
  const raccourcis = [liste('aimes'), ...listesRecentes(), ...defaut].filter(l => l && !vus.has(l.id) && vus.add(l.id)).slice(0, 8);
  const page = {};
  const grille = el('div.raccourcis', {}, raccourcis.map((l, k) => {
    const p = pochette(l);
    p.dataset.voyage = cleVoyage(l);
    const r = el('div.raccourci', { data: { source: l.id }, style: { '--n': k } }, p, el('a', { href: lien(l), textContent: l.nom }), eq(),
      l.titres.length ? boutonJouer('.flottant', { data: { source: l.id, nom: l.nom }, onclick: () => basculerListe(liste(l.id).titres, l.id) }) : null);
    r.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') r.closest('.vue')?.style.setProperty('--teinte', l.couleur); });
    r.oncontextmenu = e => { e.preventDefault(); menuDe(l, e); };
    return r;
  }));
  const recents = ecoutes();
  const deListe = l => i => ({ source: l.titres, contexte: l.id });
  const parGenre = genres.filter(g => g.titres.length > 2).sort((a, b) => b.titres.length - a.titres.length);
  return Object.assign(page, {
    titre: 'ZelyMusic', nom: 'Accueil', teinte: VIOLET, classe: 'accueil',
    noeuds: [
      el('h1.salut', { textContent: salut }), grille,
      recents.length > 2 ? rayon('Écoutés récemment', recents, { options: () => ({ source: recents, contexte: 'recents' }) }) : null,
      rayon('Genres', genres), rayon('Sélections', [...selections].sort((a, b) => (a.id === 'collection') - (b.id === 'collection'))),
      ...parGenre.map(g => rayon(g.nom, g.titres, { href: lien(g), options: deListe(g) })),
      pied(),
    ],
  });
}

/* ───────── Recherche ───────── */
function recherche(texte = '') {
  const zone = el('div.resultats');
  const tuiles = () => el('section', {}, el('h2', { textContent: 'Parcourir tout' }), el('div.tuiles', {}, [...genres, ...selections].map((l, k) => {
    const t = el('a.tuile', { href: lien(l), style: { '--c': l.couleur, '--n': k } }, el('strong', { textContent: l.nom }), pochette(l, true));
    t.querySelector('.pochette').dataset.voyage = cleVoyage(l);
    return t;
  })));
  let dernier = null;
  const remplir = q => {
    q = q.trim();
    if (q === dernier) return;
    dernier = q;
    if (!q) { zone.replaceChildren(tuiles()); peindre(zone); return; }
    const r = chercher(q);
    if (!r.titres.length && !r.listes.length) { zone.replaceChildren(el('p.rien', { textContent: `Aucun résultat pour « ${q} »` })); return; }
    const { tete } = r;
    const cle = tete === 'artiste' ? 'artiste' : cleVoyage(tete);
    const ancienne = zone.querySelector('.meilleur')?.dataset.quoi;
    flip(zone, () => {
      const haut = cle === ancienne ? zone.querySelector('.meilleur') : meilleur(tete, r.titres, cle);
      zone.replaceChildren(
        el('div.haut-resultats', {}, el('section', {}, el('h2', { textContent: 'Meilleur résultat' }), haut),
          r.titres.length ? el('section', {}, el('h2', { textContent: 'Titres' }), el('ol.pistes.deja.compactes', {}, r.titres.slice(0, 4).map((i, n) => piste(i, { n, ordre: () => r.titres, contexte: 'recherche', sansGenre: true })))) : null),
        ...(r.listes.length ? [rayon('Genres et playlists', r.listes)] : []),
        ...(r.titres.length > 4 ? [el('section.suite-titres', {}, el('h2', { textContent: 'Tous les titres' }), el('ol.pistes.deja', {}, r.titres.slice(4).map((i, n) => piste(i, { n: n + 4, ordre: () => r.titres, contexte: 'recherche' }))))] : []));
    });
    peindre(zone); peindreCoeurs(zone);
  };
  remplir(texte);
  return { titre: 'Rechercher', nom: 'Rechercher', teinte: '#2b1a5e', classe: 'recherche', noeuds: [el('h1.salut.mobile', { textContent: 'Rechercher' }), zone, pied()], chercher: remplir };
}
function meilleur(o, source, cle) {
  if (o === 'artiste') {
    return el('div.meilleur', { data: { quoi: cle, source: 'artiste' } }, el('span.pochette.portrait', {}, icone('logo')), el('a.carte-nom', { href: '#/artiste', textContent: ARTISTE }), el('span.carte-info', { textContent: 'Artiste' }),
      boutonJouer('.flottant', { data: { source: 'artiste', nom: ARTISTE }, onclick: () => basculerListe(TOUS, 'artiste') }));
  }
  const estT = typeof o === 'number', p = pochette(o, true);
  p.dataset.voyage = cleVoyage(o);
  return el('div.meilleur', { data: { quoi: cle, ...(estT ? { titre: o } : { source: o.id }) } }, p, el('a.carte-nom', { href: lien(o), textContent: nom(o) }), el('span.carte-info', { textContent: estT ? `Titre, ${genre(o)}` : o.type }),
    boutonJouer('.flottant', { data: { ...(estT ? { titre: o } : { source: o.id }), nom: nom(o) }, onclick: () => (estT ? jouerDans([o, ...source.filter(i => i !== o)], o, 'recherche') : basculerListe(o.titres, o.id)) }));
}

/* ───────── Liste : genre, sélection, titres aimés, playlist ───────── */
function pageListe(id) {
  let l = liste(id);
  if (!l) return null;
  const zone = el('div.zone-liste');
  let t;
  const corps = () => {
    t = tableau(l.titres, { contexte: l.id, playlist: l.perso ? l.id : undefined, sansGenre: l.type === 'Genre' });
    const conseils = l.perso ? melange(TOUS.filter(i => !l.titres.includes(i))).slice(0, 6) : [];
    return [l.titres.length ? t.noeud : null,
      conseils.length ? el('section.conseils', {}, el('h2', { textContent: 'Recommandés' }), el('ol.pistes.deja', {}, conseils.map((i, n) => {
        const r = piste(i, { n, ordre: () => conseils, contexte: `titre:${titres[i].id}` });
        r.querySelector('.plus').replaceWith(el('button.ajouter', { textContent: 'Ajouter', 'aria-label': `Ajouter ${titres[i].titre}`, onclick: e => { e.stopPropagation(); ajouterA(l.id, i); } }));
        return r;
      }))) : null].filter(Boolean);
  };
  const infos = () => intercaler([el('a', { href: '#/artiste', textContent: ARTISTE }), el('span', { textContent: combien(l.titres.length) }), ...(l.titres.length ? [el('span', { textContent: dureeLongue(l.titres.reduce((a, i) => a + titres[i].duree, 0)) })] : [])]);
  const faire = () => {
    const e = entete(l, { type: l.type, infos: infos(), agir: l.perso ? () => renommer(l) : null });
    return { e, a: actions(l, { source: () => (t ? t.ordre() : l.titres), contexte: l.id }) };
  };
  const contenu = corps();
  let { e, a } = faire();
  zone.append(...contenu);
  const page = {
    titre: l.nom, nom: l.nom, teinte: l.couleur, classe: 'liste', pochette: e.pochette, noeuds: [e.noeud, a, zone, pied()],
    jouer: () => basculerListe(t.ordre(), l.id), source: l.titres.length ? l.id : null,
    rafraichir(quoi) {
      if (quoi === 'aimes' ? id !== 'aimes' : !l.perso) return;
      l = liste(id);
      if (!l) return;
      flip(zone, () => { zone.replaceChildren(...corps()); zone.querySelector('.pistes')?.classList.add('deja'); });
      const n = faire();
      n.e.noeud.classList.add('deja');
      e.noeud.replaceWith(n.e.noeud); a.replaceWith(n.a);
      e = n.e; a = n.a;
      peindre(); peindreCoeurs();
    },
  };
  return page;
}

/* ───────── Titre ───────── */
function pageTitre(id) {
  const i = parId.get(id);
  if (i === undefined) return null;
  const t = titres[i], g = liste(t.style), voisins = g.titres.filter(x => x !== i);
  const source = () => [i, ...voisins], contexte = `titre:${id}`;
  const e = entete(i, { type: 'Titre', infos: intercaler([el('a', { href: '#/artiste', textContent: ARTISTE }), el('a', { href: lien(g), textContent: g.nom }), el('span', { textContent: minutes(t.duree) })]) });
  const hote = el('div.grande-onde');
  let onde;
  const autres = melange(TOUS.filter(x => x !== i && titres[x].style !== t.style)).slice(0, 10);
  return {
    titre: `${t.titre}, ${ARTISTE}`, nom: t.titre, teinte: t.couleur, classe: 'titre', pochette: e.pochette, cible: i,
    noeuds: [e.noeud, actions(i, { source, contexte }), hote,
      voisins.length ? el('section.suite-titres', {}, el('h2', { textContent: `Aussi en ${g.nom}` }), tableau(voisins, { contexte: t.style, entete: false, sansGenre: true }).noeud) : null,
      rayon('À découvrir', autres, { options: () => ({ source: autres, contexte: 'decouvrir' }) }), pied()],
    jouer: () => jouerDans(source(), i, contexte), titreCible: i,
    pret() { onde = barreOnde(hote, { ouverte: true, titre: i }); }, temps() { onde?.peindre(); }, fin() { onde?.fermer(); },
  };
}

/* ───────── Artiste ───────── */
function artiste() {
  const mur = el('div.mur', { 'aria-hidden': 'true' }, [0, 1, 2, 3].map(r => {
    const l = TOUS.filter(i => i % 4 === r);
    return el('div.mur-rang', { style: { '--r': r } }, [...l, ...l, ...l].map(i => el('img', { src: image(titres[i]), alt: '', loading: 'lazy' })));
  }));
  let tout = false;
  const forts = liste('a-fond').titres, ordre = [...forts, ...TOUS.filter(i => !forts.includes(i))];
  const l = el('ol.pistes');
  const bouton = el('button.voir', { textContent: 'Tout afficher' });
  const poser = () => { l.replaceChildren(...ordre.slice(0, tout ? 99 : 5).map((i, n) => piste(i, { n, ordre: () => ordre, contexte: 'artiste' }))); };
  bouton.onclick = () => { tout = !tout; flip(l, () => { l.classList.add('deja'); poser(); }); bouton.textContent = tout ? 'Afficher moins' : 'Tout afficher'; peindre(); peindreCoeurs(); };
  poser();
  const b = boutonJouer('.grand', { data: { source: 'artiste', nom: ARTISTE }, onclick: () => basculerListe(ordre, 'artiste') });
  return {
    titre: ARTISTE, nom: ARTISTE, teinte: VIOLET, classe: 'artiste',
    noeuds: [el('header.entete-artiste', {}, mur, el('div.entete-texte', {}, grandTitre(ARTISTE), el('p.infos', {}, ...intercaler([el('span', { textContent: combien(TOUS.length) }), el('span', { textContent: `${genres.length} genres` }), el('span', { textContent: dureeLongue(titres.reduce((a, t) => a + t.duree, 0)) })])))),
      el('div.actions', {}, b, el('button.rond.mode', { data: { mode: 'alea' }, 'aria-label': 'Lecture aléatoire', 'aria-pressed': String(etat.alea), onclick: () => changerAlea() }, icone('alea')),
        el('button.rond', { 'aria-label': 'Partager', onclick: () => partager(liste('collection')) }, icone('partager'))),
      el('section.suite-titres', {}, el('h2', { textContent: 'Titres' }), l, bouton),
      rayon('Genres', genres), rayon('Sélections', selections), pied()],
    jouer: () => basculerListe(ordre, 'artiste'), source: 'artiste',
  };
}

/* ───────── Bibliothèque : colonne de gauche et onglet du téléphone ───────── */
export function creerBiblio({ mobile: grand = false } = {}) {
  let filtre = null, tri = memoire.lire('tri', 'recents'), cherche = '';
  const puces = el('div.puces', { role: 'group', 'aria-label': 'Filtrer la bibliothèque' });
  const l = el('ol.biblio-liste');
  const champ = el('input', { type: 'search', placeholder: 'Rechercher', 'aria-label': 'Rechercher dans la bibliothèque', autocomplete: 'off', oninput: () => { cherche = champ.value; remplir(true); } });
  const loupe = el('label.biblio-champ', {}, icone('chercher'), champ);
  const ordre = el('button.biblio-tri', { onclick: () => { tri = tri === 'recents' ? 'alpha' : 'recents'; memoire.ecrire('tri', tri); remplir(true); } }, el('span'), icone('tri'));
  function objets() {
    const base = [liste('aimes'), ...playlists(), ...selections, ...genres];
    let r = filtre === 'Titres' ? TOUS : filtre === 'Genres' ? genres : filtre === 'Playlists' ? base.filter(x => x.type !== 'Genre') : base;
    if (cherche.trim()) { const c = chercher(cherche); r = r.filter(x => (typeof x === 'number' ? c.titres.includes(x) : c.listes.some(y => y.id === x.id) || (x.id === 'aimes' && 'titres aimes'.includes(cherche.trim().toLowerCase())))); }
    if (tri === 'alpha') return [...r].sort((a, b) => nom(a).localeCompare(nom(b), 'fr'));
    const rec = filtre === 'Titres' ? ecoutes() : listesRecentes().map(x => x.id), rang = x => { const k = rec.indexOf(typeof x === 'number' ? x : x.id); return x.id === 'aimes' ? -1 : k < 0 ? 99 : k; };
    return [...r].sort((a, b) => rang(a) - rang(b));
  }
  const article = (o, k) => {
    const estT = typeof o === 'number', p = pochette(o);
    p.dataset.voyage = cleVoyage(o);
    const x = el('li', { data: { cle: cleVoyage(o), ...(estT ? { titre: o } : { source: o.id }) }, style: { '--n': Math.min(k, 14) } },
      el('a.biblio-article', { href: lien(o), 'data-lien': lien(o) }, p, el('span.quoi', {}, el('span.nom', { textContent: nom(o) }), el('span.par', { textContent: estT ? genre(o) : `${o.type}, ${combien(o.titres.length)}` })), eq()));
    x.ondblclick = () => (estT ? jouerDans(TOUS, o, 'collection') : o.titres.length && lancer(liste(o.id).titres, undefined, o.id));
    x.oncontextmenu = e => { e.preventDefault(); menuDe(o, e); };
    return x;
  };
  function peindrePuces() {
    flip(puces, () => puces.replaceChildren(...(filtre ? [el('button.rond.effacer', { data: { cle: 'x' }, 'aria-label': 'Effacer le filtre', onclick: () => choisir(null) }, icone('fermer'))] : []),
      ...['Playlists', 'Genres', 'Titres'].filter(n => !filtre || n === filtre).map(n => el('button.puce', { data: { cle: n }, 'aria-pressed': String(filtre === n), textContent: n, onclick: () => choisir(filtre === n ? null : n) }))));
  }
  const choisir = n => { filtre = n; peindrePuces(); remplir(true); };
  function remplir(anime) {
    ordre.firstChild.textContent = tri === 'recents' ? 'Récents' : 'Alphabétique';
    const o = objets(), poser = () => l.replaceChildren(...o.map(article));
    if (anime) { l.classList.add('deja'); flip(l, poser); } else poser();
    if (!o.length) l.append(el('li.rien', { textContent: `Aucun résultat pour « ${cherche.trim()} »` }));
    peindre(l); marquer();
  }
  const marquer = () => { for (const a of l.querySelectorAll('[data-lien]')) a.dataset.lien === location.hash ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); };
  peindrePuces();
  return { puces, outils: el('div.biblio-outils', {}, loupe, ordre), liste: l, remplir, marquer, grand };
}
export const nouvellePlaylist = () => { location.hash = `#/liste/${creerPlaylist()}`; };

function bibliotheque() {
  const b = creerBiblio({ mobile: true });
  b.remplir();
  return { titre: 'Bibliothèque', nom: 'Bibliothèque', teinte: '#3a2585', classe: 'bibliotheque', noeuds: [el('div.biblio-haut', {}, el('h1.salut', { textContent: 'Bibliothèque' }), el('button.rond', { 'aria-label': 'Créer une playlist', onclick: nouvellePlaylist }, icone('plus'))), b.puces, b.outils, b.liste, pied()], rafraichir: () => b.remplir(true) };
}

export function construire(chemin) {
  const [, page, ...reste] = chemin.split('/');
  const arg = decodeURIComponent(reste.join('/'));
  return (page === 'recherche' ? recherche(arg) : page === 'liste' ? pageListe(arg) : page === 'titre' ? pageTitre(arg) : page === 'artiste' ? artiste() : page === 'bibliotheque' ? bibliotheque() : null) || accueil();
}
export { courant, calme, animer, carte };
