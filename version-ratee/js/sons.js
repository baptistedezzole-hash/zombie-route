// Zombie route — tous les sons, fabriqués ici (aucun fichier) : bruitages calculés échantillon par échantillon,
// musique jouée par un petit séquenceur, moteur du véhicule en continu.
//   ZR.son.jouer(nom, {x, z, vol, ton})   bruitage ; avec x,z : volume et gauche/droite selon la distance à la caméra
//   ZR.son.musique(ambiance | null)       titre, carte, jour, nuit, horde, route, poursuite, victoire, defaite
//   ZR.son.moteur(regime 0..1)            0 = coupé
//   ZR.son.couper(bool) / .coupe          bouton muet (mémorisé)
// En essai automatique (navigateur piloté, ?manuel, ?muet) rien ne sort des haut-parleurs ; l'analyseur mesure quand même.
"use strict";
ZR.son = (function () {
  const SR = 32000, TAU = Math.PI * 2;
  const MUET_ESSAI = !!navigator.webdriver || ZR.Q.has("muet") || ZR.Q.has("manuel");
  const CLE = "zr.son";

  // ================================================================ petite boîte à outils de synthèse
  let graine = 12345;
  const alea = () => { graine = (Math.imul(graine, 1664525) + 1013904223) >>> 0; return graine / 4294967296; };
  const entre = (a, b) => a + (b - a) * alea();
  const piste = (d) => new Float32Array(Math.ceil(d * SR));
  // filtre biquad appliqué sur place ; f peut être une fonction du temps
  function filtre(x, type, f, q) {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0, b0, b1, b2, a1, a2;
    const regler = (fr) => {
      const w = TAU * Math.min(SR * 0.45, Math.max(10, fr)) / SR, c = Math.cos(w), al = Math.sin(w) / (2 * (q || 0.7)), a0 = 1 + al;
      if (type === "bas") { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; }
      else if (type === "haut") { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; }
      else { b0 = al; b1 = 0; b2 = -al; }
      b0 /= a0; b1 /= a0; b2 /= a0; a1 = -2 * c / a0; a2 = (1 - al) / a0;
    };
    const var_ = typeof f === "function";
    if (!var_) regler(f);
    for (let i = 0; i < x.length; i++) {
      if (var_ && (i & 31) === 0) regler(f(i / SR));
      const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = x[i]; y2 = y1; y1 = v; x[i] = v;
    }
    return x;
  }
  // enveloppe : montée a secondes puis décroissance exponentielle de constante k
  const env = (t, a, k) => t < 0 ? 0 : t < a ? t / a : Math.exp(-(t - a) / k);
  function souffle(d, a, k) { const x = piste(d); for (let i = 0; i < x.length; i++) x[i] = (alea() * 2 - 1) * env(i / SR, a || 0.002, k || d / 3); return x; }
  // oscillateur à fréquence variable ; forme : sin | scie | carre | tri
  function onde(d, freq, forme, a, k) {
    const x = piste(d), fv = typeof freq === "function"; let p = alea();
    for (let i = 0; i < x.length; i++) {
      const t = i / SR; p += (fv ? freq(t) : freq) / SR; const u = p - Math.floor(p);
      const v = forme === "scie" ? 2 * u - 1 : forme === "carre" ? (u < 0.5 ? 0.8 : -0.8) : forme === "tri" ? 4 * Math.abs(u - 0.5) - 1 : Math.sin(TAU * u);
      x[i] = v * env(t, a === undefined ? 0.004 : a, k || d / 3);
    }
    return x;
  }
  const glisse = (f0, f1, d) => (t) => f0 * Math.pow(f1 / f0, Math.min(1, t / d));
  function mettre(out, x, t0, g) { const o = Math.floor((t0 || 0) * SR); for (let i = 0; i < x.length && i + o < out.length; i++) out[i + o] += x[i] * (g === undefined ? 1 : g); return out; }
  function sature(x, k) { const n = Math.tanh(k); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * k) / n; return x; }
  // réverbération légère (peignes + passe-tout) : donne de l'air aux détonations et aux cris
  function echo(x, melange, taille) {
    const sortie = new Float32Array(x.length);
    for (const [ms, fb] of [[29.7, 0.78], [37.1, 0.76], [41.1, 0.74], [43.7, 0.72]]) {
      const n = Math.floor(ms * (taille || 1) / 1000 * SR), l = new Float32Array(n); let p = 0, bas = 0;
      for (let i = 0; i < x.length; i++) { const v = l[p]; bas += (v - bas) * 0.5; l[p] = x[i] + bas * fb; p = (p + 1) % n; sortie[i] += v * 0.25; }
    }
    for (const ms of [5, 1.7]) {
      const n = Math.floor(ms / 1000 * SR), l = new Float32Array(n); let p = 0;
      for (let i = 0; i < x.length; i++) { const v = l[p], e = sortie[i] + v * 0.6; l[p] = e; sortie[i] = v - e * 0.6; p = (p + 1) % n; }
    }
    for (let i = 0; i < x.length; i++) x[i] = x[i] * (1 - melange * 0.4) + sortie[i] * melange;
    return x;
  }
  // corde pincée (Karplus-Strong)
  function corde(f, d, brillance) {
    const x = piste(d), n = Math.max(2, Math.round(SR / f)), l = new Float32Array(n); let p = 0, prec = 0;
    for (let i = 0; i < n; i++) l[i] = alea() * 2 - 1;
    filtre(l, "bas", 1200 + (brillance || 0.5) * 6000, 0.7);
    for (let i = 0; i < x.length; i++) { const v = l[p]; l[p] = (v + prec) * 0.4975; prec = v; x[i] = v * Math.min(1, (x.length - i) / (SR * 0.05)); p = (p + 1) % n; }
    return x;
  }
  // timbre de métal ou de cloche : partiels non harmoniques
  function metal(d, base, rapports, k) {
    const x = piste(d);
    rapports.forEach((r, i) => mettre(x, onde(d, base * r * entre(0.995, 1.005), "sin", 0.001, k / (1 + i * 0.5)), 0, 1 / (1 + i * 0.6)));
    return x;
  }
  // voix de Cendreux : dents de scie rauque passée dans deux formants
  function grogne(d, f0, f1, fa, fb, rauque) {
    const jit = []; for (let i = 0; i < 64; i++) jit.push(entre(-1, 1));
    const src = onde(d, (t) => glisse(f0, f1, d)(t) * (1 + (rauque || 0.12) * jit[Math.floor(t * 38) % 64] + 0.03 * Math.sin(t * 31)), "scie", d * 0.18, d * 0.55);
    mettre(src, souffle(d, d * 0.2, d * 0.5), 0, 0.5);
    const a = filtre(src.slice(), "bande", (t) => fa * (1 + 0.35 * Math.sin(Math.PI * t / d)), 5);
    const b = filtre(src, "bande", (t) => fb * (1 - 0.2 * t / d), 7);
    const x = piste(d); mettre(x, a, 0, 3); mettre(x, b, 0, 2);
    return sature(x, 2);
  }
  const boum = (d, f0, f1, k) => onde(d, glisse(f0, f1, d * 0.6), "sin", 0.002, k);

  // ================================================================ les recettes : nom -> () -> Float32Array
  const R = {
    clic() { const x = piste(0.07); mettre(x, filtre(souffle(0.03, 0.001, 0.006), "bande", 3200, 2), 0, 1.4); mettre(x, onde(0.06, glisse(900, 560, 0.05), "tri", 0.002, 0.016), 0, 0.8); return x; },
    pas() { const x = piste(0.13); mettre(x, filtre(souffle(0.1, 0.004, 0.022), "bas", entre(380, 620)), 0, 1.6); mettre(x, boum(0.08, entre(110, 140), 55, 0.02), 0, 0.5); mettre(x, filtre(souffle(0.06, 0.008, 0.014), "haut", entre(2500, 4000)), 0.025, 0.3); return x; },
    coup() { const x = piste(0.3); mettre(x, filtre(souffle(0.13, 0.07, 0.025), "bande", glisse(500, 2600, 0.11), 2.5), 0, 1.5); mettre(x, boum(0.18, entre(160, 200), 45, 0.045), 0.09, 1); mettre(x, filtre(souffle(0.12, 0.001, 0.022), "bas", entre(900, 1500)), 0.09, 1.3); return sature(x, 1.6); },
    touche() { const x = piste(0.22); mettre(x, boum(0.15, entre(130, 170), 50, 0.035), 0, 0.9); mettre(x, filtre(souffle(0.18, 0.002, 0.04), "bande", glisse(entre(1400, 2000), 380, 0.14), 3), 0.005, 2.2); mettre(x, filtre(souffle(0.05, 0.001, 0.01), "haut", 3000), 0, 0.5); return sature(x, 1.4); },
    mort_z() { const d = entre(0.55, 0.75), x = piste(d + 0.15); mettre(x, grogne(d, entre(135, 175), entre(48, 62), entre(520, 700), entre(1000, 1300), 0.16), 0, 1); mettre(x, filtre(souffle(0.2, 0.002, 0.05), "bas", 700), d * 0.65, 1.2); mettre(x, boum(0.2, 100, 40, 0.05), d * 0.66, 0.7); return echo(x, 0.15); },
    degat() { const x = piste(0.34); mettre(x, boum(0.2, 190, 45, 0.05), 0, 1); mettre(x, filtre(souffle(0.1, 0.001, 0.025), "bas", 1800), 0, 1.1); mettre(x, grogne(0.22, entre(230, 260), 150, 780, 1250, 0.05), 0.04, 0.7); return sature(x, 1.8); },
    aterre() { const x = piste(1.5); mettre(x, boum(0.5, 120, 32, 0.14), 0, 1); mettre(x, filtre(souffle(0.3, 0.003, 0.07), "bas", 600), 0, 1.1); mettre(x, grogne(0.7, 210, 90, 700, 1100, 0.04), 0.1, 0.5); for (const t of [0.75, 0.95, 1.25]) mettre(x, boum(0.2, 75, 40, 0.05), t, 0.75); return echo(x, 0.2); },
    releve() { const x = piste(0.9); [392, 523, 659, 784].forEach((f, i) => { mettre(x, onde(0.5, f, "tri", 0.015, 0.14), i * 0.085, 0.45); mettre(x, onde(0.5, f * 2.005, "sin", 0.02, 0.09), i * 0.085, 0.15); }); mettre(x, filtre(souffle(0.6, 0.3, 0.12), "bande", glisse(400, 2200, 0.5), 2), 0, 0.5); return echo(x, 0.3); },
    ramasse() { const x = piste(0.22); mettre(x, filtre(souffle(0.06, 0.005, 0.015), "bande", 2500, 1.5), 0, 0.9); mettre(x, onde(0.1, entre(620, 660), "tri", 0.003, 0.03), 0.01, 0.7); mettre(x, onde(0.15, entre(930, 990), "tri", 0.003, 0.045), 0.065, 0.8); return x; },
    fouille() { const x = piste(0.55); for (let i = 0; i < 6; i++) mettre(x, filtre(souffle(entre(0.04, 0.1), 0.012, 0.025), "bande", entre(900, 4200), 1.8), i * 0.07 + entre(0, 0.03), entre(0.5, 1.2)); for (let i = 0; i < 2; i++) mettre(x, metal(0.12, entre(1400, 2600), [1, 1.53, 2.31], 0.025), entre(0.05, 0.4), 0.18); mettre(x, boum(0.1, 130, 70, 0.03), entre(0.15, 0.35), 0.4); return x; },
    butin() { const x = piste(0.85); [523, 659, 784, 1047].forEach((f, i) => { mettre(x, corde(f, 0.5, 0.9), i * 0.07, 0.7); mettre(x, onde(0.35, f * 2, "sin", 0.002, 0.08), i * 0.07, 0.22); }); mettre(x, filtre(souffle(0.45, 0.1, 0.12), "haut", 6500), 0.18, 0.18); return echo(x, 0.25); },
    tir() { const x = piste(0.65); mettre(x, souffle(0.05, 0.0005, 0.01), 0, 1.2); mettre(x, filtre(souffle(0.2, 0.001, 0.045), "bas", glisse(5200, 600, 0.15)), 0, 1.4); mettre(x, boum(0.2, entre(230, 280), 48, 0.045), 0, 0.9); return echo(sature(x, 2.8), 0.35, 1.5); },
    pompe_tir() { const x = piste(1.1); mettre(x, souffle(0.07, 0.0005, 0.018), 0, 1.3); mettre(x, filtre(souffle(0.45, 0.002, 0.1), "bas", glisse(3200, 220, 0.35)), 0, 2); mettre(x, boum(0.4, 150, 32, 0.11), 0, 1.3); sature(x, 3.2); echo(x, 0.4, 1.7); for (const [t, f] of [[0.5, 1500], [0.66, 2100]]) { mettre(x, filtre(souffle(0.07, 0.001, 0.016), "bande", f, 3), t, 0.9); mettre(x, metal(0.08, f * 0.6, [1, 1.7, 2.6], 0.015), t, 0.18); } return x; },
    arbalete() { const x = piste(0.5); mettre(x, corde(entre(92, 105), 0.28, 0.9), 0, 1.1); mettre(x, filtre(souffle(0.03, 0.001, 0.008), "haut", 2200), 0, 0.9); mettre(x, filtre(souffle(0.2, 0.05, 0.05), "bande", glisse(3800, 1200, 0.18), 3), 0.03, 0.9); mettre(x, boum(0.1, 190, 80, 0.022), 0.22, 0.8); mettre(x, filtre(souffle(0.06, 0.001, 0.014), "bas", 1200), 0.22, 0.9); return x; },
    explosion() { const x = piste(2.1); mettre(x, souffle(0.09, 0.001, 0.025), 0, 1); mettre(x, filtre(souffle(1.8, 0.004, 0.42), "bas", glisse(2800, 70, 1.3)), 0, 2.4); mettre(x, boum(1.3, 85, 24, 0.36), 0, 1.4); for (let i = 0; i < 26; i++) mettre(x, filtre(souffle(0.04, 0.001, 0.008), "bande", entre(700, 3500), 2), 0.1 + Math.pow(alea(), 1.6) * 1.2, entre(0.3, 0.9)); return echo(sature(x, 2.4), 0.3, 1.9); },
    feu() { const x = piste(1.4); mettre(x, filtre(souffle(1.4, 0.18, 0.5), "bas", glisse(1400, 450, 1.2)), 0, 1.2); mettre(x, filtre(souffle(0.5, 0.12, 0.14), "bande", glisse(300, 1500, 0.35), 1.2), 0, 1.6); for (let i = 0; i < 40; i++) mettre(x, filtre(souffle(0.012, 0.0005, 0.003), "haut", entre(1500, 5000)), entre(0.05, 1.25), entre(0.3, 1.1)); return x; },
    alarme() { const x = piste(1.6); const s = onde(1.6, (t) => ((t * 3.7) % 1) < 0.5 ? 960 : 720, "carre", 0.01, 9); filtre(s, "bande", 1500, 1.1); mettre(x, s, 0, 1); for (let i = 0; i < x.length; i++) x[i] *= Math.min(1, (x.length - i) / (SR * 0.25)); return echo(x, 0.2); },
    klaxon() { const x = piste(0.75); for (const [t0, d] of [[0, 0.17], [0.24, 0.42]]) { const n = piste(d); for (const f of [349, 440, 352]) mettre(n, onde(d, f, "scie", 0.012, 5), 0, 0.4); filtre(n, "bas", 2300, 1.2); for (let i = 0; i < n.length; i++) n[i] *= Math.min(1, (n.length - i) / (SR * 0.03)); mettre(x, sature(n, 1.7), t0, 1); } return x; },
    choc() { const x = piste(0.8); mettre(x, boum(0.35, 130, 34, 0.09), 0, 1.2); mettre(x, filtre(souffle(0.3, 0.001, 0.06), "bas", glisse(4500, 500, 0.2)), 0, 1.3); mettre(x, metal(0.6, entre(190, 260), [1, 2.27, 3.61, 5.13, 7.9], 0.11), 0.005, 0.5); for (let i = 0; i < 7; i++) mettre(x, metal(0.08, entre(1800, 4200), [1, 1.41], 0.012), entre(0.05, 0.4), 0.2); return echo(sature(x, 2), 0.2); },
    ecrase() { const x = piste(0.5); mettre(x, boum(0.25, 110, 35, 0.06), 0, 1.1); const m = filtre(souffle(0.4, 0.004, 0.1), "bande", (t) => 700 + 450 * Math.sin(t * 95) * Math.exp(-t * 5), 4); mettre(x, m, 0.01, 3); for (let i = 0; i < 4; i++) mettre(x, filtre(souffle(0.025, 0.001, 0.006), "bande", entre(1200, 2600), 3), entre(0.02, 0.2), 1.4); return sature(x, 1.7); },
    horde() { const x = piste(2.8); mettre(x, filtre(souffle(2.8, 0.9, 1.1), "bas", 130), 0, 3); for (let i = 0; i < 11; i++) mettre(x, grogne(entre(0.7, 1.4), entre(75, 190), entre(55, 120), entre(420, 850), entre(950, 1500), 0.14), entre(0, 1.5), entre(0.25, 0.65)); mettre(x, grogne(1.1, 260, 190, 900, 1600, 0.2), 0.7, 0.8); return echo(x, 0.4, 1.8); },
    galop() { const x = piste(1.0); for (let i = 0; i < 9; i++) { const t = i * 0.095 + (i % 3 === 2 ? 0.045 : 0), g = 0.35 + i / 12; mettre(x, boum(0.12, entre(100, 135), 45, 0.025), t, g); mettre(x, filtre(souffle(0.05, 0.001, 0.012), "bas", 1100), t, g); } mettre(x, grogne(0.45, 220, 310, 900, 1500, 0.2), 0.4, 0.5); return x; },
    spores() { const x = piste(1.1); mettre(x, filtre(souffle(1.0, 0.09, 0.26), "haut", 2600), 0, 0.8); mettre(x, filtre(souffle(0.6, 0.03, 0.14), "bande", glisse(900, 260, 0.5), 2), 0, 1.6); for (let i = 0; i < 9; i++) { const f = entre(180, 520); mettre(x, onde(0.07, glisse(f, f * 2.2, 0.06), "sin", 0.006, 0.018), entre(0.05, 0.6), 0.35); } return echo(x, 0.2); },
    bloc() { const x = piste(1.7); mettre(x, grogne(1.35, 78, 46, 330, 720, 0.2), 0.05, 1.2); mettre(x, onde(1.3, (t) => 42 + 5 * Math.sin(t * 19), "sin", 0.15, 0.6), 0.05, 0.7); for (const t of [0, 0.9]) { mettre(x, boum(0.45, 80, 26, 0.1), t, 1.1); mettre(x, filtre(souffle(0.2, 0.001, 0.05), "bas", 300), t, 1.5); } return echo(sature(x, 2), 0.3, 1.6); },
    porte() { const x = piste(0.75); let p = 0; const g = piste(0.45); for (let i = 0; i < g.length; i++) { const t = i / SR; p += (45 + 70 * t + 25 * Math.sin(t * 21)) / SR; if (p >= 1) { p -= 1; g[i] = entre(0.6, 1); } } const a = filtre(g.slice(), "bande", 850, 12), b = filtre(g, "bande", 1930, 15); mettre(x, a, 0, 7); mettre(x, b, 0, 5); mettre(x, boum(0.2, 130, 55, 0.045), 0.46, 0.9); mettre(x, filtre(souffle(0.12, 0.001, 0.025), "bas", 800), 0.46, 1); return echo(x, 0.2); },
    clou() { const x = piste(0.62); for (const [t, g] of [[0, 0.8], [0.19, 0.95], [0.38, 1.1]]) { mettre(x, boum(0.1, entre(230, 260), 110, 0.022), t, g); mettre(x, filtre(souffle(0.05, 0.0005, 0.01), "bande", entre(1300, 1700), 2), t, g * 1.6); mettre(x, metal(0.12, entre(2300, 2700), [1, 1.62, 2.4], 0.022), t, 0.22 * g); } return echo(x, 0.15); },
    casse() { const x = piste(0.8); mettre(x, filtre(souffle(0.15, 0.001, 0.035), "bas", 3500), 0, 1.4); mettre(x, boum(0.15, 170, 60, 0.035), 0, 0.8); for (let i = 0; i < 20; i++) { const t = Math.pow(alea(), 2) * 0.45; if (i % 2) mettre(x, metal(0.15, entre(2200, 6000), [1, 1.37, 2.11], entre(0.01, 0.035)), t, entre(0.12, 0.35)); else mettre(x, filtre(souffle(0.04, 0.001, 0.008), "bande", entre(400, 2600), 3), t, entre(0.8, 2)); } return echo(x, 0.2); },
    panne() { const x = piste(1.5); let t = 0, ecart = 0.07; while (t < 0.9) { mettre(x, boum(0.09, entre(90, 120), 45, 0.022), t, 0.9); mettre(x, filtre(souffle(0.06, 0.002, 0.015), "bas", 900), t, 0.8); t += ecart * entre(0.8, 1.4); ecart *= 1.17; } mettre(x, metal(0.4, 160, [1, 2.4, 3.9], 0.07), 0.95, 0.6); mettre(x, boum(0.2, 90, 35, 0.05), 0.95, 1); mettre(x, filtre(souffle(0.55, 0.05, 0.16), "haut", 3500), 0.95, 0.4); return x; },
    bidon() { const x = piste(0.9); for (let i = 0; i < 5; i++) { const t = i * 0.15 + entre(0, 0.02), f = 190 + i * 45; mettre(x, onde(0.13, glisse(f * 0.7, f * 1.6, 0.09), "sin", 0.012, 0.035), t, 0.9); mettre(x, filtre(souffle(0.1, 0.01, 0.03), "bande", f * 3.2, 6), t, 1.4); } mettre(x, metal(0.3, 310, [1, 2.76, 4.1], 0.05), 0, 0.2); return x; },
    victoire() { const x = piste(2.6); [[392, 0], [523, 0.16], [659, 0.32], [784, 0.52]].forEach(([f, t]) => cuivre(x, f, t, 0.35, 0.45)); for (const f of [523, 659, 784, 1047]) cuivre(x, f, 0.82, 1.5, 0.32); mettre(x, boum(0.5, 110, 55, 0.14), 0.82, 0.7); mettre(x, filtre(souffle(1.2, 0.02, 0.35), "haut", 6000), 0.82, 0.15); return echo(x, 0.3, 1.4); },
    defaite() { const x = piste(2.8); [[294, 0], [277, 0.45], [262, 0.9]].forEach(([f, t]) => cuivre(x, f, t, 0.42, 0.45)); cuivre(x, 147, 1.4, 1.3, 0.5); cuivre(x, 175, 1.4, 1.3, 0.35); mettre(x, boum(1.0, 65, 28, 0.35), 1.4, 1); return echo(x, 0.4, 1.8); },
    nuit() { const x = piste(2.8); mettre(x, metal(2.6, 146.8, [1, 2.0, 2.4, 3.0, 4.5, 5.33], 0.9), 0, 0.6); mettre(x, metal(2.0, 103.8, [1, 2.0, 2.4, 3.0], 0.7), 0.75, 0.5); mettre(x, filtre(souffle(2.8, 1.2, 0.9), "bande", (t) => 300 + 220 * Math.sin(t * 1.9), 7), 0, 1.6); return echo(x, 0.45, 2); },
    aube() { const x = piste(2.2); [523, 659, 784, 988, 1175].forEach((f, i) => { mettre(x, onde(1.3, f, "sin", 0.12, 0.45), i * 0.2, 0.28); mettre(x, corde(f, 0.9, 0.7), i * 0.2, 0.25); }); for (const t of [0.7, 0.83, 1.5, 1.61, 1.72]) mettre(x, onde(0.07, glisse(entre(2900, 3500), entre(4200, 5000), 0.05), "sin", 0.008, 0.025), t, 0.12); return echo(x, 0.35, 1.5); },
    achat() { const x = piste(0.6); for (const [t, f] of [[0, 2150], [0.06, 2870], [0.13, 2420]]) mettre(x, metal(0.3, f * entre(0.98, 1.02), [1, 1.48, 2.09], 0.05), t, 0.45); mettre(x, filtre(souffle(0.05, 0.001, 0.012), "bande", 1200, 2), 0, 0.8); mettre(x, onde(0.35, 1319, "tri", 0.004, 0.11), 0.2, 0.4); return x; },
    combo() { const x = piste(0.75); [440, 554, 659, 880, 1109].forEach((f, i) => mettre(x, onde(0.18, f, "carre", 0.003, 0.05), i * 0.055, 0.3)); filtre(x, "bas", 4200); mettre(x, onde(0.45, glisse(880, 1760, 0.1), "tri", 0.004, 0.14), 0.28, 0.4); mettre(x, boum(0.25, 140, 50, 0.06), 0.28, 0.7); mettre(x, filtre(souffle(0.35, 0.005, 0.09), "haut", 7000), 0.28, 0.25); return echo(x, 0.2); },
    corne() { const x = piste(2.5), n = piste(2.2); for (const [f, g] of [[87.3, 0.55], [87.9, 0.45], [130.8, 0.4], [174.9, 0.22]]) mettre(n, onde(2.2, (t) => f * (1 - 0.05 * Math.exp(-t * 9)), "scie", 0.14, 14), 0, g); filtre(n, "bas", (t) => 250 + 750 * Math.min(1, t * 4), 1.4); for (let i = 0; i < n.length; i++) n[i] *= Math.min(1, (n.length - i) / (SR * 0.35)); mettre(x, sature(n, 1.8), 0, 1); return echo(x, 0.35, 2.1); },
    jingle() { const x = piste(1.3); [[587, 0], [698, 0.13], [880, 0.26], [784, 0.45], [1175, 0.6]].forEach(([f, t]) => { mettre(x, corde(f, 0.6, 0.8), t, 0.75); mettre(x, onde(0.4, f / 2, "tri", 0.005, 0.12), t, 0.3); }); return echo(x, 0.3); },
  };
  function cuivre(x, f, t, d, g) {
    const n = piste(d); mettre(n, onde(d, f, "scie", 0.04, d * 1.2), 0, 0.6); mettre(n, onde(d, f * 1.006, "scie", 0.04, d * 1.2), 0, 0.6);
    filtre(n, "bas", (u) => 500 + 2600 * Math.exp(-u * 3.5), 1);
    for (let i = 0; i < n.length; i++) n[i] *= Math.min(1, (n.length - i) / (SR * 0.06));
    mettre(x, n, t, g);
  }
  // nom : [volume, variation de hauteur ±, écart mini entre deux (ms), nombre de variantes, priorité (3 = toujours joué)]
  const DEF = {
    clic: [0.45, 0.04, 40, 1, 3], pas: [0.2, 0.12, 120, 4, 1], coup: [0.75, 0.1, 70, 3, 2], touche: [0.65, 0.12, 60, 4, 1], mort_z: [0.6, 0.12, 90, 4, 2],
    degat: [0.85, 0.07, 140, 3, 3], aterre: [0.95, 0, 500, 1, 3], releve: [0.8, 0, 400, 1, 3], ramasse: [0.55, 0.08, 60, 2, 2], fouille: [0.55, 0.1, 280, 3, 1],
    butin: [0.65, 0.03, 150, 1, 3], tir: [0.75, 0.07, 70, 3, 2], pompe_tir: [0.95, 0.05, 200, 2, 3], arbalete: [0.7, 0.06, 120, 2, 2], explosion: [1, 0.06, 150, 2, 3],
    feu: [0.6, 0.08, 300, 2, 2], alarme: [0.55, 0, 1300, 1, 3], klaxon: [0.65, 0.02, 500, 1, 3], choc: [0.9, 0.1, 120, 3, 2], ecrase: [0.8, 0.12, 80, 3, 2],
    horde: [0.95, 0.04, 1800, 2, 3], galop: [0.6, 0.08, 600, 2, 2], spores: [0.65, 0.1, 300, 2, 2], bloc: [0.95, 0.06, 900, 2, 3], porte: [0.6, 0.08, 250, 3, 2],
    clou: [0.65, 0.08, 250, 3, 2], casse: [0.75, 0.1, 150, 3, 2], panne: [0.8, 0, 900, 1, 3], bidon: [0.65, 0.05, 300, 2, 2], victoire: [0.85, 0, 2000, 1, 3],
    defaite: [0.85, 0, 2000, 1, 3], nuit: [0.7, 0, 2000, 1, 3], aube: [0.7, 0, 2000, 1, 3], achat: [0.6, 0.04, 100, 2, 3], combo: [0.7, 0.03, 200, 1, 3],
    corne: [0.9, 0, 1500, 1, 3], jingle: [0.7, 0, 600, 1, 3],
  };
  function fabriquer(nom, v) {
    graine = 7919 * (v + 1) + nom.length * 104729 + nom.charCodeAt(0) * 31 + nom.charCodeAt(nom.length - 1);
    const x = R[nom]();
    let m = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > m) m = a; }
    const k = m > 0 ? 0.89 / m : 0, f = Math.min(x.length >> 1, Math.floor(SR * 0.012));
    for (let i = 0; i < x.length; i++) x[i] *= k * (i > x.length - f ? (x.length - i) / f : 1);
    return x;
  }

  // ================================================================ moteur audio
  let ctx = null, G = null, deverrouille = false, coupe = false;
  try { coupe = localStorage.getItem(CLE) === "0"; } catch (e) {}
  const tampons = {}, dernier = {}, derniereVar = {};
  let voix = 0;
  const journal = [];
  function tampon(c, nom, v) {
    const k = nom + "#" + v;
    if (!tampons[k]) { const x = fabriquer(nom, v), b = c.createBuffer(1, x.length, SR); b.getChannelData(0).set(x); tampons[k] = b; }
    return tampons[k];
  }
  // la chaîne de sortie (réutilisée telle quelle pour les mesures hors ligne)
  function chaine(c) {
    const lim = c.createDynamicsCompressor();
    lim.threshold.value = -10; lim.knee.value = 6; lim.ratio.value = 14; lim.attack.value = 0.003; lim.release.value = 0.2;
    const bruits = c.createGain(), musique = c.createGain(), moteur = c.createGain(), sortie = c.createGain();
    bruits.gain.value = 0.85; musique.gain.value = 0.42; moteur.gain.value = 0.55;
    bruits.connect(lim); musique.connect(lim); moteur.connect(lim); lim.connect(sortie);
    return { bruits, musique, moteur, sortie };
  }
  function creer() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      // iPhone : catégorie « lecture » = le son passe même avec le bouton silencieux (Safari 17+), à poser AVANT le contexte
      try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) {}
      try { ctx = new AC({ latencyHint: "interactive" }); } catch (e) { ctx = new AC(); }
      ctx.onstatechange = () => { if (ctx.state !== "running") setTimeout(relancer, 300); };
      G = chaine(ctx);
      G.sortie.gain.value = coupe ? 0 : 0.85;
      G.sonde = ctx.createAnalyser(); G.sonde.fftSize = 2048; G.sortie.connect(G.sonde);
      const porte = ctx.createGain(); porte.gain.value = MUET_ESSAI ? 0 : 1;
      G.sortie.connect(porte); porte.connect(ctx.destination);
      return true;
    } catch (e) { ctx = null; return false; }
  }
  // ---- iPhone / Safari : déblocage au premier toucher
  const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  let silence = null;   // <audio> muet en boucle : sur les iOS sans audioSession, il fait ignorer le bouton silencieux
  function wavMuet() {
    const n = 4000, b = new Uint8Array(44 + n), v = new DataView(b.buffer), s = (o, t) => { for (let i = 0; i < t.length; i++) b[o + i] = t.charCodeAt(i); };
    s(0, "RIFF"); v.setUint32(4, 36 + n, true); s(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); s(36, "data"); v.setUint32(40, n, true);
    b.fill(128, 44);
    return URL.createObjectURL(new Blob([b], { type: "audio/wav" }));
  }
  function silenceIOS(jouerLe) {
    if (!IOS || navigator.audioSession || MUET_ESSAI) return;
    try {
      if (jouerLe) {
        if (!silence) { silence = new Audio(); silence.setAttribute("playsinline", ""); silence.setAttribute("x-webkit-airplay", "deny"); silence.loop = true; silence.preload = "auto"; silence.src = wavMuet(); }
        const p = silence.play(); if (p && p.catch) p.catch(() => {});
      } else if (silence) silence.pause();
    } catch (e) {}
  }
  function reprendre() { try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
  function relancer() { if (ctx && deverrouille && !coupe && !document.hidden && ctx.state !== "running" && ctx.state !== "closed") reprendre(); }
  function deverrouiller() {
    if (!creer()) return;
    const premier = !deverrouille; deverrouille = true;
    if (coupe || document.hidden) return;
    if (ctx.state !== "running") reprendre();
    if (premier || ctx.state !== "running") {
      // un tampon vide joué dans le geste : le vieux WebKit ne débloque qu'à cette condition
      try { const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, 22050); s.connect(ctx.destination); s.start(0); } catch (e) {}
      silenceIOS(true);
    }
    if (premier) { appliquerMusique(); preparer(); }
  }
  ["touchend", "pointerup", "click", "keydown"].forEach(t => window.addEventListener(t, deverrouiller, { capture: true, passive: true }));
  document.addEventListener("visibilitychange", () => {
    if (!ctx) return;
    if (document.hidden) { silenceIOS(false); try { const p = ctx.suspend(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
    else { relancer(); if (deverrouille && !coupe) silenceIOS(true); }
  });
  window.addEventListener("pageshow", relancer);
  window.addEventListener("focus", relancer);
  // les bruitages les plus fréquents sont calculés d'avance, un par un, pour éviter un à-coup en plein combat
  function preparer() {
    const file = [];
    for (const n of ["clic", "coup", "touche", "mort_z", "degat", "pas", "ramasse", "fouille", "tir", "butin", "ecrase", "choc", "horde", "explosion", "pompe_tir"]) for (let v = 0; v < DEF[n][3]; v++) file.push([n, v]);
    const un = () => { const e = file.shift(); if (!e || !ctx) return; tampon(ctx, e[0], e[1]); setTimeout(un, 40); };
    setTimeout(un, 200);
  }

  function jouer(nom, o) {
    const d = DEF[nom];
    if (!d) return false;
    const t = performance.now();
    if (t - (dernier[nom] || -1e9) < d[2]) return false;
    dernier[nom] = t;
    journal.push(nom); if (journal.length > 200) journal.shift();
    if (!ctx || !deverrouille || coupe || document.hidden || ctx.state !== "running") return false;
    if ((voix >= 16 && d[4] < 3) || (voix >= 11 && d[4] < 2) || voix >= 24) return false;
    try {
      let vol = d[0] * (o && o.vol !== undefined ? o.vol : 1), pan = 0;
      if (o && typeof o.x === "number" && ZR.moteur) {
        const c = ZR.moteur.cam, dx = o.x - c.x, dist = Math.hypot(dx, (typeof o.z === "number" ? o.z : c.z) - c.z);
        vol *= ZR.clamp(1.2 / (1 + Math.pow(dist / 11, 2)), 0.07, 1);
        pan = ZR.clamp(dx / 9, -0.85, 0.85);
      }
      let v = Math.floor(Math.random() * d[3]);
      if (d[3] > 1 && v === derniereVar[nom]) v = (v + 1) % d[3];
      derniereVar[nom] = v;
      const s = ctx.createBufferSource(), g = ctx.createGain();
      s.buffer = tampon(ctx, nom, v);
      s.playbackRate.value = (o && o.ton || 1) * (1 + (Math.random() * 2 - 1) * d[1]);
      g.gain.value = vol;
      s.connect(g);
      if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(G.bruits); }
      else g.connect(G.bruits);
      voix++; s.onended = () => { voix--; try { g.disconnect(); } catch (e) {} };
      s.start();
      // les grands moments passent devant la musique
      if (d[4] === 3 && ["horde", "explosion", "victoire", "defaite", "corne", "aterre", "bloc"].indexOf(nom) >= 0) baisser(1.4);
      return true;
    } catch (e) { return false; }
  }
  function baisser(d) {
    const p = G.musique.gain, t = ctx.currentTime;
    p.cancelScheduledValues(t); p.setTargetAtTime(0.16, t, 0.05); p.setTargetAtTime(0.42, t + d, 0.5);
  }

  // ================================================================ musique générative
  const note = (m) => 440 * Math.pow(2, (m - 69) / 12);
  // accords en demi-tons au-dessus de la tonique ; motifs de 16 doubles croches ("x" fort, "o" doux)
  const mi = [0, 3, 7], ma = [0, 4, 7], dim = [0, 3, 6];
  const AMBIANCES = {
    titre:     { bpm: 66,  ton: 50, accords: [[0, mi], [-4, ma], [-7, ma], [-5, mi]], nappe: 0.5, vent: 0.35, corde: "x.....o...o.....", melodie: 0.5, gamme: [0, 3, 5, 7, 10], basse: "x...............", cloche: 0.12 },
    carte:     { bpm: 84,  ton: 52, accords: [[0, mi], [3, ma], [-2, ma], [-5, mi]], nappe: 0.35, vent: 0.15, corde: "x..o..o.x..o.o..", melodie: 0.35, gamme: [0, 3, 5, 7, 10], basse: "x.......o.......", tom: "........o.....o." },
    jour:      { bpm: 74,  ton: 55, accords: [[0, mi], [-2, ma], [5, mi], [-4, ma]], nappe: 0.3, vent: 0.3, corde: "o.......o...o...", melodie: 0.28, gamme: [0, 2, 3, 7, 10], basse: "x...............", charley: "....o.......o..." },
    nuit:      { bpm: 60,  ton: 45, accords: [[0, mi], [1, ma], [0, mi], [-1, dim]], nappe: 0.55, vent: 0.45, grosse: "x..o............", melodie: 0, gamme: [0, 1, 6, 7], cloche: 0.3, basse: "x.......o......." },
    horde:     { bpm: 138, ton: 40, accords: [[0, mi], [0, mi], [1, ma], [-2, ma]], nappe: 0.35, vent: 0.1, grosse: "x...x...x...x.x.", claire: "....x.......x...", charley: "o.x.o.x.o.x.o.xx", basse: "x.xx.x.xx.xx.x.x", cuivres: "x.....x.....x...", melodie: 0, gamme: [0, 1, 3, 7] },
    route:     { bpm: 112, ton: 45, accords: [[0, mi], [-4, ma], [3, ma], [-2, ma]], nappe: 0.22, vent: 0.12, grosse: "x.......x.x.....", claire: "....x.......x...", charley: "o.o.o.o.o.o.o.oo", basse: "x.o.x.o.x.o.x.oo", corde: "..x..x....x..x..", melodie: 0.45, gamme: [0, 3, 5, 7, 10] },
    poursuite: { bpm: 156, ton: 43, accords: [[0, mi], [1, ma], [0, mi], [-4, ma]], nappe: 0.22, vent: 0.1, grosse: "x..x..x.x..x..x.", claire: "....x.......x.xx", charley: "xoxoxoxoxoxoxoxo", basse: "xxoxxxoxxxoxxxox", cuivres: "x.........x.....", corde: "x.x...x.x.x...x.", melodie: 0, gamme: [0, 1, 3, 7, 8] },
    victoire:  { bpm: 94,  ton: 50, accords: [[0, ma], [5, ma], [7, ma], [0, ma]], nappe: 0.5, vent: 0.1, grosse: "x.......x.......", charley: "....o.......o...", corde: "x.o.x.o.x.o.x.o.", melodie: 0.6, gamme: [0, 2, 4, 7, 9], basse: "x.......x......." },
    defaite:   { bpm: 52,  ton: 45, accords: [[0, mi], [-4, ma], [-5, mi], [-7, mi]], nappe: 0.6, vent: 0.4, corde: "x...............", melodie: 0.22, gamme: [0, 3, 5, 7, 8], cloche: 0.1 },
  };
  const instruments = new WeakMap();
  function instr(c) {
    let I = instruments.get(c);
    if (I) return I;
    const mk = (x, crete) => { let m = 0; for (const v of x) if (Math.abs(v) > m) m = Math.abs(v); const b = c.createBuffer(1, x.length, SR), d = b.getChannelData(0); for (let i = 0; i < x.length; i++) d[i] = x[i] / (m || 1) * (crete || 0.9); return b; };
    graine = 4242;
    const corde_ = corde(220, 1.6, 0.35);
    const basse = onde(0.5, 55, "scie", 0.006, 0.16); filtre(basse, "bas", glisse(900, 160, 0.2), 2); mettre(basse, onde(0.5, 55, "sin", 0.006, 0.2), 0, 0.7);
    const grosse = boum(0.4, 120, 38, 0.09); mettre(grosse, filtre(souffle(0.03, 0.001, 0.008), "bas", 1500), 0, 0.5);
    const claire = piste(0.3); mettre(claire, filtre(souffle(0.25, 0.001, 0.055), "bande", 1900, 0.9), 0, 1.6); mettre(claire, boum(0.12, 220, 140, 0.03), 0, 0.5);
    const charley = filtre(souffle(0.09, 0.001, 0.018), "haut", 7000);
    const tom = boum(0.5, 150, 70, 0.13); mettre(tom, filtre(souffle(0.2, 0.001, 0.04), "bas", 500), 0, 0.8);
    const cloche = metal(2.6, 440, [1, 2.0, 2.76, 5.4], 0.8);
    const bruit = souffle(3, 0.001, 1e9);
    I = { corde: mk(corde_), basse: mk(basse), grosse: mk(grosse), claire: mk(claire), charley: mk(charley), tom: mk(tom), cloche: mk(cloche), vent: mk(bruit, 0.6) };
    instruments.set(c, I);
    return I;
  }
  // un morceau en cours sur le contexte c, branché sur `vers` ; avancer(jusqua) programme les notes à l'avance
  function morceau(c, vers, nom, depart) {
    const A = AMBIANCES[nom], I = instr(c), pas = 60 / A.bpm / 4;
    const g = c.createGain(); g.connect(vers);
    g.gain.setValueAtTime(0.0001, depart); g.gain.linearRampToValueAtTime(1, depart + 1.2);
    let n = 0, t = depart + 0.05, mel = 2, mort = false;
    const r = ZR.rng(nom.length * 7777 + nom.charCodeAt(0));
    const frapper = (buf, quand, vol, vitesse, dest) => { const s = c.createBufferSource(), v = c.createGain(); s.buffer = buf; s.playbackRate.value = vitesse || 1; v.gain.value = vol; s.connect(v); v.connect(dest || g); s.start(quand); };
    // vent continu
    let vent = null;
    if (A.vent) {
      vent = c.createBufferSource(); vent.buffer = I.vent; vent.loop = true;
      const f = c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 420; f.Q.value = 1.6;
      const lfo = c.createOscillator(), prof = c.createGain(); lfo.frequency.value = 0.09; prof.gain.value = 230; lfo.connect(prof); prof.connect(f.frequency); lfo.start(depart);
      const v = c.createGain(); v.gain.value = A.vent * 0.5;
      vent.connect(f); f.connect(v); v.connect(g); vent.start(depart); vent._lfo = lfo;
    }
    function nappe(quand, duree, midis, vol) {
      const f = c.createBiquadFilter(), v = c.createGain();
      f.type = "lowpass"; f.Q.value = 0.8; f.frequency.setValueAtTime(260, quand); f.frequency.linearRampToValueAtTime(900, quand + duree * 0.5); f.frequency.linearRampToValueAtTime(280, quand + duree + 0.8);
      v.gain.setValueAtTime(0.0001, quand); v.gain.linearRampToValueAtTime(vol, quand + duree * 0.35); v.gain.setValueAtTime(vol, quand + duree * 0.85); v.gain.linearRampToValueAtTime(0.0001, quand + duree + 0.9);
      f.connect(v); v.connect(g);
      for (const m of midis) for (const des of [-6, 7]) { const o = c.createOscillator(); o.type = "sawtooth"; o.frequency.value = note(m); o.detune.value = des; o.connect(f); o.start(quand); o.stop(quand + duree + 1); }
    }
    function cuivres(quand, midis) {
      const f = c.createBiquadFilter(), v = c.createGain();
      f.type = "lowpass"; f.frequency.setValueAtTime(2400, quand); f.frequency.exponentialRampToValueAtTime(400, quand + 0.3);
      v.gain.setValueAtTime(0.0001, quand); v.gain.linearRampToValueAtTime(0.085, quand + 0.02); v.gain.exponentialRampToValueAtTime(0.001, quand + 0.35);
      f.connect(v); v.connect(g);
      for (const m of midis) { const o = c.createOscillator(); o.type = "sawtooth"; o.frequency.value = note(m); o.connect(f); o.start(quand); o.stop(quand + 0.4); }
    }
    const dyn = (motif) => { if (!motif) return 0; const ch = motif[n % 16]; return ch === "x" ? 1 : ch === "o" ? 0.45 : 0; };
    function unPas(quand) {
      const mesure = Math.floor(n / 16), temps = n % 16, [d, forme] = A.accords[mesure % A.accords.length], fond = A.ton + d;
      if (temps === 0 && A.nappe) nappe(quand, pas * 16, [fond, fond + forme[1], fond + forme[2]], A.nappe * 0.075);
      let v;
      if ((v = dyn(A.grosse))) frapper(I.grosse, quand, v * 0.75);
      if ((v = dyn(A.claire))) frapper(I.claire, quand, v * 0.3);
      if ((v = dyn(A.charley))) frapper(I.charley, quand, v * 0.14, 0.95 + r() * 0.1);
      if ((v = dyn(A.tom))) frapper(I.tom, quand, v * 0.3, r.choix([0.8, 1, 1.2]));
      if ((v = dyn(A.basse))) { let m = fond - 12; while (m < 31) m += 12; frapper(I.basse, quand, v * 0.42, note(m) / 55); }
      if (A.cuivres && dyn(A.cuivres) && mesure % 2 === 1) cuivres(quand, [fond + 12, fond + 12 + forme[1], fond + 18]);
      if ((v = dyn(A.corde))) frapper(I.corde, quand, v * 0.3, note(fond + forme[(temps >> 1) % 3] + (r.chance(0.2) ? 12 : 0)) / 220);
      // mélodie : une marche au hasard dans la gamme, par phrases (une mesure sur deux)
      if (A.melodie && mesure % 4 >= 1 && temps % 4 === 2 && r.chance(A.melodie)) {
        mel = ZR.clamp(mel + r.entier(-2, 2), 0, A.gamme.length * 2 - 1);
        const m = A.ton + 12 + A.gamme[mel % A.gamme.length] + 12 * Math.floor(mel / A.gamme.length);
        frapper(I.corde, quand, 0.34, note(m) / 220);
        frapper(I.corde, quand + pas * 3, 0.1, note(m) / 220);
      }
      if (A.cloche && temps === 8 && r.chance(A.cloche)) frapper(I.cloche, quand, 0.09, note(A.ton + 24 + r.choix(A.gamme)) / 440);
    }
    return {
      nom, g,
      avancer(jusqua) { while (!mort && t < jusqua) { unPas(t); t += pas; n++; } },
      rattraper(maintenant) { if (t < maintenant) t = maintenant + 0.05; },
      finir() {
        if (mort) return; mort = true;
        const now = c.currentTime;
        g.gain.cancelScheduledValues(now); g.gain.setTargetAtTime(0.0001, now, 0.35);
        setTimeout(() => { try { if (vent) { vent.stop(); vent._lfo.stop(); } g.disconnect(); } catch (e) {} }, 2200);
      },
    };
  }
  let voulue = null, enCours = null;
  function appliquerMusique() {
    if (!ctx || !deverrouille) return;
    if (enCours && enCours.nom === voulue) return;
    if (enCours) { enCours.finir(); enCours = null; }
    if (voulue && !coupe) { try { enCours = morceau(ctx, G.musique, voulue, ctx.currentTime + 0.05); enCours.avancer(ctx.currentTime + 0.4); } catch (e) { console.warn(e); } }
  }
  function musique(nom) {
    voulue = nom && AMBIANCES[nom] ? nom : null;
    appliquerMusique();
  }
  setInterval(() => {
    if (!enCours || !ctx || ctx.state !== "running" || coupe || document.hidden) return;
    enCours.rattraper(ctx.currentTime);
    enCours.avancer(ctx.currentTime + 0.35);
  }, 90);

  // ================================================================ moteur du véhicule
  let mot = null, regime = 0, regimeMis = -1;
  function creerMoteur(c, vers) {
    const o1 = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), am = c.createGain(), lfo = c.createOscillator(), prof = c.createGain(), vol = c.createGain();
    o1.type = "sawtooth"; o2.type = "square"; f.type = "lowpass"; f.Q.value = 3;
    const bruit = c.createBufferSource(), fb = c.createBiquadFilter(), vb = c.createGain();
    bruit.buffer = instr(c).vent; bruit.loop = true; fb.type = "bandpass"; fb.frequency.value = 140; fb.Q.value = 1; vb.gain.value = 0.5;
    o1.connect(f); o2.connect(f); bruit.connect(fb); fb.connect(vb); vb.connect(f);
    f.connect(am); am.gain.value = 0.72; lfo.connect(prof); prof.gain.value = 0.28; prof.connect(am.gain); am.connect(vol); vol.gain.value = 0; vol.connect(vers);
    o1.start(); o2.start(); lfo.start(); bruit.start();
    return {
      regler(r, t) {
        const base = 36 + 74 * r;
        o1.frequency.setTargetAtTime(base, t, 0.12); o2.frequency.setTargetAtTime(base * 0.505, t, 0.12);
        lfo.frequency.setTargetAtTime(base * 0.26, t, 0.12); f.frequency.setTargetAtTime(190 + 620 * r, t, 0.12);
        vol.gain.setTargetAtTime(r > 0 ? 0.16 + 0.13 * r : 0, t, r > 0 ? 0.1 : 0.18);
      },
      arreter() { try { o1.stop(); o2.stop(); lfo.stop(); bruit.stop(); vol.disconnect(); } catch (e) {} },
    };
  }
  function moteur(r) {
    regime = ZR.clamp(+r || 0, 0, 1);
    if (!ctx || !deverrouille || coupe) return;
    if (regime > 0 && !mot) { try { mot = creerMoteur(ctx, G.moteur); regimeMis = -1; } catch (e) { return; } }
    if (!mot || Math.abs(regime - regimeMis) < 0.015) { if (!(regime === 0 && regimeMis !== 0 && mot)) return; }
    regimeMis = regime; mot.regler(regime, ctx.currentTime);
    if (regime === 0) { const m = mot; mot = null; setTimeout(() => m.arreter(), 900); }
  }

  // ================================================================ muet
  function couper(oui) {
    coupe = !!oui;
    try { localStorage.setItem(CLE, coupe ? "0" : "1"); } catch (e) {}
    if (!coupe) { deverrouiller(); relancer(); }
    if (!ctx) return;
    G.sortie.gain.setTargetAtTime(coupe ? 0 : 0.85, ctx.currentTime, 0.03);
    if (coupe) { silenceIOS(false); if (enCours) { enCours.finir(); enCours = null; } if (mot) { mot.arreter(); mot = null; } }
    else { silenceIOS(true); appliquerMusique(); moteur(regime); }
  }

  // ================================================================ mesures hors ligne (essais) : rien n'est joué
  function mesurer(x) {
    let crete = 0, s = 0;
    for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > crete) crete = a; s += x[i] * x[i]; }
    return { crete: +crete.toFixed(3), rms: +Math.sqrt(s / x.length).toFixed(4), duree: +(x.length / SR).toFixed(2), fini: isFinite(s) };
  }
  async function rendreHorsLigne(quoi, nom, duree) {
    const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const c = new OC(2, Math.ceil(SR * duree), SR), g = chaine(c);
    g.sortie.gain.value = 0.85; g.sortie.connect(c.destination);
    const garde = Object.assign({}, tampons); for (const k in tampons) delete tampons[k];
    try {
      if (quoi === "musique") morceau(c, g.musique, nom, 0).avancer(duree);
      else if (quoi === "melange") {
        morceau(c, g.musique, nom, 0).avancer(duree); creerMoteur(c, g.moteur).regler(1, 0);
        ["explosion", "pompe_tir", "horde", "choc", "alarme", "corne", "degat", "mort_z", "explosion", "tir"].forEach((n, i) => {
          const s = c.createBufferSource(), v = c.createGain(); s.buffer = tampon(c, n, 0); v.gain.value = DEF[n][0]; s.connect(v); v.connect(g.bruits); s.start(i < 6 ? 1 : 1 + (i - 5) * 0.12);
        });
      }
      else if (quoi === "moteur") { const m = creerMoteur(c, g.moteur); m.regler(+nom, 0); }
      else { const s = c.createBufferSource(), v = c.createGain(); s.buffer = tampon(c, nom, 0); v.gain.value = DEF[nom][0]; s.connect(v); v.connect(g.bruits); s.start(0); }
    } finally { for (const k in tampons) delete tampons[k]; Object.assign(tampons, garde); }
    const b = await new Promise((ok, non) => { c.oncomplete = (e) => ok(e.renderedBuffer); const p = c.startRendering(); if (p && p.then) p.then(ok, non); });
    return mesurer(b.getChannelData(0));
  }

  return {
    jouer, musique, moteur, deverrouiller, couper,
    get coupe() { return coupe; },
    noms: Object.keys(DEF), ambiances: Object.keys(AMBIANCES),
    etat: () => ({ contexte: ctx ? ctx.state : "absent", deverrouille, coupe, musique: voulue, joue: enCours ? enCours.nom : null, moteur: regime, voix, essaiMuet: MUET_ESSAI }),
    journal,
    essai: { synthese: (n, v) => mesurer(fabriquer(n, v || 0)), rendre: rendreHorsLigne, interrompre: () => ctx && ctx.suspend() },
    niveau() { if (!ctx || !G.sonde) return 0; const m = new Float32Array(2048); G.sonde.getFloatTimeDomainData(m); let c = 0; for (const v of m) if (Math.abs(v) > c) c = Math.abs(v); return c; },
  };
})();
ZR.surFx("son", (d) => ZR.son.jouer(d.n, d));
ZR.surFx("musique", (d) => ZR.son.musique(d.n));
