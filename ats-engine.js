/* Motor ATS — Matchar ATS
   Todo corre en el navegador. Requiere pdf.js y mammoth cargados antes (ver analizador.html).

   IMPORTANTE: los "perfiles ATS" (Workday, Taleo, Greenhouse, Lever, iCIMS) son ESTIMACIONES
   basadas en comportamientos generales y documentados de cada sistema (sensibilidad a columnas,
   coincidencia exacta de palabras, necesidad de fechas, etc.). No son los algoritmos oficiales
   ni un puntaje real de esas empresas. */
"use strict";

const ATSEngine = (() => {
  const DISCLAIMER = "Estimación basada en comportamientos generales de cada sistema. No es el puntaje oficial de ninguna empresa.";

  /* ---------- utilidades ---------- */
  const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const reCache = new Map();
  function hasTerm(normText, variant) {
    let re = reCache.get(variant);
    if (!re) { re = new RegExp("(^|[^a-z0-9])" + escRe(variant) + "([^a-z0-9]|$)"); reCache.set(variant, re); }
    return re.test(normText);
  }
  const stem = w => {
    const s = w.replace(/(aciones|acion|amientos|amiento|mente|ando|iendo|ador|adora|ing|ed|es|s|ar|er|ir)$/, "");
    return s.length >= 4 ? s : w;
  };
  const clamp01 = x => Math.max(0, Math.min(1, x));

  const STOP = new Set(("de la el en y a los las del se por con para un una que su al lo como mas o es son sus este esta " +
    "the and of to in for with on at by an as is are be or our we you your will from that this have has").split(" "));
  const JOB_NOISE = new Set(("buscamos busco empresa ofrecemos ofrece incorporamos incorporar importante requisitos requisito requerido requerida " +
    "excluyente deseable valora valorable plus experiencia minima minimo anos ano trabajo puesto posicion perfil persona equipo cargo tareas " +
    "funciones responsabilidades conocimientos conocimiento nivel buen buena manejo capacidad habilidad habilidades jornada completa remoto " +
    "hibrido presencial salario beneficios sumate unite postulate candidato candidata area dentro parte mediante ademas tambien sera seran " +
    "contamos cuenta buscando necesitamos necesario sector cliente clientes importante grupo proyectos proyecto desarrollo gestion " +
    "years year experience looking team role position must nice have").split(" "));

  /* ---------- diccionario de habilidades (cada grupo = sinónimos) ---------- */
  const GROUPS = [
    ["excel", "planillas de calculo", "hojas de calculo", "spreadsheets", "google sheets"],
    ["sql", "mysql", "postgresql", "postgres", "sql server", "t-sql", "oracle db"],
    ["javascript", "js", "ecmascript"], ["typescript"], ["python"], ["java"], ["php"],
    ["react", "reactjs", "react.js"], ["node", "nodejs", "node.js"], ["angular"], ["vue", "vuejs", "vue.js"],
    ["html", "html5"], ["css", "css3"], ["git", "github", "gitlab"], ["docker", "contenedores"],
    ["aws", "amazon web services"], ["azure"], ["gcp", "google cloud"], ["linux"],
    ["c#", "csharp", ".net", "dotnet"], ["api", "apis", "rest", "restful"], ["etl"],
    ["power bi", "powerbi"], ["tableau"], ["analisis de datos", "data analysis", "analytics", "analitica"],
    ["machine learning", "aprendizaje automatico"],
    ["qa", "testing", "testeo", "pruebas de software", "quality assurance", "test funcional", "pruebas funcionales"],
    ["postman"], ["jira"], ["selenium"], ["automatizacion", "automatizacion de pruebas", "test automation"],
    ["scrum", "agile", "agil", "agiles", "metodologias agiles", "kanban"],
    ["ux", "ui", "experiencia de usuario", "diseno ux"], ["figma"],
    ["sap"], ["tango", "tango gestion"], ["afip", "arca"], ["iva", "impuesto al valor agregado"],
    ["ganancias", "impuesto a las ganancias"], ["contabilidad", "contable", "accounting"],
    ["facturacion", "facturacion electronica", "invoicing"],
    ["liquidacion de sueldos", "sueldos y jornales", "payroll", "liquidaciones", "liquidacion de haberes"],
    ["presupuesto", "presupuestos", "budget"], ["auditoria", "audit"], ["tesoreria", "treasury"],
    ["cobranzas", "collections"], ["conciliaciones", "conciliacion bancaria"],
    ["recursos humanos", "rrhh", "human resources"],
    ["reclutamiento", "seleccion de personal", "recruiting", "recruitment", "talent acquisition", "busqueda de personal"],
    ["ventas", "sales", "venta consultiva"], ["comercial"],
    ["atencion al cliente", "servicio al cliente", "customer service", "customer support", "postventa"],
    ["crm", "salesforce", "hubspot", "zoho"], ["negociacion", "negotiation"],
    ["marketing digital", "digital marketing"], ["seo", "sem"], ["redes sociales", "social media"],
    ["logistica", "logistics", "supply chain", "cadena de suministro"],
    ["compras", "purchasing", "procurement", "abastecimiento"],
    ["stock", "inventario", "inventarios", "inventory"], ["deposito", "almacen", "warehouse"],
    ["produccion"], ["mantenimiento"], ["calidad", "iso 9001", "iso9001"], ["seguridad e higiene", "hse", "ehs"],
    ["ingles", "english"], ["portugues", "portuguese"],
    ["liderazgo", "lider", "leadership", "liderar equipos", "liderazgo de equipos"],
    ["gestion de proyectos", "project management", "pmp", "project manager"],
    ["office", "microsoft office", "paquete office", "ms office"], ["word"], ["powerpoint", "power point"]
  ];
  const INDEX = new Map();
  GROUPS.forEach((g, i) => g.forEach(v => { if (!INDEX.has(v)) INDEX.set(v, i); }));

  /* ---------- perfiles de ATS (estimaciones) ---------- */
  const VENDORS = [
    { id: "workday", name: "Workday", mode: "stem", sens: 1.1,
      w: { read: 15, layout: 25, contact: 10, sections: 20, dates: 20, length: 0, metrics: 0, kw: 10 },
      info: "Autocompleta el perfil del candidato desde el CV: depende de títulos de sección estándar y de fechas claras." },
    { id: "taleo", name: "Oracle Taleo", mode: "exact", sens: 1.3,
      w: { read: 15, layout: 25, contact: 5, sections: 10, dates: 10, length: 0, metrics: 0, kw: 35 },
      info: "Sistema clásico: prioriza la coincidencia exacta de palabras y es muy sensible a formatos complejos." },
    { id: "greenhouse", name: "Greenhouse", mode: "stem", sens: 0.6,
      w: { read: 20, layout: 10, contact: 10, sections: 10, dates: 10, length: 5, metrics: 10, kw: 25 },
      info: "El reclutador busca y revisa personas: tolera mejor el formato, pero necesita texto claro y palabras clave visibles." },
    { id: "lever", name: "Lever", mode: "stem", sens: 0.6,
      w: { read: 20, layout: 10, contact: 10, sections: 10, dates: 10, length: 5, metrics: 5, kw: 30 },
      info: "Búsqueda de texto completo sobre los CVs: pesan mucho las palabras clave y que el texto se lea bien." },
    { id: "icims", name: "iCIMS", mode: "stem", sens: 1.0,
      w: { read: 15, layout: 20, contact: 10, sections: 15, dates: 15, length: 0, metrics: 0, kw: 25 },
      info: "Parser tradicional: espera estructura clara, fechas y secciones estándar." }
  ];
  const GENERAL = { id: "general", name: "General", mode: "stem", sens: 1.0,
    w: { read: 15, layout: 15, contact: 10, sections: 15, dates: 10, length: 5, metrics: 10, kw: 20 },
    info: "Criterio balanceado, pensado para cualquier ATS." };
  const vendorById = id => [GENERAL, ...VENDORS].find(v => v.id === id) || GENERAL;

  /* ---------- extracción de texto y formato ---------- */
  function detectColumns(items, W) {
    const rows = new Map();
    items.filter(i => i.s.trim()).forEach(i => {
      const k = Math.round(i.y / 3);
      if (!rows.has(k)) rows.set(k, []);
      rows.get(k).push(i);
    });
    let left = 0, right = 0, both = 0;
    rows.forEach(r => {
      r.sort((a, b) => a.x - b.x);
      const segs = [];
      r.forEach(i => {
        const last = segs[segs.length - 1];
        if (last && i.x - last.end < W * 0.025) { last.end = Math.max(last.end, i.x + i.w); last.chars += i.s.length; }
        else segs.push({ x: i.x, end: i.x + i.w, chars: i.s.length });
      });
      let hasL = false, hasR = false;
      segs.forEach(s => { if (s.x < W * 0.42) { left += s.chars; hasL = true; } else { right += s.chars; hasR = true; } });
      if (hasL && hasR && segs.some(s => s.x >= W * 0.42 && s.chars >= 15)) both++;
    });
    const total = left + right;
    return total > 0 && right / total > 0.22 && left / total > 0.22 && both >= 4;
  }

  async function extract(file) {
    const ext = file.name.split(".").pop().toLowerCase();
    const layout = { columns: false, tables: 0, images: 0 };
    if (ext === "txt") return { text: await file.text(), pages: null, layout, ext };
    const buf = await file.arrayBuffer();
    if (ext === "docx") {
      const raw = await mammoth.extractRawText({ arrayBuffer: buf.slice(0) });
      const html = await mammoth.convertToHtml({ arrayBuffer: buf.slice(0) },
        { convertImage: mammoth.images.imgElement(() => Promise.resolve({ src: "" })) });
      layout.tables = (html.value.match(/<table/g) || []).length;
      layout.images = (html.value.match(/<img/g) || []).length;
      return { text: raw.value, pages: null, layout, ext };
    }
    const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
    const O = pdfjsLib.OPS;
    const imgOps = new Set([O.paintImageXObject, O.paintInlineImageXObject, O.paintJpegXObject, O.paintImageMaskXObject]);
    let text = "", colPages = 0, textPages = 0;
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const W = page.getViewport({ scale: 1 }).width;
      const tc = await page.getTextContent();
      text += tc.items.map(it => it.str + (it.hasEOL ? "\n" : " ")).join("") + "\n";
      const items = tc.items.map(it => ({ s: it.str, x: it.transform[4], y: it.transform[5], w: it.width || 0 }));
      if (items.some(it => it.s.trim())) { textPages++; if (detectColumns(items, W)) colPages++; }
      try {
        const ops = await page.getOperatorList();
        layout.images += ops.fnArray.filter(f => imgOps.has(f)).length;
      } catch (e) { /* sin conteo de imágenes */ }
    }
    layout.columns = textPages > 0 && colPages / textPages >= 0.5;
    return { text, pages: pdf.numPages, layout, ext };
  }

  /* ---------- parseo de CV ---------- */
  const SEC = {
    exp: /^(experiencia( laboral| profesional)?|historial laboral|trayectoria( laboral| profesional)?|antecedentes laborales|work experience|professional experience|experience|employment history)$/,
    edu: /^(educacion|formacion( academica)?|estudios( realizados)?|educacion y formacion|education|academic background|titulos?)$/,
    skills: /^(habilidades|aptitudes|competencias|conocimientos|skills|technical skills|tecnologias|herramientas|habilidades tecnicas|conocimientos informaticos)$/,
    summary: /^(perfil( profesional)?|resumen( profesional)?|sobre mi|summary|profile|objetivo( profesional)?)$/,
    other: /^(cursos|certificaciones|idiomas?|languages|referencias|datos personales|intereses|proyectos|publicaciones|voluntariado|informacion adicional|otros|contacto)$/
  };
  const SEC_LOOSE = {
    exp: /experiencia|experience|historial laboral|trayectoria/,
    edu: /educacion|education|formacion|estudios/,
    skills: /habilidades|skills|competencias|conocimientos|tecnologias/
  };
  const MON = "ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic|jan|apr|aug|dec";
  const RANGE = new RegExp(
    "(?:(?:(" + MON + ")[a-z]*\\.?\\s*(?:de\\s+|del\\s+)?|(\\d{1,2})\\s*[\\/.-]\\s*))?((?:19|20)\\d{2})\\s*(?:-|\u2013|\u2014|a|hasta|to|al)\\s*" +
    "(?:(?:(" + MON + ")[a-z]*\\.?\\s*(?:de\\s+|del\\s+)?|(\\d{1,2})\\s*[\\/.-]\\s*))?((?:19|20)\\d{2}|presente|actualidad|actual|present|current|hoy|fecha)", "g");
  const MIDX = { ene: 0, jan: 0, feb: 1, mar: 2, abr: 3, apr: 3, may: 4, jun: 5, jul: 6, ago: 7, aug: 7, sep: 8, set: 8, oct: 9, nov: 10, dic: 11, dec: 11 };

  function parseRanges(lines) {
    const now = new Date();
    const out = [];
    lines.forEach(line => {
      const n = norm(line);
      RANGE.lastIndex = 0;
      let m;
      while ((m = RANGE.exec(n))) {
        const y1 = +m[3];
        const mo1 = m[1] ? MIDX[m[1]] : (m[2] && +m[2] >= 1 && +m[2] <= 12 ? +m[2] - 1 : 5);
        let y2, mo2;
        if (/^\d{4}$/.test(m[6])) {
          y2 = +m[6];
          mo2 = m[4] ? MIDX[m[4]] : (m[5] && +m[5] >= 1 && +m[5] <= 12 ? +m[5] - 1 : 5);
        } else { y2 = now.getFullYear(); mo2 = now.getMonth(); }
        const a = y1 * 12 + mo1, b = y2 * 12 + mo2;
        if (b >= a && y1 >= 1970 && b - a <= 12 * 50) out.push([a, b]);
      }
    });
    return out;
  }
  function yearsFromRanges(ranges) {
    if (!ranges.length) return 0;
    const s = ranges.slice().sort((x, y) => x[0] - y[0]);
    let total = 0, [cs, ce] = s[0];
    for (let i = 1; i < s.length; i++) {
      if (s[i][0] <= ce) ce = Math.max(ce, s[i][1]);
      else { total += ce - cs; [cs, ce] = s[i]; }
    }
    total += ce - cs;
    return Math.round(total / 12 * 10) / 10;
  }

  function levelOf(n) {
    if (/doctorad|phd/.test(n)) return 5;
    if (/maestria|master|mba|posgrado/.test(n)) return 4;
    if (/licenciatur|ingenier|contador|abogad|bachelor|universitari|grado|profesorado|arquitect|medic/.test(n)) return 3;
    if (/tecnicatur|terciari|tecnico/.test(n)) return 2;
    if (/secundari|bachiller|polimodal/.test(n)) return 1;
    return 0;
  }

  function guessName(lines) {
    for (const l of lines.slice(0, 8)) {
      const t = l.trim();
      if (t.length < 5 || t.length > 45 || /[@\d]/.test(t)) continue;
      if (/curriculum|vitae|resume|perfil|contacto|experiencia|educacion/i.test(norm(t))) continue;
      if (/^[A-Za-z\u00C0-\u00FF'.\u2019-]+(?:\s+[A-Za-z\u00C0-\u00FF'.\u2019-]+){1,3}$/.test(t)) return t;
    }
    return "";
  }

  function findPhone(text) {
    const cands = text.match(/\+?\d[\d\s().-]{7,}\d/g) || [];
    for (const c of cands) {
      const digits = c.replace(/\D/g, "");
      if (digits.length < 8 || digits.length > 15) continue;
      if (/(19|20)\d{2}\s*[-\u2013\u2014/]\s*(\d{1,2}[/.-])?(19|20)\d{2}/.test(c)) continue;
      if (/\d{1,2}\s*[/.-]\s*(19|20)\d{2}/.test(c)) continue;
      return c.trim();
    }
    return "";
  }

  function parseCV(ex) {
    const text = ex.text || "";
    const n = norm(text);
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const words = (text.match(/\S+/g) || []).length;

    const sec = { exp: [], edu: [], skills: [], summary: [] };
    const headerSeen = { exp: false, edu: false, skills: false };
    let cur = null;
    lines.forEach(l => {
      const t = norm(l).replace(/[:\u2022\-\u2013|]+$/g, "").trim();
      let hit = null;
      if (t.length <= 45) for (const k of Object.keys(SEC)) if (SEC[k].test(t)) { hit = k; break; }
      if (hit) { cur = hit === "other" ? null : hit; if (cur && headerSeen[cur] !== undefined) headerSeen[cur] = true; return; }
      if (cur) sec[cur].push(l);
    });
    const sections = {
      exp: headerSeen.exp || SEC_LOOSE.exp.test(n),
      edu: headerSeen.edu || SEC_LOOSE.edu.test(n),
      skills: headerSeen.skills || SEC_LOOSE.skills.test(n)
    };

    let ranges = parseRanges(sec.exp);
    if (!ranges.length) {
      const eduSet = new Set(sec.edu);
      ranges = parseRanges(lines.filter(l => !eduSet.has(l)));
    }
    const years = yearsFromRanges(ranges);

    const email = (text.match(/[\w.+-]+@[\w-]+\.[\w.-]+/) || [""])[0];
    const phone = findPhone(text);
    const metrics = (n.match(/\d+(?:[.,]\d+)?\s?(?:%|k\b|usd|clientes|usuarios|ventas|proyectos|personas|equipos|millones|mil\b)|\$\s?\d/g) || []).length;
    const weird = (text.match(/[\u25A0\u25A1\u25CF\u25C6\u25BA\u2605\u260E\u2709\u2756]/g) || []).length;
    const yearMentions = (n.match(/\b(19|20)\d{2}\b/g) || []).length;

    const tokens = (n.match(/[a-z0-9+#.]{3,}/g) || []).map(w => w.replace(/^\.+|\.+$/g, "")).filter(Boolean);
    const stems = new Set(tokens.map(stem));
    const skills = [];
    GROUPS.forEach(g => { if (g.some(v => hasTerm(n, v))) skills.push(g[0]); });

    return {
      text, norm: n, words, pages: ex.pages, layout: ex.layout, ext: ex.ext,
      name: guessName(lines), email, phone,
      hasEmail: !!email, hasPhone: !!phone,
      sections, ranges, years, yearMentions, metrics, weird,
      eduLevel: levelOf(norm(sec.edu.join(" ")) || n), skills, stems
    };
  }

  /* ---------- vacante ---------- */
  function parseJob(jobText) {
    const lines = String(jobText || "").split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const MUST_H = /(requisitos|requerimientos|excluyente|imprescindible|indispensable|requirements|must have|se requiere|necesario|perfil buscado)/;
    const NICE_H = /(deseable|se valora|valorable|nice to have|preferred|diferencial|plus)/;
    const SKIP_H = /(ofrecemos|beneficios|we offer|sobre nosotros|acerca de|about us|quienes somos|como postularte|como aplicar)/;
    const NICE_I = /(deseable|se valora|valorable|nice to have|preferentemente|plus)/;
    const MUST_I = /(excluyente|imprescindible|indispensable|obligatorio|se requiere|requerido|requerida|must)/;

    let mode = "base";
    const labeled = [];
    const ANY_H = n => SKIP_H.test(n) || NICE_H.test(n) || MUST_H.test(n);
    const setMode = n => { mode = SKIP_H.test(n) ? "skip" : NICE_H.test(n) ? "nice" : "must"; };
    lines.forEach(l => {
      const bullet = /^[-*\u2022\u25CF\u25AA>\d.)\s]{1,4}(?=\S)/.test(l) && /^[-*\u2022\u25CF\u25AA>]|^\d+[.)]/.test(l);
      let n = norm(l.replace(/^[-*\u2022\u25CF\u25AA>\s]+/, ""));
      const pre = n.match(/^([^:]{2,40}):\s*(.*)$/);
      if (pre && ANY_H(pre[1])) { setMode(pre[1]); n = pre[2]; if (!n) return; }
      else if (!bullet && n.length <= 60 && (n.endsWith(":") || n.split(/\s+/).length <= 3) && ANY_H(n)) { setMode(n); return; }
      let m = mode;
      if (NICE_I.test(n)) m = "nice"; else if (MUST_I.test(n)) m = "must";
      if (m !== "skip") labeled.push({ n, m });
    });

    const must = new Map(), nice = new Map();
    const fullText = labeled.map(x => x.n).join("\n");

    GROUPS.forEach(g => {
      let lit = null, lineMode = null;
      for (const x of labeled) {
        const v = g.find(vv => hasTerm(x.n, vv));
        if (v) { if (!lineMode || x.m === "must") { lineMode = x.m; lit = v; } if (x.m === "must") break; }
      }
      if (lit) { if (lineMode === "nice") nice.set(lit, 1); else must.set(lit, 1); }
    });

    const freq = {}, inMust = {};
    labeled.forEach(x => (x.n.match(/[a-z0-9+#.]{4,}/g) || []).forEach(w => {
      w = w.replace(/^\.+|\.+$/g, "");
      if (w.length < 4 || STOP.has(w) || JOB_NOISE.has(w) || INDEX.has(w)) return;
      freq[w] = (freq[w] || 0) + 1; if (x.m === "must") inMust[w] = true;
    }));
    Object.entries(freq).filter(e => e[1] >= 2).sort((a, b) => b[1] - a[1]).slice(0, 8)
      .forEach(([w]) => { if (!must.has(w) && !nice.has(w)) (inMust[w] ? must : nice).set(w, 1); });

    const yearsM = fullText.match(/(\d{1,2})\s*\+?\s*(?:anos|ano|years|year|yrs)/);
    const reqText = labeled.filter(x => x.m !== "nice").map(x => x.n).join(" ");
    return {
      must: [...must.keys()], nice: [...nice.keys()],
      yearsReq: yearsM ? Math.min(20, +yearsM[1]) : 0,
      eduReq: levelOf(reqText)
    };
  }

  function compileJob(cfg) {
    const mk = (label, kind) => {
      const n = norm(label).trim();
      const gi = INDEX.get(n);
      return { label: label.trim(), kind, literals: [n], variants: gi !== undefined ? GROUPS[gi] : [n] };
    };
    const clean = arr => (arr || []).map(s => s.trim()).filter(s => s.length >= 2);
    const must = clean(cfg.must).map(l => mk(l, "must"));
    const seen = new Set(must.map(t => norm(t.label)));
    const nice = clean(cfg.nice).filter(l => !seen.has(norm(l))).map(l => mk(l, "nice"));
    return { must, nice, yearsReq: +cfg.yearsReq || 0, eduReq: +cfg.eduReq || 0 };
  }

  function termMatches(cv, t, mode) {
    if (mode === "exact") return t.literals.some(v => hasTerm(cv.norm, v));
    if (t.variants.some(v => hasTerm(cv.norm, v))) return true;
    return t.variants.some(v => !/\s/.test(v) && v.length >= 5 && cv.stems.has(stem(v)));
  }

  function coverage(cv, job, mode) {
    if (!job || (!job.must.length && !job.nice.length)) return null;
    const run = arr => {
      const found = [], miss = [];
      arr.forEach(t => (termMatches(cv, t, mode) ? found : miss).push(t.label));
      return { found, miss, ratio: arr.length ? found.length / arr.length : null };
    };
    const m = run(job.must), n = run(job.nice);
    let ratio;
    if (m.ratio !== null && n.ratio !== null) ratio = m.ratio * 0.8 + n.ratio * 0.2;
    else ratio = m.ratio !== null ? m.ratio : n.ratio;
    return { must: m, nice: n, ratio };
  }

  /* ---------- puntajes por perfil ---------- */
  function components(cv) {
    const w = cv.words;
    const read = w < 60 ? 0 : w >= 150 ? 1 : 0.2 + 0.8 * (w - 60) / 90;
    let pen = 0;
    if (cv.layout.columns) pen += 0.45;
    pen += Math.min(0.4, cv.layout.tables * 0.2);
    if (cv.layout.images > 0) pen += 0.15;
    if (cv.weird > 5) pen += 0.15;
    const contact = (cv.hasEmail ? 0.5 : 0) + (cv.hasPhone ? 0.4 : 0) + (cv.name ? 0.1 : 0);
    const secCount = (cv.sections.exp ? 1 : 0) + (cv.sections.edu ? 1 : 0) + (cv.sections.skills ? 1 : 0);
    const dates = (cv.ranges.length >= 2 ? 1 : cv.ranges.length === 1 ? 0.8 : 0) * 0.6 + Math.min(1, cv.yearMentions / 3) * 0.4;
    const length = (cv.pages && cv.pages > 3) ? 0.2 : ((cv.pages && cv.pages > 2) || w > 1100) ? 0.5 : 1;
    return { read, pen, contact, sections: secCount / 3, secCount, dates, length, metrics: Math.min(1, cv.metrics / 3) };
  }

  function vendorReport(cv, job, v, comps) {
    const c = comps || components(cv);
    const cov = coverage(cv, job, v.mode);
    const vals = {
      read: c.read, layout: clamp01(1 - c.pen * v.sens), contact: c.contact,
      sections: c.sections, dates: c.dates, length: c.length, metrics: c.metrics
    };
    const calc = withKw => {
      let num = 0, den = 0;
      Object.keys(v.w).forEach(k => {
        if (!v.w[k]) return;
        if (k === "kw") { if (!withKw || !cov) return; num += v.w.kw * cov.ratio; den += v.w.kw; return; }
        num += v.w[k] * vals[k]; den += v.w[k];
      });
      return den ? Math.round(num / den * 100) : 0;
    };
    const notes = [];
    const strict = v.sens >= 1;
    if (cv.layout.columns) notes.push({ lvl: strict ? "bad" : "warn", t: strict
      ? "Detecté varias columnas: este sistema suele mezclar el orden del texto. Pasá a una sola columna."
      : "Detecté varias columnas: puede alterar el orden de lectura. Lo ideal es una sola columna." });
    if (cv.layout.tables > 0) notes.push({ lvl: strict ? "bad" : "warn", t: `El CV usa ${cv.layout.tables} tabla(s): muchos parsers leen mal el contenido de tablas.` });
    if (cv.layout.images > 0) notes.push({ lvl: cv.words < 60 ? "bad" : "warn", t: cv.words < 60
      ? "El CV parece ser una imagen o un escaneo: no tiene texto que un ATS pueda leer."
      : "Hay imágenes en el CV: el texto dentro de imágenes (logos, íconos, gráficos) no se lee." });
    if (cv.weird > 5) notes.push({ lvl: "warn", t: "Hay símbolos poco comunes que algunos ATS leen mal. Usá viñetas simples." });
    if (c.secCount < 3) notes.push({ lvl: "warn", t: "Usá títulos de sección estándar: Experiencia, Educación y Habilidades." });
    if (v.w.dates >= 15 && cv.ranges.length < 1) notes.push({ lvl: "warn", t: "Indicá mes y año de inicio y fin en cada puesto: este sistema las usa para armar tu perfil." });
    if (!cv.hasEmail || !cv.hasPhone) notes.push({ lvl: "warn", t: `Falta ${!cv.hasEmail && !cv.hasPhone ? "email y teléfono" : !cv.hasEmail ? "el email" : "el teléfono"} como texto legible.` });
    if (v.mode === "exact" && cov && cov.must.miss.length) notes.push({ lvl: "warn",
      t: "Este sistema prioriza coincidencia exacta de palabras. Faltan tal cual: " + cov.must.miss.slice(0, 6).join(", ") + "." });
    if (!notes.length) notes.push({ lvl: "ok", t: "No detecté problemas de lectura para este sistema." });
    return { id: v.id, name: v.name, info: v.info, mode: v.mode, score: calc(true), readScore: calc(false), cov, notes };
  }

  function vendorReports(cv, job) {
    const c = components(cv);
    return VENDORS.map(v => vendorReport(cv, job, v, c));
  }

  /* ---------- análisis individual ---------- */
  function analyze(cv, jobText) {
    const cfg = jobText && jobText.trim().length > 40 ? parseJob(jobText) : null;
    const job = cfg ? compileJob(cfg) : null;
    const c = components(cv);
    const rep = vendorReport(cv, job, GENERAL, c);
    const checks = [];
    const add = (status, title, detail) => checks.push({ status, title, detail });

    if (cv.words < 60) add("bad", "No se pudo leer texto suficiente", "Parece un PDF escaneado o hecho con imágenes: un ATS no lo leería. Exportalo desde Word o Google Docs como PDF con texto seleccionable.");
    else add("ok", "El texto se puede leer", `Se detectaron ${cv.words} palabras.`);

    if (cv.layout.columns) add("warn", "Varias columnas", "El diseño en columnas puede desordenar la lectura en varios ATS. Una sola columna es más segura.");
    else if (cv.layout.tables > 0) add("warn", "Contiene tablas", "Muchos ATS leen mal el contenido de las tablas. Pasalo a texto simple.");
    else if (cv.layout.images > 0 && cv.words >= 60) add("warn", "Contiene imágenes", "El texto dentro de imágenes no se lee. Dejá la información importante como texto.");
    else add("ok", "Formato simple", "No detecté columnas, tablas ni imágenes que compliquen la lectura.");

    if (cv.hasEmail && cv.hasPhone) add("ok", "Datos de contacto", "Email y teléfono presentes en el CV.");
    else if (cv.hasEmail || cv.hasPhone) add("warn", "Datos de contacto incompletos", `Falta ${cv.hasEmail ? "el teléfono" : "el email"} en el CV.`);
    else add("bad", "Sin datos de contacto legibles", "Incluí email y teléfono como texto, no dentro de imágenes ni de encabezados.");

    const missing = [["Experiencia", cv.sections.exp], ["Educación", cv.sections.edu], ["Habilidades", cv.sections.skills]].filter(x => !x[1]).map(x => x[0]);
    if (!missing.length) add("ok", "Secciones estándar", "Se encontraron Experiencia, Educación y Habilidades.");
    else add(missing.length === 3 ? "bad" : "warn", "Faltan secciones clave", `No se detectó: ${missing.join(", ")}. Usá títulos estándar.`);

    if (cv.ranges.length >= 1) add("ok", "Fechas en la experiencia", `Se detectaron ${cv.ranges.length} período(s) (≈ ${cv.years} años de experiencia).`);
    else add("warn", "Fechas poco claras", "Indicá mes y año de inicio y fin en cada puesto (ej: 03/2019 – 06/2022).");

    if (c.length < 1) add("warn", "CV extenso", cv.pages ? `Tiene ${cv.pages} páginas. Lo ideal son 1 o 2.` : "Más de 1100 palabras. Condensalo a lo más relevante.");
    else add("ok", "Longitud adecuada", "Extensión razonable para un ATS y para un reclutador.");

    if (cv.metrics >= 3) add("ok", "Logros medibles", `Se encontraron ${cv.metrics} métricas.`);
    else add("warn", "Pocos logros medibles", "Sumá números: porcentajes, montos, tamaño de equipos, resultados.");

    if (rep.cov) {
      const pct = Math.round(rep.cov.ratio * 100);
      add(pct >= 60 ? "ok" : pct >= 35 ? "warn" : "bad", "Coincidencia con la oferta",
        `Tu CV cubre ${rep.cov.must.found.length + rep.cov.nice.found.length} de ${job.must.length + job.nice.length} requisitos detectados en la oferta (${pct}% ponderado).`);
    } else add("warn", "Sin oferta para comparar", "Pegá la descripción del puesto para medir la coincidencia de palabras clave.");

    return { score: rep.score, checks, cov: rep.cov, job, jobCfg: cfg, vendors: vendorReports(cv, job), cv };
  }

  /* ---------- ranking de candidatos ---------- */
  function scoreCandidate(cv, job, vendorId) {
    const v = vendorById(vendorId);
    const rep = vendorReport(cv, job, v);
    const cov = rep.cov;
    const parts = [];
    if (job.must.length) parts.push({ k: "Excluyentes", w: 50, v: cov.must.ratio });
    if (job.nice.length) parts.push({ k: "Deseables", w: 15, v: cov.nice.ratio });
    if (job.yearsReq) parts.push({ k: "Experiencia", w: 15, v: clamp01(cv.years / job.yearsReq) });
    if (job.eduReq) parts.push({ k: "Formación", w: 5, v: cv.eduLevel >= job.eduReq ? 1 : clamp01(cv.eduLevel / job.eduReq) * 0.6 });
    parts.push({ k: "Legibilidad ATS", w: 15, v: rep.readScore / 100 });
    const den = parts.reduce((s, p) => s + p.w, 0);
    const score = Math.round(parts.reduce((s, p) => s + p.w * p.v, 0) / den * 100);
    const meetsMust = !job.must.length || cov.must.miss.length === 0;
    return { score, parts, cov, rep, meetsMust, years: cv.years };
  }

  return { norm, extract, parseCV, parseJob, compileJob, analyze, scoreCandidate, vendorReports,
    VENDORS, GENERAL, vendorById, DISCLAIMER, GROUPS };
})();
