// NOYAU : la colle entre le prototype (jeu.js) et les modules. Charge AVANT jeu.js.
// Voir ARCHITECTURE.md. Ne contient aucune logique de jeu.
(function () {
'use strict';
const ZR = window.ZR = window.ZR || {};
const Q = ZR.Q = new URLSearchParams(location.search);

// ---------------------------------------------------------------- evenements locaux
const L = {};
ZR.on = (e, f) => { (L[e] = L[e] || []).push(f); };
ZR.emit = (e, a, b) => { const l = L[e]; if (l) for (const f of l) { try { f(a, b); } catch (err) { console.error('[' + e + ']', err && err.stack || err); } } };

// ---------------------------------------------------------------- roles
ZR.hote = true;   // celui qui simule le monde (solo = hote)
ZR.moi = 0;       // 0 = hote, 1 = invite
ZR.solo = true;   // aucun partenaire connecte
ZR.net = null;    // pose par js/reseau.js : { envoyer(msg), ... }
ZR.gele = false;  // true : un menu est ouvert, le joueur ne bouge pas

// ---------------------------------------------------------------- demandes (invite -> hote). En solo / hote : execute tout de suite.
const D = {};
ZR.surDemande = (t, f) => { D[t] = f; };
ZR.demande = (t, d) => { if (ZR.hote) ZR.recevoirDemande(t, d, ZR.moi); else if (ZR.net) ZR.net.envoyer({ k: 'd', t, d }); };
ZR.recevoirDemande = (t, d, j) => { if (D[t]) { try { D[t](d || {}, j); } catch (e) { console.error('[demande ' + t + ']', e.stack || e); } } };

// ---------------------------------------------------------------- effets (hote -> les deux telephones : son, annonce, degat, fondu...)
const EF = {};
ZR.surEffet = (t, f) => { (EF[t] = EF[t] || []).push(f); };
ZR.recevoirEffet = (t, d) => { for (const f of (EF[t] || [])) { try { f(d || {}); } catch (e) { console.error('[effet ' + t + ']', e.stack || e); } } };
ZR.effet = (t, d) => { ZR.recevoirEffet(t, d); if (ZR.hote && !ZR.solo && ZR.net) ZR.net.envoyer({ k: 'e', t, d }); };

// ---------------------------------------------------------------- synchro d'etat (l'hote ecrit, l'invite lit). Ordre d'enregistrement = ordre d'application.
const S = [];
ZR.synchro = (nom, o) => { S.push(Object.assign({ nom }, o)); };
ZR.photo = () => { const p = {}; for (const s of S) { const v = s.ecrire(); if (v !== undefined) p[s.nom] = v; } return p; };
ZR.appliquer = p => { for (const s of S) if (p[s.nom] !== undefined) { try { s.lire(p[s.nom]); } catch (e) { console.error('[synchro ' + s.nom + ']', e.stack || e); } } };

// ---------------------------------------------------------------- lieux (decors interchangeables) : ZR.lieux.nom = { construire(api, params), maj(dt, t, L) }
ZR.lieux = {};

// ---------------------------------------------------------------- bruit : tout ce qui fait du bruit passe par la
ZR.bruit = (x, z, force, source) => { if (ZR.hote) ZR.emit('bruit', { x, z, force, source }); else ZR.demande('bruit', { x, z, force, source }); };
ZR.surDemande('bruit', d => ZR.emit('bruit', d));

// ---------------------------------------------------------------- interface et sons : remplaces par js/hud.js et js/sons.js (bouchons ici)
const rien = () => { };
ZR.ui = { but: rien, vie: rien, ressource: rien, heure: rien, annonce: rien, progres: rien, menu: rien, fermer: rien, sacVoir: rien, bruit: rien };
ZR.son = { jouer: rien, ambiance: rien, moteur: rien };
})();
