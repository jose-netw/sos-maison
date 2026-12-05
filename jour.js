// SOS Maison — écran d'accueil (infos du jour), contacts de la commune, mises à jour.
// Tout ce qui vient d'internet est facultatif : sans connexion, on affiche la dernière version gardée.
"use strict";
// Site de l'app (version iPhone) : infos.json et version.json. La version web les lit chez elle.
const SITE = location.protocol.indexOf("http") === 0 ? "./" : "https://jose-netw.github.io/sos-maison/";

// ───────── Réseau et cache ─────────
async function getJSON(url, ms, opts) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms || 15000);
  try {
    const r = await fetch(url, Object.assign({ signal: c.signal }, opts || {}));
    if (!r.ok) throw new Error("HTTP " + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}
const CKEY = "sosmaison_cache";
const CACHE = (() => { try { return JSON.parse(localStorage.getItem(CKEY) || "{}"); } catch (e) { return {}; } })();
function cacheSet(k, d) {
  CACHE[k] = { t: Date.now(), d };
  try { localStorage.setItem(CKEY, JSON.stringify(CACHE)); } catch (e) { /* mémoire pleine : tant pis pour le cache */ }
}
// Renvoie {t, d, vieux?} : donnée fraîche si possible, sinon la dernière gardée.
async function cached(k, minutes, loader) {
  const c = CACHE[k];
  if (c && Date.now() - c.t < minutes * 6e4) return c;
  try { cacheSet(k, await loader()); return CACHE[k]; }
  catch (e) { if (c) return Object.assign({ vieux: true }, c); throw e; }
}
const J = x => { if (!x) return []; if (typeof x === "string") { try { return JSON.parse(x); } catch (e) { return []; } } return x; };
const depuis = t => { const m = Math.round((Date.now() - t) / 6e4);
  return m < 2 ? "à l'instant" : m < 60 ? "il y a " + m + " min" : m < 1440 ? "il y a " + Math.round(m / 60) + " h" : "le " + fr(iso(new Date(t))); };
function distKm(a, b, c, d) {
  const r = x => x * Math.PI / 180, s = Math.sin(r(c - a) / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(r(d - b) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(s));
}
const telFr = n => String(n || "").replace(/^\+33\s?/, "0").replace(/[^0-9+]/g, "");
const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MOISL = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

// ───────── Commune ─────────
const GEO = "https://geo.api.gouv.fr/communes?fields=nom,code,codesPostaux,centre,codeDepartement,codeEpci,epci&boost=population&limit=8&";
function setVille(c, cp) {
  S.ville = { nom: c.nom, insee: c.code, cp: cp || (c.codesPostaux || [])[0] || "", dept: c.codeDepartement,
    lat: c.centre.coordinates[1], lon: c.centre.coordinates[0],
    epci: c.epci ? c.epci.code : (c.codeEpci || ""), epciNom: c.epci ? c.epci.nom : "" };
  S.dept = c.codeDepartement;   // sert aussi au numéro Enedis
  save();
}
// Position : appli Android (permission « position approximative ») ou navigateur.
function localiser() {
  return new Promise((ok, ko) => {
    if (N && N.locate) {
      const fin = setTimeout(() => { if (window.onLocate) { window.onLocate = null; ko("timeout"); } }, 75000);
      window.onLocate = (la, lo, why) => { window.onLocate = null; clearTimeout(fin); la == null ? ko(why || "none") : ok([la, lo]); };
      N.locate();
    } else if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(p => ok([p.coords.latitude, p.coords.longitude]),
        e => ko(e.code === 1 ? "denied" : "none"), { timeout: 20000, maximumAge: 6e5, enableHighAccuracy: false });
    } else ko("none");
  });
}
const LOCERR = { denied: "Autorisation refusée.", off: "La localisation du téléphone est désactivée.",
  timeout: "Position introuvable pour l'instant.", none: "Position introuvable pour l'instant.", net: "Pas de connexion internet." };

// Bloc « choisir ma commune » (localisation ou code postal / nom).
function villePicker(box, onDone) {
  box.innerHTML = `<button class="btn" id="vloc">📍 Me localiser</button>
    <input id="vq" type="search" inputmode="search" autocomplete="off" placeholder="ou tapez votre code postal ou votre ville">
    <div class="list" id="vres"></div><p class="muted" id="vmsg"></p>`;
  const msg = t => { box.querySelector("#vmsg").textContent = t; };
  const res = box.querySelector("#vres");
  const show = (list, cp) => {
    res.innerHTML = list.map((c, i) => `<a data-i="${i}"><span>📍</span><span><b>${esc(c.nom)}</b> <span class="muted">${esc(cp || (c.codesPostaux || [])[0] || "")} · ${esc(c.codeDepartement)}</span></span></a>`).join("");
    res.querySelectorAll("a").forEach(a => a.onclick = () => { setVille(list[+a.dataset.i], cp); onDone(); });
  };
  box.querySelector("#vloc").onclick = async () => {
    msg("Recherche de votre position… (jusqu'à une minute)");
    try {
      const [la, lo] = await localiser();
      let list;
      try { list = await getJSON(GEO + "lat=" + la.toFixed(5) + "&lon=" + lo.toFixed(5)); } catch (e) { throw "net"; }
      if (!list.length) throw "none";
      setVille(list[0]); onDone();
    } catch (e) { msg((LOCERR[e] || LOCERR.none) + " Tapez plutôt votre code postal ci-dessus."); }
  };
  let tm;
  box.querySelector("#vq").addEventListener("input", e => {
    clearTimeout(tm);
    const q = e.target.value.trim();
    if (q.length < 2) { res.innerHTML = ""; return; }
    tm = setTimeout(async () => {
      try {
        const cp = /^\d{5}$/.test(q) ? q : "";
        if (/^\d+$/.test(q) && !cp) return;
        const list = await getJSON(GEO + (cp ? "codePostal=" + cp : "nom=" + encodeURIComponent(q)));
        if (!list.length) { res.innerHTML = ""; msg("Aucune commune trouvée."); return; }
        msg(""); show(list, cp);
      } catch (err) { msg(LOCERR.net + " Réessayez plus tard."); }
    }, 300);
  });
}

function viewVille() {
  title("📍 Ma commune", true); nav("");
  V.innerHTML = `<p>Votre commune sert à afficher <b>la météo</b>, <b>votre mairie</b>, <b>la déchetterie</b>, les services pour les <b>encombrants</b> et le bon numéro de dépannage <b>Enedis</b>.</p>
    ${S.ville ? `<div class="info">Actuellement : <b>${esc(S.ville.nom)}</b> (${esc(S.ville.cp)})</div>` : ""}
    <div class="card" id="vp"></div>
    <p class="muted">🔒 Votre position sert uniquement à trouver votre commune (service officiel geo.api.gouv.fr). Elle n'est ni gardée ni envoyée ailleurs.</p>`;
  villePicker(document.getElementById("vp"), () => { toast("Commune : " + S.ville.nom); done(""); });
}

// ───────── Météo (modèle Météo-France, via Open-Meteo) ─────────
const WX = [[[0], "☀️", "Ensoleillé"], [[1], "🌤️", "Plutôt ensoleillé"], [[2], "⛅", "Éclaircies"], [[3], "☁️", "Couvert"],
  [[45, 48], "🌫️", "Brouillard"], [[51, 53, 55], "🌦️", "Bruine"], [[56, 57, 66, 67], "🧊", "Pluie verglaçante"],
  [[61, 63, 65], "🌧️", "Pluie"], [[71, 73, 75, 77], "🌨️", "Neige"], [[80, 81, 82], "🌦️", "Averses"], [[85, 86], "🌨️", "Averses de neige"],
  [[95, 96, 99], "⛈️", "Orage"]];
const wx = c => WX.find(w => w[0].includes(c)) || [[], "🌡️", ""];
function loadMeteo(v) {
  const u = "https://api.open-meteo.com/v1/forecast?latitude=" + v.lat.toFixed(3) + "&longitude=" + v.lon.toFixed(3) +
    "&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,wind_gusts_10m_max,snowfall_sum" +
    "&timezone=Europe%2FParis&forecast_days=3";
  return cached("meteo:" + v.insee, 60, () => getJSON(u + "&models=meteofrance_seamless").catch(() => getJSON(u)));
}
const quand = (d, i) => i === 0 ? "aujourd'hui" : i === 1 ? "demain" : JOURS[parse(d.time[i]).getDay()];
// Alertes utiles pour la maison, tirées des prévisions des 3 prochains jours.
function alertesMeteo(m) {
  const d = m.daily, out = [], n = d.time.length;
  const first = f => { for (let i = 0; i < n; i++) if (f(i)) return i; return -1; };
  const max = (k, i) => Math.round(Math.max(...d[k].slice(i).filter(x => x != null)));
  const min = (k, i) => Math.round(Math.min(...d[k].slice(i).filter(x => x != null)));
  let i;
  if ((i = first(k => [95, 96, 99].includes(d.weather_code[k]))) >= 0)
    out.push({ c: "r", t: "⛈️ Orages " + quand(d, i), p: "Débranchez box, télé et ordinateur pendant l'orage : la foudre peut les abîmer par le réseau. Rentrez ce qui peut s'envoler et gardez une lampe chargée.", l: ["#urgence/courant", "Coupure de courant : que faire"] });
  if ((i = first(k => d.wind_gusts_10m_max[k] >= 80)) >= 0)
    out.push({ c: "r", t: "💨 Vent violent " + quand(d, i) + " (rafales jusqu'à " + max("wind_gusts_10m_max", i) + " km/h)", p: "Rentrez ou attachez mobilier de jardin, poubelles et trampoline. Fermez les volets. Ne montez ni sur le toit ni sur une échelle." });
  if ((i = first(k => [56, 57, 66, 67].includes(d.weather_code[k]))) >= 0)
    out.push({ c: "o", t: "🧊 Pluie verglaçante " + quand(d, i), p: "Sol très glissant : sablez ou salez l'entrée et les marches. Évitez les travaux à l'extérieur." });
  if ((i = first(k => d.temperature_2m_min[k] <= -2)) >= 0)
    out.push({ c: "o", t: "🥶 Gel " + quand(d, i) + " (jusqu'à " + min("temperature_2m_min", i) + " °C)", p: "Protégez le compteur d'eau et les tuyaux exposés, fermez et vidangez le robinet extérieur. Gardez au moins le hors-gel dans les pièces inoccupées.", l: ["#pb/gel", "Tuyau ou compteur gelé"] });
  if ((i = first(k => d.snowfall_sum[k] >= 1)) >= 0)
    out.push({ c: "o", t: "❄️ Neige " + quand(d, i), p: "Prévoyez sel ou sable devant l'entrée. Ne montez pas déneiger le toit vous-même." });
  if ((i = first(k => d.precipitation_sum[k] >= 25)) >= 0)
    out.push({ c: "o", t: "🌧️ Fortes pluies " + quand(d, i) + " (" + max("precipitation_sum", i) + " mm)", p: "Dégagez gouttières et grilles d'évacuation, montez à l'abri ce qui craint l'eau au sous-sol. En cas d'inondation, coupez l'électricité seulement si vous êtes au sec.", l: ["#urgence/eau", "Inondation, dégât des eaux"] });
  if ((i = first(k => d.temperature_2m_max[k] >= 33)) >= 0)
    out.push({ c: "o", t: "🌡️ Forte chaleur " + quand(d, i) + " (" + max("temperature_2m_max", i) + " °C)", p: "Fermez volets et fenêtres en journée, aérez la nuit. Laissez de l'air autour du frigo et du congélateur." });
  return out;
}
function meteoHtml(r) {
  const m = r.d, d = m.daily, cur = m.current || {};
  const w = wx(cur.weather_code != null ? cur.weather_code : d.weather_code[0]);
  return `<div class="wx-now"><span class="wx-i">${w[1]}</span><div><b>${cur.temperature_2m != null ? Math.round(cur.temperature_2m) + " °C" : ""}</b> ${esc(w[2])}
      <div class="muted">${esc(S.ville.nom)} · ${r.vieux ? "prévision du " + depuis(r.t).replace(/^le /, "") : "Météo-France"}</div></div></div>
    <div class="wx-days">${d.time.map((t, i) => { const x = wx(d.weather_code[i]);
      return `<div><small>${i === 0 ? "Auj." : i === 1 ? "Demain" : JOURS[parse(t).getDay()].slice(0, 3) + "."}</small><span>${x[1]}</span>
        <small><b>${Math.round(d.temperature_2m_max[i])}°</b> / ${Math.round(d.temperature_2m_min[i])}°</small></div>`; }).join("")}</div>
    <a class="muted" href="https://vigilance.meteofrance.fr/fr">Vigilance officielle Météo-France ›</a>`;
}

// ───────── Infos officielles (service-public.fr, relevées chaque jour sur le site de l'app) ─────────
const loadInfos = () => cached("infos", 180, () => getJSON(SITE + "infos.json?t=" + Math.floor(Date.now() / 36e5)));
function infosHtml(r, all) {
  const items = (r.d.items || []).slice(0, all ? 15 : 4);
  if (!items.length) return `<p class="muted">Aucune actualité logement récente.</p>`;
  return items.map(x => `<a class="news" href="${esc(x.u)}"><small>${esc(x.b || "")}${x.d ? " · " + fr(x.d) : ""}</small><b>${esc(x.t)}</b></a>`).join("") +
    (!all && (r.d.items || []).length > 4 ? `<button class="btn small light" id="morenews">Voir plus d'actualités</button>` : "") +
    `<p class="muted" style="font-size:12.5px">Source : service-public.gouv.fr</p>`;
}

// ───────── Rappels de produits (RappelConso, site officiel du gouvernement) ─────────
function loadRappels() {
  const d = new Date(); d.setDate(d.getDate() - 120);
  const w = `sous_categorie_produit in ("appareils électriques, électroménager","appareils à pression","produits de construction") and date_publication >= "${iso(d)}"`;
  return cached("rappels", 360, async () => {
    const r = await getJSON("https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/rappelconso-v2-gtin-trie/records" +
      "?select=id,libelle,marque_produit,risques_encourus,date_publication,lien_vers_la_fiche_rappel,liens_vers_les_images" +
      "&order_by=date_publication%20desc&limit=100&where=" + encodeURIComponent(w));
    const seen = new Set();
    return r.results.filter(x => !seen.has(x.id) && seen.add(x.id)).map(x => ({ t: x.libelle, m: x.marque_produit, r: x.risques_encourus,
      d: String(x.date_publication).slice(0, 10), u: x.lien_vers_la_fiche_rappel, img: String(x.liens_vers_les_images || "").split("|")[0] }));
  });
}
const cap = s => { s = String(s || ""); return s.charAt(0).toUpperCase() + s.slice(1); };
// Rappels qui concernent peut-être un appareil du carnet (même marque).
function rappelsMiens(list) {
  return list.filter(x => S.appareils.some(a => a.marque && norm(a.marque).length >= 3 && norm(x.m).includes(norm(a.marque))));
}
function rappelHtml(x) {
  return `<a class="news rap" href="${esc(x.u)}">${x.img ? `<img src="${esc(x.img)}" alt="" loading="lazy" onerror="this.remove()">` : ""}
    <span><small>${fr(x.d)} · ${esc(cap(x.m))}</small><b>${esc(cap(x.t))}</b>${x.r ? `<small class="risk">⚠️ Risque : ${esc(String(x.r).split("|").join(", "))}</small>` : ""}</span></a>`;
}

// ───────── Mise à jour de l'application ─────────
const vnum = s => String(s || "0").split(".").map(Number).reduce((a, x, i) => a + x * Math.pow(1000, 2 - i), 0);
let majVue = 0;   // vérifiée une fois par ouverture de l'app
const PLAY = !!(N && N.playStore && N.playStore());   // installée depuis le Play Store : il gère les mises à jour
const PLAY_URL = "https://play.google.com/store/apps/details?id=app.sos.maison";
async function checkMaj() {
  if (PLAY) return { ok: false, play: true };
  try {
    const v = await getJSON(SITE + "version.json?t=" + Date.now(), 10000, { cache: "no-store" });
    majVue = Date.now();
    const plus = N && N.versionCode ? v.versionCode > N.versionCode() : vnum(v.versionName) > vnum(VERSION);
    return { ok: true, plus, v };
  } catch (e) { return { ok: false }; }
}
function majHtml(m) {
  if (m.play) return `<p class="muted center">✅ Version ${VERSION} · mises à jour automatiques par le <a href="${PLAY_URL}">Play Store</a></p>`;
  if (!m.ok) return `<p class="muted center">📴 Version ${VERSION} · vérification des mises à jour impossible (pas de connexion)</p>`;
  if (!m.plus) return `<p class="muted center">✅ SOS Maison est à jour (version ${VERSION}) · vérifié ${depuis(majVue)}</p>`;
  return `<div class="card maj"><h3>🆕 Nouvelle version ${esc(m.v.versionName)} disponible</h3>
    ${m.v.notes ? `<p class="muted">${esc(m.v.notes)}</p>` : ""}
    <button class="btn" id="majgo">${N ? "Mettre à jour maintenant" : "Charger la nouvelle version"}</button>
    <p class="muted">Vos données (carnet, photos, rappels) sont conservées.</p></div>`;
}
function majGo(m) {
  if (N && N.update) return N.update(m.v.apk);
  // Version web : le service worker récupère les nouveaux fichiers, puis on recharge.
  const reload = () => location.reload();
  if (navigator.serviceWorker && navigator.serviceWorker.getRegistration)
    navigator.serviceWorker.getRegistration().then(r => r ? r.update().then(reload, reload) : reload(), reload);
  else reload();
}

// ───────── Écran d'accueil ─────────
function viewAccueil() {
  title("SOS Maison", false); nav("accueil");
  const now = new Date(), v = S.ville;
  const late = ENT.filter(t => S.entretien[t.id] && S.entretien[t.id].on && due(t) !== null && days(due(t)) < 0).length;
  const soon = ENT.filter(t => S.entretien[t.id] && S.entretien[t.id].on && due(t) !== null && days(due(t)) >= 0 && days(due(t)) <= 14).length;
  const h = now.getHours();
  V.innerHTML = `
    <div class="hello"><div><b>${h >= 18 || h < 5 ? "Bonsoir" : "Bonjour"} 👋</b><div class="muted">${cap(JOURS[now.getDay()])} ${now.getDate()} ${MOISL[now.getMonth()]}</div></div>
      <a class="ville" href="#ville">📍 ${v ? esc(v.nom) : "Ma commune"}</a></div>
    ${IOS && !INSTALLED ? `<div class="info">📲 <b>Installez SOS Maison</b> : touchez <b>Partager</b> en bas de Safari, puis <b>« Sur l'écran d'accueil »</b>.</div>` : ""}
    <form id="qf"><input class="search" id="aq" type="search" placeholder="Une panne ? (ex. : fuite, F28…)" autocomplete="off"></form>
    <div class="fgrid">
      <a href="#depanner"><span>🛠️</span><b>Dépanner</b><small>${PB.length} pannes pas à pas</small></a>
      <a href="#urgence" class="red"><span>🚨</span><b>Urgence</b><small>Gaz, eau, coupure</small></a>
      <a href="#codes"><span>🔢</span><b>Codes erreur</b><small>Chaudière, lave-linge</small></a>
      <a href="#carnet"><span>📒</span><b>Mon carnet</b><small>Appareils, entretiens</small></a>
      <a href="#contacts"><span>📞</span><b>Contacts</b><small>Mairie, déchetterie</small></a>
      <a href="#pros"><span>🧰</span><b>Trouver un pro</b><small>Prix, bien choisir</small></a>
      <a href="#notice"><span>📘</span><b>Modes d'emploi</b><small>Notices de vos appareils</small></a>
      <a href="#arnaque"><span>🛡️</span><b>Anti-arnaque</b><small>Vos droits</small></a>
      <a href="#reglages"><span>⚙️</span><b>Réglages</b><small>Sauvegarde, à propos</small></a>
    </div>
    <div id="j-al"></div>
    <div>${late ? `<a class="warn-banner" href="#carnet/entretien">⏰ ${late} entretien${late > 1 ? "s" : ""} en retard : voir le carnet</a>`
      : soon ? `<a class="warn-banner" style="background:#EEF6EE;border-color:#B7DDB9;color:#1E5B22" href="#carnet/entretien">🗓️ ${soon} entretien${soon > 1 ? "s" : ""} à prévoir dans les 2 semaines</a>` : ""}</div>
    <h2>Aujourd'hui</h2>
    <div class="card" id="j-meteo">${v ? `<p class="muted">Chargement de la météo…</p>` : ""}</div>
    <div id="j-maj"></div>
    <h2>🏛️ Infos officielles logement</h2><div class="card" id="j-infos"><p class="muted">Chargement…</p></div>
    <h2>⚠️ Produits rappelés</h2><div class="card" id="j-rappels"><p class="muted">Chargement…</p></div>
    <p class="muted center"><a href="#reglages">⚙️ Réglages et à propos</a></p>`;
  document.getElementById("qf").onsubmit = e => { e.preventDefault(); goSearch(); };
  document.getElementById("aq").addEventListener("input", () => { clearTimeout(viewAccueil.t); viewAccueil.t = setTimeout(goSearch, 700); });
  const alive = () => document.getElementById("j-meteo");   // l'utilisateur a pu changer de page entre-temps
  const put = (id, html) => { const el = document.getElementById(id); if (el) el.innerHTML = html; return el; };
  const addAlert = html => { const el = document.getElementById("j-al"); if (el) el.insertAdjacentHTML("beforeend", html); };

  if (!v) {
    put("j-meteo", `<h3>📍 Où habitez-vous ?</h3><p class="muted">Indiquez votre commune pour voir la météo, les alertes (orage, gel…) et les contacts de votre mairie et de la déchetterie.</p><div id="vp"></div>`);
    villePicker(document.getElementById("vp"), () => { toast("Commune : " + S.ville.nom); viewAccueil(); });
  } else {
    loadMeteo(v).then(r => {
      if (!alive()) return;
      put("j-meteo", meteoHtml(r));
      alertesMeteo(r.d).forEach(a => addAlert(`<div class="wx-al ${a.c}"><b>${esc(a.t)}</b><p>${esc(a.p)}</p>${a.l ? `<a href="${a.l[0]}">${esc(a.l[1])} ›</a>` : ""}</div>`));
    }).catch(() => put("j-meteo", `<p class="muted">📴 Météo indisponible sans connexion. Les guides de dépannage, eux, marchent sans internet.</p>`));
  }

  const maj = majVue && Date.now() - majVue < 6e5 && viewAccueil.maj ? Promise.resolve(viewAccueil.maj) : checkMaj();
  maj.then(m => { viewAccueil.maj = m; const el = put("j-maj", majHtml(m)); const b = el && el.querySelector("#majgo"); if (b) b.onclick = () => majGo(m); });

  loadInfos().then(r => {
    const el = put("j-infos", infosHtml(r));
    const b = el && el.querySelector("#morenews"); if (b) b.onclick = () => put("j-infos", infosHtml(r, true));
  }).catch(() => put("j-infos", `<p class="muted">📴 Actualités indisponibles sans connexion.</p><a class="btn small light" href="https://www.service-public.gouv.fr/particuliers/actualites">Voir sur service-public.gouv.fr</a>`));

  loadRappels().then(r => {
    if (!alive()) return;
    const list = r.d, miens = rappelsMiens(list);
    miens.slice(0, 2).forEach(x => addAlert(`<div class="wx-al r"><b>⚠️ Rappel d'un produit ${esc(cap(x.m))}</b><p>${esc(cap(x.t))}. Vérifiez s'il s'agit de votre appareil.</p><a href="${esc(x.u)}">Voir la fiche officielle ›</a></div>`));
    put("j-rappels", (list.length ? `<p class="muted">Appareils électriques et équipements de la maison rappelés pour danger. Si vous en avez un, arrêtez de l'utiliser et suivez la fiche.</p>` +
      list.slice(0, 3).map(rappelHtml).join("") : `<p class="muted">Aucun rappel récent.</p>`) +
      `<a class="btn small light" href="https://rappel.conso.gouv.fr/">Tous les rappels sur RappelConso</a>`);
  }).catch(() => put("j-rappels", `<p class="muted">📴 Indisponible sans connexion.</p>`));
}
function goSearch() {
  const q = (document.getElementById("aq") || {}).value || "";
  if (!q.trim()) return;
  sessionStorage.setItem("q", q); go("depanner");
}

// ───────── Contacts de la commune ─────────
const ANNU = "https://api-lannuaire.service-public.fr/api/explore/v2.1/catalog/datasets/api-lannuaire-administration/records" +
  "?limit=100&select=nom,pivot,telephone,site_internet,adresse,plage_ouverture,url_service_public&where=";
const TYPES_COMMUNE = ["mairie", "police_municipale", "gendarmerie", "commissariat_police", "france_services", "ccas"];
const like = t => `pivot like "\\"${t}\\""`;
function fiche(r) {
  const ad = J(r.adresse), a = ad.find(x => x.type_adresse === "Adresse") || ad[0];
  return { nom: r.nom, types: J(r.pivot).map(p => p.type_service_local), tel: telFr((J(r.telephone)[0] || {}).valeur),
    site: (J(r.site_internet)[0] || {}).valeur || "", h: J(r.plage_ouverture), fiche: r.url_service_public || "",
    adr: a ? [a.numero_voie, [a.code_postal, a.nom_commune].filter(Boolean).join(" ")].filter(Boolean).join(", ") : "",
    lat: a && parseFloat(a.latitude), lon: a && parseFloat(a.longitude) };
}
function loadContacts(v) {
  const dp = /^97/.test(v.insee) ? v.insee.slice(0, 3) : v.insee.slice(0, 2);
  const q = w => getJSON(ANNU + encodeURIComponent(w)).then(r => r.results.map(fiche));
  const deche = km => getJSON("https://data.ademe.fr/data-fair/api/v1/datasets/sinoe-(r)-annuaire-des-decheteries-dma/lines?geo_distance=" +
    v.lon + "," + v.lat + "," + km * 1000 + "&size=100&qs=ANNEE:%3E%3D2023&select=ANNEE,C_SERVICE,N_SERVICE,TEL_SERVICE,AD1_SITE,CP_SITE,L_VILLE_SITE,GPS_LAT,GPS_LONG");
  return cached("contacts:" + v.insee, 7 * 1440, async () => {
    const [com, epci, dep, dec] = await Promise.all([
      q(like(v.insee) + " and (" + TYPES_COMMUNE.map(like).join(" or ") + ")"),
      v.epci ? q(`siren="${v.epci}"`).catch(() => []) : [],
      q(`startswith(code_insee_commune,"${dp}") and (${like("adil")} or ${like("fr_renov")})`).catch(() => []),
      deche(15).then(r => r.results.length ? r : deche(40)).catch(() => ({ results: [] }))
    ]);
    const proche = l => l.filter(x => x.lat).sort((a, b) => distKm(v.lat, v.lon, a.lat, a.lon) - distKm(v.lat, v.lon, b.lat, b.lon));
    const byType = t => com.filter(x => x.types.includes(t));
    const sec = byType("gendarmerie").concat(byType("commissariat_police"));
    // Déchetteries : la fiche la plus récente de chacune, les 3 plus proches.
    const dd = {};
    dec.results.forEach(x => { if (!dd[x.C_SERVICE] || dd[x.C_SERVICE].ANNEE < x.ANNEE) dd[x.C_SERVICE] = x; });
    const dech = Object.values(dd).map(x => ({ nom: x.N_SERVICE, tel: telFr(x.TEL_SERVICE), adr: [x.AD1_SITE, [x.CP_SITE, x.L_VILLE_SITE].filter(Boolean).join(" ")].filter(Boolean).join(", "),
      lat: x.GPS_LAT, lon: x.GPS_LONG, km: distKm(v.lat, v.lon, x.GPS_LAT, x.GPS_LONG) })).sort((a, b) => a.km - b.km).slice(0, 3);
    const mairies = byType("mairie").sort((a, b) => (norm(b.nom).includes(norm(v.nom)) - norm(a.nom).includes(norm(v.nom))) || (a.nom.length - b.nom.length));
    return {
      mairie: mairies.slice(0, 3), epci: epci.slice(0, 1), police: byType("police_municipale"),
      secu: proche(sec).concat(sec.filter(x => !x.lat)).slice(0, 2),
      fs: byType("france_services").slice(0, 2), ccas: byType("ccas").slice(0, 1),
      adil: proche(dep.filter(x => x.types.includes("adil"))).slice(0, 1), renov: proche(dep.filter(x => x.types.includes("fr_renov"))).slice(0, 1),
      dech
    };
  });
}
function horaires(h) {
  if (!h || !h.length) return "";
  const idx = j => ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"].indexOf(norm(j || ""));
  const t = (new Date().getDay() + 6) % 7;
  const hm = s => s ? s.slice(0, 5).replace(":", " h ").replace(" h 00", " h") : "";
  const p = h.filter(x => { const a = idx(x.nom_jour_debut), b = idx(x.nom_jour_fin || x.nom_jour_debut); return a >= 0 && t >= a && t <= (b < 0 ? a : b); });
  if (!p.length) return "🕘 Fermé aujourd'hui";
  return "🕘 Aujourd'hui : " + p.map(x => [x.valeur_heure_debut_1 ? hm(x.valeur_heure_debut_1) + "–" + hm(x.valeur_heure_fin_1) : "",
    x.valeur_heure_debut_2 ? hm(x.valeur_heure_debut_2) + "–" + hm(x.valeur_heure_fin_2) : ""].filter(Boolean).join(" et ")).join(", ");
}
let CT = [];   // contacts affichés (pour les boutons)
function ctHtml(c, ico, sub) {
  const i = CT.push(c) - 1, hs = horaires(c.h);
  return `<div class="ct"><div class="ct-h"><span class="ct-i">${ico}</span><div><b>${esc(c.nom)}</b>
      ${sub ? `<div class="muted">${esc(sub)}</div>` : ""}${c.adr ? `<div class="muted">${esc(c.adr)}${c.km != null ? " · " + c.km.toFixed(c.km < 10 ? 1 : 0).replace(".", ",") + " km" : ""}</div>` : ""}
      ${hs ? `<div class="muted">${esc(hs)}</div>` : ""}</div></div>
    <div class="ct-a">${c.tel ? `<a class="btn small" href="tel:${tel(c.tel)}">📞 ${esc(fmtTel(c.tel))}</a><button class="btn small light" data-save="${i}" title="Enregistrer dans mes contacts">👤＋</button>` : ""}
      ${c.adr ? `<a class="btn small light" href="${mapsUrl(c.nom + " " + c.adr)}">🗺️</a>` : ""}
      ${c.site ? `<a class="btn small light" href="${esc(c.site)}">🌐 Site</a>` : c.fiche ? `<a class="btn small light" href="${esc(c.fiche)}">ℹ️ Fiche</a>` : ""}</div></div>`;
}
function saveContact(nom, num) {
  nom = String(nom).replace(/^Mairie - /, "Mairie de ").replace(/ - /g, " ");
  if (N && N.addContact) return N.addContact(nom, tel(num));
  const vcf = ["BEGIN:VCARD", "VERSION:3.0", "FN:" + nom, "N:;;;;", "ORG:" + nom, "TEL;TYPE=WORK,VOICE:" + tel(num), "END:VCARD"].join("\r\n") + "\r\n";
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([vcf], { type: "text/vcard;charset=utf-8" }));
  a.download = nom.replace(/[^\w\- ]+/g, "").slice(0, 40) + ".vcf";
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}
const epciLong = n => String(n || "").replace(/^CC /, "la communauté de communes ").replace(/^CA /, "la communauté d'agglomération ")
  .replace(/^CU /, "la communauté urbaine ").replace(/^Métropole/, "la Métropole");
const nomCourt = n => String(n).replace(/^Mairie - /, "Mairie de ").replace(/ - .*$/, "");
function communeHtml(r, v) {
  const d = r.d, en = enedis(), g = q => "https://www.google.com/search?q=" + encodeURIComponent(q);
  const m = d.mairie[0], ep = d.epci[0];
  let h = "";
  h += `<h2>🏛️ Mairie et services municipaux</h2>`;
  h += d.mairie.length ? d.mairie.map((x, i) => ctHtml(x, i ? "🏢" : "🏛️", i ? "Mairie annexe" : "État civil, urbanisme, travaux, services de la ville")).join("") : `<p class="muted">Mairie introuvable dans l'annuaire officiel.</p>`;
  h += d.police.map(x => ctHtml(x, "👮", "Tranquillité publique, voirie, bruit")).join("");
  h += d.ccas.map(x => ctHtml(x, "🤝", "Aide sociale : factures d'énergie, logement")).join("");
  h += `<h2>🗑️ Déchets et encombrants</h2>
    <div class="info">🛋️ <b>Encombrants</b> (meubles, électroménager, matelas) : le ramassage se fait en général <b>sur rendez-vous</b> auprès de ${v.epciNom || ep ? "<b>" + esc(epciLong(v.epciNom) || nomCourt(ep.nom)) + "</b> ou de " : ""}votre mairie. Sinon, déposez-les en déchetterie. Un magasin qui vous livre un appareil neuf doit reprendre l'ancien gratuitement.</div>`;
  if (ep) h += ctHtml(ep, "♻️", "Intercommunalité : collecte des déchets, encombrants, déchetteries");
  h += `<a class="btn small light" href="${g("encombrants " + v.nom + " " + v.cp)}">🔎 Encombrants à ${esc(v.nom)}</a><a class="btn small light" href="${g("collecte déchets calendrier " + v.nom + " " + v.cp)}">🔎 Calendrier des poubelles</a>`;
  h += d.dech.length ? `<h3 style="margin-top:14px">Déchetteries les plus proches</h3>` + d.dech.map(x => ctHtml(x, "🚛", "")).join("")
    : `<p class="muted">Aucune déchetterie trouvée autour de vous dans l'annuaire officiel.</p>`;
  h += `<p class="muted" style="font-size:12.5px">Horaires des déchetteries : vérifiez sur le site de l'intercommunalité avant de vous déplacer.</p>`;
  h += `<h2>⚡ Énergie et eau</h2>` + (en ? callBtn(en[0], en[1]) : "") + callBtn("GRDF Urgence Sécurité Gaz", "0800473333") +
    `<p class="muted">💧 <b>Eau</b> : le numéro d'urgence de votre distributeur d'eau est sur votre facture. <a href="#carnet/num/new">L'ajouter à mes numéros</a></p>`;
  h += `<h2>🏠 Conseils logement gratuits</h2>`;
  h += d.adil.map(x => ctHtml(x, "⚖️", "Juristes gratuits : bail, loyer, charges, copropriété, achat")).join("");
  h += d.renov.length ? d.renov.map(x => ctHtml(x, "🔧", "France Rénov' : conseils travaux, isolation, chauffage, aides")).join("")
    : ctHtml({ nom: "France Rénov' (numéro national)", tel: "0808800700", site: "https://france-renov.gouv.fr" }, "🔧", "Conseils travaux et aides (MaPrimeRénov'), service gratuit");
  if (d.fs.length) h += d.fs.map(x => ctHtml(x, "🇫🇷", "Aide aux démarches administratives")).join("");
  h += `<h2>👮 Sécurité</h2>` + d.secu.map(x => ctHtml(x, "🚓", "")).join("") + callBtn("Police / gendarmerie (urgence)", "17");
  h += `<p class="muted" style="font-size:12.5px">Sources officielles : annuaire de l'administration (service-public.gouv.fr) et annuaire des déchetteries (ADEME). ${r.vieux ? "Pas de connexion : liste" : "Liste"} mise à jour ${depuis(r.t)}.</p>`;
  return h;
}
function viewContacts() {
  title("📞 Contacts", false); nav("contacts");
  const v = S.ville; CT = [];
  V.innerHTML = `${v ? `<div class="hello"><div><b>📍 ${esc(v.nom)}</b><div class="muted">${esc(v.cp)}${v.epciNom ? " · " + esc(v.epciNom) : ""}</div></div><a class="ville" href="#ville">Changer</a></div>` : ""}
    <div id="ccom">${v ? `<p class="muted">Recherche des contacts de votre commune…</p>` : ""}</div>
    <h2>⭐ Mes numéros</h2>
    ${S.numeros.length ? S.numeros.map(x => callBtn(x.l, x.n)).join("") : `<p class="muted">Plombier de confiance, assurance (assistance), syndic, propriétaire…</p>`}
    <a class="btn light" href="#carnet/numeros">Gérer mes numéros</a>
    <h2>🧰 Trouver un professionnel</h2>
    <div class="list"><a href="#pros"><span class="i">🧰</span><span>Plombier, électricien, chauffagiste…</span></a>
      <a href="#arnaque"><span class="i">🛡️</span><span>Éviter les arnaques au dépannage</span></a></div>`;
  const box = document.getElementById("ccom");
  box.onclick = e => { const b = e.target.closest("[data-save]"); if (b) { const c = CT[+b.dataset.save]; saveContact(c.nom, c.tel); } };
  if (!v) {
    box.innerHTML = `<div class="card"><h3>📍 Contacts de votre commune</h3><p class="muted">Indiquez votre commune : l'app ajoute automatiquement votre mairie, les services municipaux, la déchetterie, les encombrants, la gendarmerie et les conseils logement.</p><div id="vp"></div></div>`;
    villePicker(document.getElementById("vp"), () => { toast("Commune : " + S.ville.nom); viewContacts(); });
    return;
  }
  loadContacts(v).then(r => { if (document.getElementById("ccom") === box) box.innerHTML = communeHtml(r, v); })
    .catch(() => { box.innerHTML = `<div class="card"><p>📴 Pas de connexion : les contacts de votre commune s'afficheront dès le retour du réseau.</p>
      <a class="btn small light" href="https://lannuaire.service-public.gouv.fr/">Annuaire de l'administration</a></div>`; });
}
// Numéros de la commune déjà connus, pour la page Urgence (sans attendre le réseau).
function urgenceCommune() {
  const v = S.ville, c = v && CACHE["contacts:" + v.insee];
  if (!c) return "";
  const d = c.d, l = [];
  if (d.mairie[0] && d.mairie[0].tel) l.push(callBtn("Mairie de " + v.nom, d.mairie[0].tel));
  d.police.slice(0, 1).forEach(x => x.tel && l.push(callBtn("Police municipale", x.tel)));
  d.secu.forEach(x => x.tel && l.push(callBtn(nomCourt(x.nom).replace(/^Brigade de gendarmerie/, "Gendarmerie"), x.tel)));
  return l.length ? `<h2>📍 Ma commune</h2>${l.join("")}` : "";
}

// ───────── Branchement dans l'application ─────────
Object.assign(R, { "": viewAccueil, depanner: home, contacts: viewContacts, ville: viewVille });

// Démarrage
syncRappels();
render();
// Contacts de la commune : rafraîchis en arrière-plan (au plus une fois par semaine).
if (S.ville) setTimeout(() => loadContacts(S.ville).catch(() => {}), 1500);
