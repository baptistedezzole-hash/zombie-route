// ZOMBIES EN BLOCS : les Cendreux faits comme nos personnages (volumes arrondis tailles dans des dessins face / profil / dos).
// Pieces : assets/zombies_pack.js (zombies-dessins/decouper_zombies.py), kits zz_<kit>_<piece>.
// Chaque Cendreux tire sa tete, son haut et ses jambes dans des kits differents, sa corpulence, sa peau abimee,
// et marche selon son type (errant qui traine la patte, galopeur penche, bloc lourd, souffleur voute, trainard qui rampe).
// Le dessin plat du prototype reste en dessous comme filet : il ne s'affiche que si les pieces manquent.
(function () {
'use strict';
const ZR = window.ZR, M = ZR && ZR.M; if (!M || !M.pixOf) return;
if (ZR.Q && ZR.Q.has && ZR.Q.has('zombies2d')) return; // ?zombies2d : les anciens dessins plats
const T = M.T, HAS = M.HAS, clamp = M.clamp, lerp = M.lerp, ease = M.ease;
const KITS = (window.ZR_ZKITS || []).slice();
const pz = (k, n) => 'zz_' + k + '_' + n;
const TAU = Math.PI * 2;

// ---------------------------------------------------------------- les pieces : volume arrondi (meme technique que makePerso)
// R : squelette du joueur (memes proportions, les Cendreux sont des gens)
const R = { hanche: 0.97, cuisse: 0.44, tibia: 0.42, cheville: 0.1, epaule: 1.365, epauleX: 0.226, bras: 0.275, avb: 0.27 };
const PIECES = {
  tete: { f: 'tete_f', s: 'tete_p', r: 'tete_d', H: 0.37, W: 0.31, D: 0.36, vue: true, sq: 2.2 },
  torse: { f: 'torse_f', s: 'torse_p', r: 'torse_d', H: 0.62, W: 0.47, D: 0.29 },
  bras: { f: 'bras_f', s: 'bras_p', H: R.bras + 0.025, W: 0.14, D: 0.15, sq: 2.15 },
  avb: { f: 'avb_f', s: 'avb_p', H: R.avb + 0.02, W: 0.112, D: 0.122, sq: 2.15 },
  main: { f: 'main_f', s: 'main_p', H: 0.14, W: 0.1, D: 0.075, sq: 2.1 },
  cuisse: { f: 'cuisse_f', s: 'cuisse_p', H: R.cuisse + 0.04, W: 0.19, D: 0.21 },
  tibia: { f: 'tibia_f', s: 'tibia_p', H: R.tibia + 0.03, W: 0.155, D: 0.165 },
  pied: { f: 'pied_f', s: 'pied_p', H: 0.13, W: 0.13, D: 0.27, sq: 2.4 },
};
const GROUPES = { tete: ['tete'], torse: ['torse'], bras: ['bras', 'avb', 'main'], jambes: ['cuisse', 'tibia', 'pied'] }; // chaque groupe peut venir d'un kit different
const aLeGroupe = (k, g) => GROUPES[g].every(p => { const P = PIECES[p]; return HAS(pz(k, P.f)) && HAS(pz(k, P.s)) && (!P.r || HAS(pz(k, P.r))); });
const kitsPour = g => KITS.filter(k => aLeGroupe(k, g));
const PRET = KITS.length && kitsPour('tete').length && kitsPour('torse').length && kitsPour('bras').length && kitsPour('jambes').length;
if (!PRET) return; // pas de pieces : les dessins plats restent

const RIM = { value: 0.26 };
function rondMat(tF, tS, tR, bF, bS, bR, dm, vm) {
  const m = new T.MeshLambertMaterial({ emissive: 0xffffff, emissiveIntensity: M.SPR_EMI, side: T.DoubleSide });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { tF: { value: tF }, tS: { value: tS }, tR: { value: tR }, bF: { value: bF }, bS: { value: bS }, bR: { value: bR }, dm: { value: dm }, vm: { value: vm || 0 }, rimK: RIM });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP; varying vec3 vON; varying vec3 vOV;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = transformed; vON = objectNormal; vOV = transpose(mat3(modelMatrix)) * (cameraPosition - (modelMatrix * vec4(transformed, 1.0)).xyz);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vOP; varying vec3 vON; varying vec3 vOV; uniform float vm; uniform sampler2D tF; uniform sampler2D tS; uniform sampler2D tR; uniform vec4 bF; uniform vec4 bS; uniform vec4 bR; uniform vec3 dm; uniform float rimK;
vec4 pj(sampler2D t, vec4 b, float u, float y) { return texture2D(t, vec2(b.x + clamp(u, 0.0, 1.0) * b.y, b.z + clamp(y, 0.0, 1.0) * b.w)); }`)
      .replace('#include <map_fragment>', `vec3 nn = normalize(vON); float yb = vOP.y / dm.y;
  vec3 w = pow(abs(nn), vec3(3.0)); float wz = w.z + 0.5 * w.y; float sz = nn.z;
  if (vm > 0.5) { vec3 d = normalize(vOV); w = pow(abs(d), vec3(8.0)) * (pow(abs(nn), vec3(2.0)) + 0.02); wz = w.z + 0.3 * pow(abs(nn.y), 2.0) * pow(abs(d.z), 8.0); sz = d.z; }
  float ik = vm > 0.5 ? 0.9 : 1.0;
  vec4 cz = sz >= 0.0 ? pj(tF, bF, vOP.x / dm.x * ik + 0.5, yb) : pj(tR, bR, 0.5 - vOP.x / dm.x * ik, yb);
  vec4 cs = pj(tS, bS, vOP.z / dm.z * ik + 0.5, yb);
  vec4 texC = (cz * wz + cs * w.x) / (wz + w.x + 1e-5);
  diffuseColor *= texC;`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= texC.rgb; { float fr = 1.0 - abs(dot(normalize(vON), normalize(vOV))); totalEmissiveRadiance += vec3(0.55, 0.68, 0.85) * pow(fr, 4.0) * rimK * texC.a; }');
  };
  m.customProgramCacheKey = () => 'zomb-rond';
  return m;
}
// geometrie + textures d'une piece d'un kit : construites une seule fois, partagees par tous les Cendreux
const CACHE = {};
function piece(k, p, cb) {
  const key = k + '/' + p; let C = CACHE[key];
  if (C) { if (C.ok) cb(C); else C.q.push(cb); return; }
  C = CACHE[key] = { ok: false, q: [cb] };
  const P = PIECES[p], nf = pz(k, P.f), ns = pz(k, P.s), nr = P.r ? pz(k, P.r) : nf;
  const names = [...new Set([nf, ns, nr])], Ps = {}; let left = names.length;
  names.forEach(n => M.pixOf(n, X => { Ps[n] = X; if (--left === 0) construire(C, P, nf, ns, nr, Ps[nf], Ps[ns], Ps[nr]); }));
}
function construire(C, o, nf, ns, nr, Pf, Ps, Pr) {
  const Bf = M.bboxOf(Pf, 0, 1), Bs = M.bboxOf(Ps, 0, 1), Br = M.bboxOf(Pr, 0, 1);
  const H = o.H, W = o.W, D = o.D;
  const N = o.rows || 26, MS = o.seg || 22, p = 2 / (o.sq || 2.6), rows = [];
  for (let i = 0; i <= N; i++) {
    const v = i / N, f = M.rowSpan(Pf, Bf, v), s = M.rowSpan(Ps, Bs, v);
    if (!f || !s) continue;
    rows.push({ y: v * H, cx: ((f[0] + f[1]) / 2 - 0.5) * W, rx: (f[1] - f[0]) / 2 * W, cz: ((s[0] + s[1]) / 2 - 0.5) * D, rz: (s[1] - s[0]) / 2 * D });
  }
  if (rows.length < 2) { C.ok = true; C.vide = true; C.q.forEach(f => f(C)); C.q = null; return; }
  ['cx', 'rx', 'cz', 'rz'].forEach(k => M.med3(rows, k));
  const pos = [], idx = [], ring = (r, sc) => { const b = pos.length / 3; for (let j = 0; j < MS; j++) { const a = j / MS * TAU, s = Math.sin(a), c = Math.cos(a); pos.push(r.cx + r.rx * sc * Math.sign(s) * Math.pow(Math.abs(s), p), r.y, r.cz + r.rz * sc * Math.sign(c) * Math.pow(Math.abs(c), p)); } return b; };
  const R0 = rows[0], RN = rows[rows.length - 1], ins = Math.min(0.02, H * 0.04);
  const bases = rows.map(r => ring(r, 1));
  const bot = ring(Object.assign({}, R0), 0.6), top = ring(Object.assign({}, RN, { y: RN.y + ins * 0.5 }), 0.55);
  const strip = (b0, b1) => { for (let j = 0; j < MS; j++) { const j1 = (j + 1) % MS; idx.push(b0 + j, b0 + j1, b1 + j1, b0 + j, b1 + j1, b1 + j); } };
  for (let i = 0; i < bases.length - 1; i++) strip(bases[i], bases[i + 1]);
  strip(bases[bases.length - 1], top);
  const cB = pos.length / 3; pos.push(R0.cx, R0.y, R0.cz); const cT = cB + 1; pos.push(RN.cx, RN.y + ins, RN.cz);
  for (let j = 0; j < MS; j++) { const j1 = (j + 1) % MS; idx.push(top + j, top + j1, cT, bot + j1, bot + j, cB); }
  strip(bot, bases[0]);
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals(); geo.computeBoundingSphere();
  const bx = (P, B) => new T.Vector4(B.x0 / P.w, (B.x1 - B.x0) / P.w, 1 - B.y1 / P.h, (B.y1 - B.y0) / P.h);
  Object.assign(C, { geo, tF: M.filledTex(nf, Pf), tS: M.filledTex(ns, Ps), tR: M.filledTex(nr, Pr), bF: bx(Pf, Bf), bS: bx(Ps, Bs), bR: bx(Pr, Br), dm: new T.Vector3(W, H, D), vm: o.vue ? 1 : 0, ok: true });
  const q = C.q; C.q = null; q.forEach(f => { try { f(C); } catch (e) { console.error(e); } });
}
// tout se prepare au chargement : pas de Cendreux qui apparait en morceaux
for (const k of KITS) for (const g in GROUPES) if (aLeGroupe(k, g)) for (const p of GROUPES[g]) piece(k, p, () => {});

// ---------------------------------------------------------------- la variete
const hsh = (n, s) => { const x = Math.sin(n * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };
const pick = (l, r) => l[Math.floor(r * l.length) % l.length];
// kit prefere par type (a bureau, b coureur en sweat, c gros en debardeur, d femme au gilet, e souffleur aux champignons)
const PREF = { errant: ['a', 'd'], galopeur: ['b'], bloc: ['c'], souffleur: ['e'], trainard: ['a', 'd'] };
function kitDe(Z, g, r) {
  const ok = kitsPour(g), pref = (PREF[Z.type] || PREF.errant).filter(k => ok.includes(k));
  if (pref.length && r < 0.75) return pick(pref, r / 0.75); // le plus souvent celui du type, parfois un autre
  return pick(ok, r);
}
// peaux abimees : cendre grise, verdatre, bleue de froid, jaune malade (multipliees sur le dessin)
const PEAUX = [[0.92, 0.9, 0.86], [0.8, 0.88, 0.76], [0.8, 0.84, 0.94], [0.95, 0.9, 0.72], [0.86, 0.8, 0.8], [0.74, 0.76, 0.72]];
// corpulence : cw = largeur, ch = taille, + reglages de demarche
const CORPS = {
  errant: { cw: 1, ch: 1.13, foulee: 0.62 },
  galopeur: { cw: 0.9, ch: 1.17, foulee: 1.05 },
  trainard: { cw: 1, ch: 1.1, foulee: 0.42 },
  souffleur: { cw: 1.16, ch: 1.12, foulee: 0.5 },
  bloc: { cw: 1.45, ch: 1.4, foulee: 0.62 },
};
const TEINTE_TYPE = { galopeur: [1, 0.86, 0.8], souffleur: [0.86, 1, 0.74], bloc: [0.9, 0.84, 0.86], trainard: [0.74, 0.78, 0.72] };

// ---------------------------------------------------------------- petits volumes partages (yeux, pustules, croute)
const GEO_OEIL = new T.SphereGeometry(1, 8, 6), GEO_BOSSE = new T.IcosahedronGeometry(1, 1);
const MAT_OEIL = { chasse: new T.MeshBasicMaterial({ color: 0xff3a1c, fog: false }), cherche: new T.MeshBasicMaterial({ color: 0xffb428, fog: false }) };
const MAT_PUSTULE = new T.MeshLambertMaterial({ color: 0x8fd040, emissive: 0x7fd030, emissiveIntensity: 0.75 });
const MAT_CROUTE = new T.MeshLambertMaterial({ color: 0x4a4440, emissive: 0x2a2624, emissiveIntensity: 0.3, flatShading: true });

// ---------------------------------------------------------------- construction d'un Cendreux
const LISTE = [];
const J = (parent, x, y, z) => { const g = new T.Group(); g.position.set(x || 0, y || 0, z || 0); parent.add(g); return g; };
function batir(Z) {
  const n = Z.id === undefined ? Math.random() * 1000 : Z.id + 1;
  const type = CORPS[Z.type] ? Z.type : 'errant', C = CORPS[type];
  const rv = 0.92 + hsh(n, 7) * 0.2; // chacun sa carrure
  const cw = C.cw * (0.92 + hsh(n, 8) * 0.18), ch = C.ch * (0.95 + hsh(n, 9) * 0.08);
  const kt = kitDe(Z, 'tete', hsh(n, 1)), kh = kitDe(Z, 'torse', hsh(n, 2)), kb = aLeGroupe(kh, 'bras') ? kh : kitDe(Z, 'bras', hsh(n, 15)), kj = hsh(n, 3) < 0.6 && aLeGroupe(kh, 'jambes') ? kh : kitDe(Z, 'jambes', hsh(n, 4));
  const peau = new T.Color().setRGB(...pick(PEAUX, hsh(n, 5)));
  if (TEINTE_TYPE[type]) peau.multiply(new T.Color().setRGB(...TEINTE_TYPE[type]));
  const D = { Z, type, C, cw, ch, mats: [], meshes: [], ph: hsh(n, 6) * TAU, spd: 0, ch_: 0, lx: null, lz: null, mortT: -1,
    tilt: (hsh(n, 10) - 0.5) * 0.7, limp: !!Z.limp || hsh(n, 11) < 0.3, bras: hsh(n, 12), etat: '', hit: 0, hx: 0, hz: 0,
    sansJambes: type === 'trainard' && hsh(n, 13) < 0.5, peau, t: hsh(n, 14) * 10 };
  const root = D.root = new T.Group(); M.scene.add(root);
  root.scale.setScalar(ch * rv * 0.98);
  D.ombre = M.blob(0.9 * cw, 0.62 * cw, undefined, root);
  const body = D.body = J(root);
  const hips = D.hips = J(body, 0, R.hanche, 0);
  const spine = D.spine = J(hips, 0, 0.02, 0);
  const add = (parent, k, p, o) => { // piece arrondie posee dans son articulation
    o = o || {};
    const g = J(parent, o.x, o.y, o.z);
    piece(k, p, PC => {
      if (PC.vide || D.retire) return;
      const m = rondMat(PC.tF, PC.tS, PC.tR, PC.bF, PC.bS, PC.bR, PC.dm, PC.vm);
      m.userData.emi = o.emi === undefined ? 1 : o.emi;
      const me = new T.Mesh(PC.geo, m); me.scale.set((o.sd < 0 ? -1 : 1) * (o.sw || 1), 1, o.sz || 1);
      g.add(me); D.mats.push(m); D.meshes.push(me); D.etat = ''; // couleur a reposer
    });
    return g;
  };
  // torse : plus large pour les gros, et un peu de ventre
  D.torso = add(spine, kh, 'torse', { y: -0.12, sw: cw, sz: 0.85 + cw * 0.15 });
  const neck = D.neck = J(spine, 0, 0.47, 0.0);
  D.head = add(neck, kt, 'tete', { y: -0.07, z: 0.01, sw: 0.96 + (cw - 1) * 0.25, sz: 0.96 + (cw - 1) * 0.2 });
  const lw = 0.85 + cw * 0.15; // membres : moins elargis que le torse
  D.legs = [1, -1].map(sd => {
    const hip = J(hips, 0.1 * sd * cw, -0.02, 0);
    add(hip, kj, 'cuisse', { y: -R.cuisse - 0.02, sd, sw: lw * (cw > 1.3 ? 1.12 : 1), sz: lw });
    const knee = J(hip, 0, -R.cuisse, 0);
    const bas = J(knee);
    add(bas, kj, 'tibia', { y: -R.tibia - 0.01, sd, sw: lw, sz: lw });
    const ank = J(bas, 0, -R.tibia, 0);
    add(ank, kj, 'pied', { y: -R.cheville + 0.005, z: 0.04, sd });
    if (D.sansJambes) bas.visible = false; // il a perdu ses jambes : il se traine sur les bras
    return { hip, knee, ank, sd };
  });
  D.arms = [1, -1].map(sd => {
    const sh = J(spine, R.epauleX * sd * (0.9 + cw * 0.1), R.epaule - R.hanche - 0.02, -0.01);
    add(sh, kb, 'bras', { y: -R.bras - 0.015, sd, sw: lw, sz: lw });
    const el = J(sh, 0, -R.bras, 0);
    add(el, kb, 'avb', { y: -R.avb - 0.01, sd, sw: lw, sz: lw });
    const wr = J(el, 0, -R.avb, 0);
    add(wr, kb, 'main', { y: -0.13, sd });
    return { sh, el, wr, sd };
  });
  // yeux : deux braises (seulement quand il cherche ou chasse)
  D.yeux = [-1, 1].map(s => { const o = new T.Mesh(GEO_OEIL, MAT_OEIL.chasse); o.scale.setScalar(type === 'bloc' ? 0.026 : 0.02); o.position.set(0.055 * s, 0.215, 0.165); o.visible = false; D.head.add(o); return o; });
  // souffleur : pustules qui luisent et respirent ; bloc : croute de cendre sur les epaules
  D.boules = [];
  if (type === 'souffleur') for (const [x, y, z, r] of [[0.1, 0.12, 0.15, 0.07], [-0.02, 0.04, 0.16, 0.05], [0.16, 0.02, 0.12, 0.04], [-0.14, 0.36, -0.14, 0.065], [-0.17, 0.28, -0.12, 0.04], [0.15, 0.42, -0.13, 0.035], [-0.08, -0.05, 0.13, 0.035], [0.05, 0.5, 0.12, 0.03]]) {
    const b = new T.Mesh(GEO_BOSSE, MAT_PUSTULE); b.position.set(x * cw, y, z); b.scale.set(r * 0.9, r, r * 0.7); b.rotation.set(x * 11, y * 7, x * 5); b.userData.s = b.scale.clone(); D.torso.add(b); D.boules.push(b);
  }
  if (type === 'bloc') for (const [x, y, z, r] of [[-0.19, 0.55, -0.02, 0.1], [-0.11, 0.6, -0.06, 0.07], [0.2, 0.56, -0.02, 0.11], [0.12, 0.61, -0.07, 0.065], [0.0, 0.58, -0.12, 0.08], [-0.23, 0.46, -0.06, 0.06]]) {
    const b = new T.Mesh(GEO_BOSSE, MAT_CROUTE); b.position.set(x * cw, y, z); b.scale.set(r, r * 0.75, r * 0.7); b.rotation.set(x * 7, y * 5, r * 40); D.torso.add(b); D.boules.push(b);
  }
  Z.blocs = D; LISTE.push(D);
  return D;
}
function retirer(D) {
  D.retire = true; M.scene.remove(D.root);
  for (const m of D.mats) m.dispose(); // les geometries et textures sont partagees : on les garde
  const i = LISTE.indexOf(D); if (i >= 0) LISTE.splice(i, 1);
  if (D.Z.blocs === D) D.Z.blocs = null;
}

// ---------------------------------------------------------------- couleur : peau, alerte, eclair quand il prend un coup
const _c = new T.Color(), ALERTE = new T.Color(0xffb0a0);
function couleur(D) {
  const Z = D.Z, L = Z.look || {}, chasse = Z.state === 'chasse' || Z.state === 'assaut' || Z.state === 'agrippe';
  const flash = (L.flash || 0) > 0 || D.hit > 0.16, cle = (flash ? 'f' : chasse ? 'c' : 'n') + D.mats.length;
  if (cle === D.etat) return; D.etat = cle;
  for (const m of D.mats) {
    m.color.copy(D.peau);
    if (flash) { m.emissive.setRGB(1, 1, 1); m.emissiveIntensity = 1.05; continue; }
    _c.copy(D.peau); if (chasse) _c.multiply(ALERTE);
    m.emissive.copy(_c); m.emissiveIntensity = M.SPR_EMI * (m.userData.emi || 1) * (D.type === 'trainard' ? (chasse ? 0.75 : 0.45) : 1);
  }
}

// ---------------------------------------------------------------- la demarche
const sm = (a, b, k) => a + (b - a) * k;
function poser(D, dt, time) {
  const Z = D.Z, p = Z.rig.root.position, L = Z.look || {}, A = M.ST.action;
  const { root, body, hips, spine, neck, legs, arms, type } = D;
  // vitesse reelle : les pas suivent la distance parcourue (jamais de glisse)
  const dist = D.lx === null ? 0 : Math.hypot(p.x - D.lx, p.z - D.lz); D.lx = p.x; D.lz = p.z;
  const v = dt > 0 ? Math.min(4, (dist > 1.5 ? 0 : dist) / dt) : 0;
  D.spd = lerp(D.spd, v, 1 - Math.exp(-dt * 8)); D.t += dt;
  const chasse = Z.state === 'chasse' || Z.state === 'assaut';
  D.ch_ = lerp(D.ch_, chasse ? 1 : 0, 1 - Math.exp(-dt * 4)); const ch = D.ch_;
  const foulee = D.C.foulee * (type === 'galopeur' ? sm(0.75, 1, ch) : 1);
  D.ph += Math.min(dist, 0.5) / foulee * Math.PI;
  const ph = D.ph, mk = clamp(D.spd / 0.25, 0, 1); // 0 debout, 1 en marche
  root.position.set(p.x, 0, p.z); root.rotation.set(0, Z.yaw, 0);
  body.position.set(0, 0, 0); body.rotation.set(0, 0, 0);
  hips.position.set(0, R.hanche, 0); hips.rotation.set(0, 0, 0);
  const tuer = A && A.type === 'tuer' && A.Z === Z;
  const agrippe = Z.state === 'agrippe' && !Z.dead;
  const rampe = type === 'trainard' && !tuer && !Z.dead && !agrippe;
  const idle = Math.sin(D.t * 1.3 + D.bras * 6); // respiration, balancement
  let spX, spY = 0, spZ = 0, nkX, nkY = 0, nkZ = D.tilt;
  // ---- jambes
  const amp = (type === 'galopeur' ? sm(0.42, 0.95, ch) : type === 'bloc' ? 0.3 : type === 'souffleur' ? 0.26 : sm(0.3, 0.42, ch)) * mk;
  const kA = (type === 'galopeur' ? sm(0.6, 1.45, ch) : type === 'bloc' ? 0.42 : 0.55) * mk;
  const ext = [];
  legs.forEach((Lg, i) => {
    const c = Math.sin(ph + i * Math.PI), s = Math.cos(ph + i * Math.PI);
    let hx = -c * amp, kx = 0.07 + Math.max(0, s) * kA, ax;
    const traine = D.limp && i === 1 && type !== 'galopeur';
    if (traine) { hx = -c * amp * 0.55 + 0.06; kx = 0.04 + Math.max(0, s) * kA * 0.25; } // la jambe raide qu'il traine
    ax = -(hx + kx) * 0.75 + (traine ? 0.35 : 0);
    Lg.hip.rotation.set(hx, 0, Lg.sd * (type === 'bloc' ? 0.09 : 0.03) * (traine ? 1.6 : 1));
    Lg.knee.rotation.set(kx, 0, 0); Lg.ank.rotation.set(ax, 0, 0);
    ext.push(R.cuisse * Math.cos(hx) + R.tibia * Math.cos(hx + kx));
  });
  // bassin pose sur la jambe d'appui (la plus tendue) : le pas descend vraiment au sol
  const appui = Math.max(ext[0], ext[1]);
  hips.position.y = appui + R.cheville - 0.012 + (type === 'galopeur' ? Math.abs(Math.sin(ph)) * 0.05 * ch * mk : 0);
  const pasK = Math.sin(ph * 2); // un coup par pas
  // ---- buste et tete
  if (type === 'galopeur') { spX = sm(0.16, 0.52, ch) + pasK * 0.04 * mk; spY = Math.sin(ph) * 0.18 * mk; nkX = -spX * 0.75; nkZ *= 1 - ch * 0.7; }
  else if (type === 'bloc') { spX = 0.26 + idle * 0.02; spZ = Math.sin(ph) * 0.09 * mk; spY = Math.sin(ph) * 0.1 * mk; nkX = -0.12; nkZ *= 0.4; }
  else if (type === 'souffleur') { spX = 0.42 + idle * 0.03; spZ = Math.sin(ph) * 0.07 * mk; nkX = -0.25; }
  else { spX = sm(0.2, 0.32, ch) + idle * 0.03; spZ = Math.sin(ph) * (0.08 + (D.limp ? 0.07 : 0)) * mk + Math.sin(D.t * 0.7) * 0.03; spY = Math.sin(ph) * 0.12 * mk; nkX = sm(0.25, -0.12, ch) - spX * 0.3; }
  nkY = Math.sin(D.t * 0.9 + D.bras * 3) * 0.12 * (1 - ch);
  // tete qui ballotte a chaque pas
  nkZ += Math.sin(ph) * 0.1 * mk; nkX += Math.abs(pasK) * 0.05 * mk;
  // ---- bras
  const brasPose = (Ar, i, sx, sz, ex, wx) => { Ar.sh.rotation.set(sx, 0, Ar.sd * sz); Ar.el.rotation.set(ex, 0, 0); Ar.wr.rotation.set(wx || 0, 0, 0); };
  arms.forEach((Ar, i) => {
    const c = Math.sin(ph + (i ? 0 : Math.PI)), q = Math.sin(D.t * 1.7 + i * 2 + D.bras * 5);
    if (type === 'galopeur') {
      const pump = c * sm(0.5, 1.15, ch) * mk;
      brasPose(Ar, i, -0.25 * ch - pump, 0.18, -0.5 - ch * 0.8 - Math.max(0, -pump) * 0.4, 0.3);
    } else if (type === 'bloc') {
      brasPose(Ar, i, -c * 0.22 * mk + sm(0.05, -0.75, ch) + q * 0.04, 0.36, -0.3 - ch * 0.4, 0.1);
    } else if (type === 'souffleur') {
      brasPose(Ar, i, -0.42 + q * 0.05, 0.3, -1.25 + q * 0.06, 0.2); // il tient son ventre gonfle
    } else {
      // errant : bras ballants qui se levent vers sa proie quand il la voit ; un bras plus haut que l'autre
      const haut = i === (D.bras < 0.5 ? 0 : 1) ? 1 : 0.82;
      const tendu = -1.32 * haut + q * 0.07 + c * 0.06 * mk;
      const ballant = 0.06 + c * 0.16 * mk + q * 0.04;
      brasPose(Ar, i, sm(ballant, tendu, ch), sm(0.1, 0.05, ch), sm(-0.18, -0.28, ch), sm(0, 0.15, ch));
    }
  });
  // ---- il se jette (elan avant le coup)
  const elan = L.elan > 0 ? Math.sin((1 - L.elan / 0.5) * Math.PI) : 0;
  if (elan > 0) {
    spX += 0.32 * elan; nkX -= 0.25 * elan;
    arms.forEach(Ar => { Ar.sh.rotation.x = sm(Ar.sh.rotation.x, -1.65, elan); Ar.el.rotation.x = sm(Ar.el.rotation.x, -0.15, elan); Ar.sh.rotation.z = Ar.sd * sm(Ar.sh.rotation.z * Ar.sd, -0.05, elan); });
    body.position.z += 0.18 * elan;
  }
  // ---- sonne : il titube en arriere
  if (Z.stun > 0 && !Z.dead) {
    const k = clamp(Z.stun / 0.4, 0, 1), w = Math.sin(D.t * 9);
    spX = sm(spX, -0.18, k); nkX = sm(nkX, -0.35, k); spZ += w * 0.1 * k;
    arms.forEach((Ar, i) => { Ar.sh.rotation.x = sm(Ar.sh.rotation.x, -0.5 + Math.sin(D.t * 7 + i * 2) * 0.4, k); Ar.sh.rotation.z = Ar.sd * sm(Ar.sh.rotation.z * Ar.sd, 0.55, k); });
  }
  // ---- coup recu : le buste part dans le sens du coup
  if (D.hit > 0) {
    D.hit = Math.max(0, D.hit - dt); const k = Math.sin(D.hit / 0.28 * Math.PI) * 0.35;
    const cy = Math.cos(Z.yaw), sy = Math.sin(Z.yaw), lx = D.hx * cy - D.hz * sy, lz = D.hx * sy + D.hz * cy;
    spX += lz * k; spZ -= lx * k; nkX += lz * k * 0.8;
  }
  // ---- il nous tient (saisie) : mains sur les epaules, la gueule qui plonge vers le cou
  if (agrippe) {
    const pt = Z.priseT || 0, dur = Z.priseDur || 3, coup = Z.priseCoup || 0, tire = clamp(pt / dur, 0, 1);
    const mord = Math.max(0, Math.sin(pt * 8.5)) * (0.5 + tire * 0.5);
    spX = 0.2 + tire * 0.25 + mord * 0.12 - coup * 0.35; spY = Math.sin(pt * 5) * 0.12; spZ = Math.sin(pt * 3.3) * 0.06;
    nkX = 0.15 + mord * 0.45 - coup * 0.5; nkZ = 0.35; nkY = 0.25;
    arms.forEach((Ar, i) => { Ar.sh.rotation.set(-1.4 - coup * 0.2 + Math.sin(pt * 11 + i) * 0.05, 0, -Ar.sd * 0.18); Ar.el.rotation.set(-0.7 + coup * 0.35, 0, 0); Ar.wr.rotation.set(0.3, 0, 0); });
    legs.forEach((Lg, i) => { Lg.hip.rotation.set(i ? 0.32 : -0.2, 0, Lg.sd * 0.06); Lg.knee.rotation.set(i ? 0.18 : 0.3, 0, 0); Lg.ank.rotation.set(-(Lg.hip.rotation.x + Lg.knee.rotation.x) * 0.8, 0, 0); });
    hips.position.y = R.cuisse + R.tibia + R.cheville - 0.06;
    body.position.z = -0.04 - coup * 0.12;
  }
  // ---- le trainard rampe face contre terre, tire sur ses bras
  if (rampe) {
    const pull = mk > 0.05 || ch > 0.5 ? 1 : 0.35;
    body.rotation.x = 1.5 + Math.sin(ph * 2) * 0.03; body.rotation.z = Math.sin(ph) * 0.1 * pull; body.rotation.y = Math.sin(ph) * 0.08 * pull;
    body.position.set(0, 0.09, -0.86);
    spX = -0.08 + Math.sin(ph * 2) * 0.04; spY = Math.sin(ph) * 0.12 * pull; spZ = 0; nkX = -0.75 - ch * 0.15; nkY = Math.sin(ph) * 0.15; nkZ = D.tilt * 0.5;
    arms.forEach((Ar, i) => {
      const r = Math.sin(ph + (i ? Math.PI : 0)), s = Math.cos(ph + (i ? Math.PI : 0));
      // le bras part loin devant (en l'air), se plante, puis tire le corps (coude qui plie)
      Ar.sh.rotation.set(-2.3 - r * 0.35 * pull, 0, Ar.sd * (0.42 + Math.max(0, s) * 0.12)); Ar.el.rotation.set(-0.25 - Math.max(0, -r) * 0.85 * pull, 0, 0); Ar.wr.rotation.set(0.5, 0, 0);
    });
    legs.forEach((Lg, i) => { const c = Math.sin(ph * 2 + i * 2); Lg.hip.rotation.set(0.12 + c * 0.08 * pull, 0, Lg.sd * 0.12); Lg.knee.rotation.set(0.04 + Math.max(0, c) * 0.14, 0, 0); Lg.ank.rotation.set(0.7, 0, 0); });
    hips.position.y = R.hanche;
  }
  // ---- mise a mort par derriere : sursaut, genoux, puis il tombe en avant (le dessin du cadavre prend le relais)
  if (tuer) {
    const t = A.t;
    const jerk = clamp((t - 0.48) / 0.08, 0, 1) * (1 - clamp((t - 0.9) / 0.4, 0, 1));
    const kneel = ease(clamp((t - 0.62) / 0.5, 0, 1)), fall = ease(clamp((t - 1.15) / 0.65, 0, 1));
    spX = -0.35 * jerk + 0.25 * kneel; spZ = 0; spY = 0; nkX = -0.6 * jerk + 0.45 * kneel; nkZ = 0.3 * kneel;
    arms.forEach((Ar, i) => { Ar.sh.rotation.set(-0.9 * jerk + 0.1 * kneel + Math.sin(t * 30 + i) * 0.15 * jerk, 0, Ar.sd * (0.4 * jerk + 0.12)); Ar.el.rotation.set(-0.6 * jerk - 0.1, 0, 0); Ar.wr.rotation.set(0, 0, 0); });
    legs.forEach(Lg => { Lg.hip.rotation.set(-1.25 * kneel, 0, Lg.sd * 0.06); Lg.knee.rotation.set(2.1 * kneel, 0, 0); Lg.ank.rotation.set(-0.6 * kneel, 0, 0); });
    hips.position.y = R.hanche - 0.5 * kneel;
    body.rotation.x = 1.45 * fall; body.position.y = -0.22 * fall; body.position.z = 0.05 * fall;
    if (fall > 0.92) root.visible = false;
  }
  // ---- mort d'un coup (combat, tir) : il part en arriere dans le sens du coup
  if (Z.dead && !tuer) {
    if (D.mortT < 0) D.mortT = 0;
    D.mortT += dt; const k = ease(clamp(D.mortT / 0.32, 0, 1));
    const cy = Math.cos(Z.yaw), sy = Math.sin(Z.yaw), dx = D.mx || -Math.sin(Z.yaw), dz = D.mz || -Math.cos(Z.yaw);
    const lx = dx * cy - dz * sy, lz = dx * sy + dz * cy, l = Math.hypot(lx, lz) || 1;
    body.rotation.set(1.4 * k * lz / l, 0, -1.4 * k * lx / l); spX = -0.2 * k;
    arms.forEach(Ar => { Ar.sh.rotation.set(-1.6 * k, 0, Ar.sd * 0.6 * k); });
    if (D.mortT > 0.36) root.visible = false;
  }
  spine.rotation.set(spX, spY, spZ); neck.rotation.set(nkX, nkY, nkZ);
  // souffle : le souffleur gonfle avant de cracher, les pustules respirent
  if (type === 'souffleur') {
    const g = L.gonfle > 0 ? 1 + (1 - L.gonfle / 1.0) * 0.4 : 1, b = 1 + Math.sin(D.t * 2.6 + D.bras * 4) * 0.05;
    D.torso.scale.set(g * b, 1 + (g - 1) * 0.3, g * b);
    D.boules.forEach((o, i) => { const k = 1 + Math.sin(D.t * 3.1 + i * 1.7) * 0.12 + (g - 1) * 0.8; o.scale.copy(o.userData.s).multiplyScalar(k); });
  }
  // yeux : rouges en chasse, ambre quand il cherche
  const cherche = Z.state === 'curieux' || Z.state === 'perdu';
  const oeil = chasse || agrippe ? MAT_OEIL.chasse : cherche ? MAT_OEIL.cherche : null;
  for (const o of D.yeux) { o.visible = !!oeil && !Z.dead; if (oeil) o.material = oeil; }
  D.ombre.visible = !Z.dead;
  if (!D.ombre.userData.s) D.ombre.userData.s = D.ombre.scale.clone();
  D.ombre.scale.copy(D.ombre.userData.s); D.ombre.position.z = 0;
  if (rampe) { D.ombre.scale.x *= 1.1; D.ombre.scale.z *= 2.6; D.ombre.position.z = -0.05; }
}

// ---------------------------------------------------------------- branchements
ZR.surEffet('zhit', d => { const Z = M.ZOMBIES.find(q => q.id === d.id); const D = Z && Z.blocs; if (!D) return; D.hit = 0.28; D.hx = d.dx || 0; D.hz = d.dz || 0; if (d.m) { D.mx = d.dx; D.mz = d.dz; } });
ZR.on('zombieCree', Z => { if (!Z.blocs) batir(Z); });
ZR.on('maj', (dt, time) => {
  for (const Z of M.ZOMBIES) if (!Z.blocs) batir(Z);
  for (let i = LISTE.length - 1; i >= 0; i--) {
    const D = LISTE[i], Z = D.Z;
    if (!M.ZOMBIES.includes(Z)) { retirer(D); continue; }
    const S = Z.actor;
    if (!D.meshes.length) { if (S) S.root.visible = !(Z.dead && !S.cad) && S.root.visible; continue; } // pieces pas encore pretes : le dessin plat reste
    if (S) S.root.visible = false; // le dessin plat du prototype s'efface
    const A = M.ST.action, tuer = A && A.type === 'tuer' && A.Z === Z;
    if (Z.dead && !tuer && D.mortT > 0.36) { D.root.visible = false; continue; }
    if (!Z.dead && !tuer && S && S.cad) { D.root.visible = false; continue; } // deja tombe (cadavre dessine)
    D.root.visible = true;
    poser(D, dt, time);
    couleur(D);
  }
});
ZR.zombiesBlocs = { LISTE, batir, retirer, CACHE, PIECES, R };
})();
