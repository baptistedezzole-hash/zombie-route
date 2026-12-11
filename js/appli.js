// L'APPLI SUR TELEPHONE : plein ecran sans barre de navigateur, paysage, ecran allume, installation, hors ligne.
// Charge en DERNIER : c'est lui qui ouvre l'ecran titre (ou la run directe avec ?seul).
(function () {
'use strict';
const ZR = window.ZR, Q = ZR.Q;
const ua = navigator.userAgent || '';
const IOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const ANDROID = /Android/i.test(ua);
const mq = m => { try { return window.matchMedia('(display-mode: ' + m + ')').matches; } catch (e) { return false; } };
const enPlein = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
// lance depuis l'icone de l'ecran d'accueil (pas de barre a masquer)
const INSTALLEE = !!navigator.standalone || mq('standalone') || (mq('fullscreen') && !enPlein());
// ouvert depuis une autre appli (onglet personnalise de Chrome)
const DEPUIS_APPLI = ANDROID && /^android-app:\/\//.test(document.referrer || '');
const web = /^https?:$/.test(location.protocol);

// ---------------------------------------------------------------- gestes du navigateur neutralises
document.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('selectstart', e => e.preventDefault());
document.addEventListener('dragstart', e => e.preventDefault());

// ---------------------------------------------------------------- plein ecran + paysage, a chaque toucher tant qu'on ne l'a pas
// (Chrome n'accepte la demande qu'au LEVER du doigt ; le socle la tente a l'appui, sans effet.)
let refuse = false, dernier = -1e9;
function verrouPaysage() { try { const o = screen.orientation; if (o && o.lock) { const p = o.lock('landscape'); if (p && p.catch) p.catch(() => { }); } } catch (e) { } }
function pleinEcran() {
  if (enPlein() || INSTALLEE) { if (ANDROID) verrouPaysage(); return; }
  const d = document.documentElement, f = d.requestFullscreen || d.webkitRequestFullscreen;
  if (!f) return;
  if (performance.now() - dernier < 900) return;
  dernier = performance.now();
  try {
    const p = f.call(d, { navigationUI: 'hide' });
    if (p && p.then) p.then(verrouPaysage, echec); else setTimeout(() => { if (enPlein()) verrouPaysage(); }, 400);
  } catch (e) { echec(); }
  if (ANDROID) setTimeout(() => { if (!enPlein()) echec(); }, 1200);
}
function echec() { if (!ANDROID || refuse || enPlein()) return; refuse = true; if (window.__zrInstaller) window.__zrInstaller.ongletAppli = true; majTitre(); } // refuse = onglet ouvert par une appli (Nova tel)
function toucher(e) {
  allumer();
  if (e.pointerType === 'mouse') return;
  if (e.target && e.target.closest && e.target.closest('[data-sans-plein]')) return; // installation : le geste doit lui rester
  pleinEcran();
}
window.addEventListener('pointerup', toucher, true);
window.addEventListener('click', e => { if (e.pointerType === 'touch') toucher(e); }, true);
window.addEventListener('touchend', toucher, true); // certains onglets (ouverts par une autre appli) ne donnent le droit qu'ici
// paysage.js se recale sur « resize » : on le redit quand le plein ecran change (certains telephones l'oublient)
function recaler() { [60, 350, 900].forEach(t => setTimeout(() => window.dispatchEvent(new Event('resize')), t)); }
document.addEventListener('fullscreenchange', () => { dernier = -1e9; if (enPlein()) refuse = false; recaler(); });
document.addEventListener('webkitfullscreenchange', recaler);

// ---------------------------------------------------------------- ecran toujours allume
let verrou = null, enCours = false;
function allumer() {
  if (verrou || enCours || document.hidden || !navigator.wakeLock) return;
  enCours = true;
  navigator.wakeLock.request('screen').then(v => { verrou = v; enCours = false; v.addEventListener('release', () => { verrou = null; }); }, () => { enCours = false; });
}
function retour() { if (document.hidden) return; allumer(); window.scrollTo(0, 0); recaler(); }
document.addEventListener('visibilitychange', retour);
window.addEventListener('pageshow', e => { if (e.persisted) retour(); });

// ---------------------------------------------------------------- installation
let invite = null;
window.__zrInstall && (invite = window.__zrInstall);
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); invite = e; majTitre(); });
window.addEventListener('appinstalled', () => { invite = null; window.__zrInstall = null; majTitre(); });
window.addEventListener('zr-installer', () => majTitre()); // invite arrivee / utilisee (js/installer.js)
if (DEPUIS_APPLI && window.__zrInstaller) window.__zrInstaller.ongletAppli = true;

if (web && 'serviceWorker' in navigator && !Q.has('fidele')) {
  // tout de suite (comme Jardin) : Chrome ne propose la VRAIE appli (WebAPK) qu'une fois le service worker en place
  navigator.serviceWorker.register('sw.js').catch(e => console.warn('[appli]', e.message));
}

// ---------------------------------------------------------------- ce que l'ecran titre affiche
let zone = null, icones = null;
const lire = k => { try { return localStorage.getItem(k); } catch (e) { return '1'; } };
const ecrire = k => { try { localStorage.setItem(k, '1'); } catch (e) { } };
let inviteIosOuverte = false;
function remplir(z, ICO) {
  zone = z; icones = ICO || icones;
  if (!zone) return;
  zone.innerHTML = '';
  const ajouter = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); const n = t.content.firstChild; zone.appendChild(n); return n; };
  const vuInstaller = (() => { try { return !!(window.__zrInstaller && window.__zrInstaller.vu) || sessionStorage.getItem('zr-ici') === '1'; } catch (e) { return false; } })(); // l'ecran d'installation (js/installer.js) l'a deja dit
  if (IOS && !INSTALLEE && !vuInstaller && (inviteIosOuverte || !lire('zr_invite_ios'))) { // une seule fois
    inviteIosOuverte = true; ecrire('zr_invite_ios');
    const n = ajouter(`<div class="zr-invite">${icones.partage}<span>Ajoute à l’écran d’accueil<br>pour jouer en plein écran</span><button aria-label="Fermer">×</button></div>`);
    n.querySelector('button').addEventListener('click', () => { inviteIosOuverte = false; n.remove(); });
  }
  // TOUJOURS la tant que le jeu n'est pas installe : l'invite de Chrome si elle est la, sinon le guide (js/installer.js)
  const Z = window.__zrInstaller;
  if (!INSTALLEE && Z && Z.possible && !Z.faite) {
    const b = ajouter('<button class="zr-installer" id="zr-installer" data-sans-plein><svg viewBox="0 0 24 24"><path d="M12 3v11m0 0-4.5-4.5M12 14l4.5-4.5M5 16v3h14v-3" class="o"/></svg>Installer l’appli</button>');
    b.addEventListener('click', e => { e.stopPropagation(); Z.installer(); });
  }
  // le plein ecran a ete refuse dans cette fenetre (onglet ouvert par une autre appli) : on propose Chrome
  if (ANDROID && !INSTALLEE && refuse && web && !enPlein()) {
    const b = ajouter('<button class="zr-discret" id="zr-chrome" data-sans-plein>Plein écran</button>');
    b.addEventListener('click', () => { location.href = lienChrome(); });
  }
}
function lienChrome() { return 'intent://' + location.host + location.pathname + location.search + '#Intent;scheme=' + location.protocol.slice(0, -1) + ';package=com.android.chrome;end'; }
function majTitre() { if (zone && zone.isConnected) remplir(zone); }

ZR.appli = { remplir, pleinEcran, lienChrome, ios: IOS, android: ANDROID, installee: INSTALLEE, depuisAppli: DEPUIS_APPLI };

// ---------------------------------------------------------------- demarrage
if (!Q.has('fidele') && !Q.has('vitrine') && ZR.ui.titre) {
  if (Q.has('seul')) ZR.ui.demarrerSeul();
  else if (!Q.has('net') && !(ZR.net && ZR.net.etat && ZR.net.etat !== 'seul')) ZR.ui.titre();
}
})();
