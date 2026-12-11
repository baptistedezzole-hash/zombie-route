// Zombie route : service worker. RESEAU D'ABORD (une republication arrive tout de suite), le cache sert si le reseau manque.
// outils/publier.py remplace VERSION a chaque publication : l'ancien cache est alors jete.
'use strict';
const VERSION = '20261211-034937-5e029296';
const CACHE = 'zr-v2-' + VERSION;
const FICHIERS = ["./", "index.html", "manifest.json", "vendor/LICENSE-three.txt", "vendor/three.global.js", "assets/pack.js", "assets/perso_pack.js", "js/noyau.js", "jeu.js", "js/sons.js", "js/hud.js", "js/zombies.js", "js/nuit.js", "js/vehicule.js", "js/route.js", "js/lieux.js", "js/partie.js", "js/relais.js", "js/reseau.js", "js/appli.js", "icones/icone-192.png", "icones/apple-touch-icon.png", "style.css", "css/hud.css", "css/partie.css", "css/vehicule.css", "css/nuit.css", "commun/paysage.js", "js/installer.js", "icones/icone-512.png", "icones/icone-masque-512.png"];

self.addEventListener('install', e => {
  self.skipWaiting();
  // remplissage tolerant : un fichier qui manque n'empeche rien
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(FICHIERS.map(f => c.add(f).catch(() => { })))));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    // on ne jette que NOS vieux caches (d'autres jeux partagent la meme adresse)
    .then(l => Promise.all(l.filter(k => k.startsWith('zr-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== self.location.origin || r.headers.get('range')) return; // le jeu a deux passe ailleurs
  const page = r.mode === 'navigate';
  const cle = u.origin + u.pathname; // ?seul, ?appli=1... : le meme fichier
  // GitHub garde les fichiers 10 minutes : « no-cache » = on demande s'ils ont change (reponse 304 sinon, sans re-telecharger)
  e.respondWith(fetch(r.url, { cache: 'no-cache', credentials: 'same-origin' }).then(rep => {
    if (rep.ok) { const copie = rep.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(cle, copie)).catch(() => { })); return rep; }
    return caches.match(cle).then(c => c || rep);
  }).catch(() => caches.match(cle).then(c => c || (page ? caches.match(new URL('index.html', self.registration.scope).href) : null)).then(c => c || Response.error())));
});
