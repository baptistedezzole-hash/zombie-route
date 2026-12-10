// Zombie route — tout ce qui se passe à pied, commun à l'étape et à la planque :
// déplacements, combat et atouts, bruit, leurres, mise à terre, synchro hôte/invité, affichage, pilote automatique.
// L'hôte simule ; l'invité affiche l'état reçu et prédit son propre personnage.
"use strict";
ZR.pied = (function () {
  const { clamp, lerp } = ZR;
  const Z = ZR.zombies;
  const MAXZ = 40;
  const ST = ["", "sol", "recul", "etourdi", "cri", "prepare", "charge", "gonfle", "mord"];
  const NOM_T = Z.NOMS;
  let G = null;                       // la partie à pied en cours
  const auto = [false, false];        // pilote automatique (essais et revue)

  const E = () => ZR.moteur;
  const joueurRun = (j) => ZR.run.joueurs[j];
  const a = (j, id) => !!ZR.run && ZR.run.joueurs[j].atouts.includes(id);
  const fx = (t, d) => ZR.fx(t, d);
  const son = (n, x, z, o) => ZR.fx("son", Object.assign({ n, x: x === undefined ? undefined : ZR.arr(x), z: z === undefined ? undefined : ZR.arr(z) }, o || {}));
  const texte = (x, z, txt, c, y) => ZR.fx("texte", { x: ZR.arr(x), z: ZR.arr(z), y, txt, c });
  const secousse = (f) => ZR.fx("secousse", { f });
  const annonce = (t, s, c, d) => ZR.fx("annonce", { t, s, c, d });
  const eclat = (x, y, z, n, couleur, o) => ZR.fx("eclat", Object.assign({ x: ZR.arr(x), y, z: ZR.arr(z), n, couleur }, o || {}));

  // distance entre un point et un rectangle centré (largeur rx, profondeur rz)
  function distRect(px, pz, o) {
    const dx = Math.max(0, Math.abs(px - o.x) - (o.rx || 0) / 2), dz = Math.max(0, Math.abs(pz - o.z) - (o.rz || 0) / 2);
    return Math.hypot(dx, dz);
  }
  // taille au sol d'un conteneur de niveaux.js (pour mesurer la portée de fouille)
  function tailleConteneur(c) {
    if (c.rx) return { rx: c.rx, rz: c.rz };
    const cote = Math.abs(Math.sin(c.rot || 0)) > 0.7;
    const t = { etagere: [1.2, 0.62], frigo: [1.2, 0.62], comptoir: [1.8, 0.72], caisse: [0.74, 0.74], baril: [0.7, 0.7], voiture: [1.95, 4.4] }[c.type] || [0.8, 0.8];
    return cote ? { rx: t[1], rz: t[0] } : { rx: t[0], rz: t[1] };
  }

  // ------------------------------------------------------------ création d'une partie à pied
  function nouveau(p, def) {
    const graine = (p && p.graine) | 0 || 1;
    const g = {
      p: p || {}, def, graine,
      R: ZR.rng(graine * 7 + 1234),   // hasard de l'hôte (événements, butin)
      t: 0, heure: p && p.heure !== undefined ? p.heure : 12,
      nuit: false, acharnes: false, calme: 0,
      j: [], z: [], vues: new Map(), reserve: {}, cadavres: [],
      spores: [], feux: [], lancers: [], prog: {}, alarmes: [], cass: [],
      differe: [], messages: {}, bruit: 0, fini: false, finT: 0, cause: "",
      camera: null, sale: true,
    };
    return g;
  }
  function nouveauJoueur(pos) {
    return { x: pos.x, z: pos.z, yaw: Math.PI, vit: 0, att: 0, attT: 0, cd: 0, cdC: 0, kbx: 0, kbz: 0, inv: 0, aTerre: joueurRun ? false : false, discret: false, cache: false, prog: 0, act: "", pas: 0, serie: 0, serieT: 0, cAvant: false, sx: 0, sz: 0, tir: 0 };
  }

  function poser(g) {
    const L = g.L;
    g.terrain = Z.Terrain(L.murs, L.bornes);
    g.j = [nouveauJoueur(L.depart[0]), nouveauJoueur(L.depart[1])];
    for (let j = 0; j < 2; j++) {
      const r = joueurRun(j);
      if (r.pv <= 0) r.pv = 30;
      g.j[j].sx = g.j[j].x; g.j[j].sz = g.j[j].z;
    }
    g.vSurv = [E().survivant(0), E().survivant(1)];
    // lampe torche : un halo doux autour de chacun, plus fort la nuit
    g.torches = [0, 1].map(j => E().halo(j ? 0xffc8a0 : 0xe0ffd0, 7, 7, 0.001, g.j[j].x, g.j[j].z));
    g.lien = E().anneau(0x80ffd0, 4, E().monde, 0.16); g.lien.visible = false;
    g.contexte = contexte(g);
  }

  // ------------------------------------------------------------ le contexte attendu par zombies.js
  function contexte(g) {
    const c = {
      get joueurs() { return g.vus; },
      get nuit() { return g.nuit; },
      get acharnes() { return g.acharnes; },
      get terrain() { return g.terrain; },
      get ouvertures() { return g.L.ouvertures; },
      cri(e) { son("galop", e.x, e.z); texte(e.x, e.z, "IL T'A VU !", "alerte"); bruit(g, e.x, e.z, 8, {}, true); },
      son(n, e) { son(n, e.x, e.z); },
      releveZ(e) { texte(e.x, e.z, "Il se relève !", "alerte"); son("mort_z", e.x, e.z); },
      blesser(j, dmg, e, kb) { blesserJoueur(g, j, dmg * (g.def.durete || 1), e, kb, e.t); },
      casser(m, e) { casserMur(g, m, e); },
      assomme(e) { secousse(0.8); son("choc", e.x, e.z); texte(e.x, e.z, "SONNÉ ! ×2", "gros", 3.4); eclat(e.x, 1.5, e.z, 26, 0xd8c8a0); },
      cracher(e, x, z) { g.spores.push({ x, z, r: 1.9, t: 4.5, vol: 0.45, de: { x: e.x, z: e.z } }); son("spores", x, z); },
      bouscule(e) {
        for (const o of g.z) {
          if (o === e || o.mort || Math.hypot(o.x - e.x, o.z - e.z) > e.r + o.r + 0.15) continue;
          const d = Math.hypot(o.x - e.x, o.z - e.z) || 1;
          frapper(g, o, 60, -1, 9, (o.x - e.x) / d, (o.z - e.z) / d);
        }
        for (let i = 0; i < g.L.alarmes.length; i++) if (distRect(e.x, e.z, g.L.alarmes[i]) < e.r + 0.2) declencherAlarme(g, i);
      },
      dedans(x, z) { return g.def.dedans ? g.def.dedans(x, z) : false; },
      frapperOuverture(i, dmg, e) { if (g.def.frapperOuverture) g.def.frapperOuverture(g, i, dmg, e); },
      plusProche(x, z) {
        let m = -1, md = 1e9;
        for (let j = 0; j < 2; j++) { const p = g.vus[j]; if (p.aTerre || p.parti) continue; const d = Math.hypot(p.x - x, p.z - z); if (d < md) { md = d; m = j; } }
        return m;
      },
    };
    return c;
  }

  // ------------------------------------------------------------ bruit, alarmes, murs
  function bruit(g, x, z, r, o, visible, couleur) {
    const n = Z.bruit(g.z, x, z, r, g.contexte, o || {});
    if (visible) fx("onde", { x: ZR.arr(x), z: ZR.arr(z), r: ZR.arr(r * 0.8), couleur });
    g.bruit = Math.max(g.bruit, clamp(r / 18, 0, 1));
    return n;
  }
  // vrai tant qu'une diversion attire vraiment du monde ailleurs
  function diversion(g) { return g.lancers.some(l => !l.cocktail && l.vol <= 0) || g.alarmes.some(al => al.t > 0) || g.diversionT > 0; }
  function declencherAlarme(g, i, klaxon) {
    const al = g.L.alarmes[i];
    if (!al || (g.alarmes[i] && g.alarmes[i].fait)) return false;
    g.alarmes[i] = { t: 9, bip: 0, fait: true, klaxon: !!klaxon };
    texte(al.x, al.z, klaxon ? "TUUUUUUT !" : "WIIIOU WIIIOU !", "gros", 2.4);
    secousse(0.35);
    return true;
  }
  function casserMur(g, m, e) {
    if (!m.actif) return;
    m.actif = false; g.cass.push(m.num); g.terrain.recalculer();
    cacherMur(g, m);
    son("casse", e.x, e.z); secousse(0.9); bruit(g, e.x, e.z, 10, {}, true);
    eclat(e.x, 1.2, e.z, 40, m.couleur || 0x8a8070, { vitesse: 5 });
    texte(e.x, e.z, "CRAAAC !", "gros", 2.8);
    fx("ralenti", { duree: 0.45, facteur: 0.35 });
  }
  function cacherMur(g, m) {
    if (!m.mesh || m.tombe) return;
    m.tombe = true; m.mesh.visible = false;
    const T = E().T;
    for (let i = 0; i < 6; i++) {
      const b = E().boite(0.2 + Math.random() * 0.5, 0.14 + Math.random() * 0.25, 0.2 + Math.random() * 0.4, E().M(m.couleur || 0x6a6058),
        (m.x0 + m.x1) / 2 + (Math.random() - 0.5) * 2, 0.12, (m.z0 + m.z1) / 2 + (Math.random() - 0.5) * 2);
      b.rotation.set(Math.random(), Math.random() * 3, Math.random());
    }
    void T;
  }

  // ------------------------------------------------------------ Cendreux
  function ajouterZ(g, type, x, z, o) {
    if (g.z.length >= MAXZ) return null;
    const e = Z.creer(type, x, z, o);
    const dur = 1 + ((g.p.danger || 1) - 1) * 0.1;
    e.pv *= dur; e.pvMax = e.pv;
    g.z.push(e);
    return e;
  }
  // un point d'arrivée au bord, loin des deux joueurs ; cote : n | s | e | o (facultatif)
  function bord(g, cote, loin) {
    const b = g.L.bornes;
    let l = g.L.bords.filter(q => g.terrain.estLibre(q.x, q.z));
    if (!l.length) l = g.L.bords;
    if (cote) { const f = l.filter(q => cote === "n" ? q.z < b.z0 + 2 : cote === "s" ? q.z > b.z1 - 2 : cote === "e" ? q.x > b.x1 - 2 : q.x < b.x0 + 2); if (f.length) l = f; }
    const d = (q) => Math.min(...g.j.map(p => Math.hypot(p.x - q.x, p.z - q.z)));
    const f = l.filter(q => d(q) > (loin || 11));
    if (f.length) l = f;
    else l = l.slice().sort((u, v) => d(v) - d(u)).slice(0, 5);
    return g.R.choix(l);
  }
  function arrivee(g, type, o) {
    const q = bord(g, o && o.cote);
    return ajouterZ(g, type, q.x + g.R.entre(-0.8, 0.8), q.z + g.R.entre(-0.8, 0.8), o);
  }

  function frapper(g, e, dmg, j, kb, dx, dz) {
    if (e.mort) return false;
    const sonne = e.st === "etourdi";
    if (sonne) dmg *= 2;
    const lourd = e.t === "bloc";
    const mort = Z.blesser(e, dmg);
    if (kb) { const k = lourd ? 0.12 : e.t === "traineur" ? 0.6 : 1; e.kbx += dx * kb * k; e.kbz += dz * kb * k; }
    if (!lourd && e.st !== "sol" && j >= 0) { e.st = "recul"; e.k = 0.24; e.att = 0; }
    if (j >= 0) { e.frappe[j] = g.t; if (e.al < 2) Z.chasser(e, j, g.contexte); }
    texte(e.x + (Math.random() - 0.5) * 0.4, e.z, "" + Math.round(dmg), dmg >= 55 ? "gros" : "degat", lourd ? 2.9 : 1.9);
    eclat(e.x, 1.1, e.z, mort ? 22 : 7, e.t === "souffleur" ? 0x8ad020 : 0x7a1010, { vitesse: mort ? 4 : 2.5 });
    if (mort) mourir(g, e, j);
    else if (e.st === "sol" && !e.annonceSol) { e.annonceSol = true; texte(e.x, e.z, "à terre…", "degat", 0.8); }
    return mort;
  }
  function mourir(g, e, j) {
    e.mort = true;
    const i = g.z.indexOf(e); if (i >= 0) g.z.splice(i, 1);
    ZR.run.stats.tues++;
    son("mort_z", e.x, e.z);
    fx("pd_cadavre", { x: ZR.arr(e.x), z: ZR.arr(e.z), t: e.t });
    const duo = e.frappe[0] > g.t - 2.5 && e.frappe[1] > g.t - 2.5;
    if (duo) {
      texte(e.x, e.z, "COMBO À DEUX !", "combo", 2.7); son("combo");
      fx("ralenti", { duree: 0.4, facteur: 0.3 }); secousse(0.55);
      for (let k = 0; k < 2; k++) { const r = joueurRun(k); if (!g.j[k].aTerre) r.pv = Math.min(r.pvMax, r.pv + 4); }
      g.combos = (g.combos || 0) + 1;
      if (g.combos % 3 === 1) donner(g, { pieces: 1 }, e.x, e.z);
    }
    if (j >= 0) {
      const p = g.j[j], r = joueurRun(j);
      p.serie = p.serieT > 0 ? p.serie + 1 : 1; p.serieT = 2.6;
      if (p.serie >= 3 && !duo) texte(p.x, p.z, p.serie >= 6 ? "CARNAGE ×" + p.serie : "SÉRIE ×" + p.serie, "combo", 2.8);
      if (a(j, "vampire") && !p.aTerre) { r.pv = Math.min(r.pvMax, r.pv + 4); texte(p.x, p.z, "+4 ♥", "gain", 2.2); }
    }
    if (e.t === "bloc") {
      annonce("LE BLOC EST TOMBÉ !", "", "bien"); son("choc", e.x, e.z); secousse(1);
      fx("ralenti", { duree: 0.9, facteur: 0.25 }); donner(g, { pieces: 6, munitions: 4 }, e.x, e.z);
    } else if (e.bouee) {
      donner(g, { pieces: 5, vivres: 2, leurres: 1 }, e.x, e.z); texte(e.x, e.z, "PLOUF.", "gros", 2.6);
    } else if (g.R() < 0.09) donner(g, g.R() < 0.55 ? { pieces: 1 } : { munitions: 2 }, e.x, e.z);
  }

  const ICONE = { essence: "⛽", pieces: "⚙️", vivres: "🥫", munitions: "🔫", planches: "🪵", leurres: "🧨" };
  // met du butin dans le sac partagé avec les chiffres qui jaillissent
  function donner(g, lot, x, z) {
    let i = 0;
    for (const k in lot) {
      const n = lot[k]; if (!n) continue;
      ZR.run.sac[k] = (ZR.run.sac[k] || 0) + n;
      const k2 = i++;
      plusTard(g, k2 * 0.16, () => { texte(x + (k2 % 2 ? 0.5 : -0.3), z, "+" + n + " " + ICONE[k], "gain", 1.6 + k2 * 0.35); eclat(x, 1, z, 7, 0xffd060, { vitesse: 1.6, haut: 4 }); });
    }
  }
  function plusTard(g, s, f) { g.differe.push({ t: s, f }); }

  // ------------------------------------------------------------ joueurs : coups reçus
  function blesserJoueur(g, j, dmg, e, kb, cause) {
    const p = g.j[j], r = joueurRun(j);
    if (p.aTerre || g.fini || p.inv > 0) return;
    dmg = Math.max(1, Math.round(dmg));
    r.pv = Math.max(0, r.pv - dmg);
    p.inv = 0.38;
    if (cause) g.cause = cause;
    son("degat", p.x, p.z); texte(p.x, p.z, "−" + dmg, "alerte", 2.1);
    fx("vibrer", { j, m: dmg > 15 ? 120 : 45 });
    if (kb && e) { const d = Math.hypot(p.x - e.x, p.z - e.z) || 1; p.kbx = (p.x - e.x) / d * kb; p.kbz = (p.z - e.z) / d * kb; secousse(0.8); }
    else secousse(0.22);
    if (r.pv <= 0) {
      p.aTerre = true; p.prog = 0; p.act = "";
      son("aterre", p.x, p.z); secousse(0.9); fx("ralenti", { duree: 0.7, facteur: 0.35 });
      if (!g.j[1 - j].aTerre) annonce("À TERRE !", "Va le relever", "danger");
    }
  }
  function relever(g, j, par) {
    const p = g.j[j], r = joueurRun(j), sec = a(par, "secouriste");
    p.aTerre = false; p.inv = 1.6;
    r.pv = Math.round(r.pvMax * (sec ? 0.65 : 0.38));
    ZR.run.stats.releves++;
    son("releve", p.x, p.z); texte(p.x, p.z, sec ? "DEBOUT ! +" + r.pv : "DEBOUT !", "gros", 2.4);
    eclat(p.x, 0.6, p.z, 24, 0x90ff80, { vitesse: 2, haut: 5, gravite: 4 });
    // on repousse ce qui traîne autour pour laisser repartir
    for (const e of g.z) { const d = Math.hypot(e.x - p.x, e.z - p.z); if (d < 2.6 && e.t !== "bloc") { const q = d || 1; e.kbx = (e.x - p.x) / q * 9; e.kbz = (e.z - p.z) / q * 9; e.st = "recul"; e.k = 0.8; e.att = 0; } }
  }

  // ------------------------------------------------------------ déplacement (hôte, et prédiction chez l'invité)
  function vitesseMax(g, j) {
    let v = 3.9;
    if (a(j, "sprint")) v *= 1.22;
    if (enrage(j)) v *= 1.2;
    return v;
  }
  const enrage = (j) => a(j, "adrenaline") && joueurRun(j).pv > 0 && joueurRun(j).pv < joueurRun(j).pvMax * 0.4;
  function deplacer(g, j, en, dt) {
    const p = g.j[j];
    p.vit = 0;
    if (p.kbx || p.kbz) {
      p.x += p.kbx * dt; p.z += p.kbz * dt;
      const k = Math.exp(-7 * dt); p.kbx *= k; p.kbz *= k;
      if (Math.abs(p.kbx) + Math.abs(p.kbz) < 0.2) p.kbx = p.kbz = 0;
    }
    if (!p.aTerre && !g.fige) {
      const m = Math.min(1, Math.hypot(en.x, en.y));
      const occupe = en.a && p.act;                       // on tient A : on reste sur place
      if (m > 0.08 && !occupe) {
        // joystick à moitié = pas de loup (silencieux), à fond = course (bruyante)
        const vmax = vitesseMax(g, j);
        let v = m < 0.72 ? vmax * 0.6 * Math.max(0.5, m / 0.72) : vmax;
        if (g.spores.some(s => s.vol <= 0 && Math.hypot(s.x - p.x, s.z - p.z) < s.r)) v *= 0.6;
        if (p.att > 0) v *= 0.7;
        p.x += en.x / m * v * dt; p.z += en.y / m * v * dt;
        p.vit = v;
        if (p.att <= 0) p.yaw = ZR.angle(p.yaw, Math.atan2(en.x, en.y), Math.min(1, dt * 14));
      }
    }
    // les corps gênent : on ne traverse pas un Cendreux (le Bloc encore moins)
    for (const e of g.z) {
      if (e.st === "sol") continue;
      const dx = p.x - e.x, dz = p.z - e.z, min = e.r + 0.22;
      if (Math.abs(dx) > min || Math.abs(dz) > min) continue;
      const d = Math.hypot(dx, dz) || 0.01;
      if (d < min) { const q = (min - d) / d * (e.t === "bloc" ? 0.9 : 0.4); p.x += dx * q; p.z += dz * q; }
    }
    g.terrain.pousser(p, 0.34);
  }

  // ------------------------------------------------------------ combat
  function arme(j) {
    const feu = a(j, "pompe") ? "pompe" : a(j, "arbalete") ? "arbalete" : null;
    return { feu, melee: a(j, "batte") ? "batte" : a(j, "machette") ? "machette" : "couteau" };
  }
  function multDegats(g, j) {
    let m = 1;
    if (a(j, "duo") && prochesDuo(g)) m *= 1.3;
    if (enrage(j)) m *= 1.15;
    return m;
  }
  const prochesDuo = (g) => !g.j[0].aTerre && !g.j[1].aTerre && Math.hypot(g.j[0].x - g.j[1].x, g.j[0].z - g.j[1].z) < 4;
  function plusProcheZ(g, p, portee, voir, prefYaw) {
    let m = null, ms = 1e9;
    for (const e of g.z) {
      if (e.st === "sol") continue;
      const d = Math.hypot(e.x - p.x, e.z - p.z) - e.r;
      if (d > portee) continue;
      if (voir && !g.terrain.voit(p.x, p.z, e.x, e.z)) continue;
      let s = d;
      if (prefYaw !== undefined) { const face = ((e.x - p.x) * Math.sin(prefYaw) + (e.z - p.z) * Math.cos(prefYaw)) / (d + e.r || 1); s += (1 - face) * 1.6; }
      if (s < ms) { ms = s; m = e; }
    }
    return m;
  }
  function attaquer(g, j) {
    const p = g.j[j], ar = arme(j), vif = enrage(j) ? 0.65 : 1, mult = multDegats(g, j);
    const sac = ZR.run.sac;
    // tir : s'il y a des munitions et une cible à distance
    if (ar.feu && sac.munitions > 0) {
      const portee = ar.feu === "pompe" ? 7.5 : 12.5;
      const contact = plusProcheZ(g, p, ar.feu === "pompe" ? 0 : 1.15, false);
      const c = !contact && plusProcheZ(g, p, portee, true, p.yaw);
      if (c) {
        p.yaw = Math.atan2(c.x - p.x, c.z - p.z);
        sac.munitions--;
        p.att = 0.28; p.attT = 0.28; p.cd = (ar.feu === "pompe" ? 0.85 : 0.75) * vif;
        const dx = Math.sin(p.yaw), dz = Math.cos(p.yaw);
        if (ar.feu === "pompe") {
          son("pompe_tir", p.x, p.z); secousse(0.65); fx("vibrer", { j, m: 60 });
          fx("pd_tir", { x: ZR.arr(p.x), z: ZR.arr(p.z), yaw: ZR.arr(p.yaw), k: 1 });
          bruit(g, p.x, p.z, 19, { joueur: j }, true, 0xff7040);
          let n = 0;
          for (const e of g.z.slice()) {
            const ex = e.x - p.x, ez = e.z - p.z, d = Math.hypot(ex, ez) || 0.1;
            if (d > 8 || (ex * dx + ez * dz) / d < (d < 2 ? 0.4 : 0.82) || !g.terrain.voit(p.x, p.z, e.x, e.z)) continue;
            if (frapper(g, e, lerp(95, 38, d / 8) * mult, j, 11, ex / d, ez / d)) n++;
          }
          if (n >= 3) { fx("ralenti", { duree: 0.6, facteur: 0.25 }); texte(p.x + dx * 3, p.z + dz * 3, n === 3 ? "TRIPLÉ !" : "BOUCHERIE ×" + n, "combo", 2.6); }
        } else {
          son("arbalete", p.x, p.z);
          const d = Math.hypot(c.x - p.x, c.z - p.z);
          fx("pd_tir", { x: ZR.arr(p.x), z: ZR.arr(p.z), x2: ZR.arr(c.x), z2: ZR.arr(c.z), k: 2 });
          bruit(g, c.x, c.z, 2, {}, false);
          const surprise = c.al < 2;
          if (surprise) texte(c.x, c.z, "EN SILENCE", "gain", 2.6);
          frapper(g, c, (surprise ? 110 : 62) * mult, j, 4, (c.x - p.x) / (d || 1), (c.z - p.z) / (d || 1));
        }
        return;
      }
    }
    // corps à corps
    const batte = ar.melee === "batte";
    const portee = batte ? 1.75 : ar.melee === "machette" ? 1.4 : 1.25;
    const c = plusProcheZ(g, p, portee + 0.65, false, p.yaw);
    if (c) p.yaw = Math.atan2(c.x - p.x, c.z - p.z);
    p.att = 0.24; p.attT = 0.24;
    p.cd = (batte ? 0.58 : ar.melee === "machette" ? 0.44 : 0.38) * vif;
    const dx = Math.sin(p.yaw), dz = Math.cos(p.yaw);
    son("coup", p.x, p.z);
    fx("pd_coup", { x: ZR.arr(p.x), z: ZR.arr(p.z), yaw: ZR.arr(p.yaw), k: batte ? 1 : ar.melee === "machette" ? 2 : 0 });
    let touches = 0, morts = 0;
    for (const e of g.z.slice()) {
      const ex = e.x - p.x, ez = e.z - p.z, d = Math.hypot(ex, ez) || 0.1;
      if (d > portee + e.r || (ex * dx + ez * dz) / d < (batte ? -0.35 : 0.3) || !g.terrain.voit(p.x, p.z, e.x, e.z)) continue;
      // de dos et sans être repéré : exécution silencieuse
      const surprise = e.al === 0 && p.discret && e.t !== "bloc";
      let dmg = (batte ? 24 : ar.melee === "machette" ? 40 : 21) * mult * (0.9 + g.R() * 0.2);
      if (surprise) { dmg *= 3; texte(e.x, e.z, "PAR SURPRISE", "gain", 2.5); }
      touches++;
      if (frapper(g, e, dmg, j, batte ? 12 : 5, ex / d, ez / d)) morts++;
    }
    if (touches) {
      son("touche", p.x, p.z); secousse(batte ? 0.34 : 0.16); fx("vibrer", { j, m: 18 });
      bruit(g, p.x, p.z, a(j, "silencieux") ? 1.2 : 3.6, {}, false);
      if (morts >= 3) { fx("ralenti", { duree: 0.55, facteur: 0.25 }); texte(p.x, p.z, "TRIPLÉ !", "combo", 2.8); }
    }
    // taper une voiture déclenche son alarme : la diversion la plus simple du monde
    for (let i = 0; i < g.L.alarmes.length; i++) {
      const al = g.L.alarmes[i];
      if (distRect(p.x + dx * 0.9, p.z + dz * 0.9, al) < 0.4) declencherAlarme(g, i);
    }
    if (g.def.coupObjet) g.def.coupObjet(g, j, p.x + dx * 0.9, p.z + dz * 0.9);
  }

  // ------------------------------------------------------------ leurre et cocktail
  function lancer(g, j, en) {
    const p = g.j[j], sac = ZR.run.sac;
    if (p.cdC > 0) return;
    if (sac.leurres <= 0) { texte(p.x, p.z, "Plus de leurre", "alerte"); p.cdC = 0.8; return; }
    sac.leurres--; p.cdC = 1.4; p.att = 0.24; p.attT = 0.24;
    const cocktail = a(j, "artificier");
    const m = Math.hypot(en.x, en.y);
    const yaw = m > 0.25 ? Math.atan2(en.x, en.y) : p.yaw;
    let d = cocktail ? 5.5 : (g.def.porteeLeurre || 8.5);
    if (cocktail) { const c = plusProcheZ(g, p, 9, true, yaw); if (c) { d = Math.max(2.5, Math.hypot(c.x - p.x, c.z - p.z)); p.yaw = Math.atan2(c.x - p.x, c.z - p.z); } else p.yaw = yaw; }
    else p.yaw = yaw;
    const b = g.L.bornes;
    const tx = clamp(p.x + Math.sin(p.yaw) * d, b.x0 + 1, b.x1 - 1), tz = clamp(p.z + Math.cos(p.yaw) * d, b.z0 + 1, b.z1 - 1);
    g.lancers.push({ x: tx, z: tz, x0: p.x, z0: p.z, vol: 0.6, t: cocktail ? 0 : 7.5, cocktail, bip: 0, id: (g.numL = (g.numL || 0) + 1) });
    son("clic", p.x, p.z);
  }
  function exploser(g, x, z, r, dmgZ, dmgJ) {
    son("explosion", x, z); secousse(1.1); fx("ralenti", { duree: 0.6, facteur: 0.3 }); fx("pd_boum", { x: ZR.arr(x), z: ZR.arr(z), r });
    let n = 0;
    for (const e of g.z.slice()) {
      const d = Math.hypot(e.x - x, e.z - z);
      if (d < r + e.r) { const q = d || 1; if (frapper(g, e, dmgZ * (d < r * 0.6 ? 1 : 0.7), -1, 14, (e.x - x) / q, (e.z - z) / q)) n++; }
    }
    for (let j = 0; j < 2; j++) { const p = g.j[j], d = Math.hypot(p.x - x, p.z - z); if (d < r && dmgJ) blesserJoueur(g, j, dmgJ * (1 - d / r * 0.5), { x, z }, 9, "boum"); }
    if (n >= 3) texte(x, z, "×" + n + " D'UN COUP !", "combo", 3);
    bruit(g, x, z, 16, {}, true, 0xff7040);
    return n;
  }
  function majDangers(g, dt) {
    for (let i = g.lancers.length - 1; i >= 0; i--) {
      const l = g.lancers[i];
      if (l.vol > 0) {
        l.vol -= dt;
        if (l.vol <= 0) {
          if (l.cocktail) {
            g.lancers.splice(i, 1);
            g.feux.push({ x: l.x, z: l.z, r: 2.7, t: 5.5, tic: 0 });
            son("feu", l.x, l.z); secousse(0.5); fx("pd_boum", { x: ZR.arr(l.x), z: ZR.arr(l.z), r: 2.4 });
            bruit(g, l.x, l.z, 8, {}, true, 0xff7040);
          } else { texte(l.x, l.z, "DRRRING !", "gros", 1.4); if (g.def.leurrePose) g.def.leurrePose(g, l); }
        }
        continue;
      }
      l.t -= dt; l.bip -= dt;
      if (l.bip <= 0) { l.bip = 0.75; bruit(g, l.x, l.z, 15, { leurre: 1.6 }, true, 0x60d0ff); son("alarme", l.x, l.z, { vol: 0.4, ton: 1.6 }); }
      if (l.t <= 0) g.lancers.splice(i, 1);
    }
    for (let i = g.alarmes.length - 1; i >= 0; i--) {
      const s = g.alarmes[i];
      if (!s || s.t <= 0) continue;
      s.t -= dt; s.bip -= dt;
      const al = g.L.alarmes[i];
      if (s.bip <= 0) { s.bip = s.klaxon ? 1.0 : 1.3; son(s.klaxon ? "klaxon" : "alarme", al.x, al.z); bruit(g, al.x, al.z, 17, { leurre: 2.4 }, true, 0xffa020); }
    }
    if (g.diversionT > 0) g.diversionT -= dt;
    for (let i = g.feux.length - 1; i >= 0; i--) {
      const f = g.feux[i]; f.t -= dt; f.tic -= dt;
      if (f.tic <= 0) {
        f.tic = 0.4;
        for (const e of g.z.slice()) if (Math.hypot(e.x - f.x, e.z - f.z) < f.r + e.r * 0.5) { e.al = Math.max(e.al, 1); frapper(g, e, 15, -1, 0, 0, 0); }
        for (let j = 0; j < 2; j++) { const p = g.j[j]; if (Math.hypot(p.x - f.x, p.z - f.z) < f.r * 0.7) blesserJoueur(g, j, 4, null, 0, "feu"); }
      }
      if (f.t <= 0) g.feux.splice(i, 1);
    }
    for (let i = g.spores.length - 1; i >= 0; i--) {
      const s = g.spores[i];
      if (s.vol > 0) { s.vol -= dt; if (s.vol <= 0) { for (let j = 0; j < 2; j++) if (Math.hypot(g.j[j].x - s.x, g.j[j].z - s.z) < s.r) blesserJoueur(g, j, 9, null, 0, "souffleur"); } continue; }
      s.t -= dt;
      for (let j = 0; j < 2; j++) {
        const p = g.j[j];
        if (Math.hypot(p.x - s.x, p.z - s.z) < s.r) { p.tox = (p.tox || 0) + dt; if (p.tox > 0.65) { p.tox = 0; p.inv = 0; blesserJoueur(g, j, 4, null, 0, "souffleur"); } }
      }
      if (s.t <= 0) g.spores.splice(i, 1);
    }
  }

  // ------------------------------------------------------------ actions du bouton A (communes aux deux téléphones)
  function croise(ax, az, bx, bz, m) {
    let t0 = 0, t1 = 1;
    for (let axe = 0; axe < 2; axe++) {
      const o = axe ? az : ax, d = (axe ? bz : bx) - o, lo = axe ? m.z0 : m.x0, hi = axe ? m.z1 : m.x1;
      if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) return false; continue; }
      let u = (lo - o) / d, v = (hi - o) / d; if (u > v) { const w = u; u = v; v = w; }
      if (u > t0) t0 = u; if (v < t1) t1 = v;
      if (t0 > t1) return false;
    }
    return true;
  }
  // pas à travers une cloison
  function accessible(g, x, z, c) {
    const qx = clamp(x, c.x - (c.rx || 0) / 2, c.x + (c.rx || 0) / 2), qz = clamp(z, c.z - (c.rz || 0) / 2, c.z + (c.rz || 0) / 2);
    for (const m of g.L.fragiles) if (m.actif && croise(x, z, qx, qz, m)) return false;
    return true;
  }
  // où se tenir pour atteindre une cible : un côté dégagé, le plus proche
  function approche(g, p, c) {
    let m = null, md = 1e9;
    const ex = (c.rx || 0) / 2 + 0.62, ez = (c.rz || 0) / 2 + 0.62;
    for (const [x, z] of [[0, ez], [0, -ez], [ex, 0], [-ex, 0], [ex * 0.8, ez * 0.8], [-ex * 0.8, ez * 0.8], [ex * 0.8, -ez * 0.8], [-ex * 0.8, -ez * 0.8]]) {
      const q = { x: c.x + x, z: c.z + z };
      if (!g.terrain.estLibre(q.x, q.z) || !accessible(g, q.x, q.z, c)) continue;
      const d = Math.hypot(q.x - p.x, q.z - p.z) + (x && z ? 0.6 : 0);
      if (d < md) { md = d; m = q; }
    }
    return m || c;
  }
  function cibles(g, j) {
    const l = [], p = g.j[j], q = g.j[1 - j];
    if (p.aTerre) return l;
    if (q.aTerre) l.push({ k: "releve", id: "r" + (1 - j), x: q.x, z: q.z, rx: 0, rz: 0, portee: 1.7, dur: 3, prio: 10, txt: "Relever", barre: "Tiens bon…" });
    if (g.def.cibles) g.def.cibles(g, j, l);
    return l;
  }
  function meilleureCible(g, j) {
    const p = g.j[j];
    let m = null, ms = -1e9;
    for (const c of cibles(g, j)) {
      const d = distRect(p.x, p.z, c);
      if (d > (c.portee || 1.15) || !accessible(g, p.x, p.z, c)) continue;
      const s = c.prio * 10 - d;
      if (s > ms) { ms = s; m = c; }
    }
    return m;
  }
  function majAction(g, j, en, dt) {
    const p = g.j[j];
    const c = p.aTerre ? null : meilleureCible(g, j);
    p.act = c ? c.id : "";
    p.prog = c ? (g.prog[c.id] || 0) : 0;
    if (!c || !en.a) return;
    p.yaw = ZR.angle(p.yaw, Math.atan2(c.x - p.x, c.z - p.z), Math.min(1, dt * 12));
    if (c.k === "releve") {
      const v = a(j, "secouriste") ? 2 : 1;
      g.prog[c.id] = (g.prog[c.id] || 0) + dt * v / c.dur;
      p.prog = g.prog[c.id];
      if (g.prog[c.id] >= 1) { delete g.prog[c.id]; relever(g, 1 - j, j); }
      return;
    }
    if (c.continu) { g.def.tenir(g, j, c, dt); p.prog = g.prog[c.id] || 0; return; }
    let v = 1;
    if (c.fouille) { if (a(j, "fouineur")) v *= 2; if (diversion(g)) v *= 1.75; }
    const avant = g.prog[c.id] || 0;
    g.prog[c.id] = avant + dt * v / c.dur;
    p.prog = g.prog[c.id];
    if (c.son && Math.floor(avant * c.dur / 0.7) !== Math.floor(g.prog[c.id] * c.dur / 0.7)) {
      son(c.son, c.x, c.z);
      bruit(g, c.x, c.z, c.bruit === undefined ? 2 : c.bruit * (a(j, "silencieux") ? 0.4 : 1), {}, false);
      if (c.eclats) eclat(c.x, 1, c.z, 6, c.eclats, { vitesse: 2 });
    }
    if (g.prog[c.id] >= 1) { delete g.prog[c.id]; p.prog = 0; p.act = ""; g.def.agir(g, j, c); }
  }

  // ------------------------------------------------------------ simulation (hôte)
  function simuler(g, dt) {
    if (g.fini) return;
    g.t += dt;
    for (let i = g.differe.length - 1; i >= 0; i--) { const d = g.differe[i]; d.t -= dt; if (d.t <= 0) { g.differe.splice(i, 1); d.f(); } }
    g.bruit = Math.max(0, g.bruit - dt * 0.7);
    for (let j = 0; j < 2; j++) {
      const p = g.j[j], en = ZR.entrees[j], r = joueurRun(j);
      if (p.att > 0) p.att -= dt;
      if (p.cd > 0) p.cd -= dt;
      if (p.cdC > 0) p.cdC -= dt;
      if (p.inv > 0) p.inv -= dt;
      if (p.serieT > 0) p.serieT -= dt;
      if (!p.aTerre && r.pv <= 0) { p.aTerre = true; }
      deplacer(g, j, en, dt);
      // l'invité prédit sa position : on l'adopte si elle est plausible
      if (j === 1 && ZR.role === "hote" && en.pos && !p.aTerre && !p.kbx && !p.kbz && !g.fige && Math.hypot(en.pos.x - p.x, en.pos.z - p.z) < 2.2) {
        p.x = en.pos.x; p.z = en.pos.z; if (p.att <= 0) p.yaw = en.pos.yaw; g.terrain.pousser(p, 0.34);
      }
      // vitesse réelle (aussi quand la position vient de l'invité)
      if (j === 1 && ZR.role === "hote") p.vit = Math.min(6, lerp(p.vit, Math.hypot(p.x - p.sx, p.z - p.sz) / Math.max(dt, 0.001), 0.5));
      p.sx = p.x; p.sz = p.z;
      const m = Math.hypot(en.x, en.y);
      p.discret = !p.aTerre && m < 0.72 && p.att <= 0;
      const neufB = ZR.appui(j, "b"), neufC = ZR.appui(j, "c");
      const c = en.c && !p.cAvant; p.cAvant = en.c;
      if (!p.aTerre && !g.fige) {
        if ((en.b || neufB) && p.cd <= 0) attaquer(g, j);
        if (neufC || c) lancer(g, j, en);
        majAction(g, j, en, dt);
      } else { p.act = ""; p.prog = 0; }
      // la course s'entend
      if (p.vit > 3.2 && !p.aTerre) {
        p.pas -= dt;
        if (p.pas <= 0) {
          p.pas = 0.55;
          const rb = a(j, "silencieux") ? 2.2 : 6.2;
          bruit(g, p.x, p.z, rb, {}, true, 0xd8e0ff);
          son("pas", p.x, p.z);
        }
      }
      // dos à dos : la vie remonte près de l'ami
      if (a(j, "duo") && !p.aTerre && prochesDuo(g) && r.pv < r.pvMax) {
        p.regen = (p.regen || 0) + dt;
        if (p.regen > 0.6) { p.regen = 0; r.pv = Math.min(r.pvMax, r.pv + 2); eclat(p.x, 1.2, p.z, 3, 0x70ffc0, { vitesse: 0.8, haut: 2.5, gravite: 1 }); }
      }
    }
    if (g.fini) return;
    // un relèvement interrompu retombe doucement
    for (const k in g.prog) if (k[0] === "r" && !g.j.some((p, j) => p.act === k && ZR.entrees[j].a)) { g.prog[k] -= dt * 0.25; if (g.prog[k] <= 0) delete g.prog[k]; }
    majDangers(g, dt);
    g.vus = g.def.vision ? g.def.vision(g) : g.j;
    for (const e of g.z.slice()) {
      if (e.mort) continue;
      if (e.pilote) e.pilote(e, dt, g);
      else Z.maj(e, dt, g.contexte);
    }
    Z.separer(g.z, g.terrain);
    g.def.maj(g, dt);
    if (g !== G || g.fini) return;
    if (g.j[0].aTerre && g.j[1].aTerre) {
      g.finT += dt;
      if (g.finT > 1.8) { g.fini = true; ZR.partie.defaite(g.def.cause(g)); }
    } else g.finT = 0;
  }

  // ------------------------------------------------------------ synchro compacte
  const r10 = (v) => Math.round(v * 10);
  function etat(g) {
    const s = {
      j: g.j.map(p => [ZR.arr(p.x), ZR.arr(p.z), ZR.arr(p.yaw), ZR.arr(p.vit), ZR.arr(Math.max(0, p.att)), (p.aTerre ? 1 : 0) | (p.discret ? 2 : 0) | (p.cache ? 4 : 0), ZR.arr(Math.min(1, p.prog)), p.act]),
      z: g.z.map(e => {
        const st = e.att > 0 && !e.st ? 8 : Math.max(0, ST.indexOf(e.st));
        const l = [e.id, NOM_T.indexOf(e.t), r10(e.x), r10(e.z), r10(e.yaw % 6.2832), st, e.al | (e.tou > 0 ? 4 : 0) | (e.bouee ? 8 : 0), r10(e.vit)];
        if (e.st === "prepare") l.push(r10(e.dx), r10(e.dz));
        else if (e.st === "gonfle" && e.vise) l.push(r10(e.vise.x), r10(e.vise.z));
        return l;
      }),
      h: ZR.arr(g.heure), t: ZR.arr(g.t), br: ZR.arr(g.bruit), f: (g.nuit ? 1 : 0) | (g.fige ? 2 : 0) | (diversion(g) ? 4 : 0),
    };
    if (g.cass.length) s.m = g.cass;
    if (g.spores.length) s.sp = g.spores.map(o => [r10(o.x), r10(o.z), r10(o.t), r10(Math.max(0, o.vol)), r10(o.de.x), r10(o.de.z)]);
    if (g.feux.length) s.fe = g.feux.map(o => [r10(o.x), r10(o.z), r10(o.t)]);
    if (g.lancers.length) s.la = g.lancers.map(o => [o.id, r10(o.x), r10(o.z), r10(o.x0), r10(o.z0), ZR.arr(Math.max(0, o.vol)), o.cocktail ? 1 : 0]);
    const al = []; g.alarmes.forEach((o, i) => { if (o && o.t > 0) al.push(i); });
    if (al.length) s.al = al;
    s.x = g.def.ecrire(g);
    return s;
  }
  function recevoir(g, s) {
    s.j.forEach((l, j) => {
      const p = g.j[j];
      const [x, z, yaw, vit, att, fl, prog, act] = l;
      p.aTerre = !!(fl & 1); p.cache = !!(fl & 4); p.act = act; p.prog = prog;
      if (att > p.att + 0.05) { p.att = att; p.attT = att; }
      if (j === ZR.moi) {
        p.hx = x; p.hz = z;
        if (Math.hypot(x - p.x, z - p.z) > 2.4 || p.aTerre || !g.recu) { p.x = x; p.z = z; }
        if (att > 0.1 || p.aTerre) p.yaw = yaw;
      } else {
        p.hx = x; p.hz = z; p.hyaw = yaw; p.vit = vit; p.discret = !!(fl & 2);
        if (!g.recu) { p.x = x; p.z = z; p.yaw = yaw; }
      }
    });
    const vus = new Set();
    const anciens = new Map(g.z.map(e => [e.id, e]));
    g.z = s.z.map(l => {
      const [id, ti, x, z, yaw, st, al, vit, u, v] = l;
      let e = anciens.get(id);
      if (!e) e = { id, t: NOM_T[ti], x: x / 10, z: z / 10, yaw: yaw / 10, r: Z.TYPES[NOM_T[ti]].r, k: 0 };
      e.tx = x / 10; e.tz = z / 10; e.tyaw = yaw / 10; e.vit = vit / 10;
      const nom = ST[st];
      if (nom !== e.stR) e.k = nom === "mord" ? 0.55 : 1.2;
      e.stR = nom; e.st = nom === "mord" ? "" : nom; e.att = nom === "mord" ? Math.max(0.05, e.k) : 0;
      e.al = al & 3; e.tou = al & 4 ? 0.1 : 0; e.bouee = !!(al & 8);
      if (nom === "prepare") { e.dx = u / 10; e.dz = v / 10; }
      if (nom === "gonfle" && u !== undefined) e.vise = { x: u / 10, z: v / 10 };
      vus.add(id);
      return e;
    });
    g.heure = s.h; g.t = s.t; g.bruit = s.br;
    g.nuit = !!(s.f & 1); g.fige = !!(s.f & 2); g.divR = !!(s.f & 4);
    let change = false;
    for (const n of s.m || []) {
      const m = g.L.fragiles[n];
      if (m && m.actif) { m.actif = false; cacherMur(g, m); change = true; }
    }
    if (change) g.terrain.recalculer();
    g.spores = (s.sp || []).map(l => ({ x: l[0] / 10, z: l[1] / 10, r: 1.9, t: l[2] / 10, vol: l[3] / 10, de: { x: l[4] / 10, z: l[5] / 10 } }));
    g.feux = (s.fe || []).map(l => ({ x: l[0] / 10, z: l[1] / 10, r: 2.7, t: l[2] / 10 }));
    g.lancers = (s.la || []).map(l => ({ id: l[0], x: l[1] / 10, z: l[2] / 10, x0: l[3] / 10, z0: l[4] / 10, vol: l[5], cocktail: !!l[6] }));
    g.alarmes = [];
    for (const i of s.al || []) g.alarmes[i] = { t: 1 };
    g.def.lire(g, s.x);
    g.recu = true;
  }

  // ------------------------------------------------------------ affichage
  const VUES_T = {};
  function vueZ(g, e) {
    let v = g.vues.get(e.id);
    if (v) return v;
    const cle = e.t + (e.bouee ? "+b" : "");
    const res = g.reserve[cle] || (g.reserve[cle] = []);
    v = res.pop();
    if (!v) {
      v = E().zombie(e.t);
      v.cle = cle;
      v.signe = E().signe(v.g, e.t === "bloc" ? 3.9 : 2.8);
      if (e.bouee) bouee(v);
      if (e.t === "bloc") {
        const T = E().T;
        const m = new T.Mesh(new T.PlaneGeometry(1.7, 11), new T.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0.35, depthWrite: false }));
        m.rotation.x = -Math.PI / 2; m.position.set(0, 0.08, 5.5);
        const pivot = new T.Group(); pivot.add(m); E().monde.add(pivot); pivot.visible = false; v.charge = pivot;
      }
    }
    v.g.visible = true;
    g.vues.set(e.id, v);
    return v;
  }
  function bouee(v) {
    const T = E().T;
    const tore = E().mesh(new T.TorusGeometry(0.52, 0.2, 8, 20), E().M(0xffd020, { emissive: 0x553c00 }), 0, 0.78, 0, v.g);
    tore.rotation.x = Math.PI / 2;
    E().mesh(new T.SphereGeometry(0.23, 10, 8), E().M(0xffd020, { emissive: 0x553c00 }), 0, 1.08, 0.58, v.g);
    E().boite(0.22, 0.09, 0.22, E().M(0xff7010, { emissive: 0x401800 }), 0, 1.03, 0.82, v.g);
    for (const s of [-0.1, 0.1]) E().boite(0.07, 0.07, 0.05, E().M(0x101010), s, 1.17, 0.78, v.g);
  }
  function rendreVue(g, id, v) {
    g.vues.delete(id);
    v.g.visible = false; v.g.position.set(0, -20, 0);
    if (v.charge) v.charge.visible = false;
    (g.reserve[v.cle] || (g.reserve[v.cle] = [])).push(v);
  }

  function dessinerZombies(g, dt) {
    const invite = !ZR.hote;
    const presents = new Set();
    for (const e of g.z) {
      presents.add(e.id);
      if (invite && e.tx !== undefined) {
        const k = 1 - Math.exp(-14 * dt);
        if (Math.hypot(e.tx - e.x, e.tz - e.z) > 3) { e.x = e.tx; e.z = e.tz; } else { e.x += (e.tx - e.x) * k; e.z += (e.tz - e.z) * k; }
        e.yaw = ZR.angle(e.yaw, e.tyaw, k);
        if (e.att > 0) { e.k -= dt; e.att = Math.max(0.01, e.k); } else if (e.st) e.k -= dt;
      }
      const v = vueZ(g, e);
      v.maj(dt, { x: e.x, z: e.z, yaw: e.yaw, vit: e.vit, attaque: e.att > 0 ? clamp(1 - e.att / 0.55, 0.01, 1) : 0, alerte: e.st === "etourdi" ? 0 : e.al, touche: e.tou });
      v.g.scale.set(1, 1, 1); v.g.position.y = 0;
      if (e.st === "sol") { v.g.scale.set(1.25, 0.24, 1); v.signe(null); }
      else if (e.st === "etourdi") v.signe(Math.floor(g.t * 6) % 2 ? "✶" : "✸", "#ffe050");
      else if (e.st === "gonfle") { const s = 1 + 0.35 * clamp(1 - (e.k || 0) / 1.25, 0, 1) + Math.sin(g.t * 30) * 0.05; v.g.scale.set(s, s, s); v.signe("☣", "#b8f040"); }
      else if (e.st === "prepare") { v.g.position.x += Math.sin(g.t * 55) * 0.09; v.signe("⚠", "#ff5040"); }
      else if (e.st === "cri") { v.g.position.y = Math.abs(Math.sin(g.t * 22)) * 0.2; v.signe("!!", "#ff5040"); }
      else v.signe(null);
      if (v.charge) {
        v.charge.visible = e.st === "prepare";
        if (e.st === "prepare") { v.charge.position.set(e.x, 0, e.z); v.charge.rotation.y = Math.atan2(e.dx, e.dz); v.charge.children[0].material.opacity = 0.22 + 0.2 * Math.abs(Math.sin(g.t * 12)); }
      }
      if (e.st === "charge" && Math.random() < dt * 30) E().eclat(e.x, 0.2, e.z, { n: 3, couleur: 0x9a8a70, vitesse: 1.5, haut: 1.5 });
    }
    for (const [id, v] of g.vues) if (!presents.has(id)) rendreVue(g, id, v);
  }

  // petits objets réutilisés : disques de feu et de spores, projectiles
  function reserveObjets(g, nom, n, creer) {
    const l = g[nom] || (g[nom] = []);
    while (l.length < n) l.push(creer());
    l.forEach((o, i) => { o.visible = i < n; });
    return l;
  }
  function disque(couleur, op) {
    const T = E().T;
    const m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: E().TEX_LUEUR, color: couleur, transparent: true, opacity: op, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.y = 0.1; m.renderOrder = 3; E().monde.add(m); return m;
  }
  function dessinerDangers(g, dt) {
    const T = E().T;
    const sp = reserveObjets(g, "oSpores", g.spores.length, () => { const gr = new T.Group(); E().monde.add(gr); const d = disque(0x9ae020, 0.85); gr.add(d); const r = E().anneau(0xc8ff40, 1, gr, 0.85); gr.userData = { d, r }; const b = E().mesh(new T.SphereGeometry(0.25, 8, 6), new T.MeshBasicMaterial({ color: 0xb8f040 }), 0, 0, 0, gr, false); gr.userData.b = b; return gr; });
    g.spores.forEach((s, i) => {
      const o = sp[i]; o.position.set(s.x, 0, s.z);
      const vol = s.vol > 0;
      o.userData.r.scale.set(s.r, s.r, 1);
      o.userData.d.visible = !vol; o.userData.d.scale.set(s.r * 3, s.r * 3, 1); o.userData.d.material.opacity = Math.min(0.75, s.t * 0.4);
      const b = o.userData.b; b.visible = vol;
      if (vol) { const k = clamp(1 - s.vol / 0.45, 0, 1); b.position.set((s.de.x - s.x) * (1 - k), 1.3 + Math.sin(k * Math.PI) * 2, (s.de.z - s.z) * (1 - k)); }
      else if (Math.random() < dt * 22) E().eclat(s.x + (Math.random() - 0.5) * s.r * 1.6, 0.3, s.z + (Math.random() - 0.5) * s.r * 1.6, { n: 1, couleur: 0xb8f040, vitesse: 0.3, haut: 1.4, gravite: -0.5, vie: 1.1 });
    });
    const fe = reserveObjets(g, "oFeux", g.feux.length, () => disque(0xff7010, 0.85));
    g.feux.forEach((f, i) => {
      const o = fe[i]; o.position.set(f.x, 0.11, f.z);
      const s = f.r * 2.7 * (1 + Math.sin(g.t * 17 + i) * 0.07); o.scale.set(s, s, 1); o.material.blending = T.AdditiveBlending; o.material.opacity = Math.min(0.9, f.t * 0.6);
      for (let k = 0; k < 2; k++) if (Math.random() < dt * 30) { const an = Math.random() * 6.3, q = Math.sqrt(Math.random()) * f.r; E().eclat(f.x + Math.cos(an) * q, 0.2, f.z + Math.sin(an) * q, { n: 2, couleur: Math.random() < 0.5 ? 0xffd040 : 0xff5010, vitesse: 0.5, haut: 3.2, gravite: -1, vie: 0.6 }); }
    });
    const la = reserveObjets(g, "oLancers", g.lancers.length, () => {
      const gr = new T.Group(); E().monde.add(gr);
      const s = E().dessin("butin_4", 0.38, gr);
      const h = disque(0x50c8ff, 0.6); gr.add(h); gr.userData = { s, h };
      return gr;
    });
    g.lancers.forEach((l, i) => {
      const o = la[i];
      if (l.vol > 0) {
        if (!ZR.hote) l.vol -= dt;
        const k = clamp(1 - l.vol / 0.6, 0, 1);
        o.position.set(lerp(l.x0, l.x, k), 0.6 + Math.sin(k * Math.PI) * 2.6, lerp(l.z0, l.z, k));
        o.userData.h.visible = false;
      } else {
        o.position.set(l.x, Math.abs(Math.sin(g.t * 14)) * 0.18, l.z);
        o.userData.h.visible = true; o.userData.h.position.y = 0.1 - o.position.y; const s = 2.4 + Math.sin(g.t * 12) * 0.8; o.userData.h.scale.set(s, s, 1);
      }
    });
    // voitures en alarme : feux et halo qui clignotent
    g.L.alarmes.forEach((al, i) => {
      const on = g.alarmes[i] && g.alarmes[i].t > 0, k = on && Math.floor(g.t * 5) % 2 === 0;
      al.halo.material.opacity = k ? 0.55 : 0;
      al.feux.forEach(f => f.material.color.setHex(k ? 0xffc040 : 0x5a3000));
    });
  }

  function dessiner(g, dt) {
    const E_ = E(), moi = ZR.moi;
    if (!ZR.hote) {
      // prédiction : je bouge tout de suite, l'hôte corrige en douceur
      const p = g.j[moi];
      g.vus = g.j;
      deplacer(g, moi, ZR.entrees[moi], dt);
      const m = Math.hypot(ZR.entrees[moi].x, ZR.entrees[moi].y);
      p.discret = !p.aTerre && m < 0.72 && p.att <= 0;
      if (p.hx !== undefined && !p.aTerre && m < 0.08) { p.x = ZR.suivre(p.x, p.hx, 2.5, dt); p.z = ZR.suivre(p.z, p.hz, 2.5, dt); }
      ZR.monPos = { x: ZR.arr(p.x), z: ZR.arr(p.z), yaw: ZR.arr(p.yaw) };
      const q = g.j[1 - moi];
      if (q.hx !== undefined) { q.x = ZR.suivre(q.x, q.hx, 12, dt); q.z = ZR.suivre(q.z, q.hz, 12, dt); q.yaw = ZR.angle(q.yaw, q.hyaw, 1 - Math.exp(-12 * dt)); }
      for (const k of g.j) if (k.att > 0) k.att -= dt;
      for (const s of g.spores) { if (s.vol > 0) s.vol -= dt; else s.t -= dt; }
    }
    for (let j = 0; j < 2; j++) {
      const p = g.j[j];
      g.vSurv[j].maj(dt, { x: p.x, z: p.z, yaw: p.yaw, vit: p.vit, attaque: p.att > 0 ? clamp(1 - p.att / (p.attT || 0.25), 0.01, 1) : 0, accroupi: p.cache || (p.discret && p.vit > 0.25), aTerre: p.aTerre });
      const t = g.torches[j]; t.position.set(p.x, 0.065, p.z); t.material.opacity = 0.05 + E_.nuit * 0.2;
      if (enrage(j) && !p.aTerre && Math.random() < dt * 14) E_.eclat(p.x, 0.9, p.z, { n: 1, couleur: 0xff3820, vitesse: 0.6, haut: 2, gravite: -1 });
      if (p.aTerre && Math.random() < dt * 5) E_.eclat(p.x, 0.3, p.z, { n: 1, couleur: 0xff4030, vitesse: 0.4, haut: 1.6, gravite: 1 });
    }
    const duo = (a(0, "duo") || a(1, "duo")) && prochesDuo(g);
    g.lien.visible = duo;
    if (duo) { g.lien.position.set((g.j[0].x + g.j[1].x) / 2, 0.075, (g.j[0].z + g.j[1].z) / 2); g.lien.material.opacity = 0.1 + 0.06 * Math.sin(g.t * 5); const s = (Math.hypot(g.j[0].x - g.j[1].x, g.j[0].z - g.j[1].z) / 2 + 0.8) / 4; g.lien.scale.set(s, s, 1); }
    dessinerZombies(g, dt);
    dessinerDangers(g, dt);
    E_.ambiance(g.heure);
    if (g.L.anims) g.L.anims.forEach(f => f(g.t));
    g.def.afficher(g, dt);
    camera(g, dt);
    hud(g);
  }
  function camera(g, dt) {
    const p = g.j[ZR.moi];
    const o = g.def.camera ? g.def.camera(g, p) : { x: p.x, z: p.z, h: 9.4, d: 8.4, avant: 1.1 };
    if (g.camera && g.camera.t > 0) { g.camera.t -= dt; ZR.moteur.viser(g.camera.x, g.camera.z, dt, { h: g.camera.h || 12, d: g.camera.d || 11, avant: 1, vitesse: 3 }); return; }
    ZR.moteur.viser(o.x, o.z, dt, o);
  }
  function hud(g) {
    const ui = ZR.ui, j = ZR.moi, p = g.j[j], run = ZR.run;
    if (!run) return;
    const [titre, detail] = g.def.objectif(g, j);
    ui.objectif(titre, detail);
    ui.chrono((g.nuit ? "🌙 " : "☀️ ") + ZR.partie.texteHeure(g.heure), g.def.chronoDanger && g.def.chronoDanger(g) ? "danger" : g.nuit ? "nuit" : "");
    ui.jauges(g.def.jauges(g, j));
    const c = p.aTerre ? null : meilleureCible(g, j);
    const ar = arme(j);
    const tir = ar.feu && run.sac.munitions > 0;
    const nomB = tir ? (ar.feu === "pompe" ? "Tirer" : "Viser") : ar.melee === "batte" ? "Batte" : ar.melee === "machette" ? "Trancher" : "Frapper";
    const cocktail = a(j, "artificier");
    ui.boutons(p.aTerre ? {} : {
      a: c ? { txt: c.txt, fort: true } : { txt: "Action", actif: false },
      b: tir ? { txt: nomB, n: run.sac.munitions } : { txt: nomB },
      c: { txt: cocktail ? "Cocktail" : "Leurre", n: run.sac.leurres, icone: cocktail ? "butin_2" : "butin_4", actif: run.sac.leurres > 0 },
    });
    if (p.aTerre) {
      const q = g.j[1 - j];
      ui.progres(q.act === "r" + j ? q.prog : 0, q.act === "r" + j && q.prog > 0 ? "On te relève…" : "À terre ! Ton ami doit venir");
    } else if (c && p.act === c.id && p.prog > 0.005) {
      ui.progres(p.prog, c.fouille && (ZR.hote ? diversion(g) : g.divR) ? "DIVERSION ! Fouille éclair" : c.barre);
    } else ui.progres(null);
    // flèches vers ce qui est hors de l'écran
    const reperes = [];
    const q = g.j[1 - j];
    if (q.aTerre) reperes.push({ x: q.x, z: q.z, txt: "RELÈVE-LE", couleur: "#ff5a4a", toujours: true });
    else reperes.push({ x: q.x, z: q.z, txt: "", couleur: j ? "#8fe06a" : "#ff9a5c" });
    if (!p.aTerre) g.def.reperes(g, j, reperes);
    ui.indicateurs(reperes);
  }

  // ------------------------------------------------------------ effets visibles sur les deux téléphones
  function surEffet(nom, f) { ZR.surFx(nom, (d) => { if (G && ZR.scene && ZR.scene.G === G) f(G, d); }); }
  surEffet("pd_cadavre", (g, d) => {
    const E_ = E(), t = E_.TYPES_Z[d.t] || E_.TYPES_Z.errant, r = Math.random() * 6.3;
    const t1 = E_.plat("taches_" + Math.floor(Math.random() * 4), d.x, d.z, 2.1 * t.H / 1.75, r);
    const t2 = E_.plat("cadavres_" + Math.floor(Math.random() * 3), d.x, d.z, 1.7 * t.H / 1.75, r);
    t2.material.color.setHex(t.teinte); t2.position.y = 0.055;
    g.cadavres.push([t1, t2]);
    if (g.cadavres.length > 22) for (const m of g.cadavres.shift()) { if (m.parent) m.parent.remove(m); m.geometry.dispose(); m.material.dispose(); }
  });
  // un objet temporaire qui s'efface tout seul
  function ephemere(mesh, duree, maj) {
    E().monde.add(mesh);
    let t = 0;
    const fin = E().surImage((dt) => {
      t += dt;
      const k = t / duree;
      if (maj) maj(k);
      if (k >= 1) { if (mesh.parent) mesh.parent.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); fin(); }
    });
  }
  const lumineux = (couleur, op) => new (E().T).MeshBasicMaterial({ color: couleur, transparent: true, opacity: op, blending: E().T.AdditiveBlending, depthWrite: false, side: E().T.DoubleSide });
  surEffet("pd_coup", (g, d) => {
    const T = E().T, large = d.k === 1 ? 4.2 : 2.4, r = d.k === 1 ? 1.9 : d.k === 2 ? 1.6 : 1.35;
    const m = new T.Mesh(new T.RingGeometry(r * 0.55, r, 20, 1, -Math.PI / 2 - large / 2, large), lumineux(d.k === 2 ? 0xbfe8ff : d.k === 1 ? 0xffd890 : 0xffffff, 0.55));
    m.rotation.set(-Math.PI / 2, 0, d.yaw);
    m.position.set(d.x, 0.75, d.z);
    ephemere(m, 0.18, (k) => { m.material.opacity = 0.55 * (1 - k); m.scale.setScalar(0.85 + k * 0.3); });
  });
  surEffet("pd_tir", (g, d) => {
    const T = E().T;
    if (d.k === 1) {
      const m = new T.Mesh(new T.CircleGeometry(7.5, 14, -Math.PI / 2 - 0.55, 1.1), lumineux(0xffb040, 0.55));
      m.rotation.set(-Math.PI / 2, 0, d.yaw); m.position.set(d.x, 0.7, d.z);
      ephemere(m, 0.16, (k) => { m.material.opacity = 0.55 * (1 - k); });
      E().eclat(d.x + Math.sin(d.yaw) * 0.8, 1, d.z + Math.cos(d.yaw) * 0.8, { n: 22, couleur: 0xffc050, vitesse: 5, haut: 1.5, vie: 0.35 });
    } else {
      const lx = d.x2 - d.x, lz = d.z2 - d.z, l = Math.hypot(lx, lz);
      const m = new T.Mesh(new T.BoxGeometry(0.06, 0.06, l), lumineux(0xffe8b0, 0.9));
      m.position.set(d.x + lx / 2, 1.05, d.z + lz / 2); m.rotation.y = Math.atan2(lx, lz);
      ephemere(m, 0.22, (k) => { m.material.opacity = 0.9 * (1 - k); });
    }
  });
  surEffet("pd_boum", (g, d) => {
    const T = E().T;
    const m = new T.Mesh(new T.SphereGeometry(1, 16, 10), lumineux(0xff8020, 0.85));
    m.position.set(d.x, 0.6, d.z);
    ephemere(m, 0.42, (k) => { m.scale.setScalar(0.4 + d.r * Math.sqrt(k)); m.material.opacity = 0.85 * (1 - k); });
    E().eclat(d.x, 0.8, d.z, { n: 60, couleur: 0xffa030, vitesse: 7, haut: 6, vie: 0.8 });
    E().eclat(d.x, 0.8, d.z, { n: 30, couleur: 0x302820, vitesse: 3, haut: 5, vie: 1.2 });
    E().plat("taches_6", d.x, d.z, d.r * 1.3, undefined, undefined, 0.75).material.color.setHex(0x202020);
  });

  // ------------------------------------------------------------ pilote automatique et compagnon
  // Remplit les entrées du joueur j. « meneur » va chercher les objectifs ; sinon il accompagne et protège.
  function cerveau(g, j, dt, en, meneur) {
    en.x = 0; en.y = 0; en.a = false; en.b = false; en.c = false;
    if (!g || !g.j[j] || g.fini) return;
    const p = g.j[j], q = g.j[1 - j], run = ZR.run;
    const m = g.cerveaux || (g.cerveaux = [{}, {}]);
    const s = m[j];
    if (p.aTerre || g.fige) return;
    s.c = (s.c || 0) - dt;
    const aller = (tx, tz, mag) => {
      const d = g.terrain.direction(p.x, p.z, tx, tz);
      // coincé contre un meuble : un pas de côté
      if (s.coince > 0) { s.coince -= dt; en.x = d.z * s.cote; en.y = -d.x * s.cote; return; }
      en.x = d.x * (mag || 1); en.y = d.z * (mag || 1);
      s.temps = (s.temps || 0) + dt;
      if (s.temps > 0.8) {
        if (s.ax !== undefined && Math.hypot(p.x - s.ax, p.z - s.az) < 0.45) { s.coince = 0.35 + Math.random() * 0.3; s.cote = Math.random() < 0.5 ? 1 : -1; }
        s.ax = p.x; s.az = p.z; s.temps = 0;
      }
    };
    const ar = arme(j);
    const tir = ar.feu && run.sac.munitions > 0;
    const proche = plusProcheZ(g, p, 20, false);
    const dProche = proche ? Math.hypot(proche.x - p.x, proche.z - p.z) - proche.r : 99;
    const menaces = g.z.filter(e => e.al === 2 && e.st !== "sol" && Math.hypot(e.x - p.x, e.z - p.z) < 7).length;
    // le leurre quand ça déborde
    if (menaces >= (g.def.seuilLeurre || 5) && run.sac.leurres > 0 && s.c <= 0 && !diversion(g)) {
      s.c = 9; en.c = true;
      let vx = p.x - proche.x, vz = p.z - proche.z; const l = Math.hypot(vx, vz) || 1;
      if (a(j, "artificier")) { vx = -vx; vz = -vz; }
      en.x = vx / l * 0.5; en.y = vz / l * 0.5;
    }
    // un Bloc prépare sa charge sur moi : pas de côté
    const bloc = g.z.find(e => (e.st === "prepare" || e.st === "charge") && Math.hypot(e.x - p.x, e.z - p.z) < 11);
    if (bloc) {
      const rx = p.x - bloc.x, rz = p.z - bloc.z;
      const lat = rx * bloc.dz - rz * bloc.dx, long = rx * bloc.dx + rz * bloc.dz;
      if (long > -0.5 && Math.abs(lat) < 1.8) { const c = lat >= 0 ? 1 : -1; en.x = bloc.dz * c; en.y = -bloc.dx * c; return; }
    }
    // dans des spores ou du feu : on sort
    const sale = g.spores.find(o => Math.hypot(o.x - p.x, o.z - p.z) < o.r + 0.3) || g.feux.find(o => Math.hypot(o.x - p.x, o.z - p.z) < o.r * 0.8);
    if (sale) { const l = Math.hypot(p.x - sale.x, p.z - sale.z) || 1; en.x = (p.x - sale.x) / l; en.y = (p.z - sale.z) / l; if (dProche < 1.2) en.b = true; return; }
    const portee = ar.melee === "batte" ? 1.5 : 1.15;
    if (dProche < portee && g.terrain.voit(p.x, p.z, proche.x, proche.z)) en.b = true;
    if (tir && dProche < (ar.feu === "pompe" ? 5 : 10) && dProche > 1 && proche.al > 0 && g.terrain.voit(p.x, p.z, proche.x, proche.z)) en.b = true;
    // relever passe avant tout
    if (q.aTerre) {
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      const gene = g.z.filter(e => e.st !== "sol" && Math.hypot(e.x - q.x, e.z - q.z) < 2.6).length;
      if (d > 1.35) { aller(q.x, q.z); return; }
      if (gene >= 3 || (dProche < 0.9 && proche.st !== "recul")) { en.b = true; return; }
      en.a = true; en.b = false; return;
    }
    // mal en point et entouré : on recule en frappant
    const pv = run.joueurs[j].pv / run.joueurs[j].pvMax;
    if (pv < 0.35 && menaces >= 2 && dProche < 3) {
      let vx = p.x - proche.x, vz = p.z - proche.z; const l = Math.hypot(vx, vz) || 1;
      vx = vx / l + (q.x - p.x) * 0.15; vz = vz / l + (q.z - p.z) * 0.15;
      aller(clamp(p.x + vx * 4, g.L.bornes.x0 + 1, g.L.bornes.x1 - 1), clamp(p.z + vz * 4, g.L.bornes.z0 + 1, g.L.bornes.z1 - 1));
      return;
    }
    // au contact : on finit le combat avant de continuer
    if (dProche < 2.1 && proche.al > 0 && g.terrain.voit(p.x, p.z, proche.x, proche.z)) {
      if (dProche > portee * 0.75) aller(proche.x, proche.z, 0.6);
      else { en.x = (proche.x - p.x) * 0.05; en.y = (proche.z - p.z) * 0.05; }
      en.b = true;
      return;
    }
    const but = g.def.but(g, j, meneur);
    if (!but) { const d = Math.hypot(q.x - p.x, q.z - p.z); if (d > 2.2) aller(q.x, q.z, d > 5 ? 1 : 0.65); return; }
    if (but.fixe) return;
    if (but.cible) {
      const c = cibles(g, j).find(o => o.id === but.cible);
      if (c) {
        const d = distRect(p.x, p.z, c);
        if (d <= (c.portee || 1.15) * 0.9 && accessible(g, p.x, p.z, c)) { en.a = true; en.b = false; return; }
        const q = c.k === "releve" ? c : approche(g, p, c);
        aller(q.x, q.z); return;
      }
    }
    const d = Math.hypot(but.x - p.x, but.z - p.z);
    if (d > (but.r || 0.5)) aller(but.x, but.z, but.mag);
    // un voisin de passage à portée de défense
    else if (proche && dProche < 4 && proche.al === 2) { aller(proche.x, proche.z, 0.6); en.b = dProche < portee; }
  }

  // ------------------------------------------------------------ fabrique de scène
  function scene(def) {
    const s = {
      hud: true, def, G: null,
      entrer(p) {
        const g = nouveau(p || {}, def);
        G = g; s.G = g;
        def.construire(g);
        poser(g);
        g.vus = g.j;
        def.decorer(g);
        if (ZR.hote) def.preparer(g);
        ZR.moteur.ambiance(g.heure);
        ZR.moteur.viser(g.j[ZR.moi].x, g.j[ZR.moi].z, 0, { instant: true, h: 9.4, d: 8.4, avant: 1.1 });
      },
      simuler(dt) {
        const g = s.G; if (!g) return;
        for (let j = 0; j < 2; j++) if (auto[j]) cerveau(g, j, dt, ZR.entrees[j], j === 0);
        simuler(g, dt);
      },
      etat() { return s.G ? etat(s.G) : null; },
      recevoir(m) { if (s.G && m) recevoir(s.G, m); },
      dessiner(dt) { if (ZR.scene === s && s.G && (ZR.hote || s.G.recu)) dessiner(s.G, dt); },
      sortir() { s.G = null; G = null; ZR.ui.indicateurs([]); },
      bot(dt, en) { if (s.G) cerveau(s.G, 1, dt, en, false); },
      // pilote automatique : remplit les entrées du joueur j (0 = meneur, 1 = compagnon)
      piloter(j, dt, en) { cerveau(s.G, j, dt, en, j === 0); },
    };
    return s;
  }

  return {
    scene, auto: (a0, a1) => { auto[0] = !!a0; auto[1] = a1 === undefined ? !!a0 : !!a1; },
    cerveau, get G() { return G; },
    // outils partagés avec les scènes
    a, son, texte, secousse, annonce, eclat, fx, bruit, diversion, declencherAlarme, ajouterZ, arrivee, bord, frapper, mourir, donner, plusTard,
    blesserJoueur, exploser, distRect, tailleConteneur, cibles, accessible, approche, plusProcheZ, disque, ephemere, lumineux, arme, MAXZ,
  };
})();
