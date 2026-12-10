// Zombie route — véhicules : fiches, améliorations, modèles 3D low-poly, changements pendant la partie.
// ZR.vehicules.modele(type, ameliorations, parent, options) -> { g, maj(dt, e), dims, retirer() } ; le nez regarde vers -z.
// maj(dt, { vitesse (m/s), virage (-1..1), equipage (bool : montrer les survivants), feux (bool), nitro (bool),
//           conducteur (0|1), aTerre ([bool,bool]), vise (angle de la tourelle), tir (bool : éclair) })
// options.perso = 0|1 : pour le vélo, un seul vélo avec ce survivant.
"use strict";

ZR.VEHICULES = {
  break:   { nom: "Le break",        icone: "🚗", vitesse: 1.00, bruit: 0.55, coffre: 1.0, pvMax: 100, essenceMax: 100, conso: 1.0,
             texte: "Fidèle, rouillé, correct partout." },
  van:     { nom: "La camionnette",  icone: "🚐", vitesse: 0.85, bruit: 0.75, coffre: 1.6, pvMax: 170, essenceMax: 130, conso: 1.45,
             texte: "Grosse soute, grosse tôle, gros appétit." },
  moto:    { nom: "Le side-car",     icone: "🏍️", vitesse: 1.35, bruit: 0.70, coffre: 0.6, pvMax: 60,  essenceMax: 60,  conso: 0.55,
             texte: "File comme le vent. Pardonne rien." },
  velo:    { nom: "Les vélos",       icone: "🚲", vitesse: 0.68, bruit: 0.08, coffre: 0.5, pvMax: 40,  essenceMax: 0,   conso: 0,
             texte: "Silencieux, sans essence. Chacun le sien." },
  pied:    { nom: "À pied",          icone: "🥾", vitesse: 0.50, bruit: 0.05, coffre: 0.7, pvMax: 100, essenceMax: 0,   conso: 0,
             texte: "On ne tombe jamais en panne. On fatigue." },
  barque:  { nom: "La barque",       icone: "🛶", vitesse: 0.62, bruit: 0.15, coffre: 1.2, pvMax: 90,  essenceMax: 0,   conso: 0,
             texte: "Par la rivière. Ils nagent mal. Presque tous." },
  glacier: { nom: "Le camion de glaces", icone: "🍦", vitesse: 0.82, bruit: 1.00, coffre: 1.3, pvMax: 220, essenceMax: 120, conso: 1.25,
             texte: "Sa musique les attire TOUS. Il les aplatit TOUS." },
};

ZR.AMELIORATIONS = {
  pare_buffle:       { nom: "Pare-buffle",        icone: "🦬", cout: 12, texte: "Écraser ne coûte presque plus rien à la carrosserie." },
  blindage:          { nom: "Blindage",           icone: "🛡️", cout: 16, texte: "+50 % de résistance, chocs amortis." },
  reservoir:         { nom: "Gros réservoir",     icone: "🛢️", cout: 9,  texte: "+60 % d'essence embarquée." },
  coffre:            { nom: "Galerie de toit",    icone: "🧳", cout: 10, texte: "+50 % de butin ramassé sur la route." },
  moteur_silencieux: { nom: "Pot silencieux",     icone: "🤫", cout: 11, texte: "Deux fois moins de bruit : moins de visiteurs." },
  nitro:             { nom: "Nitro",              icone: "🔥", cout: 15, texte: "Nitro plus longue, qui revient deux fois plus vite." },
  phares:            { nom: "Rampe de phares",    icone: "💡", cout: 8,  texte: "On voit loin, même quand les phares lâchent." },
  tourelle:          { nom: "Tourelle bricolée",  icone: "🎯", cout: 20, texte: "Tire toute seule sur ce qui s'approche." },
};

ZR.vehicules = (function () {
  const E = ZR.moteur, T = E.T, M = E.M;
  const PI = Math.PI;

  // ------------------------------------------------------------ fiches
  function fiche(type, ameliorations) {
    const b = ZR.VEHICULES[type] || ZR.VEHICULES.break, a = ameliorations || (ZR.run && ZR.run.veh.ameliorations) || [];
    const f = Object.assign({ type }, b);
    if (a.includes("blindage")) f.pvMax = Math.round(f.pvMax * 1.5);
    if (a.includes("reservoir")) f.essenceMax = Math.round(f.essenceMax * 1.6);
    if (a.includes("moteur_silencieux")) f.bruit = f.bruit * 0.5;
    if (a.includes("coffre")) f.coffre = f.coffre * 1.5;
    return f;
  }
  // change de moyen de locomotion : état neuf (les améliorations suivent la bande)
  function changer(type) {
    if (!ZR.run || !ZR.VEHICULES[type]) return false;
    const v = ZR.run.veh, f = fiche(type, v.ameliorations);
    v.type = type; v.pvMax = f.pvMax; v.pv = f.pvMax; v.essenceMax = f.essenceMax; v.essence = f.essenceMax;
    return true;
  }
  // pose une amélioration (le paiement est à la charge de l'appelant)
  function ameliorer(id) {
    if (!ZR.run || !ZR.AMELIORATIONS[id]) return false;
    const v = ZR.run.veh;
    if (v.ameliorations.includes(id)) return false;
    v.ameliorations.push(id);
    const f = fiche(v.type, v.ameliorations);
    v.pv = Math.min(f.pvMax, v.pv + Math.max(0, f.pvMax - v.pvMax)); v.pvMax = f.pvMax;
    v.essence = Math.min(f.essenceMax, v.essence + Math.max(0, f.essenceMax - v.essenceMax)); v.essenceMax = f.essenceMax;
    return true;
  }
  // répare (tout, ou `points`)
  function reparer(points) {
    if (!ZR.run) return 0;
    const v = ZR.run.veh, avant = v.pv;
    v.pv = Math.min(v.pvMax, v.pv + (points === undefined ? v.pvMax : points));
    return v.pv - avant;
  }
  // verse des bidons du sac (1 bidon = 35) tant qu'il y a de la place ; `max` limite le nombre ; renvoie le nombre versé
  function pleinDepuisSac(max) {
    if (!ZR.run) return 0;
    const v = ZR.run.veh, s = ZR.run.sac; let n = 0;
    while (s.essence > 0 && v.essenceMax > 0 && v.essence < v.essenceMax - 15 && n < (max || 99)) { v.essence = Math.min(v.essenceMax, v.essence + 35); s.essence--; n++; }
    return n;
  }

  // ------------------------------------------------------------ atelier low-poly : tout est fondu en un ou deux maillages
  const MAT_KIT = new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.72, metalness: 0.08 }); MAT_KIT.userData.partage = true;
  const MAT_LUM = new T.MeshBasicMaterial({ vertexColors: true }); MAT_LUM.userData.partage = true;
  const _m = new T.Matrix4(), _q = new T.Quaternion(), _e = new T.Euler(), _p = new T.Vector3(), _s = new T.Vector3(1, 1, 1), _c = new T.Color();
  class Kit {
    constructor() { this.a = { pos: [], nor: [], col: [] }; this.l = { pos: [], nor: [], col: [] }; }
    geo(g, couleur, x, y, z, rx, ry, rz, lum) {
      const n = g.index ? g.toNonIndexed() : g.clone();
      _e.set(rx || 0, ry || 0, rz || 0); _q.setFromEuler(_e); _p.set(x || 0, y || 0, z || 0);
      n.applyMatrix4(_m.compose(_p, _q, _s));
      n.computeVertexNormals();
      const d = lum ? this.l : this.a, p = n.attributes.position.array, q = n.attributes.normal.array;
      _c.setHex(couleur);
      for (let i = 0; i < p.length; i += 3) { d.pos.push(p[i], p[i + 1], p[i + 2]); d.nor.push(q[i], q[i + 1], q[i + 2]); d.col.push(_c.r, _c.g, _c.b); }
      n.dispose(); g.dispose();
      return this;
    }
    box(w, h, d, c, x, y, z, rx, ry, rz) { return this.geo(new T.BoxGeometry(w, h, d), c, x, y, z, rx, ry, rz); }
    lum(w, h, d, c, x, y, z, rx, ry, rz) { return this.geo(new T.BoxGeometry(w, h, d), c, x, y, z, rx, ry, rz, true); }
    cyl(rh, rb, h, seg, c, x, y, z, rx, ry, rz) { return this.geo(new T.CylinderGeometry(rh, rb, h, seg), c, x, y, z, rx, ry, rz); }
    cone(r, h, seg, c, x, y, z, rx, ry, rz) { return this.geo(new T.ConeGeometry(r, h, seg), c, x, y, z, rx, ry, rz); }
    boule(r, c, x, y, z, detail) { return this.geo(new T.IcosahedronGeometry(r, detail === undefined ? 1 : detail), c, x, y, z); }
    tore(r, t, c, x, y, z, rx, ry, rz, seg) { return this.geo(new T.TorusGeometry(r, t, 6, seg || 18), c, x, y, z, rx, ry, rz); }
    // barre entre deux points
    barre(a, b, r, c) {
      const va = new T.Vector3(...a), vb = new T.Vector3(...b), d = vb.clone().sub(va), L = d.length();
      const g = new T.CylinderGeometry(r, r, L, 6);
      g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()));
      const m = va.add(vb).multiplyScalar(0.5);
      return this.geo(g, c, m.x, m.y, m.z);
    }
    // profil vu de côté [[z, y], ...] extrudé sur la largeur (carrosseries)
    profil(pts, largeur, c, x, biseau) {
      const s = new T.Shape();
      pts.forEach((p, i) => i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1]));
      s.closePath();
      const b = biseau === undefined ? 0.07 : biseau;
      const g = new T.ExtrudeGeometry(s, { depth: largeur - b * 2, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 1 });
      g.rotateY(-PI / 2); g.translate((largeur - b * 2) / 2, 0, 0);
      return this.geo(g, c, x || 0, 0, 0);
    }
    roue(x, y, z, r, l, jante) {
      this.cyl(r, r, l, 14, 0x15161a, x, y, z, 0, 0, PI / 2);
      this.cyl(r * 0.55, r * 0.55, l + 0.04, 10, jante || 0x8d9296, x, y, z, 0, 0, PI / 2);
      this.cyl(r * 0.18, r * 0.18, l + 0.08, 6, 0x33363a, x, y, z, 0, 0, PI / 2);
      return this;
    }
    mesh(parent, ombre) {
      const g = new T.Group();
      for (const [d, mat] of [[this.a, MAT_KIT], [this.l, MAT_LUM]]) {
        if (!d.pos.length) continue;
        const geo = new T.BufferGeometry();
        geo.setAttribute("position", new T.Float32BufferAttribute(d.pos, 3));
        geo.setAttribute("normal", new T.Float32BufferAttribute(d.nor, 3));
        geo.setAttribute("color", new T.Float32BufferAttribute(d.col, 3));
        const m = new T.Mesh(geo, mat);
        if (mat === MAT_KIT && ombre !== false) { m.castShadow = true; m.receiveShadow = true; }
        g.add(m);
      }
      if (parent) parent.add(g);
      return g;
    }
  }

  function lueur(parent, couleur, w, h, op, x, y, z) {
    const s = new T.Sprite(new T.SpriteMaterial({ map: E.TEX_LUEUR, color: couleur, transparent: true, opacity: op, blending: T.AdditiveBlending, depthWrite: false }));
    s.scale.set(w, h, 1); s.position.set(x, y, z); parent.add(s); return s;
  }
  function panneauTexte(txt, w, h, fond, encre, parent, x, y, z) {
    const c = document.createElement("canvas"); c.width = 256; c.height = Math.round(256 * h / w);
    const g = c.getContext("2d");
    g.fillStyle = fond; g.fillRect(0, 0, c.width, c.height);
    g.strokeStyle = encre; g.lineWidth = 6; g.strokeRect(5, 5, c.width - 10, c.height - 10);
    g.fillStyle = encre; g.textAlign = "center"; g.textBaseline = "middle";
    let px = c.height * 0.66; g.font = "900 " + px + "px system-ui, sans-serif";
    while (g.measureText(txt).width > c.width - 26 && px > 10) { px -= 3; g.font = "900 " + px + "px system-ui, sans-serif"; }
    g.fillText(txt, c.width / 2, c.height / 2 + 2);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshLambertMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.55 }));
    m.position.set(x, y, z); parent.add(m); return m;
  }
  // survivant assis (dessin accroupi de dos), pour les véhicules ouverts
  function assis(j, H, parent, x, y, z) {
    const S = E.dessin("d_survivant_3", H, parent, { variante: j === 1 ? "b" : null });
    S.g.position.set(x, y, z);
    return S;
  }

  // ------------------------------------------------------------ carrosseries
  // chaque constructeur remplit le groupe `corps` et renvoie les points d'ancrage des améliorations
  const MODELES = {
    break(corps) {
      E.voiture(corps, 0, 0, PI, false);
      return { av: -2.22, ar: 2.22, w: 1.0, toit: 2.2, flanc: 0.82, bas: 0.42, s: 1, feux: [[-0.62, 0.8], [0.62, 0.8]], phares: [[-0.62, 0.78], [0.62, 0.78]] };
    },
    van(corps) {
      const k = new Kit(), PEINT = 0x3f6f74, CREME = 0xd9cfb4, SOMBRE = 0x1b1d21, VITRE = 0x1d2a38, CHROME = 0x969b9f;
      k.profil([[2.35, 0.5], [2.35, 2.28], [2.18, 2.5], [-1.15, 2.5], [-1.7, 2.22], [-2.18, 1.52], [-2.4, 1.36], [-2.4, 0.5]], 2.14, PEINT, 0, 0.12);
      k.profil([[2.37, 0.52], [2.37, 1.02], [-2.42, 1.02], [-2.42, 0.52]], 2.18, CREME, 0, 0.04);
      k.box(2.2, 0.09, 4.5, 0xc4622d, 0, 1.12, 0);                                   // liseré orange
      for (const s of [-1, 1]) {                                                     // vitres latérales
        k.box(0.04, 0.55, 0.95, VITRE, s * 1.07, 1.88, -0.85); k.box(0.04, 0.55, 1.1, VITRE, s * 1.07, 1.88, 0.35);
        k.box(0.1, 0.22, 0.14, SOMBRE, s * 1.2, 1.55, -1.75);                         // rétroviseurs
        k.box(0.05, 1.3, 0.04, 0x28464a, s * 1.075, 1.65, 1.05);
        k.roue(s * 0.98, 0.42, -1.55, 0.42, 0.34); k.roue(s * 0.98, 0.42, 1.5, 0.42, 0.34);
        k.box(0.2, 0.12, 1.05, SOMBRE, s * 1.02, 0.9, -1.55); k.box(0.2, 0.12, 1.05, SOMBRE, s * 1.02, 0.9, 1.5);
      }
      k.box(1.8, 0.72, 0.06, VITRE, 0, 1.9, -1.98, -0.62);                            // pare-brise
      // arrière : deux portes, deux vitres, roue de secours, plaques
      k.box(0.03, 1.75, 0.03, SOMBRE, 0, 1.42, 2.4);
      for (const s of [-1, 1]) { k.box(0.72, 0.5, 0.04, VITRE, s * 0.47, 1.92, 2.38); k.box(0.76, 0.05, 0.06, CHROME, s * 0.47, 2.2, 2.39); k.box(0.16, 0.05, 0.08, CHROME, s * 0.14, 1.45, 2.4);
        k.lum(0.2, 0.34, 0.06, 0xff3020, s * 0.9, 1.2, 2.39); k.lum(0.2, 0.12, 0.07, 0xffa040, s * 0.9, 1.44, 2.39); }
      k.box(2.24, 0.2, 0.22, SOMBRE, 0, 0.56, 2.4); k.box(2.24, 0.2, 0.22, SOMBRE, 0, 0.56, -2.42);
      k.tore(0.27, 0.11, 0x15161a, -0.5, 1.05, 2.46); k.cyl(0.16, 0.16, 0.1, 10, CHROME, -0.5, 1.05, 2.46, PI / 2);
      k.box(0.5, 0.18, 0.04, 0xd8d4c2, 0.45, 0.86, 2.42);
      for (const s of [-1, 1]) k.lum(0.36, 0.2, 0.05, 0xfff0c8, s * 0.68, 1.1, -2.44);
      k.box(1.1, 0.26, 0.04, SOMBRE, 0, 1.1, -2.43);
      // galerie : bâche roulée, jerrycan, caisse
      for (const s of [-1, 1]) k.box(0.05, 0.14, 2.7, SOMBRE, s * 0.8, 2.62, 0.4);
      k.cyl(0.2, 0.2, 1.5, 9, 0x6d7a4a, 0, 2.74, 1.35, 0, 0, PI / 2);
      k.box(0.7, 0.34, 0.8, 0x8a6a42, -0.3, 2.75, 0.2, 0, 0.12); k.box(0.34, 0.42, 0.5, 0xa5382a, 0.45, 2.78, 0.35, 0, -0.2);
      for (const z of [-0.2, 0.7, 1.35]) k.box(1.7, 0.03, 0.04, 0xb49a62, 0, 2.96, z);
      k.mesh(corps);
      return { av: -2.42, ar: 2.4, w: 1.12, toit: 2.96, flanc: 1.1, bas: 0.56, s: 1.08, feux: [[-0.9, 1.25], [0.9, 1.25]], phares: [[-0.68, 1.1], [0.68, 1.1]] };
    },
    glacier(corps) {
      const k = new Kit(), ROSE = 0xe88aa0, CREME = 0xf2e8cf, MENTHE = 0x86cdb4, SOMBRE = 0x23252a, VITRE = 0x22384a, CHOCO = 0x6a4030;
      k.profil([[2.3, 0.55], [2.3, 2.55], [2.1, 2.75], [-0.75, 2.75], [-0.95, 2.55], [-0.95, 0.55]], 2.3, CREME, 0, 0.14);
      k.profil([[-0.95, 0.55], [-0.95, 2.3], [-1.75, 2.22], [-2.25, 1.5], [-2.5, 1.35], [-2.5, 0.55]], 2.18, MENTHE, 0, 0.12);
      k.profil([[2.33, 0.57], [2.33, 1.15], [-2.53, 1.15], [-2.53, 0.57]], 2.36, ROSE, 0, 0.05);
      for (let i = 0; i < 14; i++) k.cyl(0.14, 0.14, 0.05, 10, i % 2 ? ROSE : CREME, -1.1 + i * 0.17, 1.15, 2.35, PI / 2);   // festons arrière
      for (const s of [-1, 1]) {
        k.box(0.04, 0.55, 0.7, VITRE, s * 1.09, 1.85, -1.4);
        k.box(0.05, 0.75, 1.9, VITRE, s * 1.15, 1.85, 0.65);
        for (let i = 0; i < 8; i++) k.box(0.34, 0.06, 0.26, i % 2 ? CREME : 0xd8455f, s * 1.3, 2.33, -0.28 + i * 0.26, 0, 0, -s * 0.42);   // auvent rayé
        k.roue(s * 1.05, 0.45, -1.65, 0.45, 0.34, 0xf2e8cf); k.roue(s * 1.05, 0.45, 1.45, 0.45, 0.34, 0xf2e8cf);
        k.lum(0.18, 0.42, 0.06, 0xff3a2a, s * 0.98, 1.45, 2.33);
      }
      k.box(1.85, 0.7, 0.06, VITRE, 0, 1.9, -2.0, -0.6);
      for (const s of [-1, 1]) k.lum(0.34, 0.22, 0.05, 0xfff0c8, s * 0.72, 1.05, -2.56);
      k.box(2.4, 0.2, 0.22, SOMBRE, 0, 0.6, 2.35); k.box(2.4, 0.2, 0.22, SOMBRE, 0, 0.6, -2.56);
      k.box(1.5, 0.8, 0.05, VITRE, 0, 1.75, 2.33); k.box(1.62, 0.08, 0.1, CHOCO, 0, 1.31, 2.38);                            // guichet arrière
      for (let i = 0; i < 7; i++) k.box(0.24, 0.07, 0.36, i % 2 ? CREME : 0xd8455f, -0.72 + i * 0.24, 2.24, 2.48, 0.45);
      for (let i = 0; i < 4; i++) k.boule(0.09, [ROSE, MENTHE, 0xf6d36a, CHOCO][i], -0.45 + i * 0.3, 1.42, 2.37);
      k.mesh(corps);
      // le cône géant sur le toit
      const c = new T.Group(); c.position.set(0, 2.8, 1.35); corps.add(c);
      const k2 = new Kit();
      k2.cone(0.5, 1.25, 10, 0xc98b46, 0, 0.62, 0, PI, 0, 0);
      for (let i = 0; i < 5; i++) k2.tore(0.12 + i * 0.085, 0.022, 0xa56c30, 0, 0.3 + i * 0.21, 0, PI / 2);
      k2.boule(0.56, 0xf08aa8, 0, 1.38, 0, 1).boule(0.46, 0xf6ead0, 0.06, 1.95, 0, 1).boule(0.34, 0x8fd9bd, -0.04, 2.38, 0, 1).boule(0.12, 0xd8203a, 0, 2.76, 0, 0);
      for (let i = 0; i < 7; i++) k2.boule(0.13, 0xf08aa8, Math.cos(i * 0.9) * 0.47, 1.08 + (i % 3) * 0.04, Math.sin(i * 0.9) * 0.47, 0);
      k2.mesh(c); c.rotation.z = 0.07; c.scale.setScalar(0.82);
      panneauTexte("GLACES", 1.5, 0.36, "#d8455f", "#fff4dc", corps, 0, 2.56, 2.45);
      lueur(corps, 0xff9ac0, 3.4, 2.4, 0.22, 0, 4.0, 1.35);
      return { av: -2.55, ar: 2.34, w: 1.18, toit: 2.8, flanc: 1.17, bas: 0.6, s: 1.1, feux: [[-0.98, 1.45], [0.98, 1.45]], phares: [[-0.72, 1.05], [0.72, 1.05]], cone: c, coffreZ: -0.1, tourZ: -0.55 };
    },
    moto(corps) {
      const k = new Kit(), ROUGE = 0x9a2e22, NOIR = 0x17181c, CHROME = 0xaab0b4, CUIR = 0x4a3020, OLIVE = 0x56603a;
      const x = -0.42;
      for (const z of [-0.95, 0.9]) { k.tore(0.36, 0.12, NOIR, x, 0.48, z, 0, PI / 2, 0); k.cyl(0.2, 0.2, 0.12, 10, CHROME, x, 0.48, z, 0, 0, PI / 2); }
      k.barre([x, 0.5, 0.9], [x, 0.85, 0.1], 0.07, NOIR); k.barre([x, 0.85, 0.1], [x, 0.9, -0.5], 0.07, NOIR);
      k.barre([x - 0.14, 0.48, -0.95], [x - 0.14, 1.18, -0.58], 0.045, CHROME); k.barre([x + 0.14, 0.48, -0.95], [x + 0.14, 1.18, -0.58], 0.045, CHROME);
      k.barre([x - 0.5, 1.26, -0.45], [x + 0.5, 1.26, -0.45], 0.035, NOIR);
      k.box(0.36, 0.3, 0.7, ROUGE, x, 0.95, -0.22, 0.08); k.box(0.3, 0.14, 0.75, CUIR, x, 0.92, 0.45);
      k.box(0.34, 0.34, 0.55, 0x54585d, x, 0.55, -0.05); k.cyl(0.15, 0.15, 0.46, 8, 0x6c7176, x, 0.5, -0.05, 0, 0, PI / 2);
      k.barre([x - 0.25, 0.45, 0.0], [x - 0.27, 0.42, 1.35], 0.075, CHROME);
      k.box(0.34, 0.12, 0.55, ROUGE, x, 0.86, 1.0, -0.12); k.lum(0.16, 0.1, 0.05, 0xff3020, x, 0.82, 1.3);
      k.boule(0.18, CHROME, x, 1.12, -0.75); k.lum(0.16, 0.16, 0.04, 0xfff0c8, x, 1.12, -0.93);
      // side-car
      const sx = 0.68;
      k.profil([[1.0, 0.48], [1.0, 0.98], [0.5, 1.05], [0.2, 0.82], [-0.55, 0.9], [-1.15, 0.65], [-1.0, 0.38], [0.7, 0.34]], 0.82, OLIVE, sx, 0.1);
      k.box(0.86, 0.06, 0.2, CHROME, sx, 0.99, 0.95); k.lum(0.14, 0.1, 0.05, 0xff3020, sx + 0.22, 0.75, 1.02);
      k.tore(0.29, 0.1, NOIR, sx + 0.54, 0.4, 0.4, 0, PI / 2, 0); k.cyl(0.16, 0.16, 0.12, 10, CHROME, sx + 0.54, 0.4, 0.4, 0, 0, PI / 2);
      k.box(0.2, 0.06, 0.75, OLIVE, sx + 0.54, 0.76, 0.4);
      k.barre([x, 0.5, 0.45], [sx - 0.3, 0.5, 0.45], 0.05, NOIR); k.barre([x, 0.6, -0.4], [sx - 0.3, 0.55, -0.4], 0.05, NOIR);
      k.box(0.3, 0.36, 0.14, 0xa5382a, sx, 0.72, 1.12);
      k.mesh(corps);
      return { av: -1.35, ar: 1.2, w: 1.15, toit: 1.15, flanc: 1.05, bas: 0.4, s: 0.6, feux: [[x, 0.82], [sx + 0.22, 0.75]], phares: [[x, 1.12]],
        places: [[x, 0.52, 0.42, 1.78], [sx, 0.38, 0.35, 1.7]] };
    },
    velo(corps, o) {
      const un = (dx, j, roues) => {
        const k = new Kit(), C = j === 1 ? 0xb8562c : 0x4e7a46, NOIR = 0x1a1b1f, CHROME = 0xb4babd;
        for (const z of [-0.65, 0.62]) {
          k.tore(0.36, 0.038, NOIR, dx, 0.4, z, 0, PI / 2, 0, 22); k.tore(0.31, 0.012, CHROME, dx, 0.4, z, 0, PI / 2, 0, 22);
          for (let a = 0; a < 3; a++) k.cyl(0.008, 0.008, 0.64, 4, CHROME, dx, 0.4, z, a * PI / 3, 0, 0);
        }
        k.barre([dx, 0.4, 0.62], [dx, 0.45, 0.08], 0.032, C); k.barre([dx, 0.45, 0.08], [dx, 0.95, 0.24], 0.032, C);
        k.barre([dx, 0.95, 0.24], [dx, 0.4, 0.62], 0.028, C); k.barre([dx, 0.45, 0.08], [dx, 0.92, -0.45], 0.032, C);
        k.barre([dx, 0.88, 0.2], [dx, 0.92, -0.45], 0.028, C); k.barre([dx, 0.4, -0.65], [dx, 1.12, -0.42], 0.03, CHROME);
        k.barre([dx - 0.3, 1.14, -0.4], [dx + 0.3, 1.14, -0.4], 0.025, NOIR);
        k.box(0.16, 0.06, 0.3, 0x2c1c12, dx, 1.0, 0.27);
        k.box(0.34, 0.2, 0.28, 0x8a6a42, dx, 1.02, -0.72); k.box(0.3, 0.04, 0.42, CHROME, dx, 0.83, 0.68);
        k.box(0.28, 0.2, 0.3, 0x6a5a3c, dx, 0.97, 0.7); k.cyl(0.08, 0.08, 0.42, 8, 0x3c4a5a, dx, 1.12, 0.7, 0, 0, PI / 2);
        k.lum(0.09, 0.07, 0.04, 0xff3020, dx, 0.78, 0.92); k.lum(0.1, 0.1, 0.04, 0xfff0c8, dx, 1.0, -0.87);
        k.mesh(corps);
      };
      const solo = o && o.perso !== undefined;
      if (solo) un(0, o.perso); else { un(-0.65, 0); un(0.65, 1); }
      return { sans: Object.keys(ZR.AMELIORATIONS), av: -0.95, ar: 0.95, w: solo ? 0.35 : 1.0, toit: 1.15, flanc: 0.2, bas: 0.5, s: 0.4, feux: solo ? [[0, 0.78]] : [[-0.65, 0.78], [0.65, 0.78]], phares: solo ? [[0, 1.0]] : [[-0.65, 1.0]],
        places: solo ? [[0, 0.5, 0.3, 1.75]] : [[-0.65, 0.5, 0.3, 1.75], [0.65, 0.5, 0.3, 1.75]] };
    },
    barque(corps) {
      const k = new Kit(), BOIS = 0x7a5230, BOIS2 = 0x5e3d22, CLAIR = 0xa57c4c, BANDE = 0x3f6f74;
      const contour = (e) => [[0, -2.5 + e * 2], [0.62 - e, -1.75], [1.02 - e, -0.7], [1.08 - e, 0.7], [0.9 - e, 1.75 - e], [-0.9 + e, 1.75 - e], [-1.08 + e, 0.7], [-1.02 + e, -0.7], [-0.62 + e, -1.75]];
      const plaque = (pts, trou, h, y, c) => {
        const s = new T.Shape(pts.map(p => new T.Vector2(p[0], p[1])));
        if (trou) s.holes.push(new T.Path(trou.map(p => new T.Vector2(p[0], p[1])).reverse()));
        const g = new T.ExtrudeGeometry(s, { depth: h, bevelEnabled: false });
        g.rotateX(PI / 2); k.geo(g, c, 0, y + h, 0);
      };
      plaque(contour(0.2), null, 0.12, 0.06, BOIS2);
      plaque(contour(0), contour(0.16), 0.34, 0.14, BOIS);
      plaque(contour(-0.05), contour(0.16), 0.09, 0.48, CLAIR);
      plaque(contour(-0.015), contour(0.04), 0.07, 0.3, BANDE);
      for (const z of [-0.75, 0.25, 1.15]) k.box(1.85, 0.07, 0.3, CLAIR, 0, 0.42, z);
      k.box(0.36, 0.28, 0.36, 0x8a6a42, 0.35, 0.34, -1.35, 0, 0.3); k.cyl(0.17, 0.17, 0.5, 9, 0x6d7a4a, -0.35, 0.34, -1.25, 0, 0, PI / 2);
      k.barre([0, 0.4, -2.2], [0, 1.15, -2.3], 0.035, BOIS2); k.lum(0.2, 0.24, 0.2, 0xffc860, 0, 1.24, -2.3); k.box(0.27, 0.06, 0.27, 0x222222, 0, 1.39, -2.3);
      k.mesh(corps);
      lueur(corps, 0xffb050, 2.2, 2.2, 0.45, 0, 1.24, -2.3);
      const rames = [];
      for (const s of [-1, 1]) {
        const r = new T.Group(); r.position.set(s * 1.05, 0.62, 0.15); corps.add(r);
        const kr = new Kit(); kr.barre([-s * 0.35, 0.1, 0], [s * 1.55, -0.38, 0], 0.045, CLAIR); kr.box(0.5, 0.07, 0.24, BOIS, s * 1.62, -0.4, 0, 0, 0, -s * 0.25); kr.mesh(r);
        rames.push(r);
      }
      return { av: -2.45, ar: 1.8, w: 1.15, toit: 0.62, flanc: 1.08, bas: 0.3, s: 0.75, feux: [], phares: [], rames, phZ: -1.75, tourZ: -1.5, sans: ['coffre'], places: [[-0.15, 0.15, 1.05, 1.65], [0.25, 0.15, -0.4, 1.65]] };
    },
    pied(corps) {
      // à l'arrêt : leurs deux sacs et la lanterne
      const k = new Kit();
      for (const [x, c, r] of [[-0.5, 0x5a6b3c, 0.3], [0.5, 0x8a4a30, -0.4]]) {
        k.box(0.55, 0.65, 0.36, c, x, 0.34, 0, 0, r); k.box(0.42, 0.28, 0.16, 0x6b5a3e, x, 0.28, 0.24, 0, r); k.cyl(0.14, 0.14, 0.62, 8, 0x3c4a5a, x, 0.8, 0, 0, r, PI / 2);
      }
      k.box(0.18, 0.06, 0.18, 0x222222, 0, 0.06, 0.45); k.lum(0.13, 0.2, 0.13, 0xffc860, 0, 0.2, 0.45); k.box(0.2, 0.05, 0.2, 0x222222, 0, 0.33, 0.45);
      const sacs = k.mesh(corps);
      lueur(sacs, 0xffb050, 1.4, 1.4, 0.4, 0, 0.25, 0.45);
      return { av: -0.5, ar: 0.5, w: 0.8, toit: 1.0, flanc: 0.7, bas: 0.3, s: 0.4, feux: [], phares: [], sacs };
    },
  };

  // ------------------------------------------------------------ les améliorations, visibles sur la carrosserie
  const PIECES = {
    pare_buffle(g, a) {
      const k = new Kit(), s = a.s, w = a.w + 0.18, z = a.av - 0.16 * s, FER = 0x4d5258, PIQUE = 0xc2c6c8;
      for (const y of [a.bas + 0.02, a.bas + 0.42 * s]) k.barre([-w, y, z], [w, y, z], 0.075 * s, FER);
      for (const x of [-w, -w * 0.4, w * 0.4, w]) { k.barre([x, a.bas - 0.12 * s, z], [x, a.bas + 0.82 * s, z + 0.08], 0.065 * s, FER); k.cone(0.09 * s, 0.42 * s, 6, PIQUE, x, a.bas + 0.2 * s, z - 0.25 * s, -PI / 2); }
      for (const x of [-w, w]) { k.barre([x, a.bas + 0.42 * s, z], [x * 0.95, a.bas + 0.42 * s, z + 0.9 * s], 0.06 * s, FER); k.cone(0.09 * s, 0.4 * s, 6, PIQUE, x * 1.1, a.bas + 0.42 * s, z + 0.05, 0, 0, -Math.sign(x) * PI / 2); }
      k.mesh(g);
    },
    blindage(g, a) {
      const k = new Kit(), s = a.s, L = a.ar - a.av;
      for (const c of [-1, 1]) {
        const x = c * (a.flanc + 0.09 * s);
        [[0.2, 0x6c7278], [0.5, 0x7d6a58], [0.8, 0x646b72]].forEach(([f, col], i) => {
          const z = a.av + L * f;
          k.box(0.09 * s, (0.74 + (i % 2) * 0.1) * s, L * 0.28, col, x, a.bas + 0.34 * s, z, (i - 1) * 0.04, 0, c * 0.03);
          for (const dz of [-0.11, 0.11]) for (const dy of [0.06, 0.62]) k.boule(0.045 * s, 0xc9ccce, x + c * 0.07 * s, a.bas + dy * s, z + L * dz, 0);
        });
        k.box(0.42 * s, 0.34 * s, 0.07 * s, 0x6c7278, c * a.w * 0.62, a.bas + 0.05, a.ar + 0.16 * s, 0, 0, c * 0.08);
      }
      if (a.toit > 2) { for (let i = -2; i <= 2; i++) k.box(0.04, 0.5, 0.04, 0x8a9096, i * 0.27, a.toit * 0.7, a.ar + 0.1); k.box(1.35, 0.05, 0.05, 0x8a9096, 0, a.toit * 0.7 + 0.22, a.ar + 0.1); k.box(1.35, 0.05, 0.05, 0x8a9096, 0, a.toit * 0.7 - 0.22, a.ar + 0.1); }
      k.mesh(g);
    },
    reservoir(g, a) {
      const k = new Kit(), s = a.s;
      for (const c of [-1, 1]) {
        const x = c * a.w * 0.52, y = a.bas + 0.36 * s, z = a.ar + 0.3 * s;
        k.box(0.4 * s, 0.55 * s, 0.22 * s, 0xc0361f, x, y, z);
        k.box(0.2 * s, 0.07 * s, 0.09 * s, 0xc0361f, x - 0.05 * s, y + 0.34 * s, z); k.cyl(0.04 * s, 0.04 * s, 0.1 * s, 6, 0x222222, x + 0.12 * s, y + 0.32 * s, z);
        k.box(0.43 * s, 0.05 * s, 0.25 * s, 0x1b1d21, x, y + 0.08 * s, z);
        k.barre([x - 0.12 * s, y - 0.2 * s, z + 0.12 * s], [x + 0.12 * s, y + 0.15 * s, z + 0.12 * s], 0.018 * s, 0xf0c040); k.barre([x + 0.12 * s, y - 0.2 * s, z + 0.12 * s], [x - 0.12 * s, y + 0.15 * s, z + 0.12 * s], 0.018 * s, 0xf0c040);
      }
      k.mesh(g);
    },
    coffre(g, a) {
      const k = new Kit(), s = a.s, y = a.toit, w = Math.max(0.5, a.w * 0.85), z = a.coffreZ !== undefined ? a.coffreZ : 0.35 * s;
      for (const c of [-1, 1]) k.barre([c * w, y + 0.02, z - 0.9 * s], [c * w, y + 0.02, z + 0.9 * s], 0.035, 0x22252a);
      for (const dz of [-0.9, 0.9]) k.barre([-w, y + 0.02, z + dz * s], [w, y + 0.02, z + dz * s], 0.035, 0x22252a);
      k.box(0.8 * s, 0.42 * s, 0.62 * s, 0x8a5a2c, -0.38 * s, y + 0.25 * s, z + 0.4 * s, 0, 0.16);
      k.box(0.84 * s, 0.06 * s, 0.1 * s, 0x2a1a0c, -0.38 * s, y + 0.47 * s, z + 0.4 * s, 0, 0.16);
      k.box(0.66 * s, 0.36 * s, 0.6 * s, 0x3f6048, 0.45 * s, y + 0.22 * s, z + 0.1 * s, 0, -0.22);
      k.cyl(0.19 * s, 0.19 * s, 1.5 * s, 9, 0x4a5f80, 0, y + 0.58 * s, z - 0.3 * s, 0, 0.08, PI / 2);
      k.box(0.46 * s, 0.34 * s, 0.34 * s, 0xb08038, 0.1 * s, y + 0.58 * s, z + 0.4 * s, 0, -0.4);
      k.barre([-w, y, z + 0.4 * s], [0, y + 0.76 * s, z + 0.4 * s], 0.014, 0xd0b878); k.barre([0, y + 0.76 * s, z + 0.4 * s], [w, y, z + 0.4 * s], 0.014, 0xd0b878);
      k.mesh(g);
    },
    moteur_silencieux(g, a) {
      const k = new Kit(), s = a.s, y = a.bas - 0.04, x = a.w * 0.48, z = a.ar;
      k.cyl(0.17 * s, 0.17 * s, 0.95 * s, 12, 0x2e3338, x, y, z - 0.05, PI / 2);
      for (const dz of [-0.28, 0.05, 0.36]) k.tore(0.18 * s, 0.025 * s, 0x9aa2a8, x, y, z + dz * s, 0, 0, 0, 14);
      k.cyl(0.07 * s, 0.07 * s, 0.34 * s, 8, 0xb8bec2, x, y, z + 0.52 * s, PI / 2);
      k.mesh(g);
    },
    nitro(g, a, m) {
      const k = new Kit(), s = a.s;
      for (const c of [-1, 1]) {
        const x = c * a.w * 0.24, y = a.bas + 0.12 * s, z = a.ar + 0.2 * s;
        k.cyl(0.13 * s, 0.13 * s, 0.62 * s, 10, 0x1f6fd8, x, y, z, PI / 2); k.boule(0.13 * s, 0x3c8cf0, x, y, z - 0.3 * s);
        k.cyl(0.08 * s, 0.1 * s, 0.16 * s, 8, 0xd0d4d8, x, y, z + 0.36 * s, PI / 2); k.tore(0.135 * s, 0.022 * s, 0xe8ecf0, x, y, z, 0, 0, 0, 12);
      }
      k.mesh(g);
      m.flammes = [];
      for (const c of [-1, 1]) {
        const f = new T.Group(); f.position.set(c * a.w * 0.24, a.bas + 0.12 * s, a.ar + 0.62 * s); g.add(f);
        for (const [r, L, col] of [[0.17, 1.5, 0x2f7aff], [0.09, 0.9, 0xd8f0ff]]) {
          const geo = new T.ConeGeometry(r * (s + 0.3), L, 8, 1, true); geo.rotateX(PI / 2); geo.translate(0, 0, L / 2);
          f.add(new T.Mesh(geo, new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.8, blending: T.AdditiveBlending, depthWrite: false })));
        }
        lueur(f, 0x4a90ff, 1.5, 1.5, 0.7, 0, 0, 0.3);
        f.visible = false; m.flammes.push(f);
      }
    },
    phares(g, a, m) {
      const k = new Kit(), s = Math.max(0.55, a.s), y = a.toit + 0.14, z = a.phZ !== undefined ? a.phZ : a.av * 0.32, w = a.w * (a.phZ !== undefined ? 0.45 : 0.8);
      k.barre([-w, y - 0.04, z], [w, y - 0.04, z], 0.035, 0x1b1d21);
      for (const c of [-1, 1]) k.barre([c * w, y - 0.04, z], [c * w, a.toit - 0.2, z + 0.15], 0.03, 0x1b1d21);
      const lampes = [-0.75, -0.25, 0.25, 0.75];
      for (const f of lampes) { k.box(0.28 * s, 0.24 * s, 0.18 * s, 0x22252a, f * w, y + 0.1 * s, z); k.lum(0.22 * s, 0.18 * s, 0.03, 0xfff6d8, f * w, y + 0.1 * s, z - 0.1 * s); k.lum(0.08 * s, 0.05 * s, 0.02, 0xffa030, f * w, y + 0.1 * s, z + 0.1 * s); }
      k.mesh(g);
      m.lueursRampe = lampes.map(f => lueur(g, 0xfff0c0, 0.8 * s, 0.6 * s, 0.75, f * w, y + 0.1 * s, z - 0.2));
    },
    tourelle(g, a, m, am) {
      const s = Math.max(0.6, a.s), z = a.tourZ !== undefined ? a.tourZ : -0.55 * a.s, y = a.toit + 0.02 + (am.includes("coffre") && a.tourZ === undefined ? 0.5 * a.s : 0);
      const base = new Kit(); base.cyl(0.32 * s, 0.4 * s, 0.18 * s, 10, 0x3c4248, 0, y + 0.09 * s, z); if (y > a.toit + 0.2) base.cyl(0.07, 0.07, y - a.toit, 6, 0x22252a, 0, (y + a.toit) / 2, z); base.mesh(g);
      const t = new T.Group(); t.position.set(0, y + 0.18 * s, z); g.add(t);
      const k = new Kit();
      k.box(0.34 * s, 0.28 * s, 0.4 * s, 0x58603e, 0, 0.14 * s, 0);
      for (const c of [-1, 1]) { k.cyl(0.045 * s, 0.05 * s, 0.9 * s, 7, 0x23262a, c * 0.09 * s, 0.18 * s, -0.58 * s, PI / 2); k.cyl(0.065 * s, 0.065 * s, 0.1 * s, 7, 0x6a7076, c * 0.09 * s, 0.18 * s, -1.0 * s, PI / 2); }
      k.box(0.55 * s, 0.34 * s, 0.06 * s, 0x7d6a48, 0, 0.18 * s, -0.22 * s);
      k.box(0.16 * s, 0.18 * s, 0.26 * s, 0xa5382a, 0.28 * s, 0.1 * s, 0.06);
      k.lum(0.07 * s, 0.07 * s, 0.07 * s, 0xff3020, 0, 0.34 * s, 0.1 * s);
      k.mesh(t);
      const eclair = lueur(t, 0xffd070, 0.9, 0.9, 0.95, 0, 0.18 * s, -1.15 * s); eclair.visible = false;
      m.tourelle = t; m.eclair = eclair;
    },
  };

  function modele(type, ameliorations, parent, options) {
    options = options || {};
    if (!MODELES[type]) type = "break";
    const am = ameliorations || [];
    const g = new T.Group(); (parent || E.monde).add(g);
    const corps = new T.Group(); g.add(corps);
    const a = MODELES[type](corps, options);
    const m = { g, corps, type, dims: a };
    if (type !== "pied") for (const id of am) if (PIECES[id] && !(a.sans && a.sans.includes(id))) PIECES[id](corps, a, m, am);
    if (type !== "barque" && type !== "pied" && type !== "velo") E.ombre(a.w * 2.6, (a.ar - a.av) * 1.2, g);
    if (type === "velo") E.ombre(options.perso !== undefined ? 0.8 : 2.1, 1.9, g);
    // lumières (allumées en roulant, de nuit)
    const feux = [];
    const k = type === "moto" || type === "velo" ? 0.65 : 1;
    for (const [x, y] of a.feux) feux.push(lueur(corps, 0xff3020, 0.75 * k, 0.5 * k, 0.75, x, y, a.ar + 0.14));
    for (const [x, y] of a.phares) feux.push(lueur(corps, 0xfff0d0, 1.1 * k, 0.8 * k, 0.8, x, y, a.av - 0.15));
    feux.forEach(f => f.visible = false);
    // équipage (véhicules ouverts)
    let riders = null;
    const creerEquipage = () => {
      riders = [];
      if (a.places) {
        if (options.perso !== undefined) riders[options.perso] = assis(options.perso, a.places[0][3], corps, a.places[0][0], a.places[0][1], a.places[0][2]);
        else for (let j = 0; j < 2; j++) riders[j] = assis(j, a.places[j][3], corps, a.places[j][0], a.places[j][1], a.places[j][2]);
      } else if (type === "pied") for (let j = 0; j < 2; j++) riders[j] = E.survivant(j, g);
    };
    let t = Math.random() * 9, cond = -1;
    m.maj = function (dt, e) {
      e = e || {};
      t += dt;
      const v = e.vitesse || 0, vir = e.virage || 0, roule = v > 0.5;
      if (e.equipage && !riders) creerEquipage();
      if (riders) {
        if (a.places && options.perso === undefined) {
          const c = e.conducteur || 0;
          if (c !== cond) { cond = c; for (let j = 0; j < 2; j++) { const p = a.places[j === c ? 0 : 1]; riders[j].g.position.set(p[0], p[1], p[2]); } }
        }
        riders.forEach((r, j) => {
          if (!r) return;
          if (type === "pied") { r.maj(dt, { x: j ? 0.7 : -0.7, z: 0, yaw: PI, vit: v, cache: !e.equipage }); return; }
          r.g.visible = !!e.equipage;
          const bas = e.aTerre && e.aTerre[j];
          r.haut = bas ? 0.6 : 1 + (roule ? Math.sin(t * (type === "velo" ? 11 : 17) + j * 2) * 0.022 : 0);
          r.m.rotation.z = bas ? 0.5 : -vir * 0.12; r.image("d_survivant_3", type === "velo" && Math.sin(t * 9 + j * 3) > 0 ? -1 : 1);
        });
      }
      if (a.sacs) a.sacs.visible = !e.equipage;
      const flotte = type === "barque";
      corps.position.y = flotte ? Math.sin(t * 2.1) * 0.05 : roule ? Math.abs(Math.sin(t * 13)) * 0.025 * Math.min(1, v / 12) : 0;
      corps.rotation.z = flotte ? Math.sin(t * 1.5) * 0.035 + vir * 0.06 : type === "moto" || type === "velo" ? -vir * (type === "velo" ? 0.28 : 0.14) : vir * 0.05;
      corps.rotation.y = -vir * (flotte ? 0.2 : 0.13);
      corps.rotation.x = e.nitro ? 0.045 : 0;
      if (a.rames) a.rames.forEach((r, i) => { const s = i ? 1 : -1, ph = roule ? t * 4.2 : 0; r.rotation.y = s * Math.sin(ph) * 0.55; r.rotation.z = s * Math.max(0, Math.cos(ph)) * 0.18; });
      if (a.cone) a.cone.rotation.z = 0.07 + Math.sin(t * 6) * 0.045 * (roule ? 1 : 0.2) - vir * 0.16;
      feux.forEach(f => f.visible = !!e.feux);
      if (m.lueursRampe) m.lueursRampe.forEach(l => l.visible = !!e.feux);
      if (m.flammes) m.flammes.forEach((f, i) => { f.visible = !!e.nitro; if (e.nitro) f.scale.set(1, 1, 0.75 + Math.abs(Math.sin(t * 31 + i * 2)) * 0.6); });
      if (m.tourelle) { m.tourelle.rotation.y = e.vise !== undefined ? ZR.angle(m.tourelle.rotation.y, e.vise, Math.min(1, dt * 14)) : Math.sin(t * 0.8) * 0.7; m.eclair.visible = !!e.tir; }
    };
    m.retirer = function () {
      if (riders) riders.forEach(r => { if (r && r.retirer) r.retirer(); else if (r && r.S) r.S.retirer(); });
      if (g.parent) g.parent.remove(g);
    };
    return m;
  }

  return { fiche, changer, ameliorer, reparer, pleinDepuisSac, modele, Kit, lueur, panneauTexte, MAT_KIT };
})();
