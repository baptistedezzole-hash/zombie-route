// Zombie route — jouer à deux : salon à code de 4 lettres par les relais publics (relais.js), repris de « Jardin à deux ».
// - L'hôte (rôle « a ») crée le salon et fait tourner la partie ; l'invité (rôle « b ») rejoint avec le code ou le lien ?salon=XXXX.
// - Mémoire du duo : sessionStorage « zr-salon » (rechargement du même onglet) et localStorage « zr-duo » (appli rouverte).
// - Sauvegarde de la partie chez l'hôte : localStorage « zr-partie » (la run au début de la scène en cours).
// - Retour de veille : les connexions sont rouvertes tout de suite.
// Toutes les erreurs arrivent au joueur en français clair.
"use strict";

ZR.reseau = (function () {
  const ALPHA = "ABCDEFGHJKLMNPRSTUVWXYZ";
  const MSG_RESEAU = "Pas de connexion pour jouer à deux. Vérifie le wifi ou la 4G, puis réessaie.";
  const PRESENCE = 20000, PRESENCE_PERIMEE = 50000;
  let S = null;                 // le salon ouvert sur les relais
  let code = null, role = null, cle = null, autre = null;
  let tPresence = 0, tBonjour = 0, recuAutre = false, jeton = 0, cacheDepuis = 0, derniereRelance = 0;
  const pings = new Map();

  const attendre = (ms) => new Promise(r => setTimeout(r, ms));
  function erreur(texte) { const e = new Error(texte); e.claire = true; return e; }
  const ANNULE = () => { const e = new Error("annulé"); e.annule = true; return e; };
  const local = () => ZR.Q.get("net") === "local";

  // ------------------------------------------------------------ mémoire du duo
  function lire(stock, k) { try { return JSON.parse(stock.getItem(k) || "null"); } catch (e) { return null; } }
  const valable = (m) => !!(m && /^[A-Z]{4}$/.test(m.salon || "") && (m.role === "a" || m.role === "b") && m.cle);
  function memoireOnglet() { const m = lire(window.sessionStorage, "zr-salon"); return valable(m) ? m : null; }
  function memoire() {
    const m = memoireOnglet(); if (m) return m;
    const d = lire(window.localStorage, "zr-duo");
    return valable(d) && Date.now() - (d.quand || 0) < 3 * 86400e3 ? d : null;
  }
  function memoriser() {
    if (!code || !role || !cle) return;
    const m = JSON.stringify({ salon: code, role, cle, autre, quand: Date.now() });
    try { sessionStorage.setItem("zr-salon", m); } catch (e) {}
    // un salon créé par erreur (personne n'est venu) ne remplace jamais le vrai duo déjà gardé
    if (role === "b" || autre) { try { localStorage.setItem("zr-duo", m); } catch (e) {} }
  }
  function oublier() { try { sessionStorage.removeItem("zr-salon"); localStorage.removeItem("zr-duo"); } catch (e) {} }

  // ------------------------------------------------------------ connexion
  function recu(messages) {
    for (const m of messages) {
      if (m && m.t === "etat" && ZR.role === "invite") recuAutre = true;
      try { ZR.recevoir(m); } catch (e) { console.error(e); }
    }
  }
  async function ouvrir(c, r, id, autreId, j) {
    if (!window.Relais) throw erreur("Le jeu à deux n'a pas pu se charger. Recharge la page.");
    if (navigator.onLine === false) throw erreur("Tu n'es pas connecté à internet.");
    const s = Relais.Salon(c, r, id, (msgs) => { if (s === S) recu(msgs); }, () => {},
      { autre: autreId, surAutre: (x) => { if (s !== S) return; autre = x; memoriser(); },
        libre: () => ZR.parti || ZR.silence() > 12 || (ZR.role === "solo" && !ZR.seulEnAttendant) });
    try { await s.demarrer(); } catch (e) { s.fermer(); throw erreur(e && e.message ? e.message : MSG_RESEAU); }
    let ok = await s.attendreConnexion(16000);
    if (!ok && j === jeton) { s.relancer(true); ok = await s.attendreConnexion(10000); }
    if (j !== jeton) { s.fermer(); throw ANNULE(); }
    if (!ok) { s.fermer(); throw erreur(MSG_RESEAU); }
    return s;
  }
  // branche le jeu sur le salon ouvert
  function brancher(s, c, r, id, autreId) {
    S = s; code = c; role = r; cle = id; autre = autreId || s.autre || null;
    recuAutre = false;
    ZR.role = r === "a" ? "hote" : "invite"; ZR.moi = r === "a" ? 0 : 1;
    ZR.seulEnAttendant = false;
    ZR.reinitSynchro();
    if (r === "b") { ZR.numScene = -1; ZR.run = null; }   // le prochain état de l'hôte reconstruit tout
    let dernierEtat = 0;
    ZR.net = {
      envoyer(m) {
        if (S !== s) return;
        if (r === "a" && (m.t === "etat" || m.t === "fx")) {
          if (!s.autre) return;                           // personne en face : rien à envoyer
          if (m.t === "etat" && ZR.silence() > 8) {       // partenaire absent : un état par seconde suffit
            if (Date.now() - dernierEtat < 1000) return;
          }
          dernierEtat = Date.now();
        }
        s.envoyer(m);
      },
      fermer() { s.fermer(); },
    };
    memoriser();
    s.presence();
    clearInterval(tPresence); clearInterval(tBonjour);
    tPresence = setInterval(() => { if (S === s && !document.hidden) { s.presence(); memoriser(); } }, PRESENCE);
    if (r === "b") {   // l'invité redit bonjour tant que l'hôte n'a rien répondu (il est peut-être en veille)
      const bonjour = () => { if (S === s && ZR.role === "invite" && (!recuAutre || ZR.silence() > 4)) s.envoyer({ t: "act", a: "bonjour" }); };
      bonjour(); tBonjour = setInterval(bonjour, 1500);
    }
  }

  function nouveauCode() { const b = crypto.getRandomValues(new Uint8Array(4)); return [...b].map(x => ALPHA[x % ALPHA.length]).join(""); }
  function nouvelId() { return "z" + [...crypto.getRandomValues(new Uint8Array(9))].map(x => x.toString(36).padStart(2, "0")).join("").slice(0, 16); }
  // code tapé, dicté ou collé : « ab cd », « abcd. » ou le lien complet passent
  function nettoyerCode(v) {
    v = String(v || "");
    const lien = v.match(/salon=([A-Za-z]{4})/); if (lien) return lien[1].toUpperCase();
    return v.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
  }

  async function creer() {
    fermer(false);
    const j = ++jeton, c = nouveauCode(), id = nouvelId();
    const s = await ouvrir(c, "a", id, null, j);
    brancher(s, c, "a", id, null);
    return { salon: c, role: "a" };
  }
  async function rejoindre(saisi) {
    const c = nettoyerCode(saisi);
    if (c.length !== 4) throw erreur("Le code fait 4 lettres.");
    fermer(false);
    const m = memoire();
    if (m && m.salon === c) return reprendre(m);          // même téléphone qui revient : il reprend sa place
    const j = ++jeton, id = nouvelId();
    const s = await ouvrir(c, "b", id, null, j);
    const t0 = Date.now();
    // les relais ne s'ouvrent pas tous à la même vitesse : celui où l'hôte se trouve peut arriver un peu après
    while (!s.presenceA && Date.now() - t0 < 12000 && j === jeton) await attendre(100);
    if (s.presenceA) await attendre(250);                  // laisse arriver la présence d'un éventuel invité
    if (j !== jeton) { s.fermer(); throw ANNULE(); }
    const A = s.presenceA, B = s.presenceB;
    if (!A || Date.now() - A.t > 12 * 3600e3) { s.fermer(); throw erreur("Aucune partie avec le code " + c + ". Vérifie les lettres."); }
    if (A.parti) { s.fermer(); throw erreur("Cette partie est terminée. Demande un nouveau code."); }
    // une place libérée (« Quitter ») ou abandonnée depuis un moment se reprend
    if (B && !B.parti && B.id !== id && Math.abs(Date.now() - B.t) < PRESENCE_PERIMEE) { s.fermer(); throw erreur("Cette partie est déjà complète."); }
    brancher(s, c, "b", id, null);
    return { salon: c, role: "b" };
  }
  // reprend sa place dans le salon mémorisé
  async function reprendre(m) {
    m = m || memoire();
    if (!m) throw erreur("Aucune partie à reprendre.");
    fermer(false);
    const j = ++jeton;
    const s = await ouvrir(m.salon, m.role, m.cle, m.autre || null, j);
    brancher(s, m.salon, m.role, m.cle, m.autre || null);
    return { salon: m.salon, role: m.role, reprise: true };
  }

  // coupe la liaison et repasse en solo ; prevenir = dire au partenaire qu'on s'en va
  function fermer(prevenir) {
    jeton++;
    const net = ZR.net;
    if (prevenir && net && (ZR.role !== "solo" || ZR.seulEnAttendant)) {
      const s = S;
      try { net.envoyer({ t: "salon", k: "quitte" }); } catch (e) {}
      if (s) { s.presence(true); setTimeout(() => s.envoyer({ t: "salon", k: "quitte" }), 250); }   // redit une fois : un message peut se perdre
    }
    clearInterval(tPresence); clearInterval(tBonjour);
    if (net && net.fermer) setTimeout(() => net.fermer(), prevenir ? 600 : 0);
    S = null; code = role = cle = autre = null;
    ZR.net = null; ZR.role = "solo"; ZR.moi = 0; ZR.seulEnAttendant = false;
    ZR.reinitSynchro();
    try { sessionStorage.removeItem("zr-salon"); } catch (e) {}
  }
  // le partenaire n'est plus là : l'hôte continue avec le compagnon automatique ; le salon reste ouvert pour son retour
  function continuerSeul() {
    if (ZR.role !== "hote") return;
    ZR.role = "solo"; ZR.seulEnAttendant = true; ZR.attente = false; ZR.parti = false;
    Object.assign(ZR.entrees[1], { x: 0, y: 0, a: false, b: false, c: false, pos: null });
  }

  // ------------------------------------------------------------ invitation
  function monCode() { return code || (local() ? ZR.Q.get("salon") || "TEST" : null); }
  function lien() { return location.origin + location.pathname + "?salon=" + monCode(); }
  async function copier() {
    const url = lien();
    try { await navigator.clipboard.writeText(url); return "copie"; } catch (e) {}
    try {
      const t = document.createElement("textarea"); t.value = url; t.style.cssText = "position:fixed;left:-999px;top:0";
      document.body.appendChild(t); t.select(); t.setSelectionRange(0, url.length);
      const ok = document.execCommand("copy"); t.remove();
      if (ok) return "copie";
    } catch (e) {}
    return "echec";
  }
  // feuille de partage du téléphone (Messages, WhatsApp...) ; à défaut, copie le lien. À appeler depuis un toucher.
  async function partager() {
    if (navigator.share) {
      try { await navigator.share({ title: "Zombie route", text: "Monte dans la voiture ! Zombie route, code " + monCode(), url: lien() }); return "partage"; }
      catch (e) { if (e && e.name === "AbortError") return "annule"; }
    }
    return copier();
  }

  // ------------------------------------------------------------ veille, coupures
  function relancer(force) {
    if (!S) return;
    const s = S; derniereRelance = Date.now();
    s.relancer(force);
    if (role === "b") recuAutre = false;       // il redira bonjour : l'hôte renverra tout
    setTimeout(() => { if (S === s) s.presence(); }, 1500);
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      cacheDepuis = Date.now();
      // écran verrouillé ou autre appli : on le dit tout de suite, l'autre met en pause sans attendre le silence
      if (ZR.net && ZR.role !== "solo") ZR.net.envoyer({ t: "salon", k: "dort" });
      return;
    }
    relancer(!!cacheDepuis && Date.now() - cacheDepuis > 4000);
    cacheDepuis = 0;
    if (S) S.presence();
    if (ZR.net && ZR.role !== "solo") ZR.net.envoyer({ t: "salon", k: "reveil" });
  });
  window.addEventListener("pageshow", (e) => { if (e.persisted) relancer(true); });
  window.addEventListener("online", () => relancer(true));
  // plus rien reçu alors que l'écran est allumé : la liaison est peut-être morte sans le dire
  setInterval(() => { if (S && !document.hidden && ZR.silence() > 9 && Date.now() - derniereRelance > 12000) relancer(false); }, 2000);

  // ------------------------------------------------------------ messages du salon
  ZR.surSalon = function (m) {
    if (m.k === "quitte") { ZR.attendrePartenaire(); ZR.parti = true; }
    else if (m.k === "dort") ZR.dort = true;
    else if (m.k === "reveil") ZR.dort = false;
    else if (m.k === "ping") { if (ZR.net) ZR.net.envoyer({ t: "salon", k: "pong", i: m.i }); }
    else if (m.k === "pong") { const f = pings.get(m.i); if (f) { pings.delete(m.i); f(); } }
  };
  // aller-retour jusqu'à l'autre téléphone, en millisecondes (null si rien)
  function ping(delai) {
    return new Promise(ok => {
      if (!ZR.net) return ok(null);
      const i = Math.random().toString(36).slice(2), t0 = performance.now();
      pings.set(i, () => ok(Math.round(performance.now() - t0)));
      setTimeout(() => { if (pings.delete(i)) ok(null); }, delai || 5000);
      ZR.net.envoyer({ t: "salon", k: "ping", i });
    });
  }

  return {
    creer, rejoindre, reprendre, fermer, continuerSeul, relancer, memoire, memoireOnglet, oublier,
    lien, partager, copier, nettoyerCode, ping,
    get code() { return monCode(); }, get role() { return role; }, get partenaire() { return autre || (S && S.autre) || null; },
    connecte: () => (S ? S.connecte() : local()),
    stats: () => (S ? Object.assign({ relais: S.conns.filter(c => c.ok).length }, S.stats) : null),
  };
})();

// ------------------------------------------------------------ sauvegarde de la partie (chez l'hôte)
ZR.sauvegarde = (function () {
  const CLE = "zr-partie", DUREE = 12 * 3600e3;
  function effacer() { try { localStorage.removeItem(CLE); } catch (e) {} }
  function lire() {
    try {
      const d = JSON.parse(localStorage.getItem(CLE) || "null");
      return d && d.run && d.sc && ZR.scenes[d.sc] && Date.now() - d.quand < DUREE ? d : null;
    } catch (e) { return null; }
  }
  function ecrire() {
    if (!ZR.hote || !ZR.nomScene || ZR.nomScene === "titre" || ZR.Q.has("sc")) return;
    if (!ZR.run) return effacer();
    try {
      const salon = ZR.role === "hote" || ZR.seulEnAttendant ? ZR.reseau.code : null;
      localStorage.setItem(CLE, JSON.stringify({ quand: Date.now(), salon, n: ZR.numScene, sc: ZR.nomScene, p: ZR.params, run: ZR.run }));
    } catch (e) { /* stockage plein ou interdit : tant pis */ }
  }
  // relance la scène sauvegardée avec sa partie
  function restaurer(d) {
    if (!d || !ZR.scenes[d.sc]) return false;
    ZR.run = d.run;
    ZR.numScene = (d.n || 0) + 1000;       // numéro neuf : l'invité reconstruit la scène à coup sûr
    ZR.aller(d.sc, d.p || {});
    return true;
  }
  // appelé par le noyau à chaque changement de scène ; différé pour inclure ce que la partie règle juste après
  ZR.surScene = () => setTimeout(ecrire, 0);
  return { lire, ecrire, effacer, restaurer };
})();
