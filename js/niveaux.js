// Zombie route — les lieux à pied : station, garage, supérette, village, hôpital, barrage, ferme, marina, quai du bac, planque.
// Tout est reconstruit à l'identique sur les deux téléphones à partir de la graine. Compact (36 × 36 m) : jamais de marche vide.
// Repère : l'entrée (et le véhicule) en bas (+z), les bâtiments au fond (-z) pour ne jamais cacher les joueurs.
"use strict";
ZR.niveaux = (function () {
  const PI = Math.PI;
  // objectif de chaque lieu : n objets à trouver, ce qu'ils rapportent
  const BUTS = {
    station:   { n: 3, titre: "Trouvez 3 bidons d'essence", nom: "bidons", icone: "⛽", gain: { essence: 1 } },
    garage:    { n: 3, titre: "Récupérez 3 pièces moteur", nom: "pièces moteur", icone: "⚙️", gain: { pieces: 6 } },
    superette: { n: 4, titre: "Remplissez 4 cartons de vivres", nom: "cartons", icone: "🥫", gain: { vivres: 2 } },
    village:   { n: 3, titre: "Trouvez 3 tas de planches", nom: "tas de planches", icone: "🪵", gain: { planches: 3 } },
    hopital:   { n: 3, titre: "Trouvez 3 trousses de soins", nom: "trousses", icone: "✚", gain: { vivres: 1 }, soin: 25 },
    barrage:   { n: 2, titre: "Trouvez 2 fusibles", nom: "fusibles", icone: "⚡", gain: { munitions: 4 }, levier: true },
    ferme:     { n: 3, titre: "Chargez 3 sacs de grain", nom: "sacs", icone: "🌾", gain: { vivres: 2 } },
    marina:    { n: 3, titre: "Siphonnez 3 réservoirs", nom: "réservoirs", icone: "⛽", gain: { essence: 1 } },
  };

  const TEXTES = {};
  function texTexte(txt, fond, encre) {
    const T = ZR.moteur.T, k = txt + fond + encre;
    if (!TEXTES[k]) {
      const c = document.createElement("canvas"); c.width = 512; c.height = 112;
      const g = c.getContext("2d");
      g.fillStyle = fond; g.fillRect(0, 0, 512, 112);
      g.strokeStyle = encre; g.globalAlpha = 0.5; g.lineWidth = 6; g.strokeRect(9, 9, 494, 94); g.globalAlpha = 1;
      g.fillStyle = encre; g.textAlign = "center"; g.textBaseline = "middle";
      let t = 66; do { g.font = "900 " + t + "px system-ui, Arial, sans-serif"; t -= 4; } while (g.measureText(txt).width > 450);
      g.fillText(txt, 256, 60);
      g.globalCompositeOperation = "source-atop";
      const r = ZR.rng(txt.length * 7 + 3);
      for (let i = 0; i < 70; i++) { g.fillStyle = "rgba(40,24,12," + r.entre(0.05, 0.28) + ")"; g.beginPath(); g.arc(r() * 512, r() * 112, r.entre(3, 22), 0, 7); g.fill(); }
      TEXTES[k] = new T.CanvasTexture(c); TEXTES[k].colorSpace = T.SRGBColorSpace;
    }
    return TEXTES[k];
  }

  // ------------------------------------------------------------ boîte à outils d'un niveau
  function outils(r) {
    const E = ZR.moteur, T = E.T, M = E.M;
    const L = { murs: [], conteneurs: [], alarmes: [], frigos: [], bords: [], fragiles: [], ouvertures: [], vehicule: { x: -5.5, z: 14.8 }, depart: [{ x: -1.6, z: 12.4 }, { x: 0.4, z: 12.8 }], bornes: { x0: -18.5, x1: 18.5, z0: -18.5, z1: 18.5 }, anims: [] };
    const B = (w, h, d, c, x, y, z, parent, ombre) => E.boite(w, h, d, typeof c === "number" ? M(c) : c, x, y, z, parent, ombre);
    const C = (rh, rb, h, s, c, x, y, z, parent) => E.cyl(rh, rb, h, s, M(c), x, y, z, parent);
    // obstacle rectangulaire centré
    function mur(x, z, w, d, h, plus) { const m = Object.assign({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, h, actif: true }, plus || {}); L.murs.push(m); return m; }
    function dalle(w, d, x, z, couleur, y) { const m = B(w, 0.02, d, M(couleur, { roughness: 0.97 }), x, y === undefined ? 0.02 : y, z, null, false); m.receiveShadow = true; return m; }
    function enseigne(txt, x, y, z, w, fond, encre) {
      const m = new T.Mesh(new T.PlaneGeometry(w, w * 112 / 512), new T.MeshBasicMaterial({ map: texTexte(txt, fond || "#7a2318", encre || "#ffe2ac"), color: 0xe8e0d0 }));
      m.position.set(x, y, z); E.monde.add(m); return m;
    }
    // un pan de mur de bâtiment : visible (liseré clair sur le dessus) et destructible par le Bloc
    function pan(x, z, w, d, h, couleur, liseret) {
      const g = new T.Group(); g.position.set(x, 0, z); E.monde.add(g);
      B(w, h, d, couleur, 0, h / 2, 0, g);
      B(w + 0.06, 0.1, d + 0.06, liseret, 0, h + 0.05, 0, g, false);
      const m = mur(x, z, w, d, h, { fragile: true, mesh: g, couleur });
      L.fragiles.push(m); m.num = L.fragiles.length - 1;
      return m;
    }
    // bâtiment ouvert sur le dessus : fond haut, côtés mi-hauteur, façade basse. portes : [côté n|s|e|o, décalage, largeur]
    function batiment(cx, cz, w, d, o) {
      const mc = o.mur || 0x4a5568, li = o.liseret || 0x9aa6ba;
      const hN = o.fond || 2.5, hC = 1.15, hS = 0.62, ep = 0.34;
      dalle(w, d, cx, cz, o.sol || 0x5a4c3c, 0.03);
      if (o.carrelage) for (let i = 0; i < Math.floor(w / 1.4); i++) for (let k = 0; k < Math.floor(d / 1.4); k++) if ((i + k) % 2) dalle(1.35, 1.35, cx - w / 2 + 0.75 + i * 1.4, cz - d / 2 + 0.75 + k * 1.4, o.carrelage, 0.045);
      const cotes = { n: [w, cz - d / 2, hN, true], s: [w, cz + d / 2, hS, true], o: [d, cx - w / 2, hC, false], e: [d, cx + w / 2, hC, false] };
      for (const k of "nsoe") {
        const [lg, pos, h, horiz] = cotes[k];
        const trous = (o.portes || []).filter(p => p[0] === k).map(p => [p[1] - p[2] / 2, p[1] + p[2] / 2]).sort((a, b) => a[0] - b[0]);
        let de = -lg / 2;
        const poser = (a, b) => {
          if (b - a < 0.3) return;
          const n = Math.max(1, Math.round((b - a) / 3.2));          // en tronçons : le Bloc en arrache un seul
          for (let i = 0; i < n; i++) {
            const u = a + (b - a) * i / n, v = a + (b - a) * (i + 1) / n, c = (u + v) / 2;
            if (horiz) pan(cx + c, pos, v - u + (n === 1 ? 0.1 : 0.02), ep, h, mc, li); else pan(pos, cz + c, ep, v - u + 0.02, h, mc, li);
          }
        };
        for (const [a, b] of trous) {
          poser(de, a); de = b;
          for (const q of [a, b]) { if (horiz) B(0.2, Math.max(h, 1.5), 0.42, o.cadre || 0x2a2118, cx + q, Math.max(h, 1.5) / 2, pos); else B(0.42, 1.4, 0.2, o.cadre || 0x2a2118, pos, 0.7, cz + q); }
          const px = horiz ? cx + (a + b) / 2 : pos, pz = horiz ? pos : cz + (a + b) / 2;
          E.halo(0xffb060, horiz ? b - a + 1 : 2.4, horiz ? 2.6 : b - a + 1, 0.12, px, pz);
        }
        poser(de, lg / 2);
      }
      // fenêtres éclairées et enseigne sur le mur du fond
      const nf = Math.floor(w / 3.4);
      for (let i = 0; i < nf; i++) {
        const x = cx - w / 2 + (i + 0.5) * w / nf;
        B(1.0, 0.75, 0.05, M(r.chance(0.55) ? 0xffc070 : 0x141a26, { emissive: 0x442200, emissiveIntensity: 0.5 }), x, hN - 1.05, cz - d / 2 + ep / 2 + 0.03, null, false);
      }
      if (o.enseigne) enseigne(o.enseigne, cx, hN + 0.28, cz - d / 2 + 0.2, Math.min(w * 0.62, 7), o.fondEnseigne, o.encre);
    }
    // ---- mobilier
    function conteneur(type, x, z, rot, o) {
      rot = rot || 0;
      const c = { x, z, type, rot };
      const cote = Math.abs(Math.sin(rot)) > 0.7;
      if (type === "etagere") { c.obj = E.etagere(x, z, rot, false); mur(x, z, cote ? 0.62 : 1.2, cote ? 1.2 : 0.62, 1.6, { meuble: true }); }
      else if (type === "frigo") { c.obj = E.frigo(x, z, rot); mur(x, z, cote ? 0.62 : 1.2, cote ? 1.2 : 0.62, 1.6, { meuble: true }); L.frigos.push({ x, z: z + 1.1 }); }
      else if (type === "comptoir") { c.obj = E.comptoir(x, z, rot); mur(x, z, cote ? 0.72 : 1.8, cote ? 1.8 : 0.72, 0.8, { meuble: true }); }
      else if (type === "caisse") { c.obj = E.caisse(x, z, rot || r.entre(-0.4, 0.4)); mur(x, z, 0.74, 0.74, 0.7, { meuble: true }); }
      else if (type === "voiture") { voiture(x, z, rot, true); c.rx = cote ? 4.4 : 1.95; c.rz = cote ? 1.95 : 4.4; }
      else if (type === "baril") { c.obj = E.baril(r.chance(0.5) ? "objets_1" : "objets_2", x, z, 0.36, 1.0); mur(x, z, 0.7, 0.7, 0.8, { meuble: true }); }
      Object.assign(c, o || {});
      L.conteneurs.push(c);
      return c;
    }
    function voiture(x, z, rot, epave, alarme) {
      const g = E.voiture(null, x, z, rot, epave);
      const cote = Math.abs(Math.sin(rot)) > 0.7;
      mur(x, z, cote ? 4.2 : 1.9, cote ? 1.9 : 4.2, 0.9);
      if (alarme) {
        const feux = [];
        for (const s of [-1, 1]) { const f = B(0.3, 0.18, 0.1, new T.MeshBasicMaterial({ color: 0x5a3000 }), s * 0.6, 0.85, 2.18, g, false); feux.push(f); }
        const h = E.halo(0xff9020, 7, 7, 0, x, z);
        L.alarmes.push({ x, z, rx: cote ? 4.2 : 1.9, rz: cote ? 1.9 : 4.2, feux, halo: h, g });
      }
      return g;
    }
    function decal(nom, x, z, t, rot, op) { return E.plat(nom, x, z, t, rot === undefined ? r() * 6.3 : rot, null, op); }
    function desordre(n, x0, x1, z0, z1) {
      const l = ["taches_4", "taches_5", "taches_6", "taches_7", "taches_2", "taches_1", "objets_7", "objets_5", "objets_8"];
      for (let i = 0; i < n; i++) { const nom = r.choix(l); decal(nom, r.entre(x0, x1), r.entre(z0, z1), nom.startsWith("objets") ? r.entre(0.7, 1.2) : r.entre(0.8, 2.2), undefined, nom.startsWith("taches") ? 0.75 : 1); }
    }
    function pneus(x, z, n) { for (let i = 0; i < n; i++) { const m = E.mesh(new T.TorusGeometry(0.42, 0.17, 6, 14), M(0x17181b), x + r.entre(-0.05, 0.05), 0.17 + i * 0.32, z + r.entre(-0.05, 0.05)); m.rotation.x = PI / 2; } mur(x, z, 1.0, 1.0, 0.3 * n); }
    function lampadaire(x, z, couleur, vraie) {
      C(0.07, 0.09, 4.2, 6, 0x242a33, x, 2.1, z);
      B(0.7, 0.14, 0.26, M(0xffe0a0, { emissive: 0xffb050, emissiveIntensity: 1 }), x + (x > 0 ? -0.3 : 0.3), 4.2, z, null, false);
      E.halo(couleur || 0xffb060, 8, 8, 0.2, x + (x > 0 ? -0.6 : 0.6), z);
      if (vraie !== false && L.nbLampes < 4) { L.nbLampes++; E.lampe(x + (x > 0 ? -0.8 : 0.8), 3.8, z, couleur || 0xffb060, 26, 13); }
    }
    L.nbLampes = 0;
    function lumiere(x, y, z, couleur, force, portee) { if (L.nbLampes < 5) { L.nbLampes++; E.lampe(x, y, z, couleur, force, portee); } }
    // forêt tout autour (instanciée : quelques objets dessinés seulement). Rien de haut au sud : la caméra regarde par là.
    function foret(o) {
      o = o || {};
      const pts = [];
      for (let i = 0; i < 150; i++) {
        const cote = r();
        let x, z;
        if (cote < 0.46) { x = r.entre(-34, 34); z = r.entre(-34, -20.5); }
        else { x = (r.chance(0.5) ? 1 : -1) * r.entre(20.5, 33); z = r.entre(-24, 17); }
        if (o.sans && o.sans(x, z)) continue;
        pts.push([x, z, r.entre(2.6, 6), r() * 6.3]);
      }
      const tronc = new T.InstancedMesh(new T.CylinderGeometry(0.1, 0.17, 1, 5), M(0x2a2119), pts.length);
      const bas = new T.InstancedMesh(new T.ConeGeometry(0.3, 0.55, 6), M(0x1d2e24), pts.length);
      const haut = new T.InstancedMesh(new T.ConeGeometry(0.2, 0.45, 6), M(0x26392b), pts.length);
      const m = new T.Object3D();
      pts.forEach(([x, z, h, a], i) => {
        m.rotation.y = a;
        m.position.set(x, h * 0.25, z); m.scale.set(h / 4, h * 0.5, h / 4); m.updateMatrix(); tronc.setMatrixAt(i, m.matrix);
        m.position.set(x, h * 0.55, z); m.scale.setScalar(h); m.updateMatrix(); bas.setMatrixAt(i, m.matrix);
        m.position.set(x, h * 0.85, z); m.updateMatrix(); haut.setMatrixAt(i, m.matrix);
      });
      E.monde.add(tronc, bas, haut);
      for (let i = 0; i < 26; i++) decal("bord_" + r.entier(0, 4), r.entre(-24, 24), r.entre(19, 24), r.entre(1, 2.4));
    }
    function sol(teinte) { E.sol("sol", 110, 110, 0, 0, { teinte: teinte || 0xffffff, y: -0.01 }); }
    function route() { const g = E.route(6, 90, 0, 15.8); g.rotation.y = PI / 2; }
    function beton(w, d, x, z, teinte) { E.sol("beton", w, d, x, z, { y: 0.012, teinte: teinte || 0xd8d8d8 }); }
    function cloture(x0, x1, z, couleur) { for (let x = x0; x <= x1; x += 1.5) { B(0.14, 1.0, 0.14, couleur || 0x5a4630, x, 0.5, z); } B(x1 - x0, 0.1, 0.08, couleur || 0x5a4630, (x0 + x1) / 2, 0.75, z); mur((x0 + x1) / 2, z, x1 - x0, 0.2, 0.8); }
    function arbre(x, z, h, mort) { E.arbre(x, z, h, mort); mur(x, z, 0.5, 0.5, 1.2); }
    return { E, T, M, L, r, B, C, mur, dalle, enseigne, pan, batiment, conteneur, voiture, decal, desordre, pneus, lampadaire, lumiere, foret, sol, route, beton, cloture, arbre };
  }

  // ------------------------------------------------------------ les lieux
  const LIEUX = {
    station(o) {
      const { B, C, M, r, L, mur, batiment, conteneur, voiture, beton } = o;
      o.sol(); o.route(); beton(34, 26, 0, -1, 0xb8bcc4);
      batiment(-7, -12, 15, 9, { mur: 0x3d5068, enseigne: "STATION DES PINS", portes: [["s", 1.5, 3.4], ["e", 1.5, 2.6]], carrelage: 0x8a8478, sol: 0x6a6258 });
      conteneur("etagere", -12.5, -15.4); conteneur("etagere", -10.8, -15.4); conteneur("frigo", -8.6, -15.4); conteneur("etagere", -2.2, -15.4);
      conteneur("etagere", -10.5, -11.4, PI / 2); conteneur("comptoir", -4, -10.2);
      // l'auvent : quatre piliers et un cadre lumineux, sans toit pour qu'on voie tout
      for (const [x, z] of [[2.5, -5.5], [12.5, -5.5], [2.5, 1.5], [12.5, 1.5]]) { C(0.16, 0.16, 3.6, 8, 0x8894a8, x, 1.8, z); mur(x, z, 0.4, 0.4, 2); }
      B(10.6, 0.32, 0.3, 0x9a2c22, 7.5, 3.7, -5.5); B(0.3, 0.32, 7.2, 0x7a241c, 2.5, 3.7, -2); B(0.3, 0.32, 7.2, 0x7a241c, 12.5, 3.7, -2);
      for (const x of [5.5, 9.5]) { B(0.9, 0.18, 2.6, 0x9aa0a8, x, 0.09, -2); o.E.pompe(x, -2, PI / 2); mur(x, -2, 0.9, 1.8, 1.2); o.E.halo(0xfff0c0, 5, 5, 0.18, x, -2); }
      o.lumiere(7.5, 3.4, -2, 0xfff0c8, 30, 14);
      // totem des prix
      C(0.2, 0.2, 6, 8, 0x20252d, 16.5, 3, 7); o.enseigne("SUPER 2,89", 16.5, 5.8, 7.1, 3.2, "#c4581c"); o.enseigne("GAZOLE --", 16.5, 4.9, 7.1, 3.2, "#1c2432"); mur(16.5, 7, 0.5, 0.5, 2);
      voiture(-11, 1.5, 0.5, true, true); voiture(12.5, -13, PI / 2, true, true); voiture(6, 7.5, PI / 2, true, true);
      conteneur("voiture", -14.5, -4, 0.15); conteneur("caisse", 15.5, -7); conteneur("caisse", 6.5, -15.5); conteneur("caisse", 7.4, -15.1); conteneur("baril", -15.5, 8); conteneur("caisse", 15, 2.5); conteneur("baril", 1, -14);
      o.lampadaire(-16, 11); o.lampadaire(16, 11.5); o.lumiere(-7, 2.4, -11, 0xffb060, 22, 12);
      o.desordre(26, -15, 15, -6, 10); o.foret();
    },
    garage(o) {
      const { B, C, M, L, mur, batiment, conteneur, voiture, pneus, beton } = o;
      o.sol(0xd8c8b8); o.route(); beton(34, 27, 0, -1, 0xa89c90);
      batiment(5, -11, 19, 11, { mur: 0x6a4a36, liseret: 0xc89868, enseigne: "GARAGE RIVOIRE", fondEnseigne: "#243a4a", portes: [["s", -4.5, 4], ["s", 4.5, 4], ["o", 1, 2.6]], sol: 0x4a4640 });
      // pont élévateur avec sa voiture
      for (const s of [-1.4, 1.4]) { B(0.25, 2.2, 0.25, 0xd8a020, 5 + s, 1.1, -11); mur(5 + s, -11, 0.3, 0.3, 2); }
      B(2.6, 0.15, 3.6, 0x9a7818, 5, 0.12, -11, null, false); o.decal("taches_0", 5, -10.5, 3);
      conteneur("etagere", -2.8, -15.9); conteneur("etagere", -1.2, -15.9); conteneur("etagere", 9.5, -15.9); conteneur("comptoir", 13, -15.8); conteneur("caisse", 13.2, -8); conteneur("baril", 12.3, -7.7);
      batiment(-12, -13, 8, 7, { mur: 0x4a5058, portes: [["s", 0, 2.6]], enseigne: "BUREAU", fond: 2.2 });
      conteneur("etagere", -14.4, -15.7); conteneur("comptoir", -10.5, -15.4);
      voiture(-12, -2, 1.9, true, true); voiture(-6.5, 3.5, 0.4, true, true); voiture(11.5, 3, PI / 2, true, true);
      conteneur("voiture", -14, 6.5, PI / 2); conteneur("voiture", 15.5, -1, 0.1); conteneur("voiture", 3, 2, 2.8);
      pneus(-3, -5.5, 3); pneus(-1.8, -5.8, 2); pneus(14.5, 8, 3); pneus(-16, 0, 2);
      conteneur("baril", 7, 8); conteneur("caisse", -16, -6.5);
      o.lampadaire(-16.5, 10.5, 0xffa050); o.lampadaire(16.5, 10.5, 0xffa050); o.lumiere(0.5, 2.6, -10, 0xffa860, 26, 13); o.lumiere(10, 2.6, -11, 0xcfe0ff, 20, 11);
      o.desordre(34, -16, 16, -5, 10); o.foret();
    },
    superette(o) {
      const { B, C, M, r, L, mur, batiment, conteneur, voiture, beton } = o;
      o.sol(); o.route(); beton(36, 30, 0, 0, 0xc4c4c4);
      batiment(0, -9, 27, 15, { mur: 0x2f5a52, liseret: 0x8ad0b8, enseigne: "PANIER FRAIS", fondEnseigne: "#1e6a4a", encre: "#eaffd8", portes: [["s", -6.5, 3.6], ["s", 6.5, 3.6], ["e", 3, 3], ["o", -2, 2.6]], sol: 0x8a8678, carrelage: 0xb8b4a4 });
      for (let i = 0; i < 6; i++) conteneur("frigo", -11 + i * 1.28, -15.9);
      for (let i = 0; i < 4; i++) conteneur("etagere", 5 + i * 1.28, -15.9);
      for (const x of [-9, -4.5, 0, 4.5, 9]) for (const z of [-11.2, -9.9, -6.4]) {
        if (r.chance(0.12)) { o.decal("taches_6", x, z, 1.6); continue; }
        conteneur("etagere", x, z, PI / 2);
      }
      conteneur("comptoir", -10.5, -3.4); conteneur("comptoir", 10.5, -3.4);
      voiture(-13, 5.5, 0.2, true, true); voiture(-5.5, 6.5, 0, true, true); voiture(9, 5, 0.1, true, true); voiture(14.5, 6, -0.15, true, false);
      conteneur("voiture", 3.5, 6, 0); conteneur("caisse", 16, -5); conteneur("caisse", -16, -8); conteneur("baril", 15.8, -13);
      for (let i = 0; i < 6; i++) o.decal("objets_8", r.entre(-10, 12), r.entre(1, 9), 1.2);
      o.lampadaire(-16.5, 2); o.lampadaire(16.5, 2); o.lumiere(-6, 2.8, -9, 0xd8fff0, 24, 13); o.lumiere(6, 2.8, -9, 0xd8fff0, 24, 13);
      o.desordre(28, -15, 15, -14, 9); o.foret();
    },
    village(o) {
      const { B, C, M, r, L, mur, batiment, conteneur, voiture, arbre } = o;
      o.sol(0xd8e0c0); o.route(); o.beton(10, 30, 0, -1, 0x9a948a); o.beton(30, 7, 0, -2, 0x9a948a);
      batiment(-11, -12, 11, 8, { mur: 0x7a5a48, liseret: 0xe0b890, enseigne: "BOULANGERIE", portes: [["s", 1, 2.8], ["e", 1, 2.2]] });
      conteneur("etagere", -14.8, -15.4); conteneur("comptoir", -9, -15.2); conteneur("caisse", -15.5, -10);
      batiment(10.5, -12, 11, 8, { mur: 0x4a5a70, enseigne: "MAIRIE", fondEnseigne: "#28344a", portes: [["s", -1, 2.8], ["o", 1, 2.2]] });
      conteneur("etagere", 7, -15.4); conteneur("etagere", 14, -15.4); conteneur("caisse", 15, -10); conteneur("comptoir", 11, -13.5);
      batiment(-12.5, 3.5, 8, 7.5, { mur: 0x5a6a48, liseret: 0xb8c890, portes: [["e", 0, 2.8], ["n", 1, 2]], fond: 1.5 });
      conteneur("etagere", -15.8, 3, PI / 2); conteneur("caisse", -11, 6); conteneur("frigo", -14.6, 1);
      batiment(12.5, 3.5, 8, 7.5, { mur: 0x7a4038, liseret: 0xd88878, portes: [["o", 0, 2.8], ["n", -1, 2]], fond: 1.5 });
      conteneur("etagere", 15.8, 3, -PI / 2); conteneur("caisse", 11.5, 6); conteneur("comptoir", 13, 1.2);
      // le puits sur la place
      C(1.1, 1.2, 0.8, 10, 0x6a6a70, 0, 0.4, -5); C(0.8, 0.8, 0.05, 10, 0x0a0c10, 0, 0.82, -5); mur(0, -5, 2.1, 2.1, 0.8);
      B(0.14, 2, 0.14, 0x4a3620, -0.95, 1.4, -5); B(0.14, 2, 0.14, 0x4a3620, 0.95, 1.4, -5); B(2.3, 0.14, 0.9, 0x6a3a28, 0, 2.45, -5);
      voiture(-4, -11.5, 0.1, true, true); voiture(5.5, 8, PI / 2, true, true); voiture(-6, 1, 2.2, true, true);
      conteneur("voiture", 4.5, -13.5, 0.2); conteneur("baril", 5, 1.5); conteneur("caisse", -6.5, 9);
      arbre(-5, -7, 4.5, true); arbre(6, -6, 4, false); arbre(-17, -3.5, 5, false); arbre(17, -4, 5, false);
      o.cloture(-17.5, -8, 9.6); o.cloture(8, 17.5, 9.6);
      o.lampadaire(-5, 3); o.lampadaire(5, -2); o.lumiere(-11, 2.2, -12, 0xffa050, 20, 10); o.lumiere(10.5, 2.2, -12, 0xffa050, 20, 10);
      o.desordre(20, -9, 9, -10, 10); o.foret();
    },
    hopital(o) {
      const { B, C, M, r, L, mur, batiment, conteneur, voiture, pan, beton } = o;
      o.sol(0xc8ccd0); o.route(); beton(34, 28, 0, -1, 0xd0d4d8);
      batiment(0, -9.5, 28, 13, { mur: 0x8a9aa4, liseret: 0xe8f4f8, enseigne: "✚ HÔPITAL SAINT-ROCH", fondEnseigne: "#d8e4e8", encre: "#b01c14", portes: [["s", 0, 4.2], ["s", -10, 2.8], ["s", 10, 2.8]], sol: 0x6a7478, carrelage: 0x8c989c });
      for (const x of [-5.2, 5.2]) { pan(x, -14, 0.3, 4, 1.4, 0x8a9aa4, 0xe8f4f8); pan(x, -6.2, 0.3, 3.4, 1.15, 0x8a9aa4, 0xe8f4f8); }
      const lit = (x, z) => { B(1.1, 0.35, 2, 0x6a7078, x, 0.35, z); B(1, 0.16, 1.9, 0xd8dce0, x, 0.6, z); B(0.8, 0.12, 0.4, 0xf4f4f4, x, 0.74, z - 0.7); B(0.9, 0.05, 0.9, 0x8a1a14, x, 0.7, z + 0.35, null, false); mur(x, z, 1.1, 2, 0.7); };
      lit(-11.5, -11); lit(-8.5, -11); lit(8.5, -11); lit(11.5, -11);
      conteneur("etagere", -12.5, -15.4); conteneur("frigo", -9.5, -15.4); conteneur("etagere", -7, -15.4); conteneur("etagere", -2, -15.4); conteneur("frigo", 1, -15.4); conteneur("etagere", 7, -15.4); conteneur("etagere", 12.5, -15.4); conteneur("comptoir", 2.5, -8.5); conteneur("caisse", -12.8, -5);  conteneur("caisse", 12.8, -5);
      // ambulance abandonnée et tente de tri
      const g = new o.T.Group(); g.position.set(-9, 0, 3.5); g.rotation.y = 1.25; o.E.monde.add(g);
      B(2.2, 1.7, 3.2, 0xd8dcdc, 0, 1.25, -0.4, g); B(2.1, 1.1, 1.3, 0xc8cccc, 0, 0.95, 1.85, g); B(2.24, 0.28, 3.22, 0xc02018, 0, 1.2, -0.4, g, false); B(0.9, 0.06, 0.26, 0xc02018, 0, 2.14, -0.4, g, false); B(0.26, 0.06, 0.9, 0xc02018, 0, 2.14, -0.4, g, false);
      for (const [x, z] of [[-1, 1.7], [1, 1.7], [-1, -1.3], [1, -1.3]]) { const w = C(0.42, 0.42, 0.3, 10, 0x15161a, x, 0.42, z, g); w.rotation.z = PI / 2; }
      mur(-9, 3.5, 4.4, 2.4, 1.6);
      const tente = o.E.mesh(new o.T.ConeGeometry(2.4, 2, 4), M(0x5a6a3a), 11, 1, 3); tente.rotation.y = PI / 4; mur(11, 3, 3, 3, 1.6);
      voiture(4.5, 7, PI / 2, true, true); voiture(-15, -0.5, 0.2, true, true); voiture(15, 8, 0.1, true, true);
      conteneur("voiture", -3.5, 5, 2.9); conteneur("caisse", 8, 3); conteneur("caisse", 14, 1.5); conteneur("baril", -14, 8);
      o.lampadaire(-16.5, 0.5, 0xd0e8ff); o.lampadaire(16.5, 0, 0xd0e8ff); o.lumiere(-7, 2.6, -10, 0xc0f0ff, 22, 12); o.lumiere(7, 2.6, -10, 0xff8070, 18, 11);
      o.desordre(30, -13, 13, -13, 9); o.foret();
    },
    barrage(o) {
      const { B, C, M, r, L, mur, batiment, conteneur, voiture, beton } = o;
      o.sol(0xc8c0b0); o.route(); beton(12, 40, 0, -4, 0x9c9c98); beton(34, 16, 0, -6, 0xa8a49c);
      const bloc = (x, z, rot) => { const cote = Math.abs(Math.sin(rot)) > 0.7; const m = B(2.2, 0.75, 0.6, 0xb4b0a4, x, 0.38, z); m.rotation.y = rot; B(cote ? 0.62 : 0.5, 0.2, cote ? 0.5 : 0.62, 0xd87018, x, 0.66, z, null, false); mur(x, z, cote ? 0.6 : 2.2, cote ? 2.2 : 0.6, 0.75); };
      bloc(-3.5, 5, 0); bloc(3.2, 1.5, 0); bloc(-2.6, -3, 0); bloc(-6, -13.5, PI / 2); bloc(6.5, -13.5, PI / 2); bloc(9, 4, PI / 2);
      // la barrière et son levier
      C(0.22, 0.26, 1.4, 8, 0x30343c, -4.5, 0.7, -14); C(0.22, 0.26, 1.4, 8, 0x30343c, 4.5, 0.7, -14);
      const bar = new o.T.Group(); bar.position.set(-4.5, 1.25, -14); o.E.monde.add(bar);
      for (let i = 0; i < 9; i++) B(1.0, 0.22, 0.18, i % 2 ? 0xd8d8d0 : 0xc02a1c, 0.5 + i, 0, 0, bar);
      L.barriere = bar; L.barriereMur = mur(0, -14, 9, 0.4, 0.9);
      L.levier = { x: 6.2, z: -10.5 };
      B(0.9, 1.1, 0.6, 0x2c4a58, 6.2, 0.55, -11.2); mur(6.2, -11.2, 0.9, 0.6, 1); const lv = B(0.12, 0.8, 0.12, 0xe0b020, 6.2, 1.35, -11.2); lv.rotation.z = -0.6; L.levierMesh = lv;
      batiment(-12, -7, 9, 8, { mur: 0x4a5844, liseret: 0xa0b088, enseigne: "POSTE DE CONTRÔLE", fondEnseigne: "#2c3820", portes: [["e", 1, 2.8], ["s", -1, 2.4]], fond: 2.2 });
      conteneur("etagere", -15, -10.4); conteneur("comptoir", -11, -10.2); conteneur("caisse", -15.5, -5);
      const cont = (x, z, w, d, c, h) => { B(w, h || 2.2, d, c, x, (h || 2.2) / 2, z); for (let i = 0; i < 5; i++) B(0.08, (h || 2.2) - 0.2, d + 0.06, c === 0x8a3a24 ? 0x6a2a18 : 0x24485a, x - w / 2 + 0.4 + i * (w - 0.8) / 4, (h || 2.2) / 2, z, null, false); mur(x, z, w, d, 2); };
      cont(13, -12, 6, 2.6, 0x8a3a24); cont(14, -5.5, 2.6, 5, 0x2e5e74); cont(-14, 5, 5, 2.4, 0x2e5e74, 1.8);
      // mirador
      for (const [x, z] of [[9.5, -17], [11.5, -17], [9.5, -15.5], [11.5, -15.5]]) B(0.18, 3.6, 0.18, 0x4a3a28, x, 1.8, z);
      B(2.8, 0.2, 2.2, 0x5a4830, 10.5, 3.6, -16.2); B(2.8, 0.7, 0.1, 0x5a4830, 10.5, 4.05, -15.1); mur(10.5, -16.2, 2.4, 2, 2);
      voiture(-8, 2.5, 0.35, true, true); voiture(5, -6.5, 2.7, true, true); voiture(13, 8.5, PI / 2, true, true);
      conteneur("voiture", -9, 9, PI / 2); conteneur("voiture", 2.5, 8, 0.2); conteneur("caisse", 10, -9); conteneur("caisse", 15.5, 0); conteneur("baril", -7, -15.5); conteneur("baril", 16, -15.5); conteneur("caisse", -16, 0);
      o.lampadaire(-6.5, -2); o.lampadaire(6.5, -2); o.lampadaire(-6.5, 10); o.lumiere(10.5, 3, -14.5, 0xff5040, 22, 12); o.lumiere(-12, 2.2, -7, 0xffb060, 18, 10);
      o.desordre(24, -12, 12, -12, 10); o.foret();
    },
    ferme(o) {
      const { B, C, M, r, L, mur, batiment, conteneur, voiture, cloture, arbre } = o;
      o.sol(0xf0dca8); o.route(); o.dalle(30, 18, 0, -2, 0x4a3a28, 0.008);
      batiment(-8, -11, 15, 11, { mur: 0x8a2e20, liseret: 0xf0d8b8, enseigne: "FERME DU GUÉ", portes: [["s", 0, 5], ["e", 0, 2.8]], sol: 0x6a5230, cadre: 0xe8d0b0, fond: 2.9 });
      conteneur("caisse", -14, -15); conteneur("caisse", -13, -15.2); conteneur("etagere", -10, -15.8); conteneur("caisse", -3, -15); conteneur("baril", -2, -8);
      batiment(11, -11.5, 10, 9, { mur: 0xb8a078, liseret: 0xf4e4c0, portes: [["s", -1, 2.8], ["o", 1, 2.4]], sol: 0x6a4c34 });
      conteneur("frigo", 7.8, -15.4); conteneur("etagere", 13, -15.4); conteneur("comptoir", 14.4, -11, PI / 2);
      C(1.7, 1.7, 5, 12, 0x9aa0a4, 2.5, 2.5, -16); o.E.mesh(new o.T.ConeGeometry(1.9, 1.2, 12), M(0x6a3428), 2.5, 5.6, -16); mur(2.5, -16, 3, 3, 2);
      const botte = (x, z, h) => { const m = C(0.75, 0.75, 1.3, 12, 0xd0a840, x, 0.75, z); m.rotation.z = PI / 2; if (h) { const n = C(0.7, 0.7, 1.2, 12, 0xc09830, x, 2.0, z); n.rotation.z = PI / 2; } mur(x, z, 1.35, 1.5, h ? 2 : 0.9); };
      botte(-2, -2.5, 1); botte(-3.6, -2.2); botte(6.5, 2.5); botte(7.9, 3.1, 1); botte(-12, 1); botte(13, -2);
      // champ de maïs : on s'y cache, ils aussi
      for (let i = 0; i < 90; i++) { const x = r.entre(-17.5, -7), z = r.entre(4, 10.5); B(0.1, r.entre(0.8, 1.2), 0.1, r.chance(0.5) ? 0x8a8a30 : 0xa89438, x, 0.5, z, null, false); }
      cloture(-17.5, -6, 11.2); cloture(7, 17.5, 11.2); cloture(5, 10.5, -3.5);
      voiture(14.5, 4, 0.3, true, true); voiture(-10, -2, PI / 2, true, true); voiture(2, 6.5, 2.4, true, true);
      conteneur("voiture", 11, 7.5, PI / 2); conteneur("caisse", -15.5, -3); conteneur("caisse", 16, -4); conteneur("baril", 3, -8); conteneur("caisse", -4, 7);
      arbre(17, -1, 5.5, false); arbre(-17.5, -6, 5, true); arbre(3.5, 10, 3.5, true);
      o.lampadaire(-4, 9); o.lampadaire(16.5, -6); o.lumiere(-8, 2.8, -11, 0xffa040, 26, 13); o.lumiere(11, 2.4, -11.5, 0xffc070, 18, 10);
      o.desordre(18, -14, 14, -6, 9); o.foret();
    },
    marina(o) {
      const { B, C, M, r, L, mur, batiment, conteneur, voiture, beton } = o;
      o.sol(0xc0ccc0); o.route(); beton(28, 28, -4, -1, 0xaab0b0);
      // l'eau à droite, avec deux pontons praticables
      o.dalle(40, 40, 28.5, -9.5, 0x143040, 0.025);
      for (let i = 0; i < 26; i++) o.dalle(r.entre(1, 3), 0.07, r.entre(10, 20), r.entre(-18, 9), 0x3a6a80, 0.04);
      const eau = (x0, x1, z0, z1) => mur((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, 0.2, { eau: true });
      eau(9, 19, -19, -10.2); eau(9, 19, -7.2, 0.8); eau(9, 19, 3.8, 11);
      for (const z of [-8.7, 2.3]) { B(10, 0.14, 3, 0x7a5c3a, 14, 0.08, z, null, false); for (let x = 9.5; x < 19; x += 1.1) B(0.07, 0.02, 3, 0x4a3822, x, 0.16, z, null, false); for (const x of [11, 15, 18.6]) for (const s of [-1.45, 1.45]) C(0.14, 0.16, 0.8, 6, 0x4a3622, x, 0.4, z + s); }
      const bateau = (x, z, c, rot) => { const g = new o.T.Group(); g.position.set(x, 0, z); g.rotation.y = rot; o.E.monde.add(g); B(4.4, 0.7, 1.8, c, 0, 0.35, 0, g); const p = o.E.mesh(new o.T.ConeGeometry(0.9, 1.4, 4), M(c), -2.8, 0.35, 0, g); p.rotation.z = PI / 2; p.scale.set(0.5, 1, 1.35); B(1.6, 0.7, 1.4, 0xd8d4c8, 0.6, 1.0, 0, g); B(0.07, 2.4, 0.07, 0x888070, -0.9, 1.8, 0, g); };
      bateau(14.5, -4.8, 0x8a2e24, 0.15); bateau(15, 6, 0x2c4c6a, -0.1); bateau(14, -13.5, 0xb89430, 0.05);
      conteneur("caisse", 17.8, -9.3); conteneur("caisse", 17.8, 2.9); conteneur("baril", 13, -7.9); conteneur("baril", 12, 1.5);
      batiment(-8, -12, 13, 9, { mur: 0x2e5468, liseret: 0x90c8d8, enseigne: "CAPITAINERIE", fondEnseigne: "#14384c", encre: "#d8f4ff", portes: [["s", 1, 3.2], ["e", 1, 2.6]] });
      conteneur("etagere", -13, -15.4); conteneur("etagere", -11.4, -15.4); conteneur("frigo", -5, -15.4); conteneur("comptoir", -7.5, -13); conteneur("caisse", -13.5, -9);
      // coques en cale sèche
      bateau(-12, 1, 0x7a7468, 1.2); mur(-12, 1, 2.4, 4.6, 1.2); bateau(-2, -4, 0x3a6a54, 0.1); mur(-2, -4, 5.2, 2, 1.2);
      voiture(3.5, 6.5, 0.2, true, true); voiture(-8, 8, PI / 2, true, true); voiture(3, -12.5, 0.1, true, true);
      conteneur("voiture", -15.5, 6, 0); conteneur("baril", 6, -3); conteneur("caisse", 6.5, -15.5); conteneur("baril", -16, -4); conteneur("caisse", 2, 1);
      o.lampadaire(-16.5, 11, 0xa0d0ff); o.lampadaire(7.6, -5, 0xa0d0ff); o.lampadaire(7.6, 5.5, 0xa0d0ff); o.lumiere(-8, 2.4, -12, 0xffb060, 22, 11);
      o.desordre(22, -15, 7, -6, 10); o.foret({ sans: (x, z) => x > 8 });
    },
    // la finale : le quai des Salines. Le bac approche par le nord.
    bac(o) {
      const { B, C, M, r, L, mur, conteneur, voiture, beton, T } = o;
      const E = o.E;
      o.sol(0xb8b0a8); beton(40, 26, 0, 4, 0xaaaaaa);
      // la mer
      const mer = B(160, 0.02, 100, M(0x15384a, { roughness: 0.35, metalness: 0.15 }), 0, 0.03, -59, null, false);
      mer.receiveShadow = true;
      const vagues = [];
      for (let i = 0; i < 60; i++) vagues.push(o.dalle(r.entre(1.5, 5), 0.1, r.entre(-30, 30), r.entre(-48, -11), 0x4a7e90, 0.06));
      L.anims.push((t) => vagues.forEach((v, i) => { v.scale.x = 0.7 + 0.3 * Math.sin(t * 1.4 + i); }));
      B(38, 0.5, 0.7, 0x6a6660, 0, 0.22, -9.4);                                          // bord du quai
      for (let x = -17; x <= 17; x += 3.4) if (Math.abs(x) > 3) C(0.22, 0.28, 0.7, 8, 0x1c1e22, x, 0.75, -9.4);
      mur(-10.6, -14.2, 16.8, 9.8, 0.2, { eau: true }); mur(10.6, -14.2, 16.8, 9.8, 0.2, { eau: true });
      L.passerelle = mur(0, -9.5, 4.6, 0.5, 0.2, { eau: true });
      L.bornes = { x0: -18.5, x1: 18.5, z0: -14.5, z1: 18.5 };
      // la passerelle d'embarquement (apparaît quand le bac accoste)
      const pas = new T.Group(); E.monde.add(pas); pas.visible = false;
      B(4.2, 0.2, 5.4, 0x8a6a44, 0, 0.2, -11.8, pas, false); for (const s of [-2.05, 2.05]) B(0.14, 0.8, 5.4, 0xe0c040, s, 0.6, -11.8, pas);
      L.passerelleMesh = pas;
      L.embarquement = { x: 0, z: -12.4 };
      // le bac
      const bac = new T.Group(); E.monde.add(bac); bac.position.set(0, 0, -60);
      B(16, 1.3, 6.4, 0x27384a, 0, 0.55, 0, bac); B(16.3, 0.22, 6.7, 0xc03a24, 0, 1.0, 0, bac, false);
      B(15.4, 0.1, 5.8, 0x6a5a44, 0, 1.25, 0, bac, false);
      B(5.2, 2.1, 3, 0xe4ded0, -4.2, 2.35, -0.8, bac); B(3.2, 1, 2.4, 0xe4ded0, -4.2, 3.9, -0.8, bac); B(5.4, 0.2, 3.2, 0x27384a, -4.2, 3.45, -0.8, bac, false);
      for (let i = 0; i < 4; i++) B(0.7, 0.6, 0.08, M(0xffd890, { emissive: 0xffb040, emissiveIntensity: 1.2 }), -5.9 + i * 1.15, 2.5, 0.72, bac, false);
      C(0.55, 0.65, 2, 10, 0xb8301c, 4.6, 2.3, -1.2, bac); C(0.58, 0.58, 0.3, 10, 0x15171a, 4.6, 3.4, -1.2, bac);
      for (let x = -7.6; x <= 7.6; x += 1.26) if (Math.abs(x) > 2.1) B(0.08, 0.8, 0.08, 0xd8d4c8, x, 1.7, 3.05, bac);
      const nom = o.enseigne("LES SALINES", 3.4, 0.55, 3.28, 4.6, "#27384a", "#f4ecd8"); bac.add(nom);
      const lueur = new T.Sprite(new T.SpriteMaterial({ map: E.TEX_LUEUR, color: 0xffd070, transparent: true, opacity: 0.8, blending: T.AdditiveBlending, depthWrite: false, fog: false }));
      lueur.position.set(0, 5, 0); lueur.scale.set(7, 7, 1); bac.add(lueur);
      L.bac = bac;
      // les deux treuils des amarres
      L.treuils = [];
      for (const [i, x] of [[0, -9.5], [1, 9.5]]) {
        B(1.4, 0.35, 1.0, 0x3a3e46, x, 0.18, -7.6); const tb = C(0.45, 0.45, 1.1, 10, 0xe0a020, x, 0.75, -7.6); tb.rotation.z = PI / 2;
        B(0.1, 0.7, 0.1, 0xc8c8c0, x + 0.7, 1.05, -7.6);
        mur(x, -7.6, 1.4, 0.9, 0.8);
        L.treuils.push({ x, z: -6.6, tambour: tb, halo: E.halo(0xffc040, 4, 4, 0, x, -6.8) });
      }
      // la corne d'appel
      C(0.14, 0.18, 2.6, 8, 0x2a2e36, 4.2, 1.3, -6.8); const pav = C(0.5, 0.14, 0.9, 10, 0xd8b030, 4.2, 2.7, -7.1); pav.rotation.x = -1.35; mur(4.2, -6.8, 0.5, 0.5, 1.5);
      L.corne = { x: 4.2, z: -5.9 };
      // la grue : lâche un conteneur sur la horde
      B(1.6, 0.4, 1.6, 0x3a3e46, -13, 0.2, -2); B(0.55, 6.4, 0.55, 0xe0a020, -13, 3.2, -2); mur(-13, -2, 1.6, 1.6, 2);
      const bras = new T.Group(); bras.position.set(-13, 6.4, -2); E.monde.add(bras);
      B(10, 0.35, 0.35, 0xe0a020, 4, 0, 0, bras); B(1.6, 0.8, 0.8, 0x30343c, -1.4, 0, 0, bras);
      const cable = B(0.07, 1.6, 0.07, 0x15171a, 8.4, -0.9, 0, bras, false);
      const charge = new T.Group(); E.monde.add(charge); charge.position.set(-4.6, 4.2, -2);
      B(3.2, 1.5, 2, 0x8a3a24, 0, 0, 0, charge); for (let i = 0; i < 4; i++) B(0.1, 1.35, 2.06, 0x6a2a18, -1.2 + i * 0.8, 0, 0, charge, false);
      L.grue = { x: -13, z: -0.4, bras, cable, charge, cible: { x: -3, z: 3 } };
      L.cibleGrue = E.anneau(0xff5030, 3.6, E.monde, 0.28); L.cibleGrue.position.set(-3, 0.08, 3);
      charge.position.set(-3, 5.4, 3); bras.rotation.y = -Math.atan2(5, 10); cable.position.x = 11.1;
      const cont = (x, z, w, d, c) => { B(w, 1.6, d, c, x, 0.8, z); for (let i = 0; i < 4; i++) B(0.1, 1.4, d + 0.06, 0x1c2c34, x - w / 2 + 0.5 + i * (w - 1) / 3, 0.8, z, null, false); mur(x, z, w, d, 1.5); };
      cont(-9, 6.5, 4.4, 2.2, 0x2e5e74); cont(8.5, 4, 4.4, 2.2, 0x6a7a34); cont(13.5, 10, 2.2, 4.4, 0x8a3a24);
      voiture(-15.5, 9, 0.2, true, true); voiture(4, 11, PI / 2, true, true); voiture(15.5, -2.5, 0.1, true, true);
      conteneur("caisse", -6, -6.8, 0); conteneur("caisse", 13, -6.5, 0); conteneur("caisse", -16, 2); conteneur("caisse", 6, 8); conteneur("baril", 0, 7);
      o.enseigne("QUAI DES SALINES", 0, 3.4, 14.6, 0.01);
      o.lampadaire(-6.5, -7.2, 0xffc070); o.lampadaire(7.2, -7.2, 0xffc070); o.lampadaire(-16.5, 6, 0xffb060); o.lampadaire(16.5, 6, 0xffb060);
      L.vehicule = { x: -6, z: 15 }; L.depart = [{ x: -1.2, z: 9.5 }, { x: 1.2, z: 9.5 }];
      o.desordre(20, -14, 14, -5, 11); o.foret({ sans: (x, z) => z < -6 });
    },
    // la planque : une maison avec six ouvertures à clouer
    planque(o) {
      const { B, C, M, r, L, mur, pan, T } = o;
      const E = o.E;
      o.sol(0xb0b8a0);
      o.dalle(14.4, 10.4, 0, 0, 0x6a4c30, 0.03);
      for (let z = -4.6; z < 5; z += 0.9) o.dalle(14.3, 0.06, 0, z, 0x4a3420, 0.045);
      o.dalle(5, 3.4, -1, 0.2, 0x6a2a22, 0.05);
      L.bornes = { x0: -17, x1: 17, z0: -14, z1: 14 };
      const MUR = 0x7a6450, LI = 0xd8c0a0;
      const OUV = 2.2;
      const cotes = [
        { horiz: true, pos: -5, de: -7, a: 7, h: 2.3, trous: [-3.6, 3.6] },
        { horiz: true, pos: 5, de: -7, a: 7, h: 0.62, trous: [-4, 1.8] },
        { horiz: false, pos: -7, de: -5, a: 5, h: 1.15, trous: [0.3] },
        { horiz: false, pos: 7, de: -5, a: 5, h: 1.15, trous: [-0.3] },
      ];
      for (const c of cotes) {
        let u = c.de;
        const seg = (a, b) => { if (b - a < 0.2) return; if (c.horiz) pan((a + b) / 2, c.pos, b - a + 0.05, 0.38, c.h, MUR, LI).fragile = false; else pan(c.pos, (a + b) / 2, 0.38, b - a + 0.05, c.h, MUR, LI).fragile = false; };
        for (const t of c.trous) {
          seg(u, t - OUV / 2); u = t + OUV / 2;
          const x = c.horiz ? t : c.pos, z = c.horiz ? c.pos : t;
          const nx = c.horiz ? 0 : Math.sign(c.pos), nz = c.horiz ? Math.sign(c.pos) : 0;
          const porte = c.horiz && c.pos > 0 && t > 0;
          for (const s of [-OUV / 2, OUV / 2]) B(c.horiz ? 0.22 : 0.46, 1.55, c.horiz ? 0.46 : 0.22, 0x2e2016, x + (c.horiz ? s : 0), 0.78, z + (c.horiz ? 0 : s));
          const planches = [];
          for (let i = 0; i < 3; i++) {
            const p = B(c.horiz ? OUV + 0.35 : 0.16, 0.26, c.horiz ? 0.16 : OUV + 0.35, i === 1 ? 0xb88a4c : 0xa87a40, x, 0.36 + i * 0.44, z);
            if (c.horiz) p.rotation.z = (i - 1) * 0.07 + 0.02; else p.rotation.x = (i - 1) * 0.07 + 0.02;
            p.visible = false; planches.push(p);
          }
          const barre = mur(x, z, c.horiz ? OUV : 0.34, c.horiz ? 0.34 : OUV, 0.9);
          barre.actif = false;
          const h = E.halo(0xffa030, 3, 3, 0.3, x - nx * 0.8, z - nz * 0.8);
          L.ouvertures.push({ x, z, nx, nz, ex: x + nx * 1.0, ez: z + nz * 1.0, ix: x - nx * 1.2, iz: z - nz * 1.2, mur: barre, planches, halo: h, porte, pv: 0 });
        }
        seg(u, c.de === -7 ? 7 : 5);
      }
      // un peu de mobilier
      const meuble = (w, h, d, c, x, z) => { B(w, h, d, c, x, h / 2, z); mur(x, z, w, d, h, { meuble: true }); };
      meuble(1.8, 0.7, 1, 0x5a3a22, 0.2, -1.6); meuble(2.2, 0.6, 0.9, 0x44546a, 4.6, 2.6); B(2.2, 0.9, 0.25, 0x44546a, 4.6, 0.75, 3.05);
      meuble(1.2, 0.5, 2.1, 0xb8b4a8, -5.9, -3.2);
      o.E.etagere(6.3, -3.9, 0); mur(6.3, -3.9, 1.2, 0.62, 1.6);
      o.conteneur("caisse", -5.8, 3.6, 0, { stock: true });
      // cheminée : la seule lumière chaude
      B(1.8, 1.4, 0.5, 0x4a4a50, 0, 0.7, -4.5); B(0.9, 0.6, 0.1, M(0xff7020, { emissive: 0xff5000, emissiveIntensity: 2 }), 0, 0.4, -4.22, null, false);
      mur(0, -4.5, 1.8, 0.5, 1.4);
      E.lampe(0, 1.6, -3.4, 0xff8030, 30, 13); E.halo(0xff7020, 9, 8, 0.22, 0, -2.2);
      E.lampe(0, 5, 9, 0x6080d0, 20, 16); E.lampe(-10, 4, -2, 0x6080d0, 14, 14); E.lampe(10, 4, -2, 0x6080d0, 14, 14);
      for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; const x = Math.cos(a) * r.entre(13, 16), z = Math.sin(a) * r.entre(10, 12.5); if (z < 7) o.arbre(x, z, r.entre(2.5, 5), r.chance(0.5)); }
      o.voiture(-11, 7.5, 1.3, true, false);
      L.vehicule = { x: 8.5, z: 9 }; L.depart = [{ x: -1.5, z: 1.5 }, { x: 1.5, z: 1.5 }];
      o.desordre(20, -13, 13, -10, 11); o.foret();
    },
  };

  function construire(type, graine) {
    const r = ZR.rng((graine | 0) * 31 + 7);
    const o = outils(r);
    const f = LIEUX[type] || LIEUX.station;
    f(o);
    const L = o.L;
    L.type = LIEUX[type] ? type : "station";
    L.but = BUTS[L.type] || null;
    // les Cendreux arrivent par les bords
    const b = L.bornes;
    for (let i = -14; i <= 14; i += 4.6) { L.bords.push({ x: b.x0 + 1, z: Math.max(b.z0 + 1.5, Math.min(b.z1 - 1.5, i)) }, { x: b.x1 - 1, z: Math.max(b.z0 + 1.5, Math.min(b.z1 - 1.5, i)) }); if (L.type !== "bac") L.bords.push({ x: i, z: b.z0 + 1 }); L.bords.push({ x: i, z: b.z1 - 1 }); }
    // les objets de l'objectif : répartis loin les uns des autres et loin de l'entrée
    if (L.but && L.type !== "bac" && L.type !== "planque") {
      const cand = L.conteneurs.filter(c => c.z < 6);
      const choisis = [];
      const dep = L.depart[0];
      let prem = r.melange(cand).sort((a, c) => ZR.dist(c, dep) - ZR.dist(a, dep))[r.entier(0, 3)] || cand[0];
      choisis.push(prem);
      while (choisis.length < L.but.n && choisis.length < cand.length) {
        let best = null, bs = -1;
        for (const c of cand) {
          if (choisis.includes(c)) continue;
          const s = Math.min(...choisis.map(q => ZR.dist(q, c))) + Math.min(14, ZR.dist(c, dep)) * 0.4 + r() * 4;
          if (s > bs) { bs = s; best = c; }
        }
        choisis.push(best);
      }
      choisis.forEach(c => { c.but = true; });
    }
    return L;
  }

  return { construire, BUTS };
})();
