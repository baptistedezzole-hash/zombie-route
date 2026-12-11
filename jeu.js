// Zombie route - premier test visuel 3D (Three.js r160, sans module pour marcher en file://)
(function () {
'use strict';
const T = THREE;
const ZR = window.ZR; // noyau (js/noyau.js)

// ---------------------------------------------------------------- REGLAGES DU DEPLACEMENT (retouchables a chaud : window.REGLAGES.vitesse = 4 ...)
const REGLAGES = window.REGLAGES = {
  // joystick (pixels ecran)
  joyRayon: 46,          // course du doigt pour la pleine vitesse
  joyZoneMorte: 0.08,    // fraction du rayon ignoree (remise a l'echelle ensuite : pas de saut)
  joySuit: true,         // la base suit le doigt quand il depasse le rayon
  joyCourbe: 1.15,       // >1 = plus de precision aux petites inclinaisons
  joyZoneGauche: 0.5,    // part gauche de l'ecran qui fait apparaitre le joystick
  // vitesses (m/s)
  vitesse: 3.4, vitesseAccroupi: 1.6,
  tAccel: 0.11,          // secondes pour passer de 0 a pleine vitesse
  tFrein: 0.08,          // secondes pour s'arreter depuis pleine vitesse
  virage: 26,            // rad/s : la direction de la vitesse tourne (pas de passage par zero)
  demiTour: 2.3,         // rad : au-dela, demi-tour sec (direction immediate)
  demiTourGarde: 0.55,   // part de la vitesse gardee pendant un demi-tour sec
  rotation: 20,          // vitesse de rotation du personnage vers sa direction
  rayon: 0.3,            // rayon de collision
  pasFixe: 1 / 120,      // sous-pas de la physique du joueur
  // animation
  foulee: 2.2, fouleeAccroupi: 1.4, // metres par cycle de marche (2 pas)
  seuilMarche: 0.15,     // m/s reels au-dessus desquels il marche
  // animation dessinee articulee (pieces decoupees : cuisse, tibia, pied, bras...) : window.REGLAGES.anim.xxx = ...
  anim: {
    fouleeMarche: 1.15, fouleeCourse: 2.35, fouleeAccroupi: 0.95, // metres par cycle (2 pas) : la cadence suit la vitesse reelle
    vMarche: 1.1, vCourse: 3.0,      // m/s : melange marche -> course entre ces deux vitesses
    appuiMarche: 0.6, appuiCourse: 0.34, // part du cycle ou le pied est pose (le pied ne glisse pas)
    leveMarche: 0.07, leveCourse: 0.2,   // hauteur du pied en l'air (m)
    deroule: 0.45, orteil: 0.22,     // bascule du pied : sur la pointe en fin d'appui / pointe relevee avant de poser
    jambeTendue: 0.975,              // longueur utile de la jambe (bassin qui monte et descend naturellement)
    rebondCourse: 0.035, vol: 0.03,  // ecrasement a l'appui / petit saut entre deux pas (m)
    penche: 0.16, pencheMarche: 0.04, pencheAccel: 0.035, pencheAccroupi: 0.22, // inclinaison du buste (rad)
    virage: 0.022, virageMax: 0.13,  // inclinaison dans les virages (rad par m/s2)
    balanceBras: 0.38, brasCourse: 0.75, roulis: 0.035, // bras et balancement du bassin
    respire: 0.013, respireVit: 1.9, // respiration au repos
    imageParImage: true,             // planches de cycles dessinees (d_cyc_*, 8 images) a la place du decoupage quand elles existent
    vueFace: 34,                     // degres : en dessous, vue de face / de dos ; au-dessus, profil (diagonales en profil, facon Don't Starve)
    volCourse: 0.07,                 // m : saut entre deux pas sur les images de course ou les deux pieds quittent le sol
    ressort: 140, amorti: 13, impulsion: 0.55, // squash au depart / a l'arret
    retourne: 0.16,                  // s : demi-tour "page qui se retourne"
    changeVue: 0.12,
    retourneMin: 0.6,                // largeur mini pendant le demi-tour (jamais une feuille de papier)
    retourneFace: 0.5,               // sous cette part du retournement, on montre la vue de face (il se tourne vers nous)                 // s : petit pincement quand la vue change (face / profil / dos)
    jambeLoin: 0x8a8a8a,             // teinte de la jambe du fond (profil)
    profondeur: 0.5,                 // face / dos : un pied qui avance de 1 m descend de 0,5 m a l'ecran (camera en plongee)
    leveFace: 0.16, leveFaceCourse: 0.36, // face / dos : hauteur du pied qui passe (genou plie bien visible)
    brasFace: 0.55, brasFaceCourse: 0.95, // face / dos : balancement des bras (rad), la main avance vers la camera / part derriere
    grossit: 0.45,                   // face / dos : ce qui vient vers la camera grossit (par m)
    zLeveFace: 0.1, latFace: 0.45,                  // zombie de face / de dos : pied qui traine un peu moins
    accroupi: 0.16,                  // m : bassin abaisse accroupi
    poussiere: true,
    zFoulee: 0.85, zFouleeChasse: 1.2, zAppui: 0.64, zLeve: 0.05, zBoite: 0.55, zRoulis: 0.07, zPenche: 0.1,
  },
  // camera
  camLissage: 0.11,      // s : retard du suivi (amorti critique)
  camAnticipe: 0.16,     // s : la camera regarde un peu devant (vitesse x ce temps)
  camYawLissage: 16,     // lissage de la rotation au doigt droit
  camSensibilite: 0.0065,// rad par pixel du doigt droit
};
const Q = new URLSearchParams(location.search);
const VITRINE = Q.has('vitrine');
// perso : deux versions seulement. '2d' = sprites (marche 8 images) ; 'blocs' = perso en blocs 3D. Choisi au lancement (window.ZR_PERSO) ou ?perso=2d
const PERSO_V = (window.ZR_PERSO || Q.get('perso') || 'blocs') === '2d' ? '2d' : 'blocs';
if (VITRINE) document.body.classList.add('vitrine');

// ---------------------------------------------------------------- rendu
const canvas = document.getElementById('scene');
const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
let PR = Math.min(window.devicePixelRatio || 1, Q.has('pr') ? +Q.get('pr') : 1.6);
renderer.setPixelRatio(PR);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.45;
renderer.outputColorSpace = T.SRGBColorSpace;

const scene = new T.Scene();
const FOG = new T.Color(0x1a2233);
scene.fog = new T.FogExp2(FOG, 0.026);
scene.background = FOG.clone();
const camera = new T.PerspectiveCamera(50, 1, 0.1, 800);

// ---------------------------------------------------------------- outils
let seed = 7;
function rnd() { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
function R(a, b) { return a + (b - a) * rnd(); }
function hash(x, z) { const h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return h - Math.floor(h); }
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, z) { return vnoise(x, z) * 0.6 + vnoise(x * 2.1 + 3, z * 2.1) * 0.28 + vnoise(x * 4.7, z * 4.7 + 9) * 0.12; }
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
function angLerp(a, b, t) { let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * t; }

const MATS = {};
function M(color, o) {
  const k = color + (o ? JSON.stringify(o) : '');
  if (!MATS[k]) MATS[k] = new T.MeshStandardMaterial(Object.assign({ color, flatShading: true, roughness: 0.88, metalness: 0 }, o || {}));
  return MATS[k];
}
function E(color, emissive, intensity) { return new T.MeshStandardMaterial({ color, emissive, emissiveIntensity: intensity, flatShading: true, roughness: 0.6 }); }
function mesh(geo, mat, x, y, z, parent, shadow) {
  const m = new T.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0);
  if (shadow !== false) { m.castShadow = true; m.receiveShadow = true; }
  if (parent) parent.add(m); return m;
}
function box(w, h, d, mat, x, y, z, parent, shadow) { return mesh(new T.BoxGeometry(w, h, d), mat, x, y, z, parent, shadow); }
function cyl(rt, rb, h, seg, mat, x, y, z, parent, shadow) { return mesh(new T.CylinderGeometry(rt, rb, h, seg), mat, x, y, z, parent, shadow); }

function gradTex(stops, size) {
  const c = document.createElement('canvas'); c.width = c.height = size || 128;
  const g = c.getContext('2d'), s = c.width / 2;
  const gr = g.createRadialGradient(s, s, 0, s, s, s);
  stops.forEach(st => gr.addColorStop(st[0], st[1]));
  g.fillStyle = gr; g.fillRect(0, 0, c.width, c.width);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}
const TEX_GLOW = gradTex([[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,255,255,.45)'], [1, 'rgba(255,255,255,0)']]);
const TEX_SOFT = gradTex([[0, 'rgba(255,255,255,.9)'], [0.6, 'rgba(255,255,255,.25)'], [1, 'rgba(255,255,255,0)']]);
function pool(color, w, l, op, x, z, rotY, parent) {
  const m = new T.Mesh(new T.PlaneGeometry(w, l), new T.MeshBasicMaterial({ map: TEX_GLOW, color, transparent: true, opacity: op, blending: T.AdditiveBlending, depthWrite: false, fog: true }));
  m.rotation.x = -Math.PI / 2; m.rotation.z = rotY || 0; m.position.set(x, 0.035, z); m.renderOrder = 2;
  (parent || scene).add(m); return m;
}

// ---------------------------------------------------------------- dessins (demo A) : les images 2D en panneaux debout face camera
// Chaque remplacement ne se fait que si l'image existe (HAS) ; sinon l'objet 3D d'origine reste.
const IMG = window.ZR_IMG || {}, META = window.ZR_META || {};
const HAS = n => !!IMG[n] && !!META[n];
const TEXS = {}; let texWait = 0;
const texLoader = new T.TextureLoader();
function tex(n, repeat) {
  const k = n + (repeat ? '#r' : '');
  if (!TEXS[k]) {
    texWait++;
    const t = texLoader.load(IMG[n], () => { texWait--; }, undefined, () => { texWait--; });
    t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; }
    TEXS[k] = t;
  }
  return TEXS[k];
}
const SPR_EMI = 0.42; // part d'auto-eclairage : les dessins restent lisibles la nuit sans perdre les lumieres
const SPR_MATS = {};
function sprMat(n, own) { // materiau d'un dessin debout (decoupe nette, eclaire, brouillard)
  if (!own && SPR_MATS[n]) return SPR_MATS[n];
  const t = tex(n);
  const m = new T.MeshLambertMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: SPR_EMI, alphaTest: 0.5, side: T.DoubleSide });
  if (!own) SPR_MATS[n] = m;
  return m;
}
const UNIT = new T.PlaneGeometry(1, 1); UNIT.translate(0.5, 0.5, 0);
const SHADOW_M = new T.MeshBasicMaterial({ map: TEX_SOFT, color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false });
const SHADOW_G = new T.PlaneGeometry(1, 1); SHADOW_G.rotateX(-Math.PI / 2);
function blob(w, d, op, parent) { // ombre douce au sol
  const m = new T.Mesh(SHADOW_G, op === undefined ? SHADOW_M : SHADOW_M.clone()); if (op !== undefined) m.material.opacity = op;
  m.scale.set(w, 1, d); m.position.y = 0.045; m.renderOrder = 1; (parent || scene).add(m); return m;
}
const BB = { yaw: 0, lean: 0, cx: 0, cz: 0, right: new T.Vector3(1, 0, 0), list: [], inst: [], lastYaw: 1e9 };
// panneau debout : groupe tourne vers la camera, image posee sur ses pieds (ancre ax), hauteur H pour hn = 1
function standee(name, H, parent, own) {
  const g = new T.Group(); g.rotation.order = 'YXZ';
  const m = new T.Mesh(UNIT, sprMat(name, own)); g.add(m);
  const S = { g, m, H, name: null, flip: 1, view: 0, sh: null, own: !!own };
  setFrame(S, name);
  (parent || scene).add(g); BB.list.push(S); return S;
}
function setFrame(S, name, flip) {
  if (S.name !== name) {
    S.name = name; const me = META[name];
    if (S.own) { S.m.material.map = S.m.material.emissiveMap = tex(name); S.m.material.needsUpdate = true; }
    else S.m.material = sprMat(name);
    const h = S.H * (me.hn || 1), w = h * me.w / me.h;
    S.m.scale.set(w, h, 1); S.m.position.x = -(me.ax === undefined ? 0.5 : me.ax) * w;
  }
  if (flip !== undefined) S.flip = flip;
}
// vue : 0 face, 1 profil, 2 dos (avec un peu d'hysteresis pour ne pas clignoter)
function pickView(S, yaw, x, z) {
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  let cx = camera.position.x - x, cz = camera.position.z - z; const l = Math.hypot(cx, cz) || 1; cx /= l; cz /= l;
  const a = Math.acos(clamp(fx * cx + fz * cz, -1, 1)) * 57.3, side = fx * cz - fz * cx; // side > 0 : va vers la droite de l'ecran
  let v = S.view; const h = 9, F = (S.rig && AN.imageParImage && AN.vueFace) || 45, B = 180 - F; // S.vueF : angle de la vue de face (plus petit = profil plus souvent)
  if (v === 0 && a > F + h) v = 1;
  if (v === 2 && a < B - h) v = 1;
  if (v === 1) { if (a < F - h) v = 0; else if (a > B + h) v = 2; }
  S.view = v;
  if (Math.abs(side) > 0.12) S.flip = side > 0 ? 1 : -1;
  return v;
}
// motifs instancies (arbres, herbes, rochers) : plan ancre a ses pieds, une instance par objet
function instSet(name, H, pts) {
  const me = META[name], h = H * (me.hn || 1), w = h * me.w / me.h;
  const geo = new T.PlaneGeometry(w, h); geo.translate((0.5 - (me.ax === undefined ? 0.5 : me.ax)) * w, h / 2, 0);
  const im = new T.InstancedMesh(geo, sprMat(name), pts.length);
  im.frustumCulled = false; scene.add(im);
  const I = { im, pts }; BB.inst.push(I); return I;
}
const _o = new T.Object3D();
function updateSprites() {
  // orientation commune (style Don't Starve : tous les panneaux paralleles a l'ecran)
  const dx = camera.position.x - CAM.look.x, dz = camera.position.z - CAM.look.z, dy = camera.position.y - CAM.look.y;
  BB.yaw = Math.atan2(dx, dz); BB.lean = -Math.atan2(dy, Math.hypot(dx, dz)) * 0.45;
  for (const S of BB.list) { S.g.rotation.y = BB.yaw; S.g.rotation.x = BB.lean; }
  if (Math.abs(BB.yaw - BB.lastYaw) > 0.004) {
    BB.lastYaw = BB.yaw;
    for (const I of BB.inst) {
      I.pts.forEach((p, i) => { _o.position.set(p[0], p[1], p[2]); _o.rotation.set(BB.lean, BB.yaw, 0, 'YXZ'); _o.scale.set(p[3] * (p[4] || 1), p[3], p[3]); _o.updateMatrix(); I.im.setMatrixAt(i, _o.matrix); });
      I.im.instanceMatrix.needsUpdate = true;
    }
  }
  updActors(); if (typeof CARS !== 'undefined') updCars();
}
// decalcomanie au sol (image vue de dessus)
function flatDecal(name, x, z, size, rot, parent, op) {
  const me = META[name], s = size / Math.max(me.w, me.h);
  const mat = new T.MeshLambertMaterial({ map: tex(name), emissiveMap: tex(name), emissive: 0xffffff, emissiveIntensity: SPR_EMI * 0.8, transparent: true, opacity: op === undefined ? 1 : op, depthWrite: false });
  const m = new T.Mesh(new T.PlaneGeometry(me.w * s, me.h * s), mat); m.rotation.set(-Math.PI / 2, rot || 0, 0, 'YXZ');
  m.position.set(x, 0.042 + rnd() * 0.004, z); m.renderOrder = 1; m.receiveShadow = true; (parent || scene).add(m); return m;
}
function hideMeshes(o) { o.traverse(c => { if (c.isMesh) c.visible = false; }); }
// objets dessines (pompe, bidons, caisse, pneus, sacs, caddie) : 'd_objets_i' (vue 3/4 debout) sinon 'objets_i' (ancienne vue de face)
const objName = i => HAS('d_objets_' + i) ? 'd_objets_' + i : HAS('objets_' + i) ? 'objets_' + i : null;
const PROPS = !!objName(0);
function prop(i, x, z, H, parent, flip, shW) {
  const n = objName(i); if (!n) return null;
  const root = new T.Group(); root.position.set(x, 0, z); (parent || scene).add(root);
  const S = standee(n, H, root); S.flip = flip || 1; S.g.scale.x = S.flip;
  blob(shW || H * 0.8, (shW || H * 0.8) * 0.6, undefined, root); return S;
}
function newKids(par, n0) { return par.children.slice(n0); }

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

// ---------------------------------------------------------------- zone jouable et collisions
const ZONE = { x0: -23.2, x1: 6.4, z0: -28, z1: 15 };
const COL = []; // boites {x0,x1,z0,z1}
function col(x0, x1, z0, z1) { COL.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1) }); }
function colAround(obj, hw, hd, pad) { // boite orientee approx
  const c = Math.abs(Math.cos(obj.rotation.y)), s = Math.abs(Math.sin(obj.rotation.y));
  const ex = hw * c + hd * s + (pad || 0), ez = hw * s + hd * c + (pad || 0);
  col(obj.position.x - ex, obj.position.x + ex, obj.position.z - ez, obj.position.z + ez);
}
function resolve(p, r, nrm) { // nrm (option) : tableau qui recoit les normales de contact [nx,nz]
  for (let pass = 0; pass < (nrm ? 3 : 1); pass++) {
  let touched = false;
  for (const b of COL) {
    const cx = clamp(p.x, b.x0, b.x1), cz = clamp(p.z, b.z0, b.z1);
    let dx = p.x - cx, dz = p.z - cz; const d2 = dx * dx + dz * dz;
    if (d2 < r * r) {
      touched = true;
      if (d2 > 1e-6) { const d = Math.sqrt(d2); p.x = cx + dx / d * r; p.z = cz + dz / d * r; if (nrm) nrm.push(dx / d, dz / d); }
      else { // centre dans la boite : sortie par le cote le plus proche
        const o = [p.x - b.x0, b.x1 - p.x, p.z - b.z0, b.z1 - p.z], i = o.indexOf(Math.min(...o));
        if (i === 0) p.x = b.x0 - r; else if (i === 1) p.x = b.x1 + r; else if (i === 2) p.z = b.z0 - r; else p.z = b.z1 + r;
        if (nrm) nrm.push([-1, 1, 0, 0][i], [0, 0, -1, 1][i]);
      }
    }
  }
  if (!touched) break;
  }
  if (nrm) {
    if (p.x <= ZONE.x0) nrm.push(1, 0); if (p.x >= ZONE.x1) nrm.push(-1, 0);
    if (p.z <= ZONE.z0) nrm.push(0, 1); if (p.z >= ZONE.z1) nrm.push(0, -1);
  }
  p.x = clamp(p.x, ZONE.x0, ZONE.x1); p.z = clamp(p.z, ZONE.z0, ZONE.z1);
}

// ---------------------------------------------------------------- ciel
(function sky() {
  const geo = new T.SphereGeometry(500, 32, 16);
  const mat = new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false,
    uniforms: { },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: [
      'varying vec3 vD;',
      'void main(){',
      ' float h = vD.y;',
      ' vec3 zen = vec3(0.020,0.032,0.070);',
      ' vec3 mid = vec3(0.070,0.090,0.160);',
      ' vec3 hor = vec3(0.150,0.150,0.215);',
      ' vec3 c = mix(hor, mid, smoothstep(0.0, 0.18, h));',
      ' c = mix(c, zen, smoothstep(0.15, 0.7, h));',
      ' float city = pow(max(dot(normalize(vec3(vD.x,0.0,vD.z)), vec3(0.0,0.0,-1.0)),0.0), 6.0);',
      ' c += vec3(0.34,0.17,0.08) * city * exp(-max(h,0.0)*9.0) * 0.85;',
      ' float moon = pow(max(dot(vD, normalize(vec3(0.55,0.42,0.5))),0.0), 30.0);',
      ' c += vec3(0.10,0.13,0.20) * moon;',
      ' if (h < 0.0) c = mix(hor, vec3(0.06,0.07,0.10), smoothstep(0.0,-0.1,h));',
      ' gl_FragColor = vec4(c,1.0);',
      '}'].join('\n')
  });
  const s = new T.Mesh(geo, mat); s.renderOrder = -10; scene.add(s); s.userData.followCam = true; SKY = s;
  // etoiles
  const n = 900, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const th = R(0, Math.PI * 2), y = Math.pow(R(0.06, 1), 0.7);
    const r = Math.sqrt(1 - y * y);
    pos[i * 3] = Math.cos(th) * r * 480; pos[i * 3 + 1] = y * 480; pos[i * 3 + 2] = Math.sin(th) * r * 480;
  }
  const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(pos, 3));
  const st = new T.Points(sg, new T.PointsMaterial({ color: 0xc8d4ff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.75, depthWrite: false }));
  s.add(st);
  // lune
  const md = new T.Vector3(0.55, 0.42, 0.5).normalize().multiplyScalar(460);
  const moon = new T.Mesh(new T.CircleGeometry(9, 24), new T.MeshBasicMaterial({ color: 0xe6ecff, fog: false }));
  moon.position.copy(md); moon.lookAt(0, 0, 0); s.add(moon);
  const halo = new T.Mesh(new T.PlaneGeometry(90, 90), new T.MeshBasicMaterial({ map: TEX_GLOW, color: 0x6f84b8, transparent: true, opacity: 0.35, blending: T.AdditiveBlending, depthWrite: false, fog: false }));
  halo.position.copy(md).multiplyScalar(0.99); halo.lookAt(0, 0, 0); s.add(halo);
})();
var SKY;

// ---------------------------------------------------------------- lumieres globales
const hemi = new T.HemisphereLight(0x5f72a0, 0x221e17, 1.1); scene.add(hemi);
const moonL = new T.DirectionalLight(0x9db2ff, 0.75);
moonL.castShadow = true; moonL.shadow.mapSize.set(1024, 1024);
const sc = moonL.shadow.camera; sc.left = -20; sc.right = 20; sc.top = 20; sc.bottom = -20; sc.near = 1; sc.far = 80;
moonL.shadow.bias = -0.0008; moonL.shadow.normalBias = 0.03;
scene.add(moonL); scene.add(moonL.target);

// ---------------------------------------------------------------- sol
function groundH(x, z) {
  // plat dans la zone jouable et sur la route, collines au-dela
  const dx = Math.max(ZONE.x0 - 2 - x, 0, x - ZONE.x1 - 2), dz = Math.max(ZONE.z0 - 2 - z, 0, z - ZONE.z1 - 2);
  let d = Math.sqrt(dx * dx + dz * dz);
  const road = sstep(4.2, 9, Math.abs(x));
  const n = fbm(x * 0.05, z * 0.05);
  let h = sstep(0, 30, d) * (n * 7 + 1.2) * road;
  h += (fbm(x * 0.4, z * 0.4) - 0.5) * 0.12 * road;
  if (Math.abs(x) > 4.3 && Math.abs(x) < 6.5 && x > 0) h -= 0.22 * Math.sin((Math.abs(x) - 4.3) / 2.2 * Math.PI); // fosse
  return h;
}
(function ground() {
  let g = new T.PlaneGeometry(420, 420, 140, 140); g.rotateX(-Math.PI / 2); g.translate(0, 0, -60);
  g = g.toNonIndexed();
  const p = g.attributes.position, cols = new Float32Array(p.count * 3), c = new T.Color();
  for (let i = 0; i < p.count; i++) p.setY(i, groundH(p.getX(i), p.getZ(i)));
  const A = new T.Color(0x2b3a2c), B = new T.Color(0x45472f), C = new T.Color(0x3a3a2e), D = new T.Color(0x24302a);
  for (let i = 0; i < p.count; i += 3) {
    const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    const n = fbm(x * 0.12, z * 0.12), dry = fbm(x * 0.03 + 40, z * 0.03);
    c.copy(A).lerp(D, n).lerp(B, sstep(0.45, 0.8, dry) * 0.8);
    if (Math.abs(x) < 7) c.lerp(C, 0.6 * (1 - sstep(4.5, 7, Math.abs(x))));
    c.multiplyScalar(0.92 + hash(x * 3.1, z * 2.7) * 0.16);
    for (let k = 0; k < 3; k++) { cols[(i + k) * 3] = c.r; cols[(i + k) * 3 + 1] = c.g; cols[(i + k) * 3 + 2] = c.b; }
  }
  g.setAttribute('color', new T.BufferAttribute(cols, 3)); g.computeVertexNormals();
  const gm = new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 });
  if (IMG.sol) { // dessin du sol (herbe seche) en coordonnees monde ; les couleurs gardent juste les nuances
    const uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 7, p.getZ(i) / 7);
    for (let i = 0; i < cols.length; i++) cols[i] = Math.min(1, 0.5 + cols[i] * 2.1);
    g.attributes.color.needsUpdate = true;
    gm.map = tex('sol', true); gm.flatShading = false; g.computeVertexNormals();
  }
  const m = new T.Mesh(g, gm);
  m.receiveShadow = true; scene.add(m);
})();

// ---------------------------------------------------------------- route
(function road() {
  let g = new T.PlaneGeometry(7.2, 300, 6, 150); g.rotateX(-Math.PI / 2); g.translate(0, 0.02, -100); g = g.toNonIndexed();
  const p = g.attributes.position, cols = new Float32Array(p.count * 3), c = new T.Color(), base = new T.Color(0x2a2c31), patch = new T.Color(0x1f2124), worn = new T.Color(0x3a3b3d);
  for (let i = 0; i < p.count; i += 3) {
    const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    c.copy(base);
    const n = fbm(x * 0.6, z * 0.15);
    if (n > 0.66) c.lerp(patch, 0.8);
    if (Math.abs(x) > 3.0) c.lerp(worn, 0.5);
    c.multiplyScalar(0.9 + hash(x * 5.1, z * 3.3) * 0.2);
    for (let k = 0; k < 3; k++) { cols[(i + k) * 3] = c.r; cols[(i + k) * 3 + 1] = c.g; cols[(i + k) * 3 + 2] = c.b; }
  }
  g.setAttribute('color', new T.BufferAttribute(cols, 3)); g.computeVertexNormals();
  const rm = new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.78 });
  const ROUTE = !!IMG.route;
  if (ROUTE) { // dessin de la route (asphalte, tirets jaunes, bas-cotes) : u le long de la route, v sur la largeur
    const uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getZ(i) / 12.8, (p.getX(i) + 3.6) / 7.2);
    for (let i = 0; i < cols.length; i++) cols[i] = Math.min(1, 0.55 + cols[i] * 1.5);
    g.attributes.color.needsUpdate = true;
    const rt = tex('route', true); rt.wrapT = T.ClampToEdgeWrapping; rm.map = rt;
  }
  const m = new T.Mesh(g, rm);
  m.receiveShadow = true; scene.add(m);
  // marquages uses
  const yel = new T.MeshStandardMaterial({ color: 0xa88f4c, roughness: 0.7 }), wht = new T.MeshStandardMaterial({ color: 0x8d8f8c, roughness: 0.7 });
  const dash = new T.PlaneGeometry(0.14, 2.6); dash.rotateX(-Math.PI / 2);
  for (let z = 50; z > -250; z -= 6.5) {
    if (ROUTE || hash(z, 1) < 0.12) continue; // marquages deja dans le dessin
    const d = new T.Mesh(dash, yel); d.position.set(0, 0.03, z); d.receiveShadow = true; d.scale.z = 0.6 + hash(z, 2) * 0.4; scene.add(d);
  }
  const edge = new T.PlaneGeometry(0.12, 6.5); edge.rotateX(-Math.PI / 2);
  for (const s of [-1, 1]) for (let z = 50; z > -250; z -= 6.5) {
    if (ROUTE || hash(z, s + 5) < 0.25) continue;
    const d = new T.Mesh(edge, wht); d.position.set(s * 3.3, 0.03, z); d.receiveShadow = true; scene.add(d);
  }
  // fissures
  const crack = new T.MeshBasicMaterial({ color: 0x111214 });
  for (let i = 0; i < 40; i++) {
    const cg = new T.PlaneGeometry(R(0.03, 0.06), R(0.8, 2.6)); cg.rotateX(-Math.PI / 2);
    const cm = new T.Mesh(cg, crack); cm.position.set(R(-3, 3), 0.028, R(-40, 14)); cm.rotation.y = R(-1, 1); if (!ROUTE) scene.add(cm);
  }
})();

// glissieres cote droit
(function rail() {
  const post = new T.BoxGeometry(0.12, 0.75, 0.12), n = 120;
  const im = new T.InstancedMesh(post, M(0x5d6266, { metalness: 0.4, roughness: 0.6 }), n);
  const o = new T.Object3D(); let k = 0;
  for (let z = 14; z > -240 && k < n; z -= 2.2) {
    o.position.set(4.9, groundH(4.9, z) + 0.3, z); o.rotation.set(hash(z, 7) * 0.1 - 0.05, 0, hash(z, 8) * 0.12 - 0.06); o.updateMatrix(); im.setMatrixAt(k++, o.matrix);
  }
  im.count = k; im.castShadow = true; im.receiveShadow = true; scene.add(im);
  const rail = box(0.06, 0.3, 254, M(0x7b8085, { metalness: 0.5, roughness: 0.5 }), 4.83, 0.55, -113, scene); rail.castShadow = true;
  col(4.6, 5.2, -300, 60);
})();

// poteaux telephoniques et fils
(function poles() {
  const wood = M(0x3b2f26), pts = [];
  for (let z = 30; z > -260; z -= 26) {
    const x = 7.6, y0 = groundH(x, z);
    const p = cyl(0.13, 0.17, 8.5, 6, wood, x, y0 + 4.25, z, scene);
    p.rotation.z = (hash(z, 3) - 0.5) * 0.06;
    box(1.8, 0.12, 0.12, wood, x, y0 + 7.8, z, scene);
    pts.push(new T.Vector3(x, y0 + 7.85, z));
  }
  const lm = new T.LineBasicMaterial({ color: 0x0c0e12 });
  for (const off of [-0.75, 0, 0.75]) for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i].clone(), b = pts[i + 1].clone(); a.x += off; b.x += off;
    const arr = []; for (let t = 0; t <= 12; t++) { const f = t / 12, v = a.clone().lerp(b, f); v.y -= Math.sin(f * Math.PI) * 1.1; arr.push(v); }
    scene.add(new T.Line(new T.BufferGeometry().setFromPoints(arr), lm));
  }
  col(7.3, 7.9, -300, 60);
})();

// ---------------------------------------------------------------- vegetation
const TREE_OK = (x, z) => {
  if (Math.abs(x) < 7.5) return false;
  if (x > ZONE.x0 - 1.5 && x < ZONE.x1 + 2 && z > ZONE.z0 - 1.5 && z < ZONE.z1 + 1.5) return false;
  return true;
};
(function trees() {
  const N = 520;
  const trunkG = new T.CylinderGeometry(0.12, 0.2, 1.6, 5); trunkG.translate(0, 0.8, 0);
  const cones = [[1.7, 2.4, 1.6], [1.35, 2.1, 2.8], [0.95, 1.9, 3.9], [0.55, 1.4, 4.9]].map(([r, h, y]) => { const g = new T.ConeGeometry(r, h, 7); g.translate(0, y, 0); return g; });
  const trunk = new T.InstancedMesh(trunkG, M(0x31261e), N);
  const leaf = cones.map(g => new T.InstancedMesh(g, new T.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 0.9 }), N));
  const o = new T.Object3D(), c = new T.Color(); let k = 0, tries = 0;
  const pal = [0x1d3328, 0x223a2b, 0x2a3f2c, 0x1b2d2a, 0x31402e];
  while (k < N && tries < 20000) {
    tries++;
    const x = R(-150, 150), z = R(-260, 70);
    if (!TREE_OK(x, z)) continue;
    const near = Math.abs(x) < 30 || Math.abs(z) < 40;
    if (!near && rnd() < 0.55) continue;
    if (fbm(x * 0.04 + 9, z * 0.04) < 0.32 && rnd() < 0.7) continue; // clairieres
    const s = R(0.8, 1.7) * (Math.abs(x) < 14 ? 0.9 : 1.15);
    o.position.set(x, groundH(x, z) - 0.1, z); o.rotation.set(R(-0.05, 0.05), R(0, 6.3), R(-0.05, 0.05)); o.scale.set(s, s * R(0.9, 1.3), s); o.updateMatrix();
    trunk.setMatrixAt(k, o.matrix);
    c.setHex(pal[Math.floor(rnd() * pal.length)]).multiplyScalar(R(0.85, 1.15));
    leaf.forEach(l => { l.setMatrixAt(k, o.matrix); l.setColorAt(k, c); });
    k++;
  }
  [trunk, ...leaf].forEach(m => { m.count = k; m.castShadow = true; m.receiveShadow = true; scene.add(m); });
  // arbres morts
  const dead = M(0x3a332d);
  for (const [x, z] of [[-26, -4], [9.5, -14], [10, 6], [-27, -24], [-8, 18]]) {
    const g = new T.Group(); g.position.set(x, groundH(x, z), z); g.rotation.y = hash(x, z) * 6;
    cyl(0.1, 0.22, 4.2, 5, dead, 0, 2.1, 0, g);
    for (let i = 0; i < 4; i++) { const b = cyl(0.03, 0.07, R(1, 1.8), 4, dead, 0, R(1.8, 3.6), 0, g); b.rotation.set(R(0.6, 1.1), i * 1.6 + R(0, 0.5), 0, 'YXZ'); b.translateY(0.5); }
    scene.add(g);
  }
})();
(function grass() {
  const N = 1400, g = new T.ConeGeometry(0.09, 0.45, 3); g.translate(0, 0.2, 0);
  const im = new T.InstancedMesh(g, new T.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 1 }), N);
  const o = new T.Object3D(), c = new T.Color(); let k = 0, tries = 0;
  while (k < N && tries < 30000) {
    tries++;
    const x = R(-40, 22), z = R(-50, 30);
    const onLot = x > -22.5 && x < -4.5 && z > -26 && z < -2;
    if (Math.abs(x) < 3.8) continue;
    if (onLot && rnd() < 0.85) continue;
    if (x > -21.2 && x < -12.8 && z > -22.2 && z < -14.8) continue;
    for (let j = 0; j < 3 && k < N; j++) {
      const xx = x + R(-0.25, 0.25), zz = z + R(-0.25, 0.25), s = R(0.6, 1.4) * (onLot ? 0.7 : 1);
      o.position.set(xx, groundH(xx, zz), zz); o.rotation.set(R(-0.4, 0.4), R(0, 6), R(-0.4, 0.4)); o.scale.set(s, s * R(0.8, 1.6), s); o.updateMatrix();
      im.setMatrixAt(k, o.matrix); c.setHex(rnd() < 0.55 ? 0x5a5634 : 0x3d4a2e).multiplyScalar(R(0.75, 1.15)); im.setColorAt(k, c); k++;
    }
  }
  im.count = k; im.receiveShadow = true; scene.add(im);
  const rg = new T.DodecahedronGeometry(0.4, 0), rocks = new T.InstancedMesh(rg, M(0x4f5150), 70); k = 0;
  while (k < 70) {
    const x = R(-60, 40), z = R(-90, 40); if (Math.abs(x) < 5 || (x > -23 && x < -4 && z > -27 && z < -1)) continue;
    const s = R(0.4, 1.5); o.position.set(x, groundH(x, z) + 0.05, z); o.rotation.set(R(0, 3), R(0, 3), R(0, 3)); o.scale.set(s, s * R(0.5, 0.9), s); o.updateMatrix(); rocks.setMatrixAt(k++, o.matrix);
  }
  rocks.castShadow = rocks.receiveShadow = true; scene.add(rocks);
})();

// ---------------------------------------------------------------- voiture
function makeCar(o) {
  const g = new T.Group();
  const paint = M(o.paint, { roughness: 0.5, metalness: 0 }), dark = M(0x16181b), chrome = M(0x8a8f94, { metalness: 0.7, roughness: 0.35 });
  const glass = new T.MeshStandardMaterial({ color: 0x18222d, roughness: 0.15, metalness: 0.6, flatShading: true });
  box(1.86, 0.5, 4.5, paint, 0, 0.62, 0, g);
  const hood = box(1.8, 0.14, 1.3, paint, 0, 0.92, 1.55, g); hood.rotation.x = 0.06;
  box(1.66, 0.58, 2.85, glass, 0, 1.15, -0.45, g);
  box(1.76, 0.09, 2.95, paint, 0, 1.48, -0.45, g);
  for (const s of [-1, 1]) {
    for (const z of [0.95, -0.2, -1.84]) box(0.07, 0.58, z > 0.5 ? 0.12 : 0.16, paint, s * 0.85, 1.16, z, g);
    box(0.06, 0.06, 4.2, chrome, s * 0.94, 0.66, 0, g); // jonc
  }
  box(1.9, 0.2, 0.24, chrome, 0, 0.42, 2.28, g); box(1.9, 0.2, 0.24, chrome, 0, 0.42, -2.28, g);
  box(1.3, 0.22, 0.05, dark, 0, 0.7, 2.26, g); // calandre
  const headMat = E(0xfff4d8, 0xfff0cc, 2.2), tailMat = E(0x7a0d0a, 0xff2a18, o.lights ? 1.4 : 0.05);
  if (!o.lights) { headMat.emissiveIntensity = 0; headMat.color.setHex(0x55585a); }
  for (const s of [-1, 1]) {
    box(0.34, 0.17, 0.06, headMat, s * 0.62, 0.72, 2.27, g, false);
    box(0.3, 0.15, 0.06, tailMat, s * 0.7, 0.74, -2.27, g, false);
  }
  const wg = new T.CylinderGeometry(0.36, 0.36, 0.26, 10); wg.rotateZ(Math.PI / 2);
  const hg = new T.CylinderGeometry(0.2, 0.2, 0.28, 8); hg.rotateZ(Math.PI / 2);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { mesh(wg, M(0x141414), sx * 0.86, 0.36, sz * 1.45, g); mesh(hg, chrome, sx * 0.87, 0.36, sz * 1.45, g); }
  // galerie de toit + bagages
  for (const s of [-1, 1]) box(0.05, 0.05, 2.6, dark, s * 0.75, 1.58, -0.45, g);
  if (o.bagages) {
    box(0.9, 0.38, 0.7, M(0x4a5a46), -0.25, 1.75, -0.2, g).rotation.y = 0.1;
    box(0.55, 0.3, 0.5, M(0x6b4f35), 0.45, 1.7, -1.0, g).rotation.y = -0.2;
    box(0.3, 0.42, 0.16, M(0x7d2620, { roughness: 0.5 }), 0.5, 1.77, 0.25, g);
    const rope = M(0x9b8a62); box(1.6, 0.03, 0.04, rope, 0, 1.96, -0.2, g); box(1.6, 0.03, 0.04, rope, 0, 1.88, -0.95, g);
  }
  return g;
}
const car = makeCar({ paint: 0x6a2c27, lights: true, bagages: true });
car.position.set(1.9, 0, 7.5); car.rotation.y = Math.PI + 0.06; scene.add(car);
colAround(car, 0.98, 2.22, 0.05); // volume de la voiture en bloc : 1,95 x 4,4 m
const CAR_COL = COL[COL.length - 1];
// phares : vraies lumieres + cones
const HEAD = [];
for (const s of [-1, 1]) {
  const sp = new T.SpotLight(0xffeccb, 70, 34, 0.42, 0.85, 1.4);
  sp.position.set(s * 0.62, 0.72, 2.35); sp.target.position.set(s * 1.2, -0.6, 22); // reperes de la voiture
  if (s === 1) { sp.castShadow = true; sp.shadow.mapSize.set(512, 512); sp.shadow.bias = -0.0015; sp.shadow.camera.near = 0.5; sp.shadow.camera.far = 34; }
  car.add(sp, sp.target); HEAD.push(sp);
}
const CAR_FILL = new T.PointLight(0xaabbdd, 6, 7, 1.6); CAR_FILL.position.set(car.position.x + 2.2, 2.6, car.position.z - 2.5); scene.add(CAR_FILL); // appoint discret pour lire la carrosserie
function beamMat(color, strength) {
  return new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    uniforms: { uColor: { value: new T.Color(color) }, uStr: { value: strength } },
    vertexShader: 'varying float vT; varying vec3 vN; varying vec3 vV; void main(){ vT = uv.y; vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }',
    fragmentShader: 'uniform vec3 uColor; uniform float uStr; varying float vT; varying vec3 vN; varying vec3 vV; void main(){ float e = pow(abs(dot(normalize(vN), normalize(vV))), 1.6); float a = pow(vT, 2.2) * e * uStr; gl_FragColor = vec4(uColor * a, a); }'
  });
}
function beam(len, rad, color, str) {
  const g = new T.ConeGeometry(rad, len, 20, 1, true); g.translate(0, -len / 2, 0); g.rotateX(-Math.PI / 2); // pointe a l'origine, s'ouvre vers +Z
  const m = new T.Mesh(g, beamMat(color, str)); m.renderOrder = 3; return m;
}
for (const s of [-1, 1]) {
  const b = beam(15, 3.4, 0xffe3b0, 0.16); b.position.set(s * 0.62, 0.72, 2.32); b.rotation.x = 0.06; car.add(b);
  const fl = new T.Sprite(new T.SpriteMaterial({ map: TEX_GLOW, color: 0xfff0d0, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false }));
  fl.scale.set(0.9, 0.6, 1); fl.position.set(s * 0.62, 0.72, 2.4); car.add(fl);
  const tl = new T.Sprite(new T.SpriteMaterial({ map: TEX_GLOW, color: 0xff3020, transparent: true, opacity: 0.6, blending: T.AdditiveBlending, depthWrite: false }));
  tl.scale.set(0.6, 0.4, 1); tl.position.set(s * 0.7, 0.74, -2.36); car.add(tl);
}
const CAR_POOLS = [pool(0xffe2b0, 5, 16, 0.18, 1.6, -3.5, 0.06), pool(0xff3020, 2.6, 1.6, 0.12, 1.9, 10.3, 0)];

const ST_N0 = scene.children.length, ST_C0 = COL.length; // tout ce qui suit jusqu'a la ville = le LIEU 'station'
// epave sur le parking
const wreck = makeCar({ paint: 0x51584f, lights: false });
wreck.position.set(-19.2, -0.06, -6.5); wreck.rotation.set(0.0, 0.75, 0.04); scene.add(wreck);
wreck.traverse(m => { if (m.isMesh && m.material.color && m.material.color.getHex() === 0x51584f) m.material = M(0x4b4f46, { roughness: 0.9 }); });
colAround(wreck, 0.98, 2.22, 0);
// voitures dessinees en bloc : volume taille dans le profil (longueur) et la face (largeur), dessins colles
// sur les flancs, l'avant et l'arriere ; les roues sont decoupees dans le dessin, chassis sombre dessous
const CARS = []; // (plus de panneaux tournants pour les voitures)
function drawCar(obj, base, H) {
  if (!HAS('d_voitures_' + base) || !HAS('d_voitures_' + (base + 1)) || !HAS('d_voitures_' + (base + 2))) return;
  obj.traverse(c => { if (c.isMesh && !(c.material && c.material.isShaderMaterial)) c.visible = false; });
  bloc({ front: 'd_voitures_' + (base + 1), side: 'd_voitures_' + base, rear: 'd_voitures_' + (base + 2), H, W: 1.95, D: 4.4, cut: true, rows: 44 }, obj, 0, 0, 0, 0);
  box(1.6, 0.42, 3.5, M(0x0d0e10, { roughness: 1 }), 0, 0.42, 0, obj).castShadow = false; // dessous sombre vu entre les roues
  const sh = new T.Group(); obj.add(sh); blob(2.5, 5.0, 0.6, sh);
}
function updCars() {}
drawCar(car, 0, 2.2); drawCar(wreck, 3, 2.2 * 0.78);
car.updateMatrixWorld(true); CAR_POOLS.forEach(p => car.attach(p)); car.attach(CAR_FILL);
const ST_N1 = ST_N0 - 3; // les 2 flaques et l'appoint ont quitte la scene

// ---------------------------------------------------------------- station-service
const STATION = new T.Group(); scene.add(STATION);
(function lot() {
  let g = new T.PlaneGeometry(19, 25, 19, 25); g.rotateX(-Math.PI / 2); g = g.toNonIndexed();
  const p = g.attributes.position, cols = new Float32Array(p.count * 3), c = new T.Color(), a = new T.Color(0x4a4c4e), b = new T.Color(0x434547), stain = new T.Color(0x26282a);
  for (let i = 0; i < p.count; i += 3) {
    const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    c.copy(hash(Math.floor(x), Math.floor(z)) > 0.5 ? a : b);
    if (fbm(x * 0.3 + 5, z * 0.3) > 0.68) c.lerp(stain, 0.7);
    c.multiplyScalar(0.92 + hash(x * 7.1, z * 3.3) * 0.12);
    for (let k = 0; k < 3; k++) { cols[(i + k) * 3] = c.r; cols[(i + k) * 3 + 1] = c.g; cols[(i + k) * 3 + 2] = c.b; }
  }
  g.setAttribute('color', new T.BufferAttribute(cols, 3)); g.computeVertexNormals();
  const lm = new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 });
  if (IMG.beton) { // dalle de beton dessinee, nuances gardees
    const uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - 13.4) / 5, (p.getZ(i) - 14) / 5);
    for (let i = 0; i < cols.length; i++) cols[i] = Math.min(1, 0.45 + cols[i] * 1.5);
    lm.map = tex('beton', true); lm.flatShading = false;
  }
  const m = new T.Mesh(g, lm);
  m.position.set(-13.4, 0.03, -14); m.receiveShadow = true; STATION.add(m);
  if (HAS('taches_4')) { // huile et papiers sur la dalle
    const sp = [[-9.5, -4.8, 6], [-7.6, -10.8, 7], [-10.4, -11.5, 6], [-6.5, -16, 7], [-15, -6, 6], [-8.8, -20.5, 7]];
    sp.forEach(([x, z, k], i) => flatDecal('taches_' + k, x, z, 1.8 + hash(x, z) * 1.2, hash(z, x) * 6.3, STATION, 0.9));
    [[-11, -6.5], [-6.0, -12.2], [-13.5, -10], [-7.2, -21], [-10.8, -18.6]].forEach(([x, z], i) => flatDecal('taches_' + (4 + i % 2), x, z, 0.6, hash(x * 3, z) * 6.3, STATION));
  }
  // bordure trottoir
  box(0.25, 0.14, 25, M(0x6c6e6b), -3.95, 0.07, -14, STATION);
})();

// auvent et pompes
const CANOPY_LIGHTS = [], AUVENT = []; // AUVENT : le plafond des pompes, qu'on efface quand il bouche la vue
(function canopy() {
  const cx = -9, cz = -8;
  const white = M(0xb9bcb8, { roughness: 0.7 }), red = M(0x8a2a24, { roughness: 0.6 }), steel = M(0x707478, { metalness: 0.4, roughness: 0.6 });
  for (const [x, z] of [[-3.6, -2.4], [-3.6, 2.4], [3.6, -2.4], [3.6, 2.4]]) {
    cyl(0.17, 0.17, 4.1, 8, steel, cx + x, 2.05, cz + z, STATION);
    col(cx + x - 0.2, cx + x + 0.2, cz + z - 0.2, cz + z + 0.2);
  }
  AUVENT.push(box(8.6, 0.35, 6.2, M(0x5c5f61), cx, 4.25, cz, STATION),
    box(8.8, 0.55, 6.4, white, cx, 4.55, cz, STATION),
    box(8.85, 0.16, 6.45, red, cx, 4.48, cz, STATION));
  // panneaux lumineux sous l'auvent
  const panG = new T.PlaneGeometry(1.8, 0.5); panG.rotateX(Math.PI / 2);
  const states = [1, 0.15, 1, 0];
  [[-2, -1.3], [2, -1.3], [-2, 1.3], [2, 1.3]].forEach(([x, z], i) => {
    const mat = new T.MeshBasicMaterial({ color: new T.Color(0xdff0ff).multiplyScalar(states[i] ? 1.6 : 0.15) });
    const p = new T.Mesh(panG, mat); p.position.set(cx + x, 4.06, cz + z); STATION.add(p); AUVENT.push(p);
    CANOPY_LIGHTS.push({ mat, base: states[i], flick: i === 1 });
  });
  // ilot et pompes
  box(1.3, 0.2, 4.6, M(0x7a7b77), cx, 0.1, cz, STATION);
  col(cx - 0.7, cx + 0.7, cz - 2.35, cz + 2.35);
  const body = M(0x8d2e28, { roughness: 0.55 }), top = M(0xc9c6bb, { roughness: 0.6 }), scr = E(0x0b1a1c, 0x40d6c8, 0.5), dead = M(0x101214, { roughness: 0.3 });
  const nP = STATION.children.length;
  [-1.25, 1.25].forEach((z, i) => {
    box(0.62, 1.45, 0.5, body, cx, 0.92, cz + z, STATION);
    box(0.68, 0.3, 0.55, top, cx, 1.78, cz + z, STATION);
    box(0.04, 0.24, 0.32, i ? dead : scr, cx + 0.33, 1.42, cz + z, STATION, false);
    box(0.04, 0.24, 0.32, i ? dead : scr, cx - 0.33, 1.42, cz + z, STATION, false);
    // tuyau
    const curve = new T.CatmullRomCurve3([new T.Vector3(cx + 0.33, 1.2, cz + z + 0.12), new T.Vector3(cx + 0.7, 0.5, cz + z + 0.3), new T.Vector3(cx + 0.6, 0.25, cz + z + 0.6 * (i ? -1 : 1)), new T.Vector3(cx + 0.36, 0.9, cz + z + 0.22)]);
    mesh(new T.TubeGeometry(curve, 16, 0.035, 5), M(0x121314), 0, 0, 0, STATION);
  });
  if (PROPS && HAS('objets_0')) { // pompes en bloc : corps taille dans le dessin, face vers la route (+x) et dos vers la boutique, tuyau en decoupe
    newKids(STATION, nP).forEach(hideMeshes);
    [-1.25, 1.25].forEach((z, i) => { bloc({ front: 'objets_0', H: 1.72, D: 0.52, fu: [0, 0.74], rows: 30, ailes: [{ u0: 0.74, u1: 1, z: 0.08 }] }, STATION, cx, 0.2, cz + z, i ? Math.PI / 2 : -Math.PI / 2); });
  }
  // lumiere froide sous l'auvent
  const L = new T.PointLight(0xcfe4ff, 26, 15, 1.5); L.position.set(cx, 3.7, cz); scene.add(L); CANOPY_LIGHTS.light = L;
  pool(0xbcd8ff, 11, 9, 0.11, cx, cz);
})();

// panneau prix au bord de la route
const SIGN = {};
(function sign() {
  const x = -5.2, z = -0.5, wood = M(0x5e6164, { metalness: 0.4, roughness: 0.6 });
  cyl(0.16, 0.18, 6.4, 8, wood, x, 3.2, z, STATION); col(x - 0.2, x + 0.2, z - 0.2, z + 0.2);
  box(0.36, 2.6, 1.9, M(0x2b2e31), x, 6.6, z, STATION);
  const lit = E(0x7a2a1d, 0xff6a2c, 0.9), off = M(0x2a1a16);
  box(0.4, 0.9, 1.7, lit, x, 7.35, z, STATION, false); // logo goutte (bande allumee)
  const rows = [];
  for (let i = 0; i < 3; i++) {
    const m = E(0x5e4a1a, 0xffb347, 0.7);
    box(0.4, 0.32, 1.5, i === 1 ? off : m, x, 6.55 - i * 0.48, z, STATION, false); rows.push(m);
  }
  SIGN.logo = lit; SIGN.rows = rows;
  const sp = new T.Sprite(new T.SpriteMaterial({ map: TEX_GLOW, color: 0xff7a35, transparent: true, opacity: 0.35, blending: T.AdditiveBlending, depthWrite: false }));
  sp.scale.set(5, 4, 1); sp.position.set(x + 0.3, 7.0, z); STATION.add(sp); SIGN.glow = sp;
})();

// etagere (fouillable ou non), utilisable par tous les lieux
function etagere(x, z, rot, len, fouillable, parent) {
  const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = rot; (parent || scene).add(g);
  const metal = M(0x5b6a6e, { metalness: 0.4, roughness: 0.6 });
  box(len, 1.8, 0.08, metal, 0, 0.95, 0, g);
  for (let i = 0; i < 4; i++) box(len, 0.05, 0.62, metal, 0, 0.15 + i * 0.5, 0, g);
  for (const s of [-1, 1]) box(0.05, 1.9, 0.64, metal, s * len / 2, 0.95, 0, g);
  const goods = [], pal = [0xb8452f, 0xd4a64a, 0x3f7a8a, 0xe0ddd0, 0x5d8a4a, 0x8a4f7a, 0xc7672f];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 9; j++) {
    if (rnd() < 0.45) continue;
    const w = R(0.12, 0.22), h = R(0.14, 0.3), side = rnd() < 0.5 ? -1 : 1;
    const it = box(w, h, R(0.12, 0.2), M(pal[Math.floor(rnd() * pal.length)], { roughness: 0.6 }), -len / 2 + 0.2 + j * (len - 0.4) / 8, 0.18 + i * 0.5 + h / 2, side * 0.18, g);
    it.rotation.y = R(-0.4, 0.4); if (rnd() < 0.12) { it.rotation.z = Math.PI / 2; it.position.y -= h / 2 - w / 2; }
    goods.push(it);
  }
  g.updateMatrixWorld(true);
  colAround(g, len / 2 + 0.05, 0.35);
  const spr = [];
  if (HAS('d_etageres_0')) { // etagere dessinee : panneaux cote a cote le long du meuble
    hideMeshes(g); const n = Math.max(1, Math.round(len / 1.15));
    for (let k = 0; k < n; k++) { // un bloc par travee : dessin sur les deux faces, montants tires des bords
      const lx = (k - (n - 1) / 2) * len / n, wp = new T.Vector3(lx, 0, 0).applyAxisAngle(new T.Vector3(0, 1, 0), rot);
      const b = bloc({ front: fouillable ? 'd_etageres_0' : 'd_etageres_1', H: 1.98, W: len / n, D: 0.62, rows: 24 }, parent || scene, x + wp.x, 0, z + wp.z, rot);
      spr.push(b); blob(len / n + 0.2, 0.9, 0.55, b);
    }
  }
  if (fouillable) SHELVES.push({ g, goods, spr, done: false, pos: new T.Vector3(x, 0, z), rot });
  return g;
}

// boutique
const SHOP = { x0: -21, x1: -13, z0: -22.4, z1: -14.6, roof: null };
const SHELVES = [];
let SHOP_LIGHT;
(function shop() {
  const { x0, x1, z0, z1 } = SHOP, H = 3.2, th = 0.25;
  const wall = M(0x7a7872), band = M(0x45504e), trim = M(0x2f3638), floor = M(0x6f6a60);
  const xm = (x0 + x1) / 2, zm = (z0 + z1) / 2, W = x1 - x0, D = z1 - z0;
  // sol interieur carrele
  let fg = new T.PlaneGeometry(W, D, 16, 14); fg.rotateX(-Math.PI / 2); fg = fg.toNonIndexed();
  const fp = fg.attributes.position, fc = new Float32Array(fp.count * 3), c = new T.Color();
  for (let i = 0; i < fp.count; i += 3) {
    const x = (fp.getX(i) + fp.getX(i + 1) + fp.getX(i + 2)) / 3, z = (fp.getZ(i) + fp.getZ(i + 1) + fp.getZ(i + 2)) / 3;
    c.setHex(((Math.floor(x * 2) + Math.floor(z * 2)) & 1) ? 0x77736a : 0x5d5a54).multiplyScalar(0.85 + hash(x, z) * 0.25);
    for (let k = 0; k < 3; k++) { fc[(i + k) * 3] = c.r; fc[(i + k) * 3 + 1] = c.g; fc[(i + k) * 3 + 2] = c.b; }
  }
  fg.setAttribute('color', new T.BufferAttribute(fc, 3));
  mesh(fg, new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.5 }), xm, 0.05, zm, STATION).castShadow = false;
  // murs arriere et cotes
  box(th, H, D, wall, x0, H / 2, zm, STATION); col(x0 - th, x0 + th, z0, z1);
  box(W, H, th, wall, xm, H / 2, z0, STATION); col(x0, x1, z0 - th, z0 + th);
  box(W, H, th, wall, xm, H / 2, z1, STATION); col(x0, x1, z1 - th, z1 + th);
  box(W + 0.1, 0.7, D + 0.1, band, xm, 0.35, zm, STATION).visible = false;
  for (const z of [z0, z1]) box(W + 0.05, 0.6, th + 0.04, band, xm, 0.3, z, STATION);
  box(th + 0.04, 0.6, D, band, x0, 0.3, zm, STATION);
  // facade (vers la route, x = x1) : porte au milieu, deux vitrines
  const dz0 = -19.3, dz1 = -17.7, fx = x1;
  box(th, 0.85, dz0 - z0, band, fx, 0.42, (z0 + dz0) / 2, STATION);
  box(th, 0.85, z1 - dz1, band, fx, 0.42, (dz1 + z1) / 2, STATION);
  box(th, 0.8, D, wall, fx, H - 0.4, zm, STATION);
  for (const z of [z0 + 0.1, dz0, dz1, z1 - 0.1, (z0 + dz0) / 2, (dz1 + z1) / 2]) box(0.18, H, 0.16, trim, fx, H / 2, z, STATION);
  col(fx - th, fx + th, z0, dz0); col(fx - th, fx + th, dz1, z1);
  // vitres : une cassee, une condamnee, une restante
  const glass = new T.MeshStandardMaterial({ color: 0x9fb9c4, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.16, flatShading: true, depthWrite: false });
  const g1 = new T.Mesh(new T.PlaneGeometry((z0 + dz0) / 2 - z0 - 0.1, 1.5), glass); g1.rotation.y = Math.PI / 2; g1.position.set(fx + 0.02, 1.62, (z0 + (z0 + dz0) / 2) / 2); STATION.add(g1);
  // eclats
  const shard = new T.ShapeGeometry(new T.Shape([new T.Vector2(0, 0), new T.Vector2(0.7, 0), new T.Vector2(0.2, 0.9)]));
  for (let i = 0; i < 3; i++) { const s = new T.Mesh(shard, glass); s.rotation.y = Math.PI / 2; s.position.set(fx + 0.02, 0.86 + (i === 2 ? 1.1 : 0), (z0 + dz0) / 2 + 0.1 + i * 0.35); s.rotation.z = i * 1.2; STATION.add(s); }
  const plank = M(0x6b5640);
  for (let i = 0; i < 3; i++) { const p = box(0.06, 0.22, 1.7, plank, fx + 0.16, 1.15 + i * 0.5, (dz1 + z1) / 2, STATION); p.rotation.x = (i - 1) * 0.12; }
  // enseigne
  box(0.12, 0.55, 4.6, M(0x26302f), fx + 0.18, H + 0.15, zm, STATION);
  box(0.06, 0.32, 3.8, E(0x2d1c10, 0xffa24a, 0.35), fx + 0.25, H + 0.15, zm, STATION, false);
  // auvent de porte casse
  const aw = box(0.9, 0.06, 2.4, M(0x6e2a24), fx + 0.45, 2.55, (dz0 + dz1) / 2, STATION); aw.rotation.z = -0.28;
  // toit
  const roof = new T.Group(); STATION.add(roof); SHOP.roof = roof;
  box(W + 0.5, 0.3, D + 0.5, M(0x3a3e40), xm, H + 0.15, zm, roof);
  box(1.4, 0.7, 1.2, M(0x777b7c, { metalness: 0.3 }), xm - 1.5, H + 0.65, zm + 1, roof);
  // lumiere chaude interieure (lampe de secours)
  const L = new T.PointLight(0xffb066, 19, 13, 1.4); L.position.set(xm + 0.5, 2.7, zm); scene.add(L); SHOP_LIGHT = L;
  const bulb = box(0.18, 0.12, 0.18, E(0xffd29a, 0xffb060, 3), xm + 0.5, 2.95, zm, STATION, false);
  const wire = box(0.02, 0.25, 0.02, M(0x111111), xm + 0.5, 3.06, zm, STATION, false);
  pool(0xffa24a, 4.5, 3.4, 0.16, fx + 2.0, (dz0 + dz1) / 2, Math.PI / 2);
  pool(0xff9a40, 7, 6, 0.08, xm, zm);
  // etageres
  const shelf = (x, z, rot, len, fouillable) => etagere(x, z, rot, len, fouillable, STATION);
  shelf(-17.6, -20.3, 0, 3.2, true);
  shelf(-20.45, -17.6, Math.PI / 2, 3.6, true);
  shelf(-17.4, -16.9, Math.PI, 2.4, false);
  // comptoir et frigo
  const nCF = STATION.children.length;
  box(1.8, 1.0, 0.7, M(0x5b4a3c), -14.6, 0.5, -15.4, STATION); col(-15.5, -13.7, -15.8, -15.0);
  box(1.8, 0.06, 0.75, M(0x8a8478), -14.6, 1.03, -15.4, STATION);
  const fr = box(2.4, 2.0, 0.6, M(0x7f8a8e, { metalness: 0.3 }), -18.2, 1.0, -22.0, STATION); col(-19.4, -17.0, -22.4, -21.6);
  box(2.2, 1.6, 0.04, E(0x1d2c33, 0x5aa8c4, 0.45), -18.2, 1.05, -21.68, STATION, false);
  if (HAS('d_etageres_2')) { // comptoir-caisse et frigos dessines
    STATION.children.slice(nCF).forEach(m => m.visible = false);
    // comptoir en bloc (la caisse enregistreuse garde moins de profondeur), frigos en blocs contre le mur du fond
    const cpt = bloc({ front: 'd_etageres_2', H: 1.43, W: 1.8, D: 0.72, rows: 28, dz: v => v > 0.62 ? 0.5 : 1 }, STATION, -14.6, 0, -15.4, Math.PI); blob(2.0, 1.0, 0.55, cpt);
    for (const fx of [-18.8, -17.6]) { const f = bloc({ front: 'd_etageres_3', H: 2.0, W: 1.19, D: 0.6, rows: 24 }, STATION, fx, 0, -21.9, 0); blob(1.3, 0.8, 0.55, f); }
  }
  // debris dans la boutique
  for (let i = 0; i < 18; i++) { const b = box(R(0.1, 0.3), R(0.05, 0.15), R(0.1, 0.25), M([0xb8452f, 0xd4a64a, 0xe0ddd0, 0x3f7a8a][i % 4]), R(-20.3, -14), 0.1, R(-21.8, -15.5), STATION); b.rotation.set(R(0, 1), R(0, 6), R(0, 1)); if (HAS('butin_0')) { b.visible = false; if (i % 3 === 0) flatDecal('butin_' + (i % 5), b.position.x, b.position.z, 0.45, R(0, 6), STATION); } }
  for (let i = 0; i < 6; i++) { const p = new T.Mesh(new T.PlaneGeometry(0.3, 0.4), M(0xd8d3c4)); p.rotation.set(-Math.PI / 2, 0, R(0, 6)); p.position.set(R(-20, -10), 0.06, R(-22, -12)); p.receiveShadow = true; STATION.add(p); }
})();

// bric-a-brac exterieur
(function junk() {
  const nJ = STATION.children.length;
  const rust = M(0x6a3a22), blue = M(0x2f4a5e), tire = M(0x141414);
  const bar = (x, z, m, tilt) => { const b = cyl(0.3, 0.3, 0.9, 10, m, x, 0.45, z, STATION); if (tilt) { b.rotation.z = Math.PI / 2; b.position.y = 0.3; } col(x - 0.32, x + 0.32, z - 0.32, z + 0.32); };
  bar(-12.2, -13.2, rust); bar(-11.6, -13.6, blue); bar(-12.0, -12.4, rust, true); COL[COL.length - 1].x0 -= 0.15; COL[COL.length - 1].x1 += 0.15; // baril couche : 0,9 m de long
  const tg = new T.TorusGeometry(0.32, 0.13, 6, 12); tg.rotateX(Math.PI / 2);
  for (let i = 0; i < 3; i++) mesh(tg, tire, -21.6, 0.13 + i * 0.26, -12.5, STATION).rotation.y = i;
  mesh(tg, tire, -6.2, 0.13, -14, STATION); col(-22, -21.2, -12.9, -12.1);
  for (const [x, z] of [[-12.4, -21.8], [-12.6, -22.6], [-12.1, -14.0]]) { const c = box(0.7, 0.6, 0.7, M(0x6b5640), x, 0.3, z, STATION); c.rotation.y = hash(x, z) * 2; colAround(c, 0.35, 0.35, 0.04); }
  for (let i = 0; i < 5; i++) { const b = mesh(new T.IcosahedronGeometry(0.35, 0), M(0x16181a, { roughness: 0.35 }), -21.6 + R(-0.3, 0.3), 0.25, -15.8 - i * 0.55, STATION); b.scale.y = 0.75; }
  col(-22, -21.2, -18.6, -15.4);
  // caddie renverse simplifie
  const cart = new T.Group(); cart.position.set(-6.8, 0, -17.5); cart.rotation.set(0, 0.9, 1.35); cart.position.y = 0.45;
  const wire = M(0x8c9094, { metalness: 0.6, roughness: 0.4 });
  for (let i = 0; i < 6; i++) box(0.02, 0.6, 0.02, wire, -0.4 + i * 0.16, 0.3, 0, cart);
  box(0.9, 0.02, 0.5, wire, 0, 0.6, 0, cart); box(0.9, 0.02, 0.5, wire, 0, 0.02, 0, cart);
  STATION.add(cart);
  if (PROPS) {
    newKids(STATION, nJ).forEach(hideMeshes);
    // barils et caisses en volumes fixes (dessins enroules / colles sur les faces)
    if (HAS('objets_1')) { baril('objets_1', STATION, -12.2, -13.2, 0.3, 0.9); baril('objets_2', STATION, -11.6, -13.6, 0.3, 0.9); barilCouche('objets_3', STATION, -12.0, 0.3, -12.4, 0.3, 0.9, 0, 0x5a3420); }
    else { prop(1, -12.2, -13.2, 0.95); prop(2, -11.6, -13.6, 0.95, null, -1); prop(3, -12.0, -12.4, 0.62, null, 1, 1.0); }
    prop(6, -21.6, -12.5, 0.85); prop(5, -6.2, -14, 0.5, null, -1);
    for (const [x, z] of [[-12.4, -21.8], [-12.6, -22.6], [-12.1, -14.0]]) { const c = bloc({ front: 'objets_4', H: 0.7, W: 0.7, D: 0.7, cube: true, rows: 6 }, STATION, x, 0, z, hash(x, z) * 2); blob(1.0, 1.0, 0.5, c); }
    prop(7, -21.6, -16.9, 0.62, null, 1, 1.3); prop(7, -21.5, -17.9, 0.55, null, -1, 1.2);
    prop(8, -6.8, -17.5, 0.85, null, 1, 1.0);
  }
})();

const STATION_G = new T.Group();
scene.children.slice(ST_N1).forEach(o => STATION_G.add(o)); scene.add(STATION_G);
const STATION_COLS = COL.slice(ST_C0);

// ---------------------------------------------------------------- ville au loin (fin de la route)
(function city() {
  const g = new T.Group(); g.position.set(0, 0, -330); scene.add(g);
  const sil = new T.MeshBasicMaterial({ color: 0x0b0f1a, fog: false });
  const win = new T.MeshBasicMaterial({ color: 0xffb070, fog: false });
  for (let i = 0; i < 46; i++) {
    const w = R(6, 16), h = R(14, 70) * (1 - Math.abs(i - 23) / 34), x = (i - 23) * 9 + R(-3, 3);
    box(w, h, 8, sil, x, h / 2 + 6, R(-10, 10), g, false);
    if (rnd() < 0.5) for (let k = 0; k < 4; k++) box(0.9, 0.6, 0.2, win, x + R(-w / 3, w / 3), R(10, h + 4), 4.2, g, false);
  }
  const glow = new T.Mesh(new T.PlaneGeometry(500, 120), new T.MeshBasicMaterial({ map: TEX_SOFT, color: 0x5a3018, transparent: true, opacity: 0.5, blending: T.AdditiveBlending, depthWrite: false, fog: false }));
  glow.position.set(0, 20, 15); g.add(glow);
})();

// ---------------------------------------------------------------- brume et poussiere
const MIST = [];
(function mist() {
  const mat = new T.MeshBasicMaterial({ map: TEX_SOFT, color: 0x7d8ca8, transparent: true, opacity: 0.075, depthWrite: false });
  for (let i = 0; i < 18; i++) {
    const s = R(9, 18), m = new T.Mesh(new T.PlaneGeometry(s, s), mat);
    m.rotation.x = -Math.PI / 2; m.position.set(R(-30, 14), R(0.35, 1.4), R(-40, 20)); m.renderOrder = 1; scene.add(m);
    MIST.push({ m, vx: R(-0.15, 0.15), vz: R(0.05, 0.25), r: R(-0.05, 0.05) });
  }
})();
const DUST = (function dust() {
  const n = 140, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { pos[i * 3] = R(-1.5, 4.5); pos[i * 3 + 1] = R(0.1, 2.6); pos[i * 3 + 2] = R(-14, 6); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3));
  const p = new T.Points(g, new T.PointsMaterial({ color: 0xffe6b8, map: TEX_GLOW, size: 0.025, transparent: true, opacity: 0.35, blending: T.AdditiveBlending, depthWrite: false }));
  scene.add(p); return p;
})();

// ---------------------------------------------------------------- personnages
function limb(len, r1, r2, mat) { const g = new T.CylinderGeometry(r1, r2, len, 6); g.translate(0, -len / 2, 0); const m = new T.Mesh(g, mat); m.castShadow = true; return m; }
function taperBox(w, h, d, topScale, mat) {
  const g = new T.BoxGeometry(w, h, d); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) * topScale); } else p.setX(i, p.getX(i) / Math.sqrt(topScale));
  g.computeVertexNormals(); const m = new T.Mesh(g, mat); m.castShadow = true; return m;
}
function makeHuman(o) {
  const root = new T.Group(); root.rotation.order = 'YXZ';
  const body = new T.Group(); root.add(body); // sert au basculement
  const hips = new T.Group(); hips.position.y = 0.92; body.add(hips);
  const pel = box(0.32, 0.2, 0.2, M(o.pants), 0, 0, 0, hips);
  const spine = new T.Group(); spine.position.y = 0.06; hips.add(spine);
  const torso = taperBox(0.4, 0.56, 0.24, 1.12, M(o.top)); torso.position.y = 0.3; spine.add(torso);
  const neck = new T.Group(); neck.position.y = 0.6; spine.add(neck);
  cyl(0.05, 0.06, 0.1, 6, M(o.skin), 0, 0.03, 0, neck);
  const head = mesh(new T.IcosahedronGeometry(0.135, 1), M(o.skin), 0, 0.17, 0.01, neck); head.scale.set(0.92, 1.08, 1);
  const rig = { root, body, hips, spine, neck, head, arms: [], legs: [], o };
  for (const s of [-1, 1]) {
    const sh = new T.Group(); sh.position.set(s * 0.25, 0.52, 0); spine.add(sh);
    sh.add(limb(0.29, 0.068, 0.056, M(o.sleeve || o.top)));
    const el = new T.Group(); el.position.y = -0.29; sh.add(el);
    el.add(limb(0.26, 0.055, 0.045, M(o.fore || o.sleeve || o.top)));
    const hand = box(0.075, 0.1, 0.06, M(o.skin), 0, -0.3, 0.01, el);
    rig.arms.push({ sh, el, hand, s });
    const hp = new T.Group(); hp.position.set(s * 0.1, -0.05, 0); hips.add(hp);
    hp.add(limb(0.43, 0.088, 0.07, M(o.pants)));
    const kn = new T.Group(); kn.position.y = -0.43; hp.add(kn);
    kn.add(limb(0.41, 0.07, 0.055, M(o.pants)));
    box(0.12, 0.08, 0.25, M(o.shoes), 0, -0.43, 0.05, kn);
    rig.legs.push({ hp, kn, s });
  }
  return rig;
}

// survivant
const P = makeHuman({ skin: 0xc79a7c, top: 0x3d4a3a, sleeve: 0x3d4a3a, fore: 0x3d4a3a, pants: 0x2a3140, shoes: 0x3a2a1f });
(function dressPlayer() {
  const { spine, head, neck, arms } = P;
  // capuche et col
  const hood = mesh(new T.SphereGeometry(0.17, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.62), M(0x34402f), 0, 0.2, -0.025, neck);
  hood.rotation.x = -0.25;
  box(0.44, 0.1, 0.28, M(0x2e3829), 0, 0.56, 0, spine);
  // sac a dos
  const bag = box(0.34, 0.42, 0.2, M(0x6b5a3e), 0, 0.3, -0.22, spine); P.bag = bag;
  box(0.36, 0.14, 0.22, M(0x2a3a4a), 0, 0.58, -0.22, spine); // couverture roulee
  box(0.26, 0.14, 0.06, M(0x5a4a33), 0, 0.17, -0.33, spine);
  for (const s of [-1, 1]) box(0.04, 0.5, 0.03, M(0x2a241c), s * 0.12, 0.33, 0.125, spine);
  // lampe torche sur la sangle
  const lamp = box(0.06, 0.06, 0.1, M(0x222222, { metalness: 0.5 }), 0.12, 0.45, 0.16, spine);
  const lens = box(0.05, 0.05, 0.01, E(0xffffff, 0xfff6e0, 3), 0.12, 0.45, 0.21, spine, false);
  // couteau dans la main droite (arms[1] = s=+1 = cote gauche du perso... on prend s=-1 comme main droite)
  const R_ = arms[0];
  const knife = new T.Group(); knife.position.set(0, -0.33, 0.04); R_.el.add(knife);
  box(0.03, 0.1, 0.04, M(0x2a1e16), 0, 0, 0, knife);
  const blade = box(0.016, 0.045, 0.28, M(0xe6ebf0, { metalness: 0.3, roughness: 0.2, emissive: 0x30363c }), 0, -0.01, 0.16, knife);
  P.knife = knife;
  // torche : lumiere + cone
  const fl = new T.SpotLight(0xfff2dc, 30, 18, 0.38, 0.65, 1.3);
  fl.position.set(0.12, 0.45, 0.2); spine.add(fl);
  const tgt = new T.Object3D(); tgt.position.set(0.1, -0.6, 6); spine.add(tgt); fl.target = tgt; P.flash = fl;
  const b = beam(7, 1.9, 0xfff0d0, 0.09); b.position.set(0.12, 0.45, 0.22); b.rotation.x = 0.1; spine.add(b); P.beam = b;
  const fs = new T.Sprite(new T.SpriteMaterial({ map: TEX_GLOW, color: 0xfff4e0, transparent: true, opacity: 0.8, blending: T.AdditiveBlending, depthWrite: false }));
  fs.scale.set(0.25, 0.25, 1); fs.position.set(0.12, 0.45, 0.24); spine.add(fs);
})();
scene.add(P.root);

// zombies
const ZPAL = [
  { skin: 0x7f8c70, top: 0x8a8373, sleeve: 0x8a8373, fore: 0x7f8c70, pants: 0x2f3442, shoes: 0x2a2520 },
  { skin: 0x8a8f74, top: 0x5a3633, sleeve: 0x5a3633, fore: 0x8a8f74, pants: 0x3b3a33, shoes: 0x1f1c1a },
  { skin: 0x76846e, top: 0x3d4b5e, sleeve: 0x3d4b5e, fore: 0x3d4b5e, pants: 0x4a4438, shoes: 0x2a2520 },
];
const ZOMBIES = [];
var ZID = 0, LIEU = null;
function makeZombie(i, x, z, yaw, path) {
  const rig = makeHuman(ZPAL[i % 3]);
  const eye = new T.MeshBasicMaterial({ color: 0xc9d48a });
  for (const s of [-1, 1]) { const e = box(0.03, 0.018, 0.01, eye, s * 0.05, 0.19, 0.125, rig.neck, false); }
  // lambeaux
  const rag = M(ZPAL[i % 3].top);
  for (let k = 0; k < 4; k++) { const r = box(R(0.06, 0.12), R(0.12, 0.22), 0.02, rag, R(-0.18, 0.18), R(0.02, 0.1), R(-0.13, 0.13), rig.spine); r.rotation.z = R(-0.4, 0.4); }
  // taches sombres
  const stain = M(0x3a1a17, { roughness: 0.4 });
  box(0.16, 0.14, 0.01, stain, R(-0.08, 0.08), 0.38, 0.125, rig.spine, false);
  rig.head.scale.set(0.9, 1.1, 1.02);
  rig.root.position.set(x, 0, z); rig.root.rotation.y = yaw;
  rig.root.userData.permanent = true; scene.add(rig.root);
  const Z = { id: ++ZID, type: 'errant', rig, state: 'erre', path, pi: 0, wait: R(0.5, 2), phase: R(0, 6), yaw, speed: R(0.42, 0.55), limp: R(0.3, 0.7), dead: false, alertT: 0, stun: 0, idx: i, eye, kneel: 0, fall: 0 };
  ZOMBIES.push(Z); return Z;
}
makeZombie(0, 0.6, -10.5, 0.2, [[0.8, -6], [-0.6, -16], [1.5, -12]]);
makeZombie(1, -10.3, -6.2, 2.4, [[-10.6, -5.0], [-11.8, -10.6], [-7.3, -11.2]]);
makeZombie(2, -11.0, -19.0, -1.2, [[-11.0, -20.5], [-10.6, -16.2], [-8.0, -19.4]]);

// ---------------------------------------------------------------- etat du joueur
const ST = {
  pos: new T.Vector3(0.6, 0, 6.2), yaw: Math.PI - 0.15, vel: new T.Vector3(), crouch: false, crouchK: 0, phase: 0,
  action: null, // {type:'tuer'|'fouiller', t, ...}
  hurt: 0, knock: new T.Vector3(), realSp: 0, mag: 0,
  pv: 100, pvMax: 100, aTerre: false, cache: false, nAtk: 0, // cache : dans un vehicule ou une cachette
};
const CAM = { yaw: 0.42, yawCible: 0.42, follow: new T.Vector3(), followV: new T.Vector3(), dist: 6.2, h: 4.6, pos: new T.Vector3(), look: new T.Vector3(), cine: null, cineK: 0, shake: 0, free: null, zoom: 1, zoomCible: 1 };
let timeScale = 1, slowT = 0;

// ---------------------------------------------------------------- particules (sang sombre, eclats)
const PARTS = [];
const partG = new T.BoxGeometry(0.05, 0.05, 0.05), partM = new T.MeshStandardMaterial({ color: 0x3a0d0b, roughness: 0.4 });
function burst(p, dir, n) {
  for (let i = 0; i < n; i++) {
    const m = new T.Mesh(partG, partM); m.position.copy(p); scene.add(m);
    const v = dir.clone().multiplyScalar(R(1, 2.6)).add(new T.Vector3(R(-0.8, 0.8), R(0.4, 1.8), R(-0.8, 0.8)));
    PARTS.push({ m, v, life: R(0.6, 1.1) });
  }
}
const decalM = new T.MeshBasicMaterial({ color: 0x1c0807, transparent: true, opacity: 0.75, depthWrite: false });
function decal(x, z, s) { if (HAS('taches_0')) { const m = flatDecal('taches_' + Math.floor(rnd() * 4), x, z, s * 2.8, rnd() * 6.3, LIEU && LIEU.g); m.userData.sang = true; return m; } const d = new T.Mesh(new T.CircleGeometry(s, 9), decalM); d.rotation.x = -Math.PI / 2; d.position.set(x, 0.04 + rnd() * 0.005, z); d.scale.set(R(0.8, 1.3), R(0.7, 1.2), 1); d.renderOrder = 1; scene.add(d); return d; }

// ---------------------------------------------------------------- sac (HUD)
const SAC = { w: 6, h: 4, cells: [], grid: [] };
(function sacHud() {
  const el = document.getElementById('sac');
  for (let i = 0; i < SAC.w * SAC.h; i++) { const c = document.createElement('div'); c.className = 'c'; el.appendChild(c); SAC.cells.push(c); SAC.grid.push(0); }
})();
const LOOT = [
  [{ w: 1, h: 2, col: '#c8c0a8', m: 0xd8d2c0, n: 'bandage' }, { w: 1, h: 1, col: '#b8452f', m: 0xb8452f, n: 'conserve' }, { w: 2, h: 1, col: '#4f87a0', m: 0x4f87a0, n: 'piles' }],
  [{ w: 2, h: 2, col: '#8a3a32', m: 0xa84a3c, n: 'trousse' }, { w: 1, h: 1, col: '#d4a64a', m: 0xd4a64a, n: 'barre' }],
];
function sacAdd(it) {
  for (let y = 0; y <= SAC.h - it.h; y++) for (let x = 0; x <= SAC.w - it.w; x++) {
    let ok = true;
    for (let j = 0; j < it.h && ok; j++) for (let i = 0; i < it.w; i++) if (SAC.grid[(y + j) * SAC.w + x + i]) { ok = false; break; }
    if (!ok) continue;
    for (let j = 0; j < it.h; j++) for (let i = 0; i < it.w; i++) {
      const k = (y + j) * SAC.w + x + i; SAC.grid[k] = 1; const c = SAC.cells[k];
      c.style.background = it.col; c.classList.remove('neuf'); void c.offsetWidth; c.classList.add('neuf');
    }
    return true;
  }
  return false;
}

// ---------------------------------------------------------------- entrees
const INPUT = { jx: 0, jy: 0, act: false, keys: {} };
(function input() {
  const joy = document.getElementById('joy'), knob = document.getElementById('joyKnob');
  const bA = document.getElementById('btnAct'), bC = document.getElementById('btnCrouch');
  let joyId = null, jo = { x: 0, y: 0 }, camId = null, camLast = 0, firstTouch = true;
  const home = () => { joy.style.left = ''; joy.style.top = ''; };
  window.addEventListener('pointerdown', e => {
    if (firstTouch && e.pointerType === 'touch' && !(e.target.closest && e.target.closest('[data-sans-plein]'))) {
      firstTouch = false;
      const d = document.documentElement;
      if (d.requestFullscreen) d.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape')).catch(() => { });
    }
    if (e.target.closest('button, input, .ui') || ZR.gele) return;
    if (e.clientX < window.innerWidth * REGLAGES.joyZoneGauche && joyId === null) {
      joyId = e.pointerId; jo = { x: e.clientX, y: e.clientY };
      joy.style.left = e.clientX + 'px'; joy.style.top = e.clientY + 'px'; joy.classList.add('actif');
      knob.style.transform = ''; INPUT.jx = INPUT.jy = 0;
    } else if (camId === null) { camId = e.pointerId; camLast = e.clientX; }
  });
  window.addEventListener('pointermove', e => {
    if (e.pointerId === joyId) {
      const R0 = REGLAGES.joyRayon;
      let dx = e.clientX - jo.x, dy = e.clientY - jo.y; let d = Math.hypot(dx, dy);
      if (d > R0) {
        if (REGLAGES.joySuit) { // la base glisse derriere le doigt : revenir en arriere change tout de suite de sens
          jo.x = e.clientX - dx * R0 / d; jo.y = e.clientY - dy * R0 / d;
          joy.style.left = jo.x + 'px'; joy.style.top = jo.y + 'px';
        }
        dx *= R0 / d; dy *= R0 / d; d = R0;
      }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      const dz = REGLAGES.joyZoneMorte, m0 = d / R0;
      const m = m0 <= dz ? 0 : Math.pow((m0 - dz) / (1 - dz), REGLAGES.joyCourbe);
      INPUT.jx = d > 0 ? dx / d * m : 0; INPUT.jy = d > 0 ? dy / d * m : 0;
    } else if (e.pointerId === camId) { CAM.yawCible -= (e.clientX - camLast) * REGLAGES.camSensibilite; camLast = e.clientX; }
  });
  const up = e => {
    if (e.pointerId === joyId) { joyId = null; INPUT.jx = INPUT.jy = 0; knob.style.transform = ''; joy.classList.remove('actif'); home(); }
    if (e.pointerId === camId) camId = null;
  };
  window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  // ecran eteint / autre appli : le doigt ne « remonte » jamais, on lache tout (sinon on marche seul au retour et le joystick reste bloque)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    up({ pointerId: joyId }); up({ pointerId: camId }); INPUT.jx = INPUT.jy = 0; INPUT.tenu = false; INPUT.act = false; INPUT.actId = null; INPUT.keys = {};
  });
  bA.addEventListener('pointerdown', e => { e.preventDefault(); INPUT.act = true; INPUT.tenu = true; INPUT.actId = e.pointerId; });
  const lache = e => { if (e.pointerId === INPUT.actId) { INPUT.tenu = false; INPUT.actId = null; } };
  window.addEventListener('pointerup', lache); window.addEventListener('pointercancel', lache);
  bC.addEventListener('pointerdown', e => { e.preventDefault(); ST.crouch = !ST.crouch; });
  window.addEventListener('keydown', e => {
    if (e.target && e.target.tagName === 'INPUT') return;
    INPUT.keys[e.code] = true;
    if (e.code === 'KeyC' || e.code === 'ControlLeft') ST.crouch = !ST.crouch;
    if (e.code === 'KeyE' || e.code === 'Space') { if (!e.repeat) INPUT.act = true; INPUT.tenu = true; }
  });
  window.addEventListener('keyup', e => { INPUT.keys[e.code] = false; if (e.code === 'KeyE' || e.code === 'Space') INPUT.tenu = false; });
  window.addEventListener('contextmenu', e => e.preventDefault());
})();
const HUD = { act: document.getElementById('btnAct'), crouch: document.getElementById('btnCrouch'), hurt: document.getElementById('hurt'), mode: '' };

// ---------------------------------------------------------------- animation des corps
function poseHuman(rig, k) {
  // k : { walk (0..1 amplitude), phase, crouch (0..1), armsFwd (0..1 zombie), limp }
  const ph = k.phase, a = k.walk, cr = k.crouch || 0;
  const sw = Math.sin(ph), sw2 = Math.sin(ph + Math.PI);
  rig.hips.position.y = 0.92 - cr * 0.3 - Math.abs(Math.cos(ph)) * 0.035 * a;
  rig.spine.rotation.x = 0.06 * a + cr * 0.45 + (k.lean || 0);
  rig.spine.rotation.z = (k.sway || 0) * Math.sin(ph) * a;
  rig.hips.rotation.y = sw * 0.12 * a;
  rig.spine.rotation.y = -sw * 0.18 * a;
  const L = rig.legs;
  const lim = k.limp || 0;
  L[0].hp.rotation.x = -sw * 0.55 * a - cr * 0.9; L[0].kn.rotation.x = Math.max(0, Math.sin(ph - 1.2)) * 0.9 * a + cr * 1.5;
  L[1].hp.rotation.x = -sw2 * 0.55 * a * (1 - lim * 0.5) - cr * 0.9; L[1].kn.rotation.x = Math.max(0, Math.sin(ph + Math.PI - 1.2)) * 0.9 * a * (1 - lim * 0.6) + cr * 1.5;
  const A = rig.arms, fwd = k.armsFwd || 0;
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? sw2 : sw;
    A[i].sh.rotation.x = lerp(s * 0.5 * a + cr * -0.3, -1.25 - (i ? 0.15 : 0) + s * 0.12, fwd);
    A[i].sh.rotation.z = lerp(A[i].s * 0.06, A[i].s * 0.12, fwd);
    A[i].el.rotation.x = lerp(-0.25 - a * 0.25 - cr * 0.5, -0.25, fwd);
  }
  rig.neck.rotation.x = k.headPitch || 0; rig.neck.rotation.z = k.headRoll || 0; rig.neck.rotation.y = k.headYaw || 0;
}

// ---------------------------------------------------------------- logique
const tmp = new T.Vector3(), tmp2 = new T.Vector3();
function fwdOf(yaw) { return tmp.set(Math.sin(yaw), 0, Math.cos(yaw)); }
function findKillTarget() {
  let best = null, bd = 1e9;
  for (const Z of ZOMBIES) {
    if (Z.dead || Z.state === 'chasse') continue;
    const dx = ST.pos.x - Z.rig.root.position.x, dz = ST.pos.z - Z.rig.root.position.z, d = Math.hypot(dx, dz);
    if (d > 1.9) continue;
    const f = fwdOf(Z.yaw), dot = (f.x * dx + f.z * dz) / (d || 1);
    if (dot < -0.25 && d < bd) { bd = d; best = Z; }
  }
  return best;
}
function findShelf() {
  let best = null, bd = 1e9;
  for (const S of SHELVES) {
    if (S.done) continue;
    const local = ST.pos.clone().sub(S.pos).applyAxisAngle(new T.Vector3(0, 1, 0), -S.rot);
    const d = Math.abs(local.z) < 1.25 && Math.abs(local.x) < 2.0 ? Math.abs(local.z) : 1e9;
    if (d < bd) { bd = d; best = S; }
  }
  return best;
}
function startKill(Z) {
  const f = fwdOf(Z.yaw).clone();
  ST.action = { type: 'tuer', t: 0, Z, from: ST.pos.clone(), to: Z.rig.root.position.clone().addScaledVector(f, -0.5), yaw0: ST.yaw, done: false };
  Z.state = 'saisi';
  ZR.demande('tuer', { id: Z.id }); ZR.emit('assassinat', Z);
}
function startSearch(S) {
  const n = new T.Vector3(0, 0, 1).applyAxisAngle(new T.Vector3(0, 1, 0), S.rot);
  const side = Math.sign(ST.pos.clone().sub(S.pos).dot(n)) || 1;
  const face = n.clone().multiplyScalar(-side);
  ST.action = { type: 'fouiller', t: 0, S, yaw: Math.atan2(face.x, face.z), items: [], spawned: false };
}

function step(dt) {
  slowT = Math.max(0, slowT - dt);
  timeScale = slowT > 0 ? 0.28 : lerp(timeScale, 1, 1 - Math.exp(-dt * 9.7));
  const sdt = dt * timeScale;
  const time = (step.time = (step.time || 0) + sdt);

  // --- joueur
  const A = ST.action;
  let mx = 0, mz = 0, mag = 0;
  if (!A && !ZR.gele && !ST.aTerre && !ST.cache) {
    let jx = INPUT.jx, jy = INPUT.jy;
    const K = INPUT.keys;
    if (K.KeyW || K.ArrowUp || K.KeyZ) jy = -1; if (K.KeyS || K.ArrowDown) jy = 1;
    if (K.KeyA || K.ArrowLeft || K.KeyQ) jx = -1; if (K.KeyD || K.ArrowRight) jx = 1;
    mag = Math.min(1, Math.hypot(jx, jy));
    if (mag > 0.001) {
      const s = Math.sin(CAM.yaw), c = Math.cos(CAM.yaw);
      const fx = -s, fz = -c, rx = c, rz = -s;
      mx = (rx * jx - fx * jy); mz = (rz * jx - fz * jy);
      const l = Math.hypot(mx, mz); mx /= l; mz /= l;
    } else mag = 0;
  }
  const RG = REGLAGES, vmax = (ST.crouch ? RG.vitesseAccroupi : RG.vitesse) * (ST.vitesseK || 1);
  if (ST.aTerre) ST.vel.set(0, 0, 0);
  ST.mag = mag;
  let moved = 0;
  if (ST.cache) { ST.realSp = 0; } // dans le vehicule : c'est lui qui pose ST.pos et ST.vel
  else if (!A) {
    // sous-pas fixes : meme mouvement a 30, 60 ou 120 images/s
    let rest = Math.min(sdt, 0.1); // sous-pas fixes + reste exact : la distance par image suit exactement le temps (pas d a-coups)
    let n = 0;
    while (rest > 1e-6 && n < 24) {
      const h = Math.min(RG.pasFixe, rest); rest -= h; n++;
      const tsp = vmax * mag;                        // vitesse voulue, proportionnelle a l'inclinaison
      let cs = Math.hypot(ST.vel.x, ST.vel.z);       // vitesse actuelle
      if (tsp > 0.001) {
        const want = Math.atan2(mx, mz);
        if (cs < 0.05) { ST.vel.set(mx * cs, 0, mz * cs); }
        else {
          const cur = Math.atan2(ST.vel.x, ST.vel.z);
          const da = Math.atan2(Math.sin(want - cur), Math.cos(want - cur));
          let na;
          if (Math.abs(da) > RG.demiTour) { na = want; cs *= RG.demiTourGarde; }
          else na = cur + clamp(da, -RG.virage * h, RG.virage * h);
          ST.vel.set(Math.sin(na) * cs, 0, Math.cos(na) * cs);
        }
      }
      // module : acceleration / freinage lineaires et courts
      const rate = tsp > cs ? vmax / RG.tAccel : RG.vitesse / RG.tFrein;
      const ns = cs < tsp ? Math.min(tsp, cs + rate * h) : Math.max(tsp, cs - rate * h);
      if (cs > 1e-5) ST.vel.multiplyScalar(ns / cs);
      else if (tsp > 0.001) ST.vel.set(mx * ns, 0, mz * ns);
      // deplacement + collisions qui glissent
      const ox = ST.pos.x, oz = ST.pos.z;
      ST.pos.x += (ST.vel.x + ST.knock.x) * h; ST.pos.z += (ST.vel.z + ST.knock.z) * h;
      ST.knock.multiplyScalar(Math.exp(-h * 6));
      const nrm = []; resolve(ST.pos, RG.rayon, nrm);
      for (let i = 0; i < nrm.length; i += 2) { // on retire la part de vitesse qui rentre dans le mur
        const vn = ST.vel.x * nrm[i] + ST.vel.z * nrm[i + 1];
        if (vn < 0) { ST.vel.x -= vn * nrm[i]; ST.vel.z -= vn * nrm[i + 1]; }
      }
      moved += Math.hypot(ST.pos.x - ox, ST.pos.z - oz);
    }
    if (sdt > 0) ST.realSp = lerp(ST.realSp, moved / sdt, 1 - Math.exp(-sdt * 25)); // vitesse reellement parcourue
  } else { ST.vel.set(0, 0, 0); ST.realSp = 0; ST.knock.multiplyScalar(Math.exp(-sdt * 6)); }
  const sp = ST.realSp;
  if (!A) {
    const vs = Math.hypot(ST.vel.x, ST.vel.z);
    if (vs > 0.1 && mag > 0.001) ST.yaw = angLerp(ST.yaw, Math.atan2(ST.vel.x, ST.vel.z), 1 - Math.exp(-sdt * RG.rotation));
  }
  ST.crouchK = lerp(ST.crouchK, ST.crouch ? 1 : 0, 1 - Math.exp(-sdt * 10));
  ST.phase += moved * TAU / fouleeDe(ST.realSp, ST.crouchK); // pas cales sur la distance reelle (foulee qui s'allonge en courant)
  const walkAmt = clamp(sp / 2.6, 0, 1) * (ST.crouch ? 0.8 : 1);

  // --- actions
  if (A && A.type === 'tuer') {
    A.t += sdt;
    const t = A.t, Z = A.Z, zr = Z.rig;
    const a = ease(clamp(t / 0.3, 0, 1));
    ST.pos.lerpVectors(A.from, A.to, a);
    ST.yaw = angLerp(A.yaw0, Z.yaw, a);
    poseHuman(P, { walk: t < 0.3 ? 0.6 : 0, phase: ST.phase += sdt * 9, crouch: lerp(ST.crouchK, 0.35, a) });
    const R_ = P.arms[0], L_ = P.arms[1];
    // main gauche plaque la bouche, main droite frappe
    const grab = ease(clamp((t - 0.15) / 0.2, 0, 1)) * (1 - ease(clamp((t - 1.5) / 0.4, 0, 1)));
    L_.sh.rotation.x = lerp(L_.sh.rotation.x, -1.75, grab); L_.sh.rotation.z = lerp(0, -0.35, grab); L_.el.rotation.x = lerp(-0.3, -1.1, grab);
    const draw = ease(clamp((t - 0.2) / 0.2, 0, 1)), thrust = ease(clamp((t - 0.42) / 0.09, 0, 1)), rel = ease(clamp((t - 1.3) / 0.5, 0, 1));
    R_.sh.rotation.x = lerp(lerp(lerp(-0.2, 0.7, draw), -1.55, thrust), -0.1, rel);
    R_.sh.rotation.z = lerp(0.1, 0.45 * thrust, 1 - rel);
    R_.el.rotation.x = lerp(lerp(lerp(-0.3, -1.9, draw), -0.35, thrust), -0.3, rel);
    P.spine.rotation.x += 0.15 * thrust * (1 - rel);
    if (t > 0.5 && !A.hit) {
      A.hit = true; slowT = 0.38; CAM.shake = 0.22;
      const hp = new T.Vector3(); zr.head.getWorldPosition(hp);
      burst(hp, fwdOf(Z.yaw).clone(), 16);
      HUD.hurt.style.transition = 'none'; HUD.hurt.style.opacity = '0.35'; requestAnimationFrame(() => { HUD.hurt.style.transition = 'opacity .9s'; HUD.hurt.style.opacity = '0'; });
    }
    // zombie : la tete part en arriere, genoux, chute en avant
    const jerk = clamp((t - 0.48) / 0.08, 0, 1) * (1 - clamp((t - 0.9) / 0.4, 0, 1));
    const kneel = ease(clamp((t - 0.62) / 0.5, 0, 1));
    const fall = ease(clamp((t - 1.15) / 0.65, 0, 1));
    poseHuman(zr, { walk: 0, phase: 0, crouch: kneel * 0.9, armsFwd: (1 - clamp((t - 0.45) / 0.15, 0, 1)) * 0.8, headPitch: -0.7 * jerk + 0.5 * kneel, headRoll: 0.2 * kneel });
    zr.arms.forEach(a => { a.sh.rotation.x = lerp(a.sh.rotation.x, 0.15, kneel); a.el.rotation.x = lerp(a.el.rotation.x, -0.1, kneel); });
    zr.legs.forEach(l => { l.kn.rotation.x = lerp(l.kn.rotation.x, 0.15, fall); l.hp.rotation.x = lerp(l.hp.rotation.x, 0, fall); });
    zr.spine.rotation.x = lerp(zr.spine.rotation.x, 0.1, fall);
    zr.root.rotation.x = fall * 1.5;
    zr.hips.position.y = lerp(zr.hips.position.y, 0.62, fall);
    zr.root.position.y = -fall * 0.42;
    if (t > 1.0 && !A.dec) { A.dec = true; const fp = Z.rig.root.position.clone().addScaledVector(fwdOf(Z.yaw), 1.3); decal(fp.x, fp.z, 0.55); }
    if (t > 2.0) { Z.dead = true; Z.state = 'mort'; ST.action = null; ST.crouch = true; ZR.emit('zombieMort', Z); }
  } else if (A && A.type === 'fouiller') {
    A.t += sdt; const t = A.t, S = A.S;
    ST.yaw = angLerp(ST.yaw, A.yaw, 1 - Math.exp(-sdt * 14));
    const reach = Math.sin(clamp(t / 1.3, 0, 1) * Math.PI);
    poseHuman(P, { walk: 0, phase: 0, crouch: lerp(ST.crouchK, 0.25, reach) });
    P.arms.forEach((a, i) => { a.sh.rotation.x = -1.2 * reach + Math.sin(t * 13 + i * 2) * 0.22 * reach; a.el.rotation.x = -0.6 * reach; });
    P.spine.rotation.x += 0.2 * reach;
    if (t > 0.55 && !A.spawned) {
      A.spawned = true; S.done = true;
      const si = SHELVES.indexOf(S);
      const loot = (ZR.butin && ZR.butin(S, si)) || LOOT[si % LOOT.length];
      viderEtagere(S); ZR.demande('fouille', { i: si });
      loot.forEach((it, i) => {
        const bn = it.img || 'butin_' + ['bandage', 'conserve', 'piles', 'trousse', 'barre'].indexOf(it.n);
        let m;
        if (HAS(bn)) { m = new T.Group(); const spr = new T.Sprite(new T.SpriteMaterial({ map: tex(bn), alphaTest: 0.4 })); const me = META[bn], k = 0.42 / Math.max(me.w, me.h); spr.scale.set(me.w * k, me.h * k, 1); m.add(spr); scene.add(m); }
        else m = box(0.12 * it.w + 0.06, 0.12 * it.h + 0.06, 0.1, M(it.m, { roughness: 0.5 }), 0, 0, 0, scene, false);
        const sp = new T.Vector3(); S.g.localToWorld(sp.set(R(-0.6, 0.6), 1.0 + i * 0.25, 0));
        m.position.copy(sp); A.items.push({ m, from: sp.clone(), t: -i * 0.14, it });
      });
    }
    for (const I of A.items) {
      I.t += sdt; if (I.t < 0 || I.gone) continue;
      const k = clamp(I.t / 0.55, 0, 1), to = new T.Vector3(); P.bag.getWorldPosition(to);
      I.m.position.lerpVectors(I.from, to, ease(k)); I.m.position.y += Math.sin(k * Math.PI) * 0.7;
      I.m.rotation.set(k * 6, k * 4, 0); I.m.scale.setScalar(1 - k * 0.7);
      if (k >= 1) { I.gone = true; scene.remove(I.m); sacAdd(I.it); P.bag.scale.setScalar(1.15); ZR.emit('butin', I.it); }
    }
    if (t > 1.6) ST.action = null;
  } else {
    poseHuman(P, { walk: walkAmt, phase: ST.phase, crouch: ST.crouchK, lean: ST.crouchK * 0.1 });
    // pose furtive : couteau pret
    P.arms[0].sh.rotation.x += -0.25 * ST.crouchK; P.arms[0].el.rotation.x += -0.6 * ST.crouchK;
  }
  P.bag.scale.lerp(tmp2.set(1, 1, 1), 1 - Math.exp(-sdt * 8));
  P.root.position.copy(ST.pos); P.root.rotation.y = ST.yaw;

  // --- zombies : l'hote les simule (IA remplacable : ZR.ia), l'invite les suit
  if (ZR.hote) { for (const Z of ZOMBIES) { if (Z.dead || Z.state === 'saisi') continue; (ZR.ia || iaZombie)(Z, sdt, time); } }
  else suivreZombies(sdt, time);

  actionContexte(sdt);

  // --- particules
  for (let i = PARTS.length - 1; i >= 0; i--) {
    const p = PARTS[i]; p.life -= sdt; p.v.y -= 9.8 * sdt; p.m.position.addScaledVector(p.v, sdt);
    if (p.m.position.y < 0.04) { p.m.position.y = 0.04; p.v.multiplyScalar(0.3); }
    p.m.scale.setScalar(Math.max(0.01, p.life));
    if (p.life <= 0) { scene.remove(p.m); PARTS.splice(i, 1); }
  }

  // --- ambiance
  for (const m of MIST) { m.m.position.x += m.vx * sdt; m.m.position.z += m.vz * sdt; m.m.rotation.z += m.r * sdt; if (m.m.position.z > 24) m.m.position.z = -42; }
  const dp = DUST.geometry.attributes.position;
  for (let i = 0; i < dp.count; i++) { let y = dp.getY(i) + Math.sin(time * 0.6 + i) * 0.002 + 0.0015; if (y > 2.6) y = 0.1; dp.setY(i, y); dp.setX(i, dp.getX(i) + Math.sin(time * 0.3 + i * 1.7) * 0.002); }
  dp.needsUpdate = true;
  if (LIEU && LIEU.def.maj) LIEU.def.maj(sdt, time, LIEU);
  majPartenaire(sdt);
  ZR.emit('maj', sdt, time);
}
const MARK = new T.Mesh(new T.RingGeometry(0.42, 0.5, 4), new T.MeshBasicMaterial({ color: 0xff8a70, transparent: true, opacity: 0.5, depthWrite: false }));
MARK.rotation.x = -Math.PI / 2; MARK.renderOrder = 4; scene.add(MARK);

// ---------------------------------------------------------------- camera
function updateCamera(dt, snap) {
  const RG = REGLAGES;
  // rotation au doigt droit, lissee (independante de la cadence)
  CAM.yaw = snap ? CAM.yawCible : angLerp(CAM.yaw, CAM.yawCible, 1 - Math.exp(-dt * RG.camYawLissage));
  // un seul point suivi, amorti critique (pas de saccade, pas de depassement) + legere anticipation
  const ax = ST.pos.x + ST.vel.x * RG.camAnticipe, az = ST.pos.z + ST.vel.z * RG.camAnticipe;
  const F = CAM.follow, V = CAM.followV;
  if (snap || !CAM.followInit) { F.set(ax, 0, az); V.set(0, 0, 0); CAM.followInit = true; }
  else {
    const w = 2 / Math.max(0.01, RG.camLissage), x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    for (const k of ['x', 'z']) {
      const tgt = k === 'x' ? ax : az, ch = F[k] - tgt, tmpv = (V[k] + w * ch) * dt;
      V[k] = (V[k] - w * tmpv) * e; F[k] = tgt + (ch + tmpv) * e;
    }
  }
  const s = Math.sin(CAM.yaw), c = Math.cos(CAM.yaw);
  // camera et point regarde bougent ensemble : l'angle de vue (et donc les dessins) ne tangue plus
  CAM.zoom = snap ? CAM.zoomCible : lerp(CAM.zoom, CAM.zoomCible, 1 - Math.exp(-dt * 2.2));
  const want = new T.Vector3(F.x + s * CAM.dist * CAM.zoom, (CAM.h - ST.crouchK * 0.5) * CAM.zoom, F.z + c * CAM.dist * CAM.zoom);
  const look = new T.Vector3(F.x, 1.1 - ST.crouchK * 0.2, F.z);
  // vue cinematique pendant l'assassinat
  const A = ST.action;
  let cw = 0;
  if (A && A.type === 'tuer') cw = ease(clamp(A.t / 0.35, 0, 1)) * (1 - ease(clamp((A.t - 1.6) / 0.4, 0, 1)));
  const Zl = A && A.type === 'lutte' ? ZOMBIES.find(z => z.id === A.zid) : null; // saisie : plan serre sur la lutte (js/saisie.js)
  if (Zl) { cw = 0.8 * ease(clamp(A.t / 0.25, 0, 1)); CAM.lastZ = Zl; }
  CAM.cineK = lerp(CAM.cineK, cw, snap ? 1 : 1 - Math.exp(-dt * 6));
  if (A && A.type === 'tuer') CAM.lastZ = A.Z;
  if (CAM.cineK > 0.001 && CAM.lastZ) {
    const zp = CAM.lastZ.rig.root.position, mid = ST.pos.clone().lerp(zp, 0.5); mid.y = 1.0;
    const f = fwdOf(CAM.lastZ.yaw).clone(), side = new T.Vector3(f.z, 0, -f.x);
    if (side.dot(new T.Vector3(s, 0, c)) < 0) side.negate();
    const cp = mid.clone().addScaledVector(side, 2.2).addScaledVector(f, 2.0); cp.y = 1.6;
    want.lerp(cp, CAM.cineK); look.lerp(mid, CAM.cineK);
  }
  if (CAM.free) { want.copy(CAM.free.pos); look.copy(CAM.free.look); }
  CAM.pos.copy(want); CAM.look.copy(look);
  camera.position.copy(CAM.pos);
  if (CAM.shake > 0) { CAM.shake = Math.max(0, CAM.shake - dt); const a = CAM.shake * 0.25; camera.position.x += R(-a, a); camera.position.y += R(-a, a); }
  camera.lookAt(CAM.look);
  camera.fov = lerp(50, 42, CAM.cineK); camera.updateProjectionMatrix();
  SKY.position.copy(camera.position);
  // ombre de la lune suit le joueur
  const cx = Math.round(ST.pos.x), cz = Math.round(ST.pos.z);
  moonL.position.set(cx + 14, 24, cz + 12); moonL.target.position.set(cx, 0, cz); moonL.target.updateMatrixWorld();
}

// ---------------------------------------------------------------- dessins : acteurs articules (survivant, zombies)
// Les squelettes 3D continuent de calculer les poses (torche) mais sont invisibles ; on montre le dessin.
// Chaque vue (face / profil / dos) est decoupee en pieces (outils/decouper_parties.py) remontees sur des pivots :
// hanche -> genou -> cheville en profil (IK a deux os), jambes etirees + pieds en face et de dos.
// Les pieds suivent un vrai cycle de pas cale sur la distance parcourue : le pied pose ne glisse pas.
const TAU = Math.PI * 2;
const AN = REGLAGES.anim;
const smooth01 = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function fouleeDe(v, ck) {
  const A = REGLAGES.anim, r = smooth01(A.vMarche, A.vCourse, v);
  const f = lerp(A.fouleeMarche, A.fouleeCourse, r) * clamp(0.55 + 0.45 * v / A.vMarche, 0.55, 1); // petits pas quand on avance doucement
  return lerp(f, A.fouleeAccroupi * clamp(0.6 + 0.4 * v / A.vMarche, 0.6, 1), clamp(ck || 0, 0, 1));
}
const RIGS = {};
function rigInfo(id) {
  if (RIGS[id] !== undefined) return RIGS[id];
  const r = {}; let ok = false;
  for (const n in META) { const g = META[n].rig; if (g && g.id === id && IMG[n]) { r[g.part] = Object.assign({ name: n, w: META[n].w, h: META[n].h }, g); ok = true; } }
  return (RIGS[id] = ok ? r : null);
}
const RZ = 0.006; // ecart de profondeur entre deux pieces
function rigMat(S, name, shade) {
  if (!S.own && !shade) return sprMat(name);
  const t = tex(name);
  const m = new T.MeshLambertMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: SPR_EMI, alphaTest: 0.5, side: T.DoubleSide });
  m.userData.shade = shade || 1; if (shade) { m.color.setHex(shade); m.emissive.setHex(shade); }
  S.rmats.push(m); return m;
}
// une piece : maillage pose dans le repere de son pivot
function rigMesh(S, pc, k, parent, dz, shade) {
  const m = new T.Mesh(UNIT, rigMat(S, pc.name, shade));
  m.scale.set(pc.w * k, pc.h * k, 1); m.position.set((pc.x0 - pc.px) * k, (pc.py - (pc.y0 + pc.h)) * k, dz);
  parent.add(m); return m;
}
function buildView(S, id, H, kind) {
  const R = rigInfo(id); if (!R || !R.torse) return null;
  const t0 = R.torse, k = H * t0.hn / t0.sh;
  const P = (x, y) => new T.Vector2((x - t0.ax * t0.sw) * k, (t0.sh - y) * k);
  const V = { kind, k, g: new T.Group(), body: new T.Group(), legs: [], hands: [] };
  S.g.add(V.g); V.g.add(V.body); V.g.visible = false;
  const hip0 = P(t0.px, t0.py); V.hip0 = hip0;
  V.body.position.set(hip0.x, hip0.y, 0); rigMesh(S, t0, k, V.body, 2 * RZ);
  if (kind === 'p') {
    const cu = R.cuisse, ti = R.tibia, pi = R.pied;
    const H0 = P(cu.px, cu.py), K0 = P(ti.px, ti.py), A0 = P(pi.px, pi.py);
    for (let i = 0; i < 2; i++) { // 0 : jambe proche, 1 : jambe du fond (plus sombre, derriere tout)
      const shade = i ? AN.jambeLoin : 0, off = i ? -5 * RZ : 0;
      const hipG = new T.Group(); hipG.position.set(H0.x, H0.y, off); V.g.add(hipG);
      rigMesh(S, cu, k, hipG, RZ, shade);
      const kneeG = new T.Group(); kneeG.position.set(K0.x - H0.x, K0.y - H0.y, 0); hipG.add(kneeG);
      rigMesh(S, ti, k, kneeG, 0, shade);
      const ankG = new T.Group(); ankG.position.set(A0.x - K0.x, A0.y - K0.y, 0); kneeG.add(ankG);
      rigMesh(S, pi, k, ankG, -RZ, shade);
      V.legs.push({ hipG, kneeG, ankG, H0, A0, L1: K0.distanceTo(H0), L2: A0.distanceTo(K0),
        a1: Math.atan2(K0.y - H0.y, K0.x - H0.x), a2: Math.atan2(A0.y - K0.y, A0.x - K0.x) });
    }
    V.L = H0.y - A0.y; V.footLen = pi.w * k * 0.6;
    if (R.bras) { const B0 = P(R.bras.px, R.bras.py); V.arm = new T.Group(); V.arm.position.set(B0.x - hip0.x, B0.y - hip0.y, 0); V.body.add(V.arm); rigMesh(S, R.bras, k, V.arm, 3 * RZ); }
  } else {
    for (const sd of ['g', 'd']) {
      const j = R['jambe' + sd], p = R['pied' + sd], cu = R['cuisse' + sd], ti = R['tibia' + sd]; if (!p || !(j || (cu && ti))) continue;
      const A0 = P(p.px, p.py);
      if (cu && ti) { // cuisse + tibia : le genou plie vers la camera (face) ou s'en eloigne (dos)
        const H0 = P(cu.px, cu.py), K0 = P(ti.px, ti.py);
        const hipG = new T.Group(); hipG.position.set(H0.x, H0.y, 0); V.g.add(hipG); rigMesh(S, cu, k, hipG, RZ);
        const kneeG = new T.Group(); kneeG.position.set(K0.x, K0.y, 0); V.g.add(kneeG); rigMesh(S, ti, k, kneeG, 0.5 * RZ);
        const ankG = new T.Group(); ankG.position.set(A0.x, A0.y, 0); V.g.add(ankG); rigMesh(S, p, k, ankG, 0);
        V.legs.push({ hipG, kneeG, ankG, H0, K0, A0, L1: H0.y - K0.y, L2: K0.y - A0.y,
          r1: Math.atan2(K0.y - H0.y, K0.x - H0.x), r2: Math.atan2(A0.y - K0.y, A0.x - K0.x), l1: K0.distanceTo(H0), l2: A0.distanceTo(K0) });
      } else {
        const H0 = P(j.px, j.py);
        const hipG = new T.Group(); hipG.position.set(H0.x, H0.y, 0); V.g.add(hipG); rigMesh(S, j, k, hipG, RZ);
        const ankG = new T.Group(); ankG.position.set(A0.x, A0.y, 0); V.g.add(ankG); rigMesh(S, p, k, ankG, 0);
        V.legs.push({ hipG, ankG, H0, A0 });
      }
      const m = R['main' + sd];
      if (m) { const M0 = P(m.px, m.py), hg = new T.Group(); hg.position.set(M0.x - hip0.x, M0.y - hip0.y, 0); V.body.add(hg); rigMesh(S, m, k, hg, 3 * RZ); V.hands.push(hg); }
    }
    V.L = V.legs.length ? V.legs[0].H0.y - V.legs[0].A0.y : 0.9; V.footLen = 0.12;
  }
  return V;
}
function makeRig(S, ids, H) { // ids : [face, profil, dos]
  S.rmats = []; S.views = [];
  for (let v = 0; v < 3; v++) S.views[v] = buildView(S, ids[v], H, v === 1 ? 'p' : v === 0 ? 'f' : 'b');
  S.rig = S.views.every(Boolean);
  Object.assign(S, { amt: 0, fv: S.flip, sq: 0, sqv: 0, vpop: 0, lastView: -1, vs: 0, acc: 0, lat: 0, latV: 0, roll: 0, moving: false, lastU: 0 });
  return S.rig;
}
// pas d'une jambe : u = avancement dans le cycle (0..1). x : en avant du corps (m), y : hauteur du pied, td : bascule du pied
function gaitLeg(u, D, stroke, lift, runK, lim) {
  u -= Math.floor(u);
  if (u < D) {
    const s = u / D;
    const td = -AN.orteil * (1 - smooth01(0, 0.18, s)) + AN.deroule * smooth01(0.55, 1, s);
    return { x: stroke * (0.5 - s), y: 0, td, s, f: -1 };
  }
  const f = (u - D) / (1 - D);
  const x = stroke * (-0.5 + (0.5 - 0.5 * Math.cos(Math.PI * f)));
  const y = lift * lim * Math.sin(Math.PI * Math.pow(f, lerp(0.95, 0.62, runK)));
  const td = lerp(AN.deroule, -AN.orteil, smooth01(0, 0.85, f)) * lim;
  return { x, y, td, s: -1, f };
}
// pose d'un acteur articule. o : { u, v (m/s), runK, ck (accroupi), view, dt, time, z (zombie), limp, alert, armUp }
function poseRig(S, o) {
  const V = S.views[o.view], z = o.z;
  for (let i = 0; i < 3; i++) S.views[i].g.visible = i === o.view;
  // amplitude : 0 a l'arret, 1 en mouvement (le pied revient se poser en douceur)
  const want = clamp(o.v / (z ? 0.22 : 0.35), 0, 1);
  S.amt += (want - S.amt) * (1 - Math.exp(-o.dt * (want > S.amt ? 14 : 9)));
  const amt = S.amt, runK = o.runK;
  const D = z ? AN.zAppui : lerp(AN.appuiMarche, AN.appuiCourse, runK);
  const fl = o.foulee;
  const stroke = D * fl * amt * (o.latK === undefined ? 1 : o.latK); // en profil : pas mesure sur l'ecran (pied colle au sol meme en diagonale)
  const lift = (z ? AN.zLeve : lerp(AN.leveMarche, AN.leveCourse, runK)) * amt * (1 - 0.35 * (o.ck || 0));
  const legsG = [gaitLeg(o.u, D, stroke, lift, runK, 1), gaitLeg(o.u + 0.5, D, stroke, lift, runK, z ? 1 - AN.zBoite * (o.limp || 0.5) : 1)];
  S.dbgSup = legsG.map(G => G.s >= 0);
  // hauteur du bassin : la jambe d'appui tendue le porte (monte au milieu du pas), un peu de vol en course
  const L = V.L, Lr = L * AN.jambeTendue;
  let hy = -1e9, sup = false;
  for (const G of legsG) if (G.s >= 0) { sup = true; hy = Math.max(hy, Math.sqrt(Math.max(0.01, Lr * Lr - G.x * G.x)) - L - AN.rebondCourse * runK * amt * Math.sin(Math.PI * G.s)); }
  if (!sup) {
    const q = clamp((((o.u % 0.5) + 0.5) % 0.5 - D) / Math.max(0.01, 0.5 - D), 0, 1);
    hy = Math.sqrt(Math.max(0.01, Lr * Lr - stroke * stroke / 4)) - L + AN.vol * runK * amt * Math.sin(Math.PI * q);
  }
  const ck = o.ck || 0;
  hy -= AN.accroupi * ck + 0.03 * runK * amt;
  // contact d'un pied en course : petit squash
  const uu = o.u - Math.floor(o.u), half = uu % 0.5;
  if (runK > 0.4 && amt > 0.6 && S.lastU % 0.5 > 0.4 && half < 0.1) { S.sqv -= AN.impulsion * 0.22 * runK; if (o.dust) puff(o.px, o.pz, 1, o.dir); }
  S.lastU = uu;
  // buste
  const t = o.time, breathe = AN.respire * (1 - 0.6 * amt) * Math.sin(t * AN.respireVit + (S.Z ? S.Z.idx * 1.7 : 0));
  V.body.position.y = V.hip0.y + hy;
  V.body.scale.set(1 - breathe * 0.4, 1 + breathe, 1);
  const legNear = legsG[0], xn = stroke > 1e-4 ? legNear.x / (stroke * 0.5) : 0; // -1..1 : jambe proche en avant
  if (V.kind === 'p') {
    let lean = (z ? AN.zPenche * (1 + 0.6 * (o.alert || 0)) : AN.pencheMarche * amt + AN.penche * runK * amt) + AN.pencheAccroupi * ck + clamp(S.acc * AN.pencheAccel, -0.12, 0.14);
    V.body.rotation.z = -lean + (z ? Math.sin(Math.PI * 2 * o.u) * 0.03 * amt : 0);
    for (let i = 0; i < 2; i++) {
      const G = legsG[i], Lg = V.legs[i];
      const hx = Lg.H0.x, hyy = Lg.H0.y + hy;
      Lg.hipG.position.x = hx; Lg.hipG.position.y = hyy;
      let ax = Lg.A0.x + G.x, ay = Lg.A0.y + G.y + (G.s >= 0 ? Math.max(0, Math.sin(G.td)) * V.footLen * 0.55 : 0);
      let dx = ax - hx, dy = ay - hyy, d = Math.hypot(dx, dy);
      const mx = (Lg.L1 + Lg.L2) * 0.999; if (d > mx) { dx *= mx / d; dy *= mx / d; d = mx; }
      d = Math.max(d, Math.abs(Lg.L1 - Lg.L2) + 1e-3);
      const th = Math.atan2(dy, dx), al = Math.acos(clamp((Lg.L1 * Lg.L1 + d * d - Lg.L2 * Lg.L2) / (2 * Lg.L1 * d), -1, 1));
      const thighAbs = th + al, kx = hx + Math.cos(thighAbs) * Lg.L1, ky = hyy + Math.sin(thighAbs) * Lg.L1;
      const shinAbs = Math.atan2(hyy + dy - ky, hx + dx - kx);
      const r1 = thighAbs - Lg.a1, r2 = shinAbs - Lg.a2 - r1;
      Lg.hipG.rotation.z = r1; Lg.kneeG.rotation.z = r2; Lg.ankG.rotation.z = -G.td - r1 - r2;
    }
    if (V.arm) {
      if (z) V.arm.rotation.z = (0.06 + 0.12 * (o.alert || 0)) * Math.sin(t * 1.4 + S.Z.idx) * (1 - 0.5 * amt) - 0.07 * xn * amt + 0.1 * (o.alert || 0);
      else V.arm.rotation.z = -AN.balanceBras * (1 + 0.4 * runK) * xn * amt + AN.brasCourse * runK * amt + 0.25 * ck + Math.sin(t * AN.respireVit) * 0.02 * (1 - amt);
    }
  } else {
    const dir = V.kind === 'f' ? 1 : -1, pD = AN.profondeur;
    // direction de la marche a l'ecran : lat = part laterale (signee, repere du dessin), dep = part en profondeur
    const lat0 = clamp(o.latF || 0, -0.8, 0.8), dep = Math.sqrt(1 - lat0 * lat0), lat = lat0 * AN.latFace;
    const liftF = (z ? AN.zLeveFace : lerp(AN.leveFace, AN.leveFaceCourse, runK)) * amt * (1 - 0.4 * ck);
    const legsF = [gaitLeg(o.u, D, stroke, liftF, runK, 1), gaitLeg(o.u + 0.5, D, stroke, liftF, runK, z ? 1 - AN.zBoite * (o.limp || 0.5) : 1)];
    // le bassin se balance vers la jambe d'appui, les epaules repondent aux bras
    const sway = Math.sin(Math.PI * 2 * o.u) * (z ? AN.zRoulis : AN.roulis * (1 + runK)) * amt;
    V.body.rotation.z = sway * 0.6 * dir; V.body.position.x = V.hip0.x - sway * 0.25 + 0;
    // un point (x lateral, f en avant, y en haut) vu a l'ecran
    const scr = (x, f, y) => [x + f * lat, y - dir * f * dep * pD];
    const setBone = (g, x0, y0, x1, y1, rest, len, sc) => {
      let vx = x1 - x0, vy = y1 - y0; if (vy > -0.22 * len) vy = -0.22 * len; // jamais retourne : un os vu de bout reste court
      g.position.x = x0; g.position.y = y0;
      g.rotation.z = Math.atan2(vy, vx) - rest;
      g.scale.set(sc, Math.hypot(vx, vy) / len, 1);
      return [x0 + vx, y0 + vy];
    };
    for (let i = 0; i < V.legs.length; i++) {
      const G = legsF[i], Lg = V.legs[i];
      const hx = Lg.H0.x - sway * 0.25, hyy = Lg.H0.y + hy;
      const fy = Lg.A0.y + G.y + (G.s >= 0 ? Math.max(0, Math.sin(G.td)) * 0.035 : 0), fx = G.x;
      if (!Lg.kneeG) { // ancien decoupage (jambe d'un seul morceau)
        const [ax, ay] = scr(Lg.A0.x, fx, fy);
        Lg.hipG.position.set(hx, hyy, Lg.hipG.position.z);
        Lg.hipG.scale.y = clamp((hyy - ay) / (Lg.H0.y - Lg.A0.y), 0.5, 1.25);
        Lg.ankG.position.set(ax, ay, 0);
        continue;
      }
      // genou : IK a deux os dans le plan de la marche, le genou part en avant
      let dF = fx, dY = fy - hyy, d = Math.hypot(dF, dY);
      const mx = (Lg.L1 + Lg.L2) * 0.999; if (d > mx) { dF *= mx / d; dY *= mx / d; d = mx; }
      const th = Math.atan2(dY, dF), al = Math.acos(clamp((Lg.L1 * Lg.L1 + d * d - Lg.L2 * Lg.L2) / (2 * Lg.L1 * d), -1, 1));
      const kf = Math.cos(th + al) * Lg.L1, ky = hyy + Math.sin(th + al) * Lg.L1;
      const kx0 = lerp(Lg.H0.x, Lg.A0.x, Lg.L1 / (Lg.L1 + Lg.L2)) - sway * 0.2;
      const [Kx, Ky] = scr(kx0, kf, ky), [Ax, Ay] = scr(Lg.A0.x - sway * 0.1, dF, hyy + dY);
      const gk = 1 + dir * kf * AN.grossit, ga = 1 + dir * dF * AN.grossit;
      setBone(Lg.hipG, hx, hyy, Kx, Ky, Lg.r1, Lg.l1, gk);
      const [ex, ey] = setBone(Lg.kneeG, Kx, Ky, Ax, Ay, Lg.r2, Lg.l2, (gk + ga) / 2);
      // pied : plus gros vers la camera ; de dos, la semelle du pied qui se leve passe devant le tibia
      const up = G.s < 0 ? Math.sin(Math.PI * G.f) : 0;
      Lg.ankG.position.set(ex, ey, dir < 0 && up > 0.15 ? 2 * RZ : 0);
      Lg.ankG.rotation.z = 0;
      Lg.ankG.scale.set(ga, ga * (1 - 0.22 * up - (G.s >= 0 ? Math.max(0, G.td) * 0.15 : 0)), 1);
    }
    V.hands.forEach((h, i) => { // la main suit la jambe opposee : en avant elle vient vers la camera (face), part derriere le corps sinon
      const ud = h.userData; if (ud.x0 === undefined) { ud.x0 = h.position.x; ud.y0 = h.position.y; }
      const xo = stroke > 1e-4 ? clamp(legsG[1 - i].x / (stroke * 0.5), -1, 1) : 0;
      const a = xo * lerp(AN.brasFace, AN.brasFaceCourse, runK) * amt, R0 = 0.4;
      const f = R0 * Math.sin(a), up = R0 * (1 - Math.cos(a)) + 0.06 * runK * amt;
      const dx = f * lat * 0.2, dy = up - dir * f * dep * pD; // main sans bras dessine : elle reste collee a la manche (peu de lateral)
      h.position.set(ud.x0 + dx, ud.y0 + dy + Math.sin(t * AN.respireVit) * 0.004, dir * f < -0.04 ? -5 * RZ : 0);
      const g = 1 + dir * f * AN.grossit * 1.3; h.scale.set(g, g * (1 - 0.25 * Math.abs(Math.sin(a))), 1);
    });
  }
  return { hy, amt };
}
// poussiere : petits nuages dessines au sol (course, depart, arret, demi-tour)
const PUFF = [];
const PUFF_TX = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  for (let i = 0; i < 5; i++) { const g = x.createRadialGradient(20 + i * 6, 34 - (i % 2) * 8, 2, 20 + i * 6, 34 - (i % 2) * 8, 16); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
})();
for (let i = 0; i < 24; i++) {
  const s = new T.Sprite(new T.SpriteMaterial({ map: PUFF_TX, color: 0x9a8e78, transparent: true, opacity: 0, depthWrite: false }));
  s.visible = false; s.renderOrder = 2; scene.add(s); PUFF.push({ s, life: 0, max: 1, vx: 0, vz: 0 });
}
let puffI = 0;
function puff(x, z, n, dir, big) {
  if (!AN.poussiere) return;
  for (let i = 0; i < n; i++) {
    const d = PUFF[puffI++ % PUFF.length], a = Math.random() * TAU, sp = 0.25 + Math.random() * 0.35;
    d.life = d.max = 0.45 + Math.random() * 0.3 + (big ? 0.2 : 0);
    d.vx = Math.cos(a) * sp * 0.6 - (dir ? dir.x : 0) * 0.7; d.vz = Math.sin(a) * sp * 0.6 - (dir ? dir.z : 0) * 0.7;
    d.s.position.set(x + Math.cos(a) * 0.12, 0.1, z + Math.sin(a) * 0.12); d.s.visible = true; d.big = big ? 1.4 : 1;
  }
}
function updPuff(dt) {
  for (const d of PUFF) {
    if (d.life <= 0) continue;
    d.life -= dt; if (d.life <= 0) { d.s.visible = false; continue; }
    const k = 1 - d.life / d.max;
    d.s.position.x += d.vx * dt; d.s.position.z += d.vz * dt; d.s.position.y += dt * 0.18; d.vx *= 0.93; d.vz *= 0.93;
    const sc = (0.16 + 0.42 * Math.sqrt(k)) * d.big; d.s.scale.set(sc, sc * 0.7, 1);
    d.s.material.opacity = 0.42 * (1 - k) * Math.min(1, k * 6);
  }
}

function actor(name, H, shW, own) {
  const root = new T.Group(); scene.add(root);
  const S = standee(name, H, root, own); S.root = root;
  S.sh = blob(shW, shW * 0.62, undefined, root);
  return S;
}
function hideRig(root, keep) { root.traverse(c => { if (c.isMesh || c.isSprite) { // sprites aussi : la lueur de la lampe du corps 3D cache clignotait derriere le dessin
  c.visible = false; c.castShadow = false; } }); if (keep) for (const k of keep) k.traverse(c => { c.visible = true; }); }
let PA = null;
if (HAS('d_survivant_0')) {
  hideRig(P.root, [P.beam]);
  PA = actor('d_survivant_0', 1.78, 0.95);
  makeRig(PA, ['s8', 's4', 's0'], 1.78);
}
// >>> PERSO EN BLOCS
// ---------------------------------------------------------------- PERSO EN BLOCS (meme methode que la voiture et la station)
// Chaque piece du corps est un volume taille dans ses dessins (face + profil + dos), articule et anime par le code.
// Les armes sont des pieces a part, accrochees a la main droite et interchangeables (couteau, batte, pistolet).
// (insere dans jeu.js par outils/inserer_perso.py : utilise bloc(), blob(), ST, P, PA, step, fouleeDe...)
function makePerso(ST, local, teinte) { // ST : etat du joueur anime ; local : controle les boutons ; teinte : couleur de veste du partenaire
  if (PERSO_V !== 'blocs') return null; // version choisie au lancement : '2d' = sprites (marche 8 images), 'blocs' = ce perso
  const HAUTS = [];
  if (!HAS('pp_torse_f') || !HAS('pp_tete_f')) return null;
  const R = { // reglages a chaud : window.PERSO.R.xxx
    hanche: 0.97, cuisse: 0.44, tibia: 0.42, cheville: 0.1,
    epaule: 1.365, epauleX: 0.226, bras: 0.275, avb: 0.27,
    taille: 1.18, rim: 0.3, // taille du perso, liseré de lumiere froide sur la silhouette (lisible de haut, sur la route sombre)
  };
  const RIMU = { value: R.rim };
  const JEAN = [0.2, 0.245, 0.37], BANDE = [0.74, 0.66, 0.54]; // jean bleu fonce ; bandages des avant-bras moins clairs
  const J = (parent, x, y, z) => { const g = new T.Group(); g.position.set(x || 0, y || 0, z || 0); parent.add(g); return g; };
  const pp = n => 'pp_' + n;
  // --- volume ARRONDI : chaque rangee est une super-ellipse taillee dans la face et le profil ;
  // les dessins (face / profil / dos) sont projetes et fondus selon l'orientation de la surface :
  // de trois quarts on voit le visage qui tourne, plus deux visages colles sur une boite.
  function rondMat(tF, tS, tR, bF, bS, bR, dm, vm, o) {
    o = o || {};
    const m = new T.MeshLambertMaterial({ emissive: 0xffffff, emissiveIntensity: SPR_EMI * (o.emi === undefined ? 1 : o.emi), side: T.DoubleSide });
    if (o.tint) { m.color.setRGB(...o.tint); m.emissive.setRGB(...o.tint); } // teinte du tissu (pantalon fonce, manches accordees a la veste)
    const rim = RIMU;
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, { tF: { value: tF }, tS: { value: tS }, tR: { value: tR }, bF: { value: bF }, bS: { value: bS }, bR: { value: bR }, dm: { value: dm }, vm: { value: vm || 0 }, rimK: rim });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP; varying vec3 vON; varying vec3 vOV;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = transformed; vON = objectNormal; vOV = transpose(mat3(modelMatrix)) * (cameraPosition - (modelMatrix * vec4(transformed, 1.0)).xyz);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vOP; varying vec3 vON; varying vec3 vOV; uniform float vm; uniform sampler2D tF; uniform sampler2D tS; uniform sampler2D tR; uniform vec4 bF; uniform vec4 bS; uniform vec4 bR; uniform vec3 dm; uniform float rimK;
vec4 pj(sampler2D t, vec4 b, float u, float y) { return texture2D(t, vec2(b.x + clamp(u, 0.0, 1.0) * b.y, b.z + clamp(y, 0.0, 1.0) * b.w)); }`)
        .replace('#include <map_fragment>', `vec3 nn = normalize(vON); float yb = vOP.y / dm.y;
  vec3 w = pow(abs(nn), vec3(3.0)); float wz = w.z + 0.5 * w.y; float sz = nn.z;
  if (vm > 0.5) { vec3 d = normalize(vOV); w = pow(abs(d), vec3(8.0)) * (pow(abs(nn), vec3(2.0)) + 0.02); wz = w.z + 0.3 * pow(abs(nn.y), 2.0) * pow(abs(d.z), 8.0); sz = d.z; } // tete : le dessin suit le regard, mais seulement sur les faces tournees vers lui (pas de trainees de biais)
  float ik = vm > 0.5 ? 0.9 : 1.0; // tete : on reste en dedans du trait de contour (sinon il s'etire sur les bords vus de biais)
  vec4 cz = sz >= 0.0 ? pj(tF, bF, vOP.x / dm.x * ik + 0.5, yb) : pj(tR, bR, 0.5 - vOP.x / dm.x * ik, yb);
  vec4 cs = pj(tS, bS, vOP.z / dm.z * ik + 0.5, yb);
  vec4 texC = (cz * wz + cs * w.x) / (wz + w.x + 1e-5);
  diffuseColor *= texC;`)
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= texC.rgb; { float fr = 1.0 - abs(dot(normalize(vON), normalize(vOV))); totalEmissiveRadiance += vec3(0.55, 0.68, 0.85) * pow(fr, 4.0) * rimK * texC.a; } // lisere froid');
    };
    m.customProgramCacheKey = () => 'perso-rond';
    return m;
  }
  function reteindre(m, couleur) { // remplace la couleur du dessin en gardant ses traits (une multiplication ne rend pas bleu un sac orange)
    const avant = m.onBeforeCompile, c = new T.Color(couleur);
    m.onBeforeCompile = sh => {
      avant(sh); sh.uniforms.teinteK = { value: c };
      sh.fragmentShader = 'uniform vec3 teinteK;\n' + sh.fragmentShader.replace('diffuseColor *= texC;', 'texC.rgb = mix(texC.rgb, teinteK * (dot(texC.rgb, vec3(0.3, 0.59, 0.11)) * 2.6 + 0.02), 0.88); diffuseColor *= texC;');
    };
    m.customProgramCacheKey = () => 'perso-rond-teint';
    m.needsUpdate = true;
  }
  function rondBuild(g, o, Pf, Ps, Pr) {
    const Bf = bboxOf(Pf, 0, 1), Bs = bboxOf(Ps, 0, 1), Br = bboxOf(Pr, 0, 1);
    const H = o.H, W = o.W || H * (Bf.x1 - Bf.x0) / (Bf.y1 - Bf.y0), D = o.D || H * (Bs.x1 - Bs.x0) / (Bs.y1 - Bs.y0);
    const N = o.rows || 30, M = o.seg || 28, p = 2 / (o.sq || 2.6), rows = [];
    for (let i = 0; i <= N; i++) {
      const v = i / N, f = rowSpan(Pf, Bf, v), s = rowSpan(Ps, Bs, v);
      if (!f || !s) continue;
      rows.push({ y: v * H, cx: ((f[0] + f[1]) / 2 - 0.5) * W, rx: (f[1] - f[0]) / 2 * W, cz: ((s[0] + s[1]) / 2 - 0.5) * D, rz: (s[1] - s[0]) / 2 * D });
    }
    if (rows.length < 2) return;
    ['cx', 'rx', 'cz', 'rz'].forEach(k => med3(rows, k));
    // bouts arrondis : la premiere et la derniere rangee se referment un peu (pas de couvercle plat sec)
    const pos = [], idx = [], ring = (r, sc) => { const b = pos.length / 3; for (let j = 0; j < M; j++) { const a = j / M * Math.PI * 2, s = Math.sin(a), c = Math.cos(a); pos.push(r.cx + r.rx * sc * Math.sign(s) * Math.pow(Math.abs(s), p), r.y, r.cz + r.rz * sc * Math.sign(c) * Math.pow(Math.abs(c), p)); } return b; };
    const R0 = rows[0], RN = rows[rows.length - 1], ins = Math.min(0.02, H * 0.04);
    const all = [Object.assign({}, R0, { y: R0.y }), ...rows.slice(1, -1), Object.assign({}, RN)];
    const bases = all.map(r => ring(r, 1));
    const bot = ring(Object.assign({}, R0, { y: R0.y + 0.0 }), 0.6), top = ring(Object.assign({}, RN, { y: RN.y + ins * 0.5 }), 0.55);
    const strip = (b0, b1) => { for (let j = 0; j < M; j++) { const j1 = (j + 1) % M; idx.push(b0 + j, b0 + j1, b1 + j1, b0 + j, b1 + j1, b1 + j); } };
    for (let i = 0; i < bases.length - 1; i++) strip(bases[i], bases[i + 1]);
    strip(bases[bases.length - 1], top);
    const cB = pos.length / 3; pos.push(R0.cx, R0.y, R0.cz); const cT = cB + 1; pos.push(RN.cx, RN.y + ins, RN.cz);
    for (let j = 0; j < M; j++) { const j1 = (j + 1) % M; idx.push(top + j, top + j1, cT, bot + j1, bot + j, cB); }
    strip(bot, bases[0]); // petite collerette du bas (normales vers le bas)
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const bx = (P, B) => new T.Vector4(B.x0 / P.w, (B.x1 - B.x0) / P.w, 1 - B.y1 / P.h, (B.y1 - B.y0) / P.h);
    const mat = rondMat(filledTex(o.front, Pf), filledTex(o.side, Ps), filledTex(o.rear || o.front, Pr), bx(Pf, Bf), bx(Ps, Bs), bx(Pr, Br), new T.Vector3(W, H, D), o.vue ? 1 : 0, o);
    const m = new T.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; g.add(m);
    g.userData.mesh = m; g.userData.dims = { W, H, D };
  }
  function rond(o, parent) {
    const g = new T.Group(); parent.add(g);
    const names = [...new Set([o.front, o.side, o.rear].filter(Boolean))];
    if (!names.every(HAS)) return g;
    const Ps = {}; let left = names.length;
    names.forEach(n => pixOf(n, P => { Ps[n] = P; if (--left === 0) rondBuild(g, o, Ps[o.front], Ps[o.side], o.rear ? Ps[o.rear] : Ps[o.front]); }));
    return g;
  }
  const B = (parent, f, s, r, H, o) => s ? rond(Object.assign({ front: pp(f), side: pp(s), rear: r && pp(r), H }, o || {}), parent)
    : bloc(Object.assign({ front: pp(f), H, cut: true, rows: 30 }, o || {}), parent, 0, 0, 0);
  const root = new T.Group(); scene.add(root);
  const sh = blob(0.9, 0.62, 0.55, root);
  const body = J(root);
  const hips = J(body, 0, R.hanche, 0);
  const spine = J(hips, 0, 0.02, 0);
  const torso = B(spine, 'torse_f', 'torse_p', 'torse_d', 0.62, { W: 0.47, D: 0.28 }); torso.position.y = -0.12; HAUTS.push(torso);
  const neck = J(spine, 0, 0.47, 0.0);
  const head = B(neck, 'tete_f', 'tete_p', 'tete_d', 0.37, { W: 0.31, D: 0.38, vue: true, sq: 2.2 }); head.position.set(0, -0.07, 0.01);
  const sac = HAS('pp_sac_d') ? B(spine, 'sac_d', 'sac_p', 'sac_f', 0.58, { W: 0.42, D: 0.25 }) : J(spine); sac.position.set(0, -0.02, -0.17); sac.rotation.y = Math.PI;
  // jambes : 0 = gauche (+x), 1 = droite (-x)
  const legs = [1, -1].map(sd => {
    const hip = J(hips, 0.1 * sd, -0.02, 0);
    const th = B(hip, 'cuisse_f', 'cuisse_p', null, R.cuisse + 0.04, { W: 0.19, D: 0.21, tint: JEAN, emi: 0.25 }); th.position.y = -R.cuisse - 0.02;
    const knee = J(hip, 0, -R.cuisse, 0);
    const sh_ = B(knee, 'tibia_f', 'tibia_p', null, R.tibia + 0.03, { W: 0.16, D: 0.17, tint: JEAN, emi: 0.25 }); sh_.position.y = -R.tibia - 0.01;
    const ank = J(knee, 0, -R.tibia, 0);
    const boot = B(ank, 'botte_f', 'botte_p', null, 0.17, { W: 0.14 }); boot.position.set(0, -R.cheville, 0.045);
    if (sd < 0) { th.scale.x = sh_.scale.x = boot.scale.x = -1; }
    return { hip, knee, ank, sd };
  });
  // bras : 0 = gauche (+x), 1 = droit (-x, porte l'arme)
  const arms = [1, -1].map(sd => {
    const shJ = J(spine, R.epauleX * sd, R.epaule - R.hanche - 0.02, -0.01);
    const up = B(shJ, 'bras_f', 'bras_p', null, R.bras + 0.025, { W: 0.14, D: 0.15, sq: 2.15, emi: 0.7 }); up.position.y = -R.bras - 0.015; HAUTS.push(up);
    const el = J(shJ, 0, -R.bras, 0);
    const fo = B(el, 'avb_f', 'avb_p', null, R.avb + 0.02, { W: 0.115, D: 0.125, sq: 2.15, tint: BANDE, emi: 0.4 }); fo.position.y = -R.avb - 0.01;
    const wr = J(el, 0, -R.avb, 0);
    const hand = B(wr, 'main_f', 'main_p', null, 0.12); hand.position.y = -0.12;
    const grip = J(wr, 0, -0.065, 0.0);
    if (sd < 0) { up.scale.x = fo.scale.x = hand.scale.x = -1; }
    return { sh: shJ, el, wr, grip, sd };
  });
  // armes tenues dans le poing : couteau et batte en travers de la paume (perpendiculaires a l'avant-bras, vers z+ du poignet :
  // lame / batte vers le haut quand l'avant-bras est leve devant) ; pistolet : canon dans l'axe de l'avant-bras, crosse sous le poing
  const WDEF = [
    { n: 'couteau', H: 0.34, gp: 0.3, z: 0, rx: Math.PI / 2 },
    { n: 'batte', H: 0.82, gp: 0.2, z: 0, rx: Math.PI / 2 },
    { n: 'pistolet', H: 0.24, gp: 0.22, z: 0.05, rx: Math.PI },
  ];
  const weapons = WDEF.map(w => {
    const g = J(arms[1].grip); g.rotation.x = w.rx;
    const b = HAS(pp(w.n + '_h')) ? B(g, w.n + '_h', w.n + '_p', null, w.H, { rows: 40 }) : new T.Group();
    b.position.set(0, -w.gp * w.H, -w.z);
    g.visible = false; return Object.assign({ g, b }, w);
  });
  // eclair du pistolet
  const flash = new T.PointLight(0xffc070, 0, 4, 2); root.add(flash);
  const fc = document.createElement('canvas'); fc.width = fc.height = 64;
  { const x = fc.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,250,220,1)'); gr.addColorStop(0.3, 'rgba(255,190,80,0.9)'); gr.addColorStop(1, 'rgba(255,120,20,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); }
  const fs = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(fc), blending: T.AdditiveBlending, depthWrite: false, transparent: true }));
  fs.visible = false; scene.add(fs);

  const S = { w: 0, atk: null, sw: null, run: 0, walk: 0, t: 0, lean: 0, twist: 0, pyaw: null, turn: 0, combo: 0, fin: -9, hs: 0, vise: 0, ik: 0 };
  weapons[0].g.visible = true;
  const sm = x => x * x * (3 - 2 * x);
  // poses cles [epaule x, epaule z, coude, poignet, buste y, buste x, jambe av] interpolees ; null = la pose de garde de l'arme
  function keys(K, t, G) {
    const at = i => K[i][1] || [G[0], G[1], G[2], G[3], 0, 0, 0];
    if (t <= K[0][0]) return at(0);
    for (let i = 0; i < K.length - 1; i++) if (t < K[i + 1][0]) { const a = at(i), b = at(i + 1), k = sm((t - K[i][0]) / (K[i + 1][0] - K[i][0])); return a.map((v, j) => v + (b[j] - v) * k); }
    return at(K.length - 1);
  }
  // garde (bras droit, absolue) : couteau leve devant la hanche, lame en haut ; batte debout pres de l'epaule, a deux mains ;
  // pistolet canon bas a deux mains, qui remonte en visee quand il tire
  const GARDE = { couteau: [-0.2, 0.1, -1.05, -0.1], batte: [-0.25, 0.2, -1.95, -0.35], pistolet: [-0.45, 0.05, -0.55, 0.05] };
  const VISEE = [-1.12, -0.5, -0.75, 0.25];
  // coups : d = duree, c = contact (cale sur les delais de js/zombies.js), l = moment ou un nouveau coup peut partir (enchainement)
  // chaque arme a plusieurs coups qui s'enchainent si on relance vite : elan (anticipation), coup, suivi, retour en garde
  const ATK = {
    couteau: { d: 0.5, c: 0.22, l: 0.34, V: [
      [[0, null], [0.12, [0.4, 0.15, -1.95, 0.9, -0.45, -0.02, 0.05]], [0.22, [-1.45, -0.05, -0.12, 1.35, 0.35, 0.16, 0.32]], [0.31, [-1.38, -0.05, -0.2, 1.3, 0.32, 0.15, 0.3]], [0.5, null]], // estoc
      [[0, null], [0.12, [-1.3, -0.85, -1.3, 0.7, 0.55, 0.05, 0.08]], [0.22, [-1.4, 0.55, -0.25, 1.0, -0.35, 0.12, 0.28]], [0.32, [-1.25, 0.85, -0.35, 0.9, -0.5, 0.1, 0.25]], [0.5, null]], // revers
      [[0, null], [0.13, [-2.7, 0.25, -1.3, 1.5, -0.2, -0.12, 0.05]], [0.22, [-1.05, 0, -0.35, 1.45, 0.2, 0.3, 0.38]], [0.32, [-0.9, 0, -0.45, 1.4, 0.2, 0.32, 0.36]], [0.5, null]], // plante
    ] },
    batte: { d: 0.75, c: 0.33, l: 0.52, V: [
      [[0, null], [0.2, [-0.75, 0.55, -1.7, -0.7, -0.85, -0.06, 0.02]], [0.33, [-1.45, -0.15, -0.2, 1.25, 0.55, 0.12, 0.34]], [0.5, [-1.35, -0.75, -0.55, 1.05, 1.0, 0.1, 0.3]], [0.75, null]], // grand swing
      [[0, null], [0.2, [-1.35, -0.8, -0.9, 0.9, 0.95, 0, 0.04]], [0.33, [-1.45, 0.45, -0.25, 1.25, -0.4, 0.12, 0.32]], [0.5, [-1.2, 0.85, -0.5, 1.0, -0.75, 0.08, 0.28]], [0.75, null]], // revers
      [[0, null], [0.22, [-2.9, 0.15, -1.5, -0.2, -0.25, -0.18, 0.02]], [0.33, [-1.1, 0, -0.3, 1.35, 0.1, 0.42, 0.4]], [0.5, [-0.95, 0, -0.4, 1.3, 0.1, 0.45, 0.4]], [0.75, null]], // frappe de haut
    ] },
    pistolet: { d: 0.5, c: 0.17, l: 0.3, V: [
      [[0, null], [0.12, [...VISEE, 0.15, -0.02, 0.08]], [0.17, [...VISEE, 0.15, -0.02, 0.08]], [0.2, [-1.2, -0.48, -0.85, 0.08, 0.2, -0.07, 0.08]], [0.32, [...VISEE, 0.15, -0.02, 0.08]], [0.5, [...VISEE, 0.15, -0.02, 0.08]]],
    ] },
  };
  // possession : on part avec le couteau ; la batte et le pistolet se trouvent en fouillant (js/armes.js)
  const aMoi = i => !local || !ZR.armes || ZR.armes.possede(ZR.moi, WDEF[i].n);
  const nArmes = () => WDEF.reduce((n, w, i) => n + (aMoi(i) ? 1 : 0), 0);
  function attack() {
    const a = S.atk, A = a && ATK[a.n];
    if (S.sw || (a && a.t < A.l)) return;
    const n = weapons[S.w].n, nV = ATK[n].V.length;
    S.combo = a || (S.t - S.fin < 0.45 && S.dern === n) ? (S.combo + 1) % nV : 0;
    S.dern = n; S.atk = { t: 0, n, v: S.combo, fired: false }; S.hs = 0;
    if (n === 'pistolet') S.vise = 1.6;
  }
  const pret = () => !S.sw && (!S.atk || S.atk.t >= ATK[S.atk.n].l);
  function impact(fort) { if (S.atk && S.atk.n !== 'pistolet' && S.atk.t < ATK[S.atk.n].c + 0.2) S.hs = fort ? 0.09 : 0.06; } // arret sur image du bras au contact
  function setWeapon(i) { i = ((i % 3) + 3) % 3; if (!aMoi(i)) i = 0; if (i === S.w || S.sw) return; S.sw = { t: 0, to: i, done: false }; S.atk = null; }
  function armeSuivante() { for (let k = 1; k <= 3; k++) if (aMoi((S.w + k) % 3)) return setWeapon((S.w + k) % 3); }
  if (local) window.addEventListener('keydown', e => {
    if (e.target && e.target.tagName === 'INPUT') return;
    if (e.code === 'KeyX' || e.code === 'Tab') { e.preventDefault(); armeSuivante(); }
    if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') setWeapon(+e.code.slice(5) - 1);
    if (e.code === 'KeyF') attack();
  });
  // bouton tactile : changer d'arme (au clavier : X, Tab, 1 2 3), seulement quand on en a plusieurs ; attaquer = bouton d'action (ou F)
  document.body.classList.add('perso-blocs');
  const bW = local ? document.getElementById('btnArme') : null, NOMS = ['Couteau', 'Batte', 'Pistolet'];
  if (bW) { bW.hidden = nArmes() < 2; bW.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); armeSuivante(); }); }
  // bras en IK a deux os : la paume (bout de l'avant-bras + 6,5 cm) va sur un point du monde ; pole = ou pointe le coude (repere du buste)
  const _t = new T.Vector3(), _p = new T.Vector3(), _u = new T.Vector3(), _x = new T.Vector3(), _y = new T.Vector3(), _z = new T.Vector3(), _d = new T.Vector3(), _m = new T.Matrix4(), _q = new T.Quaternion();
  function ik(Ar, pt, pole, k) {
    if (!(k > 0.001)) return;
    root.updateMatrixWorld(true);
    _t.copy(pt); spine.worldToLocal(_t); _t.sub(Ar.sh.position);
    const L1 = R.bras, L2 = R.avb + 0.065;
    const d = clamp(_t.length(), 0.08, (L1 + L2) * 0.995); _d.copy(_t).normalize();
    const al = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
    const bend = Math.PI - Math.acos(clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1));
    _p.copy(pole).addScaledVector(_d, -pole.dot(_d)).normalize();
    _u.copy(_d).multiplyScalar(Math.cos(al)).addScaledVector(_p, Math.sin(al)); // le bras
    _z.copy(_d).addScaledVector(_u, -_d.dot(_u)).normalize(); // cote ou se plie l'avant-bras
    _y.copy(_u).negate(); _x.crossVectors(_y, _z);
    _m.makeBasis(_x, _y, _z); _q.setFromRotationMatrix(_m);
    Ar.sh.quaternion.slerp(_q, Math.min(1, k));
    Ar.el.rotation.set(lerp(Ar.el.rotation.x, -bend, Math.min(1, k)), 0, Ar.el.rotation.z * (1 - Math.min(1, k)));
  }
  const POLE_G = new T.Vector3(0.75, -0.6, -0.35), POLE_D = new T.Vector3(-0.75, -0.55, -0.4), _w = new T.Vector3();

  // assassinat par derriere (temps de l'action 'tuer') : la main gauche baillonne, le couteau s'arme a la hanche,
  // se plante dans le cou (t = 0,5 : arret sur image), on maintient pendant qu'il s'affaisse, puis on relache
  const _h = new T.Vector3(), _f = new T.Vector3(), _r = new T.Vector3();
  function assassinat(A) {
    const t = A.t, Z = A.Z, Ar = arms[1];
    const grab = sm(clamp((t - 0.12) / 0.2, 0, 1)) * (1 - sm(clamp((t - 1.35) / 0.4, 0, 1)));
    const draw = sm(clamp((t - 0.18) / 0.22, 0, 1)), thrust = sm(clamp((t - 0.42) / 0.08, 0, 1)), rel = sm(clamp((t - 1.3) / 0.45, 0, 1));
    const G = GARDE.couteau, ARME = [0.55, 0.25, -2.05, 1.25];
    const v = G.map((x, j) => lerp(lerp(x, ARME[j], draw), x, rel));
    Ar.sh.rotation.set(v[0], 0, -v[1]); Ar.el.rotation.set(v[2], 0, 0); Ar.wr.rotation.set(v[3], 0, 0);
    spine.rotation.x += 0.25 * grab; spine.rotation.y += (-0.3 * draw + 0.45 * thrust) * (1 - rel);
    hips.position.y -= 0.05 * grab;
    legs[0].hip.rotation.x -= 0.3 * grab; legs[0].knee.rotation.x += 0.25 * grab; // jambe avancee, en appui
    const zh = Z && Z.rig && Z.rig.head; if (!zh) return;
    root.updateMatrixWorld(true); zh.getWorldPosition(_h);
    _f.set(Math.sin(Z.yaw), 0, Math.cos(Z.yaw)); _r.set(-_f.z, 0, _f.x); // devant et droite du Cendreux
    _w.copy(_h).addScaledVector(_f, 0.1); _w.y -= 0.02; // main gauche sur la bouche
    ik(arms[0], _w, POLE_G, grab); arms[0].wr.rotation.set(-0.2 * grab, 0, 0);
    const k = thrust * (1 - rel); // main droite : la lame entre dans le cou par l'arriere, cote droit
    if (k > 0) { _w.copy(_h).addScaledVector(_r, 0.13).addScaledVector(_f, -0.16); _w.y -= 0.14; ik(Ar, _w, POLE_D, k); Ar.wr.rotation.set(lerp(v[3], 1.3 + (t < 0.95 ? Math.sin(t * 34) * 0.05 : 0), k), 0, 0); }
  }

  function update(dt) {
    if (PA) PA.root.visible = false;
    root.visible = !ST.cache;
    if (teinte) for (const g of [...HAUTS, sac]) { const m = g.userData.mesh; if (m && !m.userData.teint) { m.userData.teint = true; reteindre(m.material, teinte); } } // partenaire : veste, manches et sac d'une autre couleur
    if (bW) { const n = S.sw ? S.sw.to : S.w; if (bW.dataset.w !== String(n)) { bW.dataset.w = String(n); bW.textContent = NOMS[n]; } const h = nArmes() < 2; if (bW.hidden !== h) bW.hidden = h; }
    root.position.copy(ST.pos); root.rotation.y = ST.yaw; root.scale.setScalar(R.taille); RIMU.value = R.rim;
    const A = ST.action, sp = ST.realSp, ck = ST.crouchK;
    // virage : petite inclinaison dans le tournant
    if (S.pyaw === null) S.pyaw = ST.yaw;
    const dy = Math.atan2(Math.sin(ST.yaw - S.pyaw), Math.cos(ST.yaw - S.pyaw)); S.pyaw = ST.yaw;
    S.turn = lerp(S.turn, dt > 0 ? clamp(dy / dt, -6, 6) : 0, 1 - Math.exp(-dt * 8));
    const moving = sp > 0.12 && !A;
    S.walk = lerp(S.walk, moving ? clamp(sp / 1.2, 0, 1) : 0, 1 - Math.exp(-dt * 10));
    S.run = lerp(S.run, moving ? smooth01(2.2, 3.6, sp) : 0, 1 - Math.exp(-dt * 6));
    S.t += dt;
    const ph = ST.phase, W = S.walk, Rn = S.run;
    const fl = fouleeDe(Math.max(sp, 0.6), ck), Lg = R.cuisse + R.tibia;
    const amp = Math.asin(clamp(fl / (4 * Lg), 0, 0.72)) * W;
    // --- jambes
    let lowest = 0; const hipA = [], kneeA = [];
    legs.forEach((L, i) => {
      const f = ph + i * Math.PI, s = Math.sin(f), c = Math.cos(f);
      const swing = Math.max(0, c); // jambe en l'air (de l'arriere vers l'avant)
      let h = -s * amp * (1 + 0.25 * Rn) - 0.12 * Rn * W;
      let k = swing * (0.55 + 1.1 * Rn) * W + (0.06 + 0.25 * Rn) * W * Math.max(0, -c) * 0.6;
      h -= ck * 0.95; k += ck * 1.55; // accroupi
      hipA.push(h); kneeA.push(k);
      L.hip.rotation.x = h; L.knee.rotation.x = k;
      L.ank.rotation.x = -(h + k) * 0.85 + (s < 0 ? -s * 0.35 * W * (1 - swing) : 0) - ck * 0.25;
      L.hip.rotation.z = 0.04 * L.sd;
    });
    // bassin : le pied le plus bas touche le sol
    legs.forEach((L, i) => { const y = R.cuisse * Math.cos(hipA[i]) + R.tibia * Math.cos(hipA[i] + kneeA[i]); if (y > lowest) lowest = y; });
    const breathe = Math.sin(S.t * 1.9) * 0.012 * (1 - W);
    hips.position.y = lowest + R.cheville - 0.012 + Math.abs(Math.sin(ph)) * 0.035 * Rn * 0 + breathe * 0.3;
    hips.position.x = Math.sin(S.t * 0.8) * 0.012 * (1 - W);
    hips.rotation.y = Math.sin(ph) * (0.1 + 0.1 * Rn) * W;
    hips.rotation.z = Math.cos(ph) * 0.035 * W - S.turn * 0.025;
    // --- buste
    let lean = 0.04 * W + 0.24 * Rn + ck * 0.32, twist = -Math.sin(ph) * (0.14 + 0.08 * Rn) * W;
    spine.rotation.set(lean + breathe, twist - hips.rotation.y, -hips.rotation.z * 0.6);
    neck.rotation.set(-lean * 0.55 + Math.sin(S.t * 0.5) * 0.02 * (1 - W), -twist * 0.6, 0);
    // --- bras
    S.vise = Math.max(0, S.vise - dt);
    const nW = weapons[S.w].n, vk = nW === 'pistolet' ? sm(clamp(S.vise / 0.35, 0, 1)) : 0;
    const g = nW === 'pistolet' ? GARDE.pistolet.map((v, j) => lerp(v, VISEE[j], vk)) : GARDE[nW];
    arms.forEach((Ar, i) => {
      const f = ph + (i === 0 ? Math.PI : 0) + Math.PI; // bras oppose a la jambe
      const s = Math.sin(f);
      const aAmp = (0.28 + 0.5 * Rn) * W;
      // repos : bras souples qui balancent un peu, coude plie, main qui pend ; le coude suit avec un temps de retard
      const ib = (1 - W), sw = S.t * 1.25 + i * 1.9;
      let ex = -s * aAmp + Math.sin(sw) * 0.05 * ib;
      let ez = 0.085 * Ar.sd * -1 + 0.04 * Rn * -Ar.sd + Math.sin(sw * 0.7) * 0.012 * ib;
      let co = -(0.34 + 0.16 * W + 1.05 * Rn) - Math.max(0, -s) * 0.35 * W + Math.sin(sw - 0.7) * 0.05 * ib;
      let wr = (0.22 + Math.sin(sw - 1.3) * 0.06) * (1 - Rn) + Math.max(0, s) * 0.15 * W;
      if (i === 1) { const gw = 1 - Rn * 0.35 * (1 - vk); ex = ex * (0.35 - 0.3 * vk) + g[0] * gw; ez = ez * 0.5 + g[1]; co = lerp(co, g[2], gw); wr = g[3]; } // l'arme reste en garde, le bras suit un peu la marche
      ex -= ck * 0.3; co -= ck * 0.4;
      Ar.sh.rotation.set(ex, 0, -ez); Ar.el.rotation.set(co, 0, -0.1 * Ar.sd * (1 - Rn)); Ar.wr.rotation.set(wr, 0, 0);
    });
    if (vk > 0) { spine.rotation.y += 0.38 * vk; neck.rotation.y -= 0.32 * vk; }
    // --- coups (enchaines : chaque relance rapide prend le coup suivant de l'arme)
    let deuxM = nW === 'batte' ? 1 : nW === 'pistolet' ? 1 : 0; // main gauche sur l'arme
    if (A && A.type === 'tuer') { deuxM = 0; S.atk = null; if (S.w !== 0) { weapons[S.w].g.visible = false; S.w = 0; weapons[0].g.visible = true; } assassinat(A); }
    else if (S.atk) {
      if (S.hs > 0) S.hs -= dt; else S.atk.t += dt; // arret sur image au contact
      if (S.atk.t >= ATK[S.atk.n].d) { S.atk = null; S.fin = S.t; }
    }
    if (S.atk) {
      const a = S.atk, D = ATK[a.n], v = keys(D.V[a.v % D.V.length], a.t, GARDE[a.n]), Ar = arms[1];
      const tr = sm(clamp((a.t - D.c + 0.03) / 0.06, 0, 1)) * (1 - sm(clamp((a.t - D.c - 0.08) / 0.12, 0, 1))); // trainee de vitesse au contact
      Ar.sh.rotation.set(v[0], 0, -v[1] + 0.06); Ar.el.rotation.set(v[2], 0, 0); Ar.wr.rotation.set(v[3] + tr * 0.12, 0, 0);
      spine.rotation.y += v[4]; spine.rotation.x += v[5]; hips.rotation.y += v[4] * 0.35; neck.rotation.y -= v[4] * 0.45;
      legs[0].hip.rotation.x -= v[6]; legs[0].knee.rotation.x += v[6] * 0.7; legs[1].hip.rotation.x += v[6] * 0.35; legs[1].knee.rotation.x += v[6] * 0.25;
      hips.position.y -= v[6] * 0.07;
      if (a.n === 'couteau') { arms[0].sh.rotation.x += v[5] * 2 - v[4] * 0.5 - 0.25; arms[0].sh.rotation.z += 0.25 * Math.abs(v[4]); arms[0].el.rotation.x -= 0.5 + Math.abs(v[4]) * 0.7; } // bras libre : equilibre et garde
      if (a.n === 'pistolet' && !a.fired && a.t > D.c) { a.fired = true; S.flash = 0.07; }
    }
    if (A && A.type === 'fouiller') {
      deuxM = 0;
      const k = clamp(A.t / 0.3, 0, 1) * (1 - clamp((A.t - 1.3) / 0.3, 0, 1));
      arms[1].sh.rotation.x -= 1.0 * k; arms[1].el.rotation.x -= 0.4 * k; arms[0].sh.rotation.x -= 0.8 * k;
      spine.rotation.x += 0.35 * k;
    }
    // --- changement d'arme : la main passe dans le dos (dans le sac), l'arme change, petit rebond
    if (S.sw) {
      S.sw.t += dt; const t = S.sw.t, k = Math.sin(clamp(t / 0.5, 0, 1) * Math.PI);
      const Ar = arms[1];
      Ar.sh.rotation.x = lerp(Ar.sh.rotation.x, 0.9, k); Ar.sh.rotation.z = lerp(Ar.sh.rotation.z, 0.35, k); Ar.el.rotation.x = lerp(Ar.el.rotation.x, -1.5, k);
      spine.rotation.y -= 0.22 * k; neck.rotation.y -= 0.35 * k;
      if (t > 0.25 && !S.sw.done) { S.sw.done = true; weapons[S.w].g.visible = false; S.w = S.sw.to; weapons[S.w].g.visible = true; }
      if (t >= 0.5) S.sw = null;
      deuxM *= 1 - clamp(t / 0.12, 0, 1) * (1 - clamp((t - 0.38) / 0.12, 0, 1));
    }
    // --- main gauche sur la batte (sous la main droite) / sous la crosse du pistolet
    S.ik = lerp(S.ik, deuxM, 1 - Math.exp(-dt * 16));
    if (S.ik > 0.01 && !ST.aTerre) {
      root.updateMatrixWorld(true);
      const wq = weapons[S.w];
      if (wq.n === 'batte') wq.g.localToWorld(_w.set(0, -0.12 * wq.H, 0.01));
      else wq.g.localToWorld(_w.set(0.015, 0.025, 0.055));
      ik(arms[0], _w, POLE_G, S.ik); arms[0].wr.rotation.set(0.25 * S.ik, 0, 0);
    }
    weapons.forEach((w, i) => { const pop = S.sw && S.sw.done && i === S.w ? 1 + Math.sin(clamp((S.sw.t - 0.25) / 0.25, 0, 1) * Math.PI) * 0.18 : 1; w.g.scale.setScalar(pop); });
    // --- eclair
    S.flash = Math.max(0, (S.flash || 0) - dt);
    const wp = weapons[2];
    if (S.flash > 0 && S.w === 2) {
      root.updateMatrixWorld(true);
      const tip = new T.Vector3(); wp.b.localToWorld(tip.set(0, wp.H * 1.02, -0.02));
      fs.position.copy(tip); fs.visible = true; fs.scale.setScalar(0.35 + Math.random() * 0.15);
      flash.position.copy(tip).sub(root.position); flash.position.applyAxisAngle(new T.Vector3(0, 1, 0), -root.rotation.y); flash.intensity = 6;
    } else { fs.visible = false; flash.intensity = 0; }
    sh.scale.set(0.9 + 0.15 * Rn, 1, 0.62 + 0.25 * W);
    if (ZR.lutte) ZR.lutte(ST, { arms, legs, spine, neck, hips, body, root, S }, dt); // saisie par un Cendreux : js/saisie.js
    // a terre : couche sur le dos
    S.sol = lerp(S.sol || 0, ST.aTerre ? 1 : 0, 1 - Math.exp(-dt * 7));
    body.rotation.x = -S.sol * 1.5; body.position.y = S.sol * 0.24;
  }
  if (local) window.PERSO = { R, S, weapons, setWeapon, attack, root, impact, pret, armeSuivante };
  return { update, setWeapon, attack, S, root, weapons, impact, pret, armeSuivante };
}
const PB = makePerso(ST, true);
// <<< PERSO EN BLOCS
const ZA = [];
const ZTINT = [0xffffff, 0xf2d6cc, 0xd2dcec];
function habillerZombie(Z) {
  if (!HAS('d_zombies_0')) return;
  hideRig(Z.rig.root);
  const S = actor('d_zombies_0', 1.74, 0.95, true); S.root.userData.permanent = true; S.Z = Z; Z.actor = S; S.ph = Z.phase; ZA.push(S);
  S.m.material.color.setHex(ZTINT[Z.idx % 3]); // meme dessin, trois teintes
  makeRig(S, ['z0', 'z1', 'z2'], 1.74);
  S.u = Math.random(); S.lx = null;
  const tint = new T.Color(ZTINT[Z.idx % 3]);
  for (const m of S.rmats) { m.color.copy(tint).multiplyScalar(m.userData.shade === 1 ? 1 : new T.Color(m.userData.shade).r); }
}
for (const Z of ZOMBIES) habillerZombie(Z);
// toutes les images des acteurs chargees d'avance (pas de clignotement au premier changement de pose)
for (const n in META) if (/^(d_survivant|d_attaque|d_zombies|d_rig|cadavres|taches|butin|d_etageres|d_voitures|d_objets)_/.test(n)) tex(n);
const _scrR = new T.Vector3();
// effets communs : demi-tour en page qui se retourne, pincement au changement de vue, squash ressort, inclinaison
function rigFx(S, dt, view, latSp) {
  if (S.lastView !== view) { if (S.lastView >= 0) S.vpop = 1; S.lastView = view; }
  S.vpop = Math.max(0, S.vpop - dt / AN.changeVue);
  const df = S.flip - S.fv;
  if (Math.abs(df) > 1e-3) S.fv += Math.sign(df) * Math.min(Math.abs(df), dt * 2 / AN.retourne); else S.fv = S.flip;
  S.sqv += (-AN.ressort * S.sq - AN.amorti * S.sqv) * dt; S.sq = clamp(S.sq + S.sqv * dt, -0.12, 0.12);
  // inclinaison : penche du cote ou l'on accelere a l'ecran (virages, departs de cote)
  const la = (latSp - S.latV) / Math.max(dt, 1e-3); S.latV = latSp;
  S.lat += (la - S.lat) * (1 - Math.exp(-dt * 8));
  S.roll += (clamp(-S.lat * AN.virage, -AN.virageMax, AN.virageMax) - S.roll) * (1 - Math.exp(-dt * 10));
  // demi-tour : le profil se resserre un peu, passe par la vue de face, puis repart de l'autre cote
  const af = Math.abs(S.fv), turning = af < 1 - 1e-3;
  const vEff = view === 1 && turning && af < AN.retourneFace ? 0 : view;
  if (S.lastEff !== vEff) { if (S.lastEff !== undefined && !(S.lastEff === 1 && vEff === 0 && turning) && !(S.lastEff === 0 && vEff === 1 && turning)) S.vpop = Math.max(S.vpop, 0.6); S.lastEff = vEff; }
  const wid = AN.retourneMin + (1 - AN.retourneMin) * af, sgn = S.fv === 0 ? S.flip : Math.sign(S.fv);
  const pinch = 1 - 0.3 * Math.sin(Math.PI * S.vpop);
  return { sx: sgn * wid * pinch * (1 - S.sq * 0.6), sy: 1 + S.sq, view: vEff, w0: pinch * (1 - S.sq * 0.6) }; // w0 : largeur sans le resserrement du demi-tour
}
// ---------------------------------------------------------------- animation image par image (planches de cycles dessinees)
// Un cycle = 2 pas = 8 images dessinees (contact, descente, passage, montee, pour chaque jambe). Cadence calee sur la distance.
// Prioritaire sur le decoupage des qu'un jeu existe pour la vue ; sinon le decoupage articule reste (secours).
const CYC = {};
for (const n in META) { const m = /^d_cyc_([a-z0-9]+)_(\d+)$/.exec(n); if (m && IMG[n]) (CYC[m[1]] = CYC[m[1]] || [])[+m[2]] = n; }
const cycOf = (...ks) => { for (const k of ks) { const c = CYC[k]; if (c && c.length >= 4 && c.every(Boolean)) return { k, c }; } return null; };
const FLIP = { // [face, profil, dos]
  // 's8*' = serie 8 images dessinee d'un seul tenant (meme personnage partout) ; les anciens jeux restent en secours
  s: [{ marche: cycOf('s8f', 'sf', 'sf4'), course: cycOf('s8fr', 'sfr', 's8f', 'sf', 'sf4') }, { marche: cycOf('s8p', 'sp'), course: cycOf('s8pr', 'spr', 's8p', 'sp') }, { marche: cycOf('s8b', 'sb', 'sb4'), course: cycOf('s8br', 'sbr', 's8b', 'sb', 'sb4') }],
  z: [{ marche: cycOf('zf', 'zf4') }, { marche: cycOf('zp') }, { marche: cycOf('zb', 'zb4') }],
};
const CYC_VOL = { spr: [0, 0, 1, 0, 0, 0, 1, 0], sfr: [0, 0, 1, 0, 0, 0, 1, 0], sbr: [0, 0, 1, 0, 0, 0, 1, 0], s8pr: [0, 0, 0, 1, 0, 0, 0, 1], s8fr: [0, 0, 0, 1, 0, 0, 0, 1], s8br: [0, 0, 0, 1, 0, 0, 0, 1] }; // images en l'air (course)
// repos : pose debout de la meme serie que les cycles (pas de saut de taille ni de style a l'arret) ; sinon l'ancienne planche
const REPOS8 = CYC.s8i && CYC.s8i.length === 3 && CYC.s8i.every(Boolean) ? CYC.s8i : null;
const reposS = v => REPOS8 ? REPOS8[v] : 'd_survivant_' + [8, 4, 0][v];
for (const k in CYC) for (const n of CYC[k]) tex(n); // charge d'avance : pas de trou au premier pas
// choisit l'image du cycle. Renvoie null si aucun jeu pour cette vue (-> decoupage). S.cu0 : phase au depart (premiere image = contact)
function flipFrame(S, kind, view, u, moving, runK) {
  if (!AN.imageParImage) return null;
  const set = FLIP[kind][view]; if (!set) return null;
  const J = (runK > 0.55 && set.course) || set.marche; if (!J) return null;
  if (!moving) { S.cyMv = false; return { idle: true }; }
  if (!S.cyMv) { S.cyMv = true; S.cu0 = u - 0.5 / J.c.length; } // repart d'une image de contact, pas d'un saut au milieu du pas
  const N = J.c.length, q = u - S.cu0, i = Math.floor((q - Math.floor(q)) * N) % N;
  const crossed = S.cyI !== undefined && S.cyI !== i && (i === 0 || i === N / 2); S.cyI = i;
  return { name: J.c[i], i, N, vol: (CYC_VOL[J.k] || [])[i] || 0, run: J.k.endsWith('r') || J.k === 'spr', step: crossed };
}
function updActors() {
  const time = step.time || 0, A = ST.action;
  const dt = clamp(time - (updActors.t === undefined ? time : updActors.t), 0, 0.1); updActors.t = time;
  _scrR.set(Math.cos(BB.yaw), 0, -Math.sin(BB.yaw)); // droite de l'ecran au sol
  updPuff(dt);
  if (PB) PB.update(dt);
  if (PART && PART.perso) PART.perso.update(dt);
  if (PA) {
    PA.root.position.copy(ST.pos);
    const v = pickView(PA, ST.yaw, ST.pos.x, ST.pos.z), base = [8, 4, 0][v];
    const sp = ST.realSp;
    const useRig = PA.rig && !A;
    let name, bob = 0, sx = 1, sy = 1, roll = 0;
    if (A && A.type === 'tuer') {
      const t = A.t;
      if (t > 0.3 && t < 1.55) { name = v === 2 ? 'd_attaque_0' : 'd_attaque_1'; if (v !== 2 && PA.view === 0) PA.view = 1; }
      else name = 'd_survivant_' + (base + 3);
      const thrust = clamp((t - 0.42) / 0.08, 0, 1) * (1 - clamp((t - 0.7) / 0.3, 0, 1));
      sx = 1 + thrust * 0.08; sy = 1 - thrust * 0.05;
    } else if (A && A.type === 'fouiller') {
      name = v === 0 ? 'd_attaque_2' : 'd_survivant_' + (base + 3);
      roll = Math.sin(A.t * 13) * 0.04 * Math.sin(clamp(A.t / 1.3, 0, 1) * Math.PI);
    } else name = 'd_survivant_' + base;
    setFrame(PA, name);
    const pop = 1 + (P.bag.scale.x - 1) * 0.6;
    if (PA.rig) {
      const view = PA.view;
      // acceleration (penche au depart, se redresse au freinage) et squash depart / arret
      const acc = (sp - PA.vs) / Math.max(dt, 1e-3); PA.vs = sp;
      PA.acc += (acc - PA.acc) * (1 - Math.exp(-dt * 7));
      const mv = PA.moving ? sp > 0.12 : sp > 0.3;
      const dir = sp > 0.05 ? tmp.set(ST.vel.x, 0, ST.vel.z).normalize().clone() : null;
      if (useRig && mv !== PA.moving) { PA.sqv += mv ? -AN.impulsion : -AN.impulsion * 0.8; puff(ST.pos.x, ST.pos.z, mv ? 3 : 4, dir || fwdOf(ST.yaw).clone(), !mv); }
      if (useRig && PA.fv * PA.flip < 0.2 && PA.fvWas !== PA.flip && sp > 1.5) { puff(ST.pos.x, ST.pos.z, 3, null); PA.sqv -= AN.impulsion * 0.4; }
      PA.fvWas = PA.flip; PA.moving = mv;
      const fx = rigFx(PA, dt, view, ST.vel.x * _scrR.x + ST.vel.z * _scrR.z);
      const runK = smooth01(AN.vMarche, AN.vCourse, sp);
      const fb = useRig && ST.crouchK < 0.3 ? flipFrame(PA, 's', fx.view, ST.phase / TAU, mv, runK) : null;
      if (fb) { // image par image : le dessin entier change, le code ne fait que l'elan (squash, virage, vol en course)
        for (const V of PA.views) V.g.visible = false;
        PA.m.visible = true;
        const breathe = fb.idle ? AN.respire * Math.sin(time * AN.respireVit) : 0;
        setFrame(PA, fb.idle ? reposS(fx.view) : fb.name);
        if (fb.step && runK > 0.4) { PA.sqv -= AN.impulsion * 0.22 * runK; puff(ST.pos.x, ST.pos.z, 1, dir); }
        const sxv = fx.view === 1 ? fx.sx : fx.w0; // face / dos : jamais en miroir (couteau dans la meme main), pleine largeur (demi-tour = le dessin de face, pas une feuille)
        const y = fb.vol ? AN.volCourse * runK : 0;
        PA.g.scale.set(sxv * pop * (1 - breathe * 0.4), fx.sy * pop * (1 + breathe), 1); PA.g.position.y = y; PA.g.rotation.z = PA.roll;
        PA.sh.scale.set(0.95 * (1 - y * 2), 1, 0.95 * 0.62 * (1 - y * 2)); PA.sh.material.opacity = 0.5;
      } else if (useRig) {
        PA.m.visible = false;
        const r = poseRig(PA, { u: ST.phase / TAU, v: sp, runK: smooth01(AN.vMarche, AN.vCourse, sp), ck: ST.crouchK, view: fx.view, dt, time, foulee: fouleeDe(sp, ST.crouchK), latK: fx.view === 1 && sp > 0.05 ? clamp(Math.abs(ST.vel.x * _scrR.x + ST.vel.z * _scrR.z) / Math.hypot(ST.vel.x, ST.vel.z), 0.55, 1) : 1, dust: true, px: ST.pos.x, pz: ST.pos.z, dir, latF: sp > 0.05 ? (ST.vel.x * _scrR.x + ST.vel.z * _scrR.z) / Math.hypot(ST.vel.x, ST.vel.z) * Math.sign(fx.sx || 1) : 0 });
        PA.g.scale.set(fx.sx * pop, fx.sy * pop, 1); PA.g.position.y = 0; PA.g.rotation.z = PA.roll;
        const lift = Math.max(0, r.hy + 0.01); PA.sh.scale.set(0.95 * (1 - lift * 2), 1, 0.95 * 0.62 * (1 - lift * 2));
        PA.sh.material.opacity = 0.5;
      } else {
        for (const V of PA.views) V.g.visible = false;
        PA.m.visible = true; PA.fv = PA.flip;
        PA.g.scale.set(sx * pop * PA.flip, sy * pop, 1); PA.g.position.y = bob; PA.g.rotation.z = roll;
        PA.sh.scale.set(0.95, 1, 0.95 * 0.62);
      }
    } else {
      PA.g.scale.set(sx * pop * PA.flip, sy * pop, 1); PA.g.position.y = bob; PA.g.rotation.z = roll;
    }
  }
  for (const S of ZA) {
    const Z = S.Z, zp = Z.rig.root.position;
    if (Z.dead && !S.cad) { S.root.visible = false; continue; }
    S.root.position.set(zp.x, 0, zp.z);
    const v = pickView(S, Z.yaw, zp.x, zp.z), col = Z.idx % 3;
    const alert = Z.state === 'chasse' ? 1 : 0;
    const killing = A && A.type === 'tuer' && A.Z === Z;
    // vitesse reelle mesuree sur l'ecran : les pas suivent la distance parcourue
    const dist = S.lx === null ? 0 : Math.hypot(zp.x - S.lx, zp.z - S.lz); S.lx = zp.x; S.lz = zp.z;
    const zsp = dt > 0 ? Math.min(3, dist / dt) : 0; S.zv = lerp(S.zv || 0, zsp, 1 - Math.exp(-dt * 8));
    const zf = lerp(AN.zFoulee, AN.zFouleeChasse, smooth01(0.5, 1.25, S.zv));
    S.u += dist / zf;
    const zfb = S.rig && !killing && !S.cad ? flipFrame(S, 'z', S.view, S.u, S.zv > 0.08, 0) : null;
    if (zfb) { // image par image (zombie) : planche dessinee, teinte et lueur d'alerte sur le dessin entier
      for (const V of S.views) V.g.visible = false;
      S.m.visible = true;
      setFrame(S, zfb.idle ? 'd_zombies_' + (HAS('d_zombies_3') ? S.view * 3 : S.view) : zfb.name);
      const mat = S.m.material, em = alert ? 0xff8a78 : ZTINT[col];
      if (S.emWas !== em) { S.emWas = em; mat.emissive.setHex(em); }
      const zvx = (zp.x - (S.px0 ?? zp.x)) / Math.max(dt, 1e-3), zvz = (zp.z - (S.pz0 ?? zp.z)) / Math.max(dt, 1e-3);
      const fx = rigFx(S, dt, S.view, zvx * _scrR.x + zvz * _scrR.z); S.px0 = zp.x; S.pz0 = zp.z;
      const sway = Math.sin(time * 0.7 + Z.idx) * 0.03 + (Z.limp ? Math.sin(S.u * TAU) * 0.025 : 0);
      const sxv = fx.view === 1 ? fx.sx : fx.w0;
      S.g.scale.set(sxv, fx.sy, 1); S.g.position.y = 0; S.g.rotation.z = sway + S.roll;
      S.sh.scale.set(0.95, 1, 0.95 * 0.62);
      continue;
    }
    if (S.rig && !killing && !S.cad) {
      S.m.visible = false;
      const em = alert ? 0xff8a78 : ZTINT[col];
      if (S.alertWas !== alert) { S.alertWas = alert; for (const m of S.rmats) { m.emissive.setHex(em); if (m.userData.shade !== 1) m.emissive.multiplyScalar(new T.Color(m.userData.shade).r); } }
      const zvx = (zp.x - (S.px0 ?? zp.x)) / Math.max(dt, 1e-3), zvz = (zp.z - (S.pz0 ?? zp.z)) / Math.max(dt, 1e-3), zl = zvx * _scrR.x + zvz * _scrR.z;
      const fx = rigFx(S, dt, S.view, zl);
      const zh = Math.hypot(zvx, zvz); S.latF = lerp(S.latF || 0, zh > 0.05 ? zl / zh * Math.sign(fx.sx || 1) : S.latF || 0, 1 - Math.exp(-dt * 10));
      S.px0 = zp.x; S.pz0 = zp.z;
      const r = poseRig(S, { u: S.u, v: S.zv, runK: 0, ck: 0, view: fx.view, dt, time, foulee: zf, z: true, limp: Z.limp, alert, latF: S.latF });
      const sway = Math.sin(time * 0.7 + Z.idx) * 0.03;
      S.g.scale.set(fx.sx, fx.sy, 1); S.g.position.y = 0; S.g.rotation.z = sway + S.roll;
      const lift = Math.max(0, r.hy + 0.01); S.sh.scale.set(0.95 * (1 - lift * 2), 1, 0.95 * 0.62 * (1 - lift * 2));
      continue;
    }
    if (S.rig) { for (const V of S.views) V.g.visible = false; S.m.visible = true; S.fv = S.flip; }
    // planche : rangs = face / profil / dos, colonnes = debout, pas gauche, pas droit
    const moving = Math.abs(Z.phase - S.ph) > 1e-4; S.ph = Z.phase;
    const ph = ((Z.phase % TAU) + TAU) % TAU, fr = moving && !killing ? [1, 0, 2, 0][Math.floor(ph / TAU * 4) % 4] : 0;
    setFrame(S, 'd_zombies_' + (HAS('d_zombies_3') ? v * 3 + fr : v)); // planche 9 images ou 3 vues seules
    const mat = S.m.material; mat.emissive.setHex(alert ? 0xff8a78 : ZTINT[col]);
    let sx = 1, sy = 1, bob = 0, roll = 0;
    if (killing) {
      const t = A.t;
      const jerk = clamp((t - 0.48) / 0.08, 0, 1) * (1 - clamp((t - 0.9) / 0.4, 0, 1));
      const kneel = ease(clamp((t - 0.62) / 0.5, 0, 1)), fall = ease(clamp((t - 1.15) / 0.65, 0, 1));
      roll = -0.12 * jerk * S.flip + 0.1 * kneel * S.flip; sy = 1 - 0.28 * kneel - 0.5 * fall; sx = 1 + 0.08 * kneel;
      if (fall > 0) {
        if (!S.cad) {
          const f = fwdOf(Z.yaw), c = zp.clone().addScaledVector(f, 0.85);
          S.cad = flatDecal('cadavres_' + col, c.x, c.z, 2.0, Z.yaw + Math.PI, scene, 0);
          mat.transparent = true; mat.alphaTest = 0.02; mat.depthWrite = false; mat.needsUpdate = true;
        }
        S.cad.material.opacity = fall; mat.opacity = 1 - fall; S.sh.material = SHADOW_M; S.sh.visible = fall < 0.6;
      }
    } else if (S.cad) { S.cad.material.opacity = 1; S.root.visible = false; continue; }
    else {
      const w = Math.sin(Z.phase);
      bob = Math.abs(w) * 0.04; roll = w * (0.07 + 0.03 * alert) + Math.sin(time * 0.7 + Z.idx) * 0.03; sy = 1 - Math.abs(w) * 0.025;
    }
    S.g.scale.set(sx * S.flip, sy, 1); S.g.position.y = bob; S.g.rotation.z = roll;
  }
}

// ================================================================ NOYAU D'EXTENSION (voir ARCHITECTURE.md) : ZR.M = le moteur du prototype
// ---------------------------------------------------------------- etageres
function viderEtagere(S) {
  S.goods.forEach((g, i) => { if (i % 2 === 0) g.visible = false; });
  S.spr.forEach(p => p.isGroup ? blocSwap(p, 'd_etageres_1') : setFrame(p, 'd_etageres_1'));
}
ZR.surDemande('fouille', (d, j) => {
  const S = SHELVES[d.i]; if (!S || S.pris) return; S.pris = true;
  if (!S.done) { S.done = true; viderEtagere(S); }
  ZR.emit('fouilleFaite', { i: d.i, j, S });
});

// ---------------------------------------------------------------- zombies : creer, retirer, tuer, IA par defaut
function spawnZombie(o) { // { x, z, yaw, path, type, skin, id }
  const garde = ZID;
  const Z = makeZombie(o.skin !== undefined ? o.skin : garde % 3, o.x, o.z, o.yaw || 0, o.path || [[o.x, o.z]]);
  if (o.id !== undefined) { Z.id = o.id; ZID = Math.max(garde, o.id); }
  Z.type = o.type || 'errant';
  habillerZombie(Z); ZR.emit('zombieCree', Z); return Z;
}
function retirerZombie(Z) {
  scene.remove(Z.rig.root);
  const S = Z.actor;
  if (S) {
    scene.remove(S.root); if (S.cad && S.cad.parent) S.cad.parent.remove(S.cad);
    let i = BB.list.indexOf(S); if (i >= 0) BB.list.splice(i, 1);
    i = ZA.indexOf(S); if (i >= 0) ZA.splice(i, 1);
  }
  const k = ZOMBIES.indexOf(Z); if (k >= 0) ZOMBIES.splice(k, 1);
}
function tuerZombie(Z, dir) { // mort immediate (coup, tir, partenaire) : sang + cadavre dessine au sol
  if (Z.dead) return;
  Z.dead = true; Z.state = 'mort';
  const p = Z.rig.root.position, S = Z.actor;
  const d = dir || fwdOf(Z.yaw).clone().negate();
  burst(new T.Vector3(p.x, 1.35, p.z), d.clone(), 12); decal(p.x + d.x * 0.5, p.z + d.z * 0.5, 0.5);
  if (S && !S.cad && HAS('cadavres_0')) { S.cad = flatDecal('cadavres_' + (Z.idx % 3), p.x + d.x * 0.7, p.z + d.z * 0.7, 2.0 * (Z.taille || 1), Math.atan2(d.x, d.z), LIEU && LIEU.g); S.root.visible = false; }
  ZR.emit('zombieMort', Z);
}
ZR.surDemande('tuer', (d, j) => { if (j === ZR.moi) return; const Z = ZOMBIES.find(q => q.id === d.id); if (Z && !Z.dead) tuerZombie(Z); });

function joueurs() { // [{ j, st, local }]
  const l = [{ j: ZR.moi, st: ST, local: true }];
  if (PART) l.push({ j: 1 - ZR.moi, st: PART.st, local: false });
  return l;
}
function cibleDe(x, z) { // joueur debout et visible le plus proche
  let best = null, bd = 1e9;
  for (const P_ of joueurs()) {
    if (P_.st.aTerre || P_.st.cache) continue;
    const d = Math.hypot(P_.st.pos.x - x, P_.st.pos.z - z);
    if (d < bd) { bd = d; best = P_; }
  }
  return best;
}
function bougerZombie(Z, target, spd, sdt) { // avance vers target en glissant sur les murs ; renvoie la vitesse reelle
  const zp = Z.rig.root.position;
  if (!target || !(spd > 0)) return 0;
  const tx = target.x - zp.x, tz = target.z - zp.z, td = Math.hypot(tx, tz);
  if (td <= 0.3) return 0;
  const want = Math.atan2(tx, tz);
  Z.yaw = angLerp(Z.yaw, want, 1 - Math.exp(-sdt * (Z.state === 'chasse' ? 5 : 2)));
  const g = Math.max(0.15, Math.cos(Math.atan2(Math.sin(want - Z.yaw), Math.cos(want - Z.yaw))));
  const v = spd * g * (0.75 + 0.25 * Math.sin(Z.phase * 2));
  zp.x += Math.sin(Z.yaw) * v * sdt; zp.z += Math.cos(Z.yaw) * v * sdt;
  const p2 = new T.Vector3(zp.x, 0, zp.z); resolve(p2, 0.3); zp.x = p2.x; zp.z = p2.z;
  return v;
}
function animerZombie(Z, moving, sdt, time) { // pose, yeux (rouges en chasse), orientation
  const r = Z.rig;
  Z.phase += sdt * (3.2 + moving * 2.4);
  const alert = Z.state === 'chasse' ? 1 : 0;
  Z.eye.color.setHex(alert ? 0xff4a2a : 0xc9d48a);
  r.root.rotation.y = Z.yaw;
  poseHuman(r, {
    walk: clamp(moving / 0.6, 0.12, 1), phase: Z.phase, armsFwd: 0.35 + 0.55 * alert, limp: Z.limp, lean: 0.12 + 0.1 * alert, sway: 0.18,
    headRoll: 0.25 * Math.sin(time * 0.7 + Z.idx) + 0.15, headPitch: 0.25 - alert * 0.35, headYaw: Math.sin(time * 0.4 + Z.idx * 2) * 0.3 * (1 - alert)
  });
  r.arms[1].sh.rotation.x = lerp(r.arms[1].sh.rotation.x, 0.05, 0.6 * (1 - alert));
}
function iaZombie(Z, sdt, time) { // IA du prototype (js/zombies.js peut la remplacer via ZR.ia)
  const zp = Z.rig.root.position, C = cibleDe(zp.x, zp.z);
  let dx = 0, dz = 0, d = 1e9, sees = false;
  if (C) {
    dx = C.st.pos.x - zp.x; dz = C.st.pos.z - zp.z; d = Math.hypot(dx, dz);
    const f = fwdOf(Z.yaw), seeDot = (f.x * dx + f.z * dz) / (d || 1), sneaky = C.st.crouch;
    sees = (d < (sneaky ? 3.0 : 7.0) && seeDot > 0.35) || d < (sneaky ? 0.9 : 2.4 * Math.min(1, C.st.realSp / 1.5 + 0.2));
  }
  let target = null, spd = 0;
  if (Z.stun > 0) { Z.stun -= sdt; }
  else if (Z.state === 'chasse') {
    if (sees) Z.alertT = 4; else Z.alertT -= sdt;
    if (Z.alertT <= 0 || !C) { Z.state = 'erre'; }
    if (C) {
      target = C.st.pos; spd = 1.25;
      if (d < 0.85 && !C.st.action) { Z.stun = 1.4; blesser(C.j, 12, dx / (d || 1), dz / (d || 1)); }
    }
  } else {
    if (sees && !(C && C.st.action)) { Z.state = 'chasse'; Z.alertT = 4; }
    Z.wait -= sdt;
    if (Z.wait <= 0) {
      const wp = Z.path[Z.pi]; target = new T.Vector3(wp[0], 0, wp[1]); spd = Z.speed;
      if (Math.hypot(wp[0] - zp.x, wp[1] - zp.z) < 0.4) { Z.pi = (Z.pi + 1) % Z.path.length; Z.wait = R(1.5, 4); }
    }
  }
  animerZombie(Z, bougerZombie(Z, target, spd, sdt), sdt, time);
}
function suivreZombies(sdt, time) { // invite : les zombies glissent vers les positions recues
  for (const Z of ZOMBIES) {
    if (Z.dead || Z.state === 'saisi' || !Z.net) continue;
    const p = Z.rig.root.position, k = 1 - Math.exp(-sdt * 10), ox = p.x, oz = p.z;
    if (Math.hypot(Z.net.x - p.x, Z.net.z - p.z) > 4) { p.x = Z.net.x; p.z = Z.net.z; }
    else { p.x = lerp(p.x, Z.net.x, k); p.z = lerp(p.z, Z.net.z, k); }
    Z.yaw = angLerp(Z.yaw, Z.net.yaw, k);
    animerZombie(Z, sdt > 0 ? Math.min(3, Math.hypot(p.x - ox, p.z - oz) / sdt) : 0, sdt, time);
  }
}

// ---------------------------------------------------------------- vie : l'hote decide, l'effet s'affiche chez chacun
function joueurPar(j) { return j === ZR.moi ? ST : PART ? PART.st : null; }
function blesser(j, n, dx, dz) {
  if (!ZR.hote) return;
  const s = joueurPar(j); if (!s || s.aTerre || ZR.invincible) return;
  const pv = Math.max(0, s.pv - n); s.pv = pv;
  ZR.effet('degat', { j, n, dx: dx || 0, dz: dz || 0, pv });
  if (pv <= 0) mettreATerre(j);
}
function mettreATerre(j) {
  const s = joueurPar(j); if (!s || s.aTerre) return;
  ZR.effet('aterre', { j });
  ZR.emit('aTerre', j);
  if (joueurs().every(p => p.st.aTerre) && !(ZR.sursis && ZR.sursis())) ZR.emit('tousATerre'); // sursis : js/zombies.js (seul, un bandage laisse une chance)
}
function relever(j, pv) { const s = joueurPar(j); if (s && s.aTerre) ZR.effet('releve', { j, pv: pv || 40 }); }
function soigner(j, n) { const s = joueurPar(j); if (s && !s.aTerre) ZR.effet('soin', { j, pv: Math.min(s.pvMax, s.pv + n) }); }
ZR.surEffet('degat', d => {
  const s = joueurPar(d.j); if (!s) return; s.pv = d.pv;
  if (d.j !== ZR.moi) return;
  ST.knock.set(d.dx * 0.9, 0, d.dz * 0.9); ST.hurt = 1; CAM.shake = 0.15;
  HUD.hurt.style.transition = 'none'; HUD.hurt.style.opacity = '1'; requestAnimationFrame(() => { HUD.hurt.style.transition = 'opacity 1.2s'; HUD.hurt.style.opacity = '0'; });
});
ZR.surEffet('aterre', d => { const s = joueurPar(d.j); if (!s) return; s.aTerre = true; s.pv = 0; s.action = null; });
ZR.surEffet('releve', d => { const s = joueurPar(d.j); if (!s) return; s.aTerre = false; s.pv = d.pv; });
ZR.surEffet('soin', d => { const s = joueurPar(d.j); if (s) s.pv = d.pv; });

// ---------------------------------------------------------------- bouton d'action : tuer > actions des modules (prio >= 5) > fouiller > autres actions
const ACTIONS = []; // fn() -> null | { prio, texte, mode ('fouiller' | 'tuer'), duree (s, appui maintenu), faire() }
const ACT = { k: 0, cle: '', garde: {} };
const actTxt = document.getElementById('actTxt');
function actionContexte(sdt) {
  let mode = 'rien', killT = null, shelf = null, extra = null;
  const libre = !ST.action && !ZR.gele && !ST.aTerre;
  if (libre) {
    if (!ST.cache) killT = findKillTarget();
    for (const f of ACTIONS) { let a = null; try { a = f(); } catch (e) { console.error(e); } if (a && (!extra || (a.prio || 0) > (extra.prio || 0))) extra = a; }
    const mordant = !ST.cache && ZR.menaceProche && ZR.menaceProche(); // on se fait attaquer : pas de fouille ni de long appui a la place du coup
    if (mordant && extra && extra.duree >= 1 && (extra.prio || 0) < 7) extra = null;
    if (killT && !(extra && extra.prio >= 8)) { mode = 'tuer'; extra = null; }
    else {
      killT = null;
      if (!(extra && extra.prio >= 5) && !ST.cache && !mordant) shelf = findShelf();
      if (shelf) { mode = 'fouiller'; extra = null; }
      else if (extra) mode = extra.mode || 'fouiller';
    }
  }
  if (mode !== HUD.mode) { HUD.mode = mode; HUD.act.dataset.mode = mode; }
  const txt = extra ? extra.texte || '' : '';
  if (actTxt && actTxt.textContent !== txt) actTxt.textContent = txt;
  HUD.crouch.classList.toggle('on', ST.crouch);
  MARK.visible = !!killT;
  if (killT) { MARK.position.set(killT.rig.root.position.x, 0.05, killT.rig.root.position.z); MARK.rotation.z += sdt * 1.2; }
  const appui = INPUT.act; INPUT.act = false;
  if (extra && extra.duree) { // appui maintenu
    const cle = (LIEU ? LIEU.version : 0) + '|' + extra.texte, long = extra.duree >= 3; // un long travail interrompu reprend ou il en etait
    if (ACT.cle !== cle) { ACT.cle = cle; ACT.k = (long && ACT.garde[cle]) || 0; }
    if (INPUT.tenu) { ACT.k += sdt / extra.duree; ACT.garde[cle] = ACT.k; ZR.ui.progres(Math.min(1, ACT.k), extra.texte); if (extra.pendant) extra.pendant(sdt); if (ACT.k >= 1) { ACT.k = 0; delete ACT.garde[cle]; INPUT.tenu = false; ZR.ui.progres(null); extra.faire(); } }
    else if (ACT.k > 0) { if (!long) ACT.k = 0; ZR.ui.progres(null); }
    return;
  }
  if (ACT.k > 0 || ACT.cle) { ACT.k = 0; ACT.cle = ''; ZR.ui.progres(null); }
  if (!appui || ZR.gele || ST.aTerre) return;
  if (mode === 'tuer' && killT) startKill(killT);
  else if (shelf) startSearch(shelf);
  else if (extra) extra.faire();
  else if (!ST.action && !ST.cache && window.PERSO && PERSO.pret()) { // coup avec l'arme en main
    PERSO.attack(); ST.nAtk++;
    const arme = PERSO.weapons[PERSO.S.w].n;
    ZR.emit('attaque', { arme });
    ZR.demande('coup', { x: ST.pos.x, z: ST.pos.z, yaw: ST.yaw, arme });
  }
}

// ---------------------------------------------------------------- partenaire (2e joueur)
let PART = null;
function creerPartenaire() {
  if (PART) return PART;
  const st = { pos: ST.pos.clone().add(new T.Vector3(-1.1, 0, 0.4)), yaw: ST.yaw, vel: new T.Vector3(), crouch: false, crouchK: 0, phase: 0, action: null, hurt: 0, knock: new T.Vector3(), realSp: 0, pv: 100, pvMax: 100, aTerre: false, cache: false, nAtk: 0 };
  PART = { st, net: null, perso: null };
  PART.perso = makePerso(st, false, ZR.moi === 0 ? 0x3d86e0 : 0xc8362c); // l'hote voit un partenaire en bleu, l'invite en rouge
  ZR.emit('partenaire', PART);
  return PART;
}
function retirerPartenaire() { if (!PART) return; if (PART.perso) scene.remove(PART.perso.root); PART = null; ZR.emit('partenaire', null); }
function maPose() { // a envoyer a l'autre telephone (~15 fois par seconde)
  const r = v => Math.round(v * 100) / 100;
  return { x: r(ST.pos.x), z: r(ST.pos.z), y: r(ST.yaw), s: r(ST.realSp), c: r(ST.crouchK), k: ST.crouch ? 1 : 0, a: ST.action ? [ST.action.type, r(ST.action.t)] : 0, w: window.PERSO ? PERSO.S.w : 0, n: ST.nAtk, h: ST.cache ? 1 : 0, l: LIEU ? LIEU.version : 0 };
}
function posePartenaire(p) {
  if (!PART) creerPartenaire();
  const prem = !PART.net; PART.net = p; if (prem) PART.st.pos.set(p.x, 0, p.z);
}
function majPartenaire(sdt) {
  if (!PART || !PART.net) return;
  const s = PART.st, p = PART.net, k = 1 - Math.exp(-sdt * 12), ox = s.pos.x, oz = s.pos.z;
  if (Math.hypot(p.x - s.pos.x, p.z - s.pos.z) > 5) { s.pos.set(p.x, 0, p.z); }
  else { s.pos.x = lerp(s.pos.x, p.x, k); s.pos.z = lerp(s.pos.z, p.z, k); }
  const moved = Math.hypot(s.pos.x - ox, s.pos.z - oz);
  if (sdt > 0) s.realSp = lerp(s.realSp, Math.min(5, moved / sdt), 1 - Math.exp(-sdt * 15));
  s.vel.set((s.pos.x - ox) / (sdt || 1), 0, (s.pos.z - oz) / (sdt || 1));
  s.yaw = angLerp(s.yaw, p.y, k); s.crouch = !!p.k; s.crouchK = p.c; s.cache = !!p.h;
  s.phase += moved * TAU / fouleeDe(s.realSp, s.crouchK);
  s.action = p.a && !s.aTerre ? { type: p.a[0], t: p.a[1] } : null;
  if (PART.perso) {
    if (PART.perso.S.w !== p.w) PART.perso.setWeapon(p.w);
    if (PART.nAtk === undefined) PART.nAtk = p.n; else if (p.n !== PART.nAtk) { PART.nAtk = p.n; PART.perso.attack(); }
  }
}

// ---------------------------------------------------------------- le break : placement + volume de collision
function placerVoiture(x, z, yaw) { // x = null : pas de voiture dans ce lieu
  if (x === null || x === undefined) { car.visible = false; Object.assign(CAR_COL, { x0: 900, x1: 901, z0: 900, z1: 901 }); return; }
  car.visible = true; car.position.set(x, 0, z); car.rotation.set(0, yaw, 0);
  const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw)), ex = 0.98 * c + 2.22 * s + 0.05, ez = 0.98 * s + 2.22 * c + 0.05;
  Object.assign(CAR_COL, { x0: x - ex, x1: x + ex, z0: z - ez, z1: z + ez });
}
function sansCollisionVoiture() { Object.assign(CAR_COL, { x0: 900, x1: 901, z0: 900, z1: 901 }); }

// ---------------------------------------------------------------- lieux : un seul charge a la fois, au meme endroit du monde (a gauche de la route)
const ZONE0 = Object.assign({}, ZONE);
const STATION_ETAGERES = SHELVES.slice();
let LVER = 0;
ZR.lieux.station = { // le decor du prototype
  prefait: { g: STATION_G, cols: STATION_COLS },
  voiture: [1.9, 7.5, Math.PI + 0.06],
  depart: [0.6, 6.2, Math.PI - 0.15],
  construire() {
    STATION_G.children.filter(o => o.userData.sang).forEach(o => STATION_G.remove(o));
    for (const S of STATION_ETAGERES) {
      S.done = false; S.pris = false; S.goods.forEach(g => g.visible = true);
      S.spr.forEach(p => p.isGroup ? blocSwap(p, 'd_etageres_0') : setFrame(p, 'd_etageres_0'));
      SHELVES.push(S);
    }
    spawnZombie({ skin: 0, x: 0.6, z: -10.5, yaw: 0.2, path: [[0.8, -6], [-0.6, -16], [1.5, -12]] });
    spawnZombie({ skin: 1, x: -10.3, z: -6.2, yaw: 2.4, path: [[-10.6, -5.0], [-11.8, -10.6], [-7.3, -11.2]] });
    spawnZombie({ skin: 2, x: -11.0, z: -19.0, yaw: -1.2, path: [[-11.0, -20.5], [-10.6, -16.2], [-8.0, -19.4]] });
  },
  maj(sdt, time) { // neons qui gresillent, toit de la boutique cache quand on est dedans
    const fl = (Math.sin(time * 37) > 0.2 && Math.sin(time * 3.1) > -0.6) ? 1 : 0.1;
    CANOPY_LIGHTS.forEach(c => { if (c.flick) c.mat.color.setHex(0xdff0ff).multiplyScalar(0.15 + fl * 1.4); });
    CANOPY_LIGHTS.light.intensity = 24 + fl * 6;
    const sf = Math.sin(time * 23) > -0.85 ? 1 : 0.2;
    SIGN.logo.emissiveIntensity = 0.9 * sf; SIGN.glow.material.opacity = 0.22 * sf;
    SHOP_LIGHT.intensity = 19 + Math.sin(time * 9) * 1 + (Math.sin(time * 61) > 0.97 ? -8 : 0);
    const inside = ST.pos.x > SHOP.x0 && ST.pos.x < SHOP.x1 + 0.3 && ST.pos.z > SHOP.z0 && ST.pos.z < SHOP.z1;
    SHOP.roof.visible = !inside && !(ZR.masque && ZR.masque(SHOP));
    if (!ZR.Q.has('fidele')) { const v = !auventDevant(); AUVENT.forEach(m => { m.visible = v; }); }
  },
};
// la camera est-elle dans l'auvent, ou juste derriere lui ? (sinon : tout l'ecran d'un bleu uni)
function auventDevant() {
  const c = camera.position, a = [ST.pos.x, 1.2, ST.pos.z], d = [c.x - a[0], c.y - a[1], c.z - a[2]];
  const mi = [-13.9, 3.75, -11.7], ma = [-4.1, 5.35, -4.3];
  let t0 = 0, t1 = 1.12; // un peu au-dela de la camera : son premier plan compte aussi
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (a[i] < mi[i] || a[i] > ma[i]) return false; continue; }
    let u = (mi[i] - a[i]) / d[i], v = (ma[i] - a[i]) / d[i]; if (u > v) { const w = u; u = v; v = w; }
    t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) return false;
  }
  return true;
}
LIEU = { nom: 'station', params: {}, def: ZR.lieux.station, g: STATION_G, cols: STATION_COLS.slice(), version: 0 };

function viderLieu() {
  while (ZOMBIES.length) retirerZombie(ZOMBIES[0]);
  for (let i = PARTS.length - 1; i >= 0; i--) scene.remove(PARTS[i].m); PARTS.length = 0;
  SHELVES.length = 0;
  if (!LIEU) return;
  ZR.emit('lieuFerme', LIEU);
  const g = LIEU.g; scene.remove(g);
  for (const c of LIEU.cols) { const i = COL.indexOf(c); if (i >= 0) COL.splice(i, 1); }
  if (!LIEU.def.prefait) {
    const dedans = o => { for (; o; o = o.parent) if (o === g) return true; return false; };
    BB.list = BB.list.filter(S => !dedans(S.g));
    g.traverse(o => { if (o.isMesh && o.geometry && o.geometry !== UNIT && o.geometry !== SHADOW_G) o.geometry.dispose(); });
  }
  LIEU = null;
}
function chargerLieu(nom, params, version) {
  const def = ZR.lieux[nom]; if (!def) { console.error('lieu inconnu : ' + nom); return null; }
  params = params || {};
  viderLieu();
  ZID = 0; ST.action = null; ST.cache = false; ST.vel.set(0, 0, 0); ST.knock.set(0, 0, 0);
  Object.assign(ZONE, ZONE0);
  LVER = version !== undefined ? version : LVER + 1;
  const L = LIEU = { nom, params, def, version: LVER, cols: [], g: null };
  seed = (params.graine || 7) | 0;
  const val = v => typeof v === 'function' ? v(params) : v;
  const v = val(def.voiture);
  if (v) placerVoiture(v[0], v[1], v[2]); else placerVoiture(null);
  if (def.prefait) { L.g = def.prefait.g; scene.add(L.g); COL.push(...def.prefait.cols); L.cols = def.prefait.cols.slice(); def.construire(ZR.M, params, L); }
  else {
    const n0 = scene.children.length, c0 = COL.length; L.g = new T.Group();
    def.construire(ZR.M, params, L); // le constructeur peut ajouter a la scene ou a L.g : tout sera retire avec le lieu
    scene.children.slice(n0).filter(o => !o.userData.permanent && o !== L.g).forEach(o => L.g.add(o));
    scene.add(L.g); L.cols = COL.slice(c0);
  }
  const d = val(def.depart) || [0.6, 6.2, Math.PI];
  ST.pos.set(d[0] - ZR.moi * 1.1, 0, d[1] + ZR.moi * 0.5); ST.yaw = d[2] === undefined ? Math.PI : d[2];
  if (PART) { PART.st.pos.set(d[0] - (1 - ZR.moi) * 1.1, 0, d[1] + (1 - ZR.moi) * 0.5); PART.st.cache = false; PART.net = null; }
  CAM.followInit = false; CAM.zoomCible = CAM.zoom = 1; if (def.camYaw !== undefined) CAM.yaw = CAM.yawCible = def.camYaw; else CAM.yaw = CAM.yawCible = 0.42;
  BB.lastYaw = 1e9;
  ZR.emit('lieu', L);
  return L;
}
function fondu(fn) { // noir -> fn() -> retour
  const f = document.getElementById('fondu'); f.style.transition = 'opacity .45s'; document.body.classList.remove('pret');
  setTimeout(() => { try { fn && fn(); } finally { setTimeout(() => document.body.classList.add('pret'), 180); } }, 470);
}

// ---------------------------------------------------------------- synchro de base (hote -> invite)
ZR.synchro('lieu', {
  ecrire: () => LIEU ? { n: LIEU.nom, p: LIEU.params, v: LIEU.version, s: SHELVES.map(s => s.done ? 1 : 0).join('') } : undefined,
  lire: d => {
    if (!LIEU || LIEU.version !== d.v || LIEU.nom !== d.n) chargerLieu(d.n, d.p, d.v);
    for (let i = 0; i < d.s.length; i++) { const S = SHELVES[i]; if (d.s[i] === '1' && S && !S.done) { S.done = true; viderEtagere(S); } }
  },
});
ZR.synchro('z', {
  ecrire: () => ZOMBIES.map(Z => { const p = Z.rig.root.position; return [Z.id, Math.round(p.x * 100), Math.round(p.z * 100), Math.round(Z.yaw * 100), Z.state, Z.type, Z.idx]; }),
  lire: list => {
    const vus = new Set();
    for (const [id, x, z, yaw, st, type, skin] of list) {
      vus.add(id); let Z = ZOMBIES.find(q => q.id === id);
      if (!Z) { if (st === 'mort') continue; Z = spawnZombie({ id, x: x / 100, z: z / 100, yaw: yaw / 100, type, skin }); }
      Z.net = { x: x / 100, z: z / 100, yaw: yaw / 100 };
      const mien = ST.action && ST.action.Z === Z;
      if (st === 'mort') { if (!Z.dead && !mien) tuerZombie(Z); }
      else if (!mien && !Z.dead) Z.state = st;
    }
    for (const Z of ZOMBIES.slice()) if (!vus.has(Z.id) && !(ST.action && ST.action.Z === Z)) retirerZombie(Z);
  },
});
ZR.synchro('pv', {
  ecrire: () => [0, 1].map(j => { const s = joueurPar(j); return s ? [s.pv, s.aTerre ? 1 : 0, s.pvMax] : 0; }),
  lire: a => a.forEach((v, j) => { const s = joueurPar(j); if (s && v) { s.pv = v[0]; s.aTerre = !!v[1]; s.pvMax = v[2]; } }),
});

// ---------------------------------------------------------------- ce que les modules utilisent
ZR.M = {
  T, scene, camera, renderer, REGLAGES, ST, CAM, INPUT, HUD, ZONE, COL, SHELVES, ZOMBIES, BB,
  // construction de decor (meme style que la station)
  col, colAround, resolve, box, cyl, mesh, M, E, pool, bloc, baril, barilCouche, prop, standee, blob, flatDecal, instSet, etagere, makeCar, drawCar, beam, tex, HAS, META, IMG, TEX_GLOW, TEX_SOFT, groundH, hideMeshes, gradTex,
  R, rnd, hash, fbm, clamp, lerp, ease, angLerp, sstep,
  // monde
  lumieres: { hemi, moon: moonL }, FOG, get SKY() { return SKY; }, MIST, HEAD, car, carPools: CAR_POOLS, carFill: CAR_FILL, placerVoiture, sansCollisionVoiture, CAR_COL,
  get lieu() { return LIEU; }, chargerLieu, fondu,
  // personnages
  get partenaire() { return PART; }, creerPartenaire, retirerPartenaire, maPose, posePartenaire, joueurs, joueurPar, cibleDe,
  makeHuman, makePerso, perso: PB, get nom() { return null; },
  pixOf, bboxOf, rowSpan, filledTex, med3, SPR_EMI, SHADOW_M,
  // zombies
  spawnZombie, retirerZombie, tuerZombie, iaZombie, bougerZombie, animerZombie, burst, decal, puff,
  // vie
  blesser, soigner, relever, mettreATerre,
  // action
  ajouterAction: f => ACTIONS.push(f), sacAdd,
  fwdOf: yaw => fwdOf(yaw).clone(),
  pause: v => { paused = v; },
};

// ---------------------------------------------------------------- boucle
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h;
  // ecran etroit (telephone) : on recule un peu
  const narrow = h < 500;
  CAM.dist = narrow ? 6.6 : 6.2; CAM.h = narrow ? 4.9 : 4.6;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize); resize();

let paused = false, last = performance.now(), fAcc = 0, fN = 0, fpsShown = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (paused) return;
  step(dt); updateCamera(dt); updateSprites(); renderer.render(scene, camera);
  // qualite adaptative
  fAcc += dt; fN++;
  if (fAcc > 2.5) {
    const fps = fN / fAcc; fpsShown = fps; fAcc = 0; fN = 0;
    if (fps < 48 && PR > 0.9) { PR = Math.max(0.85, PR - 0.25); renderer.setPixelRatio(PR); resize(); }
    else if (fps < 40 && HEAD[1].castShadow) { HEAD[1].castShadow = false; }
  }
}
step(0.016); updateCamera(0.016, true); updateSprites();
renderer.compile(scene, camera);
requestAnimationFrame(t => { last = t; requestAnimationFrame(frame); document.body.classList.add('pret'); });

// ---------------------------------------------------------------- crochets pour les captures
window.__T = {
  pause(v) { paused = v; },
  advance(sec) { const n = Math.round(sec * 60); for (let i = 0; i < n; i++) { step(1 / 60); updateCamera(1 / 60); } updateSprites(); renderer.render(scene, camera); },
  render() { updateSprites(); renderer.render(scene, camera); },
  dessinsPrets() { return texWait === 0; },
  player(x, z, yaw, crouch) { ST.pos.set(x, 0, z); if (yaw !== undefined) ST.yaw = yaw; ST.crouch = !!crouch; ST.crouchK = crouch ? 1 : 0; },
  camYaw(y) { CAM.yaw = CAM.yawCible = y; },
  free(pos, look) { CAM.free = pos ? { pos: new T.Vector3(...pos), look: new T.Vector3(...look) } : null; },
  snap() { updateCamera(1 / 60, true); updateSprites(); },
  zombie(i, x, z, yaw, state) { const Z = ZOMBIES[i]; Z.rig.root.position.set(x, 0, z); Z.yaw = yaw; Z.wait = state === 'erre' ? 0 : 99; if (state) Z.state = state; },
  kill(i) { startKill(ZOMBIES[i]); },
  search(i) { startSearch(SHELVES[i]); },
  input(jx, jy) { INPUT.jx = jx; INPUT.jy = jy; },
  act() { INPUT.act = true; },
  mode() { return HUD.mode; },
  lumiere(v) { if (!window.__L) { window.__L = new T.AmbientLight(0xffffff, 0); scene.add(window.__L); } window.__L.intensity = v; },
  pieds(i) { const S = i === undefined ? PA : ZA[i]; const V = S.views[S.view]; if (!V || !V.g.visible) return null; return V.legs.map(L => { const w = new T.Vector3(); L.ankG.getWorldPosition(w); return [w.x, w.y, w.z]; }); },
  zombiesLoin() { ZOMBIES.forEach((Z, i) => { Z.rig.root.position.set(200 + i * 5, 0, 200); Z.wait = 99; Z.state = 'erre'; }); },
  sansMurs(v) { if (v && !COL._g) { COL._g = COL.splice(0); } else if (!v && COL._g) { COL.push(...COL._g); COL._g = null; } },
  proj(x, y, z) { const v = new T.Vector3(x, y, z).project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; },
  zpos(i) { const p = ZOMBIES[i].rig.root.position; return [p.x, p.z, ZOMBIES[i].state]; },
  zpath(i, pts, spd) { const Z = ZOMBIES[i]; Z.path = pts; Z.pi = 0; Z.wait = 0; Z.state = 'erre'; if (spd) Z.speed = spd; },
  step(n) { for (let i = 0; i < n; i++) { step(1 / 60); updateCamera(1 / 60); updateSprites(); } renderer.render(scene, camera); },
  piedsSol(i, h) { // pied vu a l'ecran ramene au sol (rayon camera -> plan y = h) : un pied pose doit y rester fixe
    const S = i === undefined ? PA : ZA[i]; const V = S.views[S.view]; if (!V || !V.g.visible) return null;
    const rc = new T.Raycaster(), pl = new T.Plane(new T.Vector3(0, 1, 0), -(h || 0.08));
    return V.legs.map(L => { const w = new T.Vector3(); L.ankG.getWorldPosition(w); const n = w.clone().project(camera); rc.setFromCamera(new T.Vector2(n.x, n.y), camera); const o = new T.Vector3(); rc.ray.intersectPlane(pl, o); return [o.x, o.z, (n.x + 1) / 2 * innerWidth, (1 - n.y) / 2 * innerHeight]; });
  },
  dbg(i) { const S = i === undefined ? PA : ZA[i]; return { view: S.view, sup: S.dbgSup || null, amt: S.amt }; },
  state() { return { x: ST.pos.x, z: ST.pos.z, action: ST.action && ST.action.type, dead: ZOMBIES.map(z => z.dead), sac: SAC.grid.reduce((a, b) => a + b, 0), fps: fpsShown, pr: PR, yaw: ST.yaw, camYaw: CAM.yaw, cam: [camera.position.x, camera.position.y, camera.position.z], frame: PA ? PA.name : '', bb: BB.yaw, sp: ST.realSp, vel: [ST.vel.x, ST.vel.z] }; },
  lieu(n, p) { chargerLieu(n, p); updateCamera(1 / 60, true); updateSprites(); },
  ready: true,
};
ZR.emit('pret');
})();
