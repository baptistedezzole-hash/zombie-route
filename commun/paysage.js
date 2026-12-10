/* Paysage force : si l'ecran est en portrait (rotation auto coupee), tout le jeu est tourne de 90 degres
   et s'affiche en paysage. Le jeu voit une fenetre paysage (innerWidth > innerHeight) et des
   coordonnees tactiles deja converties : joysticks et boutons restent justes.
   A charger AVANT le script du jeu. Si le plein ecran + verrouillage paysage reussit, la rotation s'eteint seule. */
(function () {
  'use strict';
  if (window.__paysage) return;
  var W0 = Object.getOwnPropertyDescriptor(window, 'innerWidth') || Object.getOwnPropertyDescriptor(Window.prototype, 'innerWidth');
  var H0 = Object.getOwnPropertyDescriptor(window, 'innerHeight') || Object.getOwnPropertyDescriptor(Window.prototype, 'innerHeight');
  if (!W0 || !H0 || !W0.get || !H0.get) return;
  var vraiW = function () { return W0.get.call(window); }, vraiH = function () { return H0.get.call(window); };
  var P = window.__paysage = { tourne: false, W: vraiW(), H: vraiH() };

  function maj() {
    var w = vraiW(), h = vraiH();
    P.W = w; P.H = h; P.tourne = h > w;
    var b = document.body, r = document.documentElement;
    if (!b) return;
    var s = b.style;
    if (P.tourne) {
      s.setProperty('position', 'fixed', 'important');
      s.setProperty('left', '0', 'important');
      s.setProperty('top', '0', 'important');
      s.setProperty('width', h + 'px', 'important');
      s.setProperty('height', w + 'px', 'important');
      s.setProperty('transform-origin', '0 0', 'important');
      s.setProperty('transform', 'translateX(' + w + 'px) rotate(90deg)', 'important');
      s.setProperty('overflow', 'hidden', 'important');
      r.style.setProperty('overflow', 'hidden', 'important');
      r.classList.add('paysage-force');
    } else {
      ['position', 'left', 'top', 'width', 'height', 'transform-origin', 'transform', 'overflow'].forEach(function (p) { s.removeProperty(p); });
      r.style.removeProperty('overflow');
      r.classList.remove('paysage-force');
    }
  }

  // le jeu voit la fenetre en paysage
  Object.defineProperty(window, 'innerWidth', { configurable: true, get: function () { return P.tourne ? vraiH() : vraiW(); } });
  Object.defineProperty(window, 'innerHeight', { configurable: true, get: function () { return P.tourne ? vraiW() : vraiH(); } });

  // coordonnees ecran (sx, sy) -> jeu (x = sy, y = largeurReelle - sx)
  function enrober(proto, nx, ny) {
    if (!proto) return;
    var dx = Object.getOwnPropertyDescriptor(proto, nx), dy = Object.getOwnPropertyDescriptor(proto, ny);
    if (!dx || !dy || !dx.get || !dy.get) return;
    Object.defineProperty(proto, nx, { configurable: true, enumerable: dx.enumerable, get: function () { return P.tourne ? dy.get.call(this) : dx.get.call(this); } });
    Object.defineProperty(proto, ny, { configurable: true, enumerable: dy.enumerable, get: function () { return P.tourne ? P.W - dx.get.call(this) : dy.get.call(this); } });
  }
  var ME = window.MouseEvent && MouseEvent.prototype, TO = window.Touch && Touch.prototype;
  enrober(ME, 'clientX', 'clientY'); enrober(ME, 'pageX', 'pageY'); enrober(ME, 'x', 'y'); enrober(ME, 'screenX', 'screenY');
  enrober(TO, 'clientX', 'clientY'); enrober(TO, 'pageX', 'pageY'); enrober(TO, 'screenX', 'screenY');
  if (ME) {
    var mx = Object.getOwnPropertyDescriptor(ME, 'movementX'), my = Object.getOwnPropertyDescriptor(ME, 'movementY');
    if (mx && my && mx.get && my.get) {
      Object.defineProperty(ME, 'movementX', { configurable: true, enumerable: mx.enumerable, get: function () { return P.tourne ? my.get.call(this) : mx.get.call(this); } });
      Object.defineProperty(ME, 'movementY', { configurable: true, enumerable: my.enumerable, get: function () { return P.tourne ? -mx.get.call(this) : my.get.call(this); } });
    }
  }

  maj();
  if (!document.body) document.addEventListener('DOMContentLoaded', maj);
  // ecoute posee avant celle du jeu : le jeu lit deja les bonnes dimensions
  window.addEventListener('resize', maj);
  if (window.visualViewport) visualViewport.addEventListener('resize', function () { var t = P.tourne, w = P.W; maj(); if (t !== P.tourne || w !== P.W) window.dispatchEvent(new Event('resize')); });
  if (screen.orientation && screen.orientation.addEventListener) screen.orientation.addEventListener('change', function () { setTimeout(function () { window.dispatchEvent(new Event('resize')); }, 60); });
})();
