/* Panel de administración — Matchar ATS. Quién es administradora lo decide la base de datos. */
(() => {
  "use strict";
  if (window.top !== window.self) { document.documentElement.textContent = ""; return; }

  const SUPABASE_URL = "https://lstgvlmrgbohhnolivjj.supabase.co";
  const SUPABASE_KEY = "sb_publishable_okWo-ySY8-aWaaKUNy1t8g_jL7csE-n"; // pública por diseño
  const $ = id => document.getElementById(id);
  const sb = window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const splitList = s => s.split(/[,;\n]/).map(x => x.trim().slice(0, 60)).filter(Boolean).slice(0, 30);
  const fmt = p => Number(p).toFixed(1).replace(".", ",") + "%";
  const colorFor = p => p >= 75 ? "#116434" : p >= 50 ? "#B25E00" : "#9F1D1D";
  let isOwner = false;

  function notify(text, kind) {
    const b = $("msg"); b.textContent = text; b.className = "alert " + (kind || "ok"); b.hidden = false;
    b.scrollIntoView({ block: "nearest" });
  }

  function show(admin, email) {
    $("loginCard").hidden = admin; $("panel").hidden = !admin;
    $("btnOut").hidden = !admin; $("who").hidden = !admin;
    if (admin) $("who").textContent = email || "Administración";
  }

  async function checkAdmin(session) {
    let admin = false;
    if (session) { const { data, error } = await sb.rpc("is_admin"); admin = !error && data === true; }
    show(admin, session && session.user && session.user.email);
    if (admin) {
      const o = await sb.rpc("is_owner"); isOwner = !o.error && o.data === true;
      $("aForm").hidden = !isOwner;
      loadVacantes(); loadAdmins();
    }
    return admin;
  }

  /* ---------- acceso ---------- */
  function guarded(formId, btnId, fn) {
    $(formId).addEventListener("submit", async e => {
      e.preventDefault();
      if (!sb) return notify("No se pudo conectar. Recargá la página.", "err");
      $(btnId).disabled = true;
      try { await fn(e.target); } catch (_) { notify("Hubo un problema de conexión. Probá de nuevo.", "err"); }
      finally { $(btnId).disabled = false; }
    });
  }
  guarded("loginForm", "btnIn", async form => {
    const { data, error } = await sb.auth.signInWithPassword({ email: $("lEmail").value.trim(), password: $("lPass").value });
    if (error) return notify(error.status === 400 ? "Correo o contraseña incorrectos." : "No se pudo iniciar sesión: " + error.message, "err");
    if (!(await checkAdmin(data.session))) { await sb.auth.signOut(); return notify("Esta cuenta no tiene acceso de administración.", "err"); }
    form.reset(); notify("Sesión iniciada.");
  });
  $("btnOut").addEventListener("click", async () => {
    await sb.auth.signOut({ scope: "local" }); await checkAdmin(null); notify("Sesión cerrada.");
  });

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

  if (!sb) { notify("No se pudo cargar el sistema de cuentas. Recargá la página.", "err"); return; }
  sb.auth.onAuthStateChange((event, session) => {
    if (event === "INITIAL_SESSION" || event === "SIGNED_OUT") setTimeout(() => checkAdmin(session), 0);
  });
})();
