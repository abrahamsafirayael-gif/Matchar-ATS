/* Mi cuenta (consultoras): estado del plan, alta de consultora y suscripción. El plan lo valida la base de datos. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const MAIL = "soportematch.ar@gmail.com";
  const fecha = s => new Date(s).toLocaleDateString("es-AR");

  function notify(t, kind) { const b = $("msg"); b.textContent = t; b.className = "alert " + (kind || "ok"); b.hidden = false; b.scrollIntoView({ block: "nearest" }); }

  $("regForm").addEventListener("submit", async e => {
    e.preventDefault();
    const { error } = await window.sb.rpc("registrar_consultora", { p_nombre: $("regName").value.trim() });
    if (error) return notify("No se pudo guardar: " + error.message, "err");
    refresh();
  });

  async function refresh() {
    const sb = window.sb;
    const { data: c } = await sb.rpc("mi_cuenta");
    if (!c) { $("regCard").hidden = false; $("stCard").hidden = true; $("plCard").hidden = true; return; }
    $("regCard").hidden = true; $("stCard").hidden = false; $("plCard").hidden = false;
    $("stTitle").textContent = c.nombre;
    const body = $("stBody"); body.replaceChildren();
    if (c.vigente && c.plan) {
      body.append(el("div", "", `${c.plan.nombre} · activo${c.vence_en ? " hasta el " + fecha(c.vence_en) : ""}`),
        el("div", "", `Usaste ${c.cvs_usados} de ${c.plan.cvs_mes} CVs este mes.`));
      $("barWrap").hidden = false; $("barFill").style.width = Math.min(100, c.cvs_usados / Math.max(1, c.plan.cvs_mes) * 100) + "%";
      const a = el("a", "btn", "Ir al ranking de CVs"); a.href = "./consultoras.html"; a.style.marginTop = "10px"; a.style.width = "fit-content"; body.append(a);
    } else {
      $("barWrap").hidden = true;
      body.append(el("div", "", c.estado === "vencida" ? "Tu plan venció." : c.estado === "suspendida" ? "Tu cuenta está suspendida. Escribinos." : "Todavía no tenés un plan activo. Elegí uno abajo."));
    }
    loadPlans(c);
  }

  async function suscribir(p, c, btn) {
    btn.disabled = true;
    try {
      const { data, error } = await window.sb.functions.invoke("mp-suscribir", { body: { plan_id: p.id } });
      if (error || !data || !data.init_point) throw new Error("sin link");
      const u = new URL(data.init_point);
      if (u.protocol !== "https:" || !/(^|\.)(mercadopago|mercadolibre)\.com(\.ar)?$/.test(u.hostname)) throw new Error("destino no permitido");
      location.href = u.href;
    } catch (_) {
      notify("El pago en línea todavía no está disponible. Te abrimos un email para coordinar el plan.", "err");
      btn.disabled = false;
      location.href = "mailto:" + MAIL + "?subject=" + encodeURIComponent("Quiero el " + p.nombre) + "&body=" + encodeURIComponent("Consultora: " + c.nombre + "\nPlan: " + p.nombre);
    }
  }

  async function loadPlans(c) {
    $("payNote").textContent = "Pagás de forma mensual con Mercado Pago, en pesos argentinos (el monto lo calcula el servidor con la cotización vigente). Ver detalle y calculadora en Planes.";
    const { data, error } = await window.sb.from("planes").select("*").order("orden");
    const box = $("plans"); box.replaceChildren();
    if (error || !data) { box.append(el("p", "muted", "No se pudieron cargar los planes.")); return; }
    data.forEach(p => {
      const d = el("div", "plan" + (p.id === "pro" ? " rec" : ""));
      d.append(el("strong", "", p.nombre), el("b", "price", `USD ${Number(p.precio_usd).toLocaleString("es-AR")}/mes`));
      const ul = el("ul");
      [`${p.usuarios} usuario(s)`, `${p.cvs_mes.toLocaleString("es-AR")} CVs por mes`, p.vacantes < 0 ? "Vacantes sin límite" : `${p.vacantes} vacantes abiertas`].forEach(t => ul.append(el("li", "", t)));
      d.append(ul);
      if (c.plan && c.plan.id === p.id && c.vigente) d.append(el("span", "badge", "Tu plan actual"));
      else { const b = el("button", p.id === "pro" ? "" : "sec", "Suscribirme"); b.type = "button"; b.addEventListener("click", () => suscribir(p, c, b)); d.append(b); }
      box.append(d);
    });
  }

  window.Sesion.then(s => { if (s) refresh(); });
})();
