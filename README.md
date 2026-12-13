# Matchar ATS

**Talento que conecta.** Plataforma de seguimiento de postulantes (ATS) para el mercado argentino: cada persona publica su perfil y su CV en el área que le corresponde, la administración lo revisa y quienes buscan talento lo contactan por WhatsApp.

🔗 **Sitio:** https://abrahamsafirayael-gif.github.io/Matchar-ATS/

---

## Índice

1. [Qué hace](#qué-hace)
2. [Roles y permisos](#roles-y-permisos)
3. [Guía para candidatos](#guía-para-candidatos)
4. [Guía para quienes buscan talento](#guía-para-quienes-buscan-talento)
5. [Guía para la administración](#guía-para-la-administración)
6. [Tecnología](#tecnología)
7. [Archivos del proyecto](#archivos-del-proyecto)
8. [Instalación](#instalación)
9. [Base de datos](#base-de-datos)
10. [Seguridad](#seguridad)
11. [Privacidad](#privacidad)
12. [Solución de problemas](#solución-de-problemas)
13. [Cómo modificar el proyecto](#cómo-modificar-el-proyecto)
14. [Limitaciones conocidas](#limitaciones-conocidas)
15. [Ideas a futuro](#ideas-a-futuro)
16. [Soporte](#soporte)

---

## Qué hace

- **Ingreso con PIN por correo.** No hay contraseñas. La cuenta se crea al verificar el primer PIN.
- **Análisis gratuito del CV** (PDF o DOCX), hecho en el navegador, sin cuenta.
- **Subida de CV por área**, con un clic o arrastrando el archivo.
- **Publicación con pago único**, mostrado en pesos (ARS) y dólares (USD).
- **Directorio de talento** con filtro por área y buscador.
- **Contacto por WhatsApp** y descarga del CV.
- **Edición del propio perfil**, sin volver a pagar.
- **Sello "100% verificado"** en los perfiles revisados y aprobados.
- **Propina opcional** al publicar y al conseguir empleo.
- **Panel de administración** para precios, textos, áreas, secciones y solicitudes.

> **Qué significa "100% verificado":** el perfil fue revisado y aprobado por la administración. No es una certificación de un tercero. Matchar ATS no es una agencia de empleo ni garantiza contrataciones.

## Roles y permisos

| Acción | Sin cuenta | Usuario | Administración |
|---|:-:|:-:|:-:|
| Ver la presentación y los precios | ✅ | ✅ | ✅ |
| Analizar un CV | ✅ | ✅ | ✅ |
| Ver perfiles aprobados, CV y WhatsApp | ❌ | ✅ | ✅ |
| Enviar su perfil a revisión | ❌ | ✅ | ✅ |
| Modificar su propio perfil y CV | ❌ | ✅ | ✅ |
| Aprobar, borrar o editar cualquier perfil | ❌ | ❌ | ✅ |
| Cambiar precios, textos y áreas | ❌ | ❌ | ✅ |

## Guía para candidatos

### Analizar el CV
1. Ir a **Analizar mi CV**.
2. Adjuntar un PDF o DOCX y, si se quiere, cargar puesto y habilidades.
3. Tocar **Analizar CV gratis**.

El puntaje (hasta 100) es orientativo. Parte de 45 puntos y suma por:

| Criterio | Puntos |
|---|---|
| Texto con suficiente detalle (más de 250 caracteres) | 15 |
| Datos de contacto visibles | 10 |
| Secciones reconocibles (Experiencia, Educación, etc.) | 10 |
| Habilidades del formulario presentes en el CV | hasta 15 |
| Puesto mencionado en el CV | 5 |

### Publicar el perfil
1. Elegir el área y completar los campos obligatorios.
2. Escribir la ubicación como `Ciudad, Código postal, Provincia, País`.
3. Adjuntar el CV (PDF, DOC o DOCX, máximo 8 MB).
4. Tocar **Continuar a publicación** e ingresar con el correo.
5. Transferir el pago único, marcar la declaración y tocar **Informar pago realizado**.
6. Esperar la aprobación.

El sitio **no procesa pagos**: la transferencia se verifica manualmente.

### Modificar el perfil
1. Ingresar con el mismo correo.
2. En **Mi perfil**, tocar **Modificar mi CV**.
3. Cambiar los datos o elegir otro archivo y tocar **Enviar cambios a revisión**.

El perfil se oculta del directorio hasta que se apruebe de nuevo. No se vuelve a pagar.

### Límites por cuenta
- Una solicitud pendiente a la vez al crear perfiles.
- Hasta 3 perfiles en total.
- Hasta 5 archivos de CV guardados.

## Guía para quienes buscan talento

1. Tocar **Ingresar / Crear cuenta** y escribir el correo.
2. Ingresar el PIN recibido.
3. En **Directorio de talento**, filtrar por área o buscar por nombre, puesto, habilidad o ubicación.
4. Usar **WhatsApp** o **Descargar CV**.

## Guía para la administración

Ingresá con tu correo de autor. El botón de arriba pasa a decir **Mi cuenta (autor)** y aparece **Administración**.

### Revisar solicitudes
| Etiqueta | Significado |
|---|---|
| Pendiente de revisión | Solicitud nueva. Verificá datos, CV y pago. |
| Cambios en revisión (ya pagó) | Perfil ya aprobado que su dueño modificó. |

Tocá **Aprobar** solo después de comprobar la información: de eso depende el sello de verificado. Si el perfil cambió mientras lo mirabas, la aprobación se rechaza y hay que revisarlo otra vez.

### Configuración
- **Precio:** USD y ARS. No hay conversión automática, se cargan los dos.
- **Textos:** título, descripción, títulos de sección y mensajes de propina.
- **Mostrar u ocultar:** Cómo funciona, publicación, directorio, pago y propinas.
- **Áreas:** agregar, renombrar u ocultar.

Siempre tocá **Guardar cambios**. Lo que guardes lo ven todos.

### Publicar tu propio CV
El formulario de publicación, con tu cuenta de autor, publica directamente y sin pago.

## Tecnología

| Parte | Herramienta |
|---|---|
| Interfaz | HTML, CSS y JavaScript, sin paso de compilación |
| Hosting | GitHub Pages |
| Cuentas | Supabase Auth (PIN por correo) |
| Datos | Supabase Postgres con Row Level Security |
| Archivos | Supabase Storage (bucket privado `cvs`) |
| Lectura de PDF | pdf.js 3.11.174 |
| Lectura de DOCX | mammoth 1.11.0 |
| Cliente de Supabase | supabase-js 2.119.2 |

## Archivos del proyecto

```
index.html      Estructura de la página y política de seguridad (CSP)
estilos.css     Diseño (paleta azul y violeta, adaptable a celular)
app.js          Lógica: cuentas, análisis, publicación, directorio y panel
seguridad.sql   Tablas, permisos y almacenamiento de Supabase
README.md       Este documento
```

## Instalación

### 1. Proyecto de Supabase
1. Crear un proyecto en https://supabase.com/dashboard (o usar el existente).
2. En **Authentication → Users**, comprobar que tu cuenta de autor exista y esté confirmada. Si no, crearla con **Add user** y confirmación automática.

### 2. Correo para el PIN
El correo incluido en Supabase solo envía a los miembros del equipo, así que hace falta un SMTP propio. Ejemplo con Gmail:

1. Activar la verificación en dos pasos en Google.
2. Crear una contraseña de aplicación en https://myaccount.google.com/apppasswords
3. En **Authentication → Emails → SMTP Settings**:

| Campo | Valor |
|---|---|
| Sender email / Username | tu correo de Gmail |
| Sender name | Matchar ATS |
| Host | `smtp.gmail.com` |
| Port | `465` |
| Password | la contraseña de aplicación |

### 3. Plantillas de correo
En **Authentication → Emails → Templates**, pegar en **Magic Link** y en **Confirm signup**:

```html
<h2>Tu PIN de Matchar ATS</h2>
<p style="font-size:28px"><b>{{ .Token }}</b></p>
```

⚠️ Esto va **solo en Supabase**, nunca en `index.html`.

### 4. Acceso
En **Authentication → Sign In / Providers**, dejar habilitado el registro por correo y activado **Confirm email**.

### 5. Base de datos
En **SQL Editor**, pegar todo `seguridad.sql` y tocar **Run**. Se puede ejecutar más de una vez.

⚠️ Reemplaza las políticas de la tabla `profiles`. El correo del autor está escrito dentro del archivo: cambialo ahí antes de ejecutar si es otro.

### 6. GitHub Pages
1. Subir los archivos a la raíz del repositorio (**Add file → Upload files → Commit changes**).
2. En **Settings → Pages**: **Deploy from a branch**, rama `main`, carpeta `/ (root)`.
3. Esperar unos minutos y recargar con **Ctrl + F5**.

### 7. Lista de prueba
- [ ] Llega el PIN a un correo distinto del tuyo.
- [ ] Con tu correo aparece **Mi cuenta (autor)**.
- [ ] Con otro correo no aparece el panel.
- [ ] Una solicitud nueva queda pendiente.
- [ ] Al aprobarla aparece en el directorio.
- [ ] El CV se descarga.
- [ ] Al modificar un perfil vuelve a revisión.

## Base de datos

### `profiles`
| Columna | Contenido |
|---|---|
| `id` | Identificador |
| `user_id` | Cuenta dueña del perfil |
| `full_name`, `role` | Nombre y puesto |
| `area`, `modality`, `location` | Área, modalidad y ubicación |
| `skills`, `summary` | Habilidades y trayectoria |
| `whatsapp` | Número, solo dígitos |
| `cv_path`, `cv_url` | Archivo subido y enlace opcional |
| `is_approved` | Visible en el directorio |
| `ya_aprobado` | Fue aprobado alguna vez |
| `updated_at` | Último cambio |

### Otras tablas y almacenamiento
- `ajustes`: título, descripción, precios y configuración del panel.
- `app_admins`: cuentas administradoras. No es accesible desde la página.
- Bucket `cvs`: privado, 8 MB, solo PDF, DOC y DOCX.

### Agregar otra persona administradora
Debe tener una cuenta confirmada. En **SQL Editor**:

```sql
insert into public.app_admins
  select id from auth.users where lower(email) = 'correo@ejemplo.com'
  on conflict do nothing;
```

Tendrá **todos** los permisos. Para quitarla:

```sql
delete from public.app_admins
  where user_id in (select id from auth.users where lower(email) = 'correo@ejemplo.com');
```

## Seguridad

### Medidas incluidas
- Permisos aplicados en la base de datos (Row Level Security), no solo en la pantalla.
- Todo cambio de un usuario vuelve a revisión.
- CV en almacenamiento privado, con enlaces de descarga que vencen en 60 segundos.
- El texto de los usuarios se muestra como texto, nunca como código.
- Política de seguridad de contenido (CSP) y verificación de integridad (SRI) en las librerías.
- Validación de tipo y tamaño de archivos.
- Bloqueo de carga dentro de marcos de otros sitios.

### Sobre las claves
La clave `publishable` de `app.js` es **pública por diseño**. En cambio, **nunca** subas al repositorio:
- la clave `secret` o `service_role`;
- la contraseña de aplicación de Gmail;
- la contraseña de la base de datos.

### Recomendaciones
- Verificación en dos pasos en GitHub, Supabase y Gmail.
- Revisar **Advisors → Security** en Supabase.
- Descargar copias de respaldo periódicas.

Ningún sitio es 100 % seguro. Si encontrás una falla, escribí a soporte en lugar de publicarla.

## Privacidad

Los perfiles aprobados (incluidos CV y WhatsApp) son visibles para **cualquier persona registrada**. Se guardan el correo de la cuenta, los datos del formulario y el archivo del CV. Para pedir la eliminación de datos, escribí a soporte.

## Solución de problemas

| Problema | Qué revisar |
|---|---|
| No llega el PIN | Spam, SMTP, plantillas y **Authentication → Rate Limits**. |
| Llega un enlace y no un PIN | Falta `{{ .Token }}` en la plantilla. |
| "PIN incorrecto o vencido" | Pedir uno nuevo y usar el último recibido. |
| "Failed to fetch" o no conecta | Que el proyecto de Supabase no esté pausado; probar otro navegador. |
| No aparece "Administración" | Ingresar con el correo de autor y haber ejecutado `seguridad.sql`. |
| El SQL dice que no existe la cuenta del autor | Crear y confirmar la cuenta, y ejecutar de nuevo. |
| La página muestra solo texto del correo | Se pegó la plantilla en `index.html`: volver a subir el archivo correcto. |
| Los cambios no se ven | Esperar unos minutos y recargar con **Ctrl + F5**. |

## Cómo modificar el proyecto

- **Colores:** variables al principio de `estilos.css`.
- **Textos, precios y áreas:** desde el panel, sin tocar código.
- **Datos de transferencia:** en `index.html` (buscar `abraham.safira`; aparece en el pago y en la propina).
- **Otro proyecto de Supabase:** cambiar `SUPABASE_URL` y `SUPABASE_KEY` en `app.js`, y la dirección en `connect-src` dentro de `index.html`.
- **Actualizar una librería:** cambiar la versión y su código `integrity` en `index.html`; si no coinciden, el navegador la bloquea.

Para probar en tu computadora:

```bash
python -m http.server 8000
```

y abrir http://localhost:8000

## Limitaciones conocidas

- El pago se verifica a mano.
- El análisis no lee archivos `.doc` antiguos.
- No hay CAPTCHA.
- El directorio muestra hasta 500 registros.
- Los perfiles creados sin cuenta solo los puede editar la administración.

## Ideas a futuro

- Enlace y QR de "perfil verificado" para compartir.
- Estadísticas de vistas y contactos para cada candidato.
- Publicación de búsquedas por parte de empresas.
- Vista previa pública sin datos de contacto.
- Perfiles destacados.

## Soporte

📧 soportematch.ar@gmail.com
