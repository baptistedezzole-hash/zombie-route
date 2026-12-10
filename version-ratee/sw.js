// Zombie route — service worker (appli installée).
// Version publiée : VERSION et la liste « fichiers.json » sont écrites par outils/publier.py.
//  - le code (html, js, css, json) est mis en cache à l'installation, dans un cache propre à la VERSION ;
//  - les images : cache partagé entre versions, rempli en fond (ensuite le jeu seul marche sans réseau) ;
//    un fichier modifié change d'empreinte et se retélécharge seul ;
//  - nouvelle publication = nouveau sw.js : le téléphone l'installe tout seul, appli.js recharge hors partie.
// En développement (VERSION « dev ») : réseau d'abord.
"use strict";
const VERSION = "dev";
const CODE = "zr-code-" + VERSION, MEDIAS = "zr-medias";
const SOCLE = ["hors-ligne.html", "appli/icone-192.png"];
let LISTE = null;   // { version, fichiers: { "chemin": "empreinte" } }

const portee = () => self.registration.scope;
const abs = (p) => new URL(p, portee()).href;
function chemin(url) { const u = new URL(url); const s = new URL(portee()).pathname; return u.pathname.startsWith(s) ? decodeURIComponent(u.pathname.slice(s.length)) : null; }
const estCode = (p) => /\.(html|js|css|json|txt)$/i.test(p);
const cleMedia = (p, h) => abs(p) + "?h=" + h;

async function lireListe() {
  if (LISTE || VERSION === "dev") return LISTE;
  try { const c = await caches.open(CODE); const r = await c.match(abs("fichiers.json")); if (r) LISTE = await r.json(); } catch (e) {}
  return LISTE;
}

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CODE);
    if (VERSION === "dev") {
      await Promise.all(SOCLE.map((u) => c.add(u).catch(() => {})));
      return self.skipWaiting();
    }
    const r = await fetch(abs("fichiers.json") + "?v=" + VERSION, { cache: "reload" });
    if (!r.ok) throw new Error("liste");
    const liste = await r.clone().json();
    await c.put(abs("fichiers.json"), r);
    const code = Object.keys(liste.fichiers).filter(estCode);
    // tout le code doit arriver, sinon l'ancienne version reste en place (jamais un jeu à moitié à jour)
    // « ?v= » : le serveur de GitHub garde les fichiers 10 minutes, on ne veut pas ceux d'avant
    await Promise.all(code.map(async (p) => { const x = await fetch(abs(p) + "?v=" + VERSION, { cache: "reload" }); if (!x.ok) throw new Error(p); await c.put(abs(p), x); }));
    const m = await caches.open(MEDIAS);
    await Promise.all(SOCLE.filter((p) => !estCode(p) && liste.fichiers[p]).map(async (p) => {
      const k = cleMedia(p, liste.fichiers[p]);
      if (!(await m.match(k))) { const x = await fetch(abs(p), { cache: "reload" }); if (x.ok) await m.put(k, x); }
    }));
    LISTE = liste;
    return self.skipWaiting();
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    const ks = await caches.keys();
    await Promise.all(ks.filter((k) => k.startsWith("zr-") && k !== CODE && k !== MEDIAS).map((k) => caches.delete(k)));
    await self.clients.claim();
    remplir();   // en fond, sans bloquer
  })());
});

// images : téléchargées en fond, puis gardées (ménage des empreintes qui ne servent plus)
let remplissage = null;
function remplir() {
  if (remplissage) return remplissage;
  remplissage = (async () => {
    const liste = await lireListe(); if (!liste) return;
    const m = await caches.open(MEDIAS);
    const medias = Object.entries(liste.fichiers).filter(([p]) => !estCode(p));
    const voulues = new Set(medias.map(([p, h]) => cleMedia(p, h)));
    for (const req of await m.keys()) if (!voulues.has(req.url)) await m.delete(req);
    for (const [p, h] of medias) {
      const k = cleMedia(p, h);
      if (await m.match(k)) continue;
      // « default » : l'image que la page vient de charger sort du cache du navigateur, pas une deuxième fois de la 4G
      try { const x = await fetch(abs(p)); if (x.ok) await m.put(k, x); } catch (e) { break; }
    }
  })().finally(() => { remplissage = null; });
  return remplissage;
}
self.addEventListener("message", (e) => { if (e.data === "remplir") e.waitUntil(remplir()); });

function horsLigne() {
  return caches.match(abs("hors-ligne.html"))
    .then((r) => r || new Response("<h1>Pas de réseau.</h1>", { headers: { "Content-Type": "text/html; charset=utf-8" } }));
}

async function servirPublie(req, p) {
  const liste = await lireListe();
  if (!liste) return null;
  if (p === "") p = "index.html";
  const h = liste.fichiers[p];
  if (!h) return null;
  if (estCode(p)) {
    const r = await caches.match(abs(p), { cacheName: CODE, ignoreSearch: true });
    return r || fetch(req);
  }
  const m = await caches.open(MEDIAS);
  const k = cleMedia(p, h);
  const r = await m.match(k);
  if (r) return r;
  const x = await fetch(req);
  if (x.ok) m.put(k, x.clone()).catch(() => {});
  return x;
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;   // relais du jeu à deux : réseau pur
  if (req.headers.get("range")) return;
  if (VERSION !== "dev") {
    const p = chemin(req.url);
    if (p === null) return;
    e.respondWith(servirPublie(req, p).then((r) => r || fetch(req)).catch(() => (req.mode === "navigate" ? horsLigne() : Response.error())));
    return;
  }
  e.respondWith(fetch(req).then((r) => {
    if (r.ok && r.type === "basic") { const copie = r.clone(); caches.open(CODE).then((c) => c.put(req, copie)).catch(() => {}); }
    return r;
  }).catch(() => caches.match(req).then((r) => r || (req.mode === "navigate" ? horsLigne() : Response.error()))));
});
