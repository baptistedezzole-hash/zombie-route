// SAC FACON TETRIS : la fouille d'un meuble ouvre sa petite grille a cote de celle du sac (partage en coop).
// Chaque objet a une forme (1x1, 1x2, 1x3, L, 2x2) ; on le glisse au doigt, double tap ou bouton = tourner.
// L'hote fait foi : r.grille (dans ZR.run, donc sauvegarde et synchro « run ») ; les meubles fouilles passent par la synchro « sac ».
// Les compteurs ZR.run.sac (planches, balles, bandages, pieces) restent la verite des autres modules : la grille se recale dessus.
(function () {
'use strict';
const ZR = window.ZR, K = ZR.M;
if (!K || ZR.Q.has('fidele') || ZR.Q.has('vitrine')) return;
const ST = K.ST;

// ---------------------------------------------------------------- les objets
const IMG = n => (K.IMG && K.IMG[n]) || '';
const TY = {
  planches: { c: [[0, 0], [1, 0], [2, 0]], max: 4, img: 'assets/sac/planches.png', res: 'planches', nom: 'Planches' },
  balles: { c: [[0, 0]], max: 12, img: 'assets/sac/balles.png', res: 'balles', nom: 'Balles' },
  pieces: { c: [[0, 0], [0, 1], [1, 1]], max: 4, img: 'assets/sac/pieces.png', res: 'pieces', nom: 'Pieces' },
  bandages: { c: [[0, 0], [0, 1]], max: 3, img: IMG('butin_0'), res: 'bandages', nom: 'Bandages' },
  vivres: { c: [[0, 0]], max: 2, img: IMG('butin_1'), nom: 'Conserve' },
  essence: { c: [[0, 0], [1, 0], [0, 1], [1, 1]], max: 99, img: 'assets/sac/jerrican.png', nom: 'Essence' },
};
const RES = ['planches', 'balles', 'bandages', 'pieces'];
const SAC_W = 7, SAC_H = 4;

// forme tournee r quarts de tour (sens horaire), recalee en haut a gauche
const FORMES = {};
function forme(t, r) {
  const k = t + r; if (FORMES[k]) return FORMES[k];
  let c = TY[t].c.map(p => p.slice());
  for (let i = 0; i < (r & 3); i++) { const h = Math.max(...c.map(p => p[1])) + 1; c = c.map(([x, y]) => [h - 1 - y, x]); }
  const w = Math.max(...c.map(p => p[0])) + 1, h = Math.max(...c.map(p => p[1])) + 1;
  return (FORMES[k] = { c, w, h });
}
// objet = [id, type, quantite, x, y, rotation]
const cases = (e, x, y, r) => forme(e[1], r === undefined ? e[5] : r).c.map(([a, b]) => [a + (x === undefined ? e[3] : x), b + (y === undefined ? e[4] : y)]);
function occupants(C, cs, sauf) {
  const l = [];
  for (const e of C.it) {
    if (e[0] === sauf) continue;
    const ec = cases(e);
    if (cs.some(([x, y]) => ec.some(([a, b]) => a === x && b === y))) l.push(e);
  }
  return l;
}
const dedans = (C, cs) => cs.every(([x, y]) => x >= 0 && y >= 0 && x < C.w && y < C.h);
function placeLibre(C, t, sauf) {
  for (let y = 0; y < C.h; y++) for (let x = 0; x < C.w; x++) for (let r = 0; r < 4; r++) {
    const f = forme(t, r), cs = f.c.map(([a, b]) => [a + x, b + y]);
    if (dedans(C, cs) && !occupants(C, cs, sauf).length) return [x, y, r];
  }
  return null;
}

// ---------------------------------------------------------------- etat
const run = () => ZR.run && ZR.run.actif !== undefined ? ZR.run : null;
function grille() {
  const r = run(); if (!r) return null;
  if (!r.grille || !Array.isArray(r.grille.it)) r.grille = { n: 1, it: [] };
  return r.grille;
}
const sacC = () => { const g = grille(); return g ? { w: SAC_W, h: SAC_H, it: g.it } : null; };
let MEUB = {};          // si -> { w, h, it } (hote : la verite ; invite : la derniere photo)
let MEUB_V = -1;        // version du lieu des meubles
const versionLieu = () => (K.lieu ? K.lieu.version : 0);
const cont = c => c === 's' ? sacC() : MEUB[c] || null;
const nouvelId = () => { const g = grille(); return g ? g.n++ : Math.floor(Math.random() * 1e6); };

// remplir un meuble a partir de son butin (S.zr)
function remplirMeuble(si, zr) {
  const M = { w: 4, h: 3, it: [] };
  const poser = (t, q) => {
    while (q > 0) {
      const n = Math.min(q, TY[t].max); q -= n;
      let p = placeLibre(M, t);
      if (!p) { M.w++; p = placeLibre(M, t); if (!p) return; }
      M.it.push([nouvelId(), t, n, p[0], p[1], p[2]]);
    }
  };
  if (zr) {
    // le plus gros d'abord : la grille reste lisible
    const ordre = Object.keys(zr).filter(k => TY[k] && zr[k] > 0).sort((a, b) => TY[b].c.length - TY[a].c.length);
    for (const k of ordre) poser(k, zr[k]);
  }
  MEUB[si] = M;
}

// ---------------------------------------------------------------- operations (hote : pour de vrai ; invite : en avance, en attendant la photo)
function bouger(op, j, vrai) {
  const A = cont(op.de), B = cont(op.vers); if (!A || !B) return false;
  const k = A.it.findIndex(e => e[0] === op.id); if (k < 0) return false;
  const e = A.it[k], T = TY[e[1]], r = run();
  if (e[1] === 'essence' && op.vers === 's') { // le jerrican se vide dans le reservoir tout de suite, ou qu'on le lache sur le sac
    if (r && r.essence >= r.essenceMax - 0.5) { if (vrai) ZR.effet('zrSacMot', { j, t: 'Réservoir plein' }); return false; }
    A.it.splice(k, 1);
    if (vrai && r) { r.essence = Math.min(r.essenceMax, r.essence + e[2]); ZR.effet('zrSacMot', { j, t: '+' + e[2] + ' L d\'essence' }); ZR.effet('zrGain', { j }); }
    return true;
  }
  const cs = cases(e, op.x, op.y, op.r);
  if (!dedans(B, cs)) return false;
  const gene = occupants(B, cs, e[0]);
  let q = e[2];
  if (gene.length) { // pose sur une pile du meme objet : on complete la pile
    if (gene.length !== 1 || gene[0][1] !== e[1] || gene[0][2] >= T.max) return false;
    const n = Math.min(q, T.max - gene[0][2]);
    gene[0][2] += n; e[2] -= n; q = n;
    if (e[2] <= 0) A.it.splice(k, 1);
  } else {
    A.it.splice(k, 1);
    e[3] = op.x; e[4] = op.y; e[5] = op.r & 3; B.it.push(e);
  }
  if (vrai && r && T.res && (op.de === 's') !== (op.vers === 's')) {
    r.sac[T.res] = Math.max(0, (r.sac[T.res] || 0) + (op.vers === 's' ? q : -q));
    if (op.vers === 's') ZR.effet('zrGain', { j });
  }
  return true;
}
// tout prendre : chaque objet du meuble va ou il rentre (piles d'abord)
function toutPrendre(op, j, vrai) {
  const M = MEUB[op.m], S = sacC(); if (!M || !S) return false;
  let plein = false;
  for (const e of M.it.slice()) {
    const T = TY[e[1]];
    if (e[1] !== 'essence') for (const p of S.it.slice()) if (p[1] === e[1] && p[2] < T.max && M.it.includes(e)) bouger({ de: op.m, vers: 's', id: e[0], x: p[3], y: p[4], r: p[5] }, j, vrai);
    if (!M.it.includes(e)) continue;
    const pl = e[1] === 'essence' ? [0, 0, 0] : placeLibre(S, e[1]);
    if (!pl) { plein = true; continue; }
    bouger({ de: op.m, vers: 's', id: e[0], x: pl[0], y: pl[1], r: pl[2] }, j, vrai);
  }
  if (plein && vrai) ZR.effet('zrSacMot', { j, t: 'Sac plein' });
  return true;
}
// manger une conserve (double tap)
function manger(op, j) {
  const S = sacC(); if (!S) return false;
  const e = S.it.find(e => e[0] === op.id && e[1] === 'vivres'); if (!e) return false;
  const s = K.joueurPar(j); if (!s || s.pv >= s.pvMax) { ZR.effet('zrSacMot', { j, t: 'Pas faim' }); return false; }
  K.soigner(j, 15); e[2]--; if (e[2] <= 0) S.it.splice(S.it.indexOf(e), 1);
  ZR.effet('zrGain', { j });
  return true;
}
const OPS = { b: bouger, t: toutPrendre, m: manger };
const ACK = [0, 0];
ZR.surDemande('sac', (d, j) => {
  if (!ZR.hote || !d || !OPS[d.o]) return;
  if (d.v !== undefined && d.v !== versionLieu() && d.o !== 'm') return;
  try { OPS[d.o](d, j, true); } catch (e) { console.error('[sac]', e); }
  if (d.s) ACK[j] = Math.max(ACK[j] || 0, d.s);
  recaler();
  rendre(true);
});
// l'invite : ses gestes s'affichent tout de suite, la photo de l'hote les confirme
let SEQ = 0, ATTENTE = [];
function envoyer(op) {
  op.v = versionLieu();
  if (!ZR.hote && op.o !== 'm') { op.s = ++SEQ; ATTENTE.push(op); try { OPS[op.o](JSON.parse(JSON.stringify(op)), ZR.moi, false); } catch (e) { } }
  ZR.demande('sac', op);
  rendre(true);
}

// ---------------------------------------------------------------- la grille suit les compteurs (bonus de depart, planches clouees, balles tirees, sauvegardes...)
function recaler() {
  const r = run(), S = sacC(); if (!ZR.hote || !r || !S) return;
  let plein = false;
  for (const t of RES) {
    const T = TY[t]; let veut = Math.max(0, Math.floor(r.sac[t] || 0));
    const piles = S.it.filter(e => e[1] === t);
    let a = piles.reduce((s, e) => s + e[2], 0);
    if (a > veut) { // consomme ailleurs : on retire des plus petites piles
      piles.sort((x, y) => x[2] - y[2]);
      for (const e of piles) { if (a <= veut) break; const n = Math.min(e[2], a - veut); e[2] -= n; a -= n; if (e[2] <= 0) S.it.splice(S.it.indexOf(e), 1); }
    } else if (a < veut) { // gagne ailleurs : on complete les piles, puis on range de nouveaux objets
      for (const e of piles) { if (a >= veut) break; const n = Math.min(T.max - e[2], veut - a); if (n > 0) { e[2] += n; a += n; } }
      while (a < veut) {
        const p = placeLibre(S, t);
        if (!p) { plein = true; r.sac[t] = a; break; }
        const n = Math.min(T.max, veut - a); S.it.push([nouvelId(), t, n, p[0], p[1], p[2]]); a += n;
      }
    }
  }
  if (plein) ZR.effet('zrSacMot', { j: -1, t: 'Sac plein' });
}

// ---------------------------------------------------------------- la fouille : plus de butin qui vole, le meuble garde ses objets
const butin0 = ZR.butin;
ZR.butin = (S, si) => run() ? [] : (butin0 ? butin0(S, si) : null);
const emit0 = ZR.emit;
ZR.emit = function (t, d, b) {
  if (t === 'fouilleFaite' && ZR.hote && run() && d && d.S) {
    const zr = d.S.zr; d.S.zr = null; // partie.js ne verse plus tout dans le sac : c'est le joueur qui range
    try { emit0(t, d, b); } finally { d.S.zr = zr; }
    if (MEUB_V !== versionLieu()) { MEUB = {}; MEUB_V = versionLieu(); }
    if (!MEUB[d.i]) { remplirMeuble(d.i, zr); if (zr) run().stats.fouilles++; }
    rendre(true);
    return;
  }
  return emit0(t, d, b);
};
ZR.on('lieu', () => { if (ZR.hote) { MEUB = {}; MEUB_V = versionLieu(); } fermer(); });

// ---------------------------------------------------------------- synchro hote -> invite (apres « run » : on rejoue les gestes pas encore confirmes)
ZR.synchro('sac', {
  ecrire: () => {
    if (!run()) return undefined;
    const m = {}; let vide = true;
    for (const k in MEUB) { m[k] = [MEUB[k].w, MEUB[k].h, MEUB[k].it]; vide = false; }
    return vide && !ACK[1] ? undefined : { v: MEUB_V, m, a: ACK[1] || 0 };
  },
  lire: d => {
    MEUB = {}; MEUB_V = d.v;
    for (const k in d.m) MEUB[k] = { w: d.m[k][0], h: d.m[k][1], it: d.m[k][2].map(e => e.slice()) };
    ATTENTE = ATTENTE.filter(op => op.s > (d.a || 0) && op.v === versionLieu());
    for (const op of ATTENTE) try { OPS[op.o](JSON.parse(JSON.stringify(op)), ZR.moi, false); } catch (e) { }
    rendre();
  },
});
ZR.surEffet('zrSacMot', d => { if (d.j === ZR.moi || d.j === -1) dire(d.t); });

// ---------------------------------------------------------------- l'ecran du sac
const body = document.body;
const el = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; };
const ICO_SAC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4.5a3 3 0 0 1 6 0V6h1.500A3.500 3.500 0 0 1 20 9.500V19a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V9.500A3.500 3.500 0 0 1 7.500 6H9zm1.800 1.500h2.400V4.500a1.200 1.200 0 0 0-2.400 0zM7.500 12v2h9v-2z"/></svg>';
const ICO_TOURNE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="o" d="M19 12a7 7 0 1 1-2.100-5M19 4v4.200h-4.200"/></svg>';
const pan = el(`<div id="zrsac" class="ui" hidden>
  <div class="zs-boite">
    <div class="zs-col zs-col-m"><div class="zs-tete"><span class="zs-nom">Meuble</span><button class="zs-tout" type="button">Tout prendre</button></div><div class="zs-grille" data-c="m"></div></div>
    <div class="zs-col zs-col-s"><div class="zs-tete"><span class="zs-nom">Sac <em>partagé</em></span><span class="zs-act"><button class="zs-tourne" type="button" aria-label="Tourner">${ICO_TOURNE}</button><button class="zs-ferme" type="button" aria-label="Fermer">✕</button></span></div><div class="zs-grille" data-c="s"></div></div>
  </div>
  <div class="zs-aide">Glisse les objets dans ton sac · double tap pour tourner</div>
  <div class="zs-mot"></div>
</div>`);
const bouton = el(`<button id="zrsac-btn" class="ui" type="button" aria-label="Sac" hidden>${ICO_SAC}</button>`);
body.appendChild(pan); body.appendChild(bouton);
const $ = s => pan.querySelector(s);
const G = { m: $('.zs-grille[data-c="m"]'), s: $('.zs-grille[data-c="s"]') };
const colM = $('.zs-col-m'), mot = $('.zs-mot'), aide = $('.zs-aide'), bTout = $('.zs-tout'), bTourne = $('.zs-tourne');
for (const ev of ['pointerdown', 'pointermove', 'pointerup', 'touchstart', 'touchmove']) pan.addEventListener(ev, e => e.stopPropagation());

const O = { ouvert: false, m: null, sel: null, pv: 0, gele: false, tMot: 0 };
let cs = 44;
function dire(t) {
  mot.textContent = t; mot.classList.remove('on'); void mot.offsetWidth; mot.classList.add('on');
  clearTimeout(O.tMot); O.tMot = setTimeout(() => mot.classList.remove('on'), 1800);
  if (!O.ouvert && ZR.ui && ZR.ui.annonce) ZR.ui.annonce(t);
}
function taille() {
  const w = innerWidth, h = innerHeight, cols = (O.m !== null ? 4 + 1 : 0) + SAC_W;
  cs = Math.floor(Math.max(26, Math.min(54, (w - 110) / cols, (h - 156) / SAC_H)));
  pan.style.setProperty('--cs', cs + 'px');
}
function ouvrir(m) {
  O.m = m === undefined ? null : m; O.sel = null;
  O.ouvert = true; pan.hidden = false; body.classList.add('zr-sac-ouvert');
  O.pv = ST.pv;
  if (!ZR.gele) { ZR.gele = true; O.gele = true; }
  K.INPUT.jx = K.INPUT.jy = 0; K.INPUT.act = false; K.INPUT.tenu = false;
  taille(); rendre(true);
}
function fermer() {
  if (!O.ouvert) return;
  annulerGlisse();
  O.ouvert = false; pan.hidden = true; body.classList.remove('zr-sac-ouvert');
  if (O.gele) { O.gele = false; ZR.gele = false; }
  O.m = null;
}
ZR.sac = { ouvrir, fermer, get ouvert() { return O.ouvert; }, get meuble() { return O.m; }, TY, forme, meubles: () => MEUB, envoyer, recaler, _glisse: () => G0 && { id: G0.id, bouge: G0.bouge, vise: G0.vise, px: G0.px, py: G0.py, gx: G0.gx, gy: G0.gy } };

// dessin : une case de fond par case de grille, puis chaque objet (teinte sur ses cases, image sur son cadre)
let CLE = '';
function dessinerGrille(g, C, c) {
  let h = '';
  for (let y = 0; y < C.h; y++) for (let x = 0; x < C.w; x++) h += `<i class="zs-case" style="left:${x * cs}px;top:${y * cs}px"></i>`;
  for (const e of C.it) {
    const T = TY[e[1]], f = forme(e[1], e[5]), b = forme(e[1], 0), cl = 'zs-o' + (O.sel && O.sel.id === e[0] ? ' sel' : '') + (G0 && G0.id === e[0] ? ' parti' : '');
    for (const [a, bb] of f.c) h += `<i class="zs-teinte t-${e[1]}${G0 && G0.id === e[0] ? ' parti' : ''}" style="left:${(e[3] + a) * cs}px;top:${(e[4] + bb) * cs}px"></i>`;
    const bw = b.w * cs, bh = b.h * cs, rot = e[5] & 3;
    h += `<div class="${cl}" data-id="${e[0]}" style="left:${e[3] * cs}px;top:${e[4] * cs}px;width:${f.w * cs}px;height:${f.h * cs}px">` +
      `<img src="${T.img}" alt="" draggable="false" style="width:${bw - 8}px;height:${bh - 8}px;transform:translate(-50%,-50%) rotate(${rot * 90}deg)">` +
      (T.max > 1 ? `<b>${e[1] === 'essence' ? e[2] + ' L' : '×' + e[2]}</b>` : '') + '</div>';
  }
  g.style.width = C.w * cs + 'px'; g.style.height = C.h * cs + 'px';
  g.innerHTML = h;
}
function rendre(force) {
  if (!O.ouvert) return;
  const S = sacC();
  if (!S) { fermer(); return; }
  const M = O.m !== null ? MEUB[O.m] : null;
  const cle = cs + '|' + JSON.stringify(S.it) + '|' + (O.m === null ? '-' : M ? JSON.stringify(M) : '?') + '|' + (O.sel && O.sel.id) + '|' + (G0 && G0.id);
  if (!force && cle === CLE) return; CLE = cle;
  colM.hidden = O.m === null;
  if (O.m !== null) {
    if (M) { dessinerGrille(G.m, M, O.m); bTout.hidden = !M.it.length; colM.classList.toggle('vide', !M.it.length); }
    else { G.m.style.width = 4 * cs + 'px'; G.m.style.height = 3 * cs + 'px'; G.m.innerHTML = '<span class="zs-attente">…</span>'; bTout.hidden = true; }
  }
  dessinerGrille(G.s, S, 's');
  bTourne.disabled = !O.sel;
  if (G0 && G0.ghost) { apercu = []; montrerApercu(G0.vise); } // la grille vient d'etre redessinee : on remet l'apercu
}

// ---------------------------------------------------------------- le doigt : glisser, poser, double tap = tourner
let G0 = null; // glisse en cours { id, de, e, r, gx, gy, ghost, px, py, bouge, pid }
let dernierTap = { id: -1, t: 0 };
function trouver(id) {
  for (const c of ['s', O.m]) { if (c === null) continue; const C = cont(c); const e = C && C.it.find(e => e[0] === id); if (e) return { c, e }; }
  return null;
}
function fantome(e, r) {
  const T = TY[e[1]], f = forme(e[1], r), b = forme(e[1], 0);
  const d = el(`<div class="zs-fantome" style="width:${f.w * cs}px;height:${f.h * cs}px"><img src="${T.img}" alt="" style="width:${b.w * cs - 8}px;height:${b.h * cs - 8}px;transform:translate(-50%,-50%) rotate(${(r & 3) * 90}deg)"></div>`);
  pan.appendChild(d); return d;
}
function sousDoigt(px, py) { // grille et case d'origine visees par le fantome
  const f = forme(G0.e[1], G0.r);
  for (const c of ['s', 'm']) {
    if (c === 'm' && O.m === null) continue;
    const R0 = G[c].getBoundingClientRect();
    const ox = px - G0.gx, oy = py - G0.gy; // coin haut-gauche du fantome
    const x = Math.round((ox - R0.left) / cs), y = Math.round((oy - R0.top) / cs);
    const cx = (px - R0.left) / cs, cy = (py - R0.top) / cs;
    if (cx >= -0.6 && cy >= -0.6 && cx <= R0.width / cs + 0.6 && cy <= R0.height / cs + 0.6) return { c: c === 'm' ? O.m : 's', g: c, x, y, f };
  }
  return null;
}
let apercu = [];
function montrerApercu(v) {
  apercu.forEach(n => n.remove()); apercu = [];
  if (!v) return;
  const C = cont(v.c); if (!C) return;
  const cs2 = v.f.c.map(([a, b]) => [a + v.x, b + v.y]);
  const gene = occupants(C, cs2, G0.id);
  const ok = (G0.e[1] === 'essence' && v.c === 's') || dedans(C, cs2) && (!gene.length || (gene.length === 1 && gene[0][1] === G0.e[1] && gene[0][2] < TY[G0.e[1]].max));
  for (const [x, y] of cs2) {
    if (x < 0 || y < 0 || x >= C.w || y >= C.h) continue;
    const n = el(`<i class="zs-apercu ${ok ? 'ok' : 'non'}" style="left:${x * cs}px;top:${y * cs}px"></i>`); G[v.g].appendChild(n); apercu.push(n);
  }
  v.ok = ok;
}
function placerFantome() {
  if (!G0 || !G0.ghost) return;
  G0.ghost.style.left = (G0.px - G0.gx) + 'px'; G0.ghost.style.top = (G0.py - G0.gy) + 'px';
  G0.vise = sousDoigt(G0.px, G0.py); montrerApercu(G0.vise);
}
function tourner(id) {
  const t = trouver(id); if (!t) return;
  const e = t.e, C = cont(t.c), r = (e[5] + 1) & 3, f = forme(e[1], r);
  if (TY[e[1]].c.length === 1) return;
  // on garde le meme coin, sinon la place libre la plus proche
  let best = null, bd = 1e9;
  for (let y = 0; y <= C.h - f.h; y++) for (let x = 0; x <= C.w - f.w; x++) {
    const cs2 = f.c.map(([a, b]) => [a + x, b + y]);
    if (occupants(C, cs2, e[0]).length) continue;
    const d = Math.hypot(x - e[3], y - e[4]); if (d < bd) { bd = d; best = [x, y]; }
  }
  if (!best) { dire('Pas la place de le tourner'); return; }
  envoyer({ o: 'b', de: t.c, vers: t.c, id: e[0], x: best[0], y: best[1], r });
}
function annulerGlisse() {
  if (!G0) return;
  if (G0.ghost) G0.ghost.remove();
  montrerApercu(null); G0 = null; rendre(true);
}
pan.addEventListener('pointerdown', e => {
  if (e.target.closest('button')) return;
  const o = e.target.closest('.zs-o');
  if (!o) { if (e.target === pan) fermer(); return; } // tap a cote : on ferme
  if (G0) return;
  e.preventDefault();
  const id = +o.dataset.id, t = trouver(id); if (!t) return;
  const R0 = o.getBoundingClientRect();
  G0 = { id, de: t.c, e: t.e.slice(), r: t.e[5], gx: e.clientX - R0.left, gy: e.clientY - R0.top, px: e.clientX, py: e.clientY, x0: e.clientX, y0: e.clientY, bouge: false, pid: e.pointerId };
  try { pan.setPointerCapture(e.pointerId); } catch (_) { }
});
pan.addEventListener('pointermove', e => {
  if (!G0 || e.pointerId !== G0.pid) return;
  G0.px = e.clientX; G0.py = e.clientY;
  if (!G0.bouge && Math.hypot(G0.px - G0.x0, G0.py - G0.y0) > 7) { G0.bouge = true; G0.ghost = fantome(G0.e, G0.r); O.sel = { id: G0.id }; rendre(true); }
  placerFantome();
});
function lacher(e) {
  if (!G0 || e.pointerId !== G0.pid) return;
  const g = G0;
  if (!g.bouge) { // un tap
    G0 = null;
    const now = performance.now();
    if (dernierTap.id === g.id && now - dernierTap.t < 380) {
      dernierTap = { id: -1, t: 0 };
      if (g.e[1] === 'vivres' && g.de === 's') envoyer({ o: 'm', id: g.id }); else tourner(g.id);
    } else {
      dernierTap = { id: g.id, t: now };
      O.sel = O.sel && O.sel.id === g.id ? null : { id: g.id };
      if (g.de !== 's' && O.m !== null) { // un tap sur un objet du meuble : il file dans le sac s'il rentre
        const S = sacC(), T = TY[g.e[1]];
        const pile = g.e[1] !== 'essence' && S.it.find(p => p[1] === g.e[1] && p[2] < T.max);
        const pl = g.e[1] === 'essence' ? [0, 0, 0] : pile ? null : placeLibre(S, g.e[1]);
        if (pile) envoyer({ o: 'b', de: g.de, vers: 's', id: g.id, x: pile[3], y: pile[4], r: pile[5] });
        else if (pl) envoyer({ o: 'b', de: g.de, vers: 's', id: g.id, x: pl[0], y: pl[1], r: pl[2] });
        else dire('Sac plein');
        O.sel = null;
      }
      rendre(true);
    }
    return;
  }
  const v = g.vise;
  g.ghost.remove(); montrerApercu(null); G0 = null;
  if (v && v.ok && !(v.c === g.de && v.x === g.e[3] && v.y === g.e[4] && (g.r & 3) === g.e[5])) envoyer({ o: 'b', de: g.de, vers: v.c, id: g.id, x: v.x, y: v.y, r: g.r & 3 });
  else rendre(true);
}
pan.addEventListener('pointerup', lacher);
pan.addEventListener('pointercancel', e => { if (G0 && e.pointerId === G0.pid) annulerGlisse(); });
// bouton tourner : pendant une glisse (deuxieme doigt) il tourne l'objet tenu, sinon l'objet choisi
bTourne.addEventListener('pointerdown', e => {
  e.preventDefault(); e.stopPropagation();
  if (G0 && G0.bouge) {
    if (TY[G0.e[1]].c.length === 1) return;
    const f0 = forme(G0.e[1], G0.r); G0.r = (G0.r + 1) & 3; const f1 = forme(G0.e[1], G0.r);
    G0.gx = G0.gx * f1.w / f0.w; G0.gy = G0.gy * f1.h / f0.h; // le doigt reste a peu pres au meme endroit de l'objet
    G0.ghost.remove(); G0.ghost = fantome(G0.e, G0.r); placerFantome();
  } else if (O.sel) tourner(O.sel.id);
});
bTout.addEventListener('click', () => { if (O.m !== null) envoyer({ o: 't', m: O.m }); });
$('.zs-ferme').addEventListener('click', fermer);
bouton.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); });
bouton.addEventListener('click', () => { if (O.ouvert) fermer(); else ouvrir(null); });
addEventListener('resize', () => { if (O.ouvert) { taille(); rendre(true); } });

// ---------------------------------------------------------------- dans le monde : ouvrir apres le geste de fouille, rouvrir un meuble pas vide
const dist = S => { const dx = ST.pos.x - S.pos.x, dz = ST.pos.z - S.pos.z, c = Math.cos(-S.rot), s = Math.sin(-S.rot); return { x: Math.abs(dx * c + dz * s), z: Math.abs(-dx * s + dz * c) }; };
function meubleProche() {
  let best = null, bd = 1e9;
  K.SHELVES.forEach((S, i) => {
    if (!S.done || !MEUB[i] || !MEUB[i].it.length) return;
    const d = dist(S); if (d.z < 1.35 && d.x < 2.1 && d.z < bd) { bd = d.z; best = i; }
  });
  return best;
}
K.ajouterAction(() => {
  if (!run() || O.ouvert || ST.cache || ST.aTerre || MEUB_V !== versionLieu()) return null;
  if (ZR.menaceProche && ZR.menaceProche()) return null;
  const i = meubleProche(); if (i === null) return null;
  return { prio: 2, texte: 'Fouiller', faire: () => ouvrir(i) };
});
let actionVue = null;
ZR.on('maj', () => {
  const r = run();
  if (!bouton.hidden !== !!(r && r.actif && !body.classList.contains('zr-menu'))) bouton.hidden = !(r && r.actif && !body.classList.contains('zr-menu'));
  if (!r) { if (O.ouvert) fermer(); return; }
  if (ZR.hote) recaler();
  const A = ST.action;
  if (A && A.type === 'fouiller' && A.spawned && A.t > 0.75 && actionVue !== A) {
    actionVue = A; ouvrir(K.SHELVES.indexOf(A.S));
  }
  if (!O.ouvert) return;
  // on ferme tout seul si ca chauffe
  if (ST.aTerre || ST.pv < O.pv - 0.5 || (ZR.menaceProche && ZR.menaceProche())) { fermer(); dire('Attention !'); return; }
  if (O.m !== null && K.SHELVES[O.m]) { const d = dist(K.SHELVES[O.m]); if (d.z > 2.4 || d.x > 3) { fermer(); return; } }
  O.pv = Math.max(O.pv, ST.pv);
  rendre();
});
})();
