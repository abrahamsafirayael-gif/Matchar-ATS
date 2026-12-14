# Matchar ATS

Plataforma web de directorio de talento y gestión administrativa desarrollada en HTML, CSS y JavaScript puro, integrada con **Supabase Auth** y desplegada en **GitHub Pages**.

## Archivos del proyecto

- `index.html`: Interfaz profesional en tonos celestes y azules con directorio público de candidatos, tarjeta de tarifas y panel de administración oculto para visitantes.
- `app.js`: Lógica de autenticación con Supabase, verificación estricta del correo administrador, búsqueda/filtrado de candidatos y sincronización de precios.
- `supabase-setup.sql`: Script SQL para crear la tabla `config_precios` con políticas **Row Level Security (RLS)** que permiten lectura pública y escritura únicamente al administrador.
- `.github/workflows/deploy.yml`: Flujo automático de despliegue para GitHub Pages.

## Instalación paso a paso

1. **Configurar Supabase:**
   - Abrí el **SQL Editor** de tu proyecto en Supabase y ejecutá el contenido de `supabase-setup.sql`.
   - Si tu cuenta de administrador (`abrahamsafirayael@gmail.com`) se registró con Google (OAuth), descomentá y ejecutá el bloque `UPDATE auth.users` al final de `supabase-setup.sql` para asignarle una contraseña.
   - Copiá tu clave pública (`sb_publishable_...`) desde **Project Settings → API Keys**.

2. **Configurar `app.js`:**
   - Abrí `app.js` y pegá tu clave completa en `SUPABASE_KEY`.

3. **Publicar en GitHub Pages:**
   - Subí `index.html`, `app.js` y `.github/workflows/deploy.yml` a la raíz del repositorio `Matchar-ATS`.
   - En **Settings → Pages**, seleccioná **GitHub Actions** como fuente de publicación.
