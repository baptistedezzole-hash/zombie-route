// Zombie route — les Cendreux : déplacements (contournement par grille), ouïe, vue en cône et les cinq comportements.
// Tourne chez l'hôte uniquement. Le « contexte » c est fourni par la scène à pied (etape.js).
"use strict";
ZR.zombies = (function () {
  const { clamp } = ZR;
  const NOMS = ["errant", "galopeur", "traineur", "souffleur", "bloc"];
  // pv, v = vitesse en balade, vc = vitesse en chasse, dmg = morsure, r = rayon du corps, vue = portée du regard
  const TYPES = {
    errant:    { pv: 44, v: 0.8, vc: 2.25, dmg: 7, r: 0.36, cad: 1.15, vue: 7.5 },
    galopeur:  { pv: 22, v: 1.0, vc: 5.2, dmg: 9, r: 0.32, cad: 1.0, vue: 9 },
    traineur:  { pv: 88, v: 0.5, vc: 1.15, dmg: 6, r: 0.42, cad: 1.4, vue: 5.5 },
    souffleur: { pv: 60, v: 0.7, vc: 1.9, dmg: 6, r: 0.46, cad: 1.6, vue: 9.5 },
    bloc:      { pv: 340, v: 0.8, vc: 1.5, dmg: 22, r: 0.82, cad: 1.9, vue: 11 },
  };

  // ------------------------------------------------------------ terrain : collisions, ligne de vue, contournement
  // murs : { x0, z0, x1, z1, h (m, < 1 = on voit par-dessus), actif, fragile, eau }
  function Terrain(murs, bornes) {
    const PAS = 0.8, b = bornes || { x0: -19, x1: 19, z0: -19, z1: 19 };
    const nx = Math.ceil((b.x1 - b.x0) / PAS), nz = Math.ceil((b.z1 - b.z0) / PAS);
    const bloque = new Uint8Array(nx * nz);
    const champs = new Map();
    const cx = (x) => clamp(Math.floor((x - b.x0) / PAS), 0, nx - 1), cz = (z) => clamp(Math.floor((z - b.z0) / PAS), 0, nz - 1);
    function recalculer() {
      bloque.fill(0); champs.clear();
      for (const m of murs) {
        if (!m.actif) continue;
        for (let i = cx(m.x0 - 0.3); i <= cx(m.x1 + 0.3); i++) for (let k = cz(m.z0 - 0.3); k <= cz(m.z1 + 0.3); k++) {
          const x = b.x0 + (i + 0.5) * PAS, z = b.z0 + (k + 0.5) * PAS;
          if (x > m.x0 - 0.3 && x < m.x1 + 0.3 && z > m.z0 - 0.3 && z < m.z1 + 0.3) bloque[k * nx + i] = 1;
        }
      }
    }
    recalculer();
    function coupe(m, ax, az, bx, bz, marge) {
      let t0 = 0, t1 = 1;
      const dx = bx - ax, dz = bz - az;
      for (let axe = 0; axe < 2; axe++) {
        const o = axe ? az : ax, d = axe ? dz : dx, lo = (axe ? m.z0 : m.x0) - marge, hi = (axe ? m.z1 : m.x1) + marge;
        if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) return false; continue; }
        let u = (lo - o) / d, v = (hi - o) / d; if (u > v) { const s = u; u = v; v = s; }
        if (u > t0) t0 = u; if (v < t1) t1 = v;
        if (t0 > t1) return false;
      }
      return true;
    }
    const libre = (ax, az, bx, bz, marge) => { for (const m of murs) if (m.actif && coupe(m, ax, az, bx, bz, marge || 0)) return false; return true; };
    const voit = (ax, az, bx, bz) => { for (const m of murs) if (m.actif && m.h >= 1 && coupe(m, ax, az, bx, bz, 0)) return false; return true; };
    // pousse le cercle o (rayon r) hors des murs ; renvoie le mur touché
    function pousser(o, r) {
      let touche = null;
      for (const m of murs) {
        if (!m.actif) continue;
        if (o.x <= m.x0 - r || o.x >= m.x1 + r || o.z <= m.z0 - r || o.z >= m.z1 + r) continue;
        const px = clamp(o.x, m.x0, m.x1), pz = clamp(o.z, m.z0, m.z1);
        let dx = o.x - px, dz = o.z - pz, d = Math.hypot(dx, dz);
        if (d >= r) continue;
        touche = m;
        if (d > 1e-5) { o.x = px + dx / d * r; o.z = pz + dz / d * r; }
        else { // centre à l'intérieur : sortir par le côté le plus proche
          const g = o.x - m.x0, dr = m.x1 - o.x, h = o.z - m.z0, bas = m.z1 - o.z, mn = Math.min(g, dr, h, bas);
          if (mn === g) o.x = m.x0 - r; else if (mn === dr) o.x = m.x1 + r; else if (mn === h) o.z = m.z0 - r; else o.z = m.z1 + r;
        }
      }
      if (o.x < b.x0 + r) { o.x = b.x0 + r; touche = touche || BORD; } if (o.x > b.x1 - r) { o.x = b.x1 - r; touche = touche || BORD; }
      if (o.z < b.z0 + r) { o.z = b.z0 + r; touche = touche || BORD; } if (o.z > b.z1 - r) { o.z = b.z1 - r; touche = touche || BORD; }
      return touche;
    }
    const BORD = { bord: true };
    function caseLibre(i, k) {
      if (!bloque[k * nx + i]) return k * nx + i;
      for (let r = 1; r < 5; r++) for (let di = -r; di <= r; di++) for (let dk = -r; dk <= r; dk++) {
        const a = i + di, c = k + dk;
        if (a >= 0 && c >= 0 && a < nx && c < nz && !bloque[c * nx + a]) return c * nx + a;
      }
      return k * nx + i;
    }
    const VOISINS = [[1, 0, 10], [-1, 0, 10], [0, 1, 10], [0, -1, 10], [1, 1, 14], [1, -1, 14], [-1, 1, 14], [-1, -1, 14]];
    function champ(tx, tz) {
      const but = caseLibre(cx(tx), cz(tz));
      let d = champs.get(but);
      if (d) return d;
      d = new Int32Array(nx * nz).fill(1e9);
      d[but] = 0;
      let file = [but];
      while (file.length) {
        const suite = [];
        for (const c of file) {
          const i = c % nx, k = (c / nx) | 0;
          for (const [di, dk, cout] of VOISINS) {
            const a = i + di, e = k + dk;
            if (a < 0 || e < 0 || a >= nx || e >= nz) continue;
            const n = e * nx + a;
            if (bloque[n] || (di && dk && (bloque[k * nx + a] || bloque[e * nx + i]))) continue;
            if (d[c] + cout < d[n]) { d[n] = d[c] + cout; suite.push(n); }
          }
        }
        file = suite;
      }
      if (champs.size > 24) champs.delete(champs.keys().next().value);
      champs.set(but, d);
      return d;
    }
    // direction à suivre (vecteur unité) pour aller de (x,z) à (tx,tz) en contournant
    function direction(x, z, tx, tz) {
      let dx = tx - x, dz = tz - z;
      if (!libre(x, z, tx, tz, 0.25)) {
        const d = champ(tx, tz), i = cx(x), k = cz(z);
        let mieux = d[k * nx + i], bx = -1, bk = 0;
        for (const [di, dk] of VOISINS) {
          const a = i + di, e = k + dk;
          if (a < 0 || e < 0 || a >= nx || e >= nz) continue;
          if (di && dk && (bloque[k * nx + a] || bloque[e * nx + i])) continue;
          if (d[e * nx + a] < mieux) { mieux = d[e * nx + a]; bx = a; bk = e; }
        }
        if (bx >= 0) { dx = b.x0 + (bx + 0.5) * PAS - x; dz = b.z0 + (bk + 0.5) * PAS - z; }
      }
      const l = Math.hypot(dx, dz) || 1;
      return { x: dx / l, z: dz / l };
    }
    const estLibre = (x, z) => x > b.x0 + 0.6 && x < b.x1 - 0.6 && z > b.z0 + 0.6 && z < b.z1 - 0.6 && !bloque[cz(z) * nx + cx(x)];
    return { murs, bornes: b, recalculer, libre, voit, pousser, direction, estLibre };
  }

  // ------------------------------------------------------------ création
  let prochain = 1;
  function creer(type, x, z, o) {
    const t = TYPES[type] || TYPES.errant;
    const e = {
      id: prochain++ % 100000, t: type, x, z, yaw: Math.random() * 6.28, vit: 0, pv: t.pv, pvMax: t.pv, r: t.r,
      al: 0, mem: 0, cible: -1, but: { x, z }, base: { x, z }, perdu: 0, attente: Math.random() * 3,
      st: "", k: 0, att: 0, mordu: false, cd: 1 + Math.random(), tou: 0, kbx: 0, kbz: 0, distrait: 0,
      crie: false, releve: false, dx: 0, dz: 0, frappe: [-9, -9], duo: false, siege: -1, feu: 0,
    };
    return Object.assign(e, o || {});
  }
  function chasser(e, j, c) {
    if (e.al !== 2) {
      e.al = 2; e.perdu = 0;
      if (e.t === "galopeur" && !e.crie) { e.crie = true; e.st = "cri"; e.k = 0.85; c.cri(e); }
      else if (e.t === "bloc") { e.cd = Math.min(e.cd, 1.2); c.son("bloc", e); }
    }
    e.cible = j;
  }

  // un bruit de rayon r : les Cendreux qui l'entendent vont voir. leurre = durée (s) : il les hypnotise, même en chasse.
  function bruit(liste, x, z, r, c, o) {
    o = o || {};
    const R = r * (c.nuit ? 1.35 : 1);
    let n = 0;
    for (const e of liste) {
      const d = Math.hypot(e.x - x, e.z - z);
      if (d > R || e.st === "sol") continue;
      if (o.leurre) {
        e.distrait = o.leurre; e.al = 1; e.mem = 0; e.attente = 0;
        const a = (e.id % 12) / 12 * 6.28, q = 0.5 + (e.id % 5) * 0.22;
        e.but = { x: x + Math.cos(a) * q, z: z + Math.sin(a) * q }; n++;
      } else if (e.al < 2 && e.distrait <= 0) {
        e.al = 1; e.attente = 0;
        e.but = { x: x + (Math.random() - 0.5) * 1.6, z: z + (Math.random() - 0.5) * 1.6 }; n++;
        // un vacarme tout proche les met directement en chasse sur celui qui l'a fait
        if (o.joueur !== undefined && r >= 12 && d < R * 0.45) chasser(e, o.joueur, c);
      }
    }
    return n;
  }

  // ------------------------------------------------------------ comportement
  function avancer(e, tx, tz, vitesse, dt, c) {
    const d = c.terrain.direction(e.x, e.z, tx, tz);
    e.x += d.x * vitesse * dt; e.z += d.z * vitesse * dt;
    e.yaw = ZR.angle(e.yaw, Math.atan2(d.x, d.z), Math.min(1, dt * 9));
    e.vit = vitesse;
  }
  function regarder(e, c, dt) {
    const T = TYPES[e.t];
    let vu = -1, vud = 1e9;
    for (let j = 0; j < 2; j++) {
      const p = c.joueurs[j];
      if (p.aTerre || p.parti) continue;
      const dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz);
      const portee = T.vue * (c.nuit ? 1.15 : 1) * (p.discret ? 0.75 : 1);
      let ok = false;
      if (d < (p.discret ? 0.95 : 2.6)) ok = true;                                    // trop près : il sent
      else if (d < portee) {
        const face = (dx * Math.sin(e.yaw) + dz * Math.cos(e.yaw)) / d;
        ok = face > (e.al === 2 ? -0.2 : 0.55);                                        // cône d'environ 110°
      }
      if (ok && d < vud && c.terrain.voit(e.x, e.z, p.x, p.z)) { vu = j; vud = d; }
    }
    return { j: vu, d: vud };
  }

  function maj(e, dt, c) {
    const T = TYPES[e.t];
    const rage = c.nuit ? 1.28 : 1;
    e.vit = 0;
    if (e.tou > 0) e.tou -= dt;
    if (e.cd > 0) e.cd -= dt;
    if (e.distrait > 0) e.distrait -= dt;
    if (e.kbx || e.kbz) {
      e.x += e.kbx * dt; e.z += e.kbz * dt;
      const k = Math.exp(-9 * dt); e.kbx *= k; e.kbz *= k;
      if (Math.abs(e.kbx) + Math.abs(e.kbz) < 0.15) e.kbx = e.kbz = 0;
    }
    if (e.st === "sol") { e.k -= dt; if (e.k <= 0) { e.st = ""; e.pv = e.pvMax * 0.55; e.al = 2; c.releveZ(e); } c.terrain.pousser(e, e.r); return; }
    if (e.st === "recul" || e.st === "etourdi") { e.k -= dt; if (e.k <= 0) e.st = ""; c.terrain.pousser(e, e.r); return; }
    if (e.st === "cri") { e.k -= dt; if (e.k <= 0) e.st = ""; const p = c.joueurs[e.cible]; if (p) e.yaw = Math.atan2(p.x - e.x, p.z - e.z); return; }

    // ---- le Bloc : annonce sa charge au sol, fonce en ligne droite, s'étourdit contre un mur
    if (e.st === "prepare") {
      e.k -= dt;
      const p = c.joueurs[e.cible];
      if (p && e.k > 0.45) { const d = Math.hypot(p.x - e.x, p.z - e.z) || 1; e.dx = (p.x - e.x) / d; e.dz = (p.z - e.z) / d; }
      e.yaw = Math.atan2(e.dx, e.dz);
      if (e.k <= 0) { e.st = "charge"; e.k = 1.25; e.percute = [false, false]; c.son("bloc", e); }
      return;
    }
    if (e.st === "charge") {
      e.k -= dt; e.vit = 10.5;
      const pas = 10.5 * dt / 3;
      for (let i = 0; i < 3 && e.st === "charge"; i++) {
        e.x += e.dx * pas; e.z += e.dz * pas;
        for (let j = 0; j < 2; j++) {
          const p = c.joueurs[j];
          if (!p.aTerre && !e.percute[j] && Math.hypot(p.x - e.x, p.z - e.z) < e.r + 0.65) { e.percute[j] = true; c.blesser(j, 26 * (c.nuit ? 1.15 : 1), e, 11); }
        }
        const m = c.terrain.pousser(e, e.r * 0.8);
        if (m) {
          if (m.fragile) c.casser(m, e);
          else { e.st = "etourdi"; e.k = 3.2; e.cd = 4.5; c.assomme(e); }
        }
      }
      c.bouscule(e);
      if (e.st === "charge" && e.k <= 0) { e.st = ""; e.cd = 4; }
      return;
    }
    // ---- le Souffleur gonfle puis crache
    if (e.st === "gonfle") {
      e.k -= dt;
      const p = c.joueurs[e.cible];
      if (p) { e.yaw = Math.atan2(p.x - e.x, p.z - e.z); if (e.k > 0.35) e.vise = { x: p.x, z: p.z }; }
      if (e.k <= 0) { e.st = ""; e.cd = c.nuit ? 3.6 : 4.6; if (e.vise) c.cracher(e, e.vise.x, e.vise.z); }
      c.terrain.pousser(e, e.r);
      return;
    }
    // ---- morsure en cours : l'esquive reste possible jusqu'à la moitié du geste
    if (e.att > 0) {
      e.att -= dt;
      if (!e.mordu && e.att <= 0.25) {
        e.mordu = true;
        const p = c.joueurs[e.cible];
        if (p && !p.aTerre && Math.hypot(p.x - e.x, p.z - e.z) < e.r + 1.15) c.blesser(e.cible, T.dmg * (c.nuit ? 1.15 : 1), e, e.t === "bloc" ? 7 : 0);
      }
      c.terrain.pousser(e, e.r);
      return;
    }

    // ---- siège d'une planque : aller à son ouverture et casser les planches
    if (e.siege >= 0) {
      const o = c.ouvertures[e.siege];
      const proche = c.joueurs.findIndex(p => !p.aTerre && Math.hypot(p.x - e.x, p.z - e.z) < 3.2 && c.terrain.voit(e.x, e.z, p.x, p.z));
      if (proche >= 0) { chasser(e, proche, c); if (o.pv <= 0 || c.dedans(c.joueurs[proche].x, c.joueurs[proche].z) === c.dedans(e.x, e.z)) e.siege = -1; }
      else {
        e.al = 2; e.cible = -1;
        if (o.pv > 0) {
          if (Math.hypot(o.ex - e.x, o.ez - e.z) > 1.0) avancer(e, o.ex + ((e.id % 3) - 1) * 0.45, o.ez, T.vc * 0.8 * rage, dt, c);
          else { e.yaw = Math.atan2(o.x - e.x, o.z - e.z); if (e.cd <= 0) { e.cd = T.cad; e.att = 0.5; e.mordu = true; c.frapperOuverture(e.siege, e.t === "bloc" ? 90 : T.dmg * 1.1, e); } }
        } else {
          if (Math.hypot(o.ix - e.x, o.iz - e.z) > 0.7) avancer(e, o.ix, o.iz, T.vc * 0.85 * rage, dt, c);
          else e.siege = -1;
        }
        c.terrain.pousser(e, e.r);
        return;
      }
    }

    // ---- perception
    const v = e.distrait > 0 ? { j: -1, d: 1e9 } : regarder(e, c, dt);
    if (e.distrait > 0) for (let j = 0; j < 2; j++) { const p = c.joueurs[j]; if (!p.aTerre && Math.hypot(p.x - e.x, p.z - e.z) < 1.15) { e.distrait = 0; chasser(e, j, c); } }
    if (v.j >= 0) {
      e.mem += dt * (v.d < 3 ? 3.5 : c.nuit ? 1.9 : 1.35);
      e.but = { x: c.joueurs[v.j].x, z: c.joueurs[v.j].z };
      if (e.al === 2 || e.mem >= 0.8) { chasser(e, v.j, c); e.perdu = 0; }
      else if (e.al === 0) { e.al = 1; e.attente = 0; }
    } else e.mem = Math.max(0, e.mem - dt * 0.5);
    if (c.acharnes && e.distrait <= 0 && e.al < 2) {                                   // vagues : ils savent où vous êtes
      const j = c.plusProche(e.x, e.z); if (j >= 0) { chasser(e, j, c); }
    }
    if (e.al === 2) {
      let p = c.joueurs[e.cible];
      if (!p || p.aTerre || p.parti) {                                                // sa proie est tombée : il en cherche une autre
        const j = c.plusProche(e.x, e.z);
        if (j >= 0 && (c.acharnes || Math.hypot(c.joueurs[j].x - e.x, c.joueurs[j].z - e.z) < 9)) { e.cible = j; p = c.joueurs[j]; }
        else { e.al = 0; e.base = { x: e.x, z: e.z }; p = null; }
      }
      if (p) {
        const d = Math.hypot(p.x - e.x, p.z - e.z);
        if (v.j !== e.cible) { e.perdu += dt; if (e.perdu > 4.5 && !c.acharnes) { e.al = 1; e.attente = 0; return; } }
        if (e.perdu < 1.8 || c.acharnes) e.but = { x: p.x, z: p.z };
        const voitP = v.j === e.cible || (d < 12 && c.terrain.voit(e.x, e.z, p.x, p.z));
        if (e.t === "souffleur") {
          if (e.cd <= 0 && voitP && d < 9.5) { e.st = "gonfle"; e.k = 1.25; e.vise = { x: p.x, z: p.z }; c.son("spores", e); }
          else if (d < 4.2 && voitP) {                                                  // garde ses distances
            const ox = e.x, oz = e.z; e.x -= (p.x - e.x) / d * T.vc * rage * dt; e.z -= (p.z - e.z) / d * T.vc * rage * dt;
            c.terrain.pousser(e, e.r); e.vit = Math.hypot(e.x - ox, e.z - oz) / dt; e.yaw = Math.atan2(p.x - e.x, p.z - e.z);
          } else if (d > 7 || !voitP) avancer(e, e.but.x, e.but.z, T.vc * rage, dt, c);
          else e.yaw = Math.atan2(p.x - e.x, p.z - e.z);
        } else {
          if (e.t === "bloc" && e.cd <= 0 && d > 2.6 && d < 12 && voitP && c.terrain.libre(e.x, e.z, p.x, p.z, 0.2)) {
            e.st = "prepare"; e.k = 1.15; e.dx = (p.x - e.x) / d; e.dz = (p.z - e.z) / d; c.son("horde", e);
          } else if (d < e.r + 0.72) {
            e.yaw = Math.atan2(p.x - e.x, p.z - e.z);
            if (e.cd <= 0) { e.cd = T.cad; e.att = 0.55; e.mordu = false; }
          } else avancer(e, e.but.x, e.but.z, T.vc * rage * (e.t === "galopeur" ? 1 : 0.9 + (e.id % 7) * 0.033), dt, c);
        }
      }
    }
    if (e.al === 1) {
      const d = Math.hypot(e.but.x - e.x, e.but.z - e.z);
      if (d > 0.7) avancer(e, e.but.x, e.but.z, (e.distrait > 0 ? Math.max(1.7, T.vc * 0.8) : T.v * 1.7) * rage, dt, c);
      else {
        e.attente += dt;
        e.yaw += Math.sin(ZR.temps * 2 + e.id) * dt * 2;
        if (e.attente > 3 && e.distrait <= 0) { e.al = 0; e.base = { x: e.x, z: e.z }; e.attente = 0; }
      }
    } else if (e.al === 0) {
      e.attente -= dt;
      if (e.attente <= 0) {
        e.attente = 3 + Math.random() * 4;
        e.but = { x: e.base.x + (Math.random() - 0.5) * 6, z: e.base.z + (Math.random() - 0.5) * 6 };
      }
      if (Math.hypot(e.but.x - e.x, e.but.z - e.z) > 0.6 && e.attente > 1.2) avancer(e, e.but.x, e.but.z, T.v * rage, dt, c);
    }
    c.terrain.pousser(e, e.r);
  }

  // les corps ne se superposent pas
  function separer(liste, terrain) {
    for (let i = 0; i < liste.length; i++) for (let k = i + 1; k < liste.length; k++) {
      const a = liste[i], b = liste[k];
      const dx = b.x - a.x, dz = b.z - a.z, min = (a.r + b.r) * 0.95;
      if (Math.abs(dx) > min || Math.abs(dz) > min) continue;
      const d = Math.hypot(dx, dz) || 0.01;
      if (d >= min) continue;
      const p = (min - d) / d * 0.5, ka = a.st === "charge" ? 0 : b.st === "charge" ? 2 : 1, kb = 2 - ka;
      a.x -= dx * p * ka; a.z -= dz * p * ka; b.x += dx * p * kb; b.z += dz * p * kb;
    }
    for (const e of liste) terrain.pousser(e, e.r * 0.8);
  }

  // renvoie true si le Cendreux meurt pour de bon (le Traînard se relève une fois)
  function blesser(e, dmg) {
    e.pv -= dmg; e.tou = 0.14;
    if (e.pv > 0) return false;
    if (e.t === "traineur" && !e.releve) { e.releve = true; e.st = "sol"; e.k = 3.2; e.pv = 14; e.att = 0; return false; }
    return true;
  }

  return { TYPES, NOMS, Terrain, creer, maj, bruit, separer, blesser, chasser };
})();
