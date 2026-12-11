// ARMES DU JOUEUR : on part avec le couteau ; la batte et le pistolet se trouvent en fouillant un meuble.
// ZR.armes = { objets, possede(j, nom), donner(j, nom) }. La verite est dans ZR.run.armes (synchro « run ») :
//   ZR.run.armes.j[j] = { batte, pistolet } par joueur ; ZR.run.armes.batte = quelqu'un a la batte (lu par js/zombies.js).
// L'hote cache au plus une arme par halte dans un meuble (ZR.run.armeIci) ; la fouille de ce meuble la donne a celui qui fouille.
// Les objets sont decrits dans ZR.armes.objets (forme de grille, nom, image) pour un inventaire qui voudrait les montrer.
(function () {
'use strict';
const ZR = window.ZR, K = ZR.M;
if (!K) return;

const objets = {
  couteau: { nom: 'Couteau', i: 0, c: [[0, 0], [1, 0]], depart: true },
  batte: { nom: 'Batte', i: 1, c: [[0, 0], [1, 0], [2, 0]] },
  pistolet: { nom: 'Pistolet', i: 2, c: [[0, 0], [1, 0], [0, 1]] },
};

function etat() {
  const r = ZR.run; if (!r) return null;
  if (!r.armes || typeof r.armes !== 'object') r.armes = {};
  if (!Array.isArray(r.armes.j)) r.armes.j = [{}, {}];
  return r.armes;
}
function possede(j, nom) {
  if (!nom || nom === 'couteau') return true;
  const r = ZR.run; if (!r || !r.actif) return true; // hors partie (essais, vitrine) : tout est en main
  const a = r.armes; if (!a || !Array.isArray(a.j)) return !!(a && a[nom]); // vieille sauvegarde
  return !!(a.j[j] && a.j[j][nom]);
}
function donner(j, nom) { // hote
  const a = etat(); if (!a || !objets[nom] || nom === 'couteau') return false;
  if (!a.j[j]) a.j[j] = {};
  if (a.j[j][nom]) return false;
  a.j[j][nom] = true; if (nom === 'batte') a.batte = true;
  ZR.effet('zrArme', { j, a: nom });
  ZR.effet('zrLigne', { t: nom === 'batte' ? 'Une batte.' : 'Un pistolet.', d: 2400 });
  return true;
}
ZR.armes = { objets, possede, donner };

// ---------------------------------------------------------------- l'hote cache une arme dans la halte
const joueurs = () => (ZR.solo || !K.joueurPar(1) ? [0] : [0, 1]);
const manque = nom => joueurs().some(j => !possede(j, nom));
const tirage = (v, k) => { const x = Math.sin(v * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
ZR.on('lieu', L => {
  const r = ZR.run; if (!ZR.hote || !r || !r.actif || !L) return;
  r.armeIci = null;
  if (L.nom === 'route' || L.nom === 'planque') return;
  const libres = K.SHELVES.map((S, i) => (!S.done && S.zr ? i : -1)).filter(i => i >= 0);
  if (!libres.length) return;
  const e = r.etape || 0, v = L.version || 0, prog = (() => { try { return JSON.parse(localStorage.getItem('zr2_progres')) || {}; } catch (_) { return {}; } })();
  const batteTot = (prog.debloques || []).includes('batte');
  let a = null;
  if (manque('batte') && (e >= 1 || (batteTot && L.nom === 'station') || tirage(v, 1) < 0.3)) a = 'batte'; // la batte arrive vite
  if (manque('pistolet') && e >= 2 && (!a || !manque('batte') || tirage(v, 2) < 0.4) && (e >= 4 || tirage(v, 3) < 0.55)) a = a && tirage(v, 4) < 0.5 ? a : 'pistolet';
  if (!a) return;
  // le meuble le plus au fond : il faut aller le chercher
  libres.sort((p, q) => K.SHELVES[q].pos.distanceTo(ST0()) - K.SHELVES[p].pos.distanceTo(ST0()));
  r.armeIci = { v, i: libres[Math.floor(tirage(v, 5) * Math.min(2, libres.length))], a };
});
const ST0 = () => K.ST.pos;

ZR.on('fouilleFaite', d => {
  const r = ZR.run; if (!ZR.hote || !r || !r.actif || !d) return;
  const q = r.armeIci; if (!q || q.i !== d.i || (K.lieu && q.v !== K.lieu.version)) return;
  r.armeIci = null;
  if (donner(d.j, q.a)) return;
  // celui qui fouille l'a deja : l'autre la recupere, sinon des balles pour le pistolet
  const o = joueurs().find(j => j !== d.j && !possede(j, q.a));
  if (o !== undefined) donner(o, q.a);
  else if (q.a === 'pistolet') { r.sac.balles = (r.sac.balles || 0) + 4; ZR.effet('zrGain', { j: d.j }); }
});

// ---------------------------------------------------------------- les deux telephones : l'arme trouvee passe en main
ZR.surEffet('zrArme', d => {
  const o = objets[d.a]; if (!o) return;
  if (d.j === ZR.moi && window.PERSO) setTimeout(() => PERSO.setWeapon(o.i), 350);
});

// ---------------------------------------------------------------- impact : petit arret sur image quand MON coup touche
ZR.surEffet('zhit', d => {
  const P = window.PERSO; if (!P || !P.S.atk || P.S.atk.n === 'pistolet') return;
  const Z = K.ZOMBIES.find(q => q.id === d.id); if (!Z) return;
  const p = Z.rig.root.position, st = K.ST.pos;
  if (Math.hypot(p.x - st.x, p.z - st.z) > 3) return;
  P.impact(d.a === 'batte');
  if (typeof slowT === 'number') slowT = Math.max(slowT, d.a === 'batte' ? 0.07 : 0.045); // eslint-disable-line no-undef
});
})();
