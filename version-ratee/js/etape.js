// Zombie route — l'étape : fouiller un lieu à deux puis repartir ; la finale : tenir le quai jusqu'au dernier bac.
// Tout ce qui est « à pied » (combat, bruit, synchro, pilote) est dans pied.js ; les décors dans niveaux.js.
// Essais / revue de fun : ZR.pied.auto(true) fait jouer les deux joueurs tout seuls (voir outils/essai_etape.js).
"use strict";
ZR.scenes.etape = (function () {
  const P = ZR.pied, Z = ZR.zombies;
  const { clamp, lerp } = ZR;
  const E = () => ZR.moteur;
  const DUREE_HEURE = 30;                          // secondes de jeu pour une heure
  const nuitA = (h) => { h %= 24; return h >= 20 || h < 5; };

  // la « machine à bruit » de chaque lieu : le bouton qui attire tout le monde ailleurs
  const MACHINES = {
    station:   { x: 10.9, z: -2, txt: "Percer", barre: "L'essence coule…", boum: true, titre: "ÇA VA SAUTER !" },
    garage:    { x: -1, z: -2, txt: "Radio", barre: "On monte le son…", son: "jingle", titre: "RADIO À FOND", cri: "♪ ♫ ♪" },
    superette: { x: 12.5, z: 1.5, txt: "Sirène", barre: "On bidouille…", son: "alarme", titre: "SIRÈNE DU MAGASIN", cri: "WIIIOU !" },
    village:   { x: 2.4, z: -3.2, txt: "Cloche", barre: "On tire la corde…", son: "corne", titre: "LA CLOCHE SONNE", cri: "DONG !" },
    hopital:   { x: 0.5, z: 1.5, txt: "Micro", barre: "Un, deux…", son: "klaxon", titre: "« LE DOCTEUR EST DEMANDÉ »", cri: "BIIIP !" },
    barrage:   { x: 8.5, z: -3, txt: "Sirène", barre: "On tourne la manivelle…", son: "alarme", titre: "SIRÈNE D'ALERTE", cri: "OUIIIIN !" },
    ferme:     { x: 2.5, z: -12.6, txt: "Broyeur", barre: "On tire le démarreur…", son: "klaxon", titre: "LE BROYEUR DÉMARRE", cri: "BRRRAAM !" },
    marina:    { x: 7.2, z: -8.7, txt: "Corne", barre: "On souffle…", son: "corne", titre: "CORNE DE BRUME", cri: "POUUUH !" },
  };
  const ICONE_BUT = { station: "⛽", garage: "⚙", superette: "★", village: "★", hopital: "✚", barrage: "⚡", ferme: "★", marina: "⛽" };

  // ------------------------------------------------------------ décor
  function construire(g) {
    const type = g.p.finale ? "bac" : (g.p.type || "station");
    g.finale = type === "bac";
    E().nouveauMonde({ heure: g.heure });
    g.L = ZR.niveaux.construire(type, g.graine);
    g.type = g.L.type;
    // le véhicule, garé à l'entrée (et solide)
    const v = g.L.vehicule;
    g.veh = { x: v.x, z: v.z, rx: 4.4, rz: 2.1 };
    g.L.murs.push({ x0: v.x - 2.1, x1: v.x + 2.1, z0: v.z - 0.9, z1: v.z + 0.9, h: 0.9, actif: true });
    let modele = null;
    try { modele = ZR.vehicules && ZR.vehicules.modele(ZR.run.veh.type, ZR.run.veh.ameliorations, E().monde); } catch (e) { console.error(e); }
    if (modele && modele.g) { modele.g.position.set(v.x, 0, v.z); modele.g.rotation.y = Math.PI / 2; modele.maj(0.05, { vitesse: 0 }); }
    else E().voiture(null, v.x, v.z, Math.PI / 2, false);
    g.modele = modele;
    g.def = def;
  }

  function colonne(couleur, h, parent) {
    const T = E().T;
    const m = new T.Mesh(new T.CylinderGeometry(0.32, 0.5, h, 12, 1, true), P.lumineux(couleur, 0.22));
    m.position.y = h / 2; (parent || E().monde).add(m); return m;
  }
  function decorer(g) {
    const E_ = E(), T = E_.T, L = g.L;
    g.vides = new Set();
    g.n = 0; g.besoin = L.but ? L.but.n : 0;
    g.phase = g.finale ? "corne" : "fouille";
    g.vt = 0;
    // repères sur ce qu'on peut fouiller : gros et doré pour l'objectif, petit point blanc pour le reste
    g.marques = L.conteneurs.map((c) => {
      const t = P.tailleConteneur(c);
      Object.assign(c, { trx: t.rx, trz: t.rz });
      const gr = new T.Group(); gr.position.set(c.x, 0, c.z); E_.monde.add(gr);
      if (c.but) {
        const an = E_.anneau(0xffc830, Math.max(t.rx, t.rz) / 2 + 0.75, gr, 0.85);
        const col = colonne(0xffc030, 4.5, gr);
        const s = E_.signe(gr, 2.85); s(ICONE_BUT[g.type] || "★", "#ffd84a");
        return { gr, an, col, but: true, signe: gr.children[gr.children.length - 1] };
      }
      const h = E_.halo(0xe8f4ff, 2.6, 2.6, 0.22, 0, 0, gr);
      const s = E_.signe(gr, c.type === "voiture" ? 1.9 : c.type === "caisse" || c.type === "baril" ? 1.35 : 2.3);
      s("•", "#e8f4ff");
      const sp = gr.children[gr.children.length - 1]; sp.scale.set(0.5, 0.5, 1);
      return { gr, h, signe: sp, but: false };
    });
    // la machine à bruit du lieu
    const m = MACHINES[g.type];
    if (m) {
      const pos = libreProche(g, m.x, m.z);
      g.machine = { x: pos.x, z: pos.z, info: m, cd: 0, actif: 0, usee: false };
      const gr = new T.Group(); gr.position.set(pos.x, 0, pos.z); E_.monde.add(gr);
      if (!m.boum) {
        E_.cyl(0.09, 0.14, 1.7, 8, E_.M(0x2a2e36), 0, 0.85, 0, gr);
        const p = E_.cyl(0.46, 0.1, 0.7, 12, E_.M(0xd83828, { emissive: 0x501008 }), 0, 1.85, 0.1, gr); p.rotation.x = 1.35;
        E_.boite(0.34, 0.46, 0.24, E_.M(0xe8b820, { emissive: 0x403000 }), 0, 1.05, 0.14, gr);
      }
      g.machine.an = E_.anneau(0xff6040, 0.95, gr, 0.8);
      g.machine.signe = E_.signe(gr, 2.75);
    }
    // les petits invités des événements (créés d'avance, cachés)
    g.oCoffre = creerCoffre(g);
    g.oChevre = creerChevre(g);
    g.oRadio = creerRadio(g);
  }
  function libreProche(g, x, z) {
    const libre = (a, b) => !g.L.murs.some(m => m.actif && a > m.x0 - 0.65 && a < m.x1 + 0.65 && b > m.z0 - 0.65 && b < m.z1 + 0.65);
    for (let r = 0; r < 6; r += 0.5) for (let k = 0; k < 12; k++) { const a = x + Math.cos(k / 12 * 6.283) * r, b = z + Math.sin(k / 12 * 6.283) * r; if (libre(a, b)) return { x: ZR.arr(a), z: ZR.arr(b) }; }
    return { x, z };
  }
  function creerCoffre(g) {
    const E_ = E(), gr = new E_.T.Group(); E_.monde.add(gr); gr.visible = false;
    const c = E_.boite(1.0, 0.7, 0.75, E_.M(0x9a6a20, { emissive: 0x3a2400 }), 0, 0.38, 0, gr);
    E_.boite(1.06, 0.12, 0.8, E_.M(0xffd040, { emissive: 0x806000 }), 0, 0.72, 0, gr);
    E_.boite(0.2, 0.26, 0.05, E_.M(0xffe880, { emissive: 0xa08000 }), 0, 0.46, 0.4, gr);
    colonne(0xffd040, 9, gr); E_.anneau(0xffd040, 1.4, gr, 0.9);
    const s = E_.signe(gr, 2.1); s("★", "#ffe060");
    gr.userData.corps = c;
    return gr;
  }
  function creerChevre(g) {
    const E_ = E(), gr = new E_.T.Group(); E_.monde.add(gr); gr.visible = false;
    const blanc = E_.M(0xe8e0d0, { emissive: 0x303028 }), brun = E_.M(0x8a6a48), noir = E_.M(0x1a1612);
    const corps = new E_.T.Group(); gr.add(corps);
    E_.boite(0.42, 0.42, 0.85, blanc, 0, 0.62, 0, corps);
    E_.boite(0.43, 0.2, 0.35, brun, 0, 0.74, -0.12, corps, false);
    E_.boite(0.28, 0.34, 0.36, blanc, 0, 0.98, 0.5, corps);
    E_.boite(0.2, 0.16, 0.18, brun, 0, 0.9, 0.72, corps);
    for (const s of [-1, 1]) {
      const c = E_.cyl(0.02, 0.055, 0.3, 5, brun, s * 0.09, 1.28, 0.42, corps); c.rotation.set(-0.6, 0, -s * 0.35);
      E_.boite(0.2, 0.07, 0.09, blanc, s * 0.22, 1.06, 0.46, corps);
      E_.boite(0.05, 0.05, 0.04, noir, s * 0.08, 1.04, 0.69, corps, false);
    }
    E_.boite(0.08, 0.18, 0.07, blanc, 0, 0.84, -0.46, corps);
    const pattes = [];
    for (const [x, z] of [[-0.14, 0.3], [0.14, 0.3], [-0.14, -0.3], [0.14, -0.3]]) pattes.push(E_.boite(0.1, 0.44, 0.1, noir, x, 0.22, z, corps));
    E_.ombre(0.9, 1.1, gr);
    const s = E_.signe(gr, 1.9); s("♥", "#ff90b0");
    gr.userData = { corps, pattes };
    return gr;
  }
  function creerRadio(g) {
    const E_ = E(), gr = new E_.T.Group(); E_.monde.add(gr); gr.visible = false;
    E_.boite(0.75, 0.45, 0.3, E_.M(0xb83828, { emissive: 0x401008 }), 0, 0.28, 0, gr);
    for (const s of [-0.2, 0.2]) { const h = E_.cyl(0.13, 0.13, 0.05, 12, E_.M(0x14161a), s, 0.27, 0.17, gr); h.rotation.x = Math.PI / 2; }
    const a = E_.cyl(0.012, 0.012, 0.7, 4, E_.M(0xc8c8c8), 0.26, 0.8, 0, gr); a.rotation.z = -0.4;
    E_.anneau(0xff5040, 0.7, gr, 0.8);
    gr.userData.note = E_.signe(gr, 1.25);
    return gr;
  }

  // ------------------------------------------------------------ préparation (hôte)
  function preparer(g) {
    const d = clamp(g.p.danger || 1, 1, 3), R = g.R;
    g.danger = d;
    g.durete = 1;
    g.nuit = nuitA(g.heure);
    g.coffre = null; g.chevre = null; g.radio = null;
    g.evT = g.finale ? 1e9 : 12 + R() * 4;
    g.evN = 0;
    g.spawnT = 6;
    // premiers Cendreux : dispersés, ils n'ont rien vu
    const n = g.finale ? 4 : 4 + d * 2 + (g.nuit ? 3 : 0);
    let essais = 0, mis = 0;
    while (mis < n && essais++ < 300) {
      const x = R.entre(g.L.bornes.x0 + 2, g.L.bornes.x1 - 2), z = R.entre(g.L.bornes.z0 + 2, g.finale ? -1 : 6);
      if (!g.terrain.estLibre(x, z) || Math.hypot(x - g.L.depart[0].x, z - g.L.depart[0].z) < 10) continue;
      P.ajouterZ(g, tirerType(g), x, z); mis++;
    }
    // un premier Cendreux tout proche et de dos : de quoi se faire la main tout de suite
    if (!g.finale) { const e = P.ajouterZ(g, "errant", g.L.depart[0].x + 3.5, g.L.depart[0].z - 5, { yaw: Math.PI, attente: 9 }); if (e) g.terrain.pousser(e, e.r); }
    // l'ordre des événements, différent à chaque graine
    const doux = R.melange(["alarme", "coffre", "chevre", "bouee", "klaxon", "radio"]);
    const durs = R.melange(["horde", "galopeurs", "embuscade", d >= 2 ? "souffleurs" : "galopeurs"]);
    g.evenements = [doux[0], durs[0], doux[1], d >= 2 || R.chance(0.5) ? "bloc" : durs[1], doux[2], "horde", doux[3], durs[2], doux[4], "bloc", doux[5], durs[3]];
    if (g.finale) {
      g.bac = 0; g.tr = [0, 0]; g.arrets = [0.34, 0.69]; g.vague = 0; g.vagueT = 1e9; g.grueCd = 0; g.depT = 0;
      P.plusTard(g, 0.6, () => P.annonce("LE DERNIER BAC", "Appelez-le avec la corne", "bien", 3));
    } else {
      P.plusTard(g, 0.5, () => P.annonce(g.p.nom || "On y est", g.L.but.titre, g.nuit ? "danger" : "", 2.6));
    }
  }
  function tirerType(g) {
    const d = g.danger || 1, r = g.R();
    const t = g.type;
    let galop = 0.07 + d * 0.04, trai = 0.12 + (t === "hopital" ? 0.14 : 0), souf = d >= 2 ? 0.07 + (t === "barrage" ? 0.08 : 0) : 0.02;
    if (t === "ferme") galop += 0.08;
    if (g.nuit) galop += 0.08;
    if (r < galop) return "galopeur";
    if (r < galop + trai) return "traineur";
    if (r < galop + trai + souf && g.z.filter(e => e.t === "souffleur").length < 3) return "souffleur";
    return "errant";
  }
  // un groupe qui vient droit sur vous et ne lâche pas
  function meute(g, n, cote, types) {
    let k = 0;
    for (let i = 0; i < n; i++) {
      const e = P.arrivee(g, types ? types[i % types.length] : tirerType(g), { cote });
      if (e) { e.hargne = true; k++; }
    }
    return k;
  }

  // ------------------------------------------------------------ les événements (un toutes les 20 à 28 s)
  const cotes = { n: "Par le fond", e: "Par la droite", o: "Par la gauche", s: "Par la route" };
  function pointLibre(g, min, max, depuis) {
    const p = depuis || g.j[g.R.entier(0, 1)];
    for (let i = 0; i < 60; i++) {
      const a = g.R() * 6.283, r = g.R.entre(min, max), x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
      if (g.terrain.estLibre(x, z) && z < 11) return { x, z };
    }
    return { x: 0, z: 0 };
  }
  const EVENEMENTS = {
    horde(g) {
      const c = g.R.choix(["e", "o", "n", "s"]);
      P.annonce("LA HORDE !", cotes[c] + " !", "danger"); P.son("horde"); P.secousse(0.6);
      P.fx("musique", { n: "horde" }); P.plusTard(g, 14, () => P.fx("musique", { n: g.nuit ? "nuit" : "jour" }));
      meute(g, 4 + g.danger * 2, c);
    },
    galopeurs(g) {
      P.annonce("ILS COURENT !", "Les rouges sont rapides mais fragiles", "danger"); P.son("galop");
      meute(g, 1 + g.danger, g.R.choix(["e", "o", "n"]), ["galopeur"]);
    },
    souffleurs(g) {
      P.annonce("ÇA EMPESTE…", "Des Souffleurs : sortez de leurs nuages", "danger"); P.son("spores");
      const c = g.R.choix(["e", "o", "n"]);
      meute(g, 2, c, ["souffleur"]); meute(g, 2, c, ["errant"]);
    },
    embuscade(g) {
      const p = g.j[g.R.entier(0, 1)];
      P.annonce("ILS FAISAIENT LES MORTS !", "", "danger"); P.son("mort_z", p.x, p.z); P.secousse(0.5);
      for (let i = 0; i < 2 + g.danger; i++) {
        const q = pointLibre(g, 2.6, 5, p);
        const e = P.ajouterZ(g, i % 3 === 2 ? "errant" : "traineur", q.x, q.z, { st: "sol", k: 1.3 + i * 0.35, releve: true });
        if (e) { e.hargne = true; P.eclat(q.x, 0.2, q.z, 16, 0x6a5a40); }
      }
    },
    bloc(g) {
      const p = g.j[g.R.entier(0, 1)].aTerre ? g.j[0] : g.j[g.R.entier(0, 1)];
      // de préférence derrière un mur, qu'il va traverser
      let pos = null;
      const murs = g.L.fragiles.filter(m => m.actif).map(m => ({ x: (m.x0 + m.x1) / 2, z: (m.z0 + m.z1) / 2 })).filter(m => { const d = Math.hypot(m.x - p.x, m.z - p.z); return d > 4 && d < 11; });
      for (const m of g.R.melange(murs)) {
        const d = Math.hypot(m.x - p.x, m.z - p.z), x = m.x + (m.x - p.x) / d * 1.7, z = m.z + (m.z - p.z) / d * 1.7;
        if (g.terrain.estLibre(x, z)) { pos = { x, z }; break; }
      }
      let e;
      if (pos) {
        const d = Math.hypot(p.x - pos.x, p.z - pos.z) || 1;
        e = P.ajouterZ(g, "bloc", pos.x, pos.z, { st: "prepare", k: 1.5, dx: (p.x - pos.x) / d, dz: (p.z - pos.z) / d, al: 2, cible: g.j.indexOf(p) });
      } else e = P.arrivee(g, "bloc", {});
      if (!e) return;
      e.hargne = true;
      if (g.danger < 2) { e.pv *= 0.7; e.pvMax = e.pv; }
      P.annonce("UN BLOC !", "Esquivez sa charge : il s'assomme contre les murs", "danger"); P.son("bloc", e.x, e.z); P.secousse(0.8);
    },
    alarme(g, klaxon) {
      const libres = g.L.alarmes.map((al, i) => ({ al, i })).filter(o => !(g.alarmes[o.i] && g.alarmes[o.i].fait));
      if (!libres.length) return EVENEMENTS.galopeurs(g);
      const p = g.j[g.R.entier(0, 1)];
      libres.sort((u, v) => ZR.dist(u.al, p) - ZR.dist(v.al, p));
      const o = libres[Math.min(libres.length - 1, g.R.entier(0, 1))];
      P.declencherAlarme(g, o.i, klaxon);
      P.annonce(klaxon ? "OH NON. LE KLAXON." : "UNE ALARME !", klaxon ? "Il est coincé. Évidemment." : "Ils y vont tous : fouillez maintenant !", klaxon ? "danger" : "bien");
      meute0(g, 3);
    },
    klaxon(g) { EVENEMENTS.alarme(g, true); },
    coffre(g) {
      const q = pointLibre(g, 7, 13);
      g.coffre = { x: q.x, z: q.z, t: 24, rx: 1.0, rz: 0.75 };
      P.annonce("CAISSE LARGUÉE !", "Du matériel rare… pas pour longtemps", "bien"); P.son("choc", q.x, q.z); P.son("butin");
      P.eclat(q.x, 0.5, q.z, 40, 0xffd060, { vitesse: 4 }); P.secousse(0.5);
      P.bruit(g, q.x, q.z, 11, {}, true, 0xffd060);
    },
    chevre(g) {
      const q = pointLibre(g, 4, 7);
      g.chevre = { x: q.x, z: q.z, yaw: 0, t: 22, but: q, b: 0 };
      P.annonce("UNE CHÈVRE ?!", "Elle a un sac au cou. Attrapez-la !", "bien"); P.son("jingle");
    },
    bouee(g) {
      const q = pointLibre(g, 6, 10);
      const e = P.ajouterZ(g, "errant", q.x, q.z, { bouee: true });
      if (!e) return;
      e.pv = e.pvMax = 85; e.vie = 24; e.pilote = fuyard;
      P.annonce("UN CENDREUX… EN BOUÉE ?", "Ses poches sont pleines", "bien"); P.son("jingle", q.x, q.z);
    },
    radio(g) {
      const p = g.j[g.R.entier(0, 1)];
      const q = pointLibre(g, 2, 3.5, p);
      g.radio = { x: q.x, z: q.z, t: 13, bip: 0 };
      P.annonce("LA RADIO S'ALLUME !", "Frappez-la, vite !", "danger"); P.son("jingle", q.x, q.z);
      meute0(g, 3);
    },
  };
  function meute0(g, n) { for (let i = 0; i < n; i++) { const e = P.arrivee(g, tirerType(g)); if (e) { e.al = 1; e.but = { x: g.j[0].x, z: g.j[0].z }; } } }
  // le Cendreux en bouée trottine en couinant, droit devant, loin de vous
  function fuyard(e, dt, g) {
    if (e.tou > 0) e.tou -= dt;
    e.x += e.kbx * dt; e.z += e.kbz * dt; e.kbx *= Math.exp(-9 * dt); e.kbz *= Math.exp(-9 * dt);
    e.vie -= dt;
    if (e.st === "recul") { e.k -= dt; if (e.k <= 0) e.st = ""; g.terrain.pousser(e, e.r); return; }
    e.tourne = (e.tourne || 0) - dt;
    const p = g.j[g.contexte.plusProche(e.x, e.z)] || g.j[0];
    if (e.tourne <= 0) {
      e.tourne = 0.9 + Math.random();
      const a = Math.atan2(e.x - p.x, e.z - p.z) + (Math.random() - 0.5) * 2.2;
      e.cap = { x: clamp(e.x + Math.sin(a) * 6, g.L.bornes.x0 + 2, g.L.bornes.x1 - 2), z: clamp(e.z + Math.cos(a) * 6, g.L.bornes.z0 + 2, g.L.bornes.z1 - 2) };
      if (Math.random() < 0.55) P.texte(e.x, e.z, "COIN !", "gain", 2.2);
    }
    const loin = Math.hypot(e.x - p.x, e.z - p.z) > 6;
    const v = loin ? 1.1 : 2.9;
    const d = g.terrain.direction(e.x, e.z, e.cap.x, e.cap.z);
    e.x += d.x * v * dt; e.z += d.z * v * dt; e.vit = v; e.yaw = Math.atan2(d.x, d.z); e.al = 0;
    g.terrain.pousser(e, e.r);
    if (e.vie <= 0) { e.mort = true; g.z.splice(g.z.indexOf(e), 1); P.texte(e.x, e.z, "Il s'est sauvé…", "alerte"); P.eclat(e.x, 1, e.z, 20, 0xffd020); }
  }

  // ------------------------------------------------------------ boucle (hôte)
  function maj(g, dt) {
    const run = ZR.run;
    g.heure += dt / DUREE_HEURE;
    run.heure = ZR.arr(g.heure % 24);
    if (!g.nuit && nuitA(g.heure)) {
      g.nuit = true;
      P.annonce("LA NUIT TOMBE", "Les Cendreux sont enragés", "danger", 3);
      P.son("nuit"); P.fx("musique", { n: "nuit" }); P.secousse(0.4);
      meute0(g, 4);
    }
    for (const e of g.z) if (e.hargne && e.distrait <= 0) {
      const j = g.contexte.plusProche(e.x, e.z);
      if (j >= 0) { if (e.al < 2) Z.chasser(e, j, g.contexte); e.perdu = 0; e.but = e.but || {}; }
    }
    majMachine(g, dt);
    if (g.finale) return majFinale(g, dt);

    // les Cendreux continuent d'arriver, de plus en plus
    g.spawnT -= dt;
    if (g.spawnT <= 0) {
      g.spawnT = 5.4 - g.danger * 0.6 - (g.nuit ? 0.8 : 0);
      const plafond = 5 + g.danger * 3 + (g.nuit ? 4 : 0) + Math.floor(g.t / 25) + (g.phase === "retour" ? 3 : 0);
      if (g.z.length < Math.min(plafond, 30)) {
        const e = P.arrivee(g, tirerType(g));
        if (e) { const p = g.j[g.R.entier(0, 1)]; e.al = 1; e.but = { x: p.x + g.R.entre(-6, 6), z: p.z + g.R.entre(-6, 6) }; }
      }
    }
    g.evT -= dt;
    if (g.evT <= 0) {
      g.evT = 20 + g.R() * 7;
      const nom = g.evenements[g.evN++ % g.evenements.length];
      g.dernierEv = nom; (g.journal || (g.journal = [])).push([Math.round(g.t), nom]);
      EVENEMENTS[nom](g);
    }
    majInvites(g, dt);
    // repartir : les deux au véhicule
    if (g.phase === "retour") {
      const la = g.j.filter(p => !p.aTerre && P.distRect(p.x, p.z, g.veh) < 2.1).length;
      g.auVehicule = la;
      if (la === 2) {
        if (g.vt === 0) P.son("porte");
        g.vt += dt;
        if (g.vt > 1.2) { g.fini = true; P.son("klaxon"); ZR.partie.finEtape({ heure: ZR.arr(g.heure % 24) }); }
      } else g.vt = 0;
    }
  }
  function majInvites(g, dt) {
    const c = g.coffre;
    if (c) { c.t -= dt; if (c.t <= 0) { P.texte(c.x, c.z, "Trop tard…", "alerte"); g.coffre = null; delete g.prog.coffre; } }
    const ch = g.chevre;
    if (ch) {
      ch.t -= dt; ch.b -= dt;
      const j = g.contexte.plusProche(ch.x, ch.z), p = g.j[j < 0 ? 0 : j];
      const d = Math.hypot(ch.x - p.x, ch.z - p.z);
      // elle se laisse approcher quand on marche doucement
      const v = p.discret ? 0.5 : d < 5 ? 2.5 : 0.8;
      if (Math.hypot(ch.but.x - ch.x, ch.but.z - ch.z) < 0.8 || (ch.chg = (ch.chg || 0) - dt) <= 0) {
        ch.chg = 1.2 + g.R();
        const a = d < 5 ? Math.atan2(ch.x - p.x, ch.z - p.z) + g.R.entre(-1.3, 1.3) : g.R() * 6.283;
        ch.but = { x: clamp(ch.x + Math.sin(a) * 4, -16, 16), z: clamp(ch.z + Math.cos(a) * 4, -16, 11) };
      }
      const dir = g.terrain.direction(ch.x, ch.z, ch.but.x, ch.but.z);
      ch.x += dir.x * v * dt; ch.z += dir.z * v * dt; ch.yaw = Math.atan2(dir.x, dir.z);
      g.terrain.pousser(ch, 0.4);
      if (ch.b <= 0) { ch.b = 3.2; P.texte(ch.x, ch.z, "BÊÊÊÊ !", "gain", 1.8); P.bruit(g, ch.x, ch.z, 9, {}, true); }
      if (ch.t <= 0) { P.texte(ch.x, ch.z, "Elle file…", "alerte"); g.chevre = null; delete g.prog.chevre; }
    }
    const r = g.radio;
    if (r) {
      r.t -= dt; r.bip -= dt;
      if (r.bip <= 0) { r.bip = 1.1; P.son("jingle", r.x, r.z); P.bruit(g, r.x, r.z, 15, { leurre: 1.4 }, true, 0xff5040); P.texte(r.x, r.z, ["♪ LA LA LA ♪", "♫ BABY ♫", "♪ OH OUI ♪"][Math.floor(r.t) % 3], "alerte", 1.6); }
      if (r.t <= 0) g.radio = null;
    }
  }
  function coupObjet(g, j, x, z) {
    const r = g.radio;
    if (r && Math.hypot(r.x - x, r.z - z) < 0.9) {
      g.radio = null;
      P.son("casse", r.x, r.z); P.eclat(r.x, 0.5, r.z, 30, 0xd04030, { vitesse: 4 }); P.texte(r.x, r.z, "SILENCE.", "gros", 1.6); P.secousse(0.4);
      P.donner(g, { pieces: 3, leurres: 1 }, r.x, r.z);
    }
  }

  function majMachine(g, dt) {
    const m = g.machine; if (!m) return;
    if (m.cd > 0) m.cd -= dt;
    if (m.meche > 0) {
      m.meche -= dt; m.bip -= dt;
      if (m.bip <= 0) { m.bip = 0.5; P.son("spores", m.x, m.z); P.bruit(g, m.x, m.z, 18, { leurre: 1.2 }, true, 0xffa040); }
      if (m.meche <= 0) {
        m.usee = true;
        P.exploser(g, m.x, m.z, 5.8, 260, 38);
        g.feux.push({ x: m.x, z: m.z, r: 2.7, t: 5, tic: 0 });
        P.texte(m.x, m.z, "BOUM !", "gros", 3.2);
      }
    }
    if (m.actif > 0) {
      m.actif -= dt; m.bip -= dt;
      g.diversionT = 0.3;
      if (m.bip <= 0) { m.bip = 1.15; P.son(m.info.son, m.x, m.z); P.bruit(g, m.x, m.z, 34, { leurre: 2.2 }, true, 0xff6040); P.texte(m.x, m.z, m.info.cri, "gros", 2.9); }
    }
  }

  // ------------------------------------------------------------ la finale
  function majFinale(g, dt) {
    if (g.phase === "corne") {
      g.spawnT -= dt;
      if (g.spawnT <= 0) { g.spawnT = 4; if (g.z.length < 9) P.arrivee(g, tirerType(g), { cote: "s" }); }
      return;
    }
    if (g.grueCd > 0) g.grueCd -= dt;
    if (g.chute > 0) {
      g.chute -= dt;
      if (g.chute <= 0) {
        const c = g.L.grue.cible;
        const n = P.exploser(g, c.x, c.z, 4.3, 600, 22);
        P.texte(c.x, c.z, "SPLATCH !", "gros", 3.2); P.son("ecrase", c.x, c.z); P.secousse(1.2);
        g.ecrases = (g.ecrases || 0) + n;
      }
    }
    if (g.phase === "depart") {
      g.depT += dt;
      g.bac = 1;
      if (g.depT > 6.5) { g.fini = true; ZR.partie.victoire(); }
      return;
    }
    // les vagues : de plus en plus grosses
    g.vagueT -= dt;
    if (g.vagueT <= 0) {
      g.vague++;
      g.vagueT = Math.max(9.5, 14 - g.vague * 0.7);
      const n = Math.min(3 + Math.round(g.vague * 1.5), 12);
      const titres = ["ILS ONT ENTENDU", "DEUXIÈME VAGUE", "ENCORE PLUS !", "TOUTE LA VILLE !", "LA MARÉE GRISE", "ILS SONT PARTOUT"];
      P.annonce(titres[Math.min(titres.length - 1, g.vague - 1)], "Vague " + g.vague, "danger"); P.son("horde"); P.secousse(0.5);
      meute(g, n, g.R.choix(["s", "s", "e", "o"]));
      if (g.vague >= 3) meute(g, Math.min(4, g.vague - 1), g.R.choix(["e", "o"]), ["errant", "galopeur"]);
      if (g.vague === 3 || g.vague === 5) { const e = P.arrivee(g, "bloc", { cote: "s" }); if (e) { e.hargne = true; e.pv *= 0.85; P.plusTard(g, 2.2, () => P.annonce("UN BLOC !", "Attirez-le sous la grue !", "danger")); } }
      if (g.vague === 4) meute(g, 2, "s", ["souffleur"]);
      // un peu de ravitaillement entre deux vagues
      if (g.vague % 2 === 0) { const q = pointLibre(g, 3, 8); g.coffre = { x: q.x, z: q.z, t: 18, rx: 1.0, rz: 0.75 }; P.son("butin"); P.texte(q.x, q.z, "Ravitaillement !", "gain", 2.4); }
    }
    if (g.coffre) { g.coffre.t -= dt; if (g.coffre.t <= 0) { g.coffre = null; delete g.prog.coffre; } }
    if (g.phase === "tenir") {
      const avant = g.bac;
      g.bac = Math.min(1, g.bac + dt / 58);
      const cap = g.arrets[0];
      if (cap !== undefined && g.bac >= cap) {
        g.bac = cap; g.arrets.shift(); g.phase = "treuil"; g.tr = [0, 0];
        P.annonce("LES AMARRES !", "Un à chaque treuil, ensemble", "danger", 2.8); P.son("corne"); P.son("clou");
      } else if (g.bac >= 1) {
        g.phase = "bord";
        g.L.passerelle.actif = false; g.terrain.recalculer();
        P.annonce("LE BAC EST LÀ !", "MONTEZ À BORD !", "bien", 3.2); P.son("corne"); P.secousse(0.8);
        g.camera = { x: 0, z: -12, t: 1.4, h: 10, d: 10 };
        P.plusTard(g, 1.5, () => { P.annonce("DERNIÈRE VAGUE", "Courez !", "danger"); P.son("horde"); meute(g, 12, "s"); meute(g, 4, "e"); meute(g, 4, "o", ["galopeur", "errant"]); });
        g.vagueT = 12;
      }
      void avant;
    }
    if (g.phase === "bord") {
      const abord = g.j.filter(p => !p.aTerre && p.z < -10.2 && Math.abs(p.x) < 2.4).length;
      g.abord = abord;
      if (abord === 2) {
        g.phase = "depart"; g.fige = true; g.depT = 0;
        P.annonce("EN ROUTE POUR LES SALINES !", "", "bien", 5); P.son("corne"); P.fx("musique", { n: "victoire" }); P.secousse(0.7);
        P.fx("ralenti", { duree: 0.8, facteur: 0.4 });
        // ceux qui suivaient tombent à l'eau
        for (const e of g.z.slice()) if (e.z < -7) { P.eclat(e.x, 0.5, e.z, 20, 0x80c8e0, { vitesse: 3 }); g.z.splice(g.z.indexOf(e), 1); e.mort = true; }
      }
    }
  }

  // ------------------------------------------------------------ le bouton A
  function cibles(g, j, l) {
    g.L.conteneurs.forEach((c, i) => {
      if (g.vides.has(i)) return;
      l.push({ k: "fouille", i, id: "c" + i, x: c.x, z: c.z, rx: c.trx, rz: c.trz, dur: c.but ? 4.6 : 2.4, prio: c.but ? 4 : 2, fouille: true, son: "fouille", bruit: 2.4, eclats: c.but ? 0xffd060 : 0xc8b890, txt: "Fouiller", barre: c.but ? "On cherche les " + g.L.but.nom + "…" : "Fouille…" });
    });
    const c = g.coffre;
    if (c) l.push({ k: "coffre", id: "coffre", x: c.x, z: c.z, rx: c.rx, rz: c.rz, dur: 2.2, prio: 6, fouille: true, son: "clou", bruit: 4, eclats: 0xffd060, txt: "Ouvrir", barre: "Le couvercle résiste…" });
    const ch = g.chevre;
    if (ch) l.push({ k: "chevre", id: "chevre", x: ch.x, z: ch.z, rx: 0.5, rz: 0.5, portee: 1.5, dur: 0.45, prio: 7, txt: "Attraper", barre: "Viens là, toi…" });
    const m = g.machine;
    if (m && !m.usee && m.cd <= 0 && !(m.meche > 0) && !g.finale) l.push({ k: "machine", id: "machine", x: m.x, z: m.z, rx: 0.6, rz: 0.6, portee: 1.4, dur: 1.5, prio: 3, son: "clou", txt: m.info.txt, barre: m.info.barre });
    if (g.type === "barrage" && g.phase === "levier") l.push({ k: "levier", id: "levier", x: g.L.levier.x, z: g.L.levier.z - 0.4, rx: 0.9, rz: 0.6, portee: 1.4, dur: 4, prio: 8, son: "clou", bruit: 6, txt: "Levier", barre: "Le levier grince…" });
    if (g.finale) {
      if (g.phase === "corne") l.push({ k: "corne", id: "corne", x: g.L.corne.x, z: g.L.corne.z - 0.5, rx: 0.6, rz: 0.6, portee: 1.5, dur: 2.2, prio: 9, son: "clou", txt: "Sonner", barre: "On tire sur la chaîne…" });
      if (g.phase === "treuil") g.L.treuils.forEach((t, i) => { if (g.tr[i] < 1) l.push({ k: "treuil", i, id: "treuil" + i, x: t.x, z: t.z - 0.6, rx: 1.4, rz: 0.9, portee: 1.4, prio: 8, continu: true, txt: "Treuil", barre: "Treuil… tiens bon !" }); });
      if (g.phase !== "corne" && g.phase !== "depart" && g.grueCd <= 0 && !(g.chute > 0)) l.push({ k: "grue", id: "grue", x: g.L.grue.x, z: g.L.grue.z - 1, rx: 1.8, rz: 2.2, portee: 1.5, dur: 0.9, prio: 5, txt: "Grue", barre: "On lâche tout…" });
    }
  }
  // les treuils : bien plus vite quand les deux tournent ensemble
  function tenir(g, j, c, dt) {
    if (c.k !== "treuil") return;
    const autre = g.j[1 - j].act === "treuil" + (1 - c.i) && ZR.entrees[1 - j].a;
    const deja = g.tr[1 - c.i] >= 1;
    const v = autre || deja ? 1 / 3.6 : 1 / 10;
    const av = g.tr[c.i];
    g.tr[c.i] = Math.min(1, av + dt * v);
    g.prog[c.id] = g.tr[c.i];
    if (Math.floor(av * 6) !== Math.floor(g.tr[c.i] * 6)) { P.son("clou", c.x, c.z); P.eclat(c.x, 0.9, c.z - 0.4, 8, 0xffd060, { vitesse: 2 }); }
    if (autre && !g.ensemble) { g.ensemble = true; P.texte(c.x, c.z, "ENSEMBLE !", "combo", 2.2); }
    if (g.tr[c.i] >= 1 && av < 1) { P.texte(c.x, c.z, "AMARRÉ !", "gros", 2.2); P.son("choc", c.x, c.z); P.secousse(0.4); }
    if (g.tr[0] >= 1 && g.tr[1] >= 1) {
      g.phase = "tenir"; g.ensemble = false; delete g.prog.treuil0; delete g.prog.treuil1;
      P.annonce("LE BAC REPART !", "", "bien"); P.son("corne");
    }
  }

  const LOTS = { essence: [1, 1], pieces: [2, 4], vivres: [1, 2], munitions: [2, 4], planches: [1, 3], leurres: [1, 1] };
  function butin(g, j, base, x, z) {
    const R = g.R;
    const trouve = ((ZR.LIEUX && ZR.LIEUX[g.type]) || { trouve: ["pieces", "vivres"] }).trouve.filter(k => LOTS[k]);
    const tous = Object.keys(LOTS);
    const veh = (ZR.partie.infoVeh && ZR.partie.infoVeh(ZR.run.veh.type).coffre) || 1;
    const lot = {};
    for (let i = 0; i < base; i++) {
      const k = trouve.length && R.chance(0.65) ? R.choix(trouve) : R.choix(tous);
      lot[k] = (lot[k] || 0) + R.entier(LOTS[k][0], LOTS[k][1]);
    }
    for (const k in lot) lot[k] = Math.max(1, Math.round(lot[k] * veh));
    if (P.a(j, "fouineur")) { const k = Object.keys(lot)[0] || "pieces"; lot[k] = (lot[k] || 0) + 1; lot.pieces = (lot.pieces || 0) + 1; }
    P.donner(g, lot, x, z);
  }
  function soigner(g, n, x, z) {
    for (let k = 0; k < 2; k++) { const r = ZR.run.joueurs[k]; if (!g.j[k].aTerre) r.pv = Math.min(r.pvMax, r.pv + n); P.eclat(g.j[k].x, 1, g.j[k].z, 12, 0x80ff90, { vitesse: 1.2, haut: 3, gravite: 2 }); }
    P.texte(x, z, "+" + n + " ♥ pour les deux", "gain", 2.9);
  }
  function agir(g, j, c) {
    const p = g.j[j];
    if (c.k === "fouille") {
      const ct = g.L.conteneurs[c.i];
      g.vides.add(c.i);
      ZR.run.stats.fouilles++;
      const bonus = P.diversion(g) ? 1 : 0;
      if (ct.but) {
        g.n++;
        P.son("butin", ct.x, ct.z); P.secousse(0.35); P.eclat(ct.x, 1.4, ct.z, 34, 0xffd050, { vitesse: 3.5, haut: 5 });
        P.texte(ct.x, ct.z, g.n + " / " + g.besoin + " !", "gros", 2.8);
        P.donner(g, g.L.but.gain, ct.x, ct.z);
        if (g.L.but.soin) soigner(g, g.L.but.soin, ct.x, ct.z);
        if (bonus) butin(g, j, 1, ct.x, ct.z);
        if (g.n >= g.besoin) objectifFini(g);
      } else {
        if (g.R() < 0.12) { P.texte(ct.x, ct.z, "Vide.", "degat", 2); P.son("ramasse", ct.x, ct.z); }
        else { P.son("ramasse", ct.x, ct.z); butin(g, j, (g.R() < 0.4 ? 2 : 1) + bonus, ct.x, ct.z); }
        if (g.R() < 0.07) { soigner(g, 15, ct.x, ct.z); }
      }
      // les surprises de certains lieux
      if (((g.type === "superette" && ct.type === "frigo") || (g.type === "hopital" && ct.type === "etagere") || ct.type === "voiture") && g.R() < (ct.type === "voiture" ? 0.15 : 0.3)) {
        const q = libreProche(g, p.x + (p.x - ct.x) * 0.4, p.z + 1.6);
        const e = P.ajouterZ(g, g.type === "hopital" ? "traineur" : "errant", q.x, q.z, { al: 2, cible: j, cd: 1.1 });
        if (e) { P.texte(q.x, q.z, g.type === "superette" ? "IL ÉTAIT AU FRAIS !" : "SURPRISE !", "alerte", 2.6); P.son("mort_z", q.x, q.z); P.secousse(0.5); }
      }
    } else if (c.k === "coffre") {
      const k = g.coffre; g.coffre = null;
      P.son("butin", k.x, k.z); P.secousse(0.6); P.fx("ralenti", { duree: 0.5, facteur: 0.4 });
      P.eclat(k.x, 1, k.z, 60, 0xffd050, { vitesse: 5, haut: 7 });
      P.texte(k.x, k.z, "BUTIN RARE !", "gros", 3);
      P.donner(g, { pieces: 6, munitions: 5, leurres: 1, vivres: 2 }, k.x, k.z);
      soigner(g, 20, k.x, k.z);
    } else if (c.k === "chevre") {
      const k = g.chevre; g.chevre = null;
      P.texte(k.x, k.z, "BÊÊ ! (merci)", "gros", 2.2); P.son("jingle", k.x, k.z); P.eclat(k.x, 1, k.z, 30, 0xff90b0, { vitesse: 2.5 });
      P.donner(g, { vivres: 3, pieces: 4 }, k.x, k.z); soigner(g, 25, k.x, k.z);
    } else if (c.k === "machine") {
      const m = g.machine;
      P.son("clou", m.x, m.z);
      if (m.info.boum) { m.meche = 3.4; m.bip = 0; P.annonce(m.info.titre, "Éloignez-vous !", "danger"); }
      else { m.actif = 9; m.cd = 32; m.bip = 0; P.annonce(m.info.titre, "Diversion ! Fouillez pendant qu'ils y courent", "bien"); }
    } else if (c.k === "levier") {
      g.phase = "retour"; g.leve = true;
      g.L.barriereMur.actif = false; g.terrain.recalculer();
      P.annonce("LA BARRIÈRE SE LÈVE !", "…et la sirène avec. AU VÉHICULE !", "danger", 3);
      P.son("alarme"); P.son("choc"); P.secousse(0.9); P.fx("musique", { n: "horde" });
      meute(g, 5 + g.danger * 2, "n");
    } else if (c.k === "corne") {
      g.phase = "tenir"; g.bac = 0.02; g.vagueT = 4.5; g.acharnes = true;
      P.son("corne"); P.secousse(0.9); P.annonce("TENEZ LE QUAI !", "Le bac a entendu. Eux aussi.", "bien", 3);
      P.bruit(g, c.x, c.z, 40, {}, true, 0xffd060);
      P.fx("musique", { n: "horde" });
      g.camera = { x: 0, z: -22, t: 2.4, h: 12, d: 14 };
      P.fx("pd_cine", { x: 0, z: -22, t: 2.4 });
    } else if (c.k === "grue") {
      g.grueCd = 19; g.chute = 0.55;
      P.son("porte"); P.texte(g.L.grue.cible.x, g.L.grue.cible.z, "ATTENTION DESSOUS !", "alerte", 3);
    }
  }
  function objectifFini(g) {
    if (g.type === "barrage") {
      g.phase = "levier";
      P.plusTard(g, 0.8, () => P.annonce("FUSIBLES EN PLACE", "Abaissez le levier de la barrière", "bien"));
      return;
    }
    g.phase = "retour"; g.evT = Math.max(g.evT, 14);
    P.plusTard(g, 0.9, () => { P.annonce("C'EST BON ! AU VÉHICULE !", "", "bien"); P.son("jingle"); });
    P.plusTard(g, 3.6, () => {
      P.annonce("ILS ARRIVENT !", "Foncez !", "danger"); P.son("horde"); P.secousse(0.7); P.fx("musique", { n: "horde" });
      meute(g, 3 + g.danger * 2, "n"); meute(g, g.danger, g.R.choix(["e", "o"]), ["galopeur"]);
    });
  }

  // ------------------------------------------------------------ synchro
  function ecrire(g) {
    const x = { ph: g.phase, v: [...g.vides], n: g.n };
    const m = g.machine;
    if (m) x.m = [m.usee ? 1 : 0, Math.ceil(m.cd), m.actif > 0 ? 1 : 0, m.meche > 0 ? 1 : 0];
    if (g.coffre) x.co = [ZR.arr(g.coffre.x), ZR.arr(g.coffre.z), Math.ceil(g.coffre.t)];
    if (g.chevre) x.ch = [ZR.arr(g.chevre.x), ZR.arr(g.chevre.z), ZR.arr(g.chevre.yaw)];
    if (g.radio) x.ra = [ZR.arr(g.radio.x), ZR.arr(g.radio.z)];
    if (g.phase === "retour") { x.av = g.auVehicule || 0; x.vt = ZR.arr(g.vt); }
    if (g.finale) x.f = [Math.round(g.bac * 1000) / 1000, ZR.arr(g.tr[0]), ZR.arr(g.tr[1]), Math.ceil(Math.max(0, g.grueCd)), g.chute > 0 ? 1 : 0, g.vague, g.abord || 0, ZR.arr(g.depT || 0)];
    return x;
  }
  function lire(g, x) {
    g.phase = x.ph; g.n = x.n;
    g.vides = new Set(x.v);
    const m = g.machine;
    if (m && x.m) { m.usee = !!x.m[0]; m.cd = x.m[1]; m.actif = x.m[2]; m.meche = x.m[3]; }
    g.coffre = x.co ? { x: x.co[0], z: x.co[1], t: x.co[2], rx: 1, rz: 0.75 } : null;
    if (x.ch) { if (!g.chevre) g.chevre = { x: x.ch[0], z: x.ch[1] }; g.chevre.tx = x.ch[0]; g.chevre.tz = x.ch[1]; g.chevre.yaw = x.ch[2]; } else g.chevre = null;
    g.radio = x.ra ? { x: x.ra[0], z: x.ra[1] } : null;
    g.auVehicule = x.av || 0; g.vt = x.vt || 0;
    if (g.type === "barrage" && x.ph === "retour") { g.leve = true; if (g.L.barriereMur.actif) { g.L.barriereMur.actif = false; g.terrain.recalculer(); } }
    if (x.f) {
      [g.bac, , , g.grueCd, g.chute, g.vague, g.abord, g.depT] = x.f;
      g.tr = [x.f[1], x.f[2]];
      if ((x.ph === "bord" || x.ph === "depart") && g.L.passerelle.actif) { g.L.passerelle.actif = false; g.terrain.recalculer(); }
    }
  }

  // ------------------------------------------------------------ affichage
  function afficher(g, dt) {
    const E_ = E(), L = g.L, t = g.t;
    L.conteneurs.forEach((c, i) => {
      const m = g.marques[i], vide = g.vides.has(i);
      if (vide && !m.fini) { m.fini = true; m.gr.visible = false; if (c.type === "etagere" && c.obj) E_.blocSwap(c.obj, "d_etageres_1"); }
      if (vide) return;
      if (m.but) {
        m.an.material.opacity = 0.55 + 0.4 * Math.sin(t * 5 + i);
        const s = 1 + 0.07 * Math.sin(t * 5 + i); m.an.scale.set(s, s, 1);
        m.col.material.opacity = 0.16 + 0.07 * Math.sin(t * 3 + i);
        m.signe.position.y = 2.85 + Math.sin(t * 3.4 + i) * 0.18; m.signe.scale.set(0.95, 0.95, 1);
      } else {
        // les petits repères ne s'allument que quand on est dans le coin
        const p = g.j[ZR.moi], d = Math.hypot(c.x - p.x, c.z - p.z);
        m.gr.visible = d < 9;
      }
    });
    const m = g.machine;
    if (m) {
      const dispo = !m.usee && !(m.cd > 0) && !(m.meche > 0) && !g.finale;
      m.an.visible = dispo || m.actif > 0 || m.meche > 0;
      m.an.material.opacity = 0.5 + 0.35 * Math.sin(t * (m.actif > 0 || m.meche > 0 ? 18 : 3));
      m.signe(dispo ? "♪" : m.meche > 0 ? "!" : null, m.meche > 0 ? "#ff4030" : "#ff9060");
    }
    const co = g.oCoffre; co.visible = !!g.coffre;
    if (g.coffre) { co.position.set(g.coffre.x, 0, g.coffre.z); co.userData.corps.rotation.y = Math.sin(t * 9) * 0.06; co.visible = g.coffre.t > 6 || Math.floor(t * 7) % 2 === 0; }
    const ch = g.oChevre; ch.visible = !!g.chevre;
    if (g.chevre) {
      const c = g.chevre;
      if (!ZR.hote && c.tx !== undefined) { c.x = ZR.suivre(c.x, c.tx, 10, dt); c.z = ZR.suivre(c.z, c.tz, 10, dt); }
      ch.position.set(c.x, 0, c.z); ch.rotation.y = c.yaw;
      ch.userData.corps.position.y = Math.abs(Math.sin(t * 9)) * 0.14;
      ch.userData.pattes.forEach((p, i) => { p.rotation.x = Math.sin(t * 14 + (i % 3 ? Math.PI : 0)) * 0.55; });
    }
    const ra = g.oRadio; ra.visible = !!g.radio;
    if (g.radio) { ra.position.set(g.radio.x, 0, g.radio.z); const s = 1 + Math.abs(Math.sin(t * 9)) * 0.22; ra.scale.set(s, s, s); ra.userData.note(Math.floor(t * 4) % 2 ? "♪" : "♫", "#ff7060"); }
    if (g.type === "barrage") {
      const k = g.leve ? 1.35 : 0;
      L.barriere.rotation.z = ZR.suivre(L.barriere.rotation.z, k, 3, dt);
      L.levierMesh.rotation.z = g.leve ? 0.7 : -0.6;
    }
    if (g.finale) afficherFinale(g, dt);
  }
  function afficherFinale(g, dt) {
    const L = g.L, t = g.t;
    const k = g.bac || 0;
    // le bac sort de la brume en grossissant
    let z = lerp(-52, -17.7, 1 - Math.pow(1 - k, 1.5));
    if (g.phase === "corne") z = -60;
    if (g.phase === "depart") { const u = Math.max(0, g.depT - 0.9); z = -17.7 - u * u * 0.75; }
    g.bacZ = g.bacZ === undefined ? z : ZR.suivre(g.bacZ, z, 8, dt);
    L.bac.position.set(0, Math.sin(t * 1.7) * 0.07, g.bacZ);
    L.passerelleMesh.visible = g.phase === "bord";
    if (g.phase === "depart") {
      // les deux montent sur le pont et s'éloignent
      for (let j = 0; j < 2; j++) g.vSurv[j].maj(dt, { x: (j ? 1.1 : -1.1), z: g.bacZ + 1.6, y: 1.3 + L.bac.position.y, yaw: 0, vit: 0 });
      g.torches.forEach(h => { h.visible = false; });
      if (Math.random() < dt * 5) E().eclat(-9 + Math.random() * 18, 3 + Math.random() * 3, g.bacZ - 2, { n: 34, couleur: [0xff6040, 0xffd040, 0x60d0ff, 0x90ff70][Math.floor(Math.random() * 4)], vitesse: 4, haut: 3, gravite: 3, vie: 1.3 });
      if (Math.random() < dt * 26) E().eclat(-7 + Math.random() * 14, 0.2, g.bacZ + 4.2, { n: 3, couleur: 0xe0f4ff, vitesse: 1.4, haut: 1.5, vie: 0.7 });
    }
    L.treuils.forEach((tr, i) => {
      const actif = g.phase === "treuil" && g.tr[i] < 1;
      tr.halo.material.opacity = actif ? 0.45 + 0.35 * Math.sin(t * 7) : 0;
      if (g.phase === "treuil") tr.tambour.rotation.x = g.tr[i] * 14;
    });
    const pret = g.grueCd <= 0 && !(g.chute > 0) && g.phase !== "corne" && g.phase !== "depart";
    L.cibleGrue.visible = pret || g.chute > 0;
    L.cibleGrue.material.opacity = g.chute > 0 ? 0.9 : 0.25 + 0.2 * Math.sin(t * 5);
    const ch = L.grue.charge;
    let y = 5.4;
    if (g.chute > 0) { if (!ZR.hote) g.chute -= dt; y = 0.8 + 4.6 * Math.pow(clamp(g.chute / 0.55, 0, 1), 0.6); }
    else if (g.grueCd > 0) y = g.grueCd > 16 ? 0.8 : lerp(5.4, 0.8, clamp(g.grueCd / 16, 0, 1));
    ch.position.y = y;
    L.grue.cable.scale.y = Math.max(0.2, (6.4 - y - 0.75) / 1.6); L.grue.cable.position.y = -(6.4 - y - 0.75) / 2;
  }
  ZR.surFx("pd_cine", (d) => { const g = P.G; if (g && !ZR.hote) g.camera = { x: d.x, z: d.z, t: d.t, h: 12, d: 14 }; });

  function camera(g, p) {
    if (g.finale) {
      if (g.phase === "depart") return { x: 0, z: Math.max(-34, (g.bacZ || -17) + 7), h: 10.5, d: 13, avant: 2, vitesse: 2.5 };
      return { x: p.x * 0.85, z: p.z - 0.6, h: 11.2, d: 9.6, avant: 1.5 };
    }
    return { x: p.x, z: p.z, h: 9.6, d: 8.4, avant: 1.1 };
  }

  const restants = (g) => g.L.conteneurs.map((c, i) => ({ c, i })).filter(o => o.c.but && !g.vides.has(o.i));
  function objectif(g, j) {
    const p = g.j[j], autre = g.j[1 - j];
    if (p.aTerre) return ["Tu es à terre", "Ton ami doit te relever"];
    if (autre.aTerre) return ["Relève ton ami !", "Maintiens A à côté de lui"];
    if (g.finale) {
      if (g.phase === "corne") return ["Sonnez la corne", "Pour appeler le dernier bac"];
      if (g.phase === "tenir") return ["Tenez le quai !", "Le bac arrive : " + Math.round(g.bac * 100) + " %" + (g.grueCd <= 0 ? " · la grue est prête" : "")];
      if (g.phase === "treuil") return ["Actionnez les 2 treuils", (g.tr[j] >= 1 ? "Le tien est fait : couvre-le !" : g.tr[1 - j] >= 1 ? "Plus que le tien !" : "Un chacun, en même temps")];
      if (g.phase === "bord") return ["Montez à bord !", (g.abord || 0) ? "En attente de l'autre (1/2)" : "Par la passerelle, tous les deux"];
      return ["Les Salines !", ""];
    }
    const div = ZR.hote ? P.diversion(g) : g.divR;
    if (g.phase === "fouille") return [g.L.but.titre + " — " + g.n + "/" + g.besoin, div ? "Diversion en cours : fouille éclair !" : ""];
    if (g.phase === "levier") return ["Abaissez le levier", "Au bout du barrage"];
    return ["Retournez au véhicule", g.auVehicule === 1 ? "En attente de l'autre (1/2)" : "Tous les deux"];
  }
  function jauges(g) {
    const l = [];
    if (g.finale && g.phase !== "corne" && g.phase !== "depart") {
      l.push({ nom: "Le bac", v: g.bac, couleur: "#ffd050" });
      if (g.phase === "treuil") l.push({ nom: "Treuils", v: (g.tr[0] + g.tr[1]) / 2, couleur: "#ff9040" });
    }
    if (g.phase === "retour" && g.vt > 0) l.push({ nom: "Départ", v: g.vt / 1.2, couleur: "#9fdc6a" });
    if (g.bruit > 0.12 && !g.finale) l.push({ nom: "Bruit", v: g.bruit, couleur: g.bruit > 0.65 ? "#ff5a4a" : "#ffd35c" });
    return l;
  }
  function reperes(g, j, l) {
    const p = g.j[j];
    if (g.finale) {
      if (g.phase === "corne") l.push({ x: g.L.corne.x, z: g.L.corne.z - 0.8, y: 2.5, txt: "CORNE", toujours: true });
      if (g.phase === "treuil") g.L.treuils.forEach((t, i) => { if (g.tr[i] < 1) l.push({ x: t.x, z: t.z - 0.8, txt: "TREUIL", toujours: true, couleur: i === j ? "#ffd35c" : "#c8b890" }); });
      if (g.phase === "bord") l.push({ x: 0, z: -11.5, txt: "EMBARQUEZ", toujours: true, couleur: "#9fdc6a" });
      if ((g.phase === "tenir" || g.phase === "bord") && g.grueCd <= 0) {
        const c = g.L.grue.cible, n = g.z.filter(e => Math.hypot(e.x - c.x, e.z - c.z) < 4).length;
        if (n >= 4) l.push({ x: g.L.grue.x, z: g.L.grue.z - 1, y: 1.5, txt: "LÂCHE LA GRUE !", couleur: "#ff7040", toujours: true });
      }
    } else if (g.phase === "fouille") {
      const r = restants(g).sort((a, b) => ZR.dist(a.c, p) - ZR.dist(b.c, p));
      if (r[0]) l.push({ x: r[0].c.x, z: r[0].c.z, y: 2.4, txt: g.L.but.nom.toUpperCase() });
    } else if (g.phase === "levier") l.push({ x: g.L.levier.x, z: g.L.levier.z - 0.6, y: 2, txt: "LEVIER", toujours: true });
    else l.push({ x: g.veh.x, z: g.veh.z, y: 2.2, txt: "VÉHICULE", toujours: true, couleur: "#9fdc6a" });
    if (g.coffre) l.push({ x: g.coffre.x, z: g.coffre.z, txt: "CAISSE " + Math.ceil(g.coffre.t) + " s", couleur: "#ffe060" });
    if (g.chevre) l.push({ x: g.chevre.x, z: g.chevre.z, txt: "CHÈVRE", couleur: "#ff90b0" });
    if (g.radio) l.push({ x: g.radio.x, z: g.radio.z, txt: "RADIO", couleur: "#ff5a4a" });
    const bouee = g.z.find(e => e.bouee);
    if (bouee) l.push({ x: bouee.x, z: bouee.z, txt: "COIN", couleur: "#ffd020" });
  }

  // ------------------------------------------------------------ le but du pilote automatique et du compagnon
  function but(g, j, meneur) {
    const p = g.j[j], q = g.j[1 - j];
    const loin = Math.hypot(p.x - q.x, p.z - q.z);
    if (g.finale) {
      if (g.phase === "corne") return meneur ? { cible: "corne" } : { x: g.L.corne.x - 1.6, z: g.L.corne.z + 1, r: 1.2 };
      if (g.phase === "treuil") return g.tr[j] < 1 ? { cible: "treuil" + j } : { x: g.L.treuils[1 - j].x * 0.75, z: -5.2, r: 1.2 };
      if (g.phase === "bord") return { x: j ? 0.8 : -0.8, z: -11.6, r: 0.4 };
      const c = g.L.grue.cible, n = g.z.filter(e => Math.hypot(e.x - c.x, e.z - c.z) < 4).length;
      if (g.grueCd <= 0 && n >= 4 && j === 1) return { cible: "grue" };
      if (g.coffre && meneur) return { cible: "coffre" };
      // le compagnon reste près de l'autre, le meneur tient le milieu du quai
      return meneur ? { x: -2, z: -3.5, r: 2.5 } : loin > 4 ? null : { x: q.x + 1.6, z: q.z, r: 1.5 };
    }
    // les bonnes surprises à portée
    if (g.chevre && Math.hypot(g.chevre.x - p.x, g.chevre.z - p.z) < 6) return { cible: "chevre" };
    if (g.coffre && Math.hypot(g.coffre.x - p.x, g.coffre.z - p.z) < (meneur ? 16 : 7)) return { cible: "coffre" };
    if (g.radio && Math.hypot(g.radio.x - p.x, g.radio.z - p.z) < 8) {
      const d = Math.hypot(g.radio.x - p.x, g.radio.z - p.z);
      if (d < 1.2) { ZR.entrees[j].b = true; return { fixe: true }; }
      return { x: g.radio.x, z: g.radio.z, r: 1 };
    }
    if (g.phase === "retour") {
      const place = { x: g.veh.x - 0.8 + j * 1.6, z: g.veh.z - 1.8, r: 0.4 };
      if (meneur || Math.hypot(q.x - g.veh.x, q.z - g.veh.z) < 10) return place;
      return null;
    }
    if (g.phase === "levier") return meneur ? { cible: "levier" } : null;
    const reste = restants(g);
    if (meneur) {
      reste.sort((a, b) => ZR.dist(a.c, p) - ZR.dist(b.c, p));
      return reste[0] ? { cible: "c" + reste[0].i } : null;
    }
    // le compagnon : ne s'éloigne pas trop ; prend un autre objectif ou fouille ce qui est à côté de son ami
    if (loin > 11) return null;
    const autreCible = reste.filter(o => q.act !== "c" + o.i && ZR.dist(o.c, p) < 8).sort((a, b) => ZR.dist(a.c, p) - ZR.dist(b.c, p));
    if (autreCible.length && reste.length > 1) return { cible: "c" + autreCible[autreCible.length - 1].i };
    if (g.z.some(e => e.al === 2 && Math.hypot(e.x - q.x, e.z - q.z) < 5)) return null;
    const pres = g.L.conteneurs.map((c, i) => ({ c, i })).filter(o => !o.c.but && !g.vides.has(o.i) && ZR.dist(o.c, q) < 5.5 && g.terrain.voit(q.x, q.z, q.x, q.z));
    if (pres.length && q.act) { pres.sort((a, b) => ZR.dist(a.c, p) - ZR.dist(b.c, p)); return { cible: "c" + pres[0].i }; }
    return null;
  }

  function vision(g) {
    if (g.type !== "ferme") return g.j;
    // dans le maïs, à pas de loup, ils ne te trouvent pas
    return g.j.map(p => {
      const cache = !p.aTerre && p.discret && p.x > -17.6 && p.x < -7 && p.z > 4 && p.z < 10.7;
      if (cache && !p.cache) P.texte(p.x, p.z, "Caché", "gain", 2);
      p.cache = cache;
      return cache ? { x: p.x, z: p.z, aTerre: false, parti: true, discret: true } : p;
    });
  }
  const LIEU_CAUSE = { station: "à la station", garage: "au garage", superette: "à la supérette", village: "au village", hopital: "à l'hôpital", barrage: "au barrage", ferme: "à la ferme", marina: "au port", bac: "sur le quai, à deux pas du bac" };
  const QUI = { errant: "Débordés", galopeur: "Rattrapés", traineur: "Mordus aux chevilles", souffleur: "Asphyxiés", bloc: "Écrabouillés", boum: "Soufflés par leur propre explosion", feu: "Grillés" };
  const cause = (g) => (QUI[g.cause] || "Débordés") + " " + (LIEU_CAUSE[g.type] || "en chemin");

  const def = {
    construire, decorer, preparer, maj, cibles, agir, tenir, coupObjet, ecrire, lire, afficher, objectif, jauges, reperes, but, vision, camera, cause,
    chronoDanger: (g) => g.finale && g.phase === "bord",
  };
  const s = P.scene(def);
  s.EVENEMENTS = EVENEMENTS;               // pour les essais : ZR.scenes.etape.EVENEMENTS.bloc(ZR.scenes.etape.G)
  const sortir = s.sortir, entrer = s.entrer;
  s.entrer = (p) => { document.body.classList.add("apied"); entrer(p); };
  s.sortir = () => { document.body.classList.remove("apied"); sortir(); };
  return s;
})();
