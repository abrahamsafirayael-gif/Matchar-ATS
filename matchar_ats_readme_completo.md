# Matchar ATS

Plataforma web ligera de selección de talento, búsqueda de candidatos y gestión de precios para el mercado de Argentina, diseñada para ejecutarse en **GitHub Pages** y conectarse a **Supabase** (con respaldo en `localStorage` y modo local de prueba).

---

## Características principales

- **Autenticación con Supabase + modo local de respaldo:** Inicio de sesión, registro y cierre de sesión con Supabase Auth (`@supabase/supabase-js`), además de un botón de **Entrar como Admin local** para probar o administrar sin bloqueos por límites de correo o configuración pendiente.
- **Detección de administrador:** Reconoce automáticamente los correos configurados en `ADMIN_EMAILS` (por defecto `abrahamsafirayael@gmail.com`) para habilitar el panel de administración.
- **Edición de precios en USD y ARS:** Permite actualizar el monto en dólares estadounidenses (`USD`) y pesos argentinos (`ARS`), reflejando el cambio al instante en la vista y guardándolo en `localStorage` (y en la tabla `config_precios` de Supabase cuando está disponible).
- **Gestión y filtro de candidatos:** Búsqueda instantánea por nombre, rol, ubicación o habilidades, filtrado por área (`Tecnología`, `Administración`, `Comercial`, `Operaciones`), alta manual de candidatos y eliminación de registros.
- **Seguridad y despliegue estático:** Incluye `Content-Security-Policy` (`CSP`), `Referrer-Policy: no-referrer` y flujo de despliegue para GitHub Pages.

---

## Estructura de archivos en el repositorio

Sube únicamente los archivos de la aplicación a la raíz de tu repositorio (por ejemplo, `Matchar-ATS`):

```text
Matchar-ATS/
├── index.html                  # Interfaz principal, estilos y estructura de vistas
├── app.js                      # Lógica de autenticación, estado, precios y candidatos
├── README.md                   # Documentación del proyecto
└── .github/
    └── workflows/
        └── deploy.yml          # Opcional: despliegue automático a GitHub Pages
```

> **Nota:** No subas archivos `.zip` ni notas de trabajo sueltas a la raíz del repositorio; solo `index.html`, `app.js` y, si lo usás, `.github/workflows/deploy.yml`.

---

## Configuración inicial

### 1. Configurar Supabase (`app.js`)

1. Abre tu proyecto en el panel de Supabase (`lstgvlmrgbohhnolivjj`).
2. Ve a **Project Settings → API Keys** (o **Data API**).
3. Copia tu clave pública (`sb_publishable_...` o `anon` public key). No utilices claves secretas (`service_role`) en el frontend.
4. En `app.js`, completa las constantes de configuración:

```javascript
const SUPABASE_URL = 'https://lstgvlmrgbohhnolivjj.supabase.co';
const SUPABASE_KEY = 'TU_CLAVE_SB_PUBLISHABLE_COMPLETA';

const ADMIN_EMAILS = [
  'abrahamsafirayael@gmail.com'
];
```

### 2. Asignar contraseña si la cuenta se creó por OAuth (Google)

Si el correo administrador se registró originalmente mediante proveedor externo (OAuth) y no tiene contraseña definida en `auth.users`, puedes asignar una desde **SQL Editor** en Supabase:

```sql
UPDATE auth.users
SET encrypted_password = crypt('TuClaveSegura123', gen_salt('bf'))
WHERE email = 'abrahamsafirayael@gmail.com';
```

### 3. Tabla opcional `config_precios` en Supabase

Si deseas persistir los precios en la base de datos además del navegador, crea la tabla `config_precios` en el **SQL Editor**:

```sql
CREATE TABLE IF NOT EXISTS public.config_precios (
  id integer PRIMARY KEY,
  usd numeric NOT NULL DEFAULT 30,
  ars numeric NOT NULL DEFAULT 35000,
  updated_at timestamptz DEFAULT now()
);

INSERT INTO public.config_precios (id, usd, ars)
VALUES (1, 30, 35000)
ON CONFLICT (id) DO NOTHING;
```

Recuerda configurar las políticas de **Row Level Security (RLS)** según tus reglas de lectura y escritura en Supabase.

---

## Publicación en GitHub Pages

1. Sube `index.html` y `app.js` a la rama principal (`main`) de tu repositorio en GitHub.
2. Ve a **Settings → Pages** en el repositorio.
3. Selecciona la fuente de publicación (**Deploy from a branch** en la rama `main` y carpeta `/ (root)`, o **GitHub Actions** si utilizas `.github/workflows/deploy.yml`).
4. Espera a que finalice el despliegue y abre tu URL de GitHub Pages (`https://<usuario>.github.io/<repositorio>/`). Recarga con `Ctrl + F5` (o `Cmd + Shift + R`) para evitar caché antigua.

---

## Solución de problemas frecuentes

- **Error `404` al cargar `app.js`:** Verifica que `app.js` exista en la misma carpeta que `index.html` y que el nombre esté escrito exactamente en minúsculas (`./app.js`).
- **Despliegue en rojo (`github-pages` fallido):** Revisa la pestaña **Actions** o haz clic en el despliegue fallido en **Deployments** para leer el mensaje de error exacto y verificar la configuración en **Settings → Pages**.
- **Bloqueo por `Content-Security-Policy`:** Asegúrate de que los dominios de scripts y conexiones (`https://cdn.jsdelivr.net`, `https://lstgvlmrgbohhnolivjj.supabase.co`) estén permitidos en la etiqueta `<meta http-equiv="Content-Security-Policy">` de `index.html`.
- **No se puede iniciar sesión por correo/contraseña:** Confirma que el usuario no esté bloqueado en **Authentication → Users**, que la contraseña tenga al menos 6 caracteres y que `SUPABASE_KEY` esté pegada completa sin espacios extra.

---

## Privacidad y normativa

La aplicación almacena datos de prueba o configuración en el navegador (`localStorage`) y no envía información personal a servidores de terceros fuera de tu proyecto configurado de Supabase. Al gestionar datos de postulantes o clientes, solicita siempre el consentimiento correspondiente conforme a la normativa vigente (como la **Ley 25.326** de Protección de los Datos Personales en Argentina).