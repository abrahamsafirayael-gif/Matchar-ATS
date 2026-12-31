/* Vacantes y compatibilidad — Matchar ATS
   El CV se analiza en el navegador y NO se guarda. Solo se guardan (con consentimiento)
   nombre, email, teléfono y el resultado de compatibilidad. */
"use strict";

const SUPABASE_URL = "https://lstgvlmrgbohhnolivjj.supabase.co";
const SUPABASE_KEY = "sb_publishable_okWo-ySY8-aWaaKUNy1t8g_jL7csE-n"; // clave pública
pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
const splitList = s => s.split(/[,;\n]/).map(x => x.trim()).filter(Boolean);
const colorFor = p => p >= 75 ? "#116434" : p >= 50 ? "#B25E00" : "#9F1D1D";
const fmt = p => p.toFixed(1).replace(".", ",") + "%";

/* Porcentaje exacto (1 decimal) = promedio ponderado de los componentes del modelo. */
function exactPct(parts) {
  const den = parts.reduce((s, p) => s + p.w, 0);
  return den ? Math.round(parts.reduce((s, p) => s + p.w * p.v, 0) / den * 1000) / 10 : 0;
}

async function rest(path, opts) {
  const res = await fetch(SUPABASE_URL + "/rest/v1/" + path, Object.assign({}, opts, {
    headers: Object.assign({ apikey: SUPABASE_KEY, "Content-Type": "application/json" }, (opts && opts.headers) || {})
  }));
  if (!res.ok) throw new Error("HTTP " + res.status);
  return res;
}

/* ---------- pestañas ---------- */
function tab(which) {
  $("paneCand").style.display = which === "c" ? "grid" : "none";
  $("paneEmp").style.display = which === "e" ? "grid" : "none";
  $("tabCand").className = which === "c" ? "on" : "";
  $("tabEmp").className = which === "e" ? "on" : "";
}
$("tabCand").addEventListener("click", () => tab("c"));
$("tabEmp").addEventListener("click", () => tab("e"));

/* ---------- vacantes publicadas ---------- */
let vacantes = [];
async function loadVacantes() {
  try {
    vacantes = await (await rest("vacantes?select=id,empresa,titulo,descripcion,must,nice,years_req,edu_req,ubicacion&activa=eq.true&order=id.desc")).json();
    $("vacStatus").textContent = vacantes.length ? `${vacantes.length} vacante(s) abierta(s).` : "Todavía no hay vacantes abiertas. Volvé pronto.";
  } catch (e) {
    vacantes = [];
    $("vacStatus").textContent = "No se pudieron cargar las vacantes. Probá recargar en unos minutos.";
  }
  $("vacSel").replaceChildren();
  vacantes.forEach(v => { const o = el("option", "", `${v.titulo} — ${v.empresa}`); o.value = String(v.id); $("vacSel").append(o); });
  showVac();
}
function curVac() { return vacantes.find(v => String(v.id) === $("vacSel").value); }
function showVac() {
  const box = $("vacInfo"); box.replaceChildren();
  const v = curVac(); if (!v) return;
  box.append(el("div", "", [v.ubicacion, v.years_req ? `${v.years_req}+ años de experiencia` : ""].filter(Boolean).join(" · ") || "Sin requisitos de ubicación o experiencia"));
  const chips = el("div", "chips"); chips.style.marginTop = "6px";
  v.must.forEach(x => { const c = el("span", "chip ok", x + " (excluyente)"); c.style.background = "var(--sky)"; c.style.color = "#0A4EA8"; c.style.borderColor = "#BBDDFB"; chips.append(c); });
  v.nice.forEach(x => { const c = el("span", "chip", x + " (deseable)"); c.style.borderColor = "var(--line)"; chips.append(c); });
  box.append(chips);
}
$("vacSel").addEventListener("change", showVac);

/* ---------- archivo ---------- */
let currentFile = null;
const drop = $("drop"), fileInput = $("file");
drop.addEventListener("click", () => fileInput.click());
drop.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileInput.click(); } });
["dragenter", "dragover"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add("over"); }));
["dragleave", "drop"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove("over"); }));
drop.addEventListener("drop", e => setFile(e.dataTransfer.files[0]));
fileInput.addEventListener("change", () => setFile(fileInput.files[0]));
function setFile(f) {
  $("errFile").textContent = "";
  if (!f) return;
  const ext = f.name.split(".").pop().toLowerCase();
  if (!["pdf", "docx", "txt"].includes(ext)) { $("errFile").textContent = "Formato no soportado. Usá PDF, DOCX o TXT."; return; }
  if (f.size > 5 * 1024 * 1024) { $("errFile").textContent = "El archivo supera los 5 MB."; return; }
  currentFile = f; $("fname").textContent = f.name;
}

/* ---------- resultado de compatibilidad ---------- */
function renderMatch(v, res, pct, saved) {
  const root = $("result"); root.replaceChildren();
  const card = el("div", "card");
  const top = el("div", "score");
  const big = el("div", "pct", fmt(pct)); big.style.color = colorFor(pct);
  const info = el("div");
  info.append(el("h2", "", `Compatibilidad con "${v.titulo}"`), el("p", "muted", v.empresa));
  top.append(big, info); card.append(top);

  res.parts.forEach(p => {
    const row = el("div", "prow");
    const val = Math.round(p.v * 1000) / 10;
    row.append(el("span", "", `${p.k} (peso ${p.w})`));
    const bar = el("div", "bar"); const i = el("i"); i.style.width = val + "%"; i.style.background = colorFor(val); bar.append(i);
    row.append(bar, el("b", "", fmt(val)));
    card.append(row);
  });
  const c = res.cov;
  if (c && v.must.length) { card.append(el("strong", "", "Excluyentes")); const ch = el("div", "chips"); c.must.found.forEach(w => ch.append(el("span", "chip ok", w))); c.must.miss.forEach(w => ch.append(el("span", "chip miss", w))); card.append(ch); }
  if (c && v.nice.length) { card.append(el("strong", "", "Deseables")); const ch = el("div", "chips"); c.nice.found.forEach(w => ch.append(el("span", "chip ok", w))); c.nice.miss.forEach(w => ch.append(el("span", "chip miss", w))); card.append(ch); }
  card.append(el("p", "note", "Porcentaje calculado con un modelo propio de Matchar ATS: promedio ponderado de excluyentes (50), deseables (15), experiencia (15), formación (5) y legibilidad del CV (15). Es una guía para priorizar, no una decisión de contratación."));
  card.append(el("div", saved ? "alert ok" : "alert", saved ? "Tu postulación fue enviada a la empresa." : "Mostramos tu resultado, pero no se pudo enviar la postulación. Probá de nuevo en unos minutos."));
  root.append(card); root.hidden = false;
  root.scrollIntoView({ behavior: "smooth", block: "start" });
}

/* ---------- postulación ---------- */
$("postForm").addEventListener("submit", async e => {
  e.preventDefault();
  ["errFile", "errEmail", "errPhone", "errConsent"].forEach(i => { $(i).textContent = ""; });
  const email = $("email").value.trim(), phone = $("phone").value.trim();
  const v = curVac(); let ok = true;
  if (!v) { $("vacStatus").textContent = "Elegí una vacante."; ok = false; }
  if (!currentFile) { $("errFile").textContent = "Subí tu CV para analizarlo."; ok = false; }
  if (!email) { $("errEmail").textContent = "El email es obligatorio."; ok = false; }
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { $("errEmail").textContent = "Ingresá un email válido."; ok = false; }
  if (phone) {
    const d = phone.replace(/\D/g, "");
    if (!/^\+?[\d\s().-]+$/.test(phone) || d.length < 7 || d.length > 15) { $("errPhone").textContent = "Teléfono inválido (de 7 a 15 dígitos)."; ok = false; }
  }
  if (!$("consent").checked) { $("errConsent").textContent = "Necesitamos tu consentimiento para postularte."; ok = false; }
  if (!ok) return;

  const btn = $("btn"); btn.disabled = true; btn.textContent = "Analizando…";
  try {
    const cv = ATSEngine.parseCV(await ATSEngine.extract(currentFile));
    const job = ATSEngine.compileJob({ must: v.must, nice: v.nice, yearsReq: v.years_req, eduReq: v.edu_req });
    const res = ATSEngine.scoreCandidate(cv, job, "general");
    const pct = exactPct(res.parts);
    let saved = false;
    try {
      await rest("postulaciones", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({
        vacante_id: v.id, nombre: (cv.name || "").slice(0, 90), email, phone: phone || null, score: pct,
        must_ok: res.cov ? res.cov.must.found.slice(0, 30) : [], must_falta: res.cov ? res.cov.must.miss.slice(0, 30) : [],
        years: Math.min(99, cv.years || 0) }) });
      saved = true;
    } catch (err) { console.warn("No se pudo guardar la postulación", err); }
    renderMatch(v, res, pct, saved);
  } catch (err) {
    console.error(err);
    $("errFile").textContent = "No se pudo leer el archivo. Probá con otro PDF o DOCX.";
  } finally { btn.disabled = false; btn.textContent = "Ver mi compatibilidad y postularme"; }
});

/* ---------- empresas: ranking del directorio ---------- */
$("btnDetect").addEventListener("click", () => {
  const t = $("jobText").value;
  if (t.trim().length < 20) { $("empStatus").textContent = "Pegá primero la descripción del puesto."; return; }
  const cfg = ATSEngine.parseJob(t);
  $("mustIn").value = cfg.must.join(", "); $("niceIn").value = cfg.nice.join(", ");
  $("empStatus").textContent = `Detecté ${cfg.must.length} excluyentes y ${cfg.nice.length} deseables. Revisalos y editá lo que haga falta.`;
});
$("btnFind").addEventListener("click", async () => {
  const must = splitList($("mustIn").value), nice = splitList($("niceIn").value);
  if (!must.length && !nice.length) { $("empStatus").textContent = "Cargá al menos un requisito."; return; }
  $("empStatus").textContent = "Buscando…";
  let list;
  try { list = await (await rest("candidatos?select=name,role,area,location,skills&limit=500")).json(); }
  catch (e) { $("empStatus").textContent = "No se pudo cargar el directorio. Probá de nuevo en unos minutos."; return; }
  const job = ATSEngine.compileJob({ must, nice, yearsReq: 0, eduReq: 0 });
  const ranked = list.map(c => {
    const cv = ATSEngine.parseCV({ text: `${c.role}\n${(c.skills || []).join(", ")}`, pages: 1, ext: "txt", layout: { columns: false, tables: 0, images: 0 } });
    const res = ATSEngine.scoreCandidate(cv, job, "general");
    const pct = exactPct(res.parts.filter(p => p.k === "Excluyentes" || p.k === "Deseables"));
    return { c, pct, res };
  }).sort((a, b) => b.pct - a.pct);
  const box = $("empRes"); box.replaceChildren();
  box.append(el("h2", "", "Candidatos del directorio"), el("p", "note", "Compatibilidad calculada solo con los requisitos excluyentes (50) y deseables (15), a partir de la especialidad y habilidades publicadas en el perfil."));
  const top = ranked.filter(r => r.pct > 0).slice(0, 20);
  if (!top.length) box.append(el("p", "muted", "Ningún candidato del directorio coincide con esos requisitos todavía."));
  top.forEach(r => {
    const row = el("div", "cand");
    const l = el("div"); l.append(el("strong", "", r.c.name), el("div", "muted", `${r.c.role} · ${r.c.area} · ${r.c.location || "Argentina"}`));
    const chips = el("div", "chips"); chips.style.marginTop = "6px";
    r.res.cov.must.found.concat(r.res.cov.nice.found).forEach(w => chips.append(el("span", "chip ok", w)));
    r.res.cov.must.miss.forEach(w => chips.append(el("span", "chip miss", w)));
    l.append(chips);
    const p = el("div", "pc", fmt(r.pct)); p.style.color = colorFor(r.pct);
    row.append(l, p); box.append(row);
  });
  box.append(el("p", "muted", "Para contactar a un candidato, escribinos a soportematch.ar@gmail.com."));
  box.hidden = false;
  $("empStatus").textContent = `${top.length} candidato(s) con coincidencia.`;
});

loadVacantes();
