// HUD + MENUS : ZR.ui (voir ARCHITECTURE.md).
// En jeu, 4 elements : le but, la vie, l'essence, l'heure. Le reste n'apparait qu'au moment ou il sert.
(function () {
'use strict';
const ZR = window.ZR, Q = ZR.Q;
if (Q.has('fidele') || Q.has('vitrine')) return; // le prototype tel quel : les bouchons du noyau restent
const body = document.body;
body.classList.add('zr');

const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
const svg = (d, v) => `<svg viewBox="0 0 ${v || '24 24'}" aria-hidden="true">${d}</svg>`;
const ICO = {
  coeur: svg('<path d="M12 20.5 4.2 13a5 5 0 0 1 7-7.1l.8.8.8-.8a5 5 0 0 1 7 7.1z"/>'),
  essence: svg('<path d="M5 3.500A1.500 1.500 0 0 1 6.500 2h7A1.500 1.500 0 0 1 15 3.500V20h1v2H4v-2h1zm2.200 1.300v5h5.600v-5z" fill-rule="evenodd"/><path class="o" d="M15 11h1.800a1.500 1.500 0 0 1 1.500 1.500v4.300a1.400 1.400 0 0 0 2.800 0V8.500L18 5.200"/>'),
  pied: svg('<path d="M8.2 3h5l.4 9.3c.2 1.4 1.3 2 3.2 2.7 2.2.8 3.7 1.7 3.7 3.6V21H5.8l-.4-5.2 2.2-1.3zM6 22h14.5v.8H6z"/>'),
  velo: svg('<path d="M5.5 11a4.5 4.5 0 1 0 0 9 4.500 4.5 0 0 0 0-9zm0 2a2.5 2.5 0 1 1 0 5 2.500 2.500 0 0 1 0-5zm13-2a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9zm0 2a2.500 2.500 0 1 1 0 5 2.500 2.500 0 0 1 0-5zM8 4h4v2h-1.300l.9 2h4.100l2.500 6.800-1.700.700L14.600 11l-3.1 5.4H5.500v-1.900h1.600L9.700 9.900 8.600 7.400 8 6z"/>'),
  lune: svg('<path d="M14.8 3a9.2 9.2 0 1 0 6.2 13.9A7.8 7.8 0 0 1 14.800 3z"/>'),
  planches: svg('<path d="m3 8 14-5 1.300 3.600-14 5zM5.600 15.400l14-5 1.400 3.600-14 5.100z"/>'),
  pieces: svg('<path d="M10.300 2h3.400l.5 2.600 1.700.7 2.200-1.500 2.400 2.4-1.5 2.2.7 1.7 2.600.5v3.400l-2.600.5-.7 1.700 1.500 2.200-2.400 2.400-2.2-1.500-1.700.7-.5 2.600h-3.400l-.5-2.600-1.700-.7-2.2 1.500-2.400-2.400 1.500-2.2-.7-1.700-2.600-.5v-3.4l2.600-.5.7-1.700L3.500 6.200l2.400-2.4 2.2 1.500 1.700-.7zM12 8.600a3.400 3.400 0 1 0 0 6.800 3.400 3.400 0 0 0 0-6.800z" fill-rule="evenodd"/>'),
  bandages: svg('<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>'),
  balles: svg('<path d="M6 10c0-4 1.500-6.500 2.500-7 1 .5 2.500 3 2.500 7v7H6zm0 8.500h5V21H6zM13 10c0-4 1.500-6.500 2.500-7 1 .5 2.500 3 2.500 7v7h-5zm0 8.500h5V21h-5z"/>'),
  son: svg('<path d="M4 9h3.500L13 4.500v15L7.500 15H4z"/><path class="o" d="M16 8.500a5 5 0 0 1 0 7M18.600 6a8.500 8.500 0 0 1 0 12"/>'),
  muet: svg('<path d="M4 9h3.500L13 4.500v15L7.500 15H4z"/><path class="o" d="m16 9 6 6m0-6-6 6"/>'),
  retour: svg('<path class="o" d="M15 5 8 12l7 7"/>'),
  efface: svg('<path class="o" d="M8.500 6H20v12H8.500L3 12zM11.500 9.500l5 5m0-5-5 5"/>'),
  partage: svg('<path class="o" d="M12 14.500V3.500m-4 3.700 4-4 4 4M8 10H6v10.500h12V10h-2"/>'),
};

// ---------------------------------------------------------------- le HUD en jeu
const hud = el(`<div id="zrhud">
  <div id="zr-gauche">
    <div id="zr-but" hidden><i></i><span></span></div>
    <div id="zr-vie" class="zr-barre">${ICO.coeur}<div class="j"><b></b></div></div>
    <div id="zr-autre" class="zr-barre">${ICO.coeur}<div class="j"><b></b></div><em></em></div>
  </div>
  <div id="zr-droite">
    <div id="zr-essence" class="zr-puce" hidden><span class="i"></span><span class="v"></span></div>
    <div id="zr-heure" class="zr-puce" hidden><span class="i">${ICO.lune}</span><span class="v"></span></div>
  </div>
  <div id="zr-res"></div>
  <div id="zr-compteur" hidden></div>
  <div id="zr-bruit">${svg('<path d="M3 9h3.500L11 5v14l-4.500-4H3z"/>')}<s></s><s></s><s></s><s></s><s></s></div>
  <div id="zr-annonce"></div>
  <div id="zr-progres" hidden><svg viewBox="0 0 96 96"><circle class="f" cx="48" cy="48" r="43.5"/><circle class="p" cx="48" cy="48" r="43.5" pathLength="100"/></svg></div>
</div>`);
body.appendChild(hud);
const $ = s => hud.querySelector(s);
const E = {
  but: $('#zr-but'), butTxt: $('#zr-but span'), vie: $('#zr-vie'), vieB: $('#zr-vie b'), autre: $('#zr-autre'), autreB: $('#zr-autre b'), autreT: $('#zr-autre em'),
  ess: $('#zr-essence'), essI: $('#zr-essence .i'), essV: $('#zr-essence .v'), heure: $('#zr-heure'), heureV: $('#zr-heure .v'), res: $('#zr-res'),
  compteur: $('#zr-compteur'), bruit: $('#zr-bruit'), barres: hud.querySelectorAll('#zr-bruit s'), annonce: $('#zr-annonce'), progres: $('#zr-progres'), arc: $('#zr-progres .p'),
};

let repli = false;       // pas de module « partie » : on montre quand meme la vie
let ecran = null;        // nom du menu ouvert
const classe = (n, c, v) => { if (n.classList.contains(c) !== !!v) n.classList.toggle(c, !!v); };
const texte = (n, t) => { if (n.textContent !== t) n.textContent = t; };
const cacher = (n, v) => { if (n.hidden !== !!v) n.hidden = !!v; };

function but(t) {
  t = t || '';
  cacher(E.but, !t);
  if (E.butTxt.textContent === t) return;
  E.butTxt.textContent = t;
  E.but.classList.remove('neuf'); void E.but.offsetWidth; if (t) E.but.classList.add('neuf');
}

let tAnnonce = 0;
function annonce(t, genre) {
  const a = E.annonce; clearTimeout(tAnnonce);
  a.className = ''; a.textContent = t || ''; void a.offsetWidth;
  if (!t) return;
  a.className = 'vu' + (genre === 'danger' ? ' danger' : '');
  tAnnonce = setTimeout(() => { a.className = ''; }, 2300);
}

function progres(k, t) {
  if (k === null || k === undefined) { cacher(E.progres, true); return; }
  cacher(E.progres, false);
  E.arc.style.strokeDashoffset = String(100 - Math.max(0, Math.min(1, k)) * 100);
}

function compteur(t) {
  const vide = t === null || t === undefined || t === '';
  cacher(E.compteur, vide);
  if (!vide) texte(E.compteur, String(t));
  classe(body, 'zr-compte', !vide);
}

let bK = 0, bMonte = -1e9;
function bruit(k) {
  k = Math.max(0, Math.min(1, +k || 0));
  if (k > bK + 0.004) bMonte = performance.now();
  bK = k;
  majBruit();
}
function majBruit() {
  const vu = bK > 0.12 && (performance.now() - bMonte < 1800 || bK > 0.6);
  classe(E.bruit, 'vu', vu);
  classe(E.bruit, 'fort', bK > 0.68);
  if (vu) E.barres.forEach((s, i) => classe(s, 'on', bK > i / 5 + 0.05));
}

const RES = ['planches', 'pieces', 'bandages', 'balles'];
let tSac = 0;
function majRes() {
  const s = ZR.run && ZR.run.sac;
  const h = s ? RES.filter(n => s[n] > 0).map(n => `<span title="${n}">${ICO[n]}${Math.floor(s[n])}</span>`).join('') : '';
  if (E.res.dataset.h !== h) { E.res.dataset.h = h; E.res.innerHTML = h; }
}
function sacVoir() {
  clearTimeout(tSac); majRes(); body.classList.add('zr-sac');
  tSac = setTimeout(() => body.classList.remove('zr-sac'), 3000);
}
ZR.on('butin', () => sacVoir());

let autreAvant = null, autreVu = -1e9;
function maj() {
  const R = ZR.run, M = ZR.M; if (!M) return;
  const enJeu = !ecran && ((R && R.actif) || repli || !ZR.solo);
  classe(body, 'zr-jeu', enJeu);
  majBruit();
  if (body.classList.contains('zr-sac')) majRes();
  if (!enJeu) return;
  const s = M.ST, v = Math.max(0, Math.min(1, s.pv / (s.pvMax || 100)));
  E.vieB.style.width = (v * 100).toFixed(0) + '%';
  classe(E.vie, 'bas', v <= 0.35); classe(E.vie, 'aterre', s.aTerre);
  // le partenaire : seulement quand il va mal ou vient d'etre touche
  const P = M.partenaire; let vu = false;
  if (P && !ZR.solo) {
    const w = Math.max(0, Math.min(1, P.st.pv / (P.st.pvMax || 100)));
    if (autreAvant !== null && Math.abs(w - autreAvant) > 0.01) autreVu = performance.now();
    autreAvant = w;
    vu = P.st.aTerre || w < 0.6 || performance.now() - autreVu < 3500;
    E.autreB.style.width = (w * 100).toFixed(0) + '%';
    classe(E.autre, 'bas', w <= 0.35); classe(E.autre, 'aterre', P.st.aTerre);
    texte(E.autreT, P.st.aTerre ? 'À terre' : 'L’autre');
  }
  classe(E.autre, 'vu', vu);
  cacher(E.ess, !R); cacher(E.heure, !R);
  if (!R) return;
  const type = (R.veh && R.veh.type) || 'break';
  const sans = type === 'pied' || type === 'velo';
  const ico = type === 'pied' ? 'pied' : type === 'velo' ? 'velo' : 'essence';
  if (E.essI.dataset.i !== ico) { E.essI.dataset.i = ico; E.essI.innerHTML = ICO[ico]; }
  const l = Math.max(0, R.essence || 0);
  texte(E.essV, sans ? (type === 'velo' ? 'Vélo' : 'À pied') : (l > 0 && l < 1 ? '1' : String(Math.round(l))) + ' L');
  classe(E.ess, 'bas', !sans && l < 6);
  const h = (((R.heure || 0) % 24) + 24) % 24;
  const nuit = h >= 21 || h < 5.5;
  const hh = Math.floor(h), mm = Math.floor((h - hh) * 6) * 10;
  texte(E.heureV, nuit ? 'Nuit' : hh + ' h ' + (mm < 10 ? '0' + mm : mm));
  classe(E.heure, 'nuit', nuit); classe(E.heure, 'tard', !nuit && h >= 20);
}
setInterval(maj, 100);

// ---------------------------------------------------------------- menus
const menuEl = el('<div id="zrmenu" class="ui" hidden></div>');
body.appendChild(menuEl);
let invAvant = null, surTitre = false, tTitre = 0, gen = 0;

function ouvrir(nom, html) {
  ecran = nom; gen++;
  ZR.gele = true;
  menuEl.className = 'ui m-' + nom;
  menuEl.innerHTML = html;
  menuEl.hidden = false;
  body.classList.add('zr-menu');
  body.classList.remove('zr-jeu', 'zr-sac');
  if (ZR.M) { ZR.M.INPUT.jx = ZR.M.INPUT.jy = 0; ZR.M.INPUT.tenu = false; ZR.M.INPUT.act = false; }
  progres(null);
}
function fermer() {
  if (!ecran) return;
  ecran = null; gen++;
  ZR.gele = false;
  menuEl.hidden = true; menuEl.innerHTML = '';
  body.classList.remove('zr-menu');
  if (surTitre) quitterTitre();
  maj();
}
const bouton = (t, cls, attr) => `<button class="zr-btn ${cls || ''}" ${attr || ''}>${t}</button>`;
function brancher(sel, f) { const b = menuEl.querySelector(sel); if (b) b.addEventListener('click', e => { e.preventDefault(); ZR.son.jouer('choix'); f(b); }); return b; }

// menu generique (fin de run, etc.) : le bouton ferme le menu PUIS appelle fn
function menu(o) {
  o = o || {};
  const boutons = o.boutons || [];
  if (surTitre) quitterTitre();
  ouvrir('menu', `<div class="zr-centre"><h2></h2><p></p><div class="zr-rang">${boutons.map((b, i) => bouton('', b.principal ? 'principal' : '', 'data-i="' + i + '"')).join('')}</div></div>`);
  const h = menuEl.querySelector('h2'), p = menuEl.querySelector('p');
  h.textContent = o.titre || ''; h.hidden = !o.titre;
  p.textContent = o.texte || ''; p.hidden = !o.texte;
  const g = gen, t0 = performance.now();
  menuEl.querySelectorAll('.zr-btn').forEach(b => {
    const d = boutons[+b.dataset.i];
    b.textContent = d.t;
    b.addEventListener('click', e => {
      e.preventDefault();
      if (g !== gen || performance.now() - t0 < 450) return; // le doigt qui jouait ne choisit pas par erreur
      ZR.son.jouer('choix'); fermer(); if (d.fn) d.fn();
    });
  });
}

// ---------------------------------------------------------------- ecran titre, par-dessus la scene vivante
function cadrer() { // la scene est decalee vers la droite : le titre a sa place a gauche
  const M = ZR.M; if (!M || !surTitre) return;
  const w = window.innerWidth, h = window.innerHeight;
  M.camera.setViewOffset(w, h, -Math.round(w * 0.17), 0, w, h);
}
window.addEventListener('resize', cadrer);
function balancer() {
  if (!surTitre) return;
  requestAnimationFrame(balancer);
  const M = ZR.M; M.CAM.yawCible = 0.42 + Math.sin((performance.now() - tTitre) / 9000) * 0.13;
}
function entrerTitre() {
  if (surTitre) return;
  surTitre = true; tTitre = performance.now();
  invAvant = ZR.invincible; ZR.invincible = true;
  cadrer(); requestAnimationFrame(balancer);
}
function quitterTitre() {
  surTitre = false;
  ZR.invincible = invAvant;
  const M = ZR.M; if (!M) return;
  M.camera.clearViewOffset(); M.camera.aspect = window.innerWidth / window.innerHeight; M.camera.updateProjectionMatrix();
  M.CAM.yawCible = 0.42;
}

const boutonSon = () => `<button class="zr-rond zr-son" id="zr-son" aria-label="Son">${ZR.son.actif === false ? ICO.muet : ICO.son}</button>`;
// ce qu'on peut reprendre : la run gardee sur ce telephone (seul ou hote), ou la partie de l'autre qu'on avait rejointe
function aReprendre() {
  const s = ZR.partie && ZR.partie.sauvegarde && ZR.partie.sauvegarde();
  const m = ZR.net && ZR.net.memoire && ZR.net.memoire();
  if (m && m.role === 'i' && (!s || m.t > s.t)) return { m };
  if (s) return { s, m: m && m.role === 'h' && m.code === s.code ? m : null };
  return null;
}
function reprendre() {
  const r = aReprendre(); if (!r) { titre(); return; }
  if (r.m) { attendreReprise(r.m); if (ZR.net.code !== r.m.code) { const g = gen; ZR.net.reprendre().catch(e => { if (g === gen) erreurReseau(e); }); } return; }
  seulReprise();
}
function seulReprise() {
  if (ZR.net && ZR.net.quitter) { try { ZR.net.quitter(); } catch (e) { } }
  fermer();
  if (!(ZR.partie && ZR.partie.restaurer && ZR.partie.restaurer())) demarrerSeul();
}
// on attend l'autre ; l'hote qui a une run gardee peut aussi la continuer seul
function attendreReprise(m) {
  const garde = m.role === 'h' && ZR.partie && ZR.partie.sauvegarde && ZR.partie.sauvegarde();
  ouvrir('attente', `${retour()}<div class="zr-centre"><h2>On se retrouve</h2>${m.role === 'h' ? `<div class="zr-code petit">${[...m.code].map(c => `<span>${c}</span>`).join('')}</div>` : ''}<p class="zr-attend">En attente de l’autre</p>${garde ? `<div class="zr-rang">${bouton('Continuer seul', 'petit', 'id="zr-continuer"')}</div>` : ''}</div>`);
  entrerTitre();
  brancher('#zr-retour', annuler);
  brancher('#zr-continuer', seulReprise);
}

function titre() {
  const rep = aReprendre();
  ouvrir('titre', `
    <div class="zr-colonne">
      <h1><b>ZOMBIE</b><b>ROUTE</b></h1>
      <p>Rejoignez les Salines.</p>
      <div class="zr-rang">${rep ? bouton('Reprendre', 'principal', 'id="zr-continue"') : ''}${bouton('Seul', rep ? '' : 'principal', 'id="zr-seul"')}${bouton('À deux', '', 'id="zr-deux"')}</div>
    </div>
    <div id="zr-appli"></div>
    ${boutonSon()}`);
  entrerTitre();
  ZR.son.ambiance('titre');
  brancher('#zr-continue', reprendre);
  brancher('#zr-seul', seul);
  brancher('#zr-deux', duo);
  brancher('#zr-son', b => { ZR.son.activer(!ZR.son.actif); b.innerHTML = ZR.son.actif ? ICO.son : ICO.muet; });
  if (ZR.appli) ZR.appli.remplir(menuEl.querySelector('#zr-appli'), ICO);
}

function seul() {
  if (ZR.net && ZR.net.quitter) { try { ZR.net.quitter(); } catch (e) { } }
  ZR.run = null; // « Seul » = une nouvelle route (sinon on retombait dans la copie figee d'une partie a deux)
  demarrerSeul();
}
function demarrerSeul() {
  fermer();
  ZR.son.ambiance('soir');
  if (ZR.partie && ZR.partie.commencer) { if (!(ZR.run && ZR.run.actif)) ZR.partie.commencer(); }
  else { repli = true; if (ZR.M) ZR.M.chargerLieu('station'); }
}

const retour = () => `<button class="zr-rond zr-retour" id="zr-retour" aria-label="Retour">${ICO.retour}</button>`;
function duo() {
  const m = ZR.net && ZR.net.memoire && ZR.net.memoire();
  ouvrir('duo', `${retour()}
    <div class="zr-centre">
      <h2>À deux</h2>
      <div class="zr-rang">${bouton('Créer', 'principal grand', 'id="zr-creer"')}${bouton('Rejoindre', 'grand', 'id="zr-rejoindre"')}</div>
      ${m && ZR.net.reprendre ? bouton('Reprendre la partie ' + m.code, 'petit', 'id="zr-reprendre"') : ''}
    </div>`);
  entrerTitre();
  brancher('#zr-retour', titre);
  brancher('#zr-creer', creer);
  brancher('#zr-rejoindre', () => saisir());
  brancher('#zr-reprendre', () => {
    attendreReprise(m);
    const g = gen;
    ZR.net.reprendre().catch(e => { if (g === gen) erreurReseau(e); });
  });
}
function annuler() { if (ZR.net && ZR.net.quitter) { try { ZR.net.quitter(); } catch (e) { } } duo(); }
const msgDe = e => (e && e.claire && e.message) || 'Pas de réseau. Réessaie.';
function erreurReseau(e) {
  ouvrir('attente', `${retour()}<div class="zr-centre"><p class="zr-erreur"></p><div class="zr-rang">${bouton('Réessayer', 'principal', 'id="zr-encore"')}</div></div>`);
  menuEl.querySelector('.zr-erreur').textContent = msgDe(e);
  brancher('#zr-retour', annuler);
  brancher('#zr-encore', duo);
}

function creer() {
  ouvrir('creer', `${retour()}
    <div class="zr-centre">
      <h2>Donne ce code</h2>
      <div class="zr-code" id="zr-code"><span></span><span></span><span></span><span></span></div>
      <p class="zr-attend" id="zr-etat">Un instant</p>
    </div>`);
  entrerTitre();
  brancher('#zr-retour', annuler);
  if (!ZR.net || !ZR.net.creer) { erreurReseau({ claire: true, message: 'Le jeu à deux n’est pas disponible.' }); return; }
  const g = gen;
  ZR.net.creer().then(code => {
    if (g !== gen) return;
    menuEl.querySelectorAll('#zr-code span').forEach((s, i) => { s.textContent = code[i] || ''; });
    menuEl.querySelector('#zr-etat').textContent = 'En attente de l’autre';
  }).catch(e => { if (g === gen) erreurReseau(e); });
}

// saisie du code : clavier de lettres integre (le clavier du telephone casserait le paysage force)
function saisir() {
  const rangs = ['AZERTYUIOP', 'QSDFGHJKLM', 'WXCVBN'];
  ouvrir('code', `${retour()}
    <div class="zr-saisie">
      <div class="zr-code petit" id="zr-code"><span></span><span></span><span></span><span></span></div>
      <p id="zr-etat">Le code de l’autre</p>
    </div>
    <div class="zr-clavier">${rangs.map((r, i) => `<div>${[...r].map(c => `<button data-c="${c}">${c}</button>`).join('')}${i === 2 ? `<button data-c="<" class="eff" aria-label="Effacer">${ICO.efface}</button>` : ''}</div>`).join('')}</div>`);
  entrerTitre();
  brancher('#zr-retour', annuler);
  const g = gen, cases = menuEl.querySelectorAll('#zr-code span'), etat = menuEl.querySelector('#zr-etat');
  let code = '', envoi = false;
  const afficher = () => cases.forEach((s, i) => { s.textContent = code[i] || ''; s.classList.toggle('ici', i === code.length); });
  afficher();
  function taper(c) {
    if (envoi || g !== gen) return;
    etat.classList.remove('zr-erreur', 'zr-attend'); etat.textContent = 'Le code de l’autre';
    if (c === '<') code = code.slice(0, -1); else if (code.length < 4) code += c;
    ZR.son.jouer('choix'); afficher();
    if (code.length === 4) envoyer();
  }
  function envoyer() {
    if (!ZR.net || !ZR.net.rejoindre) { etat.className = 'zr-erreur'; etat.textContent = 'Le jeu à deux n’est pas disponible.'; code = ''; afficher(); return; }
    envoi = true; etat.className = 'zr-attend'; etat.textContent = 'Connexion';
    ZR.net.rejoindre(code).then(() => { if (g === gen) connecte(); }).catch(e => {
      if (g !== gen) return;
      envoi = false; code = ''; afficher(); etat.className = 'zr-erreur'; etat.textContent = msgDe(e);
    });
  }
  // pointerdown : le clavier repond tout de suite, meme en tapant vite
  menuEl.querySelector('.zr-clavier').addEventListener('pointerdown', e => {
    const b = e.target.closest('button'); if (!b) return; e.preventDefault();
    b.classList.add('appui'); setTimeout(() => b.classList.remove('appui'), 120);
    taper(b.dataset.c);
  });
}
window.addEventListener('keydown', e => { // clavier d'ordinateur
  if (ecran !== 'code') return;
  const c = e.key === 'Backspace' ? '<' : /^[a-z]$/i.test(e.key) ? e.key.toUpperCase() : null;
  const b = c && menuEl.querySelector(`.zr-clavier button[data-c="${c}"]`);
  if (b) b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
});

function connecte() {
  if (['creer', 'code', 'attente', 'duo', 'titre'].indexOf(ecran) < 0) return;
  fermer();
  ZR.son.ambiance('soir');
  // l'hote : js/reseau.js lance la partie. L'invite : le monde arrive par la synchro.
}
ZR.on('connecte', connecte);
ZR.on('deconnecte', d => {
  if (d && d.quitte && d.role === 'invite') { annonce('L’autre est parti', 'danger'); setTimeout(titre, 2400); return; }
  // invite sans hote : son monde est fige pendant que la liaison reessaie. On lui laisse une porte de sortie.
  if (d && d.role === 'invite') { if (!ecran) { menu({ titre: 'Liaison perdue', texte: 'On essaie de retrouver l’autre…', boutons: [{ t: 'Quitter', fn: () => { if (ZR.net) ZR.net.quitter(); titre(); } }] }); perdu = true; } return; }
  if (!ecran) annonce('L’autre ne répond plus', 'danger');
});
let perdu = false;
ZR.on('connecte', () => { if (perdu) { perdu = false; fermer(); } });

Object.assign(ZR.ui, {
  but, annonce, progres, compteur, bruit, sacVoir, menu, fermer, titre, demarrerSeul, attendreReprise,
  vie: () => { }, ressource: () => { }, heure: () => { }, // lus directement dans ST et ZR.run
  maj,
});
Object.defineProperty(ZR.ui, 'ecran', { configurable: true, get: () => ecran });
})();
