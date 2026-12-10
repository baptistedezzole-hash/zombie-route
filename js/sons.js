// SONS : tout est synthetise en WebAudio (aucun fichier). Sombre, sobre, jamais arcade.
// ZR.son.jouer(nom, { x, z, vol }) ; ZR.son.ambiance('titre'|'soir'|'nuit'|'tension'|'route'|null) ; ZR.son.moteur(0..1 | null)
(function () {
'use strict';
const ZR = window.ZR, Q = ZR.Q;
const FIDELE = Q.has('fidele') || Q.has('vitrine');
const AC = window.AudioContext || window.webkitAudioContext;
const MUET_ESSAI = !!navigator.webdriver; // essais automatiques : le graphe tourne, rien ne sort
let actif = true; try { actif = localStorage.getItem('zr_son') !== '0'; } catch (e) { }
let ctx = null, maitre = null, sortie = null, analyse = null, tampon = null;
let amb = null, couches = null, mot = null, motVoulu = null;
const alea = (a, b) => a + Math.random() * (b - a);

// ---------------------------------------------------------------- contexte : cree et debloque au premier toucher (iOS)
function creer() {
  if (ctx || !AC || FIDELE) return;
  try { ctx = new AC(); } catch (e) { return; }
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.25;
  maitre = ctx.createGain(); maitre.gain.value = 0.9;
  sortie = ctx.createGain(); sortie.gain.value = actif && !MUET_ESSAI ? 1 : 0;
  analyse = ctx.createAnalyser(); analyse.fftSize = 2048;
  maitre.connect(comp); comp.connect(analyse); analyse.connect(sortie); sortie.connect(ctx.destination);
  // 2 s de bruit blanc, reutilise partout
  tampon = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = tampon.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  construireAmbiance();
  appliquerAmbiance();
}
function debloquer() {
  if (FIDELE || !actif && !ctx) return;
  creer(); if (!ctx || document.hidden) return;
  if (ctx.state !== 'running') {
    const p = ctx.resume(); if (p && p.catch) p.catch(() => { });
    const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, 22050); s.connect(ctx.destination); s.start(0);
  }
}
['pointerup', 'touchend', 'mousedown', 'keydown', 'click'].forEach(t => window.addEventListener(t, debloquer, { capture: true, passive: true }));
function veille() {
  if (!ctx) return;
  const p = document.hidden ? ctx.suspend() : ctx.resume(); if (p && p.catch) p.catch(() => { });
}
document.addEventListener('visibilitychange', veille);
window.addEventListener('pagehide', () => { if (ctx) ctx.suspend().catch(() => { }); });
window.addEventListener('pageshow', veille);

// ---------------------------------------------------------------- briques
function sortieVers(pan) {
  if (!pan || !ctx.createStereoPanner) return maitre;
  const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(maitre); return p;
}
function enveloppe(t, a, dur, g, dest) {
  const v = ctx.createGain();
  v.gain.setValueAtTime(0.0001, t);
  v.gain.linearRampToValueAtTime(Math.max(0.0002, g), t + a);
  v.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a + 0.01, dur));
  v.connect(dest); return v;
}
function filtre(type, f, q, dest) { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q || 0.7; n.connect(dest); return n; }
// note : { type, f, f2, dur, g, a, d (retard), lp, bp, q }
function note(o, V) {
  const t = ctx.currentTime + (o.d || 0), dur = o.dur || 0.2;
  let dest = enveloppe(t, o.a || 0.005, dur, (o.g || 0.2) * V.vol, V.dest);
  if (o.lp) dest = filtre('lowpass', o.lp, o.q, dest);
  if (o.bp) dest = filtre('bandpass', o.bp, o.q || 2, dest);
  const s = ctx.createOscillator(); s.type = o.type || 'sine';
  s.frequency.setValueAtTime(o.f, t);
  if (o.f2) s.frequency.exponentialRampToValueAtTime(o.f2, t + dur);
  if (o.vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = o.vib; lg.gain.value = o.vibAmp || o.f * 0.08; l.connect(lg); lg.connect(s.frequency); l.start(t); l.stop(t + dur + 0.05); }
  s.connect(dest); s.start(t); s.stop(t + dur + 0.05);
}
// souffle : bruit filtre { f, f2, type, q, dur, g, a, d }
function souffle(o, V) {
  const t = ctx.currentTime + (o.d || 0), dur = o.dur || 0.2;
  const env = enveloppe(t, o.a || 0.004, dur, (o.g || 0.2) * V.vol, V.dest);
  const f = filtre(o.type || 'lowpass', o.f || 1000, o.q, env);
  if (o.f2) { f.frequency.setValueAtTime(o.f, t); f.frequency.exponentialRampToValueAtTime(o.f2, t + dur); }
  const s = ctx.createBufferSource(); s.buffer = tampon; s.loop = true; s.connect(f); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
}
// gorge de Cendreux : dent de scie rugueuse dans deux formants
function gorge(V, d, dur, f0, g) {
  const t = ctx.currentTime + d;
  const env = enveloppe(t, dur * 0.25, dur, g * V.vol, V.dest);
  const rug = ctx.createGain(); rug.gain.value = 0.65;
  const l = ctx.createOscillator(), lg = ctx.createGain(); l.type = 'square'; l.frequency.value = alea(19, 31); lg.gain.value = 0.35; l.connect(lg); lg.connect(rug.gain);
  const s = ctx.createOscillator(); s.type = 'sawtooth';
  s.frequency.setValueAtTime(f0, t); s.frequency.linearRampToValueAtTime(f0 * alea(1.1, 1.35), t + dur * 0.4); s.frequency.linearRampToValueAtTime(f0 * alea(0.65, 0.85), t + dur);
  for (const [bp, q, k] of [[alea(380, 520), 4, 1], [alea(850, 1150), 6, 0.55]]) {
    const gg = ctx.createGain(); gg.gain.value = k * 2.2; gg.connect(env);
    const f = filtre('bandpass', bp, q, gg); rug.connect(f);
  }
  s.connect(rug); s.start(t); l.start(t); s.stop(t + dur + 0.05); l.stop(t + dur + 0.05);
  souffle({ type: 'bandpass', f: 700, q: 1.5, dur: dur, a: dur * 0.3, g: g * 0.25, d }, V);
}
function coupSourd(V, d, f, g, dur) { note({ f: f, f2: f * 0.4, dur: dur || 0.14, g, d }, V); souffle({ f: 500, dur: 0.07, g: g * 0.6, d }, V); }

// ---------------------------------------------------------------- les sons nommes
const SONS = {
  pas: V => { souffle({ f: alea(380, 620), dur: 0.09, g: 0.12 }, V); souffle({ type: 'bandpass', f: alea(1600, 2600), q: 1, dur: 0.04, g: 0.025, d: 0.015 }, V); },
  coup: V => souffle({ type: 'bandpass', f: 1500, f2: 320, q: 1.4, dur: 0.2, a: 0.05, g: 0.3 }, V),
  touche: V => { coupSourd(V, 0, 130, 0.5); souffle({ f: 1200, f2: 300, dur: 0.12, g: 0.25, d: 0.01 }, V); },
  tir: V => { souffle({ f: 7000, f2: 500, dur: 0.16, g: 0.65, a: 0.001 }, V); note({ f: 170, f2: 40, dur: 0.22, g: 0.5, a: 0.001 }, V); souffle({ f: 900, f2: 120, dur: 1.1, g: 0.18, d: 0.07 }, V); },
  mort_z: V => { gorge(V, 0, 0.75, alea(105, 135), 0.28); coupSourd(V, 0.42, 90, 0.35, 0.25); },
  degat: V => { coupSourd(V, 0, 110, 0.55, 0.2); note({ type: 'sawtooth', f: 190, f2: 95, dur: 0.24, g: 0.18, lp: 700 }, V); },
  aterre: V => { coupSourd(V, 0, 80, 0.7, 0.35); note({ f: 70, f2: 32, dur: 1.6, g: 0.35 }, V); coupSourd(V, 0.7, 55, 0.4); coupSourd(V, 0.95, 50, 0.28); },
  releve: V => { souffle({ type: 'bandpass', f: 500, f2: 1500, q: 1, dur: 0.5, a: 0.3, g: 0.15 }, V); note({ type: 'triangle', f: 196, f2: 262, dur: 0.7, a: 0.2, g: 0.12 }, V); },
  butin: V => { souffle({ type: 'bandpass', f: 2200, q: 0.8, dur: 0.12, g: 0.1 }, V); note({ type: 'triangle', f: 330, f2: 300, dur: 0.07, g: 0.1, d: 0.06 }, V); note({ type: 'triangle', f: 440, f2: 410, dur: 0.09, g: 0.08, d: 0.13 }, V); },
  porte: V => { note({ type: 'sawtooth', f: 74, f2: 128, dur: 0.75, a: 0.12, g: 0.5, bp: 950, q: 7, vib: 13, vibAmp: 14 }, V); coupSourd(V, 0.72, 85, 0.35); },
  clou: V => { for (let i = 0; i < 2; i++) { const d = i * 0.2; coupSourd(V, d, 150, 0.35, 0.09); note({ type: 'triangle', f: alea(1750, 1950), dur: 0.11, g: 0.09, d }, V); souffle({ type: 'highpass', f: 3000, dur: 0.03, g: 0.18, d }, V); } },
  casse: V => { for (let i = 0; i < 6; i++) { const d = i ? alea(0.02, 0.34) : 0; souffle({ type: 'bandpass', f: alea(400, 2400), q: 2, dur: alea(0.05, 0.16), g: 0.4, d }, V); } coupSourd(V, 0, 95, 0.55, 0.3); },
  horde: V => { for (let i = 0; i < 7; i++) gorge({ vol: V.vol, dest: sortieVers(alea(-0.8, 0.8)) }, alea(0, 1.5), alea(0.8, 1.6), alea(60, 125), 0.16); souffle({ f: 110, dur: 3, a: 1.4, g: 0.55 }, V); },
  grogne: V => gorge(V, 0, alea(0.6, 1.2), alea(65, 105), 0.2),
  galop: V => { for (let i = 0; i < 6; i++) coupSourd(V, i * 0.15 + (i % 2) * 0.03, alea(85, 120), 0.22, 0.08); gorge(V, 0.15, 0.6, 150, 0.16); },
  spores: V => { souffle({ type: 'highpass', f: 2600, f2: 5200, dur: 1.5, a: 0.25, g: 0.14 }, V); for (let i = 0; i < 8; i++) note({ f: alea(240, 520), f2: alea(90, 160), dur: 0.06, g: 0.07, d: alea(0, 0.8) }, V); },
  moteur_demarre: V => { for (let i = 0; i < 5; i++) { note({ type: 'sawtooth', f: 62, f2: 88, dur: 0.14, g: 0.22, lp: 520, d: i * 0.19 }, V); souffle({ f: 900, dur: 0.1, g: 0.1, d: i * 0.19 }, V); } note({ type: 'sawtooth', f: 45, f2: 78, dur: 0.5, a: 0.05, g: 0.3, lp: 380, d: 1.0 }, V); note({ type: 'sawtooth', f: 78, f2: 34, dur: 0.9, g: 0.22, lp: 320, d: 1.45 }, V); },
  panne: V => { [0, 0.22, 0.5, 0.88].forEach((d, i) => { note({ type: 'sawtooth', f: 70 - i * 10, f2: 30, dur: 0.17, g: 0.34 - i * 0.05, lp: 420, d }, V); souffle({ f: 700, dur: 0.08, g: 0.2, d }, V); }); souffle({ type: 'highpass', f: 3500, dur: 1.8, a: 0.2, g: 0.07, d: 1.1 }, V); },
  klaxon: V => { for (const f of [349, 440]) note({ type: 'square', f, f2: f * 0.985, dur: 0.75, a: 0.02, g: 0.14, lp: 1600 }, V); },
  cloche: V => { for (const d of [0, 1.15]) { [[1, 0.28, 3.4], [2.02, 0.14, 2.4], [2.42, 0.1, 1.9], [3.01, 0.07, 1.5], [4.53, 0.05, 0.8]].forEach(([k, g, dur]) => note({ f: 392 * k, dur, g, d, a: 0.002 }, V)); souffle({ type: 'bandpass', f: 2600, q: 2, dur: 0.05, g: 0.18, d }, V); } },
  corne: V => { for (const [f, g] of [[98, 0.3], [147, 0.18], [98.8, 0.22]]) note({ type: 'sawtooth', f, f2: f * 0.97, dur: 2.2, a: 0.35, g, lp: 520 }, V); },
  victoire: V => { [[146.8, 0], [220, 0.5], [293.7, 1.0], [370, 1.7]].forEach(([f, d]) => { note({ type: 'triangle', f, dur: 4.2 - d, a: 0.5, g: 0.13, d }, V); note({ f: f * 1.004, dur: 4.2 - d, a: 0.7, g: 0.1, d }, V); }); },
  defaite: V => { [[110, 0], [103.8, 0.5], [73.4, 1.2]].forEach(([f, d]) => note({ type: 'sawtooth', f, f2: f * 0.8, dur: 3.2, a: 0.3, g: 0.16, lp: 340, d }, V)); coupSourd(V, 0, 60, 0.6, 0.5); },
  clic: V => { souffle({ type: 'highpass', f: 2600, q: 1, dur: 0.025, g: 0.22 }, V); },
  // la nuit dans la planque : le bois qui force, les pas au-dessus, les coups sous la trappe
  craque: V => { note({ type: 'sawtooth', f: 115, f2: 78, dur: 0.55, a: 0.18, g: 0.34, bp: 1300, q: 8, vib: 31, vibAmp: 22 }, V); for (let i = 0; i < 3; i++) souffle({ type: 'bandpass', f: alea(900, 2600), q: 3, dur: 0.035, g: 0.34, d: 0.2 + i * alea(0.08, 0.16) }, V); },
  pas_toit: V => { [0, 0.34, 0.81].forEach((d, i) => { coupSourd(V, d, 72 - i * 6, 0.5, 0.16); souffle({ type: 'bandpass', f: 1900, q: 2, dur: 0.12, g: 0.08, d: d + 0.07 }, V); }); },
  trappe: V => { for (const d of [0, 0.26]) { coupSourd(V, d, 66, 0.65, 0.22); souffle({ type: 'bandpass', f: 750, q: 2, dur: 0.07, g: 0.22, d }, V); } gorge(V, 0.5, 0.7, 58, 0.14); },
  choix: V => { coupSourd(V, 0, 230, 0.28, 0.08); souffle({ type: 'bandpass', f: 1300, q: 3, dur: 0.05, g: 0.2 }, V); },
};
const ECART = { pas: 0.22, grogne: 0.6, horde: 2.5, degat: 0.2, butin: 0.14, galop: 0.8, cloche: 0.9, spores: 0.6, clou: 0.25, mort_z: 0.1 };
const DERNIER = {};
let compte = 0; const journal = [];

function jouer(nom, o) {
  const f = SONS[nom]; if (!f || FIDELE) return;
  journal.push(nom); if (journal.length > 40) journal.shift();
  if (!ctx || !actif || ctx.state !== 'running' || document.hidden) return;
  const t = ctx.currentTime;
  if (DERNIER[nom] !== undefined && t - DERNIER[nom] < (ECART[nom] || 0.07)) return;
  DERNIER[nom] = t;
  let vol = o && o.vol !== undefined ? o.vol : 1, pan = 0;
  if (o && o.x !== undefined && ZR.M) { // plus c'est loin, plus c'est faible ; gauche / droite selon la camera
    const dx = o.x - ZR.M.ST.pos.x, dz = o.z - ZR.M.ST.pos.z, d = Math.hypot(dx, dz);
    vol *= 1 / (1 + Math.pow(d / 7, 2));
    const yaw = ZR.M.CAM.yaw; pan = d > 0.1 ? 0.7 * (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / d : 0;
    if (vol < 0.03) return;
  }
  compte++;
  try { f({ vol, dest: sortieVers(pan) }); } catch (e) { console.error('[son ' + nom + ']', e); }
}

// ---------------------------------------------------------------- ambiance : vent, drone grave, pouls de tension, grillons rares
const AMB = {
  titre: { vent: 0.10, drone: 0.085, tension: 0, grillons: 0.7, loin: 0.25 },
  soir: { vent: 0.085, drone: 0.03, tension: 0, grillons: 1, loin: 0 },
  nuit: { vent: 0.13, drone: 0.095, tension: 0.012, grillons: 0.35, loin: 1 },
  tension: { vent: 0.09, drone: 0.15, tension: 0.04, grillons: 0, loin: 0.4 },
  route: { vent: 0.12, drone: 0.045, tension: 0, grillons: 0, loin: 0 },
};
function construireAmbiance() {
  const g = () => { const n = ctx.createGain(); n.gain.value = 0; n.connect(maitre); return n; };
  couches = { vent: g(), drone: g(), tension: g() };
  const osc = (type, f, dest, k) => { const s = ctx.createOscillator(); s.type = type; s.frequency.value = f; const v = ctx.createGain(); v.gain.value = k; s.connect(v); v.connect(dest); s.start(); return s; };
  // vent : bruit dont le filtre et le volume respirent lentement
  const fv = filtre('lowpass', 420, 0.9, couches.vent), br = ctx.createBufferSource(); br.buffer = tampon; br.loop = true; br.connect(fv); br.start();
  const l1 = ctx.createOscillator(), l1g = ctx.createGain(); l1.frequency.value = 0.071; l1g.gain.value = 240; l1.connect(l1g); l1g.connect(fv.frequency); l1.start();
  const l2 = ctx.createOscillator(), l2g = ctx.createGain(); l2.frequency.value = 0.113; l2g.gain.value = 130; l2.connect(l2g); l2g.connect(fv.frequency); l2.start();
  // drone : trois voix graves qui battent
  const fd = filtre('lowpass', 210, 0.8, couches.drone);
  osc('sawtooth', 55, fd, 0.42); osc('sawtooth', 55.45, fd, 0.38); osc('sine', 41.2, fd, 0.8); osc('triangle', 82.6, fd, 0.25);
  // tension : seconde mineure aigre, tres basse
  const ft = filtre('lowpass', 900, 0.6, couches.tension);
  osc('sawtooth', 233.1, ft, 0.5); osc('sawtooth', 246.9, ft, 0.45);
}
function appliquerAmbiance() {
  if (!ctx || !couches) return;
  const a = AMB[amb] || { vent: 0, drone: 0, tension: 0 };
  for (const k in couches) couches[k].gain.setTargetAtTime(a[k], ctx.currentTime, 0.9);
}
function ambiance(nom) { if (nom === amb) return; amb = AMB[nom] ? nom : null; appliquerAmbiance(); }

let tGrillon = 3, tPouls = 0, tLoin = 6, tGrogne = 3;
setInterval(() => {
  if (!ctx || ctx.state !== 'running' || !actif || document.hidden || !amb) return;
  const a = AMB[amb], dt = 0.25, V = { vol: 1, dest: maitre };
  tGrillon -= dt;
  if (tGrillon <= 0) {
    tGrillon = alea(3.5, 9) / Math.max(0.25, a.grillons || 0.25);
    if (a.grillons) { const D = { vol: 1, dest: sortieVers(alea(-0.9, 0.9)) }, f = alea(4100, 4700), n = 3 + Math.floor(alea(0, 4)); for (let i = 0; i < n; i++) note({ f, dur: 0.035, g: 0.018, d: i * 0.07, a: 0.008 }, D); }
  }
  if (amb === 'tension') { tPouls -= dt; if (tPouls <= 0) { tPouls = 1; coupSourd(V, 0, 52, 0.32, 0.16); coupSourd(V, 0.24, 47, 0.22, 0.16); } }
  tLoin -= dt;
  if (tLoin <= 0) { tLoin = alea(7, 16); if (a.loin) gorge({ vol: 0.28 * a.loin, dest: sortieVers(alea(-0.9, 0.9)) }, 0, alea(1.2, 2.2), alea(55, 90), 0.2); }
  // les Cendreux proches grognent, du bon cote
  tGrogne -= dt;
  if (tGrogne <= 0 && ZR.M) {
    const p = ZR.M.ST.pos;
    const l = ZR.M.ZOMBIES.filter(Z => !Z.dead && Math.hypot(Z.rig.root.position.x - p.x, Z.rig.root.position.z - p.z) < 13);
    const chasse = l.filter(Z => Z.state === 'chasse');
    const Z = (chasse.length ? chasse : l)[Math.floor(Math.random() * (chasse.length || l.length))];
    tGrogne = chasse.length ? alea(1.1, 2.6) : alea(4, 9);
    if (Z) jouer('grogne', { x: Z.rig.root.position.x, z: Z.rig.root.position.z, vol: Z.state === 'chasse' ? 1 : 0.6 });
  }
}, 250);

// ---------------------------------------------------------------- moteur fatigue, suit le regime
function moteur(regime) {
  motVoulu = regime === null || regime === undefined ? null : Math.max(0, Math.min(1, regime));
  if (!ctx || FIDELE) return;
  const t = ctx.currentTime;
  if (motVoulu === null) {
    if (!mot) return;
    const m = mot; mot = null;
    m.gain.gain.setTargetAtTime(0, t, 0.15);
    setTimeout(() => { m.sources.forEach(s => { try { s.stop(); } catch (e) { } }); m.gain.disconnect(); }, 900);
    return;
  }
  if (ctx.state !== 'running' || !actif) return;
  if (!mot) {
    const gain = ctx.createGain(); gain.gain.value = 0; gain.connect(maitre);
    const f = filtre('lowpass', 260, 1.2, gain);
    const hoquet = ctx.createGain(); hoquet.gain.value = 0.7; hoquet.connect(f);
    const s1 = ctx.createOscillator(); s1.type = 'sawtooth';
    const s2 = ctx.createOscillator(); s2.type = 'square';
    const s2g = ctx.createGain(); s2g.gain.value = 0.5;
    s1.connect(hoquet); s2.connect(s2g); s2g.connect(hoquet);
    const l = ctx.createOscillator(), lg = ctx.createGain(); l.type = 'square'; lg.gain.value = 0.28; l.connect(lg); lg.connect(hoquet.gain);
    const n = ctx.createBufferSource(); n.buffer = tampon; n.loop = true; const ng = ctx.createGain(); ng.gain.value = 0.35; n.connect(ng); ng.connect(f);
    [s1, s2, l, n].forEach(s => s.start());
    mot = { gain, f, s1, s2, l, sources: [s1, s2, l, n] };
  }
  const k = motVoulu, rate = Math.random() < 0.015 ? 0.8 : 1; // rate : le vieux moteur a des trous
  mot.s1.frequency.setTargetAtTime((34 + k * 52) * rate, t, 0.12);
  mot.s2.frequency.setTargetAtTime((17 + k * 26) * rate, t, 0.12);
  mot.l.frequency.setTargetAtTime(8 + k * 17, t, 0.2);
  mot.f.frequency.setTargetAtTime(210 + k * 520, t, 0.15);
  mot.gain.gain.setTargetAtTime((0.13 + k * 0.09) * rate, t, 0.1);
}

// ---------------------------------------------------------------- ce que le socle declenche tout seul
if (!FIDELE) {
  ZR.on('attaque', d => jouer(d && d.arme === 'pistolet' ? 'tir' : 'coup'));
  ZR.on('zombieMort', Z => { const p = Z.rig.root.position; jouer('mort_z', { x: p.x, z: p.z }); });
  ZR.on('butin', () => jouer('butin'));
  ZR.surEffet('degat', d => { if (d.j === ZR.moi) jouer('degat'); });
  ZR.surEffet('aterre', () => jouer('aterre'));
  ZR.surEffet('releve', () => jouer('releve'));
  // pas : cales sur la distance parcourue par le joueur local
  let dist = 0, avant = performance.now();
  const marche = now => {
    requestAnimationFrame(marche);
    const dt = Math.min(0.1, (now - avant) / 1000); avant = now;
    const s = ZR.M && ZR.M.ST; if (!s || s.cache || s.aTerre || ZR.gele || !(s.realSp > 0.3)) return;
    dist += s.realSp * dt;
    if (dist > 0.8) { dist = 0; jouer('pas', { vol: s.crouch ? 0.28 : Math.min(1, 0.45 + s.realSp / 5) }); }
  };
  requestAnimationFrame(marche);
}

Object.assign(ZR.son, {
  jouer, ambiance, moteur,
  activer(v) {
    actif = !!v; try { localStorage.setItem('zr_son', actif ? '1' : '0'); } catch (e) { }
    if (actif) debloquer(); else moteur(null);
    if (sortie) sortie.gain.setTargetAtTime(actif && !MUET_ESSAI ? 1 : 0, ctx.currentTime, 0.05);
  },
  noms: Object.keys(SONS),
  _essai: () => ({ etat: ctx ? ctx.state : 'aucun', amb, joues: compte, journal: journal.slice() }),
  _niveau: () => { if (!analyse) return 0; const d = new Float32Array(analyse.fftSize); analyse.getFloatTimeDomainData(d); let m = 0; for (const v of d) m = Math.max(m, Math.abs(v)); return m; },
});
Object.defineProperty(ZR.son, 'actif', { configurable: true, get: () => actif });
})();
