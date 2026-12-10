// Zombie route — moteur 3D (Three.js) : monde, ambiance jour/nuit, caméra, dessins debout, personnages, effets.
// Style repris du prototype « test-3d-dessins-complet » : dessins 2D en panneaux face caméra dans un monde 3D low-poly.
// Repère : x vers la droite de l'écran, z vers le bas de l'écran (vers la caméra), « avancer » = -z.
"use strict";
ZR.moteur = (function () {
  const T = THREE, META = window.ZR_META, { clamp, lerp } = ZR;
  const M_ = {};
  const canvas = document.getElementById("jeu3d");
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  let PR = Math.min(window.devicePixelRatio || 1, ZR.Q.has("pr") ? +ZR.Q.get("pr") : 1.5);
  renderer.setPixelRatio(PR);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.45;
  renderer.outputColorSpace = T.SRGBColorSpace;
  const scene = new T.Scene();
  const FOG = new T.Color(0x1a2233);
  scene.fog = new T.FogExp2(FOG, 0.02);
  scene.background = FOG;
  const camera = new T.PerspectiveCamera(48, 2, 0.1, 800);
  camera.position.set(0, 9, 11);

  function taille() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.fov = camera.aspect < 1.7 ? 54 : 48;
    camera.updateProjectionMatrix();
  }
  window.addEventListener("resize", taille);
  if (window.visualViewport) visualViewport.addEventListener("resize", taille);
  window.addEventListener("orientationchange", () => setTimeout(taille, 250));
  taille();

  // ------------------------------------------------------------ images
  const URLI = (n) => "img/" + n + ".webp";
  const IMAGES = {}, TEXS = {};
  function chargerImages(surProgres) {
    const noms = Object.keys(META); let n = 0;
    return Promise.all(noms.map(nom => new Promise(ok => {
      const im = new Image();
      im.onload = im.onerror = () => { n++; if (surProgres) surProgres(n / noms.length); ok(); };
      im.src = URLI(nom); IMAGES[nom] = im;
    })));
  }
  const HAS = (n) => !!META[n] && !!IMAGES[n] && IMAGES[n].width > 0;
  // variante "b" : le deuxième survivant a un manteau rouge brique au lieu du vert olive
  function recolorer(im) {
    const c = document.createElement("canvas"); c.width = im.width; c.height = im.height;
    const g = c.getContext("2d"); g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
    for (let i = 0; i < p.length; i += 4) {
      const r = p[i], v = p[i + 1], b = p[i + 2];
      // olive : vert >= rouge*0.82, bleu nettement sous le vert
      if (v > b * 1.12 && v >= r * 0.84 && v <= r * 1.35 && r < 175) {
        const l = r * 0.35 + v * 0.55 + b * 0.1;
        p[i] = Math.min(255, l * 1.55); p[i + 1] = l * 0.62; p[i + 2] = l * 0.5;
      }
    }
    g.putImageData(d, 0, 0);
    return c;
  }
  function tex(nom, variante, repete) {
    const k = nom + (variante || "") + (repete ? "#r" : "");
    if (!TEXS[k]) {
      const im = IMAGES[nom];
      const t = variante === "b" ? new T.CanvasTexture(recolorer(im)) : new T.Texture(im);
      t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
      if (repete) { t.wrapS = t.wrapT = T.RepeatWrapping; }
      t.needsUpdate = true;
      TEXS[k] = t;
    }
    return TEXS[k];
  }
  const EMI = 0.42;   // les dessins restent lisibles la nuit
  const MATS = {};
  function matDessin(nom, variante, teinte, propre) {
    const k = nom + "|" + (variante || "") + "|" + (teinte || "");
    if (!propre && MATS[k]) return MATS[k];
    const t = tex(nom, variante);
    const m = new T.MeshLambertMaterial({ map: t, emissiveMap: t, emissive: teinte || 0xffffff, emissiveIntensity: EMI, color: teinte || 0xffffff, alphaTest: 0.5, side: T.DoubleSide });
    if (!propre) { m.userData.partage = true; MATS[k] = m; }
    return m;
  }
  const BASIQUES = {};
  function M(couleur, o) {   // matière low-poly unie (mise en cache)
    const k = couleur + (o ? JSON.stringify(o) : "");
    if (!BASIQUES[k]) { BASIQUES[k] = new T.MeshStandardMaterial(Object.assign({ color: couleur, flatShading: true, roughness: 0.88, metalness: 0 }, o || {})); BASIQUES[k].userData.partage = true; }
    return BASIQUES[k];
  }
  function gradTex(stops) {
    const c = document.createElement("canvas"); c.width = c.height = 128;
    const g = c.getContext("2d"), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    stops.forEach(s => gr.addColorStop(s[0], s[1]));
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
  }
  const TEX_LUEUR = gradTex([[0, "rgba(255,255,255,1)"], [0.35, "rgba(255,255,255,.45)"], [1, "rgba(255,255,255,0)"]]);
  const TEX_DOUCE = gradTex([[0, "rgba(255,255,255,.9)"], [0.6, "rgba(255,255,255,.25)"], [1, "rgba(255,255,255,0)"]]);

  // ------------------------------------------------------------ monde (vidé à chaque scène)
  let monde = new T.Group(); scene.add(monde);
  const debout = new Set();     // panneaux face caméra
  const vivants = new Set();    // fonctions d'animation par image
  let ciel, hemi, soleil, lampes = [];
  function jeter(o) {
    o.traverse(c => {
      if (c.geometry && !c.geometry.userData.partage) c.geometry.dispose();
      const ms = c.material ? (Array.isArray(c.material) ? c.material : [c.material]) : [];
      ms.forEach(m => { if (!m.userData.partage) m.dispose(); });
    });
  }
  function nouveauMonde(options) {
    options = options || {};
    scene.remove(monde); jeter(monde);
    monde = new T.Group(); scene.add(monde);
    debout.clear(); vivants.clear(); lampes = [];
    PARTS.length = 0; TEXTES.forEach(t => t.el.remove()); TEXTES.length = 0;
    cam.secousse = 0;
    creerCiel(); creerParticules();
    hemi = new T.HemisphereLight(0x5f72a0, 0x221e17, 1.1); monde.add(hemi);
    soleil = new T.DirectionalLight(0x9db2ff, 0.75);
    soleil.castShadow = options.ombres !== false; soleil.shadow.mapSize.set(1024, 1024);
    const s = soleil.shadow.camera; s.left = -22; s.right = 22; s.top = 22; s.bottom = -22; s.near = 1; s.far = 90;
    soleil.shadow.bias = -0.0008; soleil.shadow.normalBias = 0.03;
    monde.add(soleil); monde.add(soleil.target);
    ambiance(options.heure === undefined ? 21 : options.heure);
    return monde;
  }

  function creerCiel() {
    const mat = new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false,
      uniforms: { zen: { value: new T.Color() }, hor: { value: new T.Color() }, lueur: { value: new T.Color() } },
      vertexShader: "varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader: "uniform vec3 zen; uniform vec3 hor; uniform vec3 lueur; varying vec3 vD; void main(){ float h = max(vD.y,0.0); vec3 c = mix(hor, zen, smoothstep(0.0,0.35,h)); float a = pow(max(dot(normalize(vec3(vD.x,0.0,vD.z)), vec3(0.0,0.0,-1.0)),0.0), 5.0); c += lueur * a * exp(-h*9.0); gl_FragColor = vec4(c,1.0); }",
    });
    ciel = new T.Mesh(new T.SphereGeometry(500, 24, 12), mat); ciel.renderOrder = -10; monde.add(ciel);
    const n = 500, pos = new Float32Array(n * 3), r = ZR.rng(99);
    for (let i = 0; i < n; i++) { const th = r() * Math.PI * 2, y = Math.pow(r.entre(0.05, 1), 0.7), q = Math.sqrt(1 - y * y); pos.set([Math.cos(th) * q * 480, y * 480, Math.sin(th) * q * 480], i * 3); }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(pos, 3));
    const et = new T.Points(g, new T.PointsMaterial({ color: 0xc8d4ff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.75, depthWrite: false }));
    ciel.add(et); ciel.userData.etoiles = et;
  }

  // heure 0..24 -> lumière. Jour gris et cendreux, crépuscule orange, nuit bleue.
  const CLES = [
    // h,  zenith,   horizon,  lueur,    hemiCiel, hemiSol,  hemiI, soleil,   soleilI, expo, brume
    [0, 0x050812, 0x1a2036, 0x1c1008, 0x55689a, 0x1c1914, 1.0, 0x8ea6ff, 0.65, 1.4, 0.026],
    [5, 0x0a1022, 0x2a2c40, 0x3a2010, 0x5f72a0, 0x221e17, 1.05, 0x9db2ff, 0.7, 1.4, 0.026],
    [7, 0x42587a, 0xc08a68, 0x803818, 0xaab4c8, 0x4a4032, 1.5, 0xffc090, 1.4, 1.2, 0.017],
    [12, 0x7288a0, 0xb4b6ac, 0x202018, 0xd6dce2, 0x6a604c, 1.75, 0xfff0d8, 1.9, 1.1, 0.011],
    [17, 0x5c6c88, 0xb89c7c, 0x503018, 0xc4c0c0, 0x5c5040, 1.6, 0xffd8a8, 1.7, 1.15, 0.013],
    [19.5, 0x2a2c4c, 0xb0603c, 0x90300c, 0x9c8498, 0x3c2c24, 1.3, 0xff8c50, 1.2, 1.3, 0.018],
    [21, 0x050a16, 0x262a3e, 0x57280f, 0x5f72a0, 0x221e17, 1.1, 0x9db2ff, 0.75, 1.45, 0.024],
    [24, 0x050812, 0x1a2036, 0x1c1008, 0x55689a, 0x1c1914, 1.0, 0x8ea6ff, 0.65, 1.4, 0.026],
  ];
  const c1 = new T.Color(), c2 = new T.Color();
  let heureCourante = 21, nuitK = 1;
  function ambiance(heure) {
    heure = ((heure % 24) + 24) % 24; heureCourante = heure;
    let i = 0; while (i < CLES.length - 2 && CLES[i + 1][0] <= heure) i++;
    const a = CLES[i], b = CLES[i + 1], t = clamp((heure - a[0]) / (b[0] - a[0]), 0, 1);
    const mix = (k, cible) => cible.setHex(a[k]).lerp(c2.setHex(b[k]), t);
    const u = ciel.material.uniforms;
    mix(1, u.zen.value); mix(2, u.hor.value); mix(3, u.lueur.value);
    FOG.copy(u.hor.value).multiplyScalar(0.85);
    mix(4, hemi.color); mix(5, hemi.groundColor); hemi.intensity = lerp(a[6], b[6], t);
    mix(7, soleil.color); soleil.intensity = lerp(a[8], b[8], t);
    renderer.toneMappingExposure = lerp(a[9], b[9], t);
    scene.fog.density = lerp(a[10], b[10], t);
    nuitK = heure >= 20.5 || heure < 5.5 ? 1 : heure >= 18 ? (heure - 18) / 2.5 : heure < 7 ? (7 - heure) / 1.5 : 0;
    ciel.userData.etoiles.material.opacity = nuitK * 0.75;
    lampes.forEach(l => { l.o.intensity = l.base * (0.15 + 0.85 * nuitK); });
    M_.nuit = nuitK;
  }
  // lumière ponctuelle qui ne brille vraiment que la nuit (en garder moins de 6 par scène : coût sur téléphone)
  function lampe(x, y, z, couleur, force, portee, parent) {
    const o = new T.PointLight(couleur, force * (0.15 + 0.85 * nuitK), portee || 14, 1.6);
    o.position.set(x, y, z); (parent || monde).add(o); lampes.push({ o, base: force }); return o;
  }
  // halo additif posé au sol (lampadaire, phare, feu)
  function halo(couleur, w, l, op, x, z, parent) {
    const m = new T.Mesh(new T.PlaneGeometry(w, l), new T.MeshBasicMaterial({ map: TEX_LUEUR, color: couleur, transparent: true, opacity: op, blending: T.AdditiveBlending, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.06, z); m.renderOrder = 2; (parent || monde).add(m); return m;
  }

  // ------------------------------------------------------------ primitives
  function mesh(geo, mat, x, y, z, parent, ombre) {
    const m = new T.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0);
    if (ombre !== false) { m.castShadow = true; m.receiveShadow = true; }
    (parent || monde).add(m); return m;
  }
  const boite = (w, h, d, mat, x, y, z, parent, ombre) => mesh(new T.BoxGeometry(w, h, d), mat, x, y, z, parent, ombre);
  const cyl = (rh, rb, h, seg, mat, x, y, z, parent, ombre) => mesh(new T.CylinderGeometry(rh, rb, h, seg), mat, x, y, z, parent, ombre);

  const PLAN = new T.PlaneGeometry(1, 1); PLAN.translate(0.5, 0.5, 0); PLAN.userData.partage = true;
  const SOLG = new T.PlaneGeometry(1, 1); SOLG.rotateX(-Math.PI / 2); SOLG.userData.partage = true;
  const OMBRE_M = new T.MeshBasicMaterial({ map: TEX_DOUCE, color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false }); OMBRE_M.userData.partage = true;
  function ombre(w, d, parent) { const m = new T.Mesh(SOLG, OMBRE_M); m.scale.set(w, 1, d || w * 0.6); m.position.y = 0.045; m.renderOrder = 1; (parent || monde).add(m); return m; }

  // dessin debout face caméra, posé sur ses pieds ; H = hauteur en mètres
  function dessin(nom, H, parent, options) {
    options = options || {};
    const g = new T.Group(); g.rotation.order = "YXZ";
    const m = new T.Mesh(PLAN, matDessin(nom, options.variante, options.teinte, options.propre)); g.add(m);
    const S = { g, m, H, nom: null, flip: 1, opt: options, large: 1, haut: 1 };
    S.image = (n, flip) => {
      if (n !== S.nom) {
        S.nom = n; const me = META[n];
        if (S.opt.propre) { S.m.material.map = S.m.material.emissiveMap = tex(n, S.opt.variante); }
        else S.m.material = matDessin(n, S.opt.variante, S.opt.teinte);
        const h = S.H * (me.hn || 1);
        S.w = h * me.w / me.h; S.h = h; S.ax = me.ax === undefined ? 0.5 : me.ax;
      }
      if (flip !== undefined) S.flip = flip;
      S.m.scale.set(S.w * S.flip * S.large, S.h * S.haut, 1);
      S.m.position.x = -S.ax * S.w * S.flip * S.large;
    };
    S.image(nom, options.flip || 1);
    (parent || monde).add(g); debout.add(S);
    S.retirer = () => { debout.delete(S); if (g.parent) g.parent.remove(g); };
    return S;
  }
  // décalcomanie au sol (dessin vu de dessus) ; taille = plus grand côté en mètres
  function plat(nom, x, z, tailleM, rot, parent, opacite) {
    const me = META[nom], s = tailleM / Math.max(me.w, me.h), t = tex(nom);
    const mat = new T.MeshLambertMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: EMI * 0.8, transparent: true, opacity: opacite === undefined ? 1 : opacite, depthWrite: false });
    const m = new T.Mesh(new T.PlaneGeometry(me.w * s, me.h * s), mat);
    m.rotation.set(-Math.PI / 2, rot || 0, 0, "YXZ"); m.position.set(x, 0.042 + Math.random() * 0.006, z); m.renderOrder = 1; m.receiveShadow = true;
    (parent || monde).add(m); return m;
  }
  // grand rectangle de sol texturé ('sol' herbe sèche, 'beton', 'route') ; maille = mètres par répétition
  function sol(nom, w, l, x, z, options) {
    options = options || {};
    const g = new T.PlaneGeometry(w, l); g.rotateX(-Math.PI / 2);
    const t = tex(nom, null, true).clone(); t.needsUpdate = true; t.wrapS = t.wrapT = T.RepeatWrapping;
    const maille = options.maille || 6;
    if (nom === "route") { t.repeat.set(1, l / (w * META.route.w / META.route.h)); }
    else t.repeat.set(w / maille, l / maille);
    const m = new T.Mesh(g, new T.MeshStandardMaterial({ map: t, color: options.teinte || 0xffffff, roughness: 0.95 }));
    m.position.set(x || 0, options.y || 0, z || 0); m.receiveShadow = true; (options.parent || monde).add(m); return m;
  }
  // route le long de z : bitume + marquages ; renvoie le groupe
  function route(largeur, longueur, x, z, parent) {
    const g = new T.Group(); g.position.set(x, 0, z); (parent || monde).add(g);
    boite(largeur, 0.02, longueur, M(0x2a2c31, { roughness: 0.96 }), 0, 0.012, 0, g, false).receiveShadow = true;
    const n = Math.floor(longueur / 6);
    for (let i = 0; i < n; i++) boite(0.16, 0.01, 2.6, M(0xb09a45), 0, 0.03, -longueur / 2 + 3 + i * 6, g, false);
    for (const s of [-1, 1]) boite(0.14, 0.01, longueur, M(0x9a9c98), s * (largeur / 2 - 0.35), 0.03, 0, g, false);
    return g;
  }
  // arbre low-poly (sapin ou arbre mort) ; renvoie le groupe
  function arbre(x, z, h, mort, parent) {
    const g = new T.Group(); g.position.set(x, 0, z); (parent || monde).add(g);
    cyl(0.09 * h / 4, 0.16 * h / 4, h * 0.55, 5, M(0x2a2119), 0, h * 0.27, 0, g);
    if (mort) for (let i = 0; i < 4; i++) { const b = cyl(0.02, 0.05, h * 0.35, 4, M(0x2a2119), 0, h * (0.35 + i * 0.12), 0, g); b.rotation.z = (i % 2 ? 1 : -1) * 0.9; b.position.x = (i % 2 ? -1 : 1) * h * 0.1; }
    else for (let i = 0; i < 3; i++) mesh(new T.ConeGeometry(h * (0.28 - i * 0.065), h * 0.38, 6), M(i % 2 ? 0x1d2e24 : 0x223528), 0, h * (0.42 + i * 0.2), 0, g);
    return g;
  }

  // ------------------------------------------------------------ personnages
  const bulle = {};
  function texSigne(txt, couleur) {
    const k = txt + couleur;
    if (!bulle[k]) {
      const c = document.createElement("canvas"); c.width = c.height = 64;
      const g = c.getContext("2d"); g.font = "900 52px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
      g.lineWidth = 9; g.strokeStyle = "#0a0c10"; g.strokeText(txt, 32, 34); g.fillStyle = couleur; g.fillText(txt, 32, 34);
      bulle[k] = new T.CanvasTexture(c); bulle[k].colorSpace = T.SRGBColorSpace;
    }
    return bulle[k];
  }
  function signe(parent, y) {
    const s = new T.Sprite(new T.SpriteMaterial({ transparent: true, depthTest: false }));
    s.scale.set(0.7, 0.7, 1); s.position.y = y; s.visible = false; s.renderOrder = 20; parent.add(s);
    return (txt, couleur) => { if (!txt) { s.visible = false; return; } s.visible = true; const t = texSigne(txt, couleur || "#ffd35c"); if (s.material.map !== t) { s.material.map = t; s.material.needsUpdate = true; } };
  }
  function anneau(couleur, r, parent, op) {
    const m = new T.Mesh(new T.RingGeometry(r * 0.78, r, 24), new T.MeshBasicMaterial({ color: couleur, transparent: true, opacity: op || 0.7, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.y = 0.07; m.renderOrder = 2; parent.add(m); return m;
  }
  // direction du regard -> vue : 0 face (vers la caméra, +z), 1 profil, 2 dos
  function vueDe(yaw, ancienne) {
    const fz = Math.cos(yaw), fx = Math.sin(yaw);
    const seuil = ancienne === 1 ? 0.78 : 0.62;
    return { v: fz > seuil ? 0 : fz < -seuil ? 2 : 1, flip: fx >= 0 ? 1 : -1 };
  }

  const COULEURS_JOUEUR = [0x8fe06a, 0xff9a5c];
  // survivant j (0 ou 1). maj(dt, { x, z, yaw, vit (m/s), attaque (0..1 en cours, sinon 0), accroupi, aTerre, cache })
  function survivant(j, parent) {
    const g = new T.Group(); (parent || monde).add(g);
    const S = dessin("d_cyc_s8i_0", 1.8, g, { variante: j === 1 ? "b" : null, propre: false });
    const o = ombre(1.1, 0.75, g);
    const cercle = anneau(COULEURS_JOUEUR[j], 0.55, g, j === ZR.moi ? 0.95 : 0.55);
    const marque = signe(g, 2.35);
    let phase = 0, vue = 0;
    return {
      g, S, marque,
      maj(dt, e) {
        g.position.x = e.x; g.position.z = e.z; g.position.y = e.y || 0; g.visible = !e.cache;
        const vit = e.vit || 0, q = vueDe(e.yaw || 0, vue); vue = q.v;
        S.g.position.y = 0; S.m.rotation.z = 0; S.large = 1; S.haut = 1;
        cercle.material.opacity = e.aTerre ? 0.5 + 0.5 * Math.sin(ZR.temps * 8) : (j === ZR.moi ? 0.95 : 0.55);
        o.visible = !e.aTerre;
        if (e.aTerre) { S.image("d_survivant_11", 1); S.haut = 0.55; S.large = 1.15; S.m.rotation.z = 0; marque("✚", "#ff5a4a"); return; }
        marque(e.marque || null);
        if (e.attaque > 0) { S.image("d_attaque_" + (e.attaque < 0.35 ? 0 : 1), q.flip); return; }
        if (e.accroupi) { S.image(["d_survivant_11", "d_survivant_7", "d_survivant_3"][q.v], q.v === 1 ? q.flip : 1); return; }
        if (vit < 0.25) { S.image("d_cyc_s8i_" + q.v, q.v === 1 ? q.flip : 1); S.haut = 1 + Math.sin(ZR.temps * 2.2) * 0.008; S.image(S.nom); return; }
        phase += dt * Math.max(0.8, vit / (vit > 2.6 ? 2.2 : 1.25));
        const u = phase - Math.floor(phase);
        if (q.v === 1) S.image("d_cyc_s8p_" + Math.floor(u * 8), q.flip);
        else S.image((q.v === 0 ? "d_cyc_sf4_" : "d_cyc_sb4_") + Math.floor(u * 4), 1);
        S.g.position.y = Math.abs(Math.sin(u * Math.PI * 2)) * (vit > 2.6 ? 0.1 : 0.04);
      },
    };
  }

  // les cinq Cendreux du game design : silhouette, teinte et anneau au sol différents pour les reconnaître de loin
  const TYPES_Z = {
    errant:    { H: 1.75, teinte: 0xffffff, large: 1.0, haut: 1.0, anneau: null },
    galopeur:  { H: 1.68, teinte: 0xff9484, large: 0.88, haut: 1.0, anneau: 0xff4a38, penche: 0.22 },
    traineur:  { H: 1.75, teinte: 0x9fb0c8, large: 1.2, haut: 0.62, anneau: 0x7f9ac0 },
    souffleur: { H: 1.85, teinte: 0xd4f070, large: 1.45, haut: 1.0, anneau: 0xb8f040, spores: true },
    bloc:      { H: 3.0, teinte: 0xa89098, large: 1.35, haut: 1.0, anneau: 0xd070ff },
  };
  // maj(dt, { x, z, yaw, vit, attaque (0..1), alerte (0 rien, 1 intrigué, 2 en chasse), touche (0..1 flash), enrage })
  function zombie(type, parent) {
    const d = TYPES_Z[type] || TYPES_Z.errant;
    const g = new T.Group(); (parent || monde).add(g);
    const S = dessin("d_cyc_zf4_0", d.H, g, { teinte: d.teinte });
    ombre(1.1 * d.large * d.H / 1.75, 0.75, g);
    if (d.anneau) anneau(d.anneau, 0.55 * d.large * d.H / 1.75, g, 0.65);
    const marque = signe(g, d.H * d.haut + 0.5);
    let lueur = null;
    if (d.spores) {
      lueur = new T.Sprite(new T.SpriteMaterial({ map: TEX_LUEUR, color: 0xa8ff30, transparent: true, opacity: 0.5, blending: T.AdditiveBlending, depthWrite: false }));
      lueur.position.y = 1.1; g.add(lueur);
    }
    let phase = Math.random(), vue = 0;
    const flashMat = matDessin("d_cyc_zf4_0", null, 0xff3020, true);
    return {
      g, S, type,
      maj(dt, e) {
        g.position.x = e.x; g.position.z = e.z;
        const q = vueDe(e.yaw || 0, vue); vue = q.v;
        const vit = e.vit || 0;
        phase += dt * (vit < 0.1 ? 0.15 : Math.max(0.7, vit / 0.9));
        const u = phase - Math.floor(phase);
        S.large = d.large; S.haut = d.haut;
        if (q.v === 1) S.image("d_zombies_1", q.flip);
        else S.image((q.v === 0 ? "d_cyc_zf4_" : "d_cyc_zb4_") + (vit < 0.1 ? 0 : Math.floor(u * 4)), 1);
        S.image(S.nom);
        S.g.position.y = vit > 0.1 ? Math.abs(Math.sin(u * Math.PI * 2)) * 0.09 : 0;
        S.m.rotation.z = Math.sin(phase * Math.PI * 2) * 0.05 - (d.penche || 0) * (q.v === 1 && vit > 1 ? q.flip : 0);
        if (e.attaque > 0) { S.g.position.y += Math.sin(e.attaque * Math.PI) * 0.25; S.large *= 1 + Math.sin(e.attaque * Math.PI) * 0.2; S.image(S.nom); }
        if (e.touche > 0) { flashMat.map = flashMat.emissiveMap = tex(S.nom); flashMat.emissiveIntensity = 1.1; S.m.material = flashMat; S.nom = null; }
        marque(e.alerte === 2 ? "!" : e.alerte === 1 ? "?" : null, e.alerte === 2 ? "#ff5040" : "#ffd35c");
        if (lueur) { const s = 2.0 + Math.sin(ZR.temps * 4 + phase) * 0.35; lueur.scale.set(s, s, 1); }
      },
      retirer() { S.retirer(); if (g.parent) g.parent.remove(g); },
    };
  }
  function cadavre(x, z, type) {
    const d = TYPES_Z[type] || TYPES_Z.errant;
    const r = Math.random() * 6.3;
    plat("taches_" + Math.floor(Math.random() * 4), x, z, 2.1 * d.H / 1.75, r);
    const m = plat("cadavres_" + Math.floor(Math.random() * 3), x, z, 1.7 * d.H / 1.75, r);
    m.material.color.setHex(d.teinte); m.position.y = 0.055; return m;
  }

  // ------------------------------------------------------------ particules et textes flottants
  const MAXP = 260, PARTS = [];
  let points = null, pPos, pCol;
  function creerParticules() {
    const g = new T.BufferGeometry();
    pPos = new Float32Array(MAXP * 3); pCol = new Float32Array(MAXP * 3);
    g.setAttribute("position", new T.BufferAttribute(pPos, 3)); g.setAttribute("color", new T.BufferAttribute(pCol, 3));
    points = new T.Points(g, new T.PointsMaterial({ size: 0.17, vertexColors: true, transparent: true, depthWrite: false }));
    points.frustumCulled = false; monde.add(points);
  }
  // gerbe de particules ; o : { n, couleur, vitesse, haut, vie, gravite }
  function eclat(x, y, z, o) {
    o = o || {};
    const c = new T.Color(o.couleur === undefined ? 0x7a1010 : o.couleur);
    for (let i = 0; i < (o.n || 14); i++) {
      if (PARTS.length >= MAXP) PARTS.shift();
      const a = Math.random() * 6.3, v = (o.vitesse || 3) * (0.3 + Math.random());
      PARTS.push({ x, y, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: (o.haut === undefined ? 3 : o.haut) * Math.random() + 0.5, vie: (o.vie || 0.8) * (0.6 + Math.random() * 0.6), c, g: o.gravite === undefined ? 9 : o.gravite });
    }
  }
  function majParticules(dt) {
    for (let i = PARTS.length - 1; i >= 0; i--) {
      const p = PARTS[i]; p.vie -= dt;
      if (p.vie <= 0) { PARTS.splice(i, 1); continue; }
      p.vy -= p.g * dt; p.x += p.vx * dt; p.y = Math.max(0.05, p.y + p.vy * dt); p.z += p.vz * dt;
    }
    for (let i = 0; i < MAXP; i++) {
      const p = PARTS[i];
      if (p) { pPos[i * 3] = p.x; pPos[i * 3 + 1] = p.y; pPos[i * 3 + 2] = p.z; pCol[i * 3] = p.c.r; pCol[i * 3 + 1] = p.c.g; pCol[i * 3 + 2] = p.c.b; }
      else pPos[i * 3 + 1] = -100;
    }
    points.geometry.attributes.position.needsUpdate = true; points.geometry.attributes.color.needsUpdate = true;
  }
  // onde de bruit visible au sol : plus le bruit est fort, plus le cercle va loin
  function onde(x, z, rayon, couleur) {
    const m = new T.Mesh(new T.RingGeometry(0.94, 1, 48), new T.MeshBasicMaterial({ color: couleur || 0xffd080, transparent: true, opacity: 0.6, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.09, z); m.renderOrder = 3; monde.add(m);
    let t = 0;
    const f = (dt) => { t += dt; const k = Math.min(1, t / 0.7); const s = 0.3 + rayon * (1 - (1 - k) * (1 - k)); m.scale.set(s, s, 1); m.material.opacity = 0.6 * (1 - k); if (k >= 1) { monde.remove(m); m.geometry.dispose(); m.material.dispose(); vivants.delete(f); } };
    vivants.add(f);
  }
  const TEXTES = [];
  const couche = document.getElementById("flottants");
  const v3 = new T.Vector3();
  function ecran(x, y, z) { v3.set(x, y, z).project(camera); return { x: (v3.x + 1) / 2 * window.innerWidth, y: (1 - v3.y) / 2 * window.innerHeight, devant: v3.z < 1 }; }
  // chiffre ou mot qui s'envole au-dessus d'un point du monde ; classe : "degat" | "gain" | "alerte" | "gros"
  function texte(x, y, z, txt, classe) {
    const el = document.createElement("div"); el.className = "flot " + (classe || ""); el.textContent = txt; couche.appendChild(el);
    TEXTES.push({ el, x, y, z, t: 0 });
    if (TEXTES.length > 24) TEXTES.shift().el.remove();
  }
  function majTextes(dt) {
    for (let i = TEXTES.length - 1; i >= 0; i--) {
      const f = TEXTES[i]; f.t += dt;
      if (f.t > 1.1) { f.el.remove(); TEXTES.splice(i, 1); continue; }
      const p = ecran(f.x, f.y + f.t * 1.1, f.z);
      f.el.style.transform = "translate(" + p.x.toFixed(1) + "px," + p.y.toFixed(1) + "px) translate(-50%,-50%) scale(" + (f.t < 0.12 ? 0.6 + f.t * 4.5 : 1.1) + ")";
      f.el.style.opacity = f.t > 0.75 ? (1.1 - f.t) / 0.35 : 1; f.el.style.display = p.devant ? "" : "none";
    }
  }

  // ------------------------------------------------------------ caméra
  const cam = { x: 0, y: 0, z: 0, h: 9.5, d: 9, avant: 1.2, secousse: 0, regard: new T.Vector3() };
  // la caméra vise (x, z), placée à la hauteur h et en retrait d (m). instant = sans lissage.
  function viser(x, z, dt, o) {
    o = o || {};
    const h = o.h === undefined ? 8.6 : o.h, d = o.d === undefined ? 8.6 : o.d, av = o.avant === undefined ? 1.2 : o.avant;
    const k = o.instant ? 1 : 1 - Math.exp(-(o.vitesse || 7) * dt);
    cam.x += (x - cam.x) * k; cam.z += (z - cam.z) * k; cam.h += (h - cam.h) * k; cam.d += (d - cam.d) * k; cam.avant += (av - cam.avant) * k;
  }
  function secouer(f) { cam.secousse = Math.min(1.2, Math.max(cam.secousse, f)); }
  ZR.surFx("secousse", (d) => secouer(d.f || 0.4));
  ZR.surFx("eclat", (d) => eclat(d.x, d.y === undefined ? 1 : d.y, d.z, d));
  ZR.surFx("texte", (d) => texte(d.x, d.y === undefined ? 2 : d.y, d.z, d.txt, d.c));
  ZR.surFx("onde", (d) => onde(d.x, d.z, d.r, d.couleur));

  function animer(dt) {
    vivants.forEach(f => f(dt));
    majParticules(dt);
    cam.secousse = Math.max(0, cam.secousse - dt * 2.4);
  }
  function rendre(dt) {
    if (dt) animer(dt);
    const s = cam.secousse * cam.secousse;
    const sx = (Math.random() - 0.5) * s * 0.9, sy = (Math.random() - 0.5) * s * 0.7;
    camera.position.set(cam.x + sx, cam.h + sy, cam.z + cam.d);
    cam.regard.set(cam.x + sx * 0.5, 0.8, cam.z - cam.avant);
    camera.lookAt(cam.regard);
    if (ciel) ciel.position.copy(camera.position);
    if (soleil) { soleil.position.set(cam.x + 12, 22, cam.z + 9); soleil.target.position.set(cam.x, 0, cam.z - 2); }
    const incl = -Math.atan2(camera.position.y - 0.8, cam.d + cam.avant) * 0.45;
    debout.forEach(S => { S.g.rotation.x = incl; });
    majTextes(dt);
    renderer.render(scene, camera);
    qualite(dt);
  }
  // si le téléphone peine, on baisse la définition (une fois ou deux), jamais l'inverse
  let cumul = 0, images = 0;
  function qualite(dt) {
    if (!dt || ZR.manuel) return;
    cumul += dt; images++;
    if (cumul < 3) return;
    if (images / cumul < 38 && PR > 0.9) { PR = Math.max(0.9, PR - 0.25); renderer.setPixelRatio(PR); taille(); }
    cumul = 0; images = 0;
  }

  Object.assign(M_, {
    T, renderer, scene, camera, cam, chargerImages, nouveauMonde, ambiance, lampe, halo,
    tex, matDessin, M, mesh, boite, cyl, ombre, dessin, plat, sol, route, arbre, survivant, zombie, cadavre, anneau, signe,
    eclat, onde, texte, ecran, viser, secouer, rendre, animer, TYPES_Z, COULEURS_JOUEUR, TEX_LUEUR, TEX_DOUCE, HAS, IMAGES, META,
    surImage: (f) => { vivants.add(f); return () => vivants.delete(f); }, taille, nuit: 1,
  });
  Object.defineProperty(M_, "monde", { get: () => monde });   // le monde courant (recréé à chaque scène)
  return M_;
})();
