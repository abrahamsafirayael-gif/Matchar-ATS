/* Ranking masivo de CVs — Matchar ATS
   Requiere cuenta con plan activo (acceso.js). Los archivos se procesan en el navegador y no se envían a ningún servidor. */
"use strict";

pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

const $ = id => document.getElementById(id);
const MAX_FILES = 100, MAX_SIZE = 5 * 1024 * 1024;
let files = [];
let ranked = [];
let lastJob = null;

/* ---------- helpers de DOM seguro ---------- */
function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}
const splitList = s => s.split(/[,;\n]/).map(x => x.trim()).filter(Boolean);
const pad = n => String(n).padStart(2, "0");

/* ---------- perfiles ATS ---------- */
[ATSEngine.GENERAL, ...ATSEngine.VENDORS].forEach(v => {
  const o = el("option", "", v.id === "general" ? "General (recomendado)" : v.name);
  o.value = v.id; $("vendorIn").append(o);
});
$("disclaimer").textContent = "Perfiles ATS: " + ATSEngine.DISCLAIMER;

/* ---------- vacante ---------- */
$("btnDetect").addEventListener("click", () => {
  const t = $("jobText").value;
  if (t.trim().length < 20) { $("status").textContent = "Pegá primero la descripción del puesto."; return; }
  const cfg = ATSEngine.parseJob(t);
  $("mustIn").value = cfg.must.join(", ");
  $("niceIn").value = cfg.nice.join(", ");
  $("yearsIn").value = cfg.yearsReq;
  $("eduIn").value = String(cfg.eduReq);
  $("status").textContent = `Detecté ${cfg.must.length} excluyentes y ${cfg.nice.length} deseables. Revisalos y editá lo que haga falta.`;
});

function currentJob() {
  return ATSEngine.compileJob({
    must: splitList($("mustIn").value), nice: splitList($("niceIn").value),
    yearsReq: $("yearsIn").value, eduReq: $("eduIn").value
  });
}

/* ---------- archivos ---------- */
const drop = $("drop"), fileInput = $("files");
drop.addEventListener("click", () => fileInput.click());
drop.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileInput.click(); } });
["dragenter", "dragover"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add("over"); }));
["dragleave", "drop"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove("over"); }));
drop.addEventListener("drop", e => addFiles(e.dataTransfer.files));
fileInput.addEventListener("change", () => { addFiles(fileInput.files); fileInput.value = ""; });

function addFiles(list) {
  const errs = [];
  Array.from(list).forEach(f => {
    const ext = f.name.split(".").pop().toLowerCase();
    if (!["pdf", "docx", "txt"].includes(ext)) { errs.push(`${f.name}: formato no soportado`); return; }
    if (f.size > MAX_SIZE) { errs.push(`${f.name}: supera 5 MB`); return; }
    if (files.length >= MAX_FILES) { errs.push("Máximo 100 archivos"); return; }
    if (files.some(x => x.name === f.name && x.size === f.size)) return;
    files.push(f);
  });
  $("errFiles").textContent = [...new Set(errs)].slice(0, 4).join(" · ");
  renderFiles();
}
function renderFiles() {
  const box = $("filelist"); box.replaceChildren();
  files.forEach(f => box.append(el("span", "fchip", f.name)));
  if (files.length) box.append(el("span", "cmeta", `${files.length} archivo(s)`));
}
$("btnClear").addEventListener("click", () => { files = []; renderFiles(); $("errFiles").textContent = ""; });

/* ---------- ranking ---------- */
$("btnRank").addEventListener("click", async () => {
  $("errFiles").textContent = "";
  if (!files.length) { $("errFiles").textContent = "Subí al menos un CV."; return; }
  const job = currentJob();
  if (!job.must.length && !job.nice.length && !job.yearsReq && !job.eduReq) {
    $("status").textContent = "Cargá al menos un requisito (detectalo desde el aviso o escribilo a mano).";
    return;
  }
  try { await Acceso.consumir(files.length); }
  catch (e) { $("status").textContent = e.message; return; }
  lastJob = job;
  const vendorId = $("vendorIn").value;
  const btn = $("btnRank"); btn.disabled = true;
  $("progress").hidden = false; $("bar").style.width = "0%";
  const out = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    $("status").textContent = `Procesando ${i + 1} de ${files.length}…`;
    const entry = { idx: i + 1, file: f.name };
    try {
      const ex = await ATSEngine.extract(f);
      const cv = ATSEngine.parseCV(ex);
      entry.cv = cv;
      entry.res = ATSEngine.scoreCandidate(cv, job, vendorId);
      entry.others = ATSEngine.vendorReports(cv, job);
    } catch (e) {
      console.error(f.name, e);
      entry.error = true;
    }
    out.push(entry);
    $("bar").style.width = Math.round((i + 1) / files.length * 100) + "%";
  }
  ranked = out.sort((a, b) => (b.res ? b.res.score : -1) - (a.res ? a.res.score : -1));
  $("anon2").checked = $("anon").checked;
  renderResults();
  $("progress").hidden = true;
  const bad = ranked.filter(r => r.error).length;
  $("status").textContent = `Listo: ${ranked.length - bad} CV(s) analizados` + (bad ? `, ${bad} no se pudieron leer.` : ".");
  btn.disabled = false;
  $("results").hidden = false;
  $("results").scrollIntoView({ behavior: "smooth", block: "start" });
});

/* ---------- resultados ---------- */
const anonOn = () => $("anon2").checked;
const colorFor = s => s >= 75 ? "#4ADE80" : s >= 50 ? "#FBBF24" : "#F87171";
const label = r => anonOn() ? `Candidato ${pad(r.idx)}` : (r.cv && r.cv.name) || r.file;

function chips(box, arr, cls) { arr.forEach(x => box.append(el("span", "chip " + cls, x))); }

function alertsFor(r) {
  const a = [];
  const cv = r.cv;
  if (cv.layout.columns) a.push(["warn", "Columnas"]);
  if (cv.layout.tables) a.push(["warn", "Tablas"]);
  if (cv.words < 60) a.push(["bad", "Ilegible / escaneado"]);
  else if (cv.layout.images) a.push(["warn", "Imágenes"]);
  if (!cv.hasEmail && !cv.hasPhone) a.push(["bad", "Sin contacto"]);
  return a;
}

function renderResults() {
  const tb = $("rows"); tb.replaceChildren();
  const job = lastJob;
  const meets = ranked.filter(r => r.res && r.res.meetsMust).length;
  $("summary").textContent = `${ranked.length} candidatos` + (job.must.length ? ` · ${meets} cumplen todos los excluyentes` : "");

  ranked.forEach((r, i) => {
    const tr = el("tr");
    tr.append(el("td", "pos", String(i + 1)));
    const tdN = el("td");
    if (r.error) {
      tdN.append(el("div", "cname", anonOn() ? `Candidato ${pad(r.idx)}` : r.file), el("div", "cmeta", "No se pudo leer el archivo"));
      tr.append(tdN);
      for (let k = 0; k < 6; k++) tr.append(el("td"));
      tb.append(tr); return;
    }
    tdN.append(el("div", "cname", label(r)));
    if (!anonOn()) tdN.append(el("div", "cmeta", [r.cv.email, r.cv.phone].filter(Boolean).join(" · ") || r.file));
    tr.append(tdN);

    const tdS = el("td"); const sb = el("div", "sbar");
    sb.append(el("b", "", String(r.res.score)));
    const track = el("i"); const fill = el("u"); fill.style.width = r.res.score + "%"; fill.style.background = colorFor(r.res.score);
    track.append(fill); sb.append(track); tdS.append(sb); tr.append(tdS);

    const c = r.res.cov;
    const tdM = el("td");
    if (job.must.length) {
      tdM.append(el("span", "tag " + (r.res.meetsMust ? "t-ok" : c.must.found.length >= job.must.length / 2 ? "t-warn" : "t-bad"),
        `${c.must.found.length}/${job.must.length}`));
    } else tdM.textContent = "—";
    tr.append(tdM);
    tr.append(el("td", "", job.nice.length ? `${c.nice.found.length}/${job.nice.length}` : "—"));
    tr.append(el("td", "", r.cv.years ? String(r.cv.years) : "?"));

    const tdR = el("td");
    const rd = r.res.rep.readScore;
    tdR.append(el("span", "tag " + (rd >= 75 ? "t-ok" : rd >= 50 ? "t-warn" : "t-bad"), rd + "%"));
    alertsFor(r).forEach(([lvl, t]) => tdR.append(el("span", "tag t-" + lvl, t)));
    tr.append(tdR);

    const tdB = el("td"); const bt = el("button", "sec small", "Detalle"); bt.type = "button";
    tdB.append(bt); tr.append(tdB);
    tb.append(tr);

    const dr = el("tr", "detail"); dr.hidden = true;
    const dt = el("td"); dt.colSpan = 8;
    dr.append(dt); tb.append(dr);
    bt.addEventListener("click", () => {
      if (dr.hidden) { fillDetail(dt, r); dr.hidden = false; bt.textContent = "Ocultar"; }
      else { dr.hidden = true; bt.textContent = "Detalle"; }
    });
  });
}

function fillDetail(dt, r) {
  dt.replaceChildren();
  const c = r.res.cov, job = lastJob;
  if (job.must.length) {
    dt.append(el("strong", "", "Excluyentes"));
    const b = el("div", "chips"); chips(b, c.must.found, "ok"); chips(b, c.must.miss, "miss"); dt.append(b);
  }
  if (job.nice.length) {
    dt.append(el("strong", "", "Deseables"));
    const b = el("div", "chips"); chips(b, c.nice.found, "ok"); chips(b, c.nice.miss, "miss"); dt.append(b);
  }
  dt.append(el("strong", "", "Cómo se compone el puntaje"));
  const pb = el("div", "chips");
  r.res.parts.forEach(p => pb.append(el("span", "chip neutral", `${p.k}: ${Math.round(p.v * 100)}%`)));
  dt.append(pb);
  if (r.cv.skills.length) {
    dt.append(el("strong", "", "Habilidades detectadas en el CV"));
    const b = el("div", "chips"); chips(b, r.cv.skills.slice(0, 20), "neutral"); dt.append(b);
  }
  dt.append(el("strong", "", "Lectura por cada ATS (estimación)"));
  const g = el("div", "vgrid");
  r.others.forEach(v => {
    const box = el("div", "vbox");
    box.append(el("div", "", v.name), el("b", "", v.score + "%"));
    const n = v.notes[0]; box.append(el("div", "note", n.t));
    g.append(box);
  });
  dt.append(g);
  dt.append(el("p", "note", ATSEngine.DISCLAIMER));
}

$("anon2").addEventListener("change", renderResults);
$("anon").addEventListener("change", () => { $("anon2").checked = $("anon").checked; if (ranked.length) renderResults(); });
$("btnPrint").addEventListener("click", () => window.print());

/* ---------- CSV (protegido contra inyección de fórmulas) ---------- */
function csvCell(v) {
  let s = String(v === undefined || v === null ? "" : v);
  if (/^[=+\-@\t\r]/.test(s) && !/^\+\d[\d\s().-]*$/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}
$("btnCsv").addEventListener("click", () => {
  const anon = anonOn();
  const head = ["Posicion", "Candidato"].concat(anon ? [] : ["Email", "Telefono", "Archivo"])
    .concat(["Puntaje", "Excluyentes cumplidos", "Excluyentes faltantes", "Deseables cumplidos", "Anios experiencia", "Lectura ATS %", "Alertas"]);
  const rows = ranked.map((r, i) => {
    if (r.error) return [i + 1, anon ? `Candidato ${pad(r.idx)}` : r.file].concat(anon ? [] : ["", "", r.file]).concat(["", "", "", "", "", "", "No se pudo leer"]);
    const c = r.res.cov;
    return [i + 1, label(r)].concat(anon ? [] : [r.cv.email, r.cv.phone, r.file]).concat([
      r.res.score,
      lastJob.must.length ? `${c.must.found.length}/${lastJob.must.length}` : "",
      lastJob.must.length ? c.must.miss.join("; ") : "",
      lastJob.nice.length ? `${c.nice.found.length}/${lastJob.nice.length}` : "",
      r.cv.years || "", r.res.rep.readScore, alertsFor(r).map(a => a[1]).join("; ")
    ]);
  });
  const csv = "\uFEFF" + [head, ...rows].map(row => row.map(csvCell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = "ranking-candidatos.csv";
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
});
