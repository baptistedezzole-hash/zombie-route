// Zombie route — la scène « route » : 25 à 40 s d'arcade à deux entre deux étapes.
// L'un conduit (joystick, A = nitro, B = klaxon), l'autre est à l'arme sur le toit (B = tirer, C = leurre).
// L'hôte simule (this.s), l'invité affiche et prédit son volant. Le décor sort de p.graine : identique sur les deux.
//
// PILOTE AUTOMATIQUE (essais, revue de fun) :
//   ZR.scenes.route.autopilote(true)             le joueur de CE téléphone joue tout seul (false pour reprendre la main)
//   ZR.scenes.route.piloter(j, dt, entree)       remplit `entree` ({x,y,a,b,c,na,nb,nc}) comme le ferait un bon joueur j
//   ZR.scenes.route.forcer('pont')               hôte : déclenche tout de suite un événement (liste : ZR.scenes.route.EVENEMENTS)
//   ZR.scenes.route.s                            état courant lisible ({ ph, t, d, L, c, ev, ents, stats... })
"use strict";
(function () {
  const E = ZR.moteur, T = E.T, M = E.M;
  const { clamp, lerp, arr } = ZR;
  const PI = Math.PI;

  // ------------------------------------------------------------ chaque moyen de locomotion se joue autrement
  // v : vitesse à l'écran (m/s) ; duree : trajet visé (s) ; agi : vivacité latérale ; rep : réponse du volant
  // hw/hl : encombrement ; ecrase : dégâts subis par Cendreux percuté ; roc : dégâts d'une épave ou d'un rocher
  const MOYENS = {
    break:   { v: 21, duree: 30, agi: 10,  rep: 9,   hw: 1.0,  hl: 2.1, ecrase: 2.2, roc: 20, toit: [0, 2.12, 0.7] },
    van:     { v: 18, duree: 32, agi: 8,   rep: 7,   hw: 1.15, hl: 2.3, ecrase: 1.4, roc: 17, toit: [0, 2.55, -0.65] },
    glacier: { v: 17, duree: 32, agi: 7.5, rep: 6.5, hw: 1.2,  hl: 2.4, ecrase: 0,   roc: 18, toit: [0, 2.7, -0.35] },
    moto:    { v: 27, duree: 26, agi: 14,  rep: 14,  hw: 0.85, hl: 1.2, ecrase: 6,   roc: 24, toit: null },
    velo:    { v: 12, duree: 33, agi: 8.5, rep: 8,   hw: 0.95, hl: 0.9, ecrase: 3.5, roc: 10, toit: null },
    pied:    { v: 8,  duree: 33, agi: 8,   rep: 12,  hw: 0.8,  hl: 0.5, ecrase: 0,   roc: 0,  toit: null },
    barque:  { v: 11, duree: 33, agi: 8,   rep: 2.6, hw: 1.05, hl: 2.0, ecrase: 2.5, roc: 16, toit: null },
  };
  const MOTORISE = { break: 1, van: 1, glacier: 1, moto: 1 };
  const LARGE = 5.3;                       // demi-largeur jouable de la chaussée
  const ZTYPES = { ze: "errant", zg: "galopeur", zt: "traineur", zs: "souffleur", zb: "bloc" };
  const EVENEMENTS = ["horde", "barrage", "grimpeurs", "bloc", "butin", "raccourci", "pont", "survivant", "nuee", "spores", "phares"];

  // ------------------------------------------------------------ petits outils
  const estNuit = (h) => { h = ((h % 24) + 24) % 24; return h >= 20 || h < 6; };
  const heureTexte = (h) => { const m = Math.floor((((h % 24) + 24) % 24) * 60 / 10) * 10; return Math.floor(m / 60) + " h " + String(m % 60).padStart(2, "0"); };
  const son = (n) => ZR.fx("son", { n });
  const annonce = (t, s, c, d) => ZR.fx("annonce", { t, s, c, d });
  const texte = (x, d, txt, c, y) => ZR.fx("texte", { x: arr(x), z: arr(-d), y: y || 2.2, txt, c });
  const eclat = (x, d, o) => ZR.fx("eclat", Object.assign({ x: arr(x), z: arr(-d) }, o));
  const debout = (j) => ZR.run.joueurs[j].pv > 0;
  const amel = (id) => ZR.run.veh.ameliorations.includes(id);
  function dureeHeures(km, type) {
    if (ZR.partie.dureeRoute) return ZR.partie.dureeRoute(km, type);
    const v = (ZR.VEHICULES[type] || ZR.VEHICULES.break).vitesse;
    return km / 100 * 2.1 * clamp(1 / v, 0.65, 2.2);
  }

  // ============================================================ SIMULATION (hôte)
  let R = Math.random;   // hasard de la simulation

  function creerEtat(sc) {
    const p = sc.p, type = ZR.run.veh.type, m = MOYENS[type] || MOYENS.break;
    const km = p.km || 80;
    const L = m.v * m.duree * (0.9 + 0.2 * clamp((km - 50) / 100, 0, 1));
    return {
      ph: "roule", t: 0, pt: 0, d: 0, L, L0: L, v: m.v * 0.5, x: 0, vx: 0, type,
      c: (ZR.run.etape || 0) % 2,   // les rôles alternent à chaque trajet
      nit: 1, na: 0, st: 1, cad: 0.45, lp: -1, cache: 0, tir: 0, rech: 0, leu: 0, kl: 0, vise: 0,
      combo: 0, cot: 0, max: 0, tues: 0, ev: null, pn: 0, j: 0, br: 0, sp: 0, rv: 0, sw: [0, 0], panne: 0, extra: 0,
      ents: [], nid: 1,
    };
  }

  function ajouter(s, k, x, d, o) {
    if (s.ents.length >= 46) return null;
    const e = Object.assign({ i: s.nid++, k, x, d, vx: 0, vd: 0, hp: 1, f: 0 }, o || {});
    s.ents.push(e); return e;
  }
  function zombie(s, k, x, d, o) {
    const hp = { ze: 1, zg: 1, zt: 2, zs: 1, zb: 7 }[k];
    return ajouter(s, k, x, d, Object.assign({ hp, vd: k === "zg" ? 3.5 : k === "zt" ? 0.2 : 0.9 }, o || {}));
  }
  function typeZombie(danger) {
    const q = R();
    if (q < 0.07 + danger * 0.03) return "zg";
    if (q < 0.17 + danger * 0.03) return "zt";
    if (q < 0.22 + danger * 0.04) return "zs";
    return "ze";
  }

  // blessure des survivants ; j = null : les deux
  function blesser(sc, j, n, cause) {
    sc.cause = cause;
    for (const k of j === null ? [0, 1] : [j]) {
      const p = ZR.run.joueurs[k];
      if (p.pv <= 0) continue;
      p.pv = Math.max(0, p.pv - n);
      if (p.pv <= 0) { son("aterre"); annonce(k === 0 ? "J1 EST À TERRE" : "J2 EST À TERRE", "Maintiens A pour le relever", "danger"); }
    }
  }
  function abimer(sc, n, cause) {
    const v = ZR.run.veh, s = sc.s;
    if (n <= 0) return;
    if (amel("blindage")) n *= 0.65;
    if (s.type === "pied") { blesser(sc, null, n * 0.5, cause); return; }
    v.pv = Math.max(0, v.pv - n);
    sc.cause = cause;
  }

  function gain(sc, k) {
    const sac = ZR.run.sac, s = sc.s, v = ZR.run.veh;
    const bonus = amel("coffre") && R() < 0.5 ? 1 : 0;
    let txt;
    if (k === "pe") {
      if (v.essenceMax > 0 && v.essence < v.essenceMax - 20) { v.essence = Math.min(v.essenceMax, v.essence + 18 + bonus * 9); txt = "+ essence"; }
      else { sac.essence += 1; txt = "+1 bidon"; }
      son("bidon");
    } else if (k === "pp") { const n = 2 + bonus; sac.pieces += n; txt = "+" + n + " pièces"; son("ramasse"); }
    else if (k === "pm") { const n = 4 + bonus * 2; sac.munitions += n; txt = "+" + n + " munitions"; son("ramasse"); }
    else if (k === "pv") { const n = 1 + bonus; sac.vivres += n; txt = "+" + n + " vivres"; son("ramasse"); }
    else if (k === "pl") { sac.leurres += 1 + bonus; txt = "+" + (1 + bonus) + " leurre"; son("ramasse"); }
    else {
      for (const p of ZR.run.joueurs) if (p.pv > 0) p.pv = Math.min(p.pvMax, p.pv + 18);
      if (v.type !== "pied") v.pv = Math.min(v.pvMax, v.pv + 10);
      txt = "soins !"; son("releve");
    }
    sc.pile = ((sc.pile || 0) + 1) % 3;
    texte(s.x + (sc.pile - 1) * 1.7, 1.5, txt, "gain", 2.4 + sc.pile * 0.8);
  }

  // un Cendreux tombe ; comment = "ecrase" | "tir" | "boum"
  function tuer(sc, e, comment) {
    const s = sc.s;
    if (e.mort) return;
    e.mort = 1;
    ZR.run.stats.tues++; s.tues++;
    s.combo = s.cot > 0 ? s.combo + 1 : 1; s.cot = 2.6; s.max = Math.max(s.max, s.combo);
    ZR.fx("route_mort", { x: arr(e.x), d: arr(e.d), k: e.k, f: comment === "tir" ? 0 : 1 });
    if (comment === "ecrase") son("ecrase");
    if (s.combo > 0 && s.combo % 5 === 0) {
      const n = 1 + Math.floor(s.combo / 10);
      ZR.run.sac.pieces += n; son("combo");
      texte(s.x, 3, "x" + s.combo + " !  +" + n + " pièce" + (n > 1 ? "s" : ""), "gros", 3.4);
    }
    // le Souffleur éclate et emporte ses voisins
    if (e.k === "zs" && comment !== "ecrase") {
      ZR.fx("route_boum", { x: arr(e.x), d: arr(e.d), c: 0xb8f040, r: 3 }); son("spores");
      for (const o of s.ents) if (!o.mort && ZTYPES[o.k] && o.k !== "zb" && Math.hypot(o.x - e.x, o.d - e.d) < 3.5) tuer(sc, o, "boum");
    }
    if (e.k === "zs" && comment === "ecrase") { eclat(e.x, e.d, { n: 18, couleur: 0x9fd830 }); blesser(sc, null, 4, "Étouffés par les spores"); }
  }

  function exploser(sc, e) {
    const s = sc.s;
    if (e.mort) return;
    e.mort = 1;
    ZR.fx("route_boum", { x: arr(e.x), d: arr(e.d), c: 0xff9030, r: 6 }); son("explosion");
    ZR.fx("secousse", { f: 0.8 }); ZR.fx("ralenti", { duree: 0.35, facteur: 0.35 });
    let n = 0;
    for (const o of s.ents) {
      if (o.mort || o === e) continue;
      const dist = Math.hypot(o.x - e.x, (o.d - e.d) * 0.8);
      if (dist > 6.5) continue;
      if (ZTYPES[o.k]) { if (o.k === "zb") { o.hp -= 3; if (o.hp <= 0) blocTombe(sc, o); } else { tuer(sc, o, "boum"); n++; } }
      else if (o.k === "ep" || o.k === "ro") { o.mort = 1; ZR.fx("route_boum", { x: arr(o.x), d: arr(o.d), c: 0x887060, r: 3 }); n++; }
      else if (o.k === "ba") exploser(sc, o);
    }
    if (n > 1) texte(e.x, e.d, "BOUM !", "gros", 3);
  }

  function blocTombe(sc, e) {
    e.mort = 1; ZR.run.stats.tues++;
    ZR.fx("route_mort", { x: arr(e.x), d: arr(e.d), k: "zb", f: 1 });
    ZR.run.sac.pieces += 6; son("victoire");
    ZR.fx("ralenti", { duree: 0.7, facteur: 0.3 }); ZR.fx("secousse", { f: 1 });
    annonce("LE BLOC EST TOMBÉ !", "+6 pièces", "bien");
    if (sc.s.ev && sc.s.ev.n === "bloc") sc.s.ev.fini = 1;
  }

  // ------------------------------------------------------------ événements
  const DEFS = {
    horde: {
      duree: 5,
      debut(sc) {
        const s = sc.s, eau = s.type === "barque", trou = R() * 7 - 3.5;
        annonce(eau ? "LES NOYÉS !" : "LA HORDE !", "Leurre, klaxon… ou fonce", "danger"); son("horde");
        const n = s.type === "glacier" ? 22 : eau ? 11 : 15;
        for (let i = 0; i < n; i++) {
          let x = R() * 10.4 - 5.2;
          if (Math.abs(x - trou) < 1.4 && s.type !== "glacier") x += x < trou ? -1.7 : 1.7;
          zombie(s, i % 7 === 3 ? "zs" : i % 5 === 2 ? "zt" : "ze", clamp(x, -5.4, 5.4), s.v * 2.4 + 8 + R() * 14, { vd: 0.4 });
        }
      },
    },
    barrage: {
      duree: 5.5,
      debut(sc) {
        const s = sc.s, eau = s.type === "barque", voies = [-3.9, 0, 3.9];
        annonce(eau ? "DES RÉCIFS !" : "BARRAGE !", "Trouve la brèche — ou tire sur le baril rouge", "danger"); son("corne");
        const trou = Math.floor(R() * 3), d = s.v * 2.6 + 12;
        const bloquees = [0, 1, 2].filter(i => i !== trou);
        for (const i of bloquees) ajouter(s, eau ? "ro" : "ep", voies[i], d + R() * 1.5, { f: Math.floor(R() * 4), hp: 99 });
        const b = bloquees[Math.floor(R() * 2)];
        ajouter(s, "ba", voies[b] * 0.82, d - 3.2);
        ajouter(s, "fl", voies[trou], d - 7);
        for (let i = 0; i < 3; i++) ajouter(s, "pp", voies[trou], d + 3 + i * 3);
        if (eau) { const t2 = (trou + 1 + Math.floor(R() * 2)) % 3; for (let i = 0; i < 3; i++) if (i !== t2) ajouter(s, "ro", voies[i], d + 22, { f: Math.floor(R() * 4), hp: 99 }); ajouter(s, "fl", voies[t2], d + 15); }
        else for (let i = 0; i < 4; i++) zombie(s, "ze", voies[bloquees[i % 2]] + R() * 2 - 1, d + 3 + R() * 4, { vd: 0 });
      },
    },
    grimpeurs: {
      duree: 7,
      debut(sc) {
        const s = sc.s, n = 2 + ((sc.p.danger || 1) > 1 ? 1 : 0);
        annonce(s.type === "barque" ? "ILS MONTENT À BORD !" : s.type === "pied" ? "ILS VOUS SAUTENT DESSUS !" : "ILS GRIMPENT !", "Au flingue : dégage-les !", "danger"); son("galop");
        for (let i = 0; i < n; i++) zombie(s, "zg", (i % 2 ? 1 : -1) * (4 + R() * 2), -3 - i * 2.5, { saut: 0.7 + i * 0.9, hp: 2, place: i });
      },
    },
    bloc: {
      duree: 11,
      debut(sc) {
        const s = sc.s;
        annonce("LE BLOC !", s.type === "pied" ? "COURS — ou tirez-lui dessus" : "Nitro, et tirez-lui dessus !", "danger"); son("bloc");
        ZR.fx("musique", { n: "poursuite" }); ZR.fx("secousse", { f: 0.7 });
        zombie(s, "zb", s.x > 0 ? -3 : 3, -9, { chasse: 1, hp: 6 + (sc.p.danger || 1), vd: 0 });
        s.nit = 1;
      },
      fin(sc) {
        const s = sc.s;
        for (const e of s.ents) if (e.k === "zb" && e.chasse && !e.mort) { e.chasse = 0; e.vd = -4; annonce("SEMÉ !", "", "bien"); }
        ZR.fx("musique", { n: "route" });
      },
    },
    butin: {
      duree: 4,
      debut(sc) {
        const s = sc.s, phase = R() * 6;
        annonce("UN CONVOI ÉVENTRÉ", "Ramassez tout !", "bien"); son("butin");
        const lots = ["pe", "pp", "pm", "pp", "pv", "pp", "pm", R() < 0.5 ? "ps" : "pl", "pe", "pp"];
        lots.forEach((k, i) => ajouter(s, k, Math.sin(phase + i * 0.65) * 3.8, s.v * 1.6 + 8 + i * Math.max(3.4, s.v * 0.24)));
      },
    },
    raccourci: {
      duree: 5,
      debut(sc) { sc.s.ev.vote = [0, 0]; annonce("UN RACCOURCI ?", "Votez, vite !", ""); son("clic"); },
      pas(sc, dt) {
        const s = sc.s, v = s.ev.vote;
        if (ZR.solo && v[0] && !v[1]) v[1] = v[0];
        if (!debout(0)) v[0] = v[1]; if (!debout(1)) v[1] = v[0];
        if ((v[0] && v[1]) || s.ev.t > 4.6) s.ev.fini = 1;
      },
      fin(sc) {
        const s = sc.s, v = s.ev.vote;
        const choix = v[0] && v[1] ? (v[0] === v[1] ? v[0] : v[s.c]) : v[0] || v[1] || 2;
        if (choix === 1) {
          s.L = s.d + Math.max(s.v * 5, (s.L - s.d) * 0.7); s.extra -= 0.5;
          annonce("PAR LE RACCOURCI !", "Plus court. Beaucoup plus peuplé.", "danger"); son("horde");
          for (let i = 0; i < 16; i++) zombie(s, i % 6 === 4 ? "zs" : "ze", R() * 10 - 5, 34 + i * 2.6);
          for (let i = 0; i < 3; i++) ajouter(s, "ba", R() * 8 - 4, 40 + i * 13);
        } else {
          annonce("LA GRANDE ROUTE", "Plus long. Mais il reste des choses à prendre.", "bien");
          ["pe", "pp", "pm", "pv", "pp"].forEach((k, i) => ajouter(s, k, R() * 8 - 4, 34 + i * 8));
        }
      },
    },
    pont: {
      duree: 6,
      debut(sc) {
        const s = sc.s;
        annonce(s.type === "barque" ? "UNE CHUTE !" : s.type === "pied" ? "LE SOL S'OUVRE !" : "LE PONT S'EFFONDRE !", "Préparez-vous à SAUTER", "danger"); son("casse"); ZR.fx("secousse", { f: 0.6 });
        const e = ajouter(s, "po", 0, Math.max(26, s.v * 2.6), { hp: 99 });
        s.ev.trou = e ? e.i : 0; s.ev.saut = 0; s.ev.qui = [0, 0]; s.ev.fenetre = 0;
        for (const o of s.ents) if (o !== e && Math.abs(o.d - e.d) < 9 && !o.chasse) o.mort = 1;
      },
      pas(sc, dt) {
        const s = sc.s, ev = s.ev, e = s.ents.find(o => o.i === ev.trou);
        if (!e) { ev.fini = 1; return; }
        const v = Math.max(s.v, 5), tps = (e.d - 2) / v;   // secondes avant le bord
        if (!ev.fenetre && tps < 1.25) { ev.fenetre = 1; ZR.fx("ralenti", { duree: 1.5, facteur: 0.45 }); son("corne"); }
        if (ev.fenetre === 1 && e.d < -1) {
          ev.fenetre = 2;
          if (!ev.saut) {
            abimer(sc, 28, "Tombés avec le pont"); blesser(sc, null, 10, "Tombés avec le pont");
            ZR.fx("secousse", { f: 1.2 }); son("choc"); annonce("AÏE.", "Il fallait sauter.", "danger"); s.v *= 0.3;
          } else {
            const deux = ev.qui[0] && ev.qui[1];
            const n = deux ? 4 : 2; ZR.run.sac.pieces += n; son("victoire");
            annonce(deux ? "SAUT PARFAIT !" : "PASSÉ !", "+" + n + " pièces", "bien"); ZR.fx("secousse", { f: 0.7 });
          }
        }
        if (e.d < -9) ev.fini = 1;
      },
    },
    survivant: {
      duree: 5,
      debut(sc) {
        const s = sc.s, cote = R() < 0.5 ? -1 : 1;
        annonce("QUELQU'UN !", cote < 0 ? "Serre à gauche pour l'attraper" : "Serre à droite pour l'attraper", "bien");
        const e = ajouter(s, "su", cote * 4.9, s.v * 2.4 + 14, { hp: 99 });
        s.ev.qui = e ? e.i : 0;
        for (let i = 0; i < 3; i++) zombie(s, "ze", cote * (5.8 - i * 0.5), s.v * 2.4 + 20 + i * 3, { vd: 1.4 });
      },
    },
    nuee: {
      duree: 7,
      debut(sc) {
        const s = sc.s;
        annonce("LA NUÉE !", s.type === "pied" ? "Tirez dans le tas !" : "Klaxonne pour la disperser !", "danger"); son("alarme");
        s.ev.nuee = 1; s.ev.hp = 3;
      },
      pas(sc, dt) {
        const s = sc.s;
        if (s.ev.t > 1.3 && s.ev.nuee) blesser(sc, null, 1.7 * dt, "Déchiquetés par la nuée");
      },
    },
    spores: {
      duree: 6.5,
      debut(sc) {
        const s = sc.s;
        annonce("BROUILLARD DE SPORES", "Sortez-en vite", "danger"); son("spores");
        s.sp = 1;
        for (let i = 0; i < 3; i++) zombie(s, "zs", R() * 8 - 4, 30 + i * 14);
      },
      pas(sc, dt) {
        const s = sc.s;
        if (s.na || (s.type === "pied" && s.st < 0.99 && sc.court)) s.ev.t += dt * 1.6;
        if (s.ev.t > 1) blesser(sc, null, 1.5 * dt, "Étouffés par les spores");
      },
      fin(sc) { sc.s.sp = 0; },
    },
    phares: {
      duree: 7,
      debut(sc) { sc.s.br = 1; sc.s.ev.coups = 0; annonce("PLUS DE LUMIÈRE !", "Au flingue : tape sur la lampe (A) !", "danger"); son("panne"); for (let i = 0; i < 4; i++) zombie(sc.s, "ze", R() * 9 - 4.5, 40 + i * 6); },
      fin(sc) { if (sc.s.br) { sc.s.br = 0; annonce("ÇA REMARCHE", "", "bien"); son("clic"); } },
    },
  };

  function commencer(sc, nom) {
    const s = sc.s;
    if (s.ev && DEFS[s.ev.n].fin) DEFS[s.ev.n].fin(sc);
    s.ev = { n: nom, t: 0 };
    sc.vus.push(nom);
    DEFS[nom].debut(sc);
  }
  function terminer(sc) {
    const s = sc.s, n = s.ev.n;
    if (DEFS[n].fin) DEFS[n].fin(sc);
    s.ev = null;
  }

  // l'ordre des événements sort de la graine
  function programme(p, type, nuit) {
    const r = ZR.rng((p.graine | 0) * 31 + 17);
    const ouverture = r.choix(["horde", "butin", "grimpeurs", "barrage"]);
    let reste = ["horde", "barrage", "grimpeurs", "bloc", "butin", "raccourci", "pont", "survivant", "nuee", "spores"];
    if (type === "barque") reste = reste.filter(n => n !== "bloc");
    reste = r.melange(reste.filter(n => n !== ouverture));
    // un gros morceau dans chaque trajet, au deuxième ou troisième temps
    const gros = r.choix(type === "barque" ? ["pont", "grimpeurs", "barrage"].filter(n => n !== ouverture) : ["bloc", "pont"]);
    reste = reste.filter(n => n !== gros);
    reste.splice(r.entier(0, 1), 0, gros);
    if (nuit && MOTORISE[type] && !(ZR.run.veh.ameliorations || []).includes("phares")) reste.splice(1, 0, "phares");
    return [ouverture].concat(reste);
  }

  // ------------------------------------------------------------ la route avance
  function simuler(sc, dt) {
    const s = sc.s, run = ZR.run, v = run.veh;
    s.t += dt; s.pt += dt;
    for (let j = 0; j < 2; j++) sc.appuis[j] = { a: ZR.appui(j, "a"), b: ZR.appui(j, "b"), c: ZR.appui(j, "c") };

    if (s.ph === "boom") return boom(sc, dt);
    if (s.ph === "arrive") {
      s.v = ZR.suivre(s.v, 3, 2, dt); s.d += s.v * dt; avancerEnts(sc, dt, true);
      if (s.pt > 2 && !sc.parti) { sc.parti = true; ZR.partie.finRoute({ heure: sc.heureActuelle(), panne: !!s.panne }); }
      return;
    }
    if (!debout(0) && !debout(1)) {
      if (!sc.parti) { sc.parti = true; ZR.partie.defaite(sc.cause || "Restés sur la route"); }
      return;
    }
    let m = MOYENS[s.type];

    // qui conduit ? si le conducteur est à terre, l'autre prend le volant
    if (!debout(s.c) && debout(1 - s.c)) s.c = 1 - s.c;
    const c = s.c, g = 1 - c, seul = !debout(g);
    const ec = ZR.entrees[c], eg = ZR.entrees[g];

    relever(sc, dt);
    echange(sc, dt);

    // --- panne sèche
    if (v.essenceMax > 0 && v.essence <= 0 && s.ph === "roule") {
      s.ph = "panne"; s.pn = 0; s.na = 0; son("panne");
      annonce("PANNE SÈCHE !", run.sac.essence > 0 ? "Maintiens A : vide un bidon" : "Maintiens A : siphonne l'épave", "danger", 3);
      if (!run.sac.essence) ajouter(s, "ep", s.x > 0 ? s.x - 3.4 : s.x + 3.4, 4, { hp: 99, f: 1, decor: 1 });
      s.zt = 0.8;
    }
    if (s.ph === "panne") {
      s.v = ZR.suivre(s.v, 0, 1.6, dt);
      const aident = (debout(0) && ZR.entrees[0].a ? 1 : 0) + (debout(1) && ZR.entrees[1].a ? 1 : 0);
      const bidon = run.sac.essence > 0;
      if (aident && s.v < 2) s.pn += dt / (bidon ? 1.5 : 4.2) * (aident > 1 ? 1.8 : 1);
      s.zt -= dt;
      if (s.zt <= 0) { s.zt = 1.35; const cote = R() < 0.5 ? -1 : 1; zombie(s, "ze", cote * (6 + R()), R() * 16 - 3, { vd: 0, vient: 1 }); }
      if (s.pn >= 1) {
        if (bidon) { run.sac.essence--; v.essence = Math.min(v.essenceMax, 40); } else { v.essence = Math.min(v.essenceMax, 32); s.extra += 0.5; }
        s.ph = "roule"; s.pn = 0; son("bidon"); annonce("ÇA REPART !", "", "bien");
      }
    }

    // --- volant
    const roule = s.ph === "roule";
    let ix = roule ? clamp(ec.x, -1, 1) : 0;
    const vxCible = ix * m.agi * (s.cache ? 0.35 : 1);
    s.vx = ZR.suivre(s.vx, vxCible, m.rep, dt);
    let courant = s.type === "barque" ? Math.sin(s.d * 0.045) * 1.3 : 0;
    s.x += (s.vx + (roule ? courant : 0)) * dt;
    if (c === 1 && !ZR.solo && ec.pos && Math.abs(ec.pos.x - s.x) < 2.5 && roule) s.x = lerp(s.x, ec.pos.x, 0.5);
    const bord = LARGE - m.hw * 0.4;
    if (Math.abs(s.x) > bord) { s.x = clamp(s.x, -bord, bord); s.vx *= 0.3; }

    // coups de volant brutaux : ça secoue les grimpeurs
    const sens = ix > 0.7 ? 1 : ix < -0.7 ? -1 : 0;
    if (sens && sc.dernierSens && sens !== sc.dernierSens && s.t - sc.dernierCoup < 0.8) {
      for (const e of s.ents) if (e.accroche && !e.mort && R() < 0.55) { e.hp--; texte(e.x, e.d, "secoué !", "degat"); if (e.hp <= 0) { tuer(sc, e, "boum"); son("mort_z"); } }
    }
    if (sens) { sc.dernierSens = sens; sc.dernierCoup = s.t; }

    // --- allure
    let allure = 1;
    s.cache = 0; sc.court = false;
    if (s.type === "velo") {
      // pédaler à deux, chacun son tour
      for (let j = 0; j < 2; j++) if (sc.appuis[j].a && debout(j) && roule) {
        const alterne = s.lp !== j || seul || !debout(1 - j);
        s.cad = Math.min(1, s.cad + (alterne ? 0.13 : 0.03));
        if (alterne && s.lp !== -1 && s.lp !== j) { sc.serie = (sc.serie || 0) + 1; if (sc.serie % 30 === 0) { texte(s.x, 0, "En rythme !", "gain", 2.6); son("combo"); s.cad = 1; } }
        else sc.serie = 0;
        s.lp = j; son("pas");
      }
      s.cad = Math.max(0, s.cad - dt * 0.3);
      allure = 0.62 + s.cad * 0.7;
    } else if (s.type === "pied") {
      s.cache = roule && !seul && ((ec.b && debout(c))) ? 1 : (roule && seul && ec.y > 0.7 ? 1 : 0);
      sc.court = roule && ec.a && s.st > 0.03 && !s.cache && !(sc.essouffle);
      if (sc.court) { s.st = Math.max(0, s.st - dt * 0.3); allure = 1.55; if (s.st <= 0.03) sc.essouffle = true; }
      else s.st = Math.min(1, s.st + dt * (s.cache ? 0.45 : 0.2));
      if (s.st > 0.35) sc.essouffle = false;
      if (s.cache) allure = 0.18;
    } else {
      const bonus = amel("nitro");
      if (sc.appuis[c].a && roule && s.nit >= 0.99 && !(s.ev && s.ev.n === "pont" && s.ev.fenetre === 1)) {
        s.na = bonus ? 2.6 : 1.7; s.nit = 0; son(s.type === "barque" ? "ramasse" : "feu"); ZR.fx("secousse", { f: 0.5 });
      }
      if (s.na > 0) { s.na = Math.max(0, s.na - dt); allure = 1.7; }
      else s.nit = Math.min(1, s.nit + dt / (bonus ? 3.5 : 7));
    }
    if (s.ev && s.ev.n === "raccourci") allure *= 0.55;
    if (roule) s.v = ZR.suivre(s.v, m.v * allure, s.na ? 5 : 2.2, dt);
    s.d += s.v * dt;

    // --- essence
    if (v.essenceMax > 0 && roule) v.essence = Math.max(0, v.essence - dt * (ZR.VEHICULES[s.type].conso || 1) * (s.na ? 1.5 : 0.75));

    // --- klaxon / sonnette / coup de rame / saut
    s.kl = Math.max(0, s.kl - dt);
    if (sc.appuis[c].b && roule && s.type !== "pied" && !seul && s.kl <= 0) klaxon(sc);
    if (s.ev && s.ev.n === "pont" && s.ev.fenetre === 1) for (let j = 0; j < 2; j++) if (sc.appuis[j].a && debout(j) && !s.ev.qui[j]) {
      s.ev.qui[j] = 1;
      if (!s.ev.saut) { s.ev.saut = 1; s.j = 1.35; son("galop"); ZR.fx("ralenti", { duree: 1.1, facteur: 0.4 }); }
    }
    if (s.j > 0) s.j = Math.max(0, s.j - dt);
    if (s.ev && s.ev.n === "phares" && sc.appuis[g].a && debout(g)) {
      s.ev.coups++; son("coup"); ZR.fx("secousse", { f: 0.25 });
      if (s.ev.coups >= 3 || seul) s.ev.fini = 1;
    }

    // --- le tireur
    tireur(sc, dt, seul ? c : g, seul);
    tourelle(sc, dt);

    // --- événements et petit peuple
    if (s.ev) {
      s.ev.t += dt;
      const def = DEFS[s.ev.n];
      if (def.pas) def.pas(sc, dt);
      if (s.ev && (s.ev.fini || s.ev.t > def.duree + (s.ev.n === "pont" ? 4 : 0))) { terminer(sc); sc.prochain = Math.max(s.t + 1.6, sc.debutEv + sc.ecart); }
    }
    const resteS = (s.L - s.d) / m.v;
    if (!s.ev && roule && s.t >= sc.prochain && resteS > 4.2) {
      const nom = sc.file.shift() || "horde";
      sc.debutEv = s.t; sc.ecart = 6.2 + R() * 1.8;
      commencer(sc, nom);
    }
    if (roule) peupler(sc, dt);
    avancerEnts(sc, dt, false);

    s.cot = Math.max(0, s.cot - dt); if (!s.cot) s.combo = 0;

    // --- le véhicule rend l'âme
    if (s.type !== "pied" && v.pv <= 0) {
      s.ph = "boom"; s.pt = 0; s.panne = 1; s.na = 0; s.sp = 0; s.br = 0;
      if (s.ev) terminer(sc);
      ZR.fx("route_boum", { x: arr(s.x), d: 0, c: 0xff8020, r: 9 }); son("explosion");
      ZR.fx("ralenti", { duree: 1.6, facteur: 0.22 }); ZR.fx("secousse", { f: 1.2 }); ZR.fx("vibrer", { m: [200, 80, 300] });
      annonce(s.type === "barque" ? "ELLE COULE !" : s.type === "velo" ? "LES VÉLOS SONT MORTS" : "BOUM !!!", "", "danger", 2);
      return;
    }
    // --- arrivée
    if (s.d >= s.L && roule) {
      s.ph = "arrive"; s.pt = 0; s.na = 0; s.sp = 0; s.br = 0; s.cache = 0;
      if (s.ev) terminer(sc);
      for (const e of s.ents) if (ZTYPES[e.k]) e.mort = 1;
      annonce(sc.p.versNom || "Arrivés", s.max >= 3 ? "Meilleur enchaînement : x" + s.max : s.tues ? s.tues + " Cendreux en moins" : "Entiers. Pour l'instant.", "bien", 2.4);
      son("jingle");
    }
  }

  function boom(sc, dt) {
    const s = sc.s;
    s.v = ZR.suivre(s.v, 0, 2.5, dt); s.d += s.v * dt; avancerEnts(sc, dt, true);
    if (s.pt > 1.7) {
      if (ZR.vehicules) ZR.vehicules.changer("pied");
      s.type = "pied"; s.ph = "roule"; s.pt = 0; s.v = 3; s.st = 1; s.x = clamp(s.x, -3, 3); s.j = 0;
      // à pied : il reste une dizaine de secondes de course
      s.L = s.d + Math.min(Math.max(50, s.L - s.d), MOYENS.pied.v * 11); s.extra += 1;
      s.ents = s.ents.filter(e => !e.accroche && !e.chasse && e.k !== "po");
      for (const e of s.ents) if (e.d < 12) e.mort = 1;
      blesser(sc, null, 8, "Dans l'explosion");
      sc.file = ["horde", "grimpeurs", "butin"]; sc.prochain = s.t + 2.2;
      annonce("À PIED !", "Maintenez A pour courir", "danger", 2.5);
      ZR.fx("musique", { n: "poursuite" });
    }
  }

  function relever(sc, dt) {
    const s = sc.s;
    let actif = false;
    for (let j = 0; j < 2; j++) {
      const k = 1 - j, p = ZR.run.joueurs[k];
      if (!debout(j) || p.pv > 0) continue;
      if (ZR.entrees[j].a) {
        actif = true;
        s.rv += dt / (ZR.run.joueurs[j].atouts.includes("secouriste") ? 1.1 : 2.2);
        if (s.rv >= 1) { p.pv = Math.round(p.pvMax * 0.35); ZR.run.stats.releves++; s.rv = 0; son("releve"); annonce("DEBOUT !", "", "bien"); }
      }
    }
    if (!actif) s.rv = Math.max(0, s.rv - dt);
  }

  // échange des places : l'un demande, l'autre accepte
  function echange(sc, dt) {
    const s = sc.s;
    s.sw[0] = Math.max(0, s.sw[0] - dt); s.sw[1] = Math.max(0, s.sw[1] - dt);
    if (!debout(0) || !debout(1) || s.ph !== "roule" || s.type === "velo") return;
    const c = s.c, g = 1 - c;
    const occupeA = s.ev && (s.ev.n === "pont" || s.ev.n === "phares");
    if (sc.appuis[c].c) s.sw[c] = 4;
    if (sc.appuis[g].a && !occupeA) s.sw[g] = 4;
    if (ZR.solo && s.sw[0] > 0) s.sw[1] = 4;
    if (s.sw[0] > 0 && s.sw[1] > 0) { s.c = g; s.sw = [0, 0]; son("porte"); annonce("ON ÉCHANGE !", "", ""); }
  }

  function klaxon(sc) {
    const s = sc.s;
    s.kl = 1.8;
    const eau = s.type === "barque", velo = s.type === "velo";
    son(eau ? "coup" : velo ? "clic" : s.type === "glacier" ? "jingle" : "klaxon");
    ZR.fx("onde", { x: arr(s.x), z: -3, r: velo ? 6 : 10, couleur: s.type === "glacier" ? 0xff9ac0 : 0xffd080 });
    if (s.ev && s.ev.nuee) { s.ev.nuee = 0; s.ev.fini = 1; texte(s.x, 2, "Dispersée !", "gain", 3); ZR.run.sac.pieces += 2; }
    if (eau) {   // coup de rame : balaie tout ce qui est autour
      for (const e of s.ents) if (ZTYPES[e.k] && !e.mort && Math.abs(e.x - s.x) < 3.6 && e.d > -3 && e.d < 5) { e.hp -= 2; if (e.hp <= 0) tuer(sc, e, "boum"); }
      return;
    }
    if (s.type === "glacier") {   // la musique les fait TOUS venir au milieu : strike
      for (const e of s.ents) if (ZTYPES[e.k] && !e.chasse && !e.accroche && e.d > 4 && e.d < 45) e.attire = 1.8;
      for (let i = 0; i < 4; i++) zombie(s, "ze", (R() < 0.5 ? -6 : 6), 24 + i * 5);
      return;
    }
    for (const e of s.ents) if (ZTYPES[e.k] && e.k !== "zb" && e.k !== "zt" && !e.accroche && e.d > 2 && e.d < (velo ? 15 : 26) && Math.abs(e.x - s.x) < 3.2) e.fuit = e.x >= s.x ? 1 : -1;
  }

  // meilleure cible : grimpeur, Bloc, baril utile, puis le plus gênant ; le joystick oriente le choix
  function cible(sc, ax, ay) {
    const s = sc.s;
    let best = null, bs = -1e9;
    for (const e of s.ents) {
      if (e.mort || !(ZTYPES[e.k] || e.k === "ba")) continue;
      if (e.d > 40 || e.d < -11 || Math.abs(e.x) > 8) continue;
      if (e.saut > 0) continue;
      let note = 40 - Math.abs(e.d);
      if (e.accroche) note += 200;
      else if (e.k === "zb") note += 70;
      else if (e.k === "ba") {
        if (e.d < 7) continue;
        let n = 0; for (const o of s.ents) if (o !== e && !o.mort && Math.hypot(o.x - e.x, o.d - e.d) < 6) n++;
        note += n ? 45 + n * 5 : -5;
      } else {
        if (e.d < -1.5) continue;
        note += Math.max(0, 3 - Math.abs(e.x - s.x)) * 12 + (e.k === "zs" ? 16 : 0) + (e.k === "zg" ? 10 : 0);
      }
      note += (e.x - s.x) * ax * 14 - e.d * ay * 2.5;
      if (e.i === s.vise) note += 6;
      if (note > bs) { bs = note; best = e; }
    }
    return best;
  }

  function toucher(sc, e, force) {
    const s = sc.s;
    if (e.k === "ba") { exploser(sc, e); return; }
    e.hp -= force; e.flash = 0.18;
    if (e.k === "zb") {
      if (e.chasse) e.d = Math.max(-10, e.d - 0.75);
      eclat(e.x, e.d, { y: 2, n: 8, couleur: 0x9a1818 });
      if (e.hp <= 0) blocTombe(sc, e);
    } else if (e.hp <= 0) { tuer(sc, e, "tir"); son("mort_z"); }
    else { son("touche"); eclat(e.x, e.d, { y: 1.3, n: 6 }); if (e.accroche) texte(e.x, e.d, "encore !", "degat", 3); }
  }

  function tireur(sc, dt, g, seul) {
    const s = sc.s, sac = ZR.run.sac, e = ZR.entrees[g];
    s.tir = Math.max(0, s.tir - dt); s.rech -= dt; s.leu -= dt;
    const t = cible(sc, seul ? 0 : e.x, seul ? 0 : e.y);
    s.vise = t ? t.i : 0;
    if (!debout(g) || s.ph === "boom") return;
    const veut = sc.appuis[g].b || (e.b && !(seul && s.type === "pied"));
    if (veut && s.rech <= 0 && !(s.type === "pied" && s.cache)) {
      if (sac.munitions > 0 && t) {
        sac.munitions--; s.rech = 0.38; s.tir = 0.14;
        son("tir"); ZR.fx("route_tir", { x: arr(t.x), d: arr(t.d), y: t.accroche ? 2.4 : 1.1 }); ZR.fx("secousse", { f: 0.18 });
        toucher(sc, t, t.accroche ? 2 : 1);
        // chevrotine : les voisins prennent aussi
        if (!t.accroche && t.k !== "zb" && t.k !== "ba") for (const o of s.ents) if (o !== t && !o.mort && ZTYPES[o.k] && o.k !== "zb" && !o.accroche && Math.hypot(o.x - t.x, o.d - t.d) < 1.8) toucher(sc, o, 1);
        if (s.ev && s.ev.nuee && --s.ev.hp <= 0) { s.ev.nuee = 0; s.ev.fini = 1; }
        if (sac.munitions === 0) texte(s.x, 0, "Plus de balles !", "alerte", 3.4);
      } else {
        // sans balles : à la crosse, sur ce qui est à portée
        let touche = null, dm = 99;
        for (const o of s.ents) if (!o.mort && ZTYPES[o.k] && !(o.saut > 0)) { const dd = o.accroche ? 0 : Math.hypot(o.x - s.x, o.d); if (dd < 4.5 && dd < dm) { dm = dd; touche = o; } }
        s.rech = 0.55; s.tir = 0.1; son("coup");
        if (touche) toucher(sc, touche, 1);
        if (s.ev && s.ev.nuee && (s.ev.hp -= 0.5) <= 0) { s.ev.nuee = 0; s.ev.fini = 1; }
      }
    }
    if (sc.appuis[g].c && s.leu <= 0) leurre(sc);
  }

  function leurre(sc) {
    const s = sc.s, sac = ZR.run.sac;
    if (sac.leurres <= 0) return;
    sac.leurres--; s.leu = 2.5;
    let gauche = 0; for (const e of s.ents) if (ZTYPES[e.k] && e.d > 0) gauche += e.x < s.x ? 1 : -1;
    const cote = gauche > 0 ? -1 : 1;
    ajouter(s, "lu", cote * 8.2, 24, { hp: 99, vie: 4.5 });
    son("alarme"); annonce("LEURRE !", "Ils courent après le bruit", "bien", 1.4);
    ZR.fx("onde", { x: cote * 8, z: -22, r: 12, couleur: 0xff5040 });
    if (s.ev && s.ev.nuee) { s.ev.nuee = 0; s.ev.fini = 1; }
    for (const e of s.ents) if (e.k === "zb" && e.chasse) { e.chasse = 0; e.vd = -3; e.fuit = cote; texte(e.x, e.d, "?!", "gros", 4); if (s.ev && s.ev.n === "bloc") s.ev.fini = 1; }
    for (const e of s.ents) if (e.accroche && R() < 0.5) { e.accroche = 0; e.d = -3; e.fuit = cote; }
  }

  function tourelle(sc, dt) {
    const s = sc.s;
    if (!amel("tourelle") || s.type === "pied" || s.type === "velo") return;
    sc.tour = (sc.tour || 0) - dt;
    if (sc.tour > 0) return;
    let best = null, dm = 22;
    for (const e of s.ents) if (!e.mort && ZTYPES[e.k] && !(e.saut > 0) && e.d > -5 && Math.hypot(e.x - s.x, e.d) < dm) { dm = Math.hypot(e.x - s.x, e.d); best = e; }
    if (!best) return;
    sc.tour = 0.95; son("tir");
    ZR.fx("route_tir", { x: arr(best.x), d: arr(best.d), y: 1.1, t: 1 });
    toucher(sc, best, 1);
  }

  function peupler(sc, dt) {
    const s = sc.s, danger = sc.p.danger || 1;
    const bruit = ZR.vehicules.fiche(s.type).bruit;
    const loin = Math.max(48, s.v * 3.2);
    sc.pz -= dt; sc.pb -= dt; sc.pr -= dt;
    if (sc.pz <= 0 && s.d < s.L - 20) {
      const densite = (0.55 + danger * 0.22) * (0.55 + bruit) * (estNuit(sc.heureActuelle()) ? 1.3 : 1) * (s.type === "glacier" ? 1.7 : 1);
      sc.pz = (0.65 + R() * 0.7) / densite;
      if (!(s.ev && (s.ev.n === "pont" || s.ev.n === "barrage" || s.ev.n === "horde"))) {
        const bordure = R() < 0.35;
        zombie(s, typeZombie(danger), bordure ? (R() < 0.5 ? -6.6 : 6.6) : R() * 10 - 5, loin + R() * 8);
      }
    }
    if (sc.pb <= 0 && s.d < s.L - 30) {
      sc.pb = 2.2 + R() * 1.4;
      const q = R();
      const k = q < 0.24 ? "pp" : q < 0.47 ? "pm" : q < 0.7 ? (ZR.run.veh.essenceMax ? "pe" : "pv") : q < 0.82 ? "pv" : q < 0.91 ? "pl" : "ps";
      if (!(s.ev && s.ev.n === "pont")) ajouter(s, k, R() * 9 - 4.5, loin);
    }
    // une épave ou un rocher isolé : il faut toujours un coup de volant
    if (sc.pr <= 0 && s.d < s.L - 40) {
      sc.pr = (s.type === "barque" ? 1.9 : 4.2) + R() * 2.2;
      if (!s.ev || s.ev.n === "grimpeurs" || s.ev.n === "bloc") {
        if (R() < 0.3) ajouter(s, "ba", R() * 8 - 4, loin);
        else if (s.type !== "pied") ajouter(s, s.type === "barque" ? "ro" : "ep", clamp(s.x + (R() - 0.5) * 5, -4.4, 4.4), loin + 4, { f: Math.floor(R() * 4), hp: 99, petit: 1 });
      }
    }
  }

  function avancerEnts(sc, dt, fige) {
    const s = sc.s, m = MOYENS[s.type];
    const leurre = s.ents.find(e => e.k === "lu" && !e.mort);
    for (const e of s.ents) {
      if (e.mort) continue;
      if (e.flash > 0) e.flash -= dt;
      const z = !!ZTYPES[e.k];
      if (e.accroche) {
        // accroché : mord le tireur et griffe la tôle
        const g = debout(1 - s.c) ? 1 - s.c : s.c;
        e.x = s.x + (e.place % 2 ? 0.75 : -0.75) * Math.min(1, m.hw); e.d = -m.hl * 0.55 - (e.place > 1 ? 0.7 : 0);
        e.age = (e.age || 0) + dt;
        if (!fige) { blesser(sc, g, 2.6 * dt, "Dévorés sur le toit"); abimer(sc, s.type === "pied" ? 0 : 0.9 * dt, "Dépiautés par les grimpeurs"); }
        if (e.age > 10) { e.accroche = 0; e.d = -4; e.fuit = e.place % 2 ? 1 : -1; }
        continue;
      }
      if (e.saut !== undefined && e.saut > -1) {   // un grimpeur qui arrive par derrière puis bondit
        e.saut -= dt;
        e.x = ZR.suivre(e.x, s.x + (e.place % 2 ? 0.8 : -0.8), 2.2, dt);
        e.d = ZR.suivre(e.d, -m.hl - 0.4, 2.6, dt);
        if (e.saut <= 0) { e.saut = undefined; e.accroche = 1; son("galop"); ZR.fx("secousse", { f: 0.45 }); }
        continue;
      }
      if (e.chasse) {   // le Bloc court derrière
        const fuite = s.na ? 3.6 : s.type === "pied" && sc.court ? 1.8 : s.cache ? 0 : -1.15;
        e.d = clamp(e.d + (-fuite) * dt, -10.5, 1);
        e.x = ZR.suivre(e.x, s.x, 1.1, dt);
        if (e.d > -m.hl - 1.3 && !fige && !s.cache) {
          abimer(sc, 20, "Rattrapés par le Bloc"); blesser(sc, null, 8, "Rattrapés par le Bloc");
          ZR.fx("secousse", { f: 1.2 }); son("choc"); son("bloc"); ZR.fx("ralenti", { duree: 0.4, facteur: 0.3 });
          eclat(s.x, -m.hl, { n: 30, couleur: 0xffb060 });
          e.d = -9.5; s.v *= 0.75;
        }
        if (s.cache && e.d > -2) { e.chasse = 0; e.vd = -5; texte(e.x, e.d, "Il vous a perdus", "gain", 4); if (s.ev && s.ev.n === "bloc") s.ev.fini = 1; }
        continue;
      }
      e.d -= (s.v + (z && !fige ? e.vd : 0)) * dt;
      if (z) {
        if (leurre && e.k !== "zb" && Math.abs(e.d - leurre.d) < 40) { e.x += Math.sign(leurre.x - e.x) * Math.min(Math.abs(leurre.x - e.x), 7 * dt); }
        else if (e.fuit) { e.x = clamp(e.x + e.fuit * 8 * dt, -8, 8); }
        else if (e.attire > 0) { e.attire -= dt; e.x = ZR.suivre(e.x, s.x, 2.2, dt); }
        else if (e.vient) {   // pendant la panne, ils viennent à pied jusqu'à vous
          e.x += Math.sign(s.x - e.x) * 1.7 * dt; e.d += Math.sign(0 - e.d) * 1.7 * dt;
          if (Math.abs(e.x - s.x) < m.hw + 0.5 && Math.abs(e.d) < m.hl + 0.5) {
            e.morsure = (e.morsure || 0) - dt;
            if (e.morsure <= 0) { e.morsure = 1.2; blesser(sc, R() < 0.5 ? 0 : 1, 5, "Dévorés en panne sèche"); son("degat"); }
          }
        } else if (!s.cache && e.d < 24 && e.d > 3 && Math.abs(e.x - s.x) < 5) e.x += Math.sign(s.x - e.x) * (e.k === "zg" ? 2.4 : 0.55) * dt;
      }
      if (e.k === "lu") { e.vie -= dt; if (e.d < 5) e.d = 5; if (e.vie <= 0) e.mort = 1; continue; }
      if (!fige && !e.touche) collision(sc, e, m);
      if (e.d < -14 || e.d > 140) e.mort = 1;
    }
    s.ents = s.ents.filter(e => !e.mort);
  }

  function collision(sc, e, m) {
    const s = sc.s;
    const dx = Math.abs(e.x - s.x);
    if (e.k === "fl" || e.k === "po") return;
    const gros = e.k === "ep" ? (e.petit ? 1.25 : 1.75) : e.k === "ro" ? (e.petit ? 0.8 : 1.4) : e.k === "ba" ? 0.5 : e.k === "su" ? 1.6 : e.k[0] === "p" ? 0.9 : e.k === "zb" ? 0.9 : 0.4;
    const prof = e.k === "ep" ? (e.petit ? 1.8 : 1.0) : 0.6;
    if (e.d > m.hl + prof * 0.5 || e.d < -m.hl) return;
    if (dx > m.hw + gros) return;
    if (e.decor || s.j > 0) return;
    e.touche = 1;
    if (e.k[0] === "p") { e.mort = 1; gain(sc, e.k); return; }
    if (e.k === "su") {
      e.mort = 1; son("releve"); ZR.fx("ralenti", { duree: 0.4, facteur: 0.45 });
      const q = Math.floor(R() * 3), sac = ZR.run.sac;
      if (q === 0) { sac.vivres += 3; annonce("MONTE !", "Elle partage ses conserves : +3 vivres", "bien"); }
      else if (q === 1) { sac.munitions += 8; sac.leurres += 1; annonce("MONTE !", "Il avait un sac de cartouches : +8", "bien"); }
      else { sac.pieces += 5; for (const p of ZR.run.joueurs) if (p.pv > 0) p.pv = Math.min(p.pvMax, p.pv + 30); annonce("MONTE !", "Une infirmière : soins et +5 pièces", "bien"); }
      return;
    }
    if (s.cache) return;
    if (e.k === "ba") {
      exploser(sc, e); abimer(sc, 14, "Sautés sur un baril"); if (s.type === "pied") blesser(sc, null, 6, "Sautés sur un baril");
      return;
    }
    if (e.k === "ep" || e.k === "ro") {
      const cote = s.x >= e.x ? 1 : -1;
      if (s.type === "pied") { blesser(sc, null, 5, "Assommés par une épave"); s.x = clamp(e.x + cote * (m.hw + gros + 0.2), -LARGE, LARGE); s.v *= 0.4; son("choc"); ZR.fx("secousse", { f: 0.6 }); return; }
      abimer(sc, m.roc * (amel("pare_buffle") ? 0.5 : 1) * (e.petit ? 0.75 : 1), s.type === "barque" ? "Éventrés sur les récifs" : "Encastrés dans une épave");
      blesser(sc, null, s.type === "moto" || s.type === "velo" ? 9 : 3, "Accident");
      s.v *= 0.45; s.na = 0; s.x = clamp(e.x + cote * (m.hw + gros + 0.3), -LARGE, LARGE); s.vx = cote * 4;
      son("choc"); ZR.fx("secousse", { f: 1.1 }); ZR.fx("vibrer", { m: 120 }); ZR.fx("ralenti", { duree: 0.25, facteur: 0.4 });
      eclat(s.x - cote * m.hw, 1, { n: 26, couleur: 0xffc060, vitesse: 6 });
      s.combo = 0; s.cot = 0;
      return;
    }
    // un Cendreux
    if (s.type === "pied") {
      blesser(sc, R() < 0.5 ? 0 : 1, e.k === "zt" ? 11 : 7, "Rattrapés par les Cendreux"); son("degat"); ZR.fx("secousse", { f: 0.4 });
      e.fuit = e.x >= s.x ? 1 : -1; s.v *= 0.65; return;
    }
    let dmg = m.ecrase * (e.k === "zt" ? 2.2 : e.k === "zb" ? 6 : 1);
    if (amel("pare_buffle")) dmg *= 0.15;
    abimer(sc, dmg, "Trop de monde sur le capot");
    if (s.type === "moto" || s.type === "velo") blesser(sc, null, 2, "Désarçonnés");
    if (e.k === "zt") s.v *= 0.82;
    if (e.k === "zg" && R() < 0.4 && s.ents.filter(o => o.accroche).length < 2) { e.accroche = 1; e.place = s.ents.filter(o => o.accroche).length - 1; e.hp = 2; e.age = 0; son("galop"); texte(s.x, 0, "Il s'accroche !", "alerte", 3.2); return; }
    ZR.fx("secousse", { f: s.type === "glacier" ? 0.2 : 0.35 });
    tuer(sc, e, "ecrase");
  }

  // ============================================================ DÉCOR (les deux téléphones, d'après la graine)
  const CHUNK = 48, NCHUNK = 4;
  function toile(w, h, dessiner) {
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    dessiner(c.getContext("2d"), w, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t;
  }
  function texBitume(graine) {
    return toile(256, 512, (g, w, h) => {
      const r = ZR.rng(graine + 3);
      g.fillStyle = "#4a4b50"; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 2600; i++) { const v = r.entier(52, 98); g.fillStyle = "rgba(" + v + "," + v + "," + (v + 3) + ",.55)"; g.fillRect(r() * w, r() * h, r.entre(1, 3.5), r.entre(1, 3.5)); }
      g.fillStyle = "rgba(12,12,14,.35)"; for (const x of [0.2, 0.32, 0.68, 0.8]) g.fillRect(x * w - 7, 0, 14, h);
      g.strokeStyle = "rgba(8,8,10,.8)"; g.lineWidth = 1.5;
      for (let i = 0; i < 9; i++) { let x = r() * w, y = r() * (h - 80); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += r.entre(-16, 16); y += r.entre(2, 15); g.lineTo(x, y); } g.stroke(); }
      for (let i = 0; i < 3; i++) { g.fillStyle = "rgba(70,14,10,.38)"; g.beginPath(); g.ellipse(r() * w, r.entre(40, h - 40), r.entre(8, 26), r.entre(10, 40), r(), 0, 7); g.fill(); }
      g.fillStyle = "#c9a93f"; for (let y = 20; y < h; y += 128) g.fillRect(w / 2 - 3, y, 6, 66);
      g.fillStyle = "rgba(214,214,204,.78)"; g.fillRect(9, 0, 5, h); g.fillRect(w - 14, 0, 5, h);
    });
  }
  function texEau(graine) {
    return toile(256, 256, (g, w, h) => {
      const r = ZR.rng(graine + 5);
      g.fillStyle = "#1f4450"; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 130; i++) {
        const x = r() * w, y = r() * h, L = r.entre(8, 38);
        g.strokeStyle = r.chance(0.3) ? "rgba(190,226,226,.34)" : "rgba(10,28,36,.45)"; g.lineWidth = r.entre(1.5, 3.5);
        for (const dy of [0, -h, h]) { g.beginPath(); g.moveTo(x, y + dy); g.quadraticCurveTo(x + r.entre(-5, 5), y + dy + L / 2, x, y + dy + L); g.stroke(); }
      }
    });
  }

  const BIOMES = {
    foret:  { sol: 0x9fae86, pins: 0.75, morts: 0.1, maisons: 0, rocs: 0.15 },
    plaine: { sol: 0xd8c48c, pins: 0.1, morts: 0.3, maisons: 0.08, rocs: 0.2, champs: 1 },
    ville:  { sol: 0x9a9894, pins: 0.04, morts: 0.15, maisons: 0.75, rocs: 0.06 },
    marais: { sol: 0x7f9080, pins: 0.18, morts: 0.62, maisons: 0.04, rocs: 0.1, roseaux: 1 },
  };

  function morceau(r, biome, eau, parent) {
    const K = ZR.vehicules.Kit, k = new K(), g = new T.Group(); parent.add(g);
    const b = BIOMES[biome], bordX = eau ? 7.6 : 7.8;
    const pin = (x, z, h) => {
      k.cyl(0.1 * h / 4, 0.18 * h / 4, h * 0.4, 5, 0x3a2c1e, x, h * 0.2, z);
      const c = r.choix([0x2c4634, 0x35503a, 0x28402f, 0x45522f]);
      for (let i = 0; i < 3; i++) k.cone(h * (0.29 - i * 0.065), h * 0.38, 6, c, x, h * (0.42 + i * 0.2), z, 0, r() * 3);
    };
    const mort = (x, z, h) => {
      k.cyl(0.05, 0.17, h * 0.7, 5, 0x453628, x, h * 0.35, z);
      for (let i = 0; i < 4; i++) { const s = i % 2 ? 1 : -1, y = h * (0.35 + i * 0.12); k.barre([x, y, z], [x + s * h * 0.2, y + h * 0.2, z + r.entre(-0.4, 0.4)], 0.045, 0x453628); }
    };
    const roc = (x, z, t) => { k.geo(new T.IcosahedronGeometry(t, 0), r.choix([0x6d6f72, 0x57595c, 0x7a756a]), x, t * 0.45, z, r() * 3, r() * 3, r() * 3); };
    const maison = (x, z) => {
      const w = r.entre(3, 5), h = r.entre(2.2, 4.6), d = r.entre(3.5, 6), c = r.choix([0x8a7a66, 0x75706c, 0x8f6652, 0x66757a]);
      k.box(w, h, d, c, x, h / 2, z);
      if (r.chance(0.6)) k.geo(new T.CylinderGeometry(w * 0.62, w * 0.62, d + 0.2, 3, 1), r.choix([0x57352a, 0x3c4046]), x, h + w * 0.28, z, -PI / 2, 0, 0);
      else { k.box(w * 0.3, 0.9, d * 0.2, c, x - w * 0.3, h + 0.4, z - d * 0.2, 0, 0, 0.2); k.box(w + 0.2, 0.16, d + 0.2, 0x2e2c2a, x, h, z); }
      const face = x > 0 ? -1 : 1;
      for (let i = -1; i <= 1; i++) {
        if (r.chance(0.18)) k.lum(0.06, 0.6, 0.6, 0xffb860, x + face * (w / 2 + 0.02), h * 0.45, z + i * d * 0.28);
        else k.box(0.08, 0.7, 0.65, 0x17181c, x + face * (w / 2 + 0.01), h * 0.45, z + i * d * 0.28);
      }
    };
    for (const cote of [-1, 1]) {
      // premier rang, près de la route
      for (let z = -CHUNK / 2 + 1; z < CHUNK / 2; z += r.entre(3, 5.5)) {
        const x = cote * r.entre(bordX + 1.2, bordX + 4), q = r();
        if (q < b.pins * 0.8) pin(x, z, r.entre(2.4, 4.4));
        else if (q < b.pins * 0.8 + b.morts) mort(x, z, r.entre(2, 4));
        else if (q < b.pins * 0.8 + b.morts + b.rocs) roc(x, z, r.entre(0.35, 0.9));
        else if (b.maisons && r.chance(b.maisons * 0.6)) { maison(cote * r.entre(11.5, 13.5), z); z += 2.5; }
        else if (r.chance(0.5)) { k.box(0.14, 1, 0.14, 0x5a4a38, cote * (bordX + 0.8), 0.5, z, 0, 0, r.entre(-0.2, 0.2)); k.barre([cote * (bordX + 0.8), 0.75, z], [cote * (bordX + 0.8), 0.7, z + 2.4], 0.03, 0x5a4a38); }
      }
      // fond
      for (let i = 0; i < 13; i++) {
        const x = cote * r.entre(bordX + 6, bordX + 26), z = r.entre(-CHUNK / 2, CHUNK / 2);
        if (b.maisons && r.chance(b.maisons * 0.45)) maison(x, z);
        else if (r.chance(b.morts)) mort(x, z, r.entre(2.5, 5));
        else if (r.chance(b.champs ? 0.4 : 0.9)) pin(x, z, r.entre(3, 6));
        else roc(x, z, r.entre(0.5, 1.6));
      }
      // herbes, roseaux, gravats
      for (let i = 0; i < 26; i++) {
        const x = cote * r.entre(bordX - (eau ? 0.1 : 0.9), bordX + 6), z = r.entre(-CHUNK / 2, CHUNK / 2);
        if (b.roseaux || eau) { for (let j = 0; j < 3; j++) k.cyl(0.015, 0.035, r.entre(0.5, 1.2), 3, 0x8a8a48, x + r.entre(-0.3, 0.3), 0.4, z + r.entre(-0.3, 0.3), r.entre(-0.2, 0.2), 0, r.entre(-0.2, 0.2)); }
        else if (biome === "ville") k.box(r.entre(0.15, 0.6), r.entre(0.08, 0.25), r.entre(0.15, 0.6), 0x6a6660, x, 0.08, z, 0, r() * 3);
        else k.cone(r.entre(0.12, 0.34), r.entre(0.2, 0.55), 4, r.choix([0x66743e, 0x8a7c40, 0x4c5c34]), x, 0.18, z);
      }
      if (eau) {   // la berge
        k.box(30, 0.5, CHUNK, 0x4c452c, cote * (bordX + 15.1), 0, 0);
        for (let z = -CHUNK / 2; z < CHUNK / 2; z += 2.2) roc(cote * (bordX + r.entre(-0.1, 0.5)), z, r.entre(0.25, 0.65));
      } else {
        // glissière cabossée, par morceaux
        for (let z = -CHUNK / 2; z < CHUNK / 2; z += 8) if (r.chance(0.45)) {
          const x = cote * 6.85;
          k.box(0.1, 0.24, 5.2, 0x9a9ea0, x, 0.52, z + 3, 0, r.entre(-0.03, 0.03));
          for (const dz of [0.8, 3, 5.2]) k.box(0.12, 0.6, 0.12, 0x55595c, x + cote * 0.08, 0.3, z + dz);
        }
      }
    }
    if (!eau) {
      // poteaux électriques
      for (let z = -CHUNK / 2 + 6; z < CHUNK / 2; z += 24) {
        k.cyl(0.1, 0.14, 6.4, 6, 0x3c2e20, 8.1, 3.2, z, 0, 0, r.entre(-0.05, 0.05));
        k.box(1.5, 0.12, 0.12, 0x3c2e20, 8.1, 6.1, z);
        for (const dx of [-0.65, 0.65]) k.barre([8.1 + dx, 6.15, z], [8.1 + dx, 5.7, z + 12], 0.015, 0x141414), k.barre([8.1 + dx, 5.7, z + 12], [8.1 + dx, 6.15, z + 24], 0.015, 0x141414);
      }
    }
    k.mesh(g, false);
    if (!eau) {
      for (let i = 0; i < 4; i++) E.plat("taches_" + r.entier(0, 7), r.entre(-6, 6), r.entre(-22, 22), r.entre(1.4, 3.2), r() * 6, g, 0.75);
      if (r.chance(0.7)) E.plat("cadavres_" + r.entier(0, 2), r.choix([-1, 1]) * r.entre(5.4, 7.2), r.entre(-22, 22), 1.7, r() * 6, g);
      if (r.chance(0.8)) E.voiture(g, r.choix([-1, 1]) * r.entre(8.6, 9.8), r.entre(-18, 18), r.entre(-0.9, 0.9) + (r.chance(0.5) ? PI : 0), true);
      if (r.chance(0.6)) E.baril("objets_" + r.entier(1, 2), r.choix([-1, 1]) * 7.4, r.entre(-20, 20), 0.32, 0.95, g);
    }
    return g;
  }

  // ------------------------------------------------------------ objets de la route (une réserve par genre)
  function fabriquer(k) {
    const g = new T.Group(); E.monde.add(g);
    const K = ZR.vehicules.Kit, lueur = ZR.vehicules.lueur;
    const o = { g, k };
    if (ZTYPES[k]) { o.z = E.zombie(ZTYPES[k], g); return o; }
    if (k === "ep") { o.carcasse = E.voiture(g, 0, 0, PI / 2, true); return o; }
    if (k === "ro") {
      const kk = new K();
      kk.geo(new T.IcosahedronGeometry(1.15, 0), 0x66706e, 0, 0.35, 0, 0.4, 0.7, 0.2);
      kk.geo(new T.IcosahedronGeometry(0.7, 0), 0x7a827c, 0.7, 0.2, 0.4, 1.2, 0.3, 0);
      kk.geo(new T.IcosahedronGeometry(0.55, 0), 0x525a58, -0.8, 0.15, -0.2, 0.2, 1.7, 0.5);
      kk.mesh(g);
      o.ecume = E.halo(0xbfe8ee, 4.2, 3.4, 0.45, 0, 0, g);
      return o;
    }
    if (k === "ba") {
      const kk = new K();
      kk.cyl(0.45, 0.45, 1.15, 12, 0xd03418, 0, 0.58, 0);
      for (const y of [0.25, 0.9]) kk.cyl(0.48, 0.48, 0.09, 12, 0x3a1008, 0, y, 0);
      kk.lum(0.34, 0.3, 0.06, 0xffd23c, 0, 0.62, 0.45);
      kk.mesh(g);
      o.lueur = lueur(g, 0xff5020, 2.2, 2.2, 0.5, 0, 0.8, 0);
      return o;
    }
    if (k === "fl") {
      for (let i = 0; i < 3; i++) {
        const kk = new K();
        kk.lum(1.0, 0.05, 0.3, 0x7dff6a, -0.34, 0, 0, 0, 0.7); kk.lum(1.0, 0.05, 0.3, 0x7dff6a, 0.34, 0, 0, 0, -0.7);
        const f = kk.mesh(g, false); f.position.set(0, 0.12, -i * 1.5);
      }
      return o;
    }
    if (k === "po") {
      // le trou : vide noir, bords arrachés, garde-corps et poutres
      const kk = new K(), r = ZR.rng(41);
      kk.box(15, 0.05, 5.4, 0x040506, 0, 0.07, 0);
      for (let i = 0; i < 18; i++) for (const s of [-1, 1]) kk.box(r.entre(0.5, 1.1), 0.18, r.entre(0.4, 1.2), r.choix([0x55565a, 0x6a6660, 0x3c3d40]), -7 + i * 0.82, 0.12, s * r.entre(2.7, 3.1), 0, r.entre(-0.6, 0.6));
      for (let i = 0; i < 7; i++) kk.box(r.entre(0.2, 0.34), 0.14, r.entre(1.2, 2.6), 0x7a5230, -5.6 + i * 1.8, 0.16, r.choix([-1.9, 1.9]), 0, r.entre(-0.4, 0.4));
      for (const s of [-1, 1]) {
        for (let z = -6; z <= 6; z += 2) kk.box(0.2, 1.3, 0.2, 0xc8602c, s * 6.6, 0.65, z, Math.abs(z) < 3 ? 0.5 * Math.sign(z || 1) : 0);
        kk.box(0.14, 0.16, 5, 0xc8602c, s * 6.6, 1.25, 5.2); kk.box(0.14, 0.16, 5, 0xc8602c, s * 6.6, 1.25, -5.2);
      }
      // rampe de fortune
      kk.box(12.6, 0.12, 1.6, 0x8a6a42, 0, 0.3, 3.7, -0.22);
      for (let i = 0; i < 9; i++) kk.lum(0.7, 0.04, 0.22, i % 2 ? 0xffc020 : 0x202020, -5.6 + i * 1.4, 0.5, 3.1);
      kk.mesh(g);
      return o;
    }
    if (k === "su") {
      o.s = E.dessin("d_cyc_s8i_0", 1.85, g, {});
      o.cercle = E.anneau(0x7dff6a, 1.1, g, 0.9);
      o.lueur = lueur(g, 0x7dff6a, 2.6, 3.8, 0.35, 0, 1.2, -0.1);
      o.signe = E.signe(g, 2.7); o.signe("!", "#7dff6a");
      return o;
    }
    if (k === "lu") {
      const kk = new K(); kk.box(0.7, 0.45, 0.4, 0x30333a, 0, 0.3, 0); kk.lum(0.14, 0.14, 0.05, 0xff3020, 0.15, 0.36, 0.22); kk.cyl(0.02, 0.02, 0.8, 4, 0xaaaaaa, -0.2, 0.9, 0); kk.mesh(g);
      o.lueur = lueur(g, 0xff3020, 5, 5, 0.9, 0, 0.7, 0);
      return o;
    }
    // butin
    const couleurs = { pe: 0xff5040, pp: 0xffc840, pm: 0x60a8ff, pv: 0x9fe070, pl: 0xff9a30, ps: 0xff7088 };
    const objet = new T.Group(); g.add(objet); o.objet = objet;
    if (k === "pe") {
      const kk = new K(); kk.box(0.72, 0.9, 0.36, 0xd03a22, 0, 0, 0); kk.box(0.36, 0.12, 0.16, 0xd03a22, -0.1, 0.55, 0); kk.cyl(0.07, 0.07, 0.18, 6, 0x222222, 0.24, 0.52, 0);
      kk.barre([-0.22, -0.3, 0.19], [0.22, 0.24, 0.19], 0.035, 0xf0c040); kk.barre([0.22, -0.3, 0.19], [-0.22, 0.24, 0.19], 0.035, 0xf0c040); kk.mesh(objet);
    } else if (k === "pp") {
      const kk = new K(); kk.tore(0.32, 0.14, 0xe8b028, 0, 0, 0, 0, 0, 0, 12);
      for (let i = 0; i < 8; i++) kk.box(0.16, 0.2, 0.2, 0xe8b028, Math.cos(i * PI / 4) * 0.48, Math.sin(i * PI / 4) * 0.48, 0, 0, 0, i * PI / 4);
      kk.mesh(objet);
    } else E.dessin({ pm: "butin_2", pv: "butin_1", pl: "butin_4", ps: "butin_3" }[k], k === "pl" ? 0.6 : 1.0, objet, {}).g.position.y = -0.45;
    o.halo = lueur(g, couleurs[k], 2.3, 2.3, 0.6, 0, 0.9, -0.15);
    E.anneau(couleurs[k], 0.7, g, 0.75);
    return o;
  }

  // ============================================================ LA SCÈNE
  const sc = {
    hud: true,
    EVENEMENTS,

    entrer(p) {
      p = p || {};
      this.p = Object.assign({ graine: ZR.run.graine, km: 80, heure: ZR.run.heure, danger: 1, versNom: "la prochaine étape" }, p);
      R = ZR.hote ? ZR.rng(((this.p.graine | 0) ^ 0x2b7e) + (ZR.run.etape || 0)) : Math.random;
      this.s = creerEtat(this);
      this.heure0 = this.p.heure === undefined ? ZR.run.heure : this.p.heure;
      this.h0 = dureeHeures(this.p.km, this.s.type);
      this.appuis = [{}, {}];
      this.file = programme(this.p, this.s.type, estNuit(this.heure0) || !!this.p.nuit);
      this.vus = []; this.prochain = 2.2; this.debutEv = 0; this.ecart = 7; this.cause = ""; this.parti = false;
      this.pz = 0.6; this.pb = 1.4; this.pr = 3.5; this.dernierSens = 0; this.dernierCoup = 0; this.serie = 0; this.essouffle = false; this.court = false; this.tour = 0;
      // affichage
      this.dist = 0; this.px = 0; this.pvx = 0; this.recu = false; this.roleVu = -1; this.evVu = ""; this.pilotes = [null, null];
      this.construire(this.s.type);
      document.body.classList.add("sc-route");
      this.dom();
      if (ZR.son) ZR.son.musique(estNuit(this.heure0) ? "poursuite" : "route");
      E.viser(0, 0, 0, { instant: true, h: 8.4, d: 11, avant: 5 });
    },

    sortir() {
      document.body.classList.remove("sc-route");
      for (const el of this.elements || []) el.remove();
      this.elements = [];
      if (ZR.son) ZR.son.moteur(0);
    },

    heureActuelle() { const s = this.s; return this.heure0 + this.h0 * clamp(s.d / s.L, 0, 1) + (s.extra || 0); },

    // ------------------------------------------------ construction du monde (refaite si on passe à pied)
    construire(type) {
      const r = ZR.rng((this.p.graine | 0) + 101);
      E.nouveauMonde({ heure: this.heure0 });
      this.typeVu = type;
      const eau = type === "barque";
      const vt = this.p.versType;
      this.biome = vt === "marina" ? "marais" : vt === "village" || vt === "hopital" || vt === "superette" ? r.choix(["ville", "ville", "plaine"]) : vt === "ferme" ? "plaine" : r.choix(["foret", "plaine", "foret", "marais", "ville"]);
      const b = BIOMES[this.biome];
      if (eau) {
        this.texSol = texEau(this.p.graine | 0); this.texSol.repeat.set(2, 18);
        const m = new T.Mesh(new T.PlaneGeometry(17, 220), new T.MeshStandardMaterial({ map: this.texSol, roughness: 0.35, metalness: 0.1 }));
        m.rotation.x = -PI / 2; m.position.set(0, 0.02, -80); m.receiveShadow = true; E.monde.add(m);
        this.solM = null; this.mailleSol = 220 / 18;
      } else {
        this.solM = E.sol("sol", 120, 220, 0, -80, { teinte: b.sol, maille: 7 });
        this.solM.material.color.multiplyScalar(2.3);   // la terre du pack est très sombre : on la relève pour lire la route
        this.texSol = texBitume(this.p.graine | 0); this.texSol.repeat.set(1, 220 / 24);
        const m = new T.Mesh(new T.PlaneGeometry(12.8, 220), new T.MeshStandardMaterial({ map: this.texSol, color: 0xffffff, roughness: 0.93, emissive: 0xffffff, emissiveMap: this.texSol, emissiveIntensity: 0.08 }));
        m.rotation.x = -PI / 2; m.position.set(0, 0.03, -80); m.receiveShadow = true; E.monde.add(m);
        this.mailleSol = 24;
      }
      this.morceaux = [];
      for (let i = 0; i < NCHUNK; i++) this.morceaux.push(morceau(ZR.rng((this.p.graine | 0) * 7 + i * 977), this.biome, eau, E.monde));
      // le panneau d'arrivée
      const porte = new T.Group(); E.monde.add(porte); this.porte = porte;
      for (const s of [-1, 1]) E.boite(0.28, 5.2, 0.28, M(0x4a4038), s * 6.9, 2.6, 0, porte);
      E.boite(14.2, 0.2, 0.2, M(0x4a4038), 0, 5.3, 0, porte);
      ZR.vehicules.panneauTexte((this.p.versNom || "ARRIVÉE").toUpperCase(), 8.4, 1.2, "#1d4a34", "#f2ecd8", porte, 0, 4.55, 0.15);
      porte.visible = false;

      // le véhicule et son équipage
      const am = ZR.run.veh.ameliorations || [];
      const engin = new T.Group(); E.monde.add(engin); this.engin = engin;
      this.modele = null; this.persos = null; this.toit = null;
      if (type === "pied") {
        this.persos = [E.survivant(0, engin), E.survivant(1, engin)];
      } else {
        this.modele = ZR.vehicules.modele(type, am, engin);
        const t = MOYENS[type].toit;
        if (t) {
          this.toit = [0, 1].map(j => { const d = E.dessin("d_survivant_3", 1.55, engin, { variante: j ? "b" : null }); d.g.position.set(t[0], t[1], t[2]); return d; });
          this.cercleToit = E.anneau(0xffffff, 0.55, engin, 0.9); this.cercleToit.position.set(t[0], t[1] + 0.06, t[2]);
        }
      }
      // lumières
      const nuit = estNuit(this.heure0) || estNuit(this.heure0 + this.h0);
      const fortes = am.includes("phares") && type !== "pied";
      this.faisceau = E.halo(0xfff0c8, fortes ? 11 : 6, fortes ? 30 : 17, 0, 0, fortes ? -17 : -10, engin);
      this.phare = E.lampe(0, 3.2, -7, 0xffe8c0, nuit ? (fortes ? 46 : 22) : 0, fortes ? 30 : 18, engin);
      this.feuLampe = E.lampe(0, 2, 0, 0xff8030, 0, 22);

      // réserves
      this.reserve = {}; this.vues = new Map();
      this.corps = []; this.volants = []; this.traits = []; this.boums = [];
      for (let i = 0; i < 14; i++) {
        const c = E.plat("cadavres_" + (i % 3), 0, 0, 1.8, i * 1.7); c.visible = false;
        const t = E.plat("taches_" + (i % 4), 0, 0, 2.4, i); t.visible = false;
        this.corps.push({ c, t, d: -99, x: 0 });
      }
      for (let i = 0; i < 7; i++) {
        const g = new T.Group(); E.monde.add(g);
        const piv = new T.Group(); g.add(piv);
        const d = E.dessin("d_cyc_zf4_" + (i % 4), 1.7, piv, {});
        d.g.position.y = -0.85; g.visible = false;
        this.volants.push({ g, piv, d, t: 9 });
      }
      for (let i = 0; i < 6; i++) {
        const l = new T.Mesh(new T.BoxGeometry(0.08, 0.08, 1), new T.MeshBasicMaterial({ color: 0xffe090, transparent: true, blending: T.AdditiveBlending, depthWrite: false }));
        l.visible = false; E.monde.add(l); this.traits.push({ l, t: 0 });
      }
      for (let i = 0; i < 6; i++) {
        const b2 = ZR.vehicules.lueur(E.monde, 0xff9030, 1, 1, 0, 0, 1.2, 0); b2.visible = false;
        this.boums.push({ s: b2, t: 9, r: 3, d: 0 });
      }
      // viseur
      const vis = toile(64, 64, (g) => {
        g.strokeStyle = "#ffdd55"; g.lineWidth = 5; g.beginPath(); g.arc(32, 32, 20, 0, 7); g.stroke();
        for (const [x, y, x2, y2] of [[32, 2, 32, 18], [32, 46, 32, 62], [2, 32, 18, 32], [46, 32, 62, 32]]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke(); }
      });
      this.viseur = new T.Sprite(new T.SpriteMaterial({ map: vis, transparent: true, depthTest: false }));
      this.viseur.renderOrder = 30; this.viseur.visible = false; E.monde.add(this.viseur);
      // la nuée
      this.nuee = new T.Group(); E.monde.add(this.nuee); this.nuee.visible = false;
      const aile = new T.BufferGeometry(); aile.setAttribute("position", new T.Float32BufferAttribute([-0.38, 0.12, 0.1, 0, 0, -0.12, 0, 0, 0.1, 0, 0, -0.12, 0.38, 0.12, 0.1, 0, 0, 0.1], 3));
      const noir = new T.MeshBasicMaterial({ color: 0x0b0a0c, side: T.DoubleSide });
      for (let i = 0; i < 46; i++) { const o = new T.Mesh(aile, noir); o.userData.a = r() * 6.3; o.userData.r = r.entre(0.6, 3.6); o.userData.h = r.entre(0.8, 4.2); o.userData.v = r.entre(2.5, 5.5) * (r.chance(0.5) ? 1 : -1); this.nuee.add(o); }
      // les spores
      this.sporesG = new T.Group(); E.monde.add(this.sporesG); this.sporesG.visible = false;
      for (let i = 0; i < 18; i++) { const l = ZR.vehicules.lueur(this.sporesG, 0x9fd830, 5, 4, 0.17, r.entre(-9, 9), r.entre(0.5, 3.5), 0); l.userData.d = r.entre(0, 50); }
    },

    dom() {
      this.elements = [];
      const creer = (id, html) => { const el = document.createElement("div"); el.id = id; el.innerHTML = html || ""; document.body.appendChild(el); this.elements.push(el); return el; };
      this.elVitesse = creer("rtVitesse");
      this.elVoile = creer("rtVoile");
      this.elTrajet = creer("rtTrajet", "<div class='bar'><i></i><b></b><s></s></div><span></span>");
      this.elCombo = creer("rtCombo");
      this.elRole = creer("rtRole");
      this.elVote = creer("rtVote", "<button type='button' data-c='1'><b>Raccourci</b><span>plus court · infesté</span><em></em></button><button type='button' data-c='2'><b>Grande route</b><span>plus long · du butin</span><em></em></button>");
      this.elVote.querySelectorAll("button").forEach(b => b.addEventListener("pointerdown", (ev) => { ev.preventDefault(); ev.stopPropagation(); ZR.action("route_vote", { c: +b.dataset.c }); if (ZR.son) ZR.son.jouer("clic"); }));
    },

    // ------------------------------------------------ boucle hôte
    simuler(dt) { if (!this.parti || this.s.ph === "arrive") simuler(this, Math.min(0.05, dt)); },

    etat() {
      const s = this.s, e = s.ev;
      return {
        p: s.ph, t: arr(s.t), d: arr(s.d), L: Math.round(s.L), v: arr(s.v), x: arr(s.x), vx: arr(s.vx), y: s.type, c: s.c,
        n: arr(s.nit), na: arr(s.na), st: arr(s.st), cad: arr(s.cad), lp: s.lp, ca: s.cache, ti: arr(s.tir), kl: arr(s.kl), vi: s.vise,
        co: s.combo, mx: s.max, pn: arr(s.pn), j: arr(s.j), br: s.br, sp: s.sp, rv: arr(s.rv), sw: [arr(s.sw[0]), arr(s.sw[1])], ex: arr(s.extra),
        ev: e ? { n: e.n, t: arr(e.t), vote: e.vote, fenetre: e.fenetre, saut: e.saut, nuee: e.nuee, coups: e.coups, qui: e.n === "survivant" ? e.qui : undefined, trou: e.trou } : null,
        e: s.ents.map(o => [o.i, o.k, Math.round(o.x * 10) / 10, Math.round(o.d * 10) / 10,
          (o.accroche ? 1 : 0) | (o.flash > 0 ? 2 : 0) | (o.chasse ? 4 : 0) | (o.petit ? 8 : 0) | (o.saut > -1 && o.saut !== undefined ? 16 : 0) | (o.decor ? 32 : 0), o.hp > 9 ? 0 : o.hp]),
      };
    },

    recevoir(a) {
      const s = this.s;
      const saut = !this.recu || Math.abs(a.d - this.dist) > 12;
      Object.assign(s, { ph: a.p, t: a.t, d: a.d, L: a.L, v: a.v, x: a.x, vx: a.vx, type: a.y, c: a.c, nit: a.n, na: a.na, st: a.st, cad: a.cad, lp: a.lp, cache: a.ca, tir: a.ti, kl: a.kl, vise: a.vi,
        combo: a.co, max: a.mx, pn: a.pn, j: a.j, br: a.br, sp: a.sp, rv: a.rv, sw: a.sw, extra: a.ex, ev: a.ev });
      const avant = new Map(s.ents.map(o => [o.i, o]));
      s.ents = a.e.map(([i, k, x, d, f, hp]) => {
        const o = avant.get(i) || { i, k, ax: x, ad: d };
        Object.assign(o, { k, x, d, hp, accroche: f & 1, flash: f & 2 ? 0.1 : 0, chasse: f & 4, petit: f & 8, saut: f & 16 ? 1 : undefined, decor: f & 32 });
        return o;
      });
      if (saut) { this.dist = a.d; this.px = a.x; this.recu = true; }
    },

    // ------------------------------------------------ affichage (les deux)
    dessiner(dt) {
      const s = this.s, hote = ZR.hote;
      if (s.type !== this.typeVu) this.construire(s.type);
      const m = MOYENS[s.type];
      const moi = ZR.moi;
      const jeConduis = s.c === moi;

      // distance et position du véhicule (l'invité prédit)
      if (hote) { this.dist = s.d; this.px = s.x; this.pvx = s.vx; }
      else {
        this.dist += s.v * dt;
        s.d = Math.max(s.d, 0);
        this.dist = ZR.suivre(this.dist, s.d + s.v * 0.06, 4, dt);
        if (jeConduis && s.ph === "roule" && !ZR.solo) {
          const ix = ZR.entrees[1].x;
          this.pvx = ZR.suivre(this.pvx, ix * m.agi * (s.cache ? 0.35 : 1), m.rep, dt);
          this.px = clamp(this.px + this.pvx * dt, -LARGE + m.hw * 0.4, LARGE - m.hw * 0.4);
          this.px = ZR.suivre(this.px, s.x, Math.abs(this.px - s.x) > 2 ? 8 : 1.2, dt);
          ZR.monPos = { x: arr(this.px), z: 0, yaw: 0 };
        } else { this.px = ZR.suivre(this.px, s.x + s.vx * 0.05, 10, dt); this.pvx = s.vx; ZR.monPos = null; }
        s.tir = Math.max(0, s.tir - dt);
      }
      const d = this.dist, x = this.px, virage = clamp(this.pvx / m.agi, -1, 1);
      const heure = this.heureActuelle();
      E.ambiance(heure);
      E.renderer.toneMappingExposure *= 1 + (1 - E.nuit) * 0.18;
      if (s.br) E.scene.fog.density = 0.085;
      else if (s.sp) E.scene.fog.density = 0.05;
      else E.scene.fog.density *= (amel("phares") && s.type !== "pied") || !estNuit(heure) ? 0.8 : 0.95;
      if (s.sp) E.scene.fog.color.setHex(0x4a5a22); else if (s.br) E.scene.fog.color.setHex(0x020306);

      // sol et bords qui défilent
      this.texSol.offset.y = (d / this.mailleSol) % 1;
      if (this.solM) this.solM.material.map.offset.y = (d / (220 / this.solM.material.map.repeat.y)) % 1;
      const tour = CHUNK * NCHUNK;
      this.morceaux.forEach((g, i) => { const rel = (((i * CHUNK + 40 - d) % tour) + tour) % tour - 40; g.position.z = -rel; });
      const reste = s.L - d;
      this.porte.visible = reste < 110;
      this.porte.position.z = -(reste + 4);

      this.dessinerVehicule(dt, x, virage, heure);
      this.dessinerEnts(dt, x);
      this.dessinerEffets(dt, x);

      // caméra
      const chasse = s.ents.some(o => o.chasse);
      let cam = { h: 8.4, d: 11, avant: 5, vitesse: 4 };
      if (s.type === "pied" || s.type === "velo") cam = { h: 7.2, d: 9.4, avant: 4.6, vitesse: 4 };
      if (s.na > 0) { cam.d += 1.2; cam.h += 0.5; }
      if (chasse) cam = { h: 10.2, d: 13.2, avant: 4, vitesse: 3 };
      if (s.ph === "boom") cam = { h: 5.5, d: 8, avant: 0.8, vitesse: 5 };
      if (s.ph === "arrive") cam = { h: 6, d: 9.5, avant: 8, vitesse: 2 };
      E.viser(x * 0.55, 0, dt, cam);

      // moteur
      if (ZR.son) ZR.son.moteur(MOTORISE[s.type] && (s.ph === "roule" || s.ph === "arrive") ? clamp(0.25 + s.v / m.v * 0.4 + (s.na ? 0.35 : 0), 0, 1) : 0);
      if (s.type === "glacier" && dt && s.ph === "roule") { this.air = (this.air || 3) - dt; if (this.air <= 0) { this.air = 7.5; if (ZR.son) ZR.son.jouer("jingle"); } }

      this.hudMaj(dt, heure);
    },

    dessinerVehicule(dt, x, virage, heure) {
      const s = this.s, m = MOYENS[s.type], engin = this.engin, run = ZR.run;
      let y = 0, rot = 0, bascule = 0;
      if (s.j > 0) { const k = 1 - s.j / 1.35; y = Math.sin(k * PI) * 3.2; bascule = Math.cos(k * PI) * 0.22; }
      if (s.ph === "boom") { const k = Math.min(1, s.pt / 1.7); y = Math.sin(k * PI) * 2.4; rot = k * 4.2; bascule = k * 1.4; if (!ZR.hote) s.pt += dt; this.boomVu = true; }
      engin.position.set(x, y, 0);
      engin.rotation.set(bascule, rot, 0);
      const g = 1 - s.c;
      const roule = s.v > 1;
      const nuit = estNuit(heure);
      if (this.modele) {
        const vise = s.ents.find(o => o.i === s.vise);
        this.modele.maj(dt, {
          vitesse: s.v, virage, equipage: !this.toit, feux: (nuit || s.br) && !(s.br && Math.sin(ZR.temps * 23) > -0.6), nitro: s.na > 0,
          conducteur: s.c, aTerre: [run.joueurs[0].pv <= 0, run.joueurs[1].pv <= 0],
          vise: vise ? Math.atan2(-(vise.x - x), vise.d) : undefined, tir: s.tir > 0.06,
        });
        // roulis, rebonds
        this.modele.g.position.y = s.type === "barque" ? 0 : roule ? Math.abs(Math.sin(ZR.temps * 19)) * 0.03 : 0;
      }
      if (this.toit) {
        const t = m.toit;
        const tireur = run.joueurs[g].pv > 0 ? g : s.c;
        this.toit.forEach((d, j) => { d.g.visible = j === tireur; });
        const d = this.toit[tireur];
        const bas = run.joueurs[g].pv <= 0 && run.joueurs[s.c].pv <= 0;
        const vise = s.ents.find(o => o.i === s.vise);
        const flip = vise && vise.x < x ? -1 : 1;
        if (s.tir > 0) d.image("d_attaque_1", flip); else d.image(bas ? "d_survivant_11" : "d_survivant_3", flip);
        d.haut = bas ? 0.55 : 1 + Math.sin(ZR.temps * 9) * 0.015; d.image(d.nom);
        this.cercleToit.material.color.setHex(E.COULEURS_JOUEUR[tireur]);
      }
      if (this.persos) {
        const ec = [0, 1].map(j => run.joueurs[j].pv <= 0);
        this.persos.forEach((p, j) => {
          const meneur = j === s.c;
          const vise = s.ents.find(o => o.i === s.vise);
          const tire = !meneur && s.tir > 0;
          const px = (meneur ? -0.65 : 0.65), pz = meneur ? -0.35 : 0.45;
          p.maj(dt * (s.v / 5), {
            x: px, z: pz, yaw: tire && vise ? Math.atan2(vise.x - x - px, -vise.d) : PI, vit: s.v > 0.8 ? Math.max(3, s.v * 0.7) : 0,
            attaque: tire ? 0.6 : 0, accroupi: !!s.cache, aTerre: ec[j],
          });
        });
      }
      const eclairage = nuit && !s.br;
      this.faisceau.material.opacity = eclairage ? (amel("phares") ? 0.36 : 0.22) : s.br ? (Math.sin(ZR.temps * 31) > 0.8 ? 0.15 : 0.02) : 0;
      this.faisceau.visible = s.type !== "pied" || eclairage;
      this.phare.intensity = nuit ? (s.br ? 2 : s.type === "pied" ? 14 : s.type === "barque" ? 44 : amel("phares") ? 55 : 28) : 0;
      // fumée d'échappement, sillage, tôle qui fume
      this.fumee = (this.fumee || 0) - dt;
      if (this.fumee <= 0 && dt) {
        this.fumee = 0.07;
        const v = run.veh;
        if (s.type === "barque" && roule) { E.eclat(x - 0.9, 0.15, 1.8, { n: 3, couleur: 0xbfe0e6, vitesse: 1.6, haut: 1.2, vie: 0.5 }); E.eclat(x + 0.9, 0.15, 1.8, { n: 3, couleur: 0xbfe0e6, vitesse: 1.6, haut: 1.2, vie: 0.5 }); }
        if (MOTORISE[s.type] && v.pv < v.pvMax * 0.45) E.eclat(x + 0.2, 1.4, -m.hl + 0.4, { n: v.pv < v.pvMax * 0.2 ? 4 : 1, couleur: v.pv < v.pvMax * 0.2 ? 0xff8a30 : 0x707070, vitesse: 0.7, haut: 2.5, vie: 0.7, gravite: -2 });
        if (MOTORISE[s.type] && roule && s.na <= 0) E.eclat(x - 0.5, 0.45, m.hl + 0.1, { n: 1, couleur: amel("moteur_silencieux") ? 0x555555 : 0x8a8884, vitesse: 0.5, haut: 0.6, vie: 0.4, gravite: -1 });
        if (s.na > 0) E.eclat(x, 0.5, m.hl + 0.3, { n: 4, couleur: s.type === "barque" ? 0xd8f4ff : 0x60b0ff, vitesse: 2, haut: 1, vie: 0.35 });
        if (s.ph === "boom") E.eclat(x, 1, 0, { n: 10, couleur: Math.random() < 0.5 ? 0xff8a20 : 0x303030, vitesse: 4, haut: 5, vie: 0.9 });
      }
    },

    dessinerEnts(dt, x) {
      const s = this.s, hote = ZR.hote;
      const presents = new Set();
      const m = MOYENS[s.type];
      let vise = null, sur = null;
      for (const o of s.ents) {
        presents.add(o.i);
        let v = this.vues.get(o.i);
        if (!v) {
          const cle = o.k;
          const libre = this.reserve[cle] && this.reserve[cle].pop();
          v = libre || fabriquer(cle);
          v.g.visible = true; v.neuf = true;
          this.vues.set(o.i, v);
        }
        let ox = o.x, od = o.d;
        if (!hote) {   // lissage chez l'invité
          if (o.ax === undefined) { o.ax = o.x; o.ad = o.d; }
          if (!o.accroche && !o.chasse) { o.ad -= s.v * dt; o.d -= s.v * dt; }
          o.ad = ZR.suivre(o.ad, o.d, 9, dt); o.ax = ZR.suivre(o.ax, o.x, 9, dt);
          if (Math.abs(o.ad - o.d) > 8) o.ad = o.d;
          ox = o.ax; od = o.ad;
        }
        let y = 0;
        if (o.accroche) {
          ox = x + (o.x - s.x); y = m.toit ? m.toit[1] * 0.62 : s.type === "pied" ? 0.35 : 0.55;
          od = o.d;
        }
        if (o.saut > -1 && o.saut !== undefined) y = 0.15 + Math.abs(Math.sin(ZR.temps * 12)) * 0.2;
        v.g.position.set(ox, y, -od);
        if (v.z) {
          const barque = s.type === "barque";
          v.z.maj(dt, { x: 0, z: 0, yaw: o.chasse || o.saut ? PI : 0, vit: o.accroche ? 0.6 : o.chasse ? 6 : o.k === "zg" ? 4 : 1.2, attaque: o.accroche ? (ZR.temps * 1.6 + o.i) % 1 : 0, alerte: o.accroche || o.chasse ? 2 : 0, touche: o.flash > 0 ? 1 : 0 });
          if (barque && !o.accroche) v.g.position.y = -0.75 + Math.sin(ZR.temps * 3 + o.i) * 0.12;
          if (o.chasse) v.g.position.y = Math.abs(Math.sin(ZR.temps * 9)) * 0.35;
        }
        if (o.k === "ep") { v.carcasse.rotation.y = o.petit || o.decor ? (o.i % 2 ? 0.35 : -0.5) : PI / 2 + ((o.i % 3) - 1) * 0.14; v.carcasse.scale.setScalar(o.petit ? 0.78 : 0.9); }
        if (o.k === "ro") { v.g.scale.setScalar(o.petit ? 0.65 : 1.2); v.g.rotation.y = o.i * 1.7; }
        if (o.k === "ba") v.lueur.material.opacity = 0.35 + Math.sin(ZR.temps * 9) * 0.2;
        if (o.k[0] === "p" && v.objet) { v.objet.position.y = 1.05 + Math.sin(ZR.temps * 4 + o.i) * 0.15; v.objet.rotation.y = ZR.temps * 2.4 + o.i; v.g.scale.setScalar(1.05); }
        if (o.k === "fl") v.g.children.forEach((f, i) => { f.visible = Math.floor(ZR.temps * 6 - i) % 3 !== 0; });
        if (o.k === "su") { v.s.image("d_cyc_s8i_0", Math.floor(ZR.temps * 5) % 2 ? 1 : -1); v.s.g.position.y = Math.abs(Math.sin(ZR.temps * 7)) * 0.35; sur = o; }
        if (o.k === "lu") { v.lueur.material.opacity = Math.sin(ZR.temps * 16) > 0 ? 0.95 : 0.25; v.g.position.y = Math.max(0, (o.d - 20) * 0.5); }
        if (o.i === s.vise) vise = { o, x: ox, d: od, y };
      }
      for (const [i, v] of this.vues) if (!presents.has(i)) { v.g.visible = false; (this.reserve[v.k] || (this.reserve[v.k] = [])).push(v); this.vues.delete(i); }

      // le viseur : bien visible pour le tireur, discret pour le conducteur
      const tireur = s.c !== ZR.moi || ZR.run.joueurs[1 - ZR.moi].pv <= 0;
      this.viseur.visible = !!vise && s.ph !== "boom" && s.ph !== "arrive";
      if (vise) {
        const grand = vise.o.k === "zb" ? 2.3 : 1.25;
        this.viseur.position.set(vise.x, vise.y + (vise.o.k === "zb" ? 2 : 1.05), -vise.d + 0.15);
        const k = grand * (tireur ? 1 + Math.sin(ZR.temps * 10) * 0.08 : 0.6);
        this.viseur.scale.set(k, k, 1); this.viseur.material.opacity = tireur ? 0.95 : 0.45;
      }
      const rep = [];
      if (sur && s.ph === "roule") rep.push({ x: sur.x, z: -sur.d, txt: "Survivant", couleur: "#7dff6a" });
      const bloc = s.ents.find(o => o.chasse);
      if (bloc) rep.push({ x: bloc.x, y: 3, z: Math.min(1.5, -bloc.d), txt: "LE BLOC " + Math.max(0, Math.round(-bloc.d - m.hl - 1)) + " m", couleur: "#e090ff", toujours: true });
      ZR.ui.indicateurs(rep);
    },

    dessinerEffets(dt, x) {
      const s = this.s, v = s.v;
      // corps laissés sur la route
      for (const c of this.corps) {
        if (!c.c.visible) continue;
        c.d -= v * dt;
        c.c.position.z = c.t.position.z = -c.d;
        if (c.d < -12) c.c.visible = c.t.visible = false;
      }
      // corps qui volent
      for (const f of this.volants) {
        if (!f.g.visible) continue;
        f.t += dt;
        f.vy -= 17 * dt;
        f.g.position.x += f.vx * dt; f.g.position.y += f.vy * dt; f.g.position.z += f.vz * dt;
        f.piv.rotation.z += f.w * dt;
        if (f.t > 1.2 || f.g.position.y < -1) f.g.visible = false;
      }
      for (const t of this.traits) { if (!t.l.visible) continue; t.t -= dt; t.l.material.opacity = Math.max(0, t.t / 0.14); if (t.t <= 0) t.l.visible = false; }
      let feu = 0;
      for (const b of this.boums) {
        if (!b.s.visible) continue;
        b.t += dt; b.d -= v * dt;
        const k = b.t / 0.65;
        if (k >= 1) { b.s.visible = false; continue; }
        const t = b.r * (0.5 + Math.sqrt(k) * 1.4);
        b.s.scale.set(t, t, 1); b.s.material.opacity = 1 - k * k; b.s.position.z = -b.d;
        if (1 - k > feu) { feu = 1 - k; this.feuLampe.position.set(b.s.position.x, 2.5, -b.d + 1); }
      }
      this.feuLampe.intensity = feu * 80;
      // nuée
      const nu = s.ev && s.ev.nuee;
      if (nu) { this.nuee.visible = true; this.nueeK = Math.min(1, (this.nueeK || 0) + dt * 1.1); }
      else if (this.nuee.visible) { this.nueeK -= dt * 1.6; if (this.nueeK <= 0) this.nuee.visible = false; }
      if (this.nuee.visible) {
        const k = this.nueeK, t = ZR.temps;
        this.nuee.position.set(x, 0, -(1 - k) * 25);
        for (const o of this.nuee.children) {
          const u = o.userData, a = u.a + t * u.v, r = u.r * (2.2 - k * 1.2);
          o.position.set(Math.cos(a) * r, u.h + Math.sin(t * 7 + u.a) * 0.4, Math.sin(a) * r * 0.7);
          o.rotation.y = -a; o.scale.set(1 + Math.sin(t * 28 + u.a) * 0.5, 1, 1);
        }
      }
      this.sporesG.visible = !!s.sp;
      if (s.sp) for (const l of this.sporesG.children) { l.userData.d -= v * dt; if (l.userData.d < -4) l.userData.d += 52; l.position.z = -l.userData.d; }
    },

    // ------------------------------------------------ effets déclenchés par l'hôte, joués sur les deux
    fxMort(a) {
      const c = this.corps.shift(); this.corps.push(c);
      const barque = this.s.type === "barque";
      if (!barque) {
        c.d = a.d; c.c.position.set(a.x, 0.06, -a.d); c.t.position.set(a.x, 0.045, -a.d);
        c.c.visible = c.t.visible = true; c.c.scale.setScalar(a.k === "zb" ? 1.8 : 1);
      }
      E.eclat(a.x, 1.1, -a.d, { n: a.k === "zb" ? 40 : 14, couleur: barque ? 0x9fd0d8 : a.k === "zs" ? 0x9fd830 : 0x8a1010, vitesse: 4.5, haut: 4 });
      if (a.f) {
        const f = this.volants.find(v => !v.g.visible) || this.volants[0];
        const cote = a.x > this.px ? 1 : -1;
        f.g.visible = true; f.t = 0; f.g.position.set(a.x, 1.4, -a.d);
        f.vx = cote * (3 + Math.random() * 7); f.vy = 6 + Math.random() * 4; f.vz = -3 - Math.random() * 5; f.w = -cote * (8 + Math.random() * 10);
        f.g.scale.setScalar(a.k === "zb" ? 1.7 : 1);
      }
    },
    fxBoum(a) {
      const b = this.boums.find(v => !v.s.visible) || this.boums[0];
      b.t = 0; b.r = a.r; b.d = a.d; b.s.visible = true; b.s.position.set(a.x, 1.4, -a.d); b.s.material.color.setHex(a.c);
      E.eclat(a.x, 1, -a.d, { n: Math.round(a.r * 9), couleur: a.c, vitesse: a.r * 1.3, haut: 7, vie: 1 });
      E.eclat(a.x, 1, -a.d, { n: Math.round(a.r * 4), couleur: 0x242424, vitesse: a.r * 0.7, haut: 8, vie: 1.3 });
      E.onde(a.x, -a.d, a.r * 1.2, a.c);
    },
    fxTir(a) {
      const s = this.s, m = MOYENS[s.type];
      const t = this.traits.find(v => !v.l.visible) || this.traits[0];
      const o = new T.Vector3(this.px, 1.8, -0.2);
      if (m.toit && !a.t) o.set(this.px + m.toit[0], m.toit[1] + 0.8, m.toit[2]);
      const b = new T.Vector3(a.x, a.y, -a.d);
      t.l.position.copy(o).lerp(b, 0.5); t.l.scale.set(1, 1, o.distanceTo(b)); t.l.lookAt(b); t.l.visible = true; t.t = 0.14;
      E.eclat(o.x, o.y, o.z - 0.3, { n: 4, couleur: 0xffd060, vitesse: 2, haut: 1, vie: 0.15 });
      E.eclat(b.x, b.y, b.z, { n: 6, couleur: 0xffe0a0, vitesse: 3, vie: 0.25 });
    },

    // ------------------------------------------------ HUD
    hudMaj(dt, heure) {
      const s = this.s, run = ZR.run, moi = ZR.moi, ui = ZR.ui;
      const autre = 1 - moi;
      const conducteur = s.c === moi, aTerre = run.joueurs[moi].pv <= 0, seul = !aTerre && run.joueurs[autre].pv <= 0;
      const pied = s.type === "pied", velo = s.type === "velo", eau = s.type === "barque";
      const km = Math.max(0, Math.ceil((this.p.km || 80) * (1 - this.dist / s.L)));

      const role = aTerre ? "À terre" : seul ? "Seul debout" : pied ? (conducteur ? "Tu mènes" : "Tu couvres") : velo ? (conducteur ? "Tu guides" : "Tu tires") : conducteur ? (eau ? "À la barre" : "Au volant") : "Au flingue";
      ui.objectif("Cap sur " + this.p.versNom, role);
      if (this.roleVu !== s.c) {
        const premier = this.roleVu === -1;
        this.roleVu = s.c;
        this.elRole.innerHTML = "<b>" + (pied ? (conducteur ? "TU MÈNES" : "TU COUVRES") : conducteur ? (eau ? "TU TIENS LA BARRE" : velo ? "TU GUIDES" : "TU CONDUIS") : "TU ES AU FLINGUE") + "</b>" + (velo ? "<span>Pédalez chacun votre tour</span>" : "");
        this.elRole.classList.remove("voir"); void this.elRole.offsetWidth; this.elRole.classList.add("voir");
        if (!premier && ui.vibrer) ui.vibrer(40);
      }
      ui.chrono(heureTexte(heure), estNuit(heure) ? "nuit" : "");
      const v = run.veh, j = [];
      if (!pied) j.push({ nom: eau ? "Coque" : velo ? "Vélos" : "État", v: v.pv / v.pvMax, couleur: "#9fdc6a" });
      if (v.essenceMax > 0 && !pied) j.push({ nom: "Essence", v: v.essence / v.essenceMax, couleur: "#ffb43c" });
      if (pied) j.push({ nom: "Souffle", v: s.st, couleur: "#7fd4ff" });
      else if (velo) j.push({ nom: "Allure", v: s.cad, couleur: "#7fd4ff" });
      else j.push({ nom: eau ? "Élan" : "Nitro", v: s.na > 0 ? 0 : s.nit, couleur: s.nit >= 0.99 ? "#7fe0ff" : "#4a7a9a" });
      ui.jauges(j);

      const part = clamp(this.dist / s.L, 0, 1);
      const barre = this.elTrajet.firstElementChild;
      barre.children[0].style.width = (part * 100).toFixed(1) + "%";
      barre.children[1].style.left = (part * 100).toFixed(1) + "%";
      const txt = km + " km";
      if (this.elTrajet.lastElementChild.textContent !== txt) this.elTrajet.lastElementChild.textContent = txt;

      // boutons selon le rôle
      const b = {};
      const pont = s.ev && s.ev.n === "pont" && s.ev.fenetre === 1;
      const panne = s.ph === "panne";
      if (!aTerre && s.ph !== "boom" && s.ph !== "arrive") {
        const leurre = { txt: "Leurre", n: run.sac.leurres, actif: run.sac.leurres > 0 };
        const tir = run.sac.munitions > 0 ? { txt: "Tirer", n: run.sac.munitions, fort: s.ents.some(o => o.accroche) } : { txt: "Cogner", fort: s.ents.some(o => o.accroche) };
        if (seul) {
          b.a = { txt: "Relever", fort: true };
          b.b = tir; b.c = leurre;
        } else if (conducteur) {
          if (pied) { b.a = { txt: "Courir", actif: s.st > 0.15 }; b.b = { txt: "Se cacher" }; }
          else {
            b.a = velo ? { txt: "Pédale", fort: s.lp !== moi } : { txt: eau ? "Ramer" : "Nitro", actif: s.nit >= 0.99, fort: s.nit >= 0.99 && s.ents.some(o => o.chasse) };
            b.b = { txt: eau ? "Coup de rame" : velo ? "Sonnette" : s.type === "glacier" ? "Musique !" : "Klaxon", actif: s.kl <= 0, fort: !!(s.ev && s.ev.nuee) };
          }
          if (!velo) b.c = { txt: s.sw[autre] > 0 ? "Céder" : s.sw[moi] > 0 ? "…" : "Changer", fort: s.sw[autre] > 0 };
        } else {
          b.b = tir; b.c = leurre;
          if (velo) b.a = { txt: "Pédale", fort: s.lp !== moi };
          else b.a = { txt: s.sw[autre] > 0 ? "Prendre" : s.sw[moi] > 0 ? "…" : pied ? "Mener" : "Volant", fort: s.sw[autre] > 0 };
          if (s.ev && s.ev.n === "phares") b.a = { txt: "Taper !", fort: true };
        }
        if (run.joueurs[autre].pv <= 0) b.a = { txt: "Relever", fort: true };
        if (pont) b.a = { txt: "SAUTE !", fort: !(s.ev.saut) };
        if (panne) b.a = { txt: run.sac.essence > 0 ? "Bidon" : "Siphon", fort: true };
      }
      ui.boutons(b);
      if (panne) ui.progres(s.pn, run.sac.essence > 0 ? "Tu verses le bidon" : "Siphonnage…");
      else if (run.joueurs[autre].pv <= 0 && s.rv > 0) ui.progres(s.rv, "Tu le relèves");
      else if (aTerre && s.rv > 0) ui.progres(s.rv, "On te relève");
      else ui.progres(null);

      // vote du raccourci
      const vote = s.ev && s.ev.n === "raccourci" && s.ev.vote;
      this.elVote.classList.toggle("voir", !!vote && s.ph === "roule");
      if (vote) {
        this.elVote.querySelectorAll("button").forEach(el => {
          const c = +el.dataset.c;
          el.classList.toggle("moi", vote[moi] === c);
          el.querySelector("em").textContent = vote[autre] === c && !ZR.solo ? "ton ami" : "";
        });
        this.elVote.style.setProperty("--reste", clamp(1 - s.ev.t / 4.6, 0, 1));
      }
      this.elCombo.classList.toggle("voir", s.combo >= 3);
      if (s.combo >= 3 && this.comboVu !== s.combo) { this.comboVu = s.combo; this.elCombo.innerHTML = "<b>x" + s.combo + "</b><span>d'affilée</span>"; this.elCombo.classList.remove("pop"); void this.elCombo.offsetWidth; this.elCombo.classList.add("pop"); }
      this.elVitesse.style.opacity = s.na > 0 ? 1 : 0;
      const voile = s.sp ? "spores" : s.br ? "noir" : s.cache ? "cache" : "";
      if (this.elVoile.className !== voile) this.elVoile.className = voile;
    },

    // ------------------------------------------------ pilote automatique (bot du solo et essais)
    piloter(j, dt, e) {
      const s = this.s, run = ZR.run;
      if (!s || !run) return;
      const m = MOYENS[s.type];
      const p = this.pilotes[j] || (this.pilotes[j] = { t: 0, cible: 0, tir: 0, kl: 0, ped: 0, leu: 3, vote: 0, saut: 0, tape: 0, kp: 0 });
      p.t += dt; p.tir -= dt; p.kl -= dt; p.leu -= dt; p.ped -= dt; p.tape -= dt;
      const presse = (k, oui) => { if (oui && !e[k]) e["n" + k] = (e["n" + k] || 0) + 1; e[k] = !!oui; };
      const coup = (k) => { e["n" + k] = (e["n" + k] || 0) + 1; e[k] = false; };
      e.x = 0; e.y = 0;
      const tenus = { a: false, b: false };
      const moi = run.joueurs[j], ami = run.joueurs[1 - j];
      if (moi.pv <= 0) { presse("a", false); presse("b", false); presse("c", false); return; }
      const seul = ami.pv <= 0;
      const conducteur = s.c === j || seul;
      const zomb = s.ents.filter(o => ZTYPES[o.k]);
      const devant = zomb.filter(o => !o.accroche && o.d > 2 && o.d < 34);
      const accroches = zomb.filter(o => o.accroche).length;

      if (conducteur && s.ph === "roule") {
        // choisir la meilleure trajectoire
        let best = s.x, bn = -1e9;
        for (let x = -4.8; x <= 4.81; x += 0.6) {
          let note = -Math.abs(x - s.x) * 0.7 - Math.abs(x) * 0.15;
          for (const o of s.ents) {
            if (o.accroche || o.chasse || o.decor || o.d < -1 || o.d > Math.max(26, s.v * 1.9)) continue;
            const prox = 1.4 - o.d / Math.max(30, s.v * 2.2);
            const dx = Math.abs(o.x - x);
            if (o.k === "ep" || o.k === "ro" || o.k === "ba") { const l = m.hw + (o.k === "ep" ? (o.petit ? 1.6 : 2.2) : o.k === "ro" ? (o.petit ? 1.2 : 1.9) : 0.9); if (dx < l) note -= 90 * prox * (1 - dx / l * 0.4); }
            else if (ZTYPES[o.k]) { if (dx < m.hw + 0.6) note -= (s.type === "glacier" ? -3 : s.type === "pied" ? 12 : o.k === "zs" ? 8 : amel("pare_buffle") ? 0 : 3) * prox; }
            else if (o.k === "su") { if (dx < m.hw + 1) note += 45 * prox; }
            else if (o.k[0] === "p" && o.k !== "po") { if (dx < m.hw + 0.6) note += 7 * prox; }
          }
          if (note > bn) { bn = note; best = x; }
        }
        p.cible = ZR.suivre(p.cible, best, 12, dt);
        e.x = clamp((p.cible - s.x) / (s.type === "barque" ? 1.8 : 1.0) - (s.type === "barque" ? s.vx * 0.12 : 0), -1, 1);
        const bloc = zomb.some(o => o.chasse);
        if (s.type === "pied") {
          tenus.a = (bloc || s.sp > 0 || s.st > 0.65 || (e.a && s.st > 0.15)) && !(s.ev && s.ev.n === "raccourci");
          tenus.b = !seul && devant.filter(o => o.d < 14).length >= 5 && s.st < 0.9;
        } else if (s.type !== "velo") {
          if (!seul && s.nit >= 0.99 && (bloc || s.sp > 0 || (s.t > 6 && !s.ents.some(o => (o.k === "ep" || o.k === "ro") && o.d > 0 && o.d < 55)))) { coup("a"); p.kp = p.t; }
          const gene = devant.filter(o => o.d < 22 && Math.abs(o.x - s.x) < 2.5).length;
          if (!seul && p.kl <= 0 && ((s.ev && s.ev.nuee && s.ev.t > 1) || gene >= (s.type === "glacier" ? 1 : 3))) { coup("b"); p.kl = s.type === "glacier" ? 6 : 2.4; }
        }
      }
      // pédaler chacun son tour
      if (s.type === "velo" && s.ph === "roule" && p.ped <= 0 && (s.lp !== j || seul)) { coup("a"); p.ped = seul ? 0.26 : 0.2; }
      if (!conducteur || seul) {
        // le tireur : les grimpeurs et le Bloc d'abord, sinon ce qui barre la route ; il garde des balles
        const mun = run.sac.munitions;
        const v = s.ents.find(o => o.i === s.vise);
        const utile = v && (v.accroche || v.chasse || (v.k === "ba" && v.d < 32) || (ZTYPES[v.k] && v.d < 24 && Math.abs(v.x - s.x) < 2.6 && mun > 5) || (s.panne !== 0 && s.ph === "panne" && v.d < 12));
        const urgent = accroches > 0 || zomb.some(o => o.chasse) || (s.ev && s.ev.nuee && s.ev.t > 2.5 && s.type === "pied");
        if (p.tir <= 0 && (utile || urgent || (s.ph === "panne" && zomb.some(o => Math.abs(o.d) < 7)))) { coup("b"); p.tir = urgent ? 0.42 : 0.75; }
        if (p.leu <= 0 && run.sac.leurres > 0 && (devant.length >= 9 || (zomb.some(o => o.chasse) && run.joueurs[j].pv < 60))) { coup("c"); p.leu = 9; }
        if (s.ev && s.ev.n === "phares" && s.ev.t > 1 && p.tape <= 0) { coup("a"); p.tape = 0.4; }
      }
      // accepter un échange demandé par l'ami
      if (s.sw[1 - j] > 0 && s.sw[j] <= 0 && s.sw[1 - j] < 3.4 && !ZR.solo) coup(s.c === j ? "c" : "a");
      if (s.ev && s.ev.n === "pont" && s.ev.fenetre === 1) {
        p.saut += dt;
        if (p.saut > (conducteur ? 0.14 : 0.2) && p.saut < 90) { coup("a"); p.saut = 99; }
      } else p.saut = 0;
      if (s.ev && s.ev.n === "raccourci" && s.ev.vote && !s.ev.vote[j]) {
        p.vote += dt;
        const humain = s.ev.vote[1 - j];
        if (ZR.solo && j === 1) { if (humain) ZR.action("route_vote", { c: humain }, j); }
        else if (p.vote > 1.2) { const c = moi.pv > 55 && run.veh.pv > run.veh.pvMax * 0.5 ? 1 : 2; ZR.action("route_vote", { c: humain || c }, j); p.vote = -9; }
      } else p.vote = 0;
      if (s.ph === "panne" || seul) tenus.a = true;
      // les boutons maintenus
      if (tenus.a) presse("a", true); else if (e.a) e.a = false;
      if (tenus.b) presse("b", true); else if (e.b) e.b = false;
    },

    bot(dt, entree) { this.piloter(1, dt, entree); },

    autopilote(oui) {
      if (!this.entreesAvant) this.entreesAvant = ZR.entreesLocales;
      const normal = this.entreesAvant;
      let avant = ZR.temps;
      ZR.entreesLocales = oui ? (e) => {
        if (ZR.nomScene !== "route") { if (normal) normal(e); return; }
        const dt = clamp(ZR.temps - avant, 0, 0.06) || 0.033; avant = ZR.temps;
        sc.piloter(ZR.moi, dt, e);
      } : normal;
    },

    forcer(nom) {
      if (!ZR.hote || !DEFS[nom]) return false;
      commencer(this, nom); this.debutEv = this.s.t; this.ecart = 7;
      return true;
    },
  };
  ZR.scenes.route = sc;

  ZR.surAction("route_vote", (d, j) => {
    if (ZR.nomScene !== "route" || !sc.s.ev || !sc.s.ev.vote) return;
    sc.s.ev.vote[j] = d.c === 1 ? 1 : 2;
    son("clic");
  });
  const ici = (f) => (d) => { if (ZR.nomScene === "route") sc[f](d); };
  ZR.surFx("route_mort", ici("fxMort"));
  ZR.surFx("route_boum", ici("fxBoum"));
  ZR.surFx("route_tir", ici("fxTir"));
})();
