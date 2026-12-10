// Zombie route — les écrans de la boucle : départ, intro, carte, événement, butin, bivouac, fin.
// Chaque écran : l'hôte tient l'état (this.s), les deux téléphones l'affichent ; les touches passent par ZR.action.
"use strict";
(function () {
  const P = () => ZR.partie;
  const esc = (t) => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const img = (n, c) => "<img class='" + (c || "") + "' src='img/" + n + ".webp' alt='' draggable='false'>";
  const musique = (n) => { if (ZR.son) ZR.son.musique(n); };
  const son = (n) => ZR.fx("son", { n });
  const autre = () => 1 - ZR.moi;
  const nomJ = (j) => j === ZR.moi ? "Toi" : ZR.solo ? "Ton ami" : "Ami";
  // les dessins du jeu pour les ressources (identiques sur iPhone et Android)
  const ico = (k) => ZR.ui.icone ? ZR.ui.icone(k) : ZR.RESSOURCES[k].icone;
  const dessinerIcones = (t) => Object.keys(ZR.RESSOURCES).reduce((a, k) => k === "soins" ? a : a.split(ZR.RESSOURCES[k].icone).join(ico(k)), t);
  const barre = (v, c) => "<u class='zb'><i style='width:" + Math.round(ZR.clamp(v, 0, 1) * 100) + "%;background:" + c + "'></i></u>";

  // ------------------------------------------------------------ décor 3D derrière les menus
  let deco = null;
  function decor(o) {
    const E = ZR.moteur, R = ZR.rng(o.graine || 4);
    E.nouveauMonde({ heure: o.heure });
    deco = { t: 0, o, zombies: [], braise: 0, surv: [], auto: null };
    E.sol("sol", 140, 140, 0, -30);
    E.route(7, 140, -5.5, -30);
    for (let i = 0; i < 34; i++) {
      const cote = R.chance(0.5) ? -1 : 1, x = cote < 0 ? R.entre(-26, -11) : R.entre(5, 24);
      E.arbre(x, R.entre(-45, 3), R.entre(3, 6.5), R.chance(0.45));
    }
    for (let i = 0; i < 10; i++) E.plat("taches_" + R.entier(0, 7), R.entre(-8, 6), R.entre(-14, 4), R.entre(1.2, 3), R.entre(0, 6));
    E.voiture(null, -7, -9, 0.35, true);
    poserVehicule(o.veh || "break");
    if (o.feu !== false) {
      const T = E.T, g = new T.Group(); g.position.set(1.6, 0, 0.4); E.monde.add(g);
      for (let i = 0; i < 4; i++) { const b = E.cyl(0.07, 0.09, 0.9, 5, E.M(0x2b1b10), 0, 0.1, 0, g); b.rotation.z = Math.PI / 2; b.rotation.y = i * 0.8; }
      const f1 = E.mesh(new T.ConeGeometry(0.22, 0.7, 6), new T.MeshBasicMaterial({ color: 0xff8a2c }), 0, 0.45, 0, g, false);
      const f2 = E.mesh(new T.ConeGeometry(0.12, 0.45, 5), new T.MeshBasicMaterial({ color: 0xffd860 }), 0.03, 0.36, 0.05, g, false);
      deco.flammes = [f1, f2];
      E.halo(0xff7a20, 7, 7, 0.55, 1.6, 0.4);
      deco.lampe = E.lampe(1.6, 1.2, 0.5, 0xff8a30, 22, 13);
      deco.surv = [{ s: E.survivant(0), x: 0.2, z: 0.9, yaw: 1.35 }, { s: E.survivant(1), x: 3.1, z: 0.6, yaw: -1.4 }];
    }
    for (let i = 0; i < (o.zombies === undefined ? 4 : o.zombies); i++) {
      deco.zombies.push({ z: E.zombie(i % 3 === 2 ? "traineur" : "errant"), x: R.entre(-12, 11), zz: R.entre(-30, -15), v: R.entre(0.2, 0.55) });
    }
    E.viser(o.cx || 0, o.cz || 0, 0, { instant: true, h: o.h || 4.6, d: o.d || 8.4, avant: 1.4 });
  }
  function poserVehicule(type) {
    const E = ZR.moteur, T = E.T;
    if (deco.auto) E.monde.remove(deco.auto.g);
    const g = new T.Group(); g.position.set(2.2, 0, -3.6); g.rotation.y = 1.15; E.monde.add(g);
    deco.auto = { g, type, m: null };
    if (type === "pied") return;
    let m = null;
    if (ZR.vehicules && ZR.vehicules.modele) { try { m = ZR.vehicules.modele(type, [], g); } catch (e) { console.error(e); } }
    if (!m) E.voiture(g, 0, 0, Math.PI, false);
    deco.auto.m = m;
    E.halo(0xffd9a0, 3.4, 7, 0.22, 0, -4.4, g);
  }
  function animerDecor(dt) {
    if (!deco) return;
    const E = ZR.moteur, d = deco; d.t += dt;
    if (d.flammes) {
      d.flammes.forEach((f, i) => { f.scale.set(1 + Math.sin(d.t * 13 + i * 2) * 0.12, 1 + Math.sin(d.t * 9 + i) * 0.22, 1); });
      d.braise -= dt;
      if (d.braise <= 0) { d.braise = 0.12; E.eclat(1.6, 0.7, 0.4, { n: 1, couleur: 0xffa040, vitesse: 0.35, haut: 1.4, vie: 1.6, gravite: -0.6 }); }
      if (d.lampe) d.lampe.intensity = 18 + Math.sin(d.t * 11) * 3 + Math.sin(d.t * 23) * 2;
    }
    d.surv.forEach(p => p.s.maj(dt, { x: p.x, z: p.z, yaw: p.yaw }));
    d.zombies.forEach(z => { z.zz += z.v * dt; if (z.zz > -11) z.zz = -32; z.z.maj(dt, { x: z.x, z: z.zz, yaw: 0, vit: z.v }); });
    if (d.auto && d.auto.m && d.auto.m.maj) d.auto.m.maj(dt, { vitesse: 0, virage: 0 });
    E.viser((d.o.cx || 0) + Math.sin(d.t * 0.17) * 0.5, (d.o.cz || 0) + Math.sin(d.t * 0.11) * 0.3, dt, { h: d.o.h || 4.6, d: d.o.d || 8.4, avant: 1.4, vitesse: 2 });
  }

  // les durées qui s'écoulent ne comptent pas comme un changement d'écran
  const signe = (v) => JSON.stringify(v, (k, x) => k === "delai" || k === "reste" ? undefined : x);

  // ------------------------------------------------------------ fabrique d'écran
  const ecrans = {};
  function ecran(nom, def) {
    const s = ecrans[nom] = ZR.scenes[nom] = {
      hud: false,
      entrer(p) {
        this.p = p || {}; this.sig = ""; this.t = 0; this.local = {}; this.fait = false;
        this.s = def.initial.call(this, this.p);
        if (def.entrer) def.entrer.call(this, this.p);
        document.body.classList.add("zr-ecran");
        this.racine = ZR.ui.panneau("", "zr zrp-" + nom);
        this.racine.addEventListener("click", (e) => {
          const el = e.target.closest("[data-k]");
          if (el && el.classList.contains("off")) return;
          const k = el ? el.dataset.k : "fond", v = el ? el.dataset.v : null;
          if (el && ZR.son) ZR.son.jouer("clic");
          if (def.local && def.local.call(this, k, v)) { this.sig = ""; return; }
          ZR.action("zr_menu", { sc: nom, k, v });
        });
      },
      simuler(dt) { if (def.simuler) def.simuler.call(this, dt); },
      etat() { return this.s; },
      recevoir(st) { this.s = st; },
      dessiner(dt) {
        this.t += dt; animerDecor(dt);
        const sig = def.signature ? def.signature.call(this) : signe([this.s, this.local, ZR.run && [ZR.run.sac, ZR.run.veh, ZR.run.joueurs]]);
        if (sig !== this.sig) {
          const premier = !this.sig && !this.dessine; this.sig = sig;
          this.racine.innerHTML = dessinerIcones(def.html.call(this));
          this.racine.classList.toggle("entree", premier || this.t < 0.9);
          this.dessine = true;
        }
        if (this.t > 1.2) this.racine.classList.remove("entree");
        const cpt = this.racine.querySelector(".cpt");
        if (cpt) { const n = Math.max(1, Math.ceil(this.s.reste || 0)) + " s"; if (cpt.textContent !== n) cpt.textContent = n; }
        if (def.anime) def.anime.call(this, dt);
      },
      sortir() { this.dessine = false; document.body.classList.remove("zr-ecran"); },
    };
    s.agir = def.agir ? def.agir.bind(s) : null;
    return s;
  }
  ZR.surAction("zr_menu", (d, j) => {
    if (d.sc !== ZR.nomScene) return;
    const s = ecrans[d.sc];
    if (s && s.agir) s.agir(d.k, d.v, j);
  });

  // ------------------------------------------------------------ vote à deux (désaccord : tirage au sort ; silence : le premier l'emporte)
  const ATTENTE_VOTE = 20, ATTENTE_ATOUT = 30;
  const voteVide = () => ({ votes: [null, null], choisi: null, tirage: null, delai: 0, reste: 0 });
  function voter(s, v, j) {
    if (s.choisi !== null) return;
    const premier = s.votes[0] === null && s.votes[1] === null;
    s.votes[j] = v; son("clic");
    if (ZR.solo) { s.votes[1] = v; s.choisi = v; s.delai = 0.45; }
    else if (s.votes[0] !== null && s.votes[1] !== null) {
      s.choisi = s.votes[Math.floor(Math.random() * 2)];
      if (s.votes[0] === s.votes[1]) s.delai = 0.8;
      else { s.tirage = [s.votes[0], s.votes[1]]; s.delai = 2.4; ZR.fx("son", { n: "combo" }); }
    } else if (premier) s.reste = ATTENTE_VOTE;
  }
  function avancerVote(sc, dt, resoudre) {
    const s = sc.s;
    if (sc.fait) return;
    if (s.choisi === null) {
      const j = s.votes[0] !== null ? 0 : s.votes[1] !== null ? 1 : -1;
      if (j < 0) return;
      s.reste -= dt;
      // l'ami est parti ou rêvasse : on n'attend pas indéfiniment
      if (ZR.solo || s.reste <= 0) { s.choisi = s.votes[j]; s.delai = 0.6; son("clic"); }
      return;
    }
    s.delai -= dt;
    if (s.delai <= 0) { sc.fait = true; resoudre(s.choisi); }
  }
  // roulette : la surbrillance saute entre les deux choix, ralentit, s'arrête sur le gagnant
  function animerTirage(sc, dt) {
    const s = sc.s;
    if (!s.tirage) { sc.roue = 0; return; }
    sc.roue = (sc.roue || 0) + dt;
    const D = 1.7, t = Math.min(sc.roue, D), sauts = Math.floor(14 * (1 - Math.pow(1 - t / D, 2)));
    const gagnant = s.tirage.indexOf(s.choisi);
    const idx = (sauts + gagnant + 14) % 2;
    const v = s.tirage[idx];
    if (sc.dernierSaut !== sauts) { sc.dernierSaut = sauts; if (ZR.son) ZR.son.jouer("clic"); }
    sc.racine.querySelectorAll("[data-vote]").forEach(el => {
      el.classList.toggle("tire", el.dataset.vote === String(v) && t < D);
      el.classList.toggle("elu", el.dataset.vote === String(s.choisi) && t >= D);
    });
  }
  function jetons(s, v) {
    let h = "";
    for (let j = 0; j < (ZR.solo ? 1 : 2); j++) if (s.votes[j] === v) h += "<span class='jeton j" + j + "'>" + nomJ(j) + "</span>";
    return h ? "<div class='jetons'>" + h + "</div>" : "";
  }
  const classeVote = (s, v) => (s.votes[ZR.moi] === v ? " mien" : "") + (s.choisi === v && !s.tirage ? " elu" : "") + (s.choisi !== null && s.choisi !== v && !s.tirage ? " ecarte" : "");
  function consigneVote(s, avant) {
    if (s.tirage) return "Pas d'accord… le sort décide !";
    if (s.choisi !== null) return "C'est parti !";
    if (ZR.solo) return avant;
    if (s.votes[ZR.moi] !== null) return "En attente de ton ami… <b class='cpt'></b>";
    if (s.votes[autre()] !== null) return "Ton ami a choisi. À toi ! <b class='cpt'></b>";
    return avant;
  }

  function ressources(cles) {
    const r = ZR.run;
    return "<div class='res'>" + (cles || ["essence", "pieces", "vivres", "munitions", "planches", "leurres"]).map(k => "<span class='" + (r.sac[k] ? "" : "zero") + "'>" + ZR.RESSOURCES[k].icone + "<b>" + (r.sac[k] || 0) + "</b></span>").join("") + "</div>";
  }

  // ============================================================ DÉPART (entre les runs)
  const DEPARTS = ["break", "moto", "van", "glacier"];
  ecran("depart", {
    initial(p) { return { meta: JSON.parse(JSON.stringify(p.meta || P().lireMeta())), pret: [false, false] }; },
    entrer() { musique("titre"); decor({ heure: 20.2, graine: 11, veh: this.s.meta.depart, cx: 1.9, cz: -0.6 }); },
    agir(k, v, j) {
      const s = this.s;
      if (k === "acheter") { if (P().acheterDeblocage(v)) son("achat"); }
      else if (k === "veh") P().choisirDepart(v);
      else if (k === "dur") { P().basculerDur(); son(P().lireMeta().dur ? "horde" : "clic"); }
      else if (k === "partir") {
        if (this.fait) return;
        s.pret[j] = !s.pret[j];
        if (ZR.solo || (s.pret[0] && s.pret[1])) { this.fait = true; son("jingle"); return P().commencer(); }
      }
      s.meta = JSON.parse(JSON.stringify(P().lireMeta()));
    },
    anime() { if (deco && deco.auto && deco.auto.type !== this.s.meta.depart) poserVehicule(this.s.meta.depart); },
    html() {
      const m = this.s.meta, s = this.s;
      const vehs = DEPARTS.filter(t => t === "break" || m.achats[t]);
      const moi = s.pret[ZR.moi], lui = !ZR.solo && s.pret[autre()];
      const reste = ZR.DEBLOCAGES.filter(d => !m.achats[d.id]).length;
      return "<div class='gauche'>" +
          "<div class='titre'><h1>Zombie <em>route</em></h1><p>Le dernier bac part pour <b>Les Salines</b>. Là-bas, la cendre meurt.</p></div>" +
          "<div class='palmares'><div><b>" + m.record + "<small> km</small></b><span>record</span></div><div><b>" + m.victoires + "</b><span>traversées</span></div><div><b>" + m.runs + "</b><span>départs</span></div></div>" +
          "<div class='vide'></div>" +
          (m.victoires > 0 ? "<button class='dur" + (m.dur ? " on" : "") + "' data-k='dur'><b>☠️ Cendre épaisse</b><span>" + (m.dur ? "Activée : plus dur, souvenirs +50 %" : "Plus dur, souvenirs +50 %") + "</span></button>" : "") +
          (vehs.length > 1 ? "<div class='departs'>" + vehs.map(t => "<button data-k='veh' data-v='" + t + "' class='" + (m.depart === t ? "on" : "") + "'><i>" + P().infoVeh(t).icone + "</i>" + ({ break: "Break", moto: "Side-car", van: "Camionnette", glacier: "Glaces" })[t] + "</button>").join("") + "</div>" : "") +
          "<button class='partir" + (moi ? " pret" : "") + "' data-k='partir'>" + (moi ? "En attente de ton ami…" : "PARTIR") + (lui && !moi ? "<small>Ton ami est prêt</small>" : "") + "</button>" +
        "</div>" +
        "<div class='droite'><div class='entete'><h2>" + (reste ? "Ce que la route vous a appris" : "Tout est débloqué") + "</h2><span class='souv'>🕯️ <b>" + m.souvenirs + "</b> souvenirs</span></div>" +
          "<div class='boutique'>" + ZR.DEBLOCAGES.map(d => {
            const eu = m.achats[d.id], peut = !eu && m.souvenirs >= d.cout;
            return "<button class='debloc" + (eu ? " eu off" : peut ? " peut" : " off") + "' data-k='acheter' data-v='" + d.id + "'><i>" + d.icone + "</i><div><b>" + d.nom + "</b><span>" + d.texte + "</span></div><em>" + (eu ? "✓" : "🕯️" + d.cout) + "</em></button>";
          }).join("") + "</div></div>";
    },
  });

  // ============================================================ INTRO (10 s, passable)
  const INTRO = [
    ["Jour 212.", "La cendre a pris les villes. Ceux qui l'ont respirée marchent encore."],
    ["On les appelle les Cendreux.", "Ils entendent tout. La nuit, ils courent."],
    ["Une voix, à la radio :", "« Aux Salines, le sel tue les spores. Le dernier bac part bientôt. »"],
  ];
  ecran("intro", {
    initial() { return {}; },
    entrer() { musique("titre"); decor({ heure: 5.2, graine: 31, zombies: 9, cx: 0, cz: -1.5, h: 5.2, d: 9.5, veh: ZR.run ? ZR.run.veh.type : "break" }); },
    simuler() { if (!this.fait && ZR.temps > 9.6) { this.fait = true; P().debuter(); } },
    agir() { if (!this.fait && ZR.temps > 0.5) { this.fait = true; P().debuter(); } },
    signature() { return "1"; },
    html() {
      return "<div class='recit'>" + INTRO.map((l, i) => "<div style='animation-delay:" + (i * 3 + 0.2) + "s'><b>" + l[0] + "</b><span>" + l[1] + "</span></div>").join("") + "</div><div class='passer'>Touche pour passer ›</div>";
    },
  });

  // ============================================================ CARTE
  const Y = { 1: [50], 2: [27, 73], 3: [15, 50, 85] };
  const X = [24, 40, 56, 72, 91];
  function miniCarte(s) {
    const r = ZR.run, ca = r.carte, dispo = P().choixPossibles().map(n => n.id);
    const pos = (n) => ({ x: X[n.c], y: Y[ca.cols[n.c].length][n.i] });
    const depart = { x: 7, y: 50 };
    let l = "";
    const ligne = (a, b, c) => { l += "<path class='" + c + "' d='M" + a.x + " " + a.y + " C" + (a.x + (b.x - a.x) * 0.5) + " " + a.y + " " + (a.x + (b.x - a.x) * 0.5) + " " + b.y + " " + b.x + " " + b.y + "'/>"; };
    const ici = ca.pos ? ca.cols[ca.pos.c][ca.pos.i].id : null;
    ca.cols[0].forEach(n => ligne(depart, pos(n), ca.chemin[0] === n.id ? "fait" : !ca.pos ? "possible" : ""));
    ca.cols.forEach((col, c) => col.forEach(n => n.vers.forEach(j => {
      const b = ca.cols[c + 1][j], k = ca.chemin.indexOf(n.id);
      ligne(pos(n), pos(b), k >= 0 && ca.chemin[k + 1] === b.id ? "fait" : n.id === ici ? "possible" : "");
    })));
    let h = "<svg viewBox='0 0 100 100' preserveAspectRatio='none'>" + l + "</svg>";
    h += "<div class='nd depart" + (!ca.pos ? " ici" : " passe") + "' style='left:7%;top:50%'>🏚️</div>";
    ca.cols.forEach(col => col.forEach(n => {
      const p = pos(n), cl = n.id === ici ? " ici" : ca.chemin.includes(n.id) ? " passe" : dispo.includes(n.id) ? " dispo" : "";
      h += "<div class='nd d" + n.danger + cl + (n.type === "bac" ? " bac" : "") + "'" + (dispo.includes(n.id) ? " data-k='vote' data-v='" + n.id + "'" : "") + " style='left:" + p.x + "%;top:" + p.y + "%'>" + ZR.LIEUX[n.type].icone +
        (s.votes[0] === n.id ? "<s class='j0'></s>" : "") + (!ZR.solo && s.votes[1] === n.id ? "<s class='j1'></s>" : "") + "</div>";
    }));
    h += "<div class='salines'><b>LES SALINES</b></div>";
    return h;
  }
  function carteLieu(n, s, seul) {
    const r = ZR.run, L = ZR.LIEUX[n.type];
    const arrivee = r.heure + P().dureeRoute(n.km, r.veh.type), nuit = P().estNuit(arrivee % 24);
    const danger = Math.min(3, n.danger + (r.nuitRoute ? 1 : 0));
    const manque = P().besoins();
    const trouve = n.type === "bac" ? "<span class='tag'>Tenir le quai jusqu'à l'embarquement</span>" : L.trouve.map(k => "<span class='tag" + (manque.includes(k) ? " besoin" : "") + "'>" + ZR.RESSOURCES[k].icone + " " + ZR.RESSOURCES[k].nom + "</span>").join("");
    return "<button class='lieu d" + danger + (seul ? " final" : "") + classeVote(s, n.id) + "' data-k='vote' data-v='" + n.id + "' data-vote='" + n.id + "'>" +
      img(L.img, "fondimg") +
      "<div class='haut'><i>" + L.icone + "</i><div><b>" + n.nom + "</b><span>" + L.genre + "</span></div></div>" +
      "<div class='trouve'>" + trouve + "</div>" +
      "<div class='bas'><span class='cranes'>" + "☠️".repeat(danger) + "<s>" + "☠️".repeat(3 - danger) + "</s></span>" +
      "<span class='trajet'>" + n.km + " km · <em class='" + (nuit ? "nuit" : "") + "'>" + (nuit ? "🌙" : "☀️") + " " + P().texteHeure(arrivee) + "</em></span></div>" +
      jetons(s, n.id) + "</button>";
  }
  function etatVehicule() {
    const r = ZR.run, v = r.veh, I = P().infoVeh(v.type);
    return "<div class='veh'><i>" + I.icone + "</i><div><b>" + I.nom + "</b>" +
      (v.type === "pied" ? "<span>Pas d'essence, pas de toit</span>" : "<span>" + barre(v.pv / v.pvMax, v.pv / v.pvMax < 0.35 ? "#ff5a4a" : "#9fdc6a") + (v.essenceMax ? "⛽" + barre(v.essence / v.essenceMax, v.essence / v.essenceMax < 0.3 ? "#ff5a4a" : "#ffb347") : "") + "</span>") +
      "</div></div>";
  }
  function equipe() {
    return "<div class='equipe'>" + ZR.run.joueurs.map((p, j) => "<div class='j" + j + "'><em>" + nomJ(j) + "</em>" + barre(p.pv / p.pvMax, j ? "#ff9a5c" : "#8fe06a") + "<span>" + p.atouts.map(a => ZR.ATOUTS[a] ? ZR.ATOUTS[a].icone : "").join("") + "</span></div>").join("") + "</div>";
  }
  function atelier() {
    const r = ZR.run, v = r.veh, I = P().infoVeh(v.type), A = P().ameliorations(), moi = r.joueurs[ZR.moi];
    const pied = v.type === "pied", lent = pied || v.type === "velo" || v.type === "barque";
    const cout = P().coutReparation();
    const bouton = (k, icone, titre, detail, ok) => "<button class='act" + (ok ? "" : " off") + "' data-k='" + k + "'><i>" + icone + "</i><div><b>" + titre + "</b><span>" + detail + "</span></div></button>";
    let g = "";
    if (lent) g += bouton("epave", "🚗", "Retaper une épave", "⚙️" + P().PRIX_EPAVE.pieces + " + ⛽1 → un break", r.sac.pieces >= P().PRIX_EPAVE.pieces && r.sac.essence >= 1);
    if (!pied) g += bouton("reparer", "🔧", "Réparer", v.pv >= v.pvMax ? "Rien à réparer" : "État " + Math.round(v.pv) + "/" + v.pvMax + " · ⚙️" + cout, v.pv < v.pvMax && r.sac.pieces > 0);
    if (v.essenceMax) g += bouton("plein", "⛽", "Faire le plein", "Réservoir " + Math.round(v.essence / v.essenceMax * 100) + " % · " + r.sac.essence + " bidon" + (r.sac.essence > 1 ? "s" : ""), P().peutFaireLePlein());
    g += bouton("manger", "🥫", "Manger", "Ta vie " + Math.round(moi.pv) + "/" + moi.pvMax + " · reste " + r.sac.vivres, r.sac.vivres > 0 && moi.pv < moi.pvMax);
    const liste = Object.keys(A).map(id => {
      const a = A[id], eu = v.ameliorations.includes(id), peut = !eu && P().ameliorable(id) && r.sac.pieces >= a.cout;
      return "<button class='amel" + (eu ? " eu off" : peut ? " peut" : " off") + "' data-k='amel' data-v='" + id + "'><i>" + a.icone + "</i><b>" + a.nom + "</b><span>" + a.texte + "</span><em>" + (eu ? "✓ monté" : "⚙️ " + a.cout) + "</em></button>";
    }).join("");
    return "<div class='atelier'><div class='barre'><h2>" + I.icone + " Atelier</h2>" + ressources(["pieces", "essence", "vivres"]) + "<button class='fermer' data-k='fermer'>Retour à la route ›</button></div>" +
      "<div class='corps'><div class='soins'>" + g + "</div><div class='amels'>" + liste + "</div></div></div>";
  }
  ecran("carte", {
    initial() { return voteVide(); },
    entrer(p) {
      musique("carte"); const r = ZR.run;
      decor({ heure: r ? r.heure : 12, graine: r ? r.graine + r.etape : 5, feu: false, zombies: 3, veh: r ? r.veh.type : "break" });
      if (p.aube && ZR.son) ZR.son.jouer("aube");
    },
    local(k) {
      if (k === "atelier") { this.local.atelier = true; return true; }
      if (k === "fermer") { this.local.atelier = false; return true; }
      return false;
    },
    agir(k, v, j) {
      if (k === "vote") { if (P().choixPossibles().some(n => n.id === v)) voter(this.s, v, j); }
      else if (k === "reparer") { if (P().reparer()) son("clou"); }
      else if (k === "plein") { if (P().faireLePlein()) son("bidon"); }
      else if (k === "amel") { if (P().acheterAmelioration(v)) son("achat"); }
      else if (k === "manger") P().manger(j);
      else if (k === "epave") { if (P().retaperEpave()) son("achat"); }
    },
    simuler(dt) { avancerVote(this, dt, (id) => P().partirVers(id)); },
    anime(dt) { animerTirage(this, dt); },
    signature() { const r = ZR.run; return r ? signe([this.s, this.local, r.sac, r.veh, r.joueurs, r.heure, r.carte.chemin]) : ""; },
    html() {
      const r = ZR.run; if (!r) return "";
      const s = this.s, choix = P().choixPossibles(), p = this.p;
      const manque = P().besoins().filter(k => choix.some(n => ZR.LIEUX[n.type].trouve.includes(k)));
      const cherche = manque.length ? "Il vous faut " + manque.map(k => "<span class='besoin'>" + ZR.RESSOURCES[k].icone + " " + ZR.RESSOURCES[k].nom + "</span>").join(" et ") : null;
      const message = r.nuitRoute ? "Vous roulez de nuit : plus de danger, plus de butin" : cherche ? (p.aube ? "L'aube. " : "") + cherche : p.aube ? "L'aube. Vous avez tenu. Quelle route ?" : null;
      const peutAmel = Object.entries(P().ameliorations()).some(([id, a]) => !r.veh.ameliorations.includes(id) && r.sac.pieces >= a.cout && P().ameliorable(id));
      const sec = r.veh.essenceMax > 0 && r.veh.essence / r.veh.essenceMax < 0.3;
      return "<div class='bandeau'><div class='jour'><b>Jour " + r.jour + "</b><span>" + (P().estNuit(r.heure) ? "🌙 " : "☀️ ") + P().texteHeure(r.heure) + "</span></div>" +
          "<div class='but'><b>⛴️ Les Salines : " + P().kmRestants() + " km</b><span class='pas'>" + [0, 1, 2, 3, 4].map(i => "<i class='" + (i < r.etape ? "fait" : i === r.etape ? "ici" : "") + "'></i>").join("") + "</span></div>" +
          ressources() + "</div>" +
        "<div class='plan'>" + miniCarte(s) + "</div>" +
        "<div class='consigne" + (s.tirage ? " sort" : "") + "'>" + consigneVote(s, message || (choix.length > 1 ? "Quelle route ? Touchez un lieu." : "Dernier trajet. Le bac vous attend.")) + "</div>" +
        "<div class='lieux n" + choix.length + "'>" + choix.map(n => carteLieu(n, s, choix.length === 1)).join("") + "</div>" +
        "<div class='pied'><button class='atel" + (peutAmel || sec ? " brille" : "") + "' data-k='atelier'>🔧 Atelier" + (sec && r.sac.essence ? "<small>Réservoir bas !</small>" : peutAmel ? "<small>Amélioration possible</small>" : "") + "</button>" + etatVehicule() + equipe() + "</div>" +
        (this.local.atelier && s.choisi === null ? atelier() : "");
    },
  });

  // ============================================================ ÉVÉNEMENT DE ROUTE
  const trouverEv = (id) => ZR.EVENEMENTS.find(e => e.id === id) || ZR.EVENEMENTS[0];
  const cleEv = (p) => p.id + ":" + (ZR.run ? ZR.run.etape : 0);
  ecran("evenement", {
    // après un rechargement, un choix déjà fait ne se rejoue pas
    initial(p) {
      const d = ZR.run && ZR.run.evFait;
      if (d && d.cle === cleEv(p)) return Object.assign(voteVide(), { choisi: d.choisi, res: d.res, vu: 0 });
      return Object.assign(voteVide(), { res: null });
    },
    entrer(p) {
      this.ev = trouverEv(p.id || "colporteur"); this.parti = false; this.fait = !!this.s.res;
      musique("route"); const r = ZR.run;
      decor({ heure: r ? r.heure : 14, graine: p.graine || 9, feu: false, zombies: this.ev.id === "horde" ? 14 : 2, veh: r ? r.veh.type : "break" });
      if (ZR.son) ZR.son.jouer(this.ev.id === "klaxon" ? "klaxon" : this.ev.id === "horde" ? "horde" : "jingle");
    },
    simuler(dt) {
      avancerVote(this, dt, (v) => {
        const res = P().appliquerChoix(this.ev, +v);
        if (!res) { this.fait = false; Object.assign(this.s, voteVide()); return; }
        this.s.res = res; this.s.vu = ZR.temps;
        ZR.run.evFait = { cle: cleEv(this.p), choisi: v, res };
        const mal = res.l.filter(x => !x.b).length, bien = res.l.length - mal;
        if (mal > bien) { ZR.fx("secousse", { f: 0.7 }); son("degat"); } else son("butin");
      });
    },
    agir(k, v, j) {
      if (k === "vote" && !this.s.res) {
        const c = this.ev.choix[+v];
        if (c && P().peutPayer(c) && P().choixVisible(c)) voter(this.s, v, j);
      } else if (k === "continuer" && this.s.res && ZR.temps - this.s.vu > 0.7 && !this.parti) { this.parti = true; P().lancerRoute(); }
    },
    anime(dt) { if (!this.s.res) animerTirage(this, dt); },
    html() {
      const ev = this.ev, s = this.s, r = ZR.run; if (!r) return "";
      const tete = "<div class='bandeau'><div class='jour'><b>En route vers " + r.noeud.nom + "</b><span>⛴️ Les Salines : " + (P().kmRestants() + (r.leg ? r.leg.km : 0)) + " km</span></div>" + ressources() + "</div>";
      const image = "<div class='vignette-ev'><div class='cadre'>" + img(ev.img) + "<i>" + ev.icone + "</i></div></div>";
      let d;
      if (!s.res) {
        d = "<h2>" + ev.titre + "</h2><p>" + ev.texte + "</p><div class='choix'>" + ev.choix.map((c, i) => {
          if (!P().choixVisible(c)) return "";
          const v = String(i), ok = P().peutPayer(c);
          const grace = c.atout && ZR.ATOUTS[c.atout];
          const prix = c.prix ? Object.entries(c.prix).map(([k, n]) => "−" + n + " " + ZR.RESSOURCES[k].icone).join(" ") : "";
          return "<button class='opt" + (ok ? "" : " off") + (grace ? " grace" : "") + classeVote(s, v) + "' data-k='vote' data-v='" + v + "' data-vote='" + v + "'><b>" + c.txt + "</b>" +
            (grace ? "<span class='atoutok'>" + grace.icone + " " + grace.nom + "</span>" : prix ? "<span class='prix'>" + prix + "</span>" : c.detail ? "<span>" + c.detail + "</span>" : "") + jetons(s, v) + "</button>";
        }).join("") + "</div><div class='consigne" + (s.tirage ? " sort" : "") + "'>" + consigneVote(s, "Que faites-vous ?") + "</div>";
      } else {
        d = "<h2>" + ev.titre + "</h2><div class='fait-choix'>› " + ev.choix[+s.choisi].txt + "</div><p class='resultat'>" + s.res.texte + "</p>" +
          "<div class='effets'>" + s.res.l.map((x, i) => "<span class='" + (x.b ? "bien" : "mal") + "' style='animation-delay:" + (0.15 + i * 0.14) + "s'>" + x.t + "</span>").join("") + "</div>" +
          "<button class='gros suite' data-k='continuer'>Reprendre la route ›</button>";
      }
      return tete + "<div class='scene-ev'>" + image + "<div class='texte-ev'>" + d + "</div></div>";
    },
    signature() { const r = ZR.run; return r ? signe([this.s, r.sac]) : ""; },
  });

  // ============================================================ BUTIN + CHOIX D'ATOUT
  const cleBilan = (p) => (p.instinct ? "i" : "") + (ZR.run ? ZR.run.etape : 0);
  function prendre(sc, j, v) {
    sc.s.pris[j] = v; P().donnerAtout(j, v); son("combo");
    ZR.run.bilanPris = { cle: cleBilan(sc.p), pris: sc.s.pris.slice() };
  }
  ecran("bilan", {
    initial(p) {
      const d = ZR.run && ZR.run.bilanPris;
      return { pris: d && d.cle === cleBilan(p) ? d.pris.slice() : [null, null], delai: 0.8, reste: ATTENTE_ATOUT };
    },
    entrer(p) {
      musique("carte");
      decor({ heure: ZR.run ? ZR.run.heure : 17, graine: ZR.run ? ZR.run.graine + ZR.run.etape * 3 : 8, zombies: 1, veh: ZR.run ? ZR.run.veh.type : "break" });
      if (ZR.son) ZR.son.jouer(p.instinct ? "jingle" : "butin");
      if (!p.offres) p.offres = [P().offrirAtouts(0), P().offrirAtouts(1)];
    },
    agir(k, v, j) {
      const s = this.s;
      if (k !== "atout" || s.pris[j] || ZR.temps < 0.6 || !this.p.offres[j].includes(v)) return;
      prendre(this, j, v);
      if (s.pris[0] && s.pris[1]) s.delai = 2.2;
    },
    simuler(dt) {
      const s = this.s;
      const fini = (j) => !!s.pris[j] || !this.p.offres[j].length;
      // en solo le compagnon se sert tout de suite ; à deux, on ne patiente pas indéfiniment
      const un = fini(0) !== fini(1) ? (fini(0) ? 0 : 1) : -1;
      if (un >= 0) {
        s.reste -= dt;
        const j = 1 - un;
        if ((ZR.solo && j === 1) || s.reste <= 0) { const l = this.p.offres[j]; prendre(this, j, l[Math.floor(Math.random() * l.length)]); s.delai = 2.2; }
      }
      if (!this.fait && fini(0) && fini(1)) { s.delai -= dt; if (s.delai <= 0) { this.fait = true; P().apresBilan(this.p.instinct); } }
    },
    html() {
      const p = this.p, s = this.s, r = ZR.run; if (!r) return "";
      const mien = s.pris[ZR.moi], sien = s.pris[autre()];
      let haut;
      if (p.instinct) haut = "<h2>Avant de partir</h2><p class='sous'>Qu'est-ce que la dernière fois t'a appris ?</p>";
      else {
        const tout = {};
        for (const src of [p.butin || {}, p.prime || {}]) for (const k in src) tout[k] = (tout[k] || 0) + src[k];
        let i = 0;
        const puce = (t, c) => "<span class='" + c + "' style='animation-delay:" + (0.1 + 0.12 * i++) + "s'>" + t + "</span>";
        let g = Object.keys(tout).map(k => puce("+" + tout[k] + " " + ZR.RESSOURCES[k].icone + " " + ZR.RESSOURCES[k].nom, "bien")).join("");
        if (p.record) g = puce("★ Record battu !", "record-puce") + g;
        if (p.tues) g += puce("💀 " + p.tues + " abattus", "neutre");
        if (p.releves) g += puce("⛑️ " + p.releves + " relevé" + (p.releves > 1 ? "s" : ""), "neutre");
        const repas = p.soins ? puce("✚ Soignés à bloc", "bien") : p.manges >= 2 ? puce("🍽️ −2 🥫 · repas : +20 ❤️", "neutre") : p.manges === 1 ? puce("🍽️ Une seule conserve : l'un de vous a faim", "mal") : puce("🍽️ Rien à manger : −20 ❤️", "mal");
        haut = "<div class='entete'><h2>" + p.nom + " <em>fouillé" + (p.nuit ? " de nuit" : "") + "</em></h2><span class='pas'>" + [0, 1, 2, 3, 4].map(k => "<i class='" + (k < r.etape ? "fait" : "") + "'></i>").join("") + " Les Salines : " + P().kmRestants() + " km</span></div><div class='effets'>" + g + repas + "</div>";
      }
      const offres = p.offres[ZR.moi] || [];
      return "<div class='bilan-haut'>" + haut + "</div>" +
        "<div class='consigne'>" + (!mien ? "Choisis TON atout" + (sien && !ZR.solo ? " · ton ami est prêt <b class='cpt'></b>" : "") : sien ? "Prêts. En route !" : "Ton ami choisit encore… <b class='cpt'></b>") + "</div>" +
        "<div class='atouts'>" + offres.map((id, i) => {
          const a = ZR.ATOUTS[id];
          return "<button class='atout" + (mien === id ? " elu" : mien ? " ecarte off" : "") + "' style='animation-delay:" + (0.5 + i * 0.12) + "s' data-k='atout' data-v='" + id + "'><i>" + a.icone + "</i><b>" + a.nom + "</b><span>" + a.texte + "</span>" + (a.donne ? "<em>+" + Object.entries(a.donne).map(([k, n]) => n + " " + ZR.RESSOURCES[k].icone).join(" ") + "</em>" : "") + "</button>";
        }).join("") + "</div>" +
        "<div class='sacs'>" + [ZR.moi, autre()].map(j => "<div class='j" + j + "'><em>" + nomJ(j) + "</em>" + (r.joueurs[j].atouts.length ? r.joueurs[j].atouts.map(a => "<span class='" + (s.pris[j] === a ? "neuf" : "") + "'>" + ZR.ATOUTS[a].icone + " " + ZR.ATOUTS[a].nom + "</span>").join("") : "<span class='rien'>rien encore</span>") + "<small>❤️ " + Math.round(r.joueurs[j].pv) + "/" + r.joueurs[j].pvMax + "</small></div>").join("") + "</div>";
    },
    signature() { const r = ZR.run; return r ? signe([this.s, r.joueurs]) : ""; },
  });

  // ============================================================ BIVOUAC (la nuit tombe)
  ecran("bivouac", {
    initial() { return voteVide(); },
    entrer(p) {
      musique("nuit"); decor({ heure: 22, graine: (p.graine || 3) + 1, zombies: 8, veh: ZR.run ? ZR.run.veh.type : "break" });
      if (ZR.son) ZR.son.jouer("nuit");
    },
    agir(k, v, j) { if (k === "vote" && (v === "planque" || v === "rouler")) voter(this.s, v, j); },
    simuler(dt) { avancerVote(this, dt, (v) => P().bivouac(v)); },
    anime(dt) { animerTirage(this, dt); },
    html() {
      const s = this.s, r = ZR.run; if (!r) return "";
      const carte = (v, icone, titre, texte, plus, moins) => "<button class='nuitchoix " + v + classeVote(s, v) + "' data-k='vote' data-v='" + v + "' data-vote='" + v + "'><i>" + icone + "</i><b>" + titre + "</b><span>" + texte + "</span><em class='bien'>" + plus + "</em><em class='mal'>" + moins + "</em>" + jetons(s, v) + "</button>";
      return "<div class='titre-nuit'><h2>La nuit tombe</h2><p>" + P().texteHeure(r.heure) + " · Les Cendreux s'éveillent. Ils courent.</p></div>" +
        "<div class='deux'>" +
        carte("planque", "🏚️", "Se planquer", "Barricader une maison et tenir jusqu'à l'aube.", "On repart reposés, de jour", "Il faudra défendre les fenêtres · 🪵 " + r.sac.planches) +
        carte("rouler", "🌙", "Rouler de nuit", "Pas de pause. Droit vers le bac, tous feux allumés.", "+8 ⚙️ et +1 ⛽ au prochain lieu", "Prochain trajet bien plus dangereux") +
        "</div><div class='consigne" + (s.tirage ? " sort" : "") + "'>" + consigneVote(s, "Qu'est-ce qu'on fait ?") + "</div>";
    },
  });

  // ============================================================ FIN
  ecran("fin", {
    initial() { return { pret: [false, false] }; },
    entrer(p) {
      musique(p.gagne ? "victoire" : "defaite");
      decor({ heure: p.gagne ? 7 : 23, graine: 77, zombies: p.gagne ? 0 : 12, feu: !!p.gagne, veh: ZR.run ? ZR.run.veh.type : "break" });
      if (ZR.son) ZR.son.jouer(p.gagne ? "victoire" : "defaite");
    },
    agir(k, v, j) {
      if (ZR.temps < 1.2 || this.fait) return;
      if (k === "garage") { this.fait = true; return P().menu(); }
      if (k === "repartir") {
        this.s.pret[j] = !this.s.pret[j];
        if (ZR.solo || (this.s.pret[0] && this.s.pret[1])) { this.fait = true; P().commencer({ sansIntro: true, graine: (Math.random() * 1e9) | 0 }); }
      }
    },
    anime() {
      // les chiffres montent
      const k = Math.min(1, Math.max(0, (this.t - 0.5) / 1.3)), e = 1 - Math.pow(1 - k, 3);
      this.racine.querySelectorAll("[data-n]").forEach(el => { el.textContent = Math.round(+el.dataset.n * e); });
    },
    html() {
      const p = this.p, s = this.s, st = p.stats || { tues: 0, fouilles: 0, releves: 0, nuits: 0, temps: 0 };
      const moi = s.pret[ZR.moi], lui = !ZR.solo && s.pret[autre()];
      const stat = (n, t) => "<div><b data-n='" + n + "'>" + (this.t > 1.8 ? n : 0) + "</b><span>" + t + "</span></div>";
      const min = Math.floor((st.temps || 0) / 60), sec = String((st.temps || 0) % 60).padStart(2, "0");
      let deb = "";
      if (p.deblocage) {
        const d = ZR.DEBLOCAGES.find(x => x.id === p.deblocage.id);
        deb = p.deblocage.ok ? "<button class='deblocage ok' data-k='garage'><i>" + d.icone + "</i><div><b>À débloquer : " + d.nom + "</b><span>" + d.texte + "</span></div></button>"
          : "<div class='deblocage'><i>" + d.icone + "</i><div><b>Encore 🕯️" + p.deblocage.manque + " : " + d.nom + "</b><span>" + d.texte + "</span></div></div>";
      }
      return "<div class='verdict " + (p.gagne ? "gagne" : "perdu") + "'><h1>" + (p.gagne ? "LES SALINES" : "FIN DE ROUTE") + "</h1><p>" +
          (p.gagne ? "Le bac s'éloigne. Derrière vous, la côte brûle. L'air sent le sel." : esc(p.cause || "La route a gagné.") + " <em>· à " + p.etape + " lieu" + (p.etape > 1 ? "x" : "") + " sur 5</em>") + "</p></div>" +
        "<div class='milieu'><div class='stats'>" + stat(p.km || 0, "km") + stat(st.tues, "Cendreux") + stat(st.fouilles, "fouilles") + stat(st.releves, "relevés") + stat(st.nuits, "nuits") + "<div><b>" + min + ":" + sec + "</b><span>durée</span></div></div>" +
          (p.record ? "<div class='record'>★ NOUVEAU RECORD ★" + (p.ancien ? " <small>ancien : " + p.ancien + " km</small>" : "") + "</div>" : "<div class='record petit'>Record : " + p.ancien + " km — il vous manquait " + Math.max(1, p.ancien - p.km) + " km</div>") + "</div>" +
        "<div class='gains'><div class='souvenirs'><div class='total'>🕯️ +<b data-n='" + p.gain + "'>" + (this.t > 1.8 ? p.gain : 0) + "</b><span>souvenirs · " + p.total + " en poche</span></div>" +
          "<ul>" + (p.detail || []).slice().sort((a, b) => (b[0][0] === "★") - (a[0][0] === "★")).slice(0, 4).map(d => "<li class='" + (d[0][0] === "★" ? "exploit" : "") + "'><span>" + d[0] + "</span><b>+" + d[1] + "</b></li>").join("") + "</ul></div>" + deb + "</div>" +
        "<div class='boutons'><button class='second" + (p.deblocage && p.deblocage.ok ? " brille" : "") + "' data-k='garage'>🕯️ Dépenser mes souvenirs</button>" +
          "<button class='partir" + (moi ? " pret" : "") + "' data-k='repartir'>" + (moi ? "En attente de ton ami…" : "REPARTIR") + (lui && !moi ? "<small>Ton ami est prêt</small>" : "") + "</button></div>";
    },
  });
})();
