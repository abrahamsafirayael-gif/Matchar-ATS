(() => {
  'use strict';

  /* =========================================================================
     CONFIGURACIÓN DE SUPABASE Y ADMINISTRADOR
     ========================================================================= */
  const SUPABASE_URL = 'https://lstgvlmrgbohhnolivjj.supabase.co';
  // Pegá acá tu clave pública completa (sb_publishable_...) desde Supabase -> Project Settings -> API Keys
  const SUPABASE_KEY = 'sb_publishable_okWo-ySY8-aWaaKUNy1t8g_jL7csE-n';

  const ADMIN_EMAILS = [
    'abrahamsafirayael@gmail.com'
  ];

  const STORAGE_KEY = 'matchar_ats_full_v1';

  const initialData = {
    priceUsd: 30,
    priceArs: 35000,
    sessionEmail: null,
    isLocalSession: false,
    search: '',
    area: 'Todas',
    candidates: [
      {
        id: 'c-1',
        name: 'Lucía Fernández',
        role: 'Analista Contable & Impuestos',
        area: 'Administración',
        location: 'Rosario, Santa Fe',
        skills: ['ARCA', 'IVA', 'Ganancias', 'Excel', 'Tango']
      },
      {
        id: 'c-2',
        name: 'Martín Gómez',
        role: 'QA Tester Manual & API',
        area: 'Tecnología',
        location: 'Córdoba',
        skills: ['QA', 'Postman', 'SQL', 'Gherkin', 'Git']
      },
      {
        id: 'c-3',
        name: 'Camila Torres',
        role: 'Ejecutiva Comercial & E-commerce',
        area: 'Comercial',
        location: 'Pergamino, Buenos Aires',
        skills: ['Ventas', 'CRM', 'Tienda Nube', 'Atención al cliente']
      }
    ]
  };

  let state = loadState();
  let sbClient = null;

  const $ = (id) => document.getElementById(id);

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(initialData);
      const parsed = JSON.parse(raw);
      return {
        ...structuredClone(initialData),
        ...parsed,
        candidates: Array.isArray(parsed.candidates) && parsed.candidates.length
          ? parsed.candidates
          : structuredClone(initialData.candidates)
      };
    } catch (_) {
      return structuredClone(initialData);
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function isAdmin(email) {
    if (!email) return false;
    return ADMIN_EMAILS.map((e) => e.toLowerCase().trim()).includes(email.toLowerCase().trim());
  }

  function notify(msg, kind = 'ok') {
    const box = $('statusMsg');
    if (!box) return;
    box.textContent = msg;
    box.className = `toast ${kind}`;
    box.hidden = false;
  }

  function esc(str) {
    return String(str ?? '').replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[ch]));
  }

  function renderPrices() {
    const usd = Number(state.priceUsd) || 30;
    const ars = Number(state.priceArs) || 35000;
    if ($('displayUsd')) $('displayUsd').textContent = `USD ${usd}`;
    if ($('displayArs')) $('displayArs').textContent = `o $${ars.toLocaleString('es-AR')} en pesos argentinos`;
    if ($('priceUsdInput')) $('priceUsdInput').value = usd;
    if ($('priceArsInput')) $('priceArsInput').value = ars;
  }

  function renderAuth() {
    const admin = isAdmin(state.sessionEmail);
    const badge = $('sessionBadge');
    const conn = $('connStatus');
    const loginForm = $('loginForm');
    const sessionBox = $('activeSessionBox');
    const sessionText = $('activeSessionText');
    const adminSec = $('adminSection');

    const hasKey = Boolean(SUPABASE_KEY && SUPABASE_KEY.trim().length > 10);
    if (conn) {
      if (hasKey && window.supabase) {
        conn.textContent = 'Supabase: conectado';
        conn.className = 'badge admin';
      } else {
        conn.textContent = 'Modo local listo';
        conn.className = 'badge warn';
      }
    }

    if (badge) {
      if (state.sessionEmail) {
        badge.textContent = admin ? `ADMIN · ${state.sessionEmail}` : state.sessionEmail;
        badge.className = admin ? 'badge admin' : 'badge';
      } else {
        badge.textContent = 'Sin sesión';
        badge.className = 'badge';
      }
    }

    if (loginForm && sessionBox) {
      if (state.sessionEmail) {
        loginForm.hidden = true;
        sessionBox.hidden = false;
        if (sessionText) {
          sessionText.textContent = admin
            ? `Sesión activa como ADMINISTRADOR (${state.sessionEmail}). Ya podés editar los precios abajo.`
            : `Sesión activa como ${state.sessionEmail} (sin permisos de administrador).`;
        }
      } else {
        loginForm.hidden = false;
        sessionBox.hidden = true;
      }
    }

    if (adminSec) {
      adminSec.hidden = !admin;
    }
  }

  function renderCandidates() {
    const listEl = $('candidatesList');
    const countEl = $('candCount');
    if (!listEl) return;

    const q = (state.search || '').toLowerCase().trim();
    const area = state.area || 'Todas';

    const filtered = state.candidates.filter((c) => {
      const matchArea = area === 'Todas' || c.area === area;
      if (!matchArea) return false;
      if (!q) return true;
      const hay = `${c.name} ${c.role} ${c.area} ${c.location} ${(c.skills || []).join(' ')}`.toLowerCase();
      return hay.includes(q);
    });

    if (countEl) {
      countEl.textContent = `${filtered.length} candidato${filtered.length === 1 ? '' : 's'}`;
    }

    if (!filtered.length) {
      listEl.innerHTML = '<p class="muted">No hay candidatos que coincidan con el filtro.</p>';
      return;
    }

    listEl.innerHTML = filtered.map((c) => `
      <article class="cand-item">
        <div>
          <h3>${esc(c.name)}</h3>
          <p class="muted">${esc(c.role)} · ${esc(c.area)} · ${esc(c.location || 'Sin ubicación')}</p>
          <div class="tags">
            ${(c.skills || []).map((s) => `<span class="tag">${esc(s)}</span>`).join('')}
          </div>
        </div>
        <button type="button" class="danger small" data-del="${esc(c.id)}">Quitar</button>
      </article>
    `).join('');
  }

  function renderAll() {
    renderPrices();
    renderAuth();
    renderCandidates();
  }

  async function initSupabase() {
    if (!window.supabase || !SUPABASE_URL || !SUPABASE_KEY || SUPABASE_KEY.trim().length < 10) {
      return;
    }
    try {
      sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY.trim());
      const { data } = await sbClient.auth.getSession();
      if (data?.session?.user?.email) {
        state.sessionEmail = data.session.user.email;
        state.isLocalSession = false;
        saveState();
        renderAll();
      }

      sbClient.auth.onAuthStateChange((_ev, session) => {
        if (session?.user?.email) {
          state.sessionEmail = session.user.email;
          state.isLocalSession = false;
        } else if (!state.isLocalSession) {
          state.sessionEmail = null;
        }
        saveState();
        renderAll();
      });

      const { data: cfg, error } = await sbClient
        .from('config_precios')
        .select('usd, ars')
        .eq('id', 1)
        .maybeSingle();

      if (!error && cfg) {
        if (Number(cfg.usd) > 0) state.priceUsd = Number(cfg.usd);
        if (Number(cfg.ars) > 0) state.priceArs = Number(cfg.ars);
        if ($('priceSourceNote')) $('priceSourceNote').textContent = 'Sincronizado con Supabase';
        saveState();
        renderPrices();
      }
    } catch (err) {
      console.warn('Aviso al conectar con Supabase:', err);
    }
  }

  function bindEvents() {
    $('loginForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = ($('loginEmail')?.value || '').trim();
      const password = $('loginPassword')?.value || '';

      if (!sbClient) {
        notify('Todavía no pegaste tu SUPABASE_KEY en app.js. Usá "Entrar como Admin local" o cargá la clave.', 'err');
        return;
      }

      const { data, error } = await sbClient.auth.signInWithPassword({ email, password });
      if (error) {
        notify(`No se pudo ingresar: ${error.message}`, 'err');
        return;
      }

      state.sessionEmail = data?.user?.email || email;
      state.isLocalSession = false;
      saveState();
      renderAll();
      notify(isAdmin(state.sessionEmail) ? 'Sesión iniciada como Administrador.' : 'Sesión iniciada.', 'ok');
    });

    $('btnSignUp')?.addEventListener('click', async () => {
      const email = ($('loginEmail')?.value || '').trim();
      const password = $('loginPassword')?.value || '';
      if (!email || password.length < 6) {
        notify('Ingresá correo y contraseña de al menos 6 caracteres.', 'err');
        return;
      }
      if (!sbClient) {
        notify('Pegá tu SUPABASE_KEY en app.js para crear cuentas reales en Supabase.', 'err');
        return;
      }
      const { data, error } = await sbClient.auth.signUp({ email, password });
      if (error) {
        notify(`Error al registrar: ${error.message}`, 'err');
        return;
      }
      if (data?.session?.user?.email) {
        state.sessionEmail = data.session.user.email;
        state.isLocalSession = false;
        saveState();
        renderAll();
        notify('Cuenta creada y sesión iniciada.', 'ok');
      } else {
        notify('Cuenta creada. Revisá si requiere confirmación o desactivá "Confirm email" en Supabase.', 'ok');
      }
    });

    $('btnLocalAdmin')?.addEventListener('click', () => {
      const email = ($('loginEmail')?.value || 'abrahamsafirayael@gmail.com').trim() || 'abrahamsafirayael@gmail.com';
      state.sessionEmail = email;
      state.isLocalSession = true;
      saveState();
      renderAll();
      notify('Ingresaste en modo local. Panel de administrador habilitado.', 'ok');
    });

    $('btnSignOut')?.addEventListener('click', async () => {
      if (sbClient && !state.isLocalSession) {
        await sbClient.auth.signOut().catch(() => {});
      }
      state.sessionEmail = null;
      state.isLocalSession = false;
      saveState();
      renderAll();
      notify('Sesión cerrada.', 'ok');
    });

    $('priceForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!isAdmin(state.sessionEmail)) {
        notify('Solo un administrador puede modificar los precios.', 'err');
        return;
      }

      const usd = Number($('priceUsdInput')?.value);
      const ars = Number($('priceArsInput')?.value);
      if (!usd || usd < 1 || !ars || ars < 1) {
        notify('Ingresá montos válidos en USD y ARS.', 'err');
        return;
      }

      state.priceUsd = usd;
      state.priceArs = ars;
      saveState();
      renderPrices();

      if (sbClient && !state.isLocalSession) {
        const { error } = await sbClient
          .from('config_precios')
          .upsert({ id: 1, usd, ars }, { onConflict: 'id' });
        if (error) {
          notify(`Precios guardados local y en navegador (Supabase: ${error.message}).`, 'ok');
          return;
        }
      }

      notify('Precios actualizados y guardados.', 'ok');
    });

    $('searchInput')?.addEventListener('input', (e) => {
      state.search = e.target.value;
      saveState();
      renderCandidates();
    });

    $('areaSelect')?.addEventListener('change', (e) => {
      state.area = e.target.value;
      saveState();
      renderCandidates();
    });

    $('addCandForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = ($('candName')?.value || '').trim();
      const role = ($('candRole')?.value || '').trim();
      const area = $('candArea')?.value || 'Tecnología';
      const location = ($('candLoc')?.value || '').trim();
      const skills = ($('candSkills')?.value || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      if (!name || !role) {
        notify('Completá nombre y puesto del candidato.', 'err');
        return;
      }

      state.candidates.unshift({
        id: 'c-' + Date.now().toString(36),
        name,
        role,
        area,
        location,
        skills: skills.length ? skills : ['General']
      });
      saveState();
      renderCandidates();
      e.target.reset();
      notify('Candidato agregado.', 'ok');
    });

    $('candidatesList')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-del]');
      if (!btn) return;
      const id = btn.getAttribute('data-del');
      state.candidates = state.candidates.filter((c) => c.id !== id);
      saveState();
      renderCandidates();
      notify('Candidato quitado.', 'ok');
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    bindEvents();
    renderAll();
    initSupabase();
  });
})();
