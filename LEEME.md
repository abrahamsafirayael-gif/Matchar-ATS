# Matchar ATS: puesta en marcha

Archivos para la raíz del repositorio: `index.html`, `estilos.css`, `app.js`, `seguridad.sql`, `LEEME.md`.

**Importante:** la plantilla del correo con `{{ .Token }}` se pega solo en Supabase, nunca en `index.html`.

## Orden
1. En Supabase, verificá que el proyecto esté activo (no "Paused").
2. **SMTP propio**: Authentication -> Emails -> SMTP Settings (por ejemplo Resend o Brevo).
3. **Plantillas** "Magic Link" y "Confirm signup": incluí el PIN con `{{ .Token }}`.
4. Authentication -> Sign In / Providers: registro habilitado y **Confirm email** activado.
5. Subí los archivos a GitHub.
6. SQL Editor: ejecutá `seguridad.sql`.
7. Probá con tu correo (tenés que ver "Mi cuenta (autor)") y con otro (no tiene que verse
   el panel ni los botones de editar).

## Qué puede hacer cada uno
| | Sin cuenta | Usuario | Autor |
|---|---|---|---|
| Ver la presentación y el precio | Sí | Sí | Sí |
| Cambiar título, texto y precios | No | No | Sí |
| Ver perfiles aprobados, CV y WhatsApp | No | Sí | Sí |
| Enviar su perfil a revisión | No | Sí | Sí |
| Modificar su propio perfil y CV (vuelve a revisión) | No | Sí | Sí |
| Publicar, aprobar, borrar y editar cualquier perfil | No | No | Sí |

## Cuidado tuyo
- Activá verificación en dos pasos en GitHub, Supabase y tu Gmail.
- Nunca pongas la clave `secret` o `service_role` en estos archivos.
- En Supabase revisá Advisors -> Security, y que otras tablas tengan RLS activado.
- Los CV viejos que solo guardaban el nombre del archivo nunca se subieron: hay que
  volver a cargarlos desde "Editar".

## Límites
- Ningún sitio es 100 % seguro. Cualquiera con un correo puede registrarse y ver los
  datos de los perfiles aprobados.
- No hay CAPTCHA. Si aparece abuso del envío de PIN, se puede agregar.
