// Zombie route — contenu du roguelite : atouts, lieux, événements de route, déblocages, exploits.
"use strict";

// atouts par joueur (effets à pied codés par l'agent zombies ; « costaud » appliqué par partie.js)
ZR.ATOUTS = {
  batte:      { nom: "Batte cloutée",   icone: "🏏", texte: "Frappe large qui repousse tout ce qui approche.", genre: "arme" },
  machette:   { nom: "Machette",        icone: "🔪", texte: "Tes coups font deux fois plus de dégâts.", genre: "arme" },
  pompe:      { nom: "Fusil à pompe",   icone: "💥", texte: "Balaie toute la rue. Vacarme énorme, 1 munition le tir.", genre: "feu", donne: { munitions: 6 } },
  arbalete:   { nom: "Arbalète",        icone: "🏹", texte: "Abat de loin sans un bruit. 1 munition le tir.", genre: "feu", donne: { munitions: 6 } },
  silencieux: { nom: "Pas de loup",     icone: "🤫", texte: "Tes pas et tes coups s'entendent beaucoup moins.", genre: "ruse" },
  sprint:     { nom: "Jambes de lièvre", icone: "👟", texte: "Tu cours 22 % plus vite. Qu'ils essaient.", genre: "corps" },
  costaud:    { nom: "Cuir épais",      icone: "🛡️", texte: "40 points de vie en plus, tout de suite.", genre: "corps" },
  secouriste: { nom: "Secouriste",      icone: "⛑️", texte: "Tu relèves ton ami deux fois plus vite, et mieux.", genre: "duo" },
  fouineur:   { nom: "Doigts de pie",   icone: "🔦", texte: "Tu fouilles deux fois plus vite et trouves plus.", genre: "ruse" },
  vampire:    { nom: "Rage de vivre",   icone: "🩸", texte: "Chaque Cendreux abattu te rend 4 points de vie.", genre: "corps" },
  artificier: { nom: "Artificier",      icone: "🍾", texte: "Bouton C : cocktail incendiaire (coûte 1 leurre).", genre: "arme", donne: { leurres: 2 } },
  duo:        { nom: "Dos à dos",       icone: "🤝", texte: "Près de ton ami : coups 30 % plus forts et vie qui remonte.", genre: "duo" },
  adrenaline: { nom: "Dernier souffle", icone: "⚡", texte: "Presque mort, tu deviens plus rapide et plus féroce.", genre: "corps" },
};

// les lieux de la carte : ce qu'on y trouve guide le vote
ZR.LIEUX = {
  station:  { genre: "Station-service", icone: "⛽", trouve: ["essence", "pieces"], img: "objets_0",
    noms: ["Station des Trois Pins", "Les Pompes de la Veuve", "Relais du Pendu", "Au Dernier Plein", "Station Brûle-Gorge"] },
  garage:   { genre: "Casse auto", icone: "🔧", trouve: ["pieces", "essence"], img: "objets_6",
    noms: ["Casse Morvan", "Garage des Frères Sel", "La Ferraille de Noé", "L'Atelier du Borgne"] },
  superette:{ genre: "Supérette", icone: "🛒", trouve: ["vivres", "leurres"], img: "d_etageres_0",
    noms: ["Le Comptoir Vide", "Supérette des Brumes", "Épicerie Lantier", "Les Rayons Gris"] },
  village:  { genre: "Village", icone: "🏘️", trouve: ["vivres", "planches", "munitions"], img: "objets_4",
    noms: ["Saint-Orme-les-Cendres", "Val-Mourant", "Les Cloches Muettes", "Grisecombe"] },
  hopital:  { genre: "Hôpital", icone: "🏥", trouve: ["soins", "vivres"], img: "butin_3",
    noms: ["Clinique Sainte-Ada", "Hospice des Saules", "Dispensaire du Gouffre"] },
  barrage:  { genre: "Barrage militaire", icone: "🚧", trouve: ["munitions", "pieces", "essence"], img: "objets_1",
    noms: ["Barrage du Colonel", "Péage des Pendus", "Pont des Sacrifiés"] },
  ferme:    { genre: "Ferme", icone: "🌾", trouve: ["vivres", "planches"], img: "objets_3",
    noms: ["Ferme aux Corbeaux", "Silo Mathurin", "Les Étables Noires"] },
  marina:   { genre: "Port fluvial", icone: "⚓", trouve: ["essence", "planches", "pieces"], img: "objets_2",
    noms: ["Port-aux-Noyés", "L'Anse des Mâts Brisés", "La Cale du Héron"] },
  bac:      { genre: "Destination", icone: "⛴️", trouve: [], img: "toits_1", noms: ["Le Dernier Bac"] },
};
ZR.RESSOURCES = {
  essence: { icone: "⛽", nom: "essence" }, pieces: { icone: "⚙️", nom: "pièces" }, vivres: { icone: "🥫", nom: "vivres" },
  munitions: { icone: "🔫", nom: "munitions" }, planches: { icone: "🪵", nom: "planches" }, leurres: { icone: "🧨", nom: "leurres" },
  soins: { icone: "✚", nom: "soins" },
};

// déblocages achetés avec les souvenirs, gardés entre les runs
ZR.DEBLOCAGES = [
  { id: "reveil",  cout: 12, icone: "⏰", nom: "Vieux réveil",       texte: "Départ : +3 leurres. Il sonne très, très fort." },
  { id: "moto",    cout: 20, icone: "🏍️", nom: "Partir en side-car", texte: "Fonce, arrive avant la nuit. Petit coffre.", veh: "moto" },
  { id: "vivres",  cout: 35, icone: "🎒", nom: "Gros sacs",          texte: "Départ : +4 vivres, +6 munitions, +2 planches." },
  { id: "caisse",  cout: 50, icone: "🧰", nom: "Caisse à outils",    texte: "Départ : +12 pièces. Une amélioration d'entrée." },
  { id: "van",     cout: 70, icone: "🚐", nom: "La camionnette",      texte: "Solide, grand coffre, mais elle boit.", veh: "van" },
  { id: "trouvailles", cout: 80, icone: "🗺️", nom: "Vieilles cartes", texte: "Ouvre 3 rencontres rares sur la route." },
  { id: "instinct", cout: 110, icone: "🧠", nom: "Instinct",          texte: "Chacun choisit un atout avant le premier trajet." },
  { id: "glacier", cout: 160, icone: "🍦", nom: "Camion de glaces",   texte: "Blindé de crème. Sa musique attire tout. Évidemment.", veh: "glacier" },
];

// premières fois : un gros bonus de souvenirs, pour qu'une run perdue fasse quand même avancer
ZR.EXPLOITS = [
  { id: "depart", nom: "Premier voyage", gain: 12, si: () => true },
  { id: "etape1", nom: "Premier lieu fouillé", gain: 8, si: (r) => r.etape >= 1 },
  { id: "nuit1", nom: "Première nuit survécue", gain: 12, si: (r) => r.stats.nuits >= 1 },
  { id: "tueur", nom: "30 Cendreux en une run", gain: 10, si: (r) => r.stats.tues >= 30 },
  { id: "releve", nom: "Je te laisse pas là", gain: 8, si: (r) => r.stats.releves >= 1 },
  { id: "quai", nom: "Le quai en vue", gain: 15, si: (r) => r.etape >= 4 },
  { id: "sel", nom: "Les Salines !", gain: 30, si: (r, v) => v },
  { id: "equipe", nom: "Équipés jusqu'aux dents", gain: 12, si: (r) => r.veh.ameliorations.length >= 3 },
  { id: "chant", nom: "Au volant du camion qui chante", gain: 10, si: (r) => r.veh.type === "glacier" && r.etape >= 1 },
  { id: "epaisse", nom: "Traversée sous la cendre épaisse", gain: 40, si: (r, v) => v && r.dur },
];

// ------------------------------------------------------------ événements de route
// Un choix peut avoir : prix (payé d'avance), si(r) (visible seulement si), atout (réservé à une équipe qui a cet atout).
// r.drapeaux retient ce qu'on a fait : certaines rencontres reviennent plus tard dans la même run.
// h = outils fournis par partie.js : gain(res, n) · pv(j, n) · pvTous(n) · veh(n) · carburant(n) · heure(n) · atout(j) · vehicule(type) · tues(n) · chance(p) · qui()
const motorise = (r) => ["break", "van", "moto", "glacier"].includes(r.veh.type);
const lent = (r) => r.veh.type === "pied" || r.veh.type === "velo";

ZR.EVENEMENTS = [
  { id: "colporteur", icone: "🛒", img: "objets_8", titre: "Le colporteur",
    texte: "Un vieux pousse un caddie au milieu de la route. « Tout se paie. Même ici. »",
    choix: [
      { txt: "Trousse de soins", prix: { pieces: 4 }, effet: (r, h) => { h.pvTous(60); return "Il vous recoud sans se laver les mains. Ça marche."; } },
      { txt: "Deux bidons", prix: { pieces: 6 }, effet: (r, h) => { h.gain("essence", 2); return "Ça sent un peu le pastis, mais ça brûle."; } },
      { txt: "La boîte mystère", prix: { pieces: 3 }, effet: (r, h) => { if (h.chance(0.6)) { h.atout(h.qui()); return "Dans la boîte : exactement ce qu'il vous fallait."; } h.gain("leurres", 1); return "Un réveil qui sonne. Un seul. Merci."; } },
      { txt: "Passer son chemin", effet: () => "Il vous regarde partir sans cligner." },
    ] },
  { id: "moto", icone: "🏍️", img: "d_voitures_3", titre: "Les clés dessus", si: (r) => r.veh.type !== "moto",
    texte: "Une moto couchée dans le fossé, le réservoir plein. Son propriétaire n'est pas loin. Enfin, une partie.",
    choix: [
      { txt: "Prendre la moto", detail: "Plus rapide, petit coffre", effet: (r, h) => { h.vehicule("moto"); return "Deux sur la selle. Personne ne vous rattrapera."; } },
      { txt: "Siphonner le réservoir", detail: "De l'essence", effet: (r, h) => { h.gain("essence", 2); return "Un goût dans la bouche pour trois jours."; } },
      { txt: "Fouiller les sacoches", detail: "Au hasard", effet: (r, h) => { h.gain("munitions", 5); h.gain("pieces", 3); return "Des cartouches et de la ferraille."; } },
    ] },
  { id: "crue", icone: "🛶", img: "objets_3", titre: "La route sous l'eau", si: (r) => r.veh.type !== "barque",
    texte: "La rivière a avalé la route. Une barque à moteur cogne contre un panneau.",
    choix: [
      { txt: "Prendre la barque", detail: "On laisse le véhicule", effet: (r, h) => { h.vehicule("barque"); h.gain("vivres", 2); return "Silencieuse, l'eau. Presque reposante. Des conserves au fond."; } },
      { txt: "Forcer le gué", detail: "Ça passe ou ça casse", effet: (r, h) => { if (h.chance(0.55)) { h.heure(-0.6); return "L'eau au ras des vitres… et vous êtes de l'autre côté !"; } h.veh(-35); h.gain("vivres", -2); return "Noyé jusqu'au volant. Les provisions flottent loin."; } },
      { txt: "Faire le grand tour", detail: "Du temps et de l'essence", effet: (r, h) => { h.heure(1.5); h.carburant(-15); return "Quarante kilomètres de chemins défoncés."; } },
    ] },
  { id: "lou", icone: "🎒", img: "d_survivant_7", titre: "La gamine au sac trop grand",
    texte: "Elle a douze ans, un couteau, et elle ne bouge pas du milieu de la route. « Vous avez à manger ? »",
    choix: [
      { txt: "Partager", prix: { vivres: 2 }, effet: (r, h) => { r.drapeaux.lou = true; h.atout(h.qui()); h.gain("munitions", 4); return "Elle mange, puis vous apprend un truc qu'elle n'aurait pas dû connaître."; } },
      { txt: "L'emmener un bout", detail: "Elle connaît les raccourcis", effet: (r, h) => { r.drapeaux.lou = true; h.heure(-1); h.gain("vivres", -1); return "« Gauche. Non, l'autre gauche. » Une heure de gagnée."; } },
      { txt: "Passer sans la regarder", effet: (r, h) => { h.gain("pieces", -2); return "Plus tard, vous comptez : il manque des pièces."; } },
    ] },
  { id: "chevre", icone: "🐐", img: "objets_7", titre: "Oh non. Une chèvre.",
    texte: "Elle est montée à l'arrière pendant que vous regardiez la carte. Elle mange la carte.",
    choix: [
      { txt: "La chasser", effet: (r, h) => { h.gain("vivres", -1); h.pv(h.qui(), -8); return "Coup de corne, puis elle repart avec un paquet de biscuits."; } },
      { txt: "La garder comme sirène", detail: "Elle hurle très fort", effet: (r, h) => { h.gain("leurres", 3); h.gain("vivres", -1); return "Posée au loin, elle crie. Tous les Cendreux accourent. Arme redoutable."; } },
      { txt: "Négocier", detail: "Avec une chèvre", effet: (r, h) => { if (h.chance(0.5)) { h.gain("pieces", 7); return "Elle recrache une alliance en or et trois boulons. Respect."; } h.pvTous(-6); return "Les négociations échouent. Violemment."; } },
    ] },
  { id: "klaxon", icone: "📢", img: "d_voitures_1", titre: "Le klaxon est coincé", si: motorise,
    texte: "TUUUUUUUUUUT. En pleine forêt. Les arbres commencent à bouger.",
    choix: [
      { txt: "Arracher les fils", detail: "Le véhicule prend cher", effet: (r, h) => { h.veh(-18); return "Silence. Et une odeur de plastique brûlé."; } },
      { txt: "Foncer en klaxonnant", detail: "On écrase tout", effet: (r, h) => { h.tues(h.entier(7, 12)); h.veh(-22); h.heure(-0.5); h.gain("pieces", 4); return "La plus belle course de votre vie. Le pare-brise s'en souviendra."; } },
      { txt: "Fuir à pied et revenir", detail: "Du temps, des bleus", effet: (r, h) => { h.heure(1.5); h.pvTous(-10); return "Une heure dans un fossé, à attendre que la batterie meure."; } },
    ] },
  { id: "pause", icone: "🌳", img: "d_cyc_zf4_1", titre: "Pause pipi",
    texte: "L'un de vous revient du buisson en courant. Sans chaussure. Pas seul.",
    choix: [
      { txt: "L'attendre, portière ouverte", effet: (r, h) => { h.pv(h.qui(), -18); h.tues(3); return "Il plonge à l'intérieur. Trois Cendreux restent sur le bitume."; } },
      { txt: "Lancer un leurre", prix: { leurres: 1 }, effet: (r, h) => { h.gain("pieces", 2); return "Ils partent tous vers le bruit. On récupère même la chaussure."; } },
      { txt: "Se battre à deux", detail: "Risqué, payant", effet: (r, h) => { h.pvTous(-14); h.tues(6); h.gain("munitions", 3); h.gain("pieces", 3); return "Dos à dos dans les orties. Leurs poches n'étaient pas vides."; } },
    ] },
  { id: "distributeur", icone: "🥤", img: "d_etageres_3", titre: "Il est encore allumé",
    texte: "Un distributeur brille seul au bord de la route. Plein. Qui l'alimente ?",
    choix: [
      { txt: "Le secouer", detail: "Gros lot possible", effet: (r, h) => { if (h.chance(0.65)) { h.gain("vivres", 4); return "Avalanche de barres chocolatées périmées. Merveilleux."; } h.pv(h.qui(), -25); h.gain("vivres", 1); return "Il bascule. Sur un pied. Une seule barre tombe."; } },
      { txt: "Casser la vitre", effet: (r, h) => { h.gain("vivres", 2); h.pvTous(-5); return "Deux paquets et quelques coupures."; } },
      { txt: "Voler la batterie", effet: (r, h) => { h.gain("pieces", 6); return "La lumière s'éteint. Quelque part, quelqu'un râle."; } },
    ] },
  { id: "convoi", icone: "🪖", img: "objets_1", titre: "Le convoi figé",
    texte: "Quatre camions militaires, portes ouvertes. Aucun corps. C'est ça qui inquiète.",
    choix: [
      { txt: "Fouiller les camions", detail: "Gros butin, gros danger", effet: (r, h) => { h.gain("munitions", 10); h.gain("pieces", 5); if (h.chance(0.55)) { h.pvTous(-22); h.tues(5); return "Les soldats étaient sous les bâches. Ils ont faim."; } return "Personne. Les caisses sont à vous."; } },
      { txt: "Siphonner et filer", effet: (r, h) => { h.gain("essence", 2); return "Du gasoil propre. Vous partez sans demander votre reste."; } },
      { txt: "Prendre des tôles", detail: "Répare le véhicule", si: motorise, effet: (r, h) => { h.veh(40); h.heure(0.8); return "Rivetées à la va-vite, mais ça tiendra."; } },
    ] },
  { id: "horde", icone: "🧟", img: "d_cyc_zf4_0", titre: "La horde traverse",
    texte: "Des centaines de Cendreux coupent la route, lentement, en silence. Ils ne vous ont pas vus.",
    choix: [
      { txt: "Couper le moteur. Ne plus respirer.", detail: "On perd du temps", effet: (r, h) => { h.heure(1.8); return "Deux heures. L'un d'eux a collé son front à la vitre. Puis il est parti."; } },
      { txt: "Foncer dans le tas", detail: "Le véhicule va souffrir", effet: (r, h) => { h.tues(h.entier(9, 16)); h.veh(-32); h.pvTous(-6); return "Un bruit que vous n'oublierez pas. Mais vous êtes passés."; } },
      { txt: "Les envoyer ailleurs", prix: { leurres: 1 }, effet: (r, h) => { h.gain("pieces", 3); return "La horde entière pivote d'un seul bloc. La route est à vous."; } },
    ] },
  { id: "pont", icone: "🌉", img: "bord_7", titre: "Le pont grince",
    texte: "Il manque la moitié des planches. En dessous, c'est très loin.",
    choix: [
      { txt: "À fond, les yeux fermés", detail: "Une heure gagnée ?", effet: (r, h) => { if (h.chance(0.6)) { h.heure(-1); return "Le pont s'effondre DERRIÈRE vous. Hurlements de joie."; } h.veh(-30); h.gain("essence", -1); h.gain("planches", -2); return "Une roue dans le vide. Le coffre s'ouvre. Adieu, bidon."; } },
      { txt: "Poser des planches", prix: { planches: 2 }, effet: (r, h) => { h.gain("pieces", 4); return "Travail propre. Et il y avait un sac coincé sous le tablier."; } },
      { txt: "Chercher un autre passage", effet: (r, h) => { h.heure(1.2); h.carburant(-10); return "Un long détour par les marais."; } },
    ] },
  { id: "radio", icone: "📻", img: "butin_2", titre: "Une voix sur les ondes",
    texte: "« …ici le bac. On part avec ou sans vous. J'ai laissé du matériel sous le château d'eau… »",
    choix: [
      { txt: "Chercher la cache", detail: "Un détour utile", effet: (r, h) => { h.heure(1); h.gain("pieces", 7); h.gain("vivres", 2); return "La voix disait vrai. Il reste des gens bien."; } },
      { txt: "Prendre les piles et rouler", effet: (r, h) => { h.gain("leurres", 2); return "Une radio qui grésille fait un très bon leurre."; } },
    ] },
  { id: "cheminee", icone: "🏚️", img: "toits_0", titre: "Une cheminée qui fume",
    texte: "Une maison isolée, une lumière, une odeur de soupe.",
    choix: [
      { txt: "Frapper à la porte", detail: "Soupe… ou piège", effet: (r, h) => { if (h.chance(0.6)) { h.pvTous(100); return "Une vieille dame, une soupe brûlante, aucune question. Vous repartez entiers."; } h.pvTous(-18); h.gain("vivres", -1); return "La soupe, c'était l'appât. Vous sortez par la fenêtre."; } },
      { txt: "Piller la remise", effet: (r, h) => { h.gain("planches", 3); h.gain("vivres", 1); return "Des planches, des clous et un bocal de cornichons."; } },
      { txt: "Continuer", effet: () => "Certaines lumières ne sont pas pour vous." },
    ] },
  { id: "noce", icone: "💒", img: "d_cyc_zf4_2", titre: "La noce",
    texte: "Une salle des fêtes. Des Cendreux en robe et en costume tournent encore sur la piste.",
    choix: [
      { txt: "Voler la pièce montée", effet: (r, h) => { h.gain("vivres", 4); h.pv(h.qui(), -14); return "La mariée n'a pas apprécié. Le gâteau, lui, est excellent. Enfin, comestible."; } },
      { txt: "Rafler les cadeaux", prix: { leurres: 1 }, effet: (r, h) => { h.gain("pieces", 10); return "Vous lancez la danse des canards. Personne ne résiste. Les cadeaux sont à vous."; } },
      { txt: "Les laisser danser", effet: (r, h) => { h.pvTous(8); return "Vous les regardez un moment. Ça fait du bien, bizarrement."; } },
    ] },
  { id: "file", icone: "🚗", img: "d_voitures_4", titre: "Le bouchon éternel",
    texte: "Trois kilomètres de voitures mortes. Les coffres sont fermés.",
    choix: [
      { txt: "Siphonner à la chaîne", detail: "Gare aux alarmes", effet: (r, h) => { h.gain("essence", 3); if (h.chance(0.4)) { h.pvTous(-16); return "WIIIOU WIIIOU. Il fallait que ce soit celle-là. Fuite générale."; } return "Trois bidons pleins, pas un bruit."; } },
      { txt: "Démonter des pièces", detail: "Prend du temps", effet: (r, h) => { h.heure(1); h.gain("pieces", 9); return "Alternateurs, courroies, boulons : un trésor."; } },
      { txt: "Slalomer sans s'arrêter", effet: (r, h) => { h.heure(-0.4); return "Pas un regard en arrière."; } },
    ] },
  { id: "mecano", icone: "🔧", img: "objets_5", titre: "Des jambes sous un camion", si: motorise,
    texte: "« Tends-moi la clé de douze ! » Un mécano vivant, et de bonne humeur.",
    choix: [
      { txt: "Le nourrir contre une révision", prix: { vivres: 2 }, effet: (r, h) => { h.veh(200); h.carburant(30); return "Comme neuf. Il refuse de partir avec vous : « J'ai un camion à finir. »"; } },
      { txt: "Lui acheter des pièces", prix: { vivres: 1 }, effet: (r, h) => { h.gain("pieces", 6); return "Troc honnête."; } },
      { txt: "Lui piquer sa caisse à outils", effet: (r, h) => { h.gain("pieces", 8); h.veh(-15); return "Il court vite pour un mécano. Et il vise bien avec une clé de douze."; } },
    ] },
  { id: "cendre", icone: "🌫️", img: "taches_6", titre: "Le nuage de spores",
    texte: "Un mur gris avance sur la plaine. Il luit un peu.",
    choix: [
      { txt: "Retenir son souffle et foncer", effet: (r, h) => { h.pvTous(-15); return "Vous toussez gris pendant une heure."; } },
      { txt: "Attendre qu'il passe", effet: (r, h) => { h.heure(2); return "Le jour file pendant que la cendre retombe."; } },
      { txt: "Colmater les ouvertures", prix: { planches: 2 }, effet: (r, h) => { h.pvTous(5); return "Pas un grain n'entre. Vous faites même une sieste."; } },
    ] },
  { id: "occasion", icone: "🚙", img: "d_voitures_0", titre: "Elle démarre !", si: lent, priorite: true,
    texte: "Un vieux break rouge sous une bâche. La batterie tousse, puis le moteur prend.",
    choix: [
      { txt: "Mettre de l'essence et partir", prix: { essence: 1 }, effet: (r, h) => { h.vehicule("break"); return "Des sièges. Un toit. Vous en pleureriez."; } },
      { txt: "Pousser et espérer", detail: "Une chance sur deux", effet: (r, h) => { if (h.chance(0.5)) { h.vehicule("break"); h.carburant(-40); return "Il repart au bout de la pente. Réservoir presque vide, mais il roule."; } h.heure(1.2); h.gain("pieces", 4); return "Non. Mais ses pièces valent quelque chose."; } },
    ] },
  { id: "tandem", icone: "🚲", img: "objets_5", titre: "Deux vélos", si: (r) => r.veh.type === "pied", priorite: true,
    texte: "Deux vélos roses appuyés contre une borne. Des sonnettes. Un panier.",
    choix: [
      { txt: "En selle", detail: "Plus vite qu'à pied", effet: (r, h) => { h.vehicule("velo"); return "Interdiction absolue de toucher aux sonnettes."; } },
      { txt: "Vider le panier et marcher", effet: (r, h) => { h.gain("vivres", 2); return "Des abricots secs."; } },
    ] },

  { id: "peage", icone: "🪓", img: "objets_1", titre: "Le péage des Corbeaux",
    texte: "Une chaîne en travers, quatre types masqués, des plumes noires. « Ici, on paie. En conserves ou en dents. »",
    choix: [
      { txt: "Payer en conserves", prix: { vivres: 3 }, effet: (r, h) => { h.gain("essence", 1); return "Ils baissent la chaîne et vous offrent un bidon. Des brigands, mais polis."; } },
      { txt: "Foncer dans la chaîne", detail: "Elle est épaisse", effet: (r, h) => { if (h.chance(0.55)) { h.heure(-0.3); h.gain("pieces", 6); return "La chaîne casse, leur caisse tombe sur votre capot. Merci pour tout."; } h.veh(-34); h.pvTous(-12); return "La chaîne ne casse pas. Le pare-chocs, si."; } },
      { txt: "Montrer le fusil à pompe", atout: "pompe", effet: (r, h) => { h.gain("pieces", 12); h.gain("vivres", 2); return "Le péage change de sens. C'est eux qui paient."; } },
      { txt: "Faire demi-tour", detail: "Long détour", effet: (r, h) => { h.heure(1.4); h.carburant(-12); return "Leurs rires vous suivent sur un kilomètre."; } },
    ] },
  { id: "mordu", icone: "🩹", img: "d_survivant_11", titre: "L'homme au bras bandé",
    texte: "Il est assis sur la glissière. Il vous montre la morsure, puis son sac. « J'en ai pour une heure. Prenez tout. »",
    choix: [
      { txt: "Rester avec lui jusqu'au bout", detail: "Du temps. Il a des choses à dire.", effet: (r, h) => { h.heure(1.3); h.atout(h.qui()); h.gain("munitions", 3); return "Il vous apprend comment il a tenu deux cents jours. Puis vous faites ce qu'il faut."; } },
      { txt: "Prendre le sac et partir", effet: (r, h) => { h.gain("vivres", 3); h.gain("munitions", 5); h.gain("pieces", 3); return "Dans le sac, une photo. Personne n'en parle pendant des kilomètres."; } },
      { txt: "Couper le bras à temps", atout: "machette", effet: (r, h) => { h.gain("vivres", 3); h.gain("pieces", 10); h.atout(h.qui()); return "Il hurle, puis il vous remercie. Il vous donne tout ce qu'il a de la main qui reste."; } },
      { txt: "Ne pas ralentir", effet: () => "Dans le rétroviseur, il lève la main. Longtemps." },
    ] },
  { id: "chien", icone: "🐕", img: "d_voitures_4", titre: "Un chien sur un toit", si: (r) => !r.drapeaux.chien,
    texte: "Trois Cendreux tournent autour d'une voiture. Dessus, un chien à trois pattes vous regarde, très calme.",
    choix: [
      { txt: "Le sauver", detail: "Quelques morsures pour vous", effet: (r, h) => { r.drapeaux.chien = true; h.pv(h.qui(), -14); h.tues(3); return "Il monte devant. À votre place. Il s'appelle Caporal, c'est sur le collier."; } },
      { txt: "L'attirer avec une conserve", prix: { vivres: 1 }, effet: (r, h) => { r.drapeaux.chien = true; return "Il saute par-dessus les trois Cendreux comme s'ils n'existaient pas. Vous avez un chien."; } },
      { txt: "Pas une bouche de plus", effet: () => "Il vous suit des yeux. Il avait l'air gentil." },
    ] },
  { id: "caporal", icone: "🐕", img: "objets_7", titre: "Caporal grogne", si: (r) => r.drapeaux.chien && !r.drapeaux.caporal, priorite: true,
    texte: "Le chien fixe un tas de sacs poubelle au bord de la route et refuse que vous passiez.",
    choix: [
      { txt: "Le laisser chercher", effet: (r, h) => { r.drapeaux.caporal = true; h.gain("pieces", 9); h.gain("vivres", 3); h.gain("munitions", 4); return "Sous les sacs : la réserve d'un prévoyant. Bon chien. TRÈS bon chien."; } },
      { txt: "Reculer doucement", effet: (r, h) => { r.drapeaux.caporal = true; h.pvTous(10); h.heure(-0.3); return "Les sacs se mettent à bouger. Vous êtes déjà loin. Il vous a sauvé la peau."; } },
    ] },
  { id: "lou2", icone: "🎒", img: "d_survivant_7", titre: "La gamine, encore", si: (r) => r.drapeaux.lou && !r.drapeaux.lou2, priorite: true,
    texte: "Un feu rouge de détresse sur un pont. C'est elle. « Je vous attendais. Ils ont miné la suite. »",
    choix: [
      { txt: "La suivre", detail: "Elle vous doit bien ça", effet: (r, h) => { r.drapeaux.lou2 = true; h.heure(-1.2); h.atout(0); h.atout(1); return "Un passage sous la voie ferrée, sa cachette, et un cadeau pour chacun. Elle ne veut pas venir."; } },
      { txt: "Lui laisser des vivres", prix: { vivres: 2 }, effet: (r, h) => { r.drapeaux.lou2 = true; h.gain("leurres", 3); h.gain("pieces", 8); h.pvTous(10); return "Elle vous serre très vite, comme pour que ça ne compte pas."; } },
    ] },
  { id: "ambulance", icone: "🚑", img: "d_voitures_5", titre: "Le gyrophare tourne",
    texte: "Une ambulance en travers, gyrophare allumé. Quelque chose cogne à l'intérieur, régulièrement.",
    choix: [
      { txt: "Ouvrir les portes", detail: "Des soins. Ou lui.", effet: (r, h) => { if (h.chance(0.6)) { h.pvTous(100); return "C'était un défibrillateur détraqué. Des soins pour six mois."; } h.pvTous(-22); h.tues(1); h.gain("vivres", 2); return "L'ambulancier. Toujours en service. Il mord."; } },
      { txt: "Ouvrir, l'un frappe, l'autre soigne", atout: "secouriste", effet: (r, h) => { h.pvTous(100); h.gain("pieces", 5); h.tues(1); return "Geste parfait. Vous repartez recousus."; } },
      { txt: "Voler le gyrophare", effet: (r, h) => { h.gain("leurres", 2); h.gain("pieces", 3); return "Posé au bout d'une rue, il fera danser tout le quartier."; } },
    ] },
  { id: "pileface", icone: "🪙", img: "objets_6", titre: "Pile ou face",
    texte: "Un homme en smoking, seul à une table pliante, au milieu de rien. « Une partie ? Le monde n'a plus que ça. »",
    choix: [
      { txt: "Miser des pièces", prix: { pieces: 6 }, effet: (r, h) => { if (h.chance(0.5)) { h.gain("pieces", 18); return "PILE. Il paie rubis sur l'ongle, ravi de perdre."; } return "Face. Il empoche, salue, et ne dit plus rien."; } },
      { txt: "Miser des conserves", prix: { vivres: 2 }, effet: (r, h) => { if (h.chance(0.5)) { h.gain("essence", 3); h.gain("vivres", 3); return "PILE. Trois bidons sortent de sous la nappe."; } return "Face. Il mange vos raviolis devant vous, à la petite cuillère."; } },
      { txt: "Retourner la table", effet: (r, h) => { if (h.chance(0.5)) { h.gain("pieces", 10); return "Il y avait tout son magot dessous. Il pleure un peu."; } h.pvTous(-20); return "Il avait des amis. Ils étaient sous la table."; } },
    ] },
  { id: "chorale", icone: "⛪", img: "d_cyc_zf4_3", titre: "La chorale",
    texte: "Des voix dans une église. Ce sont des Cendreux. Ils chantent, à peu près juste.",
    choix: [
      { txt: "Vider le tronc pendant le refrain", detail: "Ne pas éternuer", effet: (r, h) => { if (h.chance(0.65)) { h.gain("pieces", 11); return "Pas un couac. Amen."; } h.pvTous(-18); h.gain("pieces", 4); h.tues(4); return "Atchoum. La chorale entière se retourne, outrée."; } },
      { txt: "Sonner les cloches et filer", detail: "Toute la région vient ici", effet: (r, h) => { h.heure(-0.7); h.tues(2); return "Ils convergent tous vers l'église. La route devant vous est déserte."; } },
      { txt: "Écouter jusqu'à la fin", effet: (r, h) => { h.heure(0.8); h.pvTous(15); return "Vous n'aviez pas entendu de musique depuis un an."; } },
    ] },

  // ------- débloqués par « Vieilles cartes »
  { id: "cirque", icone: "🎪", img: "objets_4", titre: "Le camion de glaces", rare: true, si: (r) => r.veh.type !== "glacier",
    texte: "Sous un chapiteau effondré, un camion de glaces. Sa petite musique démarre toute seule.",
    choix: [
      { txt: "Le prendre. Évidemment.", effet: (r, h) => { h.vehicule("glacier"); h.gain("vivres", 3); return "Blindé, spacieux, et il chante. Les Cendreux adorent."; } },
      { txt: "Vider le congélateur", effet: (r, h) => { h.gain("vivres", 5); return "Tout a fondu, mais les cônes sont intacts."; } },
    ] },
  { id: "bunker", icone: "🕳️", img: "objets_2", titre: "La trappe sous la mousse", rare: true,
    texte: "Un anneau de fer au milieu d'un pré. Quelqu'un s'était préparé.",
    choix: [
      { txt: "Descendre", detail: "Un atout pour chacun", effet: (r, h) => { h.atout(0); h.atout(1); h.heure(1); return "Un râtelier entier. Merci, inconnu prévoyant."; } },
      { txt: "Remplir les sacs en vitesse", effet: (r, h) => { h.gain("vivres", 3); h.gain("munitions", 8); h.gain("leurres", 2); return "Les sacs débordent."; } },
    ] },
  { id: "avion", icone: "✈️", img: "toits_1", titre: "L'avion-cargo", rare: true,
    texte: "Il s'est posé dans un champ de maïs, sur le ventre. La soute est entrouverte.",
    choix: [
      { txt: "Explorer la soute", detail: "Énorme butin", effet: (r, h) => { h.gain("pieces", 12); h.gain("essence", 2); h.gain("munitions", 6); h.pvTous(-10); return "Le pilote était toujours aux commandes. Il a fallu discuter."; } },
      { txt: "Vider les ailes", effet: (r, h) => { h.gain("essence", 4); return "Du kérosène. Le moteur n'a jamais été aussi heureux."; } },
    ] },
];
