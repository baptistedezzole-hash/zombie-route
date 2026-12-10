// RELAIS : les tuyaux entre les deux telephones (aucune logique de jeu, voir reseau.js).
// Deux transports avec la meme forme { pret(), envoyer(paquet, partout), relancer(force), fermer(), stats() } :
//  - mqtt  : petit client MQTT 3.1.1 par WebSocket securise, branche sur plusieurs relais publics gratuits a la fois
//            (si l'un tombe ou est bloque, les autres passent). Paquets compresses et chiffres (AES-GCM, cle tiree du code),
//            le sujet sur le relais est une longue empreinte du code : le code ne circule jamais en clair.
//  - local : BroadcastChannel entre deux pages du meme navigateur (essais), avec perte / retard simules (&perte=0.3&retard=200).
// Chaque paquet porte i (identifiant aleatoire de la page) et s (numero) : les doubles (un par relais) sont jetes ici.
(function () {
'use strict';
// dans l'ordre de confiance (mesure : les deux premiers livrent 20 messages/s en ~30 ms ; emqx jette au-dela de 10/s)
const RELAIS = [
  'wss://broker.hivemq.com:8884/mqtt',
  // port 443 (celui des sites web) : passe meme sur les reseaux qui bloquent les autres ports (4G, wifi d'ecole ou d'hotel)
  { url: 'wss://public.cloud.shiftr.io', user: 'public', pass: 'public' },
  'wss://broker.emqx.io:8084/mqtt',
  // dernier recours, souvent en panne : tente seulement si les autres ne suffisent pas
  { url: 'wss://test.mosquitto.org:8081/mqtt', secours: true },
];
const PREFIXE = 'zrsalines2/';
const TE = new TextEncoder(), TD = new TextDecoder();

// ---------------------------------------------------------------- paquets MQTT
function longueur(n) { const o = []; do { let b = n % 128; n = Math.floor(n / 128); if (n > 0) b |= 128; o.push(b); } while (n > 0); return o; }
function chaine(s) { const b = TE.encode(s); const o = new Uint8Array(2 + b.length); o[0] = b.length >> 8; o[1] = b.length & 255; o.set(b, 2); return o; }
function coller(parts) { let n = 0; parts.forEach(p => n += p.length); const o = new Uint8Array(n); let i = 0; parts.forEach(p => { o.set(p, i); i += p.length; }); return o; }
function trame(entete, corps) { return coller([Uint8Array.from([entete, ...longueur(corps.length)]), corps]); }

// une connexion a un relais : se reconnecte toute seule et se reabonne
function connexion(spec, sujetRecu, surMsg, attente, autreMarche, inutile) {
  const url = typeof spec === 'string' ? spec : spec.url, user = spec.user || null, pass = spec.pass || '';
  const C = { url, ok: false, ws: null, ferme: false, essais: 0, dernier: 0, entendu: 0, pong: 0, sonde: 0, score: 0, minuteur: 0, ping: 0 };
  const id = 'zr' + Math.random().toString(36).slice(2, 12);
  let tampon = new Uint8Array(0);
  const brut = p => { try { if (C.ws && C.ws.readyState === 1) { C.ws.send(p); return true; } } catch (e) { } return false; };
  function ouvrir() {
    if (C.ferme) return;
    clearTimeout(C.minuteur);
    if (spec.secours && inutile()) { C.minuteur = setTimeout(ouvrir, 15000); return; }
    let ws;
    try { ws = new WebSocket(url, 'mqtt'); } catch (e) { return plusTard(); }
    C.ws = ws; ws.binaryType = 'arraybuffer'; tampon = new Uint8Array(0);
    const garde = setTimeout(() => { if (!C.ok) { try { ws.close(); } catch (e) { } } }, 15000); // large : sur une 4G faible l'ouverture prend parfois 10 s
    ws.onopen = () => {
      const corps = user
        ? coller([chaine('MQTT'), Uint8Array.from([4, 0xC2, 0, 30]), chaine(id), chaine(user), chaine(pass)])
        : coller([chaine('MQTT'), Uint8Array.from([4, 0x02, 0, 30]), chaine(id)]);
      brut(trame(0x10, corps));
    };
    ws.onmessage = ev => { C.dernier = Date.now(); lire(new Uint8Array(ev.data)); };
    ws.onclose = ws.onerror = () => {
      clearTimeout(garde);
      if (C.ws !== ws) return;
      C.ws = null; C.ok = false; clearInterval(C.ping);
      plusTard();
    };
    function lire(b) {
      tampon = tampon.length ? coller([tampon, b]) : b;
      for (;;) {
        if (tampon.length < 2) return;
        let mult = 1, n = 0, i = 1, oct;
        do { if (i >= tampon.length) return; oct = tampon[i++]; n += (oct & 127) * mult; mult *= 128; } while (oct & 128);
        if (tampon.length < i + n) return;
        const type = tampon[0] >> 4, drap = tampon[0] & 15, corps = tampon.slice(i, i + n);
        tampon = tampon.slice(i + n);
        if (type === 2) { // CONNACK
          clearTimeout(garde);
          if (corps[1] !== 0) { try { ws.close(); } catch (e) { } return; }
          C.ok = true; C.essais = 0;
          brut(trame(0x82, coller([Uint8Array.from([0, 1]), chaine(sujetRecu), Uint8Array.from([0])])));
          clearInterval(C.ping);
          C.ping = setInterval(() => brut(Uint8Array.from([0xc0, 0])), 15000);
        } else if (type === 3) { // PUBLISH
          const lt = (corps[0] << 8) | corps[1];
          let j = 2 + lt;
          if (((drap >> 1) & 3) > 0) j += 2;
          surMsg(corps.subarray(j), C);
        } else if (type === 13) C.pong = Date.now(); // PINGRESP
      }
    }
  }
  function plusTard() {
    if (C.ferme) return;
    clearTimeout(C.minuteur);
    // tant qu'un autre relais marche, celui qui est en panne attend 2 minutes : une connexion qui traine
    // peut ralentir les autres sur certains navigateurs
    const d = autreMarche(C) ? 120000 : Math.min(C.essais > 6 ? 60000 : 12000, 600 * Math.pow(1.7, C.essais++)) + Math.random() * 400;
    C.minuteur = setTimeout(ouvrir, d);
  }
  C.publier = (sujet, o) => C.ok && brut(trame(0x30, coller([chaine(sujet), o])));
  C.charge = () => (C.ws ? C.ws.bufferedAmount : 0);
  const refaire = () => { const w = C.ws; C.ws = null; C.ok = false; clearInterval(C.ping); try { w && w.close(); } catch (e) { } C.essais = 0; ouvrir(); };
  C.relancer = force => { // retour de veille : la liaison peut etre morte sans le dire
    if (C.ferme) return;
    if (!C.ws || !C.ok || C.ws.readyState !== 1) return refaire();
    if (!force && Date.now() - C.dernier <= 20000) return;
    // on la sonde avant de la jeter : rouvrir une liaison vivante coute plusieurs secondes de jeu
    const w = C.ws, t = Date.now();
    clearTimeout(C.sonde);
    brut(Uint8Array.from([0xc0, 0]));
    C.sonde = setTimeout(() => { if (!C.ferme && C.ws === w && C.pong < t) refaire(); }, 2000);
  };
  C.fermer = () => { C.ferme = true; clearTimeout(C.minuteur); clearTimeout(C.sonde); clearInterval(C.ping); try { C.ws && C.ws.close(); } catch (e) { } C.ws = null; C.ok = false; };
  if (attente) C.minuteur = setTimeout(ouvrir, attente); else ouvrir();
  return C;
}

// ---------------------------------------------------------------- chiffrement et compression
const sha = async txt => new Uint8Array(await crypto.subtle.digest('SHA-256', TE.encode(txt)));
const hexa = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
const peutCompresser = typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';
const flux = async (octets, T) => new Uint8Array(await new Response(new Blob([octets]).stream().pipeThrough(T)).arrayBuffer());

async function preparer(code) {
  if (!(window.crypto && crypto.subtle)) throw new Error('Ce navigateur ne permet pas de jouer à deux.');
  const s = await sha('zombie-route-v2|sujet|' + code), k = await sha('zombie-route-v2|cle|' + code);
  return { sujet: PREFIXE + hexa(s.slice(0, 20)), cle: await crypto.subtle.importKey('raw', k.slice(0, 16), 'AES-GCM', false, ['encrypt', 'decrypt']) };
}
async function emballer(obj, cle) {
  let b = TE.encode(JSON.stringify(obj)), drap = 0;
  // les petits paquets partent tels quels : compresser coute plus cher que ca ne rapporte
  if (peutCompresser && b.length > 700) { b = await flux(b, new CompressionStream('deflate-raw')); drap = 1; }
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, cle, b));
  return coller([Uint8Array.from([2, drap]), iv, c]);
}
async function deballer(o, cle) {
  if (o.length < 15 || o[0] !== 2) return null;
  let b = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: o.subarray(2, 14) }, cle, o.subarray(14)));
  if (o[1] & 1) { if (!peutCompresser) return null; b = await flux(b, new DecompressionStream('deflate-raw')); }
  return JSON.parse(TD.decode(b));
}

// jette les doubles : le meme paquet arrive une fois par relais
function filtre() {
  const vus = new Set();
  return k => {
    if (vus.has(k)) return false;
    vus.add(k); if (vus.size > 900) { let n = 0; for (const x of vus) { vus.delete(x); if (++n >= 400) break; } }
    return true;
  };
}

// ---------------------------------------------------------------- transport MQTT. role : 'h' (hote) ou 'i' (invite)
async function mqtt(code, role, surPaquet) {
  const prep = await preparer(code);
  const monSujet = prep.sujet + '/' + role, sonSujet = prep.sujet + '/' + (role === 'h' ? 'i' : 'h');
  const nouveau = filtre();
  let ferme = false, enCours = 0;
  const st = { envoyes: 0, octets: 0, max: 0, recus: 0 };
  const autreMarche = C => conns.some(c => c !== C && c.ok);
  const conns = [];
  const surMsg = async (octets, C) => {
    if (ferme || octets.length < 15) return;
    C.entendu = Date.now();
    // meme paquet = memes 12 octets de tirage : le double est jete avant de payer le dechiffrement
    if (!nouveau(String.fromCharCode.apply(null, octets.subarray(2, 14)))) return;
    C.score = C.score * 0.97 + 1; for (const o of conns) if (o !== C) o.score *= 0.97; // le relais le plus rapide
    let p; try { p = await deballer(octets, prep.cle); } catch (e) { return; }
    if (ferme || !p || typeof p !== 'object') return;
    st.recus++;
    try { surPaquet(p); } catch (e) { console.error('[relais]', e.stack || e); }
  };
  // le dernier recours ne sert a rien si deux relais sont ouverts et que l'autre telephone y repond
  const inutile = () => conns.filter(c => c.ok).length >= 2 && conns.some(c => Date.now() - c.entendu < 6000);
  RELAIS.forEach((r, i) => conns.push(connexion(r, sonSujet, surMsg, r.secours ? 12000 : i < 2 ? 0 : 900, autreMarche, inutile)));
  return {
    pret: () => conns.some(c => c.ok),
    envoyer(p, partout) {
      if (!partout && enCours > 1) return; // telephone qui rame : on saute un etat plutot que d'empiler du retard
      enCours++;
      emballer(p, prep.cle).then(o => {
        enCours--;
        if (ferme) return;
        let vers = conns.filter(c => c.ok);
        if (!partout) { // le flux continu ne passe que par les deux meilleurs relais ou l'autre repond
          const bons = vers.filter(c => Date.now() - c.entendu < 2500).sort((a, b) => b.score - a.score);
          if (bons.length) vers = bons.slice(0, 2);
        }
        st.envoyes++; st.octets += o.length; st.max = Math.max(st.max, o.length);
        for (const c of vers) if (partout || c.charge() < 24000) c.publier(monSujet, o); // relais engorge : le prochain etat remplacera
      }, () => { enCours--; });
    },
    // un relais en panne garde son rythme tant qu'un autre marche : sa tentative qui traine bloque les autres plusieurs secondes
    relancer: force => conns.forEach(c => { if (c.ok || !autreMarche(c)) c.relancer(force); }),
    fermer() { ferme = true; conns.forEach(c => c.fermer()); },
    stats: () => Object.assign({ relais: conns.filter(c => c.ok).map(c => new URL(c.url).hostname) }, st),
  };
}

// ---------------------------------------------------------------- transport local (essais)
async function local(code, role, surPaquet) {
  const c = new BroadcastChannel('zr2-' + code);
  const perte = +(ZR.Q.get('perte') || 0), retard = +(ZR.Q.get('retard') || 0);
  const nouveau = filtre();
  let ouvert = true, coupe = false;
  const st = { envoyes: 0, octets: 0, max: 0, recus: 0 };
  c.onmessage = e => {
    if (!ouvert || coupe || !e.data || e.data.de === role) return;
    const p = JSON.parse(e.data.m);
    if (nouveau(p.i + ':' + p.s)) { st.recus++; surPaquet(p); }
  };
  return {
    pret: () => true,
    envoyer(p) {
      if (!ouvert || coupe || (perte && Math.random() < perte)) return;
      const m = JSON.stringify(p); st.envoyes++; st.octets += m.length; st.max = Math.max(st.max, m.length);
      if (retard) setTimeout(() => { if (ouvert) c.postMessage({ de: role, m }); }, Math.random() * retard);
      else c.postMessage({ de: role, m });
    },
    relancer() { },
    fermer() { ouvert = false; c.close(); },
    couper(v) { coupe = !!v; }, // essais : simule une perte totale du reseau
    stats: () => Object.assign({ relais: ['local'] }, st),
  };
}

ZR.relais = { RELAIS, mqtt, local };
})();
