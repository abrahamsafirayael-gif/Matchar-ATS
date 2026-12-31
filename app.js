(() => {
  'use strict';

  // Evita que otro sitio cargue la página dentro de un marco (clickjacking).
  if (window.top !== window.self) {
    document.documentElement.textContent = '';
    return;
  }

  // La clave "publishable" es pública por diseño. La protección real está en
  // supabase-setup.sql: la base de datos solo acepta cambios de la administradora.
  const SUPABASE_URL = 'https://lstgvlmrgbohhnolivjj.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_okWo-ySY8-aWaaKUNy1t8g_jL7csE-n';

  const $ = (id) => document.getElementById(id);
  const sb = window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;

  let isAdmin = false;
  let candidates = [];
  let candidatesState = 'loading'; // 'loading' | 'ok' | 'error'

  function notify(msg, kind = 'ok') {
    const box = $('statusMsg');
    box.textContent = msg;
    box.className = `alert ${kind}`;
    box.hidden = false;
    box.scrollIntoView({ block: 'nearest' });
  }

  function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  }

  /* ---------- Pantalla ---------- */

  function renderAccess() {
    $('adminNav').hidden = !isAdmin;
    $('adminSection').hidden = !isAdmin;
    $('authSection').hidden = isAdmin || location.hash !== '#admin';
  }

  function renderPrices(usd, ars) {
    $('displayUsd').textContent = `USD ${Number(usd).toLocaleString('es-AR')}`;
    $('displayArs').textContent = `o $${Number(ars).toLocaleString('es-AR')} en pesos argentinos`;
    $('priceUsdInput').value = usd;
    $('priceArsInput').value = ars;
  }

  function candidateCard(c) {
    const card = el('article', { className: 'cand-item' },
      el('div', {},
        el('h3', { textContent: c.name }),
        el('p', { className: 'muted', textContent: `${c.role} · ${c.area} · ${c.location || 'Argentina'}` }),
        el('div', { className: 'tags' },
          ...(c.skills || []).map((s) => el('span', { className: 'tag', textContent: s })))));
    if (isAdmin) {
      card.append(el('button', {
        type: 'button', className: 'danger small', textContent: 'Quitar',
        onclick: () => removeCandidate(c)
      }));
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
    if (!filtered.length) {
      return message(candidates.length ? 'No se encontraron candidatos con ese filtro.' : 'Todavía no hay perfiles publicados.');
    }
    list.replaceChildren(...filtered.map(candidateCard));
  }

  /* ---------- Datos ---------- */

  async function loadPrices() {
    const { data, error } = await sb.from('config_precios').select('usd, ars').eq('id', 1).maybeSingle();
    if (!error && data) renderPrices(data.usd, data.ars);
  }

  async function loadCandidates() {
    const { data, error } = await sb.from('candidatos')
      .select('id, name, role, area, location, skills')
      .order('id', { ascending: false });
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

  /* ---------- Sesión ---------- */

  // Quién es administradora lo decide la base de datos, no el navegador.
  async function checkAdmin(session) {
    let admin = false;
    if (session) {
      const { data, error } = await sb.rpc('is_admin');
      admin = !error && data === true;
    }
    isAdmin = admin;
    renderAccess();
    renderCandidates();
    return admin;
  }

  /* ---------- Eventos ---------- */

  // Deshabilita el botón mientras se envía y muestra cualquier fallo de red.
  function onSubmit(formId, buttonId, action) {
    $(formId).addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!sb) return notify('No se pudo conectar. Recargá la página.', 'err');
      $(buttonId).disabled = true;
      try {
        await action(e.target);
      } catch (_) {
        notify('Hubo un problema de conexión. Probá de nuevo.', 'err');
      } finally {
        $(buttonId).disabled = false;
      }
    });
  }

  onSubmit('loginForm', 'btnSignIn', async (form) => {
    const { data, error } = await sb.auth.signInWithPassword({
      email: $('loginEmail').value.trim(),
      password: $('loginPassword').value
    });
    if (error) {
      return notify(error.status === 400 ? 'Correo o contraseña incorrectos.' : `No se pudo iniciar sesión: ${error.message}`, 'err');
    }
    if (!(await checkAdmin(data.session))) {
      await sb.auth.signOut();
      return notify('Esta cuenta no tiene acceso de administración.', 'err');
    }
    form.reset();
    notify('Bienvenida, Safira. Panel de administración habilitado.');
    $('adminSection').scrollIntoView({ behavior: 'smooth' });
  });

  onSubmit('priceForm', 'btnSavePrices', async () => {
    const usd = Number($('priceUsdInput').value);
    const ars = Number($('priceArsInput').value);
    if (!(usd >= 1) || !(ars >= 1)) return notify('Ingresá montos válidos en USD y ARS.', 'err');

    const { data, error } = await sb.from('config_precios')
      .upsert({ id: 1, usd, ars, updated_at: new Date().toISOString() })
      .select('usd, ars')
      .single();
    if (error) return notify('No se pudieron guardar los precios. Volvé a iniciar sesión e intentá de nuevo.', 'err');

    renderPrices(data.usd, data.ars);
    notify('Precios guardados. Ya los ven todos los visitantes.');
  });

  onSubmit('addCandForm', 'btnAddCand', async (form) => {
    const name = $('candName').value.trim();
    const role = $('candRole').value.trim();
    if (!name || !role) return notify('Completá nombre y especialidad del candidato.', 'err');

    const skills = $('candSkills').value.split(',').map((s) => s.trim().slice(0, 40)).filter(Boolean).slice(0, 20);
    const { error } = await sb.from('candidatos').insert({
      name,
      role,
      area: $('candArea').value,
      location: $('candLoc').value.trim(),
      skills: skills.length ? skills : ['General']
    });
    if (error) return notify('No se pudo publicar el perfil. Volvé a iniciar sesión e intentá de nuevo.', 'err');

    form.reset();
    notify('Candidato publicado en el directorio.');
    await loadCandidates();
  });

  $('btnSignOut').addEventListener('click', async () => {
    // "local" borra la sesión de este navegador aunque falle la red.
    await sb.auth.signOut({ scope: 'local' });
    history.replaceState(null, '', location.pathname + location.search);
    await checkAdmin(null);
    notify('Sesión cerrada correctamente.');
  });

  $('navAdminBtn').addEventListener('click', () => $('adminSection').scrollIntoView({ behavior: 'smooth' }));
  $('searchInput').addEventListener('input', renderCandidates);
  $('areaSelect').addEventListener('change', renderCandidates);

  function showLoginFromHash() {
    renderAccess();
    if (!$('authSection').hidden) $('authSection').scrollIntoView();
  }
  window.addEventListener('hashchange', showLoginFromHash);

  /* ---------- Inicio ---------- */

  showLoginFromHash();

  if (!sb) {
    candidatesState = 'error';
    renderCandidates();
    return;
  }

  // setTimeout evita bloquear el cliente de Supabase desde su propio aviso.
  sb.auth.onAuthStateChange((event, session) => {
    if (event === 'INITIAL_SESSION' || event === 'SIGNED_OUT') {
      setTimeout(() => checkAdmin(session), 0);
    }
  });
  loadPrices();
  loadCandidates();
})();
