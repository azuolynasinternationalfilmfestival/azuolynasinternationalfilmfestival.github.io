/**
 * AISFF Shared Broadcast Template Engine (Part 1, Part 2 & Part 3)
 * Single source of truth for:
 *  - 1920x1080 fixed #stage transform scaling & EBU R95 safe-area guides ("G" key)
 *  - 12-column grid (140px side margin, 8px baseline), >=32px broadcast type scale
 *  - Shared design tokens (#09140E, #102218, #234632, #7FA67E, #C2AA7E, #8C6E49, #DDE3D0, #9FB09D)
 *  - Self-hosted Bricolage Grotesque Bold & Schibsted Grotesk fonts
 *  - Deterministic scene templates (intro, category, nominee, winner, jury, outro, lowerThird)
 *  - Strict schema validation, case-insensitive Firestore fact-checking, textContent-only DOM binding
 *  - Single self-contained HTML generator for OBS / CasparCG / playout
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.AISFFBroadcastTemplates = api;
  }
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  const TOKENS = Object.freeze({
    bg: "#09140E",
    bgDeep: "#060D09",
    surface: "#102218",
    line: "#234632",
    moss: "#234632",
    leaf: "#7FA67E",
    oak: "#C2AA7E",
    bark: "#8C6E49",
    text: "#DDE3D0",
    muted: "#9FB09D",
    gradientStage: "linear-gradient(165deg, #09140E 0%, #0E1F16 55%, #1B3A29 100%)",
    easeOut: "cubic-bezier(.2,.8,.2,1)",
    enterDuration: "0.6s",
    exitDuration: "0.4s",
    fontHeading: "'Bricolage Grotesque Bold', 'Bricolage Grotesque', sans-serif",
    fontBody: "'Schibsted Grotesk', sans-serif"
  });

  const FALLBACK_OAK_CREST_SVG = [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 740 740" aria-hidden="true">',
    '  <title>Azuolynas</title>',
    '  <g fill="none" stroke-linecap="round" stroke-linejoin="round">',
    '    <g class="kamienas">',
    '      <path d="M370 590 C370 490 370 390 370 295" stroke="#C2AA7E" stroke-width="14"/>',
    '    </g>',
    '    <g class="laja">',
    '      <path d="M370 430 C300 400 250 340 245 265 C305 265 350 310 370 370" stroke="#DDE3D0" stroke-width="10" fill="rgba(221,227,208,0.12)"/>',
    '      <path d="M370 395 C440 365 490 305 495 230 C435 230 390 275 370 335" stroke="#C2AA7E" stroke-width="10" fill="rgba(194,170,126,0.14)"/>',
    '      <path d="M370 295 C330 230 340 170 370 145 C400 170 410 230 370 295 Z" stroke="#DDE3D0" stroke-width="10" fill="rgba(194,170,126,0.22)"/>',
    '    </g>',
    '    <g class="juosta-gale">',
    '      <line x1="210" y1="620" x2="530" y2="620" stroke="#8C6E49" stroke-width="6"/>',
    '    </g>',
    '    <g class="juosta-priekyje">',
    '      <line x1="250" y1="646" x2="490" y2="646" stroke="#C2AA7E" stroke-width="4"/>',
    '    </g>',
    '  </g>',
    '</svg>'
  ].join("\n");

  const TEMPLATE_SCHEMAS = Object.freeze({
    intro: {
      id: "intro",
      labelLt: "Įžanga (Festival Intro)",
      labelEn: "Intro",
      dataKey: "intro",
      fields: {
        festival: { type: "string", required: true, maxLen: 80, labelLt: "Festivalio pavadinimas", factKeys: ["festival", "festivalName"], lockToFact: true },
        edition: { type: "string", required: true, maxLen: 32, labelLt: "Laidos antraštė (Display)", factKeys: ["edition", "editionYear"], lockToFact: true },
        theme: { type: "string", required: true, maxLen: 60, labelLt: "Festivalio tema", factKeys: ["theme"], lockToFact: true }
      }
    },
    category: {
      id: "category",
      labelLt: "Kategorijos pristatymas (Category Title)",
      labelEn: "Category",
      dataKey: "category",
      fields: {
        nominationsLabel: { type: "string", required: true, maxLen: 60, labelLt: "Etiketė virš antraštės", factKeys: ["edition", "editionYear", "category", "nominationsLabel"] },
        line1: { type: "string", required: true, maxLen: 40, labelLt: "Kategorijos 1 eilutė", factKeys: ["category", "ageGroup", "line1"], lockToFact: true },
        line2: { type: "string", required: true, maxLen: 40, labelLt: "Kategorijos 2 eilutė (akcentas)", factKeys: ["category", "line2"] },
        note: { type: "string", required: false, maxLen: 80, labelLt: "Aprašomoji eilutė", factKeys: ["theme", "category", "note"] },
        photoUrl: { type: "url", required: false, maxLen: 2000, isPhoto: true, labelLt: "Fono nuotrauka (HTTPS / data URI)", factKeys: ["photoUrl"] }
      }
    },
    nominee: {
      id: "nominee",
      labelLt: "Nominantas (Nominee)",
      labelEn: "Nominee",
      dataKey: "nominee",
      fields: {
        label: { type: "string", required: true, maxLen: 32, labelLt: "Etiketė", factKeys: ["label", "category"] },
        title: { type: "string", required: true, maxLen: 72, labelLt: "Filmo pavadinimas (iki 2 eil.)", factKeys: ["filmTitle"], lockToFact: true },
        author: { type: "string", required: true, maxLen: 40, maxLineLen: 40, labelLt: "Autorius (iki 40 simb.)", factKeys: ["author"], lockToFact: true },
        school: { type: "string", required: false, maxLen: 80, labelLt: "Mokykla · Šalis", factKeys: ["school", "country"], lockToFact: true },
        runtime: { type: "string", required: false, maxLen: 40, labelLt: "Trukmė", factKeys: ["runtime"] },
        photoUrl: { type: "url", required: false, maxLen: 2000, isPhoto: true, labelLt: "Kadro / filmo nuotrauka", factKeys: ["photoUrl"] }
      }
    },
    winner: {
      id: "winner",
      labelLt: "Laureatas (Winner)",
      labelEn: "Winner",
      dataKey: "winner",
      requiresPublishedResults: true,
      fields: {
        category: { type: "string", required: true, maxLen: 60, labelLt: "Kategorija / Amžiaus grupė", factKeys: ["category", "ageGroup"], lockToFact: true },
        place: { type: "string", required: true, maxLen: 32, labelLt: "Vieta (1st / 2nd / 3rd Place)", factKeys: ["place"], lockToFact: true },
        title: { type: "string", required: true, maxLen: 72, labelLt: "Filmo pavadinimas", factKeys: ["filmTitle"], lockToFact: true },
        credit: { type: "string", required: false, maxLen: 80, labelLt: "Autorius · Mokykla, Šalis", factKeys: ["author", "school", "country"], lockToFact: true },
        photoUrl: { type: "url", required: false, maxLen: 2000, isPhoto: true, labelLt: "Laureato / kadro nuotrauka", factKeys: ["photoUrl"] }
      }
    },
    jury: {
      id: "jury",
      labelLt: "Komisijos narys (Jury Lower Third)",
      labelEn: "Jury",
      dataKey: "jury",
      fields: {
        label: { type: "string", required: true, maxLen: 32, labelLt: "Etiketė", factKeys: ["label"] },
        name: { type: "string", required: true, maxLen: 40, maxLineLen: 40, labelLt: "Vardas Pavardė (iki 40 simb.)", factKeys: ["juryName"], lockToFact: true },
        role: { type: "string", required: false, maxLen: 80, labelLt: "Pareigos · Šalis / Institucija", factKeys: ["juryRole", "country"], lockToFact: true },
        photoUrl: { type: "url", required: false, maxLen: 2000, isPhoto: true, labelLt: "Portreto nuotrauka", factKeys: ["photoUrl"] }
      }
    },
    outro: {
      id: "outro",
      labelLt: "Pabaiga (Outro)",
      labelEn: "Outro",
      dataKey: "outro",
      fields: {
        title: { type: "string", required: true, maxLen: 40, labelLt: "Pagrindinė antraštė", factKeys: ["outroTitle", "festivalName"] },
        line: { type: "string", required: true, maxLen: 80, labelLt: "Laidos ir temos eilutė", factKeys: ["edition", "theme", "date"] },
        contact1: { type: "string", required: false, maxLen: 80, labelLt: "Kontaktas 1", factKeys: ["contact1", "website"] },
        contact2: { type: "string", required: false, maxLen: 80, labelLt: "Kontaktas 2", factKeys: ["contact2", "email"] }
      }
    },
    lowerThird: {
      id: "lowerThird",
      labelLt: "Transliacijos titras (OBS Lower Third)",
      labelEn: "Lower Third",
      dataKey: "lowerThird",
      transparent: true,
      fields: {
        label: { type: "string", required: true, maxLen: 40, labelLt: "Etiketė (pvz., NOW PLAYING)", factKeys: ["label", "category"] },
        title: { type: "string", required: true, maxLen: 72, labelLt: "Filmo pavadinimas / Vardas", factKeys: ["filmTitle", "juryName"], lockToFact: true },
        detail: { type: "string", required: false, maxLen: 80, labelLt: "Autorius · Šalis · Kategorija", factKeys: ["author", "school", "country", "juryRole"], lockToFact: true }
      }
    }
  });

  function isSafeMediaUrl(raw) {
    if (typeof raw !== "string") return false;
    const t = raw.trim();
    if (!t) return false;
    return (
      /^https:\/\//i.test(t) ||
      /^\/?(?:assets|public)\/[A-Za-z0-9_./-]+$/i.test(t) ||
      /^data:image\/(?:png|jpeg|jpg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/i.test(t)
    );
  }

  function sanitizeSingleLineText(value, maxLen) {
    if (value === undefined || value === null) return "";
    let clean = String(value)
      .replace(/[\u0000-\u001F\u007F]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (typeof maxLen === "number" && maxLen > 0 && clean.length > maxLen) {
      clean = clean.slice(0, maxLen).trim();
    }
    return clean;
  }

  function sanitizeUrlField(value, maxLen) {
    if (typeof value !== "string") return "";
    const trimmed = value.trim();
    if (!trimmed || (maxLen && trimmed.length > maxLen)) return "";
    return isSafeMediaUrl(trimmed) ? trimmed : "";
  }

  function validateTemplateData(templateKey, rawInput) {
    const schema = TEMPLATE_SCHEMAS[templateKey];
    if (!schema) {
      throw new Error(`Unknown graphic template: ${String(templateKey)}`);
    }
    const source = rawInput && typeof rawInput === "object" && !Array.isArray(rawInput) ? rawInput : {};
    const unknownKeys = Object.keys(source).filter((k) => !(k in schema.fields));
    if (unknownKeys.length > 0) {
      throw new Error(`Unknown template fields: ${unknownKeys.join(", ")}`);
    }

    const validated = {};
    for (const [fieldKey, spec] of Object.entries(schema.fields)) {
      const val = source[fieldKey];
      if (spec.type === "url") {
        validated[fieldKey] = sanitizeUrlField(val, spec.maxLen);
      } else {
        const cap = Math.min(spec.maxLen || 80, spec.maxLineLen || 120);
        validated[fieldKey] = sanitizeSingleLineText(val, cap);
      }
    }
    return validated;
  }

  function buildExpectedDefaultsFromFacts(templateKey, facts = {}) {
    const f = facts && typeof facts === "object" ? facts : {};
    const edition = sanitizeSingleLineText(f.edition || (f.editionYear ? `FEST ${f.editionYear}` : "FEST 2027"), 32);
    const theme = sanitizeSingleLineText(f.theme || "", 60);
    const festival = sanitizeSingleLineText(f.festival || f.festivalName || "Azuolynas International Students Film Festival", 80);

    if (templateKey === "intro") {
      return validateTemplateData("intro", {
        festival,
        edition,
        theme
      });
    }
    if (templateKey === "category") {
      const rawCat = sanitizeSingleLineText(f.category || f.ageGroup || "", 60);
      return validateTemplateData("category", {
        nominationsLabel: sanitizeSingleLineText(f.nominationsLabel || `${edition} · Nominations`, 60),
        line1: sanitizeSingleLineText(f.line1 || rawCat || f.ageGroup || "", 40),
        line2: sanitizeSingleLineText(f.line2 || "Category", 40),
        note: sanitizeSingleLineText(f.note || (theme ? `Official Selection · ${theme}` : "Official Selection"), 80),
        photoUrl: sanitizeUrlField(f.photoUrl || "", 2000)
      });
    }
    if (templateKey === "nominee") {
      const schoolParts = [f.school, f.country].filter(Boolean).join(" · ");
      return validateTemplateData("nominee", {
        label: sanitizeSingleLineText(f.label || "Nominee", 32),
        title: sanitizeSingleLineText(f.filmTitle || "", 72),
        author: sanitizeSingleLineText(f.author || "", 40),
        school: sanitizeSingleLineText(schoolParts, 80),
        runtime: sanitizeSingleLineText(f.runtime || "", 40),
        photoUrl: sanitizeUrlField(f.photoUrl || "", 2000)
      });
    }
    if (templateKey === "winner") {
      const creditParts = [];
      if (f.author) creditParts.push(f.author);
      const locParts = [f.school, f.country].filter(Boolean).join(", ");
      if (locParts) creditParts.push(locParts);
      return validateTemplateData("winner", {
        category: sanitizeSingleLineText(f.category || f.ageGroup || "", 60),
        place: sanitizeSingleLineText(f.place || "", 32),
        title: sanitizeSingleLineText(f.filmTitle || "", 72),
        credit: sanitizeSingleLineText(creditParts.join(" · "), 80),
        photoUrl: sanitizeUrlField(f.photoUrl || "", 2000)
      });
    }
    if (templateKey === "jury") {
      const roleParts = [f.juryRole, f.country].filter(Boolean).join(" · ");
      return validateTemplateData("jury", {
        label: sanitizeSingleLineText(f.label || "Jury Member", 32),
        name: sanitizeSingleLineText(f.juryName || "", 40),
        role: sanitizeSingleLineText(roleParts, 80),
        photoUrl: sanitizeUrlField(f.photoUrl || "", 2000)
      });
    }
    if (templateKey === "outro") {
      const lineParts = [edition, theme || f.date].filter(Boolean).join(" · ");
      return validateTemplateData("outro", {
        title: sanitizeSingleLineText(f.outroTitle || "Thank you", 40),
        line: sanitizeSingleLineText(lineParts, 80),
        contact1: sanitizeSingleLineText(f.contact1 || f.website || "@azuolynas.iff", 80),
        contact2: sanitizeSingleLineText(f.contact2 || f.email || "azuolynasfilmfestival@gmail.com", 80)
      });
    }
    if (templateKey === "lowerThird") {
      const detailParts = [f.author || f.juryRole, f.school, f.country, f.category].filter(Boolean).join(" · ");
      return validateTemplateData("lowerThird", {
        label: sanitizeSingleLineText(f.label || f.category || "NOW PLAYING", 40),
        title: sanitizeSingleLineText(f.filmTitle || f.juryName || "", 72),
        detail: sanitizeSingleLineText(detailParts, 80)
      });
    }
    return {};
  }

  function normalizeForFactCompare(str) {
    return String(str || "")
      .toLowerCase()
      .replace(/["'“”„`]/g, "")
      .replace(/[·•|—–,/]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  /**
   * Ensures every name/title/place/fact generated by the model matches Firestore facts
   * (case-insensitive). Mismatched values are replaced with the authoritative Firestore
   * value and recorded in replacedFields so the admin UI displays "Text taken from database".
   */
  function factCheckTemplateData(templateKey, candidate, facts = {}) {
    const schema = TEMPLATE_SCHEMAS[templateKey];
    if (!schema) throw new Error(`Unknown graphic template: ${String(templateKey)}`);

    const sanitizedCandidate = validateTemplateData(templateKey, candidate);
    const dbDefaults = buildExpectedDefaultsFromFacts(templateKey, facts);
    const replacedFields = [];
    const checked = {};

    const normalizedFactPool = Object.values(facts || {})
      .filter((v) => typeof v === "string" || typeof v === "number")
      .map((v) => normalizeForFactCompare(v))
      .filter(Boolean);

    for (const [fieldKey, spec] of Object.entries(schema.fields)) {
      const candidateVal = sanitizedCandidate[fieldKey] || "";
      const dbVal = dbDefaults[fieldKey] || "";

      if (spec.isPhoto) {
        checked[fieldKey] = candidateVal || dbVal;
        if (candidateVal && dbVal && candidateVal !== dbVal) {
          checked[fieldKey] = dbVal;
          replacedFields.push(fieldKey);
        }
        continue;
      }

      if (!candidateVal) {
        checked[fieldKey] = dbVal;
        if (dbVal) replacedFields.push(fieldKey);
        continue;
      }

      const normCand = normalizeForFactCompare(candidateVal);
      const normDb = normalizeForFactCompare(dbVal);

      if (spec.lockToFact) {
        const matchesDbExact = normDb && normCand === normDb;
        const matchesKeyFact = (spec.factKeys || []).some((fk) => {
          const fv = normalizeForFactCompare(facts && facts[fk]);
          return fv && (normCand === fv || fv.includes(normCand));
        });
        const matchesPoolExact = normalizedFactPool.some((pv) => pv === normCand);

        // Compound credit / school strings must contain only parts present in facts
        const segments = normCand.split(/\s+/).filter((w) => w.length >= 2);
        const compoundInDb = Boolean(
          normDb &&
          segments.length > 0 &&
          segments.every((token) => normDb.includes(token) || normalizedFactPool.some((pv) => pv.includes(token)))
        );

        if (matchesDbExact || matchesKeyFact || matchesPoolExact || compoundInDb) {
          checked[fieldKey] = candidateVal;
        } else {
          checked[fieldKey] = dbVal;
          replacedFields.push(fieldKey);
        }
      } else {
        // Non-locked label/note: allow only short safe English strings; if a number or foreign proper noun was invented, fall back
        const candidateNums = candidateVal.match(/\d+/g) || [];
        const factNums = normalizedFactPool.join(" ").match(/\d+/g) || [];
        const inventedNumber = candidateNums.some((n) => !factNums.includes(n));
        if (inventedNumber) {
          checked[fieldKey] = dbVal;
          replacedFields.push(fieldKey);
        } else {
          checked[fieldKey] = candidateVal;
        }
      }
    }

    return { data: checked, replacedFields };
  }

  function buildFontFaceCss(fonts = {}) {
    const parts = [];
    if (fonts.bricolageLatinExt) {
      parts.push(`@font-face{font-family:'Bricolage Grotesque Bold';font-style:normal;font-weight:700;font-display:swap;src:url(${fonts.bricolageLatinExt}) format('woff2');unicode-range:U+0100-02BA,U+02BD-02C5,U+02D0-02FF,U+0300-036F,U+1E00-1EFF;}`);
    }
    if (fonts.bricolageLatin) {
      parts.push(`@font-face{font-family:'Bricolage Grotesque Bold';font-style:normal;font-weight:700;font-display:swap;src:url(${fonts.bricolageLatin}) format('woff2');unicode-range:U+0000-00FF,U+2000-206F,U+2074,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD;}`);
    }
    if (fonts.schibstedLatinExt) {
      parts.push(`@font-face{font-family:'Schibsted Grotesk';font-style:normal;font-weight:400 800;font-display:swap;src:url(${fonts.schibstedLatinExt}) format('woff2');unicode-range:U+0100-02BA,U+02BD-02C5,U+02D0-02FF,U+0300-036F,U+1E00-1EFF;}`);
    }
    if (fonts.schibstedLatin) {
      parts.push(`@font-face{font-family:'Schibsted Grotesk';font-style:normal;font-weight:400 800;font-display:swap;src:url(${fonts.schibstedLatin}) format('woff2');unicode-range:U+0000-00FF,U+2000-206F,U+2074,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD;}`);
    }
    if (!parts.length) {
      parts.push(`@font-face{font-family:'Bricolage Grotesque Bold';font-style:normal;font-weight:700;font-display:swap;src:url('/fonts/bricolage-grotesque-700-latin-ext.woff2') format('woff2');}`);
      parts.push(`@font-face{font-family:'Bricolage Grotesque Bold';font-style:normal;font-weight:700;font-display:swap;src:url('/fonts/bricolage-grotesque-700-latin.woff2') format('woff2');}`);
      parts.push(`@font-face{font-family:'Schibsted Grotesk';font-style:normal;font-weight:400 800;font-display:swap;src:url('/fonts/schibsted-grotesk-var-latin-ext.woff2') format('woff2');}`);
      parts.push(`@font-face{font-family:'Schibsted Grotesk';font-style:normal;font-weight:400 800;font-display:swap;src:url('/fonts/schibsted-grotesk-var-latin.woff2') format('woff2');}`);
    }
    return parts.join("\n");
  }

  function buildBroadcastStylesheet(options = {}) {
    const fontsCss = buildFontFaceCss(options.fonts || {});
    const isTransparent = Boolean(options.transparent);
    const stageBg = isTransparent ? "transparent" : TOKENS.gradientStage;
    const pageBg = isTransparent ? "transparent" : TOKENS.bgDeep;

    return [
      fontsCss,
      `:root{`,
      `  --bg:${TOKENS.bg};--bg-deep:${TOKENS.bgDeep};--surface:${TOKENS.surface};--surf:${TOKENS.surface};`,
      `  --line:${TOKENS.line};--moss:${TOKENS.moss};--leaf:${TOKENS.leaf};--oak:${TOKENS.oak};`,
      `  --bark:${TOKENS.bark};--text:${TOKENS.text};--paper:${TOKENS.text};--muted:${TOKENS.muted};`,
      `  --font-display:${TOKENS.fontHeading};--font-body:${TOKENS.fontBody};`,
      `  --ease-out:${TOKENS.easeOut};--stage-grad:${TOKENS.gradientStage};--grid-margin:140px;--unit:8px;`,
      `}`,
      `*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}`,
      `html,body{width:100%;height:100%;background:${pageBg};overflow:hidden;font-family:var(--font-body);color:var(--text);-webkit-font-smoothing:antialiased}`,
      `#stage{position:absolute;left:50%;top:50%;width:1920px;height:1080px;overflow:hidden;background:${stageBg};transform-origin:0 0}`,
      `.grid-12{position:absolute;left:140px;right:140px;top:96px;bottom:96px;display:grid;grid-template-columns:repeat(12,minmax(0,1fr));column-gap:24px;pointer-events:none}`,
      `.sc{position:absolute;inset:0;visibility:hidden;opacity:0}`,
      `.sc.on{visibility:visible;opacity:1}`,
      `.ph{position:absolute;overflow:hidden;background:linear-gradient(135deg,#1B3A29,#234632 60%,#0E1F16)}`,
      `.ph img.ph-img{width:100%;height:100%;object-fit:cover;object-position:50% 35%;display:block}`,
      `.on .ph img.ph-img{animation:zoomOutSlow 9s var(--ease-out) both}`,
      `.ph.empty img.ph-img{display:none}`,
      `.shade{position:absolute;inset:0;pointer-events:none}`,
      `.kick{font-size:32px;line-height:1.25;letter-spacing:.1em;text-transform:uppercase;color:var(--oak);font-weight:700;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`,
      `.tag{display:inline-block;border:2px solid var(--oak);border-radius:3px;color:var(--oak);padding:8px 20px;font-weight:700;font-size:32px;line-height:1.15;letter-spacing:.1em;text-transform:uppercase}`,
      `.h{font-family:var(--font-display);font-weight:700;font-size:150px;line-height:1;letter-spacing:-.02em;color:var(--text);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;text-overflow:ellipsis}`,
      `.h2{font-family:var(--font-display);font-weight:700;font-size:96px;line-height:1.05;letter-spacing:-.02em;color:var(--text);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;text-overflow:ellipsis}`,
      `.name-lg{font-family:var(--font-display);font-weight:700;font-size:64px;line-height:1.12;letter-spacing:-.02em;color:var(--text);max-width:40ch;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`,
      `.sub{font-size:36px;line-height:1.35;color:var(--muted);margin-top:16px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`,
      `.wm{position:absolute;width:240px;right:96px;bottom:56px}`,
      `.wm svg,.tr svg{width:100%;height:auto;display:block;overflow:visible}`,
      `.tr{position:absolute;right:67px;top:170px;width:740px}`,
      `.mask{overflow:hidden;display:block;padding-bottom:.1em;margin-bottom:-.1em}`,
      `.mask>span{display:block;transform:translateY(125%)}`,
      `.on .mask>span{animation:rise .85s var(--ease-out) both;animation-delay:var(--d,.2s)}`,
      `.fade{opacity:0}`,
      `.on .fade{animation:fadeInUp .75s var(--d,.4s) var(--ease-out) both}`,
      `.line{height:3px;background:var(--oak);width:0;border-radius:2px}`,
      `.on .line{animation:grow .9s var(--d,.2s) var(--ease-out) both}`,
      `.on .rev{animation:rev .95s var(--ease-out) both}`,
      `.sc .tr .kamienas,.sc .tr .laja,.sc .tr .juosta-gale,.sc .tr .juosta-priekyje{opacity:0}`,
      `.on .tr .kamienas{animation:up 1s var(--ease-out) both;opacity:1}`,
      `.on .wm .kamienas,.on .wm .laja,.on .wm .juosta-gale,.on .wm .juosta-priekyje{opacity:1}`,
      `.on .tr .laja{transform-origin:550px 660px;animation:bloom 1s .35s var(--ease-out) both}`,
      `.on .tr .juosta-gale,.on .tr .juosta-priekyje{animation:roll 1s .7s var(--ease-out) both}`,
      `/* Lower Third (transparent broadcast plate) */`,
      `.lt-bar{position:absolute;left:96px;right:96px;bottom:54px;max-width:1360px;background:rgba(9,20,14,.94);border:1px solid var(--line);border-left:4px solid var(--oak);border-radius:3px;padding:32px 48px;display:flex;flex-direction:column;gap:12px}`,
      `.on .lt-bar{animation:ltEnter .6s var(--ease-out) both}`,
      `.is-exiting .lt-bar{animation:ltExit .4s var(--ease-out) both}`,
      `.lt-label{font-size:32px;line-height:1.2;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--oak)}`,
      `.lt-title{font-family:var(--font-display);font-size:64px;line-height:1.1;letter-spacing:-.02em;font-weight:700;color:var(--text);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;text-overflow:ellipsis}`,
      `.lt-detail{font-size:34px;line-height:1.28;color:var(--muted);max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`,
      `/* EBU R95 Safe-Area Guides (toggle with G key) */`,
      `.guides{position:absolute;inset:0;pointer-events:none;display:none;z-index:20}`,
      `.guides.on{display:block}`,
      `.guides i{position:absolute;border:2px dashed;display:block;font-style:normal}`,
      `.g-a{inset:38px 67px;border-color:#e58a8a}`,
      `.g-t{inset:54px 96px;border-color:#8ad1e5}`,
      `.guide-badge{position:absolute;left:104px;top:62px;font-size:32px;letter-spacing:.08em;text-transform:uppercase;color:#8ad1e5;font-weight:700;background:rgba(9,20,14,.85);padding:4px 12px;border-radius:2px}`,
      `@keyframes rise{to{transform:none}}`,
      `@keyframes fadeInUp{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}`,
      `@keyframes grow{to{width:var(--w,300px)}}`,
      `@keyframes growx{to{width:8px}}`,
      `@keyframes zoomOutSlow{from{transform:scale(1.08)}to{transform:scale(1)}}`,
      `@keyframes rev{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0)}}`,
      `@keyframes up{from{clip-path:inset(100% -20% 0 -20%)}to{clip-path:inset(-20%)}}`,
      `@keyframes bloom{from{opacity:0;transform:scale(.7)}to{opacity:1;transform:none}}`,
      `@keyframes roll{from{clip-path:inset(100% 0 0 0);opacity:1}to{clip-path:inset(-5%);opacity:1}}`,
      `@keyframes ltEnter{from{opacity:0;transform:translateY(24px)}to{opacity:1;transform:translateY(0)}}`,
      `@keyframes ltExit{from{opacity:1;transform:translateY(0)}to{opacity:0;transform:translateY(18px)}}`,
      `@media (prefers-reduced-motion:reduce){`,
      `  .on .mask>span,.on .fade,.on .line,.on .ph img.ph-img,.on .rev,.on .tr .kamienas,.on .tr .laja,.on .tr .juosta-gale,.on .tr .juosta-priekyje,.on .lt-bar,.is-exiting .lt-bar{animation:none !important;transition:none !important;opacity:1 !important;transform:none !important;clip-path:none !important}`,
      `  .line{width:var(--w,300px) !important}`,
      `  .sc .tr .kamienas,.sc .tr .laja,.sc .tr .juosta-gale,.sc .tr .juosta-priekyje{opacity:1 !important}`,
      `}`
    ].join("\n");
  }

  function renderSceneMarkup(templateKey, oakCrestSvg) {
    const crest = (typeof oakCrestSvg === "string" && oakCrestSvg.includes("<svg")) ? oakCrestSvg : FALLBACK_OAK_CREST_SVG;
    if (templateKey === "intro") {
      return `
<section class="sc on" data-template="intro" data-n="Intro">
  <div class="tr">${crest}</div>
  <div style="position:absolute;left:140px;top:270px;width:980px">
    <div class="kick fade" style="--d:0.5s" data-k="festival"></div>
    <div class="h" style="font-size:190px;margin-top:24px"><span class="mask"><span style="--d:0.7s" data-k="edition"></span></span></div>
    <div class="h2" style="color:var(--oak);margin-top:24px"><span class="mask"><span style="--d:0.9s" data-k="theme"></span></span></div>
  </div>
</section>`;
    }
    if (templateKey === "category") {
      return `
<section class="sc on" data-template="category" data-n="Category">
  <div class="ph empty" style="right:0;top:0;bottom:0;width:860px"><img class="ph-img" data-photo="photoUrl" alt=""></div>
  <div class="shade" style="background:linear-gradient(90deg,#09140E 0,#09140E 1060px,rgba(9,20,14,.74) 1440px,rgba(9,20,14,.15) 1920px)"></div>
  <div style="position:absolute;left:140px;top:300px;width:1100px">
    <div class="kick fade" style="--d:0.2s" data-k="nominationsLabel"></div>
    <div class="h" style="margin-top:20px">
      <span class="mask"><span style="--d:0.35s" data-k="line1"></span></span>
      <span class="mask"><span style="--d:0.5s;color:var(--oak)" data-k="line2"></span></span>
    </div>
    <div class="line" style="--w:300px;--d:0.75s;margin-top:32px"></div>
    <div class="sub fade" style="--d:0.9s" data-k="note"></div>
  </div>
</section>`;
    }
    if (templateKey === "nominee") {
      return `
<section class="sc on" data-template="nominee" data-n="Nominee">
  <div class="ph rev empty" style="left:140px;top:140px;width:820px;height:800px;border:3px solid var(--moss);border-radius:3px"><img class="ph-img" data-photo="photoUrl" alt=""></div>
  <div style="position:absolute;left:1040px;top:220px;width:740px">
    <div class="tag fade" style="--d:0.4s" data-k="label"></div>
    <div class="h2" style="margin-top:32px"><span class="mask"><span style="--d:0.55s" data-k="title"></span></span></div>
    <div class="line" style="--w:260px;--d:0.8s;margin-top:32px"></div>
    <div class="name-lg fade" style="--d:0.95s;margin-top:24px" data-k="author"></div>
    <div class="sub fade" style="--d:1.1s" data-k="school"></div>
    <div class="sub fade" style="--d:1.25s;margin-top:8px" data-k="runtime"></div>
  </div>
</section>`;
    }
    if (templateKey === "winner") {
      return `
<section class="sc on" data-template="winner" data-n="Winner">
  <div class="ph empty" style="inset:0"><img class="ph-img" data-photo="photoUrl" alt=""></div>
  <div class="shade" style="background:linear-gradient(90deg,rgba(9,20,14,.96) 0,rgba(9,20,14,.84) 48%,rgba(9,20,14,.25) 100%)"></div>
  <div style="position:absolute;left:140px;top:200px;width:1200px">
    <div class="kick fade" style="--d:0.25s" data-k="category"></div>
    <div class="h" style="font-size:280px;color:var(--oak);margin-top:8px"><span class="mask"><span style="--d:0.45s" data-k="place"></span></span></div>
    <div class="h2" style="margin-top:28px"><span class="mask"><span style="--d:0.75s" data-k="title"></span></span></div>
    <div class="line" style="--w:300px;--d:0.95s;margin-top:32px"></div>
    <div class="sub fade" style="--d:1.1s;color:var(--text)" data-k="credit"></div>
  </div>
  <div class="wm fade" style="--d:1.2s;width:240px">${crest}</div>
</section>`;
    }
    if (templateKey === "jury") {
      return `
<section class="sc on" data-template="jury" data-n="Jury">
  <div class="ph empty" style="inset:0"><img class="ph-img" data-photo="photoUrl" alt=""></div>
  <div class="shade" style="background:linear-gradient(0deg,rgba(9,20,14,.94) 0,rgba(9,20,14,.76) 36%,rgba(9,20,14,.14) 68%)"></div>
  <div style="position:absolute;left:140px;bottom:120px;width:1520px;display:flex;align-items:stretch;gap:32px">
    <div class="line" style="width:0;--w:8px;height:184px;--d:0.2s;animation-name:growx"></div>
    <div style="min-width:0;flex:1">
      <div class="kick fade" style="--d:0.4s" data-k="label"></div>
      <div class="name-lg fade" style="--d:0.55s;margin-top:12px" data-k="name"></div>
      <div class="sub fade" style="--d:0.75s;margin-top:12px" data-k="role"></div>
    </div>
  </div>
</section>`;
    }
    if (templateKey === "outro") {
      return `
<section class="sc on" data-template="outro" data-n="Outro">
  <div class="tr" style="right:67px;top:240px;width:560px">${crest}</div>
  <div style="position:absolute;left:140px;top:300px;width:1040px">
    <div class="h" style="font-size:190px"><span class="mask"><span style="--d:0.35s" data-k="title"></span></span></div>
    <div class="h2" style="color:var(--oak);margin-top:16px"><span class="mask"><span style="--d:0.65s" data-k="line"></span></span></div>
    <div class="sub fade" style="--d:0.95s;margin-top:48px" data-k="contact1"></div>
    <div class="sub fade" style="--d:1.1s;margin-top:8px" data-k="contact2"></div>
  </div>
</section>`;
    }
    if (templateKey === "lowerThird") {
      return `
<section class="sc on" data-template="lowerThird" data-n="Lower Third">
  <div class="lt-bar">
    <div class="lt-label" data-k="label"></div>
    <div class="lt-title" data-k="title"></div>
    <div class="lt-detail" data-k="detail"></div>
  </div>
</section>`;
    }
    return "";
  }

  /**
   * Bind data strictly with textContent (never innerHTML) and safe image URLs.
   */
  function applyTemplateData(containerEl, templateKey, data) {
    if (!containerEl) return;
    const validated = validateTemplateData(templateKey, data || {});
    containerEl.querySelectorAll("[data-k]").forEach((el) => {
      const key = el.getAttribute("data-k");
      if (key && key in validated) {
        const textVal = validated[key] || "";
        el.textContent = textVal;
        el.style.display = textVal ? "" : "none";
      }
    });
    containerEl.querySelectorAll("img[data-photo]").forEach((img) => {
      const photoKey = img.getAttribute("data-photo");
      const url = photoKey && validated[photoKey] ? validated[photoKey] : "";
      const wrapper = img.closest(".ph");
      if (url && isSafeMediaUrl(url)) {
        img.src = url;
        if (wrapper) wrapper.classList.remove("empty");
      } else {
        img.removeAttribute("src");
        if (wrapper) wrapper.classList.add("empty");
      }
    });
  }

  function escapeTitleText(str) {
    return String(str || "").replace(/[<>&"]/g, "");
  }

  function serializeForScript(obj) {
    return JSON.stringify(obj)
      .replace(/</g, "\\u003c")
      .replace(/>/g, "\\u003e")
      .replace(/&/g, "\\u0026");
  }

  /**
   * Generates ONE self-contained UTF-8 HTML document (inline CSS, JS, fonts, oak crest SVG,
   * DATA hydrated with textContent only, 1920x1080 #stage transform scaler, G guides toggle).
   */
  function buildStandaloneHtml(templateKey, rawData, options = {}) {
    const schema = TEMPLATE_SCHEMAS[templateKey];
    if (!schema) throw new Error(`Unknown graphic template: ${String(templateKey)}`);

    const data = validateTemplateData(templateKey, rawData || {});
    const showGuides = Boolean(options.showGuides);
    const title = escapeTitleText(options.title || `AISFF Ceremony Graphic — ${schema.labelEn}`);
    const css = buildBroadcastStylesheet({
      fonts: options.fonts || {},
      transparent: Boolean(schema.transparent || options.transparent)
    });
    const sceneHtml = renderSceneMarkup(templateKey, options.oakCrestSvg || FALLBACK_OAK_CREST_SVG);
    const dataJson = serializeForScript(data);

    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
<style>
${css}
</style>
</head>
<body>
<div id="stage">
  ${sceneHtml}
  <div class="guides${showGuides ? " on" : ""}" id="gd" aria-hidden="true">
    <i class="g-a"></i>
    <i class="g-t"></i>
    <span class="guide-badge">EBU R95 · 93% / 90%</span>
  </div>
</div>
<script>
(function(){
  "use strict";
  var st = document.getElementById("stage");
  function fit(){
    if(!st) return;
    var k = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    st.style.transform = "scale(" + k + ") translate(-50%,-50%)";
    st.style.transformOrigin = "0 0";
  }
  window.addEventListener("resize", fit);
  fit();
  var params = new URLSearchParams(window.location.search);
  var gd = document.getElementById("gd");
  if(gd && params.get("guides") === "1"){ gd.classList.add("on"); }
  window.addEventListener("keydown", function(e){
    if(e.key === "g" || e.key === "G"){
      if(gd) gd.classList.toggle("on");
    } else if(e.key === "r" || e.key === "R"){
      var sc = document.querySelector(".sc");
      if(sc){
        sc.classList.remove("on");
        void sc.offsetWidth;
        sc.classList.add("on");
      }
    } else if(e.key === "f" || e.key === "F"){
      if(!document.fullscreenElement && document.documentElement.requestFullscreen){
        document.documentElement.requestFullscreen().catch(function(){});
      } else if(document.fullscreenElement && document.exitFullscreen){
        document.exitFullscreen().catch(function(){});
      }
    }
  });
  var DATA = ${dataJson};
  document.querySelectorAll("[data-k]").forEach(function(el){
    var key = el.getAttribute("data-k");
    if(key && Object.prototype.hasOwnProperty.call(DATA, key)){
      var val = String(DATA[key] || "");
      el.textContent = val;
      if(!val) el.style.display = "none";
    }
  });
  document.querySelectorAll("img[data-photo]").forEach(function(img){
    var pKey = img.getAttribute("data-photo");
    var url = pKey && typeof DATA[pKey] === "string" ? DATA[pKey].trim() : "";
    var wrap = img.closest(".ph");
    if(url && (/^https:\\/\\//i.test(url) || /^\\/?(?:assets|public)\\//.test(url) || /^data:image\\//i.test(url))){
      img.src = url;
      if(wrap) wrap.classList.remove("empty");
    } else {
      img.removeAttribute("src");
      if(wrap) wrap.classList.add("empty");
    }
  });
})();
</script>
</body>
</html>`;
  }

  return {
    TOKENS,
    TEMPLATE_SCHEMAS,
    FALLBACK_OAK_CREST_SVG,
    isSafeMediaUrl,
    sanitizeSingleLineText,
    validateTemplateData,
    buildExpectedDefaultsFromFacts,
    factCheckTemplateData,
    buildFontFaceCss,
    buildBroadcastStylesheet,
    renderSceneMarkup,
    applyTemplateData,
    buildStandaloneHtml
  };
});
