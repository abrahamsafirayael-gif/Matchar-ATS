(() => {
  'use strict';

  /* =========================================================================
     CONFIGURACIÓN DE SUPABASE Y ADMINISTRADOR
     ========================================================================= */
  const SUPABASE_URL = 'https://lstgvlmrgbohhnolivjj.supabase.co';
  // Pegá acá la clave completa que copiaste en Supabase (empieza con sb_publishable_...)
  const SUPABASE_KEY = 'PEGA_AQUI_TU_CLAVE_SB_PUBLISHABLE_COMPLETA';

  const ADMIN_EMAILS = [
    'abrahamsafirayael@gmail.com'
  ];

  const STORAGE_KEY = 'matchar_ats_state_v1';

  const defaultState = {
    priceUsd: 30,
    priceArs: 35000,
    userEmail: null,
    isAdmin: false,
    filterText: '',
    filterArea: 'Todas',
    candidates: [
      {
        id: 'demo-1',
        name: 'Lucía Fernández',
        role: 'Analista Contable / Impuestos',
        area: 'Administración',
        location: 'Rosario, Santa Fe',
        skills: ['ARCA', 'IVA', 'Ganancias', 'Excel', 'Tango'],
        status: 'Verificado',
        summary: 'Experiencia en liquidación de impuestos, conciliaciones bancarias y gestión contable.'
      },
      {
        id: 'demo-2',
        name: 'Martín Gómez',
        role: 'QA Tester Manual & API',
        area: 'Tecnología',
        location: 'Córdoba',
        skills: ['QA', 'Postman', 'SQL', 'Git', 'Scrum'],
        status: 'Verificado',
        summary: 'Diseño de casos de prueba, reporte de defectos y validación de APIs REST.'
      },
      {
        id: 'demo-3',
        name: 'Valeria Sosa',
        role: 'Ejecutiva Comercial B2B',
        area: 'Comercial',
        location: 'CABA / GBA',
        skills: ['Ventas', 'CRM', 'Negociación', 'Tienda Nube'],
        status: 'Pendiente',
        summary: 'Prospección de clientes, seguimiento comercial y cierre de acuerdos.'
      }
    ]
  };

  let state = loadState();
  let supabaseClient = null;

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(defaultState);
      const parsed = JSON.parse(raw);
      return {
        ...structuredClone(defaultState),
        ...parsed,
        candidates: Array.isArray(parsed.candidates) && parsed.candidates.length
          ? parsed.candidates
          : structuredClone(defaultState.candidates)
      };
    } catch (_) {
      return structuredClone(defaultState);
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        priceUsd: state.priceUsd,
        priceArs: state.priceArs,
        filterText: state.filterText,
        filterArea: state.filterArea,
        candidates: state.candidates
      }));
    } catch (_) {}
  }

  function isAdminEmail(email) {
    if (!email) return false;
    return ADMIN_EMAILS.map(e => e.toLowerCase().trim()).includes(email.toLowerCase().trim());
  }

  function showToast(message) {
    let toast = document.getElementById('toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'toast';
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      toast.hidden = true;
    }, 3600);
  }

  function escapeHtml(str) {
    return String(str ?? '').replace(/[&<>"']/g, m => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[m]));
  }

  /* =========================================================================
     INICIALIZACIÓN DE SUPABASE
     ========================================================================= */
  function initSupabase() {
    if (!window.supabase || !SUPABASE_URL || !SUPABASE_KEY || SUPABASE_KEY.startsWith('PEGA_AQUI')) {
      return;
    }
    try {
      supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
      supabaseClient.auth.getSession().then(({ data }) => {
        const email = data?.session?.user?.email || null;
        setAuthUser(email);
      }).catch(() => {});

      supabaseClient.auth.onAuthStateChange((_event, session) => {
        const email = session?.user?.email || null;
        setAuthUser(email);
      });
    } catch (err) {
      console.error('Error iniciando Supabase:', err);
    }
  }

  function setAuthUser(email) {
    state.userEmail = email;
    state.isAdmin = isAdminEmail(email);
    updateAuthUI();
  }

  /* =========================================================================
     INTERFAZ DE USUARIO Y PRECIOS
     ========================================================================= */
  function updatePriceUI() {
    const usdNum = Number(state.priceUsd) || 30;
    const arsNum = Number(state.priceArs) || 35000;
    const arsFormatted = '$' + arsNum.toLocaleString('es-AR');

    document.querySelectorAll('.usd').forEach(el => {
      el.textContent = `USD ${usdNum}`;
    });
    document.querySelectorAll('.ars').forEach(el => {
      el.textContent = `o ${arsFormatted} en pesos argentinos`;
    });

    const usdInput = document.getElementById('adminPriceUsd');
    const arsInput = document.getElementById('adminPriceArs');
    if (usdInput) usdInput.value = usdNum;
    if (arsInput) arsInput.value = arsNum;
  }

  function updateAuthUI() {
    const authBtn = document.getElementById('authBtn') || document.querySelector('[data-auth-open]');
    const adminBar = document.getElementById('adminPanel');

    if (authBtn) {
      if (state.userEmail) {
        authBtn.textContent = state.isAdmin
          ? `Admin (${state.userEmail.split('@')[0]})`
          : state.userEmail.split('@')[0];
      } else {
        authBtn.textContent = 'Ingresar / Crear cuenta';
      }
    }

    if (adminBar) {
      adminBar.hidden = !state.isAdmin;
    }
  }

  async function handleLogin(email, password) {
    if (!supabaseClient) {
      throw new Error('Falta configurar SUPABASE_KEY válida en app.js.');
    }
    const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
    if (error) {
      throw new Error(error.message || 'No se pudo iniciar sesión.');
    }
    const loggedEmail = data?.user?.email || email;
    setAuthUser(loggedEmail);
    showToast(state.isAdmin ? 'Sesión iniciada como Administrador.' : 'Sesión iniciada correctamente.');
  }

  async function handleSignup(email, password) {
    if (!supabaseClient) {
      throw new Error('Falta configurar SUPABASE_KEY válida en app.js.');
    }
    const { data, error } = await supabaseClient.auth.signUp({ email, password });
    if (error) {
      throw new Error(error.message || 'No se pudo crear la cuenta.');
    }
    const loggedEmail = data?.session?.user?.email || null;
    if (loggedEmail) {
      setAuthUser(loggedEmail);
      showToast('Cuenta creada e iniciada.');
    } else {
      showToast('Cuenta creada. Revisá tu correo si requiere confirmación.');
    }
  }

  async function handleLogout() {
    if (supabaseClient) {
      await supabaseClient.auth.signOut().catch(() => {});
    }
    setAuthUser(null);
    showToast('Sesión cerrada.');
  }

  /* =========================================================================
     MODAL DE AUTENTICACIÓN (USA <dialog> SI EXISTE O CREA UNO LIMPIO)
     ========================================================================= */
  function ensureAuthDialog() {
    let dlg = document.getElementById('authDialog');
    if (dlg) return dlg;

    dlg = document.createElement('dialog');
    dlg.id = 'authDialog';
    dlg.innerHTML = `
      <form method="dialog" id="authForm" style="display:grid;gap:12px">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
          <h3 style="margin:0">Ingresar o crear cuenta</h3>
          <button type="button" class="btn outline small" id="closeAuthBtn" aria-label="Cerrar">✕</button>
        </div>
        <p class="muted" id="authStatusText" style="margin:0">
          Ingresá con tu correo y contraseña. Si sos administrador, se habilitará el control de precios.
        </p>
        <label>
          Correo electrónico
          <input type="email" id="authEmailInput" required autocomplete="email" placeholder="abrahamsafirayael@gmail.com">
        </label>
        <label>
          Contraseña (mínimo 6 caracteres)
          <input type="password" id="authPasswordInput" minlength="6" autocomplete="current-password" placeholder="••••••">
        </label>
        <div class="actions" style="margin-top:4px">
          <button type="submit" class="btn primary small" id="submitLoginBtn">Ingresar</button>
          <button type="button" class="btn outline small" id="submitSignupBtn">Crear cuenta</button>
          <button type="button" class="btn danger small" id="submitLogoutBtn" hidden>Cerrar sesión</button>
        </div>
      </form>
    `;
    document.body.appendChild(dlg);

    document.getElementById('closeAuthBtn').addEventListener('click', () => dlg.close());

    document.getElementById('authForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('authEmailInput').value.trim();
      const password = document.getElementById('authPasswordInput').value;
      try {
        await handleLogin(email, password);
        dlg.close();
      } catch (err) {
        showToast(err.message);
      }
    });

    document.getElementById('submitSignupBtn').addEventListener('click', async () => {
      const email = document.getElementById('authEmailInput').value.trim();
      const password = document.getElementById('authPasswordInput').value;
      if (!email || password.length < 6) {
        showToast('Ingresá un correo válido y contraseña de al menos 6 caracteres.');
        return;
      }
      try {
        await handleSignup(email, password);
        dlg.close();
      } catch (err) {
        showToast(err.message);
      }
    });

    document.getElementById('submitLogoutBtn').addEventListener('click', async () => {
      await handleLogout();
      dlg.close();
    });

    return dlg;
  }

  function openAuthDialog() {
    const dlg = ensureAuthDialog();
    const emailInput = document.getElementById('authEmailInput');
    const passInput = document.getElementById('authPasswordInput');
    const logoutBtn = document.getElementById('submitLogoutBtn');
    const statusText = document.getElementById('authStatusText');

    if (state.userEmail) {
      emailInput.value = state.userEmail;
      statusText.textContent = state.isAdmin
        ? `Conectado como ADMINISTRADOR (${state.userEmail}).`
        : `Conectado como ${state.userEmail}.`;
      logoutBtn.hidden = false;
    } else {
      emailInput.value = ADMIN_EMAILS[0] || '';
      passInput.value = '';
      statusText.textContent = 'Ingresá con tu correo y contraseña para acceder.';
      logoutBtn.hidden = true;
    }

    if (typeof dlg.showModal === 'function') {
      dlg.showModal();
    } else {
      dlg.setAttribute('open', '');
    }
  }

  /* =========================================================================
     PANEL RÁPIDO DE ADMINISTRADOR PARA CAMBIAR PRECIOS
     ========================================================================= */
  function ensureAdminPanel() {
    if (document.getElementById('adminPanel')) return;
    const main = document.querySelector('main') || document.body;
    const panel = document.createElement('section');
    panel.id = 'adminPanel';
    panel.className = 'wrap section';
    panel.hidden = !state.isAdmin;
    panel.innerHTML = `
      <div class="panel" style="border-color:var(--accent)">
        <span class="badge">Modo Administrador</span>
        <h3>Editar precio publicado en Matchar ATS</h3>
        <div class="form">
          <label>
            Precio en USD
            <input type="number" id="adminPriceUsd" min="1" step="1" value="${escapeHtml(state.priceUsd)}">
          </label>
          <label>
            Precio en Pesos Argentinos (ARS)
            <input type="number" id="adminPriceArs" min="100" step="100" value="${escapeHtml(state.priceArs)}">
          </label>
        </div>
        <div class="actions">
          <button type="button" class="btn primary small" id="saveAdminPriceBtn">Guardar nuevo precio</button>
        </div>
      </div>
    `;
    main.prepend(panel);

    document.getElementById('saveAdminPriceBtn').addEventListener('click', () => {
      const usdVal = Number(document.getElementById('adminPriceUsd').value);
      const arsVal = Number(document.getElementById('adminPriceArs').value);
      if (!usdVal || usdVal < 1 || !arsVal || arsVal < 100) {
        showToast('Ingresá montos válidos en USD y ARS.');
        return;
      }
      state.priceUsd = usdVal;
      state.priceArs = arsVal;
      saveState();
      updatePriceUI();
      showToast('Precio actualizado en la página.');
    });
  }

  /* =========================================================================
     EVENTOS GLOBALES
     ========================================================================= */
  function bindEvents() {
    document.addEventListener('click', (e) => {
      const target = e.target.closest('button, a');
      if (!target) return;
      const txt = (target.textContent || '').trim().toLowerCase();
      if (target.id === 'authBtn' || target.hasAttribute('data-auth-open') || txt.includes('ingresar') || txt.includes('crear cuenta')) {
        if (target.tagName === 'A' && target.getAttribute('href') === '#') {
          e.preventDefault();
        }
        if (target.id === 'authBtn' || target.hasAttribute('data-auth-open')) {
          e.preventDefault();
          openAuthDialog();
        }
      }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    ensureAdminPanel();
    updatePriceUI();
    updateAuthUI();
    bindEvents();
    initSupabase();
  });
})();
