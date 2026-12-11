// EMBRANCHEMENT : vers la fin du trajet, la route se separe en deux. Des panneaux au bord disent ou va chaque cote ;
// on choisit en tournant le volant (la branche part a gauche, l'autre route continue tout droit).
// En coop, c'est la voiture (donc le conducteur) qui choisit ; l'hote fixe la destination, l'invite la voit.
// Remplace le panneau de choix des haltes quand ce fichier est charge (voir lieux.js poserPanneau et partie.js partir).
(function () {
'use strict';
const ZR = window.ZR, M = ZR && ZR.M; if (!M || !ZR.vehicule) return;
const T = M.T, VH = ZR.vehicule, V = VH.V, hyp = Math.hypot;

const DEMI = 3.6;          // demi-largeur de l'asphalte de la branche (comme la route)
const ACCOT = 1.25;        // bas-cote praticable avant le talus
const Z_DEBUT = -154, Z_CHOIX = -180, X_MUR = -30;
const MOT = ['', 'calme', 'risqué', 'très risqué'], COULEUR = ['', '#bfe0a0', '#ffc766', '#ff8266'];

// ---------------------------------------------------------------- l'axe de la branche : une courbe en S puis une ligne droite
const AXE = (() => {
  const P = [[-1.8, Z_DEBUT], [-2.4, -170], [-15, -178], [-17, -196]], l = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40, u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
    l.push([a * P[0][0] + b * P[1][0] + c * P[2][0] + d * P[3][0], a * P[0][1] + b * P[1][1] + c * P[2][1] + d * P[3][1]]);
  }
  for (let z = -198; z >= -232; z -= 2) l.push([-17, z]);
  const s = [0]; for (let i = 1; i < l.length; i++) s.push(s[i - 1] + hyp(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]));
  return { p: l, s };
})();
function proj(x, z) { // point de l'axe le plus proche : distance, abscisse curviligne
  const P = AXE.p; let bd = 1e9, bs = 0;
  for (let i = 0; i < P.length - 1; i++) {
    const ax = P[i][0], az = P[i][1], dx = P[i + 1][0] - ax, dz = P[i + 1][1] - az, L2 = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)), d = hyp(x - ax - dx * t, z - az - dz * t);
    if (d < bd) { bd = d; bs = AXE.s[i] + t * Math.sqrt(L2); }
  }
  return { d: bd, s: bs };
}
function aS(s) { // point et cap de l'axe a l'abscisse s
  const P = AXE.p, S = AXE.s; s = Math.max(0, Math.min(S[S.length - 1], s));
  let i = 0; while (i < S.length - 2 && S[i + 1] < s) i++;
  const t = (s - S[i]) / (S[i + 1] - S[i] || 1), dx = P[i + 1][0] - P[i][0], dz = P[i + 1][1] - P[i][1];
  return { x: P[i][0] + dx * t, z: P[i][1] + dz * t, yaw: Math.atan2(dx, dz) };
}
function centre(z) { // x de l'axe a la profondeur z
  const P = AXE.p; if (z >= P[0][1]) return P[0][0];
  for (let i = 0; i < P.length - 1; i++) if (z <= P[i][1] && z >= P[i + 1][1]) { const t = (z - P[i][1]) / (P[i + 1][1] - P[i][1] || 1); return P[i][0] + (P[i + 1][0] - P[i][0]) * t; }
  return P[P.length - 1][0];
}

const E = ZR.embranchement = {
  actif: false, choix: null, choisi: -1,
  cote(x, z) { return z < Z_DEBUT && proj(x, z).d < Math.abs(x) ? 0 : 1; }, // 0 = la branche, 1 = tout droit
  dans(x, z, m) { return z < Z_DEBUT + 4 && proj(x, z).d <= DEMI + (m || 0); },
  surRoute(x, z) { return Math.abs(x) <= 3.75 || E.dans(x, z, 0.15); },
  devant(x, z, d) { const q = proj(x, z); return aS(q.s + (d || 4)); },
  centre,
  decal(x, z, ref) { // une position pensee pour la route droite, ramenee sur la branche si c'est la qu'on roule
    if (!E.actif || !ref || z > Z_DEBUT - 6 || E.cote(ref.x, ref.z) !== 0) return x;
    return centre(z) + M.clamp(x, -3.2, 3.2);
  },
  assurer() { if (E.actif && E.choisi < 0 && ZR.hote) { const f = front(); choisir(E.cote(f.x, f.z)); } },
};

let R = null, D = null; // D : ce qui a ete pose et doit etre rendu (sol, arbres)

// ---------------------------------------------------------------- dessin des panneaux (bois peint, fleche, nom, km, danger, gain)
function peindre(d, fleche, fin) {
  const W = 640, H = fin ? 300 : 340, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  for (let i = 0; i < 3; i++) {
    g.fillStyle = ['#6e5237', '#5f4630', '#67492f'][i]; g.fillRect(0, i * H / 3, W, H / 3 + 1);
    for (let j = 0; j < 22; j++) { g.strokeStyle = 'rgba(25,13,5,.45)'; g.lineWidth = 2; const x = M.hash(i + 3, j) * W, y = i * H / 3 + M.hash(j, i + 7) * H / 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 40 + M.hash(j, 5) * 120, y + (M.hash(j, 11) - 0.5) * 6); g.stroke(); }
    g.fillStyle = 'rgba(12,7,3,.85)'; g.fillRect(0, i * H / 3, W, 5);
  }
  g.strokeStyle = '#120b06'; g.lineWidth = 14; g.strokeRect(7, 7, W - 14, H - 14);
  let x0 = W / 2;
  if (fleche) { // grosse fleche peinte a gauche
    x0 = W / 2 + 70;
    g.save(); g.translate(92, H / 2); g.rotate(fleche === 'gauche' ? -Math.PI / 4 : 0);
    g.beginPath(); g.moveTo(0, -82); g.lineTo(54, -22); g.lineTo(20, -22); g.lineTo(20, 76); g.lineTo(-20, 76); g.lineTo(-20, -22); g.lineTo(-54, -22); g.closePath();
    g.lineJoin = 'round'; g.lineWidth = 12; g.strokeStyle = '#150c05'; g.stroke(); g.fillStyle = '#f0e2bf'; g.fill(); g.restore();
  }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const ecrire = (t, y, taille, couleur) => {
    const max = W - (fleche ? 200 : 70); g.font = `900 ${taille}px "Arial Narrow", "Roboto Condensed", Impact, system-ui, sans-serif`;
    const w = g.measureText(t).width; if (w > max) { taille *= max / w; g.font = `900 ${taille}px "Arial Narrow", "Roboto Condensed", Impact, system-ui, sans-serif`; }
    g.lineJoin = 'round'; g.strokeStyle = '#150c05'; g.lineWidth = 12; g.strokeText(t, x0, y); g.fillStyle = couleur; g.fillText(t, x0, y);
  };
  if (fin) { ecrire(String(d.lieu || d.nom).toUpperCase(), H * 0.36, 92, '#fff2d4'); ecrire('C’EST ICI', H * 0.72, 70, '#f1dcae'); }
  else {
    ecrire(d.nom, H * 0.24, 96, '#fff2d4');
    ecrire(d.km + ' km · ' + MOT[d.danger], H * 0.54, 72, COULEUR[d.danger] || '#f1dcae');
    ecrire(d.gain || '', H * 0.81, 62, '#f1dcae');
  }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}
const bois = () => M.M(0x4a3726, { roughness: 0.95 });
function planche(g, d, fleche, x, y, z, rot, w, fin) {
  const tex = peindre(d, fleche, fin), h = w * (fin ? 300 : 340) / 640;
  const mat = new T.MeshLambertMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.42 });
  const m = new T.Mesh(new T.BoxGeometry(w, h, 0.08), [bois(), bois(), bois(), bois(), mat, bois()]);
  m.position.set(x, y, z); m.rotation.y = rot; m.rotation.z = M.hash(x, z) * 0.05 - 0.025; m.castShadow = true; g.add(m);
  return { m, mat, i: d.i };
}
function poteaux(g, x, z, rot, ecart, haut) {
  for (const s of [-1, 1]) M.box(0.14, haut, 0.14, bois(), x + Math.cos(rot) * s * ecart, haut / 2, z - Math.sin(rot) * s * ecart, g);
}

// ---------------------------------------------------------------- construction (les deux telephones, meme resultat)
ZR.on('routeConstruite', R_ => {
  const p = R_.p, choix = p && p.choix;
  if (!choix || choix.length < 2) { E.actif = false; return; }
  R = R_; E.actif = true; E.choix = choix; E.choisi = -1; E.planches = [];
  M.ZONE.x0 = X_MUR;
  const g = new T.Group(); R.g.add(g); E.g = g;
  D = { sol: null, arbres: [] };

  // 1) le talus se creuse pour laisser passer la branche (sol commun a tous les lieux : rendu a la fin)
  const sol = M.scene.children.find(o => o.isMesh && o.geometry && o.geometry.attributes.position && o.geometry.attributes.position.count === 117600);
  if (sol) {
    const pa = sol.geometry.attributes.position, na = sol.geometry.attributes.normal;
    D.sol = { mesh: sol, pos: pa.array.slice(), nrm: na ? na.array.slice() : null };
    for (let i = 0; i < pa.count; i++) {
      const x = pa.getX(i), z = pa.getZ(i); if (x > 1 || x < -40 || z > -135 || z < -250) continue;
      const q = proj(x, z), k = M.sstep(DEMI + 3, DEMI + 14, q.d) * M.sstep(-140, -152, z) + M.sstep(-152, -140, z);
      pa.setY(i, z < -152 && q.d < DEMI + 3 ? -0.05 : pa.getY(i) * Math.min(1, k));
    }
    pa.needsUpdate = true; sol.geometry.computeVertexNormals();
  }
  // 2) l'asphalte de la branche, avec le dessin de la route
  const route = M.scene.children.find(o => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return false;
    const b = o.geometry.boundingBox || (o.geometry.computeBoundingBox(), o.geometry.boundingBox);
    return Math.abs(b.min.x + 3.6) < 0.05 && Math.abs(b.max.x - 3.6) < 0.05 && b.max.z - b.min.z > 280;
  });
  {
    const P = AXE.p, pos = [], uv = [], col = [], idx = [];
    const avecDessin = !!(route && route.material && route.material.map);
    const teinte = avecDessin ? [0.86, 0.86, 0.86] : [0.17, 0.18, 0.2];
    for (let i = 0; i < P.length; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], L = hyp(dx, dz) || 1;
      const nx = -dz / L, nz = dx / L; // normale (vers la droite du sens de marche)
      for (const o of [-DEMI, DEMI]) { pos.push(P[i][0] + nx * o, 0.012, P[i][1] + nz * o); uv.push(-AXE.s[i] / 12.8 + P[0][1] / 12.8, (o + DEMI) / (2 * DEMI)); col.push(...teinte); }
      if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    geo.setIndex(idx); geo.computeVertexNormals();
    // les normales doivent viser le ciel quel que soit le sens des triangles
    const n = geo.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
    const mat = route ? route.material.clone() : new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
    mat.side = T.DoubleSide; mat.polygonOffset = true; mat.polygonOffsetFactor = 1; mat.polygonOffsetUnits = 1;
    const m = new T.Mesh(geo, mat); m.receiveShadow = true; g.add(m);
  }
  // 3) ce qui poussait sur le trace s'efface (arbres du decor commun : rendus a la fin)
  const gene = (x, z, m) => z < Z_DEBUT + 2 && proj(x, z).d < DEMI + m;
  const mx = new T.Matrix4(), zero = new T.Matrix4().makeScale(0, 0, 0);
  const effacer = (im, m, garder) => {
    let n = 0; const sauve = garder ? im.instanceMatrix.array.slice() : null;
    for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, mx); const x = mx.elements[12], z = mx.elements[14]; if (gene(x, z, m)) { im.setMatrixAt(i, zero); n++; } }
    if (n) { im.instanceMatrix.needsUpdate = true; if (garder) D.arbres.push({ im, sauve }); }
  };
  for (const o of M.scene.children) if (o.isInstancedMesh && o.instanceMatrix.count === 520) effacer(o, 4.2, true);
  for (const o of R.g.children) {
    if (o === g) continue;
    if (o.isInstancedMesh) effacer(o, 1.2, false);
    else if (gene(o.position.x, o.position.z, 1.4) && o.position.x < -4) o.visible = false;
  }
  // 4) les murs : talus a gauche de la branche, ilot entre les deux routes (pas de 1 m en z)
  M.col(X_MUR, -4.9, Z_DEBUT, M.ZONE.z1);
  for (let z = Z_DEBUT; z > M.ZONE.z0 - 2; z -= 1) {
    let a = null, b = null;
    for (let x = X_MUR; x < 0; x += 0.25) if (E.dans(x, z - 0.5, ACCOT)) { if (a === null) a = x; b = x; }
    if (a === null) { M.col(X_MUR, -4.9, z - 1.05, z + 0.05); continue; }
    if (a > X_MUR) M.col(X_MUR, a, z - 1.05, z + 0.05);
    if (b < -4.9) M.col(b, -4.9, z - 1.05, z + 0.05);
  }

  // 5) les panneaux
  const [cb, cd] = [Object.assign({ i: 0 }, choix[0]), Object.assign({ i: 1 }, choix[1])];
  // a) le grand panneau d'annonce, bien avant, a gauche : deux planches empilees
  {
    const x = -6.1, z = -124, rot = 0.38;
    poteaux(g, x, z, rot, 1.25, 4.6);
    E.planches.push(planche(g, cb, 'gauche', x, 3.55, z, rot, 3.2));
    E.planches.push(planche(g, cd, 'droit', x, 1.95, z, rot, 3.2));
    M.pool(0xffc880, 5, 5, 0.12, x + 1.2, z + 1.2, 0, g);
  }
  // b) au nez de l'ilot : rappel des deux cotes, avec chevrons
  {
    let zn = Z_DEBUT; for (let z = Z_DEBUT; z > -200; z -= 0.5) { let b = null; for (let x = -12; x < 0; x += 0.25) if (E.dans(x, z, ACCOT)) b = x; if (b !== null && b < -4.9) { zn = z; break; } }
    const x = -6.6, z = zn - 2.2;
    poteaux(g, x - 0.2, z, 0.1, 1.05, 3.6);
    E.planches.push(planche(g, cb, 'gauche', x - 0.2, 2.75, z, 0.1, 2.6));
    E.planches.push(planche(g, cd, 'droit', x - 0.2, 1.4, z, 0.1, 2.6));
    const chevron = M.E ? M.E(0xd9a441, 0x4a3010, 0.5) : M.M(0xd9a441);
    for (let k = 0; k < 3; k++) { const c = M.box(0.5, 0.5, 0.06, chevron, x - 1.8 - k * 0.55, 0.55, z - 0.3, g); c.rotation.z = Math.PI / 4; }
    M.pool(0xffb560, 6, 5, 0.14, x, z + 1.5, 0, g);
  }
  // c) au bout de la branche : c'est ici
  {
    const x = -21.7, z = -204.5;
    poteaux(g, x, z, 0.3, 1.1, 2.6);
    planche(g, Object.assign({ i: 0 }, choix[0]), null, x, 2.0, z, 0.3, 2.8, true);
    M.pool(0xffc880, 6, 6, 0.16, -19.4, -205.5, 0, g);
  }
});

// ---------------------------------------------------------------- le choix (hote) : le cote ou roule la voiture, ou le premier a pied
function front() {
  if (VH.occupe()) return { x: V.x, z: V.z };
  const l = M.joueurs().filter(p => !p.st.aTerre); if (!l.length) return { x: M.ST.pos.x, z: M.ST.pos.z };
  let b = l[0]; for (const p of l) if (p.st.pos.z < b.st.pos.z) b = p; return { x: b.st.pos.x, z: b.st.pos.z };
}
function choisir(i) {
  if (!E.actif || !E.choix || E.choisi === i) return;
  const c = E.choix[i]; if (!c) return;
  E.choisi = i;
  if (R) R.p.nom = c.lieu || c.nom;
  const r = ZR.run; if (r && r.actif) r.destination = Object.assign({}, c, { i: c.i === undefined ? i : c.i });
  ZR.effet('eb:choix', { i, t: (V.present && VH.utilisable() && VH.occupe() ? 'Roule ' : 'Marche ') + ZR.jusqua(c.lieu || c.nom) });
}
ZR.surEffet('eb:choix', d => {
  if (!E.actif) return;
  E.choisi = d.i; if (R && E.choix[d.i]) R.p.nom = E.choix[d.i].lieu || E.choix[d.i].nom;
  if (d.t && ZR.ui && ZR.ui.but) ZR.ui.but(d.t);
  if (ZR.son && ZR.son.jouer) ZR.son.jouer('choix');
});
ZR.on('maj', (dt, t) => {
  if (!E.actif || !R) return;
  // la planche du cote pris s'allume, l'autre s'eteint
  for (const p of E.planches) p.mat.emissiveIntensity = E.choisi < 0 ? 0.42 + Math.sin(t * 2.2 + p.i * 2) * 0.06 : p.i === E.choisi ? 0.8 : 0.16;
  if (!ZR.hote) return;
  const f = front();
  if (f.z < Z_CHOIX) choisir(E.cote(f.x, f.z));
});
ZR.synchro('embranchement', {
  ecrire: () => E.actif ? E.choisi : undefined,
  lire: d => { if (E.actif && typeof d === 'number' && d >= 0 && d !== E.choisi) { E.choisi = d; if (R && E.choix[d]) R.p.nom = E.choix[d].lieu || E.choix[d].nom; } },
});

// ---------------------------------------------------------------- fin du trajet : on rend le decor commun
ZR.on('lieuFerme', () => {
  if (D) {
    if (D.sol) { const g = D.sol.mesh.geometry; g.attributes.position.array.set(D.sol.pos); g.attributes.position.needsUpdate = true; if (D.sol.nrm && g.attributes.normal) { g.attributes.normal.array.set(D.sol.nrm); g.attributes.normal.needsUpdate = true; } }
    for (const a of D.arbres) { a.im.instanceMatrix.array.set(a.sauve); a.im.instanceMatrix.needsUpdate = true; }
  }
  D = null; R = null; E.actif = false; E.choix = null; E.choisi = -1; E.planches = []; E.g = null;
});
ZR.on('lieu', L => { if (L.nom !== 'route' && E.actif) { E.actif = false; } });
})();
