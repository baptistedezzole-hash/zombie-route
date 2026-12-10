// Zombie route — écran titre (fond 3D vivant), salon à deux, partenaire absent, bouton « quitter » en partie.
// La liaison elle-même est dans reseau.js. L'invité suit les scènes de l'hôte tout seul (noyau.js).
"use strict";
ZR.salon = (function () {
  const R = ZR.reseau;
  // vue du titre : accueil | connexion | attente (l'hôte montre son code) | rejoint (l'invité attend l'hôte)
  //              | depart (on y va) | ensemble (retour au titre à deux)
  let vue = "accueil", message = "", panneau = null, premiere = true, essai = 0, enLien = false, parti = false;

  const q = (s) => panneau && panneau.querySelector(s);
  const toucher = (s, f) => { const el = q(s); if (el) ZR.ui.surTouche(el, f); };
  const surTitre = () => ZR.nomScene === "titre";

  // ================================================================ décor 3D du titre
  let D = null;
  function construireDecor() {
    const E = ZR.moteur, r = ZR.rng(2024);
    E.nouveauMonde({ heure: 21 });
    E.sol("sol", 110, 130, 0, -45);
    E.route(7.2, 130, 2.4, -45);
    D = { t: 0, z: [], feu: null, flamme: 0, veh: null };
    // forêt de part et d'autre, plus dense au loin
    for (let i = 0; i < 30; i++) {
      const gauche = i % 2 === 0;
      const z = -6 - r() * 38;
      const x = gauche ? -4.5 - r() * 15 : 9 + r() * 14;
      E.arbre(x, z, 3.2 + r() * 3.4, r.chance(0.35));
    }
    E.arbre(-11, -2, 6, true); E.arbre(13, -1, 5.5, false);
    // la voiture arrêtée, phares allumés vers l'horizon
    let posee = false;
    if (ZR.vehicules && ZR.vehicules.modele) {
      try { const v = ZR.vehicules.modele("break", [], E.monde); if (v && v.g) { v.g.position.set(4.3, 0, -2.6); v.g.rotation.y = 0.42; D.veh = v; posee = true; } } catch (e) { console.error(e); }
    }
    if (!posee) E.voiture(null, 4.3, -2.6, Math.PI + 0.42);
    E.halo(0xffe2a8, 6, 13, 0.5, 1.6, -10.5);
    E.lampe(2.4, 1.3, -6, 0xffd9a0, 22, 13);
    // un fût en feu près des deux survivants
    E.baril("objets_1", -0.15, -1.5, 0.34, 0.9);
    D.feu = E.lampe(-0.15, 1.7, -1.2, 0xff7a28, 17, 10);
    E.halo(0xff7a28, 5.4, 4.2, 0.5, -0.15, -1.4);
    // les flammes : trois lueurs qui dansent
    const T = E.T;
    D.flammes = [[0xff4a10, 0.85, 1.15], [0xff8a20, 0.62, 1.12], [0xffd060, 0.36, 1.05]].map(([c, taille, y], i) => {
      const f = new T.Sprite(new T.SpriteMaterial({ map: E.TEX_LUEUR, color: c, transparent: true, opacity: 0.95, blending: T.AdditiveBlending, depthWrite: false }));
      f.position.set(-0.15, y, -1.42); E.monde.add(f);
      return { f, taille, y, ph: i * 2.1 };
    });
    // carcasses, caisses, taches
    E.voiture(null, -1.2, -17, 2.2, true);
    E.voiture(null, 6.8, -27, -0.7, true);
    E.caisse(6.6, -0.2, 0.5); E.caisse(7.0, -1.0, -0.3);
    E.plat("taches_1", 1.2, -9, 2.6, 1); E.plat("taches_3", 3.5, -15, 2.2, 2.4); E.plat("cadavres_1", -0.4, -11, 1.8, 0.7);
    // les deux survivants
    D.a = E.survivant(0); D.b = E.survivant(1);
    // les Cendreux qui rôdent au loin
    const rodeurs = [["errant", 0.4, -11, 1.6, 0.17], ["errant", -4.2, -8.5, 1.2, 0.21], ["traineur", 5.6, -13.5, 2.2, 0.12],
      ["galopeur", -2.5, -19, 4.5, 0.2], ["errant", 3.0, -22, 2.4, 0.14], ["souffleur", -7.5, -14, 1.4, 0.1]];
    rodeurs.forEach(([type, x, z, ampli, v], i) => D.z.push({ m: E.zombie(type), x, z, ampli, v, ph: i * 1.7 }));
    animerDecor(0, true);
  }
  function animerDecor(dt, instant) {
    if (!D) return;
    const E = ZR.moteur;
    D.t += dt;
    const t = D.t;
    D.a.maj(dt, { x: 1.15, z: -0.75, yaw: 0.25 + Math.sin(t * 0.31) * 0.12, vit: 0 });
    D.b.maj(dt, { x: 2.35, z: -0.15, yaw: Math.sin(t * 0.23) > 0.55 ? 1.6 : -0.45, vit: 0 });
    for (const z of D.z) {
      const a = t * z.v + z.ph;
      const x = z.x + Math.sin(a) * z.ampli, zz = z.z + Math.sin(a * 0.7 + 1) * z.ampli * 0.6;
      const dx = Math.cos(a) * z.ampli * z.v, dz = Math.cos(a * 0.7 + 1) * z.ampli * 0.42 * z.v;
      const vit = Math.hypot(dx, dz) * 1.6;
      z.m.maj(dt, { x, z: zz, yaw: Math.atan2(dx, dz), vit: vit > 0.06 ? vit + 0.2 : 0 });
    }
    if (D.veh && D.veh.maj) { try { D.veh.maj(dt, { vitesse: 0, virage: 0 }); } catch (e) { D.veh = null; } }
    if (D.feu) D.feu.intensity = 15 + Math.sin(t * 11) * 2.5 + Math.sin(t * 23.7) * 1.8;
    for (const fl of D.flammes) {
      const k = 1 + Math.sin(t * 9 + fl.ph) * 0.12 + Math.sin(t * 17 + fl.ph * 3) * 0.08;
      fl.f.scale.set(fl.taille * (2 - k), fl.taille * 1.35 * k, 1);
      fl.f.position.set(-0.15 + Math.sin(t * 7 + fl.ph) * 0.03, fl.y + (k - 1) * 0.3, -1.42);
    }
    D.flamme += dt;
    while (D.flamme > 0.12) {              // quelques étincelles
      D.flamme -= 0.12;
      E.eclat(-0.15 + (Math.random() - 0.5) * 0.22, 1.0, -1.5 + (Math.random() - 0.5) * 0.22,
        { n: 1, couleur: Math.random() < 0.5 ? 0xffa030 : 0xff5a18, vitesse: 0.22, haut: 0.9, vie: 0.9, gravite: -1.2 });
    }
    // caméra lente, basse : la route, la lueur au bout, les deux sur la droite de l'écran
    E.viser(-0.55 + Math.sin(t * 0.11) * 0.55, -0.2 + Math.cos(t * 0.083) * 0.35, dt,
      { h: 3.05 + Math.sin(t * 0.07) * 0.2, d: 6.9 + Math.sin(t * 0.095) * 0.45, avant: 3.6, instant: !!instant });
  }

  // ================================================================ panneaux du titre
  const ENTETE = "<h1 class='zr-titre'><span>Zombie</span> <em>route</em></h1>";
  const points = "<i class='zr-points'><b></b><b></b><b></b></i>";

  function repriseProposee() {
    const duo = R.memoire(), s = ZR.sauvegarde.lire();
    if (ZR.Q.get("net") === "local") return null;
    if (s && !s.salon && (!duo || s.quand > (duo.quand || 0))) return { type: "solo", s };
    if (duo) return { type: "duo", duo, s: s && s.salon === duo.salon ? s : null };
    return null;
  }

  function html() {
    if (vue === "accueil") {
      const rep = repriseProposee();
      return ENTETE +
        "<p class='zr-accroche'>Le dernier bac part pour Les Salines.<br>Montez-y tous les deux.</p>" +
        (message ? "<p class='zr-erreur'>" + message + "</p>" : "") +
        (rep ? "<button class='zr-bt zr-fort' id='zrReprendre'>" + (rep.type === "duo" ? "Reprendre avec ton partenaire" : "Reprendre la partie") + "</button>" : "") +
        "<div class='zr-rang'><button class='zr-bt " + (rep ? "" : "zr-fort") + "' id='zrCreer'>Créer la partie</button>" +
        "<form class='zr-saisie' id='zrForme' autocomplete='off' novalidate>" +
        "<input id='zrCode' type='text' inputmode='text' autocapitalize='characters' autocorrect='off' autocomplete='off' spellcheck='false' enterkeyhint='go' placeholder='CODE' aria-label='Code de la partie'>" +
        "<button class='zr-bt' type='submit' id='zrRejoindre'>Rejoindre</button></form></div>" +
        "<button class='zr-lien' id='zrSeul'>Jouer seul</button>";
    }
    if (vue === "connexion") return ENTETE + "<p class='zr-statut'>Connexion" + points + "</p><button class='zr-lien' id='zrAnnuler'>Annuler</button>";
    if (vue === "attente") {
      return "<p class='zr-surtitre'>Ton code</p>" +
        "<div class='zr-code'>" + String(R.code || "????").split("").map(c => "<b>" + c + "</b>").join("") + "</div>" +
        "<div class='zr-rang'><button class='zr-bt zr-fort' id='zrPartager'>Envoyer l'invitation</button>" +
        (navigator.share ? "<button class='zr-bt' id='zrCopier'>Copier le lien</button>" : "") + "</div>" +
        "<input class='zr-url cache' id='zrUrl' readonly>" +
        "<p class='zr-statut'>En attente de ton partenaire" + points + "</p>" +
        "<button class='zr-lien' id='zrAnnuler'>Annuler</button>";
    }
    if (vue === "rejoint") return ENTETE + "<p class='zr-statut" + (enLien ? " zr-la'>Vous êtes deux. En voiture !" : parti ? "'>Ton partenaire a quitté la partie." : "'>En attente de ton partenaire" + points) + "</p><button class='zr-lien' id='zrAnnuler'>Quitter</button>";
    if (vue === "depart") return ENTETE + "<p class='zr-statut zr-la'>Vous êtes deux. En voiture !</p>";
    if (vue === "ensemble") return ENTETE + "<button class='zr-bt zr-fort' id='zrJouer'>Repartir ensemble</button><button class='zr-lien' id='zrAnnuler'>Quitter</button>";
    return ENTETE;
  }

  function afficher(v) {
    if (v) vue = v;
    if (!surTitre()) return;
    const garde = q("#zrCode"), valeur = garde ? garde.value : "";
    panneau = ZR.ui.panneau("<div class='zr-col'>" + html() + "</div>", "zr-salon zr-v-" + vue);
    toucher("#zrCreer", creer);
    toucher("#zrSeul", seul);
    toucher("#zrAnnuler", quitter);
    toucher("#zrJouer", lancerPartie);
    toucher("#zrReprendre", reprendre);
    toucher("#zrPartager", async () => direInvitation(await R.partager(), "#zrPartager"));
    toucher("#zrCopier", async () => direInvitation(await R.copier(), "#zrCopier"));
    brancherSaisie(valeur);
  }
  function direInvitation(res, bouton) {
    const el = q(bouton); if (!el) return;
    if (res === "copie") { el.textContent = "Lien copié"; setTimeout(() => { if (el.isConnected) el.textContent = bouton === "#zrCopier" ? "Copier le lien" : "Envoyer l'invitation"; }, 2500); }
    else if (res === "echec") { const u = q("#zrUrl"); u.value = R.lien(); u.classList.remove("cache"); u.focus(); u.select(); }
  }

  // le champ du code. Au toucher, il monte tout en haut de l'écran : le clavier (la moitié d'un téléphone couché) ne le cache pas.
  function brancherSaisie(valeur) {
    const champ = q("#zrCode"); if (!champ) return;
    const forme = q("#zrForme"), p = panneau;
    champ.value = valeur;
    let fin = 0;
    const placer = () => { const vv = window.visualViewport; p.style.setProperty("--zr-vv", (vv ? Math.max(0, vv.offsetTop) : 0) + "px"); };
    champ.addEventListener("focus", () => { clearTimeout(fin); p.classList.add("zr-clavier"); placer(); window.scrollTo(0, 0); setTimeout(placer, 350); });
    champ.addEventListener("blur", () => { fin = setTimeout(() => { p.classList.remove("zr-clavier"); window.scrollTo(0, 0); }, 250); });
    if (window.visualViewport) { visualViewport.onscroll = placer; }
    champ.addEventListener("input", () => {
      const v = R.nettoyerCode(champ.value);
      if (champ.value !== v) champ.value = v;
      if (v.length === 4) { champ.blur(); rejoindre(v); }   // 4 lettres : on rejoint tout seul
    });
    forme.addEventListener("submit", (e) => { e.preventDefault(); champ.blur(); rejoindre(champ.value); });
    // toucher « Rejoindre » clavier ouvert : ne pas perdre le champ avant le clic
    q("#zrRejoindre").addEventListener("pointerdown", (e) => e.preventDefault());
  }

  // ================================================================ actions
  // fait une opération réseau avec l'écran « Connexion » ; en cas d'échec, retour à l'accueil avec un message clair
  async function avecReseau(f) {
    const n = ++essai;
    message = "";
    afficher("connexion");
    try { const r = await f(); return n === essai ? r : null; }
    catch (e) {
      if (n !== essai || (e && e.annule)) return null;
      console.warn(e);
      message = e && e.claire ? e.message : "Ça n'a pas marché. Réessaie dans un instant.";
      afficher("accueil");
      return null;
    }
  }
  async function creer() {
    const r = await avecReseau(() => R.creer());
    if (r) afficher("attente");
  }
  let rejointEnCours = false;
  async function rejoindre(saisi) {
    if (rejointEnCours) return;
    const c = R.nettoyerCode(saisi);
    if (c.length !== 4) { message = "Le code fait 4 lettres."; afficher("accueil"); return; }
    rejointEnCours = true;
    try {
      const r = await avecReseau(() => R.rejoindre(c));
      if (r) apresLiaison(r);
    } finally { rejointEnCours = false; }
  }
  async function reprendre() {
    const rep = repriseProposee();
    if (!rep) { afficher("accueil"); return; }
    if (rep.type === "solo") { R.fermer(false); ZR.sauvegarde.restaurer(rep.s); return; }
    const r = await avecReseau(() => R.reprendre(rep.duo));
    if (r) apresLiaison(r);
  }
  // liaison établie (rejoindre ou reprendre) : chacun retrouve sa place
  function apresLiaison(r) {
    if (r.role === "b") { if (surTitre()) afficher("rejoint"); return; }
    const s = ZR.sauvegarde.lire();
    if (s && s.salon === r.salon) { ZR.attendrePartenaire(); ZR.sauvegarde.restaurer(s); }   // la partie reprend, en pause jusqu'à son retour
    else afficher("attente");
  }
  function seul() {
    essai++;
    R.fermer(false);
    ZR.sauvegarde.effacer();
    lancerPartie();
  }
  function lancerPartie() {
    if (!ZR.hote) return;
    const P = ZR.partie;
    try {
      if (P.menu) P.menu();
      else if (P.commencer) P.commencer();
      else { P.nouvelle({}); ZR.aller("route", { graine: ZR.run.graine, km: 600, heure: ZR.run.heure }); }
    } catch (e) { console.error(e); }
  }
  function quitter() {
    essai++;
    fermerMenu();
    ZR.pause = false;
    R.fermer(true);
    ZR.run = null;
    message = ""; vue = "accueil";
    if (ZR.son && ZR.son.moteur) ZR.son.moteur(0);
    ZR.aller("titre");
  }

  // le partenaire est arrivé pendant qu'on montrait le code
  function partenaireArrive() {
    if (ZR.role !== "hote" || !surTitre() || vue !== "attente") return;
    afficher("depart");
    const n = essai;
    setTimeout(() => { if (n === essai && surTitre() && vue === "depart" && ZR.role === "hote") lancerPartie(); }, 1100);
  }
  ZR.surArrivee = partenaireArrive;

  // première ouverture de la page : lien d'invitation, ou retour après un rechargement
  function ouverture() {
    if (ZR.Q.get("net") === "local") return;
    const invitation = ZR.Q.get("salon");
    if (invitation) {
      // le code est enlevé de l'adresse : un rechargement plus tard passe par la mémoire du duo
      try { const u = new URL(location.href); u.searchParams.delete("salon"); history.replaceState(null, "", u.pathname + u.search); } catch (e) {}
      rejoindre(invitation);
      return;
    }
    const m = R.memoireOnglet();
    if (!m) return;
    const s = ZR.sauvegarde.lire();
    if (m.role === "a" && s && s.salon === m.salon) return;     // l'hôte avait une partie en cours : bouton « Reprendre »
    avecReseau(() => R.reprendre(m)).then(r => { if (r) apresLiaison(r); });
  }

  // ================================================================ la scène
  ZR.scenes.titre = {
    hud: false,
    entrer() {
      construireDecor();
      if (ZR.son && ZR.son.musique) ZR.son.musique("titre");
      if (ZR.role === "invite") vue = "rejoint";
      else if (ZR.role === "hote") vue = ZR.partenaireLa() ? "ensemble" : "attente";
      else if (vue !== "connexion") vue = "accueil";
      afficher();
      if (premiere) { premiere = false; ouverture(); }
    },
    dessiner(dt) { animerDecor(dt); },
    sortir() { D = null; panneau = null; message = ""; vue = "accueil"; },
  };

  // ================================================================ en partie : menu discret et partenaire absent
  const bouton = document.createElement("button");
  bouton.id = "zrMenuBt"; bouton.className = "cache"; bouton.setAttribute("aria-label", "Menu"); bouton.innerHTML = "<i></i><i></i>";
  document.body.appendChild(bouton);
  const voile = document.createElement("div"); voile.id = "zrMenu"; voile.className = "zr-voile cache"; document.body.appendChild(voile);
  const absent = document.createElement("div"); absent.id = "zrAbsent"; absent.className = "zr-voile cache"; document.body.appendChild(absent);

  let menuOuvert = false;
  function ouvrirMenu() {
    menuOuvert = true;
    if (ZR.solo) ZR.pause = true;
    voile.innerHTML = "<div class='zr-carte'>" +
      (ZR.role === "hote" || ZR.seulEnAttendant ? "<p>Code <strong>" + (R.code || "") + "</strong></p>" : "") +
      "<button class='zr-bt zr-fort' id='zrContinuer'>Reprendre</button>" +
      (ZR.seulEnAttendant ? "<button class='zr-bt' id='zrRenvoyer'>Renvoyer l'invitation</button>" : "") +
      "<button class='zr-bt' id='zrQuitter'>Quitter la partie</button></div>";
    voile.classList.remove("cache");
    ZR.ui.surTouche(voile.querySelector("#zrContinuer"), fermerMenu);
    ZR.ui.surTouche(voile.querySelector("#zrQuitter"), quitter);
    ZR.ui.surTouche(voile.querySelector("#zrRenvoyer"), () => R.partager());
    if (ZR.controles) ZR.controles.lacher();
  }
  function fermerMenu() { if (menuOuvert) ZR.pause = false; menuOuvert = false; voile.classList.add("cache"); }
  ZR.ui.surTouche(bouton, ouvrirMenu);
  voile.addEventListener("click", (e) => { if (e.target === voile) fermerMenu(); });

  let depuisAbsent = 0, formeAbsent = "";
  function surveiller() {
    const enJeu = !!ZR.scene && !surTitre();
    bouton.classList.toggle("cache", !enJeu);
    if (!enJeu && menuOuvert) fermerMenu();
    if (surTitre() && ZR.role === "hote" && vue === "attente" && ZR.partenaireLa()) partenaireArrive();
    const lie = ZR.role === "invite" && ZR.partenaireLa(), enAlle = ZR.role === "invite" && ZR.parti;
    if (lie !== enLien || enAlle !== parti) { enLien = lie; parti = enAlle; if (surTitre() && vue === "rejoint") afficher(); }

    const manque = enJeu && ZR.role !== "solo" && ZR.partenaireManque();
    if (!manque) { depuisAbsent = 0; formeAbsent = ""; absent.classList.add("cache"); return; }
    if (!depuisAbsent) depuisAbsent = performance.now();
    // un court délai évite un éclair au retour de veille
    if (!ZR.parti && performance.now() - depuisAbsent < 600) return;
    const coupe = !R.connecte() || navigator.onLine === false;
    const forme = ZR.role + (coupe ? " coupe" : ZR.parti ? " parti" : " silence");
    if (forme !== formeAbsent) {
      formeAbsent = forme;
      const titre = coupe ? "Plus de connexion" : ZR.parti ? "Ton partenaire a quitté la partie" : "En attente de ton partenaire" + points;
      const detail = coupe ? "Vérifie le wifi ou la 4G." : "La partie reprend dès qu'il revient.";
      absent.innerHTML = "<div class='zr-carte'><h3>" + titre + "</h3><p>" + detail + "</p>" +
        (ZR.hote ? "<button class='zr-bt zr-fort' id='zrSolo'>Continuer seul</button>" +
          (R.code ? "<button class='zr-bt' id='zrInviter'>Renvoyer l'invitation · " + R.code + "</button>" : "") : "") +
        "<button class='zr-lien' id='zrSortir'>Quitter la partie</button></div>";
      ZR.ui.surTouche(absent.querySelector("#zrSolo"), () => { R.continuerSeul(); surveiller(); });
      ZR.ui.surTouche(absent.querySelector("#zrInviter"), async () => { if ((await R.partager()) === "copie") { const b = absent.querySelector("#zrInviter"); if (b) b.textContent = "Lien copié"; } });
      ZR.ui.surTouche(absent.querySelector("#zrSortir"), quitter);
    }
    if (menuOuvert) fermerMenu();
    if (absent.classList.contains("cache")) { absent.classList.remove("cache"); if (ZR.controles) ZR.controles.lacher(); }
  }
  setInterval(surveiller, 250);

  return { quitter, ouvrirMenu, creer, rejoindre, reprendre, seul, surveiller, get vue() { return vue; } };
})();
