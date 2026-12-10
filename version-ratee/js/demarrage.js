// Zombie route — démarrage : charge les images puis ouvre le titre (ou une scène directe pour les essais).
"use strict";
(function () {
  const Q = ZR.Q, barre = document.querySelector("#chargement i");
  window.addEventListener("error", (e) => { (window.__erreurs = window.__erreurs || []).push(String(e.message)); });
  ZR.moteur.chargerImages((p) => { if (barre) barre.style.width = Math.round(p * 100) + "%"; }).then(() => {
    document.getElementById("chargement").classList.add("fini");
    ZR.manuel = Q.has("manuel");           // essais : le temps n'avance que par ZR.avancer()
    const net = Q.get("net"), sc = Q.get("sc");
    if (net === "local") ZR.reseauLocal(Q.get("role") || "hote", Q.get("salon"));
    ZR.moteur.nouveauMonde({ heure: 21 });
    if (ZR.hote) {
      if (sc) {                              // ?sc=etape&p={...} : directement dans une scène, partie neuve
        ZR.partie.nouvelle({ graine: +(Q.get("graine") || 12345) });
        if (Q.has("heure")) ZR.run.heure = +Q.get("heure");
        const p = Q.get("p") ? JSON.parse(Q.get("p")) : { graine: ZR.run.graine, type: ZR.run.noeud.type, nom: ZR.run.noeud.nom, danger: 1, km: 600, heure: ZR.run.heure };
        ZR.aller(sc, p);
      } else ZR.aller("titre");
    }
    ZR.demarrerBoucle();
    ZR.pret = true;
  });
})();
