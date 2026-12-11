// LIEUX (agent 2) : le panneau de route dans le monde, les lieux de la run et leurs moments de tension.
// Meme methode que la station du prototype : volumes en blocs, dessins du pack, bric-a-brac, flaques de lumiere.
// construire() est identique des deux cotes (graine) ; tout ce qui change le monde est fait par l'hote (ZR.etatLieu, synchro 'run').
(function () {
'use strict';
const ZR = window.ZR, K = ZR.M;
if (!K) return;
const T = K.T, S = K.scene, HAS = K.HAS;
const KIT = ZR.kit = {};
const PI = Math.PI;

// ================================================================ matieres peintes (traits noirs et crasse, comme les dessins)
const PEINT = {};
function peinture(type, base) {
  const k = type + base;
  if (PEINT[k]) return PEINT[k];
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'), col = new T.Color(base);
  let n = 1; const rn = () => { n++; return K.hash(n * 1.37, k.length * 7.1 + n * 0.11); };
  const teinte = f => { const q = col.clone().multiplyScalar(f); return '#' + q.getHexString(); };
  g.fillStyle = teinte(1); g.fillRect(0, 0, 256, 256);
  const trait = (x0, y0, x1, y1, w, st) => { g.strokeStyle = st || 'rgba(12,9,8,.85)'; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
  const tache = (x, y, r, rgb, a) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); };
  if (type === 'planches' || type === 'planchesH') {
    if (type === 'planchesH') { g.translate(256, 0); g.rotate(PI / 2); }
    for (let i = 0; i < 6; i++) {
      const x = i * 256 / 6, w = 256 / 6;
      g.fillStyle = teinte(0.78 + rn() * 0.42); g.fillRect(x, 0, w, 256);
      for (let j = 0; j < 5; j++) { const xx = x + 5 + rn() * (w - 10), y = rn() * 200; trait(xx, y, xx + (rn() - 0.5) * 6, y + 25 + rn() * 70, 1.5, 'rgba(30,16,8,.55)'); }
      trait(x + 1, 0, x + 1, 256, 4);
      if (rn() < 0.5) { const y = 30 + rn() * 190; trait(x, y, x + w, y + (rn() - 0.5) * 8, 3); }
      g.fillStyle = '#15100c'; g.fillRect(x + w / 2 - 2, 12, 5, 5); g.fillRect(x + w / 2 - 2, 236, 5, 5);
    }
  } else if (type === 'tole') {
    for (let x = 0; x < 256; x += 22) {
      const gr = g.createLinearGradient(x, 0, x + 22, 0); gr.addColorStop(0, teinte(0.7)); gr.addColorStop(0.45, teinte(1.25)); gr.addColorStop(1, teinte(0.75));
      g.fillStyle = gr; g.fillRect(x, 0, 22, 256); trait(x, 0, x, 256, 2.5, 'rgba(8,10,12,.75)');
    }
    trait(0, 128, 256, 128, 4);
    for (let i = 0; i < 16; i++) { const x = rn() * 256, y = rn() * 256; tache(x, y, 10 + rn() * 28, '140,66,22', 0.75); trait(x, y, x, y + 20 + rn() * 60, 3, 'rgba(110,48,16,.5)'); }
  } else if (type === 'crepi') {
    for (let i = 0; i < 700; i++) { g.fillStyle = rn() < 0.5 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.09)'; g.fillRect(rn() * 256, rn() * 256, 3 + rn() * 5, 2 + rn() * 4); }
    for (let i = 0; i < 4; i++) { let x = rn() * 256, y = rn() * 150; for (let j = 0; j < 6; j++) { const nx = x + (rn() - 0.5) * 40, ny = y + 8 + rn() * 20; trait(x, y, nx, ny, 2.2, 'rgba(20,16,14,.7)'); x = nx; y = ny; } }
    for (let i = 0; i < 7; i++) tache(rn() * 256, 180 + rn() * 76, 24 + rn() * 40, '45,34,22', 0.55);
    for (let i = 0; i < 3; i++) { const x = rn() * 220, y = rn() * 220; g.fillStyle = teinte(0.62); g.beginPath(); g.moveTo(x, y); g.lineTo(x + 30, y + 6); g.lineTo(x + 22, y + 24); g.lineTo(x + 4, y + 18); g.closePath(); g.fill(); g.strokeStyle = '#14100e'; g.lineWidth = 2; g.stroke(); }
  } else if (type === 'brique') {
    for (let j = 0; j < 12; j++) for (let i = -1; i < 6; i++) {
      const x = i * 48 + (j % 2) * 24, y = j * 21.4;
      g.fillStyle = teinte(0.75 + rn() * 0.45); g.fillRect(x, y, 48, 21.4); g.strokeStyle = 'rgba(14,10,9,.85)'; g.lineWidth = 3; g.strokeRect(x, y, 48, 21.4);
    }
    for (let i = 0; i < 6; i++) tache(rn() * 256, rn() * 256, 30 + rn() * 30, '20,14,10', 0.5);
  } else if (type === 'toile') {
    for (let i = 0; i < 9; i++) { const x = rn() * 256; const gr = g.createLinearGradient(x - 18, 0, x + 18, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, rn() < 0.5 ? 'rgba(0,0,0,.35)' : 'rgba(255,255,255,.14)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - 18, 0, 36, 256); }
    for (const y of [10, 246]) for (let x = 6; x < 256; x += 18) trait(x, y, x + 9, y, 3);
    for (let i = 0; i < 8; i++) tache(rn() * 256, rn() * 256, 16 + rn() * 30, '35,28,16', 0.55);
  } else if (type === 'metal') { // carrosserie peinte, rayee et rouillee
    const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, teinte(1.18)); gr.addColorStop(1, teinte(0.72)); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 26; i++) { const x = rn() * 256, y = rn() * 256; trait(x, y, x + (rn() - 0.5) * 50, y + (rn() - 0.5) * 12, 1.2, rn() < 0.5 ? 'rgba(255,255,255,.35)' : 'rgba(0,0,0,.45)'); }
    for (let i = 0; i < 12; i++) { const x = rn() * 256, y = 150 + rn() * 106; tache(x, y, 8 + rn() * 26, '128,62,22', 0.85); tache(x, y, 5 + rn() * 8, '50,24,10', 0.8); }
  } else if (type === 'paille') {
    for (let i = 0; i < 520; i++) { const x = rn() * 256, y = rn() * 256; trait(x, y, x + (rn() - 0.5) * 34, y + (rn() - 0.5) * 8, 2, rn() < 0.5 ? 'rgba(255,225,150,.55)' : 'rgba(60,40,10,.55)'); }
    for (const x of [64, 192]) trait(x, 0, x, 256, 6, 'rgba(40,24,10,.9)');
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (type !== 'planches' && type !== 'brique') { g.strokeStyle = 'rgba(10,8,7,.8)'; g.lineWidth = 6; g.strokeRect(0, 0, 256, 256); }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4;
  return PEINT[k] = new T.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.07, roughness: 0.85, flatShading: true });
}
// boite habillee : la texture garde la meme taille reelle quelle que soit la boite (1 motif = pas metres)
function boite(w, h, d, type, base, x, y, z, parent, pas) {
  const m = K.box(w, h, d, peinture(type, base), x, y, z, parent || S);
  const uv = m.geometry.attributes.uv, p = pas || 2;
  const dim = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * Math.max(0.5, dim[f][0] / p), uv.getY(k) * Math.max(0.5, dim[f][1] / p)); }
  return m;
}
function mur(x0, x1, z0, z1, H, type, base, parent, y) { // pan de mur + collision
  const w = Math.max(0.25, x1 - x0), d = Math.max(0.25, z1 - z0);
  const m = boite(w, H, d, type, base, (x0 + x1) / 2, (y || 0) + H / 2, (z0 + z1) / 2, parent);
  if (!y) K.col((x0 + x1) / 2 - w / 2, (x0 + x1) / 2 + w / 2, (z0 + z1) / 2 - d / 2, (z0 + z1) / 2 + d / 2);
  return m;
}

// ================================================================ sols
function dalle(x0, x1, z0, z1, o) { // comme la dalle de la station
  o = o || {};
  const w = x1 - x0, l = z1 - z0;
  let g = new T.PlaneGeometry(w, l, Math.round(w), Math.round(l)); g.rotateX(-PI / 2); g = g.toNonIndexed();
  const p = g.attributes.position, cols = new Float32Array(p.count * 3), c = new T.Color(), a = new T.Color(o.a || 0x4a4c4e), b = new T.Color(o.b || 0x434547), st = new T.Color(o.tache || 0x26282a);
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  for (let i = 0; i < p.count; i += 3) {
    const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3 + cx, z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3 + cz;
    c.copy(K.hash(Math.floor(x), Math.floor(z)) > 0.5 ? a : b);
    if (K.fbm(x * 0.3 + 5, z * 0.3) > 0.64) c.lerp(st, 0.7);
    c.multiplyScalar(0.92 + K.hash(x * 7.1, z * 3.3) * 0.12);
    for (let k = 0; k < 3; k++) { cols[(i + k) * 3] = c.r; cols[(i + k) * 3 + 1] = c.g; cols[(i + k) * 3 + 2] = c.b; }
  }
  g.setAttribute('color', new T.BufferAttribute(cols, 3)); g.computeVertexNormals();
  const m = new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 });
  const img = o.img === undefined ? 'beton' : o.img;
  if (img && K.IMG[img]) {
    const uv = g.attributes.uv, e = img === 'sol' ? 5 : 5;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + cx) / e, (p.getZ(i) + cz) / e);
    for (let i = 0; i < cols.length; i++) cols[i] = Math.min(1, (o.base === undefined ? 0.45 : o.base) + cols[i] * 1.5);
    m.map = K.tex(img, true); m.flatShading = false;
  }
  const mm = new T.Mesh(g, m); mm.position.set(cx, o.y || 0.03, cz); mm.receiveShadow = true; S.add(mm);
  return mm;
}
function damier(x0, x1, z0, z1, c1, c2, y) {
  const w = x1 - x0, d = z1 - z0;
  let g = new T.PlaneGeometry(w, d, Math.round(w * 2), Math.round(d * 2)); g.rotateX(-PI / 2); g = g.toNonIndexed();
  const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new T.Color();
  for (let i = 0; i < p.count; i += 3) {
    const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    c.setHex(((Math.floor(x * 2) + Math.floor(z * 2)) & 1) ? c1 : c2).multiplyScalar(0.85 + K.hash(x, z) * 0.25);
    for (let k = 0; k < 3; k++) { col[(i + k) * 3] = c.r; col[(i + k) * 3 + 1] = c.g; col[(i + k) * 3 + 2] = c.b; }
  }
  g.setAttribute('color', new T.BufferAttribute(col, 3));
  const m = K.mesh(g, new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.6 }), (x0 + x1) / 2, y || 0.05, (z0 + z1) / 2, S);
  m.castShadow = false; return m;
}

// ================================================================ lumieres
function lueur(x, y, z, couleur, sx, sy, op, parent) {
  const s = new T.Sprite(new T.SpriteMaterial({ map: K.TEX_GLOW, color: couleur, transparent: true, opacity: op, blending: T.AdditiveBlending, depthWrite: false }));
  s.scale.set(sx, sy, 1); s.position.set(x, y, z); (parent || S).add(s); return s;
}
function lumiere(x, y, z, couleur, force, portee) { const l = new T.PointLight(couleur, force, portee, 1.4); l.position.set(x, y, z); S.add(l); return l; }
function lampadaire(x, z, couleur, H, bras) {
  const fer = K.M(0x4d5256, { metalness: 0.4, roughness: 0.6 }); H = H || 4.6;
  K.cyl(0.08, 0.12, H, 6, fer, x, H / 2, z, S); K.col(x - 0.15, x + 0.15, z - 0.15, z + 0.15);
  const bx = x + (bras || 0.8);
  K.box(Math.abs(bx - x) + 0.1, 0.09, 0.09, fer, (x + bx) / 2, H, z, S);
  K.box(0.46, 0.13, 0.3, fer, bx, H - 0.05, z, S, false); // capot sombre : vu de pres et d'en haut, la lampe n'est plus un bloc blanc
  K.box(0.3, 0.04, 0.17, K.E(0xfff0d0, couleur, 1.5), bx, H - 0.135, z, S, false);
  lueur(bx, H - 0.15, z, couleur, 1.8, 1.4, 0.55);
  K.pool(couleur, 6, 6, 0.17, bx, z);
}
function lanterne(x, y, z, parent, couleur) {
  const fer = K.M(0x1d1c1a, { metalness: 0.5, roughness: 0.5 }), P = parent || S;
  K.box(0.26, 0.05, 0.26, fer, x, y + 0.17, z, P, false); K.box(0.22, 0.04, 0.22, fer, x, y - 0.17, z, P, false);
  const v = K.box(0.18, 0.28, 0.18, K.E(0xffd08a, couleur || 0xffa640, 2.6), x, y, z, P, false);
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) K.box(0.025, 0.34, 0.025, fer, x + a * 0.1, y, z + b * 0.1, P, false);
  return { verre: v, halo: lueur(x, y, z, couleur || 0xffa640, 1.5, 1.5, 0.6, P) };
}

// ================================================================ bric-a-brac (dessins du pack)
function barils(l) { l.forEach(([x, z, n], i) => { K.baril('objets_' + (n || 1 + i % 2), S, x, z, 0.3, 0.9); K.col(x - 0.32, x + 0.32, z - 0.32, z + 0.32); }); }
function barilCouche(x, z, rot) { K.barilCouche('objets_3', S, x, 0.3, z, 0.3, 0.9, rot || 0, 0x5a3420); const a = Math.abs(Math.cos(rot || 0)) > 0.7; K.col(x - (a ? 0.55 : 0.32), x + (a ? 0.55 : 0.32), z - (a ? 0.32 : 0.55), z + (a ? 0.32 : 0.55)); }
function caisse(x, z, H, y, sansCol) {
  H = H || 0.7;
  const c = K.bloc({ front: 'objets_4', H, W: H, D: H, cube: true, rows: 6 }, S, x, y || 0, z, K.hash(x, z + (y || 0)) * 0.8 - 0.4);
  if (!y) { K.blob(H * 1.45, H * 1.45, 0.5, c); if (!sansCol) K.col(x - H / 2, x + H / 2, z - H / 2, z + H / 2); }
  return c;
}
function obj(i, x, z, H, flip, sh) { return K.prop(i, x, z, H, null, flip, sh); }
function pneus(x, z, n) { obj(6, x, z, 0.5 + (n || 3) * 0.13); K.col(x - 0.4, x + 0.4, z - 0.4, z + 0.4); }
function sacs(x, z, n) { for (let i = 0; i < (n || 2); i++) obj(7, x + K.R(-0.3, 0.3), z + i * 0.7, K.R(0.5, 0.65), i % 2 ? -1 : 1, 1.2); K.col(x - 0.4, x + 0.4, z - 0.3, z + (n || 2) * 0.7 - 0.4); }
function taches(l) { if (!HAS('taches_4')) return; l.forEach(([x, z, k, s]) => K.flatDecal('taches_' + k, x, z, s || 1.8 + K.hash(x, z) * 1.2, K.hash(z, x) * 6.3, S, 0.9)); }
function cadavre(x, z, rot, i) { if (HAS('cadavres_0')) { K.flatDecal('cadavres_' + (i || 0), x, z, 2.0, rot, S); K.flatDecal('taches_' + ((i || 0) + 1) % 4, x + 0.2, z - 0.1, 2.2, rot, S, 0.8); } }
function debris(x0, x1, z0, z1, n) {
  for (let i = 0; i < n; i++) {
    const x = K.R(x0, x1), z = K.R(z0, z1);
    if (HAS('butin_0') && i % 3 === 0) K.flatDecal('butin_' + (i % 5), x, z, 0.4, K.R(0, 6), S);
    else if (i % 3 === 1) { const p = new T.Mesh(new T.PlaneGeometry(0.28, 0.38), K.M(0xb9b4a4)); p.rotation.set(-PI / 2, 0, K.R(0, 6)); p.position.set(x, 0.06, z); p.receiveShadow = true; S.add(p); }
    else { const b = K.box(K.R(0.1, 0.35), K.R(0.04, 0.12), K.R(0.08, 0.2), K.M([0x5b4a3c, 0x6c6e6b, 0x6a3a22][i % 3]), x, 0.08, z, S); b.rotation.set(0, K.R(0, 6), K.R(-0.3, 0.3)); }
  }
}
function epave(x, z, rot, y, sansCol) {
  const e = K.makeCar({ paint: 0x51584f, lights: false });
  e.position.set(x, y || -0.04, z); e.rotation.set(0, rot, 0); S.add(e);
  K.drawCar(e, 3, 2.2 * 0.78);
  if (!sansCol) K.colAround(e, 0.98, 2.22, 0);
  return e;
}
function cloture(x0, z0, x1, z1, collision) { // poteaux et deux lisses de bois, un peu de travers
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 1.5)), a = Math.atan2(x1 - x0, z1 - z0);
  for (let i = 0; i <= n; i++) { const p = boite(0.14, 1.15, 0.14, 'planches', 0x6b5238, x0 + (x1 - x0) * i / n, 0.55, z0 + (z1 - z0) * i / n, S, 1); p.rotation.z = K.R(-0.09, 0.09); }
  for (let i = 0; i < n; i++) for (const y of [0.45, 0.88]) {
    if (K.rnd() < 0.12) continue;
    const t = (i + 0.5) / n, b = boite(0.06, 0.13, L / n, 'planches', 0x7a5f42, x0 + (x1 - x0) * t, y + K.R(-0.05, 0.05), z0 + (z1 - z0) * t, S, 1);
    b.rotation.set(K.R(-0.05, 0.05), a, 0, 'YXZ');
  }
  if (collision !== false) K.col(Math.min(x0, x1) - 0.1, Math.max(x0, x1) + 0.1, Math.min(z0, z1) - 0.1, Math.max(z0, z1) + 0.1);
}
function dans(groupe, f) { const n = S.children.length; f(); S.children.slice(n).forEach(o => groupe.add(o)); } // range sous un toit ce qui disparait avec lui
function ecriteau(lignes, w, h, x, y, z, rotY, o) { // texte peint (enseignes)
  o = o || {};
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.max(64, Math.round(512 * h / w));
  const g = c.getContext('2d');
  g.fillStyle = o.fond || '#1f2a28'; g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(0,0,0,${0.08 + K.hash(i, 3) * 0.2})`; g.fillRect(K.hash(i, 1) * 512, K.hash(i, 2) * c.height, 6 + K.hash(i, 4) * 40, 3 + K.hash(i, 5) * 8); }
  g.strokeStyle = '#0c0a09'; g.lineWidth = 10; g.strokeRect(5, 5, c.width - 10, c.height - 10);
  g.fillStyle = o.encre || '#f2dfb4'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const lh = c.height / lignes.length;
  lignes.forEach((t, i) => {
    let f = lh * 0.72; g.font = `900 ${f}px "Arial Narrow", Impact, system-ui, sans-serif`;
    const mw = g.measureText(t).width; if (mw > 470) { f *= 470 / mw; g.font = `900 ${f}px "Arial Narrow", Impact, system-ui, sans-serif`; }
    g.fillText(t, 256, lh * (i + 0.5) + 3);
  });
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: o.eclat === undefined ? 0.4 : o.eclat, roughness: 0.8, side: T.DoubleSide }));
  m.position.set(x, y, z); m.rotation.y = rotY || 0; S.add(m); return m;
}
// batiment comme la boutique : facade vers la route (x1) avec une porte, vitrines, toit qui s'efface quand on entre
function batiment(L, o) {
  const { x0, x1, z0, z1 } = o, H = o.H || 3.2, th = 0.25, W = x1 - x0, D = z1 - z0, xm = (x0 + x1) / 2, zm = (z0 + z1) / 2;
  const [p0, p1] = o.porte, ty = o.type || 'crepi', c = o.mur || 0x7a7872, trim = K.M(0x2b2f30);
  damier(x0, x1, z0, z1, o.sol1 || 0x77736a, o.sol2 || 0x5d5a54);
  const devant = new T.Group(); S.add(devant); // les murs cote camera : ils s'abaissent quand on est dedans
  mur(x0 - th / 2, x0 + th / 2, z0, z1, H, ty, c);
  mur(x0, x1, z0 - th / 2, z0 + th / 2, H, ty, c);
  mur(x0, x1, z1 - th / 2, z1 + th / 2, H, ty, c, devant);
  boite(W + 0.06, 0.55, th + 0.05, 'metal', o.bande || 0x45504e, xm, 0.28, z0);
  boite(W + 0.06, 0.55, th + 0.05, 'metal', o.bande || 0x45504e, xm, 0.28, z1, devant);
  // facade : soubassement, linteau, montants
  for (const [a, b] of [[z0, p0], [p1, z1]]) {
    if (b - a < 0.1) continue;
    if (o.vitrine) { boite(th, 0.85, b - a, 'metal', o.bande || 0x45504e, x1, 0.43, (a + b) / 2, devant); K.col(x1 - th / 2, x1 + th / 2, a, b); }
    else mur(x1 - th / 2, x1 + th / 2, a, b, H - 0.6, ty, c, devant);
    K.box(0.18, H, 0.18, trim, x1, H / 2, a + 0.09, devant); K.box(0.18, H, 0.18, trim, x1, H / 2, b - 0.09, devant);
    if (o.vitrine) K.box(0.12, 0.1, b - a, trim, x1, 2.2, (a + b) / 2, devant);
  }
  const toit = new T.Group(); S.add(toit);
  boite(th + 0.04, 0.75, D, ty, c, x1, H - 0.37, zm, toit);
  if (o.vitrine) {
    const verre = new T.MeshStandardMaterial({ color: 0x9fb9c4, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.14, depthWrite: false });
    const g1 = new T.Mesh(new T.PlaneGeometry(p0 - z0 - 0.3, 1.45), verre); g1.rotation.y = PI / 2; g1.position.set(x1 + 0.02, 1.57, (z0 + p0) / 2); devant.add(g1);
    for (let i = 0; i < 3; i++) { const p = boite(0.07, 0.22, z1 - p1 - 0.3, 'planches', 0x7a5f42, x1 + 0.16, 1.1 + i * 0.45, (p1 + z1) / 2, devant, 0.8); p.rotation.x = (i - 1) * 0.1; }
  }
  if (o.pignon) {
    const hp = o.pignon, pente = Math.atan2(hp, D / 2), long = Math.hypot(D / 2, hp) + 0.35;
    for (const s of [-1, 1]) { const m = boite(W + 0.7, 0.16, long, 'tole', o.toit || 0x4a4f55, xm, H + hp / 2 + 0.05, zm + s * D / 4, toit); m.rotation.x = s * pente; }
    for (const x of [x0 + 0.02, x1 - 0.02]) { const sh = new T.Shape([new T.Vector2(-D / 2, 0), new T.Vector2(D / 2, 0), new T.Vector2(0, hp)]); const tri = new T.Mesh(new T.ShapeGeometry(sh), new T.MeshStandardMaterial({ color: new T.Color(c).multiplyScalar(0.7), side: T.DoubleSide, roughness: 0.9 })); tri.rotation.y = PI / 2; tri.position.set(x, H, zm); toit.add(tri); }
  } else {
    boite(W + 0.45, 0.28, D + 0.45, 'tole', o.toit || 0x3f4447, xm, H + 0.14, zm, toit);
    boite(1.4, 0.65, 1.1, 'metal', 0x6d7274, xm - 1.4, H + 0.6, zm + 1.2, toit);
  }
  (L.toits = L.toits || []).push({ g: toit, devant, x0, x1, z0, z1 });
  return { toit, devant, xm, zm, H };
}
function majToits(L) {
  if (!L.toits) return;
  const p = K.ST.pos;
  for (const t of L.toits) {
    const pres = p.x > t.x0 - 0.2 && p.x < t.x1 + 0.9 && p.z > t.z0 - 0.2 && p.z < t.z1 + 0.2;
    t.g.visible = !pres && !(ZR.masque && ZR.masque(t));
    const dedans = p.x > t.x0 && p.x < t.x1 && p.z > t.z0 && p.z < t.z1;
    t.devant.scale.y = K.lerp(t.devant.scale.y, dedans ? 0.28 : 1, 0.25);
  }
}

// ================================================================ vehicules en blocs
function roue(x, y, z, r, l, parent) { const g = new T.CylinderGeometry(r, r, l, 12); g.rotateZ(PI / 2); K.mesh(g, K.M(0x131313, { roughness: 0.95 }), x, y, z, parent); const h = new T.CylinderGeometry(r * 0.45, r * 0.45, l + 0.04, 8); h.rotateZ(PI / 2); K.mesh(h, K.M(0x75706a, { metalness: 0.5 }), x, y, z, parent); }
function utilitaire(x, z, rot, o) { // camion, ambulance, van : cabine + caisse
  const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = rot; S.add(g);
  const L = o.long || 4.8, c = o.couleur;
  boite(2.0, 0.35, L, 'metal', 0x22262a, 0, 0.65, 0, g);
  boite(2.1, 1.35, 1.5, 'metal', c, 0, 1.45, L / 2 - 0.8, g);
  boite(1.9, 0.55, 0.06, 'metal', 0x16222c, 0, 1.72, L / 2 - 0.02, g);
  for (const s of [-1, 1]) { boite(0.06, 0.52, 0.95, 'metal', 0x16222c, s * 1.05, 1.72, L / 2 - 0.75, g); K.box(0.3, 0.16, 0.05, K.M(0x6e6a55), s * 0.65, 1.05, L / 2 + 0.02, g); }
  if (o.bache) {
    boite(2.15, 0.55, L - 1.75, 'metal', c, 0, 1.1, -0.75, g);
    const cg = new T.CylinderGeometry(1.08, 1.08, L - 1.8, 10, 1, false, -PI / 2, PI); cg.rotateX(-PI / 2);
    const m = K.mesh(cg, peinture('toile', o.bache), 0, 1.45, -0.75, g); m.scale.y = 1.15;
  } else {
    boite(2.18, 1.75, L - 1.7, 'metal', c, 0, 1.68, -0.8, g);
    for (const s of [-1, 1]) {
      for (const z of [-0.15, -1.15]) { boite(0.05, 0.55, 0.75, 'metal', 0x16222c, s * 1.1, 2.0, z, g); K.box(0.04, 0.06, 0.8, K.M(0x1a1c1e), s * 1.12, 1.69, z, g, false); }
      boite(0.05, 0.2, L - 1.8, 'metal', o.filet || 0xd8d2bc, s * 1.1, 1.38, -0.8, g, 1);
      K.box(0.04, 1.4, 0.04, K.M(0x1a1c1e), s * 1.11, 1.55, 0.45, g, false);
      for (const z of [-0.8, 0.25]) K.box(0.05, 0.06, 0.2, K.M(0x9aa0a4, { metalness: 0.6 }), s * 1.13, 1.2, z, g, false);
    }
    for (const s of [-1, 1]) K.box(0.07, 0.07, L - 2.1, K.M(0x1a1c1e), s * 0.8, 2.66, -0.8, g);
    boite(0.9, 0.35, 0.7, 'toile', 0x6b5a3a, -0.15, 2.82, -0.5, g, 0.8); boite(0.6, 0.28, 0.5, 'toile', 0x4a5a46, 0.35, 2.78, -1.5, g, 0.8);
  }
  // face avant dessinee : montant du pare-brise, essuie-glaces, calandre, optiques (pas un bloc uni)
  boite(0.09, 0.57, 0.04, 'metal', c, 0, 1.72, L / 2 + 0.02, g);
  for (const s of [-1, 1]) { const e = K.box(0.55, 0.028, 0.02, K.M(0x07090a), s * 0.42, 1.55, L / 2 + 0.04, g, false); e.rotation.z = 0.28; K.box(0.2, 0.1, 0.03, K.M(0xcfc9a8, { roughness: 0.3, metalness: 0.4 }), s * 0.65, 1.05, L / 2 + 0.05, g, false); }
  boite(0.8, 0.34, 0.05, 'metal', 0x1b1e21, 0, 1.02, L / 2 + 0.02, g);
  for (let i = 0; i < 3; i++) K.box(0.72, 0.03, 0.02, K.M(0x8a9094, { metalness: 0.6 }), 0, 0.92 + i * 0.1, L / 2 + 0.055, g, false);
  boite(2.18, 0.2, 0.18, 'metal', 0x32363a, 0, 0.62, L / 2 + 0.06, g);
  for (const sx of [-1, 1]) for (const sz of [L / 2 - 0.9, -L / 2 + 0.9]) roue(sx * 1.0, 0.45, sz, 0.46, 0.34, g);
  K.blob(2.9, L + 0.9, 0.6, g);
  g.updateMatrixWorld(true); K.colAround(g, 1.1, L / 2 + 0.05);
  return g;
}
function tracteur(x, z, rot) {
  const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = rot; S.add(g);
  const c = 0x8e3a22;
  boite(0.85, 0.65, 1.7, 'metal', c, 0, 1.05, 0.75, g);
  boite(0.7, 0.5, 0.06, 'metal', 0x1b1d1f, 0, 1.05, 1.62, g);
  boite(1.15, 0.3, 1.15, 'metal', c, 0, 0.95, -0.55, g);
  for (const [a, b] of [[-0.55, -1.05], [0.55, -1.05], [-0.55, 0], [0.55, 0]]) boite(0.07, 1.3, 0.07, 'metal', 0x2a2d30, a, 1.75, b, g);
  boite(1.35, 0.1, 1.3, 'metal', c, 0, 2.44, -0.52, g);
  K.box(0.35, 0.45, 0.2, K.M(0x1a1a1a), 0, 1.35, -0.75, g);
  K.cyl(0.06, 0.06, 0.8, 6, K.M(0x1d1d1d), 0.25, 1.75, 0.95, g);
  for (const s of [-1, 1]) { roue(s * 0.82, 0.82, -0.65, 0.82, 0.36, g); roue(s * 0.62, 0.44, 1.2, 0.44, 0.24, g); boite(0.45, 0.1, 1.3, 'metal', c, s * 0.82, 1.7, -0.65, g); }
  K.blob(2.5, 3.4, 0.6, g);
  g.updateMatrixWorld(true); K.colAround(g, 1.05, 1.65);
  return g;
}
function bottes(x, z, rot, haut) {
  const m = boite(1.25, 0.65, 0.75, 'paille', 0x9a7c34, x, 0.33, z, S, 1.2); m.rotation.y = rot || 0; K.colAround(m, 0.62, 0.38);
  if (haut) { const n = boite(1.2, 0.6, 0.72, 'paille', 0x8d7130, x + 0.08, 0.95, z, S, 1.2); n.rotation.y = (rot || 0) + 0.18; }
}
function jerrican(x, z, rot, y, couleur) {
  const g = new T.Group(); g.position.set(x, y || 0, z); g.rotation.y = rot || 0; S.add(g);
  boite(0.42, 0.52, 0.22, 'metal', couleur || 0xa8281c, 0, 0.27, 0, g, 0.5);
  boite(0.22, 0.07, 0.08, 'metal', couleur || 0xa8281c, -0.04, 0.58, 0, g, 0.5);
  K.cyl(0.04, 0.04, 0.14, 6, K.M(0x222222), 0.15, 0.57, 0, g);
  K.blob(0.7, 0.5, 0.5, g);
  return g;
}
function tente(x, z, rot, couleur) {
  const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = rot; S.add(g);
  for (const s of [-1, 1]) { const p = boite(0.08, 2.0, 3.0, 'toile', couleur, s * 0.75, 0.85, 0, g); p.rotation.z = s * 0.72; }
  const sh = new T.Shape([new T.Vector2(-1.4, 0), new T.Vector2(1.4, 0), new T.Vector2(0, 1.6)]);
  const tri = new T.Mesh(new T.ShapeGeometry(sh), new T.MeshStandardMaterial({ color: new T.Color(couleur).multiplyScalar(0.55), side: T.DoubleSide })); tri.position.z = -1.45; g.add(tri);
  boite(0.12, 1.65, 0.1, 'planches', 0x5a4632, 0, 0.82, 1.5, g, 1);
  g.updateMatrixWorld(true); K.colAround(g, 1.35, 1.5);
}
function sacsDeSable(x0, z0, x1, z1, rangs) {
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 0.62)), a = Math.atan2(x1 - x0, z1 - z0);
  for (let r = 0; r < (rangs || 3); r++) for (let i = 0; i < n - (r % 2); i++) {
    const t = (i + 0.5 + (r % 2) * 0.5) / n;
    const cg = new T.CylinderGeometry(0.19, 0.19, 0.5, 8, 1); cg.rotateX(PI / 2);
    const m = K.mesh(cg, peinture('toile', r % 2 ? 0x7d7a58 : 0x8a835e), x0 + (x1 - x0) * t + K.R(-0.03, 0.03), 0.13 + r * 0.22, z0 + (z1 - z0) * t + K.R(-0.03, 0.03), S);
    m.scale.set(1.2, 0.75, 1.18); m.rotation.y = a + K.R(-0.1, 0.1);
  }
  K.col(Math.min(x0, x1) - 0.25, Math.max(x0, x1) + 0.25, Math.min(z0, z1) - 0.25, Math.max(z0, z1) + 0.25);
}
function feuDeBaril(L, x, z) {
  K.baril('objets_2', S, x, z, 0.32, 0.85); K.col(x - 0.34, x + 0.34, z - 0.34, z + 0.34);
  const f = [lueur(x, 1.15, z, 0xff7a20, 1.1, 1.4, 0.9), lueur(x, 1.35, z, 0xffc040, 0.55, 0.9, 0.9), lueur(x, 1.1, z, 0xff5a10, 3.2, 2.6, 0.3)];
  K.pool(0xff7a28, 5.5, 5.5, 0.2, x, z);
  (L.feux = L.feux || []).push(f);
}
function majFeux(L, t) { if (L.feux) L.feux.forEach(f => { f[0].scale.y = 1.4 + Math.sin(t * 17) * 0.25 + Math.sin(t * 7.3) * 0.15; f[1].position.y = 1.3 + Math.sin(t * 23) * 0.08; f[2].material.opacity = 0.28 + Math.sin(t * 11) * 0.06; }); }
// meuble fouillable quelconque (caisse, coffre...) : brille doucement tant qu'il n'a pas ete fouille
function cache(x, z, rot, butin, voir) {
  const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = rot || 0; S.add(g);
  const h = lueur(x, (voir && voir.y) || 1.0, z, 0xffcf7a, 0.7, 0.7, 0.32);
  const E_ = { g, goods: [], spr: [], done: false, pos: new T.Vector3(x, 0, z), rot: rot || 0, zr: butin, halo: h };
  K.SHELVES.push(E_); return E_;
}
function caisseButin(x, z, butin, H) { // caisse dessinee avec un couvercle entrouvert
  H = H || 0.75;
  caisse(x, z, H); caisse(x + H * 0.75, z + 0.1, H * 0.65, 0, true);
  return cache(x, z, 0, butin, { y: H + 0.3 });
}
function etageres(x, z, rot, len, butin) { K.etagere(x, z, rot, len, true, S); const s = K.SHELVES[K.SHELVES.length - 1]; s.zr = butin; return s; }
Object.assign(KIT, { peinture, boite, mur, dalle, damier, lueur, lumiere, lampadaire, lanterne, barils, caisse, jerrican, obj, taches, cadavre, debris, epave, ecriteau, batiment, utilitaire });

// ================================================================ etat du lieu courant (hote ecrit, invite lit) + points d'interaction
// u : points utilises ; ph : phase de l'evenement ; t : compte a rebours ; al : alarmes (secondes restantes) ; ab : joueurs a bord
const neufEtat = v => ({ v: v || 0, u: {}, ph: 0, t: 0, al: 0, ax: 0, az: 0, ab: [] });
ZR.etatLieu = neufEtat(0);
KIT.neufEtat = neufEtat;
function point(L, o) { o.id = (L.points = L.points || []).length; L.points.push(o); return o; }
const utilise = p => !!ZR.etatLieu.u[p.id];

// ---------------------------------------------------------------- sons / textes sur les deux telephones
const dire = (t, k) => ZR.effet('zrAnnonce', { t, k: k === undefined ? 'danger' : k });
const son = n => ZR.effet('zrSon', { n });
KIT.dire = dire; KIT.son = son;

// ---------------------------------------------------------------- Cendreux (avec repli si js/zombies.js n'est pas la)
function peupler(liste) {
  if (!ZR.hote || !liste.length) return;
  if (ZR.zombies && ZR.zombies.peupler) ZR.zombies.peupler(liste);
  else liste.forEach((z, i) => K.spawnZombie({ x: z.x, z: z.z, yaw: K.hash(z.x, z.z) * 6.3, path: z.path || [[z.x, z.z], [z.x + 1.5, z.z + 1], [z.x - 1, z.z - 1.5]], type: z.type, skin: i % 3 }));
}
function horde(depuis, n, vers) {
  if (!ZR.hote) return;
  const vivants = K.ZOMBIES.filter(z => !z.dead).length;
  const final = K.lieu && K.lieu.def.final;
  n = Math.min(n, Math.max(0, (final ? 14 : 10) - vivants)); if (n <= 0) return;
  if (ZR.zombies && ZR.zombies.horde) ZR.zombies.horde({ depuis, n, vers });
  else for (let i = 0; i < n; i++) {
    const x = depuis[0] + (Math.random() - 0.5) * 3, z = depuis[1] + (Math.random() - 0.5) * 3;
    const Z = K.spawnZombie({ x, z, yaw: Math.atan2(vers[0] - x, vers[1] - z), path: [[vers[0], vers[1]], [vers[0] + 1, vers[1] + 1]] });
    Z.state = 'chasse'; Z.alertT = 30; Z.wait = 0;
  }
}
KIT.peupler = peupler; KIT.horde = horde;
function attirer(x, z) { // repli sans js/zombies.js : les Cendreux vont voir le bruit
  if (ZR.zombies) return;
  for (const Z of K.ZOMBIES) if (!Z.dead && Z.state === 'erre' && Math.hypot(Z.rig.root.position.x - x, Z.rig.root.position.z - z) < 30) { Z.path = [[x, z], [x + 0.8, z + 0.8]]; Z.pi = 0; Z.wait = 0; }
}
// alarme : bruit enorme pendant 18 s a un endroit precis. Declenchee par erreur... ou expres pour attirer la horde loin de l'autre.
function alarme(x, z, duree) {
  const E_ = ZR.etatLieu; E_.al = duree || 18; E_.ax = x; E_.az = z;
  dire('Alarme !'); son('klaxon');
}
KIT.alarme = alarme;
let tBruit = 0;
ZR.on('maj', dt => {
  const E_ = ZR.etatLieu;
  if (ZR.hote && E_.al > 0) {
    E_.al = Math.max(0, E_.al - dt); tBruit -= dt;
    if (tBruit <= 0) { tBruit = 1.1; ZR.bruit(E_.ax, E_.az, 34, 'alarme'); attirer(E_.ax, E_.az); son('klaxon'); }
  }
});

// ================================================================ LE PANNEAU DE ROUTE (dans le monde, au bord de la route)
const PANNEAU = ZR.panneau = { g: null, planches: [], cols: [] };
const MOT = ['', 'calme', 'risqué', 'très risqué'], COULEUR = ['', '#bfe0a0', '#ffc766', '#ff8266'];
function peindrePlanche(d, sens) {
  const W = 640, H = 300, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), P_ = 62;
  g.beginPath();
  if (sens < 0) { g.moveTo(4, H / 2); g.lineTo(P_, 6); g.lineTo(W - 8, 12); g.lineTo(W - 4, H - 8); g.lineTo(P_, H - 6); }
  else { g.moveTo(W - 4, H / 2); g.lineTo(W - P_, 6); g.lineTo(8, 12); g.lineTo(4, H - 8); g.lineTo(W - P_, H - 6); }
  g.closePath(); g.save(); g.clip();
  for (let i = 0; i < 3; i++) {
    g.fillStyle = ['#6e5237', '#5f4630', '#67492f'][i]; g.fillRect(0, i * H / 3, W, H / 3);
    for (let j = 0; j < 22; j++) { g.strokeStyle = 'rgba(25,13,5,.5)'; g.lineWidth = 2; const x = K.hash(i, j) * W, y = i * H / 3 + K.hash(j, i + 3) * H / 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 40 + K.hash(j, 7) * 120, y + (K.hash(j, 9) - 0.5) * 6); g.stroke(); }
    g.fillStyle = 'rgba(12,7,3,.9)'; g.fillRect(0, i * H / 3, W, 5);
  }
  g.restore(); g.strokeStyle = '#120b06'; g.lineWidth = 11; g.stroke();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const ecrire = (t, y, taille, couleur) => {
    g.font = `900 ${taille}px "Arial Narrow", "Roboto Condensed", Impact, system-ui, sans-serif`;
    const w = g.measureText(t).width, max = W - P_ - 52; if (w > max) { taille *= max / w; g.font = `900 ${taille}px "Arial Narrow", "Roboto Condensed", Impact, system-ui, sans-serif`; }
    g.lineJoin = 'round'; g.strokeStyle = '#150c05'; g.lineWidth = 13; const x = W / 2 + (sens < 0 ? 20 : -20); g.strokeText(t, x, y); g.fillStyle = couleur; g.fillText(t, x, y);
  };
  ecrire(d.nom, 68, 96, '#fff2d4');
  ecrire(d.km + ' km · ' + MOT[d.danger], 163, 74, COULEUR[d.danger]);
  ecrire(d.gain, 244, 66, '#f1dcae');
  for (const x of [sens < 0 ? W - 28 : 28]) for (const y of [34, H - 34]) { g.fillStyle = '#9aa0a2'; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}
function retirerPanneau() {
  if (!PANNEAU.g) return;
  S.remove(PANNEAU.g); PANNEAU.planches.forEach(p => { p.mat.map.dispose(); p.mat.dispose(); });
  for (const c of PANNEAU.cols) { const i = K.COL.indexOf(c); if (i >= 0) K.COL.splice(i, 1); }
  PANNEAU.g = null; PANNEAU.planches = []; PANNEAU.cols = [];
}
function poserPanneau(L) {
  retirerPanneau();
  const choix = L.params && L.params.choix; if (!choix || ZR.embranchement) return; // l'embranchement de la route remplace le panneau
  const [cx, cz] = L.def.panneau || [-5.15, 4.05]; // assez pres du depart pour passer SOUS le but, pas derriere
  const G = PANNEAU.g = new T.Group(); G.userData.permanent = true; S.add(G);
  const yaw = L.def.camYaw === undefined ? 0.42 : L.def.camYaw, rx = Math.cos(yaw), rz = -Math.sin(yaw);
  const bois = peinture('planches', 0x5c452e).clone(); bois.transparent = true; PANNEAU.bois = bois; PANNEAU.k = 1;
  choix.forEach((d, i) => {
    const sens = i === 0 ? -1 : 1, x = cx + rx * 1.53 * sens, z = cz + rz * 1.53 * sens;
    const p = new T.Group(); p.position.set(x, 0, z); p.rotation.y = yaw; G.add(p);
    K.box(0.19, 2.75, 0.19, bois, 0, 1.37, -0.12, p);
    const mat = new T.MeshStandardMaterial({ map: peindrePlanche(d, sens), emissive: 0xffffff, emissiveIntensity: 0.55, alphaTest: 0.5, side: T.DoubleSide, roughness: 0.85 });
    mat.emissiveMap = mat.map;
    const pl = new T.Mesh(new T.PlaneGeometry(2.95, 1.383), mat); pl.position.set(0, 1.95, 0.02); pl.rotation.z = sens * -0.025; pl.castShadow = true; p.add(pl);
    const halo = K.pool(0xffc36a, 2.8, 2.4, 0.07, x + Math.sin(yaw) * 0.9, z + Math.cos(yaw) * 0.9, 0, G);
    K.col(x - 0.14, x + 0.14, z - 0.14, z + 0.14); PANNEAU.cols.push(K.COL[K.COL.length - 1]);
    PANNEAU.planches.push({ g: p, mat, halo, x: x + Math.sin(yaw) * 0.7, z: z + Math.cos(yaw) * 0.7, i });
  });
  // petite lanterne pendue au milieu
  K.box(0.13, 3.3, 0.13, bois, cx, 1.65, cz - 0.35, G);
  K.box(0.1, 0.1, 0.7, bois, cx, 3.25, cz - 0.05, G);
  const lg = PANNEAU.lanterne = new T.Group(); G.add(lg);
  lanterne(cx, 2.93, cz + 0.25, lg);
  const l = new T.PointLight(0xffb560, 7, 7.5, 1.5); l.position.set(cx + Math.sin(yaw) * 0.8, 2.8, cz + Math.cos(yaw) * 0.8); G.add(l);
  K.pool(0xffa850, 5.5, 4.5, 0.13, cx, cz + 0.3, 0, G);
  PANNEAU.x = cx; PANNEAU.z = cz;
}
ZR.on('lieuFerme', () => retirerPanneau());
ZR.on('maj', (dt, t) => {
  const dest = ZR.run && ZR.run.destination;
  if (PANNEAU.g) { // entre la camera et le joueur, il s'efface
    const dx = PANNEAU.x - K.ST.pos.x, dz = PANNEAU.z - K.ST.pos.z, y = K.CAM.yaw;
    const devant = dx * Math.sin(y) + dz * Math.cos(y), cote = Math.abs(dx * Math.cos(y) - dz * Math.sin(y));
    PANNEAU.k = K.lerp(PANNEAU.k, devant > 2.2 && devant < 11 && cote < 7 ? 0.06 : 1, Math.min(1, dt * 8));
    PANNEAU.bois.opacity = PANNEAU.k; PANNEAU.lanterne.visible = PANNEAU.k > 0.5;
    for (const p of PANNEAU.planches) { p.mat.opacity = PANNEAU.k; p.mat.transparent = true; p.mat.alphaTest = PANNEAU.k > 0.6 ? 0.5 : 0.05; }
  }
  for (const p of PANNEAU.planches) {
    const pris = dest && dest.i === p.i;
    p.mat.emissiveIntensity = !dest ? 0.55 + Math.sin(t * 2.2 + p.i * 2) * 0.05 : pris ? 0.85 : 0.2;
    p.halo.material.opacity = pris ? 0.26 + Math.sin(t * 3) * 0.05 : 0.06;
    p.g.scale.setScalar(pris ? 1.05 : 1);
  }
});
KIT.poserPanneau = poserPanneau;

// ================================================================ habillage commun : points, caches, toits, feux
function majCommun(dt, t, L) {
  majToits(L); majFeux(L, t);
  for (const s of K.SHELVES) if (s.halo) { s.halo.visible = !s.done; s.halo.material.opacity = 0.24 + Math.sin(t * 3 + s.pos.x) * 0.1; }
  if (L.points) for (const p of L.points) if (p.voir) p.voir(utilise(p), t, ZR.etatLieu);
}
KIT.majCommun = majCommun;
// reservoir a siphonner : le jerrican brille, on maintient, ca fait du bruit
function siphon(L, x, z, litres, o) {
  o = o || {};
  const h = lueur(o.hx === undefined ? x : o.hx, o.hy || 0.75, o.hz === undefined ? z : o.hz, 0xff7040, 0.95, 0.95, 0.4);
  return point(L, Object.assign({ x, z, r: 1.7, texte: 'Siphonner l\'essence', duree: 3.2, bruit: 13, donne: { essence: litres }, voir: (u, t) => { h.visible = !u; h.material.opacity = 0.34 + Math.sin(t * 3.4 + x) * 0.14; } }, o));
}
KIT.siphon = siphon;

// ================================================================ LA STATION (decor du prototype, deja construit par jeu.js) : on y ajoute l'essence et le panneau
function garnirStation(L) {
  const Sh = K.SHELVES;
  if (Sh[0]) Sh[0].zr = { essence: 4, vivres: 1 };
  if (Sh[1]) Sh[1].zr = { bandages: 1, balles: 2, planches: 1 };
  L.points = [];
  const n0 = S.children.length, nc = K.COL.length;
  jerrican(-8.0, -9.3, 0.5); jerrican(-8.1, -6.6, -0.3); jerrican(-17.6, -7.6, 1.1);
  siphon(L, -7.9, -8.6, 7, { r: 1.9, texte: 'Pomper la cuve', duree: 4, bruit: 22, hy: 1.2, fait: () => { horde([1.5, -22], 3, [-8, -9]); dire('Le bruit les attire'); son('horde'); } });
  siphon(L, -17.7, -7.4, 5, { r: 2.2 });
  // tout ce qu'on vient d'ajouter part avec la station (qui, elle, reste en memoire)
  const g = new T.Group(); g.userData.permanent = true;
  S.children.slice(n0).forEach(o => g.add(o)); S.add(g); L.extra = g;
  L.cols.push(...K.COL.slice(nc));
}
ZR.on('lieuFerme', L => { if (L.extra) { S.remove(L.extra); L.extra = null; } });

// ================================================================ commun a tous les lieux construits ici
function lieu(nom, def) {
  const construire = def.construire, maj = def.maj;
  ZR.lieux[nom] = Object.assign({
    voiture: [1.9, 7.5, PI + 0.06], depart: [0.4, 6.0, PI - 0.25],
  }, def, {
    construire(M, p, L) { L.points = []; L.zdef = []; construire(M, p || {}, L); },
    maj(dt, t, L) { majCommun(dt, t, L); if (maj) maj(dt, t, L); },
  });
}
// les Cendreux d'un lieu : le nombre monte avec le danger
ZR.on('lieu', L => {
  if (ZR.hote || ZR.etatLieu.v !== L.version) { ZR.etatLieu = neufEtat(L.version); tBruit = 0; }
  if (L.nom === 'station' && L.params && L.params.choix) garnirStation(L);
  poserPanneau(L);
  if (!ZR.hote || !L.zdef) return;
  const d = (L.params && L.params.danger) || 1;
  const n = Math.min(L.zdef.length, 1 + d + (L.params.nuit ? 1 : 0));
  peupler(L.zdef.slice(0, n).map(z => ({ x: z[0], z: z[1], type: z[3], path: [[z[0], z[1]], ...(z[2] || [[z[0] + 2, z[1] + 1], [z[0] - 1, z[1] - 2]])] })));
});

// ================================================================ 1. LE GARAGE / LA CASSE : des pieces, des ameliorations, un van
const AMELIOS = [
  { id: 'parebuffle', texte: 'Monter le pare-buffle', cout: 3, x: -9.1, z: -2.9 },
  { id: 'silencieux', texte: 'Monter le silencieux', cout: 3, x: -9.1, z: -5.6 },
  { id: 'reservoir', texte: 'Monter le grand réservoir', cout: 2, x: -9.1, z: -8.5 },
];
KIT.AMELIOS = AMELIOS;
lieu('garage', {
  titre: 'Garage Vasseur', ambiance: 'Un compresseur goutte encore. Quelqu\'un est parti sans ses outils.',
  construire(M, p, L) {
    dalle(-22.6, -3.9, -19, 7, { a: 0x47443f, b: 0x403d39, tache: 0x1c1a17 });
    boite(0.25, 0.14, 26, 'crepi', 0x6c6e6b, -3.95, 0.07, -6);
    const hg_ = batiment(L, { x0: -19.5, x1: -11.5, z0: -11.5, z1: -2.5, H: 3.5, porte: [-10.2, -3.8], type: 'tole', mur: 0x5d6e74, bande: 0x6b3a28, sol1: 0x4c4a46, sol2: 0x45433f, toit: 0x6a4a3a });
    dans(hg_.toit, () => ecriteau(['GARAGE VASSEUR'], 5.6, 0.85, -11.28, 3.8, -7, PI / 2, { fond: '#7a2a1c', eclat: 0.55 }));
    // pont elevateur et sa carcasse
    for (const z of [-8.6, -5.6]) { boite(0.28, 2.2, 0.28, 'metal', 0xb8892c, -16.9, 1.1, z); boite(0.28, 2.2, 0.28, 'metal', 0xb8892c, -14.5, 1.1, z); K.col(-17.05, -16.75, z - 0.15, z + 0.15); K.col(-14.65, -14.35, z - 0.15, z + 0.15); }
    epave(-15.7, -7.1, 0.02, 1.3, true);
    etageres(-18.95, -7.0, PI / 2, 3.4, { pieces: 3 });
    etageres(-15.6, -10.95, 0, 3.0, { pieces: 2, balles: 2 });
    caisseButin(-18.4, -3.6, { pieces: 2, planches: 2 });
    barils([[-12.4, -10.7], [-13.1, -10.8]]); pneus(-12.4, -3.4, 3);
    // etabli sous la lampe
    boite(1.9, 0.1, 0.75, 'planches', 0x7a5a38, -13.6, 0.95, -3.1, S, 1); for (const x of [-14.4, -12.8]) boite(0.1, 0.9, 0.6, 'metal', 0x3a3f42, x, 0.45, -3.1); K.col(-14.6, -12.6, -3.5, -2.7);
    for (let i = 0; i < 6; i++) { const o = boite(K.R(0.15, 0.4), K.R(0.07, 0.2), K.R(0.1, 0.3), 'metal', [0x8e3a22, 0x8a8f94, 0x2f4a5e][i % 3], -14.3 + i * 0.3, 1.1, -3.1 + K.R(-0.15, 0.15), S, 0.5); o.rotation.y = K.R(-0.6, 0.6); }
    // ameliorations : chaque piece posee sur ses treteaux, avec son etiquette
    for (const a of AMELIOS) {
      boite(0.9, 0.5, 1.5, 'planches', 0x6b5238, a.x, 0.25, a.z, S, 1); K.col(a.x - 0.5, a.x + 0.5, a.z - 0.78, a.z + 0.78);
      const g = new T.Group(); g.position.set(a.x, 0.52, a.z); S.add(g);
      const acier = K.M(0x9aa2a8, { metalness: 0.7, roughness: 0.35 });
      if (a.id === 'parebuffle') { for (const y of [0.12, 0.42]) K.box(0.1, 0.1, 1.4, acier, 0, y, 0, g); for (const z of [-0.65, -0.22, 0.22, 0.65]) K.box(0.09, 0.55, 0.09, acier, 0, 0.28, z, g); }
      else if (a.id === 'silencieux') { const c = K.cyl(0.17, 0.17, 0.85, 12, K.M(0x7b6a58, { metalness: 0.6, roughness: 0.45 }), 0, 0.2, 0, g); c.rotation.x = PI / 2; const t = K.cyl(0.06, 0.06, 0.5, 8, acier, 0, 0.2, 0.62, g); t.rotation.x = PI / 2; }
      else { boite(0.55, 0.45, 0.95, 'metal', 0x58633a, 0, 0.25, 0, g, 0.8); K.cyl(0.07, 0.07, 0.12, 8, acier, 0, 0.52, 0.25, g); }
      const lab = ecriteau([a.cout + ' PIÈCES'], 0.9, 0.26, a.x + 0.48, 0.3, a.z, PI / 2, { fond: '#e2d3ac', encre: '#241a10', eclat: 0.45 });
      const h = lueur(a.x, 1.1, a.z, 0x7fd0ff, 1.1, 0.9, 0.3);
      point(L, {
        x: a.x + 0.9, z: a.z, r: 1.3, duree: 4.5, bruit: 17, amelio: a,
        texte: () => a.texte + ' (' + a.cout + ' pièces)',
        si: () => ZR.run && ZR.run.veh.type !== 'pied' && !ZR.run.veh.ameliorations.includes(a.id),
        possible: () => ZR.run && ZR.run.sac.pieces >= a.cout, manque: 'Il faut ' + a.cout + ' pièces',
        fait: () => {
          const r = ZR.run; r.sac.pieces -= a.cout; r.veh.ameliorations.push(a.id);
          if (a.id === 'reservoir') r.essenceMax += 20;
          son('clou'); horde([1.5, -24], 2, [a.x, a.z]);
        },
        voir: () => { const fait = ZR.run && ZR.run.veh.ameliorations.includes(a.id); g.visible = !fait; lab.visible = !fait; h.visible = !fait && !!ZR.run && ZR.run.sac.pieces >= a.cout; },
      });
    }
    // le van sous sa bache, a echanger
    const van = utilitaire(-8.3, -13.7, PI / 2 + 0.12, { couleur: 0x3f6f78, filet: 0xd08a3a, long: 4.5 });
    const hv = lueur(-6.4, 1.6, -12.6, 0x7fd0ff, 1.2, 1.0, 0.3);
    point(L, {
      x: -6.6, z: -12.3, r: 2.1, duree: 4, bruit: 20, texte: 'Prendre le van (2 pièces)',
      si: () => ZR.run && ZR.run.veh.type !== 'van', possible: () => ZR.run.sac.pieces >= 2, manque: 'Il faut 2 pièces',
      fait: () => { const r = ZR.run; r.sac.pieces -= 2; r.veh.type = 'van'; r.veh.etat = 100; r.essenceMax += 10; son('moteur_demarre'); horde([1.5, -26], 3, [-6.6, -12.3]); dire('Le moteur tousse. Ils ont entendu.'); },
      voir: u => { van.visible = !u; hv.visible = !u; },
    });
    point(L, {
      x: 0.6, z: 6.2, r: 3.4, duree: 4, bruit: 14, texte: 'Réparer le véhicule (1 pièce)',
      si: () => ZR.run && ZR.run.veh.type !== 'pied' && ZR.run.veh.etat < 70 && ZR.run.sac.pieces >= 1,
      encore: true, fait: () => { ZR.run.sac.pieces--; ZR.run.veh.etat = Math.min(100, ZR.run.veh.etat + 45); son('clou'); },
    });
    // la casse derriere
    epave(-19.4, -15.6, 1.45); epave(-19.5, -15.5, 1.55, 1.25, true); epave(-13.8, -16.4, 1.7); epave(-21, 2.2, 0.4);
    pneus(-16.6, -13.6, 4); pneus(-17.4, -14.3, 3); pneus(-11.2, -17, 3); obj(5, -10.4, -15.6, 0.5, -1); obj(5, -16, 0.6, 0.45);
    barils([[-11.2, -1.4], [-11.9, -0.9]]); barilCouche(-12.8, -0.8, 0.5);
    siphon(L, -10.4, -0.9, 7, { hx: -11.4, hz: -1.2, hy: 1.2, texte: 'Siphonner le fût', r: 1.6 });
    jerrican(-16.4, -12.5, 0.4); siphon(L, -16.4, -12.4, 6, { texte: 'Prendre le jerrican', duree: 1.2, bruit: 4, r: 1.5 });
    siphon(L, -19.6, 0.9, 5, { r: 1.9, hx: -20.4, hz: 1.9, hy: 1.3 });
    taches([[-9.5, -4.5, 6], [-12.5, -6.8, 7, 2.6], [-7.2, -10, 6], [-15, 1, 7], [-5.8, -3.2, 4, 0.7], [-8.4, -0.6, 5, 0.6]]);
    debris(-18.5, -12.2, -10.4, -3.4, 12); debris(-11, -5, -16, 4, 8);
    cadavre(-6.4, -8.2, 2.1, 1);
    cloture(-22.4, -18.6, -4.6, -18.6); cloture(-22.6, -18.4, -22.6, -8);
    // lumieres : baladeuse chaude dedans, projecteur froid sur la cour
    L.lampe = lumiere(-14, 2.9, -6.2, 0xffb066, 21, 13);
    dans(hg_.toit, () => K.box(0.18, 0.12, 0.18, K.E(0xffd29a, 0xffb060, 3), -14, 3.1, -6.2, S, false)); // accrochee au toit : sans lui, un bloc blanc flottant
    K.pool(0xffa24a, 7, 8, 0.1, -14.6, -6.8); K.pool(0xffa24a, 4.5, 4, 0.14, -9.8, -6.4);
    lampadaire(-6, -11.2, 0xcfe4ff, 4.6, -0.9);
    lumiere(-7.4, 3.9, -10.2, 0xcfe4ff, 20, 13);
    dans(hg_.devant, () => lanterne(-11.1, 2.5, -3.5)); K.pool(0xffa24a, 3, 3, 0.16, -10.3, -3.4);
    L.zdef.push([-14, -4.5, [[-17, -4], [-13, -9]]], [-6, -15.5, [[-11, -14], [-5, -10]]], [-17.5, 3, [[-12, 4], [-19, -1]]], [-20.5, -11.5, [[-21, -3], [-18, -13]]], [1.5, -17, [[-1, -9], [2, -22]]]);
  },
  maj(dt, t, L) { if (L.lampe) L.lampe.intensity = 21 + Math.sin(t * 11) * 1.5 + (Math.sin(t * 47) > 0.96 ? -12 : 0); },
});

// ================================================================ 2. LA FERME : planches et vivres. La grange est pleine de dormeurs.
lieu('ferme', {
  titre: 'Ferme des Aulnes', ambiance: 'La grange est fermée de l\'extérieur. Quelque chose respire dedans.',
  acces: q => !ZR.etatLieu.u[0] && q[0] < -11.5 && q[0] > -19.8 && q[1] > -12.2 && q[1] < -2.8 ? [-10.5, -7.5] : null,
  construire(M, p, L) {
    dalle(-22.8, -4.4, -20, 8, { a: 0x4a3c2a, b: 0x423525, tache: 0x2a2116, img: 'sol', base: 0.5 });
    const gr = batiment(L, { x0: -19.5, x1: -11.5, z0: -12, z1: -3, H: 3.3, porte: [-9.3, -5.7], type: 'planches', mur: 0x7d3426, bande: 0x4a2a1e, sol1: 0x5a4630, sol2: 0x4f3e2a, toit: 0x55504a, pignon: 1.9 });
    // encadrement peint clair de la grande porte
    for (const z of [-9.4, -5.6]) boite(0.1, 3.0, 0.18, 'planches', 0xcbbd9c, -11.33, 1.5, z, gr.devant, 1);
    boite(0.1, 0.2, 4.0, 'planches', 0xcbbd9c, -11.33, 3.0, -7.5, gr.devant, 1);
    const portes = [-1, 1].map(s => {
      const g = new T.Group(); g.position.set(-11.35, 0, -7.5 + s * 0.9); gr.devant.add(g);
      boite(0.12, 2.9, 1.8, 'planches', 0x8a4030, 0, 1.45, 0, g, 1.3);
      for (const r of [-1, 1]) { const b = boite(0.06, 0.15, 3.1, 'planches', 0xcbbd9c, 0.09, 1.45, 0, g, 1); b.rotation.x = r * 1.02; }
      return g;
    });
    const nc = K.COL.length; K.col(-11.65, -11.2, -9.3, -5.7); const verrou = K.COL[nc];
    point(L, {
      x: -10.5, z: -7.5, r: 1.9, duree: 1.8, bruit: 10, texte: 'Ouvrir la grange',
      fait: () => {
        son('porte'); dire('Ils se réveillent');
        const liste = [[-16.8, -5.2], [-17.6, -9.4], [-14.4, -10.4], [-15.6, -7.4], [-13.4, -4.4]].slice(0, 2 + ((p.danger || 1)));
        peupler(liste.map(([x, z], i) => ({ x, z, type: i % 2 ? 'trainard' : 'errant', path: [[x, z], [-10, -7.5], [x + 1, z + 1]] })));
      },
      voir: u => {
        portes[0].position.z = u ? -10.6 : -8.4; portes[1].position.z = u ? -4.4 : -6.6; portes.forEach(g => g.position.x = u ? -11.15 : -11.35);
        const i = K.COL.indexOf(verrou); if (u && i >= 0) K.COL.splice(i, 1);
      },
    });
    const pancarte = ecriteau(['NE PAS OUVRIR'], 2.4, 0.5, -11.2, 2.35, -7.5, PI / 2, { fond: '#d9cba6', encre: '#8a1f14' });
    point(L, { x: 999, z: 999, r: 0, si: () => false, voir: () => { pancarte.visible = !ZR.etatLieu.u[0]; } });
    // dedans : le gros lot
    etageres(-18.95, -7.5, PI / 2, 3.4, { planches: 4, vivres: 2 });
    etageres(-15.4, -11.45, 0, 2.6, { balles: 4, essence: 5 });
    caisseButin(-17.8, -4.0, { vivres: 2, bandages: 1 });
    bottes(-13.2, -11.2, 0.1, true); bottes(-17.6, -11.0, -0.2); bottes(-13.0, -3.8, 0.3, true);
    debris(-18.5, -12.5, -11, -4, 10);
    // la cour : tracteur, puits, epouvantail, foin, bois coupe
    tracteur(-8.2, -13.6, 1.25);
    siphon(L, -6.7, -12.6, 8, { texte: 'Siphonner le tracteur', hx: -7.4, hz: -12.9, hy: 1.5, r: 1.9 });
    bottes(-10.4, -15.4, 0.8, true); bottes(-9.1, -16.4, 0.5); bottes(-8.6, -0.7, -0.4, true); bottes(-10.0, -1.4, 0.2);
    // tas de planches
    const tas = (x, z, butin) => { for (let i = 0; i < 7; i++) { const b = boite(0.24, 0.09, 1.9, 'planchesH', 0x8a6a44, x + (i % 3) * 0.27 - 0.27 + K.R(-0.04, 0.04), 0.1 + Math.floor(i / 3) * 0.11, z + K.R(-0.12, 0.12), S, 1); b.rotation.y = K.R(-0.12, 0.12); } K.col(x - 0.45, x + 0.45, z - 1, z + 1); cache(x, z, PI / 2, butin, { y: 0.8 }); };
    tas(-6.6, -4.8, { planches: 4 }); tas(-14.6, 1.2, { planches: 3 });
    caisseButin(-9.6, -10.9, { vivres: 1, planches: 1 });
    // puits
    K.cyl(0.7, 0.75, 0.75, 12, peinture('brique', 0x77726a), -18.6, 0.38, 1.4, S); K.cyl(0.55, 0.55, 0.05, 12, K.M(0x05070a, { roughness: 0.2 }), -18.6, 0.77, 1.4, S); K.col(-19.3, -17.9, 0.7, 2.1);
    for (const s of [-1, 1]) boite(0.12, 1.6, 0.12, 'planches', 0x5c452e, -18.6, 1.4, 1.4 + s * 0.65, S, 1);
    boite(0.8, 0.1, 1.7, 'planches', 0x5c452e, -18.6, 2.25, 1.4, S, 1);
    // epouvantail
    { const x = -7.3, z = -8.6; boite(0.12, 2.0, 0.12, 'planches', 0x4a3a28, x, 1.0, z, S, 1); boite(0.1, 0.1, 1.4, 'planches', 0x4a3a28, x, 1.5, z, S, 1); boite(0.35, 0.75, 0.55, 'toile', 0x4a5066, x, 1.35, z, S, 0.7); K.mesh(new T.IcosahedronGeometry(0.24, 0), peinture('toile', 0xb09a68), x, 2.02, z, S); K.cyl(0.04, 0.34, 0.3, 8, K.M(0x2a2018), x, 2.27, z, S); K.col(x - 0.15, x + 0.15, z - 0.15, z + 0.15); }
    jerrican(-21.2, -1.0, 0.3); siphon(L, -21.2, -1.0, 6, { texte: 'Prendre le jerrican', duree: 1.2, bruit: 4, r: 1.5 });
    barils([[-12.1, -13.2], [-12.8, -13.6]]); sacs(-20.8, -5.2, 3); caisse(-12.2, -1.6, 0.6); obj(5, -15.6, -14.8, 0.45);
    cloture(-22.6, -19.6, -4.8, -19.6); cloture(-22.6, -19.4, -22.6, 7); cloture(-22.4, 6.8, -10, 6.8); cloture(-4.6, -19.4, -4.6, -15.5); cloture(-4.6, -9.6, -4.6, -7.4);
    cadavre(-9.4, -3.7, 0.7, 0); cadavre(-13.4, -15.6, 3.5, 2);
    taches([[-9.2, -7.6, 1, 2.4], [-7, -11, 6], [-12, 2.8, 7]]);
    dans(gr.devant, () => lanterne(-11.05, 2.9, -5.2)); K.pool(0xffa850, 5, 5.5, 0.2, -9.7, -7.2);
    lumiere(-10.2, 2.8, -6.6, 0xffa850, 17, 12);
    L.dedans = lumiere(gr.xm - 0.5, 2.7, gr.zm, 0xffb86a, 12, 11);
    lampadaire(-5.6, -14.6, 0xffd9a0, 4.2, -0.9); K.pool(0xaabfe0, 9, 9, 0.07, -8, -12);
    L.zdef.push([-7.8, -6.2, [[-8, -2.4], [-6, -10]]], [-14.5, -16.5, [[-9, -17.5], [-19, -16]]], [-16.5, 3.4, [[-10, 3.8], [-20, 4.6]]], [-21, -10, [[-21, -15], [-21, -3]]]);
  },
  maj(dt, t, L) { if (L.dedans) L.dedans.intensity = 12 + Math.sin(t * 8) * 0.8; },
});

// ================================================================ 3. LE VILLAGE : superette, et des voitures avec une alarme (diversion !)
function facade(x, z, w, h, couleur, fenetres, rot) {
  const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = rot || 0; S.add(g);
  boite(w, h, 2.2, 'brique', couleur, 0, h / 2, 0, g, 2.2);
  const sh = new T.Shape([new T.Vector2(-w / 2 - 0.25, 0), new T.Vector2(w / 2 + 0.25, 0), new T.Vector2(0, 1.5)]);
  const eg = new T.ExtrudeGeometry(sh, { depth: 2.5, bevelEnabled: false }); eg.translate(0, 0, -1.25);
  K.mesh(eg, K.M(0x2e2a2c), 0, h, 0, g);
  fenetres.forEach(([fx, fy, allumee]) => {
    boite(0.95, 1.1, 0.08, 'planches', 0x3a2c20, fx, fy, 1.13, g, 1);
    K.box(0.75, 0.9, 0.04, allumee ? K.E(0x6a4a20, 0xffb45a, 1.1) : K.M(0x0e141c, { roughness: 0.2, metalness: 0.5 }), fx, fy, 1.18, g, false);
    K.box(0.05, 0.9, 0.05, K.M(0x241a12), fx, fy, 1.21, g, false); K.box(0.75, 0.05, 0.05, K.M(0x241a12), fx, fy, 1.21, g, false);
  });
  boite(0.95, 1.9, 0.08, 'planches', 0x4a3522, 0, 0.95, 1.13, g, 1);
  g.updateMatrixWorld(true); K.colAround(g, w / 2, 1.15);
}
function voitureAlarme(L, x, z, rot, butin, piegee) {
  epave(x, z, rot);
  const feux = [-1, 1].map(s => lueur(x + Math.sin(rot) * 2.1 + Math.cos(rot) * 0.65 * s, 0.85, z + Math.cos(rot) * 2.1 - Math.sin(rot) * 0.65 * s, 0xffa020, 1.5, 1.1, 0));
  const diode = lueur(x, 1.55, z, 0xff2a1a, 0.45, 0.45, 0.9);
  // le coffre : butin, mais sur la voiture piegee l'alarme part
  const bx = x - Math.sin(rot) * 2.75, bz = z - Math.cos(rot) * 2.75;
  siphon(L, bx, bz, butin, { texte: piegee ? 'Siphonner (voyant allumé…)' : 'Siphonner la voiture', r: 1.5, hx: x - Math.sin(rot) * 2.2, hz: z - Math.cos(rot) * 2.2, hy: 1.0, fait: piegee ? () => alarme(x, z) : null });
  const sx = x + Math.cos(rot) * 1.6, sz = z - Math.sin(rot) * 1.6;
  if (piegee) point(L, { x: sx, z: sz, r: 1.4, duree: 0.7, texte: 'Déclencher l\'alarme', diversion: true, si: () => ZR.etatLieu.al <= 0, encore: false, fait: () => alarme(x, z, 20) });
  const maj = (u, t, E_) => {
    const on = E_.al > 0 && Math.hypot(E_.ax - x, E_.az - z) < 0.5;
    feux.forEach(f => f.material.opacity = on && Math.sin(t * 14) > 0 ? 0.95 : 0);
    diode.visible = !!piegee && (on || Math.sin(t * 5) > 0.3);
  };
  point(L, { x: 999, z: 999, r: 0, si: () => false, voir: maj });
}
lieu('village', {
  titre: 'Saint-Orme', ambiance: 'Les volets sont cloués. Sur une voiture, un voyant clignote encore.',
  construire(M, p, L) {
    dalle(-22.8, -3.9, -19.5, 8, { a: 0x45474b, b: 0x3e4044, tache: 0x222427 });
    boite(0.25, 0.14, 27.5, 'crepi', 0x6c6e6b, -3.95, 0.07, -5.8);
    const b = batiment(L, { x0: -19, x1: -11.5, z0: -11.5, z1: -2.5, H: 3.3, porte: [-8.2, -5.8], vitrine: true, mur: 0xb0a284, bande: 0x2e5a46 });
    dans(b.toit, () => {
      ecriteau(['SUPÉRETTE'], 5.0, 0.8, -11.25, 3.55, -7, PI / 2, { fond: '#1f4d38', eclat: 0.75 });
      const au = boite(1.2, 0.07, 8.6, 'toile', 0x2e6a4e, -10.9, 2.6, -7, S, 1); au.rotation.z = -0.3;
    });
    etageres(-18.4, -7.0, PI / 2, 3.6, { vivres: 2, essence: 4 });
    etageres(-15.2, -10.9, 0, 3.2, { bandages: 1, balles: 3 });
    etageres(-14.7, -5.2, PI, 2.4, { planches: 2, vivres: 1 });
    { const c = K.bloc({ front: 'd_etageres_2', H: 1.43, W: 1.8, D: 0.72, rows: 28, dz: v => v > 0.62 ? 0.5 : 1 }, S, -13.2, 0, -3.3, PI); K.blob(2.0, 1.0, 0.55, c); K.col(-14.1, -12.3, -3.7, -2.9); }
    for (const x of [-17.9, -16.7]) { const f = K.bloc({ front: 'd_etageres_3', H: 2.0, W: 1.19, D: 0.6, rows: 24 }, S, x, 0, -3.0, PI); K.blob(1.3, 0.8, 0.55, f); }
    K.col(-18.5, -16.1, -3.35, -2.65);
    debris(-18, -12, -10.5, -3.8, 22);
    obj(8, -9.6, -4.3, 0.85); obj(8, -9.2, -9.9, 0.8, -1); sacs(-10.6, -12.6, 2);
    // les maisons
    facade(-17.6, -16.6, 4.6, 3.8, 0x7a4a38, [[-1.4, 2.4, false], [1.4, 2.4, true], [-1.4, 0.95, false]]);
    facade(-12.0, -17.2, 4.2, 4.4, 0x6d665a, [[-1.2, 3.1, false], [1.2, 3.1, false], [1.3, 1.1, false]]);
    facade(-21.6, 1.6, 4.4, 3.6, 0x5d6470, [[-1.3, 2.3, true], [1.3, 2.3, false], [1.4, 0.9, false]], PI / 2);
    facade(-6.6, -17.4, 3.4, 3.4, 0x6a3a32, [[-0.9, 2.2, false], [0.9, 2.2, false]]);
    // abri-bus et banc
    for (const z of [-0.4, -2.2]) boite(0.1, 2.3, 0.1, 'metal', 0x3a4648, -9.9, 1.15, z);
    boite(1.1, 0.09, 2.3, 'metal', 0x3a4648, -9.5, 2.32, -1.3); boite(0.06, 1.3, 1.8, 'metal', 0x4a5a5c, -9.98, 1.2, -1.3);
    boite(0.45, 0.1, 1.6, 'planches', 0x7a5a38, -9.6, 0.5, -1.3, S, 1); K.col(-10.1, -9.3, -2.3, -0.3);
    voitureAlarme(L, -7.4, -13.2, 0.35, 7, true);
    voitureAlarme(L, -10.8, 3.9, 1.75, 5, false);
    epave(-19.8, -13.0, -0.7);
    siphon(L, -17.8, -13.0, 4, { r: 1.7, hx: -18.7, hz: -12.9, hy: 1.1 });
    barils([[-11.4, -13.9]]); caisse(-12.3, -13.7, 0.65); barilCouche(-20.9, -9.4, 1.3);
    caisseButin(-15.4, 0.3, { balles: 2, vivres: 1 });
    taches([[-8.5, -7, 6], [-6.5, -4.4, 4, 0.7], [-9.5, -11.4, 7, 2.6], [-13, 1.2, 6], [-7.2, 4.6, 5, 0.7]]);
    cadavre(-8.9, -7.9, 4.2, 0); cadavre(-16, -13.9, 1.1, 1);
    L.neon = lumiere(-14.8, 2.7, -7, 0xffb872, 19, 13);
    dans(b.toit, () => K.box(0.18, 0.12, 0.18, K.E(0xffd29a, 0xffb060, 3), -14.8, 3.0, -7, S, false));
    K.pool(0xffa24a, 4.5, 3.4, 0.17, -9.8, -7, PI / 2); K.pool(0xff9a40, 7, 6, 0.08, -15, -7);
    lampadaire(-6.2, -10.4, 0xffcf8a, 4.6, -1.0);
    lumiere(-7.6, 4.1, -10.4, 0xffcf8a, 22, 13);
    L.zdef.push([-14.5, -9, [[-16.5, -8], [-13, -4.5]]], [-9, -14.8, [[-15, -14.4], [-5.5, -11]]], [-16, 2.5, [[-8, 4.4], [-18, -1]]], [1.2, -14, [[-2, -6], [2, -22]]], [-20.8, -6, [[-21, -11], [-21, -3]]]);
  },
  maj(dt, t, L) { if (L.neon) L.neon.intensity = 19 + Math.sin(t * 9) + (Math.sin(t * 61) > 0.97 ? -9 : 0); },
});

// ================================================================ 4. LA CLINIQUE : des soins. Forcer la reserve declenche l'alarme.
function lit(x, z, rot) {
  const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = rot; S.add(g);
  boite(0.85, 0.12, 1.9, 'metal', 0x8d979a, 0, 0.55, 0, g); boite(0.75, 0.16, 1.75, 'toile', 0xc4c9c0, 0, 0.69, 0, g);
  boite(0.6, 0.14, 0.4, 'toile', 0xe0e2da, 0, 0.8, -0.62, g, 0.6);
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) K.cyl(0.035, 0.035, 0.55, 5, K.M(0x6d767a, { metalness: 0.5 }), a * 0.36, 0.27, b * 0.85, g);
  K.blob(1.2, 2.2, 0.45, g); g.updateMatrixWorld(true); K.colAround(g, 0.45, 0.97);
}
function croix(x, y, z, t) { const m = K.E(0x7a1510, 0xff3a28, 1.6); K.box(0.12, t, t * 0.32, m, x, y, z, S, false); K.box(0.12, t * 0.32, t, m, x, y, z, S, false); return lueur(x + 0.2, y, z, 0xff3020, t * 2.4, t * 2.4, 0.35); }
lieu('clinique', {
  titre: 'Clinique Sainte-Aude', ambiance: 'Les brancards sont restés dehors. La réserve a encore du courant.',
  construire(M, p, L) {
    dalle(-22.8, -3.9, -19, 7, { a: 0x4c514f, b: 0x454a48, tache: 0x262a28 });
    boite(0.25, 0.14, 26, 'crepi', 0x6c6e6b, -3.95, 0.07, -6);
    const cl = batiment(L, { x0: -19.5, x1: -11.5, z0: -13, z1: -2.5, H: 3.4, porte: [-9, -6.4], vitrine: true, mur: 0xc3c8bc, bande: 0x3f6a60, sol1: 0x9aa49c, sol2: 0x7d8880 });
    dans(cl.toit, () => {
      ecriteau(['CLINIQUE'], 3.8, 0.75, -11.25, 3.62, -9.3, PI / 2, { fond: '#d8dccd', encre: '#1c3a34' });
      L.croix = croix(-11.2, 3.75, -5.2, 1.15);
    });
    lit(-17.8, -11.3, PI / 2); lit(-17.8, -4.1, PI / 2); lit(-14.2, -4.1, PI / 2);
    etageres(-18.95, -7.6, PI / 2, 3.2, { bandages: 2, vivres: 1 });
    etageres(-14.4, -12.45, 0, 3.0, { bandages: 1, essence: 4 });
    // la reserve sous alarme : le gros lot
    boite(1.7, 2.0, 0.6, 'metal', 0xd5d8d0, -16.6, 1.0, -8.6); K.col(-17.5, -15.7, -8.95, -8.25);
    K.box(0.55, 0.17, 0.05, K.E(0x7a1510, 0xff3a28, 1.4), -16.6, 1.4, -8.27, S, false); K.box(0.17, 0.55, 0.05, K.E(0x7a1510, 0xff3a28, 1.4), -16.6, 1.4, -8.27, S, false);
    const hr = lueur(-16.6, 2.3, -8.4, 0xffcf7a, 0.9, 0.9, 0.35);
    point(L, { x: -16.6, z: -7.5, r: 1.3, duree: 4.2, bruit: 9, texte: 'Forcer la réserve', donne: { bandages: 3, balles: 3 }, fait: () => { alarme(-16.6, -8.4, 16); horde([1.5, -24], 3, [-11, -7.7]); horde([2, 14], 2, [-11, -7.7]); }, voir: u => { hr.visible = !u; } });
    debris(-18.5, -12.2, -12, -3.6, 18);
    cadavre(-13.2, -10.6, 0.3, 2);
    // dehors : l'ambulance, la tente de tri, les sacs
    utilitaire(-7.7, -11.9, 0.28, { couleur: 0xd8d6cc, filet: 0xb02a20, long: 4.7 });
    L.gyro = lueur(-7.25, 2.75, -10.5, 0x3a7aff, 2.2, 1.6, 0.6);
    K.box(0.48, 0.1, 0.2, K.E(0x0c2040, 0x2a62d8, 1.1), -7.25, 2.65, -10.5, S, false);
    siphon(L, -7.0, -8.7, 8, { texte: 'Siphonner l\'ambulance', r: 1.8, hx: -7.2, hz: -9.4, hy: 1.1 });
    tente(-16.6, -16.4, 0.15, 0x7d8a7a);
    for (let i = 0; i < 5; i++) { const x = -12.8 + i * 0.95, s = boite(0.55, 0.28, 1.65, 'toile', 0x1d2022, x, 0.17, -16.4 + K.R(-0.2, 0.2), S, 1); s.rotation.y = K.R(-0.15, 0.15); }
    K.col(-13.1, -8.7, -17.3, -15.5);
    lit(-8.6, -3.2, 0.6); lit(-9.6, -0.8, 1.9);
    caisseButin(-14.2, 0.2, { vivres: 1, essence: 4, planches: 2 });
    jerrican(-19.8, 0.8, 0.8); siphon(L, -19.8, 0.8, 5, { texte: 'Prendre le jerrican', duree: 1.2, bruit: 4, r: 1.5 });
    barils([[-18.8, 0.4]]); sacs(-10.7, -14.2, 3); epave(-21, -8, 0.15); epave(-19, 4.2, 1.4);
    cloture(-22.6, -18.6, -4.8, -18.6); cloture(-22.6, -18.4, -22.6, -12);
    taches([[-9.4, -6.2, 1, 2.2], [-8.2, -7.6, 4, 0.7], [-10.2, -9.8, 0, 1.6], [-6, -3, 5, 0.6], [-12.6, 1.4, 7]]);
    cadavre(-9.8, -5.2, 2.6, 0);
    L.neon = lumiere(-15, 2.9, -7.7, 0xcff2e4, 17, 13);
    dans(cl.toit, () => K.box(1.6, 0.07, 0.22, K.E(0xe8fff4, 0xbfffe4, 1.8), -15, 3.15, -7.7, S, false));
    K.pool(0xbfeedd, 7, 8, 0.1, -15, -7.7); K.pool(0xbfeedd, 4.5, 3.4, 0.18, -9.8, -7.7, PI / 2);
    L.rouge = lumiere(-10, 3.2, -5.4, 0xff5a40, 12, 10);
    lampadaire(-5.4, -7.0, 0xcfe4ff, 4.4, -0.8); K.pool(0xbcd8ff, 8, 8, 0.1, -8, -9.5);
    lumiere(-5.8, 3.7, -9.5, 0xcfe4ff, 15, 12);
    L.zdef.push([-13.5, -9.5, [[-15, -10.4], [-13, -5.4]]], [-10.5, -13.5, [[-6, -15], [-12, -13]]], [-17, 3, [[-10, 2.6], [-20, 3]]], [-21, -15, [[-21, -4], [-20, -16]]], [1, -16, [[-2, -8], [2, -22]]]);
  },
  maj(dt, t, L) {
    const al = ZR.etatLieu.al > 0;
    if (L.rouge) L.rouge.intensity = al ? (Math.sin(t * 9) > 0 ? 40 : 3) : 11 + Math.sin(t * 2) * 2;
    if (L.neon) L.neon.intensity = 17 + (Math.sin(t * 31) > 0.9 ? -11 : 0);
    if (L.gyro) L.gyro.material.opacity = 0.25 + Math.max(0, Math.sin(t * 5)) * 0.5;
    if (L.croix) L.croix.material.opacity = 0.3 + Math.sin(t * 3) * 0.08;
  },
});

// ================================================================ 5. LE BARRAGE : la herse barre la route. Le groupe electrogene est tres bruyant.
const HERSE_T = 40;
const seul = () => K.joueurs().length < 2; // seul : moins long, moins nombreux (personne pour couvrir son dos)
lieu('barrage', {
  titre: 'Le barrage', ambiance: 'La herse est baissée. Le groupe électrogène fera un vacarme.',
  ferme: () => ZR.etatLieu.ph < 2,
  sansHorde: true,
  panneau: [-5.55, 3.9],
  construire(M, p, L) {
    dalle(-22.8, -3.9, -17, 8, { a: 0x454640, b: 0x3e3f3a, tache: 0x22231e });
    const Z0 = -6.6;
    // piliers beton, portique, herse qui monte
    for (const x of [-3.95, 4.25]) { boite(0.75, 4.9, 0.9, 'crepi', 0x80807a, x, 2.45, Z0); K.col(x - 0.4, x + 0.4, Z0 - 0.45, Z0 + 0.45); for (let i = 0; i < 4; i++) boite(0.77, 0.2, 0.92, 'metal', i % 2 ? 0x1c1c1c : 0xc89a1e, x, 0.35 + i * 0.2, Z0, S, 0.8); }
    boite(9.0, 0.45, 0.55, 'metal', 0x50553c, 0.15, 4.95, Z0);
    ecriteau(['HALTE · ZONE FERMÉE'], 4.6, 0.7, 0.15, 5.55, Z0 + 0.3, 0, { fond: '#d6b23a', encre: '#17130a' });
    const herse = new T.Group(); herse.position.set(0.15, 0, Z0); S.add(herse);
    for (let i = 0; i < 13; i++) { boite(0.11, 2.9, 0.11, 'metal', 0x6d7466, -3.55 + i * 0.592, 1.5, 0, herse, 1); const pt = K.mesh(new T.ConeGeometry(0.09, 0.24, 6), K.M(0x8a8f84, { metalness: 0.6 }), -3.55 + i * 0.592, 3.07, 0, herse); void pt; }
    for (const y of [0.5, 1.55, 2.6]) boite(7.35, 0.16, 0.16, 'metal', y === 1.55 ? 0xb89022 : 0x5a6054, 0, y, 0, herse, 1);
    const nc = K.COL.length; K.col(-3.6, 3.9, Z0 - 0.25, Z0 + 0.25); const barre = K.COL[nc];
    const gyros = [lueur(-3.95, 5.15, Z0 + 0.4, 0xffa020, 2.2, 1.8, 0.2), lueur(4.25, 5.15, Z0 + 0.4, 0xffa020, 2.2, 1.8, 0.2)];
    K.col(4.6, 5.2, Z0 - 0.4, Z0 + 0.4);
    // murets, sacs de sable, barbeles vers la foret
    for (let x = -5.4; x > -13; x -= 1.7) { const b = boite(1.55, 0.85, 0.55, 'crepi', 0x77766c, x, 0.43, Z0 + K.R(-0.25, 0.25)); b.rotation.y = K.R(-0.12, 0.12); K.colAround(b, 0.78, 0.28); }
    for (let x = -13.4; x > -22.5; x -= 1.5) { boite(0.1, 1.6, 0.1, 'metal', 0x4a4e44, x, 0.8, Z0, S, 1); for (const y of [0.55, 0.95, 1.4]) { const f = boite(1.55, 0.03, 0.03, 'metal', 0x8a8f94, x - 0.75, y, Z0 + K.R(-0.05, 0.05), S, 1); f.rotation.z = K.R(-0.1, 0.1); } }
    K.col(-22.8, -13.2, Z0 - 0.2, Z0 + 0.2);
    sacsDeSable(-9.6, -3.5, -9.6, -0.9, 3); sacsDeSable(-12.0, -0.4, -9.9, -0.4, 3); sacsDeSable(-4.5, -8.4, -7.4, -8.4, 4);
    // le groupe electrogene
    const G = new T.Group(); G.position.set(-7.0, 0, -3.6); S.add(G);
    boite(1.7, 0.18, 1.0, 'metal', 0x25282a, 0, 0.12, 0, G, 1);
    boite(1.35, 0.8, 0.85, 'metal', 0xb8901f, -0.1, 0.62, 0, G, 1);
    boite(0.45, 0.55, 0.9, 'metal', 0x2d3134, 0.65, 0.5, 0, G, 1);
    K.cyl(0.07, 0.07, 0.7, 8, K.M(0x1c1c1c, { metalness: 0.5 }), -0.55, 1.35, -0.2, G);
    const voyant = K.box(0.14, 0.14, 0.05, K.E(0x501008, 0xff2a10, 2), 0.1, 0.82, 0.45, G, false);
    ecriteau(['GROUPE'], 0.85, 0.22, -7.25, 0.5, -3.16, 0, { fond: '#1a1c1e', encre: '#ffd34a' });
    K.blob(2.2, 1.5, 0.55, G); K.col(-7.9, -6.1, -4.15, -3.05);
    { const c = new T.CatmullRomCurve3([new T.Vector3(-6.2, 0.1, -3.8), new T.Vector3(-5.2, 0.07, -4.8), new T.Vector3(-4.4, 0.07, -5.6), new T.Vector3(-4.0, 0.6, -6.1)]); K.mesh(new T.TubeGeometry(c, 20, 0.05, 5), K.M(0x0c0c0c), 0, 0, 0, S); }
    const hg = lueur(-7.0, 1.5, -3.4, 0xff9a40, 1.4, 1.1, 0.4);
    point(L, {
      x: -7.0, z: -2.6, r: 1.6, duree: 1.6, texte: 'Démarrer le groupe', gen: true,
      fait: () => { const E_ = ZR.etatLieu; E_.ph = 1; E_.t = E_.d = seul() ? 32 : HERSE_T; E_.vague = 0; son('moteur_demarre'); dire('Tenez ' + E_.d + ' secondes'); },
      voir: (u, t, E_) => {
        hg.visible = E_.ph === 0;
        voyant.material.emissive.setHex(E_.ph === 0 ? 0xff2a10 : 0x40ff40);
        const k = E_.ph === 0 ? 0 : E_.ph === 1 ? 1 - E_.t / (E_.d || HERSE_T) : 1;
        herse.position.y = k * 3.65 + (E_.ph === 1 ? Math.sin(t * 40) * 0.012 : 0);
        G.position.x = -7.0 + (E_.ph === 1 ? Math.sin(t * 53) * 0.018 : 0);
        gyros.forEach((g, i) => g.material.opacity = E_.ph === 1 ? (Math.sin(t * 8 + i * 3) > 0 ? 0.9 : 0.1) : E_.ph === 2 ? 0.35 : 0.12);
        const j = K.COL.indexOf(barre); if (E_.ph === 2 && j >= 0) K.COL.splice(j, 1);
        if (L.proj) L.proj.intensity = E_.ph === 0 ? 7 : 34;
      },
    });
    // camp militaire abandonne
    utilitaire(-13.6, -12.0, 1.25, { couleur: 0x4f5a34, bache: 0x6b6a42, long: 5.4 });
    tente(-15.2, 1.6, 0.9, 0x5d6240); tente(-19.4, -2.8, 0.2, 0x55593a);
    // mirador
    { const x = -11.4, z = -3.2; for (const [a, b] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) { boite(0.16, 3.4, 0.16, 'planches', 0x5c4a34, x + a, 1.7, z + b, S, 1); K.col(x + a - 0.1, x + a + 0.1, z + b - 0.1, z + b + 0.1); } boite(2.1, 0.14, 2.1, 'planches', 0x6b5238, x, 3.4, z, S, 1); for (const s of [-1, 1]) { boite(2.1, 0.55, 0.08, 'planches', 0x5c4a34, x, 3.75, z + s * 1.0, S, 1); boite(0.08, 0.55, 2.1, 'planches', 0x5c4a34, x + s * 1.0, 3.75, z, S, 1); } for (const r of [-1, 1]) { const d = boite(0.08, 2.2, 0.08, 'planches', 0x4a3a28, x + 0.8, 1.6, z, S, 1); d.rotation.x = r * 0.72; } }
    caisseButin(-12.9, -1.9, { balles: 5, bandages: 1 });
    caisseButin(-17.3, -0.9, { essence: 6, balles: 2 });
    caisseButin(-9.3, -9.4, { pieces: 2, essence: 4 });
    jerrican(-10.4, -2.6, 0.4, 0, 0x55603a); jerrican(-10.5, -2.05, -0.2, 0, 0x55603a);
    siphon(L, -8.8, -2.2, 9, { texte: 'Prendre les jerricans', duree: 1.6, bruit: 5, r: 1.4, hx: -10.4, hz: -2.3 });
    barils([[-5.2, -9.6], [-5.9, -10.0], [-17.8, -8.4]]); barilCouche(-6.6, -11.2, 0.6);
    feuDeBaril(L, -9.0, 1.8);
    sacs(-18.8, 4.2, 3); caisse(-12.1, -8.8, 0.8); caisse(-12.0, -8.8, 0.55, 0.8);
    epave(1.7, -10.4, 0.5, -0.04, true); epave(-17.4, -13.6, -0.4);
    cadavre(-5.6, -1.2, 1.4, 1); cadavre(-1.6, -4.6, 3.9, 0); cadavre(-8.8, -12.2, 5.5, 2);
    debris(-14, -4.5, -5.5, 4, 14);
    taches([[-6, -4.6, 7, 2.4], [-1.8, -3.2, 1, 2.0], [1.4, -8.6, 6], [-13, -9.5, 7]]);
    L.proj = lumiere(-5.0, 4.6, -4.4, 0xfff0cc, 7, 17);
    lampadaire(-4.6, -3.2, 0xfff0cc, 4.8, 0.7); K.pool(0xfff0cc, 7, 9, 0.12, -2.6, -4.6);
    L.feu = lumiere(-9.0, 1.8, 1.8, 0xff7a28, 16, 10);
    lumiere(-13.5, 3.2, -9.0, 0x9fc4ff, 12, 12);
    L.zdef.push([-16, -4.6, [[-19, -5], [-13, -2]]], [1.2, -14, [[-2, -10], [2.5, -22]]], [-20, 5, [[-13, 5.4], [-21, 1]]], [-8.5, -15, [[-4.5, -13], [-11, -15.8]]]);
  },
  maj(dt, t, L) {
    if (L.feu) L.feu.intensity = 15 + Math.sin(t * 13) * 2.5 + Math.sin(t * 29) * 1.2;
    const E_ = ZR.etatLieu;
    if (!ZR.hote || E_.ph !== 1) return;
    E_.t = Math.max(0, E_.t - dt);
    E_.tb = (E_.tb || 0) - dt;
    if (E_.tb <= 0) { E_.tb = 1.2; ZR.bruit(-7.0, -3.6, 40, 'groupe'); attirer(-7, -3.6); }
    const vagues = seul() ? [[31, [1.5, 15], 2], [22, [-20, 6], 2], [13, [1.5, 15], 2], [6, [-14, 12], 1]] : [[39, [1.5, 15], 3], [30, [-20, 6], 2], [21, [1.5, 15], 3], [11, [-14, 12], 3]];
    const v = vagues[E_.vague];
    if (v && E_.t <= v[0]) { E_.vague++; horde(v[1], v[2] + (!seul() && (L.params.danger || 2) > 2 ? 1 : 0), [-6.8, -2.6]); son(E_.vague % 2 ? 'horde' : 'galop'); }
    if (E_.t <= 0) { E_.ph = 2; son('corne'); dire('La herse est levée. Partez !', ''); }
  },
  but() {
    const E_ = ZR.etatLieu;
    if (E_.ph === 0) return { t: 'Ouvre le barrage', p: [-7.0, -2.6] };
    if (E_.ph === 1) return { t: 'Tiens bon : la herse monte', p: null };
    return null;
  },
  compteur() { return ZR.etatLieu.ph === 1 ? 'Herse  ' + Math.ceil(ZR.etatLieu.t) + ' s' : null; },
});

// ================================================================ 6. LE QUAI DES SALINES : sonner la cloche, tenir, monter dans la barque
const QUAI_T = 60, BARQUE_FIN = [-20.9, -4];
// l'eau : on aplatit le sol et on cache les arbres du cote de la mer, le temps de ce lieu
let EAU = null;
function ouvrirLaMer() {
  const sauve = { inst: [], vis: [], sol: null };
  const dansLaMer = (x, z) => x < -10 && z > -150 && z < 90;
  const m4 = new T.Matrix4(), pos = new T.Vector3(), q = new T.Quaternion(), sc = new T.Vector3(), zero = new T.Matrix4().makeScale(0, 0, 0);
  S.children.forEach(o => {
    if (o.isInstancedMesh) {
      let touche = null;
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m4); m4.decompose(pos, q, sc); if (dansLaMer(pos.x, pos.z)) { (touche = touche || []).push([i, m4.clone()]); o.setMatrixAt(i, zero); } }
      if (touche) { o.instanceMatrix.needsUpdate = true; sauve.inst.push([o, touche]); }
    } else if (o.isGroup && !o.userData.permanent && o.position.x < -10 && o.children.length && o.children.every(c => c.isMesh && c.geometry.type === 'CylinderGeometry')) { if (o.visible) { o.visible = false; sauve.vis.push(o); } }
    else if (o.isMesh && o.geometry.attributes.position && o.geometry.attributes.position.count === 117600) {
      const p = o.geometry.attributes.position, avant = p.array.slice();
      for (let i = 0; i < p.count; i++) if (p.getX(i) < -9) p.setY(i, -0.6);
      p.needsUpdate = true; sauve.sol = [o, avant];
    }
  });
  EAU = sauve;
}
function fermerLaMer() {
  if (!EAU) return;
  EAU.inst.forEach(([o, l]) => { l.forEach(([i, m]) => o.setMatrixAt(i, m)); o.instanceMatrix.needsUpdate = true; });
  EAU.vis.forEach(o => o.visible = true);
  if (EAU.sol) { const p = EAU.sol[0].geometry.attributes.position; p.array.set(EAU.sol[1]); p.needsUpdate = true; }
  EAU = null;
}
ZR.on('lieuFerme', L => { if (L.nom === 'quai') fermerLaMer(); });
function texEau() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'); g.fillStyle = '#16283a'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 170; i++) {
    const x = K.hash(i, 11) * 256, y = K.hash(i, 12) * 256, w = 8 + K.hash(i, 13) * 34;
    g.strokeStyle = i % 3 ? 'rgba(100,140,170,.38)' : 'rgba(5,12,20,.7)'; g.lineWidth = 1.5 + K.hash(i, 14) * 2;
    g.beginPath(); g.moveTo(x - w / 2, y); g.quadraticCurveTo(x, y - 4, x + w / 2, y); g.stroke();
  }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; return t;
}
// le passeur et les survivants dans la barque (le meme perso en blocs)
const ABORD = []; let PASSEUR = null;
function marin(teinte, accroupi) {
  const st = { pos: new T.Vector3(), yaw: 0, vel: new T.Vector3(), crouch: accroupi, crouchK: accroupi ? 0.9 : 0, phase: 0, action: null, hurt: 0, knock: new T.Vector3(), realSp: 0, pv: 100, pvMax: 100, aTerre: false, cache: false, nAtk: 0 };
  const perso = K.makePerso(st, false, teinte); perso.root.userData.permanent = true;
  return { st, perso };
}
// pose un marin a la place x (le long de la coque) de la barque
function poser(c, b, x, dt) {
  const a = b.rotation.y;
  c.st.pos.set(b.position.x + Math.cos(a) * x, 0.55 + b.position.y, b.position.z - Math.sin(a) * x); c.st.yaw = a - PI / 2;
  c.perso.update(dt); c.perso.weapons.forEach(w => { w.g.visible = false; }); c.perso.root.visible = b.visible;
}
function passagers(E_, b, dt) {
  if (!PASSEUR) PASSEUR = marin(0x5d7288, false);
  poser(PASSEUR, b, 1.25, dt);
  E_.ab.forEach((j, i) => { const c = ABORD[i] || (ABORD[i] = marin(j === 0 ? 0xffc49a : 0x9fc4ff, true)); poser(c, b, -0.7 + i * 0.85, dt); });
}
ZR.on('lieuFerme', () => { ABORD.splice(0).forEach(c => S.remove(c.perso.root)); if (PASSEUR) { S.remove(PASSEUR.perso.root); PASSEUR = null; } });
function barque() {
  const g = new T.Group(); S.add(g);
  const sh = new T.Shape(); sh.moveTo(-2.1, 0); sh.quadraticCurveTo(-1.4, 1.0, 0.2, 0.95); sh.lineTo(1.7, 0.7); sh.lineTo(1.7, -0.7); sh.lineTo(0.2, -0.95); sh.quadraticCurveTo(-1.4, -1.0, -2.1, 0);
  const eg = new T.ExtrudeGeometry(sh, { depth: 0.5, bevelEnabled: false }); eg.rotateX(-PI / 2);
  K.mesh(eg, peinture('planchesH', 0x3f5f6a), 0, 0.05, 0, g);
  const dg = new T.ShapeGeometry(sh); dg.rotateX(-PI / 2); const f = K.mesh(dg, peinture('planches', 0x7a5a38), 0, 0.57, 0, g); f.scale.set(0.86, 1, 0.8);
  for (const s of [-1, 1]) boite(2.4, 0.12, 0.1, 'planches', 0xb8a47c, 0.2, 0.66, s * 0.84, g, 1);
  for (const x of [-0.6, 0.8]) boite(0.28, 0.08, 1.55, 'planches', 0xa08560, x, 0.7, 0, g, 1);
  // la perche du passeur et la lanterne de proue
  const perche = K.cyl(0.03, 0.03, 2.6, 5, K.M(0x6b5238), 1.4, 1.2, 0.55, g); perche.rotation.z = -0.28;
  K.cyl(0.04, 0.04, 1.5, 5, K.M(0x2a1e14), -1.6, 1.25, 0, g);
  lanterne(-1.6, 2.05, 0, g, 0xffd27a);
  const l = new T.PointLight(0xffc870, 14, 9, 1.4); l.position.set(-1.2, 2.2, 0); g.add(l);
  return g;
}
lieu('quai', {
  titre: 'Quai des Salines', ambiance: 'La mer. En face, une lumière. Sonne la cloche : le passeur viendra.',
  voiture: [1.9, 7.5, PI + 0.06], depart: [-2.2, 1.6, -PI / 2 - 0.2], camYaw: 0.82, final: true, sansHorde: true,
  construire(M, p, L) {
    ouvrirLaMer();
    const tx = texEau(); tx.repeat.set(16, 34);
    const eau = new T.Mesh(new T.PlaneGeometry(130, 260), new T.MeshStandardMaterial({ map: tx, emissiveMap: tx, emissive: 0xffffff, emissiveIntensity: 0.3, roughness: 0.25, metalness: 0.35 }));
    eau.rotation.x = -PI / 2; eau.position.set(-74.6, 0.04, -30); eau.receiveShadow = true; S.add(eau); L.eau = tx;
    dalle(-9.6, -3.9, -22, 14, { a: 0x56534a, b: 0x4d4a42, tache: 0x2e2b24 });
    // berge : bordure de pierres et ecume
    for (let z = -22; z < 14; z += 0.85) {
      if (z > -5.6 && z < -2.4) continue;
      const r = K.mesh(new T.DodecahedronGeometry(0.42, 0), K.M(0x5a5d5c), -9.7 + K.R(-0.25, 0.2), 0.12, z, S); r.rotation.set(K.R(0, 3), K.R(0, 3), 0); r.scale.set(K.R(0.7, 1.2), K.R(0.5, 0.9), K.R(0.8, 1.3));
    }
    const ecume = new T.Mesh(new T.PlaneGeometry(0.9, 36), new T.MeshBasicMaterial({ map: K.TEX_SOFT, color: 0x9ab8c8, transparent: true, opacity: 0.25, depthWrite: false })); ecume.rotation.x = -PI / 2; ecume.position.set(-10.4, 0.06, -4); S.add(ecume);
    K.col(-24, -9.7, -29, -5.5); K.col(-24, -9.7, -2.5, 16); K.col(-24, -19.7, -5.5, -2.5);
    K.ZONE.x0 = -20;
    // le ponton
    for (let x = -9.2; x > -19.7; x -= 0.46) { const b = boite(0.4, 0.14, 3.0 + K.R(-0.12, 0.12), 'planches', 0x7d6040, x, 0.13 + K.R(-0.012, 0.012), -4 + K.R(-0.06, 0.06), S, 1.2); b.rotation.y = K.R(-0.03, 0.03); }
    for (let x = -10.4; x > -20; x -= 3.0) for (const s of [-1, 1]) { K.cyl(0.14, 0.17, 1.15, 7, peinture('planches', 0x4a3826), x, 0.45, -4 + s * 1.55, S); K.cyl(0.17, 0.17, 0.12, 7, K.M(0x2a2018), x, 1.02, -4 + s * 1.55, S); }
    for (const x of [-12.2, -16]) lanterne(x, 1.28, -5.55);
    K.pool(0xffb860, 4, 4, 0.2, -12.2, -4.4).position.y = 0.24; K.pool(0xffb860, 4, 4, 0.2, -16, -4.4).position.y = 0.24;
    K.pool(0xffd890, 3.6, 3.6, 0.34, -18.6, -4).position.y = 0.25;
    // la cloche, sous son portique
    const cx = -8.2, cz = -1.2;
    for (const s of [-1, 1]) boite(0.2, 2.9, 0.2, 'planches', 0x5c452e, cx, 1.45, cz + s * 0.75, S, 1);
    boite(0.26, 0.22, 1.95, 'planches', 0x6b5238, cx, 2.92, cz, S, 1);
    const cloche = new T.Group(); cloche.position.set(cx, 2.78, cz); S.add(cloche);
    const bronze = new T.MeshStandardMaterial({ color: 0xb8893a, metalness: 0.75, roughness: 0.32, emissive: 0x3a2808, flatShading: true });
    K.cyl(0.16, 0.42, 0.62, 12, bronze, 0, -0.42, 0, cloche); K.cyl(0.46, 0.46, 0.08, 12, bronze, 0, -0.74, 0, cloche); K.mesh(new T.IcosahedronGeometry(0.1, 0), K.M(0x2a2018), 0, -0.82, 0, cloche);
    K.cyl(0.015, 0.015, 1.1, 4, K.M(0x9b8a62), cx + 0.16, 1.4, cz, S);
    K.col(cx - 0.15, cx + 0.15, cz - 0.9, cz - 0.6); K.col(cx - 0.15, cx + 0.15, cz + 0.6, cz + 0.9);
    const hc = lueur(cx, 2.2, cz, 0xffcf7a, 2.0, 2.0, 0.4);
    ecriteau(['LES SALINES', 'SONNEZ, ON VIENDRA'], 2.3, 0.95, -8.0, 1.5, 0.75, 0.82, { fond: '#d9d0b8', encre: '#1d2b34' });
    boite(0.12, 1.1, 0.12, 'planches', 0x4a3826, -8.05, 0.55, 0.7, S, 1); K.col(-8.2, -7.9, 0.55, 0.85);
    const bq = barque(); bq.position.set(-60, 0, -14); L.barque = bq;
    point(L, {
      x: -7.5, z: -1.2, r: 1.7, duree: 1.4, texte: 'Sonner la cloche', cloche: true,
      fait: () => { const E_ = ZR.etatLieu; E_.ph = 1; E_.t = E_.d = seul() ? 48 : QUAI_T; E_.vague = 0; son('cloche'); ZR.bruit(cx, cz, 70, 'cloche'); dire('Ils arrivent. Tenez bon.'); },
      voir: (u, t, E_) => {
        hc.visible = E_.ph === 0;
        cloche.rotation.x = E_.ph === 1 && ((E_.d || QUAI_T) - E_.t) < 7 ? Math.sin(t * 7) * 0.55 : Math.sin(t * 1.3) * 0.03;
      },
    });
    point(L, {
      x: -18.9, z: -4, r: 1.9, texte: 'Monter dans la barque', duree: 0.8, barque: true, encore: true,
      si: () => ZR.etatLieu.ph === 2 && !ZR.etatLieu.ab.includes(ZR.moi),
      fait: (L_, j) => { const E_ = ZR.etatLieu; if (!E_.ab.includes(j)) E_.ab.push(j); son('butin'); },
    });
    // la cabane du passeur, les filets, les barques echouees
    boite(3.4, 2.6, 3.2, 'planchesH', 0x5a6a70, -6.9, 1.3, -12.6, S, 1.6); K.col(-8.6, -5.2, -14.2, -11);
    for (const s of [-1, 1]) { const t = boite(3.9, 0.14, 2.15, 'tole', 0x7a4a36, -6.9, 3.0, -12.6 + s * 0.9); t.rotation.x = s * 0.45; }
    boite(0.07, 0.92, 1.02, 'planches', 0x3a2c20, -5.18, 1.5, -12.0, S, 1); K.box(0.04, 0.68, 0.78, K.E(0x4a3014, 0xd88a38, 0.75), -5.15, 1.5, -12.0, S, false); // une vraie fenetre, pas un aplat clair
    K.box(0.05, 0.68, 0.06, K.M(0x241a12), -5.13, 1.5, -12.0, S, false); K.box(0.05, 0.06, 0.78, K.M(0x241a12), -5.13, 1.5, -12.0, S, false);
    boite(0.08, 1.9, 0.9, 'planches', 0x4a3522, -5.18, 0.95, -13.3, S, 1);
    K.pool(0xffa850, 3.5, 3.5, 0.2, -4.4, -12);
    caisseButin(-6.2, -9.4, { balles: 4 }); caisseButin(-7.8, 6.6, { bandages: 1, balles: 2 });
    barils([[-8.5, -10.2], [-8.7, -9.4], [-8.4, -7.2]]); barilCouche(-6.0, -17.0, 0.9); sacs(-8.6, 3.6, 3);
    caisse(-8.5, -7.9 - 0.1, 0.6, 0.9); obj(5, -5.4, -7.2, 0.45); obj(5, -7.8, 9.4, 0.5, -1);
    for (const [x, z, a, r] of [[-8.4, -18.5, 0.5, 0.35], [-7.9, 12.0, -0.9, -0.4]]) { const b = barque(); b.position.set(x, -0.05, z); b.rotation.set(r, a, 0); while (b.children.length > 6) b.remove(b.children[b.children.length - 1]); K.col(x - 1.4, x + 1.4, z - 1.1, z + 1.1); }
    for (const z of [5.0, 6.2]) { boite(0.1, 1.9, 0.1, 'planches', 0x4a3826, -9.0, 0.95, z, S, 1); }
    { const f = new T.Mesh(new T.PlaneGeometry(1.2, 1.1, 8, 7), new T.MeshBasicMaterial({ color: 0x6a7a62, wireframe: true })); f.position.set(-9.0, 1.25, 5.6); f.rotation.y = PI / 2; S.add(f); }
    cadavre(-6.6, -4.8, 0.9, 1);
    taches([[-6, -2.6, 6], [-7.2, 5, 7], [-5.2, -15, 4, 0.7]]);
    debris(-8.8, -4.6, -14, 8, 10);
    // de l'autre cote : l'ile, ses lumieres
    const ile = K.M(0x0e1620); for (let i = 0; i < 7; i++) { const m = K.mesh(new T.ConeGeometry(4 + K.R(0, 5), 2 + K.R(0, 3.5), 6), ile, -52 - K.R(0, 8), 0.6, -34 + i * 6 + K.R(-2, 2), S, false); void m; }
    for (let i = 0; i < 6; i++) { const m = lueur(-45 - K.R(0, 3), 1.4 + K.R(0, 1.6), -24 + i * 4.5, 0xffd9a0, 1.5, 1.5, 0.95); m.material.fog = false; }
    lueur(-48, 7, -12, 0xfff0d0, 3.5, 3.5, 0.9).material.fog = false;
    lumiere(-7.4, 2.5, -1.2, 0xffbe6a, 17, 12);
    lumiere(-15.2, 2.8, -3.4, 0xffc27a, 15, 12);
    lampadaire(-4.9, -8.4, 0xcfe4ff, 4.4, -0.8); lampadaire(-4.9, 7.8, 0xffcf8a, 4.4, -0.8);
    L.zdef.push([1, -16, [[-3, -10], [1, -20]]], [-5.5, 11, [[-7, 13], [0, 9]]]);
  },
  maj(dt, t, L) {
    if (L.eau) { L.eau.offset.x = t * 0.006; L.eau.offset.y = Math.sin(t * 0.25) * 0.02; }
    const E_ = ZR.etatLieu, b = L.barque;
    if (b) {
      let x = -60, z = -14, a = -0.5;
      if (E_.ph === 1) { const k = K.clamp((E_.t) / 22, 0, 1); x = K.lerp(BARQUE_FIN[0] - 0.1, -52, K.ease(k)); z = K.lerp(BARQUE_FIN[1], -13, K.ease(k)); a = -0.5 * k; }
      else if (E_.ph === 2) { x = BARQUE_FIN[0] - 0.1; z = BARQUE_FIN[1]; a = 0; }
      else if (E_.ph === 3) { const k = (E_.depuis = (E_.depuis || 0) + dt); x = BARQUE_FIN[0] - k * k * 0.22; z = BARQUE_FIN[1] - k * k * 0.07; a = -Math.min(0.3, k * 0.08); }
      b.visible = E_.ph > 0;
      b.position.set(x, Math.sin(t * 1.7) * 0.035, z); b.rotation.set(Math.sin(t * 1.1) * 0.025, a, 0);
      // ceux qui sont a bord partent avec elle
      const mettre = (st, j) => { const i = E_.ab.indexOf(j); if (i < 0) return; st.cache = true; st.pos.set(b.position.x - 0.2 + i * 0.9, 0, b.position.z + 0.1); st.vel.set(0, 0, 0); };
      if (E_.ph >= 2) K.joueurs().forEach(j => mettre(j.st, j.j));
      passagers(E_, b, dt);
    }
    if (!ZR.hote) return;
    if (E_.ph === 1) {
      E_.t = Math.max(0, E_.t - dt);
      const vagues = seul() ? [[46, [1.5, -24], 2], [36, [1.5, 15], 2], [26, [-6, -22], 2], [17, [1.5, 15], 3], [8, [1.5, -24], 3]] : [[58, [1.5, -24], 3], [50, [1.5, 15], 3], [40, [-6, -22], 3], [31, [1.5, 15], 4], [22, [1.5, -24], 3], [12, [-5, 14], 4]];
      const v = vagues[E_.vague];
      if (v && E_.t <= v[0]) { E_.vague++; horde(v[1], v[2] + (!seul() && (L.params.danger || 1) > 1 ? 1 : 0), [-9.6, -4]); son(E_.vague % 2 ? 'horde' : 'galop'); }
      if (E_.t <= 0) { E_.ph = 2; son('corne'); dire('La barque est là. Montez !', ''); }
    } else if (E_.ph === 2) {
      const mort = ZR.zombies && ZR.zombies.terre ? ZR.zombies.terre.mort : [];
      if (E_.ab.length && K.joueurs().every(j => E_.ab.includes(j.j) || mort[j.j])) { E_.ph = 3; E_.depuis = 0; E_.fin = 4.5; son('corne'); }
      E_.vt = (E_.vt || 0) - dt; if (E_.vt <= 0) { E_.vt = 13; horde(E_.vt2 ? [1.5, 15] : [1.5, -24], seul() ? 2 : 3, [-9.6, -4]); E_.vt2 = !E_.vt2; }
    } else if (E_.ph === 3) {
      E_.fin -= dt;
      if (E_.fin <= 0) { E_.ph = 4; if (ZR.partie) ZR.partie.victoire(); }
    }
  },
  but() {
    const E_ = ZR.etatLieu;
    if (E_.ph === 0) return { t: 'Sonne la cloche', p: [-7.5, -1.2] };
    if (E_.ph === 1) return { t: 'Tiens jusqu\'à la barque', p: null };
    if (E_.ph === 2) return E_.ab.includes(ZR.moi) ? { t: 'Attends ton partenaire', p: null } : { t: 'Monte dans la barque', p: [-18.9, -4] };
    return { t: '', p: null };
  },
  compteur() { const E_ = ZR.etatLieu; if (E_.ph !== 1) return null; const s = Math.ceil(E_.t); return 'La barque  ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); },
});
})();
