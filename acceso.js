/* Acceso de consultoras: sesión, plan vigente y descuento de CVs. Lo valida la base de datos. */
(() => {
  "use strict";
  const SUPABASE_URL = "https://lstgvlmrgbohhnolivjj.supabase.co";
  const SUPABASE_KEY = "sb_publishable_okWo-ySY8-aWaaKUNy1t8g_jL7csE-n"; // pública por diseño
  const sb = window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;
  const $ = id => document.getElementById(id);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  let cuenta = null;

  function gate(msg) {
    const g = $("gate"), s = $("setup");
    if (!g || !s) return;
    g.replaceChildren(el("h2", "", "Necesitás una cuenta con plan activo"), el("p", "muted", msg));
    const a = el("a", "btn", "Ir a Mi cuenta"); a.href = "./cuenta.html"; g.append(a);
    g.hidden = false; s.hidden = true;
  }
  function open(c) {
    const g = $("gate"), s = $("setup"); if (!g || !s) return;
    g.hidden = true; s.hidden = false;
    const q = $("quota");
    if (q && c.plan) q.textContent = `${c.nombre} · ${c.plan.nombre} · usados ${c.cvs_usados} de ${c.plan.cvs_mes} CVs este mes`;
  }

  async function refresh() {
    if (!sb) { gate("No se pudo cargar el sistema de cuentas. Recargá la página."); return null; }
    const { data: { session } } = await sb.auth.getSession();
    if (!session) { gate("Ingresá con tu cuenta de consultora para usar el ranking."); return null; }
    const { data, error } = await sb.rpc("mi_cuenta");
    if (error || !data) { gate("Todavía no creaste tu consultora. Hacelo en Mi cuenta."); return null; }
    cuenta = data;
    if (!data.vigente) { gate("Tu plan no está activo. Elegí o renová un plan en Mi cuenta."); return data; }
    open(data); return data;
  }

  window.Acceso = {
    ready: refresh(),
    // Descuenta n CVs del mes. Lanza Error con un mensaje claro si no corresponde.
    async consumir(n) {
      if (!sb) throw new Error("No se pudo verificar tu plan. Recargá la página.");
      const { data, error } = await sb.rpc("consumir_cvs", { p_n: n });
      if (error) throw new Error(error.message || "No se pudo verificar tu plan.");
      const q = $("quota");
      if (q && cuenta && cuenta.plan) q.textContent = `${cuenta.nombre} · ${cuenta.plan.nombre} · te quedan ${data} CVs este mes`;
      return data;
    }
  };
})();
