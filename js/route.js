// ROUTE : le trajet, sur la route du prototype (z de +30 a -205). Epaves a contourner, Cendreux attires par le moteur,
// un ou deux coups durs par trajet (route barree, panne, horde), essence a trouver, et la marche quand tout lache.
(function () {
'use strict';
const ZR = window.ZR, M = ZR && ZR.M; if (!M || !ZR.vehicule) return;
const T = M.T, ST = M.ST, CAM = M.CAM, clamp = M.clamp, lerp = M.lerp, hyp = Math.hypot;
const VH = ZR.vehicule, V = VH.V;

const DEPART = 30, ARRIVEE = -205, LONG = DEPART - ARRIVEE;
const MARCHE_Z = ARRIVEE + 62; // la ou l'on arrive apres "Vous marchez..."

let R = null;        // tout ce qui est construit pour ce trajet (les deux telephones)
let S = null;        // l'etat partage (hote -> invite)

// ---------------------------------------------------------------- hasard propre au trajet (identique sur les deux telephones)
function hasard(graine) { let a = (graine * 2654435761) >>> 0 || 7; const f = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; f.entre = (x, y) => x + (y - x) * f(); f(); f(); return f; }

function choisirEvenements(graine, danger) {
  const h = hasard(graine + 17), types = ['barrage', 'panne', 'horde'];
  for (let i = 2; i > 0; i--) { const j = Math.floor(h() * (i + 1)); const t = types[i]; types[i] = types[j]; types[j] = t; }
  const n = danger >= 3 ? 2 : danger === 2 ? (h() < 0.65 ? 2 : 1) : 1;
  if (n === 1) return [{ t: types[0], z: Math.round(h.entre(-100, -80)), st: 0, k: 0 }];
  return [{ t: types[0], z: Math.round(h.entre(-62, -52)), st: 0, k: 0 }, { t: types[1], z: Math.round(h.entre(-146, -134)), st: 0, k: 0 }];
}

// ---------------------------------------------------------------- briques de decor (meme facon que la station)
const bois = () => M.M(0x4a3726, { roughness: 0.95 });
function boiteCol(x, z, hw, hd) { M.col(x - hw, x + hw, z - hd, z + hd); return M.COL[M.COL.length - 1]; }
function epave(g, x, z, yaw, o) {
  o = o || {};
  const e = M.makeCar({ paint: o.paint || 0x51584f, lights: false });
  e.position.set(x, o.y || -0.06, z); e.rotation.set(o.rx || 0, yaw, o.rz === undefined ? 0.03 : o.rz); g.add(e);
  M.drawCar(e, 3, 2.2 * (o.k || 0.78));
  const cols = [];
  if (o.col !== false) for (const d of [-1.4, 0, 1.4]) cols.push(boiteCol(x + Math.sin(yaw) * d, z + Math.cos(yaw) * d, 0.78, 0.78));
  return { g: e, cols };
}
function planche(g, lignes, x, z, rot, o) { // panneau en bois peint a la main
  o = o || {};
  const w = o.w || 2.1, h = lignes.length > 1 ? 1.05 : 0.7;
  const t = VH.toileCanvas(420, Math.round(420 * h / w), (c, W, H) => {
    c.fillStyle = o.fond || '#6a4d31'; c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(30,18,8,.5)'; c.lineWidth = 3; for (let y = 18; y < H; y += 34) { c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(W * 0.3, y + 7, W * 0.6, y - 8, W, y + 2); c.stroke(); }
    c.strokeStyle = '#1d120a'; c.lineWidth = 12; c.strokeRect(6, 6, W - 12, H - 12);
    c.fillStyle = '#17100a'; for (const [px, py] of [[24, 24], [W - 24, 24], [24, H - 24], [W - 24, H - 24]]) { c.beginPath(); c.arc(px, py, 6, 0, 7); c.fill(); }
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = o.encre || '#e7dcc0';
    lignes.forEach((l, i) => { let s = i ? 46 : 62; c.font = '900 ' + s + 'px Impact, "Arial Black", sans-serif'; while (s > 22 && c.measureText(l).width > W - 70) { s -= 3; c.font = '900 ' + s + 'px Impact, "Arial Black", sans-serif'; } c.fillText(l, W / 2, H * (lignes.length > 1 ? (i ? 0.72 : 0.33) : 0.52)); });
  });
  const p = new T.Group(); p.position.set(x, 0, z); p.rotation.y = rot || 0; p.scale.setScalar(1.35); g.add(p); // lisible depuis le volant, sur un telephone
  for (const s of [-1, 1]) M.box(0.11, 1.5, 0.11, bois(), s * w * 0.38, 0.75, -0.06, p);
  const face = new T.MeshLambertMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.36 });
  const m = new T.Mesh(new T.BoxGeometry(w, h, 0.07), [bois(), bois(), bois(), bois(), face, bois()]); m.position.set(0, 1.45, 0); m.rotation.z = (x % 1) * 0.06 - 0.03; m.castShadow = true; p.add(m);
  return p;
}
function camion(g, x, z, cote, h) { // semi-remorque couchee sur le flanc : le dessous et ses roues vers nous
  const c = new T.Group(); c.position.set(x, 0, z); c.rotation.y = cote * h.entre(0.08, 0.2); g.add(c);
  const tole = (w, hh, base, bandes) => VH.matDessin(VH.toileCanvas(w, hh, (k, W, H) => {
    k.fillStyle = base; k.fillRect(0, 0, W, H);
    if (bandes) for (let i = 0; i < W; i += 38) { k.fillStyle = 'rgba(0,0,0,.28)'; k.fillRect(i, 0, 9, H); k.fillStyle = 'rgba(255,240,210,.10)'; k.fillRect(i + 9, 0, 6, H); }
    for (let i = 0; i < 90; i++) { k.fillStyle = 'rgba(' + (h() < 0.7 ? '112,60,30,' : '15,12,10,') + h.entre(0.2, 0.65) + ')'; k.beginPath(); k.ellipse(h() * W, h() < 0.5 ? H - h() * 40 : h() * H, h.entre(4, 34), h.entre(2, 15), h() * 3, 0, 7); k.fill(); }
    k.strokeStyle = '#120d0b'; k.lineWidth = 12; k.strokeRect(3, 3, W - 6, H - 6);
  }));
  const caisseM = tole(512, 230, '#8f8673', true), flanc = tole(256, 230, '#7d7564', false), chassis = tole(512, 230, '#2c2a29', false);
  const corps = new T.Mesh(new T.BoxGeometry(4.4, 1.75, 1.9), [flanc, flanc, caisseM, caisseM, chassis, caisseM]); corps.position.set(0, 0.9, 0); corps.rotation.z = 0.015; corps.castShadow = corps.receiveShadow = true; c.add(corps);
  const noir = M.M(0x131315, { roughness: 0.95 }), jante = M.M(0x6b5546, { roughness: 0.7, metalness: 0.4 });
  for (const rx of [-1.55, -0.7, 1.4]) for (const ry of [0.45, 1.45]) {
    const p = new T.Mesh(new T.CylinderGeometry(0.4, 0.4, 0.3, 14), noir); p.rotation.x = Math.PI / 2; p.position.set(rx, ry, 1.08); p.castShadow = true; c.add(p);
    const j = new T.Mesh(new T.CylinderGeometry(0.2, 0.2, 0.34, 10), jante); j.rotation.x = Math.PI / 2; j.position.copy(p.position); c.add(j);
  }
  // la cabine, tordue, au bout
  const cab = new T.Group(); cab.position.set(cote * 2.95, 0, 0.15); cab.rotation.set(0, -cote * 0.35, cote * 0.08); c.add(cab);
  const rouge = tole(200, 200, '#7a2e26', false), vitre = M.M(0x141c26, { roughness: 0.2, metalness: 0.6 });
  const b = new T.Mesh(new T.BoxGeometry(1.35, 1.55, 1.8), rouge); b.position.y = 0.8; b.castShadow = true; cab.add(b);
  M.box(0.9, 0.5, 0.05, vitre, 0, 1.12, 0.93, cab); M.box(0.05, 0.5, 1.2, vitre, cote * 0.69, 1.12, 0, cab);
  boiteCol(x - 1.4, z, 1.0, 1.05); boiteCol(x + 0.2, z, 1.0, 1.05); boiteCol(x + 1.6, z, 0.8, 1.05); boiteCol(x + cote * 2.8, z - 0.1, 0.75, 1.0);
  M.flatDecal('taches_4', x - cote * 1, z + 2.2, 3.2, h() * 6, g);
}
function brasier(g, x, z) { // baril en feu : un repere dans le noir
  M.baril('objets_1', g, x, z, 0.36, 0.9);
  boiteCol(x, z, 0.38, 0.38);
  const flammes = [];
  for (let i = 0; i < 5; i++) { const s = new T.Sprite(new T.SpriteMaterial({ map: M.TEX_GLOW, color: i < 2 ? 0xffd27a : 0xff6a1e, transparent: true, depthWrite: false, blending: T.AdditiveBlending })); s.position.set(x, 1.05, z); g.add(s); flammes.push(s); }
  const lueur = M.pool(0xff7a28, 7, 7, 0.3, x, z, 0, g);
  R.feux.push({ flammes, lueur, x, z, f: x * 3 + z });
}
function fusee(g, x, z) { // fusee de detresse qui acheve de bruler : on voit l'obstacle de loin
  const b = M.box(0.07, 0.06, 0.36, M.M(0x8c2a20), x, 0.07, z, g); b.rotation.y = x;
  const s = new T.Sprite(new T.SpriteMaterial({ map: M.TEX_GLOW, color: 0xff3a20, transparent: true, depthWrite: false, blending: T.AdditiveBlending })); s.position.set(x, 0.2, z + 0.15); g.add(s);
  const lueur = M.pool(0xff2e18, 4.6, 4.6, 0.34, x, z, 0, g);
  R.fusees.push({ s, lueur, f: x * 5 });
}
function jerricanAuSol(g, x, z) {
  const j = new T.Group(); j.position.set(x, 0, z); g.add(j);
  const a = VH.jerrican('#b8372a'); a.scale.setScalar(1.15); a.rotation.y = 0.35; j.add(a);
  const b = VH.jerrican('#b8372a'); b.position.set(0.44, 0, 0.18); b.rotation.y = -0.5; j.add(b);
  const l = M.pool(0xff9a60, 2.2, 2.2, 0.22, 0, 0, 0, j); l.position.y = 0.05;
  return j;
}
function verdure(g, h) { // herbe seche et pierres le long de tout le trajet (le prototype n'en a qu'autour de la station)
  const N = 900, geo = new T.ConeGeometry(0.09, 0.45, 3); geo.translate(0, 0.2, 0);
  const im = new T.InstancedMesh(geo, new T.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 1 }), N);
  const o = new T.Object3D(), c = new T.Color(); let k = 0;
  while (k < N) {
    const cote = h() < 0.5 ? -1 : 1, x = cote * h.entre(3.8, cote < 0 ? 9 : 8), z = h.entre(-235, -48);
    for (let j = 0; j < 3 && k < N; j++) {
      const xx = x + h.entre(-0.25, 0.25), zz = z + h.entre(-0.25, 0.25), s = h.entre(0.6, 1.4);
      o.position.set(xx, M.groundH(xx, zz), zz); o.rotation.set(h.entre(-0.4, 0.4), h() * 6, h.entre(-0.4, 0.4)); o.scale.set(s, s * h.entre(0.8, 1.6), s); o.updateMatrix();
      im.setMatrixAt(k, o.matrix); c.setHex(h() < 0.55 ? 0x5a5634 : 0x3d4a2e).multiplyScalar(h.entre(0.75, 1.15)); im.setColorAt(k, c); k++;
    }
  }
  im.receiveShadow = true; g.add(im);
  const rm = new T.InstancedMesh(new T.DodecahedronGeometry(0.4, 0), M.M(0x4f5150), 60);
  for (let i = 0; i < 60; i++) { const cote = h() < 0.5 ? -1 : 1, x = cote * h.entre(5.4, 10), z = h.entre(-235, -48), s = h.entre(0.4, 1.4); o.position.set(x, M.groundH(x, z) + 0.05, z); o.rotation.set(h() * 3, h() * 3, h() * 3); o.scale.set(s, s * h.entre(0.5, 0.9), s); o.updateMatrix(); rm.setMatrixAt(i, o.matrix); }
  rm.castShadow = rm.receiveShadow = true; g.add(rm);
}

// ---------------------------------------------------------------- les obstacles du trajet
const OBSTACLES = {
  epave(g, z, s, h) { const yaw = s * h.entre(0.75, 1.35) + (h() < 0.5 ? Math.PI : 0); epave(g, s * h.entre(1.9, 2.4), z, yaw); M.flatDecal('taches_' + (4 + Math.floor(h() * 4)), s * 0.8, z + 1.8, 2.6, h() * 6, g); if (h() < 0.6) M.prop(4, s * h.entre(0.2, 0.8), z - 2.2, 0.55, g); },
  carambolage(g, z, s, h) { epave(g, s * 2.7, z, h.entre(-0.3, 0.3) + (h() < 0.5 ? Math.PI : 0)); epave(g, s * 1.0, z - 3.6, s * h.entre(0.5, 0.9), { paint: 0x4a4f55 }); M.flatDecal('taches_' + Math.floor(h() * 4), s * 0.2, z - 1.2, 3, h() * 6, g); M.flatDecal('cadavres_' + Math.floor(h() * 3), -s * 0.3, z - 1.8, 1.9, h() * 6, g); },
  barils(g, z, s, h) {
    for (let i = 0; i < 4; i++) { const x = s * (0.35 + i * 0.92) + h.entre(-0.15, 0.15), zz = z + h.entre(-0.5, 0.5); M.baril('objets_1', g, x, zz, 0.38, 0.95); boiteCol(x, zz, 0.42, 0.42); }
    M.barilCouche('objets_1', g, s * 1.4, 0.36, z + 1.8, 0.36, 0.95, h() * 3, 0x5a3420); boiteCol(s * 1.4, z + 1.8, 0.45, 0.45);
    M.prop(6, s * 3.2, z + 2.0, 0.8, g);
  },
  debris(g, z, s, h) {
    for (const [i, x, dz, H] of [[3, 0.7, 0, 0.9], [5, 1.8, -0.5, 1.0], [3, 2.9, 0.3, 1.05], [4, 1.2, 1.4, 0.6], [6, 3.4, 1.3, 0.8]]) { M.prop(i, s * x, z + dz, H, g); boiteCol(s * x, z + dz, 0.48, 0.42); }
    M.prop(7, -s * 0.4, z + 3.2, 0.85, g);
    M.flatDecal('taches_' + Math.floor(h() * 4), s * 1.6, z + 2, 2.4, h() * 6, g);
  },
  camion(g, z, s, h) { camion(g, s * 1.7, z, s, h); M.prop(3, s * 0.2, z + 2.6, 0.75, g); M.prop(6, -s * 0.5, z - 3.0, 0.7, g); },
};

// ---------------------------------------------------------------- construire le trajet
function construire(M_, p, L) {
  const graine = p.graine || 1, danger = clamp(p.danger || 1, 1, 3), g = L.g, h = hasard(graine);
  Object.assign(M.ZONE, { x0: -4.9, x1: 4.55, z0: ARRIVEE - 16, z1: DEPART + 12 });
  R = { g, h, graine, danger, p, dyn: [], feux: [], fusees: [], spawns: [], barrage: null, carburant: null, jer: null, t: 0, tForet: 7, tVague: 0, hordeZ: [], pousse: 0 };
  S = { evs: choisirEvenements(graine, danger), carb: 0, carbPris: 0, jer: 0, jerPris: 0, marche: 0, arrive: 0, pousses: 0 };
  verdure(g, h);

  // obstacles : un tous les 22 a 28 m, tantot a gauche tantot a droite ; jamais plus de quelques secondes de ligne droite
  const sac_ = ['epave', 'barils', 'carambolage', 'debris', 'epave', 'carambolage'];
  let z = h.entre(0, 6), cote = h() < 0.5 ? -1 : 1, i = Math.floor(h() * 6), camionMis = false, n = 0;
  const finObstacles = p.choix ? -148 : ARRIVEE + 20; // avec un embranchement (js/embranchement.js), rien ne bouche la fourche
  while (z > finObstacles) {
    const ev = S.evs.find(e => Math.abs(e.z - z) < (e.t === 'horde' ? 12 : 13));
    if (!ev) {
      let type = sac_[i++ % sac_.length];
      if (!camionMis && n >= 2 && (z < -90 || h() < 0.3)) { type = 'camion'; camionMis = true; }
      OBSTACLES[type](g, z, cote, h);
      R.spawns.push({ z: z - h.entre(6, 11), x: -cote * h.entre(0.5, 3), n: h() < 0.25 + danger * 0.2 ? 2 : 1, fait: false });
      cote = -cote; n++;
      z -= h.entre(22, 28);
    } else z -= 7;
  }
  // habillage des bords : vieilles carcasses dans le talus, taches, corps
  for (let k = 0; k < 9; k++) { const zz = 18 - k * 27 + h.entre(-7, 7), x = -h.entre(7.2, 8.6); epave(g, x, zz, h() * 6.3, { col: false, y: M.groundH(x, zz) - 0.15, rz: h.entre(-0.18, 0.18), rx: h.entre(-0.1, 0.1) }); }
  for (let k = 0; k < 16; k++) M.flatDecal(k % 4 ? 'taches_' + Math.floor(h() * 8) : 'cadavres_' + Math.floor(h() * 3), h.entre(-3.2, 3.2), 22 - k * 14.5 + h.entre(-5, 5), k % 4 ? h.entre(1.4, 2.8) : 1.9, h() * 6, g);
  brasier(g, -4.7, Math.round(h.entre(-34, -22))); brasier(g, 4.1, Math.round(h.entre(-176, -160)));
  planche(g, ['LES SALINES', 'TOUT DROIT, AU NORD'], -5.3, DEPART - 13, 0.35);
  planche(g, [['ILS ENTENDENT TOUT', 'ROULEZ DOUCEMENT', 'NE VOUS ARRÊTEZ PAS', 'DERNIÈRE POMPE DERRIÈRE VOUS'][graine % 4]], -5.4, -73, 0.45, { fond: '#4c3a2a', encre: '#d9c7a4', w: 2.5 });
  const nom = String((p.choix && p.choix[1] ? p.choix[1].lieu || p.choix[1].nom : p.nom) || 'Prochaine halte').toUpperCase();
  planche(g, [nom, 'C’EST ICI'], -5.1, ARRIVEE - 2, 0.3, { w: 2.5 });
  M.pool(0xffc880, 6, 6, 0.16, -3.6, ARRIVEE - 1, 0, g);

  // le coup dur "route barree" se voit de loin
  for (const e of S.evs) if (e.t === 'barrage') {
    const B = new T.Group(); B.position.set(0, 0, e.z); g.add(B);
    const tronc = new T.Group(); B.add(tronc);
    const ecorce = VH.matDessin(VH.toileCanvas(256, 64, (c, W, H) => { c.fillStyle = '#6a4c33'; c.fillRect(0, 0, W, H); for (let k = 0; k < 70; k++) { c.fillStyle = k % 3 ? 'rgba(30,18,10,.6)' : 'rgba(170,130,90,.45)'; c.fillRect(h() * W, h() * H, h.entre(10, 46), h.entre(2, 5)); } }));
    const coupe = M.E(0xc79c66, 0x5a4020, 0.6), feuille = M.E(0x34513a, 0x14241a, 0.7);
    const t1 = M.cyl(0.36, 0.46, 8.4, 9, ecorce, 0.1, 0.46, 0, tronc); t1.rotation.z = Math.PI / 2 + 0.02;
    const bout = M.cyl(0.35, 0.35, 0.05, 9, coupe, -4.12, 0.55, 0, tronc); bout.rotation.z = Math.PI / 2;
    for (let k = 0; k < 7; k++) { const b = M.cyl(0.05, 0.11, h.entre(0.9, 1.7), 5, ecorce, -2.8 + k * 0.95, 0.85, h.entre(-0.3, 0.3), tronc); b.rotation.set(h.entre(-1, 1), 0, h.entre(-0.9, 0.9)); }
    for (const [x, s] of [[3.6, 1.2], [4.3, 0.95], [2.8, 0.7], [-0.6, 0.45]]) { const c = M.mesh(new T.ConeGeometry(s * 0.8, s * 1.7, 7), feuille, x, s * 0.65, h.entre(-0.4, 0.4), tronc); c.rotation.z = -1.1; }
    for (const [x, dz] of [[-3.3, 1.0], [-1.0, 0.85], [1.7, 1.05]]) M.prop(x > 0 ? 5 : 3, x, e.z + dz, 0.8, g);
    planche(g, ['ROUTE FERMÉE'], -3.4, e.z + 2.2, 0.15, { fond: '#7c2a1f', w: 1.7 });
    epave(g, 3.1, e.z - 2.4, 1.2, { col: false });
    fusee(g, -1.9, e.z + 2.7); fusee(g, 2.9, e.z + 1.9);
    const col = boiteCol(-0.4, e.z, 6.4, 0.75);
    R.barrage = { e, tronc, col, k: 0 };
  }
  // une voiture abandonnee avec de l'essence dans le coffre (les bidons n'apparaissent que si on en a besoin)
  {
    const e = S.evs[0], zc = e.z - (e.t === 'barrage' ? -24 : 20) - 3;
    let zz = clamp(Math.round(zc), -120, -40);
    // une place libre sur l'accotement gauche
    for (let k = 0; k < 14; k++) { if (!M.COL.some(b => b.x0 < -2.6 && b.x1 > -5.2 && b.z0 < zz + 3.4 && b.z1 > zz - 3.4)) break; zz += (k % 2 ? 1 : -1) * (k + 1) * 1.7; }
    epave(g, -4.1, zz, 0.12, { paint: 0x4b4438 });
    const j = jerricanAuSol(g, -3.1, zz + 2.75); j.visible = false;
    R.carburant = { x: -3.1, z: zz + 2.75, objet: j };
  }
  ZR.emit('routeConstruite', R);
}

// ================================================================ AIDES (hote)
const vivants = () => M.ZOMBIES.filter(Z => !Z.dead);
function creer(liste) {
  if (!ZR.hote) return [];
  if (ZR.zombies && ZR.zombies.peupler) return ZR.zombies.peupler(liste);
  return liste.map(o => M.spawnZombie(o));
}
function surgir(x, z, vers) { // un Cendreux sort du noir et vient voir
  if (ZR.embranchement) x = ZR.embranchement.decal(x, z, vers);
  const type = R.h() < 0.08 * R.danger ? 'galopeur' : R.h() < 0.12 ? 'trainard' : 'errant';
  const l = creer([{ x, z, type, path: [[x, z], [clamp(x * 0.2, -2, 2), z + (Math.random() - 0.5) * 5]] }]);
  for (const Z of l) { Z.state = 'curieux'; Z.but = { x: vers.x, z: vers.z }; Z.curT = 25; }
  return l;
}
const dist2 = Z => hyp(Z.rig.root.position.x - V.x, Z.rig.root.position.z - V.z);
function portee() { // a quelle distance le moteur attire
  if (V.type === 'velo') return 7;
  return VH.amel('silencieux') ? 10 : 22;
}
function front() { // la progression : le vehicule si on est dedans, sinon le marcheur le plus avance
  if (VH.occupe()) return V.z;
  const l = M.joueurs().filter(p => !p.st.aTerre);
  return l.length ? Math.min(...l.map(p => p.st.pos.z)) : ST.pos.z;
}
const destination = () => R.p.nom || (ZR.run && ZR.run.destination && ZR.run.destination.nom) || 'la prochaine halte';
const jusqua = () => ZR.jusqua(destination());
const butRoute = () => ZR.effet('veh:but', { t: (V.present && VH.utilisable() ? 'Roule ' : 'Marche ') + jusqua() });
const annonce = t => ZR.effet('veh:annonce', { t, k: 'danger' });
const son = n => ZR.effet('veh:son', { n });

// ---------------------------------------------------------------- les Cendreux contre la voiture (appele par l'IA pour l'etat 'assaut')
function assaut(Z, dt, def) {
  const p = Z.rig.root.position;
  const interesse = VH.occupe() && V.moteur && dist2(Z) < portee() + 5;
  if (Z.traverse && !interesse) { // la horde descend la route sans rien chercher
    Z.couloir = Z.couloir === undefined ? p.x : Z.couloir;
    const ox = p.x, oz = p.z, pas = Z.traverse * dt;
    // des obstacles devant : il vise le passage libre le plus proche, sans jamais s'arreter tout a fait
    const murs = M.COL.filter(b => b !== M.CAR_COL && b.x1 - b.x0 < 9 && b.z0 < p.z + 1.8 && b.z1 > p.z - 0.3);
    const libre = x => !murs.some(b => x > b.x0 - 0.3 && x < b.x1 + 0.3);
    let voie = Z.couloir + Math.sin(p.z * 0.19 + Z.id) * 0.4;
    if (!libre(voie)) for (let d = 0.3; d < 9; d += 0.3) { const a = Z.couloir - d, c = Z.couloir + d; if (a > -4.3 && libre(a)) { voie = a; break; } if (c < 4.2 && libre(c)) { voie = c; break; } }
    const gene = !libre(p.x);
    p.x += clamp(voie - p.x, -pas * (gene ? 1.1 : 0.45), pas * (gene ? 1.1 : 0.45)); p.z += pas * (gene ? 0.4 : 1);
    if (V.present) { const l = VH.local(p.x, p.z), t = VH.TYPES[V.type]; if (Math.abs(l.x) < t.hw + 0.45 && Math.abs(l.z) < t.hl + 0.45) { const c = VH.monde((l.x >= 0 ? 1 : -1) * (t.hw + 0.5), l.z); p.x = c.x; p.z = c.z + pas * 0.6; } }
    Z.yaw = M.angLerp(Z.yaw, Math.atan2(p.x - ox, Math.max(0.001, p.z - oz)), 1 - Math.exp(-dt * 4));
    return Z.traverse * 0.8;
  }
  if (!interesse) { Z.state = 'perdu'; Z.fouilleT = 4; Z.coinT = 0; return 0; }
  Z.couloir = undefined; // il se detourne vers la voiture ; moteur coupe, ceux de la horde reprendront leur route
  const d = VH.distance(p.x, p.z);
  if (d > 0.6) {
    const l = VH.local(p.x, p.z), but = VH.monde((l.x >= 0 ? 1 : -1) * (VH.TYPES[V.type].hw + 0.3), clamp(l.z, -1.8, 1.8));
    but.x = clamp(but.x, M.ZONE.x0 + 0.3, M.ZONE.x1 - 0.2);
    const v = def ? def.curieux * 1.5 : 1.3;
    if (ZR.zombies && ZR.zombies.aller) return ZR.zombies.aller(Z, but.x, but.z, v, dt);
    return M.bougerZombie(Z, new T.Vector3(but.x, 0, but.z), v, dt);
  }
  Z.yaw = M.angLerp(Z.yaw, Math.atan2(V.x - p.x, V.z - p.z), 1 - Math.exp(-dt * 8));
  Z.frappe = (Z.frappe === undefined ? 0.7 : Z.frappe) - dt;
  if (Z.frappe <= 0 && Math.abs(V.v) < 2.5) { // ils cognent sur la tole
    Z.frappe = 1.7 + Math.random() * 0.8;
    if (V.type === 'velo') V.places.forEach(j => { if (j >= 0) M.blesser(j, 9, 0, 0); });
    else { ZR.effet('veh:secousse', { a: 0.13 }); son('coup'); VH.abimer(def && def.casse ? 1.4 * def.casse : 1.4); }
  }
  return 0.25;
}
function attirer() { // le moteur tourne : ceux qui sont a portee foncent dessus
  if (!VH.occupe() || !V.moteur) return;
  const p0 = portee();
  for (const Z of M.ZOMBIES) {
    if (Z.dead || (Z.state !== 'erre' && Z.state !== 'curieux' && Z.state !== 'perdu') || Z.stun > 0) continue;
    if (dist2(Z) < p0 * (Z.state === 'curieux' ? 1 : 0.75)) { Z.state = 'assaut'; Z.reflexe = 0; if (Math.random() < 0.3) son('grogne'); }
  }
}

// ================================================================ LES COUPS DURS (hote)
function evenements(dt) {
  for (const e of S.evs) {
    if (e.st === 2) continue;
    const devant = front() - e.z; // metres avant d'y etre
    if (e.t === 'barrage') {
      if (e.st === 0 && devant < 19) { e.st = 1; R.tVague = 2.5; R.vagues = 0; annonce('Route barrée'); ZR.effet('veh:but', { t: 'Dégage la route' }); }
      if (e.st === 1) vague(dt, e.z + 4, seul() ? 7.0 : 5.0, (seul() ? 1 : 2) + R.danger); // seul, personne ne couvre : moins de monde
    } else if (e.t === 'panne') {
      if (e.st === 0 && VH.occupe() && V.moteur && V.type !== 'velo' && V.z < e.z) {
        e.st = 1; V.panne = true; V.moteur = false; R.tVague = 4; R.vagues = 0; son('panne'); annonce('Le moteur lâche');
        ZR.effet('veh:but', { t: VH.sac().pieces > 0 ? 'Répare sous le capot' : 'Pas de pièce : pousse' });
      } else if (e.st === 0 && V.type === 'velo' && front() < e.z) e.st = 2;
      if (e.st === 1) {
        vague(dt, V.z, seul() ? 8.5 : 7.0, (seul() ? 0 : 1) + R.danger);
        if (R.pousse > 0) { const d = Math.min(R.pousse, 3.2 * dt); R.pousse -= d; pousserDe(d); }
      }
    } else if (e.t === 'horde') {
      if (e.st === 0 && VH.occupe() && V.type !== 'velo' && devant < 31) lancerHorde(e);
      else if (e.st === 0 && devant < 24) lancerHorde(e);
      if (e.st === 1) {
        e.k += dt;
        const z = front();
        const reste = R.hordeZ.filter(Z => !Z.dead && M.ZOMBIES.includes(Z) && Z.rig.root.position.z < z + 9 && Z.rig.root.position.z > z - 40);
        if ((e.k > 4 && reste.length <= 1) || e.k > 19) {
          e.st = 2; for (const Z of R.hordeZ) if (M.ZOMBIES.includes(Z)) Z.traverse = Z.traverse && 1.9; butRoute();
          ZR.effet('zrLigne', { t: 'Ils sont passés.', d: 3000 });
        }
      }
    }
  }
}
const seul = () => M.joueurs().length < 2;
function vague(dt, z, delai, max) { // pendant qu'on est arrete, ils arrivent un par un
  R.tVague -= dt;
  if (R.tVague > 0 || R.vagues >= max || vivants().length > 9) return;
  R.tVague = delai - R.danger * 0.6; R.vagues++;
  const derriere = R.vagues % 3 === 0;
  surgir(R.vagues % 2 ? -4.5 : 4.2, z + (derriere ? 13 : -3 + Math.random() * 11), { x: ST.pos.x, z: ST.pos.z });
  if (R.vagues === 1) son('grogne');
}
function lancerHorde(e) {
  e.st = 1; e.k = 0;
  const n = 9 + R.danger * 2, base = front() - 15, liste = [];
  for (let i = 0; i < n; i++) {
    const x = -4.2 + ((i * 3.1) % 8) + (R.h() - 0.5) * 0.8, z = base - i * 0.8 - R.h() * 2;
    liste.push({ x, z, yaw: 0, type: i === 5 && R.danger > 2 ? 'bloc' : i % 7 === 3 ? 'galopeur' : 'errant', path: [[x, z + 30]] });
  }
  // les errants qui trainaient la rejoignent : on fait de la place
  for (const Z of vivants()) if (dist2(Z) > 16) M.retirerZombie(Z);
  R.hordeZ = creer(liste);
  for (const Z of R.hordeZ) { Z.state = 'assaut'; Z.traverse = 2.0 + Math.random() * 0.6; Z.yaw = 0; }
  son('horde'); annonce('Une horde');
  ZR.effet('veh:but', { t: VH.occupe() && V.type !== 'velo' ? 'Coupe le moteur et attends' : 'Reste baissé et attends' });
}
function pousserDe(d) { // on pousse en redressant les roues : toujours dans l'axe de la route, en contournant ce qui gene
  const nez = (x, z) => M.COL.some(b => b !== M.CAR_COL && b.x1 - b.x0 < 9 && x + 1.0 > b.x0 && x - 1.0 < b.x1 && z - 2.5 < b.z1 && z - 1.2 > b.z0);
  let x = V.x + clamp(clamp(V.x, -2.2, 2.2) - V.x, -d * 0.5, d * 0.5), z = V.z - d;
  if (nez(x, z)) {
    let voie = null;
    for (let e = 0.4; e < 8 && voie === null; e += 0.4) for (const c of [V.x - e, V.x + e]) if (c > -3.9 && c < 3.4 && !nez(c, z)) { voie = c; break; }
    if (voie !== null) { x = V.x + clamp(voie - V.x, -d, d); z = V.z - d * 0.15; }
  }
  const yaw = M.angLerp(V.yaw, Math.PI, Math.min(1, d * 0.5));
  VH.poser(V.type, x, z, yaw, true);
}
ZR.surDemande('route:degager', () => { const B = R && R.barrage; if (!B || B.e.st === 2) return; B.e.st = 2; son('casse'); ZR.bruit(0, B.e.z, 18, 'casse'); butRoute(); });
ZR.surDemande('route:reparer', () => {
  const e = S && S.evs.find(q => q.t === 'panne' && q.st === 1); if (!e || VH.sac().pieces <= 0) return;
  VH.sac().pieces--; e.st = 2; V.panne = false; son('clou'); ZR.effet('veh:sac', {}); butRoute();
});
ZR.surDemande('route:pousser', () => {
  const e = S && S.evs.find(q => q.t === 'panne' && q.st === 1); if (!e) return;
  S.pousses++; R.pousse = 5; ZR.bruit(V.x, V.z, 12, 'casse'); son('porte');
  if (S.pousses >= 2) { e.st = 2; V.panne = false; R.pousse = 5; son('moteur_demarre'); butRoute(); }
});
ZR.surDemande('route:essence', (d, j) => {
  const quoi = d.q === 'jer' ? 'jer' : 'carb';
  if (!S || (quoi === 'jer' ? !S.jer || S.jerPris : !S.carb || S.carbPris)) return;
  if (quoi === 'jer') S.jerPris = 1; else S.carbPris = 1;
  const r = VH.run(); r.essence = Math.min(r.essenceMax || 40, r.essence + (quoi === 'jer' ? 5 : 9));
  son('butin'); ZR.effet('veh:sac', {});
  if (!S.marche) butRoute();
});

// ================================================================ PANNE SECHE, EPAVE, MARCHE
ZR.on('panneSeche', () => {
  if (!R || !ZR.hote) return;
  // une chance sur deux et quelques : des bidons dans une carcasse juste a cote
  if (!S.jer && hasard(R.graine + 91)() < 0.65) {
    // la voiture roule encore une huitaine de metres sur son elan : la carcasse est juste un peu plus loin, a une place libre
    const x = V.x > 0 ? -3.6 : 2.9;
    let z = V.z - 11;
    const pris = (px, pz) => M.COL.some(b => b !== M.CAR_COL && b.x1 - b.x0 < 0.5 + 8 && b.x1 - b.x0 > 0.7 && px + 1.6 > b.x0 && px - 1.6 < b.x1 && pz + 7 > b.z0 && pz - 3 < b.z1);
    for (let k = 0; k < 12 && pris(x, z); k++) z += k % 2 ? (k + 1) * 1.2 : -(k + 1) * 1.2;
    z = Math.max(ARRIVEE + 6, z);
    S.jer = [Math.round(x * 10) / 10, Math.round(z * 10) / 10];
  }
  ZR.effet('veh:but', { t: 'Cherche de l’essence, ou marche' });
});
ZR.on('vehiculeDetruit', () => { if (R && ZR.hote) ZR.effet('veh:but', { t: 'Marche ' + jusqua() }); });

function abandonne() { return V.type !== 'velo' && V.present && (V.hs || V.panne || VH.run().essence <= 0); }
function verifierMarche() {
  if (S.marche || VH.occupe()) return;
  if (!abandonne()) return;
  const seuil = V.panne ? 24 : 15;
  if (!M.joueurs().some(p => !p.st.aTerre && p.st.pos.z < V.z - seuil)) return;
  if (V.z - ARRIVEE < 75) { S.marche = 1; VH.vehRun().type = 'pied'; return; } // plus tres loin : on y va pour de vrai
  marcher();
}
function marcher() {
  S.marche = 1;
  const reste = clamp((front() - ARRIVEE) / LONG, 0.1, 1), km = (R.p.km || 30) * reste;
  const run = VH.run(); VH.vehRun().type = 'pied';
  run.heure = ((run.heure || 18) + clamp(km / 12, 0.5, 2.5)) % 24; // marcher mange l'apres-midi
  for (const e of S.evs) { if (e.st !== 2 && e.z > MARCHE_Z - 10) e.st = 2; }
  const velo = hasard(R.graine + 57)() < 0.75;
  ZR.effet('route:marche', { z: MARCHE_Z, km: Math.round(km) });
  R.apresMarche = { t: 1.4, velo };
}
function installerFin() { // ce qui attend sur le dernier troncon
  for (const Z of M.ZOMBIES.slice()) M.retirerZombie(Z);
  const z = MARCHE_Z, l = [];
  const pos = [[2.2, z - 17], [-3.0, z - 26], [0.6, z - 37], [-4.2, z - 44], [3.0, z - 52], [-1.0, z - 56]];
  for (let i = 0; i < 2 + R.danger; i++) l.push({ x: pos[i][0], z: pos[i][1], type: i === 2 && R.danger > 1 ? 'galopeur' : 'errant', path: [[pos[i][0], pos[i][1]], [-pos[i][0] * 0.5, pos[i][1] + 5]] });
  creer(l);
  R.spawns.forEach(s => { if (s.z > z - 56) s.fait = true; });
  if (R.apresMarche.velo) { VH.vehRun().type = 'pied'; VH.prendreVelo(-2.6, z - 9); S.velo = 1; }
  ZR.effet('veh:but', { t: 'Marche ' + jusqua() });
}
const voile = document.createElement('div'); voile.id = 'veh-voile'; voile.innerHTML = '<span></span><small></small>'; document.body.appendChild(voile);
let voileT = 0, voileFin = null;
ZR.surEffet('route:marche', d => {
  voile.firstChild.textContent = 'Vous marchez…';
  voile.lastChild.textContent = d.km > 0 ? d.km + ' kilomètres, le sac sur le dos' : '';
  voile.classList.add('on'); ZR.son.moteur(null);
  voileT = 3.2; voileFin = () => {
    ST.pos.set(-0.4 - ZR.moi * 1.2, 0, d.z + ZR.moi * 0.6); ST.yaw = Math.PI; ST.vel.set(0, 0, 0); CAM.followInit = false;
    if (M.partenaire) { M.partenaire.st.pos.set(-0.4 - (1 - ZR.moi) * 1.2, 0, d.z); M.partenaire.net = null; }
  };
});

// ================================================================ ARRIVEE
function arriver() {
  if (S.arrive) return; S.arrive = 1;
  if (ZR.embranchement) ZR.embranchement.assurer();
  if (!VH.occupe() && V.type !== 'velo') VH.vehRun().type = 'pied'; // le vehicule est reste en chemin
  if (!VH.occupe() && V.type === 'velo') VH.vehRun().type = 'pied';
  ZR.son.moteur(null);
  if (ZR.partie && ZR.partie.arriver) ZR.partie.arriver();
  else M.fondu(() => M.chargerLieu('station', {}));
}

// ================================================================ BOUCLE
function maj(dt, t) {
  if (!R) return;
  R.t += dt;
  // feux
  for (const f of R.feux) {
    f.flammes.forEach((s, i) => { const k = t * (5 + i) + i * 2 + f.f; const e = 0.34 + Math.sin(k) * 0.1 + (i < 2 ? -0.06 : 0.12); s.position.set(f.x + Math.sin(k * 0.7) * 0.1, 1.0 + i * 0.14 + Math.abs(Math.sin(k * 0.5)) * 0.14, f.z + Math.cos(k * 0.9) * 0.08); s.scale.set(e * 1.1, e * 1.6, 1); s.material.opacity = 0.75 - i * 0.09; });
    f.lueur.material.opacity = 0.24 + Math.sin(t * 11 + f.f) * 0.05 + Math.sin(t * 23) * 0.025;
  }
  for (const f of R.fusees) { const k = 0.75 + Math.sin(t * 29 + f.f) * 0.15 + Math.sin(t * 7.3) * 0.1; f.s.scale.set(0.75 * k, 0.55 * k, 1); f.lueur.material.opacity = 0.34 * k; }
  // arbre degage : il roule sur le bas-cote
  const B = R.barrage;
  if (B && B.e.st === 2) {
    if (B.col) { for (const a of [M.COL, M.lieu.cols]) { const i = a.indexOf(B.col); if (i >= 0) a.splice(i, 1); } B.col = null; }
    if (B.k < 1) { B.k = Math.min(1, B.k + dt / 0.9); const k = M.ease(B.k); B.tronc.position.set(-5.6 * k, 0, -0.6 * k); B.tronc.rotation.y = -1.35 * k; }
  }
  R.carburant.objet.visible = !!S.carb && !S.carbPris;
  if (S.jer && !R.jer) {
    const [x, z] = S.jer, c = x < 0 ? -1 : 1, n0 = M.COL.length;
    epave(R.g, x + c * 0.35, z - 0.6, 0.15 * c, { paint: 0x55504a });
    const obj = jerricanAuSol(R.g, x - c * 0.95, z + 1.2);
    R.dyn.push(...M.COL.slice(n0));
    R.jer = { x: x - c * 0.95, z: z + 1.2, objet: obj };
  }
  if (R.jer) R.jer.objet.visible = !S.jerPris;
  if (voileT > 0) {
    voileT -= dt;
    if (voileT < 1.9 && voileFin) { voileFin(); voileFin = null; }
    if (voileT <= 0.7) voile.classList.remove('on');
  }
  if (!ZR.hote) return;

  // ---- l'hote fait vivre le trajet
  if (!R.pret && R.t > 0.35) {
    R.pret = true;
    const run = VH.run();
    if (VH.vehRun().type === 'pied' && !V.present) marcher();
    else {
      const besoin = VH.conso(R.p.km || 30, V.type);
      if (V.type !== 'velo' && run.essence < besoin * 1.3) S.carb = 1;
      butRoute();
    }
  }
  if (!R.pret) return;
  if (R.apresMarche && R.apresMarche.t > 0) { R.apresMarche.t -= dt; if (R.apresMarche.t <= 0) installerFin(); return; }
  const z = front();
  // les Cendreux deja sur la chaussee
  for (const s of R.spawns) if (!s.fait && z - s.z < 27) {
    s.fait = true;
    if (S.evs.some(e => e.st === 1 && e.t === 'horde')) continue;
    const l = [];
    for (let i = 0; i < s.n && vivants().length + i < 10; i++) { const x = clamp(s.x + i * 1.6, -4, 3.8), zz = s.z - i * 2.2; l.push({ x, z: zz, type: 'errant', path: [[x, zz], [clamp(-x, -3, 3), zz + 4], [x, zz - 3]] }); }
    creer(l);
  }
  // ceux que le moteur tire de la foret
  const hordeActive = S.evs.some(e => e.st === 1 && e.t === 'horde');
  if (VH.occupe() && V.moteur && V.type !== 'velo' && !hordeActive && z > ARRIVEE + 25) {
    R.tForet -= dt * (VH.amel('silencieux') ? 0.4 : 1);
    if (R.tForet <= 0) {
      R.tForet = 10 - R.danger * 1.8 + R.h() * 3;
      if (vivants().length < 5 + R.danger) surgir(R.h() < 0.5 ? -4.6 : 4.2, V.z - 10 - R.h() * 9, { x: V.x, z: V.z });
    }
  }
  attirer();
  evenements(dt);
  // loin derriere : on les oublie
  for (const Z of M.ZOMBIES.slice()) if (Z.rig.root.position.z > z + 34 && !(ST.action && ST.action.Z === Z)) M.retirerZombie(Z);
  verifierMarche();
  if (z < ARRIVEE && (VH.occupe() || M.joueurs().filter(p => !p.st.aTerre).every(p => p.st.pos.z < ARRIVEE + 1))) arriver();
}

ZR.lieux.route = {
  construire, maj, assaut,
  voiture: [1.6, DEPART, Math.PI],
  depart: [-0.4, DEPART + 0.5, Math.PI],
  camYaw: 0.42,
  sansHorde: true, // les hordes du trajet sont les siennes
};
ZR.on('lieu', L => { // on arrive sur la route : le vehicule a pu etre place avant la fin de la construction
  voile.classList.remove('on'); voileT = 0; voileFin = null;
  if (L.nom !== 'route') { R = null; S = null; }
});
ZR.on('lieuFerme', L => {
  if (L && L.nom === 'route' && R) { for (const c of R.dyn) { const i = M.COL.indexOf(c); if (i >= 0) M.COL.splice(i, 1); } R = null; }
});

// ---------------------------------------------------------------- bouton d'action sur la route (a pied)
M.ajouterAction(() => {
  if (!R || !S || ST.cache || !M.lieu || M.lieu.nom !== 'route') return null;
  const x = ST.pos.x, z = ST.pos.z;
  const B = R.barrage;
  if (B && B.e.st !== 2 && z - B.e.z > 0 && z - B.e.z < 2.4) {
    let tic = 0;
    return { prio: 6, texte: 'Dégager la route', duree: 6, pendant: dt => { tic += dt; if (Math.random() < dt * 1.6) { ZR.bruit(x, B.e.z, 13, 'casse'); ZR.son.jouer('casse'); M.puff(x + (Math.random() - 0.5) * 2, B.e.z + 0.5, 2, null, true); } }, faire: () => ZR.demande('route:degager', {}) };
  }
  if (V.panne && V.present && !VH.occupe()) {
    const capot = VH.monde(0, 2.7), arriere = VH.monde(0, -2.7);
    const repare = VH.sac().pieces > 0;
    if (repare && hyp(x - capot.x, z - capot.z) < 1.8) return { prio: 6, texte: 'Réparer', duree: 6, pendant: dt => { if (Math.random() < dt * 1.8) { ZR.bruit(x, z, 11, 'clou'); ZR.son.jouer('clou'); } }, faire: () => ZR.demande('route:reparer', {}) };
    if (!repare && (hyp(x - arriere.x, z - arriere.z) < 1.8 || VH.distance(x, z) < 1.0)) return { prio: 6, texte: 'Pousser', duree: 3.2, faire: () => ZR.demande('route:pousser', {}) };
  }
  for (const [q, o, actif] of [['carb', R.carburant, S.carb && !S.carbPris], ['jer', R.jer, S.jer && !S.jerPris]]) {
    if (o && actif && hyp(x - o.x, z - o.z) < 1.7) return { prio: 6, texte: 'Prendre l’essence', duree: 1.8, faire: () => ZR.demande('route:essence', { q }) };
  }
  return null;
});

// ---------------------------------------------------------------- synchro hote -> invite
ZR.synchro('route', {
  ecrire: () => S ? [S.evs.map(e => e.st), S.carb, S.carbPris, S.jer, S.jerPris, S.marche] : undefined,
  lire: d => { if (!S) return; d[0].forEach((st, i) => { if (S.evs[i]) S.evs[i].st = st; }); S.carb = d[1]; S.carbPris = d[2]; S.jer = d[3]; S.jerPris = d[4]; S.marche = d[5]; },
});

ZR.route = {
  longueur: LONG, depart: DEPART, arrivee: ARRIVEE,
  hordeProche: () => !!(S && S.evs.some(e => e.t === 'horde' && e.st === 1)),
  arretUtile: () => {
    if (!S || !R) return false;
    const pres = o => o && Math.abs(o.z - V.z) < 16; // un bidon a cote, pas a l'autre bout de la route
    return S.evs.some(e => e.st === 1 && e.t !== 'horde') || !!(S.carb && !S.carbPris && pres(R.carburant)) || !!(S.jer && !S.jerPris && pres(R.jer));
  },
  get etat() { return S; }, get decor() { return R; }, evenements: choisirEvenements,
};
})();
