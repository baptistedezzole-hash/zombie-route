// Zombie route — la partie (roguelite) : run, carte, enchaînement des scènes, économie, progression entre les runs.
// Les écrans sont dans partie-ecrans.js, le contenu (atouts, lieux, événements) dans partie-donnees.js.
"use strict";
(function () {
  const { clamp } = ZR;
  const CLE = "zr-meta", TOTAL = 5, DUREE_ETAPE = 2.5;

  // ------------------------------------------------------------ progression gardée entre les runs (sur le téléphone de l'hôte)
  function metaNeuve() { return { souvenirs: 0, record: 0, victoires: 0, runs: 0, achats: {}, exploits: {}, depart: "break", dur: false }; }
  let meta = null;
  function lireMeta() {
    if (meta) return meta;
    meta = metaNeuve();
    try { const s = localStorage.getItem(CLE); if (s) Object.assign(meta, JSON.parse(s)); } catch (e) {}
    return meta;
  }
  function sauver() { try { localStorage.setItem(CLE, JSON.stringify(meta)); } catch (e) {} }
  function acheterDeblocage(id) {
    const m = lireMeta(), d = ZR.DEBLOCAGES.find(x => x.id === id);
    if (!d || m.achats[id] || m.souvenirs < d.cout) return false;
    m.souvenirs -= d.cout; m.achats[id] = true;
    if (d.veh) m.depart = d.veh;
    sauver(); return true;
  }
  function choisirDepart(type) {
    const m = lireMeta();
    if (type === "break" || m.achats[type]) { m.depart = type; sauver(); }
  }

  // « cendre épaisse » : la difficulté qui s'ouvre après une première traversée
  function basculerDur() { const m = lireMeta(); if (m.victoires > 0) { m.dur = !m.dur; sauver(); } }

  // ------------------------------------------------------------ véhicules : ceux de vehicules.js, sinon ce repli
  const REPLI_VEH = {
    break:   { nom: "Break",            icone: "🚗", vitesse: 1,    bruit: 0.6, coffre: 1,   pvMax: 100, essenceMax: 100, conso: 1,   texte: "Le vieux break rouge." },
    van:     { nom: "Van",              icone: "🚐", vitesse: 0.85, bruit: 0.7, coffre: 1.5, pvMax: 150, essenceMax: 130, conso: 1.3, texte: "Solide, grand coffre." },
    moto:    { nom: "Moto",             icone: "🏍️", vitesse: 1.35, bruit: 0.8, coffre: 0.6, pvMax: 60,  essenceMax: 60,  conso: 0.6, texte: "Rapide et fragile." },
    velo:    { nom: "Tandem",           icone: "🚲", vitesse: 0.55, bruit: 0.1, coffre: 0.6, pvMax: 40,  essenceMax: 0,   conso: 0,   texte: "Silencieux." },
    pied:    { nom: "À pied",           icone: "🥾", vitesse: 0.4,  bruit: 0.2, coffre: 0.5, pvMax: 100, essenceMax: 0,   conso: 0,   texte: "Il reste les jambes." },
    barque:  { nom: "Barque",           icone: "🛶", vitesse: 0.65, bruit: 0.3, coffre: 0.8, pvMax: 70,  essenceMax: 60,  conso: 0.6, texte: "L'eau, ça les arrête." },
    glacier: { nom: "Camion de glaces", icone: "🍦", vitesse: 0.8,  bruit: 1,   coffre: 1.6, pvMax: 170, essenceMax: 120, conso: 1.2, texte: "Il chante." },
  };
  const REPLI_AMEL = {
    pare_buffle:       { nom: "Pare-buffle",       icone: "🐂", texte: "On écrase sans abîmer.", cout: 12 },
    blindage:          { nom: "Blindage",          icone: "🛡️", texte: "Encaisse beaucoup plus.", cout: 15 },
    reservoir:         { nom: "Gros réservoir",    icone: "🛢️", texte: "Bien plus d'essence.", cout: 10 },
    coffre:            { nom: "Galerie de toit",   icone: "📦", texte: "Plus de butin.", cout: 12 },
    moteur_silencieux: { nom: "Pot silencieux",    icone: "🤫", texte: "Attire moins de monde.", cout: 14 },
    nitro:             { nom: "Nitro",             icone: "🔥", texte: "Accélération furieuse.", cout: 16 },
    phares:            { nom: "Rampe de phares",   icone: "🔦", texte: "On voit venir la nuit.", cout: 8 },
    tourelle:          { nom: "Tourelle bricolée", icone: "🎯", texte: "Tire toute seule.", cout: 22 },
  };
  const motorise = (t) => ["break", "van", "moto", "glacier", "barque"].includes(t);
  const infoVeh = (t) => Object.assign({}, REPLI_VEH[t] || REPLI_VEH.break, (ZR.VEHICULES && ZR.VEHICULES[t]) || {});
  const ameliorations = () => (ZR.AMELIORATIONS && Object.keys(ZR.AMELIORATIONS).length ? ZR.AMELIORATIONS : REPLI_AMEL);
  const outil = (nom) => ZR.vehicules && typeof ZR.vehicules[nom] === "function" ? ZR.vehicules[nom] : null;

  function changerVehicule(type) {
    const r = ZR.run; if (!r) return;
    const f = outil("changer");
    if (f) { try { f.call(ZR.vehicules, type); if (r.veh.type === type) return; } catch (e) { console.error(e); } }
    const v = infoVeh(type);
    r.veh = { type, pv: v.pvMax, pvMax: v.pvMax, essence: Math.round((v.essenceMax || 0) * 0.75), essenceMax: v.essenceMax || 0, ameliorations: r.veh.ameliorations || [] };
  }
  // peut-on monter cette pièce sur ce qu'on a sous les fesses ? (rien sur des vélos ni à pied)
  const ameliorable = (id) => { const t = ZR.run.veh.type; return t !== "pied" && t !== "velo" && !(t === "barque" && id === "coffre"); };
  function acheterAmelioration(id) {
    const r = ZR.run, a = ameliorations()[id];
    if (!r || !a || r.veh.ameliorations.includes(id) || r.sac.pieces < a.cout || !ameliorable(id)) return false;
    const f = outil("ameliorer");
    if (f) {
      const avant = r.sac.pieces;
      f.call(ZR.vehicules, id);
      if (!r.veh.ameliorations.includes(id)) return false;
      if (r.sac.pieces === avant) r.sac.pieces -= a.cout;    // si vehicules.js ne fait pas payer lui-même
    } else {
      r.sac.pieces -= a.cout; r.veh.ameliorations.push(id);
      if (id === "blindage") { r.veh.pvMax += 50; r.veh.pv += 50; }
      if (id === "reservoir" && r.veh.essenceMax) { r.veh.essenceMax += 50; r.veh.essence += 25; }
    }
    return true;
  }
  const coutReparation = () => {
    const r = ZR.run; if (!r || r.veh.type === "pied") return 0;
    if (ZR.vehicules && typeof ZR.vehicules.coutReparation === "function") return ZR.vehicules.coutReparation();
    const manque = r.veh.pvMax - r.veh.pv;
    return manque < 1 ? 0 : Math.max(1, Math.ceil(manque / 15));
  };
  // répare autant que la bourse le permet (1 pièce = 15 points d'état)
  function reparer() {
    const r = ZR.run; if (!r || r.veh.type === "pied" || r.veh.pv >= r.veh.pvMax || r.sac.pieces < 1) return false;
    const c = Math.min(coutReparation(), r.sac.pieces), points = c * 15, f = outil("reparer");
    if (f) f.call(ZR.vehicules, points); else r.veh.pv = Math.min(r.veh.pvMax, r.veh.pv + points);
    r.sac.pieces -= c; return true;
  }
  // un bidon ne se verse que s'il reste assez de place pour ne pas le gâcher
  const peutFaireLePlein = () => { const r = ZR.run; return !!r && r.veh.essenceMax > 0 && r.sac.essence > 0 && r.veh.essence < r.veh.essenceMax - 15; };
  function faireLePlein() {
    if (!peutFaireLePlein()) return false;
    const r = ZR.run, f = outil("pleinDepuisSac");
    if (f) { f.call(ZR.vehicules); return true; }
    while (r.sac.essence > 0 && r.veh.essence < r.veh.essenceMax - 15) { r.sac.essence--; r.veh.essence = Math.min(r.veh.essenceMax, r.veh.essence + 35); }
    return true;
  }
  function manger(j) {
    const r = ZR.run, p = r && r.joueurs[j];
    if (!p || r.sac.vivres < 1 || p.pv >= p.pvMax) return false;
    r.sac.vivres--; p.pv = Math.min(p.pvMax, p.pv + 35); ZR.fx("son", { n: "ramasse" }); return true;
  }
  const PRIX_EPAVE = { pieces: 10, essence: 1 };
  function retaperEpave() {
    const r = ZR.run;
    if (!r || !["pied", "velo", "barque"].includes(r.veh.type) || r.sac.pieces < PRIX_EPAVE.pieces || r.sac.essence < PRIX_EPAVE.essence) return false;
    r.sac.pieces -= PRIX_EPAVE.pieces; r.sac.essence -= PRIX_EPAVE.essence; changerVehicule("break"); return true;
  }

  // ------------------------------------------------------------ atouts
  function donnerAtout(j, id) {
    const r = ZR.run, p = r.joueurs[j], a = ZR.ATOUTS[id];
    if (!a || p.atouts.includes(id)) return false;
    p.atouts.push(id);
    if (id === "costaud") { p.pvMax += 40; p.pv += 40; }
    if (a.donne) for (const k in a.donne) r.sac[k] = (r.sac[k] || 0) + a.donne[k];
    return true;
  }
  function atoutsLibres(j) {
    const eus = ZR.run.joueurs[j].atouts;
    const feu = eus.includes("pompe") || eus.includes("arbalete");
    return Object.keys(ZR.ATOUTS).filter(id => !eus.includes(id) && !(feu && ZR.ATOUTS[id].genre === "feu"));
  }
  // trois propositions ; la première fois il y a toujours une arme, pour que le jeu change tout de suite
  function offrirAtouts(j) {
    const R = ZR.rng((ZR.run.graine + ZR.run.etape * 7919 + j * 131 + 5) | 0);
    let l = R.melange(atoutsLibres(j));
    if (ZR.run.joueurs[j].atouts.length === 0) {
      const arme = l.find(id => ["arme", "feu"].includes(ZR.ATOUTS[id].genre));
      if (arme) l = [arme].concat(l.filter(id => id !== arme));
    }
    return R.melange(l.slice(0, 3));
  }

  // ------------------------------------------------------------ la carte
  function genererCarte(graine) {
    const R = ZR.rng((graine ^ 0x5a17c3) | 0);
    const POOLS = [["superette", "village", "ferme", "garage"], ["village", "garage", "hopital", "superette", "ferme"], ["hopital", "barrage", "village", "superette", "marina", "ferme"], ["barrage", "marina", "hopital", "garage", "village"]];
    const noms = {};
    const nommer = (type) => { const l = ZR.LIEUX[type].noms.filter(n => !noms[n]); const n = l.length ? R.choix(l) : ZR.LIEUX[type].noms[0]; noms[n] = 1; return n; };
    const cols = [];
    for (let c = 0; c < 4; c++) {
      const n = c === 0 ? 3 : R.chance(0.6) ? 3 : 2;
      // il y a toujours au moins une source d'essence parmi les choix
      const essence = c === 0 ? "station" : R.choix(["station", "garage"]);
      const types = R.melange([essence].concat(R.melange(POOLS[c].filter(t => t !== essence)).slice(0, n - 1)));
      const dangers = R.melange(c === 0 ? [1, 1, 1] : c === 1 ? [1, 2, 2] : c === 2 ? [2, 3, 1] : [3, 2, 2]);
      if (c >= 1 && n === 2 && dangers[0] === dangers[1]) dangers[1] = dangers[0] === 3 ? 2 : dangers[0] + 1;
      cols.push(types.map((type, i) => {
        const danger = dangers[i];
        return { id: c + "-" + i, c, i, type, nom: nommer(type), danger, km: Math.round((105 - danger * 12 + R.entre(-18, 38)) / 5) * 5, vers: [] };
      }));
    }
    cols.push([{ id: "4-0", c: 4, i: 0, type: "bac", nom: "Le Dernier Bac", danger: 3, km: Math.round(R.entre(95, 130) / 5) * 5, vers: [] }]);
    for (let c = 0; c < 4; c++) {
      const a = cols[c], b = cols[c + 1], m = b.length;
      a.forEach((n, i) => {
        if (m === 1) { n.vers = [0]; return; }
        const j = Math.round(i * (m - 1) / Math.max(1, a.length - 1));
        const voisin = j === 0 ? 1 : j === m - 1 ? m - 2 : j + (R.chance(0.5) ? 1 : -1);
        n.vers = [j, voisin].sort();
      });
      b.forEach((n, j) => { if (!a.some(x => x.vers.includes(j))) { const x = a[Math.min(a.length - 1, j)]; x.vers.push(j); x.vers.sort(); } });
    }
    return { cols, pos: null, chemin: [] };
  }
  const noeud = (id) => { const [c, i] = id.split("-").map(Number); return ZR.run.carte.cols[c][i]; };
  // les destinations possibles depuis l'endroit où l'on est
  function choixPossibles() {
    const ca = ZR.run.carte;
    if (!ca.pos) return ca.cols[0];
    if (ca.pos.c >= 4) return [];
    return ca.cols[ca.pos.c][ca.pos.i].vers.map(j => ca.cols[ca.pos.c + 1][j]);
  }
  function kmDepuis(n) {
    if (n.c >= 4) return n.km;
    return n.km + Math.min(...n.vers.map(j => kmDepuis(ZR.run.carte.cols[n.c + 1][j])));
  }
  function kmRestants() { const l = choixPossibles(); return l.length ? Math.min(...l.map(kmDepuis)) : 0; }
  // ce qui manque à l'équipe, le plus urgent d'abord : la carte le montre et désigne les lieux qui l'ont
  function besoins() {
    const r = ZR.run, l = [];
    if (r.joueurs.some(p => p.pv < p.pvMax * 0.45)) l.push("soins");
    if (r.veh.essenceMax > 0 && r.veh.essence / r.veh.essenceMax < 0.45 && r.sac.essence < 1) l.push("essence");
    if (r.sac.vivres < 2) l.push("vivres");
    if (r.sac.munitions < 3 && r.joueurs.some(p => p.atouts.includes("pompe") || p.atouts.includes("arbalete"))) l.push("munitions");
    if (r.sac.planches < 2 && r.heure >= 15) l.push("planches");
    if (r.sac.pieces < 8 && r.veh.type !== "pied" && r.veh.type !== "velo") l.push("pieces");
    return l.slice(0, 2);
  }
  // durée estimée d'un trajet en heures de jeu, selon le moyen de locomotion
  function dureeRoute(km, type) {
    const v = infoVeh(type).vitesse, ref = infoVeh("break").vitesse;
    return km / 100 * 2.1 * clamp(ref / (v || ref), 0.65, 2.2);
  }

  // ------------------------------------------------------------ temps
  const estNuit = (h) => h >= 20 || h < 5;
  const ecoule = (de, a) => { let d = (a - de + 48) % 24; if (d > 20) d -= 24; return d; };   // petits reculs permis
  function mettreHeure(h) {
    const r = ZR.run, n = ((h % 24) + 24) % 24;
    if (ecoule(r.heure, n) > 0 && n < r.heure) r.jour++;
    r.heure = Math.round(n * 100) / 100;
  }
  const texteHeure = (h) => { const m = Math.round((((h % 24) + 24) % 24) * 60 / 5) * 5; return Math.floor(m / 60) % 24 + " h " + String(m % 60).padStart(2, "0"); };

  // ------------------------------------------------------------ événements : outils et photo avant / après
  function choisirEvenement() {
    const r = ZR.run, m = lireMeta(), R = ZR.rng((r.graine + r.etape * 4409 + 77) | 0);
    const ok = ZR.EVENEMENTS.filter(e => !r.vus.includes(e.id) && (!e.si || e.si(r)) && (!e.rare || m.achats.trouvailles));
    const prio = ok.filter(e => e.priorite);
    if (prio.length && R.chance(0.7)) return R.choix(prio);
    const rares = ok.filter(e => e.rare);
    if (rares.length && R.chance(0.35)) return R.choix(rares);
    const normaux = ok.filter(e => !e.priorite);
    return normaux.length ? R.choix(normaux) : ZR.EVENEMENTS[0];
  }
  const photo = () => JSON.parse(JSON.stringify({ sac: ZR.run.sac, veh: ZR.run.veh, joueurs: ZR.run.joueurs, heure: ZR.run.heure, tues: ZR.run.stats.tues }));
  const NOMS_J = ["J1", "J2"];
  // tout ce qui a changé, en pastilles lisibles
  function changements(avant) {
    const r = ZR.run, l = [];
    const ajoute = (t, bon) => l.push({ t, b: bon ? 1 : 0 });
    if (r.veh.type !== avant.veh.type) ajoute(infoVeh(r.veh.type).icone + " " + infoVeh(r.veh.type).nom + " !", motorise(r.veh.type) || r.veh.type === "velo");
    for (const k in r.sac) { const d = (r.sac[k] || 0) - (avant.sac[k] || 0); if (d) ajoute((d > 0 ? "+" : "−") + Math.abs(d) + " " + (ZR.RESSOURCES[k] || {}).icone + " " + (ZR.RESSOURCES[k] || {}).nom, d > 0); }
    if (r.veh.type === avant.veh.type) {
      const pv = Math.round(r.veh.pv - avant.veh.pv), es = Math.round(r.veh.essence - avant.veh.essence);
      if (pv) ajoute((pv > 0 ? "+" : "−") + Math.abs(pv) + " " + infoVeh(r.veh.type).icone + " état", pv > 0);
      if (es) ajoute((es > 0 ? "+" : "−") + Math.abs(es) + " % réservoir", es > 0);
    }
    const dv = r.joueurs.map((p, j) => Math.round(p.pv - avant.joueurs[j].pv));
    if (dv[0] && dv[0] === dv[1]) ajoute((dv[0] > 0 ? "+" : "−") + Math.abs(dv[0]) + " ❤️ chacun", dv[0] > 0);
    else dv.forEach((d, j) => { if (d) ajoute((d > 0 ? "+" : "−") + Math.abs(d) + " ❤️ " + NOMS_J[j], d > 0); });
    r.joueurs.forEach((p, j) => p.atouts.filter(a => !avant.joueurs[j].atouts.includes(a)).forEach(a => ajoute(ZR.ATOUTS[a].icone + " " + ZR.ATOUTS[a].nom + " pour " + NOMS_J[j], true)));
    const t = r.stats.tues - avant.tues; if (t > 0) ajoute("💀 " + t + " abattus", true);
    const dh = ecoule(avant.heure, r.heure);
    if (Math.abs(dh) >= 0.2) ajoute("🕒 " + (dh > 0 ? "+" : "−") + dureeTexte(Math.abs(dh)), dh < 0);
    return l;
  }
  function dureeTexte(h) { const m = Math.round(h * 60 / 5) * 5; return m < 60 ? m + " min" : Math.floor(m / 60) + " h" + (m % 60 ? " " + String(m % 60).padStart(2, "0") : ""); }
  function outilsEvenement(R) {
    const r = ZR.run;
    const h = {
      chance: (p) => R() < p,
      entier: (a, b) => R.entier(a, b),
      qui: () => R.entier(0, 1),
      gain: (k, n) => { r.sac[k] = Math.max(0, (r.sac[k] || 0) + n); },
      // un événement blesse mais ne tue jamais : la mort se joue manette en main
      pv: (j, n) => { const p = r.joueurs[j]; p.pv = n < 0 ? Math.max(Math.min(p.pv, 12), p.pv + n) : Math.min(p.pvMax, p.pv + n); },
      pvTous: (n) => { h.pv(0, n); h.pv(1, n); },
      veh: (n) => { if (r.veh.type !== "pied") r.veh.pv = clamp(r.veh.pv + n, 0, r.veh.pvMax); },
      carburant: (n) => { r.veh.essence = clamp(r.veh.essence + n, 0, r.veh.essenceMax); },
      heure: (n) => mettreHeure(r.heure + n),
      atout: (j) => { let l = atoutsLibres(j); if (l.length) donnerAtout(j, R.choix(l)); },
      vehicule: (t) => changerVehicule(t),
      tues: (n) => { r.stats.tues += n; },
    };
    return h;
  }
  const peutPayer = (choix) => !choix.prix || Object.keys(choix.prix).every(k => (ZR.run.sac[k] || 0) >= choix.prix[k]);
  // un choix peut dépendre de la situation, ou d'un atout que l'un des deux a gagné
  const choixVisible = (c) => (!c.si || c.si(ZR.run)) && (!c.atout || ZR.run.joueurs.some(p => p.atouts.includes(c.atout)));
  function appliquerChoix(ev, i) {
    const r = ZR.run, c = ev.choix[i];
    if (!c || !peutPayer(c) || !choixVisible(c)) return null;
    const avant = photo(), R = ZR.rng((Math.random() * 1e9) | 0);
    if (c.prix) for (const k in c.prix) r.sac[k] -= c.prix[k];
    const texte = c.effet(r, outilsEvenement(R));
    let mort = false;
    if (r.veh.type !== "pied" && r.veh.pv <= 0) { changerVehicule("pied"); mort = true; }
    const l = changements(avant);
    return { texte: texte + (mort ? " Le véhicule rend l'âme : il faudra marcher." : ""), l };
  }

  // ------------------------------------------------------------ la run
  function nouvelle(options) {
    options = options || {};
    const graine = options.graine || ((Math.random() * 1e9) | 0) || 1;
    const type = options.depart || "break", v = infoVeh(type);
    const carte = genererCarte(graine), premier = carte.cols[0][0];
    ZR.run = {
      graine, jour: 1, heure: 9, etape: 0, total: TOTAL,
      noeud: { id: premier.id, type: premier.type, nom: premier.nom, danger: premier.danger },
      carte,
      sac: { essence: 2, pieces: 9, vivres: 5, munitions: 6, planches: 2, leurres: 2 },
      veh: { type: "break", pv: 100, pvMax: 100, essence: 75, essenceMax: 100, ameliorations: [] },
      joueurs: [{ pv: 100, pvMax: 100, atouts: [] }, { pv: 100, pvMax: 100, atouts: [] }],
      stats: { tues: 0, km: 0, fouilles: 0, releves: 0, nuits: 0, temps: 0 },
      vus: [], drapeaux: {}, dur: false, nuitRoute: false, phase: null, t0: Date.now(), leg: null,
    };
    if (type !== "break") changerVehicule(type);
    else { ZR.run.veh.pvMax = ZR.run.veh.pv = v.pvMax; ZR.run.veh.essenceMax = v.essenceMax; ZR.run.veh.essence = Math.round(v.essenceMax * 0.75); }
    return ZR.run;
  }

  function menu() {
    if (!ZR.hote) return;
    ZR.run = null;
    ZR.aller("depart", { meta: lireMeta() });
  }
  // lance une run avec les déblocages du téléphone de l'hôte
  function commencer(options) {
    if (!ZR.hote) return;
    options = options || {};
    const m = lireMeta();
    m.runs++; sauver();
    const depart = m.depart === "break" || m.achats[m.depart] ? m.depart : "break";
    nouvelle({ graine: options.graine || +(ZR.Q.get("graine") || 0), depart });
    const s = ZR.run.sac;
    if (m.achats.vivres) { s.vivres += 4; s.munitions += 6; s.planches += 2; }
    if (m.achats.caisse) s.pieces += 12;
    if (m.achats.reveil) s.leurres += 3;
    ZR.run.dur = !!(m.dur && m.victoires > 0);
    if (options.sansIntro) debuter(); else ZR.aller("intro", { graine: ZR.run.graine });
  }
  // après l'intro : atout de départ si débloqué, puis la carte
  function debuter() {
    if (lireMeta().achats.instinct && !ZR.run.instinctFait) {
      ZR.run.instinctFait = true; ZR.run.phase = "bilan";
      ZR.aller("bilan", { instinct: true, offres: [offrirAtouts(0), offrirAtouts(1)] });
    } else allerCarte({ debut: true });
  }
  function allerCarte(p) {
    ZR.run.phase = "carte";
    ZR.aller("carte", Object.assign({ graine: ZR.run.graine }, p || {}));
  }

  function partirVers(id) {
    const r = ZR.run, n = noeud(id);
    if (!n || !choixPossibles().some(x => x.id === id)) return;
    r.carte.pos = { c: n.c, i: n.i }; r.carte.chemin.push(id);
    r.noeud = { id: n.id, type: n.type, nom: n.nom, danger: n.danger };
    r.leg = { km: n.km, danger: Math.min(3, n.danger + (r.nuitRoute ? 1 : 0) + (r.dur ? 1 : 0)) };
    if (r.etape >= 1) {
      const ev = choisirEvenement(); r.vus.push(ev.id); r.phase = "evenement";
      ZR.aller("evenement", { id: ev.id, graine: (r.graine + r.etape * 31) | 0 });
    } else lancerRoute();
  }
  function lancerRoute() {
    const r = ZR.run;
    if (!r.leg) r.leg = { km: 80, danger: r.noeud.danger };
    r.phase = "route"; r.heureDepart = r.heure; r.kmAvant = r.stats.km;
    ZR.aller("route", { graine: (r.graine + r.etape * 613 + 7) | 0, km: r.leg.km, heure: r.heure, danger: r.leg.danger, versType: r.noeud.type, versNom: r.noeud.nom, nuit: r.nuitRoute });
  }

  function finRoute(res) {
    const r = ZR.run; res = res || {};
    if (!ZR.hote || !r || (r.phase && r.phase !== "route")) return;
    const km = r.leg ? r.leg.km : 80, depart = r.heureDepart === undefined ? r.heure : r.heureDepart;
    let h = typeof res.heure === "number" ? res.heure : r.heure;
    if (Math.abs(ecoule(depart, h)) < 0.25) h = depart + dureeRoute(km, r.veh.type);
    r.heure = depart; mettreHeure(h);
    r.stats.km = Math.round((r.kmAvant || 0) + km);
    if (res.panne && r.veh.type !== "pied" && r.veh.pv <= 0) changerVehicule("pied");
    r.joueurs.forEach(p => { if (p.pv <= 0) p.pv = 25; });
    r.debut = { sac: Object.assign({}, r.sac), tues: r.stats.tues, fouilles: r.stats.fouilles, releves: r.stats.releves, heure: r.heure };
    r.phase = "etape";
    const finale = r.noeud.type === "bac";
    ZR.aller("etape", { graine: (r.graine + r.etape * 977 + 13) | 0, type: r.noeud.type, nom: r.noeud.nom, danger: r.leg ? r.leg.danger : r.noeud.danger, heure: r.heure, finale });
  }

  function finEtape(res) {
    const r = ZR.run; res = res || {};
    if (!ZR.hote || !r || (r.phase && r.phase !== "etape")) return;
    if (r.noeud.type === "bac") return victoire();
    const d = r.debut || { sac: Object.assign({}, r.sac), tues: r.stats.tues, fouilles: r.stats.fouilles, releves: r.stats.releves, heure: r.heure };
    const arrivee = d.heure;
    let h = typeof res.heure === "number" ? res.heure : r.heure;
    if (ecoule(arrivee, h) < DUREE_ETAPE) h = arrivee + DUREE_ETAPE;
    r.heure = arrivee; mettreHeure(h);
    r.etape++;
    const butin = {};
    for (const k in r.sac) { const n = r.sac[k] - (d.sac[k] || 0); if (n > 0) butin[k] = n; }
    // la prime du lieu : plus c'était dangereux, plus ça paie (de quoi s'offrir une amélioration vers le milieu de la run)
    const danger = r.leg ? r.leg.danger : r.noeud.danger;
    const prime = { pieces: 3 + danger * 3 };
    const type = (ZR.LIEUX[r.noeud.type] || ZR.LIEUX.station).trouve;
    if (type.includes("essence")) prime.essence = 1;
    if (type.includes("vivres")) prime.vivres = 2;
    if (type.includes("munitions")) prime.munitions = 4;
    if (type.includes("planches")) prime.planches = 2;
    if (type.includes("leurres")) prime.leurres = 1;
    const nuit = r.nuitRoute;
    if (nuit) { prime.pieces += 8; prime.essence = (prime.essence || 0) + 1; r.nuitRoute = false; }
    for (const k in prime) r.sac[k] = (r.sac[k] || 0) + prime[k];
    const soins = type.includes("soins");
    // on mange en repartant : une conserve chacun ; sinon la faim mord
    const manges = Math.min(2, r.sac.vivres); r.sac.vivres -= manges;
    r.joueurs.forEach((p, j) => {
      if (p.pv <= 0) p.pv = 30;
      if (j < manges) p.pv = Math.min(p.pvMax, p.pv + 20); else p.pv = Math.max(Math.min(p.pv, 15), p.pv - 20);
      if (soins) p.pv = p.pvMax;
    });
    r.phase = "bilan"; r.debut = null;
    // le record tombe en pleine route : on le fête tout de suite
    const m = lireMeta(), record = m.record > 0 && r.stats.km > m.record && !r.recordFete;
    if (record) r.recordFete = true;
    ZR.aller("bilan", {
      nom: r.noeud.nom, butin, prime, manges, soins, nuit, record: record ? m.record : 0,
      tues: r.stats.tues - d.tues, fouilles: r.stats.fouilles - d.fouilles, releves: r.stats.releves - d.releves,
      offres: [offrirAtouts(0), offrirAtouts(1)],
    });
  }
  function apresBilan(instinct) {
    const r = ZR.run;
    if (!instinct && estNuit(r.heure)) { r.phase = "bivouac"; ZR.aller("bivouac", { graine: r.graine, heure: r.heure }); }
    else allerCarte(instinct ? { debut: true } : {});
  }
  function bivouac(choix) {
    const r = ZR.run;
    if (choix === "planque") {
      r.phase = "planque"; r.nuitsAvant = r.stats.nuits; r.jourAvant = r.jour; r.heureNuit = r.heure;
      const suivant = r.carte.pos ? r.carte.pos.c + 1 : 0;
      const p = { graine: (r.graine + r.etape * 389 + 3) | 0, danger: clamp(1 + Math.floor(suivant / 2) + (r.dur ? 1 : 0), 1, 3), heure: r.heure };
      if (ZR.scenes.planque) ZR.aller("planque", p); else finNuit({ heure: 6 });
    } else {
      r.nuitRoute = true; allerCarte({ nuit: true });
    }
  }
  function finNuit(res) {
    const r = ZR.run; res = res || {};
    if (!ZR.hote || !r || (r.phase && r.phase !== "planque")) return;
    r.stats.nuits = (r.nuitsAvant === undefined ? r.stats.nuits : r.nuitsAvant) + 1;
    r.jour = (r.jourAvant === undefined ? r.jour : r.jourAvant) + (r.heureNuit >= 12 ? 1 : 0);
    r.heure = typeof res.heure === "number" ? res.heure % 24 : 6;
    r.joueurs.forEach(p => { p.pv = Math.min(p.pvMax, Math.max(0, p.pv) + 25); });
    allerCarte({ aube: true });
  }

  function terminer(gagne, cause) {
    const r = ZR.run;
    if (!ZR.hote || !r || r.phase === "fin") return;
    r.phase = "fin";
    r.stats.temps = Math.round((Date.now() - r.t0) / 1000);
    if (gagne) { r.etape = TOTAL; if (r.kmAvant !== undefined && r.leg) r.stats.km = Math.max(r.stats.km, r.kmAvant + r.leg.km); }
    const s = r.stats, m = lireMeta();
    const km = Math.round(s.km);
    const detail = [
      ["Distance", Math.floor(km / 25)],
      ["Lieux fouillés", r.etape * 4],
      ["Cendreux abattus", Math.floor(s.tues / 5)],
      ["Nuits", s.nuits * 5],
      ["Ami relevé", s.releves * 2],
    ].filter(x => x[1] > 0);
    if (gagne) detail.push(["Les Salines", 30]);
    const exploits = ZR.EXPLOITS.filter(e => !m.exploits[e.id] && e.si(r, gagne));
    exploits.forEach(e => { m.exploits[e.id] = true; detail.push(["★ " + e.nom, e.gain]); });
    let gain = Math.max(3, detail.reduce((a, x) => a + x[1], 0));
    if (r.dur) { const bonus = Math.ceil(gain / 2); detail.push(["★ Cendre épaisse", bonus]); gain += bonus; }
    const record = km > m.record, ancien = m.record, avant = m.souvenirs;
    if (record) m.record = km;
    if (gagne) m.victoires++;
    m.souvenirs += gain; sauver();
    // ce qui vient de devenir accessible, sinon le prochain objectif
    const reste = ZR.DEBLOCAGES.filter(d => !m.achats[d.id]).sort((a, b) => a.cout - b.cout);
    const neufs = reste.filter(d => d.cout <= m.souvenirs && d.cout > avant);
    const abordable = neufs.length ? neufs[neufs.length - 1] : reste.filter(d => d.cout <= m.souvenirs).pop();
    const prochain = abordable ? null : reste[0];
    ZR.aller("fin", {
      gagne, cause: cause || "", km, record, ancien, gain, detail, total: m.souvenirs,
      stats: Object.assign({}, s), jour: r.jour, etape: r.etape,
      deblocage: abordable ? { id: abordable.id, ok: true } : prochain ? { id: prochain.id, manque: prochain.cout - m.souvenirs } : null,
    });
  }
  const victoire = () => terminer(true);
  const defaite = (cause) => terminer(false, cause);

  ZR.partie = {
    nouvelle, menu, commencer, debuter, finRoute, finEtape, finNuit, victoire, defaite,
    // utilisé par les écrans
    lireMeta, sauver, acheterDeblocage, choisirDepart, basculerDur,
    infoVeh, ameliorations, motorise, changerVehicule, ameliorable, acheterAmelioration, reparer, coutReparation, faireLePlein, peutFaireLePlein, manger, retaperEpave, PRIX_EPAVE,
    donnerAtout, offrirAtouts,
    noeud, choixPossibles, kmRestants, besoins, genererCarte, dureeRoute, estNuit, texteHeure, dureeTexte,
    allerCarte, partirVers, lancerRoute, apresBilan, bivouac,
    peutPayer, choixVisible, appliquerChoix,
    reinitMeta() { meta = null; },
  };
})();
