// Zombie route — volumes 3D habillés des dessins (repris tel quel du prototype test-3d-dessins-complet).
"use strict";
(function () {
const E = ZR.moteur, T = E.T, M = E.M, cyl = E.cyl, HAS = E.HAS, clamp = ZR.clamp;
const SPR_EMI = 0.42;
const hash = (x, z) => { const h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return h - Math.floor(h); };
const blob = (w, d, op, parent) => E.ombre(w, d, parent);
let texWait = 0;
const IMG = new Proxy({}, { get: (_, n) => "img/" + n + ".webp" });
// ---------------------------------------------------------------- decors en blocs : volumes 3D fixes habilles des dessins
// Chaque objet fixe devient un volume taille dans la silhouette de ses dessins (face, profil, arriere) :
// a chaque hauteur, la largeur vient du dessin de face et la profondeur du dessin de profil. Les dessins sont
// projetes sur les faces (face/arriere/flancs), le dessus et les cotes sans dessin sont tires des bords de l'image.
const PIX = {};
function pixOf(n, cb) { // pixels d'une image du pack (lue une seule fois)
  let P = PIX[n];
  if (P) { if (P.d) cb(P); else P.q.push(cb); return; }
  P = PIX[n] = { q: [cb], d: null }; texWait++;
  const im = new Image();
  im.onload = () => {
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
    P.w = im.width; P.h = im.height; P.d = g.getImageData(0, 0, im.width, im.height).data;
    const q = P.q; P.q = null; q.forEach(f => { try { f(P); } catch (e) { console.error(e); } }); texWait--;
  };
  im.onerror = () => { texWait--; };
  im.src = IMG[n];
}
const alphaAt = (P, x, y) => P.d[((y * P.w + x) << 2) + 3];
function bboxOf(P, u0, u1) { // boite des pixels opaques (colonnes limitees a [u0,u1])
  const c0 = Math.floor((u0 || 0) * P.w), c1 = Math.ceil((u1 === undefined ? 1 : u1) * P.w);
  let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1;
  for (let y = 0; y < P.h; y++) for (let x = c0; x < c1; x++) if (alphaAt(P, x, y) > 127) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return { x0, x1: x1 + 1, y0, y1: y1 + 1, c0, c1 };
}
function rowSpan(P, B, v) { // etendue opaque d'une rangee (v : 0 bas, 1 haut), en fraction de la boite
  const yc = Math.round(B.y1 - 1 - v * (B.y1 - B.y0 - 1));
  let a = 1e9, b = -1;
  for (let y = Math.max(B.y0, yc - 1); y <= Math.min(B.y1 - 1, yc + 1); y++)
    for (let x = B.c0; x < B.c1; x++) if (alphaAt(P, x, y) > 127) { if (x < a) a = x; if (x > b) b = x; }
  if (b < 0) return null;
  const bw = B.x1 - B.x0; return [(a - B.x0) / bw, (b + 1 - B.x0) / bw];
}
const FILLED = {};
function filledTex(n, P, cut) { // dessin sans trous : chaque pixel transparent prend la couleur opaque la plus proche
  // cut : garde la transparence d'origine mais recolore les bords (plus de liseré violet du detourage)
  const key = cut ? n + '#cut' : n; if (FILLED[key]) return FILLED[key];
  const thr = cut ? 235 : 127;
  const { w, h } = P, d = new Uint8ClampedArray(P.d), ok = new Uint8Array(h);
  for (let i = 0; i < d.length; i += 4) { // retire le violet du detourage (fond magenta) : gris sombre a la place
    const r = d[i], g = d[i + 1], bl = d[i + 2], m = Math.min(r, bl);
    if (m > g + 12) { const v = g + (m - g) * 0.25; d[i] = r - m + v; d[i + 2] = bl - m + v; }
  }
  for (let y = 0; y < h; y++) {
    const r = y * w; let last = -1;
    const near = new Int32Array(w).fill(-1);
    for (let x = 0; x < w; x++) { if (d[((r + x) << 2) + 3] > thr) last = x; near[x] = last; }
    last = -1;
    for (let x = w - 1; x >= 0; x--) {
      if (d[((r + x) << 2) + 3] > thr) last = x;
      if (last >= 0 && (near[x] < 0 || last - x < x - near[x])) near[x] = last;
    }
    if (near[0] < 0) continue; ok[y] = 1;
    for (let x = 0; x < w; x++) { const s = (r + near[x]) << 2, t = (r + x) << 2; if (near[x] !== x) { d[t] = d[s]; d[t + 1] = d[s + 1]; d[t + 2] = d[s + 2]; } d[t + 3] = 255; }
  }
  for (let y = 0; y < h; y++) if (!ok[y]) { // rangees vides : copie de la rangee pleine la plus proche
    let k = 1; while (k < h && !(y - k >= 0 && ok[y - k]) && !(y + k < h && ok[y + k])) k++;
    const sy = y - k >= 0 && ok[y - k] ? y - k : y + k; if (sy < 0 || sy >= h) continue;
    d.copyWithin(y * w * 4, sy * w * 4, (sy + 1) * w * 4);
  }
  if (cut) { // texture brute (sans premultiplication du canvas) : la couleur des pixels transparents reste propre
    const f = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) { const so = y * w * 4, dO = (h - 1 - y) * w * 4; f.set(d.subarray(so, so + w * 4), dO); for (let x = 3; x < w * 4; x += 4) f[dO + x] = P.d[so + x]; }
    const t = new T.DataTexture(f, w, h); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    return (FILLED[key] = t);
  }
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').putImageData(new ImageData(d, w, h), 0, 0);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  return (FILLED[key] = t);
}
function blocMat(t, cut) {
  return new T.MeshLambertMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: SPR_EMI, alphaTest: cut ? 0.5 : 0, side: T.DoubleSide });
}
// materiaux d'un bloc : 0 face, 1 flancs, 2 arriere, 3 dessus et cotes tires du dessin (sans trous)
function blocMats(o, Pf, Ps, Pr) {
  const tf = filledTex(o.front, Pf, o.cut);
  return [blocMat(tf, o.cut),
    Ps ? blocMat(filledTex(o.side, Ps, o.cut), o.cut) : blocMat(filledTex(o.front, Pf), false),
    o.rear ? blocMat(filledTex(o.rear, Pr, o.cut), o.cut) : blocMat(tf, o.cut),
    blocMat(filledTex(o.front, Pf), false),
    Ps ? blocMat(filledTex(o.side, Ps), false) : blocMat(filledTex(o.front, Pf), false)]; // 4 : dessus tire du profil (toit de la voiture)
}
// o : { front, side?, rear?, H, W?, D?, fu?:[u0,u1], cut?, rows?, dz?(v), cube?, ailes?:[{u0,u1,z}] }
// le bloc regarde vers +z (face), pose sur y = 0 de son groupe, centre en x et z
function bloc(o, parent, x, y, z, rotY) {
  const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = rotY || 0; (parent || scene).add(g);
  const names = [...new Set([o.front, o.side, o.rear].filter(Boolean))];
  if (!names.every(HAS)) return g;
  const Ps = {}; let left = names.length;
  names.forEach(n => pixOf(n, P => { Ps[n] = P; if (--left === 0) buildBloc(g, o, Ps); }));
  return g;
}
function med3(a, k) { for (let i = 1; i < a.length - 1; i++) { const s = [a[i - 1][k], a[i][k], a[i + 1][k]].sort((p, q) => p - q); a[i]['m' + k] = s[1]; } for (const r of a) r[k] = r['m' + k] === undefined ? r[k] : r['m' + k]; }
function buildBloc(g, o, Ps) {
  const Pf = Ps[o.front], Ps_ = o.side ? Ps[o.side] : null, Pr = o.rear ? Ps[o.rear] : Pf;
  const fu = o.fu || [0, 1];
  const Bf = bboxOf(Pf, fu[0], fu[1]), Bs = Ps_ ? bboxOf(Ps_, 0, 1) : null, Br = o.rear ? bboxOf(Pr, 0, 1) : Bf;
  const H = o.H, W = o.W || H * (Bf.x1 - Bf.x0) / (Bf.y1 - Bf.y0);
  const D = o.D || (Bs ? H * (Bs.x1 - Bs.x0) / (Bs.y1 - Bs.y0) : W);
  const N = o.rows || 36, rows = [];
  for (let i = 0; i <= N; i++) {
    const v = i / N, f = rowSpan(Pf, Bf, v), s = Bs ? rowSpan(Ps_, Bs, v) : [0, 1];
    if (!f || !s) continue;
    const k = o.dz ? o.dz(v) : 1;
    rows.push({ y: v * H, x0: (f[0] - 0.5) * W, x1: (f[1] - 0.5) * W, z0: (s[0] - 0.5) * D * k, z1: (s[1] - 0.5) * D * k });
  }
  if (rows.length < 2) return;
  ['x0', 'x1', 'z0', 'z1'].forEach(k => med3(rows, k));
  // projections planes -> coordonnees de texture (image entiere, v vers le haut)
  const im = (P, B, ub, yb) => [(B.x0 + clamp(ub, 0, 1) * (B.x1 - B.x0)) / P.w, 1 - (B.y1 - clamp(yb, 0, 1) * (B.y1 - B.y0)) / P.h];
  const uvF = (x, y) => im(Pf, Bf, x / W + 0.5, y / H);
  const uvR = (x, y) => im(Pr, Br, 0.5 - x / W, y / H);
  const uvS = (z, y) => Bs ? im(Ps_, Bs, z / D + 0.5, y / H) : null;
  const uvTop = (x, z, y) => o.cube ? im(Pf, Bf, x / W + 0.5, z / D + 0.5) : im(Pf, Bf, x / W + 0.5, (y - H * (0.015 + 0.07 * (0.5 - z / D))) / H);
  const G = [[], [], [], [], []], U = [[], [], [], [], []];
  const topGrp = Bs && !o.cube ? 4 : 3; // vu d'en haut : un objet long (voiture) se lit mieux par son profil
  const uvTopS = (x, z, y) => im(Ps_, Bs, z / D + 0.5, (y - H * (0.015 + 0.07 * (0.5 - x / W))) / H);
  const uvT = topGrp === 4 ? uvTopS : uvTop;
  const A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3(), n = new T.Vector3();
  function quad(p, uv, grp, ref) { // p : 4 points (x,y,z), uv : 4 couples
    A.set(...p[1]).sub(B.set(...p[0])); C.set(...p[2]).sub(B); n.crossVectors(A, C);
    let idx = [0, 1, 2, 0, 2, 3]; if (n.dot(ref) < 0) idx = [0, 2, 1, 0, 3, 2];
    for (const i of idx) { G[grp].push(...p[i]); U[grp].push(...uv[i]); }
    return n.normalize();
  }
  const UP = new T.Vector3(0, 1, 0), REF = { f: new T.Vector3(0, 0, 1), r: new T.Vector3(0, 0, -1), e: new T.Vector3(1, 0, 0), w: new T.Vector3(-1, 0, 0) };
  for (let i = 0; i < rows.length - 1; i++) {
    const a = rows[i], b = rows[i + 1];
    const edges = [ // [nom, coin1, coin2] coins (x,z) pris dans la rangee
      ['f', r => [r.x0, r.z1], r => [r.x1, r.z1]], ['e', r => [r.x1, r.z1], r => [r.x1, r.z0]],
      ['r', r => [r.x1, r.z0], r => [r.x0, r.z0]], ['w', r => [r.x0, r.z0], r => [r.x0, r.z1]]];
    for (const [k, c1, c2] of edges) {
      const P4 = [[...c1(a)], [...c2(a)], [...c2(b)], [...c1(b)]].map((q, j) => [q[0], j < 2 ? a.y : b.y, q[1]]);
      A.set(...P4[1]).sub(B.set(...P4[0])); C.set(...P4[3]).sub(B); n.crossVectors(A, C).normalize();
      if (n.dot(REF[k]) < 0) n.negate();
      let grp, uv;
      if (Math.abs(n.y) > 0.78) { grp = topGrp; uv = P4.map(q => uvT(q[0], q[2], q[1])); }
      else if (k === 'f') { grp = 0; uv = P4.map(q => uvF(q[0], q[1])); }
      else if (k === 'r') { grp = 2; uv = P4.map(q => uvR(q[0], q[1])); }
      else if (o.cube) { grp = 0; uv = P4.map(q => uvF((k === 'e' ? -q[2] : q[2]) * W / D, q[1])); }
      else if (Bs) { grp = 1; uv = P4.map(q => uvS(q[2], q[1])); }
      else { // cote sans dessin : bande verticale pres du bord du dessin de face
        grp = 3; const ed = k === 'e' ? 1 : -1;
        uv = P4.map((q, j) => { const r = j < 2 ? a : b, xe = k === 'e' ? r.x1 : r.x0; return uvF(xe - ed * W * (0.03 + 0.09 * (q[2] / D + 0.5)), q[1]); });
      }
      quad(P4, uv, grp, REF[k]);
    }
  }
  const t = rows[rows.length - 1]; // dessus
  const top = [[t.x0, t.y, t.z1], [t.x1, t.y, t.z1], [t.x1, t.y, t.z0], [t.x0, t.y, t.z0]];
  quad(top, top.map(q => uvT(q[0], q[2], q[1])), topGrp, UP);
  const geo = new T.BufferGeometry(), pos = [], uvs = [];
  G.forEach((arr, k) => { if (!arr.length) return; geo.addGroup(pos.length / 3, arr.length / 3, k); pos.push(...arr); uvs.push(...U[k]); });
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  const m = new T.Mesh(geo, blocMats(o, Pf, Ps_, Pr)); m.castShadow = true; m.receiveShadow = true; g.add(m);
  g.userData.mesh = m; g.userData.o = o; g.userData.dims = { W, H, D };
  // ailes : morceaux du dessin hors du volume (tuyau de la pompe...), en decoupe fine
  (o.ailes || []).forEach(al => {
    const Ba = bboxOf(Pf, al.u0, al.u1); if (Ba.x1 < 0) return;
    const sx = W / (Bf.x1 - Bf.x0), sy = H / (Bf.y1 - Bf.y0);
    const xa = (Ba.x0 - Bf.x0) * sx - W / 2, xb = (Ba.x1 - Bf.x0) * sx - W / 2, ya = (Bf.y1 - Ba.y1) * sy, yb = (Bf.y1 - Ba.y0) * sy;
    const pg = new T.PlaneGeometry(xb - xa, yb - ya); pg.translate((xa + xb) / 2, (ya + yb) / 2, 0);
    const uv = pg.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) ? Ba.x1 : Ba.x0) / Pf.w, 1 - (uv.getY(i) ? Ba.y0 : Ba.y1) / Pf.h);
    const pm = new T.Mesh(pg, blocMat(filledTex(o.front, Pf, true), true)); pm.position.z = al.z || 0; pm.castShadow = true; g.add(pm);
  });
  if (g.userData.want) blocSwap(g, g.userData.want);
  if (o.after) o.after(g, W, H, D);
}
function blocSwap(g, name) { // change le dessin d'un bloc deja taille (etagere videe)
  g.userData.want = name; const m = g.userData.mesh; if (!m) return;
  pixOf(name, P => { const o = Object.assign({}, g.userData.o, { front: name }); m.material = blocMats(o, P, null, P); });
}
// baril debout : cylindre enroule dans le dessin de face (moitie avant = dessin, arriere en miroir), couvercle tire de l'ellipse du haut
function baril(n, parent, x, z, r, h) {
  const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = hash(x, z) * 6.3; (parent || scene).add(g);
  if (!HAS(n)) return g;
  pixOf(n, P => {
    const B = bboxOf(P, 0, 1), bw = B.x1 - B.x0;
    let maxW = 0; const wid = []; for (let y = B.y0; y < B.y1; y++) { const s = rowSpan(P, { ...B, y0: y, y1: y + 1 }, 0); const w = s ? s[1] - s[0] : 0; wid.push(w); maxW = Math.max(maxW, w); }
    let yc = 0; while (yc < wid.length - 1 && wid[yc] < maxW * 0.97) yc++;
    const ycen = B.y0 + yc, eh = Math.max(3, yc), bh = B.y1 - B.y0; // centre et demi-hauteur de l'ellipse du couvercle
    const cg = new T.CylinderGeometry(r, r, h, 28, 1, true); cg.translate(0, h / 2, 0);
    const p = cg.attributes.position, uv = cg.attributes.uv, yTop = Math.min(B.y1 - 2, ycen + eh * 1.04);
    for (let i = 0; i < p.count; i++) {
      let f = Math.atan2(p.getX(i), p.getZ(i)); if (Math.abs(f) > Math.PI / 2) f = Math.sign(f) * (Math.PI - Math.abs(f));
      // le dessin est vu d'en haut : les cercles du fut sont des arcs, on les redresse (decalage eh*cos selon l'angle)
      const py = (p.getY(i) > h / 2 ? ycen + 1 : B.y1 - eh) + eh * Math.cos(f);
      uv.setXY(i, (B.x0 + (0.5 + Math.sin(f) * 0.5) * bw) / P.w, 1 - py / P.h);
    }
    const ft = filledTex(n, P);
    g.add(Object.assign(new T.Mesh(cg, blocMat(ft, false)), { castShadow: true, receiveShadow: true }));
    const tg = new T.CircleGeometry(r, 20); tg.rotateX(-Math.PI / 2); tg.translate(0, h, 0);
    const tp = tg.attributes.position, tu = tg.attributes.uv;
    for (let i = 0; i < tp.count; i++) tu.setXY(i, (B.x0 + (0.5 + tp.getX(i) / r * 0.5) * bw) / P.w, 1 - (ycen + tp.getZ(i) / r * eh) / P.h);
    g.add(Object.assign(new T.Mesh(tg, blocMat(ft, false)), { castShadow: true, receiveShadow: true }));
  });
  blob(r * 2.6, r * 2.6, 0.5, g); return g;
}
// baril couche : cylindre le long de x enroule dans le dessin de profil
function barilCouche(n, parent, x, y, z, r, len, rotY, endColor) {
  const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = rotY || 0; (parent || scene).add(g);
  if (!HAS(n)) return g;
  pixOf(n, P => {
    const B = bboxOf(P, 0, 1), bw = B.x1 - B.x0, bh = B.y1 - B.y0;
    const cg = new T.CylinderGeometry(r, r, len, 20, 1, true); cg.rotateZ(Math.PI / 2);
    const p = cg.attributes.position, uv = cg.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      let f = Math.atan2(p.getY(i), p.getZ(i)); if (Math.abs(f) > Math.PI / 2) f = Math.sign(f) * (Math.PI - Math.abs(f));
      uv.setXY(i, (B.x0 + (p.getX(i) / len + 0.5) * bw) / P.w, 1 - (B.y1 - (0.5 + Math.sin(f) * 0.5) * bh) / P.h);
    }
    g.add(Object.assign(new T.Mesh(cg, blocMat(filledTex(n, P), false)), { castShadow: true, receiveShadow: true }));
    for (const s of [-1, 1]) { const e = cyl(r * 0.97, r * 0.97, 0.02, 20, M(endColor || 0x5a3420, { roughness: 0.8 }), s * len / 2, 0, 0, g); e.rotation.z = Math.PI / 2; }
  });
  blob(len * 1.2, r * 2.6, 0.5, g); return g;
}

// voiture complète faite de ses trois dessins ; epave = true pour la carcasse rouillée. Regarde vers +z (rot pour tourner).
function voiture(parent, x, z, rot, epave) {
  const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = rot || 0; (parent || E.monde).add(g);
  const base = epave ? 3 : 0, H = epave ? 1.72 : 2.2;
  bloc({ front: 'd_voitures_' + (base + 1), side: 'd_voitures_' + base, rear: 'd_voitures_' + (base + 2), H, W: 1.95, D: 4.4, cut: true, rows: 44 }, g, 0, 0, 0, 0);
  E.boite(1.6, 0.42, 3.5, M(0x0d0e10, { roughness: 1 }), 0, 0.42, 0, g, false);
  blob(2.5, 5.0, 0.6, g);
  return g;
}
// étagère de magasin (pleine ou vidée), comptoir, frigo, pompe, caisse, baril : bloc(o, parent, x, y, z, rotY)
E.bloc = (o, parent, x, y, z, rotY) => bloc(o, parent || E.monde, x, y, z, rotY);
E.blocSwap = blocSwap;
E.voiture = voiture;
E.baril = (n, x, z, r, h, parent) => baril(n, parent || E.monde, x, z, r || 0.32, h || 0.95);
E.etagere = (x, z, rot, vide, parent) => { const b = bloc({ front: vide ? 'd_etageres_1' : 'd_etageres_0', H: 1.98, W: 1.2, D: 0.62, rows: 24 }, parent || E.monde, x, 0, z, rot || 0); blob(1.4, 0.8, 0.5, b); return b; };
E.comptoir = (x, z, rot, parent) => { const b = bloc({ front: 'd_etageres_2', H: 1.43, W: 1.8, D: 0.72, rows: 28, dz: v => v > 0.62 ? 0.5 : 1 }, parent || E.monde, x, 0, z, rot || 0); blob(2.0, 1.0, 0.5, b); return b; };
E.frigo = (x, z, rot, parent) => { const b = bloc({ front: 'd_etageres_3', H: 2.0, W: 1.19, D: 0.6, rows: 24 }, parent || E.monde, x, 0, z, rot || 0); blob(1.3, 0.8, 0.5, b); return b; };
E.pompe = (x, z, rot, parent) => bloc({ front: 'objets_0', H: 1.72, D: 0.52, fu: [0, 0.74], rows: 30, ailes: [{ u0: 0.74, u1: 1, z: 0.08 }] }, parent || E.monde, x, 0, z, rot || 0);
E.caisse = (x, z, rot, parent) => { const c = bloc({ front: 'objets_4', H: 0.7, W: 0.7, D: 0.7, cube: true, rows: 6 }, parent || E.monde, x, 0, z, rot || 0); blob(1.0, 1.0, 0.5, c); return c; };
})();
