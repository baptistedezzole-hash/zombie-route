// CONDUITE TACTILE : au volant sur la route, le joystick laisse place a un vrai volant (a gauche) et a deux pedales (a droite).
// Volant : on le tourne au doigt (angle cumule, progressif), il revient seul au centre quand on le lache.
// Pedales : analogiques (plus on appuie haut sur la pedale, plus c'est fort) ; garder le frein a l'arret = marche arriere.
// Expose ZR.conduite = { actif, volant (-1..1), gaz (0..1), frein (0..1) }, lu par js/vehicule.js (commandes()).
// Le clavier garde la main : une touche de direction desactive le tactile jusqu'au prochain toucher.
(function () {
'use strict';
const ZR = window.ZR, M = ZR && ZR.M; if (!M || !ZR.vehicule) return;
const VH = ZR.vehicule, V = VH.V;
const C = ZR.conduite = { actif: false, volant: 0, gaz: 0, frein: 0 };
const BRAQUAGE = 140;   // degres de volant pour braquer a fond
const RETOUR = 7;       // vitesse du retour au centre (par seconde)

const svgVolant = `
<svg viewBox="-100 -100 200 200" aria-hidden="true">
  <defs>
    <radialGradient id="cdJante" cx="50%" cy="38%" r="70%"><stop offset="0" stop-color="#4a4038"/><stop offset=".7" stop-color="#231d19"/><stop offset="1" stop-color="#120f0d"/></radialGradient>
    <radialGradient id="cdMoyeu" cx="45%" cy="35%" r="70%"><stop offset="0" stop-color="#5b5148"/><stop offset="1" stop-color="#1c1814"/></radialGradient>
  </defs>
  <circle r="88" fill="none" stroke="rgba(0,0,0,.45)" stroke-width="22" transform="translate(0 4)"/>
  <circle r="86" fill="none" stroke="url(#cdJante)" stroke-width="20"/>
  <circle r="86" fill="none" stroke="rgba(255,236,200,.16)" stroke-width="2" stroke-dasharray="3 9"/>
  <circle r="95" fill="none" stroke="rgba(240,230,210,.14)" stroke-width="1.5"/>
  <circle r="76" fill="none" stroke="rgba(255,255,255,.07)" stroke-width="1.5"/>
  <path d="M-80 6 L-26 14 L-20 34 L20 34 L26 14 L80 6 L80 -10 L28 -6 L-28 -6 L-80 -10 Z" fill="#2a241f" stroke="#0e0b09" stroke-width="3"/>
  <path d="M-14 32 L-11 78 L11 78 L14 32 Z" fill="#2a241f" stroke="#0e0b09" stroke-width="3"/>
  <circle r="30" fill="url(#cdMoyeu)" stroke="#0e0b09" stroke-width="3"/>
  <circle r="30" fill="none" stroke="rgba(255,236,200,.12)" stroke-width="1.5"/>
  <rect x="-5" y="-97" width="10" height="20" rx="3" fill="#e9b266"/>
</svg>`;
const ui = document.createElement('div'); ui.id = 'conduite'; ui.className = 'ui';
ui.innerHTML = `
  <div id="cdVolant"><div class="cd-roue">${svgVolant}</div></div>
  <div id="cdFrein" class="cd-pedale"><div class="cd-plaque"><i class="cd-jauge"></i><b class="cd-r">R</b></div></div>
  <div id="cdGaz" class="cd-pedale"><div class="cd-plaque"><i class="cd-jauge"></i></div></div>`;
(document.getElementById('hud') || document.body).appendChild(ui);
const zoneV = ui.querySelector('#cdVolant'), roue = ui.querySelector('.cd-roue');
const pGaz = ui.querySelector('#cdGaz'), pFrein = ui.querySelector('#cdFrein');

// centre d'un element dans les coordonnees du jeu (paysage.js tourne la page en portrait : les evenements sont deja convertis, pas les rectangles)
function centreJeu(el) {
  const r = el.getBoundingClientRect(), P = window.__paysage, sx = r.left + r.width / 2, sy = r.top + r.height / 2;
  return P && P.tourne ? { x: sy, y: P.W - sx, w: r.height, h: r.width } : { x: sx, y: sy, w: r.width, h: r.height };
}

// ---------------------------------------------------------------- volant
let vId = null, vA = 0, vPrec = 0, vCentre = null, angle = 0, tactile = false;
zoneV.addEventListener('pointerdown', e => {
  e.preventDefault(); if (vId !== null) return;
  vId = e.pointerId; tactile = true; try { zoneV.setPointerCapture(e.pointerId); } catch (_) { }
  vCentre = centreJeu(roue); vPrec = Math.atan2(e.clientY - vCentre.y, e.clientX - vCentre.x);
  zoneV.classList.add('tenu');
});
zoneV.addEventListener('pointermove', e => {
  if (e.pointerId !== vId) return;
  const dx = e.clientX - vCentre.x, dy = e.clientY - vCentre.y;
  if (Math.hypot(dx, dy) < 12) return; // trop pres du moyeu : l'angle n'a plus de sens
  const a = Math.atan2(dy, dx); let d = a - vPrec; vPrec = a;
  if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI;
  angle = M.clamp(angle + d * 180 / Math.PI, -BRAQUAGE, BRAQUAGE);
});
const lacheV = e => { if (e.pointerId !== vId) return; vId = null; zoneV.classList.remove('tenu'); };
zoneV.addEventListener('pointerup', lacheV); zoneV.addEventListener('pointercancel', lacheV); zoneV.addEventListener('lostpointercapture', lacheV);

// ---------------------------------------------------------------- pedales
function pedale(el) {
  const P = { el, id: null, cible: 0, v: 0 };
  const lire = e => { // haut de la pedale = a fond, bas = effleure
    const c = centreJeu(el), f = M.clamp((e.clientY - (c.y - c.h / 2)) / c.h, 0, 1);
    P.cible = M.clamp(1.12 - f * 0.72, 0.4, 1);
  };
  el.addEventListener('pointerdown', e => { e.preventDefault(); if (P.id !== null) return; P.id = e.pointerId; tactile = true; try { el.setPointerCapture(e.pointerId); } catch (_) { } lire(e); });
  el.addEventListener('pointermove', e => { if (e.pointerId === P.id) lire(e); });
  const lache = e => { if (e.pointerId !== P.id) return; P.id = null; P.cible = 0; };
  el.addEventListener('pointerup', lache); el.addEventListener('pointercancel', lache); el.addEventListener('lostpointercapture', lache);
  return P;
}
const GAZ = pedale(pGaz), FREIN = pedale(pFrein);

// le clavier reprend la main
window.addEventListener('keydown', e => { if (/^(Arrow|Key[WASDZQ])/.test(e.code)) tactile = false; });
// telephone en veille : on lache tout
document.addEventListener('visibilitychange', () => { if (!document.hidden) return; vId = null; GAZ.id = FREIN.id = null; GAZ.cible = FREIN.cible = 0; zoneV.classList.remove('tenu'); });

// ---------------------------------------------------------------- chaque image
let visible = false, rAff = '', gAff = -1, fAff = -1;
ZR.on('maj', dt => {
  const L = M.lieu;
  const voir = !!(L && L.nom === 'route' && V.present && V.places && V.places[0] === ZR.moi && !M.ST.aTerre);
  if (voir !== visible) {
    visible = voir; document.body.classList.toggle('conduite-tactile', voir);
    if (!voir) { vId = null; GAZ.id = FREIN.id = null; GAZ.cible = FREIN.cible = 0; angle = 0; }
  }
  if (!visible) { C.actif = false; C.volant = C.gaz = C.frein = 0; return; }
  if (vId === null) angle *= Math.exp(-RETOUR * dt), Math.abs(angle) < 0.3 && (angle = 0);
  // la pedale s'enfonce vite et remonte un peu moins vite : pas d'a-coups
  for (const P of [GAZ, FREIN]) P.v += (P.cible - P.v) * Math.min(1, dt * (P.cible > P.v ? 14 : 10));
  const a = angle / BRAQUAGE;
  C.volant = Math.sign(a) * Math.pow(Math.abs(a), 1.25); // plus fin au centre
  C.gaz = GAZ.v < 0.02 ? 0 : GAZ.v; C.frein = FREIN.v < 0.02 ? 0 : FREIN.v;
  C.actif = tactile;
  // rendu
  const r = 'rotate(' + angle.toFixed(1) + 'deg)'; if (r !== rAff) { rAff = r; roue.style.transform = r; }
  if (Math.abs(GAZ.v - gAff) > 0.01) { gAff = GAZ.v; pGaz.style.setProperty('--p', GAZ.v.toFixed(3)); pGaz.classList.toggle('appui', GAZ.v > 0.05); }
  if (Math.abs(FREIN.v - fAff) > 0.01) { fAff = FREIN.v; pFrein.style.setProperty('--p', FREIN.v.toFixed(3)); pFrein.classList.toggle('appui', FREIN.v > 0.05); }
  pFrein.classList.toggle('arriere', V.v < -0.15);
});
})();
