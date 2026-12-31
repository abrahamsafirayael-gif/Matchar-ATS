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

## Privacidad

- Los CVs se procesan localmente y **no se envían ni se guardan**.
- Solo el email y el teléfono (si el candidato los completa y acepta) se guardan en una tabla de Supabase, y únicamente si activás esa opción.
- Hay casilla de consentimiento obligatoria antes de analizar.
- Los visitantes pueden insertar contactos pero no leerlos: solo el administrador los ve desde su panel de Supabase.
- Las páginas usan una política de seguridad de contenido (CSP) estricta.

> Si guardás datos personales de candidatos, publicá una política de privacidad en el sitio.

---

## Instalación

Es un sitio estático: no hay build ni servidor propio.

1. Subí los archivos a la raíz de tu repositorio.
2. Activá **GitHub Pages** (Settings → Pages → Deploy from a branch).
3. Abrí `https://<tu-usuario>.github.io/<tu-repo>/`.

### Estructura

```
├── index.html             Inicio y directorio de candidatos
├── app.js                 Directorio y panel de precios y candidatos (#admin)
├── vacantes.html / .js    Postulación con % de compatibilidad + búsqueda para empresas
├── analizador.html / .js  Analizador gratuito de CV
├── consultoras.html / .js Ranking masivo de CVs
├── planes.html / .js      Planes y precios
├── cuenta.html / .js      Cuenta de consultora: registro, ingreso, plan y cupo
├── acceso.js              Verifica sesión y plan, y descuenta CVs del mes
├── admin.html / admin.js  Login, vacantes, postulaciones, planes, consultoras y administradores
├── ats-engine.js          Motor de análisis compartido
├── supabase-setup.sql     Base de datos y permisos (se ejecuta primero)
└── supabase-etapa2.sql    Planes, consultoras y cupo mensual (se ejecuta después)
```

### Base de datos

1. Ejecutá `supabase-setup.sql` completo y después `supabase-etapa2.sql`, cada uno en un snippet nuevo del **SQL Editor** de Supabase. Se pueden volver a correr sin perder datos.
2. La clave `publishable` de los archivos `.js` es pública por diseño. **Nunca** pegues la clave `secret` / `service_role`.

### Administración

- Entrá en `admin.html` con tu correo y contraseña. Solo la dueña y quienes ella habilite pueden entrar.
- Para habilitar a otra persona: creala en Supabase (Authentication → Users → Add user, con *Auto Confirm User*) y agregá su correo en *Administradores*.
- Las postulaciones solo las ve la administración. Los visitantes pueden postularse, no leerlas.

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
