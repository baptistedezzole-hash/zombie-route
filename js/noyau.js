// Zombie route — noyau : état partagé, scènes, boucle hôte/invité. À lire avec ../ARCHITECTURE.md.
"use strict";
window.ZR = (function () {
  const ZR = {
    VERSION: "dev",
    Q: new URLSearchParams(location.search),
    role: "solo",          // "solo" | "hote" | "invite"
    moi: 0,                // index du joueur de CE téléphone (0 = hôte, 1 = invité)
    get hote() { return ZR.role !== "invite"; },
    get solo() { return ZR.role === "solo"; },
    run: null,             // la partie en cours (appartient à l'hôte, recopiée chez l'invité)
    scenes: {}, scene: null, nomScene: "", params: null, numScene: 0,
    temps: 0,              // secondes de jeu écoulées dans la scène
    net: null,             // { envoyer(msg) } posé par le réseau
    attente: false,        // l'autre téléphone ne répond plus : jeu en pause chez l'hôte
    parti: false,          // l'autre a quitté la partie exprès (pas besoin d'attendre le silence)
    seulEnAttendant: false,// l'hôte continue seul, le salon reste ouvert : si l'autre revient, il reprend sa place
    dort: false,           // l'autre téléphone a mis le jeu en arrière-plan (verrouillé, autre appli) : pause tout de suite
    pause: false,
  };

  // ------------------------------------------------------------ outils
  ZR.clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  ZR.lerp = (a, b, t) => a + (b - a) * t;
  ZR.dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  ZR.suivre = (v, cible, vitesse, dt) => v + (cible - v) * (1 - Math.exp(-vitesse * dt));
  ZR.angle = (a, b, t) => { const d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * t; };
  ZR.arr = (v) => Math.round(v * 100) / 100;
  // hasard reproductible : les deux téléphones construisent le même décor à partir de la même graine
  ZR.rng = function (graine) {
    let s = (graine >>> 0) || 1;
    const r = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    r.entre = (a, b) => a + (b - a) * r();
    r.entier = (a, b) => Math.floor(a + (b - a + 1) * r());
    r.choix = (l) => l[Math.floor(r() * l.length)];
    r.chance = (p) => r() < p;
    r.melange = (l) => { const c = l.slice(); for (let i = c.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [c[i], c[j]] = [c[j], c[i]]; } return c; };
    return r;
  };

  // ------------------------------------------------------------ entrées des deux joueurs
  const vide = () => ({ x: 0, y: 0, a: false, b: false, c: false, na: 0, nb: 0, nc: 0, pos: null });
  ZR.entrees = [vide(), vide()];
  const vus = [{ a: 0, b: 0, c: 0 }, { a: 0, b: 0, c: 0 }];
  // vrai UNE fois par nouvel appui du joueur j sur le bouton 'a' | 'b' | 'c'
  ZR.appui = function (j, k) {
    const n = ZR.entrees[j]["n" + k];
    if (n > vus[j][k]) { vus[j][k] = n; return true; }
    if (n < vus[j][k]) vus[j][k] = n;
    return false;
  };
  function oublierAppuis(seul) { for (let j = 0; j < 2; j++) if (seul === undefined || j === seul) for (const k of ["a", "b", "c"]) vus[j][k] = ZR.entrees[j]["n" + k]; }
  ZR.monPos = null;       // l'invité y met la position prédite de son personnage { x, z, yaw }

  // ------------------------------------------------------------ actions (menus, votes, achats) et effets
  const actions = {}, effets = {};
  ZR.surAction = (type, f) => { actions[type] = f; };
  // appelable par les deux téléphones ; toujours exécutée par l'hôte, avec l'index du joueur qui l'a faite
  ZR.action = function (type, data, j) {
    if (ZR.hote) { const f = actions[type]; if (f) f(data || {}, j === undefined ? ZR.moi : j); }
    else if (ZR.net) {
      actFile.push([++actNum, type, data || {}, performance.now()]);
      if (actFile.length > 30) actFile.shift();
      envoyerCommandes();
    }
  };
  // Rien ne doit se perdre sur les relais (qui ne garantissent rien) : chaque action de l'invité et chaque effet de l'hôte
  // est numéroté et renvoyé tant que l'autre n'a pas accusé réception ; le numéro évite de le jouer deux fois.
  const SESSION = Math.random().toString(36).slice(2, 8);        // change à chaque chargement de page
  const VIE_ACTION = 20000, VIE_FX = 4000;                       // au-delà, ce n'est plus d'actualité
  let actFile = [], actNum = 0;                                  // invité : actions pas encore confirmées
  let actVu = { id: "", n: 0 };                                  // hôte : dernière action exécutée
  let fxFile = [], fxNum = 0, fxNeuf = false, fxEnvoye = 0;      // hôte : effets pas encore confirmés
  let fxVu = { id: "", n: 0 };                                   // invité : dernier effet joué
  ZR.surFx = (type, f) => { (effets[type] || (effets[type] = [])).push(f); };
  // effet ponctuel (son, secousse, éclat, texte) : l'hôte l'émet, les deux téléphones le jouent
  ZR.fx = function (type, data) {
    jouerFx(type, data || {});
    if (ZR.role === "hote") { fxFile.push([++fxNum, type, data || {}, performance.now()]); if (fxFile.length > 60) fxFile.shift(); fxNeuf = true; }
  };
  function jouerFx(type, d) { (effets[type] || []).forEach(f => { try { f(d); } catch (e) { console.error(e); } }); }

  // ------------------------------------------------------------ scènes
  // scène = { hud, entrer(p), simuler(dt), etat(), recevoir(s), dessiner(dt), sortir(), bot(dt, entree) } (tout est facultatif)
  ZR.aller = function (nom, params) {
    if (!ZR.hote) return;
    ZR.numScene++;
    changer(nom, params || {});
    if (ZR.role === "hote") envoyerEtat(true);
    if (ZR.surScene) ZR.surScene(nom);   // sauvegarde de la partie (reseau.js)
  };
  function changer(nom, params) {
    const s = ZR.scenes[nom];
    if (!s) { console.error("scène inconnue : " + nom); return; }
    if (ZR.scene && ZR.scene.sortir) { try { ZR.scene.sortir(); } catch (e) { console.error(e); } }
    ZR.scene = s; ZR.nomScene = nom; ZR.params = params; ZR.temps = 0; ZR.monPos = null; ralenti = 0;
    oublierAppuis();
    if (ZR.ui) ZR.ui.nouvelleScene(s);
    if (s.entrer) { try { s.entrer(params); } catch (e) { console.error(e); } }
  }

  // ralenti (moments forts) : facteur appliqué au temps du jeu chez l'hôte et aux animations
  let ralenti = 0, facteur = 1;
  ZR.surFx("ralenti", (d) => { ralenti = d.duree || 0.6; facteur = d.facteur || 0.35; });

  // ------------------------------------------------------------ synchronisation
  const CADENCE = 1 / 12, CADENCE_INVITE = 1 / 12;   // les relais publics n'aiment pas plus
  let depuisEnvoi = 0, dernierRun = "", depuisRun = 0, dernierRecu = 0, jamaisVu = true, commandesNeuves = true, dernierAppui = "";
  let numEnvoi = 0, dernierEtatRecu = { id: "", i: 0 }, dernieresCmd = { id: "", i: 0 };
  let sceneInvite = -1;   // numéro de la scène où se trouve l'invité (d'après ses messages)
  function envoyerFx() {
    const t = performance.now();
    fxFile = fxFile.filter(x => t - x[3] < VIE_FX);
    if (!fxFile.length || (!fxNeuf && t - fxEnvoye < 450)) return;
    fxNeuf = false; fxEnvoye = t;
    ZR.net.envoyer({ t: "fx", id: SESSION, l: fxFile.map(x => [x[0], x[1], x[2]]) });
  }
  function envoyerEtat(force) {
    if (ZR.role !== "hote" || !ZR.net) return;
    envoyerFx();
    const m = { t: "etat", id: SESSION, i: ++numEnvoi, n: ZR.numScene, sc: ZR.nomScene, p: ZR.params };
    if (actVu.n) m.av = [actVu.id, actVu.n];
    if (document.hidden) m.dort = 1;
    // la partie (r) part quand elle change, chaque seconde, et à chaque message tant que l'invité n'est pas dans la bonne scène
    const r = JSON.stringify(ZR.run);
    if (force || r !== dernierRun || depuisRun > 1 || sceneInvite !== ZR.numScene) { m.r = ZR.run; dernierRun = r; depuisRun = 0; }
    if (ZR.scene && ZR.scene.etat) m.s = ZR.scene.etat();
    ZR.net.envoyer(m);
  }
  function envoyerCommandes() {
    if (ZR.role !== "invite" || !ZR.net) return;
    const t = performance.now(), e = ZR.entrees[1];
    actFile = actFile.filter(x => t - x[3] < VIE_ACTION);
    const m = { t: "in", id: SESSION, i: ++numEnvoi, n: ZR.numScene, e: { x: ZR.arr(e.x), y: ZR.arr(e.y), a: e.a, b: e.b, c: e.c, na: e.na, nb: e.nb, nc: e.nc }, p: ZR.monPos };
    if (actFile.length) m.ac = actFile.map(x => [x[0], x[1], x[2]]);
    if (fxVu.n) m.fv = [fxVu.id, fxVu.n];
    ZR.net.envoyer(m);
  }
  // le réseau appelle ceci pour chaque message venu de l'autre téléphone
  ZR.recevoir = function (m) {
    if (!m || typeof m !== "object") return;
    if (m.t === "salon") {                // messages du salon (quitter, mesure de latence) : voir reseau.js
      if (m.k !== "quitte") { dernierRecu = performance.now(); jamaisVu = false; }
      if (ZR.surSalon) ZR.surSalon(m);
      return;
    }
    // l'hôte jouait seul en attendant : le partenaire revient, il reprend sa place
    if (ZR.role === "solo" && ZR.seulEnAttendant && (m.t === "in" || m.t === "arrivee" || (m.t === "act" && m.a === "bonjour"))) {
      ZR.seulEnAttendant = false; ZR.role = "hote"; dernierRun = ""; commandesNeuves = true; sceneInvite = -1;
    }
    dernierRecu = performance.now(); jamaisVu = false; ZR.parti = false;
    if (ZR.role === "hote") {
      if (m.t === "in") recevoirCommandes(m);
      else if (m.t === "arrivee" || (m.t === "act" && m.a === "bonjour")) { commandesNeuves = true; sceneInvite = -1; envoyerEtat(true); if (ZR.surArrivee) ZR.surArrivee(); }
    } else if (ZR.role === "invite") {
      if (m.t === "etat") recevoirEtat(m);
      else if (m.t === "fx") {
        if (m.id !== fxVu.id) fxVu = { id: m.id, n: 0 };
        for (const [n, t, d] of m.l) if (n > fxVu.n) { fxVu.n = n; jouerFx(t, d); }
      }
    }
  };
  function recevoirCommandes(m) {
    if (m.fv && m.fv[0] === SESSION) fxFile = fxFile.filter(x => x[0] > m.fv[1]);
    if (m.id !== dernieresCmd.id) { dernieresCmd = { id: m.id, i: 0 }; commandesNeuves = true; }
    if (m.i > dernieresCmd.i) {          // des commandes en retard ne remplacent jamais des plus récentes
      dernieresCmd.i = m.i; ZR.dort = false; sceneInvite = m.n;
      const e = ZR.entrees[1]; Object.assign(e, m.e); e.pos = m.n === ZR.numScene ? m.p : null;
      if (commandesNeuves) { commandesNeuves = false; oublierAppuis(1); }   // (re)connexion : les anciens appuis ne comptent pas
    }
    if (!m.ac) return;                   // les actions, elles, sont toutes exécutées, une seule fois, dans l'ordre
    if (m.id !== actVu.id) actVu = { id: m.id, n: 0 };
    for (const [n, k, d] of m.ac) if (n > actVu.n) { actVu.n = n; const f = actions[k]; if (f) { try { f(d || {}, 1); } catch (e) { console.error(e); } } }
  }
  function recevoirEtat(m) {
    if (m.av && m.av[0] === SESSION) actFile = actFile.filter(x => x[0] > m.av[1]);
    if (m.id !== dernierEtatRecu.id) dernierEtatRecu = { id: m.id, i: 0 };
    if (m.i <= dernierEtatRecu.i) return;                         // état en retard : on ne revient jamais en arrière
    dernierEtatRecu.i = m.i; ZR.dort = !!m.dort;
    const nouvelle = m.n !== ZR.numScene || m.sc !== ZR.nomScene;
    if (nouvelle && m.r === undefined) return;                    // la scène ne se construit qu'avec la partie à jour
    if (m.r !== undefined) ZR.run = m.r;
    if (nouvelle) { ZR.numScene = m.n; changer(m.sc, m.p || {}); }
    if (m.s !== undefined && ZR.scene && ZR.scene.recevoir) { try { ZR.scene.recevoir(m.s); } catch (e) { console.error(e); } }
  }
  ZR.silence = () => jamaisVu ? 0 : (performance.now() - dernierRecu) / 1000;
  ZR.reinitSynchro = function () {
    jamaisVu = true; dernierRun = ""; commandesNeuves = true; ZR.parti = false; ZR.attente = false; ZR.dort = false;
    sceneInvite = -1; actFile = []; fxFile = []; dernierEtatRecu = { id: "", i: 0 }; dernieresCmd = { id: "", i: 0 };
  };
  // reprise d'une partie : on reste en pause tant que le partenaire n'a pas donné signe de vie
  ZR.attendrePartenaire = function () { jamaisVu = false; dernierRecu = -1e9; };
  // vrai si le partenaire a déjà donné signe de vie depuis la (re)connexion
  ZR.partenaireLa = () => !jamaisVu && !ZR.parti && ZR.silence() < 5;
  // le partenaire manque : parti, en veille, ou muet depuis 5 s
  ZR.partenaireManque = () => ZR.parti || ZR.dort || ZR.silence() > 5;

  // ------------------------------------------------------------ boucle
  let avant = 0, accumulateur = 0;
  function pas(dt) {
    const s = ZR.scene;
    if (!s) return;
    ZR.attente = ZR.role !== "solo" && !jamaisVu && ZR.partenaireManque() && !!ZR.run;
    let k = 1;
    if (ralenti > 0) { ralenti -= dt; k = facteur; }
    const d = dt * k;
    if (ZR.entreesLocales) ZR.entreesLocales(ZR.entrees[ZR.moi]);
    const gele = ZR.pause || (ZR.attente && ZR.hote);
    if (!gele) {
      ZR.temps += d;
      if (ZR.hote) {
        if (ZR.solo && s.bot) s.bot(d, ZR.entrees[1]);
        if (s.simuler) s.simuler(d);
      }
    }
    if (s.dessiner) s.dessiner(gele ? 0 : d);
  }
  function apresPas(dt) {
    depuisEnvoi += dt; depuisRun += dt;
    if (ZR.role === "hote") { if (depuisEnvoi >= CADENCE) { depuisEnvoi = 0; envoyerEtat(false); } }
    else if (ZR.role === "invite" && ZR.net) {
      const e = ZR.entrees[1], appui = e.na + "," + e.nb + "," + e.nc;
      // un nouvel appui part tout de suite (sans attendre la prochaine case) : l'action répond mieux
      if (depuisEnvoi < CADENCE_INVITE && !(appui !== dernierAppui && depuisEnvoi > 0.03)) return;
      depuisEnvoi = 0; dernierAppui = appui;
      envoyerCommandes();
    }
  }
  function image(t) {
    requestAnimationFrame(image);
    const dt = Math.min(0.05, avant ? (t - avant) / 1000 : 0.016); avant = t;
    if (ZR.manuel) return;
    try { pas(dt); apresPas(dt); if (ZR.moteur) ZR.moteur.rendre(dt); if (ZR.ui) ZR.ui.maj(dt); }
    catch (e) { console.error(e); }
  }
  // pour les tests : avancer le jeu de `s` secondes sans attendre l'écran
  ZR.avancer = function (s, pasDe) {
    const h = pasDe || 1 / 30;
    for (let t = 0; t < s; t += h) { pas(h); apresPas(h); if (ZR.moteur) ZR.moteur.animer(h); if (ZR.ui) ZR.ui.maj(h); }
    if (ZR.moteur) ZR.moteur.rendre(0);
  };
  ZR.demarrerBoucle = () => requestAnimationFrame(image);
  // l'hôte continue de répondre même si la page passe en arrière-plan un court instant
  setInterval(() => { if (document.hidden && ZR.role === "hote" && ZR.net && !ZR.manuel) envoyerEtat(false); }, 1000);

  return ZR;
})();
