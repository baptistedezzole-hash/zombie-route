// Zombie route — interface : objectif, ressources, horloge, boutons d'action, annonces, panneaux,
// éclair rouge quand on est touché, vibration, flèches vers ce qui est hors de l'écran, bouton son.
"use strict";
ZR.ui = (function () {
  const $ = (id) => document.getElementById(id);
  const hud = $("hud"), ecrans = $("ecrans");
  let annonceT = 0, scene = null, dernierRessources = "";

  function ajouter(id, parent, balise) {
    let el = $(id);
    if (!el) { el = document.createElement(balise || "div"); el.id = id; (parent || document.body).appendChild(el); }
    return el;
  }
  const elFlash = ajouter("flash"), elFleches = ajouter("fleches");

  // ---------------------------------------------------------------- bouton son
  const btSon = ajouter("btSon", null, "button");
  btSon.type = "button"; btSon.setAttribute("aria-label", "Son");
  btSon.innerHTML = "<svg viewBox='0 0 24 24' width='18' height='18' aria-hidden='true'><path fill='currentColor' d='M4 9h3.5L13 4.5v15L7.5 15H4z'/>" +
    "<path class='ondes' fill='none' stroke='currentColor' stroke-width='1.8' stroke-linecap='round' d='M16 9c1.6 1.6 1.6 4.4 0 6M18.6 6.6c3 3 3 7.8 0 10.8'/>" +
    "<path class='barre' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' d='M16 9.5l5 5M21 9.5l-5 5'/></svg>";
  const majSon = () => btSon.classList.toggle("coupe", !!(ZR.son && ZR.son.coupe));
  btSon.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); if (ZR.son && ZR.son.couper) { ZR.son.couper(!ZR.son.coupe); majSon(); if (!ZR.son.coupe) ZR.son.jouer("clic"); } btSon.blur(); });
  majSon();

  // ---------------------------------------------------------------- vibration et éclair rouge
  function vibrer(motif) {
    try { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(motif); } catch (e) {}
  }
  let flashT = 0, flashForce = 0;
  // force 0..1
  function flash(force) {
    flashForce = Math.max(flashForce, ZR.clamp(force === undefined ? 0.6 : force, 0, 1));
    elFlash.style.opacity = flashForce.toFixed(2);
  }
  ZR.surFx("flash", (d) => { if (d.j === undefined || d.j === ZR.moi) flash(d.f); });
  ZR.surFx("vibrer", (d) => { if (d.j === undefined || d.j === ZR.moi) vibrer(d.m || 40); });
  ZR.surFx("secousse", (d) => { if ((d.f || 0) >= 0.7) vibrer(35); });
  let pvAvant = null, dernierCoup = 0;
  function surveillerVie(dt) {
    const r = ZR.run, moi = r && scene && scene.hud && r.joueurs[ZR.moi];
    if (!moi) { pvAvant = null; }
    else {
      const pv = moi.pv;
      if (pvAvant !== null && pv < pvAvant - 0.4) {
        const perte = (pvAvant - pv) / (moi.pvMax || 100), t = performance.now();
        if (pv <= 0 && pvAvant > 0) { flash(1); vibrer([140, 60, 220]); dernierCoup = t; }
        else if (t - dernierCoup > 280) { flash(ZR.clamp(0.4 + perte * 3, 0.4, 0.95)); vibrer(Math.round(ZR.clamp(30 + perte * 400, 30, 120))); dernierCoup = t; }
      }
      pvAvant = pv;
    }
    if (flashForce > 0) { flashForce = Math.max(0, flashForce - dt * 2.2); elFlash.style.opacity = flashForce.toFixed(2); }
    elFlash.classList.toggle("mourant", !!moi && moi.pv > 0 && moi.pv < (moi.pvMax || 100) * 0.3);
  }

  // ---------------------------------------------------------------- flèches vers le hors-champ
  // indicateurs([{ x, z, txt, couleur, toujours }]) : une flèche au bord de l'écran tant que le point (monde) n'est pas visible.
  let reperes = [];
  const fleches = [];
  function indicateurs(l) { reperes = l || []; if (!reperes.length) placerFleches(); }
  function placerFleches() {
    const W = window.innerWidth, H = window.innerHeight;
    for (let i = 0; i < Math.max(reperes.length, fleches.length); i++) {
      const r = reperes[i]; let f = fleches[i];
      if (!r || !ZR.moteur) { if (f) f.el.style.display = "none"; continue; }
      if (!f) {
        const el = document.createElement("div"); el.className = "fleche"; el.innerHTML = "<i></i><span></span>";
        elFleches.appendChild(el); f = fleches[i] = { el, pointe: el.firstChild, mot: el.lastChild };
      }
      const p = ZR.moteur.ecran(r.x, r.y === undefined ? 1 : r.y, r.z);
      let x = p.x, y = p.y;
      if (!p.devant) { x = W - x; y = H * 2; }
      const mx = 54, my = 62, mb = 96;   // en bas : la barre de progression et les pouces
      const dehors = !p.devant || x < mx || x > W - mx || y < my || y > H - mb;
      if (!dehors && !r.toujours) { f.el.style.display = "none"; continue; }
      let angle = Math.PI / 2;
      if (dehors) {
        const dx = x - W / 2, dy = y - H / 2, k = Math.min((W / 2 - mx) / (Math.abs(dx) || 1), ((dy > 0 ? H / 2 - mb : H / 2 - my)) / (Math.abs(dy) || 1), 1);
        x = W / 2 + dx * k; y = H / 2 + dy * k; angle = Math.atan2(dy, dx);
        if (x > W - 215 && y > H - 205) { if (dy > Math.abs(dx) * 0.5) x = W - 215; else y = H - 205; }   // pas sur les boutons
      } else y -= 34;
      f.el.style.display = "";
      f.el.style.transform = "translate(" + Math.round(x) + "px," + Math.round(y) + "px)";
      f.el.style.color = r.couleur || "#ffd35c";
      f.pointe.style.transform = "rotate(" + angle.toFixed(2) + "rad)";
      if (f.mot.textContent !== (r.txt || "")) f.mot.textContent = r.txt || "";
    }
  }

  function nouvelleScene(s) {
    scene = s; fermer();
    hud.classList.toggle("cache", !s.hud);
    document.body.classList.toggle("enjeu", !!s.hud);
    objectif(""); progres(null); boutons({}); chrono(null); jauges(null); indicateurs([]);
    $("annonce").classList.remove("voir"); annonceT = 0;
    pvAvant = null; flashForce = 0; elFlash.style.opacity = 0; dernierRessources = "";
    if (ZR.controles) ZR.controles.lacher();
    // ambiance par défaut ; la scène peut en demander une autre dans entrer()
    if (ZR.son) {
      ZR.son.moteur(0);
      const h = (ZR.params && ZR.params.heure !== undefined) ? ZR.params.heure : (ZR.run ? ZR.run.heure : 12);
      const a = { titre: "titre", route: "route", planque: "nuit", etape: h >= 20 || h < 6 ? "nuit" : "jour" }[ZR.nomScene];
      if (a) ZR.son.musique(a);
    }
  }
  // objectif en haut à gauche : titre court + détail (ex. "Trouve de l'essence", "1 / 3 bidons")
  function objectif(titre, detail) {
    const el = $("objectif");
    const h = titre ? "<b>" + titre + "</b>" + (detail ? "<span>" + detail + "</span>" : "") : "";
    if (el._h !== h) {
      el._h = h; el.innerHTML = h; el.classList.toggle("cache", !h);
      // l'animation d'arrivée ne rejoue que pour un nouveau but, pas à chaque mise à jour du compteur
      if (h && el._titre !== titre) { el.classList.remove("pop"); void el.offsetWidth; el.classList.add("pop"); }
      el._titre = titre;
      // un but sur plusieurs lignes pousse le bouton menu vers le bas au lieu de passer dessous
      document.documentElement.style.setProperty("--objbas", h ? el.offsetTop + el.offsetHeight + 10 + "px" : "0px");
    }
  }
  // grande annonce au centre ("LA HORDE !"), disparaît seule ; classe "danger" | "bien"
  function annonce(titre, sous, classe, duree) {
    const el = $("annonce");
    el.className = ""; void el.offsetWidth;
    el.innerHTML = "<b>" + titre + "</b>" + (sous ? "<span>" + sous + "</span>" : "");
    el.className = "voir " + (classe || "") + (String(titre).length > 18 ? " long" : "");
    annonceT = duree || 2.2;
    if (classe === "danger") vibrer([30, 40, 30]);
  }
  ZR.surFx("annonce", (d) => annonce(d.t, d.s, d.c, d.d));
  // les trois boutons : { a: {txt, actif, fort, n, icone}, b: {...}, c: {...} } ; absent = caché
  function boutons(o) {
    for (const k of ["a", "b", "c"]) {
      const el = $("bt_" + k), d = o[k];
      const h = d ? (d.icone ? "<img src='img/" + d.icone + ".webp' alt=''>" : "") + "<span>" + d.txt + "</span>" + (d.n !== undefined ? "<i>" + d.n + "</i>" : "") : "";
      if (el._h !== h) { el._h = h; el.innerHTML = h; el.classList.toggle("long", !!d && String(d.txt).length > 7); }
      if (!d && ZR.controles && ZR.controles.etat[k]) ZR.controles.presser(k, false);   // un bouton qui disparaît sous le doigt se relâche
      el.classList.toggle("cache", !d);
      el.classList.toggle("eteint", !!d && d.actif === false);
      el.classList.toggle("fort", !!d && d.fort === true);
    }
  }
  // barre de progression au centre-bas (fouille, réanimation, barricade) ; null = cachée
  function progres(p, txt) {
    const el = $("progres");
    el.classList.toggle("cache", p === null || p === undefined);
    if (p !== null && p !== undefined) { el.firstElementChild.style.width = (ZR.clamp(p, 0, 1) * 100).toFixed(1) + "%"; el.lastElementChild.textContent = txt || ""; }
  }
  // en haut au centre : texte libre (horloge, distance restante...) ; classe "nuit" | "danger"
  function chrono(txt, classe) { const el = $("chrono"); el.classList.toggle("cache", !txt); if (txt && el._t !== txt + classe) { el._t = txt + classe; el.innerHTML = txt; el.className = classe || ""; } }
  // barres en haut au centre sous le chrono : [{ nom, v (0..1), couleur }] ; null = aucune
  function jauges(l) {
    const el = $("jauges");
    const h = (l || []).map(j => "<div" + (j.v < 0.22 ? " class='bas'" : "") + "><em>" + j.nom + "</em><u><i style='width:" + Math.round(ZR.clamp(j.v, 0, 1) * 100) + "%;background:" + (j.couleur || "#9fdc6a") + "'></i></u></div>").join("");
    if (el._h !== h) { el._h = h; el.innerHTML = h; }
  }
  // dessins des ressources (mêmes images que dans le monde : identiques sur iPhone et Android)
  const ICONES = { essence: "objets_0", pieces: "objets_5", vivres: "butin_1", munitions: "butin_2", planches: "objets_4", leurres: "butin_4", soins: "butin_3", bandages: "butin_0" };
  const NOMS = { essence: "Essence", pieces: "Pièces", vivres: "Vivres", munitions: "Munitions", planches: "Planches", leurres: "Leurres" };
  const icone = (n, classe) => "<img class='ico " + (classe || "") + "' src='img/" + (ICONES[n] || n) + ".webp' alt='" + (NOMS[n] || "") + "'>";
  const RES = ["essence", "pieces", "vivres", "munitions", "planches"];
  let resAvant = {};
  function majRessources(r) {
    const k = RES.map(n => r.sac[n]).join() + "|" + r.joueurs.map(j => Math.ceil(j.pv) + "/" + j.pvMax).join() + "|" + ZR.moi + ZR.solo;
    if (k === dernierRessources) return;
    const frais = dernierRessources === "";
    dernierRessources = k;
    $("ressources").innerHTML = RES.map(n => {
      const v = r.sac[n] || 0, plus = !frais && v > (resAvant[n] || 0);
      return "<span class='" + (v ? "" : "zero") + (plus ? " plus" : "") + "'>" + icone(n) + "<b>" + v + "</b></span>";
    }).join("");
    resAvant = Object.assign({}, r.sac);
    // ma barre d'abord
    $("vies").innerHTML = [ZR.moi, 1 - ZR.moi].map(i => {
      const j = r.joueurs[i]; if (!j) return "";
      const part = ZR.clamp(j.pv / j.pvMax, 0, 1), a = j.pv <= 0;
      return "<div class='vie j" + i + (i === ZR.moi ? " moi" : "") + (a ? " aterre" : part < 0.3 ? " bas" : "") + "'><em>" +
        (a ? "À TERRE" : i === ZR.moi ? "Toi" : "Ami") + "</em><u><i style='width:" + (part * 100).toFixed(0) + "%'></i></u><s></s></div>";
    }).join("");
  }
  function maj(dt) {
    if (annonceT > 0) { annonceT -= dt; if (annonceT <= 0) $("annonce").classList.remove("voir"); }
    const r = ZR.run;
    if (scene && scene.hud && r) majRessources(r);
    surveillerVie(dt);
    if (reperes.length) placerFleches();
    $("attente").classList.toggle("cache", !(ZR.attente || (ZR.role === "invite" && ZR.silence() > 5)));
  }
  // panneau plein écran (menus) : renvoie l'élément à remplir
  function panneau(html, classe) {
    fermer();
    const d = document.createElement("div"); d.className = "panneau " + (classe || ""); d.innerHTML = html || "";
    ecrans.appendChild(d); document.body.classList.add("menu"); return d;
  }
  function fermer() { ecrans.innerHTML = ""; document.body.classList.remove("menu"); }
  // bouton tactile fiable dans un panneau
  function surTouche(el, f) { if (el) el.addEventListener("click", (e) => { e.preventDefault(); if (ZR.son) ZR.son.jouer("clic"); f(e); }); }

  return { nouvelleScene, objectif, annonce, boutons, progres, chrono, jauges, maj, panneau, fermer, surTouche, $, flash, vibrer, indicateurs, icone };
})();
