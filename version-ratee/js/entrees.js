// Zombie route — contrôles : joystick à gauche, trois boutons à droite (A action, B attaque, C objet). Clavier pour les essais.
"use strict";
ZR.controles = (function () {
  const etat = { x: 0, y: 0, a: false, b: false, c: false, na: 0, nb: 0, nc: 0 };
  const joy = document.getElementById("joy"), bouton = document.getElementById("joyBouton"), zone = document.getElementById("zoneJoy");
  const RAYON = 48;
  let doigt = null, ox = 0, oy = 0, dernierMouvement = 0;
  function bouger(e) {
    let dx = e.clientX - ox, dy = e.clientY - oy; const l = Math.hypot(dx, dy);
    if (l > RAYON) { ox += dx * (1 - RAYON / l); oy += dy * (1 - RAYON / l); dx *= RAYON / l; dy *= RAYON / l; joy.style.left = ox + "px"; joy.style.top = oy + "px"; }
    bouton.style.transform = "translate(" + dx + "px," + dy + "px)";
    const m = Math.min(1, Math.hypot(dx, dy) / RAYON), k = m < 0.1 ? 0 : (m - 0.1) / 0.9 / m;
    etat.x = dx / RAYON * k; etat.y = dy / RAYON * k;
  }
  function lacher() { doigt = null; etat.x = etat.y = 0; joy.classList.remove("actif"); joy.style.left = joy.style.top = ""; bouton.style.transform = ""; }
  zone.addEventListener("pointerdown", (e) => {
    // un doigt resté « fantôme » (geste système, appel…) ne doit pas bloquer le joystick : le nouveau le remplace
    if (doigt !== null && performance.now() - dernierMouvement < 1500) return;
    e.preventDefault(); doigt = e.pointerId; dernierMouvement = performance.now();
    // la base reste entière à l'écran, loin de l'encoche et des bords
    ox = ZR.clamp(e.clientX, 64, window.innerWidth); oy = ZR.clamp(e.clientY, 64, window.innerHeight - 40);
    joy.style.left = ox + "px"; joy.style.top = oy + "px"; joy.classList.add("actif");
    try { zone.setPointerCapture(e.pointerId); } catch (_) {}
  });
  zone.addEventListener("pointermove", (e) => { if (e.pointerId === doigt) { dernierMouvement = performance.now(); bouger(e); } });
  ["pointerup", "pointercancel", "lostpointercapture"].forEach(t => zone.addEventListener(t, (e) => { if (e.pointerId === doigt) lacher(); }));

  function presser(k, oui) { if (oui && !etat[k]) etat["n" + k]++; etat[k] = oui; const el = document.getElementById("bt_" + k); if (el) el.classList.toggle("appui", oui); }
  for (const k of ["a", "b", "c"]) {
    const el = document.getElementById("bt_" + k);
    el.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); try { el.setPointerCapture(e.pointerId); } catch (_) {} presser(k, true); if (e.pointerType === "touch" && ZR.ui) ZR.ui.vibrer(8); });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach(t => el.addEventListener(t, () => presser(k, false)));
  }
  const touches = {};
  const CLAVIER = { KeyE: "a", Space: "b", KeyJ: "b", KeyK: "c", KeyF: "c", Enter: "a" };
  function majClavier() {
    const g = touches.ArrowLeft || touches.KeyA, d = touches.ArrowRight || touches.KeyD, h = touches.ArrowUp || touches.KeyW, b = touches.ArrowDown || touches.KeyS;
    if (doigt === null) { let x = (d ? 1 : 0) - (g ? 1 : 0), y = (b ? 1 : 0) - (h ? 1 : 0); const l = Math.hypot(x, y) || 1; etat.x = x / l; etat.y = y / l; }
  }
  window.addEventListener("keydown", (e) => { if (e.target && e.target.tagName === "INPUT") return; if (CLAVIER[e.code]) { presser(CLAVIER[e.code], true); e.preventDefault(); } touches[e.code] = true; majClavier(); });
  window.addEventListener("keyup", (e) => { if (CLAVIER[e.code]) presser(CLAVIER[e.code], false); touches[e.code] = false; majClavier(); });
  function toutLacher() { for (const k in touches) touches[k] = false; lacher(); presser("a", false); presser("b", false); presser("c", false); }
  window.addEventListener("blur", toutLacher);
  window.addEventListener("pagehide", toutLacher);
  document.addEventListener("visibilitychange", () => { if (document.hidden) toutLacher(); });
  // filet iOS / Samsung : plus aucun doigt sur l'écran = tout est relâché, même si un « pointerup » s'est perdu
  let poses = 0;
  window.addEventListener("pointerdown", () => { poses++; }, true);
  const plusDeDoigt = (e) => { if (!e.touches || e.touches.length) return; const n = poses; setTimeout(() => { if (n !== poses) return; if (doigt !== null) lacher(); for (const k of ["a", "b", "c"]) if (etat[k]) presser(k, false); }, 60); };
  window.addEventListener("touchend", plusDeDoigt, { passive: true });
  window.addEventListener("touchcancel", plusDeDoigt, { passive: true });

  ZR.entreesLocales = function (e) { e.x = etat.x; e.y = etat.y; e.a = etat.a; e.b = etat.b; e.c = etat.c; e.na = etat.na; e.nb = etat.nb; e.nc = etat.nc; };
  return { etat, presser, lacher, toutLacher };
})();
