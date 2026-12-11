// PARTIE (agent 2) : la boucle de run. ZR.partie, ZR.run (synchro 'run'), le but toujours visible et son repere dans le monde,
// les fouilles, les choix de route, la nuit, la fin et ce qu'on garde d'une run a l'autre.
// L'hote decide tout ; l'invite demande (ZR.demande) et recoit (ZR.effet, synchro).
(function () {
'use strict';
const ZR = window.ZR, K = ZR && ZR.M;
if (!K || ZR.Q.has('fidele') || ZR.Q.has('vitrine')) return; // le prototype tel quel
const T = K.T, ST = K.ST;

const TOTAL = 4;            // trajets avant les Salines
const S_PAR_HEURE = 150;    // secondes reelles pour une heure de jeu
const estNuit = h => h >= 21 || h < 5.5;
ZR.jusqua = n => /^Les /.test(n) ? 'jusqu’aux ' + n.slice(4) : /^Le /.test(n) ? 'jusqu’au ' + n.slice(3) : /^Garage/.test(n) ? 'jusqu’au ' + n : /^(Ferme|Clinique)/.test(n) ? 'jusqu’à la ' + n : 'jusqu’à ' + n;
const KIT = () => ZR.kit;
ZR.run = null;

// ================================================================ interface et sons (repli minimal tant que js/hud.js n'est pas la)
const sansHud = () => !ZR.ui.menu || ZR.ui.menu === ZR.ui.fermer;
const el = id => { let e = document.getElementById(id); if (!e) { e = document.createElement('div'); e.id = id; document.body.appendChild(e); } return e; };
const ui = {
  but(t) { if (sansHud()) el('zrp-but').textContent = t || ''; else ZR.ui.but(t); },
  annonce(t, k) { if (!sansHud()) return ZR.ui.annonce(t, k); const e = el('zrp-annonce'); e.textContent = t; e.className = k || ''; clearTimeout(e.t); e.t = setTimeout(() => { e.textContent = ''; }, 2200); },
  compteur(t) { if (ZR.zombies && ZR.zombies.compteur) ZR.zombies.compteur('lieu', t, 3); else if (!sansHud() && ZR.ui.compteur) ZR.ui.compteur(t); else el('zrp-compteur').textContent = t || ''; },
  sacVoir() { if (ZR.ui.sacVoir) ZR.ui.sacVoir(); },
  menu(o) {
    if (!sansHud()) return ZR.ui.menu(o);
    const e = el('zrp-menu'); e.className = 'ui'; ZR.gele = true; e.innerHTML = '<h2></h2><p></p><div></div>';
    e.querySelector('h2').textContent = o.titre; e.querySelector('p').textContent = o.texte;
    for (const b of o.boutons) { const n = document.createElement('button'); n.textContent = b.t; n.onclick = () => { ui.fermer(); b.fn && b.fn(); }; e.querySelector('div').appendChild(n); }
  },
  fermer() { const e = document.getElementById('zrp-menu'); if (e) { e.remove(); ZR.gele = false; } },
};
const son = n => ZR.son && ZR.son.jouer && ZR.son.jouer(n);
const ambiance = a => ZR.son && ZR.son.ambiance && ZR.son.ambiance(a);
// la ligne d'ambiance, en bas, une seule phrase
let tLigne = 0;
function ligne(t, duree) {
  const e = el('zr-ligne'); clearTimeout(tLigne);
  e.textContent = t || ''; e.classList.remove('vu'); void e.offsetWidth;
  if (!t) return;
  e.classList.add('vu'); tLigne = setTimeout(() => e.classList.remove('vu'), duree || 5200);
}

ZR.surEffet('zrAnnonce', d => ui.annonce(d.t, d.k));
// la carte d'etape : 4 secondes a chaque halte, pour SENTIR qu'on avance vers le nord. Puis elle s'en va.
let tEtape = 0;
function carteEtape(d) {
  const e = el('zr-etape'); clearTimeout(tEtape);
  let pts = '';
  for (let i = 0; i <= d.total; i++) pts += (i ? '<s' + (i <= d.e ? ' class="fait"' : '') + '></s>' : '') + '<i class="' + (i < d.e ? 'fait' : i === d.e ? 'ici' : '') + (i === d.total ? ' sel' : '') + '"></i>';
  e.innerHTML = '<b></b><div>' + pts + '</div><small></small>';
  e.querySelector('b').textContent = d.nom;
  const reste = d.total - d.e;
  e.querySelector('small').textContent = reste <= 0 ? 'Les Salines sont en face' : reste === 1 ? 'Dernière route avant les Salines' : 'Les Salines : encore ' + reste + ' routes';
  e.classList.remove('vu'); void e.offsetWidth; e.classList.add('vu');
  tEtape = setTimeout(() => e.classList.remove('vu'), 4200);
}
ZR.surEffet('zrEtape', d => setTimeout(() => carteEtape(d), 700));
const annonceBase = ZR.ui.annonce;
if (annonceBase) ZR.ui.annonce = function () { el('zr-etape').classList.remove('vu'); return annonceBase.apply(this, arguments); };
ZR.on('lieu', L => { if (L && L.nom === 'route') { clearTimeout(tEtape); el('zr-etape').classList.remove('vu'); } });
ZR.surEffet('zrSon', d => son(d.n));
ZR.surEffet('zrLigne', d => setTimeout(() => ligne(d.t, d.d), d.delai || 0));
ZR.surEffet('zrAmbiance', d => ambiance(d.a));
ZR.surEffet('fondu', () => K.fondu());
ZR.surEffet('zrGain', d => { if (d.j === ZR.moi) { ui.sacVoir(); son('butin'); } });
ZR.surEffet('zrNeuf', d => {
  for (const j of [0, 1]) { const s = K.joueurPar(j); if (s) { s.pvMax = d.pvMax; s.pv = d.pvMax; s.aTerre = false; s.action = null; s.crouch = false; } }
  ST.vitesseK = 1;
  if (window.PERSO && PERSO.setWeapon) PERSO.setWeapon(0); // on part au couteau : le reste se trouve (js/armes.js)
});
ZR.surEffet('zrDebut', () => { ui.fermer(); if (ZR.ui.fermer && ZR.ui.ecran === 'menu') ZR.ui.fermer(); });

// ================================================================ CE QU'ON GARDE D'UNE RUN A L'AUTRE
const CLE = 'zr2_progres';
const PALIERS = [
  { id: 'trousse', t: 'un bandage de plus au départ', si: p => p.fins >= 1, vers: () => 'termine une route' },
  { id: 'jerrican', t: 'un jerrican au départ (+6 L)', si: p => p.km >= 60, vers: p => 'encore ' + Math.ceil(60 - p.km) + ' km' },
  { id: 'batte', t: 'une batte cachée dès la station', si: p => p.km >= 150, vers: p => 'encore ' + Math.ceil(150 - p.km) + ' km' },
  { id: 'planches', t: 'quatre planches pour la première nuit', si: p => p.nuits >= 1, vers: () => 'survis à une nuit' },
  { id: 'balles', t: 'six balles de plus', si: p => p.km >= 320, vers: p => 'encore ' + Math.ceil(320 - p.km) + ' km' },
  { id: 'cuir', t: 'un blouson de cuir (tu encaisses mieux)', si: p => p.km >= 520, vers: p => 'encore ' + Math.ceil(520 - p.km) + ' km' },
  { id: 'reservoir', t: 'le grand réservoir déjà monté', si: p => p.quai >= 1, vers: () => 'atteins le quai' },
  { id: 'van', t: 'le van du passeur : un autre départ', si: p => p.victoires >= 1, vers: () => 'rejoins les Salines' },
];
const progresNeuf = () => ({ fins: 0, victoires: 0, quai: 0, nuits: 0, km: 0, debloques: [] });
function lireProgres() { try { return Object.assign(progresNeuf(), JSON.parse(localStorage.getItem(CLE) || '{}')); } catch (e) { return progresNeuf(); } }
function ecrireProgres(p) { try { localStorage.setItem(CLE, JSON.stringify(p)); } catch (e) { } }
function bilan(d) { // fin d'une run : on ajoute, puis on debloque UNE chose
  const p = lireProgres();
  p.fins++; p.km += d.km; p.nuits += d.nuits; if (d.v) p.victoires++; if (d.quai) p.quai++;
  const neuf = PALIERS.find(q => !p.debloques.includes(q.id) && q.si(p));
  if (neuf) p.debloques.push(neuf.id);
  ecrireProgres(p);
  const suivant = PALIERS.find(q => !p.debloques.includes(q.id));
  return { neuf, suivant, p };
}

// ================================================================ LES ROUTES
const LIEUX = {
  station: { nom: 'Station', plaque: 'STATION' },
  garage: { nom: 'Garage Vasseur', plaque: 'GARAGE', gain: 'des pièces' },
  ferme: { nom: 'Ferme des Aulnes', plaque: 'LA FERME', gain: 'des planches' },
  village: { nom: 'Saint-Orme', plaque: 'SAINT-ORME', gain: 'des balles' },
  clinique: { nom: 'Clinique', plaque: 'CLINIQUE', gain: 'des soins' },
  barrage: { nom: 'Le barrage', plaque: 'LE BARRAGE', gain: 'des armes' },
  quai: { nom: 'Les Salines', plaque: 'LES SALINES', gain: 'par la côte' },
};
// litres necessaires pour un trajet (la consommation appartient a js/vehicule.js)
function litres(km) { return Math.ceil((ZR.vehicule && ZR.vehicule.conso ? ZR.vehicule.conso(km) : km * 0.22) * 1.1); }
const al = (a, b) => Math.round(a + Math.random() * (b - a));
const melange = l => l.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(v => v[1]);
// deux directions : l'une longue et calme, l'autre courte et dangereuse
function tirerChoix(etape, ici, vus) {
  let paire;
  if (etape >= TOTAL - 1) paire = [
    { type: 'quai', km: al(72, 80), danger: 1, gain: 'par la côte' },
    { type: 'quai', km: al(50, 56), danger: 3, gain: 'tout droit' },
  ];
  else {
    let pool = melange(['garage', 'ferme', 'village', 'clinique'].filter(t => t !== ici && !vus.includes(t)));
    if (pool.length < 2) pool = pool.concat(melange(['garage', 'ferme', 'village', 'clinique'].filter(t => t !== ici && !pool.includes(t))));
    if (etape === 0) pool = ['garage'].concat(pool.filter(t => t !== 'garage')); // des pieces tot : de quoi ameliorer le break
    if (etape === 2 && !vus.includes('barrage')) paire = [{ type: pool[0], km: al(70, 80), danger: 1 }, { type: 'barrage', km: al(48, 54), danger: 3 }];
    else paire = [{ type: pool[0], km: al(66, 76), danger: 1 }, { type: pool[1], km: al(52, 60), danger: etape >= 2 ? 3 : 2 }];
  }
  return melange(paire).map((d, i) => ({ i, id: d.type + i, type: d.type, nom: LIEUX[d.type].plaque, km: d.km, danger: d.danger, gain: d.gain || LIEUX[d.type].gain, litres: litres(d.km) }));
}

// ================================================================ LA RUN
let transition = false, attente = null, finDans = 0, vus = [];
const graine = () => 3 + Math.floor(Math.random() * 100000);
function apres(ms, f) { setTimeout(() => { try { f(); } catch (e) { console.error(e.stack || e); } }, ms); }
function noir(f) { transition = true; ZR.effet('fondu'); apres(480, () => { transition = false; f(); }); }

function commencer() {
  if (!ZR.hote) { ZR.demande('zrRepartir'); return; }
  const p = lireProgres(), a = id => p.debloques.includes(id);
  const r = ZR.run = {
    actif: true, jour: 1, heure: 18, etape: 0, total: TOTAL, kmReste: 260, lieuNom: 'Station',
    essence: 8, essenceMax: 40,
    sac: { planches: 0, pieces: 0, bandages: 1, balles: 3 },
    veh: { type: 'break', etat: 100, ameliorations: [] },
    destination: null,
    stats: { tues: 0, fouilles: 0, nuits: 0, km: 0 },
    armes: { batte: false, j: [{}, {}] }, secondSouffle: false,
  };
  if (a('trousse')) r.sac.bandages++;
  if (a('jerrican')) r.essence += 6;
  if (a('planches')) r.sac.planches += 4;
  if (a('balles')) r.sac.balles += 6;
  if (a('reservoir')) { r.veh.ameliorations.push('reservoir'); r.essenceMax += 20; }
  if (a('van')) { r.veh.type = 'van'; r.essenceMax += 10; r.essence += 6; }
  transition = false; attente = null; finDans = 0; vus = [];
  ZR.effet('zrDebut');
  K.chargerLieu('station', { graine: graine(), choix: tirerChoix(0, 'station', vus), danger: 1 });
  ZR.effet('zrNeuf', { pvMax: a('cuir') ? 125 : 100, batte: a('batte') ? 1 : 0 });
  const gardes = PALIERS.filter(q => a(q.id)).map(q => q.t);
  ZR.effet('zrLigne', { t: gardes.length ? 'Gardé de la dernière fois : ' + gardes[gardes.length - 1] + (gardes.length > 1 ? ' (et ' + (gardes.length - 1) + ' autre' + (gardes.length > 2 ? 's' : '') + ')' : '') + '.' : 'La nuit vient. Les Salines sont loin au nord.', delai: 600, d: 6500 });
  ZR.effet('zrAmbiance', { a: 'soir' });
  // pas de carte d'etape au tout premier ecran : le but doit se lire seul, la carte vient aux haltes suivantes
}

function partir() { // tous montes + destination choisie (appele par le vehicule)
  if (!ZR.hote || transition) return false;
  const r = ZR.run; if (!r || !r.actif) return false;
  const L = K.lieu; if (!L || L.nom === 'route') return false;
  // l'embranchement (js/embranchement.js) : on part sans avoir choisi, la route se separe en chemin
  const fourche = !r.destination && ZR.embranchement && L.params && L.params.choix && L.params.choix.length > 1 ? L.params.choix : null;
  if (!r.destination && !fourche) return false;
  if (L.def.ferme && L.def.ferme()) { refus('La herse est baissée'); return false; }
  const d = r.destination;
  noir(() => {
    if (ZR.lieux.route && fourche) {
      const choix = fourche.map(c => Object.assign({}, c, { lieu: LIEUX[c.type].nom }));
      K.chargerLieu('route', { graine: graine(), km: Math.max(...choix.map(c => c.km)), danger: Math.ceil(choix.reduce((a, c) => a + c.danger, 0) / choix.length), vers: null, nom: 'l’embranchement', choix });
    }
    else if (ZR.lieux.route) K.chargerLieu('route', { graine: graine(), km: d.km, danger: d.danger, vers: d.type, nom: LIEUX[d.type].nom });
    else arriver(true);
  });
  return true;
}
let tRefus = 0;
function refus(t) { if (performance.now() - tRefus < 4000) return; tRefus = performance.now(); ZR.effet('zrAnnonce', { t, k: 'danger' }); }

function arriver(direct) { // fin du trajet : le lieu suivant, ou la planque s'il fait nuit
  if (!ZR.hote || (transition && !direct)) return;
  const r = ZR.run; if (!r || !r.actif || !r.destination) return;
  const d = r.destination;
  r.destination = null;
  r.etape++; r.stats.km += d.km;
  r.kmReste = d.type === 'quai' ? 0 : Math.max(60, r.kmReste - d.km);
  const avant = r.heure;
  r.heure = (r.heure + d.km / 120) % 24;
  // au moins une nuit par run, en general au 2e ou 3e trajet
  if (r.stats.nuits === 0 && !estNuit(r.heure)) {
    if ((r.etape === 2 && r.heure >= 19.8) || r.etape === 3) r.heure = 21.2;
  }
  if (r.etape === 1 && r.stats.nuits === 0 && estNuit(r.heure) && !estNuit(avant)) r.heure = 20.7;
  const entree = () => {
    if (d.type !== 'quai' && estNuit(r.heure) && ZR.lieux.planque) {
      attente = d; r.lieuNom = 'La planque';
      K.chargerLieu('planque', { graine: graine(), danger: d.danger });
      ZR.effet('zrLigne', { t: 'Pas de route la nuit. Cette maison fera l\'affaire.', delai: 700 });
      ZR.effet('zrAmbiance', { a: 'nuit' });
      return;
    }
    if (d.type !== 'quai' && estNuit(r.heure)) { // pas de module planque : on dort dans la voiture
      r.jour++; r.stats.nuits++; r.heure = 7;
      entrer(d, 'Une nuit sans dormir, portes verrouillées. Puis le jour.');
      return;
    }
    entrer(d);
  };
  if (direct) entree(); else noir(entree);
}

function entrer(d, texte) {
  const r = ZR.run, nom = d.type;
  vus.push(nom);
  r.lieuNom = LIEUX[nom].nom;
  const params = { graine: graine(), danger: d.danger, nuit: estNuit(r.heure) ? 1 : 0 };
  if (nom !== 'quai') params.choix = tirerChoix(r.etape, nom, vus);
  if (!ZR.lieux[nom]) { console.error('lieu manquant ' + nom); params.choix = params.choix || tirerChoix(r.etape, 'station', vus); K.chargerLieu('station', params); }
  else K.chargerLieu(nom, params);
  // personne ne reste sur le carreau : on s'est traine jusqu'ici
  for (const p of K.joueurs()) if (p.st.aTerre) K.relever(p.j, 35);
  ZR.effet('zrLigne', { t: texte || K.lieu.def.ambiance || '', delai: 5200 }); // apres la carte : un texte a la fois
  ZR.effet('zrEtape', { nom: LIEUX[nom].nom, e: r.etape, total: TOTAL });
  ZR.effet('zrAmbiance', { a: estNuit(r.heure) ? 'nuit' : 'soir' });
}

function aube() { // la planque a tenu
  if (!ZR.hote || transition) return;
  const r = ZR.run; if (!r || !r.actif) return;
  r.jour++; if (!r.stats.nuits) r.stats.nuits = 1;
  if (estNuit(r.heure) || r.heure > 12) r.heure = 7;
  for (const p of K.joueurs()) K.soigner(p.j, 45); // on a tenu : quelques heures de repos
  const d = attente; attente = null;
  if (d) noir(() => entrer(d, 'Le jour. ' + (ZR.lieux[d.type] && ZR.lieux[d.type].ambiance || '')));
}

function finir(victoire, cause) {
  if (!ZR.hote) return;
  const r = ZR.run; if (!r || !r.actif) return;
  r.actif = false; finDans = 0;
  effacerSauve();
  const km = Math.round(r.stats.km + (!victoire && K.lieu && K.lieu.nom === 'route' ? (K.lieu.params.km || 0) / 2 : 0));
  ZR.effet('zrFin', { v: victoire ? 1 : 0, km, jours: r.jour, nuits: r.stats.nuits, tues: r.stats.tues, quai: victoire || (K.lieu && K.lieu.nom === 'quai') ? 1 : 0, seul: ZR.solo ? 1 : 0, ou: r.lieuNom, cause: cause || '' });
}
ZR.surEffet('zrFin', d => {
  const b = bilan(d);
  ui.compteur(null); ui.but(''); ligne(''); el('zr-etape').classList.remove('vu');
  son(d.v ? 'victoire' : 'defaite'); ambiance(null);
  const resume = d.km + ' km · ' + d.jours + (d.jours > 1 ? ' jours' : ' jour') + (d.tues ? ' · ' + d.tues + ' Cendreux abattu' + (d.tues > 1 ? 's' : '') : '');
  const gain = b.neuf ? 'Débloqué : ' + b.neuf.t + '.' : b.suivant ? 'Bientôt : ' + b.suivant.t + ' (' + b.suivant.vers(b.p) + ').' : '';
  const titre = d.v ? 'Les Salines' : d.quai ? 'Si près' : d.seul ? 'Tu es tombé' : 'Vous êtes tombés';
  const mot = d.v ? (d.seul ? 'Le sel craque sous tes pas. Ici, rien ne repousse. Tu peux dormir.' : 'Le sel craque sous vos pas. Ici, rien ne repousse. Vous pouvez dormir.')
    : d.quai ? 'La lumière de l\'île brillait encore.' : 'La route continue sans ' + (d.seul ? 'toi.' : 'vous.');
  apres(d.v ? 400 : 200, () => ui.menu({ titre, texte: mot + '\n' + resume + (gain ? '\n' + gain : ''), boutons: [{ t: 'Repartir', principal: true, fn: () => ZR.demande('zrRepartir') }] }));
});
ZR.surDemande('zrRepartir', () => { if (!ZR.run || !ZR.run.actif) commencer(); });

// ================================================================ LA RUN SAUVEGARDEE (cote hote) : a chaque arrivee quelque part
// Page rechargee, onglet tue par le telephone : « Reprendre » remet a l'entree du dernier lieu, avec ce qu'on avait en y arrivant.
const SAUVE = 'zr2_run';
function sauver() {
  const r = ZR.run, L = K.lieu;
  if (!ZR.hote || !r || !r.actif || !L) return;
  const joueurs = {}; for (const p of K.joueurs()) joueurs[p.j] = Math.round(p.st.pv);
  const code = ZR.net && ZR.net.role === 'hote' ? ZR.net.code : null; // le duo a qui appartient cette run (null : seul)
  try { localStorage.setItem(SAUVE, JSON.stringify({ v: 1, t: Date.now(), code, run: r, lieu: L.nom, params: L.params, attente, vus, joueurs, pvMax: K.ST.pvMax })); } catch (e) { }
}
function sauvegarde() {
  try { const s = JSON.parse(localStorage.getItem(SAUVE) || 'null'); return s && s.v === 1 && s.run && s.run.actif && s.run.sac && s.run.veh && ZR.lieux[s.lieu] ? s : null; } catch (e) { return null; }
}
function effacerSauve() { if (ZR.hote) try { localStorage.removeItem(SAUVE); } catch (e) { } }
// code : celui du duo qui se retrouve (on ne ressort pas la run d'une autre partie) ; sans code : on reprend quoi qu'il en soit
function restaurer(code) {
  const s = sauvegarde();
  if (!ZR.hote || !s || (code && s.code !== code)) return false;
  transition = false; finDans = 0; attente = s.attente || null; vus = s.vus || [];
  ZR.run = s.run;
  ZR.effet('zrDebut');
  K.chargerLieu(s.lieu, s.params);
  ZR.effet('zrNeuf', { pvMax: s.pvMax || 100, batte: s.run.armes && s.run.armes.batte ? 1 : 0 });
  for (const p of K.joueurs()) { const pv = s.joueurs && s.joueurs[p.j]; if (pv !== undefined) ZR.effet('soin', { j: p.j, pv: Math.max(35, pv) }); }
  ZR.effet('zrAmbiance', { a: s.lieu === 'planque' || estNuit(ZR.run.heure) ? 'nuit' : 'soir' });
  return true;
}
// apres que tout le monde a fini de preparer le lieu (vies relevees, etc.)
ZR.on('lieu', () => setTimeout(sauver, 0));

const defaite = cause => finir(false, cause);
const victoire = () => finir(true);
ZR.on('tousATerre', () => { if (ZR.hote && ZR.run && ZR.run.actif && !finDans) finDans = 2.4; });

ZR.partie = { restaurer, sauvegarde, commencer, partir, arriver, aube, defaite, victoire, PALIERS, progres: lireProgres, litres, tirerChoix, effacerProgres: () => ecrireProgres(progresNeuf()), get attente() { return attente; } };

// ================================================================ FOUILLES
const ICONES = {
  essence: { w: 1, h: 2, col: '#b8321c', m: 0xb8321c }, planches: { w: 2, h: 1, col: '#8a6a44', m: 0x8a6a44 }, pieces: { w: 1, h: 1, col: '#9aa2a8', m: 0x9aa2a8 },
  bandages: { w: 1, h: 2, col: '#c8c0a8', m: 0xd8d2c0, n: 'bandage' }, balles: { w: 1, h: 1, col: '#d4a64a', m: 0xd4a64a }, vivres: { w: 1, h: 1, col: '#b8452f', m: 0xb8452f, n: 'conserve' },
};
ZR.butin = S => {
  if (!S || !S.zr) return null;
  const l = [];
  for (const k in S.zr) { const n = k === 'essence' ? 1 : Math.min(2, S.zr[k]); for (let i = 0; i < n; i++) l.push(Object.assign({ n: k }, ICONES[k])); }
  return l.slice(0, 4);
};
function gagner(g, j) {
  const r = ZR.run; if (!r || !g) return;
  for (const k in g) {
    if (k === 'essence') r.essence = Math.min(r.essenceMax, r.essence + g[k]);
    else if (k === 'vivres') K.soigner(j, 15 * g[k]);
    else r.sac[k] = (r.sac[k] || 0) + g[k];
  }
  ZR.effet('zrGain', { j });
}
ZR.on('fouilleFaite', d => {
  if (!ZR.run || !d.S.zr) return;
  ZR.run.stats.fouilles++;
  gagner(d.S.zr, d.j);
});
ZR.on('zombieMort', () => { if (ZR.hote && ZR.run && ZR.run.actif) ZR.run.stats.tues++; });

// ================================================================ ACTIONS DU JOUEUR
const dist = (x, z) => Math.hypot(ST.pos.x - x, ST.pos.z - z);
// points des lieux (siphonner, ouvrir, demarrer, sonner...)
let tTape = 0;
K.ajouterAction(() => {
  const L = K.lieu;
  if (!ZR.run || !ZR.run.actif || !L || !L.points || ST.cache) return null;
  let best = null, bd = 1e9;
  for (const p of L.points) {
    if (!p.r || (ZR.etatLieu.u[p.id] && !p.encore) || (p.si && !p.si())) continue;
    const d = dist(p.x, p.z);
    if (d < p.r && d < bd) { bd = d; best = p; }
  }
  if (!best) return null;
  const p = best;
  if (p.possible && !p.possible()) return { prio: 5, texte: p.manque, faire: () => ui.sacVoir() };
  if (p.donne && p.donne.essence && Object.keys(p.donne).length === 1 && ZR.run.essence > ZR.run.essenceMax - 1) return null; // reservoir plein
  const texte = typeof p.texte === 'function' ? p.texte() : p.texte;
  return {
    prio: p.diversion ? 5 : 6, texte, duree: p.duree,
    pendant: p.bruit ? dt => { tTape -= dt; if (tTape <= 0) { tTape = 0.8; ZR.bruit(ST.pos.x, ST.pos.z, p.bruit, 'travail'); son(p.amelio ? 'clou' : 'casse'); } } : null,
    faire: () => ZR.demande('zrPoint', { i: p.id, v: L.version }),
  };
});
ZR.surDemande('zrPoint', (d, j) => {
  const L = K.lieu; if (!ZR.run || !ZR.run.actif || !L || L.version !== d.v) return;
  const p = L.points && L.points[d.i]; if (!p) return;
  if (ZR.etatLieu.u[p.id] && !p.encore) return;
  if (p.possible && !p.possible()) return;
  if (!p.encore) ZR.etatLieu.u[p.id] = 1;
  if (p.donne) { ZR.run.stats.fouilles++; gagner(p.donne, j); }
  if (p.fait) p.fait(L, j);
});
// le panneau : s'approcher d'une planche
K.ajouterAction(() => {
  const r = ZR.run, P = ZR.panneau;
  if (!r || !r.actif || !P || !P.g || ST.cache) return null;
  let best = null, bd = 1.75;
  for (const p of P.planches) { const d = dist(p.x, p.z); if (d < bd) { bd = d; best = p; } }
  if (!best || (r.destination && r.destination.i === best.i)) return null;
  return { prio: 6, texte: 'Prendre cette route', faire: () => ZR.demande('zrRoute', { i: best.i, v: K.lieu.version }) };
});
ZR.surDemande('zrRoute', d => {
  const L = K.lieu, r = ZR.run; if (!r || !r.actif || !L || L.version !== d.v || !L.params.choix) return;
  const c = L.params.choix[d.i]; if (!c) return;
  r.destination = Object.assign({}, c, { litres: litres(c.km) });
  ZR.effet('zrSon', { n: 'choix' });
});
// se soigner : seulement blesse, au calme (sinon le bouton doit rester pour frapper)
K.ajouterAction(() => {
  const r = ZR.run;
  if (!r || !r.actif || ST.cache || ST.aTerre || !(r.sac.bandages > 0) || ST.pv > ST.pvMax - 25) return null;
  if (K.ZOMBIES.some(Z => !Z.dead && dist(Z.rig.root.position.x, Z.rig.root.position.z) < 4.5)) return null;
  return { prio: 1, texte: 'Se soigner', duree: 1.8, faire: () => ZR.demande('zrSoin') };
});
ZR.surDemande('zrSoin', (d, j) => {
  const r = ZR.run, s = K.joueurPar(j);
  if (!r || !s || s.aTerre || !(r.sac.bandages > 0) || s.pv >= s.pvMax) return;
  r.sac.bandages--; K.soigner(j, 55); ZR.effet('zrGain', { j });
});
// repli sans js/vehicule.js : monter = partir
if (!ZR.vehicule) {
  K.ajouterAction(() => ZR.run && ZR.run.actif && K.car.visible && dist(K.car.position.x, K.car.position.z) < 3.3 && K.lieu.nom !== 'route'
    ? { prio: 5, texte: 'Monter', faire: () => ZR.demande('zrMonter') } : null);
  ZR.surDemande('zrMonter', () => { if (!ZR.run.destination) ZR.effet('zrAnnonce', { t: 'Choisis ta route au panneau' }); else partir(); });
}

// ================================================================ LE BUT : toujours un, concret, et montre dans le monde
function sourcesEssence() {
  const L = K.lieu, l = [];
  for (const s of K.SHELVES) if (!s.done && s.zr && s.zr.essence) l.push([s.pos.x + Math.sin(s.rot) * 0.8, s.pos.z + Math.cos(s.rot) * 0.8]);
  if (L.points) for (const p of L.points) if (p.donne && p.donne.essence && !ZR.etatLieu.u[p.id]) l.push([p.x, p.z]);
  // ce qui est derriere une porte fermee : le repere montre la porte, pas le mur
  return L.def.acces ? l.map(q => { const a = L.def.acces(q); if (a) a.porte = true; return a || q; }) : l;
}
function plusProche(l) { let b = null, bd = 1e9; for (const p of l) { const d = dist(p[0], p[1]); if (d < bd) { bd = d; b = p; } } return b; }
function objectif() {
  const r = ZR.run, L = K.lieu;
  if (!r || !r.actif || !L || L.nom === 'route' || L.nom === 'planque') return null;
  const P = K.partenaire;
  if (ST.aTerre) return { t: ZR.solo ? 'Tu es à terre' : 'Appelle ton partenaire', p: null };
  if (P && P.st.aTerre && !(ZR.zombies && ZR.zombies.terre && ZR.zombies.terre.mort[1 - ZR.moi])) return { t: 'Relève ton partenaire', p: [P.st.pos.x, P.st.pos.z] };
  if (L.def.but) { const b = L.def.but(); if (b) return b; }
  const choix = L.params.choix; if (!choix) return null;
  const fourche = !!ZR.embranchement; // le choix se fait sur la route, au volant
  // assis dans la voiture sans pouvoir partir : on le dit, sinon on reste la a attendre
  if (ST.cache && !r.destination && !fourche) return { t: 'Descends : choisis ta route', p: null };
  const voiture = [K.car.position.x, K.car.position.z];
  const spot = typeof L.def.voiture === 'function' ? L.def.voiture(L.params) : L.def.voiture;
  const pied = r.veh.type === 'pied';
  if (!pied && r.veh.type !== 'velo') {
    const besoin = r.destination ? litres(r.destination.km) : fourche ? Math.max(...choix.map(c => litres(c.km))) : Math.min(...choix.map(c => litres(c.km)));
    if (r.essence < besoin) {
      const p = plusProche(sourcesEssence());
      if (p) return { t: (p.porte ? 'Ouvre la grange : essence (' : 'Trouve de l\'essence (') + Math.floor(r.essence) + '/' + besoin + ' L)', p };
    }
  }
  if (!r.destination && !fourche) return { t: 'Choisis ta route au panneau', p: ZR.panneau.g ? [ZR.panneau.x, ZR.panneau.z + 0.6] : null };
  if (ST.cache) return { t: ZR.solo ? 'En route' : 'Attends ton partenaire', p: null };
  if (pied) return { t: 'Pars à pied par la route', p: spot ? [spot[0], spot[1]] : voiture };
  return { t: r.veh.type === 'velo' ? 'Prends le vélo' : 'Monte dans le ' + (r.veh.type === 'van' ? 'van' : 'break'), p: K.car.visible ? voiture : spot ? [spot[0], spot[1]] : null };
}
ZR.partie.objectif = objectif;
// repere : un cercle chaud au sol, une colonne de lueur, et un chevron a tes pieds quand c'est loin
const repere = new T.Group(); repere.userData.permanent = true; repere.visible = false; K.scene.add(repere);
const matR = op => new T.MeshBasicMaterial({ color: 0xffc766, transparent: true, opacity: op, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide });
const anneau = new T.Mesh(new T.RingGeometry(0.5, 0.62, 40), matR(0.75)); anneau.rotation.x = -Math.PI / 2; anneau.position.y = 0.09; anneau.renderOrder = 5; repere.add(anneau);
const colonne = (() => {
  const c = document.createElement('canvas'); c.width = 4; c.height = 128;
  const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, '#000'); gr.addColorStop(1, '#fff'); g.fillStyle = gr; g.fillRect(0, 0, 4, 128);
  const m = matR(0.2); m.alphaMap = new T.CanvasTexture(c);
  const o = new T.Mesh(new T.CylinderGeometry(0.34, 0.5, 2.8, 20, 1, true), m); o.position.y = 1.4; o.renderOrder = 5; repere.add(o); return o;
})();
const chevron = new T.Mesh(new T.ShapeGeometry(new T.Shape([new T.Vector2(0, 0.34), new T.Vector2(0.26, -0.06), new T.Vector2(0.13, -0.06), new T.Vector2(0, 0.14), new T.Vector2(-0.13, -0.06), new T.Vector2(-0.26, -0.06)])), matR(0.8));
chevron.geometry.rotateX(Math.PI / 2); chevron.userData.permanent = true; chevron.visible = false; chevron.renderOrder = 5; K.scene.add(chevron);

let obj = null, tObj = 0, compteurAvant = null;
function majBut(dt, t) {
  tObj -= dt;
  const L = K.lieu;
  if (tObj <= 0) {
    tObj = 0.2;
    obj = objectif();
    if (obj && !transition) ui.but(obj.t);
    const c = ZR.run && ZR.run.actif && L && L.def.compteur ? L.def.compteur() : null;
    if (c !== compteurAvant) { if (c && !compteurAvant) ligne(''); compteurAvant = c; ui.compteur(c); }
  }
  const p = obj && obj.p, d = p ? dist(p[0], p[1]) : 0;
  repere.visible = !!p && !ZR.gele && d > 0.8;
  if (repere.visible) {
    repere.position.set(p[0], 0, p[1]);
    const k = 1 + Math.sin(t * 3.2) * 0.1; anneau.scale.set(k, k, 1);
    const f = K.clamp((d - 0.8) / 2.5, 0, 1);
    anneau.material.opacity = 0.3 + 0.35 * f; colonne.material.opacity = 0.26 * f;
  }
  chevron.visible = !!p && !ZR.gele && d > 5.5 && !ST.cache;
  if (chevron.visible) {
    const a = Math.atan2(p[0] - ST.pos.x, p[1] - ST.pos.z), av = 1.25 + Math.sin(t * 4) * 0.08;
    chevron.position.set(ST.pos.x + Math.sin(a) * av, 0.12, ST.pos.z + Math.cos(a) * av); chevron.rotation.y = a;
  }
}

// ================================================================ ON SE VOIT TOUJOURS : derriere un batiment, le toit s'efface et une silhouette marque ta place
ZR.masque = (b, H) => { // le batiment b {x0,x1,z0,z1} est-il entre la camera et moi ?
  const c = K.camera.position, dx = c.x - ST.pos.x, dz = c.z - ST.pos.z, l = Math.hypot(dx, dz) || 1;
  // sans H : on parle du toit, qui gene meme quand il est juste sous la camera
  for (let d = 0.3; d < l + (H ? 0 : 1.6); d += 0.35) {
    if (H && 1.1 + (c.y - 1.1) * d / l > H) return false;
    const x = ST.pos.x + dx / l * d, z = ST.pos.z + dz / l * d;
    if (x > b.x0 - 0.15 && x < b.x1 + 0.15 && z > b.z0 - 0.15 && z < b.z1 + 0.15) return true;
  }
  return false;
};
const ombre = (() => {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const g = c.getContext('2d'); g.fillStyle = '#ffd9a0'; g.strokeStyle = '#2a1805'; g.lineWidth = 5;
  g.beginPath(); g.arc(32, 24, 17, 0, 7); g.stroke(); g.fill();
  g.beginPath(); g.moveTo(12, 122); g.lineTo(12, 62); g.quadraticCurveTo(13, 46, 32, 46); g.quadraticCurveTo(51, 46, 52, 62); g.lineTo(52, 122); g.closePath(); g.stroke(); g.fill();
  const s = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), transparent: true, opacity: 0.6, depthTest: false, depthWrite: false }));
  s.scale.set(0.62, 1.24, 1); s.renderOrder = 20; s.visible = false; s.userData.permanent = true; K.scene.add(s); return s;
})();
const SHOP_STATION = { x0: -21, x1: -13, z0: -22.4, z1: -14.6 };
ZR.on('maj', () => {
  const L = K.lieu; let cache = false;
  if (L && !ST.cache && ZR.run && ZR.run.actif) {
    const l = L.nom === 'station' ? [SHOP_STATION] : L.nom === 'planque' && ZR.planque ? [ZR.planque.maison] : L.toits || [];
    for (const b of l) if (!(ST.pos.x > b.x0 && ST.pos.x < b.x1 && ST.pos.z > b.z0 && ST.pos.z < b.z1) && ZR.masque(b, 3.1)) cache = true;
  }
  ombre.visible = cache; if (cache) ombre.position.set(ST.pos.x, 0.75, ST.pos.z);
});

// ================================================================ BOUCLE
let nuitAnnoncee = false, soirAnnonce = false;
ZR.on('maj', (dt, t) => {
  const r = ZR.run; if (!r) { repere.visible = chevron.visible = false; return; }
  majBut(dt, t);
  // la batte se merite
  if (r.actif && ZR.armes && window.PERSO && PERSO.S.w && !PERSO.S.sw && !ZR.armes.possede(ZR.moi, PERSO.weapons[PERSO.S.w].n)) PERSO.setWeapon(0);
  if (!ZR.hote || !r.actif) return;
  if (finDans > 0) { finDans -= dt; if (finDans <= 0) { finDans = 0; if (K.joueurs().every(p => p.st.aTerre)) defaite('tombes'); } }
  const L = K.lieu;
  if (L && L.nom !== 'planque' && !ZR.gele) {
    const avant = r.heure;
    r.heure += dt / S_PAR_HEURE; if (r.heure >= 24) r.heure -= 24;
    if (avant < 20.2 && r.heure >= 20.2 && !L.def.final) ZR.effet('zrLigne', { t: L.nom === 'route' ? 'Le soleil est parti. Il faudra s\'abriter.' : 'La lumière baisse. Il ne faudra pas traîner.' });
    if (avant < 21 && r.heure >= 21) { ZR.effet('zrAnnonce', { t: 'La nuit tombe', k: 'danger' }); ZR.effet('zrAmbiance', { a: 'nuit' }); }
  }
});
// sur la route et dans la planque, le but appartient a leurs modules : on pose juste le premier
ZR.on('lieu', L => {
  tObj = 0; compteurAvant = null;
  const r = ZR.run; if (!r) return;
  if (L.nom === 'route') ui.but('Roule ' + ZR.jusqua(L.params.nom || 'la prochaine halte'));
  if (ZR.hote && r.veh.type === 'pied' && L.nom !== 'route' && L.nom !== 'planque' && !ZR.vehicule) K.placerVoiture(null);
});

// ================================================================ synchro hote -> invite
ZR.synchro('run', {
  ecrire: () => ZR.run ? { r: ZR.run, e: ZR.etatLieu } : undefined,
  lire: d => {
    ZR.run = d.r;
    if (K.lieu && d.e && d.e.v === K.lieu.version) ZR.etatLieu = d.e;
  },
});

// ?seul sans js/hud.js ni js/appli.js : on demarre tout de suite (essais)
window.addEventListener('load', () => setTimeout(() => { if (ZR.Q.has('seul') && !ZR.run && !ZR.ui.demarrerSeul) commencer(); }, 60));
})();
