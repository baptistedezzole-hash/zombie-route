// ZOMBIES (agent 4) : les types de Cendreux, leur IA (vue + ouie), le bruit et la horde, le combat, les joueurs a terre.
// Contrat : ARCHITECTURE.md. L'hote simule ; l'invite recoit l'etat (synchro 'z' du socle + 'zb' ici) et les effets.
(function () {
'use strict';
const ZR = window.ZR, M = ZR && ZR.M; if (!M) return;
const T = M.T, ST = M.ST, FIDELE = ZR.Q.has('fidele'); // ?fidele : comportement du prototype, rien ne change
const TAU = Math.PI * 2, clamp = M.clamp, lerp = M.lerp;
const hyp = Math.hypot, al = (a, b) => a + Math.random() * (b - a);
const joueurs = () => M.joueurs();

// ---------------------------------------------------------------- les types
// vitesses en m/s (le joueur court a 3.4, accroupi 1.6) ; vue en m ; elan = temps avant que le coup parte
const TYPES = {
  errant: { pv: 3, erre: 0.48, curieux: 0.95, chasse: 1.5, degats: 14, vue: 7.5, ouie: 1, portee: 0.95, elan: 0.5, recup: 1.15, sx: 1, sy: 1, casse: 1, teinte: null, yeux: 1 },
  galopeur: { pv: 2, erre: 0.62, curieux: 1.7, chasse: 3.15, degats: 11, vue: 9.5, ouie: 1.2, portee: 0.9, elan: 0.34, recup: 1.0, sx: 0.8, sy: 1.07, casse: 0.8, teinte: 0xffb49c, yeux: 1 },
  trainard: { pv: 2, erre: 0.16, curieux: 0.34, chasse: 0.7, degats: 12, vue: 3.6, ouie: 0.8, portee: 1.05, elan: 0.4, recup: 1.5, sx: 1, sy: 1, casse: 0.6, teinte: 0x6d7468, yeux: 0.7 },
  souffleur: { pv: 2, erre: 0.34, curieux: 0.6, chasse: 0.85, degats: 8, vue: 7.5, ouie: 1, portee: 1.0, elan: 0.65, recup: 1.5, sx: 1.42, sy: 0.98, casse: 0.8, teinte: 0xa4e45a, yeux: 1 },
  bloc: { pv: 10, erre: 0.34, curieux: 0.7, chasse: 1.18, degats: 32, vue: 7, ouie: 0.9, portee: 1.35, elan: 0.75, recup: 1.7, sx: 1.55, sy: 1.38, casse: 3, teinte: 0xa88f96, yeux: 1.5 },
};
const typeDe = Z => TYPES[Z.type] || TYPES.errant;
const MAX = 18; // Cendreux vivants au plus
const vivants = () => M.ZOMBIES.filter(Z => !Z.dead);

// ---------------------------------------------------------------- le sac (repli tant que la run n'existe pas)
const SAC_REPLI = { planches: 0, pieces: 0, bandages: 1, balles: 6 };
const sac = () => (ZR.run && ZR.run.sac) || SAC_REPLI;
const son = n => ZR.son && ZR.son.jouer && ZR.son.jouer(n);
const ui = (f, ...a) => { if (ZR.ui && ZR.ui[f]) ZR.ui[f](...a); };
ZR.surEffet('zson', d => son(d.n));
ZR.surEffet('annonce4', d => ui('annonce', d.t, d.k));
// qui est tombe se lit sur CHAQUE telephone : le texte choisi chez l'hote etait faux chez l'invite
ZR.surEffet('terre4', d => ui('annonce', d.j === ZR.moi ? (d.fini ? 'C’est fini pour toi' : 'Tu es à terre') : (d.fini ? 'Il est mort' : 'À terre !'), 'danger'));
ZR.surEffet('ambiance4', d => ZR.son && ZR.son.ambiance && ZR.son.ambiance(d.a));
const rage = () => (ZR.nuit ? ZR.nuit.rage : 0); // 0 le soir, 1 en pleine nuit

// ---------------------------------------------------------------- un seul compte a rebours a l'ecran : le plus urgent
const COMPTEURS = {};
let compteurAffiche = null;
function compteur(cle, texte, prio) { if (texte) COMPTEURS[cle] = { texte, prio }; else delete COMPTEURS[cle]; }
function afficherCompteur() {
  let best = null; for (const k in COMPTEURS) if (!best || COMPTEURS[k].prio > best.prio) best = COMPTEURS[k];
  const t = best ? best.texte : null;
  if (t !== compteurAffiche) { compteurAffiche = t; ui('compteur', t); }
}

// ================================================================ APPARENCE : les dessins du prototype, deformes et teintes
const GEO_BOULE = new T.IcosahedronGeometry(1, 1), GEO_BOSSE = new T.DodecahedronGeometry(1, 0);
const MAT_PUSTULE = new T.MeshStandardMaterial({ color: 0x66782a, emissive: 0x3d5708, emissiveIntensity: 0.7, flatShading: true, roughness: 0.55 });
const MAT_CROUTE = new T.MeshStandardMaterial({ color: 0x2b2321, emissive: 0x160d0b, emissiveIntensity: 0.8, flatShading: true, roughness: 0.95 });
const rien = () => { };
function sprite(couleur, taille, parent, additif) {
  const s = new T.Sprite(new T.SpriteMaterial({ map: M.TEX_GLOW, color: couleur, transparent: true, depthWrite: false, blending: additif === false ? T.NormalBlending : T.AdditiveBlending }));
  s.scale.set(taille, taille, 1); s.raycast = rien; parent.add(s); return s;
}
function appliquer(Z) {
  const d = typeDe(Z);
  if (Z.pv === undefined) Z.pv = d.pv;
  Z.pvMax = d.pv;
  const S = Z.actor; if (!S || Z.look) return;
  const L = Z.look = { yeux: [], couleur: null, flash: 0, boules: [] };
  S.root.scale.set(d.sx, d.sy, d.sx); Z.taille = Z.type === 'bloc' ? 1.45 : Z.type === 'souffleur' ? 1.15 : 1;
  const mats = [S.m.material].concat(S.rmats || []);
  if (d.teinte) {
    const t = new T.Color(d.teinte);
    for (const m of mats) m.color.multiply(t);
    L.couleur = t;
  }
  L.base = mats.map(m => ({ m, shade: m.userData.shade && m.userData.shade !== 1 ? new T.Color(m.userData.shade).r : 1 }));
  // yeux : deux braises posees sur le dessin (visibles seulement quand il cherche, chasse, ou la nuit)
  for (let i = 0; i < 2; i++) { const o = sprite(0xff3018, 0.13, S.g); const c = sprite(0xffe0b0, 0.045, o); c.scale.set(0.34, 0.34, 1); o.visible = false; L.yeux.push(o); }
  if (Z.type === 'souffleur') {
    // ventre et dos boursoufles, qui luisent et respirent
    for (const [x, y, r] of [[0.07, 0.79, 0.075], [0.0, 0.73, 0.05], [0.12, 0.72, 0.038], [-0.14, 1.06, 0.06], [-0.17, 0.99, 0.036], [0.15, 1.1, 0.032], [-0.07, 0.62, 0.03]]) {
      const b = new T.Mesh(GEO_BOSSE, MAT_PUSTULE); b.position.set(x, y, 0.025); b.scale.set(r * 0.8, r, r * 0.55); b.rotation.set(x * 11, y * 7, x * 5); S.g.add(b); L.boules.push(b);
    }
    const h = sprite(0x7fd030, 1.5, S.g); h.position.set(0, 0.85, -0.05); h.material.opacity = 0.14; L.halo = h;
  }
  if (Z.type === 'bloc') { // carapace de cendre sur les epaules et la nuque
    for (const [x, y, r] of [[-0.2, 1.13, 0.105], [-0.13, 1.19, 0.07], [0.2, 1.14, 0.115], [0.14, 1.2, 0.065], [-0.25, 1.05, 0.06], [0.26, 1.05, 0.055]]) {
      const b = new T.Mesh(GEO_BOSSE, MAT_CROUTE); b.position.set(x, y, 0.01); b.scale.set(r, r * 0.75, r * 0.6); b.rotation.set(x * 7, y * 5, r * 40); S.g.add(b); L.boules.push(b);
    }
  }
  if (Z.type === 'trainard' && M.HAS('cadavres_0')) { // il rampe : le dessin couche du sol, qui avance en se tortillant
    const dec = M.flatDecal('cadavres_' + (Z.idx % 3), 0, 0, 1.75, 0, S.root);
    dec.material.color.setHex(0x8d948a); dec.position.y = 0.07; dec.renderOrder = 2; L.rampe = dec; L.u = Math.random() * 6;
  }
}

function majApparence(Z, dt, t) {
  const L = Z.look, S = Z.actor; if (!L || !S) return;
  if (Z.dead) { if (L.rampe) L.rampe.visible = false; return; }
  const d = typeDe(Z), r = rage(), chasse = Z.state === 'chasse' || Z.state === 'assaut';
  const cherche = Z.state === 'curieux' || Z.state === 'perdu';
  L.flash = Math.max(0, L.flash - dt); L.elan = Math.max(0, (L.elan || 0) - dt); L.gonfle = Math.max(0, (L.gonfle || 0) - dt);
  // couleur propre du dessin (auto-eclairage) : type + alerte + eclair quand il prend un coup
  if (L.couleur || chasse || r > 0.3 || L.flash > 0 || L.emis) {
    L.emis = true;
    const col = _c.setHex(L.flash > 0 ? 0xffffff : chasse ? (L.couleur ? 0xffc4b0 : 0xff9080) : TEINTES[Z.idx % 3]);
    if (L.couleur && L.flash <= 0) col.multiply(L.couleur);
    const force = L.flash > 0 ? 1.05 : Z.type === 'trainard' ? (chasse ? 0.28 : 0.09) : Z.type === 'souffleur' ? 0.34 : 0.42 + r * 0.04;
    for (const B of L.base) { B.m.emissive.copy(col).multiplyScalar(B.shade); B.m.emissiveIntensity = force; }
    // le socle repeint la couleur quand l'alerte change : on lui fait croire que c'est deja fait
    S.alertWas = Z.state === 'chasse' ? 1 : 0; S.emWas = S.alertWas ? 0xff8a78 : TEINTES[Z.idx % 3];
  }
  // yeux
  const rampe = !!L.rampe && Z.state !== 'saisi';
  let oc = null;
  if (chasse) oc = 0xff2a14; else if (r > 0.5) oc = 0xff3a1c; else if (cherche) oc = 0xffb428;
  const vue = S.view, tt = chasse ? 1 : cherche ? 0.8 : 0.75;
  for (let i = 0; i < 2; i++) {
    const o = L.yeux[i];
    const on = !!oc && !rampe && vue !== 2 && !(vue === 1 && i === 1) && S.g.visible;
    o.visible = on; if (!on) continue;
    o.material.color.setHex(oc); o.material.opacity = tt;
    const s = 0.15 * d.yeux * (chasse ? 1.15 : 1);
    o.scale.set(s / d.sx, s / d.sy, 1);
    if (vue === 0) o.position.set(i ? 0.082 : -0.078, 1.43, 0.06); else o.position.set(0.385, 1.4, 0.06);
  }
  if (L.rampe) {
    L.rampe.visible = rampe; S.g.visible = !rampe; S.sh.visible = !rampe;
    const p = Z.rig.root.position, v = hyp(p.x - (L.px ?? p.x), p.z - (L.pz ?? p.z)) / Math.max(dt, 1e-3);
    L.px = p.x; L.pz = p.z; L.u += dt * (1.2 + Math.min(v, 1.2) * 7);
    const w = Math.sin(L.u);
    L.rampe.rotation.y = Z.yaw + Math.PI + w * 0.13;
    L.rampe.position.set(Math.sin(Z.yaw) * w * 0.06, 0.07, Math.cos(Z.yaw) * w * 0.06);
    L.rampe.scale.set(1 - w * 0.03, 1 + w * 0.05, 1);
    L.rampe.material.emissiveIntensity = L.flash > 0 ? 1.4 : chasse ? 0.3 : 0.11;
    // deux points rouges au ras du sol : c'est tout ce qu'on voit venir
    if (rampe && (chasse || cherche || r > 0.5)) {
      if (!L.yr) { L.yr = [sprite(0xff2a14, 0.11, S.root), sprite(0xff2a14, 0.11, S.root)]; }
      L.yr.forEach((o, i) => { const c = Math.cos(Z.yaw), s = Math.sin(Z.yaw), k = i ? 0.07 : -0.07; o.visible = true; o.material.color.setHex(oc); o.position.set(s * 0.55 + c * k, 0.2, c * 0.55 - s * k); });
    } else if (L.yr) L.yr.forEach(o => o.visible = false);
  }
  if (Z.type === 'galopeur') { // penche en avant quand il court
    const veut = chasse ? (vue === 1 ? -0.3 * (S.flip || 1) : 0) : 0;
    L.pen = lerp(L.pen || 0, veut, 1 - Math.exp(-dt * 7));
    if (Math.abs(L.pen) > 0.01) S.roll = L.pen / 0.85;
  }
  if (L.elan > 0) { const k = Math.sin((1 - L.elan / 0.5) * Math.PI); S.sq = 0.11 * k; } // il se jette
  if (Z.type === 'souffleur') {
    const g = L.gonfle > 0 ? 1 + (1 - L.gonfle / 1.0) * 0.5 : 1, b = 1 + Math.sin(t * 2.6 + Z.id) * 0.07;
    S.root.scale.set(d.sx * g * b, d.sy * (1 + (g - 1) * 0.35), d.sx * g * b);
    L.halo.material.opacity = L.gonfle > 0 ? 0.65 : 0.13 + Math.sin(t * 2.6 + Z.id) * 0.05;
  }
}
const _c = new T.Color();
const TEINTES = [0xffffff, 0xf2d6cc, 0xd2dcec]; // les trois teintes du prototype

// ================================================================ BRUIT : tout s'entend. La jauge monte, quand elle deborde : la horde.
const ZB = { alerte: 0, calme: 9, repos: 0, tensionT: 0, affiche: 0, hordes: 0 };
// pas de spirale : le bruit n'appelle pas de renfort tant qu'il y en a deja assez autour, et un lieu n'en a pas une reserve infinie
const HORDES_PAR_LIEU = 3;
const plafond = () => joueurs().length > 1 ? 9 : 7;
const POIDS = { pas: 0.004, course: 0.018, coup: 0.045, tir: 0.4, moteur: 0.035, alarme: 0.16, klaxon: 0.3, spores: 0.38, casse: 0.05, clou: 0.012, cri: 0.025 };
const dernierBruit = {};
ZR.on('bruit', b => {
  if (!ZR.hote || FIDELE) return;
  const src = b.source || 'autre', now = temps;
  // les Cendreux a portee tournent la tete et viennent voir
  const r = rage();
  for (const Z of M.ZOMBIES) {
    if (Z.dead || Z.state === 'saisi' || Z.state === 'chasse' || Z.state === 'assaut' || Z.state === 'part' || Z === b.de) continue;
    const p = Z.rig.root.position, d = hyp(p.x - b.x, p.z - b.z);
    const portee = (b.force || 5) * typeDe(Z).ouie * (1 + 0.45 * r);
    if (d > portee) continue;
    const flou = Math.min(2.2, d * 0.12);
    Z.but = { x: b.x + al(-flou, flou), z: b.z + al(-flou, flou) };
    if (Z.state !== 'curieux') { Z.reflexe = al(0.15, 0.8); if (Math.random() < 0.35) ZR.effet('zson', { n: 'grogne' }); }
    Z.state = 'curieux'; Z.curT = 4 + d / 0.8;
  }
  // la jauge (les bruits continus sont comptes au plus quelques fois par seconde)
  if (src === 'moteur') { if (now - (dernierBruit.moteur || -9) < 0.9) return; dernierBruit.moteur = now; }
  let p = POIDS[src] !== undefined ? POIDS[src] : Math.min(0.25, (b.force || 5) * 0.004);
  if (src === 'coup' && b.force < 5) p = 0.01; // le couteau ne s'entend presque pas
  if (src === 'moteur' && ZB.alerte + p > 0.8) p = Math.max(0, 0.8 - ZB.alerte);
  p *= 1 + 0.3 * r;
  ZB.alerte = Math.min(1, ZB.alerte + p); ZB.calme = 0;
  const L = M.lieu;
  if (ZB.alerte >= 1 && ZB.repos <= 0 && L && !L.def.sansHorde && !L.def.final) { // le quai gere ses propres vagues
    const la = vivants().filter(Z => Z.state !== 'part').length;
    if (la < plafond() && ZB.hordes < HORDES_PAR_LIEU) {
      ZB.repos = 55; ZB.alerte = 0.3; ZB.hordes++;
      const danger = dangerCourant(), debut = !!(ZR.run && ZR.run.etape === 0);
      const n = (debut ? 3 : 2 + danger + (r > 0.5 ? 1 : 0)) + (joueurs().length > 1 ? 1 : 0);
      horde({ n: Math.min(n, plafond() + 1 - la), vers: [b.x, b.z] });
    } else ZB.alerte = 0.75; // la jauge reste haute : on le voit, on se calme
  }
});
function dangerCourant() {
  const L = M.lieu;
  return clamp((L && L.params && L.params.danger) || (ZR.run && ZR.run.destination && ZR.run.destination.danger) || 1, 1, 3);
}

// les pas des joueurs : courir s'entend, accroupi non
const pasT = [0, 0];
function bruitDesPas(dt) {
  for (const P of joueurs()) {
    const s = P.st; if (s.aTerre || s.cache || s.crouch || s.realSp < 1.0) continue;
    pasT[P.j] -= dt; if (pasT[P.j] > 0) continue;
    const court = s.realSp > 2.7;
    pasT[P.j] = court ? 0.45 : 0.8;
    ZR.bruit(s.pos.x, s.pos.z, court ? 7.5 : 3, court ? 'course' : 'pas');
    if (court) ZR.effet('onde', { x: s.pos.x, z: s.pos.z, r: 4.2, doux: 1 });
  }
}

// l'anneau au sol quand on fait du bruit
const ONDES = [];
const GEO_ONDE = new T.RingGeometry(0.965, 1, 64); GEO_ONDE.rotateX(-Math.PI / 2);
ZR.surEffet('onde', d => {
  if (d.doux && ONDES.some(o => o.doux && o.t < 0.8)) return;
  const m = new T.Mesh(GEO_ONDE, new T.MeshBasicMaterial({ color: d.r > 8 ? 0xff9a6a : 0xdbe4f0, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending }));
  m.position.set(d.x, 0.075, d.z); m.renderOrder = 3; m.userData.permanent = true; M.scene.add(m);
  ONDES.push({ m, t: 0, r: d.r, doux: d.doux, d: d.r > 8 ? 1.1 : 0.85 });
});
function majOndes(dt) {
  for (let i = ONDES.length - 1; i >= 0; i--) {
    const o = ONDES[i]; o.t += dt; const k = o.t / o.d;
    if (k >= 1) { M.scene.remove(o.m); o.m.material.dispose(); ONDES.splice(i, 1); continue; }
    o.m.scale.setScalar(0.4 + (o.r - 0.4) * (1 - (1 - k) * (1 - k)));
    o.m.material.opacity = (o.doux ? 0.28 : 0.46) * (1 - k);
  }
}

// ================================================================ LA HORDE
function libre(x, z, r) {
  const Zn = M.ZONE; if (x < Zn.x0 + 0.2 || x > Zn.x1 - 0.2 || z < Zn.z0 + 0.2 || z > Zn.z1 - 0.2) return false;
  for (const b of M.COL) if (x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r) return false;
  return true;
}
function centreJoueurs() {
  const l = joueurs().filter(p => !p.st.aTerre); const L = l.length ? l : joueurs();
  let x = 0, z = 0; for (const p of L) { x += p.st.pos.x; z += p.st.pos.z; }
  return [x / L.length, z / L.length];
}
function pointLoin(c, rMin, rMax) { // un point libre, loin des joueurs
  let best = null, bs = -1e9;
  for (let i = 0; i < 28; i++) {
    const a = Math.random() * TAU, r = al(rMin, rMax), x = c[0] + Math.sin(a) * r, z = c[1] + Math.cos(a) * r;
    const Zn = M.ZONE, cx = clamp(x, Zn.x0 + 0.5, Zn.x1 - 0.5), cz = clamp(z, Zn.z0 + 0.5, Zn.z1 - 0.5);
    if (!libre(cx, cz, 0.35)) continue;
    let dm = 1e9; for (const p of joueurs()) dm = Math.min(dm, hyp(p.st.pos.x - cx, p.st.pos.z - cz));
    const s = Math.min(dm, rMax) + Math.random() * 2;
    if (s > bs) { bs = s; best = [cx, cz]; }
  }
  return best || [c[0] + rMin, c[1]];
}
function faireDeLaPlace(n) { // retire les cadavres les plus lointains ; renvoie combien de vivants on peut ajouter
  const c = centreJoueurs();
  const morts = M.ZOMBIES.filter(Z => Z.dead).sort((a, b) => hyp(b.rig.root.position.x - c[0], b.rig.root.position.z - c[1]) - hyp(a.rig.root.position.x - c[0], a.rig.root.position.z - c[1]));
  while (M.ZOMBIES.length + n > MAX + 6 && morts.length) M.retirerZombie(morts.shift());
  return Math.max(0, MAX - vivants().length);
}
function chemin(x, z) { // petite ronde autour d'un point
  const p = [];
  for (let i = 0; i < 3; i++) {
    let q = null;
    for (let k = 0; k < 8 && !q; k++) { const a = al(0, TAU), r = al(1.5, 4); const px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; if (libre(px, pz, 0.35)) q = [px, pz]; }
    p.push(q || [x, z]);
  }
  return p;
}
function creer(o) {
  const Z = M.spawnZombie({ x: o.x, z: o.z, yaw: o.yaw !== undefined ? o.yaw : al(0, TAU), path: o.path || chemin(o.x, o.z), type: o.type, skin: o.skin });
  return Z;
}
function peupler(liste) {
  if (!ZR.hote) return [];
  const place = faireDeLaPlace(liste.length);
  return liste.slice(0, place).map(creer);
}
function horde(o) { // { depuis: [x,z], n, vers }
  if (!ZR.hote) return [];
  o = o || {};
  const c = centreJoueurs(), vers = o.vers || c;
  const depuis = o.depuis || pointLoin(c, 13, 18);
  const n = Math.min(o.n || 5, faireDeLaPlace(o.n || 5)), danger = dangerCourant(), l = [];
  for (let i = 0; i < n; i++) {
    let x = depuis[0], z = depuis[1];
    for (let k = 0; k < 12; k++) { const px = depuis[0] + al(-3.5, 3.5), pz = depuis[1] + al(-3.5, 3.5); if (libre(px, pz, 0.35)) { x = px; z = pz; break; } }
    let type = 'errant';
    if (i === 1 || (i === 4 && rage() > 0.4)) type = 'galopeur';
    else if (i === 2 && danger >= 2) type = 'souffleur';
    else if (i === 3 && danger >= 3) type = 'bloc';
    else if (i === 5) type = 'trainard';
    const Z = creer({ x, z, type, yaw: Math.atan2(vers[0] - x, vers[1] - z) });
    Z.state = 'curieux'; Z.but = { x: vers[0] + al(-1, 1), z: vers[1] + al(-1, 1) }; Z.curT = 20; Z.horde = 28; Z.reflexe = al(0, 0.8); Z.deHorde = true;
    l.push(Z);
  }
  if (l.length) {
    ZB.tensionT = 28; ZB.ambAvant = true;
    // l'annonce ne revient pas a chaque vague : une fois toutes les 40 s au plus
    const t = performance.now(); if (!ZB.annonceT || t - ZB.annonceT > 40000) { ZB.annonceT = t; ZR.effet('annonce4', { t: 'Ils arrivent', k: 'danger' }); }
    ZR.effet('zson', { n: 'horde' }); ZR.effet('ambiance4', { a: 'tension' });
  }
  return l;
}

// ================================================================ IA
function segBoite(ax, az, bx, bz, b, e) { // fraction ou le segment entre dans la boite (grossie de e), ou -1
  let t0 = 0, t1 = 1;
  const d = [bx - ax, bz - az], o = [ax, az], mi = [b.x0 - e, b.z0 - e], ma = [b.x1 + e, b.z1 + e];
  for (let i = 0; i < 2; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (o[i] < mi[i] || o[i] > ma[i]) return -1; continue; }
    let u = (mi[i] - o[i]) / d[i], v = (ma[i] - o[i]) / d[i]; if (u > v) { const w = u; u = v; v = w; }
    if (u > t0) t0 = u; if (v < t1) t1 = v; if (t0 > t1) return -1;
  }
  return t0;
}
function vueLibre(ax, az, bx, bz) { // les murs et grands meubles cachent ; les petits objets non
  for (const b of M.COL) { if (Math.max(b.x1 - b.x0, b.z1 - b.z0) < 1.2) continue; if (segBoite(ax, az, bx, bz, b, 0) >= 0) return false; }
  return true;
}
function contourner(Z, tx, tz) { // si un obstacle barre la route : viser le coin qui fait le moins de detour
  const p = Z.rig.root.position;
  let hit = null, bt = 2;
  for (const b of M.COL) { const t = segBoite(p.x, p.z, tx, tz, b, 0.26); if (t >= 0 && t < bt) { if (tx > b.x0 - 0.3 && tx < b.x1 + 0.3 && tz > b.z0 - 0.3 && tz < b.z1 + 0.3) continue; bt = t; hit = b; } }
  if (!hit) { Z.coin = null; return null; }
  const e = 0.55, coins = [[hit.x0 - e, hit.z0 - e], [hit.x1 + e, hit.z0 - e], [hit.x1 + e, hit.z1 + e], [hit.x0 - e, hit.z1 + e]];
  let best = null, bs = 1e9;
  coins.forEach((c, i) => {
    const d0 = hyp(c[0] - p.x, c[1] - p.z); if (d0 < 0.35) return;
    if (segBoite(p.x, p.z, c[0], c[1], hit, 0.2) >= 0) return; // on ne traverse pas l'obstacle pour atteindre le coin
    let s = d0 + hyp(tx - c[0], tz - c[1]);
    if (segBoite(c[0], c[1], tx, tz, hit, 0.2) >= 0) s += 2.5;
    if (!libre(c[0], c[1], 0.2)) s += 6;
    if (Z.coin === i) s -= 0.8; // il garde son idee, pas de danse sur place
    if (s < bs) { bs = s; best = i; }
  });
  if (best === null) return null;
  Z.coin = best; return { x: coins[best][0], z: coins[best][1] };
}
const _v = new T.Vector3();
function aller(Z, x, z, vitesse, dt) { // marche vers (x,z) en evitant les murs ; renvoie la vitesse reelle
  const p = Z.rig.root.position, L = M.lieu;
  let wp = L && L.def.passage ? L.def.passage(p.x, p.z, x, z, Z) : null;
  if (!wp) wp = contourner(Z, x, z);
  _v.set(wp ? wp.x : x, 0, wp ? wp.z : z);
  const ox = p.x, oz = p.z;
  const v = M.bougerZombie(Z, _v, vitesse, dt);
  // coince : un pas de cote
  Z.bloqueT = (Z.bloqueT || 0) + dt;
  if (Z.pasCote > 0) { Z.pasCote -= dt; p.x += Math.cos(Z.yaw) * Z.cote * vitesse * dt; p.z -= Math.sin(Z.yaw) * Z.cote * vitesse * dt; M.resolve(p, 0.3); }
  if (Z.bloqueT > 1.1) {
    if (vitesse > 0.25 && hyp(p.x - (Z.bx ?? 1e9), p.z - (Z.bz ?? 1e9)) < vitesse * 0.28) { Z.pasCote = 0.7; Z.cote = Math.random() < 0.5 ? -1 : 1; Z.coin = null; }
    Z.bloqueT = 0; Z.bx = p.x; Z.bz = p.z;
  }
  return dt > 0 ? Math.max(v * 0.6, hyp(p.x - ox, p.z - oz) / dt) : 0;
}
function regarde(Z, x, z, k) { Z.yaw = M.angLerp(Z.yaw, Math.atan2(x - Z.rig.root.position.x, z - Z.rig.root.position.z), k); }

function percevoir(Z) { // le joueur qu'il voit ou sent le mieux : { C, d, force } (force 0 = rien)
  const p = Z.rig.root.position, def = typeDe(Z), r = rage();
  let best = null;
  for (const C of joueurs()) {
    const s = C.st; if (s.aTerre || s.cache) continue;
    const dx = s.pos.x - p.x, dz = s.pos.z - p.z, d = hyp(dx, dz);
    const f = (Math.sin(Z.yaw) * dx + Math.cos(Z.yaw) * dz) / (d || 1);
    const chasse = Z.state === 'chasse';
    const portee = def.vue * (1 + 0.35 * r) * (s.crouch ? 0.42 : 1) * (chasse ? 1.35 : 1);
    const proche = s.crouch ? 0.9 : 2.4 * Math.min(1, s.realSp / 1.5 + 0.2) * (1 + 0.25 * r);
    let force = 0;
    if (d < portee && f > (chasse ? -0.1 : 0.38)) force = 1.15 - d / portee * 0.75;
    if (d < proche) force = Math.max(force, 1.3);
    if (force > 0 && !vueLibre(p.x, p.z, s.pos.x, s.pos.z)) force = 0;
    if (force > 0 && (!best || d < best.d)) best = { C, d, force };
  }
  return best;
}
function chasser(Z, C) {
  const neuf = Z.state !== 'chasse';
  Z.state = 'chasse'; Z.perte = 4.5; Z.vu = 1;
  Z.dernier = { x: C.st.pos.x, z: C.st.pos.z }; Z.proie = C.j;
  if (neuf) {
    Z.reflexe = Z.type === 'galopeur' ? 0.4 : 0.55; // le temps du cri : la fenetre pour reagir
    ZR.effet('zson', { n: Z.type === 'galopeur' ? 'galop' : 'grogne' });
    const p = Z.rig.root.position;
    if (temps - (dernierBruit.cri || -9) > 1.2) { dernierBruit.cri = temps; ZR.emit('bruit', { x: C.st.pos.x, z: C.st.pos.z, force: hyp(C.st.pos.x - p.x, C.st.pos.z - p.z) + 4, source: 'cri', de: Z }); }
    if (Z.type === 'souffleur' && !(Z.spores > temps)) { Z.spores = temps + 14; Z.gonfle = 1.0; ZR.effet('zgonfle', { id: Z.id }); }
  }
}
function perdre(Z, duree) { Z.state = 'perdu'; Z.fouilleT = duree; Z.vu = 0.2; Z.coinT = 0; Z.horde = 0; }

let temps = 0;
const mordu = [], REPIT = 1.25;
function ia(Z, dt, t) {
  const p = Z.rig.root.position, def = typeDe(Z), r = rage();
  if (Z.pv === undefined) appliquer(Z);
  // un zombie recu de l'ancien hote (ou force en chasse) n'a que son etat, pas la memoire qui va avec
  if ((Z.state === 'chasse' && !Z.dernier) || (Z.state === 'part' && !Z.but)) { Z.state = 'erre'; Z.vu = 0; }
  if (!(Z.curT >= -99)) Z.curT = 4;
  if (!(Z.fouilleT >= -99)) Z.fouilleT = 4;
  if (Z.kx || Z.kz) { // recul
    p.x += Z.kx * dt; p.z += Z.kz * dt; M.resolve(p, 0.3);
    const k = Math.exp(-dt * 9); Z.kx *= k; Z.kz *= k; if (hyp(Z.kx, Z.kz) < 0.05) Z.kx = Z.kz = 0;
  }
  if (Z.state === 'agrippe') { M.animerZombie(Z, 0, dt, t); return; } // saisie : js/saisie.js le tient colle au joueur
  if (Z.state === 'part') { // l'aube : ils s'en vont
    M.animerZombie(Z, aller(Z, Z.but.x, Z.but.z, Z.vitPart || def.curieux, dt), dt, t);
    Z.partT = (Z.partT || 0) + dt;
    const c = centreJoueurs();
    if (hyp(Z.but.x - p.x, Z.but.z - p.z) < 1 || (Z.partT > 18 && hyp(c[0] - p.x, c[1] - p.z) > 11)) M.retirerZombie(Z);
    return;
  }
  if (Z.stun > 0) { Z.stun -= dt; M.animerZombie(Z, 0, dt, t); return; }
  if (Z.gonfle > 0) { // le souffleur se gonfle puis crache
    Z.gonfle -= dt; M.animerZombie(Z, 0, dt, t);
    if (Z.gonfle <= 0) cracher(Z);
    return;
  }
  const vu = percevoir(Z);
  if (Z.state !== 'chasse') {
    if (vu) {
      Z.vu = (Z.vu || 0) + dt * vu.force * vu.force * (2.3 + 2 * r);
      if (Z.vu >= 1) chasser(Z, vu.C);
      else if (Z.vu > 0.4 && Z.state !== 'assaut') { Z.state = 'curieux'; Z.but = { x: vu.C.st.pos.x, z: vu.C.st.pos.z }; Z.curT = 5; }
    } else Z.vu = Math.max(0, (Z.vu || 0) - dt * 0.55);
  }
  // le galopeur s'essouffle : apres quelques secondes de course il s'arrete pour reprendre, on peut le semer ou l'achever
  if (Z.type === 'galopeur' && Z.state === 'chasse') { Z.souffle = (Z.souffle || 0) + dt; if (Z.souffle > 5.5) { Z.souffle = 0; Z.stun = 2.4; ZR.effet('zson', { n: 'grogne' }); M.animerZombie(Z, 0, dt, t); return; } }
  const v1 = 1 + r * (Z.type === 'galopeur' ? 0.07 : 0.32);
  let vit = 0;
  if (Z.reflexe > 0) { Z.reflexe -= dt; const q = Z.state === 'chasse' ? Z.dernier : Z.but; if (q) regarde(Z, q.x, q.z, 1 - Math.exp(-dt * 6)); }
  else if (Z.state === 'chasse') {
    if (vu) { Z.perte = 4.5; Z.dernier.x = vu.C.st.pos.x; Z.dernier.z = vu.C.st.pos.z; Z.proie = vu.C.j; } else Z.perte -= dt;
    const proie = M.joueurPar(Z.proie);
    if (!proie || proie.aTerre || proie.cache) perdre(Z, 4);
    else if (!vu && (Z.perte <= 0 || hyp(Z.dernier.x - p.x, Z.dernier.z - p.z) < 0.7)) perdre(Z, 6);
    else {
      const d = hyp(proie.pos.x - p.x, proie.pos.z - p.z), q = vu ? vu.C.st.pos : Z.dernier;
      if (Z.atk > 0) {
        Z.atk -= dt; regarde(Z, proie.pos.x, proie.pos.z, 1 - Math.exp(-dt * 9));
        if (Z.atk <= 0) {
          // un repit apres chaque morsure : a plusieurs ils ne vident pas la vie en une seconde, on a le temps de fuir
          if (d < def.portee + 0.3 && temps - (mordu[Z.proie] === undefined ? -9 : mordu[Z.proie]) > REPIT && vueLibre(p.x, p.z, proie.pos.x, proie.pos.z)) {
            mordu[Z.proie] = temps;
            if (ZR.saisie && Z.type !== 'trainard' && ZR.saisie.tenter(Z, Z.proie)) return; // il l'attrape : lutte (js/saisie.js)
            M.blesser(Z.proie, def.degats, (proie.pos.x - p.x) / (d || 1), (proie.pos.z - p.z) / (d || 1));
            if (Z.type === 'trainard') ZR.effet('agrippe', { j: Z.proie });
            ZR.effet('zson', { n: 'degat' });
          }
          Z.stun = def.recup;
        }
      } else if (vu && vu.d < def.portee && !(proie.action && proie.action.type === 'tuer')) { Z.atk = def.elan; ZR.effet('zattaque', { id: Z.id }); }
      else vit = aller(Z, q.x, q.z, def.chasse * v1, dt);
    }
  } else if (Z.state === 'curieux') {
    if (!Z.but) Z.but = { x: p.x, z: p.z };
    Z.curT -= dt;
    if (Z.horde > 0) { // la horde sait a peu pres ou vous etes
      Z.horde -= dt; Z.suivi = (Z.suivi || 0) - dt;
      if (Z.suivi <= 0) { Z.suivi = al(2, 3.5); const C = M.cibleDe(p.x, p.z); if (C) { Z.but = { x: C.st.pos.x + al(-1.5, 1.5), z: C.st.pos.z + al(-1.5, 1.5) }; Z.curT = 8; } }
    }
    vit = aller(Z, Z.but.x, Z.but.z, def.curieux * v1 * (Z.horde > 0 ? 1.45 : 1), dt);
    if (hyp(Z.but.x - p.x, Z.but.z - p.z) < 0.8 || Z.curT <= 0) perdre(Z, al(3, 5));
  } else if (Z.state === 'perdu') { // il cherche, tourne la tete, fait quelques pas
    Z.fouilleT -= dt; Z.coinT -= dt;
    if (Z.coinT <= 0) { Z.coinT = al(1.2, 2.4); Z.tourne = { x: p.x + al(-3, 3), z: p.z + al(-3, 3), marche: Math.random() < 0.55 }; }
    if (Z.tourne) { if (Z.tourne.marche) vit = aller(Z, Z.tourne.x, Z.tourne.z, def.erre, dt); else regarde(Z, Z.tourne.x, Z.tourne.z, 1 - Math.exp(-dt * 2.5)); }
    if (Z.fouilleT <= 0) {
      const L = M.lieu;
      if (Z.deHorde && L && !L.def.sansHorde && !L.def.final) { // la horde n'a rien trouve : elle repart. C'est la recompense du silence.
        const q = pointLoin(centreJoueurs(), 18, 26); Z.state = 'part'; Z.but = { x: q[0], z: q[1] }; Z.partT = 0;
      } else { Z.state = 'erre'; Z.path = chemin(p.x, p.z); Z.pi = 0; Z.wait = 1; }
    }
  } else if (Z.state === 'assaut') {
    const L = M.lieu;
    if (L && L.def.assaut) vit = L.def.assaut(Z, dt, def); else Z.state = 'erre';
  } else {
    Z.state = 'erre'; Z.wait -= dt;
    if (Z.wait <= 0 && Z.path && Z.path.length) {
      const wp = Z.path[Z.pi % Z.path.length];
      vit = aller(Z, wp[0], wp[1], def.erre * (1 + 0.5 * r), dt);
      Z.wpT = (Z.wpT || 0) + dt;
      if (hyp(wp[0] - p.x, wp[1] - p.z) < 0.5 || Z.wpT > 14) { Z.pi = (Z.pi + 1) % Z.path.length; Z.wait = al(1.2, 3.5) * (1 - 0.6 * r); Z.wpT = 0; }
    }
  }
  M.animerZombie(Z, vit, dt, t);
}
function separer() { // ils ne se superposent pas
  const l = vivants();
  for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
    const a = l[i].rig.root.position, b = l[j].rig.root.position, dx = b.x - a.x, dz = b.z - a.z, d = hyp(dx, dz);
    const m = (l[i].type === 'bloc' || l[j].type === 'bloc') ? 0.95 : 0.62;
    if (d < m && d > 0.001 && l[i].state !== 'saisi' && l[j].state !== 'saisi') {
      const k = (m - d) * 0.25 / d; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k;
      M.resolve(a, 0.28); M.resolve(b, 0.28);
    }
  }
}

// ---------------------------------------------------------------- spores du souffleur
const NUAGES = [];
function cracher(Z) { const p = Z.rig.root.position; Z.vide = true; ZR.effet('spores', { x: p.x, z: p.z }); ZR.emit('bruit', { x: p.x, z: p.z, force: 24, source: 'spores', de: Z }); ZR.effet('onde', { x: p.x, z: p.z, r: 11 }); }
ZR.surEffet('spores', d => {
  son('spores');
  const g = new T.Group(); g.position.set(d.x, 0, d.z); g.userData.permanent = true; M.scene.add(g);
  const l = [];
  for (let i = 0; i < 34; i++) {
    const gros = i < 16, s = new T.Sprite(new T.SpriteMaterial({ map: gros ? M.TEX_SOFT : M.TEX_GLOW, color: gros ? (i % 2 ? 0x7e9c34 : 0x52702a) : 0xcdf070, transparent: true, depthWrite: false, opacity: 0, blending: gros ? T.NormalBlending : T.AdditiveBlending }));
    const a = al(0, TAU), r = gros ? al(0.3, 2.1) : al(0.2, 2.5);
    l.push({ s, a, r, y: al(0.3, gros ? 1.4 : 2.1), t: gros ? al(1.4, 2.4) : al(0.06, 0.14), ph: al(0, TAU), gros }); g.add(s);
  }
  NUAGES.push({ g, l, t: 0, x: d.x, z: d.z, tick: 0.35 });
});
function majNuages(dt) {
  for (let i = NUAGES.length - 1; i >= 0; i--) {
    const N = NUAGES[i]; N.t += dt;
    const k = Math.min(1, N.t / 0.7), fin = clamp((6 - N.t) / 1.8, 0, 1);
    for (const q of N.l) {
      const ex = 1 - (1 - k) * (1 - k);
      q.s.position.set(Math.sin(q.a + N.t * 0.15) * q.r * ex, 0.8 + (q.y - 0.8) * ex + Math.sin(N.t * 2 + q.ph) * 0.08, Math.cos(q.a + N.t * 0.15) * q.r * ex);
      const s = q.t * (0.4 + 0.6 * ex) * (1 + N.t * 0.05); q.s.scale.set(s, s, 1);
      q.s.material.opacity = (q.gros ? 0.42 : 0.85) * fin * Math.min(1, N.t * 5);
    }
    if (ZR.hote && N.t < 5) { N.tick -= dt; if (N.tick <= 0) { N.tick = 0.7; for (const C of joueurs()) { const s = C.st; if (!s.aTerre && !s.cache && hyp(s.pos.x - N.x, s.pos.z - N.z) < 2.4) M.blesser(C.j, 6, 0, 0); } } }
    if (N.t > 6) { M.scene.remove(N.g); for (const q of N.l) q.s.material.dispose(); NUAGES.splice(i, 1); }
  }
}
ZR.on('zombieMort', Z => {
  if (!ZR.hote || Z.type !== 'souffleur' || Z.vide) return;
  const p = Z.rig.root.position;
  if (joueurs().some(C => !C.st.aTerre && hyp(C.st.pos.x - p.x, C.st.pos.z - p.z) < 4)) cracher(Z);
});
ZR.surEffet('zgonfle', d => { const Z = M.ZOMBIES.find(q => q.id === d.id); if (Z && Z.look) Z.look.gonfle = 1.0; son('grogne'); });
ZR.surEffet('zattaque', d => { const Z = M.ZOMBIES.find(q => q.id === d.id); if (Z && Z.look) Z.look.elan = 0.5; });
// le trainard agrippe les chevilles : on se traine un instant
let agrippeT = 0, vitesseAvant = null;
ZR.surEffet('agrippe', d => { if (d.j !== ZR.moi) return; if (agrippeT <= 0) vitesseAvant = ST.vitesseK; agrippeT = 1.7; ST.vitesseK = 0.32; });

// ================================================================ COMBAT
// couteau : court et silencieux. batte : large, repousse, s'entend. pistolet : tue de loin, tout le quartier l'entend.
const ARMES = {
  couteau: { delai: 0.22, portee: 1.65, cone: 0.45, degats: 1.05, recul: 2.2, sonne: 0.3, cibles: 1, bruit: 2.5 },
  batte: { delai: 0.33, portee: 2.2, cone: 0.15, degats: 1.5, recul: 7.5, sonne: 0.95, cibles: 2, bruit: 9 },
  pistolet: { delai: 0.17, portee: 17, cone: 0.9, degats: 4, recul: 5, sonne: 0.8, cibles: 1, bruit: 38 },
};
function viser(x, z, yaw, arme, large) { // auto-visee indulgente : les cibles dans l'axe, la meilleure d'abord
  const A = ARMES[arme] || ARMES.couteau, l = [];
  for (const Z of M.ZOMBIES) {
    if (Z.dead || Z.state === 'saisi') continue;
    const p = Z.rig.root.position, dx = p.x - x, dz = p.z - z, d = hyp(dx, dz);
    if (d > A.portee + (Z.type === 'bloc' ? 0.35 : 0)) continue;
    const da = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - yaw), Math.cos(Math.atan2(dx, dz) - yaw)));
    if (arme === 'pistolet') {
      const lat = Math.sin(Math.min(da, 1.5)) * d;
      if (!(da < (large ? 0.75 : 0.45) || (da < 1.2 && lat < 1.1))) continue;
      if (!vueLibre(x, z, p.x, p.z)) continue;
      l.push({ Z, d, s: da * 7 + d * 0.35 });
    } else {
      if (d > 0.6 && Math.cos(da) < (large ? -0.2 : A.cone)) continue;
      if (d > 0.8 && !vueLibre(x, z, p.x, p.z)) continue;
      l.push({ Z, d, s: d + da * 0.5 });
    }
  }
  return l.sort((a, b) => a.s - b.s);
}
ZR.on('attaque', ({ arme }) => { // le perso se tourne vers sa cible
  if (FIDELE) return;
  if (arme === 'pistolet' && !(sac().balles > 0)) { // vide : le couteau revient tout seul dans la main
    if (window.PERSO) { if (PERSO.S.atk) PERSO.S.atk.fired = true; PERSO.setWeapon(ZR.run && ZR.run.armes && ZR.run.armes.batte ? 1 : 0); }
    son('clic'); ui('sacVoir'); return;
  }
  const c = viser(ST.pos.x, ST.pos.z, ST.yaw, arme, true)[0];
  if (c) { const p = c.Z.rig.root.position; ST.yaw = Math.atan2(p.x - ST.pos.x, p.z - ST.pos.z); }
  son(arme === 'pistolet' ? 'tir' : 'coup');
});
const COUPS = [];
ZR.surDemande('coup', (d, j) => {
  if (FIDELE || !ARMES[d.arme]) return;
  if (d.arme === 'pistolet') {
    if (!(sac().balles > 0)) return;
    sac().balles--;
  }
  COUPS.push({ d, j, t: ARMES[d.arme].delai });
});
function frapper(d, j) {
  const A = ARMES[d.arme], s = M.joueurPar(j); if (!s || s.aTerre) return;
  const x = s.pos.x, z = s.pos.z, cibles = viser(x, z, d.yaw, d.arme).slice(0, A.cibles);
  if (d.arme === 'pistolet') {
    const c = cibles[0];
    const tx = c ? c.Z.rig.root.position.x : x + Math.sin(d.yaw) * 14, tz = c ? c.Z.rig.root.position.z : z + Math.cos(d.yaw) * 14;
    ZR.effet('tir', { x: x + Math.sin(d.yaw) * 0.6, z: z + Math.cos(d.yaw) * 0.6, tx, tz });
    ZR.bruit(x, z, A.bruit, 'tir'); ZR.effet('onde', { x, z, r: 15 });
  } else if (cibles.length) {
    ZR.bruit(x, z, A.bruit, 'coup'); if (d.arme === 'batte') ZR.effet('onde', { x, z, r: 6 });
  }
  for (const c of cibles) {
    const p = c.Z.rig.root.position, dx = p.x - x, dz = p.z - z, l = hyp(dx, dz) || 1;
    toucher(c.Z, A, dx / l, dz / l, j, d.arme);
  }
}
function toucher(Z, A, dx, dz, j, arme) {
  if (Z.pv === undefined) appliquer(Z);
  if (Z.state === 'agrippe' && ZR.saisie) ZR.saisie.liberer(Z, 'aide'); // le coequipier libere celui qui est tenu
  const lourd = Z.type === 'bloc';
  // un coup sur un Cendreux qui n'a rien vu venir fait double
  Z.pv -= A.degats * (Z.state === 'chasse' || Z.state === 'assaut' ? 1 : 2);
  const mort = Z.pv <= 0;
  ZR.effet('zhit', { id: Z.id, dx, dz, a: arme, m: mort ? 1 : 0 });
  if (mort) { M.tuerZombie(Z, new T.Vector3(dx, 0, dz)); return; }
  const k = lourd ? 0.22 : 1;
  Z.kx = dx * A.recul * k; Z.kz = dz * A.recul * k;
  Z.stun = A.sonne * (lourd ? 0.35 : 1); Z.atk = lourd && arme === 'couteau' ? Z.atk : 0; Z.gonfle = 0;
  const s = M.joueurPar(j);
  if (s) { chasser(Z, { j, st: s }); Z.reflexe = 0; }
}
ZR.surEffet('zhit', d => {
  const Z = M.ZOMBIES.find(q => q.id === d.id); if (!Z) return;
  const p = Z.rig.root.position, dir = new T.Vector3(d.dx, 0, d.dz);
  M.burst(new T.Vector3(p.x, Z.type === 'trainard' ? 0.35 : 1.3, p.z), dir, d.a === 'couteau' ? 9 : 16);
  if (Math.random() < 0.7) { const t = M.decal(p.x + d.dx * 0.6, p.z + d.dz * 0.6, 0.28); if (t && M.lieu) M.lieu.g.add(t); }
  if (Z.look) Z.look.flash = 0.11;
  if (Z.actor) Z.actor.sqv = (Z.actor.sqv || 0) - 0.9;
  const mien = hyp(p.x - ST.pos.x, p.z - ST.pos.z) < 3;
  if (mien) M.CAM.shake = d.a === 'batte' ? 0.2 : 0.11;
  son(d.m ? 'mort_z' : 'touche');
});
const TRAITS = [];
ZR.surEffet('tir', d => {
  const len = Math.max(0.2, hyp(d.tx - d.x, d.tz - d.z));
  const m = new T.Mesh(new T.BoxGeometry(0.025, 0.025, len), new T.MeshBasicMaterial({ color: 0xffdf9a, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false }));
  m.position.set((d.x + d.tx) / 2, 1.25, (d.z + d.tz) / 2); m.rotation.y = Math.atan2(d.tx - d.x, d.tz - d.z);
  m.userData.permanent = true; M.scene.add(m);
  TRAITS.push({ m, t: 0 });
  eclair.position.set(d.x, 1.4, d.z); M.CAM.shake = Math.max(M.CAM.shake, 0.09);
});
const eclair = new T.PointLight(0xffc070, 0, 10, 1.6); eclair.userData.permanent = true; if (!FIDELE) M.scene.add(eclair);
function majTraits(dt) {
  let e = 0;
  for (let i = TRAITS.length - 1; i >= 0; i--) {
    const q = TRAITS[i]; q.t += dt; q.m.material.opacity = Math.max(0, 0.9 - q.t * 9); if (q.t < 0.07) e = 24;
    if (q.t > 0.12) { M.scene.remove(q.m); q.m.geometry.dispose(); q.m.material.dispose(); TRAITS.splice(i, 1); }
  }
  eclair.intensity = e;
}

// ================================================================ A TERRE
// En duo : l'autre a 30 s pour relever (appui maintenu). Seul : un bandage permet de se relever, une seule fois.
const TERRE = { t: [0, 0], mort: [0, 0], solo: 0 };
const SANG = 30;
let secondRepli = false;
const dejaServi = () => ZR.run ? !!ZR.run.secondSouffle : secondRepli;
ZR.sursis = () => { // appele par le socle avant de declarer la fin : seul, avec un bandage, il reste une chance
  if (FIDELE || joueurs().length > 1 || !(sac().bandages > 0) || dejaServi()) return false;
  TERRE.solo = 12; return true;
};
ZR.on('aTerre', j => {
  if (!ZR.hote) return;
  if (joueurs().some(p => p.j !== j && !p.st.aTerre)) { TERRE.t[j] = SANG; TERRE.mort[j] = 0; ZR.effet('terre4', { j }); }
});
ZR.surDemande('relever', (d, j) => {
  const a = 1 - j, s = M.joueurPar(a), moi = M.joueurPar(j);
  if (!s || !moi || !s.aTerre || moi.aTerre || TERRE.mort[a] || hyp(s.pos.x - moi.pos.x, s.pos.z - moi.pos.z) > 2.6) return;
  TERRE.t[a] = 0; M.relever(a, 45); repousser(s.pos, 2.4); ZR.effet('zson', { n: 'releve' });
});
ZR.surDemande('bander', (d, j) => {
  const s = M.joueurPar(j); if (!s || !s.aTerre || TERRE.solo <= 0 || !(sac().bandages > 0)) return;
  sac().bandages--; if (ZR.run) ZR.run.secondSouffle = true; else secondRepli = true;
  TERRE.solo = 0; M.relever(j, 40); repousser(s.pos, 3.2); ZR.effet('zson', { n: 'releve' }); ui('sacVoir');
});
function repousser(pos, dur) { // un instant de repit quand on se releve
  for (const Z of M.ZOMBIES) {
    if (Z.dead) continue;
    const p = Z.rig.root.position, dx = p.x - pos.x, dz = p.z - pos.z, d = hyp(dx, dz);
    if (d < 2.6) { Z.kx = dx / (d || 1) * 7; Z.kz = dz / (d || 1) * 7; Z.stun = dur; Z.atk = 0; }
  }
}
M.ajouterAction(() => {
  const P = M.partenaire; if (FIDELE || !P || !P.st.aTerre || TERRE.mort[1 - ZR.moi] || ST.cache) return null;
  if (hyp(P.st.pos.x - ST.pos.x, P.st.pos.z - ST.pos.z) > 1.9) return null;
  return { prio: 9, texte: 'Relever', duree: 3, faire: () => ZR.demande('relever', {}) };
});
const bouton = document.createElement('button');
bouton.id = 'zr-bander'; bouton.className = 'ui'; bouton.type = 'button'; bouton.hidden = true; bouton.textContent = 'Se bander';
document.body.appendChild(bouton);
bouton.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); ZR.demande('bander', {}); });
window.addEventListener('keydown', e => { if (!bouton.hidden && (e.code === 'KeyE' || e.code === 'Space')) ZR.demande('bander', {}); });
// repere au-dessus d'un coequipier a terre : on le retrouve dans le noir
const repere = new T.Mesh(new T.RingGeometry(0.55, 0.66, 32), new T.MeshBasicMaterial({ color: 0xff5a40, transparent: true, opacity: 0.7, depthWrite: false }));
repere.rotation.x = -Math.PI / 2; repere.renderOrder = 4; repere.visible = false; repere.userData.permanent = true; if (!FIDELE) M.scene.add(repere);
function majTerre(dt, t) {
  if (ZR.hote) {
    for (const j of [0, 1]) {
      const s = M.joueurPar(j);
      if (!s || !s.aTerre) { TERRE.t[j] = 0; TERRE.mort[j] = 0; continue; }
      if (TERRE.t[j] > 0) {
        TERRE.t[j] -= dt;
        if (TERRE.t[j] <= 0) { TERRE.t[j] = 0; TERRE.mort[j] = 1; ZR.effet('terre4', { j, fini: 1 }); ZR.emit('mortDefinitive', j); }
      }
    }
    if (TERRE.solo > 0) {
      if (!ST.aTerre) TERRE.solo = 0;
      else { TERRE.solo -= dt; if (TERRE.solo <= 0) { TERRE.solo = 0; ZR.emit('tousATerre'); } }
    }
  }
  const moi = TERRE.t[ZR.moi], lui = TERRE.t[1 - ZR.moi], P = M.partenaire;
  if (TERRE.solo > 0 && ST.aTerre) compteur('terre', 'Tu saignes ' + Math.ceil(TERRE.solo), 9);
  else if (moi > 0 && ST.aTerre) compteur('terre', 'Tu saignes ' + Math.ceil(moi), 9);
  else if (lui > 0 && P && P.st.aTerre) compteur('terre', 'Relève-le ' + Math.ceil(lui), 8);
  else compteur('terre', null);
  const b = !(TERRE.solo > 0 && ST.aTerre); if (bouton.hidden !== b) bouton.hidden = b;
  repere.visible = !!(P && P.st.aTerre && !TERRE.mort[1 - ZR.moi]);
  if (repere.visible) { repere.position.set(P.st.pos.x, 0.08, P.st.pos.z); repere.scale.setScalar(1 + Math.sin(t * 5) * 0.12); }
}
ZR.on('lieu', () => {
  ZB.alerte = 0; ZB.repos = 0; ZB.tensionT = 0; ZB.hordes = 0; TERRE.solo = 0; COUPS.length = 0; mordu.length = 0;
  for (let i = NUAGES.length - 1; i >= 0; i--) { M.scene.remove(NUAGES[i].g); NUAGES.splice(i, 1); }
  for (const k in COMPTEURS) delete COMPTEURS[k];
});

// ================================================================ boucle
let menageT = 0;
ZR.on('maj', (dt, t) => {
  if (FIDELE) return;
  temps += dt;
  if (ZR.hote) {
    ZB.calme += dt; ZB.repos = Math.max(0, ZB.repos - dt);
    if (ZB.calme > 2.5) ZB.alerte = Math.max(0, ZB.alerte - dt * 0.045 * (1 - 0.4 * rage()));
    bruitDesPas(dt);
    for (let i = COUPS.length - 1; i >= 0; i--) { const c = COUPS[i]; c.t -= dt; if (c.t <= 0) { COUPS.splice(i, 1); frapper(c.d, c.j); } }
    separer();
    if (ZB.tensionT > 0) {
      ZB.tensionT -= dt;
      if (ZB.tensionT <= 0) {
        if (vivants().some(Z => Z.state === 'chasse')) ZB.tensionT = 6;
        else ZR.effet('ambiance4', { a: ZR.nuit && ZR.nuit.rage > 0.5 ? 'nuit' : 'soir' });
      }
    }
    menageT -= dt; if (menageT <= 0) { menageT = 3; if (M.ZOMBIES.length > MAX + 6) faireDeLaPlace(0); }
  }
  for (const Z of M.ZOMBIES) majApparence(Z, dt, t);
  if (agrippeT > 0) { agrippeT -= dt; if (agrippeT <= 0) ST.vitesseK = vitesseAvant; }
  // la jauge de bruit n'apparait que quand elle monte
  const k = ZB.alerte > 0.07 ? ZB.alerte : 0;
  if (Math.abs(k - ZB.affiche) > 0.015 || (k === 0 && ZB.affiche !== 0)) { ZB.affiche = k; ui('bruit', k); }
  majOndes(dt); majNuages(dt); majTraits(dt); majTerre(dt, t); afficherCompteur();
});

ZR.synchro('zb', {
  ecrire: () => FIDELE ? undefined : { a: Math.round(ZB.alerte * 100), t: [Math.ceil(TERRE.t[0]), Math.ceil(TERRE.t[1])], m: TERRE.mort, s: Math.ceil(TERRE.solo), b: sac().balles },
  lire: d => { ZB.alerte = d.a / 100; TERRE.t = d.t.slice(); TERRE.mort = d.m.slice(); TERRE.solo = d.s; if (!ZR.run) SAC_REPLI.balles = d.b; },
});

// un Cendreux a portee de bras : le bouton d'action redevient « frapper » (voir jeu.js)
ZR.menaceProche = () => !FIDELE && M.ZOMBIES.some(Z => !Z.dead && (Z.state === 'chasse' || Z.state === 'assaut') && hyp(Z.rig.root.position.x - ST.pos.x, Z.rig.root.position.z - ST.pos.z) < 2.0);
ZR.zombies = {
  types: TYPES, peupler, horde, creer, vivants, vueLibre, chemin, libre, pointLoin, aller, regarde, chasser, compteur, sac, sacRepli: SAC_REPLI, terre: TERRE, MAX,
  get alerte() { return ZB.alerte; }, set alerte(v) { ZB.alerte = clamp(v, 0, 1); },
};
if (!FIDELE) {
  ZR.ia = ia;
  ZR.on('zombieCree', appliquer);
  M.ZOMBIES.forEach(appliquer); // ceux de la station, crees avant ce fichier
}
})();
