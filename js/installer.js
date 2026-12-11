// L'APPLI COMME LE JARDIN : ouvert dans Chrome / Safari sans etre installe, un ecran plein « Installe Zombie route »
// (une fois par visite). Installe, le jeu s'ouvre depuis son icone en plein ecran, en paysage, sans aucune barre.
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
  var Z = window.__zrInstaller = { installee: INSTALLEE, montre: false, fermer: function () {} };
  if (INSTALLEE || !(IOS || ANDROID) || !web) return;
  if (Q.has('fidele') || Q.has('vitrine') || Q.has('ici')) return;
  try { if (sessionStorage.getItem('zr-ici') === '1') return; } catch (e) { }

  var css = document.createElement('style');
  css.textContent = [
    '#zr-ecran-installer { position: fixed; inset: 0; z-index: 99999; display: flex; align-items: center; justify-content: center; box-sizing: border-box;',
    '  padding: max(10px, env(safe-area-inset-top)) max(10px, env(safe-area-inset-right)) max(10px, env(safe-area-inset-bottom)) max(10px, env(safe-area-inset-left));',
    '  background: radial-gradient(ellipse at 50% 60%, #1a2232 0%, #0b0f17 58%, #05070b 100%); font-family: system-ui, -apple-system, "Segoe UI", sans-serif;',
    '  -webkit-user-select: none; user-select: none; touch-action: manipulation; color: #e9dfca; }',
    '#zr-ecran-installer .zi-carte { width: min(520px, 94vw); max-height: 100%; overflow: hidden; box-sizing: border-box; padding: 14px 18px 12px; border-radius: 18px;',
    '  background: rgba(16,21,31,.96); box-shadow: 0 0 0 1px rgba(233,223,202,.14) inset, 0 14px 40px rgba(0,0,0,.6); }',
    '#zr-ecran-installer .zi-tete { display: flex; align-items: center; gap: 13px; }',
    '#zr-ecran-installer .zi-tete img { width: 58px; height: 58px; border-radius: 14px; flex: none; box-shadow: 0 2px 8px rgba(0,0,0,.5); }',
    '#zr-ecran-installer h2 { margin: 0; font: 900 21px/1.1 "Avenir Next Condensed", "Roboto Condensed", "Arial Narrow", sans-serif-condensed, system-ui, sans-serif; letter-spacing: .02em; }',
    '#zr-ecran-installer h2 b { color: #c9533f; font-weight: inherit; }',
    '#zr-ecran-installer .zi-sous { margin: 3px 0 0; font-size: 13.5px; line-height: 1.3; color: #b9ab98; }',
    '#zr-ecran-installer ol { margin: 10px 0 2px; padding: 0; list-style: none; counter-reset: e; }',
    '#zr-ecran-installer li { counter-increment: e; position: relative; padding: 4px 0 4px 34px; font-size: 15px; line-height: 1.3; }',
    '#zr-ecran-installer li::before { content: counter(e); position: absolute; left: 0; top: 3px; width: 24px; height: 24px; border-radius: 50%;',
    '  background: #c9533f; color: #fff; font-weight: 900; font-size: 14px; display: flex; align-items: center; justify-content: center; }',
    '#zr-ecran-installer li small { display: block; font-size: 12.5px; color: #9c8f7f; }',
    '#zr-ecran-installer b.k { color: #fff; }',
    '#zr-ecran-installer .zi-boutons { display: flex; flex-wrap: wrap; gap: 10px; justify-content: center; align-items: center; margin-top: 8px; }',
    '#zr-ecran-installer button { font: inherit; border: 0; cursor: pointer; -webkit-tap-highlight-color: transparent; }',
    '#zr-ecran-installer .zi-ok { font-weight: 900; font-size: 17px; color: #fff; padding: 11px 22px; border-radius: 14px;',
    '  background: linear-gradient(#d4604b, #a83c2b); box-shadow: 0 4px 0 #6e2418; }',
    '#zr-ecran-installer .zi-ok:active { transform: translateY(3px); box-shadow: 0 1px 0 #6e2418; }',
    '#zr-ecran-installer .zi-ici { background: none; color: #b9ab98; text-decoration: underline; font-size: 14px; padding: 8px; }',
    '#zr-ecran-installer .zi-fleche { position: fixed; left: 50%; bottom: calc(6px + env(safe-area-inset-bottom)); transform: translateX(-50%);',
    '  background: #e9dfca; color: #10151f; font-weight: 800; font-size: 14px; padding: 6px 14px; border-radius: 999px; white-space: nowrap;',
    '  box-shadow: 0 3px 10px rgba(0,0,0,.5); animation: ziFleche 1.4s ease-in-out infinite; }',
    '@keyframes ziFleche { 50% { transform: translate(-50%, 5px); } }'
  ].join('\n');
  document.head.appendChild(css);

  var ecran = null;
  function invite() { return window.__zrInstall || null; }
  function fermer() {
    if (!ecran) return;
    ecran.remove(); ecran = null; Z.montre = false;
    try { sessionStorage.setItem('zr-ici', '1'); } catch (e) { }
  }
  Z.fermer = fermer;
  function majBouton() {
    if (!ecran) return;
    var b = ecran.querySelector('.zi-ok'), ol = ecran.querySelector('ol');
    var i = !!invite();
    if (b) b.style.display = i ? '' : 'none';
    if (ol) ol.style.display = i ? 'none' : '';
  }
  // l'offre d'installation de Chrome (gardee dans window.__zrInstall par index.html)
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); window.__zrInstall = e; majBouton(); });
  window.addEventListener('appinstalled', function () { window.__zrInstall = null; fermer(); });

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

  function montrer() {
    var chromeIOS = IOS && /CriOS|FxiOS|EdgiOS/.test(ua);
    var etapes, fleche = '';
    if (IOS) {
      etapes = chromeIOS
        ? '<li>Touche le bouton <b class="k">Partager</b> (en haut, à côté de l’adresse).</li>' +
          '<li>Choisis <b class="k">« Sur l’écran d’accueil »</b>.</li>' +
          '<li>Touche <b class="k">Ajouter</b>, puis ouvre Zombie route depuis sa nouvelle icône.</li>'
        : '<li>Touche le bouton <b class="k">Partager</b> en bas (le carré avec une flèche ; sur iOS 26 : d’abord <b class="k">⋯</b>).</li>' +
          '<li>Choisis <b class="k">« Sur l’écran d’accueil »</b>.</li>' +
          '<li>Touche <b class="k">Ajouter</b>, puis ouvre Zombie route depuis sa nouvelle icône.</li>';
      if (!chromeIOS) fleche = '<div class="zi-fleche">Le bouton Partager est en bas ↓</div>';
    } else {
      etapes = '<li>Touche le menu <b class="k">⋮</b> en haut à droite.' +
               '<small>Ouvert depuis Nova (barre avec une croix ✕) : choisis d’abord « Ouvrir dans Chrome », puis encore ⋮.</small></li>' +
               '<li>Choisis <b class="k">« Installer l’application »</b> (ou « Ajouter à l’écran d’accueil »).</li>' +
               '<li>Ouvre Zombie route depuis sa nouvelle icône : plein écran, sans barre.</li>';
    }
    ecran = document.createElement('div');
    ecran.id = 'zr-ecran-installer';
    ecran.innerHTML =
      '<div class="zi-carte">' +
        '<div class="zi-tete"><img src="icones/icone-192.png" alt="">' +
          '<div><h2>Installe <b>Zombie route</b> sur ton téléphone</h2>' +
          '<p class="zi-sous">Il s’ouvrira en plein écran et en paysage, comme une vraie appli, sans barre ' + (IOS ? 'de Safari' : 'du navigateur') + '.</p></div></div>' +
        '<ol>' + etapes + '</ol>' +
        '<div class="zi-boutons">' +
          (ANDROID ? '<button class="zi-ok" data-sans-plein style="display:none">Installer l’appli</button>' : '') +
          '<button class="zi-ici">Jouer ici pour cette fois</button>' +
        '</div>' +
      '</div>' + fleche;
    document.body.appendChild(ecran);
    Z.montre = Z.vu = true;
    ecran.querySelector('.zi-ici').addEventListener('click', function (e) { e.stopPropagation(); fermer(); if (ANDROID) pleinEcran(); });
    var ok = ecran.querySelector('.zi-ok');
    if (ok) ok.addEventListener('click', function (e) {
      e.stopPropagation();
      var i = invite(); if (!i) return;
      window.__zrInstall = null;
      try {
        i.prompt();
        if (i.userChoice) i.userChoice.then(function (r) { if (r && r.outcome === 'accepted') fermer(); else majBouton(); }, majBouton);
      } catch (err) { majBouton(); }
    });
    majBouton();
  }
  if (document.body) montrer(); else document.addEventListener('DOMContentLoaded', montrer);
})();
