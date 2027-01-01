# Matchar ATS

**Tu CV, leído como lo lee un ATS. Tus candidatos, rankeados en minutos.**

Matchar ATS es una plataforma web en español para dos públicos:

- **Candidatos:** descubren si su CV supera los filtros automáticos de selección antes de postularse.
- **Consultoras de RR.HH.:** cargan una vacante, suben decenas de CVs y reciben un ranking explicado, con opción de anonimizar los perfiles.

Todo el análisis ocurre **en el navegador**. Los CVs no se suben a ningún servidor.

---

## ¿Qué problema resuelve?

Muchas empresas filtran los CVs con un ATS (*Applicant Tracking System*) antes de que una persona los lea. Un diseño en dos columnas, una tabla o un PDF escaneado pueden hacer que un buen candidato sea descartado sin que nadie lo vea.

Del otro lado, las consultoras pasan horas ordenando CVs a mano en planillas.

Matchar ATS ataca las dos puntas del problema.

---

## Para candidatos: el analizador gratuito

📄 `analizador.html`

Subí tu CV (PDF, DOCX o TXT) y obtené:

- **Un puntaje de 0 a 100** con qué está bien, qué mejorar y qué es crítico.
- **Cómo lo leería cada ATS:** Workday, Oracle Taleo, Greenhouse, Lever e iCIMS, cada uno con sus propias señales de riesgo.
- **Avisos de formato:** columnas, tablas, imágenes, PDF escaneados, símbolos que se leen mal.
- **Coincidencia con la oferta:** pegá el aviso y mirá qué requisitos tu CV ya cubre y cuáles faltan.
- **Datos de contacto:** email obligatorio, teléfono opcional.

## Para consultoras: ranking masivo de CVs

🏢 `consultoras.html`

1. **Pegá la vacante.** El sistema detecta los requisitos excluyentes, los deseables, los años de experiencia y la formación mínima. Todo es editable.
2. **Subí hasta 100 CVs** de una sola vez.
3. **Recibí el ranking**, con la explicación de cada puntaje:
   - Qué excluyentes cumple cada candidato y cuáles le faltan.
   - Años de experiencia calculados a partir de las fechas del CV.
   - Cómo lo leería el ATS que elijas.
   - Alertas de formato.
4. **Anonimizá** para presentar perfiles sin nombre, email, teléfono ni nombre de archivo.
5. **Exportá a CSV** o **imprimí a PDF** para compartir con tu cliente.

El puntaje combina: excluyentes (50 %), deseables (15 %), experiencia (15 %), formación (5 %) y legibilidad ATS (15 %).

---

## Cómo funciona

| Etapa | Qué pasa |
|---|---|
| Lectura | Extrae el texto de PDF (pdf.js) y DOCX (mammoth) y detecta columnas, tablas e imágenes. |
| Parseo | Identifica contacto, secciones, períodos laborales, años de experiencia y formación. |
| Matching | Compara contra los requisitos con sinónimos (por ejemplo, "planillas de cálculo" cuenta como Excel). Taleo exige la palabra exacta. |
| Perfiles ATS | Pondera cada factor según la sensibilidad típica de cada sistema. |
| Ranking | Ordena candidatos y explica cada puntaje. |

---

## Lo que tenés que saber

- **Los perfiles ATS son estimaciones.** Se basan en comportamientos generales de cada sistema. No son los algoritmos oficiales ni un puntaje real de esas empresas, y la aplicación lo aclara en pantalla.
- **El puntaje ayuda a priorizar, no a decidir.** La decisión final siempre es de la persona que recluta.
- **PDF escaneados:** si el CV es una imagen, no hay texto que leer. La herramienta lo detecta y lo avisa.
- **Las tablas se detectan solo en DOCX.** En PDF se detectan las columnas.

---

## Privacidad y seguridad

- **Todo requiere cuenta.** Sin sesión solo se ven el login/registro y las páginas legales (`privacidad.html`, `terminos.html`). La protección real está en Supabase (RLS): sin sesión válida la base no entrega datos, aunque alguien edite el HTML.
- Los CVs se procesan en el navegador y **no se envían ni se guardan como archivo**.
- Se guardan, con consentimiento, correo/teléfono y el resultado de compatibilidad.
- Los perfiles ATS (Workday, Taleo, Greenhouse, Lever, iCIMS) son **estimaciones heurísticas**, no algoritmos oficiales.
- Las páginas usan CSP estricta. En el sitio solo van claves públicas (publishable de Supabase y Site key de Turnstile). **Nunca** van `service_role`, `MP_ACCESS_TOKEN` ni contraseñas.
- Límite honesto: como el análisis corre en el navegador, el tope mensual de CVs se controla en la cuenta (base de datos), pero una persona técnica podría usar el motor por fuera. Para blindarlo hace falta análisis en servidor.
- Textos legales: son una base; conviene que los revise un abogado/a antes de cobrar.

---

## Instalación

Es un sitio estático: no hay build ni servidor propio. Todas las rutas son relativas (`./`), así que funciona en `github.io` y en un dominio propio futuro.

1. Subí **todos** los archivos (incluida la carpeta `assets/`) a la raíz del repo, sin duplicados tipo `nombre (1).js`.
2. Activá **GitHub Pages** (Settings → Pages → Deploy from a branch → `main` → `/ (root)`).
3. Abrí `https://<tu-usuario>.github.io/<tu-repo>/`.

### Estructura

```
├── index.html / app.js        Puerta de acceso (login/registro) y directorio
├── gate.js                    Exige sesión válida en las páginas internas
├── tema.css                   Tema oscuro (colores y wordmark)
├── assets/                    logo-matchar.png, logo-matchar-hero.png (reemplazables), .svg
├── analizador.html / .js      Analizador de CV
├── vacantes.html / .js        Postulación con % de compatibilidad + búsqueda para empresas
├── consultoras.html / .js     Ranking masivo de CVs
├── acceso.js                  Plan vigente y descuento de CVs del mes
├── planes.html / .js          Planes + calculadora USD→ARS
├── cuenta.html / .js          Estado del plan y suscripción
├── admin.html / admin.js      Vacantes, postulaciones, planes, consultoras, usuarios, cotización, administradores
├── privacidad.html, terminos.html
├── ats-engine.js              Motor de análisis
├── supabase-setup.sql         1º  Base y permisos
├── supabase-etapa2.sql        2º  Planes, consultoras, cupo
├── supabase-etapa3.sql        3º  Usuarios (suspender/eliminar) y cotización
└── edge/                      Funciones de servidor (se pegan en Supabase, NO se ejecutan en GitHub)
    ├── cotizacion/index.ts
    ├── mp-suscribir/index.ts
    └── mp-webhook/index.ts
```

### Logo
Para cambiarlo, reemplazá `assets/logo-matchar.png` (barra y favicon) y `assets/logo-matchar-hero.png` (portada) conservando el nombre. El contenedor es cuadrado sobre fondo oscuro y no rompe el diseño.

### Base de datos
1. En el **SQL Editor** de Supabase, un snippet por archivo y en este orden: `supabase-setup.sql`, `supabase-etapa2.sql`, `supabase-etapa3.sql`. Se pueden repetir sin perder datos.
2. Authentication → Sign In/Providers → Email: *Confirm email* activado y contraseña mínima 12. URL Configuration: Site URL y Redirect URLs = la URL del sitio.
3. Authentication → Attack Protection → CAPTCHA → Turnstile, con la **Secret key** (solo ahí, nunca en el repo ni en un chat).

### Funciones de servidor (cotización y Mercado Pago)
En Supabase → Edge Functions → *Deploy a new function* → *Via Editor*, una por carpeta de `edge/`, con el nombre exacto:
- `cotizacion` (Verify JWT activado). Toma el dólar de dolarapi.com (tipo configurable) y lo guarda en caché.
- `mp-suscribir` (Verify JWT activado). Calcula en el servidor el monto en pesos y crea la suscripción.
- `mp-webhook` (Verify JWT **desactivado**). Valida la firma de Mercado Pago y activa el plan.

En Edge Functions → Secrets: `MP_ACCESS_TOKEN` y `MP_WEBHOOK_SECRET`. En Mercado Pago → Webhooks, apuntá a `https://<proyecto>.supabase.co/functions/v1/mp-webhook` con el evento de suscripciones. El código de Mercado Pago está escrito según su documentación pero **falta probarlo con tus credenciales de prueba**. Mientras `mp-suscribir` no exista o falle, el botón abre un email (plan B).

### Cotización USD → ARS
Prioridad visible en planes y admin: (1) valor **manual** activo, (2) cotización **automática** vigente (caché según horas de vigencia), (3) **última conocida**, con su fecha y aviso. Si no hay ninguna, no se muestran pesos. Se edita en `admin.html` → Cotización.

### Administración
- Entrá por el login del inicio con tu cuenta; si sos administradora aparece el enlace *Administración* (`admin.html`). Lo decide la base de datos, no el navegador.
- *Usuarios*: lista de cuentas con suspender/restaurar y eliminar.
- Para habilitar a otra administradora: que se registre, y agregá su correo en *Administradores* (solo la dueña).

### Compatibilidad

El porcentaje es el promedio ponderado de excluyentes (50), deseables (15), experiencia (15), formación (5) y legibilidad del CV (15). Se muestra con un decimal y con el detalle de cada componente. Es una estimación para priorizar, no una decisión de contratación.

---

## Estado y hoja de ruta

**Disponible hoy**
- [x] Analizador individual con perfiles por ATS
- [x] Ranking masivo para consultoras
- [x] Anonimización, exportación a CSV e impresión
- [x] Directorio de candidatos con panel de administración (Supabase Auth)

**Próximas etapas**
- [ ] Cuentas para consultoras (login)
- [ ] Tres planes con precios y límites editables desde el panel
- [ ] Suscripción mensual con Mercado Pago y Stripe
- [ ] Marca blanca: logo, colores y dominio propio por consultora
- [ ] Informe en PDF para presentar ternas al cliente
- [ ] Bot de WhatsApp para analizar CVs

---

## Tecnologías

HTML, CSS y JavaScript sin frameworks · [pdf.js](https://mozilla.github.io/pdf.js/) · [mammoth.js](https://github.com/mwilliamson/mammoth.js) · [Supabase](https://supabase.com/) · GitHub Pages

---

## Contacto

¿Sos consultora y querés probarlo con tu equipo? Escribinos a **soportematch.ar@gmail.com**.

---

© 2026 Matchar ATS. Todos los derechos reservados.
