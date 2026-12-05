// SOS Maison — modes d'emploi : la notice de chaque appareil du carnet, trouvée sur internet
// et, dans l'application Android, gardée sur le téléphone pour la lire même sans connexion.
"use strict";

// Sites spécialisés qui publient des notices.
const NOTICE_SITES = ["manualslib", "modesdemploi", "manuall", "notice-utilisation", "manualzz", "mesnotices", "lesnotices",
  "safe-manuals", "tagniot", "usermanual.wiki", "bedienungsanleitu", "manua.ls", "gebruikershandleiding"];
// Site officiel des marques courantes (recherche limitée à ce site).
const MARQUE_SITE = {
  bosch: "bosch-home.fr", siemens: "siemens-home.bsh-group.com", neff: "neff-home.com", samsung: "samsung.com", lg: "lg.com",
  whirlpool: "whirlpool.fr", electrolux: "electrolux.fr", aeg: "aeg.fr", beko: "beko.com", miele: "miele.fr", brandt: "brandt.fr",
  smeg: "smeg.com", haier: "haier-europe.com", candy: "candy-home.com", hotpoint: "hotpoint.fr", indesit: "indesit.fr",
  liebherr: "liebherr.com", gorenje: "gorenje.com", philips: "philips.fr", dyson: "dyson.fr", delonghi: "delonghi.com",
  rowenta: "rowenta.fr", seb: "seb.fr", moulinex: "moulinex.fr", krups: "krups.fr", saunierduval: "saunierduval.fr",
  frisquet: "frisquet.com", viessmann: "viessmann.fr", chaffoteaux: "chaffoteaux.fr", elmleblanc: "elmleblanc.fr",
  atlantic: "atlantic.fr", daikin: "daikin.fr", thermor: "thermor.fr", vaillant: "vaillant.fr", ariston: "ariston.com",
  somfy: "somfy.fr", bubendorff: "bubendorff.com", aldes: "aldes.fr", panasonic: "panasonic.com", mitsubishi: "mitsubishi-electric.fr"
};
const slug = s => norm(s).replace(/[^a-z0-9]/g, "");
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return ""; } };
const gq = q => "https://www.google.com/search?q=" + encodeURIComponent(q);
const noticeQuery = a => ["notice", a.marque, a.modele || typeOf(a.type)[1]].filter(Boolean).join(" ");
const modesdemploiUrl = a => "https://www.modesdemploi.fr/" + norm(a.marque).trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") +
  "/" + slug(a.modele) + "/mode-d-emploi";

// ───────── Lecture de pages par l'application Android (le navigateur l'interdit à la page) ─────────
let webSeq = 0;
const webCb = {};
window.onWeb = (id, st, url, body) => { const f = webCb[id]; delete webCb[id]; if (f) f({ st, url, body }); };
const webGet = url => new Promise(res => {
  const id = ++webSeq; webCb[id] = res; N.web(id, url);
  setTimeout(() => { if (webCb[id]) { delete webCb[id]; res({ st: 0, url, body: "" }); } }, 45000);
});

// Résultats du moteur de recherche DuckDuckGo (version HTML simple). null = recherche refusée (trop de recherches).
function ddgParse(html) {
  const d = new DOMParser().parseFromString(html, "text/html");
  const rs = [...d.querySelectorAll(".result")];
  if (!rs.length) return /result__|No results|Aucun résultat/i.test(html) ? [] : null;
  return rs.filter(r => !/result--ad/.test(r.className)).map(r => {
    const a = r.querySelector("a.result__a"); if (!a) return null;
    let u = a.getAttribute("href") || "";
    const m = u.match(/[?&]uddg=([^&]+)/); if (m) u = decodeURIComponent(m[1]);
    if (u.startsWith("//")) u = "https:" + u;
    if (!/^https?:\/\//.test(u) || /duckduckgo\.com\/y\.js|bing\.com\/aclick/.test(u)) return null;
    const ty = a.querySelector(".result__type");
    if (ty) ty.remove();
    const sn = r.querySelector(".result__snippet");
    return { t: a.textContent.replace(/\s+/g, " ").trim(), u, s: sn ? sn.textContent.replace(/\s+/g, " ").trim().slice(0, 170) : "",
      pdf: !!(ty && /pdf/i.test(ty.textContent)) || /\.pdf($|[?#])/i.test(u) };
  }).filter(Boolean);
}

function noter(x, a) {
  const h = host(x.u), k = slug(x.t + " " + x.u + " " + x.s), mod = slug(a.modele), mq = slug(a.marque);
  x.h = h;
  x.off = mq.length > 1 && slug(h).includes(mq) && !NOTICE_SITES.some(s => h.includes(s));
  x.site = NOTICE_SITES.some(s => h.includes(s));
  x.mod = mod.length >= 3 && k.includes(mod);
  x.sc = (x.mod ? 6 : 0) + (x.pdf ? 3 : 0) + (x.off ? 3 : 0) + (x.site ? 1 : 0) + (/notice|mode d.emploi|manuel|instructions|utilisation/i.test(x.t) ? 1 : 0);
  return x;
}

// Recherche de la notice : DuckDuckGo + modesdemploi.fr (adresse prévisible quand le modèle est connu).
async function chercherNotice(a) {
  const q = noticeQuery(a);
  const jobs = [webGet("https://html.duckduckgo.com/html/?kl=fr-fr&q=" + encodeURIComponent(q + " pdf"))];
  if (a.marque && slug(a.modele).length >= 3) jobs.push(webGet(modesdemploiUrl(a)));
  const [dd, me] = await Promise.all(jobs);
  let items = dd.st === 200 ? ddgParse(dd.body) : null;
  const bloque = items === null;
  items = (items || []).map(x => noter(x, a));
  if (me && me.st === 200 && /\/mode-d-emploi/.test(me.url)) {
    const t = (me.body.match(/<title>([^<]+)/) || [])[1];
    const tt = document.createElement("textarea"); tt.innerHTML = t || "";
    if (!items.some(x => x.u.replace(/\/$/, "") === me.url.replace(/\/$/, "")))
      items.push(noter({ t: tt.value.replace(/\s*\|.*$/, "").trim() || "Mode d'emploi " + a.marque + " " + a.modele, u: me.url, s: "Lecture en ligne, en français.", pdf: false }, a));
  }
  // Avec un modèle : on garde ce qui le cite (ou les PDF du fabricant) ; sinon les mieux classés.
  let bons = items.filter(x => !slug(a.modele) || x.mod || (x.off && x.pdf));
  const doute = !bons.length && items.length > 0;
  if (doute) bons = items;
  bons.sort((x, y) => y.sc - x.sc);
  const parSite = {};   // au plus 2 résultats par site
  bons = bons.filter(x => (parSite[x.h] = (parSite[x.h] || 0) + 1) <= 2);
  return { q, d: today(), items: bons.slice(0, 10), doute, bloque: bloque && !bons.length, erreur: !dd.st && !bons.length };
}

// ───────── Notice choisie ─────────
const horsLigne = a => !!(N && N.noticeHas && a.notice && N.noticeHas(a.id));
let noticeAttente = null;
window.onNotice = (key, ok, msg, kb) => {
  const a = S.appareils.find(x => x.id === key);
  if (a && a.notice && ok) { a.notice.kb = kb; save(); toast("✅ Notice enregistrée : lisible même sans internet"); }
  else if (!ok) alert(msg || "Téléchargement impossible.");
  if (noticeAttente) { const f = noticeAttente; noticeAttente = null; f(ok); } else render();
};
function choisirNotice(a, x) {
  a.notice = { t: x.t, u: x.u, pdf: !!x.pdf, d: today() };
  if (N && N.noticeDelete) N.noticeDelete(a.id);
  save();
  if (N && N.noticeSave && x.pdf) N.noticeSave(a.id, x.u);
  else { toast(x.pdf ? "Notice enregistrée dans le carnet" : "Lien de la notice enregistré dans le carnet"); render(); }
}
function lireNotice(a) {
  if (horsLigne(a) && N.noticeRead(a.id, [a.marque, a.modele].filter(Boolean).join(" ") || "Notice")) return;
  if (a.notice) location.href = a.notice.u;
}

// ───────── Pages ─────────
const etatNotice = a => horsLigne(a) ? `<span class="st okk">✅ Notice sur le téléphone</span>`
  : a.notice ? `<span class="st okk">🔗 Notice en ligne enregistrée</span>` : `<span class="st muted">Pas encore de notice</span>`;

function viewNotice(id) {
  if (id === "libre") return noticeLibre();
  if (id) { const a = S.appareils.find(x => x.id === id); if (a) return noticeAppareil(a); }
  title("📘 Modes d'emploi", false); nav("carnet");
  V.innerHTML = `<p class="muted" style="margin-top:4px">La notice de vos appareils, trouvée sur internet${N ? " et gardée sur le téléphone : elle reste lisible même sans connexion" : ""}.</p>
    ${S.appareils.length ? S.appareils.map(a => {
      const ty = typeOf(a.type), ph = photo(a.id);
      return `<a class="card" href="#notice/${a.id}" style="display:block;color:inherit"><div class="app">${ph ? `<img src="${ph}" alt="">` : `<div class="ph">${(byId(CATS, ty[2]) || { ico: "🔧" }).ico}</div>`}
        <div style="flex:1"><b>${esc(a.nom || ty[1])}</b><div class="muted">${esc([a.marque, a.modele].filter(Boolean).join(" · ") || "Marque et modèle à indiquer")}</div>${etatNotice(a)}</div>
        <span style="font-size:22px;color:var(--gris)">›</span></div></a>`;
    }).join("") : `<div class="empty">📒 Aucun appareil dans votre carnet pour l'instant.<br>Ajoutez-les avec leur marque et leur modèle : l'application ira chercher leur notice.</div>`}
    <a class="btn light" href="#carnet/app/new">+ Ajouter un appareil au carnet</a>
    <a class="btn" href="#notice/libre">🔎 Chercher la notice d'un autre appareil</a>
    <div class="info">💡 Le modèle exact (ou la « référence ») est écrit sur la plaque signalétique : porte du lave-linge ou du lave-vaisselle,
      intérieur du frigo, arrière ou dessous de l'appareil, sous le capot de la chaudière.</div>`;
}

function noticeLibre() {
  title("🔎 Chercher une notice", true); nav("carnet");
  const t = JSON.parse(sessionStorage.getItem("notice_libre") || "null") || { id: "libre", type: "autre", marque: "", modele: "" };
  V.innerHTML = `<label>Type d'appareil</label><select id="n-type">${TYPES.map(x => `<option value="${x[0]}" ${x[0] === t.type ? "selected" : ""}>${esc(x[1])}</option>`).join("")}</select>
    <label>Marque</label><input id="n-marque" value="${esc(t.marque)}" placeholder="ex. : Bosch, Saunier Duval…">
    <label>Modèle / référence</label><input id="n-modele" value="${esc(t.modele)}" placeholder="Sur la plaque signalétique">
    <button class="btn" id="n-go">🔎 Chercher la notice</button><div id="n-res"></div>`;
  const lire = () => ({ id: "libre", type: document.getElementById("n-type").value, marque: document.getElementById("n-marque").value.trim(),
    modele: document.getElementById("n-modele").value.trim() });
  const go = () => {
    const a = lire();
    if (!a.marque) { toast("Indiquez au moins la marque"); return; }
    sessionStorage.setItem("notice_libre", JSON.stringify(a));
    resultats(document.getElementById("n-res"), a, true, x => {
      // « C'est ma notice » : l'appareil entre dans le carnet avec sa notice.
      const nv = { id: uid(), type: a.type, marque: a.marque, modele: a.modele, garantie: "2", nr: a.nr };
      S.appareils.push(nv); syncRappels(); sessionStorage.removeItem("notice_libre");
      location.replace("#notice/" + nv.id);
      choisirNotice(nv, x);
    });
  };
  document.getElementById("n-go").onclick = go;
  if (t.marque) go();
}

function noticeAppareil(a) {
  const ty = typeOf(a.type), nom = a.nom || ty[1];
  title("📘 Mode d'emploi", true); nav("carnet");
  const hl = horsLigne(a);
  V.innerHTML = `<div class="card"><div class="app">${photo(a.id) ? `<img src="${photo(a.id)}" alt="">` : `<div class="ph">${(byId(CATS, ty[2]) || { ico: "🔧" }).ico}</div>`}
      <div style="flex:1"><b>${esc(nom)}</b><div class="muted">${esc([a.marque, a.modele].filter(Boolean).join(" · ") || ty[1])}</div></div></div>
      ${!a.marque || !a.modele ? `<div class="info" style="margin-bottom:0">Indiquez ${!a.marque ? "la marque et le modèle" : "le modèle exact"} de l'appareil pour trouver la bonne notice
        (sur la plaque signalétique). <a class="btn small" href="#carnet/app/${a.id}">✏️ Compléter</a></div>` : ""}</div>
    ${a.notice ? `<h2>Ma notice</h2><div class="card nmine">
      <b>📘 ${esc(a.notice.t)}</b><div class="muted">${esc(host(a.notice.u))}${hl && a.notice.kb ? " · " + (a.notice.kb > 1024 ? (a.notice.kb / 1024).toFixed(1) + " Mo" : a.notice.kb + " Ko") : ""}</div>
      ${hl ? `<button class="btn ok" id="n-lire">📖 Lire la notice <small style="font-weight:600">(même sans internet)</small></button>`
        : `<a class="btn ok" href="${esc(a.notice.u)}">📖 Ouvrir la notice</a>`}
      <div>${hl ? `<a class="btn small light" href="${esc(a.notice.u)}">🌐 Version en ligne</a>` : ""}
      ${N && a.notice.pdf && !hl ? `<button class="btn small light" id="n-dl">⬇️ Garder sur le téléphone</button>` : ""}
      <button class="btn small light" id="n-del">✖ Retirer</button></div></div>` : ""}
    <h2>${a.notice ? "Autres résultats" : "Notices trouvées sur internet"}</h2><div id="n-res"></div>
    ${ty[3] ? `<a class="btn light" href="#codes/${encodeURIComponent(ty[3])}/${encodeURIComponent(a.marque || "")}">🔢 Codes erreur ${esc(ty[3].toLowerCase())}</a>` : ""}
    ${ty[2] ? `<a class="btn light" href="#cat/${ty[2]}">🛠️ Dépanner : ${esc((byId(CATS, ty[2]) || {}).n || "")}</a>` : ""}`;
  const q = id => document.getElementById(id);
  if (q("n-lire")) q("n-lire").onclick = () => lireNotice(a);
  if (q("n-dl")) q("n-dl").onclick = () => N.noticeSave(a.id, a.notice.u);
  if (q("n-del")) q("n-del").onclick = () => {
    if (!confirm("Retirer cette notice du carnet ?")) return;
    if (N && N.noticeDelete) N.noticeDelete(a.id);
    delete a.notice; save(); render();
  };
  if (a.marque) resultats(q("n-res"), a, false, x => choisirNotice(a, x));
  else q("n-res").innerHTML = `<div class="empty">Indiquez la marque pour lancer la recherche.</div>`;
}

// Liste des notices trouvées + autres moyens de chercher (liens) + lien collé à la main.
function resultats(box, a, libre, choisir) {
  const liens = () => {
    const site = MARQUE_SITE[slug(a.marque)];
    return `<div class="card"><b>🔎 Chercher aussi</b>
      <div><a class="btn small light" href="${gq(noticeQuery(a) + " filetype:pdf")}">📄 Notices PDF (Google)</a>
      ${site ? `<a class="btn small light" href="${gq(noticeQuery(a) + " site:" + site)}">🏭 Site officiel ${esc(a.marque)}</a>` : ""}
      ${slug(a.modele).length >= 3 ? `<a class="btn small light" href="${modesdemploiUrl(a)}">📖 modesdemploi.fr</a>` : ""}</div>
      <label style="margin-top:12px">Vous avez trouvé la notice ? Collez son lien :</label>
      <div style="display:flex;gap:6px"><input id="n-url" type="url" placeholder="https://…" style="flex:1">
      <button class="btn small" id="n-urlok" style="margin:0">OK</button></div></div>`;
  };
  const draw = r => {
    const it = (r && r.items) || [];
    let h = "";
    if (!N) h = `<div class="info">Sur iPhone et dans le navigateur, la recherche se fait avec les boutons ci-dessous.
      Une fois la notice trouvée, collez son lien : il restera dans votre carnet.</div>`;
    else if (!r) h = `<div class="card"><p class="muted">🔎 Recherche de la notice ${esc(a.marque + " " + (a.modele || ""))}…</p></div>`;
    else if (!it.length) h = `<div class="info">${r.erreur ? "📡 Pas de connexion internet : recherche impossible pour l'instant."
      : r.bloque ? "Le moteur de recherche n'a pas répondu (trop de recherches à la suite). Réessayez plus tard ou utilisez les boutons ci-dessous."
      : "Aucune notice trouvée automatiquement. Vérifiez le modèle sur la plaque, ou utilisez les boutons ci-dessous."}</div>`;
    else h = (r.doute ? `<div class="info">Aucun résultat ne cite exactement le modèle « ${esc(a.modele)} » : vérifiez bien avant de choisir.</div>` : "") +
      it.map((x, i) => {
        const cur = a.notice && a.notice.u === x.u;
        const bd = x.pdf && x.off ? `<span class="nb v">📄 PDF du fabricant</span>` : x.pdf ? `<span class="nb">📄 PDF</span>`
          : x.off ? `<span class="nb v">🏭 Site du fabricant</span>` : x.site ? `<span class="nb">📖 Lecture en ligne</span>` : `<span class="nb g">🔗 Page web</span>`;
        return `<div class="card nres">${bd}${x.mod ? `<span class="nb v">✓ ${esc(a.modele)}</span>` : slug(a.modele) ? `<span class="nb o">⚠️ Modèle à vérifier</span>` : ""}
          <b>${esc(x.t)}</b><div class="muted">${esc(x.h)}</div>${x.s ? `<p class="muted" style="font-size:13.5px;margin:4px 0 0">${esc(x.s)}</p>` : ""}
          <div><a class="btn small light" href="${esc(x.u)}">🌐 Ouvrir</a>
          ${cur ? `<span class="st okk" style="margin-left:4px">⭐ Votre notice</span>` : `<button class="btn small" data-pick="${i}">⭐ C'est ma notice</button>`}</div></div>`;
      }).join("") + `<p class="muted" style="font-size:12.5px">Résultats du moteur de recherche DuckDuckGo et de modesdemploi.fr, du ${fr(r.d)}.
        <a href="#" id="n-again">Relancer la recherche</a></p>`;
    box.innerHTML = h + liens();
    box.querySelectorAll("[data-pick]").forEach(b => b.onclick = () => choisir(it[+b.dataset.pick]));
    const ag = document.getElementById("n-again");
    if (ag) ag.onclick = e => { e.preventDefault(); lancer(true); };
    document.getElementById("n-urlok").onclick = () => {
      let u = document.getElementById("n-url").value.trim();
      if (!/^https?:\/\/\S+\.\S+/.test(u)) { toast("Collez un lien qui commence par https://"); return; }
      choisir({ t: "Notice " + [a.marque, a.modele].filter(Boolean).join(" "), u, pdf: /\.pdf($|[?#])/i.test(u) });
    };
  };
  const lancer = force => {
    if (!N || !N.web) return draw(null);
    const q = noticeQuery(a);
    // Résultats gardés 30 jours (la recherche ne se refait pas à chaque visite).
    if (!force && a.nr && a.nr.q === q && a.nr.items.length && days(a.nr.d) > -30) return draw(a.nr);
    draw(null);
    chercherNotice(a).then(r => {
      if (r.items.length) { a.nr = r; if (!libre) save(); }
      if (box.isConnected) draw(r);
    });
  };
  lancer(false);
}

R.notice = viewNotice;
