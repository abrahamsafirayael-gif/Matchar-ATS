/* Puerta de entrada: las páginas privadas exigen sesión. La protección real de los datos está en
   Supabase (RLS); esto solo evita mostrar pantallas vacías a quien no entró. */
(() => {
  "use strict";
  if (window.top !== window.self) { document.documentElement.textContent = ""; return; }
  const SUPABASE_URL = "https://lstgvlmrgbohhnolivjj.supabase.co";
  const SUPABASE_KEY = "sb_publishable_okWo-ySY8-aWaaKUNy1t8g_jL7csE-n"; // pública por diseño
  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  window.sb = sb;
  let saliendo = false;
  const toLogin = () => { if (!saliendo) location.replace("./index.html"); };

  function addLogout() {
    const nav = document.querySelector("header.top .nav");
    if (!nav || document.getElementById("btnLogout")) return;
    const b = document.createElement("button");
    b.type = "button"; b.id = "btnLogout"; b.className = "sec small"; b.textContent = "Cerrar sesión";
    b.addEventListener("click", async () => { await sb.auth.signOut({ scope: "local" }); toLogin(); });
    nav.append(b);
  }

  window.Sesion = (async () => {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) { toLogin(); return null; }
    const { data: ok } = await sb.rpc("sesion_valida");
    if (ok !== true) { saliendo = true; await sb.auth.signOut({ scope: "local" }); location.replace("./index.html?acceso=suspendido"); return null; }
    document.documentElement.classList.add("ok");
    addLogout();
    return session;
  })();
  sb.auth.onAuthStateChange(ev => { if (ev === "SIGNED_OUT") toLogin(); });
})();
