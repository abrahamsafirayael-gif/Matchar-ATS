/* Página de planes — Matchar ATS (informativa).
   Para cambiar precios, nombres o funciones, editá SOLO este bloque. */
"use strict";

const DOLAR_REF = 1655;      // dólar oficial de referencia (24/12/2026). Actualizalo cuando quieras.
const MESES_ANUAL = 10;      // el plan anual cobra 10 meses y da 12
const MAIL = "soportematch.ar@gmail.com";

const PLANES = [
  {
    id: "inicio", nombre: "Plan Inicio", usd: 13, recomendado: false,
    para: "Reclutadora independiente que recién empieza.",
    items: [
      { t: "Ranking de CVs con explicación de cada puntaje", ok: true },
      { t: "Lectura estimada por 5 ATS (Workday, Taleo, Greenhouse, Lever, iCIMS)", ok: true },
      { t: "Exportar resultados a CSV", ok: true },
      { t: "1 usuario", ok: true, soon: true },
      { t: "Hasta 100 CVs por mes", ok: true, soon: true },
      { t: "Hasta 3 vacantes activas", ok: true, soon: true },
      { t: "Anonimizar candidatos", ok: false },
      { t: "Informe PDF para tu cliente", ok: false },
      { t: "Soporte por email", ok: true }
    ]
  },
  {
    id: "pro", nombre: "Plan Pro (Recomendado)", usd: 33, recomendado: true,
    para: "Consultora chica de 2 o 3 personas que presenta ternas a sus clientes.",
    items: [
      { t: "Todo lo del Plan Inicio", ok: true },
      { t: "Anonimizar candidatos (sin nombre, email ni teléfono)", ok: true },
      { t: "Informe PDF para tu cliente", ok: true, soon: true },
      { t: "3 usuarios", ok: true, soon: true },
      { t: "Hasta 500 CVs por mes", ok: true, soon: true },
      { t: "Vacantes activas ilimitadas", ok: true, soon: true },
      { t: "Soporte por email prioritario", ok: true }
    ]
  },
  {
    id: "agencia", nombre: "Plan Agencia", usd: 83, recomendado: false,
    para: "Consultora con equipo que quiere su propia marca.",
    items: [
      { t: "Todo lo del Plan Pro", ok: true },
      { t: "Marca blanca: tu logo y tus colores", ok: true, soon: true },
      { t: "Informe PDF con el logo de tu consultora", ok: true, soon: true },
      { t: "10 usuarios", ok: true, soon: true },
      { t: "Hasta 2.000 CVs por mes", ok: true, soon: true },
      { t: "Ayuda personalizada para arrancar y soporte por WhatsApp", ok: true }
    ]
  }
];

const $ = id => document.getElementById(id);
let anual = false;

const fmt = n => n.toLocaleString("es-AR");
const redondeo100 = n => Math.round(n / 100) * 100;

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

function render() {
  const box = $("plans");
  box.replaceChildren();
  PLANES.forEach(p => {
    const usd = anual ? p.usd * MESES_ANUAL : p.usd;
    const card = el("article", "plan" + (p.recomendado ? " rec" : ""));
    if (p.recomendado) card.append(el("div", "ribbon", "El más elegido"));
    card.append(el("h2", "", p.nombre), el("p", "for", p.para));

    const price = el("div", "price");
    price.append(el("b", "", "USD " + fmt(usd)), el("span", "", anual ? "por año" : "por mes"));
    card.append(price);
    card.append(el("div", "ars", "≈ $" + fmt(redondeo100(usd * DOLAR_REF)) + " " + (anual ? "al año" : "al mes") + " (referencia)"));

    const ul = el("ul", "feat");
    p.items.forEach(it => {
      const li = el("li", it.ok ? "" : "no");
      li.append(el("span", "ic " + (it.ok ? "y" : "n"), it.ok ? "✓" : "–"));
      const txt = el("span", "", it.t);
      if (it.soon) txt.append(el("span", "soon", "Próximamente"));
      li.append(txt);
      ul.append(li);
    });
    card.append(ul);

    const subject = encodeURIComponent("Quiero el " + p.nombre.replace(" (Recomendado)", "") + " de Matchar ATS");
    const a = el("a", "btn", "Consultar este plan");
    a.href = "mailto:" + MAIL + "?subject=" + subject;
    card.append(a);
    box.append(card);
  });
  $("btnMonthly").setAttribute("aria-pressed", String(!anual));
  $("btnYearly").setAttribute("aria-pressed", String(anual));
}

$("btnMonthly").addEventListener("click", () => { anual = false; render(); });
$("btnYearly").addEventListener("click", () => { anual = true; render(); });
render();
