/* Mi cuenta (consultoras): registro, ingreso, estado del plan y planes. El plan lo valida la base de datos. */
(() => {
  "use strict";
  if (window.top !== window.self) { document.documentElement.textContent = ""; return; }
  const SUPABASE_URL = "https://lstgvlmrgbohhnolivjj.supabase.co";
  const SUPABASE_KEY = "sb_publishable_okWo-ySY8-aWaaKUNy1t8g_jL7csE-n"; // pública por diseño
  const TURNSTILE_SITEKEY = "0x4AAAAAAHKexcAAnsN8Rdzr";                  // pública por diseño
  const SITE_URL = "https://abrahamsafirayael-gif.github.io/Matchar-ATS/cuenta.html";
  const PAGOS_ACTIVOS = false; // se pasa a true cuando se conecte Mercado Pago

  const $ = id => document.getElementById(id);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const sb = window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;
  let mode = "in", tsId = null, tsToken = "";

  function notify(t, kind) { const b = $("msg"); b.textContent = t; b.className = "alert " + (kind || "ok"); b.hidden = false; b.scrollIntoView({ block: "nearest" }); }

  /* ---------- Turnstile ---------- */
  function renderTs() {
    if (!window.turnstile) return setTimeout(renderTs, 300);
    if (tsId !== null) return;
    tsId = window.turnstile.render("#ts", { sitekey: TURNSTILE_SITEKEY, callback: t => { tsToken = t; }, "expired-callback": () => { tsToken = ""; }, "error-callback": () => { tsToken = ""; } });
  }
  function resetTs() { tsToken = ""; if (window.turnstile && tsId !== null) window.turnstile.reset(tsId); }
  renderTs();

  /* ---------- pestañas ---------- */
  function setMode(m) {
    mode = m;
    $("tIn").className = m === "in" ? "on" : ""; $("tUp").className = m === "up" ? "on" : "";
    $("lName").hidden = m !== "up"; $("lConsent").style.display = m === "up" ? "flex" : "none";
    $("btnAuth").textContent = m === "up" ? "Crear cuenta" : "Ingresar";
    $("passHint").hidden = m !== "up";
    $("pass").autocomplete = m === "up" ? "new-password" : "current-password";
  }
  $("tIn").addEventListener("click", () => setMode("in"));
  $("tUp").addEventListener("click", () => setMode("up"));

  $("authForm").addEventListener("submit", async e => {
    e.preventDefault();
    if (!sb) return notify("No se pudo conectar. Recargá la página.", "err");
    const email = $("email").value.trim(), pass = $("pass").value;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return notify("Ingresá un correo válido.", "err");
    if (!tsToken) return notify("Completá la verificación anti-spam.", "err");
    const btn = $("btnAuth"); btn.disabled = true;
    try {
      if (mode === "up") {
        const name = $("name").value.trim();
        if (name.length < 2) return notify("Escribí el nombre de tu consultora.", "err");
        if (pass.length < 12) return notify("La contraseña debe tener al menos 12 caracteres.", "err");
        if (!$("consent").checked) return notify("Necesitamos tu consentimiento para crear la cuenta.", "err");
        const { data, error } = await sb.auth.signUp({ email, password: pass, options: { captchaToken: tsToken, emailRedirectTo: SITE_URL, data: { consultora: name } } });
        if (error) return notify("No se pudo crear la cuenta: " + error.message, "err");
        try { localStorage.setItem("matchar_consultora", name); } catch (_) {}
        if (data.session) { notify("Cuenta creada."); } else { notify("Te enviamos un correo para confirmar tu cuenta. Confirmala y después ingresá.", "ok"); }
        $("authForm").reset();
      } else {
        const { error } = await sb.auth.signInWithPassword({ email, password: pass, options: { captchaToken: tsToken } });
        if (error) return notify(error.status === 400 ? "Correo o contraseña incorrectos, o cuenta sin confirmar." : "No se pudo ingresar: " + error.message, "err");
        $("authForm").reset();
      }
    } catch (_) { notify("Hubo un problema de conexión. Probá de nuevo.", "err"); }
    finally { btn.disabled = false; resetTs(); }
  });

  $("btnOut").addEventListener("click", async () => { await sb.auth.signOut({ scope: "local" }); await refresh(null); notify("Sesión cerrada."); });

  $("regForm").addEventListener("submit", async e => {
    e.preventDefault();
    const { error } = await sb.rpc("registrar_consultora", { p_nombre: $("regName").value.trim() });
    if (error) return notify("No se pudo guardar: " + error.message, "err");
    await refresh((await sb.auth.getSession()).data.session);
  });

  /* ---------- estado ---------- */
  const fecha = s => new Date(s).toLocaleDateString("es-AR");
  async function refresh(session) {
    $("authCard").hidden = !!session; $("acct").style.display = session ? "grid" : "none";
    if (!session) return;
    const { data: c } = await sb.rpc("mi_cuenta");
    if (!c) {
      $("regCard").hidden = false; $("stCard").hidden = true; $("plCard").hidden = true;
      let n = ""; try { n = localStorage.getItem("matchar_consultora") || ""; } catch (_) {}
      $("regName").value = ((session.user.user_metadata || {}).consultora) || n;
      return;
    }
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

  async function loadPlans(c) {
    $("payNote").textContent = PAGOS_ACTIVOS ? "Pagás de forma mensual con Mercado Pago y podés cancelar cuando quieras."
      : "El pago en línea se habilita muy pronto. Mientras tanto, elegí un plan y escribinos: lo activamos en el día.";
    const { data, error } = await sb.from("planes").select("*").order("orden");
    const box = $("plans"); box.replaceChildren();
    if (error || !data) { box.append(el("p", "muted", "No se pudieron cargar los planes.")); return; }
    data.forEach(p => {
      const d = el("div", "plan" + (p.recomendado ? " rec" : ""));
      d.append(el("strong", "", p.nombre), el("b", "price", `USD ${Number(p.precio_usd).toLocaleString("es-AR")}/mes`));
      const ul = el("ul");
      [`${p.usuarios} usuario(s)`, `${p.cvs_mes.toLocaleString("es-AR")} CVs por mes`, p.vacantes < 0 ? "Vacantes sin límite" : `${p.vacantes} vacantes abiertas`].forEach(t => ul.append(el("li", "", t)));
      d.append(ul);
      const cur = c.plan && c.plan.id === p.id && c.vigente;
      if (cur) d.append(el("span", "badge", "Tu plan actual"));
      else {
        const b = el("button", p.recomendado ? "" : "sec", PAGOS_ACTIVOS ? "Suscribirme" : "Consultar este plan");
        b.type = "button";
        b.addEventListener("click", () => {
          if (PAGOS_ACTIVOS) return notify("Pago en línea no disponible todavía.", "err");
          location.href = "mailto:soportematch.ar@gmail.com?subject=" + encodeURIComponent("Quiero el " + p.nombre) + "&body=" + encodeURIComponent("Consultora: " + c.nombre + "\nPlan: " + p.nombre);
        });
        d.append(b);
      }
      box.append(d);
    });
  }

  if (!sb) { notify("No se pudo cargar el sistema de cuentas. Recargá la página.", "err"); return; }
  sb.auth.onAuthStateChange((event, session) => {
    if (["INITIAL_SESSION", "SIGNED_IN", "SIGNED_OUT", "TOKEN_REFRESHED"].includes(event)) setTimeout(() => refresh(session), 0);
  });
})();
