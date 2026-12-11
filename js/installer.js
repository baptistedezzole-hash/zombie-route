// L'APPLI COMME LE JARDIN : ouvert dans Chrome / Safari sans etre installe, un ecran plein « Installe Zombie route »
// (une fois par visite) + un bouton « Installer l'appli » TOUJOURS present sur l'ecran titre (js/appli.js).
// Installe, le jeu s'ouvre depuis son icone en plein ecran, en paysage, sans aucune barre.
// Chrome ne donne son invite (beforeinstallprompt) qu'apres un peu d'usage, jamais dans un onglet ouvert par une appli
// (Nova tel), et plus du tout une fois refusee : le bouton reste donc visible et, sans invite, ouvre un petit guide (⋮).
// Charge TOT (avant les 17 Mo de dessins) : l'ecran apparait pendant le chargement.
(function () {
  'use strict';
  var ua = navigator.userAgent || '';
  var IOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var ANDROID = /Android/i.test(ua);
  var Q = new URLSearchParams(location.search);
  var mq = function (m) { try { return matchMedia('(display-mode: ' + m + ')').matches; } catch (e) { return false; } };
  var enPlein = function () { return !!(document.fullscreenElement || document.webkitFullscreenElement); };
  var INSTALLEE = !!navigator.standalone || mq('standalone') || mq('minimal-ui') || (mq('fullscreen') && !enPlein());
  document.documentElement.classList.toggle('appli', INSTALLEE);
  var web = /^https?:$/.test(location.protocol);
  var Z = window.__zrInstaller = { installee: INSTALLEE, montre: false, possible: false, fermer: function () {}, installer: function () {}, guide: function () {} };
  if (INSTALLEE || !(IOS || ANDROID) || !web) return;
  if (Q.has('fidele') || Q.has('vitrine')) return;
  Z.possible = true; // le titre montre le bouton
  // onglet ouvert par une autre appli (Nova tel = onglet Chrome par-dessus Nova, avec une croix) : on ne le sait pas
  // toujours ; android-app:// en referer le dit, et js/appli.js le note quand le plein ecran y est refuse.
  Z.ongletAppli = ANDROID && /^android-app:\/\//.test(document.referrer || '');

  var css = document.createElement('style');
  css.textContent = [
    '#zr-ecran-installer, #zr-guide { position: fixed; inset: 0; z-index: 99999; display: flex; align-items: center; justify-content: center; box-sizing: border-box;',
    '  padding: max(10px, env(safe-area-inset-top)) max(10px, env(safe-area-inset-right)) max(10px, env(safe-area-inset-bottom)) max(10px, env(safe-area-inset-left));',
    '  background: radial-gradient(ellipse at 50% 60%, #1a2232 0%, #0b0f17 58%, #05070b 100%); font-family: system-ui, -apple-system, "Segoe UI", sans-serif;',
    '  -webkit-user-select: none; user-select: none; touch-action: manipulation; color: #e9dfca; }',
    '#zr-guide { z-index: 100000; background: rgba(5,7,11,.93); }',
    '.zi-carte { width: min(520px, 94vw); max-height: 100%; overflow: hidden; box-sizing: border-box; padding: 14px 18px 12px; border-radius: 18px;',
    '  background: rgba(16,21,31,.97); box-shadow: 0 0 0 1px rgba(233,223,202,.14) inset, 0 14px 40px rgba(0,0,0,.6); }',
    '.zi-tete { display: flex; align-items: center; gap: 13px; }',
    '.zi-tete img { width: 58px; height: 58px; border-radius: 14px; flex: none; box-shadow: 0 2px 8px rgba(0,0,0,.5); }',
    '.zi-carte h2 { margin: 0; font: 900 21px/1.1 "Avenir Next Condensed", "Roboto Condensed", "Arial Narrow", sans-serif-condensed, system-ui, sans-serif; letter-spacing: .02em; }',
    '.zi-carte h2 b { color: #c9533f; font-weight: inherit; }',
    '.zi-sous { margin: 3px 0 0; font-size: 13.5px; line-height: 1.3; color: #b9ab98; }',
    '.zi-carte ol { margin: 10px 0 2px; padding: 0; list-style: none; counter-reset: e; }',
    '.zi-carte li { counter-increment: e; position: relative; padding: 4px 0 4px 34px; font-size: 15px; line-height: 1.3; }',
    '.zi-carte li::before { content: counter(e); position: absolute; left: 0; top: 3px; width: 24px; height: 24px; border-radius: 50%;',
    '  background: #c9533f; color: #fff; font-weight: 900; font-size: 14px; display: flex; align-items: center; justify-content: center; }',
    '.zi-carte li small { display: block; font-size: 12.5px; color: #9c8f7f; }',
    '.zi-carte b.k { color: #fff; }',
    '.zi-nova { margin: 10px 0 0; padding: 7px 10px; border-radius: 10px; font-size: 13.5px; line-height: 1.3; background: rgba(201,83,63,.16); box-shadow: 0 0 0 1px rgba(201,83,63,.45) inset; }',
    '.zi-boutons { display: flex; flex-wrap: wrap; gap: 10px; justify-content: center; align-items: center; margin-top: 10px; }',
    '.zi-carte button { font: inherit; border: 0; cursor: pointer; -webkit-tap-highlight-color: transparent; }',
    '.zi-ok { font-weight: 900; font-size: 17px; color: #fff; padding: 11px 22px; border-radius: 14px;',
    '  background: linear-gradient(#d4604b, #a83c2b); box-shadow: 0 4px 0 #6e2418; }',
    '.zi-ok:active { transform: translateY(3px); box-shadow: 0 1px 0 #6e2418; }',
    '.zi-ici { background: none; color: #b9ab98; text-decoration: underline; font-size: 14px; padding: 8px; }',
    '.zi-fleche { position: fixed; left: 50%; bottom: calc(6px + env(safe-area-inset-bottom)); transform: translateX(-50%);',
    '  background: #e9dfca; color: #10151f; font-weight: 800; font-size: 14px; padding: 6px 14px; border-radius: 999px; white-space: nowrap;',
    '  box-shadow: 0 3px 10px rgba(0,0,0,.5); animation: ziFleche 1.4s ease-in-out infinite; }',
    '.zi-fleche.haut { left: auto; bottom: auto; top: calc(4px + env(safe-area-inset-top)); right: calc(6px + env(safe-area-inset-right)); transform: none; animation-name: ziFlecheH; }',
    '@keyframes ziFleche { 50% { transform: translate(-50%, 5px); } }',
    '@keyframes ziFlecheH { 50% { transform: translate(3px, -4px); } }'
  ].join('\n');
  document.head.appendChild(css);

  // les ecrans vont dans <html> (pas <body>) : si commun/paysage.js tourne le jeu (telephone tenu en portrait),
  // le guide reste droit et ses fleches montrent le vrai haut / bas de l'ecran.
  var racine = function () { return document.documentElement; };
  var ecran = null, guideEl = null;
  function invite() { return window.__zrInstall || null; }
  function fermer() {
    if (!ecran) return;
    ecran.remove(); ecran = null; Z.montre = false;
    try { sessionStorage.setItem('zr-ici', '1'); } catch (e) { }
  }
  Z.fermer = fermer;
  function avertir() { try { window.dispatchEvent(new Event('zr-installer')); } catch (e) { } } // le titre se met a jour
  // l'offre d'installation de Chrome (gardee dans window.__zrInstall, aussi par index.html)
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); window.__zrInstall = e; avertir(); });
  window.addEventListener('appinstalled', function () { window.__zrInstall = null; Z.faite = true; fermer(); fermerGuide(); avertir(); });

  // « Jouer ici » : plein ecran tout de suite (le toucher le permet) et paysage
  function pleinEcran() {
    var d = document.documentElement, f = d.requestFullscreen || d.webkitRequestFullscreen;
    if (!f || enPlein()) return;
    try {
      var p = f.call(d, { navigationUI: 'hide' });
      var verrou = function () { try { var o = screen.orientation; if (o && o.lock) { var q = o.lock('landscape'); if (q && q.catch) q.catch(function () { }); } } catch (e) { } };
      if (p && p.then) p.then(verrou, function () { }); else setTimeout(verrou, 400);
    } catch (e) { }
  }

  function etapesIOS() {
    var chromeIOS = /CriOS|FxiOS|EdgiOS/.test(ua);
    return chromeIOS
      ? '<li>Touche le bouton <b class="k">Partager</b> (en haut, à côté de l’adresse).</li>' +
        '<li>Choisis <b class="k">« Sur l’écran d’accueil »</b>.</li>' +
        '<li>Touche <b class="k">Ajouter</b>, puis ouvre Zombie route depuis sa nouvelle icône.</li>'
      : '<li>Touche le bouton <b class="k">Partager</b> en bas (le carré avec une flèche ; sur iOS 26 : d’abord <b class="k">⋯</b>).</li>' +
        '<li>Choisis <b class="k">« Sur l’écran d’accueil »</b>.</li>' +
        '<li>Touche <b class="k">Ajouter</b>, puis ouvre Zombie route depuis sa nouvelle icône.</li>';
  }
  var flecheIOS = function () { return /CriOS|FxiOS|EdgiOS/.test(ua) ? '' : '<div class="zi-fleche">Le bouton Partager est en bas ↓</div>'; };

  // ---------------------------------------------------------------- le guide (pas d'invite de Chrome sous la main)
  function fermerGuide() { if (guideEl) { guideEl.remove(); guideEl = null; } }
  function guide() {
    fermerGuide();
    // en plein ecran, la barre de Chrome (et son ⋮) est cachee : on la rend
    if (ANDROID && enPlein()) { try { (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) { } }
    var etapes, fleche, avant = '';
    if (IOS) { etapes = etapesIOS(); fleche = flecheIOS(); }
    else {
      var nova = Z.ongletAppli;
      etapes = (nova ? '<li>Touche <b class="k">⋮</b> en haut à droite, puis <b class="k">« Ouvrir dans Chrome »</b>.</li>' : '') +
        '<li>Touche le menu <b class="k">⋮</b> en haut à droite' + (nova ? ' (dans Chrome)' : '') + '.</li>' +
        '<li>Choisis <b class="k">« Ajouter à l’écran d’accueil »</b> (ou <b class="k">« Installer l’application »</b>), puis <b class="k">Installer</b> (pas « Créer un raccourci »).</li>' +
        '<li>Ouvre Zombie route depuis sa nouvelle icône : plein écran, sans barre.</li>';
      if (!nova) avant = '<p class="zi-nova">Ouvert depuis Nova (une croix <b class="k">✕</b> en haut à gauche) ? D’abord <b class="k">⋮</b> &gt; <b class="k">« Ouvrir dans Chrome »</b>.</p>';
      fleche = '<div class="zi-fleche haut">⋮ est ici ↗</div>';
    }
    guideEl = document.createElement('div');
    guideEl.id = 'zr-guide';
    guideEl.setAttribute('data-sans-plein', ''); // js/appli.js : un toucher ici ne repasse pas en plein ecran
    guideEl.innerHTML =
      '<div class="zi-carte">' +
        '<div class="zi-tete"><img src="icones/icone-192.png" alt="">' +
          '<div><h2>Installer <b>Zombie route</b></h2>' +
          '<p class="zi-sous">Une icône sur ton écran d’accueil : le jeu s’ouvre en plein écran, comme une vraie appli.</p></div></div>' +
        avant + '<ol>' + etapes + '</ol>' +
        '<div class="zi-boutons"><button class="zi-ici zi-compris">Retour au jeu</button></div>' +
      '</div>' + fleche;
    racine().appendChild(guideEl);
    guideEl.querySelector('.zi-compris').addEventListener('click', function (e) { e.stopPropagation(); fermerGuide(); });
  }
  Z.guide = guide;

  // le bouton « Installer » (ecran d'installation et ecran titre) : l'invite de Chrome si on l'a, sinon le guide
  function installer() {
    var i = invite();
    if (!i) { guide(); return; }
    window.__zrInstall = null;
    try {
      i.prompt();
      if (i.userChoice) i.userChoice.then(function (r) { if (r && r.outcome === 'accepted') { Z.faite = true; fermer(); } avertir(); }, avertir);
    } catch (err) { guide(); }
    avertir();
  }
  Z.installer = installer;

  // ---------------------------------------------------------------- l'ecran d'installation (une fois par visite)
  if (Q.has('ici')) return;
  try { if (sessionStorage.getItem('zr-ici') === '1') return; } catch (e) { }
  function montrer() {
    var etapes = '', fleche = '', avant = '';
    if (IOS) { etapes = etapesIOS(); fleche = flecheIOS(); }
    else if (Z.ongletAppli) avant = '<p class="zi-nova">Tu es dans un onglet ouvert par Nova : <b class="k">⋮</b> &gt; <b class="k">« Ouvrir dans Chrome »</b> d’abord.</p>';
    ecran = document.createElement('div');
    ecran.id = 'zr-ecran-installer';
    ecran.setAttribute('data-sans-plein', '');
    ecran.innerHTML =
      '<div class="zi-carte">' +
        '<div class="zi-tete"><img src="icones/icone-192.png" alt="">' +
          '<div><h2>Installe <b>Zombie route</b> sur ton téléphone</h2>' +
          '<p class="zi-sous">Il s’ouvrira en plein écran et en paysage, comme une vraie appli, sans barre ' + (IOS ? 'de Safari' : 'du navigateur') + '.</p></div></div>' +
        avant + (etapes ? '<ol>' + etapes + '</ol>' : '') +
        '<div class="zi-boutons">' +
          (ANDROID ? '<button class="zi-ok">Installer l’appli</button>' : '') +
          '<button class="zi-ici">Jouer ici pour cette fois</button>' +
        '</div>' +
      '</div>' + fleche;
    racine().appendChild(ecran);
    Z.montre = Z.vu = true;
    ecran.querySelector('.zi-ici').addEventListener('click', function (e) { e.stopPropagation(); fermer(); if (ANDROID) pleinEcran(); });
    var ok = ecran.querySelector('.zi-ok');
    if (ok) ok.addEventListener('click', function (e) { e.stopPropagation(); installer(); });
  }
  if (document.body) montrer(); else document.addEventListener('DOMContentLoaded', montrer);
})();
