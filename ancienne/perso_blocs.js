// ---------------------------------------------------------------- PERSO EN BLOCS (meme methode que la voiture et la station)
// Chaque piece du corps est un volume taille dans ses dessins (face + profil + dos), articule et anime par le code.
// Les armes sont des pieces a part, accrochees a la main droite et interchangeables (couteau, batte, pistolet).
// (insere dans jeu.js par outils/inserer_perso.py : utilise bloc(), blob(), ST, P, PA, step, fouleeDe...)
const PB = (function () {
  if (PERSO_V !== 'blocs') return null; // version choisie au lancement : '2d' = sprites (marche 8 images), 'blocs' = ce perso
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
  const torso = B(spine, 'torse_f', 'torse_p', 'torse_d', 0.62, { W: 0.47, D: 0.28 }); torso.position.y = -0.12;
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
    const up = B(shJ, 'bras_f', 'bras_p', null, R.bras + 0.025, { W: 0.14, D: 0.15, sq: 2.15, emi: 0.7 }); up.position.y = -R.bras - 0.015;
    const el = J(shJ, 0, -R.bras, 0);
    const fo = B(el, 'avb_f', 'avb_p', null, R.avb + 0.02, { W: 0.115, D: 0.125, sq: 2.15, tint: BANDE, emi: 0.4 }); fo.position.y = -R.avb - 0.01;
    const wr = J(el, 0, -R.avb, 0);
    const hand = B(wr, 'main_f', 'main_p', null, 0.12); hand.position.y = -0.12;
    const grip = J(wr, 0, -0.065, 0.0);
    if (sd < 0) { up.scale.x = fo.scale.x = hand.scale.x = -1; }
    return { sh: shJ, el, wr, grip, sd };
  });
  // armes : axe = prolongement de l'avant-bras (y- de la main), tranchant / crosse vers z- de la main
  const WDEF = [
    { n: 'couteau', H: 0.34, gp: 0.3, z: 0 },
    { n: 'batte', H: 0.82, gp: 0.13, z: 0 },
    { n: 'pistolet', H: 0.24, gp: 0.22, z: 0.05 },
  ];
  const weapons = WDEF.map(w => {
    const g = J(arms[1].grip); g.rotation.x = Math.PI;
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

  const S = { w: 0, atk: null, sw: null, run: 0, walk: 0, t: 0, lean: 0, twist: 0, pyaw: null, turn: 0 };
  weapons[0].g.visible = true;
  const sm = x => x * x * (3 - 2 * x);
  // poses cles (epaule x, epaule z, coude, poignet, buste y, buste x) : interpolees
  function keys(K, t) {
    if (t <= K[0][0]) return K[0][1];
    for (let i = 0; i < K.length - 1; i++) if (t < K[i + 1][0]) { const a = K[i], b = K[i + 1], k = sm((t - a[0]) / (b[0] - a[0])); return a[1].map((v, j) => v + (b[1][j] - v) * k); }
    return K[K.length - 1][1];
  }
  //            t      [ epX,   epZ,   coude, poignet, busteY, busteX, jambe av ]
  const ATK = {
    couteau: { d: 0.5, K: [[0, [0, 0, 0, 0, 0, 0, 0]], [0.13, [0.45, -0.25, -1.75, -0.4, -0.42, -0.04, 0.05]], [0.24, [-1.5, -0.12, -0.08, 0.15, 0.32, 0.16, 0.3]], [0.34, [-1.4, -0.1, -0.2, 0.1, 0.28, 0.14, 0.3]], [0.5, [0, 0, 0, 0, 0, 0, 0]]] },
    batte: { d: 0.7, K: [[0, [0, 0, 0, 0, 0, 0, 0]], [0.2, [-1.2, -1.25, -1.4, -0.5, -0.75, -0.05, 0.05]], [0.34, [-1.45, -0.1, -0.15, 0.2, 0.75, 0.12, 0.32]], [0.46, [-0.9, 0.35, -0.5, 0.2, 0.9, 0.1, 0.3]], [0.7, [0, 0, 0, 0, 0, 0, 0]]] },
    pistolet: { d: 0.55, K: [[0, [0, 0, 0, 0, 0, 0, 0]], [0.12, [-1.52, 0.05, -0.04, 0, 0.12, -0.02, 0.06]], [0.17, [-1.52, 0.05, -0.04, 0, 0.12, -0.02, 0.06]], [0.21, [-1.64, 0.05, -0.1, -0.3, 0.08, -0.08, 0.06]], [0.36, [-1.52, 0.05, -0.04, 0, 0.12, -0.02, 0.06]], [0.55, [0, 0, 0, 0, 0, 0, 0]]] },
  };
  // pose de garde par arme (s'ajoute a la marche) : [epX, epZ, coude, poignet]
  const GARDE = { couteau: [-0.12, -0.08, -0.55, 0.15], batte: [-0.35, -0.05, -0.95, 0.35], pistolet: [-0.1, -0.06, -0.35, 0.1] };

  function attack() { if (!S.atk && !S.sw) { S.atk = { t: 0, n: weapons[S.w].n, fired: false }; } }
  function setWeapon(i) { i = ((i % 3) + 3) % 3; if (i === S.w || S.sw) return; S.sw = { t: 0, to: i, done: false }; S.atk = null; }
  window.addEventListener('keydown', e => {
    if (e.code === 'KeyX' || e.code === 'Tab') { e.preventDefault(); setWeapon(S.w + 1); }
    if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') setWeapon(+e.code.slice(5) - 1);
    if (e.code === 'KeyF') attack();
  });
  // bouton tactile : changer d'arme (au clavier : X, Tab, 1 2 3) ; attaquer = bouton d'action (ou F) quand il n'y a rien a faire
  document.body.classList.add('perso-blocs');
  const bW = document.getElementById('btnArme'), NOMS = ['Couteau', 'Batte', 'Pistolet'];
  if (bW) { bW.hidden = false; bW.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); setWeapon(S.w + 1); }); }

  function update(dt) {
    if (PA) PA.root.visible = false;
    if (bW) { const n = S.sw ? S.sw.to : S.w; if (bW.dataset.w !== String(n)) { bW.dataset.w = String(n); bW.textContent = NOMS[n]; } }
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
    const g = GARDE[weapons[S.w].n];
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
      if (i === 1) { ex += g[0] * (1 - Rn * 0.5); ez += g[1]; co += (g[2] + 0.16) * (1 - Rn * 0.4); wr = g[3]; }
      ex -= ck * 0.3; co -= ck * 0.4;
      Ar.sh.rotation.set(ex, 0, -ez); Ar.el.rotation.set(co, 0, -0.1 * Ar.sd * (1 - Rn)); Ar.wr.rotation.set(wr, 0, 0);
    });
    // --- action du jeu : tuer (estoc au couteau), fouiller
    let atkT = null, atkN = null;
    if (A && A.type === 'tuer') { atkN = 'couteau'; atkT = clamp((A.t - 0.28) * 0.9, 0, ATK.couteau.d); if (S.w !== 0) { weapons[S.w].g.visible = false; S.w = 0; weapons[0].g.visible = true; } }
    else if (S.atk) { S.atk.t += dt; atkN = S.atk.n; atkT = S.atk.t; if (atkT >= ATK[atkN].d) { S.atk = null; atkT = null; } }
    if (atkT !== null) {
      const v = keys(ATK[atkN].K, atkT), Ar = arms[1];
      Ar.sh.rotation.x = v[0]; Ar.sh.rotation.z = -v[1] + 0.06; Ar.el.rotation.x = v[2]; Ar.wr.rotation.x = v[3];
      spine.rotation.y += v[4]; spine.rotation.x += v[5]; hips.rotation.y += v[4] * 0.3;
      legs[0].hip.rotation.x -= v[6]; legs[0].knee.rotation.x += v[6] * 0.7; legs[1].hip.rotation.x += v[6] * 0.35;
      hips.position.y -= v[6] * 0.06;
      arms[0].sh.rotation.x += v[5] * 2 - v[4] * 0.4; arms[0].el.rotation.x -= Math.abs(v[4]) * 0.8;
      if (atkN === 'pistolet' && S.atk && !S.atk.fired && atkT > 0.17) { S.atk.fired = true; S.flash = 0.07; }
    }
    if (A && A.type === 'fouiller') {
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
  }
  window.PERSO = { R, S, weapons, setWeapon, attack, root };
  return { update, setWeapon, attack, S, root, weapons };
})();
