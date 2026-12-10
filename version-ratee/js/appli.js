// Zombie route — l'appli sur téléphone (iPhone Safari, Samsung Internet, Chrome) :
// ni zoom, ni rebond, ni sélection, ni menu au doigt maintenu ; plein écran et paysage au premier toucher (Android) ;
// écran gardé allumé ; reprise après veille ; image 3D perdue puis retrouvée ; service worker (appli installable, mises à jour) ;
// invitation discrète à l'ajouter à l'écran d'accueil, sur l'écran titre seulement.
"use strict";
ZR.appli = (function () {
  const ua = navigator.userAgent || "";
  const IOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const ANDROID = /Android/i.test(ua);
  const INSTALLEE = (() => {
    try {
      if (navigator.standalone) return true;
      return ["fullscreen", "standalone", "minimal-ui"].some((m) => matchMedia("(display-mode: " + m + ")").matches) && !document.fullscreenElement;
    } catch (e) { return false; }
  })();
  document.documentElement.classList.toggle("appli", INSTALLEE);
  const saisie = (el) => !!(el && el.closest && el.closest("input, textarea, [contenteditable]"));

  // ---------------------------------------------------------------- gestes du navigateur neutralisés
  const bloquer = (e) => { if (!saisie(e.target)) e.preventDefault(); };
  document.addEventListener("contextmenu", bloquer);
  document.addEventListener("selectstart", bloquer);
  document.addEventListener("dragstart", bloquer);
  document.addEventListener("dblclick", bloquer, { passive: false });
  ["gesturestart", "gesturechange", "gestureend"].forEach(t => document.addEventListener(t, (e) => e.preventDefault(), { passive: false }));   // pincer (iOS)
  // pas de rebond ni de glissement de la page : seul un bloc vraiment défilable d'un menu peut bouger
  function defilable(el) {
    for (; el && el !== document.body && el.nodeType === 1; el = el.parentElement) {
      const s = getComputedStyle(el);
      if ((/(auto|scroll)/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1) || (/(auto|scroll)/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 1)) return true;
    }
    return false;
  }
  document.addEventListener("touchmove", (e) => { if (e.touches.length > 1 || !defilable(e.target)) { if (e.cancelable) e.preventDefault(); } }, { passive: false });
  // Safari décale parfois la page après le clavier : on la remet en place
  document.addEventListener("focusout", (e) => { if (saisie(e.target)) setTimeout(() => { window.scrollTo(0, 0); if (ZR.moteur) ZR.moteur.taille(); }, 150); });

  // ---------------------------------------------------------------- plein écran + paysage (Android ; l'iPhone ne le permet pas)
  function verrouPaysage() { try { const o = screen.orientation; if (o && o.lock) o.lock("landscape").catch(() => {}); } catch (e) {} }
  let dernierEssai = -1e9;
  function pleinEcran() {
    if (IOS || INSTALLEE || navigator.webdriver || !matchMedia("(pointer: coarse)").matches) { if (INSTALLEE && ANDROID) verrouPaysage(); return; }
    try {
      const d = document.documentElement;
      if (document.fullscreenElement || document.webkitFullscreenElement) { verrouPaysage(); return; }
      if (performance.now() - dernierEssai < 8000) return;
      dernierEssai = performance.now();
      const f = d.requestFullscreen || d.webkitRequestFullscreen;
      if (!f) return;
      const p = f.call(d, { navigationUI: "hide" });
      if (p && p.then) p.then(verrouPaysage, () => {});
    } catch (e) {}
  }

  // ---------------------------------------------------------------- écran toujours allumé
  let verrou = null, demande = false;
  async function garderAllume() {
    if (verrou || demande || document.hidden || !("wakeLock" in navigator)) return;
    demande = true;
    try { verrou = await navigator.wakeLock.request("screen"); verrou.addEventListener("release", () => { verrou = null; }); }
    catch (e) {}
    demande = false;
  }
  document.addEventListener("pointerup", (e) => { garderAllume(); if (!saisie(e.target) && !(e.target.closest && e.target.closest("#installer, #btSon"))) pleinEcran(); }, true);

  // ---------------------------------------------------------------- veille et retour
  function retour() {
    if (document.hidden) return;
    garderAllume();
    window.scrollTo(0, 0);
    // iOS annonce parfois la bonne taille un peu après le retour
    if (ZR.moteur) { ZR.moteur.taille(); setTimeout(() => ZR.moteur.taille(), 350); }
  }
  document.addEventListener("visibilitychange", retour);
  window.addEventListener("pageshow", retour);

  // ---------------------------------------------------------------- bouton retour (Android, glissé du bord) : jamais hors de la partie
  // Une entrée d'historique « garde » est posée pendant la partie. Chrome ignore celles posées sans geste : on la pose au toucher.
  const enPartie = () => !!ZR.scene && ZR.nomScene !== "titre";
  function armer() { try { if (enPartie() && !(history.state && history.state.zr)) history.pushState({ zr: 1 }, ""); } catch (e) {} }
  window.addEventListener("pointerup", armer, true);
  window.addEventListener("keyup", armer, true);
  window.addEventListener("popstate", () => {
    if (history.state && history.state.zr) return;
    if (!enPartie()) { history.back(); return; }   // à l'écran titre, « retour » quitte vraiment
    armer();
    if (ZR.controles) ZR.controles.toutLacher();
    // « retour » ouvre le menu de la partie, et le referme au deuxième
    const menu = document.getElementById("zrMenu"), reprendre = document.getElementById("zrContinuer");
    if (menu && !menu.classList.contains("cache") && reprendre) reprendre.click();
    else if (ZR.salon && ZR.salon.ouvrirMenu) ZR.salon.ouvrirMenu();
  });

  // ---------------------------------------------------------------- téléphone tenu droit : seul, on met en pause
  const droit = matchMedia("(orientation: portrait)");
  let pauseParMoi = false;
  function majSens() {
    const p = droit.matches;
    if (p && ZR.controles) ZR.controles.toutLacher();
    if (p && ZR.solo && !ZR.pause && !ZR.manuel) { ZR.pause = true; pauseParMoi = true; }
    else if (!p && pauseParMoi) { ZR.pause = false; pauseParMoi = false; }
    if (ZR.moteur) setTimeout(() => ZR.moteur.taille(), 250);
  }
  if (droit.addEventListener) droit.addEventListener("change", majSens); else if (droit.addListener) droit.addListener(majSens);
  majSens();

  // ---------------------------------------------------------------- image 3D perdue
  const toile = document.getElementById("jeu3d");
  let voile = null, minuterie = 0;
  toile.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();   // indispensable pour que le navigateur la rende
    if (voile) return;
    voile = document.createElement("div"); voile.id = "reprise"; voile.textContent = "Reprise…";
    document.body.appendChild(voile);
    minuterie = setTimeout(() => {
      if (!voile) return;
      voile.innerHTML = "<span>L'image ne revient pas.</span><button class='gros'>Relancer</button>";
      voile.querySelector("button").addEventListener("click", () => location.reload());
    }, 6000);
  }, false);
  toile.addEventListener("webglcontextrestored", () => {
    clearTimeout(minuterie);
    if (voile) { voile.remove(); voile = null; }
    if (ZR.moteur) ZR.moteur.taille();
  }, false);

  // ---------------------------------------------------------------- service worker
  const securise = location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1";
  if ("serviceWorker" in navigator && securise && (!navigator.webdriver || ZR.Q.has("sw"))) {
    try {
      // une nouvelle version prend la main : on recharge, mais seulement hors partie
      const avait = !!navigator.serviceWorker.controller;
      let aRecharger = false, recharge = false;
      navigator.serviceWorker.addEventListener("controllerchange", () => { if (avait) aRecharger = true; });
      setInterval(() => { if (aRecharger && !recharge && (!ZR.run || ZR.nomScene === "titre") && !saisie(document.activeElement) && ZR.role === "solo") { recharge = true; location.reload(); } }, 1500);
      let reg = null, derniere = 0;
      const verifier = () => {
        if (!reg || Date.now() - derniere < 60000 || navigator.onLine === false) return;
        derniere = Date.now();
        try { reg.update().catch(() => {}); } catch (e) {}
      };
      navigator.serviceWorker.register("sw.js").then((r) => { reg = r; verifier(); }).catch(() => {});
      document.addEventListener("visibilitychange", () => { if (!document.hidden) { derniere = 0; verifier(); } });
      window.addEventListener("online", verifier);
      setInterval(verifier, 10 * 60000);
      navigator.serviceWorker.ready.then((r) => setTimeout(() => { try { if (r.active) r.active.postMessage("remplir"); } catch (e) {} }, 3000)).catch(() => {});
    } catch (e) {}
  }

  // ---------------------------------------------------------------- « ajoute-le à ton écran d'accueil » (écran titre seulement)
  const CLE = "zr.installer";
  let invite = null, bandeau = null;
  let refuse = false;
  try { refuse = Date.now() - +(localStorage.getItem(CLE) || 0) < 7 * 864e5; } catch (e) {}
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); invite = e; });
  window.addEventListener("appinstalled", () => { refuse = true; });
  const PARTAGER = "<svg viewBox='0 0 24 24' width='16' height='16' aria-label='Partager'><path fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' d='M12 15V3M8 6.5L12 3l4 3.500M7 10H5v11h14V10h-2'/></svg>";
  function majBandeau() {
    const voulu = !INSTALLEE && !refuse && ZR.nomScene === "titre" && (IOS || !!invite) && !droit.matches && !saisie(document.activeElement);
    if (voulu && !bandeau) {
      bandeau = document.createElement("div"); bandeau.id = "installer";
      bandeau.innerHTML = "<img src='appli/icone-192.png' alt=''>" + (IOS
        ? "<span>Plein écran : " + PARTAGER + " puis <b>Sur l'écran d'accueil</b></span>"
        : "<span>Joue en plein écran</span><button class='ok' type='button'>Installer</button>") + "<button class='non' type='button' aria-label='Fermer'>×</button>";
      document.body.appendChild(bandeau);
      bandeau.querySelector(".non").addEventListener("click", () => { refuse = true; try { localStorage.setItem(CLE, String(Date.now())); } catch (e) {} majBandeau(); });
      const ok = bandeau.querySelector(".ok");
      if (ok) ok.addEventListener("click", async () => { const i = invite; invite = null; if (i) { try { i.prompt(); await i.userChoice; } catch (e) {} } majBandeau(); });
    } else if (!voulu && bandeau) { bandeau.remove(); bandeau = null; }
  }
  setInterval(majBandeau, 700);

  return { IOS, ANDROID, INSTALLEE, pleinEcran, garderAllume };
})();
