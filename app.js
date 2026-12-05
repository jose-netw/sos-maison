// SOS Maison — logique de l'interface (fonctionne sans internet).
"use strict";
const VERSION = "1.5";
const V = document.getElementById("view");
const N = window.Android || null;          // pont vers l'app Android (absent dans un navigateur)
// Hauteur des barres du téléphone transmise par l'app Android (en px CSS).
window.setInsets = (t, b) => { const r = document.documentElement.style; r.setProperty("--sat", t + "px"); r.setProperty("--sab", b + "px"); };
if (N && N.insets) { const i = String(N.insets()).split(","); setInsets(+i[0] || 0, +i[1] || 0); }
const LVL = { v: "Faisable", o: "Prudence", r: "Pro obligatoire" };
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’']/g, " ").replace(/\s+/g, " ");
const byId = (arr, id) => arr.find(x => x.id === id);

// ───────── Stockage ─────────
const KEY = "sosmaison";
const DEF = () => ({ appareils: [], entretien: {}, journal: [], numeros: [], dept: "", vu: "" });
let S = (() => { try { return Object.assign(DEF(), JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) { return DEF(); } })();
function save() { localStorage.setItem(KEY, JSON.stringify(S)); }
function photo(id, data) {
  if (data === undefined) return localStorage.getItem("photo_" + id);
  if (data === null) localStorage.removeItem("photo_" + id); else localStorage.setItem("photo_" + id, data);
}
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// ───────── Dates ─────────
const iso = d => { const z = n => String(n).padStart(2, "0"); return d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate()); };
const today = () => iso(new Date());
const parse = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const addMonths = (s, m) => { const d = parse(s); const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + m);
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return iso(d); };
const days = s => Math.round((parse(s) - parse(today())) / 864e5);
const MOIS = ["janv.", "févr.", "mars", "avril", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const fr = s => { if (!s) return ""; const d = parse(s); return d.getDate() + " " + MOIS[d.getMonth()] + " " + d.getFullYear(); };

// ───────── Petits utilitaires d'interface ─────────
function toast(t) {
  let el = document.querySelector(".toast");
  if (!el) { el = document.createElement("div"); el.className = "toast"; document.body.appendChild(el); }
  el.textContent = t; el.classList.add("show"); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove("show"), 2200);
}
const tel = n => String(n).replace(/[^0-9+]/g, "");
const fmtTel = n => { n = tel(n).replace(/^\+33/, "0"); if (/^08\d{8}$/.test(n)) return n.replace(/^0(\d{3})(\d{2})(\d{2})(\d{2})$/, "0 $1 $2 $3 $4");
  return n.length === 10 ? n.replace(/(\d{2})(?=\d)/g, "$1 ") : n; };
// Texte d'une étape : « Titre d'une autre fiche » devient un lien vers cette fiche.
function stepHtml(s) {
  return esc(s).replace(/«\s*([^»]+?)\s*»/g, (m, t) => {
    const k = norm(t), p = k.length >= 8 && PB.find(x => norm(x.t).startsWith(k));
    return p ? `<a href="#pb/${p.id}" style="font-weight:600">« ${t} »</a>` : m;
  });
}
const callBtn = (label, num) => `<a class="call" href="tel:${tel(num)}"><span>📞 ${esc(label)}</span><b>${esc(fmtTel(num))}</b></a>`;
const mapsUrl = q => "https://www.google.com/maps/search/" + encodeURIComponent(q) + "/";
function go(h) { location.hash = h; }
const IOS = !N && /iphone|ipad|ipod/i.test(navigator.userAgent);
const INSTALLED = !!(navigator.standalone || (window.matchMedia && matchMedia("(display-mode: standalone)").matches));
// Partager un texte : appli Android, feuille de partage de l'iPhone, ou copie.
function shareText(t) {
  if (N) return N.share(t);
  if (navigator.share) return navigator.share({ text: t }).catch(() => {});
  if (navigator.clipboard) navigator.clipboard.writeText(t).then(() => toast("Copié : collez-le dans un message"));
}
// Fermer un formulaire : page précédente si elle existe, sinon l'onglet indiqué.
function done(fallback) { if (history.length > 1) history.back(); else location.replace("#" + fallback); }
function title(t, sub) { document.getElementById("title").textContent = t; document.body.classList.toggle("sub", !!sub); }
function nav(tab) { document.querySelectorAll("#nav a").forEach(a => a.classList.toggle("on", a.dataset.t === tab)); }

function enedis() {
  const d = (S.dept || "").toUpperCase();
  if (/^(0[1-9]|[1-8]\d|9[0-5])$/.test(d)) return ["Dépannage Enedis (" + d + ")", "09726750" + d];
  return null;
}

// ───────── Routeur ─────────
const R = {
  "": home, cat: viewCat, pb: viewPb, urgence: viewUrg, codes: viewCodes, carnet: viewCarnet,
  pros: viewPros, pro: viewPro, arnaque: viewArnaque, reglages: viewReglages, bienvenue: viewWelcome
};
function render() {
  const parts = decodeURIComponent(location.hash.replace(/^#\/?/, "")).split("/");
  if (!S.vu && parts[0] !== "bienvenue") { location.replace("#bienvenue"); return; }
  const f = R[parts[0]] || R[""];
  document.getElementById("nav").style.display = "";
  V.innerHTML = "";
  f(...parts.slice(1));
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", render);

// ───────── Accueil ─────────
function home() {
  title("🛠️ Dépanner", false); nav("home");
  const late = ENT.filter(t => S.entretien[t.id] && S.entretien[t.id].on && due(t) !== null && days(due(t)) < 0).length;
  V.innerHTML = `
    <input class="search" id="q" type="search" placeholder="Votre panne (ex. : fuite, F28…)" autocomplete="off">
    <div id="res"></div>
    <div id="homebody">
      <a class="bigsos" href="#urgence"><span class="i">🚨</span><span>Urgence<small>Gaz, monoxyde, feu, fuite, coupure, lampe torche</small></span></a>
      ${late ? `<a class="warn-banner" href="#carnet/entretien">⏰ ${late} entretien${late > 1 ? "s" : ""} en retard : voir le carnet</a>` : ""}
      <h2>Quel est le problème ?</h2>
      <div class="grid">${CATS.map(c => `<a class="tile" style="--c:${c.c}" href="#cat/${c.id}"><span class="i">${c.ico}</span><b>${esc(c.n)}</b>
        <small>${PB.filter(p => p.cat === c.id).length} pannes</small></a>`).join("")}</div>
      <h2>Et aussi</h2>
      <div class="grid">
        <a class="tile" href="#codes"><span class="i">🔢</span><b>Codes erreur</b><small>Chaudière, lave-linge…</small></a>
        <a class="tile" href="#carnet"><span class="i">📒</span><b>Mon carnet</b><small>Appareils, entretiens</small></a>
        <a class="tile" href="#pros"><span class="i">🧰</span><b>Trouver un pro</b><small>Prix, bien choisir</small></a>
        <a class="tile" href="#arnaque"><span class="i">🛡️</span><b>Anti-arnaque</b><small>Vos droits</small></a>
      </div>
      <p class="muted" style="text-align:center;margin-top:22px"><a href="#reglages">⚙️ Réglages et à propos</a></p>
    </div>`;
  const q = document.getElementById("q");
  q.addEventListener("input", () => search(q.value));
  // Recherche lancée depuis l'écran d'accueil
  const pend = sessionStorage.getItem("q");
  if (pend) { sessionStorage.removeItem("q"); q.value = pend; search(pend); }
}

function search(q) {
  const res = document.getElementById("res"), body = document.getElementById("homebody");
  const words = norm(q).split(/\s+/).filter(w => w.length > 1);
  if (!words.length) { res.innerHTML = ""; body.style.display = ""; return; }
  body.style.display = "none";
  const score = txt => words.reduce((s, w) => s + (txt.includes(w) ? 1 : 0), 0);
  const need = words.length <= 2 ? words.length : Math.ceil(words.length * 0.6);
  const all = PB.map(p => ({ p, m: score(norm(p.t + " " + p.k)), t: score(norm(p.t)) }));
  let pbs = all.filter(x => x.m >= need);
  if (!pbs.length) pbs = all.filter(x => x.m >= 1);          // rien de précis : on élargit
  pbs = pbs.sort((a, b) => (b.m - a.m) || (b.t - a.t)).slice(0, 12);
  const qc = norm(q).replace(/[\s.]/g, "");
  const codes = CODES.filter(c => qc.length >= 2 && (norm(c[2]).replace(/[\s.()]/g, "").includes(qc) ||
    words.every(w => norm(c[0] + " " + c[1] + " " + c[2]).includes(w)))).slice(0, 10);
  res.innerHTML = (pbs.length ? `<h2>Pannes</h2><div class="list">${pbs.map(x => pbItem(x.p)).join("")}</div>` : "") +
    (codes.length ? `<h2>Codes erreur</h2>${codes.map(codeCard).join("")}` : "") +
    (!pbs.length && !codes.length ? `<div class="empty">Rien trouvé. Essayez d'autres mots, ou parcourez les catégories.<br><br>
      <a class="btn light" href="#codes">🔢 Chercher un code erreur</a></div>` : "");
}

function pbItem(p) {
  const lv = [...new Set(p.p.map(x => x.n))];
  return `<a href="#pb/${p.id}"><span>${esc(p.t)}</span><span class="dots">${lv.map(l => `<i class="dot ${l}"></i>`).join("")}</span></a>`;
}

function viewCat(id) {
  const c = byId(CATS, id); if (!c) return home();
  title(c.ico + " " + c.n, true); nav("home");
  V.innerHTML = `<p class="muted">Choisissez ce qui ressemble le plus à votre problème.</p>
    <div class="list">${PB.filter(p => p.cat === id).map(pbItem).join("")}</div>
    <div class="legend muted"><div><i class="dot v"></i>Faisable soi-même</div><div><i class="dot o"></i>Avec prudence</div><div><i class="dot r"></i>Professionnel obligatoire</div></div>`;
}

// ───────── Diagnostic guidé ─────────
function viewPb(id, step) {
  const p = byId(PB, id); if (!p) return home();
  const c = byId(CATS, p.cat);
  title(c.ico + " " + c.n, true); nav("home");
  const n = p.p.length;
  if (step === "ok") return pbOk(p);
  if (step === "fin") return pbFin(p);
  const i = parseInt(step, 10);
  if (!i) {
    V.innerHTML = `<h2 style="margin-top:4px">${esc(p.t)}</h2>
      ${p.alerte ? `<div class="alerte">⚠️ ${esc(p.alerte)}</div>` : ""}
      <p>On va vérifier <b>${n} piste${n > 1 ? "s" : ""}</b>, de la plus simple à la plus rare :</p>
      <div class="card">${p.p.map((x, k) => `<div class="ent" style="padding:6px 0"><i class="dot ${x.n}"></i><span class="txt">${k + 1}. ${esc(x.t)}</span></div>`).join("")}</div>
      ${p.info ? `<div class="info">💡 ${esc(p.info)}</div>` : ""}
      ${p.codes ? `<a class="btn light" href="#codes/${encodeURIComponent(p.codes)}">🔢 Un code s'affiche ? Voir les codes ${esc(p.codes.toLowerCase())}</a>` : ""}
      <a class="btn" href="#pb/${p.id}/1">Commencer le diagnostic ›</a>
      <a class="btn no" href="#pb/${p.id}/fin">Je préfère appeler un professionnel</a>`;
    return;
  }
  const x = p.p[i - 1]; if (!x) return go("pb/" + p.id + "/fin");
  const next = i < n ? `#pb/${p.id}/${i + 1}` : `#pb/${p.id}/fin`;
  V.innerHTML = `<div class="muted">${esc(p.t)}</div>
    <div class="progress"><div style="width:${Math.round(i / n * 100)}%"></div></div>
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <span class="muted">Piste ${i} sur ${n}</span><span class="badge ${x.n}">${LVL[x.n]}</span></div>
      <h3 style="font-size:19px">${esc(x.t)}</h3>
      <p>${stepHtml(x.d)}</p>
      ${x.e && x.e.length ? `<ol class="steps">${x.e.map(s => `<li>${stepHtml(s)}</li>`).join("")}</ol>` : ""}
      ${x.o ? `<p class="muted">🧰 <b>Il vous faut :</b> ${esc(x.o)}</p>` : ""}
      ${x.a ? `<div class="attention">⚠️ ${esc(x.a)}</div>` : ""}
      ${x.n === "r" ? `<div class="alerte" style="font-weight:500">🔴 Ne le faites pas vous-même : c'est le travail d'un professionnel.</div>` : ""}
    </div>
    ${x.n === "r"
      ? `<a class="btn" href="#pb/${p.id}/fin">🧰 Trouver un professionnel</a>${i < n ? `<a class="btn no" href="${next}">Voir la piste suivante ›</a>` : ""}`
      : `<a class="btn ok" href="#pb/${p.id}/ok">✅ C'est réparé !</a><a class="btn no" href="${next}">❌ Toujours en panne : ${i < n ? "piste suivante ›" : "que faire ?"}</a>`}`;
}

function pbOk(p) {
  V.innerHTML = `<div class="hero-ok">🎉</div><h2 style="text-align:center">Bravo, c'est réparé !</h2>
    <p style="text-align:center" class="muted">Vous venez d'économiser un déplacement.</p>
    <button class="btn" id="note">📒 Noter dans mon journal</button>
    <a class="btn no" href="#">Retour à l'accueil</a>`;
  document.getElementById("note").onclick = () => {
    S.journal.unshift({ id: uid(), date: today(), t: p.t, qui: "Moi-même", cout: "", notes: "Réparé grâce à SOS Maison" });
    save(); toast("Ajouté au journal"); go("carnet/journal");
  };
}

function pbFin(p) {
  const pro = PROS[p.pro];
  const resume = "Panne : " + p.t + "\nDéjà vérifié :\n" + p.p.filter(x => x.n !== "r").map(x => "- " + x.t).join("\n");
  V.innerHTML = `<h2 style="margin-top:4px">Faire appel à un professionnel</h2>
    <p>Ce n'est pas un échec : vous avez éliminé les causes simples. <b>Dites-le au professionnel</b>, il gagnera du temps (et vous de l'argent).</p>
    ${proCard(p.pro)}
    <div class="card"><h3>📋 Résumé à lui transmettre</h3><p class="muted" style="white-space:pre-line">${esc(resume)}</p>
      <button class="btn light" id="share">Envoyer ce résumé (SMS, WhatsApp…)</button></div>
    <a class="btn no" href="#arnaque">🛡️ Éviter les arnaques au dépannage</a>`;
  const sh = document.getElementById("share"); if (sh) sh.onclick = () => shareText(resume);
}

function proCard(id) {
  const p = PROS[id];
  const mine = S.numeros.filter(x => norm(x.l).includes(norm(p.n).split(/[ /]/)[0]));
  return `<div class="card"><h3>${p.ico} ${esc(p.n)}</h3><p>${esc(p.fait)}</p>
    <p class="muted">💶 <b>Prix habituels :</b> ${esc(p.prix)} Plus cher le soir, le week-end et les jours fériés.</p>
    ${mine.map(x => callBtn(x.l, x.n)).join("")}
    <a class="btn" href="${mapsUrl(p.q)}">📍 Trouver autour de moi (carte et avis)</a>
    <p class="muted">Dans la carte, choisissez une note d'au moins <b>4,5 ★</b> avec <b>beaucoup d'avis récents</b>. Voir <a href="#pro/${id}">comment bien choisir</a>.</p></div>`;
}

// ───────── Urgence ─────────
let torchOn = false;
function viewUrg(open) {
  title("🚨 Urgence", true); nav("");
  const en = enedis();
  V.innerHTML = `
    ${N && N.hasTorch() ? `<button class="torch ${torchOn ? "on" : ""}" id="torch">🔦 Lampe torche : ${torchOn ? "ALLUMÉE" : "éteinte"}</button>` : ""}
    ${URG.map(u => `<details class="urg" ${open === u.id ? "open" : ""}><summary><span style="font-size:24px">${u.ico}</span>${esc(u.t)}</summary><div class="in">
      ${u.d ? `<p>${esc(u.d)}</p>` : ""}
      <ol class="steps">${u.e.map(s => `<li>${esc(s)}</li>`).join("")}</ol>
      ${(u.calls || []).map(c => callBtn(c[0], c[1])).join("")}
      ${u.enedis ? (en ? callBtn(en[0], en[1]) : `<p class="muted">Numéro Enedis : indiquez <a href="#ville">votre commune</a>, ou regardez votre facture d'électricité.</p>`) : ""}
      ${u.pb ? `<a class="btn light" href="#pb/${u.pb}">Ensuite : diagnostic guidé ›</a>` : ""}
    </div></details>`).join("")}
    <h2>Numéros d'urgence</h2>
    ${callBtn("Urgences (Europe)", "112")}${callBtn("Pompiers", "18")}${callBtn("SAMU", "15")}${callBtn("Police / gendarmerie", "17")}
    ${callBtn("Urgences par SMS (sourds, malentendants)", "114")}${callBtn("GRDF Urgence Sécurité Gaz", "0800473333")}
    ${en ? callBtn(en[0], en[1]) : ""}
    ${urgenceCommune()}
    ${S.numeros.length ? `<h2>Mes numéros</h2>${S.numeros.map(x => callBtn(x.l, x.n)).join("")}` : ""}
    <a class="btn light" href="#carnet/numeros">+ Ajouter mes numéros (plombier, assurance, syndic…)</a>`;
  const t = document.getElementById("torch");
  if (t) t.onclick = () => {
    if (N.torch(!torchOn)) { torchOn = !torchOn; t.classList.toggle("on", torchOn); t.textContent = "🔦 Lampe torche : " + (torchOn ? "ALLUMÉE" : "éteinte"); }
    else toast("Lampe indisponible sur ce téléphone");
  };
}

// ───────── Codes erreur ─────────
const CODE_TYPES = ["Chaudière", "Lave-linge", "Lave-vaisselle", "Plaque"];
function codeCard(c) {
  return `<div class="card code"><div class="c">${esc(c[2])}</div><div style="flex:1">
    <div class="muted">${esc(c[0])} · ${esc(c[1])}</div><b>${esc(c[3])}</b>
    <p><span class="badge ${c[5]}" style="font-size:11.5px">${LVL[c[5]]}</span> ${esc(c[4])}</p>
    ${c[6] ? `<a href="#pb/${c[6]}">Voir le diagnostic guidé ›</a>` : ""}</div></div>`;
}
function viewCodes(type, marque) {
  title("🔢 Codes erreur", false); nav("codes");
  let t = type || "", q = marque || "";
  V.innerHTML = `<input class="search" id="cq" type="search" placeholder="Code ou marque (ex. : F28, E18, Samsung)" value="${esc(q)}">
    <div class="chips" id="chips"></div><div id="cl"></div>`;
  const draw = () => {
    document.getElementById("chips").innerHTML = ["", ...CODE_TYPES].map(x => `<a class="chip ${x === t ? "on" : ""}" data-t="${esc(x)}">${x || "Tous"}</a>`).join("");
    document.querySelectorAll(".chip").forEach(el => el.onclick = () => { t = el.dataset.t; draw(); });
    const qq = norm(q), qc = qq.replace(/[\s.()]/g, "");
    const list = CODES.filter(c => (!t || c[0] === t) && (!qq || norm(c[1]).includes(qq) || norm(c[2]).replace(/[\s.()]/g, "").includes(qc) || norm(c[3]).includes(qq)));
    document.getElementById("cl").innerHTML = (list.length ? list.map(codeCard).join("") : `<div class="empty">Aucun code trouvé.</div>`) +
      `<div class="info">Votre code n'est pas dans la liste ? Il est expliqué dans la notice de l'appareil.
       <a class="btn small" href="https://www.google.com/search?q=${encodeURIComponent(("code erreur " + (q || "") + " " + (t || "") + " " + (marque && marque !== q ? marque : "")).replace(/\s+/g, " ").trim())}">🔎 Chercher en ligne</a></div>
       <p class="muted">Les significations indiquées sont les plus courantes ; elles peuvent varier selon le modèle. En cas de doute, la notice fait foi.</p>`;
  };
  document.getElementById("cq").addEventListener("input", e => { q = e.target.value; draw(); });
  draw();
}

// ───────── Carnet ─────────
function viewCarnet(tab, sub) {
  tab = tab || "appareils";
  title("📒 Mon carnet", false); nav("carnet");
  if (tab === "app" && sub) return formAppareil(sub);
  if (tab === "jour" && sub) return formJournal(sub);
  if (tab === "num" && sub) return formNumero(sub);
  const tabs = [["appareils", "Appareils"], ["entretien", "Entretien"], ["journal", "Journal"], ["numeros", "Numéros"]];
  V.innerHTML = `<div class="tabs">${tabs.map(([k, l]) => `<a class="${k === tab ? "on" : ""}" href="#carnet/${k}" onclick="location.replace(this.href);return false">${l}</a>`).join("")}</div><div id="ct"></div>`;
  const ct = document.getElementById("ct");
  ({ appareils: tabAppareils, entretien: tabEntretien, journal: tabJournal, numeros: tabNumeros }[tab] || tabAppareils)(ct);
}

const typeOf = id => TYPES.find(t => t[0] === id) || TYPES[TYPES.length - 1];
function tabAppareils(ct) {
  ct.innerHTML = (S.appareils.length ? S.appareils.map(a => {
    const ty = typeOf(a.type), ph = photo(a.id);
    let gar = "";
    if (a.achat) {
      const fin = addMonths(a.achat, 12 * (parseFloat(a.garantie) || 0)), d = days(fin);
      gar = d >= 0 ? `<span class="st ${d < 60 ? "soon" : "okk"}">Garantie jusqu'au ${fr(fin)}</span>` : `<span class="st muted">Garantie terminée</span>`;
    }
    return `<div class="card"><div class="app">${ph ? `<img src="${ph}" alt="">` : `<div class="ph">${(byId(CATS, ty[2]) || { ico: "🔧" }).ico}</div>`}
      <div style="flex:1"><b>${esc(a.nom || ty[1])}</b><div class="muted">${esc([a.marque, a.modele].filter(Boolean).join(" · ") || ty[1])}</div>${gar}</div></div>
      ${a.notes ? `<p class="muted">${esc(a.notes)}</p>` : ""}
      <div><a class="btn small light" href="#notice/${a.id}">📘 ${a.notice ? "Mode d'emploi" : "Trouver la notice"}</a>
      ${ty[3] ? `<a class="btn small light" href="#codes/${encodeURIComponent(ty[3])}/${encodeURIComponent(a.marque || "")}">🔢 Codes</a>` : ""}
      ${ty[2] ? `<a class="btn small light" href="#cat/${ty[2]}">🛠️ Dépanner</a>` : ""}
      <a class="btn small light" href="#carnet/app/${a.id}">✏️ Modifier</a></div></div>`;
  }).join("") : `<div class="empty">📷 Ajoutez vos appareils : chaudière, lave-linge, frigo…<br>Avec la photo de leur plaque (marque, modèle, numéro de série), vous aurez tout sous la main le jour de la panne.</div>`) +
    `<a class="btn" href="#carnet/app/new">+ Ajouter un appareil</a>`;
}

function formAppareil(id) {
  const a = id === "new" ? { id: uid(), type: "lave-linge", garantie: "2" } : (S.appareils.find(x => x.id === id) || null);
  if (!a) return go("carnet/appareils");
  let ph = photo(a.id);
  V.innerHTML = `<h2 style="margin-top:4px">${id === "new" ? "Nouvel appareil" : "Modifier l'appareil"}</h2>
    <label>Type</label><select id="f-type">${TYPES.map(t => `<option value="${t[0]}" ${t[0] === a.type ? "selected" : ""}>${esc(t[1])}</option>`).join("")}</select>
    <label>Nom (facultatif)</label><input id="f-nom" value="${esc(a.nom)}" placeholder="ex. : Lave-linge de la buanderie">
    <label>Marque</label><input id="f-marque" value="${esc(a.marque)}" placeholder="ex. : Bosch">
    <label>Modèle / référence</label><input id="f-modele" value="${esc(a.modele)}" placeholder="Sur la plaque signalétique">
    <label>Date d'achat ou d'installation</label><input id="f-achat" type="date" value="${esc(a.achat)}">
    <label>Garantie (années)</label><input id="f-gar" type="number" min="0" max="15" step="1" value="${esc(a.garantie)}">
    <label>Photo de la plaque ou de l'appareil</label>
    <div id="ph">${ph ? `<img src="${ph}" style="max-width:100%;border-radius:10px">` : ""}</div>
    <label class="btn light" style="font-weight:700;margin-top:6px">📷 ${ph ? "Changer la photo" : "Prendre ou choisir une photo"}<input id="f-photo" type="file" accept="image/*" style="display:none"></label>
    <label>Notes</label><textarea id="f-notes" placeholder="N° de série, vendeur, réparations…">${esc(a.notes)}</textarea>
    <button class="btn" id="ok">Enregistrer</button>
    ${id !== "new" ? `<button class="btn no" id="del" style="color:var(--rouge)">Supprimer cet appareil</button>` : ""}`;
  document.getElementById("f-photo").onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    resize(f, 1000, data => { ph = data; document.getElementById("ph").innerHTML = `<img src="${data}" style="max-width:100%;border-radius:10px">`; });
  };
  document.getElementById("ok").onclick = () => {
    const v = k => document.getElementById("f-" + k).value.trim();
    Object.assign(a, { type: v("type"), nom: v("nom"), marque: v("marque"), modele: v("modele"), achat: v("achat"), garantie: v("gar"), notes: v("notes") });
    if (ph) { try { photo(a.id, ph); } catch (e) { toast("Mémoire pleine : photo non enregistrée"); } }
    if (id === "new") S.appareils.push(a);
    save(); syncRappels(); done("carnet/appareils");
  };
  const del = document.getElementById("del");
  if (del) del.onclick = () => { if (!confirm("Supprimer cet appareil ?")) return;
    S.appareils = S.appareils.filter(x => x.id !== a.id); photo(a.id, null); if (N && N.noticeDelete) N.noticeDelete(a.id); save(); syncRappels(); done("carnet/appareils"); };
}

function resize(file, max, cb) {
  const r = new FileReader();
  r.onload = () => { const img = new Image(); img.onload = () => {
    const k = Math.min(1, max / Math.max(img.width, img.height)), cv = document.createElement("canvas");
    cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
    cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height); cb(cv.toDataURL("image/jpeg", 0.72)); };
    img.onerror = () => toast("Image illisible"); img.src = r.result; };
  r.readAsDataURL(file);
}

function due(t) { const e = S.entretien[t.id]; return e && e.last ? addMonths(e.last, t.m) : null; }
function tabEntretien(ct) {
  const notif = N ? N.notificationsAllowed() : true;
  const rows = ENT.map(t => {
    const e = S.entretien[t.id] || {}, d = due(t);
    let st = "";
    if (e.on) {
      if (!d) st = `<span class="st soon">Indiquez la date du dernier entretien</span>`;
      else { const n = days(d); st = n < 0 ? `<span class="st late">En retard depuis le ${fr(d)}</span>` : `<span class="st ${n <= 30 ? "soon" : "okk"}">Prochain : ${fr(d)}</span>`; }
    }
    return `<div class="card"><div class="ent"><div class="txt"><b>${esc(t.n)}</b><div class="muted">Tous les ${t.m === 1 ? "mois" : t.m + " mois"}${t.ob ? " · " + esc(t.ob) : ""}</div>${st}</div>
      <label class="switch"><input type="checkbox" data-on="${t.id}" ${e.on ? "checked" : ""}><span></span></label></div>
      ${e.on ? `<div style="display:flex;gap:8px;align-items:center;margin-top:8px"><span class="muted" style="flex:none">Dernier :</span>
        <input type="date" data-last="${t.id}" value="${esc(e.last || "")}" style="padding:7px 10px">
        <button class="btn small ok" data-done="${t.id}" style="margin:0;flex:none">✓ Fait</button></div>` : ""}</div>`;
  }).join("");
  const anyOn = ENT.some(t => S.entretien[t.id] && S.entretien[t.id].on && due(t));
  ct.innerHTML = `<p class="muted">Activez ce qui concerne votre logement : ${N ? "l'app vous prévient quand c'est le moment." : "ajoutez ensuite les rappels à votre calendrier pour être prévenu."}</p>
    ${!N && anyOn ? `<button class="btn" id="ics">📅 Ajouter les rappels à mon calendrier</button>` : ""}
    ${!notif ? `<div class="warn-banner">🔔 Les rappels ont besoin des notifications. <button class="btn small" id="askn">Autoriser</button></div>` : ""}
    ${rows}${N ? `<button class="btn no" id="testn">🔔 Tester une notification</button>` : ""}`;
  ct.querySelectorAll("[data-on]").forEach(el => el.onchange = () => {
    const e = S.entretien[el.dataset.on] = S.entretien[el.dataset.on] || {}; e.on = el.checked;
    save(); syncRappels(); if (el.checked && N) N.askNotifications(); viewCarnet("entretien");
  });
  ct.querySelectorAll("[data-last]").forEach(el => el.onchange = () => { S.entretien[el.dataset.last].last = el.value; save(); syncRappels(); viewCarnet("entretien"); });
  ct.querySelectorAll("[data-done]").forEach(el => el.onclick = () => {
    const t = byId(ENT, el.dataset.done); S.entretien[t.id].last = today();
    S.journal.unshift({ id: uid(), date: today(), t: t.n, qui: "", cout: "", notes: "" });
    save(); syncRappels(); toast("Noté ! Prochain : " + fr(due(t))); viewCarnet("entretien");
  });
  const a = document.getElementById("askn"); if (a) a.onclick = () => { N.askNotifications(); setTimeout(() => viewCarnet("entretien"), 4000); };
  const ic = document.getElementById("ics"); if (ic) ic.onclick = calendrier;
  const tn = document.getElementById("testn"); if (tn) tn.onclick = () => { N.askNotifications(); N.testNotification(); };
}

// Version web : fichier calendrier (.ics) avec un rappel à 10 h, répété selon la fréquence.
function calendrier() {
  const z = s => s.replace(/-/g, ""), now = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const q = s => s.replace(/([,;\\])/g, "\\$1");
  const ev = ENT.filter(t => S.entretien[t.id] && S.entretien[t.id].on && due(t)).map(t => {
    const d = due(t), d1 = iso(new Date(parse(d).getTime() + 36e5 * 30));
    return ["BEGIN:VEVENT", "UID:sosmaison-" + t.id + "@sos-maison", "DTSTAMP:" + now,
      "DTSTART;VALUE=DATE:" + z(d), "DTEND;VALUE=DATE:" + z(d1),
      "RRULE:FREQ=MONTHLY;INTERVAL=" + t.m, "SUMMARY:" + q("🔧 " + t.n),
      "DESCRIPTION:" + q("Rappel SOS Maison. Une fois fait, notez-le dans l'app (Carnet > Entretien)."),
      "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + q(t.n), "TRIGGER:PT10H", "END:VALARM", "END:VEVENT"].join("\r\n");
  });
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//SOS Maison//FR", "CALSCALE:GREGORIAN", ...ev, "END:VCALENDAR"].join("\r\n") + "\r\n";
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
  a.download = "sos-maison-rappels.ics";
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  toast("Ouvrez le fichier puis « Tout ajouter »");
}

function syncRappels() {
  if (!N) return;
  const at10 = s => { const d = parse(s); d.setHours(10, 0, 0, 0); return d.getTime(); };
  const list = [];
  ENT.forEach(t => { const e = S.entretien[t.id], d = due(t);
    if (e && e.on && d) list.push({ id: "ent-" + t.id, title: "⏰ " + t.n, text: "C'est le moment (prévu le " + fr(d) + "). Ouvrez SOS Maison pour le noter comme fait.", at: at10(d) }); });
  S.appareils.forEach(a => { if (!a.achat || !(parseFloat(a.garantie) > 0)) return;
    const fin = addMonths(a.achat, 12 * parseFloat(a.garantie)), rap = addMonths(fin, -1);
    if (days(fin) > 0) list.push({ id: "gar-" + a.id, title: "🧾 Garantie bientôt terminée", text: (a.nom || typeOf(a.type)[1]) + " : garantie jusqu'au " + fr(fin) + ". Un souci ? Faites-le réparer maintenant.", at: at10(rap), once: true }); });
  N.setReminders(JSON.stringify(list));
}

function tabJournal(ct) {
  ct.innerHTML = `<a class="btn" href="#carnet/jour/new">+ Noter une panne ou une intervention</a>` +
    (S.journal.length ? S.journal.map(j => `<a class="card" style="display:block;color:inherit" href="#carnet/jour/${j.id}">
      <div class="muted">${fr(j.date)}${j.cout ? " · " + esc(j.cout) + " €" : ""}</div><b>${esc(j.t)}</b>
      ${j.qui ? `<div class="muted">👷 ${esc(j.qui)}</div>` : ""}${j.notes ? `<div class="muted">${esc(j.notes)}</div>` : ""}</a>`).join("")
      : `<div class="empty">Gardez ici l'historique des pannes, réparations et entretiens : utile pour la garantie, l'assurance ou une revente.</div>`);
}
function formJournal(id) {
  const j = id === "new" ? { id: uid(), date: today() } : (S.journal.find(x => x.id === id) || null);
  if (!j) return go("carnet/journal");
  V.innerHTML = `<h2 style="margin-top:4px">${id === "new" ? "Nouvelle entrée" : "Modifier"}</h2>
    <label>Date</label><input id="j-date" type="date" value="${esc(j.date)}">
    <label>Quoi ?</label><input id="j-t" value="${esc(j.t)}" placeholder="ex. : Fuite sous l'évier réparée">
    <label>Qui est intervenu ?</label><input id="j-qui" value="${esc(j.qui)}" placeholder="ex. : Moi, ou nom de l'entreprise">
    <label>Coût (€)</label><input id="j-cout" inputmode="decimal" value="${esc(j.cout)}">
    <label>Notes</label><textarea id="j-notes">${esc(j.notes)}</textarea>
    <button class="btn" id="ok">Enregistrer</button>
    ${id !== "new" ? `<button class="btn no" id="del" style="color:var(--rouge)">Supprimer</button>` : ""}`;
  document.getElementById("ok").onclick = () => {
    const v = k => document.getElementById("j-" + k).value.trim();
    if (!v("t")) return toast("Indiquez ce qui a été fait");
    Object.assign(j, { date: v("date") || today(), t: v("t"), qui: v("qui"), cout: v("cout"), notes: v("notes") });
    if (id === "new") S.journal.unshift(j);
    S.journal.sort((a, b) => b.date.localeCompare(a.date)); save(); done("carnet/journal");
  };
  const del = document.getElementById("del");
  if (del) del.onclick = () => { if (!confirm("Supprimer cette entrée ?")) return; S.journal = S.journal.filter(x => x.id !== j.id); save(); done("carnet/journal"); };
}

function tabNumeros(ct) {
  ct.innerHTML = `<p class="muted">Vos contacts de confiance, accessibles aussi depuis 🚨 SOS.</p>` +
    (S.numeros.length ? S.numeros.map(x => `<div class="row"><a href="tel:${tel(x.n)}" style="flex:1;color:inherit"><b>${esc(x.l)}</b><div class="muted">📞 ${esc(fmtTel(x.n))}</div></a>
      <a class="btn small light" href="#carnet/num/${x.id}" style="margin:0">✏️</a></div>`).join("")
      : `<div class="empty">Plombier de confiance, assurance (assistance), syndic, fournisseur d'eau, propriétaire…</div>`) +
    `<a class="btn" href="#carnet/num/new">+ Ajouter un numéro</a>`;
}
function formNumero(id) {
  const x = id === "new" ? { id: uid() } : (S.numeros.find(n => n.id === id) || null);
  if (!x) return go("carnet/numeros");
  V.innerHTML = `<h2 style="margin-top:4px">${id === "new" ? "Nouveau numéro" : "Modifier"}</h2>
    <label>Nom</label><input id="n-l" value="${esc(x.l)}" placeholder="ex. : Plombier Martin, Assurance habitation">
    <label>Téléphone</label><input id="n-n" type="tel" value="${esc(x.n)}">
    <button class="btn" id="ok">Enregistrer</button>
    ${id !== "new" ? `<button class="btn no" id="del" style="color:var(--rouge)">Supprimer</button>` : ""}`;
  document.getElementById("ok").onclick = () => {
    const l = document.getElementById("n-l").value.trim(), n = document.getElementById("n-n").value.trim();
    if (!l || tel(n).length < 3) return toast("Indiquez un nom et un numéro");
    x.l = l; x.n = n; if (id === "new") S.numeros.push(x); save(); done("carnet/numeros");
  };
  const del = document.getElementById("del");
  if (del) del.onclick = () => { if (!confirm("Supprimer ce numéro ?")) return; S.numeros = S.numeros.filter(n => n.id !== x.id); save(); done("carnet/numeros"); };
}

// ───────── Pros ─────────
function viewPros() {
  title("🧰 Trouver un pro", false); nav("contacts");
  V.innerHTML = `<p class="muted">Quel professionnel vous faut-il ?</p>
    <div class="list">${Object.keys(PROS).map(k => `<a href="#pro/${k}"><span class="i">${PROS[k].ico}</span><span>${esc(PROS[k].n)}</span></a>`).join("")}</div>
    <a class="bigsos" href="#arnaque" style="background:linear-gradient(135deg,#2B8A3E,#1E6B2E)"><span class="i">🛡️</span><span>Anti-arnaque<small>Vos droits et les signaux d'alerte</small></span></a>`;
}
function viewPro(id) {
  const p = PROS[id]; if (!p) return viewPros();
  title(p.ico + " " + p.n, true); nav("contacts");
  V.innerHTML = proCard(id) + `
    <div class="card"><h3>✅ Bien choisir</h3><ol class="steps">
      <li>Préférez une note d'au moins 4,5 ★ avec beaucoup d'avis, dont des avis récents.</li>
      <li>Lisez les avis négatifs : comment l'entreprise y répond en dit long.</li>
      <li>Vérifiez qu'elle a une vraie adresse et un numéro SIRET (consultable gratuitement sur annuaire-entreprises.data.gouv.fr).</li>
      <li>Demandez le prix du déplacement et le taux horaire au téléphone.</li>
      ${id === "chauffagiste" || id === "pac" ? `<li>Pour des travaux aidés (rénovation énergétique), choisissez une entreprise <b>RGE</b>. Pour le gaz, le label <b>Qualigaz</b> est un plus.</li>` : ""}
      ${id === "electromenager" ? `<li>Demandez si le réparateur est labellisé <b>QualiRépar</b> : vous avez alors droit au <b>bonus réparation</b>, une réduction directe sur la facture.</li>` : ""}
      <li>Pour une intervention non urgente, comparez au moins deux devis.</li></ol></div>
    ${id === "chauffagiste" || id === "pac" ? `<a class="btn light" href="https://france-renov.gouv.fr/annuaire-rge">🔎 Annuaire officiel des entreprises RGE</a>` : ""}
    ${id === "electromenager" ? `<a class="btn light" href="https://www.google.com/search?q=r%C3%A9parateur+labellis%C3%A9+QualiR%C3%A9par">🔎 Trouver un réparateur QualiRépar</a>` : ""}
    <a class="btn no" href="#arnaque">🛡️ Éviter les arnaques</a>`;
}

function viewArnaque() {
  title("🛡️ Anti-arnaque", true); nav("contacts");
  V.innerHTML = `
    <div class="alerte">Les faux dépanneurs déposent des aimants et prospectus « numéros d'urgence » dans les boîtes aux lettres. Ils ne viennent ni de la mairie, ni du syndic. Ne les appelez pas.</div>
    <div class="card"><h3>⚖️ Vos droits</h3><ol class="steps">
      <li>Le professionnel doit vous annoncer son taux horaire, ses frais de déplacement et ses éventuels forfaits <b>avant</b> d'intervenir.</li>
      <li>Au-delà de 150 € TTC, un <b>devis écrit détaillé</b> est obligatoire avant les travaux (et en dessous, vous pouvez le demander).</li>
      <li>Une facture détaillée doit vous être remise.</li>
      <li>Vous pouvez refuser le devis : vous ne payez alors que ce qui était annoncé pour le déplacement ou le diagnostic.</li></ol></div>
    <div class="card"><h3>🚩 Signaux d'alerte</h3><ol class="steps">
      <li>Prix flou au téléphone (« on verra sur place »).</li>
      <li>Pression pour signer ou payer tout de suite, paiement en liquide exigé.</li>
      <li>Changement de serrure ou de pièce « obligatoire » alors qu'on pouvait réparer.</li>
      <li>Pas d'adresse, pas de nom d'entreprise, numéro surtaxé.</li>
      <li>Facture très supérieure au devis ou à l'annonce.</li></ol></div>
    <div class="card"><h3>🆘 En cas de problème</h3><ol class="steps">
      <li>Ne signez rien sous la pression. En cas de menace, appelez le 17.</li>
      <li>Gardez les preuves : devis, facture, photos, messages.</li>
      <li>Signalez l'entreprise sur SignalConso, le service officiel de la répression des fraudes.</li>
      <li>Une association de consommateurs peut vous aider gratuitement ou pour une petite cotisation.</li></ol>
      <a class="btn light" href="https://signal.conso.gouv.fr">Ouvrir SignalConso</a></div>
    <div class="info">💡 Avant d'appeler qui que ce soit, vérifiez si votre <b>assurance habitation</b> ou votre <b>carte bancaire</b> inclut une assistance dépannage.</div>`;
}

// ───────── Réglages / bienvenue ─────────
function viewReglages() {
  title("⚙️ Réglages", true); nav("");
  V.innerHTML = `
    <div class="card"><h3>📍 Votre commune</h3><p class="muted">Pour la météo, les contacts de la mairie et de la déchetterie, et le bon numéro Enedis.</p>
      <p><b>${S.ville ? esc(S.ville.nom) + " (" + esc(S.ville.cp) + ")" : "Non renseignée"}</b></p><a class="btn light" href="#ville">${S.ville ? "Changer de commune" : "Indiquer ma commune"}</a>
      <label>Département (rempli automatiquement)</label><input id="dept" maxlength="3" inputmode="numeric" placeholder="ex. : 69" value="${esc(S.dept)}"></div>
    <div class="card"><h3>🌐 Infos en ligne</h3><p class="muted">À chaque ouverture, l'app récupère la météo (Météo-France), les actualités logement (service-public.gouv.fr), les rappels de produits (RappelConso), les contacts de votre commune (annuaire officiel, ADEME) et vérifie s'il existe une mise à jour. La recherche de notices interroge DuckDuckGo et modesdemploi.fr avec la marque et le modèle de l'appareil. Seule votre commune est utilisée, jamais votre adresse. Sans connexion, tout le reste marche normalement.</p>
      <button class="btn light" id="majchk">🔄 Vérifier les mises à jour</button></div>
    <div class="card"><h3>💾 Sauvegarde</h3><p class="muted">Vos données restent sur ce téléphone. Pour les garder en cas de changement de téléphone, exportez-les (sans les photos).</p>
      <button class="btn light" id="exp">Exporter mes données</button>
      <details><summary class="muted" style="padding:6px 0">Importer une sauvegarde</summary>
      <textarea id="imp" placeholder="Collez ici le texte exporté"></textarea><button class="btn light" id="impok">Importer</button></details></div>
    <div class="card"><h3>ℹ️ À propos</h3><p><b>SOS Maison</b> version ${VERSION}<br>Créé par José</p>
      <p class="muted">${PB.length} pannes guidées · ${CODES.length} codes erreur · fonctionne sans internet.</p>
      <p class="muted">Les conseils de cette application sont donnés à titre indicatif, pour des interventions simples. Ils ne remplacent pas la notice de vos appareils ni l'avis d'un professionnel. En cas de doute, et pour tout ce qui touche au gaz ou à l'intérieur du tableau électrique, faites appel à un professionnel qualifié.</p>
      <a class="btn no" href="#bienvenue">Revoir l'écran d'accueil</a>
      <p class="muted" style="text-align:center"><a href="https://jose-netw.github.io/sos-maison/confidentialite.html">Politique de confidentialité</a></p></div>`;
  document.getElementById("dept").oninput = e => { S.dept = e.target.value.trim().toUpperCase(); save(); };
  document.getElementById("majchk").onclick = async e => {
    if (PLAY) { location.href = PLAY_URL; return; }
    e.target.textContent = "Vérification…";
    const m = await checkMaj(); viewAccueil.maj = m;
    if (m.ok && m.plus) { if (confirm("Nouvelle version " + m.v.versionName + " disponible. L'installer maintenant ?")) majGo(m); }
    else toast(m.ok ? "SOS Maison est à jour (version " + VERSION + ")" : "Pas de connexion");
    e.target.textContent = "🔄 Vérifier les mises à jour";
  };
  const ex = document.getElementById("exp");
  if (ex) ex.onclick = () => shareText("SOSMAISON:" + JSON.stringify(S));
  document.getElementById("impok").onclick = () => {
    try { const t = document.getElementById("imp").value.trim().replace(/^SOSMAISON:/, ""); const d = JSON.parse(t);
      if (!d || !Array.isArray(d.appareils)) throw 0;
      if (!confirm("Remplacer les données actuelles par la sauvegarde ?")) return;
      S = Object.assign(DEF(), d); S.vu = VERSION; save(); syncRappels(); toast("Sauvegarde importée"); go("carnet");
    } catch (e) { toast("Texte de sauvegarde invalide"); }
  };
}

function viewWelcome() {
  title("SOS Maison", false); nav("");
  document.getElementById("nav").style.display = "none";
  V.innerHTML = `<div class="welcome"><div class="logo">🏠🛠️</div><h2 style="font-size:22px;text-align:center">Bienvenue dans SOS Maison</h2>
    <p>Une panne à la maison ? L'app vous guide pas à pas pour la réparer vous-même quand c'est possible, et vous dit quand il faut appeler un professionnel.</p>
    <div class="card legend">
      <div><i class="dot v"></i><span><b>Faisable</b> : sans compétence particulière</span></div>
      <div><i class="dot o"></i><span><b>Prudence</b> : possible, en suivant bien les consignes</span></div>
      <div><i class="dot r"></i><span><b>Professionnel obligatoire</b> : n'y touchez pas</span></div></div>
    <div class="info" style="text-align:left">📴 Les guides marchent <b>sans internet</b>, même pendant une coupure de courant.</div>
    <div class="card" style="text-align:left"><h3>📍 Votre commune</h3><p class="muted">Pour la météo et les alertes du jour, les contacts de votre mairie, de la déchetterie et le bon numéro Enedis. Facultatif.</p>
      ${S.ville ? `<div class="info">✅ ${esc(S.ville.nom)} (${esc(S.ville.cp)})</div>` : `<div id="vp"></div>`}</div>
    <p class="muted" style="text-align:left">Conseils indicatifs : en cas de doute, et pour tout ce qui touche au gaz ou à l'intérieur du tableau électrique, appelez un professionnel.</p>
    <button class="btn" id="go">C'est parti</button><p class="muted">Version ${VERSION} · Créé par José</p></div>`;
  const vp = document.getElementById("vp");
  if (vp) villePicker(vp, () => { toast("Commune : " + S.ville.nom); viewWelcome(); });
  document.getElementById("go").onclick = () => {
    S.vu = VERSION; save();
    document.getElementById("nav").style.display = ""; location.replace("#");
  };
}

// Typographie française : espaces insécables avant : ; ? ! » et après « (évite un » seul en début de ligne).
(function typo(o) {
  const fix = t => t.replace(/« /g, "« ").replace(/ ([:;?!»])/g, " $1");
  [PB, URG, CODES, ENT, CATS].forEach(function walk(x) {
    if (Array.isArray(x)) x.forEach((v, i) => typeof v === "string" ? x[i] = fix(v) : walk(v));
    else if (x && typeof x === "object") Object.keys(x).forEach(k => typeof x[k] === "string" ? (k === "id" || k === "k" || k === "cat" || k === "pro" || k === "pb" || k === "codes" ? 0 : x[k] = fix(x[k])) : walk(x[k]));
  });
  Object.values(PROS).forEach(p => { p.fait = fix(p.fait); p.prix = fix(p.prix); });
})();

// Démarrage : voir la fin de jour.js (chargé après ce fichier).

// Cache la barre du bas quand le clavier est ouvert.
document.addEventListener("focusin", e => { if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== "file" && e.target.type !== "checkbox") document.body.classList.add("kb"); });
document.addEventListener("focusout", () => document.body.classList.remove("kb"));
