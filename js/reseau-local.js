// Transport d'essai entre deux onglets du même navigateur : ?net=local&role=hote (ou invite)&salon=XXXX
// Sert aux tests automatiques ; le vrai réseau (relais en ligne) est dans reseau.js.
// Mauvais réseau simulé : &perte=0.3 (30 % des messages disparaissent) et &retard=250 (jusqu'à 250 ms de retard, donc désordre).
"use strict";
ZR.reseauLocal = function (role, salon) {
  const c = new BroadcastChannel("zr-" + (salon || "TEST"));
  const autre = role === "hote" ? "invite" : "hote";
  const perte = +(ZR.Q.get("perte") || 0), retard = +(ZR.Q.get("retard") || 0);
  let ouvert = true;
  c.onmessage = (e) => { if (e.data && e.data.de === autre) ZR.recevoir(JSON.parse(e.data.m)); };
  ZR.role = role; ZR.moi = role === "hote" ? 0 : 1;
  ZR.net = {
    envoyer(m) {
      if (perte && Math.random() < perte) return;
      const paquet = { de: role, m: JSON.stringify(m) };
      if (retard) setTimeout(() => { if (ouvert) c.postMessage(paquet); }, Math.random() * retard);
      else if (ouvert) c.postMessage(paquet);
    },
    fermer() { ouvert = false; c.close(); },
  };
  if (role === "invite") { const h = setInterval(() => { if (ZR.numScene > 0) clearInterval(h); else if (ouvert) ZR.net && ZR.net.envoyer({ t: "arrivee" }); }, 300); }
};
