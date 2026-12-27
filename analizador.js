/* Analizador ATS — Matchar ATS
   Todo el análisis ocurre en el navegador. Solo el email/teléfono (con consentimiento)
   se envían a Supabase, y únicamente si completás SUPABASE_ANON_KEY.

   Tabla necesaria (ejecutar una vez en Supabase > SQL Editor):

     create table public.ats_leads (
       id bigint generated always as identity primary key,
       email text not null check (char_length(email) <= 160),
       phone text check (char_length(phone) <= 30),
       score int,
       created_at timestamptz not null default now()
     );
     alter table public.ats_leads enable row level security;
     create policy "insertar anonimo" on public.ats_leads
       for insert to anon with check (true);
     -- Sin policy de SELECT para anon: los contactos solo los ves vos desde el panel de Supabase.

   La anon key es pública por diseño (es la misma que ya usa app.js). NUNCA pegues la service_role key. */
"use strict";

const SUPABASE_URL = "https://lstgvlmrgbohhnolivjj.supabase.co";
const SUPABASE_ANON_KEY = ""; // copiala de app.js (la "anon"/"publishable" key)

pdfjsLib.GlobalWorkerOptions.workerSrc =
  "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

const $ = id => document.getElementById(id);
let currentFile = null;

/* ---------- carga de archivo ---------- */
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
  currentFile = f;
  $("fname").textContent = f.name;
}

/* ---------- resultados (DOM seguro, sin innerHTML) ---------- */
const LABEL = { ok: "OK", warn: "Mejorar", bad: "Crítico" };

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

function render(r) {
  const root = $("result");
  root.replaceChildren();
  const color = r.score >= 75 ? "#116434" : r.score >= 50 ? "#B25E00" : "#9F1D1D";
  const verdict = r.score >= 75 ? "Buen nivel para pasar filtros ATS."
    : r.score >= 50 ? "Aceptable, pero con puntos para mejorar." : "Riesgo alto de ser descartado por un ATS.";

  const card = el("div", "card");
  const head = el("div", "score");
  const ring = el("div", "ring", String(r.score));
  ring.style.background = color;
  const info = el("div");
  info.append(el("h2", "", `Puntaje ATS: ${r.score}/100`), el("p", "muted", verdict));
  head.append(ring, info);

  const ul = el("ul", "list");
  r.checks.forEach(c => {
    const li = el("li");
    const body = el("div");
    body.append(el("strong", "", c.title), el("div", "muted", c.detail));
    li.append(el("span", `tag t-${c.status}`, LABEL[c.status]), body);
    ul.append(li);
  });
  card.append(head, ul);
  root.append(card);

  /* lectura por cada ATS */
  const vc = el("div", "card");
  vc.append(el("h3", "", "Cómo lo leería cada ATS"), el("p", "muted", ATSEngine.DISCLAIMER));
  r.vendors.forEach(v => {
    const box = el("div", "vendor");
    const top = el("div", "vtop");
    const sc = el("b", "vscore", v.score + "%");
    sc.style.color = v.score >= 75 ? "#116434" : v.score >= 50 ? "#B25E00" : "#9F1D1D";
    top.append(el("strong", "", v.name), sc);
    box.append(top, el("div", "muted", v.info));
    const nl = el("ul", "vnotes");
    v.notes.slice(0, 4).forEach(n => nl.append(el("li", "n-" + n.lvl, n.t)));
    box.append(nl);
    vc.append(box);
  });
  root.append(vc);

  if (r.cov) {
    const kc = el("div", "card");
    kc.append(el("h3", "", "Requisitos detectados en la oferta"),
      el("p", "muted", "Verde: ya están en tu CV. Rojo: sumalos solo si realmente aplican a tu experiencia."));
    const addChips = (title, c) => {
      if (!c.found.length && !c.miss.length) return;
      kc.append(el("strong", "", title));
      const chips = el("div", "chips");
      c.found.forEach(w => chips.append(el("span", "chip ok", w)));
      c.miss.forEach(w => chips.append(el("span", "chip miss", w)));
      kc.append(chips);
    };
    addChips("Excluyentes", r.cov.must);
    addChips("Deseables", r.cov.nice);
    root.append(kc);
  }
  root.hidden = false;
  root.scrollIntoView({ behavior: "smooth", block: "start" });
}

/* ---------- guardado del contacto ---------- */
async function saveLead(email, phone, score) {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return false;
  try {
    const res = await fetch(SUPABASE_URL + "/rest/v1/ats_leads", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: SUPABASE_ANON_KEY,
        Authorization: "Bearer " + SUPABASE_ANON_KEY,
        Prefer: "return=minimal"
      },
      body: JSON.stringify({ email, phone: phone || null, score })
    });
    return res.ok;
  } catch (e) {
    console.warn("No se pudo guardar el contacto", e);
    return false;
  }
}

/* ---------- envío ---------- */
$("atsForm").addEventListener("submit", async e => {
  e.preventDefault();
  ["errFile", "errEmail", "errPhone", "errConsent"].forEach(i => { $(i).textContent = ""; });
  const email = $("email").value.trim(), phone = $("phone").value.trim();
  let ok = true;

  if (!currentFile) { $("errFile").textContent = "Subí tu CV para analizarlo."; ok = false; }
  if (!email) { $("errEmail").textContent = "El email es obligatorio."; ok = false; }
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { $("errEmail").textContent = "Ingresá un email válido."; ok = false; }
  if (phone) {
    const digits = phone.replace(/\D/g, "");
    if (!/^\+?[\d\s().-]+$/.test(phone) || digits.length < 7 || digits.length > 15) {
      $("errPhone").textContent = "Teléfono inválido (de 7 a 15 dígitos)."; ok = false;
    }
  }
  if (!$("consent").checked) { $("errConsent").textContent = "Necesitamos tu consentimiento para continuar."; ok = false; }
  if (!ok) return;

  const btn = $("btn");
  btn.disabled = true; btn.textContent = "Analizando…";
  try {
    const cv = ATSEngine.parseCV(await ATSEngine.extract(currentFile));
    const result = ATSEngine.analyze(cv, $("job").value);
    render(result);
    saveLead(email, phone, result.score);
  } catch (err) {
    console.error(err);
    $("errFile").textContent = "No se pudo leer el archivo. Probá con otro PDF o DOCX.";
  } finally {
    btn.disabled = false; btn.textContent = "Analizar mi CV";
  }
});
