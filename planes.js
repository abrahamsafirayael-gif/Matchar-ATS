/* Página de planes — Matchar ATS.
   Precios y límites vienen de la base (tabla planes). La cotización USD→ARS viene de cotizacion_vigente():
   (1) manual de la administración, (2) automática vigente, (3) última conocida con fecha. Nunca un valor inventado. */
"use strict";

const MESES_ANUAL = 10;      // el plan anual cobra 10 meses y da 12
const MAIL = "soportematch.ar@gmail.com";

// Textos comerciales por plan. Los números (USD, usuarios, CVs, vacantes) se leen de la base.
const TEXTOS = {
  inicio: { para: "Reclutadora independiente que recién empieza.", items: [
    { t: "Ranking de CVs con explicación de cada puntaje", ok: true },
    { t: "Lectura estimada por 5 ATS (Workday, Taleo, Greenhouse, Lever, iCIMS)", ok: true },
    { t: "Exportar resultados a CSV", ok: true },
    { t: "Anonimizar candidatos", ok: false }, { t: "Informe PDF para tu cliente", ok: false },
    { t: "Soporte por email", ok: true }] },
  pro: { para: "Consultora chica de 2 o 3 personas que presenta ternas a sus clientes.", items: [
    { t: "Todo lo del Plan Inicio", ok: true },
    { t: "Anonimizar candidatos (sin nombre, email ni teléfono)", ok: true },
    { t: "Informe PDF para tu cliente", ok: true, soon: true },
    { t: "Soporte por email prioritario", ok: true }] },
  agencia: { para: "Consultora con equipo que quiere su propia marca.", items: [
    { t: "Todo lo del Plan Pro", ok: true },
    { t: "Marca blanca: tu logo y tus colores", ok: true, soon: true },
    { t: "Informe PDF con el logo de tu consultora", ok: true, soon: true },
    { t: "Ayuda personalizada para arrancar y soporte por WhatsApp", ok: true }] }
};

const $ = id => document.getElementById(id);
let anual = false, planes = [], cot = null, cargado = false;

const fmt = n => Number(n).toLocaleString("es-AR");
const redondeo100 = n => Math.round(n / 100) * 100;
function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }

function origenTexto() {
  if (!cot || !cot.valor) return "Cotización en pesos no disponible por ahora. Los precios en dólares siguen vigentes.";
  const f = cot.actualizado ? new Date(cot.actualizado).toLocaleString("es-AR") : "";
  const v = "$" + fmt(cot.valor) + " por USD 1";
  if (cot.origen === "manual") return `Cotización fijada por la administración: ${v}${cot.nota ? " · " + cot.nota : ""} (${f}).`;
  if (cot.origen === "auto") return `Cotización automática (${cot.tipo}): ${v}, actualizada el ${f}.`;
  return `Última actualización conocida (${cot.tipo}): ${v}, del ${f}. Puede estar desactualizada.`;
}
function ars(usd) { return cot && cot.valor ? "$" + fmt(redondeo100(usd * Number(cot.valor))) : null; }

function limites(p) {
  const v = p.vacantes < 0 ? "Vacantes activas ilimitadas" : `Hasta ${fmt(p.vacantes)} vacantes activas`;
  return [
    { t: `${p.usuarios} usuario${p.usuarios === 1 ? "" : "s"}`, ok: true, soon: true },
    { t: `Hasta ${fmt(p.cvs_mes)} CVs por mes`, ok: true },
    { t: v, ok: true, soon: true }
  ];
}

function render() {
  const box = $("plans"); box.replaceChildren();
  if (!planes.length) { box.append(el("p", "muted", cargado ? "No hay planes disponibles por ahora." : "Cargando planes…")); return; }
  planes.forEach(p => {
    const rec = p.id === "pro", txt = TEXTOS[p.id] || { para: "", items: [] };
    const usd = anual ? Number(p.precio_usd) * MESES_ANUAL : Number(p.precio_usd);
    const card = el("article", "plan" + (rec ? " rec" : ""));
    if (rec) card.append(el("div", "ribbon", "El más elegido"));
    card.append(el("h2", "", p.nombre), el("p", "for", txt.para));
    const price = el("div", "price"); price.append(el("b", "", "USD " + fmt(usd)), el("span", "", anual ? "por año" : "por mes")); card.append(price);
    const a = ars(usd);
    card.append(el("div", "ars", a ? `≈ ${a} ${anual ? "al año" : "al mes"} (referencia)` : "Pesos: cotización no disponible"));
    const ul = el("ul", "feat");
    limites(p).concat(txt.items).forEach(it => {
      const li = el("li", it.ok ? "" : "no");
      li.append(el("span", "ic " + (it.ok ? "y" : "n"), it.ok ? "✓" : "–"));
      const t = el("span", "", it.t); if (it.soon) t.append(el("span", "soon", "Próximamente")); li.append(t); ul.append(li);
    });
    card.append(ul);
    const b = el("button", "btn", anual ? "Consultar plan anual" : "Suscribirme"); b.type = "button";
    b.addEventListener("click", () => anual ? consultar(p) : suscribir(p, b));
    card.append(b); box.append(card);
  });
  $("btnMonthly").setAttribute("aria-pressed", String(!anual));
  $("btnYearly").setAttribute("aria-pressed", String(anual));
  calc();
}

function consultar(p) {
  const s = encodeURIComponent("Quiero el " + p.nombre.replace(" (Recomendado)", "") + " de Matchar ATS");
  location.href = "mailto:" + MAIL + "?subject=" + s;
}

// El monto en pesos lo calcula la Edge Function en el servidor; acá solo se pide el link de pago.
async function suscribir(p, btn) {
  btn.disabled = true; const t = btn.textContent; btn.textContent = "Preparando pago…";
  try {
    const { data, error } = await window.sb.functions.invoke("mp-suscribir", { body: { plan_id: p.id } });
    if (error || !data || !data.init_point) throw new Error("sin link");
    const u = new URL(data.init_point);
    if (u.protocol !== "https:" || !/(^|\.)(mercadopago|mercadolibre)\.com(\.ar)?$/.test(u.hostname)) throw new Error("destino no permitido");
    location.href = u.href;
  } catch (e) {
    $("payBadge").textContent = "El pago automático todavía no está disponible: te abrimos un email para coordinar la suscripción.";
    btn.disabled = false; btn.textContent = t; consultar(p);
  }
}

function calc() {
  const usd = Math.max(0, Number($("calcUsd").value) || 0);
  const a = ars(usd);
  $("calcArs").textContent = a ? a + " ARS" : "No disponible";
  $("calcOrigen").textContent = origenTexto();
}

async function cargar() {
  const sb = window.sb;
  const [pl, ct] = await Promise.all([sb.from("planes").select("id,nombre,precio_usd,usuarios,cvs_mes,vacantes").order("orden"), sb.rpc("cotizacion_vigente")]);
  planes = pl.error ? [] : pl.data; cot = ct.error ? null : ct.data; cargado = true;
  // Si la cotización no está vigente, se pide refrescarla al servidor (caché de la función).
  if (!cot || !cot.vigente || !cot.valor) {
    try { await sb.functions.invoke("cotizacion", { body: {} }); const r = await sb.rpc("cotizacion_vigente"); if (!r.error) cot = r.data; } catch (_) { /* queda la última conocida */ }
  }
  render();
}

$("btnMonthly").addEventListener("click", () => { anual = false; render(); });
$("btnYearly").addEventListener("click", () => { anual = true; render(); });
$("calcUsd").addEventListener("input", calc);
render();
window.Sesion.then(s => { if (s) cargar(); });
