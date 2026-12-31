// Briques de l'interface : pochettes, cartes, rangées de titres, menus, fenêtres, barre de progression en onde.
import { $, el, icone, minutes, combien, borne, calme, mobile, quand, memoire } from './base.js';
import { titres, image, genre, ARTISTE, estAime, aimer, liste, nombreAimes, playlists, creerPlaylist, ajouterA, changerPlaylist, supprimerPlaylist } from './donnees.js';
import { audio, etat, courant, joue, duree, lancer, jouerDans, basculerListe, ajouterFile, avancer } from './lecteur.js';
import { possible, jouable, choisi, suivi, garder, oublier, poids, listeQuiGarde } from './horsligne.js';
import { chaqueImage, reveiller, son } from './pouls.js';
import { animer, annoncer, eclater, flip, recenser, POSE } from './mouvement.js';

const estTitre = o => typeof o === 'number';
export const cleVoyage = o => (estTitre(o) ? `titre:${titres[o].id}` : `liste:${o.id}`);
export const lien = o => (estTitre(o) ? `#/titre/${titres[o].id}` : `#/liste/${o.id}`);
export const nom = o => (estTitre(o) ? titres[o].titre : o.nom);

/* ───────── Pochettes ───────── */
export function pochette(o, grande = false) {
  const img = (src, attrs = {}) => el('img', { src, alt: '', draggable: 'false', decoding: 'async', ...attrs });
  const p = el('span.pochette');
  if (estTitre(o)) {
    const t = titres[o];
    if (grande) p.style.backgroundImage = `url(${image(t, true)})`;
    p.append(img(image(t, !grande), grande ? {} : { loading: 'lazy' }));
  } else if (o.image) {
    if (grande) p.style.backgroundImage = `url(${o.vignette})`;
    p.append(img(grande ? o.image : o.vignette, grande ? {} : { loading: 'lazy' }));
  } else if (o.aimes) { p.classList.add('aimes'); p.append(icone('coeur-plein')); }
  else if (o.titres.length >= 4) { p.classList.add('mosaique'); p.append(...o.titres.slice(0, 4).map(i => img(image(titres[i], !grande)))); }
  else if (o.titres.length) p.append(img(image(titres[o.titres[0]], !grande)));
  else { p.classList.add('vide'); p.append(icone('note')); }
  return p;
}

export const eq = () => el('span.eq', { 'aria-hidden': 'true' }, el('i'), el('i'), el('i'), el('i'));
export function boutonJouer(classe, props) {
  return el('button.jouer' + classe, props, el('span.disque'), el('span.glyphe'));
}
export function boutonCoeur(i) {
  const b = el('button.rond.coeur', { data: { aimer: i }, 'aria-pressed': 'false', 'aria-label': 'Ajouter aux titres aimés' }, icone('ajoute'), icone('ajoute-plein', 'rempli'));
  b.onclick = e => { e.stopPropagation(); basculerAime(i, b); };
  return b;
}
export function basculerAime(i, b) {
  const oui = aimer(i);
  if (oui && b) eclater(b);
  annoncer(oui ? 'Ajouté aux titres aimés' : 'Retiré des titres aimés');
}

/* ───────── Téléchargement, pour écouter hors ligne ───────── */
const mega = is => `${Math.max(1, Math.round(poids(is) / 1e6))} Mo`;
export function basculerGarde(o) {
  if (!choisi(o)) { garder(o); return; }
  if (estTitre(o)) {
    const l = listeQuiGarde(o);
    if (l) { annoncer(`Téléchargé avec ${l.nom}`, { nom: 'Ouvrir', faire: () => vaVers(lien(l)) }); return; }
    oublier(o); annoncer('Téléchargement supprimé'); return;
  }
  const is = liste(o.id)?.titres || [];
  fenetre('Supprimer le téléchargement ?', el('p', { textContent: `${o.nom}, ${mega(is)}` }), f => [
    el('button.texte', { textContent: 'Annuler', onclick: f }),
    el('button.primaire', { textContent: 'Supprimer', onclick: () => { f(); oublier(o); annoncer('Téléchargement supprimé'); } })]);
}
export function boutonGarder(o) {
  if (!possible) return null;
  const b = el('button.rond.garder', { data: { garder: cleVoyage(o) }, onclick: () => basculerGarde(o) }, icone('garder'), icone('garde', 'rempli'), el('i.anneau', { 'aria-hidden': 'true' }));
  peindreGarde(b, o);
  return b;
}
function peindreGarde(b, o) {
  const { etat: e, part } = suivi(o), texte = { non: 'Télécharger', attente: 'En attente', cours: 'Annuler le téléchargement', ok: 'Supprimer le téléchargement' }[e];
  b.dataset.etat = e;
  b.style.setProperty('--part', part.toFixed(3));
  b.setAttribute('aria-pressed', e === 'ok');
  b.setAttribute('aria-label', texte);
  b.dataset.bulle = texte;
}
const objetDe = c => (c.startsWith('titre:') ? titres.findIndex(t => t.id === c.slice(6)) : liste(c.slice(6)));
/** Marques de téléchargement, et titres grisés quand ils ne sont pas sur l'appareil et qu'il n'y a pas de réseau. */
export function peindreGardes(racine = document) {
  if (!possible) return;
  const etats = new Map(), de = i => { if (!etats.has(i)) etats.set(i, { e: suivi(i).etat, absent: !jouable(i) }); return etats.get(i); };
  for (const e of racine.querySelectorAll('[data-titre]:not(.jouer)')) { const { e: s, absent } = de(+e.dataset.titre); e.classList.toggle('garde', s === 'ok'); e.classList.toggle('arrive', s === 'cours' || s === 'attente'); e.classList.toggle('absent', absent); }
  for (const e of racine.querySelectorAll('.biblio-liste [data-source]')) { const l = liste(e.dataset.source), s = l ? suivi(l).etat : 'non'; e.classList.toggle('garde', s === 'ok'); e.classList.toggle('arrive', s === 'cours' || s === 'attente'); }
  for (const b of racine.querySelectorAll('[data-garder]')) { const o = objetDe(b.dataset.garder); if (o !== null && o !== -1) peindreGarde(b, o); }
}
quand('gardes reseau', () => peindreGardes());

/* ───────── Cartes et rayons ───────── */
/** `source` : la liste jouée quand la carte est un titre. */
export function carte(o, { source, contexte, sousTitre } = {}) {
  const grande = pochette(o, true);
  grande.dataset.voyage = cleVoyage(o);
  const lecture = estTitre(o)
    ? boutonJouer('.flottant', { data: { titre: o, nom: nom(o) }, onclick: () => jouerDans(source, o, contexte) })
    : boutonJouer('.flottant', { data: { source: o.id, nom: nom(o) }, onclick: () => basculerListe(liste(o.id).titres, o.id) });
  const c = el('article.carte', { data: estTitre(o) ? { titre: o } : { source: o.id } },
    el('div.carte-image', {}, grande, eq()),
    el('a.carte-nom', { href: lien(o), textContent: nom(o) }),
    el('span.carte-info', { textContent: sousTitre ?? (estTitre(o) ? genre(o) : o.type === 'Genre' ? combien(o.titres.length) : `${o.type} • ${combien(o.titres.length)}`) }),
    estTitre(o) || o.titres.length ? lecture : null);
  c.oncontextmenu = e => { e.preventDefault(); menuDe(o, e, { source, contexte }); };
  return c;
}
export function rayon(titre, objets, { href, options } = {}) {
  const bande = el('div.bande', {}, objets.map(o => carte(o, options?.(o))));
  const va = s => bande.scrollBy({ left: s * bande.clientWidth * .8, behavior: calme.matches ? 'auto' : 'smooth' });
  const g = el('button.fleche.g', { 'aria-label': `${titre}, reculer`, onclick: () => va(-1) }, icone('gauche')), d = el('button.fleche.d', { 'aria-label': `${titre}, avancer`, onclick: () => va(1) }, icone('droite'));
  const r = el('section.rayon', { 'aria-label': titre },
    el('header', {}, el('h2', {}, href ? el('a', { href, textContent: titre }) : titre), href ? el('a.tout', { href, textContent: 'Tout afficher' }) : null), bande, g, d);
  const maj = () => {
    g.disabled = bande.scrollLeft < 4; d.disabled = bande.scrollLeft + bande.clientWidth > bande.scrollWidth - 4;
    r.classList.toggle('suite-g', !g.disabled); r.classList.toggle('suite-d', !d.disabled);
  };
  bande.addEventListener('scroll', maj, { passive: true });
  new ResizeObserver(maj).observe(bande);
  return r;
}

/* ───────── Rangées de titres ───────── */
export const aimesPar = i => `${nombreAimes(i)} j’aime`;
export function piste(i, { n, ordre, contexte, playlist, sansGenre, aimes } = {}) {
  const t = titres[i], lire = () => jouerDans(ordre(), i, contexte);
  const vignette = pochette(i);
  vignette.dataset.voyage = `titre:${t.id}`;
  const l = el('li.piste', { data: { titre: i, cle: t.id } },
    el('button.numero', { data: { nom: t.titre }, onclick: e => { e.stopPropagation(); lire(); } }, el('span.n', { textContent: n + 1 }), eq(), el('span.glyphe')),
    el('span.ident', {}, vignette, el('span.quoi', {}, el('a.nom', { href: lien(i), textContent: t.titre }), el('a.par', { href: '#/artiste' }, icone('garde', 'marque-garde'), ARTISTE, aimes ? el('span.par-aimes', { textContent: ` • ${aimesPar(i)}` }) : null))),
    aimes ? el('span.genre', { textContent: nombreAimes(i) }) : sansGenre ? el('span.vide-genre') : el('a.genre', { href: `#/liste/${t.style}`, textContent: genre(i) }),
    boutonCoeur(i),
    el('time', { textContent: minutes(t.duree) }),
    el('button.rond.plus', { 'aria-label': `Options de ${t.titre}`, 'data-bulle': 'Options', onclick: e => { e.stopPropagation(); menuDe(i, e.currentTarget, { source: ordre(), contexte, playlist }); } }, icone('points')));
  l.ondblclick = e => { if (!e.target.closest('button, a')) lire(); };
  l.onclick = e => {
    if (matchMedia('(hover: none)').matches || mobile.matches) { if (!e.target.closest('button')) { e.preventDefault(); e.stopPropagation(); lire(); } return; }
    if (e.target.closest('a, button')) return;
    for (const x of document.querySelectorAll('.piste.choisie')) x.classList.remove('choisie');
    l.classList.add('choisie');
  };
  l.oncontextmenu = e => { e.preventDefault(); menuDe(i, e, { source: ordre(), contexte, playlist }); };
  return l;
}
/** Affichage des listes : normal, ou compact sur une ligne. */
export const compact = () => memoire.lire('compact', false);
export function choisirAffichage(v) { memoire.ecrire('compact', v); for (const t of document.querySelectorAll('.tableau')) t.classList.toggle('compact', v); }
/** Liste complète avec tri par colonne. */
export function tableau(is, { contexte, playlist, entete = true, sansGenre, aimes } = {}) {
  let tri = null, sens = 1, ordre = [...is];
  const lignes = el('ol.pistes');
  const poser = () => lignes.replaceChildren(...ordre.map((i, n) => piste(i, { n, ordre: () => ordre, contexte, playlist, sansGenre, aimes })));
  const cles = { titre: i => titres[i].titre, genre: i => genre(i) || '', duree: i => titres[i].duree };
  const trier = k => {
    if (tri !== k) { tri = k; sens = 1; } else if (sens > 0) sens = -1; else { tri = null; sens = 1; }
    ordre = [...is];
    if (tri) ordre.sort((a, b) => { const x = cles[tri](a), y = cles[tri](b); return sens * (typeof x === 'number' ? x - y : x.localeCompare(y, 'fr')); });
    const rang = new Map(ordre.map((i, n) => [String(i), n]));
    flip(lignes, () => {
      lignes.append(...[...lignes.children].sort((a, b) => rang.get(a.dataset.titre) - rang.get(b.dataset.titre)));
      [...lignes.children].forEach((l, n) => { l.querySelector('.n').textContent = n + 1; });
    });
    for (const b of tete.querySelectorAll('button')) { const ici = b.dataset.k === tri; b.classList.toggle('tri', ici); b.classList.toggle('inverse', ici && sens < 0); }
  };
  const col = (k, texte) => el(`button.col-${k}`, { data: { k }, 'aria-label': `Trier par ${texte.toLowerCase()}`, onclick: () => trier(k) }, k === 'duree' ? icone('horloge') : texte, icone('fleche-haut', 'sens'));
  const tete = el('div.pistes-tete', {}, el('span', { textContent: '#' }), col('titre', 'Titre'), sansGenre ? el('span') : aimes ? el('span', { textContent: 'J’aime' }) : col('genre', 'Genre'), el('span'), col('duree', 'Durée'), el('span'));
  poser();
  return { noeud: el('div', { class: 'tableau' + (sansGenre ? ' sans-genre' : '') + (compact() ? ' compact' : '') }, entete ? tete : null, lignes), lignes, ordre: () => ordre };
}

/* ───────── Peindre l'état de lecture partout ───────── */
export function peindre(racine = document) {
  const i = courant(), oui = joue();
  for (const e of racine.querySelectorAll('[data-titre]')) { const ici = +e.dataset.titre === i; e.classList.toggle('actif', ici); e.classList.toggle('joue', ici && oui); }
  for (const e of racine.querySelectorAll('[data-source]')) { const ici = i >= 0 && e.dataset.source === etat.contexte; e.classList.toggle('actif', ici); e.classList.toggle('joue', ici && oui); }
  for (const e of racine.querySelectorAll('.jouer[data-nom], .numero[data-nom]')) e.setAttribute('aria-label', `${(e.matches('.joue') || e.closest('.piste.joue')) ? 'Mettre en pause' : 'Lire'} ${e.dataset.nom}`);
  peindreGardes(racine);
  recenser();
}
export function peindreCoeurs(racine = document) {
  for (const b of racine.querySelectorAll('[data-aimer]')) {
    const oui = estAime(+b.dataset.aimer);
    b.setAttribute('aria-pressed', oui);
    b.setAttribute('aria-label', oui ? 'Retirer des titres aimés' : 'Ajouter aux titres aimés');
  }
}
quand('lecture titre', () => peindre());
quand('aimes', () => peindreCoeurs());

/* ───────── Menus ───────── */
let menu = null;
export function fermerMenu(rendre = true) {
  if (!menu) return;
  const { noeud, fond, retour } = menu;
  menu = null;
  noeud.inert = true;
  animer(noeud, mobile.matches ? [{ transform: 'none' }, { transform: 'translateY(100%)' }] : [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.96)' }], { duration: mobile.matches ? 240 : 130, fill: 'forwards' }).fini.then(() => { noeud.remove(); fond.remove(); });
  fond.classList.remove('la');
  if (rendre) retour?.focus?.({ preventScroll: true });
}
export function ouvrirMenu(ou, tete, articles) {
  fermerMenu(false);
  const feuille = mobile.matches, retour = document.activeElement;
  const noeud = el('div.menu', { role: 'menu', class: feuille ? 'menu feuille' : 'menu' });
  const fond = el('div.menu-fond', { onpointerdown: e => { e.preventDefault(); fermerMenu(); }, oncontextmenu: e => { e.preventDefault(); fermerMenu(); } });
  const remplir = (liste, titre) => {
    const boutons = liste.filter(Boolean).map(a => a === '-' ? el('hr') : el('button', {
      role: 'menuitem', class: a.choisi ? 'choix' : undefined,
      onclick: () => { if (a.sous) { remplir(a.sous(), a.nom); placer(); noeud.querySelector('button')?.focus(); } else { fermerMenu(); a.faire(); } },
    }, icone(a.icone), el('span', { textContent: a.nom }), a.sous ? icone('droite', 'va') : null));
    noeud.replaceChildren(...(feuille && tete ? [tete] : []), ...(titre ? [el('p', { textContent: titre })] : []), ...boutons);
  };
  const placer = () => {
    if (feuille) return;
    const r = ou instanceof Element ? ou.getBoundingClientRect() : { left: ou.clientX, right: ou.clientX, top: ou.clientY, bottom: ou.clientY, point: true };
    const w = noeud.offsetWidth, h = noeud.offsetHeight;
    const x = r.point ? (r.left + w > innerWidth - 8 ? r.left - w : r.left) : borne(r.right - w, 8, innerWidth - w - 8);
    const y = r.bottom + 6 + h > innerHeight - 8 ? Math.max(8, r.top - h - 6) : r.bottom + (r.point ? 2 : 6);
    Object.assign(noeud.style, { left: Math.max(8, x) + 'px', top: y + 'px', transformOrigin: `${r.left - x}px ${y < r.top ? '100%' : '0'}` });
  };
  remplir(articles);
  document.body.append(fond, noeud);
  placer();
  requestAnimationFrame(() => fond.classList.add('la'));
  animer(noeud, feuille ? [{ transform: 'translateY(100%)' }, { transform: 'none' }] : [{ opacity: 0, transform: 'scale(.9)' }, { opacity: 1, transform: 'none' }], { duration: feuille ? 420 : 240, easing: feuille ? POSE : undefined });
  noeud.onkeydown = e => {
    const b = [...noeud.querySelectorAll('button')], k = b.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); b[(k + (e.key === 'ArrowDown' ? 1 : -1) + b.length) % b.length].focus(); }
    if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); fermerMenu(); }
    e.stopPropagation();
  };
  menu = { noeud, fond, retour };
  noeud.querySelector('button')?.focus({ preventScroll: true });
}
export const menuOuvert = () => !!menu;

export async function partager(o) {
  const url = `${location.origin}${location.pathname}${lien(o)}`;
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ title: `${nom(o)}, ${ARTISTE}`, url }); return; }
    await navigator.clipboard.writeText(url);
    annoncer('Lien copié');
  } catch (x) { if (x.name !== 'AbortError') annoncer('Impossible de copier le lien'); }
}
const vaVers = h => { location.hash = h; };
const verslesPlaylists = i => [
  { icone: 'plus', nom: 'Nouvelle playlist', faire: () => { const id = creerPlaylist([i]); annoncer('Playlist créée', { nom: 'Ouvrir', faire: () => vaVers(`#/liste/${id}`) }); } },
  ...playlists().map(p => ({ icone: 'note', nom: p.nom, faire: () => annoncer(ajouterA(p.id, i) ? `Ajouté à ${p.nom}` : `Déjà dans ${p.nom}`) })),
];
const articleGarder = o => possible && { icone: choisi(o) ? 'garde' : 'garder', nom: choisi(o) ? 'Supprimer le téléchargement' : 'Télécharger', faire: () => basculerGarde(o) };
export function menuDe(o, ou, { source, contexte, playlist } = {}) {
  const tete = el('div.menu-tete', {}, pochette(o), el('span', {}, el('strong', { textContent: nom(o) }), el('small', { textContent: estTitre(o) ? ARTISTE : combien(o.titres.length) })));
  if (estTitre(o)) {
    const aime = estAime(o);
    ouvrirMenu(ou, tete, [
      { icone: 'plus', nom: 'Ajouter à une playlist', sous: () => verslesPlaylists(o) },
      playlist && { icone: 'corbeille', nom: 'Retirer de cette playlist', faire: () => changerPlaylist(playlist, p => { p.titres = p.titres.filter(x => x !== titres[o].id); }) },
      { icone: aime ? 'ajoute-plein' : 'ajoute', nom: aime ? 'Retirer des titres aimés' : 'Ajouter aux titres aimés', faire: () => basculerAime(o) },
      { icone: 'file-plus', nom: 'Ajouter à la file d’attente', faire: () => { ajouterFile([o]); annoncer('Ajouté à la file d’attente'); } },
      articleGarder(o),
      '-',
      { icone: 'disque', nom: 'Voir le titre', faire: () => vaVers(lien(o)) },
      { icone: 'note', nom: `Voir ${genre(o)}`, faire: () => vaVers(`#/liste/${titres[o].style}`) },
      { icone: 'partager', nom: 'Partager', faire: () => partager(o) },
    ]);
    return;
  }
  const l = liste(o.id) || o;
  ouvrirMenu(ou, tete, [
    l.titres.length && { icone: 'file-plus', nom: 'Ajouter à la file d’attente', faire: () => { ajouterFile(l.titres); annoncer('Ajouté à la file d’attente'); } },
    l.titres.length && articleGarder(l),
    l.titres.length && !l.perso && { icone: 'plus', nom: 'Copier dans une playlist', faire: () => { const id = creerPlaylist(l.titres, l.nom); annoncer('Playlist créée', { nom: 'Ouvrir', faire: () => vaVers(`#/liste/${id}`) }); } },
    l.perso && { icone: 'crayon', nom: 'Renommer', faire: () => renommer(l) },
    l.perso && { icone: 'corbeille', nom: 'Supprimer', faire: () => confirmerSuppression(l) },
    !l.perso && !l.aimes && { icone: 'partager', nom: 'Partager', faire: () => partager(l) },
  ]);
}

/* ───────── Fenêtres ───────── */
export function fenetre(titre, corps, boutons) {
  const d = el('dialog.fenetre', { 'aria-label': titre }, el('h2', { textContent: titre }), corps, el('div.fenetre-bas', {}, boutons(() => fermer())));
  const fermer = () => animer(d, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.96)' }], { duration: 140, fill: 'forwards' }).fini.then(() => { d.close(); d.remove(); });
  d.addEventListener('cancel', e => { e.preventDefault(); fermer(); });
  d.addEventListener('pointerdown', e => { if (e.target === d) fermer(); });
  document.body.append(d);
  d.showModal();
  animer(d, [{ opacity: 0, transform: 'translateY(16px) scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: POSE });
  return fermer;
}
export function renommer(l) {
  const champ = el('input', { type: 'text', value: l.nom, maxlength: '60', 'aria-label': 'Nom de la playlist', autocomplete: 'off' });
  const garder = () => { const n = champ.value.trim(); if (n) changerPlaylist(l.id, p => { p.nom = n; }); fermer(); };
  const fermer = fenetre('Renommer la playlist', champ, f => [el('button.texte', { textContent: 'Annuler', onclick: f }), el('button.primaire', { textContent: 'Enregistrer', onclick: garder })]);
  champ.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') garder(); };
  champ.select();
}
function confirmerSuppression(l) {
  fenetre(`Supprimer ${l.nom} ?`, el('p', { textContent: combien(l.titres.length) }), f => [
    el('button.texte', { textContent: 'Annuler', onclick: f }),
    el('button.primaire', { textContent: 'Supprimer', onclick: () => { f(); if (location.hash === `#/liste/${l.id}`) vaVers('#/'); supprimerPlaylist(l.id); annoncer('Playlist supprimée'); } })]);
}

/* ───────── Barre de progression : un trait qui s'ouvre et devient la vraie onde du morceau ───────── */
export function barreOnde(hote, { ouverte = false, titre = null, surGlisse } = {}) {
  const toile = el('canvas', { 'aria-hidden': 'true' }), g = toile.getContext('2d');
  const curseur = el('input', { type: 'range', min: '0', max: '1000', step: '1', value: '0', 'aria-label': 'Position dans le titre' });
  hote.classList.add('onde');
  hote.append(toile, curseur);
  let L = 0, H = 0, D = 1, m = ouverte ? 1 : 0, but = m, bouton = 0, glisse = null, apparu = ouverte && !calme.matches ? 0 : 1, degrade = null, dernier = '';
  const i = () => titre ?? courant();
  const ici = () => titre === null || titre === courant();
  const part = () => (glisse !== null ? glisse : ici() && duree() ? borne(audio.currentTime / duree(), 0, 1) : 0);
  function tailler() {
    const r = hote.getBoundingClientRect();
    if (!r.width) return;
    D = Math.min(2, devicePixelRatio || 1); L = Math.round(r.width * D); H = Math.round(r.height * D);
    toile.width = L; toile.height = H;
    degrade = g.createLinearGradient(0, 0, L, 0);
    degrade.addColorStop(0, '#9b7bff'); degrade.addColorStop(1, '#9b7bff');
    dernier = '';
    dessiner(0);
  }
  function dessiner(dt) {
    const t = titres[i()];
    if (!L || !t) return;
    m += (but - m) * Math.min(1, dt * 15); if (Math.abs(but - m) < .004) m = but;
    const vb = glisse !== null || (but && !ouverte) || survol ? 1 : 0;
    bouton += (vb - bouton) * Math.min(1, dt * 16); if (Math.abs(vb - bouton) < .01) bouton = vb;
    if (apparu < 1) apparu = Math.min(1, apparu + dt * 1.5);
    const p = part(), vivant = ici() && son.energie > .01 && !calme.matches;
    const cle = `${i()}|${(p * L) | 0}|${m.toFixed(2)}|${bouton.toFixed(2)}|${apparu}`;
    if (cle === dernier && !vivant) return;
    dernier = cle;
    g.clearRect(0, 0, L, H);
    const P = Math.round((ouverte ? 5 : 4) * D), n = Math.floor(L / P), fin = Math.round(4 * D), mi = H / 2, tete = p * n;
    const largeur = Math.max(D, Math.round(P - m * 2 * D)), hauteurs = new Float32Array(n);
    for (let j = 0; j < n; j++) {
      const o = t.onde[Math.floor(j / n * t.onde.length)] / 100;
      const a = apparu < 1 ? borne(apparu * 2.2 - j / n * 1.2, 0, 1) : 1, e = 1 - (1 - a) ** 3;
      let h = fin * (1 - m) + m * Math.max(fin * .7, o * H * .94) * e;
      if (vivant) {
        const d = tete - j;
        if (d >= 0 && d < 16) h = Math.max(h, fin + son.bandes[d | 0] * (1 - d / 16) * (H - fin) * (m > .5 ? 1 : .62));
      }
      hauteurs[j] = Math.min(H, h);
    }
    const passe = (style, a, b) => {
      g.fillStyle = style;
      g.beginPath();
      for (let j = a; j < b; j++) { const h = hauteurs[j], x = j * P; m < .02 && h <= fin + .5 ? g.rect(x, mi - fin / 2, P, fin) : g.roundRect(x, mi - h / 2, m < .02 ? P - D : largeur, h, largeur / 2); }
      g.fill();
    };
    passe('rgba(255,255,255,.2)', 0, n);
    g.save(); g.beginPath(); g.rect(0, 0, p * L, H); g.clip();
    g.clearRect(0, 0, p * L, H);
    passe(degrade, 0, Math.min(n, Math.ceil(tete) + 1));
    g.restore();
    if (bouton > .02 && ici()) { g.fillStyle = '#fff'; g.beginPath(); g.arc(borne(p * L, 6 * D, L - 6 * D), mi, 6.5 * D * bouton, 0, 7); g.fill(); }
  }
  let survol = false;
  hote.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { survol = true; but = 1; reveiller(600); } });
  hote.addEventListener('pointerleave', () => { survol = false; if (!ouverte && glisse === null) but = 0; reveiller(600); });
  curseur.addEventListener('input', () => { glisse = curseur.value / 1000; but = 1; reveiller(300); surGlisse?.(glisse * titres[i()].duree); dessiner(.016); });
  curseur.addEventListener('change', () => {
    const s = curseur.value / 1000 * titres[i()].duree;
    if (!ici()) lancer([titre], titre, `titre:${titres[titre].id}`);
    glisse = null;
    if (!ouverte && !survol) but = 0;
    avancer(s);
    reveiller(600);
  });
  curseur.addEventListener('keydown', e => {
    const s = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 }[e.key];
    if (s && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); e.stopPropagation(); if (ici()) avancer(audio.currentTime + s); }
  });
  const taille = new ResizeObserver(tailler);
  taille.observe(hote);
  const quitter = chaqueImage(dessiner);
  return {
    get glisse() { return glisse !== null; },
    peindre() {
      const d = ici() ? duree() : 0;
      if (glisse === null) curseur.value = Math.round(part() * 1000);
      if (d) curseur.setAttribute('aria-valuetext', `${minutes(audio.currentTime)} sur ${minutes(d)}`);
      dessiner(0);
    },
    fermer() { quitter(); taille.disconnect(); },
  };
}
/** Barre de progression simple : un trait, un bouton au survol. */
export function barreLigne(hote, { surGlisse } = {}) {
  const curseur = el('input', { type: 'range', min: '0', max: '1000', step: '1', value: '0', 'aria-label': 'Position dans le titre' });
  hote.classList.add('reglette');
  hote.append(el('i'), el('b'), curseur);
  let glisse = null;
  const part = () => glisse ?? (duree() ? borne(audio.currentTime / duree(), 0, 1) : 0);
  const peindre = () => {
    const p = part(), d = duree();
    hote.style.setProperty('--v', p.toFixed(5));
    if (glisse === null) curseur.value = Math.round(p * 1000);
    if (d) curseur.setAttribute('aria-valuetext', `${minutes(p * d)} sur ${minutes(d)}`);
  };
  curseur.addEventListener('input', () => { glisse = curseur.value / 1000; hote.classList.add('prise'); surGlisse?.(glisse * duree()); peindre(); });
  curseur.addEventListener('change', () => { const s = curseur.value / 1000 * duree(); glisse = null; hote.classList.remove('prise'); avancer(s); peindre(); });
  curseur.addEventListener('keydown', e => {
    const s = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 }[e.key];
    if (s && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); e.stopPropagation(); avancer(audio.currentTime + s); }
  });
  return { get glisse() { return glisse !== null; }, peindre };
}
export { $ };
