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

/* ---------- extracción de texto ---------- */
async function extractText(file) {
  const ext = file.name.split(".").pop().toLowerCase();
  if (ext === "txt") return { text: await file.text(), pages: null };
  const buf = await file.arrayBuffer();
  if (ext === "docx") {
    const r = await mammoth.extractRawText({ arrayBuffer: buf });
    return { text: r.value, pages: null };
  }
  const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
  let text = "";
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const c = await page.getTextContent();
    text += c.items.map(it => it.str).join(" ") + "\n";
  }
  return { text, pages: pdf.numPages };
}

/* ---------- análisis ---------- */
const STOP = new Set(("de la el en y a los las del se por con para un una que su al lo como mas más o es son sus este esta " +
  "the and of to in for with on at by an as is are be or our we you your will from that this have has").split(" "));

function tokens(t) {
  return (t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").match(/[a-z0-9+#.]{3,}/g) || [])
    .map(w => w.replace(/^\.+|\.+$/g, "")).filter(w => w.length >= 3 && !STOP.has(w));
}

function analyze(text, pages, jobText) {
  const checks = [];
  const add = (status, title, detail, pts) => checks.push({ status, title, detail, pts });
  const lower = text.toLowerCase();
  const words = (text.match(/\S+/g) || []).length;

  if (words < 80) add("bad", "No se pudo leer texto suficiente", "Parece un PDF escaneado o hecho con imágenes: un ATS no lo leería. Exportalo desde Word o Google Docs como PDF con texto seleccionable.", 0);
  else add("ok", "El texto se puede leer", `Se detectaron ${words} palabras.`, 15);

  const hasEmail = /[\w.+-]+@[\w-]+\.[\w.-]+/.test(text);
  const hasPhone = /\+?\d[\d\s().-]{7,}\d/.test(text);
  if (hasEmail && hasPhone) add("ok", "Datos de contacto", "Email y teléfono presentes en el CV.", 15);
  else if (hasEmail || hasPhone) add("warn", "Datos de contacto incompletos", `Falta ${hasEmail ? "el teléfono" : "el email"} en el CV.`, 8);
  else add("bad", "Sin datos de contacto legibles", "Incluí email y teléfono como texto, no dentro de imágenes ni de encabezados.", 0);

  const sections = {
    "Experiencia": /experiencia|experience|historial laboral|trayectoria/,
    "Educación": /educaci[oó]n|education|formaci[oó]n|estudios/,
    "Habilidades": /habilidades|skills|competencias|conocimientos|tecnolog[ií]as/
  };
  const missing = Object.keys(sections).filter(k => !sections[k].test(lower));
  if (!missing.length) add("ok", "Secciones estándar", "Se encontraron Experiencia, Educación y Habilidades.", 20);
  else add(missing.length === 3 ? "bad" : "warn", "Faltan secciones clave",
    `No se detectó: ${missing.join(", ")}. Usá títulos estándar para que el ATS las reconozca.`, 20 - missing.length * 7);

  const dates = (text.match(/\b(19|20)\d{2}\b/g) || []).length;
  if (dates >= 3) add("ok", "Fechas en la experiencia", `Se detectaron ${dates} años o fechas.`, 10);
  else add("warn", "Pocas fechas", "Indicá mes y año de inicio y fin en cada puesto.", 4);

  if (pages && pages > 2) add("warn", "CV extenso", `Tiene ${pages} páginas. Lo ideal son 1 o 2.`, 5);
  else if (words > 1100) add("warn", "CV extenso", "Más de 1100 palabras. Condensalo a lo más relevante.", 5);
  else add("ok", "Longitud adecuada", "Extensión razonable para un ATS y para un reclutador.", 10);

  const nums = (text.match(/\d+\s?(%|k\b|usd|\$|clientes|usuarios|ventas|proyectos)/gi) || []).length;
  if (nums >= 3) add("ok", "Logros medibles", `Se encontraron ${nums} métricas.`, 10);
  else add("warn", "Pocos logros medibles", "Sumá números: porcentajes, montos, tamaño de equipos, resultados.", 4);

  const weird = (text.match(/[■□●◆►★☎✉❖]/g) || []).length;
  if (weird > 5) add("warn", "Símbolos especiales", "Hay íconos o viñetas poco comunes que algunos ATS leen mal. Usá viñetas simples (-, •).", 3);
  else add("ok", "Caracteres compatibles", "No se detectaron símbolos problemáticos.", 5);

  let kw = null;
  if (jobText && jobText.trim().length > 40) {
    const freq = {};
    tokens(jobText).forEach(w => { freq[w] = (freq[w] || 0) + 1; });
    const top = Object.entries(freq).sort((a, b) => b[1] - a[1] || b[0].length - a[0].length).slice(0, 25).map(e => e[0]);
    const cvSet = new Set(tokens(text));
    const found = top.filter(w => cvSet.has(w)), miss = top.filter(w => !cvSet.has(w));
    const ratio = top.length ? found.length / top.length : 0;
    kw = { found, miss };
    add(ratio >= .6 ? "ok" : ratio >= .35 ? "warn" : "bad", "Coincidencia con la oferta",
      `Tu CV contiene ${found.length} de las ${top.length} palabras más repetidas en la oferta (${Math.round(ratio * 100)}%).`, Math.round(ratio * 15));
  } else {
    add("warn", "Sin oferta para comparar", "Pegá la descripción del puesto para medir la coincidencia de palabras clave.", 8);
  }

  const score = Math.max(0, Math.min(100, checks.reduce((s, c) => s + c.pts, 0)));
  return { score, checks, kw };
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

  if (r.kw) {
    const kc = el("div", "card");
    kc.append(el("h3", "", "Palabras clave de la oferta"),
      el("p", "muted", "Verde: ya están en tu CV. Rojo: sumalas solo si realmente aplican a tu experiencia."));
    const chips = el("div", "chips");
    r.kw.found.forEach(w => chips.append(el("span", "chip ok", w)));
    r.kw.miss.forEach(w => chips.append(el("span", "chip miss", w)));
    kc.append(chips);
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
    const { text, pages } = await extractText(currentFile);
    const result = analyze(text, pages, $("job").value);
    render(result);
    saveLead(email, phone, result.score);
  } catch (err) {
    console.error(err);
    $("errFile").textContent = "No se pudo leer el archivo. Probá con otro PDF o DOCX.";
  } finally {
    btn.disabled = false; btn.textContent = "Analizar mi CV";
  }
});
