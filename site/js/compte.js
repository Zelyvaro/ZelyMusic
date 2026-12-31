// Compte Google (Firebase) : connexion, bibliothèque synchronisée entre appareils, titres les plus aimés, connexions comptées.
import { memoire, dire, quand } from './base.js';
import { bibliotheque, titres, estAime, poserCommunaute } from './donnees.js';
import { audio } from './lecteur.js';
import { appli, envoyer } from './appli.js';
import { annoncer } from './mouvement.js';

const CONFIG = { apiKey: 'AIzaSyD39GIbGoaZepVfNB1Qj33VLus_x-hR5Jg', authDomain: 'budget-master-pro-27c23.firebaseapp.com', projectId: 'budget-master-pro-27c23', appId: '1:625395489880:web:14d8a071d7573d93dafe2d' };
const RELAIS = 'https://fortdex-relay.fortdex-relay.workers.dev/zelymusic';
// Sur le PC de développement : ?essai branche l'émulateur Firebase, et rien n'est compté
const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname), ESSAI = LOCAL && (/[?&]essai\b/.test(location.search) || memoire.lire('essai', false));
if (ESSAI) memoire.ecrire('essai', true);
const ICI = appli?.sorte || 'web', MINUTE = 6e4;

/** Le compte de cet appareil : { uid, nom, photo }. Gardé ici, il ouvre l'application même sans réseau. */
let compte = memoire.lire('compte', null);
export const monCompte = () => compte;
export const estAdmin = () => !!compte && memoire.lire('admin', false) === compte.uid;
/** Les applications 1.0 ne savent pas encore passer par le navigateur : la page de connexion leur propose la mise à jour. */
export const saitConnecter = !appli || appli.version.split('.').map(Number).reduce((a, n) => a * 100 + n, 0) >= 10100;
/** Sans compte, seule la page de connexion est affichée. */
export const porteFermee = () => !compte;

/* ───────── Firebase ───────── */
let auth = null, db = null, moi = null, FV = null, chargement = null;
const script = f => new Promise((ok, non) => { const s = document.createElement('script'); s.src = `js/firebase/${f}.js`; s.async = false; s.onload = ok; s.onerror = () => { s.remove(); non(new Error(f)); }; document.head.append(s); });
export function charger() {
  return chargement ||= (async () => {
    await Promise.all(['app', 'auth', 'firestore'].map(script));
    const { firebase } = window;
    // Un nom à part : les autres sites de la même adresse gardent leur propre connexion
    const a = firebase.initializeApp(ESSAI ? { ...CONFIG, projectId: 'demo-zely' } : CONFIG, 'zelymusic');
    auth = a.auth(); db = a.firestore(); FV = firebase.firestore.FieldValue;
    if (ESSAI) { auth.useEmulator('http://127.0.0.1:9099', { disableWarnings: true }); db.useEmulator('127.0.0.1', 8085); }
    await auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL);
    if (memoire.lire('redirige', false)) { memoire.oublier('redirige'); auth.getRedirectResult().catch(rater); }
    auth.onAuthStateChanged(changer);
  })().catch(e => { chargement = null; throw e; });
}
function changer(u) {
  if (u) { brancher(u); return; }
  debrancher();
  // Déconnecté depuis un autre onglet : on repart de la page de connexion
  if (!memoire.lire('compte', null)) { if (compte) location.reload(); return; }
  if (compte) annoncer('Compte à reconnecter', { nom: 'Se connecter', faire: () => connecter().catch(() => {}) });
}

/* ───────── Se connecter, se déconnecter ───────── */
const hex = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), o => o.toString(16).padStart(2, '0')).join('');
const rater = e => { if (!/closed-by-user|cancelled-popup/.test(e?.code)) dire('connexion-ratee', e?.code === 'auth/network-request-failed' ? 'Pas de connexion internet' : 'La connexion a échoué, réessaie'); else dire('connexion-ratee', ''); console.warn('connexion', e?.code || e); };
export async function connecter() {
  if (!navigator.onLine) { rater({ code: 'auth/network-request-failed' }); return; }
  // Google refuse les fenêtres intégrées : les applications passent par le navigateur, qui leur rend la main
  if (appli) { const etat = hex(); memoire.ecrire('etat-connexion', etat); envoyer('connexion', { etat }); return; }
  try {
    if (!auth) await charger();
    const g = new window.firebase.auth.GoogleAuthProvider();
    g.setCustomParameters({ prompt: 'select_account' });
    try { await auth.signInWithPopup(g); } catch (e) {
      if (!/popup-blocked|not-supported/.test(e.code)) throw e;
      memoire.ecrire('redirige', true);
      await auth.signInWithRedirect(g);
    }
  } catch (e) { rater(e); }
}
addEventListener('appli', async ({ detail: d }) => {
  if (d.quoi === 'connexion-ratee') { rater(new Error('navigateur')); return; }
  if (d.quoi !== 'connexion' || !d.jeton || d.etat !== memoire.lire('etat-connexion', null)) return;
  memoire.oublier('etat-connexion');
  try { await charger(); await auth.signInWithCredential(window.firebase.auth.GoogleAuthProvider.credential(d.jeton)); } catch (e) { rater(e); }
});
export async function deconnecter() {
  // Rien ne part tant que le compte n'a pas tout reçu
  if (moi && navigator.onLine) await pousser(); else manque = true;
  if (!moi || manque) { annoncer('Pas de connexion : tes playlists ne sont pas encore sauvegardées'); return; }
  debrancher();
  for (const k of ['compte', 'admin', 'vu', 'comptes']) memoire.oublier(k);
  bibliotheque.vider();
  await auth.signOut().catch(() => {});
  location.reload();
}

/* ───────── Un compte est là ───────── */
let arrets = [], reessai = 0;
function brancher(u) {
  if (moi?.uid === u.uid) return;
  debrancher();
  if (compte && compte.uid !== u.uid) { bibliotheque.vider(); memoire.oublier('comptes'); dire('aimes', {}); dire('playlists'); }
  moi = u;
  const g = u.providerData?.[0] || {};
  compte = { uid: u.uid, nom: (u.displayName || g.displayName || u.email?.split('@')[0] || 'Auditeur').slice(0, 80), photo: (u.photoURL || g.photoURL || '').slice(0, 500) };
  memoire.ecrire('compte', compte);
  navigator.storage?.persist?.().catch(() => {});
  dire('compte');
  ecouter();
  verifierAdmin();
  classer();
  compter();
}
function debrancher() { for (const f of arrets) f(); arrets = []; clearTimeout(reessai); clearTimeout(envoi); moi = null; }
const fiche = () => db.collection('zelymusicUsers').doc(moi.uid);
async function verifierAdmin() {
  try { const uid = moi.uid, s = await db.collection('fortdexAdmins').doc(uid).get(), oui = s.exists && s.data().active === true; if (oui !== estAdmin()) { oui ? memoire.ecrire('admin', uid) : memoire.oublier('admin'); dire('compte'); } } catch { /* hors ligne : on garde la dernière réponse */ }
}

/* ───────── Bibliothèque : chaque appareil réunit la sienne avec celle du compte ───────── */
let envoi = 0, enCours = null, encore = false, manque = false;
const document_ = () => fiche().collection('data').doc('library');
function ecouter() {
  arrets.push(document_().onSnapshot(s => {
    if (s.metadata.hasPendingWrites || s.metadata.fromCache) return;
    if (bibliotheque.recevoir(s.data()) || !s.exists) pousser(); else manque = false;
    suivreAimes();
  }, e => { console.warn('bibliothèque', e.code); arrets = []; reessai = setTimeout(() => moi && ecouter(), MINUTE); }));
}
/** Relit le compte, réunit, puis écrit : deux appareils qui enregistrent ensemble ne s'effacent pas. */
function pousser() {
  clearTimeout(envoi); envoi = 0;
  if (!moi) return Promise.resolve();
  if (enCours) { encore = true; return enCours; }
  manque = true;
  const ref = document_(), attente = new Promise((_, non) => setTimeout(non, 12000, new Error('délai')));
  return enCours = Promise.race([db.runTransaction(async t => {
    const s = await t.get(ref);
    if (bibliotheque.recevoir(s.data()) || !s.exists) t.set(ref, { ...bibliotheque.contenu(), updatedAt: FV.serverTimestamp() });
  }), attente]).then(() => { manque = false; }, e => { console.warn('sauvegarde', e.code || e.message); envoi = setTimeout(pousser, MINUTE); })
    .then(() => { enCours = null; if (encore) { encore = false; return pousser(); } });
}
quand('choix', carte => {
  if (!compte) return;
  manque = true;
  clearTimeout(envoi);
  envoi = setTimeout(pousser, carte === 'recents' || carte === 'contextes' ? 8000 : 600);
  if (carte === 'aimes') suivreAimes();
});

/* ───────── Les plus aimés : chaque compte compte une fois par titre ───────── */
let suivi = null, prochain = 0;
function suivreAimes() { clearTimeout(prochain); prochain = setTimeout(() => { suivi ||= compterAimes().catch(e => console.warn('aimés', e.code || e)).finally(() => { suivi = null; }); }, 1500); }
async function compterAimes() {
  const faits = new Set(memoire.lire('comptes', []));
  let change = false;
  for (const [i, { id }] of titres.entries()) {
    const oui = estAime(i);
    if (!moi || oui === faits.has(id)) continue;
    const marque = fiche().collection('aimes').doc(id), total = db.collection('zelymusicTitres').doc(id);
    await db.runTransaction(async t => {
      if ((await t.get(marque)).exists === oui) return;
      const n = (await t.get(total)).data()?.aimes || 0;
      oui ? t.set(marque, { at: FV.serverTimestamp() }) : t.delete(marque);
      t.set(total, { aimes: n + (oui ? 1 : -1), updatedAt: FV.serverTimestamp() });
    });
    oui ? faits.add(id) : faits.delete(id);
    memoire.ecrire('comptes', [...faits]);
    change = true;
  }
  if (change) classer();
}
async function classer() {
  try { const s = await db.collection('zelymusicTitres').orderBy('aimes', 'desc').limit(30).get(); if (!s.metadata.fromCache) poserCommunaute(s.docs.map(d => [d.id, d.data().aimes])); } catch (e) { console.warn('classement', e.code); }
}

/* ───────── Connexions : une à chaque ouverture, ou au retour après une demi-heure sans l'application ───────── */
const jourParis = (d = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' }).format(d);
let comptage = false;
async function compter() {
  if (!moi || comptage || !navigator.onLine || (LOCAL && !ESSAI)) return;
  if (Date.now() - memoire.lire('vu', 0) < 30 * MINUTE) { voir(); return; }
  comptage = true;
  try {
    const ts = FV.serverTimestamp(), un = FV.increment(1), jour = jourParis(), { uid } = moi, version = appli?.version || 'web';
    const total = db.doc('zelymusicStats/total'), duJour = total.collection('days').doc(jour), venu = duJour.collection('users').doc(uid);
    let n = 0, neuf = false;
    await db.runTransaction(async t => {
      const [f, v] = [await t.get(fiche()), await t.get(venu)];
      n = (f.data()?.sessions || 0) + 1;
      neuf = !f.data()?.[ICI];
      const qui = { name: compte.nom, photo: compte.photo, version }, plus = { sessions: un, [ICI]: un, updatedAt: ts, ...(f.exists ? {} : { members: un }) };
      t.set(fiche(), { ...qui, sessions: un, [ICI]: un, lastPlatform: ICI, lastAt: ts, [ICI + 'At']: ts, ...(f.exists ? {} : { createdAt: ts }) }, { merge: true });
      t.set(total, plus, { merge: true });
      t.set(duJour, { ...plus, ...(v.exists ? {} : { uniques: un }) }, { merge: true });
      if (!v.exists) t.set(venu, { at: ts });
      t.set(db.collection('zelymusicConnexions').doc(`${uid}_${n}`), { uid, ...qui, platform: ICI, n, at: ts });
    });
    memoire.ecrire('vu', Date.now());
    if (neuf || memoire.lire('prevenu', '') !== uid) prevenir();
  } catch (e) { console.warn('connexion comptée', e.code || e); if (e.code === 'permission-denied') memoire.ecrire('vu', Date.now()); } finally { comptage = false; }
}
const voir = () => { if (moi && memoire.lire('vu', 0) && (!document.hidden || !audio.paused)) memoire.ecrire('vu', Date.now()); };
setInterval(voir, MINUTE);
/** Nouveau compte ou nouvelle plateforme : le relais vérifie le jeton, puis l'écrit sur Discord une seule fois. */
async function prevenir() {
  if (LOCAL && !ESSAI) return;
  try {
    const uid = moi.uid, r = await fetch(ESSAI ? 'http://127.0.0.1:8787/zelymusic' : RELAIS, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await moi.getIdToken() }, body: JSON.stringify({ platform: ICI }) });
    if (r.ok) memoire.ecrire('prevenu', uid);
  } catch { /* nouvel essai à la prochaine ouverture */ }
}

/* ───────── Statistiques, lisibles par l'admin seulement ───────── */
export function observerStats(rendre) {
  const s = { total: null, jours: new Map(), lignes: null, erreur: null }, fins = [];
  let fini = false;
  const dit = () => !fini && rendre(s), rate = e => { s.erreur = e.code || 'panne'; dit(); };
  const partir = async () => {
    await charger();
    for (let k = 0; !moi && k < 60; k++) await new Promise(f => setTimeout(f, 250));
    if (fini) return;
    if (!moi) throw new Error('compte');
    const total = db.doc('zelymusicStats/total'), debut = jourParis(new Date(Date.now() - 89 * 864e5));
    fins.push(total.onSnapshot(d => { s.total = d.data() || {}; dit(); }, rate),
      total.collection('days').orderBy(window.firebase.firestore.FieldPath.documentId()).startAt(debut).onSnapshot(q => { s.jours = new Map(q.docs.map(d => [d.id, d.data()])); dit(); }, rate),
      db.collection('zelymusicConnexions').orderBy('at', 'desc').limit(40).onSnapshot(q => { s.lignes = q.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) })); dit(); }, rate));
  };
  partir().catch(rate);
  return () => { fini = true; for (const f of fins) f(); };
}
export { jourParis };

/* ───────── Vie de la page ───────── */
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (envoi) pousser(); } else compter(); });
addEventListener('pagehide', () => { if (envoi) pousser(); });
addEventListener('online', () => { if (!compte) return; charger().then(() => { if (manque) pousser(); compter(); }).catch(() => {}); });
/** Au lancement : tout de suite pour se connecter, sinon une fois l'application affichée. */
export function demarrer() {
  if (compte) setTimeout(() => charger().catch(() => {}), 400);
  else charger().catch(() => {});
}
