"use strict";
(() => {
// Evita que otro sitio cargue la página dentro de un marco (clickjacking).
if (window.top !== window.self) { document.documentElement.textContent = ""; return; }

// La clave "publishable" es pública por diseño: la protección real está en seguridad.sql.
const SUPABASE_URL = "https://lstgvlmrgbohhnolivjj.supabase.co";
const SUPABASE_KEY = "sb_publishable_xIuTRulWyxe5S6187n7crA_Hj2Rq3qA";
const DEFAULT_AREAS = [["it","Área IT"],["rrhh","Área RRHH"],["ventas","Vendedores"],["marketing","Marketing"],["bizdev","Business Developer"],["otros","Otros"]]
  .map(([id, name]) => ({ id, name, visible: true }));
const DEFAULTS = { howTitle: "Una herramienta concreta para avanzar", dirTitle: "Directorio de talento",
  tipMessage: "Por la buena onda y el mantenimiento de la página, podés sumar una propina opcional.",
  showHow: true, showPost: true, showDir: true, showPay: true, showTip: true, showJobTip: true,
  jobTipMessage: "¿Conseguiste empleo a través de esta página? ¡Felicitaciones! Si querés agradecer, podés dejarnos una propina. Es totalmente voluntaria." };
let config = { ...DEFAULTS }, areas = DEFAULT_AREAS, draftAreas = [], areaFilter = "", tip = 0;
const areaName = id => (areas.find(a => a.id === id) || {}).name || "Otros";
const TYPES = {
  pdf: { mime: "application/pdf", magic: [0x25, 0x50, 0x44, 0x46] },
  doc: { mime: "application/msword", magic: [0xD0, 0xCF, 0x11, 0xE0] },
  docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", magic: [0x50, 0x4B, 0x03, 0x04] }
};

const $ = id => document.getElementById(id);
const sb = window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;
const form = $("profileForm");
let user = null, admin = false, profiles = [], editing = null, toastTimer;
let wanted = null; // área (y CV) elegidos
let resume = false; // continuar la publicación después de ingresar

function toast(text) {
  $("toast").textContent = text; $("toast").hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $("toast").hidden = true, 4500);
}

// Todo el contenido de usuarios se inserta como texto, nunca como HTML.
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter(Boolean));
  return node;
}
const button = (text, style, onClick) => el("button", { type: "button", className: "btn " + style, textContent: text, onclick: onClick });

function safeUrl(value) {
  try { const u = new URL(value); return u.protocol === "https:" ? u.href : null; } catch { return null; }
}

async function downloadCv(profile) {
  const ext = profile.cv_path.split(".").pop();
  const { data, error } = await sb.storage.from("cvs").createSignedUrl(profile.cv_path, 60, { download: "CV " + profile.full_name + "." + ext });
  if (error) { toast("No se pudo descargar el CV."); return; }
  window.location.assign(data.signedUrl);
}

function card(p) {
  const actions = el("div", { className: "actions" });
  const phone = String(p.whatsapp || "").replace(/\D/g, "");
  if (phone) actions.append(el("a", { className: "btn primary", textContent: "WhatsApp", href: "https://wa.me/549" + phone, target: "_blank", rel: "noopener noreferrer" }));
  if (p.cv_path) actions.append(button("Descargar CV", "outline", () => downloadCv(p)));
  else if (safeUrl(p.cv_url)) actions.append(el("a", { className: "btn outline", textContent: "Abrir enlace al CV", href: safeUrl(p.cv_url), target: "_blank", rel: "noopener noreferrer" }));
  if (!admin && user && p.user_id === user.id) actions.append(button("Modificar mi CV", "primary", () => startEdit(p)));
  if (admin) {
    if (!p.is_approved) actions.append(button("Aprobar", "primary", () => approve(p)));
    actions.append(button("Editar", "outline", () => startEdit(p)), button("Eliminar", "danger", () => remove(p)));
  }
  return el("article", { className: "card" },
    el("h3", { textContent: p.full_name }),
    el("span", { className: p.is_approved ? "badge" : "badge wait", textContent: p.is_approved ? "✓ 100% verificado" : p.ya_aprobado ? "Cambios en revisión (ya pagó)" : "Pendiente de revisión" }),
    el("div", { className: "muted", textContent: [p.role, areaName(p.area), p.modality].filter(Boolean).join(" · ") }),
    el("div", { className: "muted", textContent: "📍 " + (p.location || "") }),
    p.summary && el("p", { className: "summary", textContent: p.summary }),
    el("div", { className: "tags" }, ...(p.skills || []).map(s => el("span", { className: "tag", textContent: s }))),
    actions);
}

const money = n => "$" + Number(n).toLocaleString("es-AR");
const visibleAreas = () => areas.filter(a => a.visible);

/* ---------- Áreas ---------- */
function applyWanted() {
  if (!wanted) return;
  form.elements.area.value = wanted.area;
  if (wanted.file) { const t = new DataTransfer(); t.items.add(wanted.file); form.elements.cv.files = t.files; }
  wanted = null;
  $("postular").scrollIntoView();
}
function chooseArea(area, file) { wanted = { area, file }; applyWanted(); }
function renderFolders() {
  $("folders").replaceChildren(...visibleAreas().map(({ id, name }) => {
    const n = profiles.filter(p => p.is_approved && p.area === id).length;
    const node = el("button", { type: "button", className: "folder", onclick: () => chooseArea(id) },
      el("b", { textContent: name }),
      el("span", { textContent: user && n ? n + (n === 1 ? " perfil" : " perfiles") : "Subir mi CV" }));
    node.ondragover = e => { e.preventDefault(); node.classList.add("over"); };
    node.ondragleave = () => node.classList.remove("over");
    node.ondrop = e => { e.preventDefault(); node.classList.remove("over"); chooseArea(id, e.dataTransfer.files[0]); };
    return node;
  }));
}
// Si el archivo se suelta fuera de un área, el navegador no lo abre.
for (const type of ["dragover", "drop"]) window.addEventListener(type, e => e.preventDefault());

function renderAreaChoices() {
  const selected = form.elements.area.value;
  form.elements.area.replaceChildren(...visibleAreas().map(a => new Option(a.name, a.id)));
  if (selected && visibleAreas().some(a => a.id === selected)) form.elements.area.value = selected;
  $("chips").replaceChildren(...[{ id: "", name: "Todos" }, ...visibleAreas()].map(a =>
    button(a.name, "chip" + (areaFilter === a.id ? " active" : ""), () => { areaFilter = a.id; renderAreaChoices(); render(); })));
}

/* ---------- Configuración (solo el editor puede cambiarla) ---------- */
let settings = null;
const SHOW = ["showHow", "showPost", "showDir", "showPay", "showTip", "showJobTip"];
const TEXTS = ["howTitle", "dirTitle", "tipMessage", "jobTipMessage"];
function applyConfig() {
  $("howTitle").textContent = config.howTitle;
  $("dirTitle").textContent = config.dirTitle;
  $("tipMessage").textContent = config.tipMessage;
  $("jobTipMessage").textContent = config.jobTipMessage;
  $("thanks").hidden = !config.showJobTip;
  $("como-funciona").hidden = !config.showHow;
  $("postular").hidden = !config.showPost && !admin && !editing;
  $("areas").hidden = !config.showPost;
  $("directorio").hidden = !config.showDir;
  $("priceBox").hidden = !config.showPay;
  $("payData").hidden = !config.showPay;
  $("tipBox").hidden = !config.showTip;
  $("paidBtn").textContent = config.showPay ? "Informar pago realizado" : "Enviar solicitud";
  renderAreaChoices(); updateTotal(); render();
}
function renderAreasAdmin() {
  $("areasAdmin").replaceChildren(...draftAreas.map(a => el("div", { className: "area-row" },
    el("input", { value: a.name, maxLength: 40, ariaLabel: "Nombre del área", oninput: e => a.name = e.target.value }),
    el("label", { className: "check" }, el("input", { type: "checkbox", checked: a.visible, onchange: e => a.visible = e.target.checked }), "Visible"))));
}
function fillSettings() {
  const f = $("settingsForm").elements;
  if (settings) for (const key of ["titulo", "bajada", "precio_usd", "precio_ars"]) f[key].value = settings[key];
  for (const key of TEXTS) f[key].value = config[key];
  for (const key of SHOW) f[key].checked = config[key];
  draftAreas = areas.map(a => ({ ...a })); renderAreasAdmin();
}
async function loadSettings() {
  const { data } = await sb.from("ajustes").select("*").eq("id", 1).single();
  if (!data) return;
  settings = data;
  config = { ...DEFAULTS, ...(data.config || {}) };
  if (Array.isArray(data.config?.areas) && data.config.areas.length) areas = data.config.areas;
  $("heroTitle").textContent = data.titulo;
  $("heroText").textContent = data.bajada;
  $("priceUsd").textContent = $("payUsd").textContent = Number(data.precio_usd).toLocaleString("es-AR");
  $("priceArs").textContent = $("payArs").textContent = money(data.precio_ars);
  fillSettings(); applyConfig();
}
$("addArea").onclick = () => {
  const name = $("newArea").value.trim();
  if (!name) return;
  const id = name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").slice(0, 40);
  if (draftAreas.some(a => a.id === id)) return toast("Esa área ya existe.");
  draftAreas.push({ id, name, visible: true }); $("newArea").value = ""; renderAreasAdmin();
};
$("settingsForm").onsubmit = async event => {
  event.preventDefault();
  const f = event.target.elements;
  const next = { areas: draftAreas.filter(a => a.name.trim()) };
  for (const key of TEXTS) next[key] = f[key].value.trim() || DEFAULTS[key];
  for (const key of SHOW) next[key] = f[key].checked;
  const { error } = await sb.from("ajustes").update({
    titulo: f.titulo.value.trim(), bajada: f.bajada.value.trim(), config: next,
    precio_usd: Number(f.precio_usd.value), precio_ars: Math.round(Number(f.precio_ars.value))
  }).eq("id", 1).select("id").single();
  toast(error ? "No se pudieron guardar los cambios." : "Cambios guardados.");
  if (!error) loadSettings();
};

/* ---------- Análisis del CV (todo ocurre en este dispositivo) ---------- */
async function extractText(file) {
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf") && window.pdfjsLib) {
    // isEvalSupported:false evita la vulnerabilidad CVE-2024-4367 de pdf.js.
    const pdf = await window.pdfjsLib.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise;
    let text = "";
    for (let i = 1; i <= Math.min(pdf.numPages, 10); i++) {
      const content = await (await pdf.getPage(i)).getTextContent();
      text += content.items.map(item => item.str).join(" ") + "\n";
    }
    return text.trim();
  }
  if (name.endsWith(".docx") && window.mammoth) {
    return (await window.mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value.trim();
  }
  return null;
}
function evaluate(text, skillsRaw, role) {
  const clean = text.toLowerCase(), skills = skillsRaw.split(",").map(s => s.trim()).filter(Boolean), tips = [];
  let score = 45;
  if (clean.length > 250) score += 15; else tips.push("Sumá más detalle sobre experiencias, proyectos o logros concretos.");
  if (/@/.test(clean) || /\d{8,}/.test(clean)) score += 10; else tips.push("Incluí datos de contacto visibles (correo o teléfono).");
  if (/(experiencia|educación|estudios|formación|proyectos|habilidades)/.test(clean)) score += 10; else tips.push("Usá secciones claras como Experiencia, Educación y Habilidades.");
  if (skills.length) {
    const found = skills.filter(s => clean.includes(s.toLowerCase())).length;
    score += Math.round(found / skills.length * 15);
    if (found < skills.length) tips.push("Nombrá en tu CV las habilidades que cargaste en el formulario.");
  } else tips.push("Completá tus habilidades para mejorar la coincidencia con búsquedas.");
  if (role && clean.includes(role.toLowerCase().split(" ")[0])) score += 5;
  if (!tips.length) tips.push("Tu CV tiene una base clara y ordenada para postularte.");
  return { score: Math.min(100, score), tips };
}
$("analyzeBtn").onclick = async () => {
  const file = form.elements.cv.files[0];
  if (!file) return toast("Primero adjuntá tu CV.");
  if (file.size > 8 * 1024 * 1024) return toast("El archivo supera los 8 MB.");
  let text;
  try { text = await extractText(file); } catch { return toast("No se pudo leer el archivo."); }
  if (text === null) return toast("El análisis funciona con PDF o DOCX.");
  const { score, tips } = evaluate(text, form.elements.skills.value, form.elements.role.value);
  $("scoreValue").textContent = score; $("scoreBar").value = score;
  $("suggestions").replaceChildren(...tips.map(t => el("li", { textContent: t })));
  $("scoreBox").hidden = false;
};

/* ---------- Pago y propina ---------- */
function updateTotal() { $("total").textContent = money((settings ? Number(settings.precio_ars) : 10000) + tip); }
for (const b of document.querySelectorAll("[data-tip]")) b.onclick = () => { tip = Number(b.dataset.tip); $("customTip").value = ""; updateTotal(); };
$("customTip").oninput = () => { tip = Math.max(0, Math.round(Number($("customTip").value) || 0)); updateTotal(); };
for (const b of document.querySelectorAll("[data-thanks]")) b.onclick = () =>
  $("thanksAmount").textContent = "Transferí " + money(b.dataset.thanks) + " al alias de abajo. ¡Gracias!";
for (const b of document.querySelectorAll("[data-copy]")) b.onclick = () =>
  navigator.clipboard?.writeText(b.dataset.copy).then(() => toast("Copiado."), () => toast("Copialo a mano."));

function render() {
  renderFolders();
  const q = $("search").value.trim().toLowerCase();
  const approved = profiles.filter(p => p.is_approved && (!areaFilter || p.area === areaFilter) &&
    areas.find(a => a.id === p.area)?.visible !== false &&
    (!q || [p.full_name, p.role, p.location, p.summary, ...(p.skills || [])].join(" ").toLowerCase().includes(q)));
  $("directory").replaceChildren(...(approved.length ? approved.map(card) : [el("p", { className: "muted", textContent: "Todavía no hay perfiles publicados acá." })]));
  const mine = admin || !user ? [] : profiles.filter(p => p.user_id === user.id);
  $("mine").hidden = $("mineLink").hidden = !mine.length;
  $("myProfiles").replaceChildren(...mine.map(card));
  const pending = profiles.filter(p => !p.is_approved);
  $("pending").replaceChildren(...(admin && pending.length ? pending.map(card) : [el("p", { className: "muted", textContent: "No hay solicitudes pendientes." })]));
}

async function load() {
  if (!user) { profiles = []; render(); return; }
  const { data, error } = await sb.from("profiles").select("*").order("id", { ascending: false }).limit(500);
  if (error) { toast("No se pudo cargar el directorio."); return; }
  profiles = data; render();
}

function resetForm() {
  editing = null; tip = 0; form.reset(); updateTotal();
  $("formTitle").textContent = admin ? "Publicar mi propio CV" : "Evaluá y publicá tu perfil";
  $("saveBtn").textContent = admin ? "Publicar" : "Continuar a publicación";
  $("formHelp").textContent = "Completá tus datos y adjuntá tu CV. El análisis es gratis y no necesita cuenta.";
  $("formHelp").hidden = admin; $("payBox").hidden = true; $("scoreBox").hidden = true; $("cancelEdit").hidden = true;
}

function startEdit(p) {
  resetForm(); editing = p;
  for (const key of ["full_name", "role", "area", "modality", "location", "whatsapp", "summary", "cv_url"]) form.elements[key].value = p[key] || "";
  form.elements.skills.value = (p.skills || []).join(", ");
  $("formTitle").textContent = admin ? "Editar perfil de " + p.full_name : "Modificar mi CV";
  if (!admin) {
    $("formHelp").textContent = "Elegí un archivo solo si querés cambiar tu CV. Al guardar, tu perfil se oculta hasta que se apruebe de nuevo.";
    $("formHelp").hidden = false;
  }
  $("saveBtn").textContent = admin ? "Guardar cambios" : "Enviar cambios a revisión"; $("cancelEdit").hidden = false; $("postular").hidden = false;
  $("postular").scrollIntoView();
}

async function approve(p) {
  const { data, error } = await sb.from("profiles").update({ is_approved: true }).eq("id", p.id).eq("updated_at", p.updated_at).select("id");
  toast(error || !data.length ? "No se aprobó: el perfil cambió. Revisalo de nuevo." : "Perfil aprobado.");
  load();
}

async function remove(p) {
  if (!confirm("¿Eliminar el perfil de " + p.full_name + " de forma permanente?")) return;
  const { data, error } = await sb.from("profiles").delete().eq("id", p.id).select("id");
  if (error || !data.length) { toast("No se pudo eliminar."); return; }
  if (p.cv_path) await sb.storage.from("cvs").remove([p.cv_path]);
  toast("Perfil eliminado."); load();
}

async function uploadCv(file) {
  const ext = file.name.split(".").pop().toLowerCase(), type = TYPES[ext];
  if (!type || file.size > 8 * 1024 * 1024) throw new Error("El CV debe ser PDF, DOC o DOCX de hasta 8 MB.");
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  if (!type.magic.every((b, i) => head[i] === b)) throw new Error("El archivo no parece un " + ext.toUpperCase() + " válido.");
  const path = user.id + "/" + crypto.randomUUID() + "." + ext;
  const { error } = await sb.storage.from("cvs").upload(path, file, { contentType: type.mime, upsert: false });
  if (error) throw new Error("No se pudo subir el CV.");
  return path;
}

// Devuelve los datos validados del formulario, o null si falta algo.
function readForm() {
  if (!form.reportValidity()) return null;
  const value = name => form.elements[name].value.trim();
  const parts = value("location").split(",").map(s => s.trim()).filter(Boolean);
  let whatsapp = value("whatsapp").replace(/\D/g, "").replace(/^0/, "");
  if (whatsapp.startsWith("54")) whatsapp = whatsapp.slice(2);
  const link = value("cv_url");
  const file = form.elements.cv.files[0];
  if (parts.length < 4) return toast("Ubicación: ciudad, código postal, provincia, país."), null;
  if (whatsapp && (whatsapp.length < 8 || whatsapp.length > 15)) return toast("Revisá el número de WhatsApp."), null;
  if (link && !safeUrl(link)) return toast("El enlace tiene que empezar con https://"), null;
  if (!admin && !whatsapp) return toast("El WhatsApp es obligatorio."), null;
  if (!admin && !file && !editing) return toast("Adjuntá tu CV."), null;
  return { file, row: {
    full_name: value("full_name"), role: value("role"), area: value("area"), modality: value("modality"),
    location: parts.join(", "), summary: value("summary"), whatsapp, cv_url: link || null,
    skills: value("skills").split(",").map(s => s.trim().slice(0, 40)).filter(Boolean).slice(0, 20)
  } };
}

async function save() {
  const input = readForm();
  if (!input) return;
  const { row, file } = input;
  const button = admin || editing ? $("saveBtn") : $("paidBtn");
  button.disabled = true;
  try {
    if (file) row.cv_path = await uploadCv(file);
    const table = sb.from("profiles");
    const { error } = editing
      ? await table.update(row).eq("id", editing.id).select("id").single()
      : await table.insert({ ...row, is_approved: admin });
    if (error) {
      if (row.cv_path) await sb.storage.from("cvs").remove([row.cv_path]);
      throw new Error(error.message.includes("LIMITE") ? "Ya tenés una solicitud pendiente o llegaste al máximo." : "No se pudo guardar. Revisá los datos.");
    }
    if (editing && row.cv_path && editing.cv_path) await sb.storage.from("cvs").remove([editing.cv_path]);
    toast(admin ? "Guardado." : editing ? "Cambios enviados. Se publican cuando se aprueben." : "¡Solicitud enviada! Queda pendiente de revisión.");
    resetForm(); applyConfig(); load();
  } catch (error) {
    toast(error.message);
  } finally {
    button.disabled = false;
  }
}

form.onsubmit = event => {
  event.preventDefault();
  if (admin || editing) return save();
  if (!readForm()) return;
  if (!user) { resume = true; return openAccount(); }
  $("payBox").hidden = false; updateTotal(); $("payBox").scrollIntoView({ block: "nearest" });
};
$("paidBtn").onclick = () => {
  if (!user) return openAccount();
  if (config.showPay && !form.elements.paid.checked) return toast("Marcá la declaración de pago.");
  save();
};

/* ---------- Cuenta: correo + contraseña ---------- */
function step(name) {
  for (const id of ["loginStep", "sessionStep"]) $(id).hidden = id !== name + "Step";
  $("accountMsg").textContent = "";
}
function openAccount() {
  if (user) { $("sessionEmail").textContent = user.email; step("session"); }
  else step("login");
  if (!$("account").open) $("account").showModal();
}

function authMessage(error) {
  const code = error.code || "";
  if (code === "invalid_credentials") return "Correo o contraseña incorrectos.";
  if (code === "user_already_exists") return "Ese correo ya tiene cuenta. Tocá Ingresar.";
  if (code === "weak_password") return "Elegí una contraseña más difícil.";
  if (code === "email_not_confirmed") return "Esa cuenta todavía no está habilitada. Escribí a soporte.";
  if (error.status === 429) return "Demasiados intentos. Esperá unos minutos.";
  return "No se pudo completar: " + error.message;
}

// Rechaza los PIN que se adivinan enseguida (111111, 123456, 654321).
const easy = value => /^(.)\1+$/.test(value) || "01234567890".includes(value) || "09876543210".includes(value);
const EASY_MESSAGE = "Ese PIN es muy fácil de adivinar. Elegí otro.";

async function authenticate(create) {
  if (!$("loginStep").reportValidity()) return;
  if (!sb) return $("accountMsg").textContent = "No se pudo conectar.";
  const credentials = { email: $("email").value.trim().toLowerCase(), password: $("password").value };
  if (create && easy(credentials.password)) return $("accountMsg").textContent = EASY_MESSAGE;
  $("loginBtn").disabled = $("signupBtn").disabled = true;
  $("accountMsg").textContent = "Un momento…";
  const { data, error } = create ? await sb.auth.signUp(credentials) : await sb.auth.signInWithPassword(credentials);
  $("loginBtn").disabled = $("signupBtn").disabled = false;
  if (error) return $("accountMsg").textContent = authMessage(error);
  // Sin sesión: en Supabase todavía está activada la confirmación por correo.
  if (!data.session) return $("accountMsg").textContent = "Falta desactivar “Confirm email” en Supabase para poder crear cuentas.";
  $("password").value = ""; $("account").close(); setUser(data.user);
}
$("loginStep").onsubmit = event => { event.preventDefault(); authenticate(false); };
$("signupBtn").onclick = () => authenticate(true);

$("passwordForm").onsubmit = async event => {
  event.preventDefault();
  if (easy($("newPassword").value)) return $("accountMsg").textContent = EASY_MESSAGE;
  const { error } = await sb.auth.updateUser({ password: $("newPassword").value });
  $("accountMsg").textContent = error ? authMessage(error) : "Contraseña actualizada.";
  if (!error) $("newPassword").value = "";
};

$("logoutBtn").onclick = async () => { await sb.auth.signOut(); $("account").close(); setUser(null); };
document.querySelectorAll(".close").forEach(b => b.onclick = () => $("account").close());
$("accountBtn").onclick = openAccount;
$("gateBtn").onclick = openAccount;
$("account").addEventListener("close", () => { if (!user) resume = false; $("password").value = $("newPassword").value = ""; });
$("cancelEdit").onclick = () => { resetForm(); applyConfig(); };
$("search").oninput = render;

async function setUser(next) {
  const id = next?.id || null;
  if (id === (user?.id || null)) return;
  const wasSignedIn = !!user;
  user = next || null; admin = false; profiles = [];
  render();
  if (user) {
    const { data } = await sb.rpc("is_admin");
    if (user?.id !== id) return;
    admin = data === true;
  }
  $("accountBtn").textContent = user ? (admin ? "Mi cuenta (autor)" : "Mi cuenta") : "Ingresar / Crear cuenta";
  $("gate").hidden = !!user; $("dirBox").hidden = !user; $("admin").hidden = !admin; $("adminLink").hidden = !admin;
  if (admin || wasSignedIn) resetForm(); // si recién ingresa, no se pierde lo que ya escribió
  fillSettings(); applyConfig();
  await load();
  if (resume && user) { resume = false; form.requestSubmit(); }
}

applyConfig();
if (sb) loadSettings();
if (sb) sb.auth.onAuthStateChange((_e, session) => setTimeout(() => setUser(session?.user), 0));
else toast("No se pudo cargar la conexión. Recargá la página.");
})();
