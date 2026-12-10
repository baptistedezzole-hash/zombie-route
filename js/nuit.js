// NUIT (agent 4) : l'ambiance selon l'heure (soir = le prototype, nuit, aube) et la PLANQUE ou l'on tient jusqu'au jour.
(function () {
'use strict';
const ZR = window.ZR, M = ZR && ZR.M; if (!M) return;
const T = M.T, ST = M.ST, FIDELE = ZR.Q.has('fidele');
const clamp = M.clamp, lerp = M.lerp, sstep = M.sstep, hyp = Math.hypot, al = (a, b) => a + Math.random() * (b - a);
const son = n => ZR.son && ZR.son.jouer && ZR.son.jouer(n);
const ui = (f, ...a) => { if (ZR.ui && ZR.ui[f]) ZR.ui[f](...a); };

// ================================================================ L'HEURE ET LE CIEL
let heureLocale = 18; // tant que la run n'existe pas
const heure = () => ZR.run && typeof ZR.run.heure === 'number' ? ZR.run.heure : heureLocale;
function setHeure(h) { h = ((h % 24) + 24) % 24; if (ZR.run) ZR.run.heure = h; heureLocale = h; }
function poids(h) { // n : nuit (0..1), a : aube (0..1). De 12 h a 20 h 30 : les deux a zero = le soir du prototype, intact.
  h = ((h % 24) + 24) % 24;
  let n = 0, a = 0;
  if (h >= 20.5) n = sstep(20.5, 21.25, h);
  else if (h < 5) n = 1;
  else if (h < 6.5) { a = sstep(5, 6.5, h); n = 1 - a; }
  else if (h < 10) a = 1;
  else if (h < 12) a = 1 - sstep(10, 12, h);
  return { n, a };
}
const fog = M.scene.fog, mist = M.MIST[0] && M.MIST[0].m.material;
const hemi = M.lumieres.hemi, lune = M.lumieres.moon;
const BASE = {
  fog: fog.color.clone(), dens: fog.density, fond: M.scene.background.clone(),
  ciel: hemi.color.clone(), sol: hemi.groundColor.clone(), hi: hemi.intensity,
  lune: lune.color.clone(), li: lune.intensity, expo: M.renderer.toneMappingExposure,
  brume: mist ? mist.color.clone() : null, bo: mist ? mist.opacity : 0, teinte: [1, 1, 1],
};
const C = h => new T.Color(h);
const NUIT = { fog: C(0x120d1b), dens: 0.036, fond: C(0x120d1b), ciel: C(0x5560a8), sol: C(0x2c141c), hi: 0.9, lune: C(0x8c96f0), li: 0.62, expo: 1.4, brume: C(0x7a6290), bo: 0.12, teinte: [0.75, 0.45, 0.62] };
const AUBE = { fog: C(0x56677a), dens: 0.022, fond: C(0x56677a), ciel: C(0xbdd4ea), sol: C(0x5a4c40), hi: 2.0, lune: C(0xffdcc0), li: 1.35, expo: 1.5, brume: C(0xc8d8e8), bo: 0.13, teinte: [3.6, 4.0, 4.2] };
// le ciel du prototype a ses couleurs dans son programme : on ajoute juste un filtre (neutre le soir)
const SKY = M.SKY, TEINTE = { value: new T.Vector3(1, 1, 1) };
if (!FIDELE && SKY && SKY.material && SKY.material.fragmentShader) {
  SKY.material.uniforms.uTeinte = TEINTE;
  SKY.material.fragmentShader = 'uniform vec3 uTeinte;\n' + SKY.material.fragmentShader.replace('gl_FragColor = vec4(c,1.0);', 'gl_FragColor = vec4(c * uTeinte,1.0);');
  SKY.material.needsUpdate = true;
}
const voile = document.createElement('div'); voile.id = 'nuit-voile';
const hurt = document.getElementById('hurt'); if (hurt && !FIDELE) hurt.parentNode.insertBefore(voile, hurt);

// la torche : le soir celle du prototype suffit, la nuit elle porte plus loin
function torche() {
  const s = new T.SpotLight(0xfff0d8, 0, 19, 0.5, 0.6, 1.15), p = new T.PointLight(0x93a4d8, 0, 6.5, 1.4);
  s.userData.permanent = p.userData.permanent = s.target.userData.permanent = true;
  s.visible = p.visible = false; M.scene.add(s, s.target, p);
  return { s, p };
}
const TORCHES = FIDELE ? [] : [torche(), torche()];
function majTorches(n) {
  const l = [ST, M.partenaire && M.partenaire.st], noir = P && P.noir; // lampe eteinte : les torches aussi
  TORCHES.forEach((t, i) => {
    const q = l[i], on = n > 0.01 && !!q && !q.cache && !q.aTerre;
    t.s.visible = t.p.visible = n > 0.01 && !!q;
    t.s.intensity = on ? (noir ? 0 : 30 * n) : 0; t.p.intensity = q ? (noir ? 1.6 : 5) * n : 0;
    if (!q) return;
    const fx = Math.sin(q.yaw), fz = Math.cos(q.yaw);
    t.s.position.set(q.pos.x + fx * 0.35, 1.6 - q.crouchK * 0.35, q.pos.z + fz * 0.35);
    t.s.target.position.set(q.pos.x + fx * 6, 0.2, q.pos.z + fz * 6);
    t.p.position.set(q.pos.x - fx * 0.3, 2.5, q.pos.z - fz * 0.3);
  });
}
let nPose = -1, aPose = -1, nAvant = null;
const AMB = { n: 0, a: 0 };
const _c = new T.Color();
function melange(cible, cle, n, a) { cible.copy(BASE[cle]).lerp(NUIT[cle], n).lerp(AUBE[cle], a); }
const num = (cle, n, a) => lerp(lerp(BASE[cle], NUIT[cle], n), AUBE[cle], a);
function poser(n, a) {
  if (Math.abs(n - nPose) < 0.002 && Math.abs(a - aPose) < 0.002) return;
  nPose = n; aPose = a;
  melange(fog.color, 'fog', n, a); melange(M.scene.background, 'fond', n, a); fog.density = num('dens', n, a);
  melange(hemi.color, 'ciel', n, a); melange(hemi.groundColor, 'sol', n, a); hemi.intensity = num('hi', n, a);
  melange(lune.color, 'lune', n, a); lune.intensity = num('li', n, a);
  M.renderer.toneMappingExposure = num('expo', n, a);
  if (mist) { melange(mist.color, 'brume', n, a); mist.opacity = num('bo', n, a); }
  TEINTE.value.set(...[0, 1, 2].map(i => lerp(lerp(1, NUIT.teinte[i], n), AUBE.teinte[i], a)));
  voile.style.opacity = n.toFixed(2);
}
function majAmbiance(dt, snap) {
  const w = poids(heure()), k = snap ? 1 : 1 - Math.exp(-dt * 1.6);
  AMB.n += (w.n - AMB.n) * k; AMB.a += (w.a - AMB.a) * k;
  if (Math.abs(w.n - AMB.n) < 0.004) AMB.n = w.n;
  if (Math.abs(w.a - AMB.a) < 0.004) AMB.a = w.a;
  poser(AMB.n, AMB.a);
  majTorches(AMB.n);
  // avec la run, c'est js/partie.js qui annonce la nuit sur la route ; ici on le fait dans la planque (ou sans run)
  if (nAvant !== null && nAvant < 0.5 && w.n >= 0.5 && !snap && (P || !ZR.partie)) { ui('annonce', 'La nuit tombe', 'danger'); ZR.son && ZR.son.ambiance && ZR.son.ambiance('nuit'); }
  nAvant = w.n;
}

ZR.nuit = {
  get heure() { return heure(); }, setHeure, poids,
  get rage() { return AMB.n; },
  maintenant() { majAmbiance(0, true); }, // pose l'ambiance d'un coup (changement de lieu, essais)
};

// ================================================================ LA PLANQUE
const MAISON = { x0: -15, x1: -6, z0: -15, z1: -7 };
const HM = 2.7, EP = 0.24;
// les ouvertures : centre, largeur, normale vers l'exterieur
const OUVERTURES = [
  { id: 'porte', x: -6, z: -11, w: 1.6, nx: 1, nz: 0, porte: true },
  { id: 'sud', x: -11.4, z: -7, w: 1.7, nx: 0, nz: 1 },
  { id: 'ouest', x: -15, z: -10.6, w: 1.7, nx: -1, nz: 0 },
  { id: 'nord', x: -9.4, z: -15, w: 1.7, nx: 0, nz: -1 },
];
const PREP = 32, NUIT_S = 70, AUBE_S = 5;
let P = null; // la planque chargee
const dedans = (x, z, m) => x > MAISON.x0 - (m || 0) && x < MAISON.x1 + (m || 0) && z > MAISON.z0 - (m || 0) && z < MAISON.z1 + (m || 0);
const sac = () => ZR.zombies.sac();

function parquet(g) {
  const W = MAISON.x1 - MAISON.x0, D = MAISON.z1 - MAISON.z0;
  let fg = new T.PlaneGeometry(W, D, Math.round(W * 1.2), Math.round(D * 3)); fg.rotateX(-Math.PI / 2); fg = fg.toNonIndexed();
  const p = fg.attributes.position, c = new Float32Array(p.count * 3), col = new T.Color();
  for (let i = 0; i < p.count; i += 3) {
    const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    const lame = Math.floor(z * 3 + 40);
    col.setHex(lame % 2 ? 0x6a503a : 0x5a432f).multiplyScalar(0.8 + M.hash(Math.floor(x * 0.8 + lame * 0.37), lame) * 0.35);
    for (let k = 0; k < 3; k++) { c[(i + k) * 3] = col.r; c[(i + k) * 3 + 1] = col.g; c[(i + k) * 3 + 2] = col.b; }
  }
  fg.setAttribute('color', new T.BufferAttribute(c, 3));
  M.mesh(fg, new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.75 }), (MAISON.x0 + MAISON.x1) / 2, 0.05, (MAISON.z0 + MAISON.z1) / 2, g).castShadow = false;
}

// matieres peintes (traits et crasse) des autres lieux : js/lieux.js est charge apres, mais avant le premier construire()
const peint = (type, base) => ZR.kit && ZR.kit.peinture ? ZR.kit.peinture(type, base) : M.M(base);
function habille(w, h, d, type, base, x, y, z, parent, pas) { return ZR.kit && ZR.kit.boite ? ZR.kit.boite(w, h, d, type, base, x, y, z, parent, pas) : M.box(w, h, d, M.M(base), x, y, z, parent); }

function murs(g, ouvertes) { // 4 murs en deux etages : le haut s'efface du cote de la camera quand on est dedans
  const platre = ['crepi', 0x8a8272], bas = ['planchesH', 0x6a5440], trim = ['planchesH', 0x46362a], bois = ['planches', 0x6c563e];
  const { x0, x1, z0, z1 } = MAISON;
  const defs = [
    { n: [1, 0], axe: 'z', f: x1, a: z0, b: z1 }, { n: [-1, 0], axe: 'z', f: x0, a: z0, b: z1 },
    { n: [0, 1], axe: 'x', f: z1, a: x0, b: x1 }, { n: [0, -1], axe: 'x', f: z0, a: x0, b: x1 },
  ];
  return defs.map(d => {
    const haut = new T.Group(); g.add(haut);
    const bx = (long, h, ep, mat, s, y, par) => d.axe === 'z' ? habille(ep, h, long, mat[0], mat[1], d.f, y, s, par, 1.6) : habille(long, h, ep, mat[0], mat[1], s, y, d.f, par, 1.6);
    const trous = ouvertes.filter(o => o.nx === d.n[0] && o.nz === d.n[1]).map(o => ({ o, c: d.axe === 'z' ? o.z : o.x }));
    let s = d.a - EP / 2;
    const plein = (a, b) => {
      if (b - a < 0.05) return;
      const c = (a + b) / 2, l = b - a;
      bx(l, 0.9, EP, platre, c, 0.45, g); bx(l, 0.3, EP + 0.06, bas, c, 0.15, g);
      bx(l, HM - 0.9, EP, platre, c, 0.9 + (HM - 0.9) / 2, haut);
      bx(l, 0.07, EP + 0.05, trim, c, 0.9, g);
      if (d.axe === 'z') M.col(d.f - EP / 2, d.f + EP / 2, a, b); else M.col(a, b, d.f - EP / 2, d.f + EP / 2);
    };
    for (const t of trous.sort((p, q) => p.c - q.c)) {
      const a = t.c - t.o.w / 2, b = t.c + t.o.w / 2;
      plein(s, a); s = b;
      for (const e of [a + 0.05, b - 0.05]) bx(0.14, 2.14, EP + 0.1, bois, e, 1.07, g); // montants
      bx(t.o.w + 0.1, 0.12, EP + 0.1, bois, t.c, 2.2, haut);
      bx(t.o.w, HM - 2.22, EP, platre, t.c, 2.22 + (HM - 2.22) / 2, haut);
      if (!t.o.porte) { // fenetre : allege, rebord, vitre en eclats
        bx(t.o.w, 0.62, EP, platre, t.c, 0.31, g); bx(t.o.w, 0.3, EP + 0.06, bas, t.c, 0.15, g); bx(t.o.w + 0.12, 0.09, EP + 0.22, bois, t.c, 0.66, g);
        if (d.axe === 'z') M.col(d.f - EP / 2, d.f + EP / 2, a, b); else M.col(a, b, d.f - EP / 2, d.f + EP / 2);
      } else bx(t.o.w + 0.2, 0.04, 0.8, trim, t.c, 0.07, g); // seuil
    }
    plein(s, d.b + EP / 2);
    return { n: d.n, cx: d.axe === 'z' ? d.f : (d.a + d.b) / 2, cz: d.axe === 'z' ? (d.a + d.b) / 2 : d.f, haut };
  });
}

function toit(g) {
  const roof = new T.Group(); g.add(roof);
  const { x0, x1, z0, z1 } = MAISON, xm = (x0 + x1) / 2, zm = (z0 + z1) / 2, W = x1 - x0, D = z1 - z0;
  const tuile = peint('tole', 0x6a3c30), pignon = peint('brique', 0x7a4a3a);
  const pente = 0.36, l = (D / 2 + 0.5) / Math.cos(pente), h = Math.sin(pente) * l;
  for (const s of [-1, 1]) {
    const p = habille(W + 0.8, 0.14, l, 'tole', s > 0 ? 0x6a3c30 : 0x5a3830, xm, HM + h / 2, zm + s * Math.cos(pente) * l / 2, roof, 1.4); p.rotation.x = s * pente;
    for (let i = 1; i < 5; i++) { const r = M.box(W + 0.82, 0.05, 0.09, M.M(0x261d1c), xm, HM + h - Math.sin(pente) * l * i / 5 + 0.09, zm + s * Math.cos(pente) * l * i / 5, roof); r.rotation.x = s * pente; }
  }
  const tri = new T.Shape([new T.Vector2(-D / 2, 0), new T.Vector2(D / 2, 0), new T.Vector2(0, h - 0.15)]);
  for (const x of [x0, x1]) { const mp = peint('planches', 0x7a6a56).clone(); mp.side = T.DoubleSide; const m = new T.Mesh(new T.ShapeGeometry(tri), mp); m.rotation.y = Math.PI / 2; m.position.set(x, HM, zm); roof.add(m); }
  M.box(0.6, 1.3, 0.6, pignon, xm - 2.4, HM + h - 0.1, zm - 1, roof); M.box(0.72, 0.12, 0.72, tuile, xm - 2.4, HM + h + 0.58, zm - 1, roof);
  return roof;
}

function meubles(g) {
  const bois = M.M(0x6b5238), boisS = M.M(0x4a3826), tissu = M.M(0x6a3b34), drap = M.M(0x9a927e), noir = M.M(0x22201e, { roughness: 0.5, metalness: 0.4 });
  const B = (w, h, d, m, x, y, z, ry) => { const b = M.box(w, h, d, m, x, y, z, g); if (ry) b.rotation.y = ry; return b; };
  // tapis
  B(3.0, 0.012, 2.2, M.M(0x5a2e2a), -10.4, 0.062, -10.8).castShadow = false; B(2.6, 0.013, 1.8, M.M(0x6e4a36), -10.4, 0.066, -10.8).castShadow = false;
  // table, deux chaises (une renversee), bougie
  B(1.4, 0.09, 0.85, bois, -10.4, 0.76, -10.9, 0.12);
  for (const [dx, dz] of [[-0.58, -0.3], [0.58, -0.3], [-0.58, 0.3], [0.58, 0.3]]) B(0.09, 0.74, 0.09, boisS, -10.4 + dx, 0.37, -10.9 + dz);
  M.col(-11.05, -9.75, -11.3, -10.5);
  B(0.46, 0.07, 0.46, bois, -11.55, 0.46, -10.85, 0.3); B(0.07, 0.55, 0.46, boisS, -11.78, 0.74, -10.78, 0.3); B(0.36, 0.44, 0.36, boisS, -11.55, 0.22, -10.85, 0.3);
  const ch = new T.Group(); ch.position.set(-9.1, 0.24, -10.1); ch.rotation.set(0, 0.8, 1.5); g.add(ch);
  M.box(0.46, 0.07, 0.46, bois, 0, 0, 0, ch); M.box(0.07, 0.55, 0.46, boisS, -0.23, 0.3, 0, ch);
  M.cyl(0.05, 0.05, 0.22, 7, M.E(0xfff0d0, 0xffb860, 0.8), -10.2, 0.92, -10.95, g);
  const fl = new T.Sprite(new T.SpriteMaterial({ map: M.TEX_GLOW, color: 0xffb050, transparent: true, opacity: 0.9, depthWrite: false, blending: T.AdditiveBlending })); fl.scale.set(0.45, 0.55, 1); fl.position.set(-10.2, 1.1, -10.95); g.add(fl); g.userData.flamme = fl;
  B(0.12, 0.14, 0.12, M.M(0x8a8f94, { metalness: 0.6 }), -10.7, 0.88, -10.75); B(0.3, 0.03, 0.22, drap, -10.55, 0.82, -11.1, 0.5);
  // lit contre l'angle nord-ouest
  B(1.35, 0.32, 2.15, boisS, -14.1, 0.2, -13.75); B(1.25, 0.2, 2.05, drap, -14.1, 0.45, -13.75); B(1.28, 0.1, 1.25, M.M(0x4a5a4c), -14.1, 0.58, -13.35, 0.04);
  B(0.9, 0.14, 0.4, M.M(0xbdb6a2), -14.1, 0.62, -14.5, -0.08); B(1.4, 0.9, 0.1, boisS, -14.1, 0.5, -14.84);
  M.col(-14.8, -13.4, -14.9, -12.65);
  // canape creve contre le mur sud
  B(2.0, 0.42, 0.85, tissu, -8.3, 0.26, -7.65); B(2.0, 0.62, 0.26, tissu, -8.3, 0.72, -7.32);
  for (const s of [-1, 1]) B(0.26, 0.62, 0.85, tissu, -8.3 + s * 1.05, 0.38, -7.65);
  B(0.7, 0.16, 0.6, M.M(0x7a4a40), -8.75, 0.54, -7.7, 0.15);
  M.col(-9.5, -7.1, -8.1, -7.1);
  // poele a bois (braises) et sa buche
  B(0.75, 0.85, 0.6, noir, -6.75, 0.45, -14.45); M.cyl(0.09, 0.09, 1.9, 8, noir, -6.75, 1.8, -14.6, g);
  B(0.34, 0.24, 0.04, M.E(0x401505, 0xff6a1a, 1.8), -6.75, 0.45, -14.13);
  M.pool(0xff7a24, 2.2, 1.6, 0.22, -6.75, -13.5, 0, g);
  M.col(-7.15, -6.35, -14.8, -14.15);
  // cadres de travers, papiers, desordre
  for (const [x, y, z, rz] of [[-13.0, 1.7, -14.85, 0.12], [-7.9, 1.8, -14.85, -0.07]]) { const c = B(0.6, 0.45, 0.04, boisS, x, y, z); c.rotation.z = rz; const d = B(0.48, 0.33, 0.05, M.M(0x8c8470), x, y, z); d.rotation.z = rz; c.userData.mural = d.userData.mural = true; }
  for (let i = 0; i < 14; i++) { const p = B(M.R(0.15, 0.3), 0.01, M.R(0.15, 0.35), drap, M.R(-14.4, -6.6), 0.065, M.R(-14.4, -7.6), M.R(0, 6)); p.castShadow = false; }
  // deux etageres a fouiller
  M.etagere(-12.0, -14.5, 0, 1.9, true, g);
  M.etagere(-14.5, -8.4, Math.PI / 2, 1.8, true, g);
  if (M.HAS('objets_4')) for (const [x, z, a] of [[-6.6, -8.0, 0.3], [-6.65, -13.2, -0.2]]) { const c = M.bloc({ front: 'objets_4', H: 0.62, W: 0.62, D: 0.62, cube: true, rows: 6 }, g, x, 0, z, a); M.blob(0.9, 0.9, 0.5, c); M.col(x - 0.34, x + 0.34, z - 0.34, z + 0.34); }
}

function dehors(g) {
  const bois = M.M(0x5c4a36), boisS = M.M(0x42342a);
  // cour de terre et allee vers la route
  const terre = (w, d, x, z, c, y) => { const m = new T.Mesh(new T.PlaneGeometry(w, d), M.M(c)); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; g.add(m); };
  terre(13.2, 13, -10.6, -11, 0x3a352c, 0.012); terre(2.6, 2.2, -4.8, -11, 0x48413a, 0.018);
  for (let i = 0; i < 3; i++) { const d = M.box(M.R(0.45, 0.62), 0.04, M.R(0.6, 0.95), M.M(0x55524b), -5.35 + i * 0.8, 0.025, -11 + M.R(-0.18, 0.18), g); d.rotation.y = M.R(-0.35, 0.35); d.castShadow = false; }
  // porte arrachee dans l'herbe
  const porte = new T.Group(); porte.position.set(-4.35, 0.07, -8.5); porte.rotation.y = 0.5; g.add(porte);
  habille(1.25, 0.08, 2.05, 'planches', 0x6c563e, 0, 0, 0, porte, 1.3);
  for (const z of [-0.5, 0.45]) { M.box(0.85, 0.03, 0.7, boisS, 0, 0.05, z, porte); M.box(0.66, 0.03, 0.52, bois, 0, 0.065, z, porte); }
  M.box(0.09, 0.07, 0.09, M.M(0x9a8a58, { metalness: 0.6, roughness: 0.35 }), 0.46, 0.08, 0.02, porte);
  // cloture effondree
  const piquet = (x, z, tilt, ry) => { const q = M.box(0.12, 1.0, 0.12, boisS, x, 0.46, z, g); q.rotation.z = tilt; q.rotation.y = ry; };
  for (let i = 0; i < 11; i++) { if (i === 5 || i === 6) continue; piquet(-19 + i * 1.5, -2.1, M.R(-0.25, 0.25), 0); if (i < 10 && i !== 4 && i !== 7) { const r = M.box(1.5, 0.1, 0.06, bois, -18.25 + i * 1.5, 0.66, -2.1, g); r.rotation.z = M.R(-0.14, 0.14); } }
  M.col(-19.1, -12.9, -2.2, -2.0); M.col(-8.6, -3.9, -2.2, -2.0);
  for (let i = 0; i < 8; i++) { piquet(-19.8, -3.5 - i * 1.9, M.R(-0.3, 0.3), 1.57); }
  M.col(-19.9, -19.7, -17, -3.4);
  // souches, bûches, pneus, barils, une epave
  for (const [x, z] of [[-17.8, -17.5], [-3.6, -19.2], [-12.5, -20.5]]) { M.cyl(0.38, 0.46, 0.5, 9, boisS, x, 0.25, z, g); M.cyl(0.36, 0.36, 0.04, 9, M.M(0x8a6e4a), x, 0.51, z, g); M.col(x - 0.45, x + 0.45, z - 0.45, z + 0.45); }
  for (let i = 0; i < 7; i++) { const b = M.cyl(0.12, 0.12, 1.1, 8, i % 2 ? bois : boisS, -15.8, 0.13 + (i > 3 ? 0.22 : 0), -13.6 + (i % 4) * 0.27 + (i > 3 ? 0.13 : 0), g); b.rotation.z = Math.PI / 2; }
  M.col(-16.4, -15.2, -13.75, -12.65);
  if (M.HAS('objets_1')) { M.baril('objets_1', g, -5.3, -14.4, 0.3, 0.9); M.col(-5.62, -4.98, -14.72, -14.08); M.baril('objets_2', g, -4.7, -13.7, 0.3, 0.9); M.col(-5.02, -4.38, -14.02, -13.38); }
  if (M.HAS('objets_6')) M.prop(6, -16.9, -5.2, 0.85, g);
  if (M.HAS('objets_5')) M.prop(5, -5.0, -4.6, 0.5, g, -1);
  const ep = M.makeCar({ paint: 0x4b4f46, lights: false }); ep.position.set(-12.8, -0.06, 4.2); ep.rotation.y = 1.95; g.add(ep); M.drawCar(ep, 3, 2.2 * 0.78); M.colAround(ep, 0.98, 2.22, 0);
  for (let i = 0; i < 5; i++) M.flatDecal('taches_' + (i % 4), M.R(-18, 1), i % 2 ? M.R(-6, 0) : M.R(-19, -16), M.R(1, 2), M.R(0, 6), g);
  // meme densite que la station : caisses, sacs, pneus, un corps (dessins du pack, hors des passages)
  if (M.HAS('objets_4')) for (const [x, z, h, a] of [[-5.1, -6.2, 0.7, 0.35], [-4.5, -6.7, 0.5, -0.2], [-16.4, -14.2, 0.75, -0.3]]) { const c = M.bloc({ front: 'objets_4', H: h, W: h, D: h, cube: true, rows: 6 }, g, x, 0, z, a); M.blob(h * 1.45, h * 1.45, 0.5, c); M.col(x - h / 2, x + h / 2, z - h / 2, z + h / 2); }
  if (M.HAS('objets_7')) for (const [x, z, f] of [[-7.4, -5.9, 1], [-8.0, -6.1, -1], [-15.9, -6.4, 1]]) M.prop(7, x, z, 0.55, g, f);
  if (M.HAS('cadavres_0')) M.flatDecal('cadavres_1', -3.4, -6.4, 1.9, 2.4, g);
  if (M.HAS('butin_0')) for (let i = 0; i < 4; i++) M.flatDecal('butin_' + i, [-4.2, -9.2, -6.2, -13][i], [-8.2, -5.6, -15.9, -5][i], 0.42, i * 1.7, g);
  M.pool(0xffa24a, 3.6, 3.0, 0.17, -4.6, -11, Math.PI / 2, g);
}

// ---------------------------------------------------------------- les planches
const MAT_PLANCHE = [M.M(0x9a7448, { emissive: 0x2a1a0a }), M.M(0x86633c, { emissive: 0x241608 }), M.M(0xa67f50, { emissive: 0x2c1c0c })], MAT_CLOU = M.M(0xc8c8c0, { metalness: 0.5, roughness: 0.35, emissive: 0x303030 });
function planchesDe(o, g) {
  const base = new T.Group(); base.position.set(o.x - o.nx * 0.17, 0, o.z - o.nz * 0.17); base.rotation.y = Math.atan2(-o.nx, -o.nz); g.add(base); // z local = vers l'interieur
  const l = [];
  for (let i = 0; i < 3; i++) {
    const pl = new T.Group(), y = [1.05, 1.52, 1.94][i], tilt = [0.09, -0.12, 0.05][i] + M.R(-0.03, 0.03);
    M.box(o.w + 0.42, 0.27, 0.09, MAT_PLANCHE[i], 0, 0, 0, pl);
    for (const s of [-1, 1]) for (const k of [-1, 1]) M.box(0.055, 0.055, 0.04, MAT_CLOU, s * (o.w / 2 + 0.08), k * 0.065, 0.06, pl, false);
    pl.position.set(0, y, i * 0.012); pl.rotation.z = tilt; pl.visible = false; base.add(pl);
    l.push({ g: pl, y, tilt, pose: 0 });
  }
  return { base, l };
}
function tasDePlanches(g, x, z, rot) {
  const t = new T.Group(); t.position.set(x, 0, z); t.rotation.y = rot; g.add(t);
  for (let i = 0; i < 5; i++) { const p = M.box(1.15, 0.08, 0.2, MAT_PLANCHE[i % 3], M.R(-0.07, 0.07), 0.1 + Math.floor(i / 2) * 0.09, (i % 2 ? 0.13 : -0.11) * (i < 4 ? 1 : 0), t); p.rotation.y = M.R(-0.2, 0.2); }
  M.box(0.2, 0.09, 0.09, M.M(0x555a60, { metalness: 0.6 }), 0.25, 0.37, 0.05, t); M.box(0.05, 0.05, 0.34, M.M(0x4a3826), 0.25, 0.36, 0.2, t); // marteau pose dessus
  const halo = M.pool(0xffd28a, 1.7, 1.5, 0.16, 0, 0, 0, t);
  return { g: t, halo };
}

function marqueOuverture(o, g) { // au sol, devant l'ouverture attaquee ou beante : on sait ou courir
  const m = new T.Mesh(new T.PlaneGeometry(o.w + 0.5, 1.0), new T.MeshBasicMaterial({ map: M.TEX_GLOW, color: 0xff3a20, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending }));
  m.rotation.set(-Math.PI / 2, 0, o.nx ? Math.PI / 2 : 0); m.position.set(o.x - o.nx * 0.6, 0.085, o.z - o.nz * 0.6); m.renderOrder = 3; g.add(m); return m;
}

const DEBRIS = [];
function arracher(i) { // une planche saute
  const O = P.ouv[i], q = O.pl.l[O.vues]; if (!q) return;
  const w = new T.Vector3(); q.g.getWorldPosition(w);
  const m = M.box(O.o.w * 0.62, 0.24, 0.09, MAT_PLANCHE[O.vues % 3], w.x, w.y, w.z, P.g);
  m.rotation.set(0, Math.atan2(O.o.nx, O.o.nz), q.tilt);
  DEBRIS.push({ m, vx: -O.o.nx * al(1.4, 2.6) + al(-0.5, 0.5), vz: -O.o.nz * al(1.4, 2.6) + al(-0.5, 0.5), vy: al(1, 2.4), r: al(-7, 7), t: 0, sol: false });
  for (let k = 0; k < 7; k++) { const e = M.box(al(0.08, 0.2), 0.04, 0.05, MAT_PLANCHE[k % 3], w.x + al(-0.4, 0.4), w.y + al(-0.2, 0.2), w.z + al(-0.2, 0.2), P.g, false); DEBRIS.push({ m: e, vx: -O.o.nx * al(0.5, 3) + al(-1, 1), vz: -O.o.nz * al(0.5, 3) + al(-1, 1), vy: al(0.5, 3), r: al(-12, 12), t: 0, sol: false }); }
}
function majDebris(dt) {
  for (let i = DEBRIS.length - 1; i >= 0; i--) {
    const d = DEBRIS[i]; d.t += dt;
    if (!d.sol) {
      d.vy -= 9.8 * dt; d.m.position.x += d.vx * dt; d.m.position.y += d.vy * dt; d.m.position.z += d.vz * dt; d.m.rotation.x += d.r * dt;
      if (d.m.position.y < 0.11) { d.m.position.y = 0.11; d.m.rotation.x = Math.PI / 2; d.m.rotation.z = 0; d.sol = true; }
    }
    if (d.t > 9) { P && P.g.remove(d.m); d.m.geometry.dispose(); DEBRIS.splice(i, 1); }
  }
}
// affiche le bon nombre de planches (hote et invite)
function majPlanches(dt, t) {
  P.ouv.forEach((O, i) => {
    while (O.vues > O.n) { O.vues--; arracher(i); O.pl.l[O.vues].g.visible = false; if (!P.muet) { son('casse'); if (hyp(ST.pos.x - O.o.x, ST.pos.z - O.o.z) < 5) M.CAM.shake = 0.18; } }
    while (O.vues < O.n) { const q = O.pl.l[O.vues]; q.pose = P.muet ? 0 : 0.3; q.g.visible = true; O.vues++; if (!P.muet) son('clou'); }
    O.secoue = Math.max(0, O.secoue - dt);
    for (let k = 0; k < O.vues; k++) {
      const q = O.pl.l[k]; q.pose = Math.max(0, q.pose - dt);
      const dernier = k === O.vues - 1, craque = dernier ? O.craque || 0 : 0, abime = dernier ? Math.max(1 - O.hp, craque && 0.5 + craque * 1.1) : 0;
      const s = dernier && (O.secoue > 0 || (craque && Math.sin(t * 5.3) > 0.55)) ? Math.sin(t * 55) * Math.max(O.secoue, craque ? 0.3 : 0) : 0;
      q.g.position.set(0, q.y - abime * 0.1 + s * 0.07, k * 0.012 + q.pose * 2.2 + abime * 0.05 + Math.abs(s) * 0.12);
      q.g.rotation.z = q.tilt + abime * (k % 2 ? -0.17 : 0.17) + s * 0.1;
    }
    const attaque = O.secoue > 0 ? 0.75 : 0, beant = O.n === 0 && P.phase !== 'aube' ? 0.34 + Math.sin(t * 5) * 0.1 : 0;
    const lache = O.craque ? 0.7 + 0.3 * Math.sin(t * (7 + O.craque * 9)) : 0;
    O.marque.material.color.setHex(O.craque ? 0xffa030 : 0xff3a20);
    O.marque.material.opacity = Math.max(lache, attaque * (0.7 + 0.3 * Math.sin(t * 14)), P.phase === 'prep' ? beant * 0.5 : beant);
    if (O.colPorte) { // la porte clouee bloque le passage
      const f = O.n > 0;
      if (f !== O.fermee) { O.fermee = f; Object.assign(O.colPorte, f ? { x0: O.o.x - 0.14, x1: O.o.x + 0.14, z0: O.o.z - O.o.w / 2, z1: O.o.z + O.o.w / 2 } : { x0: 900, x1: 901, z0: 900, z1: 901 }); }
    }
  });
}
ZR.surEffet('gratte', d => { const O = P && P.ouv[d.i]; if (!O) return; O.secoue = 0.35; if (hyp(ST.pos.x - O.o.x, ST.pos.z - O.o.z) < 11) son('porte'); });

// ---------------------------------------------------------------- les Cendreux autour de la maison
const ext = (o, k) => ({ x: o.x + o.nx * 0.72 + o.nz * (k || 0), z: o.z + o.nz * 0.72 + o.nx * (k || 0) });
const int = o => ({ x: o.x - o.nx * 0.85, z: o.z - o.nz * 0.85 });
function coupe(ax, az, bx, bz, m) { // le segment traverse-t-il la maison grossie de m ?
  let t0 = 0, t1 = 1; const d = [bx - ax, bz - az], o = [ax, az], mi = [MAISON.x0 - m, MAISON.z0 - m], ma = [MAISON.x1 + m, MAISON.z1 + m];
  for (let i = 0; i < 2; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (o[i] < mi[i] || o[i] > ma[i]) return false; continue; }
    let u = (mi[i] - o[i]) / d[i], v = (ma[i] - o[i]) / d[i]; if (u > v) { const w = u; u = v; v = w; }
    t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) return false;
  }
  return true;
}
function autour(x, z, tx, tz) { // dehors : contourner la maison par ses coins
  if (!coupe(x, z, tx, tz, 0.32)) return null;
  const m = 0.95, coins = [{ x: MAISON.x0 - m, z: MAISON.z0 - m }, { x: MAISON.x1 + m, z: MAISON.z0 - m }, { x: MAISON.x1 + m, z: MAISON.z1 + m }, { x: MAISON.x0 - m, z: MAISON.z1 + m }];
  let best = null, bs = 1e9;
  coins.forEach(c => {
    const d0 = hyp(c.x - x, c.z - z); if (d0 < 0.45 || coupe(x, z, c.x, c.z, 0.3)) return;
    let s = d0 + hyp(tx - c.x, tz - c.z); if (coupe(c.x, c.z, tx, tz, 0.3)) s += 6;
    if (s < bs) { bs = s; best = c; }
  });
  return best;
}
function enjamber(Z, o, versDedans) {
  const a = versDedans ? ext(o) : int(o), b = versDedans ? int(o) : ext(o), p = Z.rig.root.position;
  Z.enjambe = { ax: p.x, az: p.z, mx: o.x, mz: o.z, bx: b.x, bz: b.z, t: 0, d: o.porte ? 0.9 : 1.5 };
  Z.yaw = Math.atan2(b.x - a.x, b.z - a.z); Z.atk = 0;
}
function passage(x, z, tx, tz, Z) { // utilise par l'IA : entrer et sortir seulement par les ouvertures
  if (!P) return null;
  const a = dedans(x, z, -0.05), b = dedans(tx, tz, -0.05);
  if (a === b) return a ? null : autour(x, z, tx, tz);
  let best = null, bs = 1e9;
  for (let i = 0; i < P.ouv.length; i++) {
    const O = P.ouv[i], e = ext(O.o);
    const s = hyp(e.x - x, e.z - z) + hyp(e.x - tx, e.z - tz) + (O.n > 0 ? 4 + O.n * 2 : 0);
    if (s < bs) { bs = s; best = i; }
  }
  const O = P.ouv[best], s = a ? int(O.o) : ext(O.o);
  const d = hyp(s.x - x, s.z - z);
  if (d < 0.6) {
    if (O.n === 0) enjamber(Z, O.o, !a);
    else if (Z.state === 'chasse' || P.siege > 0 || a) { Z.state = 'assaut'; Z.ouv = best; Z.assautT = 9; }
    return { x, z };
  }
  return a ? s : autour(x, z, s.x, s.z) || s;
}
function assaut(Z, dt, def) { // un Cendreux s'acharne sur une ouverture
  if (!P) { Z.state = 'erre'; return 0; }
  const O = P.ouv[Z.ouv]; if (!O) { Z.state = 'erre'; return 0; }
  const p = Z.rig.root.position, in_ = dedans(p.x, p.z, -0.05), k = ((Z.id % 3) - 1) * 0.36;
  const s = in_ ? int(O.o) : ext(O.o, k);
  const d = hyp(s.x - p.x, s.z - p.z);
  if (d > 0.5) {
    const wp = in_ ? null : autour(p.x, p.z, s.x, s.z);
    const v = ZR.zombies.aller(Z, wp ? wp.x : s.x, wp ? wp.z : s.z, def.curieux * (P.siege > 0 ? 1.7 : 1.15), dt);
    Z.approche = (Z.approche || 0) + dt; if (Z.approche > 25) { Z.state = 'erre'; Z.approche = 0; }
    return v;
  }
  Z.approche = 0;
  ZR.zombies.regarde(Z, O.o.x - (in_ ? -O.o.nx : O.o.nx) * 0.6, O.o.z - (in_ ? -O.o.nz : O.o.nz) * 0.6, 1 - Math.exp(-dt * 7));
  if (O.n === 0) { // ca a cede : il entre
    enjamber(Z, O.o, !in_);
    const c = M.cibleDe(O.o.x, O.o.z);
    Z.state = 'curieux'; Z.but = c ? { x: c.st.pos.x, z: c.st.pos.z } : { x: -10.5, z: -11 }; Z.curT = 20; Z.horde = 20;
    if (!in_ && temps - P.entreeT > 6) { P.entreeT = temps; ZR.effet('annonce4', { t: 'Il entre', k: 'danger' }); ZR.effet('zson', { n: 'grogne' }); }
    return 0;
  }
  const force = (0.13 + 0.018 * P.danger) * def.casse * (P.siege > 0 ? 1.45 : 1);
  O.hp -= dt * force;
  Z.grT = (Z.grT || 0) - dt;
  if (Z.grT <= 0) { Z.grT = al(0.6, 1.1); ZR.effet('gratte', { i: Z.ouv }); ZR.effet('zattaque', { id: Z.id }); }
  if (O.hp <= 0) { O.n--; O.hp = 1; ZR.emit('barricadeCassee', Z.ouv); }
  if (P.siege <= 0) { Z.assautT -= dt; if (Z.assautT <= 0) { Z.state = 'erre'; Z.vu = 0; Z.wait = 0; Z.pi = (Z.pi + 1) % Z.path.length; } }
  return 0.12;
}
function ronde(i) { // un tour de maison, pour roder
  const l = [], m = al(2.2, 5), c = [[MAISON.x1 + m, MAISON.z1 + m], [MAISON.x1 + m, MAISON.z0 - m], [MAISON.x0 - m * 0.8, MAISON.z0 - m], [MAISON.x0 - m * 0.8, MAISON.z1 + m]];
  for (let k = 0; k < 4; k++) { const q = c[(k + i) % 4]; l.push([clamp(q[0], -19, 4), clamp(q[1], -24, 1)]); }
  return l;
}
const BORDS = [[3.5, -22], [-21.5, -20], [-21.5, -1], [3.5, 5], [-8, -25], [-6, 9], [-21.5, -11]];
function bord(loinDe) {
  const l = BORDS.filter(b => !loinDe || hyp(b[0] - ST.pos.x, b[1] - ST.pos.z) > 11);
  return (l.length ? l : BORDS)[Math.floor(Math.random() * (l.length || BORDS.length))];
}
function rodeur(type, pos) {
  const i = Math.floor(Math.random() * 4), path = ronde(i);
  const q = pos || bord(true);
  return ZR.zombies.peupler([{ x: q[0] + al(-0.6, 0.6), z: q[1] + al(-0.6, 0.6), type, path }])[0];
}
const dehorsVifs = () => ZR.zombies.vivants().filter(Z => { const p = Z.rig.root.position; return !dedans(p.x, p.z) && Z.state !== 'part'; });
function envoyer(i, duree) { // envoie le rodeur le plus proche vers l'ouverture i
  const o = P.ouv[i].o, e = ext(o);
  let best = null, bd = 1e9;
  for (const Z of dehorsVifs()) {
    if (Z.state === 'chasse' || Z.state === 'assaut' || Z.type === 'trainard') continue;
    const p = Z.rig.root.position, d = hyp(p.x - e.x, p.z - e.z);
    if (d < bd) { bd = d; best = Z; }
  }
  if (!best) best = rodeur('errant');
  if (best) { best.state = 'assaut'; best.ouv = i; best.assautT = duree; best.approche = 0; best.reflexe = 0; }
  return best;
}
function choisirOuverture() { // plutot une ouverture clouee et que personne n'attaque
  const pris = new Set(ZR.zombies.vivants().filter(Z => Z.state === 'assaut').map(Z => Z.ouv));
  let l = P.ouv.map((O, i) => i).filter(i => !pris.has(i) && P.ouv[i].n > 0);
  if (!l.length) l = P.ouv.map((O, i) => i).filter(i => !pris.has(i));
  if (!l.length) l = P.ouv.map((O, i) => i);
  return l[Math.floor(Math.random() * l.length)];
}
function siege() {
  if (!P || P.phase !== 'nuit') return;
  P.erreur = 0;
  if (P.siege > 0) { P.siege = Math.max(P.siege, 12); return; }
  P.siege = 20; P.nSieges++;
  ZR.effet('annonce4', { t: 'Ils vous ont entendus', k: 'danger' }); ZR.effet('zson', { n: 'horde' }); ZR.effet('ambiance4', { a: 'tension' });
  const duo = M.joueurs().length > 1, max = (duo ? 3 : 2) + P.danger;
  rodeur(duo || P.danger >= 3 ? 'galopeur' : 'errant'); if (P.danger >= 2) rodeur(P.danger >= 3 ? 'bloc' : 'errant'); // seul, un galopeur dans le salon ne pardonne pas
  let n = 0;
  for (const Z of dehorsVifs()) {
    if (n >= max || Z.type === 'trainard' || Z.state === 'chasse') continue;
    Z.state = 'assaut'; Z.ouv = n % P.ouv.length; Z.assautT = 14; Z.approche = 0; Z.reflexe = al(0, 1.5); n++;
  }
}
let temps = 0;
ZR.on('bruit', b => {
  if (!ZR.hote || !P || P.phase !== 'nuit') return;
  const tapi = P.evs.find(e => e.k === 'lampe' && e.ph === 1); // dans le noir, le moindre coup trahit
  if (tapi && dedans(b.x, b.z, 0.5) && (b.source === 'coup' || b.source === 'clou' || b.source === 'tir')) { rater(tapi); return; }
  if (b.source === 'cri' || b.source === 'clou' || b.source === 'casse') return;
  if (!dedans(b.x, b.z, 0.5) && b.source !== 'tir') return;
  if (b.source === 'tir' || b.source === 'alarme' || b.source === 'klaxon' || b.source === 'spores') P.erreur += 2;
  else if (b.source === 'course') P.erreur += 0.42;
  else if (b.source === 'coup' && b.force >= 5) P.erreur += 0.35;
  if (P.erreur >= 1.25) siege();
});

// ---------------------------------------------------------------- la nuit n'est jamais calme : toutes les 12 a 15 s, un choix
// craque : une planche lache, il faut la reclouer. toit : on marche au-dessus, cogner avant qu'il passe au travers.
// trappe : il y en a un dans la cave, bloquer. lampe : une horde passe, eteindre puis ne plus bouger.
const EVK = ['craque', 'toit', 'trappe', 'lampe'];
const DUREE = { craque: 10, toit: 9, trappe: 9, lampe: 7 }, SILENCE = 7.5;
const TRAPPE = { x: -8.2, z: -12.7 };
const TOITS = [[-12.5, -9.2], [-12.4, -12.7], [-8.5, -9.4], [-10.4, -12.9]];
const LAMPE = { x: -10.4, z: -10.9 };
function lieuDe(e) {
  if (e.k === 'craque') return int(P.ouv[e.i].o);
  if (e.k === 'toit') return { x: TOITS[e.i][0], z: TOITS[e.i][1] };
  return e.k === 'trappe' ? TRAPPE : LAMPE;
}
const intrus = () => ZR.zombies.vivants().some(Z => { const p = Z.rig.root.position; return dedans(p.x, p.z); });
function planNuit() {
  const m = ['lampe', 'toit', 'trappe'];
  for (let i = m.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [m[i], m[j]] = [m[j], m[i]]; }
  if (m[2] === 'lampe') { m[2] = m[0]; m[0] = 'lampe'; } // trop pres de l'aube sinon
  return [[7, 'craque'], [20, m[0]], [46, m[1]], [58, m[2]]];
}
function lancer(k) {
  if (k === 'lampe' && (P.siege > 0 || intrus())) k = 'craque';
  let i = 0;
  if (k === 'craque') {
    const l = P.ouv.map((O, n) => n).filter(n => P.ouv[n].n > 0 && !P.evs.some(e => e.k === 'craque' && e.i === n));
    if (!l.length) k = 'toit'; else i = l[Math.floor(Math.random() * l.length)];
  }
  if (P.evs.some(e => e.k === k && k !== 'craque')) return;
  if (k === 'toit') { // pas juste au-dessus d'un joueur : il faut y aller
    const l = TOITS.map((q, n) => n).filter(n => M.joueurs().every(p => hyp(p.st.pos.x - TOITS[n][0], p.st.pos.z - TOITS[n][1]) > 2));
    i = l.length ? l[Math.floor(Math.random() * l.length)] : 0;
  }
  const e = { k, i, t: 0, ph: 0, passes: null };
  P.evs.push(e);
  if (k === 'lampe') { P.siege = 0; for (const Z of ZR.zombies.vivants()) if (Z.state === 'assaut') { Z.state = 'erre'; Z.wait = 1; } }
  ZR.effet('evNuit', { k, a: 'debut' });
}
function finEv(e) { const n = P.evs.indexOf(e); if (n >= 0) P.evs.splice(n, 1); }
function passants() { // ils longent la facade, juste devant la porte : on les voit passer
  const depart = [[-5.1, -9.2], [-5.0, -7.8], [-4.2, -7.0], [-4.0, -5.4], [-3.9, -3.8]];
  const l = ZR.zombies.peupler(depart.map(([x, z], n) => ({ x, z, type: n === 2 ? 'galopeur' : 'errant' })));
  l.forEach((Z, n) => { Z.state = 'part'; Z.but = { x: n < 2 ? -5.05 : -4.6, z: -25 }; Z.partT = 0; Z.vitPart = al(0.85, 1.1); Z.yaw = Math.PI; Z.stun = 0; });
  ZR.effet('zson', { n: 'horde' });
  return l;
}
function rater(e) {
  if (!P || !P.evs.includes(e)) return;
  finEv(e);
  ZR.effet('evNuit', { k: e.k, a: 'rate', i: e.i });
  if (e.k === 'craque') {
    const O = P.ouv[e.i]; O.n = Math.max(0, O.n - 1); O.hp = 1;
    envoyer(e.i, 9);
  } else if (e.k === 'lampe') {
    for (const Z of e.passes || []) if (!Z.dead && Z.state === 'part') { Z.state = 'erre'; Z.vitPart = 0; Z.path = ronde(Math.floor(Math.random() * 4)); Z.pi = 0; Z.wait = 0; }
    siege();
  } else { // il est dans la maison
    const q = lieuDe(e), Z = ZR.zombies.peupler([{ x: q.x, z: q.z, type: 'errant' }])[0];
    if (!Z) return;
    const c = M.cibleDe(q.x, q.z);
    Z.state = 'curieux'; Z.but = c ? { x: c.st.pos.x, z: c.st.pos.z } : { x: -10.5, z: -11 }; Z.curT = 20; Z.horde = 20; Z.reflexe = 1.1; Z.stun = 0.5;
  }
}
function simEvenements(dt) { // hote
  const suivant = P.plan[0], duo = M.joueurs().length > 1;
  if (suivant && P.t >= suivant[0] && !P.evs.some(e => e.k === 'lampe') && NUIT_S - P.t > 9) {
    P.plan.shift(); lancer(suivant[1]);
    // a deux : de quoi se partager le travail
    if (duo && suivant[0] > 30 && suivant[1] !== 'lampe') P.second = 1.6;
  }
  if (P.second > 0) { P.second -= dt; if (P.second <= 0 && !P.evs.some(e => e.k === 'lampe')) lancer('craque'); }
  for (const e of P.evs.slice()) {
    if (!P.evs.includes(e)) continue;
    e.t += dt;
    if (e.k === 'lampe') {
      if (e.t > 1.2 && !e.passes) e.passes = passants();
      if (e.ph === 0) { if (e.t >= DUREE.lampe) rater(e); }
      else if (e.t > 1.2 && M.joueurs().some(p => !p.st.aTerre && !p.st.crouch && p.st.realSp > 0.8)) rater(e);
      else if (e.t >= SILENCE) { finEv(e); ZR.effet('evNuit', { k: 'lampe', a: 'ok' }); }
    } else if (e.t >= DUREE[e.k]) rater(e);
  }
}
ZR.surDemande('evNuit', (d, j) => {
  const s = M.joueurPar(j); if (!P || !s || s.aTerre) return;
  const e = P.evs.find(q => q.k === d.k && q.i === d.i && !(q.k === 'lampe' && q.ph));
  if (!e) return;
  const q = lieuDe(e); if (hyp(s.pos.x - q.x, s.pos.z - q.z) > 2.9) return;
  if (e.k === 'lampe') { e.ph = 1; e.t = 0; if (!e.passes) e.passes = passants(); ZR.effet('evNuit', { k: 'lampe', a: 'eteint' }); return; }
  if (e.k === 'craque') P.ouv[e.i].hp = 1;
  finEv(e);
  ZR.effet('evNuit', { k: e.k, a: 'ok', i: e.i });
});
const ANNONCES = { craque: 'Une planche lâche', toit: 'Sur le toit', trappe: 'La cave', lampe: 'Éteins la lampe' };
ZR.surEffet('evNuit', d => {
  if (d.a === 'debut') { ui('annonce', ANNONCES[d.k], 'danger'); son(d.k === 'craque' ? 'craque' : d.k === 'toit' ? 'pas_toit' : d.k === 'trappe' ? 'trappe' : 'grogne'); }
  else if (d.a === 'eteint') son('clic');
  else if (d.a === 'rate') { if (d.k === 'toit' || d.k === 'trappe') { son('casse'); son('grogne'); M.CAM.shake = 0.22; } }
  else if (d.k === 'craque' || d.k === 'trappe') son('clou');
  else if (d.k === 'toit') { son('touche'); M.CAM.shake = 0.1; }
});
M.ajouterAction(() => {
  if (!P || ST.cache || P.phase !== 'nuit' || !P.evs.length || !dedans(ST.pos.x, ST.pos.z)) return null;
  let best = null, bd = 1e9;
  for (const e of P.evs) {
    if (e.k === 'lampe' && e.ph) continue;
    const q = lieuDe(e), d = hyp(ST.pos.x - q.x, ST.pos.z - q.z);
    if (d < (e.k === 'lampe' ? 1.8 : 1.4) && d < bd) { bd = d; best = e; }
  }
  if (!best) return null;
  const e = best, faire = () => ZR.demande('evNuit', { k: e.k, i: e.i });
  if (e.k === 'lampe') return { prio: 7.8, texte: 'Éteindre', faire };
  return {
    prio: 7.8, texte: e.k === 'craque' ? 'Reclouer' : e.k === 'toit' ? 'Cogner le plafond' : 'Bloquer la trappe', duree: e.k === 'toit' ? 0.9 : 1.5,
    pendant: dt => {
      if (e.k === 'craque') { const o = P.ouv[e.i].o; ST.yaw = M.angLerp(ST.yaw, Math.atan2(o.nx, o.nz), 1 - Math.exp(-dt * 12)); }
      P.marteau -= dt; if (P.marteau <= 0) { P.marteau = 0.45; son(e.k === 'toit' ? 'touche' : 'clou'); if (window.PERSO && !PERSO.S.atk) { PERSO.attack(); ST.nAtk++; } }
    },
    faire,
  };
});

// la torche accrochee aux survivants (celle du prototype) s'eteint avec la lampe
let torchesEteintes = false;
function eteindreTorches(v) {
  if (v === torchesEteintes) return; torchesEteintes = v;
  M.scene.traverse(o => {
    if (!o.isSpotLight || Math.abs(o.angle - 0.38) > 0.001 || !o.parent) return;
    if (v) { o.userData.force = o.intensity; o.intensity = 0; } else o.intensity = o.userData.force ?? 30;
    for (const q of o.parent.children) if (q.isSprite || (q.isMesh && q.renderOrder === 3)) { if (v) { q.userData.vu = q.visible; q.visible = false; } else q.visible = q.userData.vu !== false; }
  });
}
// ce qu'on voit : la trappe, la poussiere qui tombe du toit, le cercle ou il faut aller
function decorEvenements(g) {
  const trappe = new T.Group(); trappe.position.set(TRAPPE.x, 0.07, TRAPPE.z); g.add(trappe);
  M.box(1.12, 0.03, 1.12, M.M(0x120d0a), 0, 0, 0, trappe).castShadow = false;
  const lueur = new T.Mesh(new T.PlaneGeometry(1.8, 1.8), new T.MeshBasicMaterial({ map: M.TEX_GLOW, color: 0xff3a18, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending }));
  lueur.rotation.x = -Math.PI / 2; lueur.position.y = 0.1; lueur.renderOrder = 3; trappe.add(lueur);
  const couvercle = new T.Group(); couvercle.position.set(-0.5, 0.05, 0); trappe.add(couvercle); // charniere a gauche
  for (let n = 0; n < 4; n++) M.box(1.0, 0.07, 0.23, MAT_PLANCHE[n % 3], 0.5, 0, -0.375 + n * 0.25, couvercle);
  for (const x of [0.17, 0.83]) M.box(0.08, 0.03, 1.02, M.M(0x3c3a38, { metalness: 0.6 }), x, 0.05, 0, couvercle);
  M.box(0.1, 0.04, 0.22, MAT_CLOU, 0.88, 0.08, 0, couvercle, false);
  const balise = new T.Mesh(new T.RingGeometry(0.72, 0.9, 40), new T.MeshBasicMaterial({ color: 0xffa030, transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide }));
  balise.rotation.x = -Math.PI / 2; balise.renderOrder = 4; g.add(balise);
  const poussiere = new T.Group(); g.add(poussiere);
  const matP = new T.MeshBasicMaterial({ color: 0xcbb892, transparent: true, opacity: 0.85 }), geoP = new T.BoxGeometry(0.045, 0.1, 0.045);
  for (let n = 0; n < 26; n++) { const m = new T.Mesh(geoP, matP); m.userData.f = [Math.random() - 0.5, Math.random() - 0.5, Math.random(), al(0.7, 1.2)]; poussiere.add(m); }
  poussiere.visible = false;
  return { couvercle, lueur, balise, poussiere };
}
function majEvenements(dt, t) { // hote et invite
  const E = P.decor, l = P.phase === 'nuit' ? P.evs : [];
  P.ouv.forEach(O => O.craque = 0);
  let cible = null, rayon = 1, haut = 0.09;
  P.noir = false;
  let toit = null, trappe = null;
  for (const e of l) {
    if (!ZR.hote) e.t += dt;
    if (e.k === 'craque') { if (P.ouv[e.i]) { P.ouv[e.i].craque = clamp(e.t / DUREE.craque, 0.05, 1); if (!cible) cible = lieuDe(e); } }
    else if (e.k === 'toit') { toit = e; cible = lieuDe(e); }
    else if (e.k === 'trappe') { trappe = e; cible = TRAPPE; }
    else if (e.ph) P.noir = true;
    else { cible = LAMPE; rayon = 1.35; }
  }
  // les bruits reviennent tant que personne n'a rien fait
  P.bruitEv -= dt;
  if (P.bruitEv <= 0) {
    P.bruitEv = 1.7;
    if (toit) son('pas_toit'); else if (trappe) { son('trappe'); M.CAM.shake = Math.max(M.CAM.shake, 0.05); } else if (l.some(e => e.k === 'craque')) son('craque');
  }
  E.balise.visible = !!cible;
  if (cible) { E.balise.position.set(cible.x, haut, cible.z); E.balise.scale.setScalar(rayon * (1 + Math.sin(t * 8) * 0.08)); E.balise.material.opacity = 0.55 + Math.sin(t * 8) * 0.3; }
  E.poussiere.visible = !!toit;
  if (toit) {
    const q = lieuDe(toit);
    for (const m of E.poussiere.children) { const f = m.userData.f, k = (t * f[3] + f[2]) % 1; m.position.set(q.x + f[0] * 0.8, 2.65 - k * k * 2.55, q.z + f[1] * 0.8); }
  }
  eteindreTorches(P.noir);
  const coup = trappe ? Math.max(0, Math.sin(t * 7)) * (Math.sin(t * 2.1) > 0 ? 1 : 0.15) : 0;
  E.couvercle.rotation.z = coup * (0.2 + 0.35 * (trappe ? clamp(trappe.t / DUREE.trappe, 0, 1) : 0));
  E.lueur.material.opacity = trappe ? 0.35 + coup * 0.6 : 0;
}

function simuler(dt) { // hote
  P.t += dt;
  P.erreur = Math.max(0, P.erreur - dt * 0.28);
  if (P.phase === 'prep') {
    setHeure(20.45 + Math.min(1, P.t / PREP) * 0.5); // jamais 21 h tant que le compte a rebours dit « La nuit dans »
    if (P.ouv.every(O => O.n > 0) && P.t < PREP - 6) P.t = PREP - 6;
    if (P.t >= PREP) {
      P.phase = 'nuit'; P.t = 0; P.visite = 4; setHeure(21.35);
      ZR.effet('annonce4', { t: 'Ne fais pas de bruit', k: '' }); ZR.effet('ambiance4', { a: 'nuit' });
    }
  } else if (P.phase === 'nuit') {
    // l'heure avance de 21 h 20 a 7 h
    setHeure(21.35 + (P.t / NUIT_S) * (31 - 21.35));
    if (P.siege > 0) { P.siege -= dt; if (P.siege <= 0) { ZR.effet('ambiance4', { a: 'nuit' }); for (const Z of ZR.zombies.vivants()) if (Z.state === 'assaut') Z.assautT = al(0, 3); } }
    const reste = NUIT_S - P.t;
    simEvenements(dt);
    const tapi = P.evs.some(e => e.k === 'lampe'); // la horde passe : rien d'autre en meme temps
    P.visite -= dt;
    if (P.visite <= 0 && reste > 9) { // l'un d'eux vient tater une ouverture
      P.visite = al(8, 11.5) - P.danger;
      if (P.siege <= 0 && !tapi) envoyer(choisirOuverture(), 6.5 + P.danger);
    }
    if (!P.poussee && P.t > 33 && !tapi) { // le moment fort : meme discret, une ouverture est prise d'assaut
      P.poussee = true;
      const i = choisirOuverture(), o = P.ouv[i].o, d = [o.x + o.nx * 5, o.z + o.nz * 5];
      const gros = rodeur(P.danger >= 2 ? 'bloc' : 'errant', d);
      if (gros) { gros.state = 'assaut'; gros.ouv = i; gros.assautT = P.danger >= 2 ? 10 : 12; }
      envoyer(i, 9);
      ZR.effet('zson', { n: 'horde' });
    }
    P.renfort -= dt;
    if (P.renfort <= 0) { const duo = M.joueurs().length > 1; P.renfort = duo ? 6 : 8; if (dehorsVifs().length < (duo ? 3 : 2) + P.danger && reste > 15) rodeur(Math.random() < (duo ? 0.2 : 0.08) ? 'galopeur' : Math.random() < 0.15 ? 'trainard' : 'errant'); }
    if (P.t >= NUIT_S) {
      P.phase = 'aube'; P.t = 0; P.siege = 0; P.evs.length = 0; P.second = 0; setHeure(7);
      for (const Z of ZR.zombies.vivants()) { const p = Z.rig.root.position; const b = BORDS.slice().sort((a, c) => hyp(a[0] - p.x, a[1] - p.z) - hyp(c[0] - p.x, c[1] - p.z))[0]; if (dedans(p.x, p.z)) enjamber(Z, P.ouv[0].o, false); Z.state = 'part'; Z.but = { x: b[0], z: b[1] }; Z.stun = 0; }
      ZR.effet('annonce4', { t: 'L’aube', k: '' }); ZR.effet('ambiance4', { a: 'soir' });
    }
  } else if (P.phase === 'aube' && P.t >= AUBE_S) {
    P.phase = 'fini';
    if (ZR.run && ZR.run.stats) ZR.run.stats.nuits++;
    ZR.emit('nuitPassee');
    if (ZR.partie && ZR.partie.aube) ZR.partie.aube();
  }
  // ceux qui enjambent une ouverture
  for (const Z of M.ZOMBIES) {
    const E = Z.enjambe; if (!E) continue;
    if (Z.dead) { Z.enjambe = null; continue; }
    E.t += dt / E.d; const k = Math.min(1, E.t), p = Z.rig.root.position;
    if (k < 0.5) { p.x = lerp(E.ax, E.mx, k * 2); p.z = lerp(E.az, E.mz, k * 2); } else { p.x = lerp(E.mx, E.bx, k * 2 - 1); p.z = lerp(E.mz, E.bz, k * 2 - 1); }
    Z.stun = 0.15; Z.kx = Z.kz = 0;
    if (k >= 1) Z.enjambe = null;
  }
}

// ---------------------------------------------------------------- les actions du joueur dans la planque
M.ajouterAction(() => {
  if (!P || ST.cache || P.phase === 'fini') return null;
  for (let i = 0; i < P.tas.length; i++) {
    const t = P.tas[i];
    // devant un tas on ramasse d'abord, meme au pied d'une fenetre (« Clouer » reprend juste apres)
    if (t.n > 0 && hyp(ST.pos.x - t.x, ST.pos.z - t.z) < 1.25) return { prio: 7.5, texte: 'Prendre les planches', faire: () => ZR.demande('planches', { i }) };
  }
  return null;
});
M.ajouterAction(() => {
  if (!P || ST.cache || P.phase === 'fini' || P.phase === 'aube' || !(sac().planches > 0) || !dedans(ST.pos.x, ST.pos.z)) return null;
  let best = -1, bd = 1.35;
  P.ouv.forEach((O, i) => { if (O.n >= 3) return; const q = int(O.o), d = hyp(ST.pos.x - q.x, ST.pos.z - q.z); if (d < bd) { bd = d; best = i; } });
  if (best < 0) return null;
  const O = P.ouv[best];
  return {
    prio: 7, texte: 'Clouer', duree: 1.5,
    pendant: dt => { // on se tourne vers l'ouverture et on tape
      ST.yaw = M.angLerp(ST.yaw, Math.atan2(O.o.nx, O.o.nz), 1 - Math.exp(-dt * 12));
      P.marteau -= dt; if (P.marteau <= 0) { P.marteau = 0.45; son('clou'); O.secoue = 0.12; if (window.PERSO && !PERSO.S.atk) { PERSO.attack(); ST.nAtk++; } }
    },
    faire: () => ZR.demande('clouer', { i: best }),
  };
});
ZR.surDemande('clouer', (d, j) => {
  const O = P && P.ouv[d.i], s = M.joueurPar(j);
  if (!O || !s || s.aTerre || O.n >= 3 || !(sac().planches > 0) || hyp(s.pos.x - O.o.x, s.pos.z - O.o.z) > 2.4) return;
  sac().planches--; O.n++; O.hp = 1;
  ZR.bruit(O.o.x, O.o.z, 4, 'clou');
});
ZR.surDemande('planches', (d, j) => {
  const t = P && P.tas[d.i], s = M.joueurPar(j);
  if (!t || !t.n || !s || hyp(s.pos.x - t.x, s.pos.z - t.z) > 2.2) return;
  sac().planches += t.n; t.n = 0;
  ZR.effet('planchesPrises', { i: d.i, j });
});
ZR.surEffet('planchesPrises', d => { const t = P && P.tas[d.i]; if (t) { t.n = 0; t.m.g.visible = false; } if (d.j === ZR.moi) { son('butin'); ui('sacVoir'); } });

let butAffiche = '';
function but(t) { if (t !== butAffiche) { butAffiche = t; ui('but', t); } }
const mmss = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

ZR.lieux.planque = {
  sansHorde: true, // ici c'est le siege qui joue ce role
  voiture: () => ZR.run && ZR.run.veh && (ZR.run.veh.type === 'pied' || ZR.run.veh.type === 'velo') ? null : [2.2, -3.6, Math.PI - 0.04],
  depart: [-1.6, -9.6, -Math.PI / 2 - 0.15],
  camYaw: 0.5,
  passage, assaut,
  construire(A, params, L) {
    const danger = clamp(params.danger || 1, 1, 3), g = new T.Group(); M.scene.add(g);
    const ouvertes = danger >= 2 ? OUVERTURES : OUVERTURES.slice(0, 3);
    const e0 = M.SHELVES.length;
    parquet(g);
    const W = murs(g, ouvertes), roof = toit(g);
    meubles(g); dehors(g);
    // ce qu'on trouve dans les deux etageres (credite par js/partie.js)
    [{ vivres: 1, balles: 2 }, { bandages: 1, planches: 2 }].forEach((butin, i) => { const S = M.SHELVES[e0 + i]; if (S) S.zr = butin; });
    // la lampe : chaude, c'est le seul endroit rassurant
    const lampe = new T.PointLight(0xffac5e, 21, 12.5, 1.35); lampe.position.set(-10.3, 2.35, -11); g.add(lampe);
    const abatjour = M.cyl(0.12, 0.28, 0.2, 9, M.M(0x4a3b22, { emissive: 0x5a3a10 }), -10.3, 2.5, -11, g, false);
    const ampoule = M.box(0.14, 0.1, 0.14, M.E(0xffd29a, 0xffb060, 3), -10.3, 2.36, -11, g, false);
    const fil = M.box(0.02, 0.4, 0.02, M.M(0x111111), -10.3, 2.8, -11, g, false);
    const flaque = M.pool(0xff9a40, 8, 7, 0.1, -10.5, -11, 0, g);
    const ouv = ouvertes.map((o, i) => {
      let colPorte = null;
      if (o.porte) { M.col(900, 901, 900, 901); colPorte = M.COL[M.COL.length - 1]; }
      return { o, n: 0, hp: 1, vues: 0, secoue: 0, pl: planchesDe(o, g), marque: marqueOuverture(o, g), colPorte, fermee: false };
    });
    // l'une des fenetres est deja a moitie condamnee
    const deja = 1 + Math.floor(M.rnd() * (ouv.length - 1)); ouv[deja].n = 1;
    // les planches : un peu dans la maison, davantage dehors
    const TAS = [[-6.9, -8.9, 0.3, 3], [-13.7, -11.9, 1.6, 2], [-3.2, -14.4, -0.4, 3], [-17.4, -8.6, 1.3, 3], [-8.6, -4.3, 0.15, 3], [-13.0, -17.6, 0.9, 3]];
    const tas = TAS.map(([x, z, r, n]) => ({ x, z, n, m: tasDePlanches(g, x, z, r) }));
    P = { g, murs: W, roof, lampe, ampoule, flamme: g.userData.flamme, flaque, decor: decorEvenements(g), evs: [], plan: planNuit(), second: 0, bruitEv: 0, noir: false, ouv, tas, danger, phase: 'prep', t: 0, erreur: 0, siege: 0, nSieges: 0, visite: 5, renfort: 5, poussee: false, entreeT: -99, marteau: 0, muet: true, mural: [] };
    g.traverse(o => { if (o.userData.mural) P.mural.push(o); });
    DEBRIS.length = 0; butAffiche = '';
    if (ZR.hote) {
      setHeure(20.45);
      // ils sont deja la, mais loin
      const types = ['errant', 'errant', 'errant', 'trainard'];
      if (danger >= 2) types.push('galopeur'); if (danger >= 3) types.push('souffleur');
      const pts = [[-20.5, -22], [-2.5, -23], [-21.5, 1], [-12, -25.5], [2, -20], [-18, -23.5]];
      types.forEach((t, i) => rodeur(t, pts[i % pts.length]));
    }
  },
  maj(dt, t) {
    if (!P) return;
    temps += dt;
    if (ZR.hote) simuler(dt);
    majEvenements(dt, t);
    majPlanches(dt, t); majDebris(dt); P.muet = false;
    const in_ = dedans(ST.pos.x, ST.pos.z, 0.15);
    P.roof.visible = !in_ && !(ZR.masque && ZR.masque(MAISON)); // le toit s'efface aussi quand il bouche la vue
    // vue en coupe : les murs entre la camera et la piece s'abaissent
    const cam = M.camera.position;
    const guette = P.evs.some(e => e.k === 'lampe'); // la facade ou ils passent s'abaisse aussi : on les regarde defiler
    for (const w of P.murs) w.haut.visible = !(in_ && ((cam.x - w.cx) * w.n[0] + (cam.z - w.cz) * w.n[1] > 0.3 || (guette && w.n[0] === 1)));
    for (const o of P.mural) o.visible = P.murs[3].haut.visible;
    const veille = P.evs.some(e => e.k === 'lampe' && !e.ph); // ils approchent : elle vacille
    P.lampe.intensity = P.noir ? 0.7 : 20 + Math.sin(t * 8.3) * 0.8 + (Math.sin(t * (veille ? 19 : 47)) > (veille ? 0.55 : 0.985) ? -9 : 0);
    P.ampoule.visible = !P.noir; if (P.flamme) P.flamme.visible = !P.noir; if (P.flaque) P.flaque.visible = !P.noir;
    for (const q of P.tas) { q.m.g.visible = q.n > 0; q.m.halo.material.opacity = 0.14 + Math.sin(t * 3) * 0.05; }
    // le but et le compte a rebours
    if (P.phase === 'prep') {
      const nu = P.ouv.some(O => O.n === 0);
      but(!nu ? 'La maison tient' : sac().planches > 0 ? 'Barricade les ouvertures' : 'Trouve des planches');
      ZR.zombies.compteur('planque', 'La nuit dans ' + mmss(PREP - P.t), 2);
    } else if (P.phase === 'nuit') {
      const e = P.evs.find(q => q.k !== 'craque') || P.evs[0]; // ce qui presse passe devant
      const urgence = e && { craque: 'Recloue la planche', toit: 'Cogne le plafond', trappe: 'Bloque la trappe', lampe: e.ph ? 'Ne bouge plus' : 'Éteins la lampe' }[e.k];
      but(urgence || (P.ouv.some(O => O.n === 0) ? (sac().planches > 0 ? 'Une ouverture a cédé' : 'Il faut des planches') : P.siege > 0 ? 'Tiens les barricades' : 'Tiens sans faire de bruit'));
      ZR.zombies.compteur('planque', 'Aube dans ' + mmss(NUIT_S - P.t), 2);
    } else { but('Le jour se lève'); ZR.zombies.compteur('planque', null); }
  },
};
ZR.on('lieuFerme', L => { if (L && L.nom === 'planque') { eteindreTorches(false); P = null; DEBRIS.length = 0; if (ZR.zombies) ZR.zombies.compteur('planque', null); } });
ZR.on('lieu', () => { majAmbiance(0, true); });
ZR.on('maj', dt => { if (!FIDELE) majAmbiance(dt); });

const PHASES = ['prep', 'nuit', 'aube', 'fini'];
ZR.synchro('nuit', {
  ecrire: () => FIDELE ? undefined : {
    h: Math.round(heure() * 100) / 100,
    p: P ? [PHASES.indexOf(P.phase), Math.round(P.t * 10) / 10, P.ouv.map(O => O.n * 100 + Math.round(clamp(O.hp, 0, 0.99) * 99)), P.tas.map(t => t.n ? 1 : 0).join(''), P.siege > 0 ? 1 : 0, sac().planches, P.evs.map(e => [EVK.indexOf(e.k), e.i, e.ph, Math.round(e.t * 10) / 10])] : 0,
  },
  lire: d => {
    heureLocale = d.h; if (ZR.run) ZR.run.heure = d.h;
    if (!P || !d.p) return;
    const [ph, t, ouv, tas, sg, planches, evs] = d.p;
    P.phase = PHASES[ph]; P.t = t; P.siege = sg;
    P.evs = (evs || []).map(q => ({ k: EVK[q[0]], i: q[1], ph: q[2], t: q[3] }));
    ouv.forEach((v, i) => { const O = P.ouv[i]; if (O) { O.n = Math.floor(v / 100); O.hp = (v % 100) / 99; } });
    P.tas.forEach((q, i) => { q.n = tas[i] === '1' ? (q.n || 3) : 0; });
    if (!ZR.run) ZR.zombies.sacRepli.planches = planches;
  },
});

ZR.planque = { get etat() { return P; }, siege, PREP, NUIT: NUIT_S, maison: MAISON, ouvertures: OUVERTURES };
})();
