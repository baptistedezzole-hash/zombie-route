// VEHICULE : le break du prototype (et le van, le velo) conduit DANS le monde 3D. Lent, lourd, bruyant.
// L'hote simule ; l'invite predit sa conduite et se recale. Voir ARCHITECTURE.md.
(function () {
'use strict';
const ZR = window.ZR, M = ZR && ZR.M; if (!M) return;
const T = M.T, car = M.car, ST = M.ST, CAM = M.CAM, INPUT = M.INPUT, clamp = M.clamp, lerp = M.lerp;
const FIDELE = ZR.Q.has('fidele'); // captures de reference : le vehicule ne propose rien

// ---------------------------------------------------------------- la run (repli tant que js/partie.js n'existe pas)
const FAUX = { actif: false, heure: 18, essence: 14, essenceMax: 40, sac: { planches: 0, pieces: 1, bandages: 1, balles: 6 }, veh: { type: 'break', etat: 100, ameliorations: [] }, destination: null, stats: { tues: 0, fouilles: 0, nuits: 0, km: 0 } };
const run = () => ZR.run || FAUX;
const vehRun = () => run().veh || FAUX.veh;
const amel = n => (vehRun().ameliorations || []).includes(n);
const sac = () => run().sac || FAUX.sac;

// vmax en m/s (7,5 = 27 km/h), acc en m/s2, conso en litres par km de carte
const TYPES = {
  break: { vmax: 7.5, acc: 2.2, wb: 2.9, r: 0.95, offs: [-1.32, 0, 1.32], hw: 0.98, hl: 2.22, conso: 0.22, bruit: 22 },
  van: { vmax: 6.8, acc: 1.8, wb: 3.1, r: 1.02, offs: [-1.4, 0, 1.4], hw: 1.05, hl: 2.35, conso: 0.30, bruit: 25 },
  velo: { vmax: 4.4, acc: 2.0, wb: 1.15, r: 0.42, offs: [-0.5, 0.5], hw: 0.35, hl: 0.9, conso: 0, bruit: 0 },
};

const V = {
  type: 'break', x: 1.9, z: 7.5, yaw: Math.PI + 0.06, v: 0, s: 0, w: 0, acc: 0,
  places: [-1, -1],        // [conducteur, passager] = numero du joueur, -1 = libre
  moteur: false,           // moteur qui tourne (bruit, phares)
  hs: false,               // detruit
  panne: false,            // panne mecanique (route)
  torche: Math.PI,         // direction de la lampe du passager
  present: true,           // il y a un vehicule dans ce lieu
};
let enRoute = false, parti = false, dernierConducteur = 0;
let entree = { x: 0, y: 0, g: 0, f: 0, t: -9 };   // commandes recues de l'invite conducteur
let tFreinArret = 0; // frein tenu a l'arret : au-dela de 0,35 s on passe en marche arriere
let horloge = 0, tBruit = 0, tEnvoi = 0, tChoc = 0, cible = null; // cible : etat recu de l'hote

const conducteurLocal = () => V.places[0] === ZR.moi;
const placeDe = j => V.places.indexOf(j);
const occupe = () => V.places[0] >= 0 || V.places[1] >= 0;
const utilisable = () => !V.hs && !V.panne && (V.type === 'velo' || run().essence > 0);
const fwd = yaw => ({ x: Math.sin(yaw), z: Math.cos(yaw) });
// position locale (x vers la gauche du vehicule, z vers l'avant)
function local(x, z) { const dx = x - V.x, dz = z - V.z, s = Math.sin(V.yaw), c = Math.cos(V.yaw); return { x: dx * c - dz * s, z: dx * s + dz * c }; }
function monde(lx, lz) { const s = Math.sin(V.yaw), c = Math.cos(V.yaw); return { x: V.x + lx * c + lz * s, z: V.z - lx * s + lz * c }; }
function distance(x, z) { const t = TYPES[V.type], p = local(x, z); return Math.hypot(Math.max(Math.abs(p.x) - t.hw, 0), Math.max(Math.abs(p.z) - t.hl, 0)); }

// ================================================================ APPARENCE
car.userData.permanent = true; car.rotation.order = 'YXZ';
// la carrosserie dessinee passe dans un groupe a part : elle peut rouler, tanguer et vibrer sans bouger les flaques des phares
const caisse = new T.Group(); car.add(caisse);
{
  const groupes = car.children.filter(o => o.type === 'Group' && o !== caisse);
  const corps = groupes[groupes.length - 2];
  if (corps) { const i = car.children.indexOf(corps), dessous = car.children[i + 1]; caisse.add(corps); if (dessous && dessous.isMesh) caisse.add(dessous); }
}
// ce qui se voit sur le break du prototype hors carrosserie (les boites cachees par drawCar doivent le rester)
const ACCESSOIRES = car.children.filter(o => o !== caisse && o.visible && !o.isLight);
const FAISCEAUX = car.children.filter(o => o.isMesh && o.material && o.material.isShaderMaterial);
const HALOS = car.children.filter(o => o.isSprite);
const POOL_OP = M.carPools.map(p => p.material.opacity), HEAD_I = M.HEAD.map(h => h.intensity), FILL_I = M.carFill.intensity;
const HALO_OP = HALOS.map(h => h.material.opacity), FAIS_OP = FAISCEAUX.map(f => f.material.uniforms.uStr.value);
function phares(k, arriere) { // k : 0 eteints, 1 comme dans le prototype
  M.HEAD.forEach((h, i) => { h.intensity = HEAD_I[i] * k; });
  FAISCEAUX.forEach((f, i) => { f.material.uniforms.uStr.value = FAIS_OP[i] * k; });
  HALOS.forEach((h, i) => { h.material.opacity = HALO_OP[i] * (i % 2 ? (arriere === undefined ? k : arriere) : k); });
  M.carPools[0].material.opacity = POOL_OP[0] * k; M.carPools[1].material.opacity = POOL_OP[1] * (arriere === undefined ? k : arriere);
  M.carFill.intensity = FILL_I * (0.45 + 0.55 * Math.min(1, k));
}

// ---- ameliorations visibles
const acier = M.E(0x57504a, 0x17130f, 0.65), acierF = M.E(0x3b3630, 0x100e0b, 0.65);
const rouille = M.E(0x93552f, 0x2e180c, 0.7), corde = M.M(0x9b8a62), noir = M.M(0x121314, { roughness: 0.95 });
// planches peintes (traits noirs, veines, clous), pas un brun uni
const bois = matDessin(toileCanvas(64, 512, (g, w, h) => {
  g.fillStyle = '#8a6a46'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(45,24,10,.7)'; g.lineWidth = 3; for (let i = 0; i < 16; i++) { const x = 6 + (i * 23) % (w - 12), y = (i * 97) % h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (i % 3 - 1) * 5, y + 50 + (i * 17) % 70); g.stroke(); }
  g.fillStyle = 'rgba(255,225,170,.2)'; g.fillRect(9, 0, 9, h);
  g.strokeStyle = '#170d07'; g.lineWidth = 9; g.strokeRect(0, 0, w, h); g.beginPath(); g.moveTo(0, h * 0.62); g.lineTo(w, h * 0.6); g.stroke();
  g.fillStyle = '#1c1410'; for (const y of [18, h - 28]) for (const x of [14, w - 22]) g.fillRect(x, y, 8, 8);
}));
const tube = (parent, mat, a, b, r) => { // tube entre deux points
  const va = new T.Vector3(...a), vb = new T.Vector3(...b), d = vb.clone().sub(va), L = d.length();
  const m = new T.Mesh(new T.CylinderGeometry(r, r, L, 7), mat); m.position.copy(va).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); m.castShadow = true; parent.add(m); return m;
};
function toileCanvas(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; }
function matDessin(t) { return new T.MeshLambertMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.3 }); }
const jerricanMats = {};
function jerrican(couleur) { // bidon dessine, 0,34 x 0,46 x 0,18
  if (!jerricanMats[couleur]) jerricanMats[couleur] = matDessin(toileCanvas(96, 128, (g, w, h) => {
    g.fillStyle = couleur; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#160d0a'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
    g.lineWidth = 7; g.strokeStyle = 'rgba(20,8,5,.65)'; g.beginPath(); g.moveTo(18, 32); g.lineTo(w - 18, h - 18); g.moveTo(w - 18, 32); g.lineTo(18, h - 18); g.stroke();
    g.fillStyle = 'rgba(255,220,180,.18)'; g.fillRect(10, 10, 12, h - 22);
    g.fillStyle = 'rgba(90,45,20,.55)'; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc((i * 37) % w, h - 8 - (i * 23) % 40, 3 + i % 4, 0, 7); g.fill(); }
  }));
  const g = new T.Group();
  M.box(0.34, 0.44, 0.18, jerricanMats[couleur], 0, 0.22, 0, g);
  M.box(0.2, 0.05, 0.07, noir, -0.02, 0.49, 0, g); M.box(0.06, 0.07, 0.06, acierF, 0.13, 0.48, 0, g);
  return g;
}
const AM = {};
{ // pare-buffle : barres soudees devant le capot
  const g = AM.parebuffle = new T.Group();
  for (const y of [0.42, 0.72, 0.98]) tube(g, y === 0.72 ? rouille : acier, [-1.04, y, 2.38], [1.04, y, 2.38], 0.055);
  for (const x of [-1.0, -0.38, 0.38, 1.0]) tube(g, acier, [x, 0.3, 2.4], [x, 1.06, 2.4], 0.05);
  for (const s of [-1, 1]) { tube(g, acier, [s * 1.04, 0.45, 2.38], [s * 1.02, 0.55, 1.7], 0.045); tube(g, rouille, [s * 1.0, 1.06, 2.4], [s * 0.82, 1.12, 1.9], 0.04); }
  tube(g, rouille, [-0.9, 0.5, 2.43], [0.9, 0.92, 2.43], 0.03);
}
{ // silencieux : gros pot bricole sur le flanc, bandes de tissu
  const g = AM.silencieux = new T.Group();
  for (const s of [-1, 1]) {
    tube(g, acierF, [s * 1.04, 0.38, 0.75], [s * 1.04, 0.38, -0.75], 0.15);
    for (const z of [-0.5, 0, 0.5]) { const b = new T.Mesh(new T.CylinderGeometry(0.165, 0.165, 0.11, 10), M.M(0x8c7a58, { roughness: 1 })); b.rotation.x = Math.PI / 2; b.position.set(s * 1.04, 0.38, z); g.add(b); }
    tube(g, rouille, [s * 1.04, 0.38, -0.75], [s * 0.75, 0.32, -2.45], 0.06);
  }
  const bout = new T.Mesh(new T.CylinderGeometry(0.17, 0.17, 0.42, 10), acier); bout.rotation.x = Math.PI / 2; bout.position.set(-0.68, 0.34, -2.46); g.add(bout);
}
{ // reservoir : jerricans sangles en plus sur la galerie
  const g = AM.reservoir = new T.Group();
  [['#a8332a', -0.62, -1.5], ['#5d6b3a', -0.22, -1.56], ['#a8332a', 0.2, -1.52], ['#5d6b3a', 0.6, -1.58]].forEach(([c, x, z]) => { const j = jerrican(c); j.position.set(x, 1.9, z); j.rotation.y = x * 0.18; g.add(j); });
  tube(g, corde, [-0.85, 2.2, -1.42], [0.82, 2.2, -1.5], 0.022);
  for (const s of [-1, 1]) { const j = jerrican(s < 0 ? '#a8332a' : '#5d6b3a'); j.position.set(s * 0.5, 0.62, -2.34); g.add(j); }
}
{ // galerie : cage de toit, roue de secours, planches
  const g = AM.galerie = new T.Group();
  const y = 2.24;
  for (const s of [-1, 1]) {
    tube(g, acier, [s * 0.9, y, 1.0], [s * 0.9, y, -1.75], 0.032);
    for (const z of [1.0, -0.35, -1.75]) tube(g, acierF, [s * 0.9, y, z], [s * 0.86, 1.55, z], 0.028);
  }
  for (const z of [1.0, -1.75]) tube(g, acier, [-0.9, y, z], [0.9, y, z], 0.032);
  const pneu = new T.Mesh(new T.TorusGeometry(0.34, 0.14, 8, 18), noir); pneu.rotation.x = Math.PI / 2; pneu.position.set(0.12, y + 0.14, 0.48); pneu.castShadow = true; g.add(pneu);
  const jante = new T.Mesh(new T.CylinderGeometry(0.2, 0.2, 0.1, 10), rouille); jante.position.copy(pneu.position); g.add(jante);
  const flanc = new T.Mesh(new T.TorusGeometry(0.34, 0.018, 4, 18), M.M(0x4a4d50)); flanc.rotation.x = Math.PI / 2; flanc.position.set(pneu.position.x, pneu.position.y + 0.14, pneu.position.z); g.add(flanc);
  for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5; tube(g, M.M(0x34373a), [pneu.position.x + Math.cos(a) * 0.37, y + 0.27, pneu.position.z + Math.sin(a) * 0.37], [pneu.position.x + Math.cos(a) * 0.47, y + 0.19, pneu.position.z + Math.sin(a) * 0.47], 0.014); }
  tube(g, corde, [-0.88, y + 0.3, -0.95], [0.2, y + 0.3, -0.85], 0.018); tube(g, corde, [-0.88, y + 0.3, 0.3], [-0.3, y + 0.3, 0.34], 0.018);
  for (let i = 0; i < 4; i++) { const p = M.box(0.2, 0.07, 2.5, bois, -0.72 + (i % 2) * 0.24, y + 0.06 + Math.floor(i / 2) * 0.08, -0.4, g); p.rotation.y = (i - 1.5) * 0.015; }
}
for (const k in AM) { AM[k].visible = false; caisse.add(AM[k]); }

// ---- le van : meme methode que le break (volume taille dans trois dessins), dessins peints ici
let VAN = null;
function dessinerVan() {
  const IMG = M.IMG, META = M.META;
  const peinture = '#4f6b6a', ombre = '#36494b', trait = '#14100f', vitre = '#3b3a4a';
  const make = (nom, w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.lineJoin = g.lineCap = 'round'; f(g, w, h); IMG[nom] = c.toDataURL('image/png'); META[nom] = { w, h }; };
  const forme = (g, pts, coul, ep) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fillStyle = coul; g.fill(); if (ep !== 0) { g.lineWidth = ep || 7; g.strokeStyle = trait; g.stroke(); } };
  let k = 3; const alea = () => { k = (k * 16807) % 2147483647; return k / 2147483647; };
  // le modele du break : lumiere peinte en haut, ombre en bas, coups de pinceau et rayures a l'encre
  const peindre = (g, w, h) => {
    g.save(); g.globalCompositeOperation = 'source-atop';
    const d = g.createLinearGradient(0, 0, 0, h); d.addColorStop(0, 'rgba(255,232,190,.2)'); d.addColorStop(0.45, 'rgba(255,232,190,0)'); d.addColorStop(1, 'rgba(8,6,10,.42)');
    g.fillStyle = d; g.fillRect(0, 0, w, h);
    g.lineCap = 'round';
    for (let i = 0; i < 70; i++) { const x = alea() * w, y = i < 24 ? 16 + alea() * 60 : 110 + alea() * 370, l = 14 + alea() * 70, clair = alea() < 0.5; g.strokeStyle = clair ? 'rgba(215,235,225,' + (0.12 + alea() * 0.22) + ')' : 'rgba(14,10,10,' + (0.25 + alea() * 0.35) + ')'; g.lineWidth = clair ? 3 + alea() * 6 : 2 + alea() * 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y - l * (0.05 + alea() * 0.25)); g.stroke(); }
    g.restore();
  };
  const salir = (g, x0, x1, y0, y1, n) => { g.save(); g.globalCompositeOperation = 'source-atop'; for (let i = 0; i < n; i++) { const x = x0 + alea() * (x1 - x0), y = y0 + alea() * alea() * (y1 - y0); const bas = y1 - (y - y0); g.fillStyle = alea() < 0.6 ? 'rgba(126,70,38,' + (0.25 + alea() * 0.5) + ')' : 'rgba(20,18,16,.3)'; g.beginPath(); g.ellipse(x, bas, 3 + alea() * 22, 2 + alea() * 9, alea() * 3, 0, 7); g.fill(); } g.restore(); };
  const roue = (g, x, y, r) => { g.fillStyle = '#17151a'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.lineWidth = 7; g.strokeStyle = trait; g.stroke(); g.fillStyle = '#6f6154'; g.beginPath(); g.arc(x, y, r * 0.52, 0, 7); g.fill(); g.lineWidth = 5; g.stroke(); g.fillStyle = '#2a2420'; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(x + Math.cos(i * 1.05) * r * 0.3, y + Math.sin(i * 1.05) * r * 0.3, 6, 0, 7); g.fill(); } };
  const fenetre = (g, pts) => { forme(g, pts, vitre, 9); g.save(); g.clip(); g.strokeStyle = 'rgba(190,200,220,.22)'; g.lineWidth = 16; g.beginPath(); g.moveTo(pts[0][0] + 20, pts[2][1] + 10); g.lineTo(pts[0][0] + 80, pts[0][1] - 10); g.stroke(); g.restore(); };
  make('d_veh_van_0', 960, 600, g => { // profil, avant a droite
    forme(g, [[30, 480], [34, 150], [70, 112], [700, 108], [770, 130], [850, 262], [920, 300], [930, 482]], peinture, 9);
    forme(g, [[34, 340], [930, 340], [930, 482], [30, 480]], ombre, 5);
    g.fillStyle = '#a99d84'; g.fillRect(36, 318, 884, 20);
    fenetre(g, [[90, 160], [270, 160], [270, 270], [90, 270]]); fenetre(g, [[310, 160], [500, 160], [500, 270], [310, 270]]);
    fenetre(g, [[610, 156], [724, 156], [808, 272], [610, 272]]);
    g.strokeStyle = trait; g.lineWidth = 6; for (const x of [290, 560, 592]) { g.beginPath(); g.moveTo(x, 130); g.lineTo(x, 468); g.stroke(); }
    g.fillStyle = '#b9bcbd'; for (const x of [480, 640]) { g.fillRect(x, 296, 46, 13); g.strokeRect(x, 296, 46, 13); }
    // galerie et chargement
    g.lineWidth = 12; g.strokeStyle = '#3a3d40'; g.beginPath(); g.moveTo(80, 78); g.lineTo(640, 78); g.stroke();
    for (const x of [100, 280, 460, 620]) { g.beginPath(); g.moveTo(x, 78); g.lineTo(x, 110); g.stroke(); }
    forme(g, [[110, 74], [120, 22], [330, 14], [356, 74]], '#6a6a3e'); forme(g, [[372, 74], [372, 34], [500, 30], [506, 74]], '#7a5434'); forme(g, [[524, 74], [532, 12], [610, 14], [614, 74]], '#9c3328');
    g.strokeStyle = '#b79b64'; g.lineWidth = 8; for (const x of [180, 290, 436, 568]) { g.beginPath(); g.moveTo(x - 14, 14); g.lineTo(x + 10, 80); g.stroke(); }
    forme(g, [[14, 430], [70, 430], [70, 478], [14, 478]], '#a7aaac'); forme(g, [[884, 436], [948, 436], [948, 484], [884, 484]], '#a7aaac');
    forme(g, [[896, 336], [926, 340], [926, 392], [896, 390]], '#e8b256', 5); forme(g, [[34, 340], [58, 340], [58, 400], [34, 400]], '#b3271c', 5);
    for (const x of [200, 750]) { g.fillStyle = '#0f0e10'; g.beginPath(); g.arc(x, 486, 108, Math.PI, 0); g.fill(); roue(g, x, 502, 88); }
    salir(g, 30, 930, 130, 480, 130); peindre(g, 960, 600);
  });
  const bout = (nom, arriere) => make(nom, 520, 600, g => {
    for (const x of [40, 400]) forme(g, [[x, 440], [x + 80, 440], [x + 80, 590], [x, 590]], '#17151a');
    forme(g, [[36, 480], [30, 270], [58, 130], [100, 108], [420, 108], [462, 130], [490, 270], [484, 480]], peinture, 9);
    forme(g, [[32, 340], [488, 340], [484, 480], [36, 480]], ombre, 5);
    fenetre(g, [[78, 150], [442, 150], [458, 262], [62, 262]]);
    g.strokeStyle = trait; g.lineWidth = 6; g.beginPath(); g.moveTo(260, 150); g.lineTo(260, arriere ? 440 : 262); g.stroke();
    if (arriere) { forme(g, [[44, 330], [84, 330], [84, 420], [44, 420]], '#b3271c', 6); forme(g, [[436, 330], [476, 330], [476, 420], [436, 420]], '#b3271c', 6); forme(g, [[196, 368], [324, 368], [324, 412], [196, 412]], '#c9c2ad', 5); }
    else { forme(g, [[150, 352], [370, 352], [370, 420], [150, 420]], '#1b1b1f', 6); g.strokeStyle = '#7d8286'; for (let y = 366; y < 420; y += 16) { g.beginPath(); g.moveTo(158, y); g.lineTo(362, y); g.stroke(); } g.strokeStyle = trait; for (const x of [96, 424]) { g.fillStyle = '#fff0c4'; g.beginPath(); g.arc(x, 384, 32, 0, 7); g.fill(); g.stroke(); } }
    forme(g, [[18, 440], [502, 440], [502, 490], [18, 490]], '#a7aaac');
    g.lineWidth = 12; g.strokeStyle = '#3a3d40'; g.beginPath(); g.moveTo(80, 80); g.lineTo(440, 80); g.moveTo(100, 80); g.lineTo(100, 108); g.moveTo(420, 80); g.lineTo(420, 108); g.stroke();
    forme(g, [[104, 76], [118, 22], [296, 16], [306, 76]], arriere ? '#6a6a3e' : '#7a5434'); forme(g, [[320, 76], [326, 26], [416, 28], [418, 76]], '#9c3328');
    salir(g, 30, 490, 130, 480, 60); peindre(g, 520, 600);
  });
  bout('d_veh_van_1', false); bout('d_veh_van_2', true);
}
function leVan() {
  if (VAN) return VAN;
  dessinerVan();
  VAN = new T.Group(); car.add(VAN);
  M.bloc({ front: 'd_veh_van_1', side: 'd_veh_van_0', rear: 'd_veh_van_2', H: 2.55, W: 2.1, D: 4.7, cut: true, rows: 44 }, VAN, 0, 0, 0, 0);
  M.box(1.7, 0.45, 3.7, M.M(0x0d0e10, { roughness: 1 }), 0, 0.5, 0, VAN).castShadow = false;
  return VAN;
}

// ---- le velo : cadre en tubes, deux survivants peuvent y tenir
const VELO = new T.Group(); VELO.userData.permanent = true; VELO.visible = false; M.scene.add(VELO);
const veloIncline = new T.Group(); VELO.add(veloIncline);
const roues = [];
{
  // un peu d'auto-eclairage, comme les dessins : il doit se lire la nuit
  const cadre = M.E(0xd0682c, 0x8a3a12, 0.85), pneu = M.E(0x3a3c42, 0x25272c, 0.9), metal = M.E(0xb9c0c6, 0x5a6268, 0.8), toile = M.E(0x7d6440, 0x3a2c18, 0.8), vert = M.E(0x6c8260, 0x28341f, 0.8);
  for (const z of [0.62, -0.62]) {
    const r = new T.Group(); r.position.set(0, 0.36, z); veloIncline.add(r); roues.push(r);
    const t = new T.Mesh(new T.TorusGeometry(0.33, 0.055, 7, 22), pneu); t.rotation.y = Math.PI / 2; t.castShadow = true; r.add(t);
    const j = new T.Mesh(new T.TorusGeometry(0.27, 0.022, 5, 22), metal); j.rotation.y = Math.PI / 2; r.add(j);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4; tube(r, metal, [0, Math.sin(a) * 0.27, Math.cos(a) * 0.27], [0, -Math.sin(a) * 0.27, -Math.cos(a) * 0.27], 0.009); }
  }
  const P = { pe: [0, 0.34, -0.06], se: [0, 0.86, -0.22], gu: [0, 0.9, 0.42], av: [0, 0.36, 0.62], ar: [0, 0.36, -0.62] };
  for (const [a, b] of [['pe', 'se'], ['pe', 'gu'], ['se', 'gu'], ['pe', 'ar'], ['se', 'ar'], ['gu', 'av']]) tube(veloIncline, cadre, P[a], P[b], 0.038);
  tube(veloIncline, cadre, P.gu, [0, 1.06, 0.4], 0.03); tube(veloIncline, metal, [-0.32, 1.06, 0.38], [0.32, 1.06, 0.38], 0.03);
  M.box(0.16, 0.08, 0.3, pneu, 0, 0.9, -0.24, veloIncline);
  if (M.HAS('objets_4')) M.bloc({ front: 'objets_4', H: 0.34, W: 0.38, D: 0.36, cube: true, rows: 6 }, veloIncline, 0, 0.72, -0.72, 0); // caisse dessinee sur le porte-bagages
  else M.box(0.36, 0.26, 0.36, toile, 0, 0.86, -0.72, veloIncline);
  tube(veloIncline, vert, [-0.24, 1.14, -0.72], [0.24, 1.14, -0.72], 0.1); // couverture roulee, sanglee
  for (const x of [-0.12, 0.12]) tube(veloIncline, toile, [x - 0.02, 1.14, -0.72], [x + 0.02, 1.14, -0.72], 0.108);
  M.box(0.13, 0.12, 0.09, M.E(0xfff4d8, 0xfff0cc, 2.4), 0, 0.9, 0.54, veloIncline);
  const halo = new T.Sprite(new T.SpriteMaterial({ map: M.TEX_GLOW, color: 0xfff0d0, transparent: true, opacity: 0.8, blending: T.AdditiveBlending, depthWrite: false })); halo.scale.set(0.55, 0.45, 1); halo.position.set(0, 0.9, 0.62); veloIncline.add(halo);
  const feu = new T.Sprite(new T.SpriteMaterial({ map: M.TEX_GLOW, color: 0xff3020, transparent: true, opacity: 0.8, blending: T.AdditiveBlending, depthWrite: false })); feu.scale.set(0.35, 0.28, 1); feu.position.set(0, 0.86, -0.94); veloIncline.add(feu);
  const cone = M.beam(7, 1.5, 0xffe3b0, 0.17); cone.position.set(0, 0.9, 0.58); cone.rotation.x = 0.12; VELO.add(cone);
  const lampe = M.pool(0xffe2b0, 3.4, 7.5, 0.3, 0, 4, 0, VELO); lampe.position.set(0, 0.04, 4.2);
  const autour = M.pool(0xaabbdd, 2.6, 3.2, 0.13, 0, 0, 0, VELO); autour.position.set(0, 0.038, 0);
  M.blob(0.8, 1.9, 0.5, VELO);
}
const cyclistes = []; // persos en blocs assis sur le velo (crees a la demande)
function cycliste(i) {
  if (cyclistes[i]) return cyclistes[i];
  const st = { pos: new T.Vector3(), yaw: 0, crouchK: 0.75, crouch: true, phase: 0, realSp: 0, action: null, aTerre: false, cache: false };
  const p = M.makePerso(st, false, i ? 0xffc49a : 0); if (!p) return null;
  p.root.userData.permanent = true; p.weapons.forEach(w => { w.g.visible = false; });
  return (cyclistes[i] = { st, p });
}

// ---- lampe du passager, eclair du tir, fumee du capot
const TORCHE = new T.Group(); TORCHE.userData.permanent = true; TORCHE.visible = false; M.scene.add(TORCHE);
{ const f = M.beam(11, 2.2, 0xdfe8ff, 0.34); f.position.set(0, 1.35, 0.9); f.rotation.x = 0.09; TORCHE.add(f); const p = M.pool(0xd8e4ff, 3.6, 7, 0.34, 0, 8, 0, TORCHE); p.position.set(0, 0.05, 8.4); }
const ECLAIR = new T.Sprite(new T.SpriteMaterial({ map: M.TEX_GLOW, color: 0xffc070, transparent: true, opacity: 1, blending: T.AdditiveBlending, depthWrite: false }));
ECLAIR.userData.permanent = true; ECLAIR.visible = false; M.scene.add(ECLAIR); let tEclair = 0;
const FUMEE = [];
{
  const tx = M.gradTex([[0, 'rgba(255,255,255,.85)'], [0.55, 'rgba(255,255,255,.35)'], [1, 'rgba(255,255,255,0)']]);
  for (let i = 0; i < 18; i++) { const s = new T.Sprite(new T.SpriteMaterial({ map: tx, color: 0x8b8f96, transparent: true, opacity: 0, depthWrite: false })); s.visible = false; s.renderOrder = 4; s.userData.permanent = true; M.scene.add(s); FUMEE.push({ s, t: 1, d: 1 }); }
}
let iFumee = 0, tFumee = 0;
function majFumee(dt, force) {
  tFumee -= dt;
  if (force > 0 && tFumee <= 0) {
    tFumee = 0.16 / force;
    const f = FUMEE[iFumee++ % FUMEE.length], p = monde((Math.random() - 0.5) * 0.7, 1.7);
    f.t = 0; f.d = 1.8 + Math.random(); f.s.position.set(p.x, 1.15, p.z); f.s.visible = true;
  }
  for (const f of FUMEE) {
    if (!f.s.visible) continue; f.t += dt; const k = f.t / f.d; if (k >= 1) { f.s.visible = false; continue; }
    f.s.position.y += dt * 1.0; f.s.position.x += dt * 0.3; const e = 0.4 + k * 1.5; f.s.scale.set(e, e, 1); f.s.material.opacity = 0.38 * (1 - k) * Math.min(1, k * 5);
  }
}

// ---- montre le bon vehicule
let apparence = '';
function habiller() {
  const cle = V.type + '|' + V.present + '|' + (vehRun().ameliorations || []).join(',');
  if (cle === apparence) return; apparence = cle;
  const auto = V.present && (V.type === 'break' || V.type === 'van');
  if (V.type === 'van') leVan();
  caisse.visible = auto && V.type === 'break';
  if (VAN) VAN.visible = auto && V.type === 'van';
  for (const k in AM) {
    const a = AM[k]; a.visible = auto && amel(k);
    const parent = V.type === 'van' && VAN ? VAN : caisse; if (a.parent !== parent) parent.add(a);
    a.scale.set(V.type === 'van' ? 1.07 : 1, V.type === 'van' ? 1.14 : 1, V.type === 'van' ? 1.04 : 1);
  }
  // le break reste dans la scene meme cache : ses lumieres ne changent pas de nombre (pas de gel d'image)
  ACCESSOIRES.forEach(o => { o.visible = auto; });
  if (!auto) phares(0, 0);
  VELO.visible = V.present && V.type === 'velo';
}

// ================================================================ PLACEMENT
let carStatique = false; // le break est abandonne quelque part pendant qu'on roule a velo
function poser(type, x, z, yaw, present) {
  V.type = type === 'van' || type === 'velo' ? type : 'break';
  V.present = present !== false && type !== 'pied';
  V.x = x; V.z = z; V.yaw = yaw; V.v = 0; V.s = 0; V.w = 0; V.acc = 0;
  cible = null; apparence = ''; habiller(); placer();
}
function placer() { // objets 3D + collision quand personne n'est dedans
  if (V.type === 'velo') {
    VELO.position.set(V.x, 0, V.z); VELO.rotation.y = V.yaw;
    if (!carStatique) { M.sansCollisionVoiture(); car.visible = false; }
    return;
  }
  VELO.visible = false;
  car.visible = true; car.position.set(V.x, 0, V.z); car.rotation.set(0, V.yaw, 0);
  if (!V.present || occupe()) M.sansCollisionVoiture();
  else { const t = TYPES[V.type], c = Math.abs(Math.cos(V.yaw)), s = Math.abs(Math.sin(V.yaw)), ex = t.hw * c + t.hl * s + 0.05, ez = t.hw * s + t.hl * c + 0.05; Object.assign(M.CAR_COL, { x0: V.x - ex, x1: V.x + ex, z0: V.z - ez, z1: V.z + ez }); }
}
function prendreVelo(x, z) { // le break reste ou il est, eteint ; on passe sur le velo
  if (V.type !== 'velo') { carStatique = true; phares(0, 0); }
  V.type = 'velo'; V.present = true; V.hs = false; V.panne = false; V.x = x; V.z = z; V.yaw = Math.PI; V.v = 0; V.moteur = false;
  HALOS.concat(FAISCEAUX).forEach(o => { o.visible = false; });
  apparence = 'velo-pris'; VELO.visible = true; VELO.position.set(x, 0, z); VELO.rotation.y = Math.PI;
}

// ================================================================ PLACES
function embarquer(j) {
  if (placeDe(j) >= 0 || !V.present) return;
  const s = M.joueurPar(j); if (!s || s.aTerre || !utilisable()) return;
  const i = V.places[0] < 0 ? 0 : V.places[1] < 0 ? 1 : -1; if (i < 0) return;
  V.places[i] = j; if (V.type === 'velo') vehRun().type = 'velo'; else ZR.effet('veh:son', { n: 'porte' });
  if (i === 0) { dernierConducteur = j; entree = { x: 0, y: 0, t: -9 }; if (enRoute) demarrer(); }
}
function debarquer(j) {
  const i = placeDe(j); if (i < 0) return;
  V.places[i] = -1;
  if (V.places[0] < 0 && V.places[1] >= 0) { V.places[0] = V.places[1]; V.places[1] = -1; }
  if (!occupe()) { V.moteur = false; V.v = 0; }
  ZR.effet('veh:son', { n: 'porte' });
}
function demarrer() { if (V.moteur || !utilisable()) return; V.moteur = true; if (V.type !== 'velo') ZR.effet('veh:son', { n: 'moteur_demarre' }); }
function couper() { V.moteur = false; }
function abimer(n) { // hote
  if (V.type === 'velo' || V.hs || ZR.invincible) return;
  const r = vehRun(); r.etat = Math.max(0, r.etat - n);
  if (r.etat <= 0) detruire();
}
function detruire() {
  V.hs = true; V.moteur = false; vehRun().type = 'pied';
  const dedans = V.places.filter(j => j >= 0);
  V.places = [-1, -1];
  ZR.effet('veh:secousse', { a: 0.5 }); ZR.effet('veh:son', { n: 'casse' });
  ZR.effet('veh:annonce', { t: V.type === 'van' ? 'Le van est mort' : 'Le break est mort', k: 'danger' });
  dedans.forEach(j => M.blesser(j, 8, 0, 0));
  ZR.emit('vehiculeDetruit');
}

ZR.surDemande('veh:monter', (d, j) => embarquer(j));
ZR.surDemande('veh:descendre', (d, j) => { if (Math.abs(V.v) < 1.2) debarquer(j); });
ZR.surDemande('veh:in', (d, j) => { if (V.places[0] === j) { const y = clamp(+d.y || 0, -1, 1); entree = { x: clamp(+d.x || 0, -1, 1), y, g: d.g !== undefined ? clamp(+d.g || 0, 0, 1) : Math.max(0, -y), f: d.f !== undefined ? clamp(+d.f || 0, 0, 1) : Math.max(0, y), d: !!d.d, t: horloge }; } else if (V.places[1] === j && d.a !== undefined) V.torche = d.a; });
ZR.surDemande('veh:moteur', (d, j) => { if (V.places[0] !== j) return; if (d.on) demarrer(); else { couper(); ZR.effet('veh:son', { n: 'porte' }); } });
ZR.surDemande('veh:tirer', (d, j) => {
  if (V.places[1] !== j || sac().balles <= 0) return;
  const Z = viser(); sac().balles--;
  const p = monde(1.15, 0.2);
  ZR.effet('veh:tir', { x: p.x, z: p.z });
  ZR.bruit(V.x, V.z, 40, 'tir');
  if (Z) M.tuerZombie(Z);
  if (ZR.ui.sacVoir) ZR.effet('veh:sac', {});
});
function viser() { // le Cendreux le plus proche de l'axe de la lampe
  let best = null, bs = 1e9;
  for (const Z of M.ZOMBIES) {
    if (Z.dead) continue; const p = Z.rig.root.position, dx = p.x - V.x, dz = p.z - V.z, d = Math.hypot(dx, dz);
    if (d > 15) continue;
    const a = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - V.torche), Math.cos(Math.atan2(dx, dz) - V.torche)));
    const score = d + a * 7; if (score < bs) { bs = score; best = Z; }
  }
  return best;
}

ZR.surEffet('veh:son', d => ZR.son.jouer(d.n));
ZR.surEffet('veh:annonce', d => ZR.ui.annonce(d.t, d.k || ''));
ZR.surEffet('veh:but', d => ZR.ui.but(d.t));
ZR.surEffet('veh:sac', () => { if (ZR.ui.sacVoir) ZR.ui.sacVoir(); });
ZR.surEffet('veh:secousse', d => { if (Math.hypot(ST.pos.x - V.x, ST.pos.z - V.z) < 14) CAM.shake = Math.max(CAM.shake, d.a); });
ZR.surEffet('veh:tir', d => { ZR.son.jouer('tir'); ECLAIR.position.set(d.x, 1.25, d.z); ECLAIR.visible = true; tEclair = 0.09; CAM.shake = Math.max(CAM.shake, 0.08); });

// ================================================================ CONDUITE
function conduire(dt, e, reel) { // e : { x volant -1..1, g accelerateur 0..1, f frein 0..1, d volant tactile } ; reel : l'hote (degats, bruit) ; sinon prediction de l'invite
  const t = TYPES[V.type], moteur = V.moteur && utilisable();
  const gaz = clamp(+e.g || 0, 0, 1), frein = clamp(+e.f || 0, 0, 1);
  const jx = clamp(+e.x || 0, -1, 1), mort = e.d ? 0.03 : 0.1;
  const roueVoulue = Math.abs(jx) < mort ? 0 : clamp((jx - Math.sign(jx) * mort) / (1 - mort - (e.d ? 0 : 0.1)), -1, 1);
  V.s += (roueVoulue - V.s) * (1 - Math.exp(-dt * (e.d ? 10 : 3.4))); // le volant tactile repond vite, le joystick reste progressif
  const EB = ZR.embranchement, surRoute = EB && EB.actif ? EB.surRoute(V.x, V.z) : Math.abs(V.x) <= 3.7;
  const accote = enRoute && !surRoute ? 0.72 : 1;
  const abime = V.type !== 'velo' && vehRun().etat < 30 ? 0.75 : 1;
  const vmax = t.vmax * accote * abime, v0 = V.v;
  const vers = (but, taux) => { V.v = V.v < but ? Math.min(but, V.v + taux * dt) : Math.max(but, V.v - taux * dt); };
  if (frein > 0.05 && Math.abs(V.v) < 0.2) tFreinArret += dt; else if (frein <= 0.05) tFreinArret = 0;
  if (!moteur) vers(0, frein > 0.3 ? 5 : 1.6);
  else if (frein > 0.05) { // le frein passe avant l'accelerateur ; tenu a l'arret, on recule
    if (V.v > 0.15 || tFreinArret < 0.35) vers(0, 0.6 + 8.5 * frein);
    else vers(-2.6 * frein, 1.7);
  }
  else if (gaz > 0.02) { if (V.v < -0.15) vers(0, 6); else { const but = vmax * gaz; if (V.v < but) vers(but, t.acc * (1.15 - 0.6 * clamp(V.v / t.vmax, 0, 1))); else vers(but, 1.4); } }
  else vers(0, Math.abs(V.v) < 0.8 ? 2.4 : 1.25);
  V.acc = dt > 0 ? lerp(V.acc, (V.v - v0) / dt, 1 - Math.exp(-dt * 5)) : 0;
  // braquage d'une vraie voiture : on tourne autour de l'essieu arriere, jamais sur place. Plus d'aide qui ramene dans l'axe.
  const braq = 0.6 - 0.3 * clamp(Math.abs(V.v) / t.vmax, 0, 1);
  const w = -Math.tan(V.s * braq) * V.v / t.wb;
  V.w = w;
  // derapage leger : la caisse tourne, la trajectoire suit avec un temps de retard (moins d'adherence sur l'accotement, en freinant fort en braquant, en virage serre)
  if (!Number.isFinite(V.dir) || Math.abs(V.v) < 0.4 || V.type === 'velo') V.dir = V.yaw;
  let adh = 7.5 * (surRoute || !enRoute ? 1 : 0.6);
  const lat = Math.abs(w * V.v); if (lat > 3.6) adh *= clamp(3.6 / lat, 0.42, 1);
  if (frein > 0.6 && Math.abs(V.s) > 0.35 && V.v > 2.5) adh *= 0.55;
  const arr = t.wb / 2, f0 = fwd(V.yaw), fd = fwd(V.dir);
  const rx = V.x - f0.x * arr + fd.x * V.v * dt, rz = V.z - f0.z * arr + fd.z * V.v * dt;
  V.yaw += w * dt;
  const f1 = fwd(V.yaw); V.x = rx + f1.x * arr; V.z = rz + f1.z * arr;
  V.dir = M.angLerp(V.dir, V.yaw, 1 - Math.exp(-dt * adh));
  const glisse = Math.abs(Math.sin(V.yaw - V.dir)); V.glisse = glisse;
  if (glisse > 0.02) V.v *= Math.exp(-dt * glisse * 2.2); // un derapage coute de la vitesse
  collisions(dt, reel);
}
function collisions(dt, reel) {
  const t = TYPES[V.type], Z = M.ZONE;
  let choc = 0, avant = false;
  for (let passe = 0; passe < 3; passe++) {
    let touche = false;
    for (const o of t.offs) {
      const f = fwd(V.yaw), cx = V.x + f.x * o, cz = V.z + f.z * o;
      let px = 0, pz = 0;
      for (const b of M.COL) {
        if (b === M.CAR_COL) continue;
        const qx = clamp(cx + px, b.x0, b.x1), qz = clamp(cz + pz, b.z0, b.z1), dx = cx + px - qx, dz = cz + pz - qz, d2 = dx * dx + dz * dz;
        if (d2 >= t.r * t.r) continue;
        if (d2 > 1e-6) { const d = Math.sqrt(d2); px += dx / d * (t.r - d); pz += dz / d * (t.r - d); }
        else { const ox = [cx - b.x0, b.x1 - cx, cz - b.z0, b.z1 - cz], i = ox.indexOf(Math.min(...ox)); if (i === 0) px -= ox[0] + t.r; else if (i === 1) px += ox[1] + t.r; else if (i === 2) pz -= ox[2] + t.r; else pz += ox[3] + t.r; }
      }
      const m = t.r * 0.9;
      if (cx + px < Z.x0 + m) px = Z.x0 + m - cx; if (cx + px > Z.x1 - m * 0.4) px = Z.x1 - m * 0.4 - cx;
      if (cz + pz < Z.z0 + m) pz = Z.z0 + m - cz; if (cz + pz > Z.z1 - m) pz = Z.z1 - m - cz;
      const L = Math.hypot(px, pz);
      if (L < 0.002) continue;
      touche = true;
      const nx = px / L, nz = pz / L, face = f.x * nx + f.z * nz; // face < 0 : on avance dans l'obstacle
      const dedans = -(face * V.v); // vitesse vers l'obstacle
      if (dedans > choc) { choc = dedans; avant = o > 0; }
      V.x += px * 0.85; V.z += pz * 0.85;
      // l'obstacle fait pivoter la caisse : on glisse le long au lieu de rester colle
      const droite = { x: f.z, z: -f.x };
      V.yaw += clamp((droite.x * px + droite.z * pz) * o * 0.16, -0.05, 0.05);
    }
    if (!touche) break;
  }
  tChoc -= dt;
  if (choc > 0.25) {
    if (choc > 1.6) {
      V.v = -Math.sign(V.v) * Math.min(1.2, choc * 0.18);
      if (tChoc <= 0) {
        tChoc = 0.7;
        if (reel) {
          const deg = (choc - 1.2) * 1.5 * (avant && amel('parebuffle') ? 0.4 : 1);
          ZR.effet('veh:secousse', { a: Math.min(0.42, 0.1 + choc * 0.045) }); ZR.effet('veh:son', { n: 'casse' });
          ZR.bruit(V.x, V.z, 18 + choc * 3, 'choc');
          abimer(deg);
        }
      }
    } else V.v *= Math.exp(-dt * 5); // frottement : on racle
  }
}
function ecraser(dt) { // hote : les Cendreux sur la trajectoire
  const t = TYPES[V.type];
  for (const Z of M.ZOMBIES.slice()) {
    if (Z.dead || Z.state === 'saisi') continue;
    const p = Z.rig.root.position, l = local(p.x, p.z);
    if (Math.abs(l.x) > t.hw + 0.32 || Math.abs(l.z) > t.hl + 0.35) continue;
    const vers = l.z * V.v > 0 && Math.abs(l.z) > t.hl - 0.7;
    if (vers && Math.abs(V.v) > 1.1) {
      const pb = amel('parebuffle'), fort = Math.abs(V.v) > 3.4, f = fwd(V.yaw);
      if (fort) { M.tuerZombie(Z, new T.Vector3(f.x * Math.sign(V.v), 0, f.z * Math.sign(V.v))); }
      else { // renverse : projete sur le cote, il met du temps a se relever
        Z.stun = 2.6; const c = monde((l.x >= 0 ? 1 : -1) * (t.hw + 0.75), l.z + 0.2 * Math.sign(V.v)); p.x = clamp(c.x, M.ZONE.x0 + 0.2, M.ZONE.x1); p.z = c.z;
        M.burst(new T.Vector3(p.x, 1.0, p.z), new T.Vector3(f.x, 0.2, f.z), 6);
      }
      if (V.type !== 'velo') {
        V.v *= fort ? (pb ? 0.82 : 0.58) : (pb ? 0.88 : 0.7);
        ZR.effet('veh:secousse', { a: fort ? 0.22 : 0.12 }); ZR.effet('veh:son', { n: 'touche' });
        abimer((fort ? 3 : 1) * (pb ? 0.3 : 1));
      } else { V.v *= 0.2; V.places.forEach(j => { if (j >= 0) M.blesser(j, 6, 0, 0); }); }
    } else { // contre la tole : on le repousse hors de la caisse
      let dehors = monde((l.x >= 0 ? 1 : -1) * (t.hw + 0.34), l.z);
      if (dehors.x < M.ZONE.x0 + 0.2 || dehors.x > M.ZONE.x1) dehors = monde((l.x >= 0 ? -1 : 1) * (t.hw + 0.34), l.z); // pas dans le talus : de l'autre cote
      p.x = dehors.x; p.z = dehors.z;
    }
  }
}

// ================================================================ LECTURE DES COMMANDES (joueur local)
function commandes() {
  let jx = INPUT.jx, jy = INPUT.jy; const K = INPUT.keys;
  if (K.KeyW || K.ArrowUp || K.KeyZ) jy = -1; if (K.KeyS || K.ArrowDown) jy = 1;
  if (K.KeyA || K.ArrowLeft || K.KeyQ) jx = -1; if (K.KeyD || K.ArrowRight) jx = 1;
  if (ZR.gele || ST.aTerre) jx = jy = 0;
  // pedales : le joystick (ou le clavier) donne accelerateur / frein ; le volant et les pedales tactiles (js/conduite.js) passent devant
  const mort = v => (v < 0.16 ? 0 : clamp((v - 0.16) / 0.68, 0, 1));
  let x = jx, g = mort(-jy), f = mort(jy), d = false;
  const C = ZR.conduite;
  if (C && C.actif && !ZR.gele && !ST.aTerre) { x = C.volant; g = Math.max(g, C.gaz); f = Math.max(f, C.frein); d = true; }
  return { x: jx, y: jy, vx: x, g, f, d };
}
const pourConduire = c => ({ x: c.vx !== undefined ? c.vx : c.x, g: c.g || 0, f: c.f || 0, d: !!c.d });

// ================================================================ BOUCLE
let aBord = false, tPartir = 0;
ZR.on('maj', (dt, t) => {
  if (FIDELE) return;
  horloge += dt;
  const L = M.lieu; if (!L) return;
  // en dehors de la route, le vehicule est celui de la run (garage : ameliorations, van trouve)
  if (!enRoute && ZR.hote && ZR.run && ZR.run.veh) {
    const voulu = ZR.run.veh.type;
    const actuel = V.present ? V.type : 'pied';
    if (voulu !== actuel && !occupe()) {
      if (voulu !== 'pied') V.hs = false;
      poser(voulu, V.x, V.z, V.yaw, voulu !== 'pied' || V.hs);
      if (voulu === 'pied' && !V.hs) { V.present = false; apparence = ''; habiller(); placer(); }
    }
  }
  if (apparence !== 'velo-pris') habiller();

  const place = placeDe(ZR.moi), cmd = commandes();
  // ---- monter / descendre (memes regles chez l'hote et chez l'invite : les places font foi)
  if (place >= 0 && !aBord) { aBord = true; ST.cache = true; ST.crouch = false; ST.action = null; document.body.classList.add('au-volant'); }
  else if (place < 0 && aBord) {
    aBord = false; ST.cache = false; ST.vel.set(0, 0, 0); CAM.zoomCible = 1; document.body.classList.remove('au-volant');
    const T_ = TYPES[V.type], cote = ZR.moi === 0 ? 1 : -1, p = monde(cote * (T_.hw + 0.75), 0.2);
    ST.pos.set(p.x, 0, p.z); placer(); M.resolve(ST.pos, 0.35); ST.yaw = V.yaw;
  }
  // ---- commandes du conducteur / de la lampe du passager
  if (place === 1) {
    if (Math.hypot(cmd.x, cmd.y) > 0.3) { const s = Math.sin(CAM.yaw), c = Math.cos(CAM.yaw); V.torche = Math.atan2(c * cmd.x + s * cmd.y, -s * cmd.x + c * cmd.y); }
    else if (V.torcheLibre !== false && Math.abs(V.v) > 0.5 && !V.torcheTouchee) V.torche = V.yaw;
    if (Math.hypot(cmd.x, cmd.y) > 0.3) V.torcheTouchee = true;
  }
  if (!ZR.hote && place >= 0) {
    tEnvoi -= dt;
    if (tEnvoi <= 0) { tEnvoi = 1 / 15; if (place === 0) { const c = pourConduire(cmd), r = v => Math.round(v * 100) / 100; ZR.demande('veh:in', { x: r(c.x), y: r(c.f - c.g), g: r(c.g), f: r(c.f), d: c.d ? 1 : 0 }); } else ZR.demande('veh:in', { a: Math.round(V.torche * 100) / 100 }); }
  }
  // ---- physique
  const cond = V.places[0];
  if (ZR.hote) {
    let e = { x: 0, g: 0, f: 0 };
    if (cond === ZR.moi) e = pourConduire(cmd); else if (cond >= 0 && horloge - entree.t < 0.6) e = entree;
    const s = cond >= 0 ? M.joueurPar(cond) : null; if (s && s.aTerre) e = { x: 0, g: 0, f: 0 };
    if (enRoute && V.present && (occupe() || Math.abs(V.v) > 0.02)) {
      const ax = V.x, az = V.z;
      const n = Math.max(1, Math.ceil(dt / 0.02)); for (let i = 0; i < n; i++) conduire(dt / n, e, true);
      ecraser(dt);
      consommer(dt, Math.hypot(V.x - ax, V.z - az));
      decoincer(dt, e, Math.hypot(V.x - ax, V.z - az));
    }
    // les passagers tombes restent a bord ; un joueur disparu libere sa place
    for (let i = 0; i < 2; i++) if (V.places[i] >= 0 && !M.joueurPar(V.places[i])) V.places[i] = -1;
    // le conducteur a decroche (telephone en veille) : le passager prend le volant au lieu d'attendre dans une voiture morte
    if (enRoute && V.places[1] === ZR.moi && (V.places[0] < 0 || (ZR.net && ZR.net.etat === 'perdu'))) V.places = [V.places[1], V.places[0]];
    if (V.moteur && V.type !== 'velo') { // le moteur s'entend de loin
      tBruit -= dt;
      if (tBruit <= 0) { tBruit = 0.7; const f = (TYPES[V.type].bruit * (0.65 + 0.35 * Math.abs(V.v) / 7.5)) * (amel('silencieux') ? 0.45 : 1); ZR.bruit(V.x, V.z, Math.round(f), 'moteur'); }
    }
    if (!enRoute) departDuLieu(dt);
  } else if (enRoute && cible) {
    if (cond === ZR.moi) { // prediction : l'invite conduit tout de suite, puis se recale sans a-coup
      const n = Math.max(1, Math.ceil(dt / 0.02)); { const e = pourConduire(cmd); for (let i = 0; i < n; i++) conduire(dt / n, e, false); }
    } else { const f = fwd(cible.yaw); cible.x += f.x * cible.v * dt; cible.z += f.z * cible.v * dt; }
    const k = 1 - Math.exp(-dt * (cond === ZR.moi ? 2.2 : 9));
    const age = Math.min(0.25, horloge - cible.t), f = fwd(cible.yaw);
    const tx = cible.x + (cond === ZR.moi ? f.x * cible.v * (age + 0.08) : 0), tz = cible.z + (cond === ZR.moi ? f.z * cible.v * (age + 0.08) : 0);
    if (Math.hypot(tx - V.x, tz - V.z) > 5) { V.x = tx; V.z = tz; V.yaw = cible.yaw; V.v = cible.v; }
    else { V.x = lerp(V.x, tx, k); V.z = lerp(V.z, tz, k); V.yaw = M.angLerp(V.yaw, cible.yaw, k); V.v = lerp(V.v, cible.v, k * (cond === ZR.moi ? 0.5 : 1)); }
    if (cond !== ZR.moi) V.s = lerp(V.s, cible.s, k);
  }
  animer(dt, t);
  // ---- camera : elle suit le vehicule, un peu en avant, un peu plus loin
  if (aBord) {
    const f = fwd(V.yaw), avance = enRoute ? clamp(V.v / 7.5, -0.2, 1) * 1.3 + 0.4 : 0;
    ST.pos.set(V.x + f.x * avance, 0, V.z + f.z * avance); ST.vel.set(f.x * V.v, 0, f.z * V.v); ST.yaw = V.yaw;
    CAM.zoomCible = enRoute ? 1.22 : 1.1;
  }
  if (M.partenaire && placeDe(1 - ZR.moi) >= 0) { M.partenaire.st.cache = true; M.partenaire.st.pos.set(V.x, 0, V.z); }
});

function consommer(dt, d) {
  if (V.type === 'velo' || !V.moteur) return;
  const p = (M.lieu && M.lieu.params) || {}, km = p.km || 30, longueur = (ZR.route && ZR.route.longueur) || 230;
  // 0,95 : les zigzags entre les epaves ne doivent pas faire tomber en panne celui qui avait fait le plein annonce
  const litres = d * km * TYPES[V.type].conso * 0.95 / longueur + dt * 0.004;
  const r = run(); r.essence = Math.max(0, r.essence - litres);
  if (r.essence <= 0) {
    r.essence = 0; V.moteur = false;
    ZR.effet('veh:son', { n: 'panne' }); ZR.effet('veh:annonce', { t: 'Panne sèche', k: 'danger' });
    ZR.emit('panneSeche');
  }
}

// coince contre une carcasse (on accelere, rien ne bouge) : au bout de 2 s la voiture se degage vers le passage le plus proche
let tCoince = 0, degage = null;
function decoincer(dt, e, parcouru) {
  const veut = V.moteur && utilisable() && (e.g || 0) > 0.4 && !((e.f || 0) > 0.05) && !(ZR.route && ZR.route.arretUtile && ZR.route.arretUtile());
  if (degage !== null) {
    const pas = 2.2 * dt;
    if (degage.yaw !== undefined) { // vers un point quelconque (branche de l'embranchement)
      const dx = degage.x - V.x, dz = degage.z - V.z, L = Math.hypot(dx, dz);
      if (L > 1e-3) { V.x += dx / L * Math.min(pas, L); V.z += dz / L * Math.min(pas, L); }
      V.yaw = M.angLerp(V.yaw, degage.yaw, Math.min(1, dt * 3)); V.dir = V.yaw;
      degage.t -= dt; if (degage.t <= 0 || L < 0.2) degage = null;
      return;
    }
    V.x += clamp(degage.x - V.x, -pas, pas); V.z = Math.max(degage.z, V.z - pas); V.yaw = M.angLerp(V.yaw, Math.PI, Math.min(1, dt * 3));
    degage.t -= dt; if (degage.t <= 0 || (Math.abs(degage.x - V.x) < 0.15 && V.z <= degage.z + 0.2)) degage = null;
    return;
  }
  tCoince = veut && parcouru < dt * 0.6 ? tCoince + dt : Math.max(0, tCoince - dt * 0.5);
  if (tCoince < 2) return;
  tCoince = 0;
  const pris = (x, z) => M.COL.some(b => b !== M.CAR_COL && b.x1 - b.x0 < 12 && x + 1.15 > b.x0 && x - 1.15 < b.x1 && z - 6 < b.z1 && z > b.z0);
  const EB = ZR.embranchement;
  if (EB && EB.actif && EB.cote(V.x, V.z) === 0) { const p = EB.devant(V.x, V.z, 4); if (p) { degage = { x: p.x, z: p.z, yaw: p.yaw, t: 3.5 }; ZR.effet('veh:secousse', { a: 0.12 }); return; } }
  for (let d = 0.4; d < 9; d += 0.4) for (const x of [V.x - d, V.x + d]) if (x > -3.9 && x < 3.5 && !pris(x, V.z)) { degage = { x, z: V.z - 4, t: 3.5 }; ZR.effet('veh:secousse', { a: 0.12 }); return; }
}
function departDuLieu(dt) { // tous les joueurs debout sont a bord et une destination est choisie : on part
  if (parti) { tPartir -= dt; if (tPartir < -6) parti = false; return; }
  const debout = M.joueurs().filter(p => !p.st.aTerre);
  if (!occupe() || !debout.length || !debout.every(p => placeDe(p.j) >= 0)) { tPartir = 0; return; }
  const choixSurRoute = !!(ZR.embranchement && M.lieu && M.lieu.params && M.lieu.params.choix);
  if (ZR.run && !ZR.run.destination && !choixSurRoute) { if (tPartir === 0) { tPartir = 1; ZR.effet('veh:but', { t: 'Choisis ta route au panneau' }); } return; }
  tPartir += dt; if (tPartir < 0.5) return;
  partir();
}
function partir() {
  if (parti) return; parti = true; tPartir = 0;
  V.moteur = true; ZR.effet('veh:son', { n: 'moteur_demarre' });
  if (ZR.partie && ZR.partie.partir) ZR.partie.partir();
  else M.fondu(() => { const d = (ZR.run && ZR.run.destination) || {}; M.chargerLieu('route', { graine: 3 + Math.floor(horloge) % 90, km: d.km || 30, danger: d.danger || 2, nom: d.nom }); });
}

// ================================================================ ANIMATION (les deux telephones)
let roueA = 0, tPouss = 0;
function animer(dt, t) {
  if (tEclair > 0) { tEclair -= dt; ECLAIR.scale.setScalar(0.9 + Math.random() * 0.5); if (tEclair <= 0) ECLAIR.visible = false; }
  const roule = Math.abs(V.v), f = fwd(V.yaw), moteur = V.moteur && V.type !== 'velo';
  if (V.type === 'velo' && V.present) {
    VELO.position.set(V.x, 0, V.z); VELO.rotation.y = V.yaw;
    veloIncline.rotation.z = clamp(V.w * V.v * 0.05, -0.22, 0.22);
    roueA += V.v * dt / 0.36; roues.forEach(r => { r.rotation.x = roueA; });
  } else if (V.present) {
    if (enRoute || occupe()) {
      car.position.set(V.x, 0, V.z); car.rotation.set(0, V.yaw, 0);
      if (enRoute) M.sansCollisionVoiture();
      if (!occupe() && roule < 0.05) placer();
    }
    // la caisse vit : roulis dans les virages, tangage au freinage, vibrations du vieux moteur, cahots
    const k = 1 - Math.exp(-dt * 6), vib = moteur ? 1 : 0;
    caisse.rotation.z = lerp(caisse.rotation.z, clamp(V.w * V.v * 0.011, -0.05, 0.05), k) + Math.sin(t * 9.3) * 0.0035 * clamp(roule / 4, 0, 1);
    caisse.rotation.x = lerp(caisse.rotation.x, clamp(-V.acc * 0.006, -0.03, 0.03), k);
    const cahot = clamp(roule / 7, 0, 1) * (enRoute && !(ZR.embranchement && ZR.embranchement.actif ? ZR.embranchement.surRoute(V.x, V.z) : Math.abs(V.x) <= 3.7) ? 0.045 : 0.014);
    caisse.position.y = Math.sin(t * 38) * 0.004 * vib + Math.abs(Math.sin(t * 11.7) * Math.sin(t * 4.3)) * cahot;
    if (VAN) { VAN.rotation.copy(caisse.rotation); VAN.position.y = caisse.position.y; }
  }
  if (apparence !== 'velo-pris' && V.type !== 'velo' && V.present) {
    let k = 1;
    // moteur coupe a bord (horde) : tout eteint. Descendu : on laisse les phares, ils eclairent ce qu'on fait
    if (enRoute) k = moteur ? 1 : V.hs ? 0 : run().essence <= 0 || V.panne ? 0.4 : occupe() ? 0 : 0.85;
    if (moteur && vehRun().etat < 30 && Math.sin(t * 17) * Math.sin(t * 5.3) > 0.55) k = 0.25; // phares qui flanchent
    phares(k, k > 0 ? 1 : 0);
  }
  // poussiere derriere les roues et gaz d'echappement
  tPouss -= dt;
  if (tPouss <= 0 && V.present && (roule > 1.5 || moteur)) {
    tPouss = roule > 1.5 ? 0.12 : 0.55;
    const dir = { x: f.x * Math.sign(V.v || 1), z: f.z * Math.sign(V.v || 1) };
    if (V.type === 'velo') { if (roule > 2.5) { const p = monde(0, -0.8); M.puff(p.x, p.z, 1, dir); } }
    else if (roule > 1.5) for (const s of [-1, 1]) { const p = monde(s * 0.85, -2.4); M.puff(p.x, p.z, 1, dir, roule > 5); }
    else { const p = monde(-0.6, -2.45); M.puff(p.x, p.z, 1, f, false); }
  }
  majFumee(dt, V.present && V.type !== 'velo' ? (V.hs ? 1.4 : V.panne ? 1.1 : enRoute && vehRun().etat < 35 ? 0.5 : 0) : 0);
  // cyclistes
  for (let i = 0; i < 2; i++) {
    const assis = V.type === 'velo' && V.places[i] >= 0;
    if (!assis) { if (cyclistes[i]) cyclistes[i].p.root.visible = false; continue; }
    const c = cycliste(i); if (!c) continue;
    const p = monde(0, i ? -0.72 : -0.2);
    c.st.pos.set(p.x, i ? 0.34 : 0.22, p.z); c.st.yaw = V.yaw; c.st.crouchK = i ? 0.95 : 0.7;
    c.st.realSp = i ? 0 : Math.min(1.5, roule * 0.5); if (!i) c.st.phase += V.v * dt * 2.2;
    c.p.update(dt); c.p.weapons.forEach(w => { w.g.visible = false; }); c.p.root.visible = true;
  }
  // lampe du passager
  TORCHE.visible = enRoute && V.places[1] >= 0;
  if (TORCHE.visible) { TORCHE.position.set(V.x, 0, V.z); TORCHE.rotation.y = V.torche; }
  // son du moteur, pour qui est a bord ou tout pres
  const pres = placeDe(ZR.moi) >= 0 || Math.hypot(ST.pos.x - V.x, ST.pos.z - V.z) < 9;
  ZR.son.moteur(moteur && pres && enRoute ? clamp(roule / 7.5, 0, 1) * (amel('silencieux') ? 0.5 : 1) : null);
}

// ================================================================ BOUTON D'ACTION
M.ajouterAction(() => {
  if (FIDELE || !M.lieu) return null;
  const place = placeDe(ZR.moi);
  if (place >= 0) {
    if (place === 1 && enRoute && sac().balles > 0) { const Z = viser(); if (Z) return { prio: 7, texte: 'Tirer', faire: () => ZR.demande('veh:tirer', {}) }; }
    if (place === 0 && enRoute && V.type !== 'velo') {
      if (V.moteur && ZR.route && ZR.route.hordeProche() && Math.abs(V.v) < 3.5) return { prio: 7, texte: 'Couper le moteur', faire: () => ZR.demande('veh:moteur', { on: false }) };
      if (!V.moteur && utilisable()) return { prio: 7, texte: 'Démarrer', faire: () => ZR.demande('veh:moteur', { on: true }) };
    }
    // sur la route, « Descendre » n'apparait que s'il y a une raison : sinon on descend par erreur au premier arret
    const raison = !enRoute || M.joueurs().length > 1 || V.type === 'velo' || V.panne || V.hs || run().essence <= 0 || !!(ZR.route && ZR.route.arretUtile && ZR.route.arretUtile());
    if (Math.abs(V.v) < 0.7 && raison) return { prio: 6, texte: 'Descendre', faire: () => ZR.demande('veh:descendre', {}) };
    return null;
  }
  if (ST.cache) return null;
  if (!V.present) { // a pied dans un lieu : on repart en marchant depuis le bord de la route
    if (!enRoute && ZR.run && ZR.run.veh && ZR.run.veh.type === 'pied' && (ZR.run.destination || (ZR.embranchement && M.lieu.params && M.lieu.params.choix)) && Math.hypot(ST.pos.x - V.x, ST.pos.z - V.z) < 2.6)
      return { prio: 6, texte: 'Partir à pied', duree: 1, faire: () => ZR.demande('veh:aPied', {}) };
    return null;
  }
  if (!utilisable() || V.places[0] >= 0 && V.places[1] >= 0) return null;
  if (distance(ST.pos.x, ST.pos.z) > (V.type === 'velo' ? 1.3 : 1.45)) return null;
  return { prio: 6, texte: 'Monter', faire: () => ZR.demande('veh:monter', {}) };
});
ZR.surDemande('veh:aPied', () => { if (!enRoute) partir(); });

// ================================================================ LIEUX
ZR.on('lieu', L => {
  if (FIDELE) return;
  enRoute = L.nom === 'route'; parti = false; tPartir = 0; aBord = false; cible = null; carStatique = false;
  document.body.classList.remove('au-volant');
  V.places = [-1, -1]; V.moteur = false; V.panne = false; V.hs = false; V.torcheTouchee = false;
  for (const f of FUMEE) f.s.visible = false;
  const val = x => typeof x === 'function' ? x(L.params) : x;
  const spot = val(L.def.voiture);
  const type = vehRun().type;
  if (ZR.hote && ZR.run && ZR.run.veh && type !== 'pied' && ZR.run.veh.etat <= 0) ZR.run.veh.etat = 25;
  apparence = '';
  if (!spot) { V.present = false; M.sansCollisionVoiture(); habiller(); VELO.visible = false; phares(0, 0); return; }
  poser(type, spot[0], spot[1], spot[2], type !== 'pied');
  if (!V.present) { M.sansCollisionVoiture(); phares(0, 0); }
  else if (V.type !== 'velo') phares(1);
  if (enRoute && V.present && ZR.hote) {
    const l = M.joueurs().filter(p => !p.st.aTerre).map(p => p.j).sort((a, b) => (a === dernierConducteur ? -1 : b === dernierConducteur ? 1 : a - b));
    V.places = [l.length ? l[0] : -1, l.length > 1 ? l[1] : -1];
    V.moteur = V.type === 'velo' || run().essence > 0;
    M.sansCollisionVoiture();
  }
});
ZR.on('lieuFerme', () => {
  ZR.son.moteur(null); document.body.classList.remove('au-volant');
  caisse.rotation.set(0, 0, 0); caisse.position.y = 0; V.places = [-1, -1]; V.moteur = false; aBord = false; VELO.visible = false; TORCHE.visible = false;
  cyclistes.forEach(c => { if (c) c.p.root.visible = false; });
  if (!FIDELE) { // tout redevient comme dans le prototype
    ACCESSOIRES.forEach(o => { o.visible = true; }); car.visible = true; caisse.visible = true; if (VAN) VAN.visible = false; apparence = ''; phares(1); enRoute = false;
  }
});

// l'autre revient apres une vraie coupure pendant qu'on roule : il retrouve sa place au lieu de rester plante loin derriere
ZR.on('connecte', e => { if (ZR.hote && e && e.reprise && enRoute && occupe() && placeDe(1) < 0) embarquer(1); });

// ================================================================ SYNCHRO hote -> invite
const r2 = v => Math.round(v * 100) / 100;
ZR.synchro('veh', {
  ecrire: () => [V.type, r2(V.x), r2(V.z), r2(V.yaw), r2(V.v), V.places[0], V.places[1], (V.moteur ? 1 : 0) | (V.hs ? 2 : 0) | (V.panne ? 4 : 0) | (V.present ? 8 : 0), r2(V.torche), r2(V.s), ZR.run ? 0 : [r2(FAUX.essence), Math.round(FAUX.veh.etat), FAUX.sac.balles, FAUX.sac.pieces]],
  lire: d => {
    const [type, x, z, yaw, v, p0, p1, drap, torche, s, faux] = d;
    const present = !!(drap & 8);
    V.hs = !!(drap & 2); V.panne = !!(drap & 4);
    if (type !== V.type || present !== V.present) {
      if (type === 'velo' && V.type !== 'velo' && enRoute) prendreVelo(x, z);
      else { V.type = type; V.present = present; apparence = ''; habiller(); V.x = x; V.z = z; V.yaw = yaw; placer(); }
    }
    V.places = [p0, p1]; V.moteur = !!(drap & 1);
    if (placeDe(ZR.moi) !== 1) V.torche = torche;
    if (!cible || !enRoute) { V.x = x; V.z = z; V.yaw = yaw; V.v = v; V.s = s; if (!enRoute) placer(); }
    cible = { x, z, yaw, v, s, t: horloge };
    if (faux && !ZR.run) { FAUX.essence = faux[0]; FAUX.veh.etat = faux[1]; FAUX.sac.balles = faux[2]; FAUX.sac.pieces = faux[3]; }
  },
});

ZR.vehicule = {
  V, TYPES, run, vehRun, amel, sac, distance, local, monde, occupe, utilisable, placeDe, embarquer, debarquer, demarrer, couper, abimer, poser, prendreVelo, partir, jerrican, tube, toileCanvas, matDessin,
  conso: (km, type) => km * (TYPES[type || vehRun().type] || TYPES.break).conso, // litres necessaires pour un trajet (pour le panneau)
  get enRoute() { return enRoute; },
};
})();
