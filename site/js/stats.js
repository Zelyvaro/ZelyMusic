// Statistiques : connexions en direct et par jour. Page visible par l'admin seulement ; les règles Firebase refusent tous les autres.
import { el, icone, memoire, mobile } from './base.js';
import { observerStats, jourParis } from './compte.js';
import { avatar } from './porte.js';
import { flip } from './mouvement.js';

const SORTES = [['android', 'Android'], ['windows', 'Windows'], ['web', 'Web']];
const nombre = n => new Intl.NumberFormat('fr-FR').format(n || 0);
const plusieurs = (n, un, des = un + 's') => `${nombre(n)} ${n > 1 ? des : un}`;
const midi = id => new Date(id + 'T12:00:00Z');
const dater = (id, o) => midi(id).toLocaleDateString('fr-FR', { timeZone: 'UTC', ...o });
const majuscule = t => t[0].toUpperCase() + t.slice(1);
function ilYA(d) {
  const m = Math.floor((Date.now() - d) / 6e4);
  if (m < 1) return 'à l’instant';
  if (m < 60) return `il y a ${m} min`;
  if (jourParis(d) === jourParis()) return `il y a ${Math.floor(m / 60)} h`;
  return d.toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
/** Haut du graphique : un nombre rond et pair, pour que la moitié soit entière. */
const echelle = max => { const p = 10 ** Math.floor(Math.log10(Math.max(1, max))); return Math.max(4, [2, 4, 6, 8, 10].find(k => k * p >= max) * p); };

export function pageStats() {
  let periode = memoire.lire('stats-periode', 30), choisi = null, s = null, vus = null;
  const chiffre = (nom) => { const v = el('strong', { textContent: '–' }); return { v, noeud: el('div.stat-chiffre', {}, el('span', { textContent: nom }), v) }; };
  const c = { jour: chiffre('Connexions aujourd’hui'), gens: chiffre('Personnes aujourd’hui'), comptes: chiffre('Comptes'), total: chiffre('Connexions au total') };
  const lu = el('div.stat-lu', { 'aria-live': 'polite' }), barres = el('div.stat-barres', { role: 'group', 'aria-label': 'Connexions par jour' }), axe = el('div.stat-axe', { 'aria-hidden': 'true' }), dates = el('div.stat-dates', { 'aria-hidden': 'true' });
  const parts = el('div.stat-parts'), fil = el('ol.stat-fil'), etat = el('p.rien', { textContent: 'Chargement' });
  const choix = [7, 30, 90].map(n => el('button.puce', { textContent: `${n} jours`, 'aria-pressed': String(n === periode), onclick: () => { periode = n; choisi = null; memoire.ecrire('stats-periode', n); for (const b of choix) b.setAttribute('aria-pressed', b.textContent === `${n} jours`); dessiner(); } }));
  const jours = () => { const a = midi(jourParis()); return Array.from({ length: periode }, (_, k) => { const d = new Date(a); d.setUTCDate(d.getUTCDate() - periode + 1 + k); const id = d.toISOString().slice(0, 10); return { id, ...(s.jours.get(id) || {}) }; }); };
  const lire = j => lu.replaceChildren(el('strong', { textContent: j.id === jourParis() ? 'Aujourd’hui' : majuscule(dater(j.id, { weekday: 'long', day: 'numeric', month: 'long' })) }),
    el('span', { textContent: [plusieurs(j.sessions, 'connexion'), plusieurs(j.uniques, 'personne'), ...(j.members ? [plusieurs(j.members, 'nouveau compte', 'nouveaux comptes')] : [])].join(', ') }),
    el('span.stat-legende', {}, SORTES.map(([k, n]) => el('span', {}, el('i', { data: { s: k } }), n, el('b', { textContent: nombre(j[k]) })))));
  function dessiner() {
    if (!s) return;
    const l = jours(), max = echelle(Math.max(...l.map(j => j.sessions || 0))), auj = l.at(-1);
    c.jour.v.textContent = nombre(auj.sessions); c.gens.v.textContent = nombre(auj.uniques);
    c.comptes.v.textContent = nombre(s.total?.members); c.total.v.textContent = nombre(s.total?.sessions);
    axe.replaceChildren(...[max, max / 2, 0].map(n => el('span', { textContent: nombre(n) })));
    barres.style.setProperty('--n', periode);
    barres.replaceChildren(...l.map(j => {
      const b = el('button.stat-jour', { 'aria-label': `${dater(j.id, { day: 'numeric', month: 'long' })} : ${plusieurs(j.sessions, 'connexion')}`, 'aria-pressed': String((choisi || auj.id) === j.id), tabindex: j.sessions || j === auj ? 0 : -1 },
        el('span', { style: { height: (j.sessions || 0) / max * 100 + '%' } }, SORTES.filter(([k]) => j[k]).map(([k]) => el('i', { data: { s: k }, style: { flexGrow: j[k] } }))));
      b.onpointerenter = e => { if (e.pointerType === 'mouse') lire(j); };
      b.onfocus = () => lire(j);
      b.onclick = () => { choisi = j.id; for (const x of barres.children) x.setAttribute('aria-pressed', x === b); lire(j); };
      return b;
    }));
    const pas = periode === 7 ? 1 : (periode === 30 ? 5 : 15) * (mobile.matches ? 2 : 1);
    dates.style.setProperty('--n', periode);
    dates.replaceChildren(...l.map((j, k) => ((periode - 1 - k) % pas ? null : el('span', { style: { gridColumn: k + 1 }, textContent: periode === 7 ? dater(j.id, { weekday: 'short' }) : dater(j.id, { day: 'numeric', month: 'short' }) }))).filter(Boolean));
    lire(l.find(j => j.id === choisi) || auj);
    const somme = k => l.reduce((a, j) => a + (j[k] || 0), 0), tout = somme('sessions');
    parts.replaceChildren(...SORTES.map(([k, n]) => { const v = somme(k), p = tout ? v / tout * 100 : 0; return el('div', {}, icone(k), el('span', { textContent: n }), el('span.stat-piste', {}, el('i', { data: { s: k }, style: { width: p + '%' } })), el('b', { textContent: nombre(v) }), el('small', { textContent: `${Math.round(p)} %` })); }));
    if (s.lignes) {
      const neuves = vus && s.lignes.filter(x => !vus.has(x.id));
      vus = new Set(s.lignes.map(x => x.id));
      const poser = () => fil.replaceChildren(...s.lignes.map(x => el('li', { data: { cle: x.id } }, avatar(x.name, x.photo), el('span.quoi', {}, el('span.nom', { textContent: x.name }), el('span.par', { textContent: SORTES.find(y => y[0] === x.platform)?.[1] + (x.platform === 'web' ? '' : ` ${x.version}`) })), x.n === 1 ? el('span.stat-neuf', { textContent: 'Nouveau compte' }) : null, el('time', { textContent: ilYA(x.at.toDate()) }))));
      neuves?.length ? flip(fil, poser) : poser();
      if (!s.lignes.length) fil.append(el('li.rien', { textContent: 'Aucune connexion' }));
    }
  }
  const zone = el('div.stats', { hidden: true },
    el('div.stat-chiffres', {}, Object.values(c).map(x => x.noeud)),
    el('section.encart.stat-graphe', {}, el('header', {}, el('h2', { textContent: 'Connexions par jour' }), el('div.stat-choix', { role: 'group', 'aria-label': 'Période' }, choix)), lu, el('div.stat-cadre', {}, axe, barres, dates)),
    el('section.encart.stat-plateformes', {}, el('h2', { textContent: 'Plateformes' }), parts),
    el('section.encart.stat-direct', {}, el('h2', { textContent: 'Dernières connexions' }), fil));
  let arret = null, horloge = 0;
  return {
    titre: 'Statistiques', nom: 'Statistiques', teinte: '#121212', classe: 'stats', noeuds: [el('h1.stat-titre', { textContent: 'Statistiques' }), etat, zone],
    pret() {
      arret = observerStats(x => {
        if (x.erreur) { etat.hidden = false; zone.hidden = true; etat.textContent = x.erreur === 'permission-denied' ? 'Accès refusé par les règles Firebase' : 'Statistiques indisponibles sans connexion'; return; }
        s = x; etat.hidden = !!s.total; zone.hidden = !s.total;
        dessiner();
      });
      horloge = setInterval(dessiner, 3e4);
    },
    fin() { arret?.(); clearInterval(horloge); },
  };
}
