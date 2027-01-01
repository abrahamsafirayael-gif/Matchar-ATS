/* Panel de administración — Matchar ATS. Quién es administradora lo decide la base de datos. */
(() => {
  "use strict";
  if (window.top !== window.self) { document.documentElement.textContent = ""; return; }

  const SUPABASE_URL = "https://lstgvlmrgbohhnolivjj.supabase.co";
  const SUPABASE_KEY = "sb_publishable_okWo-ySY8-aWaaKUNy1t8g_jL7csE-n"; // pública por diseño
  const $ = id => document.getElementById(id);
  const sb = window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;
  const toLogin = () => { if (!toLogin.off) location.replace("./index.html"); };
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const splitList = s => s.split(/[,;\n]/).map(x => x.trim().slice(0, 60)).filter(Boolean).slice(0, 30);
  const fmt = p => Number(p).toFixed(1).replace(".", ",") + "%";
  const colorFor = p => p >= 75 ? "#4ADE80" : p >= 50 ? "#FBBF24" : "#F87171";
  let isOwner = false;

  function notify(text, kind) {
    const b = $("msg"); b.textContent = text; b.className = "alert " + (kind || "ok"); b.hidden = false;
    b.scrollIntoView({ block: "nearest" });
  }

  function show(admin, email) {
    $("loginCard").hidden = admin || !email; $("panel").hidden = !admin;
    $("btnOut").hidden = !email; $("who").hidden = !admin;
    if (admin) $("who").textContent = email || "Administración";
  }

  async function checkAdmin(session) {
    let admin = false;
    if (session) { const { data, error } = await sb.rpc("is_admin"); admin = !error && data === true; }
    show(admin, session && session.user && session.user.email);
    if (admin) {
      const o = await sb.rpc("is_owner"); isOwner = !o.error && o.data === true;
      $("aForm").hidden = !isOwner;
      loadVacantes(); loadAdmins(); loadPlanes(); loadConsultoras(); loadUsuarios(); loadCotizacion();
    }
    return admin;
  }

  function guarded(formId, btnId, fn) {
    $(formId).addEventListener("submit", async e => {
      e.preventDefault();
      if (!sb) return notify("No se pudo conectar. Recargá la página.", "err");
      $(btnId).disabled = true;
      try { await fn(e.target); } catch (_) { notify("Hubo un problema de conexión. Probá de nuevo.", "err"); }
      finally { $(btnId).disabled = false; }
    });
  }
  $("btnOut").addEventListener("click", async () => { await sb.auth.signOut({ scope: "local" }); toLogin(); });

  /* ---------- vacantes ---------- */
  let vacs = [];
  $("btnDet").addEventListener("click", () => {
    const t = $("vDesc").value;
    if (t.trim().length < 20) return notify("Pegá primero la descripción del puesto.", "err");
    const c = ATSEngine.parseJob(t);
    $("vMust").value = c.must.join(", "); $("vNice").value = c.nice.join(", ");
    $("vYears").value = c.yearsReq; $("vEdu").value = String(c.eduReq);
    notify(`Detecté ${c.must.length} excluyentes y ${c.nice.length} deseables. Revisalos antes de publicar.`);
  });
  guarded("vForm", "btnV", async form => {
    const row = {
      empresa: $("vEmp").value.trim(), titulo: $("vTit").value.trim(), descripcion: $("vDesc").value.trim(),
      must: splitList($("vMust").value), nice: splitList($("vNice").value),
      years_req: Math.max(0, Math.min(40, parseInt($("vYears").value, 10) || 0)), edu_req: parseInt($("vEdu").value, 10) || 0,
      ubicacion: $("vLoc").value.trim(), activa: true
    };
    if (!row.empresa || !row.titulo) return notify("Completá empresa y puesto.", "err");
    if (!row.must.length && !row.nice.length) return notify("Cargá al menos un requisito.", "err");
    const { error } = await sb.from("vacantes").insert(row);
    if (error) return notify("No se pudo publicar la vacante. Volvé a iniciar sesión e intentá de nuevo.", "err");
    form.reset(); notify("Vacante publicada."); loadVacantes();
  });
  async function loadVacantes() {
    const { data, error } = await sb.from("vacantes").select("id,empresa,titulo,must,nice,years_req,activa,created_at").order("id", { ascending: false });
    vacs = error ? [] : data;
    const box = $("vList"); box.replaceChildren();
    if (error) box.append(el("p", "muted", "No se pudieron cargar las vacantes."));
    else if (!vacs.length) box.append(el("p", "muted", "Todavía no hay vacantes."));
    vacs.forEach(v => {
      const r = el("div", "row"); const l = el("div");
      l.append(el("strong", "", `${v.titulo} — ${v.empresa}`),
        el("div", "muted", `${v.activa ? "Abierta" : "Cerrada"} · ${v.must.length} excluyentes · ${v.nice.length} deseables`));
      const a = el("div", "actions");
      const t = el("button", "sec small", v.activa ? "Cerrar" : "Reabrir"); t.type = "button";
      t.addEventListener("click", async () => {
        const { error: e } = await sb.from("vacantes").update({ activa: !v.activa }).eq("id", v.id);
        if (e) return notify("No se pudo actualizar.", "err"); loadVacantes();
      });
      const d = el("button", "danger small", "Borrar"); d.type = "button";
      d.addEventListener("click", async () => {
        if (!confirm(`¿Borrar "${v.titulo}" y todas sus postulaciones?`)) return;
        const { error: e } = await sb.from("vacantes").delete().eq("id", v.id);
        if (e) return notify("No se pudo borrar.", "err"); notify("Vacante borrada."); loadVacantes();
      });
      a.append(t, d); r.append(l, a); box.append(r);
    });
    const sel = $("pSel"), keep = sel.value; sel.replaceChildren();
    vacs.forEach(v => { const o = el("option", "", `${v.titulo} — ${v.empresa}`); o.value = String(v.id); sel.append(o); });
    if (keep && vacs.some(v => String(v.id) === keep)) sel.value = keep;
    loadPost();
  }

  /* ---------- postulaciones ---------- */
  async function loadPost() {
    const id = $("pSel").value, tb = $("pRows"); tb.replaceChildren(); $("pEmpty").textContent = "";
    if (!id) { $("pEmpty").textContent = "Elegí o creá una vacante."; return; }
    const { data, error } = await sb.from("postulaciones").select("*").eq("vacante_id", id).order("score", { ascending: false });
    if (error) { $("pEmpty").textContent = "No se pudieron cargar las postulaciones."; return; }
    if (!data.length) { $("pEmpty").textContent = "Todavía no hay postulaciones para esta vacante."; return; }
    data.forEach((p, i) => {
      const tr = el("tr");
      tr.append(el("td", "", String(i + 1)), el("td", "", p.nombre || "(sin nombre)"),
        el("td", "", [p.email, p.phone].filter(Boolean).join(" · ")));
      const sc = el("td"); const b = el("b", "", fmt(p.score)); b.style.color = colorFor(p.score); sc.append(b); tr.append(sc);
      tr.append(el("td", "", p.must_ok.join(", ") || "—"), el("td", "", p.must_falta.join(", ") || "—"),
        el("td", "", String(p.years)), el("td", "", new Date(p.created_at).toLocaleDateString("es-AR")));
      const td = el("td"); const d = el("button", "danger small", "Quitar"); d.type = "button";
      d.addEventListener("click", async () => {
        if (!confirm("¿Quitar esta postulación?")) return;
        const { error: e } = await sb.from("postulaciones").delete().eq("id", p.id);
        if (e) return notify("No se pudo quitar.", "err"); loadPost();
      });
      td.append(d); tr.append(td); tb.append(tr);
    });
  }
  $("pSel").addEventListener("change", loadPost);


  /* ---------- planes y consultoras ---------- */
  const inp = (type, val, w) => { const i = el("input"); i.type = type; i.value = val; i.style.width = w || "90px"; return i; };
  async function loadPlanes() {
    const tb = $("plRows"); tb.replaceChildren();
    const { data, error } = await sb.from("planes").select("*").order("orden");
    if (error) { tb.append(el("tr")); return; }
    data.forEach(p => {
      const tr = el("tr"); const f = { n: inp("text", p.nombre, "190px"), u: inp("number", p.precio_usd), us: inp("number", p.usuarios), c: inp("number", p.cvs_mes), v: inp("number", p.vacantes) };
      const act = el("input"); act.type = "checkbox"; act.checked = p.activo; act.style.width = "auto";
      [f.n, f.u, f.us, f.c, f.v].forEach(x => { const td = el("td"); td.append(x); tr.append(td); });
      const ta = el("td"); ta.append(act); tr.append(ta);
      const tb2 = el("td"); const b = el("button", "small", "Guardar"); b.type = "button";
      b.addEventListener("click", async () => {
        const row = { nombre: f.n.value.trim(), precio_usd: Number(f.u.value), usuarios: parseInt(f.us.value, 10), cvs_mes: parseInt(f.c.value, 10), vacantes: parseInt(f.v.value, 10), activo: act.checked };
        if (!row.nombre || !(row.precio_usd >= 0) || !(row.usuarios >= 1) || !(row.cvs_mes >= 0) || !(row.vacantes >= -1)) return notify("Revisá los valores del plan.", "err");
        const { error: e } = await sb.from("planes").update(row).eq("id", p.id);
        notify(e ? "No se pudo guardar el plan." : "Plan guardado.", e ? "err" : "ok");
      });
      tb2.append(b); tr.append(tb2); tb.append(tr);
    });
  }
  async function loadConsultoras() {
    const tb = $("coRows"); tb.replaceChildren(); $("coEmpty").textContent = "";
    const [{ data: pl }, { data, error }] = await Promise.all([sb.from("planes").select("id,nombre").order("orden"), sb.rpc("list_consultoras")]);
    if (error) { $("coEmpty").textContent = "No se pudo cargar la lista."; return; }
    if (!data.length) { $("coEmpty").textContent = "Todavía no hay consultoras registradas."; return; }
    data.forEach(c => {
      const tr = el("tr");
      tr.append(el("td", "", c.nombre), el("td", "", c.email));
      const sp = el("select"); const o0 = el("option", "", "(sin plan)"); o0.value = ""; sp.append(o0);
      (pl || []).forEach(p => { const o = el("option", "", p.nombre); o.value = p.id; sp.append(o); }); sp.value = c.plan_id || "";
      const se = el("select"); ["sin_plan", "activa", "vencida", "suspendida"].forEach(x => { const o = el("option", "", x); o.value = x; se.append(o); }); se.value = c.estado;
      const dv = el("input"); dv.type = "date"; dv.value = c.vence_en ? c.vence_en.slice(0, 10) : "";
      [sp, se, dv].forEach(x => { const td = el("td"); td.append(x); tr.append(td); });
      tr.append(el("td", "", String(c.cvs_mes_actual)));
      const td = el("td"); const b = el("button", "small", "Guardar"); b.type = "button";
      b.addEventListener("click", async () => {
        if (se.value === "activa" && !sp.value) return notify("Elegí un plan para activar.", "err");
        const row = { plan_id: sp.value || null, estado: se.value, vence_en: dv.value ? new Date(dv.value + "T23:59:59-03:00").toISOString() : null };
        const { error: e } = await sb.from("consultoras").update(row).eq("user_id", c.user_id);
        notify(e ? "No se pudo guardar." : "Consultora actualizada.", e ? "err" : "ok");
      });
      td.append(b); tr.append(td); tb.append(tr);
    });
  }

  /* ---------- administradores ---------- */
  async function loadAdmins() {
    const box = $("aList"); box.replaceChildren();
    const { data, error } = await sb.rpc("list_admins");
    if (error) { box.append(el("p", "muted", "No se pudo cargar la lista.")); return; }
    data.forEach(a => {
      const r = el("div", "row");
      r.append(el("span", "", a.email + (a.es_duena ? " (dueña)" : "")));
      if (isOwner && !a.es_duena) {
        const d = el("button", "danger small", "Quitar acceso"); d.type = "button";
        d.addEventListener("click", async () => {
          if (!confirm(`¿Quitar el acceso a ${a.email}?`)) return;
          const { error: e } = await sb.rpc("remove_admin", { p_user: a.user_id });
          if (e) return notify("No se pudo quitar el acceso.", "err"); notify("Acceso quitado."); loadAdmins();
        });
        r.append(d);
      }
      box.append(r);
    });
  }
  guarded("aForm", "btnA", async form => {
    const { error } = await sb.rpc("add_admin", { p_email: $("aEmail").value.trim() });
    if (error) return notify(error.message.replace(/^.*?:\s*/, "") || "No se pudo habilitar.", "err");
    form.reset(); notify("Acceso habilitado."); loadAdmins();
  });


  /* ---------- usuarios ---------- */
  const fdt = s => s ? new Date(s).toLocaleDateString("es-AR") : "—";
  async function loadUsuarios() {
    const tb = $("usRows"); tb.replaceChildren(); $("usEmpty").textContent = "";
    const { data, error } = await sb.rpc("list_usuarios");
    if (error) { $("usEmpty").textContent = "No se pudo cargar la lista de usuarios."; return; }
    if (!data.length) { $("usEmpty").textContent = "Todavía no hay usuarios."; return; }
    data.forEach(u => {
      const tr = el("tr");
      tr.append(el("td", "", u.email + (u.es_admin ? " (admin)" : "")), el("td", "", fdt(u.creado)), el("td", "", fdt(u.ultimo_ingreso)),
        el("td", "", u.consultora ? [u.consultora, u.plan_id, u.estado].filter(Boolean).join(" · ") : "sin consultora"));
      tr.append(el("td", "", u.suspendido ? "Suspendido" : "Activo"));
      const td = el("td"); td.style.whiteSpace = "nowrap";
      const s = el("button", "small sec", u.suspendido ? "Restaurar" : "Suspender"); s.type = "button";
      s.addEventListener("click", async () => {
        if (!u.suspendido && !confirm(`¿Suspender a ${u.email}? Se cerrarán sus sesiones.`)) return;
        const { error: e } = await sb.rpc("suspender_usuario", { p_user: u.user_id, p_suspender: !u.suspendido });
        if (e) return notify(e.message.replace(/^.*?:\s*/, "") || "No se pudo cambiar el acceso.", "err");
        notify(u.suspendido ? "Acceso restaurado." : "Usuario suspendido."); loadUsuarios(); loadConsultoras();
      });
      const d = el("button", "danger small", "Eliminar"); d.type = "button"; d.style.marginLeft = "6px";
      d.addEventListener("click", async () => {
        if (!confirm(`¿Eliminar definitivamente a ${u.email}? No se puede deshacer.`)) return;
        const { error: e } = await sb.rpc("eliminar_usuario", { p_user: u.user_id });
        if (e) return notify(e.message.replace(/^.*?:\s*/, "") || "No se pudo eliminar.", "err");
        notify("Usuario eliminado."); loadUsuarios(); loadConsultoras();
      });
      td.append(s, d); tr.append(td); tb.append(tr);
    });
  }

  /* ---------- cotización ---------- */
  const ORIGEN = { manual: "Manual de la administración", auto: "Automática vigente", respaldo: "Última conocida (desactualizada)", sin_datos: "Sin datos" };
  async function loadCotizacion() {
    const [{ data: cfg }, { data: v }] = await Promise.all([sb.from("config_cotizacion").select("*").eq("id", 1).maybeSingle(), sb.rpc("cotizacion_vigente")]);
    if (cfg) { $("cModo").value = cfg.modo; $("cTipo").value = cfg.tipo; $("cTtl").value = cfg.ttl_horas; $("cManual").value = cfg.manual_ars || ""; $("cNota").value = cfg.manual_nota || ""; }
    const box = $("cotActual");
    if (!v || !v.valor) { box.textContent = "No hay cotización disponible: los pesos no se muestran hasta cargar una (manual o automática)."; box.className = "alert err"; return; }
    box.textContent = `En uso: $${Number(v.valor).toLocaleString("es-AR")} por USD 1 · ${ORIGEN[v.origen] || v.origen} · tipo ${v.tipo} · ${v.actualizado ? new Date(v.actualizado).toLocaleString("es-AR") : ""}`;
    box.className = "alert " + (v.vigente ? "ok" : "err");
  }
  guarded("cotForm", "btnCot", async () => {
    const modo = $("cModo").value, manual = Number($("cManual").value);
    if (modo === "manual" && !(manual > 0 && manual <= 100000)) return notify("Cargá un valor manual válido.", "err");
    const row = { modo, tipo: $("cTipo").value, ttl_horas: Math.max(1, Math.min(168, parseInt($("cTtl").value, 10) || 6)), manual_nota: $("cNota").value.trim().slice(0, 120) };
    if (manual > 0) { row.manual_ars = manual; row.manual_en = new Date().toISOString(); }
    const { error } = await sb.from("config_cotizacion").update(row).eq("id", 1);
    notify(error ? "No se pudo guardar la cotización." : "Cotización guardada.", error ? "err" : "ok"); loadCotizacion();
  });
  $("btnCotAuto").addEventListener("click", async () => {
    $("btnCotAuto").disabled = true;
    const { data, error } = await sb.functions.invoke("cotizacion", { body: { forzar: true } });
    $("btnCotAuto").disabled = false;
    if (error || (data && data.error)) return notify("No se pudo actualizar la automática (¿está publicada la función cotizacion?).", "err");
    notify("Cotización automática actualizada."); loadCotizacion();
  });

  if (!sb) { notify("No se pudo cargar el sistema de cuentas. Recargá la página.", "err"); return; }
  sb.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_OUT" || (event === "INITIAL_SESSION" && !session)) return toLogin();
    if (event === "INITIAL_SESSION") setTimeout(async () => {
      const { data: ok } = await sb.rpc("sesion_valida");
      if (ok !== true) { toLogin.off = true; await sb.auth.signOut({ scope: "local" }); location.replace("./index.html?acceso=suspendido"); return; }
      document.documentElement.classList.add("ok");
      checkAdmin(session);
    }, 0);
  });
})();
