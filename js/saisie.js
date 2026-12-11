// SAISIE (facon The Last of Us) : un Cendreux nous attrape, on martele le gros bouton pour se degager.
// L'hote decide (qui attrape, la minuterie, la morsure) ; chaque telephone affiche la lutte.
// Le coequipier libere l'autre en frappant (ou en assassinant) le Cendreux qui le tient.
(function () {
'use strict';
const ZR = window.ZR, M = ZR && ZR.M; if (!M || ZR.Q.has('fidele')) return;
const T = M.T, ST = M.ST, clamp = M.clamp, lerp = M.lerp, hyp = Math.hypot;
const son = n => ZR.son && ZR.son.jouer && ZR.son.jouer(n);

// chance qu'une attaque devienne une saisie (au lieu de la morsure directe)
const CHANCE = { errant: 0.35, galopeur: 0.3, bloc: 0.5, souffleur: 0.2, trainard: 0 };
const REGLE = { dur: 2.4, appuis: 9, morsure: 30 };
const REGLE_BLOC = { dur: 2.0, appuis: 13, morsure: 40 };
const RECHARGE = 8;   // s entre deux saisies du meme joueur
const FUITE = 0.25;   // la jauge redescend si on arrete de taper (par s)
const ECART = 0.58;   // distance zombie-joueur pendant la lutte
const regleDe = Z => (Z.type === 'bloc' ? REGLE_BLOC : REGLE);
const zDe = id => M.ZOMBIES.find(q => q.id === id);

// ---------------------------------------------------------------- hote
const prises = {};     // j -> { id, t, dur }
const libreA = [];     // j -> temps avant lequel on ne peut plus etre attrape
let temps = 0;

function tenter(Z, j) {
  if (!ZR.hote) return false;
  const s = M.joueurPar(j);
  if (!s || s.aTerre || s.cache || s.action || prises[j] || ZR.invincible) return false;
  if (temps < (libreA[j] || 0)) return false;
  if (Math.random() >= (CHANCE[Z.type] || 0)) return false;
  const R = regleDe(Z);
  prises[j] = { id: Z.id, t: 0, dur: R.dur };
  Z.state = 'agrippe'; Z.prise = j; Z.atk = 0; Z.kx = Z.kz = 0;
  ZR.effet('saisie', { j, id: Z.id, dur: R.dur, n: R.appuis });
  return true;
}
function finir(j, r) {
  const P = prises[j]; if (!P) return;
  delete prises[j];
  libreA[j] = temps + RECHARGE;
  const Z = zDe(P.id), s = M.joueurPar(j);
  if (Z && !Z.dead && Z.state === 'agrippe') {
    const p = Z.rig.root.position;
    Z.state = 'chasse'; Z.proie = j; Z.perte = 4.5; Z.dernier = { x: s ? s.pos.x : p.x, z: s ? s.pos.z : p.z }; Z.atk = 0;
    if (r === 'force' && s) { // repousse
      const dx = p.x - s.pos.x, dz = p.z - s.pos.z, l = hyp(dx, dz) || 1, k = Z.type === 'bloc' ? 3.2 : 6;
      Z.kx = dx / l * k; Z.kz = dz / l * k; Z.stun = Z.type === 'bloc' ? 1.1 : 1.6;
    } else if (r === 'mord') Z.stun = 1.2;
  }
  if (Z) Z.prise = undefined;
  if (r === 'mord' && s && !s.aTerre) M.blesser(j, regleDe(Z || {}).morsure, 0, 0);
  ZR.effet('saisieFin', { j, id: P.id, r });
}
function liberer(Z, r) { // Z ou numero de joueur
  if (!ZR.hote) return;
  if (typeof Z === 'number') return finir(Z, r || 'force');
  for (const j in prises) if (prises[j].id === Z.id) return finir(+j, r || 'aide');
}
ZR.surDemande('saisieLibre', (d, j) => { if (prises[j]) finir(j, 'force'); });

function majHote(dt) {
  for (const k in prises) {
    const j = +k, P = prises[j], Z = zDe(P.id), s = M.joueurPar(j);
    if (!Z) { finir(j, 'rien'); continue; }
    if (Z.dead || Z.state !== 'agrippe') { finir(j, 'aide'); continue; }
    if (!s || s.aTerre || s.cache) { finir(j, 'rien'); continue; }
    P.t += dt;
    // le Cendreux reste colle face au joueur
    const p = Z.rig.root.position;
    let dx = p.x - s.pos.x, dz = p.z - s.pos.z, l = hyp(dx, dz);
    if (l < 0.05) { dx = Math.sin(s.yaw); dz = Math.cos(s.yaw); l = 1; }
    const kk = 1 - Math.exp(-dt * 12);
    p.x = lerp(p.x, s.pos.x + dx / l * ECART, kk); p.z = lerp(p.z, s.pos.z + dz / l * ECART, kk);
    Z.yaw = Math.atan2(s.pos.x - p.x, s.pos.z - p.z);
    if (P.t >= P.dur) finir(j, 'mord');
  }
  // un Cendreux recu bloque en 'agrippe' (changement d'hote) : il repart
  for (const Z of M.ZOMBIES) if (Z.state === 'agrippe' && !Z.dead && !Object.values(prises).some(P => P.id === Z.id)) { Z.state = 'erre'; Z.prise = undefined; }
}

// ---------------------------------------------------------------- chez chacun : effets
let L = null; // ma lutte en cours : { id, t, dur, n, jauge, envoye }
ZR.surEffet('saisie', d => {
  const Z = zDe(d.id);
  if (Z) { Z.state = 'agrippe'; Z.prise = d.j; Z.priseT = 0; Z.priseDur = d.dur; Z.priseCoup = 0; }
  son('grogne');
  if (d.j !== ZR.moi) return;
  L = { id: d.id, t: 0, dur: d.dur, n: d.n, jauge: 0, envoye: false, coup: 0 };
  ST.action = { type: 'lutte', t: 0, zid: d.id };
  ST.vel && ST.vel.set(0, 0, 0);
  M.CAM.shake = 0.22;
  montrer(true);
});
ZR.surEffet('saisieFin', d => {
  const Z = zDe(d.id);
  if (Z) { Z.prise = undefined; Z.priseT = undefined; }
  const s = M.joueurPar(d.j);
  if (d.r === 'mord') {
    son('degat'); son('grogne');
    if (s) {
      const v = new T.Vector3(s.pos.x, 1.35, s.pos.z), dir = Z ? new T.Vector3(s.pos.x - Z.rig.root.position.x, 0.3, s.pos.z - Z.rig.root.position.z) : new T.Vector3(0, 1, 0);
      M.burst(v, dir, 20);
      const t = M.decal(s.pos.x + (Math.random() - 0.5) * 0.4, s.pos.z + (Math.random() - 0.5) * 0.4, 0.4); if (t && M.lieu) M.lieu.g.add(t);
    }
    if (d.j === ZR.moi) M.CAM.shake = 0.45;
  } else if (d.r === 'force' || d.r === 'aide') { son('coup'); if (d.j === ZR.moi) M.CAM.shake = 0.18; }
  if (d.j === ZR.moi) arreter();
});
ZR.surEffet('aterre', d => { if (d.j === ZR.moi) arreter(); });
function arreter() {
  if (ST.action && ST.action.type === 'lutte') ST.action = null;
  L = null; montrer(false);
}
ZR.on('lieu', () => { for (const k in prises) delete prises[k]; arreter(); });

// ---------------------------------------------------------------- le gros bouton
const css = document.createElement('style');
css.textContent = `
#zr-lutte{position:fixed;inset:0;z-index:40;pointer-events:none;opacity:0;transition:opacity .12s}
#zr-lutte.vu{opacity:1;pointer-events:auto;touch-action:none}
#zr-lutte .voile{position:absolute;inset:0;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 38%,rgba(120,0,0,.55) 100%);animation:zrl-pouls .5s ease-in-out infinite alternate}
#zr-lutte .zone{position:absolute;right:max(26px,7vw);top:50%;width:184px;height:184px;margin-top:-62px}
#zr-lutte .bt{position:absolute;left:26px;top:26px;width:132px;height:132px;border-radius:50%;
 background:radial-gradient(circle at 50% 40%,#e8e2d4 0,#b9b1a0 60%,#8c846f 100%);box-shadow:0 0 0 4px rgba(0,0,0,.45),0 6px 18px rgba(0,0,0,.6);
 display:flex;align-items:center;justify-content:center;transition:transform .06s}
#zr-lutte .bt.tape{transform:scale(.88)}
#zr-lutte .bt b{font:900 22px/1 system-ui,sans-serif;color:#2a2418;letter-spacing:.04em;text-transform:uppercase}
#zr-lutte svg{position:absolute;left:0;top:0;width:184px;height:184px;transform:rotate(-90deg);overflow:visible}
#zr-lutte .fond{fill:none;stroke:rgba(0,0,0,.5);stroke-width:12}
#zr-lutte .jauge{fill:none;stroke:#f2e6c4;stroke-width:12;stroke-linecap:round;transition:stroke-dashoffset .07s}
#zr-lutte .temps{fill:none;stroke:#d0302a;stroke-width:4}
@keyframes zrl-pouls{from{opacity:.75}to{opacity:1}}
@media (max-height:420px){#zr-lutte .zone{transform:scale(.82);transform-origin:100% 50%}}
@media (orientation:portrait){#zr-lutte .zone{right:50%;margin-right:-92px;top:auto;bottom:9%;margin-top:0}}
`;
document.head.appendChild(css);
const box = document.createElement('div');
box.id = 'zr-lutte';
const R1 = 80, R2 = 90, C1 = 2 * Math.PI * R1, C2 = 2 * Math.PI * R2;
box.innerHTML = `<div class="voile"></div><div class="zone"><svg viewBox="-92 -92 184 184"><circle class="fond" r="${R1}"/><circle class="jauge" r="${R1}" stroke-dasharray="${C1}" stroke-dashoffset="${C1}"/><circle class="temps" r="${R2}" stroke-dasharray="${C2}" stroke-dashoffset="0"/></svg><div class="bt"><b>Tape !</b></div></div>`;
document.body.appendChild(box);
const elJ = box.querySelector('.jauge'), elT = box.querySelector('.temps'), elB = box.querySelector('.bt');
function montrer(v) { box.classList.toggle('vu', !!v); if (!v) { elJ.style.strokeDashoffset = C1; elT.style.strokeDashoffset = 0; } }

function taper() {
  if (!L || L.envoye) return;
  L.jauge = Math.min(1, L.jauge + 1 / L.n);
  L.coup = 1; ST.lutteCoup = 1;
  M.CAM.shake = Math.max(M.CAM.shake || 0, 0.07);
  elB.classList.add('tape'); setTimeout(() => elB.classList.remove('tape'), 70);
  if (navigator.vibrate) try { navigator.vibrate(18); } catch (e) { /* rien */ }
  son('clic');
  if (L.jauge >= 1) { L.envoye = true; ZR.demande('saisieLibre', {}); }
}
// pendant la lutte, tout l'ecran est le bouton (le pouce n'a pas a viser)
box.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); taper(); });
window.addEventListener('keydown', e => { if (L && !e.repeat && (e.code === 'Space' || e.code === 'KeyE' || e.code === 'KeyF' || e.code === 'Enter')) { e.preventDefault(); taper(); } }, true);

// ---------------------------------------------------------------- boucle
ZR.on('maj', dt => {
  temps += dt;
  if (ZR.hote) majHote(dt);
  for (const Z of M.ZOMBIES) if (Z.priseT !== undefined && Z.state === 'agrippe') { Z.priseT += dt; Z.priseCoup = Math.max(0, (Z.priseCoup || 0) - dt * 5); }
  if (!L) return;
  if (!ST.action || ST.action.type !== 'lutte' || ST.aTerre) { arreter(); return; }
  L.t += dt; ST.action.t = L.t;
  if (!L.envoye) L.jauge = Math.max(0, L.jauge - FUITE * dt);
  L.coup = Math.max(0, L.coup - dt * 6); ST.lutteCoup = L.coup;
  const Z = zDe(L.id);
  if (Z) { // on fait face a celui qui nous tient
    const p = Z.rig.root.position;
    Z.priseCoup = Math.max(Z.priseCoup || 0, L.coup);
    ST.yaw = M.angLerp(ST.yaw, Math.atan2(p.x - ST.pos.x, p.z - ST.pos.z), 1 - Math.exp(-dt * 14));
  }
  elJ.style.strokeDashoffset = C1 * (1 - L.jauge);
  elT.style.strokeDashoffset = C2 * clamp(L.t / L.dur, 0, 1);
  if (L.t > L.dur + 2.5) arreter(); // filet : l'hote ne repond plus
});

// ---------------------------------------------------------------- l'animation du joueur qui lutte (appelee par makePerso.update)
ZR.lutte = (st, o, dt) => {
  const S = o.S, A = st.action, on = A && A.type === 'lutte';
  S.lut = lerp(S.lut || 0, on ? 1 : 0, 1 - Math.exp(-dt * (on ? 14 : 6)));
  const k = S.lut; if (k < 0.002) return;
  // l'a-coup : le mien vient des appuis, celui du partenaire est simule
  S.lutT = (S.lutT || 0) + dt;
  const coup = st === ST ? (ST.lutteCoup || 0) : Math.max(0, Math.sin(S.lutT * 15)) * 0.8;
  const tremble = Math.sin(S.lutT * 43) * 0.025;
  const { arms, legs, spine, neck, hips } = o;
  // penche en arriere, bras tendus qui repoussent la tete du Cendreux
  spine.rotation.x = lerp(spine.rotation.x, -0.24 - coup * 0.14 + tremble, k);
  spine.rotation.y = lerp(spine.rotation.y, Math.sin(S.lutT * 7) * 0.12, k);
  neck.rotation.x = lerp(neck.rotation.x, 0.18 + coup * 0.1, k);
  neck.rotation.y = lerp(neck.rotation.y, -0.35, k); // detourne la tete des dents
  arms.forEach((Ar, i) => {
    const sd = i ? 1 : -1;
    Ar.sh.rotation.x = lerp(Ar.sh.rotation.x, -1.12 - coup * 0.18 + tremble * 2, k);
    Ar.sh.rotation.z = lerp(Ar.sh.rotation.z, sd * 0.22, k);
    Ar.el.rotation.x = lerp(Ar.el.rotation.x, -0.95 + coup * 0.55, k);
    Ar.wr.rotation.x = lerp(Ar.wr.rotation.x, -0.5, k);
  });
  // jambes : une en arriere pour s'arc-bouter, genoux flechis
  legs[0].hip.rotation.x = lerp(legs[0].hip.rotation.x, -0.22, k); legs[0].knee.rotation.x = lerp(legs[0].knee.rotation.x, 0.32, k);
  legs[1].hip.rotation.x = lerp(legs[1].hip.rotation.x, 0.3, k); legs[1].knee.rotation.x = lerp(legs[1].knee.rotation.x, 0.22, k);
  legs.forEach(Lg => { Lg.ank.rotation.x = lerp(Lg.ank.rotation.x, -(Lg.hip.rotation.x + Lg.knee.rotation.x) * 0.8, k); });
  hips.position.y -= 0.05 * k;
  hips.position.z = (-0.06 - coup * 0.04) * k;
};

ZR.saisie = { tenter, liberer, get prises() { return prises; }, get lutte() { return L; }, taper, CHANCE, REGLE, REGLE_BLOC };
})();
