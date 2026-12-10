// RESEAU a deux telephones : ZR.net (voir ARCHITECTURE.md). Les tuyaux sont dans relais.js.
//   ZR.net.creer() -> Promise(code)      ZR.net.rejoindre(code) -> Promise      ZR.net.quitter()
//   ZR.net.code, ZR.net.role ('hote' | 'invite' | null), ZR.net.etat ('seul' | 'attente' | 'connecte' | 'perdu')
//   ZR.net.envoyer(msg) : livraison garantie, dans l'ordre, sans double. ZR.net.memoire() / ZR.net.reprendre().
//   Evenements : 'connecte' { role, reprise }, 'deconnecte' { role, quitte }, 'netEtat' (etat).
// L'hote envoie ZR.photo() 10 fois/s ; les deux envoient leur pose 15 fois/s ; demandes et effets sont renvoyes
// tant que l'autre ne les a pas acquittes. Rien de personnel ne circule : des identifiants tires au hasard et l'etat du jeu.
(function () {
'use strict';
const ALPHA = 'ABCDEFGHJKLMNPRSTUVWXYZ';
const Q = ZR.Q;
const LOCAL = Q.get('net') === 'local';
const PERDU = 3500;                              // silence avant de considerer l'autre absent un instant (cache, plus attaque)
const PARTI = (+Q.get('delai') || 20) * 1000;    // silence avant 'deconnecte' (l'hote continue seul)
const DE_LIEU = /^(fouille|tuer|coup)$/;         // demandes qui n'ont de sens que dans le lieu ou elles ont ete faites
const hasard = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => (b % 36).toString(36)).join('');
const MOI = hasard(10);                          // identifiant de cette page (change a chaque rechargement)
let L = null;                                    // la liaison en cours
let etat = 'seul', jeton = 0;

function setEtat(e) { if (e !== etat) { etat = e; ZR.emit('netEtat', e); } }
function erreur(t) { const e = new Error(t); e.claire = true; return e; }
const nettoyer = v => String(v || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
const nouveauCode = () => [...crypto.getRandomValues(new Uint8Array(4))].map(b => ALPHA[b % ALPHA.length]).join('');

// ---------------------------------------------------------------- memoire : meme onglet (rechargement) et appli rouverte
function lire(stock, k) { try { const m = JSON.parse(window[stock].getItem(k) || 'null'); return m && /^[A-Z]{4}$/.test(m.code) && (m.role === 'h' || m.role === 'i') && Date.now() - m.t < 2 * 3600e3 ? m : null; } catch (e) { return null; } }
function memoriser() {
  if (!L || LOCAL || (L.role === 'i' && !L.vu)) return; // un code mal tape ne remplace jamais le vrai duo
  const m = JSON.stringify({ code: L.code, role: L.role, app: L.app, t: Date.now() });
  try { sessionStorage.setItem('zr2-net', m); } catch (e) { }
  if (L.vu) { try { localStorage.setItem('zr2-duo', m); } catch (e) { } }
}
function oublier() { try { sessionStorage.removeItem('zr2-net'); localStorage.removeItem('zr2-duo'); } catch (e) { } }
const memoire = () => lire('sessionStorage', 'zr2-net') || lire('localStorage', 'zr2-duo');

// ---------------------------------------------------------------- envoi
function paquet(extra) {
  return Object.assign({ i: MOI, c: L.app, r: L.role, s: ++L.s, to: L.pair, a: L.attendu - 1, b: L.file.length ? L.file[0].n : L.n + 1 }, extra);
}
function envoyer(msg) { // fiable
  if (!L || (L.role === 'h' && !L.present)) return;
  if (msg.k === 'd' && ZR.M.lieu) msg = Object.assign({ lv: ZR.M.lieu.version }, msg);
  L.file.push({ n: ++L.n, m: JSON.parse(JSON.stringify(msg)), vu: 0, essais: 0 });
  if (L.file.length > 400) L.file.splice(0, L.file.length - 400);
  if (!L.prevu) { L.prevu = true; setTimeout(() => { if (L) { L.prevu = false; tourner(); } }, 0); }
}

// ---------------------------------------------------------------- l'autre arrive, s'eloigne, revient, part
function arrive(reprise) {
  const M = ZR.M, l = L;
  if (l.role === 'i') { ZR.hote = false; ZR.moi = 1; } // AVANT de creer le partenaire : la teinte de veste en depend
  ZR.solo = false;
  const neuf = !M.partenaire;
  M.creerPartenaire();
  if (neuf && l.role === 'h' && l.sauve) { const s = M.partenaire.st; s.pv = l.sauve.pv; s.aTerre = l.sauve.aTerre; }
  l.present = true; l.vu = true;
  setEtat('connecte');
  memoriser();
  if (l.ok) { l.ok(); l.ok = l.rate = null; }
  ZR.emit('connecte', { role: nomRole(), reprise: !!reprise });
  if (l.role === 'h' && !l.lance) { // premiere fois que les deux sont la
    l.lance = true;
    // l'hote revient dans SA partie (page rechargee, appli tuee) : la run sauvegardee reprend ; sinon, une nouvelle
    if (l.reprise && ZR.partie && ZR.partie.restaurer && ZR.partie.restaurer(l.code)) return;
    if (ZR.partie && ZR.partie.commencer) ZR.partie.commencer(); else M.chargerLieu('station');
  }
}
function absent() { // quelques secondes sans nouvelles : le survivant disparait, les Cendreux l'ignorent
  const P = ZR.M.partenaire;
  setEtat('perdu');
  if (P) { if (P.net) P.net = Object.assign({}, P.net, { h: 1, s: 0 }); P.st.cache = true; }
}
function parti(quitte) {
  const M = ZR.M, P = M.partenaire;
  if (P && L.role === 'h') L.sauve = Object.assign(L.sauve || {}, { pv: P.st.pv, aTerre: P.st.aTerre });
  L.present = false; L.file.length = 0;
  M.retirerPartenaire();
  if (L.role === 'h') ZR.solo = true;
  setEtat('perdu');
  ZR.emit('deconnecte', { role: nomRole(), quitte: !!quitte });
  if (L && L.role === 'h' && M.ST.aTerre) ZR.emit('tousATerre'); // plus personne pour le relever
}

// ---------------------------------------------------------------- reception
function nouveauPair(P) {
  const change = !!L.pair;
  if (change) L.mortes.add(L.pair);
  L.pair = P.i; L.pairApp = P.c;
  L.n = 0; L.file.length = 0; L.attendu = 1; L.tampon.clear(); L.sEtat = 0; L.repriseA = null;
  return change;
}
function recu(P) {
  if (!L || !P || P.r === L.role || typeof P.i !== 'string' || L.mortes.has(P.i)) return;
  const l = L, now = Date.now();
  let rechargement = false;
  if (l.role === 'h') {
    if (P.i !== l.pair) {
      if (P.ctl === 'adieu' || P.ctl === 'dort') return;
      // le meme telephone qui revient reprend sa place ; un inconnu seulement si la place est libre
      const libre = !l.pair || P.c === l.pairApp || !l.present || l.dort || now - l.dernier > PERDU;
      if (!libre) { l.tr.envoyer(Object.assign(paquet({ ctl: 'plein' }), { to: P.i }), true); return; }
      rechargement = nouveauPair(P) && l.lance;
    }
  } else {
    if (P.to !== MOI) return;
    if (P.ctl === 'plein') { // on insiste quelques secondes (c'est peut-etre notre propre ancienne page qui tient encore la place)
      if (!l.plein) l.plein = now;
      if (!l.vu && now - l.plein > PERDU + 2000) { const f = l.rate; quitter(true); if (f) f(erreur('Cette partie est déjà complète.')); }
      return;
    }
    if (P.i !== l.pair) {
      if (nouveauPair(P) && ZR.M.lieu) ZR.M.lieu.version = -1; // l'hote a recharge sa page : on reconstruit tout depuis sa photo
    }
  }
  if (P.ctl === 'adieu') {
    if (!l.present) return;
    parti(true);
    if (L === l && l.role === 'i') { quitter(true); oublier(); } // l'hote ferme la partie
    else if (L === l) { l.mortes.add(l.pair); l.pair = null; l.sauve = null; setEtat('attente'); }
    return;
  }
  // « je dors » (ecran eteint, autre appli) : son monde est fige. On ne compte pas ces battements comme des nouvelles.
  if (P.ctl === 'dort') { l.dort = true; if (l.present && etat === 'connecte') absent(); return; }
  l.dernier = now;
  l.dort = false;
  if (!l.present) arrive(l.vu);
  else if (etat === 'perdu') setEtat('connecte');
  else if (rechargement) { setEtat('connecte'); ZR.emit('connecte', { role: nomRole(), reprise: true }); }
  if (L !== l) return;
  // son telephone a recharge la page : on le remet la ou il etait
  if (rechargement && l.sauve && l.sauve.pose) envoyer({ k: 'reprise', pose: l.sauve.pose });
  if (P.to === MOI) {
    if (l.file.length && l.file[0].n <= P.a) {
      for (const f of l.file) if (f.n <= P.a && f.essais === 1) l.allerRetour = l.allerRetour * 0.8 + 0.2 * (now - f.vu);
      l.file = l.file.filter(x => x.n > P.a);
    }
    if (P.b > l.attendu) l.attendu = P.b; // l'autre a abandonne de vieux messages
    if (P.R) for (const [n, m] of P.R) if (n >= l.attendu && n < l.attendu + 500) l.tampon.set(n, m);
    while (l.tampon.has(l.attendu)) { // dans l'ordre, une seule fois chacun
      const m = l.tampon.get(l.attendu); l.tampon.delete(l.attendu); l.attendu++;
      livrer(m); if (L !== l) return;
    }
  }
  if (P.s > l.sEtat) { // photo et pose : seule la plus recente compte
    l.sEtat = P.s;
    if (P.ph && l.role === 'i') ZR.appliquer(P.ph);
    const lieu = ZR.M.lieu;
    if (P.p && lieu && P.p.l === lieu.version) {
      ZR.M.posePartenaire(P.p);
      if (l.role === 'h') l.sauve = Object.assign(l.sauve || {}, { pose: P.p });
    }
  }
  reprendrePlace();
}
function livrer(m) {
  if (!m) return;
  try {
    if (m.k === 'd') {
      if (!ZR.hote) return;
      if (DE_LIEU.test(m.t) && m.lv !== undefined && ZR.M.lieu && m.lv !== ZR.M.lieu.version) return;
      ZR.recevoirDemande(m.t, m.d, 1);
    } else if (m.k === 'e') { if (!ZR.hote) ZR.recevoirEffet(m.t, m.d); }
    else if (m.k === 'lieu') { // nouveau lieu : il doit etre construit AVANT les effets qui le suivent (but, annonces...)
      const L_ = ZR.M.lieu;
      if (!ZR.hote && m.ph && m.ph.lieu && (!L_ || L_.version < 0 || m.ph.lieu.v > L_.version)) ZR.appliquer(m.ph);
    }
    else if (m.k === 'reprise') L.repriseA = m.pose;
    else ZR.emit('message', m);
  } catch (e) { console.error('[reseau]', e.stack || e); }
}
function reprendrePlace() {
  const p = L && L.repriseA, M = ZR.M;
  if (!p || !M.lieu || M.lieu.version !== p.l) return;
  L.repriseA = null;
  M.ST.pos.set(p.x, 0, p.z); M.ST.yaw = p.y; M.CAM.followInit = false;
}

// ---------------------------------------------------------------- le battement (30 fois par seconde)
function tourner() {
  const l = L; if (!l || !l.tr) return;
  const now = Date.now();
  if (now - l.tBat > 2500 && l.dernier) l.dernier = Math.max(l.dernier, now - 1000); // c'est NOUS qui dormions : on laisse une chance a l'autre
  l.tBat = now;
  if (l.present) {
    const silence = now - l.dernier;
    if (silence > PARTI) parti(false);
    else if ((silence > PERDU || l.dort) && etat === 'connecte') absent();
    if (L !== l) return;
  }
  if (now - l.tMemo > 10000) { l.tMemo = now; if (l.vu) memoriser(); }
  // plus rien depuis un moment alors qu'on regarde l'ecran : la liaison est peut-etre morte sans le dire
  if (l.vu && now - l.dernier > 9000 && now - l.tRelance > 15000 && !document.hidden) { l.tRelance = now; l.tr.relancer(false); }
  if (!l.present) { // l'invite frappe a la porte tant que l'hote n'a pas repondu ; l'hote attend en silence
    if (l.role === 'i' && !document.hidden && now - l.tSalut > 700) { l.tSalut = now; l.tr.envoyer(paquet({ ctl: 'salut' }), true); } // endormi, il ne frappe pas
    return;
  }
  const loin = etat !== 'connecte';
  const x = {};
  if (document.hidden) x.ctl = 'dort';
  let due = false, partout = false;
  if (!document.hidden && now - l.tPose >= (loin ? 330 : 62)) { l.tPose = now; x.p = ZR.M.maPose(); due = true; }
  // la photo (10/s) voyage dans les memes paquets que la pose (15/s) : les relais publics brident au-dela
  if (l.role === 'h' && x.p && now >= l.tPhoto - 15) { l.tPhoto = Math.max(l.tPhoto + (loin ? 500 : 100), now); x.ph = ZR.photo(); }
  if (l.file.length) { // les messages neufs tout de suite ; les autres seulement si l'accuse tarde vraiment (selon le reseau)
    const delai = Math.max(450, Math.min(4000, l.allerRetour * 1.8));
    const a = l.file.slice(0, 80).filter(f => !f.vu || now - f.vu > delai).slice(0, 40);
    if (a.length) { x.R = a.map(f => { f.vu = now; f.essais++; return [f.n, f.m]; }); due = partout = true; }
  }
  if (now - l.tPartout > 1000) { l.tPartout = now; due = partout = true; } // une fois par seconde sur tous les relais
  if (due) l.tr.envoyer(paquet(x), partout);
}
setInterval(tourner, 33);

// ---------------------------------------------------------------- ouvrir / fermer
async function ouvrir(code, role, app, reprise) {
  quitter(true);
  const j = ++jeton;
  const l = { code, role, reprise: !!reprise, app: app || hasard(8), tr: null, pair: null, pairApp: null, present: false, vu: false, lance: false, dort: false, plein: 0,
    n: 0, file: [], attendu: 1, tampon: new Map(), allerRetour: 400, s: 0, sEtat: 0, prevu: false, mortes: new Set(), sauve: null, repriseA: null, ok: null, rate: null,
    dernier: 0, tBat: Date.now(), tPose: 0, tPhoto: 0, tPartout: 0, tSalut: 0, tMemo: 0, tRelance: 0 };
  L = l;
  setEtat('attente');
  let tr;
  try {
    if (!LOCAL && navigator.onLine === false) throw erreur('Pas de connexion internet.');
    tr = await (LOCAL ? ZR.relais.local : ZR.relais.mqtt)(code, role, p => { if (L === l) recu(p); });
    const t0 = Date.now();
    while (!tr.pret() && Date.now() - t0 < 22000 && j === jeton) await new Promise(r => setTimeout(r, 100));
    if (j !== jeton) throw erreur('Annulé.');
    if (!tr.pret()) throw erreur('Pas de connexion pour jouer à deux. Vérifie le wifi ou la 4G.');
  } catch (e) {
    if (tr) tr.fermer();
    if (j === jeton) { L = null; setEtat('seul'); }
    throw e.claire ? e : erreur(e.message);
  }
  l.tr = tr;
  memoriser();
  return l;
}
function attendreHote(l, delai) {
  return new Promise((ok, rate) => {
    if (l.present) return ok();
    const t = delai ? setTimeout(() => { if (L === l && !l.present) { quitter(true); rate(erreur('Aucune partie avec le code ' + l.code + '.')); } }, delai) : 0;
    l.ok = () => { clearTimeout(t); ok(); };
    l.rate = e => { clearTimeout(t); rate(e); };
  });
}
async function creer() {
  const code = (LOCAL && nettoyer(Q.get('salon'))) || nouveauCode();
  await ouvrir(code, 'h');
  return code;
}
async function rejoindre(saisi) {
  const code = nettoyer(saisi);
  if (code.length !== 4) throw erreur('Le code fait 4 lettres.');
  const m = memoire(); // meme telephone qui revient : il reprend sa place
  const l = await ouvrir(code, 'i', m && m.code === code && m.role === 'i' ? m.app : null);
  await attendreHote(l, LOCAL ? 0 : 15000);
  return code;
}
async function reprendre() {
  const m = memoire();
  if (!m) throw erreur('Aucune partie à reprendre.');
  const l = await ouvrir(m.code, m.role, m.app, true);
  if (m.role === 'i') await attendreHote(l, 0);
  return m.code;
}
function quitter(silencieux) { // silencieux : usage interne (on ne previent pas, on garde la memoire)
  jeton++;
  const l = L;
  if (!l) return;
  if (silencieux !== true) {
    if (l.tr && l.pair) { const tr = l.tr; tr.envoyer(paquet({ ctl: 'adieu' }), true); setTimeout(() => tr.envoyer({ i: MOI, c: l.app, r: l.role, s: ++l.s, to: l.pair, ctl: 'adieu' }, true), 150); }
    oublier();
  }
  L = null;
  if (l.tr) setTimeout(() => l.tr.fermer(), silencieux === true ? 0 : 500);
  if (l.vu || l.role === 'h') {
    ZR.M.retirerPartenaire();
    ZR.hote = true; ZR.moi = 0; ZR.solo = true;
  }
  setEtat('seul');
}
const nomRole = () => L ? (L.role === 'h' ? 'hote' : 'invite') : null;

// ---------------------------------------------------------------- veille du telephone, perte de reseau, page fermee
let cacheDepuis = 0;
const dire = ctl => { if (L && L.tr && L.pair) L.tr.envoyer(paquet({ ctl }), true); };
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { cacheDepuis = Date.now(); dire('dort'); return; }
  if (L && L.tr) { if (L.dernier) L.dernier = Date.now() - 1000; L.tr.relancer(Date.now() - cacheDepuis > 4000); }
});
window.addEventListener('pagehide', () => dire('dort'));
window.addEventListener('pageshow', e => { if (e.persisted && L && L.tr) L.tr.relancer(true); });
window.addEventListener('online', () => { if (L && L.tr) L.tr.relancer(true); });

ZR.net = {
  creer, rejoindre, reprendre, memoire, envoyer,
  quitter: () => quitter(false),
  get code() { return L ? L.code : null; },
  get etat() { return etat; },
  get role() { return nomRole(); },
  stats: () => L && L.tr ? Object.assign({ enAttente: L.file.length, allerRetour: Math.round(L.allerRetour) }, L.tr.stats()) : null,
  _couper: v => { if (L && L.tr && L.tr.couper) L.tr.couper(v); }, // essais (mode local)
};

// ---------------------------------------------------------------- demarrage : essais en local, ou retour apres rechargement
function demarrer() {
  if (Q.has('fidele') || Q.has('seul') || L) return;
  const rate = e => console.warn('[reseau]', e.message);
  if (LOCAL) { const r = Q.get('role'); if (r === 'hote') creer().catch(rate); else if (r === 'invite') rejoindre(Q.get('salon') || 'TEST').catch(rate); return; }
  const m = lire('sessionStorage', 'zr2-net');
  if (m) { reprendre().catch(rate); if (ZR.ui.attendreReprise) ZR.ui.attendreReprise(m); } // meme onglet recharge (ou tue par le telephone) : on revient tout seul
}
ZR.on('lieu', () => { if (L && L.role === 'h' && L.present && ZR.hote) envoyer({ k: 'lieu', ph: ZR.photo() }); });
// quelques secondes sans nouvelles de l'autre : un mot discret, pour ne pas croire le jeu casse
ZR.on('netEtat', e => { if (ZR.zombies && ZR.zombies.compteur) ZR.zombies.compteur('net', e === 'perdu' && L && L.present ? 'On attend l’autre' : null, 10); });
ZR.on('lieu', () => { if (etat === 'perdu' && L && L.present) setTimeout(() => ZR.emit('netEtat', etat), 0); });
// apres les scripts qui suivent (les menus doivent ecouter 'connecte') ; index.html les charge un par un, 'load' peut etre deja passe
let tours = 0;
(function quandPret() { if (ZR.appli || ++tours > 40) setTimeout(demarrer, 0); else setTimeout(quandPret, 50); })();
})();
