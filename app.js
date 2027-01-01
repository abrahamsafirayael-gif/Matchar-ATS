(() => {
  'use strict';

  // Evita que otro sitio cargue la página dentro de un marco (clickjacking).
  if (window.top !== window.self) { document.documentElement.textContent = ''; return; }

  // Claves públicas por diseño. La protección real está en Supabase (RLS): sin sesión
  // válida la base de datos no entrega ningún dato, aunque alguien edite este archivo.
  const SUPABASE_URL = 'https://lstgvlmrgbohhnolivjj.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_okWo-ySY8-aWaaKUNy1t8g_jL7csE-n';
  const TURNSTILE_SITEKEY = '0x4AAAAAAHKexcAAnsN8Rdzr';
  const SITE_URL = 'https://abrahamsafirayael-gif.github.io/Matchar-ATS/';

  const $ = (id) => document.getElementById(id);
  const sb = window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;

  let isAdmin = false;
  let candidates = [];
  let candidatesState = 'loading';
  let modo = 'in';
  let captchaToken = null;
  let widgetId = null;

  function notify(msg, kind = 'ok') {
    const box = $('statusMsg');
    box.textContent = msg;
    box.className = `alert wrap ${kind}`;
    box.hidden = false;
    box.scrollIntoView({ block: 'nearest' });
  }
  function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  }

  /* ---------- Acceso (login / registro) ---------- */

  function setModo(m) {
    modo = m;
    $('tIn').className = m === 'in' ? 'on' : '';
    $('tUp').className = m === 'up' ? 'on' : '';
    $('btnAuth').textContent = m === 'in' ? 'Ingresar' : 'Crear cuenta';
    $('lConsent').hidden = m === 'in';
    $('passHint').hidden = m === 'in';
    $('aPass').autocomplete = m === 'in' ? 'current-password' : 'new-password';
  }

  function mountCaptcha() {
    if (widgetId !== null || !window.turnstile) return;
    widgetId = window.turnstile.render('#ts', {
      sitekey: TURNSTILE_SITEKEY, theme: 'dark',
      callback: (t) => { captchaToken = t; },
      'expired-callback': () => { captchaToken = null; },
      'error-callback': () => { captchaToken = null; }
    });
  }
  function resetCaptcha() {
    captchaToken = null;
    if (window.turnstile && widgetId !== null) window.turnstile.reset(widgetId);
  }

  function friendlyError(err) {
    const m = String(err && err.message || '').toLowerCase();
    if (m.includes('invalid login')) return 'Correo o contraseña incorrectos.';
    if (m.includes('email not confirmed')) return 'Confirmá tu correo: te enviamos un enlace de verificación.';
    if (m.includes('banned') || m.includes('suspend')) return 'Esta cuenta está suspendida. Escribinos a soportematch.ar@gmail.com.';
    if (m.includes('captcha')) return 'No pudimos validar la verificación anti-robots. Probá de nuevo.';
    if (m.includes('already registered') || m.includes('already been registered')) return 'Ese correo ya tiene cuenta. Ingresá con tu contraseña.';
    if (m.includes('password')) return 'La contraseña no cumple los requisitos (mínimo 12 caracteres).';
    if (m.includes('rate') || m.includes('too many')) return 'Demasiados intentos. Esperá unos minutos.';
    return 'No se pudo completar la operación. Probá de nuevo en unos minutos.';
  }

  async function onAuth(e) {
    e.preventDefault();
    if (!sb) return notify('No se pudo conectar. Recargá la página.', 'err');
    const email = $('aEmail').value.trim();
    const pass = $('aPass').value;
    if (!/^\S+@\S+\.\S+$/.test(email)) return notify('Ingresá un correo válido.', 'err');
    if (!pass) return notify('Ingresá tu contraseña.', 'err');
    if (modo === 'up') {
      if (pass.length < 12) return notify('La contraseña debe tener al menos 12 caracteres.', 'err');
      if (!$('aConsent').checked) return notify('Tenés que aceptar la Política de Privacidad y los Términos.', 'err');
    }
    if (!captchaToken) return notify('Completá la verificación anti-robots.', 'err');
    $('btnAuth').disabled = true;
    try {
      if (modo === 'in') {
        const { error } = await sb.auth.signInWithPassword({ email, password: pass, options: { captchaToken } });
        if (error) throw error;
        await entrar();
      } else {
        const { data, error } = await sb.auth.signUp({
          email, password: pass, options: { captchaToken, emailRedirectTo: SITE_URL }
        });
        if (error) throw error;
        if (data.session) await entrar();
        else { notify('Cuenta creada. Revisá tu correo y confirmá el enlace para ingresar.'); setModo('in'); }
      }
    } catch (err) {
      notify(friendlyError(err), 'err');
    } finally {
      $('btnAuth').disabled = false;
      $('aPass').value = '';
      resetCaptcha();
    }
  }

  /* ---------- Contenido privado ---------- */

  function showGate() {
    $('gate').hidden = false;
    $('app').hidden = true;
    $('navLinks').hidden = true;
    $('sessionNav').hidden = true;
    mountCaptcha();
  }

  async function entrar() {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return showGate();
    const { data: ok } = await sb.rpc('sesion_valida');
    if (ok !== true) {
      await sb.auth.signOut({ scope: 'local' });
      showGate();
      return notify('Esta cuenta está suspendida o ya no existe. Escribinos a soportematch.ar@gmail.com.', 'err');
    }
    const { data: adm } = await sb.rpc('is_admin');
    isAdmin = adm === true;
    $('gate').hidden = true;
    $('app').hidden = false;
    $('navLinks').hidden = false;
    $('sessionNav').hidden = false;
    $('navAdminLink').hidden = !isAdmin;
    $('adminBadge').hidden = !isAdmin;
    $('adminSection').hidden = !isAdmin;
    $('statusMsg').hidden = true;
    await Promise.all([loadCandidates(), loadCotizacion()]);
  }

  function candidateCard(c) {
    const card = el('article', { className: 'cand-item' },
      el('div', {},
        el('h3', { textContent: c.name }),
        el('p', { className: 'muted', textContent: `${c.role} · ${c.area} · ${c.location || 'Argentina'}` }),
        el('div', { className: 'tags' }, ...(c.skills || []).map((s) => el('span', { className: 'tag', textContent: s })))));
    if (isAdmin) {
      card.append(el('button', { type: 'button', className: 'danger small', textContent: 'Quitar', onclick: () => removeCandidate(c) }));
    }
    return card;
  }

  function renderCandidates() {
    const list = $('candidatesList');
    const count = $('candCount');
    const message = (text) => list.replaceChildren(el('p', { className: 'muted', textContent: text }));
    count.hidden = candidatesState !== 'ok';
    if (candidatesState === 'loading') return message('Cargando perfiles…');
    if (candidatesState === 'error') return message('No se pudieron cargar los perfiles. Probá recargar la página en unos minutos.');
    const q = $('searchInput').value.toLowerCase().trim();
    const area = $('areaSelect').value;
    const filtered = candidates.filter((c) =>
      (area === 'Todas' || c.area === area) &&
      (!q || [c.name, c.role, c.area, c.location, ...(c.skills || [])].join(' ').toLowerCase().includes(q)));
    count.textContent = `${filtered.length} candidato${filtered.length === 1 ? '' : 's'}`;
    if (!filtered.length) return message(candidates.length ? 'No se encontraron candidatos con ese filtro.' : 'Todavía no hay perfiles publicados.');
    list.replaceChildren(...filtered.map(candidateCard));
  }

  async function loadCandidates() {
    const { data, error } = await sb.from('candidatos').select('id, name, role, area, location, skills').order('id', { ascending: false });
    candidatesState = error ? 'error' : 'ok';
    candidates = error ? [] : data;
    renderCandidates();
  }

  async function removeCandidate(c) {
    if (!window.confirm(`¿Quitar a ${c.name} del directorio?`)) return;
    const { data, error } = await sb.from('candidatos').delete().eq('id', c.id).select('id');
    if (error || !data.length) return notify('No se pudo eliminar el perfil.', 'err');
    notify('Candidato eliminado del directorio.');
    await loadCandidates();
  }

  // Tarjeta de precio: "desde USD 13" tomado de la tabla de planes + ARS solo si hay cotización real.
  async function loadCotizacion() {
    try {
      const [{ data: planes }, { data: cot }] = await Promise.all([
        sb.from('planes').select('precio_usd').order('precio_usd', { ascending: true }).limit(1),
        sb.rpc('cotizacion_vigente')
      ]);
      const usd = planes && planes[0] ? Number(planes[0].precio_usd) : null;
      if (usd === null) return;
      $('fxUsd').textContent = `Desde USD ${usd.toLocaleString('es-AR')}`;
      if (cot && cot.valor) {
        const ars = Math.round(usd * Number(cot.valor));
        $('fxArs').textContent = `≈ $${ars.toLocaleString('es-AR')} ARS por mes`;
        const etiqueta = { manual: 'cotización fijada por la administración', auto: 'cotización automática', respaldo: 'última cotización conocida (puede estar desactualizada)' }[cot.origen] || '';
        const fecha = cot.actualizado ? ` · ${new Date(cot.actualizado).toLocaleDateString('es-AR')}` : '';
        $('fxNote').textContent = `${etiqueta}${fecha}. El monto final lo confirma el servidor al suscribirte.`;
      } else {
        $('fxArs').textContent = 'Cotización en pesos no disponible por ahora';
      }
    } catch (_) { /* la tarjeta queda con el texto base */ }
  }

  async function onAddCandidate(e) {
    e.preventDefault();
    $('btnAddCand').disabled = true;
    const skills = $('candSkills').value.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 20);
    const { error } = await sb.from('candidatos').insert({
      name: $('candName').value.trim(), role: $('candRole').value.trim(), area: $('candArea').value,
      location: $('candLoc').value.trim(), skills
    });
    $('btnAddCand').disabled = false;
    if (error) return notify('No se pudo publicar el candidato.', 'err');
    e.target.reset();
    notify('Candidato publicado.');
    await loadCandidates();
  }

  /* ---------- Inicio ---------- */

  async function init() {
    $('tIn').addEventListener('click', () => setModo('in'));
    $('tUp').addEventListener('click', () => setModo('up'));
    $('authForm').addEventListener('submit', onAuth);
    $('addCandForm').addEventListener('submit', onAddCandidate);
    $('searchInput').addEventListener('input', renderCandidates);
    $('areaSelect').addEventListener('change', renderCandidates);
    $('btnSignOut').addEventListener('click', async () => {
      await sb.auth.signOut({ scope: 'local' });
      isAdmin = false; candidates = [];
      showGate();
    });
    setModo('in');

    if (!sb) { showGate(); return notify('No se pudo conectar. Recargá la página.', 'err'); }
    const params = new URLSearchParams(location.search);
    if (params.get('acceso') === 'suspendido') notify('Tu sesión se cerró: la cuenta está suspendida o ya no existe.', 'err');
    const { data: { session } } = await sb.auth.getSession();
    if (session) await entrar(); else showGate();
    // El script de Turnstile carga async: reintenta montar el widget.
    let tries = 0;
    const t = setInterval(() => { mountCaptcha(); if (widgetId !== null || ++tries > 40) clearInterval(t); }, 250);
  }

  init();
})();
