(() => {
  'use strict';

  /* =========================================================================
     CONFIGURACIÓN DE SUPABASE Y ADMINISTRADOR ÚNICO
     ========================================================================= */
  const SUPABASE_URL = 'https://lstgvlmrgbohhnolivjj.supabase.co';
  // Pegá acá tu clave pública completa (sb_publishable_...) desde Supabase -> Project Settings -> API Keys
  const SUPABASE_KEY = 'sb_publishable_okWo-ySY8-aWaaKUNy1t8g_jL7csE-n';

  const ADMIN_EMAILS = [
    'abrahamsafirayael@gmail.com'
  ];

  const STORAGE_KEY = 'matchar_ats_public_v2';

  const defaultCandidates = [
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
  ];

  let state = loadLocalCache();
  let sbClient = null;
  let verifiedUser = null; // Solo se llena con sesión real verificada por Supabase Auth

  const $ = (id) => document.getElementById(id);

  function loadLocalCache() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return {
          priceUsd: 30,
          priceArs: 35000,
          search: '',
          area: 'Todas',
          candidates: structuredClone(defaultCandidates)
        };
      }
      const parsed = JSON.parse(raw);
      return {
        priceUsd: Number(parsed.priceUsd) > 0 ? Number(parsed.priceUsd) : 30,
        priceArs: Number(parsed.priceArs) > 0 ? Number(parsed.priceArs) : 35000,
        search: typeof parsed.search === 'string' ? parsed.search : '',
        area: typeof parsed.area === 'string' ? parsed.area : 'Todas',
        candidates: Array.isArray(parsed.candidates) && parsed.candidates.length
          ? parsed.candidates
          : structuredClone(defaultCandidates)
      };
    } catch (_) {
      return {
        priceUsd: 30,
        priceArs: 35000,
        search: '',
        area: 'Todas',
        candidates: structuredClone(defaultCandidates)
      };
    }
  }

  function saveLocalCache() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function isVerifiedAdmin() {
    if (!verifiedUser || !verifiedUser.email) return false;
    const email = verifiedUser.email.toLowerCase().trim();
    return ADMIN_EMAILS.map((e) => e.toLowerCase().trim()).includes(email);
  }

  function notify(msg, kind = 'ok') {
    const box = $('statusMsg');
    if (!box) return;
    box.textContent = msg;
    box.className = `alert ${kind}`;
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
    const admin = isVerifiedAdmin();
    const badge = $('sessionBadge');
    const conn = $('connStatus');
    const loginForm = $('loginForm');
    const sessionBox = $('activeSessionBox');
    const sessionText = $('activeSessionText');
    const adminSec = $('adminSection');
    const navBtn = $('navAuthBtn');

    const hasKey = Boolean(SUPABASE_KEY && SUPABASE_KEY.trim().length > 10);
    if (conn) {
      if (hasKey && window.supabase) {
        conn.textContent = 'Supabase activo';
        conn.className = 'badge admin';
      } else {
        conn.textContent = 'Falta SUPABASE_KEY';
        conn.className = 'badge warn';
      }
    }

    if (badge) {
      if (verifiedUser?.email) {
        badge.textContent = admin ? `Admin · ${verifiedUser.email}` : verifiedUser.email;
        badge.className = admin ? 'badge admin' : 'badge';
      } else {
        badge.textContent = 'Visitante';
        badge.className = 'badge';
      }
    }

    if (navBtn) {
      navBtn.textContent = admin ? 'Panel Admin' : 'Acceso Admin';
    }

    if (loginForm && sessionBox) {
      if (verifiedUser?.email) {
        loginForm.hidden = true;
        sessionBox.hidden = false;
        if (sessionText) {
          sessionText.textContent = admin
            ? `Sesión verificada como Administrador (${verifiedUser.email}).`
            : `Sesión iniciada como ${verifiedUser.email} (cuenta sin permisos de administrador).`;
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

    const admin = isVerifiedAdmin();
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
      listEl.innerHTML = '<p class="muted">No se encontraron candidatos con ese filtro.</p>';
      return;
    }

    listEl.innerHTML = filtered.map((c) => `
      <article class="cand-item">
        <div>
          <h3>${esc(c.name)}</h3>
          <p class="muted">${esc(c.role)} · ${esc(c.area)} · ${esc(c.location || 'Argentina')}</p>
          <div class="tags">
            ${(c.skills || []).map((s) => `<span class="tag">${esc(s)}</span>`).join('')}
          </div>
        </div>
        ${admin ? `<button type="button" class="danger small" data-del="${esc(c.id)}">Quitar</button>` : ''}
      </article>
    `).join('');
  }

  function renderAll() {
    renderPrices();
    renderAuth();
    renderCandidates();
  }

  async function loadPricesFromSupabase() {
    if (!sbClient) return;
    try {
      const { data, error } = await sbClient
        .from('config_precios')
        .select('usd, ars')
        .eq('id', 1)
        .maybeSingle();

      if (!error && data) {
        if (Number(data.usd) > 0) state.priceUsd = Number(data.usd);
        if (Number(data.ars) > 0) state.priceArs = Number(data.ars);
        if ($('priceSourceNote')) $('priceSourceNote').textContent = 'Sincronizado en tiempo real';
        saveLocalCache();
        renderPrices();
      }
    } catch (_) {}
  }

  async function initSupabase() {
    if (!window.supabase || !SUPABASE_URL || !SUPABASE_KEY || SUPABASE_KEY.trim().length < 10) {
      return;
    }
    try {
      sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY.trim());

      const { data } = await sbClient.auth.getSession();
      verifiedUser = data?.session?.user || null;
      renderAll();

      sbClient.auth.onAuthStateChange((_event, session) => {
        verifiedUser = session?.user || null;
        renderAll();
      });

      await loadPricesFromSupabase();
    } catch (err) {
      console.warn('Error inicializando Supabase:', err);
    }
  }

  function bindEvents() {
    $('navAuthBtn')?.addEventListener('click', () => {
      const target = isVerifiedAdmin() ? $('adminSection') : $('authSection');
      target?.scrollIntoView({ behavior: 'smooth' });
    });

    $('loginForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = ($('loginEmail')?.value || '').trim();
      const password = $('loginPassword')?.value || '';

      if (!sbClient) {
        notify('Falta configurar SUPABASE_KEY en app.js para validar el inicio de sesión.', 'err');
        return;
      }

      const btn = $('btnSignIn');
      if (btn) btn.disabled = true;

      const { data, error } = await sbClient.auth.signInWithPassword({ email, password });

      if (btn) btn.disabled = false;

      if (error) {
        notify(`Acceso denegado: ${error.message}`, 'err');
        return;
      }

      verifiedUser = data?.user || null;
      renderAll();

      if (isVerifiedAdmin()) {
        notify('Bienvenida, Safira. Panel de administración habilitado.', 'ok');
        $('adminSection')?.scrollIntoView({ behavior: 'smooth' });
      } else {
        notify('Sesión iniciada, pero este correo no tiene permisos de administrador.', 'err');
      }
    });

    $('btnSignOut')?.addEventListener('click', async () => {
      if (sbClient) {
        await sbClient.auth.signOut().catch(() => {});
      }
      verifiedUser = null;
      renderAll();
      notify('Sesión cerrada correctamente.', 'ok');
    });

    $('priceForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!isVerifiedAdmin()) {
        notify('Acción no autorizada: se requiere sesión de administrador verificada.', 'err');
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
      saveLocalCache();
      renderPrices();

      if (sbClient) {
        const { error } = await sbClient
          .from('config_precios')
          .upsert({ id: 1, usd, ars }, { onConflict: 'id' });

        if (error) {
          notify(`Precios actualizados localmente (revisá política RLS en Supabase: ${error.message}).`, 'err');
          return;
        }
      }

      notify('Precios actualizados y guardados en Supabase.', 'ok');
    });

    $('searchInput')?.addEventListener('input', (e) => {
      state.search = e.target.value;
      saveLocalCache();
      renderCandidates();
    });

    $('areaSelect')?.addEventListener('change', (e) => {
      state.area = e.target.value;
      saveLocalCache();
      renderCandidates();
    });

    $('addCandForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!isVerifiedAdmin()) {
        notify('Solo el administrador puede agregar candidatos.', 'err');
        return;
      }

      const name = ($('candName')?.value || '').trim();
      const role = ($('candRole')?.value || '').trim();
      const area = $('candArea')?.value || 'Tecnología';
      const location = ($('candLoc')?.value || '').trim();
      const skills = ($('candSkills')?.value || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      if (!name || !role) {
        notify('Completá nombre y especialidad del candidato.', 'err');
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
      saveLocalCache();
      renderCandidates();
      e.target.reset();
      notify('Candidato publicado en el directorio.', 'ok');
    });

    $('candidatesList')?.addEventListener('click', (e) => {
      if (!isVerifiedAdmin()) return;
      const btn = e.target.closest('[data-del]');
      if (!btn) return;
      const id = btn.getAttribute('data-del');
      state.candidates = state.candidates.filter((c) => c.id !== id);
      saveLocalCache();
      renderCandidates();
      notify('Candidato eliminado del directorio.', 'ok');
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    bindEvents();
    renderAll();
    initSupabase();
  });
})();
