/**
 * Ąžuolynas International Students Film Festival - Broadcast Graphics & H2H Exporter
 * Generates English Broadcast HTMLs (Full Ceremony, Individual Scene Slates, OBS Lower-Third,
 * Live Voting Leaderboard Overlay), JSON, and CSV rundowns with self-contained embedded Base64 logos.
 */
(function (window) {
  "use strict";

  const VOTING_URL = "https://www.azuolynasfilmfestival.lt/voting.html";
  const VOTING_DISPLAY_URL = "www.azuolynasfilmfestival.lt/voting.html";
  const TRANSPARENT_LOGO_CANDIDATES = [
    "/assets/azuolynas-logo-tamsiam-fonui.png",
    "assets/azuolynas-logo-tamsiam-fonui.png"
  ];
  const WHITE_BADGE_LOGO_CANDIDATES = [
    "/public/assets/aistudio/IMG_7102_3932b9fb.png",
    "public/assets/aistudio/IMG_7102_3932b9fb.png"
  ];

  // Crisp architectural vector fallback emblems encoded to Base64 data URIs so offline / synchronous exports
  // ALWAYS have a refined oak-crown + 35mm cinema crest if PNG raster fetch is unavailable.
  function encodeSvgBase64(svg) {
    try {
      if (typeof Buffer !== "undefined") {
        return "data:image/svg+xml;base64," + Buffer.from(svg, "utf8").toString("base64");
      }
      if (typeof btoa === "function") {
        const bytes = new TextEncoder().encode(svg);
        let bin = "";
        for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        return "data:image/svg+xml;base64," + btoa(bin);
      }
    } catch {}
    return "";
  }

  const FALLBACK_TRANSPARENT_LOGO_DATA_URI = encodeSvgBase64(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 200" width="240" height="200">` +
    `<g fill="none" stroke-linecap="round" stroke-linejoin="round">` +
    `<rect x="28" y="20" width="184" height="160" rx="2" stroke="rgba(194,170,126,0.34)" stroke-width="1.5"/>` +
    `<path d="M56 38 V142 M184 38 V142" stroke="rgba(194,170,126,0.28)" stroke-width="1.2"/>` +
    `<path d="M120 132 C120 102 120 74 120 52" stroke="#C2AA7E" stroke-width="3.2"/>` +
    `<path d="M120 102 C102 96 90 82 88 64 C104 64 115 74 120 88" stroke="#DDE3D0" stroke-width="2.4" fill="rgba(221,227,208,0.12)"/>` +
    `<path d="M120 94 C138 88 150 74 152 56 C136 56 125 66 120 80" stroke="#C2AA7E" stroke-width="2.4" fill="rgba(194,170,126,0.14)"/>` +
    `<path d="M120 52 C110 38 113 26 120 22 C127 26 130 38 120 52 Z" stroke="#DDE3D0" stroke-width="2.2" fill="rgba(194,170,126,0.22)"/>` +
    `<line x1="76" y1="138" x2="164" y2="138" stroke="#C2AA7E" stroke-width="1.5"/>` +
    `</g>` +
    `<text x="120" y="159" text-anchor="middle" font-family="Georgia,serif" font-size="13" font-weight="700" fill="#DDE3D0" letter-spacing="5">AISFF</text>` +
    `<text x="120" y="172" text-anchor="middle" font-family="system-ui,sans-serif" font-size="7" font-weight="600" fill="#C2AA7E" letter-spacing="2.8">KAUNAS</text>` +
    `</svg>`
  );

  const FALLBACK_WHITE_BADGE_LOGO_DATA_URI = encodeSvgBase64(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180" width="180" height="180">` +
    `<rect width="180" height="180" fill="#FFFFFF" rx="3"/>` +
    `<rect x="10" y="10" width="160" height="160" rx="1" fill="none" stroke="rgba(16,34,24,0.16)" stroke-width="1.2"/>` +
    `<g fill="none" stroke-linecap="round" stroke-linejoin="round">` +
    `<path d="M90 116 V46" stroke="#102218" stroke-width="3.2"/>` +
    `<path d="M90 92 C74 86 64 74 62 58 C76 58 85 67 90 79" stroke="#234632" stroke-width="2.4" fill="rgba(35,70,50,0.1)"/>` +
    `<path d="M90 85 C106 79 116 67 118 51 C104 51 95 60 90 72" stroke="#8C6E49" stroke-width="2.4" fill="rgba(140,110,73,0.14)"/>` +
    `<path d="M90 46 C82 34 84 24 90 20 C96 24 98 34 90 46 Z" stroke="#102218" stroke-width="2.1" fill="rgba(194,170,126,0.35)"/>` +
    `<line x1="48" y1="124" x2="132" y2="124" stroke="#8C6E49" stroke-width="1.4"/>` +
    `</g>` +
    `<text x="90" y="144" text-anchor="middle" font-family="Georgia,serif" font-size="16" font-weight="700" fill="#09140E" letter-spacing="4.2">AISFF</text>` +
    `<text x="90" y="158" text-anchor="middle" font-family="system-ui,sans-serif" font-size="7.2" font-weight="700" fill="#8C6E49" letter-spacing="2.4">FESTIVAL</text>` +
    `</svg>`
  );

  const logoCache = {
    transparent: FALLBACK_TRANSPARENT_LOGO_DATA_URI,
    whiteBadge: FALLBACK_WHITE_BADGE_LOGO_DATA_URI,
    preloaded: false
  };

  async function fetchAsDataUri(urlOrList) {
    if (typeof fetch !== "function" || typeof FileReader === "undefined") return "";
    const candidates = Array.isArray(urlOrList) ? urlOrList : [urlOrList];
    for (const candidate of candidates) {
      if (!candidate) continue;
      try {
        const res = await fetch(candidate, { cache: "force-cache" });
        if (!res || !res.ok) continue;
        const ct = (res.headers && typeof res.headers.get === "function" ? (res.headers.get("content-type") || "") : "").toLowerCase();
        if (ct && !ct.startsWith("image/") && !ct.includes("octet-stream")) continue;
        const blob = await res.blob();
        if (!blob || blob.size === 0) continue;
        const dataUri = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(typeof reader.result === "string" ? reader.result : "");
          reader.onerror = () => resolve("");
          reader.readAsDataURL(blob);
        });
        if (dataUri && /^data:image\/(png|jpeg|jpg|webp|svg\+xml|gif);base64,/i.test(dataUri)) {
          return dataUri;
        }
      } catch {}
    }
    return "";
  }

  function resolveDirectorName(item) {
    if (!item) return "";
    const full = [item.directorFirstName, item.directorLastName]
      .filter((v) => typeof v === "string" && v.trim())
      .join(" ")
      .trim();
    return full || item.director || item.directorName || item.author || item.name || "";
  }

  function escapeHtml(str) {
    if (str === undefined || str === null) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function sanitizeHex(val, fallback) {
    if (typeof val !== "string") return fallback;
    const t = val.trim();
    return /^#[0-9a-fA-F]{6}$/.test(t) ? t.toUpperCase() : fallback;
  }

  function safeUrl(raw) {
    if (!raw) return "";
    const t = String(raw).trim();
    if (
      /^https:\/\//i.test(t) ||
      /^\/?(assets|public)\//i.test(t) ||
      /^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,/i.test(t)
    ) {
      return t;
    }
    return "";
  }

  function serializeForInlineScript(value) {
    return JSON.stringify(value)
      .replace(/</g, "\\u003c")
      .replace(/>/g, "\\u003e")
      .replace(/&/g, "\\u0026");
  }

  function buildQrSvgMarkup(url, colorDark) {
    const targetUrl = url || VOTING_URL;
    const fill = sanitizeHex(colorDark, "#09140E");
    try {
      if (window.FestivalQR && typeof window.FestivalQR.encodeMatrix === "function") {
        const res = window.FestivalQR.encodeMatrix(targetUrl);
        if (res && res.matrix && res.size) {
          const N = res.size;
          const quiet = 2;
          const total = N + quiet * 2;
          let paths = "";
          for (let r = 0; r < N; r++) {
            for (let c = 0; c < N; c++) {
              if (res.matrix[r][c]) {
                paths += `M${c + quiet},${r + quiet}h1v1h-1z`;
              }
            }
          }
          return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="220" height="220" shape-rendering="crispEdges" role="img" aria-label="Audience Voting QR Code"><rect width="${total}" height="${total}" fill="#FFFFFF"/><path d="${paths}" fill="${fill}"/></svg>`;
        }
      }
    } catch {}
    return `<div style="font-size:13px; color:#09140E; font-weight:700; text-align:center; padding:12px;">${escapeHtml(targetUrl)}</div>`;
  }

  function containsLithuanianText(str) {
    if (!str || typeof str !== "string") return false;
    const withoutProperNames = str
      .replace(/Ąžuolyn(as|o|ui|e|u)?/gi, "Azuolynas")
      .replace(/Vytauto/gi, "Vytauto")
      .replace(/Kaun(as|o|e)/gi, "Kaunas");
    if (/[ąčęėįšųūžĄČĘĖĮŠŲŪŽ]/.test(withoutProperNames)) return true;
    return /\b(kategorija|pirmoji|antroji|jaunuč|vyresn|balsuok|skenuok|ačiū|pašaukimas|pavasaris|ruduo|žiema|vasara|laureat|nominacij|režisier|rėmėj|žiūrov|trukmė|balsų|eteryje|lietuva|pradinukai|mokykla|gimnazija|tarptautinis|mokinių|filmų|festivalis|kūrėjams|dalyvis|vieta)\b/i.test(str);
  }

  function coerceEnglishText(val, fallback) {
    if (typeof val !== "string") return fallback;
    const trimmed = val.trim();
    if (!trimmed) return fallback;
    return containsLithuanianText(trimmed) ? fallback : trimmed;
  }

  function translateLocationEnglish(rawLoc) {
    const val = String(rawLoc || "").trim();
    if (!val) return "Lithuania";
    return val
      .replace(/\bLietuva\b/gi, "Lithuania")
      .replace(/\bLietuvoje\b/gi, "Lithuania")
      .replace(/\bVilniaus\b/gi, "Vilnius")
      .replace(/\bKauno\b/gi, "Kaunas")
      .replace(/\bKlaipėdos\b/gi, "Klaipeda")
      .replace(/\bŠiaulių\b/gi, "Siauliai")
      .replace(/\bPanevėžio\b/gi, "Panevezys")
      .replace(/\bAlytaus\b/gi, "Alytus")
      .replace(/\bMarijampolės\b/gi, "Marijampole")
      .trim();
  }

  function translateCategoryEnglish(rawCat, age) {
    const cat = String(rawCat || "").toLowerCase();
    if (/\bii\b/.test(cat) || cat.includes("senior") || cat.includes("14-18") || cat.includes("14–18") || cat.includes("antroji")) {
      return "Category II · Senior · 14–18 yrs";
    }
    if (/\bi\b/.test(cat) || cat.includes("junior") || cat.includes("10-13") || cat.includes("10–13") || cat.includes("pirmoji")) {
      return "Category I · Junior · 10–13 yrs";
    }
    const nAge = Number(age);
    if (!Number.isNaN(nAge) && nAge >= 14) return "Category II · Senior · 14–18 yrs";
    if (!Number.isNaN(nAge) && nAge > 0 && nAge <= 13) return "Category I · Junior · 10–13 yrs";
    return containsLithuanianText(String(rawCat || "")) ? "Competition Programme" : (String(rawCat || "").trim() || "Competition Programme");
  }

  function translateAwardEnglish(rawAward, juryPlace) {
    const raw = String(rawAward || "").trim();
    const placeFallback = juryPlace ? `Place ${juryPlace}` : "";
    if (!raw) return placeFallback;
    let out = raw
      .replace(/1-oji\s+vieta/gi, "1st Place")
      .replace(/2-oji\s+vieta/gi, "2nd Place")
      .replace(/3-oji\s+vieta/gi, "3rd Place")
      .replace(/(\d+)-oji\s+vieta/gi, "Place $1")
      .replace(/II\s+kategorija/gi, "Category II")
      .replace(/I\s+kategorija/gi, "Category I")
      .replace(/Žiūrovų\s+simpatijų\s+prizas/gi, "Audience Choice Award")
      .replace(/Žiūrovų\s+prizas/gi, "Audience Choice Award")
      .replace(/Specialusis\s+rėmėjo\s+prizas/gi, "Special Sponsor Award")
      .replace(/Specialusis\s+prizas/gi, "Special Jury Award")
      .replace(/Komisijos\s+prizas/gi, "Jury Award")
      .replace(/Geriausias\s+filmas/gi, "Best Film")
      .trim();
    if (containsLithuanianText(out)) {
      return placeFallback || "Festival Laureate";
    }
    return out;
  }

  const ENGLISH_CEREMONY_DEFAULTS = {
    editionYear: "2027",
    festivalName: "Ąžuolynas",
    festivalSubtitle: "International Students Film Festival",
    organizer: "Kaunas International Gymnasium · Vytauto pr. 50, Kaunas",
    themeLt: "My Purpose",
    themeEn: "My Purpose",
    dateText: "Spring 2027 · Kaunas, Lithuania",
    introLogoMode: "transparent",
    cat1Eyebrow: "Category I · Junior",
    cat1Title: "Young Filmmakers",
    cat1Desc: "",
    cat2Eyebrow: "Category II · Senior",
    cat2Title: "Senior Filmmakers",
    cat2Desc: "",
    outroEyebrow: "Thank You to All Filmmakers & Viewers",
    outroHeading: "Cast Your Vote for Your Favorite Film",
    outroBody: "Scan the QR code with your phone or visit the official voting page to choose the Audience Choice winner.",
    outroQrCaption: "Scan & Vote",
    outroCredits: "",
    defaultSponsorName: "",
    defaultSponsorInfo: ""
  };

  function normalizeMetaEnglishOnly(rawMeta) {
    if (window.FestivalCeremony && typeof window.FestivalCeremony.normalizeCeremonyMeta === "function") {
      return window.FestivalCeremony.normalizeCeremonyMeta(rawMeta || {});
    }
    const src = rawMeta && typeof rawMeta === "object" ? rawMeta : {};
    const out = { ...ENGLISH_CEREMONY_DEFAULTS, ...src };
    Object.keys(ENGLISH_CEREMONY_DEFAULTS).forEach((k) => {
      if (k === "festivalName" || k === "editionYear" || k === "introLogoMode") return;
      out[k] = coerceEnglishText(String(src[k] || ""), ENGLISH_CEREMONY_DEFAULTS[k]);
    });
    out.themeEn = coerceEnglishText(String(out.themeEn || ""), ENGLISH_CEREMONY_DEFAULTS.themeEn);
    out.themeLt = out.themeEn;
    return out;
  }

  function classifyCategoryFallback(film) {
    const cat = String((film && film.category) || "").toLowerCase();
    if (/\bii\b/.test(cat) || cat.includes("senior") || cat.includes("14-18") || cat.includes("14–18") || cat.includes("antroji")) return "cat2";
    const age = Number(film && film.age);
    if (!Number.isNaN(age) && age >= 14) return "cat2";
    return "cat1";
  }

  function buildCeremonySlidesFallback(films, meta) {
    const coerced = normalizeMetaEnglishOnly(meta);
    const m = {
      ...ENGLISH_CEREMONY_DEFAULTS,
      votingUrl: VOTING_URL,
      votingDisplayUrl: VOTING_DISPLAY_URL,
      showOutroQr: true,
      showFilmDuration: true,
      showFilmSynopsis: true,
      ...coerced
    };

    const eligible = (films || []).filter((f) => {
      if (!f) return false;
      const st = String(f.status || "").toLowerCase();
      if (st === "rejected" || st === "draft") return false;
      return f.inVoting === true || f.isWinner === true || ["winner", "final", "semifinal", "accepted"].includes(st);
    });
    const cat1 = eligible.filter((f) => classifyCategoryFallback(f) === "cat1");
    const cat2 = eligible.filter((f) => classifyCategoryFallback(f) === "cat2");
    const winners = eligible.filter((f) => f.isWinner === true || String(f.status || "").toLowerCase() === "winner");
    const pad = (n) => String(Math.max(0, Number(n) || 0)).padStart(2, "0");

    const logoSrc = m.introLogoMode === "white-badge"
      ? (m.embeddedWhiteBadgeLogoSrc || logoCache.whiteBadge)
      : (m.embeddedTransparentLogoSrc || logoCache.transparent);
    const introLogoMarkup = m.introLogoMode === "none" ? "" : (
      m.introLogoMode === "white-badge"
        ? `<div class="intro-logo-wrap"><div class="intro-logo-white-frame"><img src="${escapeHtml(logoSrc)}" alt="Ąžuolynas International Students Film Festival" class="intro-logo-img" width="200" height="180"></div></div>`
        : `<div class="intro-logo-wrap"><img src="${escapeHtml(logoSrc)}" alt="Ąžuolynas International Students Film Festival" class="intro-logo-img" width="240" height="210"></div>`
    );

    const slideHtmlList = [];
    slideHtmlList.push({
      id: "intro",
      type: "intro",
      sectionLabel: "Festival Opening",
      drawerLabel: "Festival Intro",
      html: `<section class="intro-scene">
        ${introLogoMarkup}
        <div class="intro-eyebrow">${escapeHtml(m.introEyebrow || m.organizer)}</div>
        <h1 class="intro-title">${escapeHtml(m.festivalName)}</h1>
        <div class="intro-subtitle">${escapeHtml(m.festivalSubtitle)}</div>
        <div class="intro-rule" aria-hidden="true"></div>
        <div class="intro-theme-block">
          <div class="intro-theme-kicker">${escapeHtml(m.introThemeLabel || `${m.editionYear} Festival Theme`)}</div>
          <div class="intro-theme-value">${escapeHtml(m.themeEn || "My Purpose")}</div>
        </div>
        <div class="intro-meta-row"><span>${escapeHtml(m.introMetaLine || "International Students Film Festival")}</span><span>·</span><span>${escapeHtml(m.dateText)}</span></div>
      </section>`
    });

    slideHtmlList.push({
      id: "cat-1-intro",
      type: "category",
      sectionLabel: "Category I · 10–13 yrs",
      drawerLabel: "Category I (10–13 yrs) · Intro",
      html: `<section class="category-scene">
        <div class="cat-numeral-box"><div class="cat-numeral">01</div><div class="cat-numeral-label">Category</div></div>
        <div class="cat-body">
          <div class="cat-eyebrow">${escapeHtml(m.cat1Eyebrow)}</div>
          <h2 class="cat-heading">${escapeHtml(m.cat1Title)}</h2>
          <p class="cat-desc">${escapeHtml(m.cat1Desc || `Original short films created independently by junior students exploring "${m.themeEn || "My Purpose"}".`)}</p>
          <div class="cat-stats-row">
            <div class="cat-stat-item"><span class="cat-stat-lbl">Participant Age</span><span class="cat-stat-val">10–13 yrs</span></div>
            <div class="cat-stat-item"><span class="cat-stat-lbl">Runtime &amp; Format</span><span class="cat-stat-val">Up to 3 min · Phone or Tablet</span></div>
            <div class="cat-stat-item"><span class="cat-stat-lbl">Official Selection</span><span class="cat-stat-val">${cat1.length}</span></div>
          </div>
        </div>
      </section>`
    });

    const renderFilmFallback = (f, idx, total, label) => {
      const sLogo = safeUrl(f.sponsorLogoUrl || m.defaultSponsorLogoUrl || "");
      const sName = String(f.sponsorName || m.defaultSponsorName || "").trim();
      const sInfo = String(f.sponsorInfo || m.defaultSponsorInfo || "").trim();
      const hasS = Boolean(sLogo || sName || sInfo);
      return `<section class="film-scene ${hasS ? "" : "no-sponsor"}">
        <div class="film-main-col">
          <div class="film-kicker-bar"><span class="film-cat-label">${escapeHtml(label)}</span><span class="film-index-readout">${pad(idx + 1)} / ${pad(total)}</span></div>
          <div><h2 class="film-title">“${escapeHtml(f.filmTitle || f.title || "Untitled Film")}”</h2><div class="film-director-line">${escapeHtml(resolveDirectorName(f) || "Student Filmmaker")}</div></div>
          <div class="film-meta-grid">
            <div class="film-meta-cell"><span class="film-meta-label">Age</span><span class="film-meta-value">${f.age ? `${f.age} yrs` : "—"}</span></div>
            <div class="film-meta-cell"><span class="film-meta-label">City / Country</span><span class="film-meta-value">${escapeHtml(translateLocationEnglish(f.location || f.country || "Lithuania"))}</span></div>
            <div class="film-meta-cell"><span class="film-meta-label">School / Studio</span><span class="film-meta-value">${escapeHtml(f.institution || f.school || "Not specified")}</span></div>
            ${m.showFilmDuration !== false ? `<div class="film-meta-cell"><span class="film-meta-label">Runtime</span><span class="film-meta-value">${f.videoDurationSeconds ? `${f.videoDurationSeconds} s` : "Up to 3 min"}</span></div>` : ""}
          </div>
          ${m.showFilmSynopsis !== false ? `<p class="film-synopsis">${escapeHtml(f.synopsis || "Official competition short film presented in the festival programme.")}</p>` : ""}
        </div>
        ${hasS ? `<aside class="film-sponsor-col"><div class="sponsor-kicker">Production Sponsor</div>${sLogo ? `<div class="sponsor-white-card"><img src="${escapeHtml(sLogo)}" alt="${escapeHtml(sName || "Sponsor logo")}"></div>` : ""}${sName ? `<div class="sponsor-title">${escapeHtml(sName)}</div>` : ""}${sInfo ? `<p class="sponsor-note">${escapeHtml(sInfo)}</p>` : ""}</aside>` : ""}
      </section>`;
    };

    cat1.forEach((f, idx) => {
      slideHtmlList.push({
        id: `film-${f.id || `c1_${idx}`}`,
        type: "film",
        categoryKey: "cat1",
        sectionLabel: "Category I · Films",
        drawerLabel: `Cat I · ${f.filmTitle || f.title || `Film #${idx + 1}`}`,
        html: renderFilmFallback(f, idx, cat1.length, "Category I · Junior · 10–13 yrs")
      });
    });

    slideHtmlList.push({
      id: "cat-2-intro",
      type: "category",
      sectionLabel: "Category II · 14–18 yrs",
      drawerLabel: "Category II (14–18 yrs) · Intro",
      html: `<section class="category-scene">
        <div class="cat-numeral-box"><div class="cat-numeral">02</div><div class="cat-numeral-label">Category</div></div>
        <div class="cat-body">
          <div class="cat-eyebrow">${escapeHtml(m.cat2Eyebrow)}</div>
          <h2 class="cat-heading">${escapeHtml(m.cat2Title)}</h2>
          <p class="cat-desc">${escapeHtml(m.cat2Desc || `Independent student cinema from our senior group reflecting personal perspectives on "${m.themeEn || "My Purpose"}".`)}</p>
          <div class="cat-stats-row">
            <div class="cat-stat-item"><span class="cat-stat-lbl">Participant Age</span><span class="cat-stat-val">14–18 yrs</span></div>
            <div class="cat-stat-item"><span class="cat-stat-lbl">Runtime &amp; Format</span><span class="cat-stat-val">Up to 3 min · Phone or Tablet</span></div>
            <div class="cat-stat-item"><span class="cat-stat-lbl">Official Selection</span><span class="cat-stat-val">${cat2.length}</span></div>
          </div>
        </div>
      </section>`
    });

    cat2.forEach((f, idx) => {
      slideHtmlList.push({
        id: `film-${f.id || `c2_${idx}`}`,
        type: "film",
        categoryKey: "cat2",
        sectionLabel: "Category II · Films",
        drawerLabel: `Cat II · ${f.filmTitle || f.title || `Film #${idx + 1}`}`,
        html: renderFilmFallback(f, idx, cat2.length, "Category II · Senior · 14–18 yrs")
      });
    });

    slideHtmlList.push({
      id: "nominations-summary",
      type: "nomination-group",
      sectionLabel: "Nominations & Laureates",
      drawerLabel: "Nominations & Laureates",
      html: `<section class="nominations-scene">
        <div class="nom-header">
          <div><div class="nom-eyebrow">${escapeHtml(m.editionYear)} Awards</div><h2 class="nom-heading">Nominations &amp; Laureates</h2></div>
          <div class="nom-subtitle">Jury-recognized selections and official nominees</div>
        </div>
        <div class="nom-grid">
          ${(winners.length ? winners : eligible.slice(0, 6)).map((w, idx) => `
            <article class="nom-card ${winners.length ? "is-winner" : ""}">
              <div class="nom-award-row"><span>${escapeHtml(translateAwardEnglish(w.awardTitle, w.juryPlace) || (winners.length ? `Laureate #${idx + 1}` : `Nominee · ${pad(idx + 1)}`))}</span><span>${escapeHtml(translateCategoryEnglish(w.category, w.age))}</span></div>
              <div class="nom-film-title">“${escapeHtml(w.filmTitle || w.title || "Untitled Film")}”</div>
              <div class="nom-film-author">${escapeHtml(resolveDirectorName(w) || "Student Filmmaker")}</div>
            </article>
          `).join("") || `<div class="nom-card"><div class="nom-film-title">Laureates are announced live during the ceremony.</div></div>`}
        </div>
      </section>`
    });

    slideHtmlList.push({
      id: "outro",
      type: "outro",
      sectionLabel: "Closing · Audience Voting QR",
      drawerLabel: "Outro · Audience Voting QR",
      html: `<section class="outro-scene" ${m.showOutroQr !== false ? "" : 'style="grid-template-columns:1fr;"'}>
        <div class="outro-text-col">
          <div class="outro-eyebrow">${escapeHtml(m.outroEyebrow)}</div>
          <h2 class="outro-heading">${escapeHtml(m.outroHeading)}</h2>
          <p class="outro-body">${escapeHtml(m.outroBody)}</p>
          <div class="outro-url-box"><span class="outro-url-label">Audience Voting</span><span class="outro-url-val">${escapeHtml(m.votingDisplayUrl)}</span></div>
          <div class="outro-credits">${escapeHtml(m.outroCredits || `${m.organizer} · ${m.festivalName} ${m.editionYear}`)}</div>
        </div>
        ${m.showOutroQr !== false ? `<div class="outro-qr-col"><div class="outro-qr-frame">${buildQrSvgMarkup(m.votingUrl, "#09140E")}</div><div class="outro-qr-caption">${escapeHtml(m.outroQrCaption)}</div></div>` : ""}
      </section>`
    });

    return slideHtmlList;
  }

  function filterSlidesByScene(slides, sceneFilter) {
    const key = String(sceneFilter || "all").trim();
    if (!key || key === "all") return slides;
    if (key === "intro") return slides.filter((s) => s.id === "intro" || s.type === "intro");
    if (key === "cat1") return slides.filter((s) => s.id === "cat-1-intro");
    if (key === "cat2") return slides.filter((s) => s.id === "cat-2-intro");
    if (key === "all-films") return slides.filter((s) => s.type === "film" || String(s.id || "").startsWith("film-"));
    if (key === "noms") {
      return slides.filter((s) =>
        s.type === "nominations-intro" ||
        s.type === "nomination-group" ||
        String(s.id || "").startsWith("nominations-")
      );
    }
    if (key === "outro") return slides.filter((s) => s.id === "outro" || s.type === "outro");
    if (key === "selected-film") {
      const firstFilm = slides.find((s) => s.type === "film" || String(s.id || "").startsWith("film-"));
      return firstFilm ? [firstFilm] : slides.slice(0, 1);
    }
    if (key.startsWith("film:")) {
      const filmId = key.slice(5);
      const match = slides.find((s) => s.id === `film-${filmId}`);
      if (match) return [match];
      const firstFilm = slides.find((s) => s.type === "film" || String(s.id || "").startsWith("film-"));
      return firstFilm ? [firstFilm] : slides.slice(0, 1);
    }
    return slides;
  }

  const H2HExport = {
    async preloadLogos() {
      const alreadyLoadedReal =
        logoCache.preloaded &&
        logoCache.transparent !== FALLBACK_TRANSPARENT_LOGO_DATA_URI &&
        logoCache.whiteBadge !== FALLBACK_WHITE_BADGE_LOGO_DATA_URI;
      if (alreadyLoadedReal) return logoCache;
      const [tData, wData] = await Promise.all([
        fetchAsDataUri(TRANSPARENT_LOGO_CANDIDATES),
        fetchAsDataUri(WHITE_BADGE_LOGO_CANDIDATES)
      ]);
      if (tData && tData.startsWith("data:image/")) logoCache.transparent = tData;
      if (wData && wData.startsWith("data:image/")) logoCache.whiteBadge = wData;
      logoCache.preloaded = true;
      return logoCache;
    },

    getEmbeddedLogos() {
      return {
        transparent: logoCache.transparent,
        whiteBadge: logoCache.whiteBadge
      };
    },

    /**
     * Build unified, normalized broadcast payload
     */
    buildGraphicsPayload(nominations = [], nowPlaying = null, nextFilm = null, votesData = {}, ceremonyMeta = null) {
      const normalizedMeta = ceremonyMeta ? normalizeMetaEnglishOnly(ceremonyMeta) : null;
      const now = nowPlaying ? {
        id: nowPlaying.id || "",
        title: nowPlaying.filmTitle || nowPlaying.title || "",
        director: resolveDirectorName(nowPlaying),
        country: translateLocationEnglish(nowPlaying.country || nowPlaying.location || "Lithuania"),
        duration: nowPlaying.duration || (nowPlaying.videoDurationSeconds ? `${nowPlaying.videoDurationSeconds}s` : ""),
        category: translateCategoryEnglish(nowPlaying.category || "Competition Programme", nowPlaying.age),
        synopsis: nowPlaying.synopsis || "",
        awardTitle: translateAwardEnglish(nowPlaying.awardTitle || "", nowPlaying.juryPlace),
        sponsorName: nowPlaying.sponsorName || "",
        sponsorLogoUrl: nowPlaying.sponsorLogoUrl || "",
        sponsorInfo: nowPlaying.sponsorInfo || "",
        status: "ON_AIR"
      } : null;

      const next = nextFilm ? {
        id: nextFilm.id || "",
        title: nextFilm.filmTitle || nextFilm.title || "",
        director: resolveDirectorName(nextFilm),
        country: translateLocationEnglish(nextFilm.country || nextFilm.location || "Lithuania"),
        duration: nextFilm.duration || (nextFilm.videoDurationSeconds ? `${nextFilm.videoDurationSeconds}s` : ""),
        category: translateCategoryEnglish(nextFilm.category || "Competition Programme", nextFilm.age),
        status: "UP_NEXT"
      } : null;

      const normNominations = (nominations || []).map((nom) => {
        const nomTitle = coerceEnglishText(nom.title || nom.name || "", "Official Selection");
        const nomCat = translateCategoryEnglish(nom.category || nom.title || nom.name || "Competition Programme");
        return {
          id: nom.id || nomTitle || "nomination",
          title: nomTitle,
          category: nomCat,
          films: (nom.films || []).map((f) => ({
            id: f.id || "",
            title: f.filmTitle || f.title || "",
            director: resolveDirectorName(f),
            country: translateLocationEnglish(f.country || f.location || "Lithuania"),
            duration: f.duration || (f.videoDurationSeconds ? `${f.videoDurationSeconds}s` : ""),
            category: translateCategoryEnglish(f.category || nomCat, f.age),
            votes: (votesData && votesData[f.id] !== undefined) ? votesData[f.id] : (f.votesCount || f.votes || 0),
            sponsorName: f.sponsorName || "",
            sponsorLogoUrl: f.sponsorLogoUrl || ""
          }))
        };
      });

      return {
        meta: {
          festival: "Ąžuolynas International Students Film Festival",
          exportedAt: new Date().toISOString(),
          version: "3.0.0",
          edition: (normalizedMeta && normalizedMeta.editionYear) ? String(normalizedMeta.editionYear) : "2027",
          format: "H2H_BROADCAST_GRAPHICS"
        },
        nowPlaying: now,
        nextFilm: next,
        nominations: normNominations,
        ceremonyMeta: normalizedMeta
      };
    },

    downloadJSON(rawPayload, filename = "aisff-broadcast-graphics.json") {
      let payload = rawPayload;
      if (!rawPayload.meta) {
        payload = this.buildGraphicsPayload(rawPayload.nominations, rawPayload.nowPlaying, rawPayload.nextFilm, {}, rawPayload.ceremonyMeta);
      }
      const jsonStr = JSON.stringify(payload, null, 2);
      this.triggerDownload(jsonStr, filename, "application/json");
    },

    downloadCSV(rawPayload, filename = "aisff-broadcast-rundown.csv") {
      let payload = rawPayload;
      if (!rawPayload.meta) {
        payload = this.buildGraphicsPayload(rawPayload.nominations, rawPayload.nowPlaying, rawPayload.nextFilm, {}, rawPayload.ceremonyMeta);
      }

      const rows = [];
      rows.push(["SECTION", "CATEGORY", "FILM_TITLE", "DIRECTOR", "COUNTRY", "DURATION", "VOTES", "SPONSOR", "STATUS"]);

      if (payload.nowPlaying) {
        const p = payload.nowPlaying;
        rows.push(["NOW_PLAYING", p.category, p.title, p.director, p.country, p.duration || "-", "-", p.sponsorName || "-", "ON_AIR"]);
      }
      if (payload.nextFilm) {
        const n = payload.nextFilm;
        rows.push(["NEXT_UP", n.category, n.title, n.director, n.country, n.duration || "-", "-", "-", "UP_NEXT"]);
      }

      (payload.nominations || []).forEach((nom) => {
        (nom.films || []).forEach((film) => {
          rows.push([
            "NOMINEE",
            nom.title,
            film.title,
            film.director,
            film.country,
            film.duration || "-",
            film.votes,
            film.sponsorName || "-",
            "NOMINATED"
          ]);
        });
      });

      const csvContent = "\uFEFF" + rows.map((r) => r.map((val) => `"${String(val || "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
      this.triggerDownload(csvContent, filename, "text/csv;charset=utf-8;");
    },

    /**
     * Generate standalone self-contained 1080p HTML for OBS Browser Source (Lower Third)
     */
    generateOBSHtml(rawPayload) {
      let payload = rawPayload;
      if (!rawPayload || !rawPayload.meta) {
        payload = this.buildGraphicsPayload(
          rawPayload ? rawPayload.nominations : [],
          rawPayload ? rawPayload.nowPlaying : null,
          rawPayload ? rawPayload.nextFilm : null,
          {},
          rawPayload ? rawPayload.ceremonyMeta : null
        );
      }

      const np = payload.nowPlaying || {
        title: "AISFF CEREMONY",
        director: "Live Broadcast",
        category: "Ceremony",
        country: "Lithuania"
      };

      const next = payload.nextFilm;
      const cm = payload.ceremonyMeta || {};
      const accent = sanitizeHex(cm.accentColor, "#C2AA7E");
      const bg = sanitizeHex(cm.bgColor, "#09140E");
      const surf = sanitizeHex(cm.surfaceColor, "#102218");
      const editionYear = (cm.editionYear || (payload.meta && payload.meta.edition) || "2027");
      const organizerText = cm.organizer || "Kaunas International Gymnasium";
      const sponsorLogo = safeUrl(np.sponsorLogoUrl || cm.defaultSponsorLogoUrl || "");
      const sponsorName = String(np.sponsorName || cm.defaultSponsorName || "").trim();
      const showObsLogo = cm.showObsLogo !== false;
      const whiteLogoSrc = (cm.embeddedWhiteBadgeLogoSrc && safeUrl(cm.embeddedWhiteBadgeLogoSrc)) || logoCache.whiteBadge;
      const scaleAttr = ["cinema", "compact", "standard"].includes(cm.typographyScale) ? cm.typographyScale : "standard";
      const animAttr = ["sweep", "fade", "none"].includes(cm.animationStyle) ? cm.animationStyle : "sweep";

      return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=1920, height=1080, initial-scale=1.0">
  <title>AISFF ${escapeHtml(editionYear)} — Broadcast Lower Third & H2H Graphic</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,600;12..96,700;12..96,800&family=Schibsted+Grotesk:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: ${bg};
      --surf: ${surf};
      --oak: ${accent};
      --moss: #234632;
      --paper: #DDE3D0;
      --muted: #9FB09D;
      --plate-title: 38px;
      --plate-meta: 15px;
    }
    body[data-scale="cinema"] { --plate-title: 46px; --plate-meta: 17px; }
    body[data-scale="compact"] { --plate-title: 30px; --plate-meta: 13.5px; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 1920px;
      height: 1080px;
      background: transparent;
      overflow: hidden;
      font-family: 'Schibsted Grotesk', system-ui, sans-serif;
      color: var(--paper);
    }
    .obs-canvas {
      position: relative;
      width: 1920px;
      height: 1080px;
      pointer-events: none;
    }
    .lower-third-card {
      position: absolute;
      left: 96px;
      bottom: 84px;
      min-width: 720px;
      max-width: 1120px;
      background: linear-gradient(180deg, rgba(9, 20, 14, 0.96) 0%, rgba(6, 13, 9, 0.98) 100%);
      border: 1px solid rgba(194, 170, 126, 0.22);
      border-top: 2px solid var(--oak);
      border-radius: 3px;
      padding: 24px 32px;
      box-shadow: 0 20px 52px rgba(0, 0, 0, 0.45);
      animation: slideInUp 0.6s cubic-bezier(0.16, 1, 0.3, 1) forwards;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    body[data-anim="fade"] .lower-third-card { animation: fadeOnly 0.45s ease forwards; }
    body[data-anim="none"] .lower-third-card { animation: none !important; }
    .top-strip {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      border-bottom: 1px solid rgba(194, 170, 126, 0.22);
      padding-bottom: 10px;
    }
    .live-label {
      color: var(--oak);
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.16em;
      text-transform: uppercase;
    }
    .festival-name {
      font-size: 13px;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--muted);
      font-weight: 600;
    }
    .plate-body {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 24px;
    }
    .plate-lead {
      display: flex;
      align-items: center;
      gap: 18px;
      min-width: 0;
      flex: 1;
    }
    .plate-logo-frame {
      background: #FFFFFF;
      border-radius: 3px;
      padding: 6px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .plate-logo-frame img {
      width: 50px;
      height: 50px;
      object-fit: contain;
      display: block;
    }
    .plate-main {
      display: flex;
      flex-direction: column;
      gap: 6px;
      min-width: 0;
    }
    .film-title {
      font-family: 'Bricolage Grotesque', system-ui, sans-serif;
      font-size: var(--plate-title);
      font-weight: 800;
      color: var(--paper);
      letter-spacing: -0.025em;
      line-height: 1.1;
    }
    .film-meta {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;
      font-size: var(--plate-meta);
      color: var(--muted);
      font-weight: 500;
      font-variant-numeric: tabular-nums;
    }
    .film-meta-sep { color: var(--oak); }
    .film-category { color: var(--oak); font-weight: 700; }
    .plate-sponsor {
      display: inline-flex;
      align-items: center;
      gap: 12px;
      border-left: 1px solid rgba(194, 170, 126, 0.24);
      padding-left: 18px;
      flex-shrink: 0;
    }
    .plate-sponsor-logo {
      background: #FFFFFF;
      border-radius: 3px;
      padding: 4px 6px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .plate-sponsor-logo img {
      max-height: 36px;
      max-width: 96px;
      object-fit: contain;
      display: block;
    }
    .plate-sponsor-name {
      font-size: 13px;
      font-weight: 700;
      color: var(--paper);
    }
    .up-next-row {
      margin-top: 2px;
      padding-top: 10px;
      border-top: 1px solid rgba(194, 170, 126, 0.18);
      display: flex;
      align-items: center;
      gap: 12px;
      font-size: 14px;
    }
    .up-next-label {
      color: var(--oak);
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      font-size: 11px;
    }
    .up-next-title { color: var(--paper); font-weight: 600; }
    .up-next-director { color: var(--muted); }
    .top-right-bug {
      position: absolute;
      right: 96px;
      top: 64px;
      background: rgba(9, 20, 14, 0.96);
      border: 1px solid rgba(194, 170, 126, 0.22);
      border-top: 2px solid var(--oak);
      border-radius: 3px;
      padding: 8px 14px;
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .bug-logo-frame {
      background: #FFFFFF;
      border-radius: 3px;
      padding: 3px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .bug-logo-frame img {
      width: 24px;
      height: 24px;
      object-fit: contain;
      display: block;
    }
    .bug-title {
      font-family: 'Bricolage Grotesque', system-ui, sans-serif;
      font-size: 14px;
      font-weight: 800;
      color: var(--paper);
      letter-spacing: 0.12em;
      text-transform: uppercase;
    }
    .bug-year {
      font-variant-numeric: tabular-nums;
      font-size: 12px;
      color: var(--oak);
      font-weight: 700;
    }
    @keyframes slideInUp { from { transform: translateY(32px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
    @keyframes fadeOnly { from { opacity: 0; } to { opacity: 1; } }
    @media (prefers-reduced-motion: reduce) {
      .lower-third-card { animation: none !important; }
    }
  </style>
</head>
<body data-scale="${escapeHtml(scaleAttr)}" data-anim="${escapeHtml(animAttr)}">
  <div class="obs-canvas">
    <div class="top-right-bug">
      ${showObsLogo ? `<div class="bug-logo-frame"><img src="${escapeHtml(whiteLogoSrc)}" alt="AISFF Logo" width="24" height="24"></div>` : ""}
      <div class="bug-title">AISFF</div>
      <div class="bug-year">${escapeHtml(editionYear)}</div>
    </div>

    <div class="lower-third-card" id="lowerThirdPlate">
      <div class="top-strip">
        <div class="live-label">LIVE ON AIR</div>
        <div class="festival-name">${escapeHtml(organizerText)}</div>
      </div>

      <div class="plate-body">
        <div class="plate-lead">
          ${showObsLogo ? `<div class="plate-logo-frame"><img src="${escapeHtml(whiteLogoSrc)}" alt="AISFF Emblem" width="50" height="50"></div>` : ""}
          <div class="plate-main">
            <div class="film-title" id="dispTitle">${escapeHtml(np.title)}</div>
            <div class="film-meta">
              <span id="dispDirector">Director: ${escapeHtml(np.director)}</span>
              <span class="film-meta-sep">&middot;</span>
              <span id="dispCategory" class="film-category">${escapeHtml(np.category)}</span>
              <span class="film-meta-sep">&middot;</span>
              <span id="dispCountry">${escapeHtml(np.country)}</span>
            </div>
          </div>
        </div>
        ${(sponsorLogo || sponsorName) ? `
        <div class="plate-sponsor" id="dispSponsorBox">
          ${sponsorLogo ? `<span class="plate-sponsor-logo"><img src="${escapeHtml(sponsorLogo)}" alt="${escapeHtml(sponsorName || "Sponsor")}"></span>` : ""}
          ${sponsorName ? `<span class="plate-sponsor-name">${escapeHtml(sponsorName)}</span>` : ""}
        </div>` : ""}
      </div>

      ${next ? `
      <div class="up-next-row" id="dispNextRow">
        <span class="up-next-label">Up Next:</span>
        <span class="up-next-title" id="dispNextTitle">${escapeHtml(next.title)}</span>
        <span class="up-next-director" id="dispNextDir">(${escapeHtml(next.director)})</span>
      </div>` : ""}
    </div>
  </div>

  <script>
    (function () {
      if (!/^https?:/.test(window.location.protocol)) return;
      var pollTimer = null;
      async function pollOverlay() {
        try {
          var res = await fetch('/api/broadcast/overlay');
          var ct = (res.headers.get('content-type') || '').toLowerCase();
          if (!res.ok || !ct.includes('application/json')) {
            if ((res.status === 404 || res.status === 405 || !ct.includes('application/json')) && pollTimer) {
              clearInterval(pollTimer);
              pollTimer = null;
            }
            return;
          }
          var data = await res.json();
          if (data.nowPlaying && data.nowPlaying.title) {
            var t = document.getElementById('dispTitle');
            var d = document.getElementById('dispDirector');
            var c = document.getElementById('dispCategory');
            var k = document.getElementById('dispCountry');
            if (t) t.textContent = data.nowPlaying.title;
            if (d) d.textContent = 'Director: ' + (data.nowPlaying.director || 'Student Filmmaker');
            if (c) c.textContent = data.nowPlaying.category || 'Official Selection';
            if (k) k.textContent = data.nowPlaying.country || 'Lithuania';
          }
          if (data.nextFilm && data.nextFilm.title) {
            var nt = document.getElementById('dispNextTitle');
            var nd = document.getElementById('dispNextDir');
            if (nt) nt.textContent = data.nextFilm.title;
            if (nd) nd.textContent = '(' + (data.nextFilm.director || '') + ')';
          }
        } catch (e) {}
      }
      pollTimer = setInterval(pollOverlay, 5000);
    })();
  </script>
</body>
</html>`;
    },

    /**
     * Generate standalone self-contained Live Voting Leaderboard Overlay HTML with embedded Base64 logo
     */
    generateLeaderboardHtml(rawPayload = {}) {
      let payload = rawPayload;
      if (!rawPayload || !rawPayload.meta) {
        payload = this.buildGraphicsPayload(
          rawPayload ? rawPayload.nominations : [],
          rawPayload ? rawPayload.nowPlaying : null,
          rawPayload ? rawPayload.nextFilm : null,
          {},
          rawPayload ? rawPayload.ceremonyMeta : null
        );
      }

      const cm = payload.ceremonyMeta || {};
      const accent = sanitizeHex(cm.accentColor, "#C2AA7E");
      const bg = sanitizeHex(cm.bgColor, "#09140E");
      const surf = sanitizeHex(cm.surfaceColor, "#102218");
      const editionYear = (cm.editionYear || (payload.meta && payload.meta.edition) || "2027");
      const whiteLogoSrc = (cm.embeddedWhiteBadgeLogoSrc && safeUrl(cm.embeddedWhiteBadgeLogoSrc)) || logoCache.whiteBadge;
      const votingDisplay = cm.votingDisplayUrl || VOTING_DISPLAY_URL;
      const organizerText = cm.organizer || "Kaunas International Gymnasium · AISFF";
      const scaleAttr = ["cinema", "compact", "standard"].includes(cm.typographyScale) ? cm.typographyScale : "standard";
      const animAttr = ["sweep", "fade", "none"].includes(cm.animationStyle) ? cm.animationStyle : "sweep";

      const allNomineeFilms = [];
      (payload.nominations || []).forEach((nom) => {
        (nom.films || []).forEach((f) => {
          allNomineeFilms.push({
            ...f,
            category: f.category || nom.category || nom.title || "Official Selection"
          });
        });
      });

      const snapshotTop4 = [...allNomineeFilms]
        .sort((a, b) => Number(b.votes || 0) - Number(a.votes || 0))
        .slice(0, 4);
      const totalVotes = allNomineeFilms.reduce((sum, f) => sum + Number(f.votes || 0), 0);

      const snapshotRowsHtml = snapshotTop4.length
        ? snapshotTop4.map((film, idx) => {
            const votes = Number(film.votes || 0);
            const pct = totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0;
            const isLeader = idx === 0 && votes > 0;
            return `<div class="leaderboard-row ${isLeader ? "leader" : ""}">
              <div class="row-rank">#${idx + 1}</div>
              <div class="row-info">
                <div class="row-title-row">
                  <span class="row-title">“${escapeHtml(film.title || "Untitled Film")}”</span>
                  <span class="row-author">${escapeHtml(film.director || "Student Filmmaker")}</span>
                </div>
                <div class="row-progress-container"><div class="row-progress-bar" style="width:${pct}%;"></div></div>
              </div>
              <div class="row-votes-box"><div class="row-votes-num">${votes}</div><div class="row-votes-percent">${pct}%</div></div>
            </div>`;
          }).join("")
        : `<div style="text-align:center; padding:18px; color:var(--muted);">Awaiting live voting standings...</div>`;

      return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>AISFF ${escapeHtml(editionYear)} — Live Voting Leaderboard Overlay</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,600;12..96,700;12..96,800&family=Schibsted+Grotesk:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>
    :root { --bg: ${bg}; --surf: ${surf}; --surf-elevated: #142B1E; --oak: ${accent}; --moss: #234632; --paper: #DDE3D0; --muted: #9FB09D; --lb-title: 1.42rem; }
    body[data-scale="cinema"] { --lb-title: 1.65rem; }
    body[data-scale="compact"] { --lb-title: 1.2rem; }
    * { box-sizing: border-box; margin: 0; padding: 0; pointer-events: none !important; user-select: none; }
    body { background: transparent; color: var(--paper); font-family: 'Schibsted Grotesk', system-ui, sans-serif; width: 100vw; height: 100vh; overflow: hidden; display: flex; flex-direction: column; justify-content: flex-end; padding: 28px 34px; }
    .overlay-banner-wrapper { position: relative; background: linear-gradient(180deg, rgba(9, 20, 14, 0.96) 0%, rgba(6, 13, 9, 0.98) 100%); border: 1px solid rgba(194, 170, 126, 0.22); border-top: 2px solid var(--oak); border-radius: 3px; padding: 22px 28px 18px; max-width: 1060px; width: 100%; margin: 0 auto; animation: slideInUp 0.45s cubic-bezier(0.16, 1, 0.3, 1); }
    body[data-anim="none"] .overlay-banner-wrapper, body[data-anim="none"] .leaderboard-row { animation: none !important; }
    .overlay-top-header { display: flex; justify-content: space-between; align-items: center; gap: 16px; margin-bottom: 14px; border-bottom: 1px solid rgba(194, 170, 126, 0.22); padding-bottom: 14px; }
    .overlay-brand { display: flex; align-items: center; gap: 16px; }
    .overlay-logo-frame { background: #FFFFFF; border-radius: 3px; padding: 6px 8px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .overlay-logo-frame img { width: 42px; height: 42px; object-fit: contain; display: block; }
    .overlay-kicker { font-size: 0.68rem; font-weight: 600; letter-spacing: 0.14em; text-transform: uppercase; color: var(--oak); display: block; margin-bottom: 2px; }
    .overlay-title { font-family: 'Bricolage Grotesque', system-ui, sans-serif; font-size: var(--lb-title); font-weight: 800; color: var(--paper); line-height: 1.12; }
    .overlay-status-cluster { display: flex; align-items: center; gap: 16px; }
    .overlay-live-label { font-size: 0.72rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.14em; color: var(--oak); padding-right: 16px; border-right: 1px solid rgba(194, 170, 126, 0.25); }
    .overlay-total-box { display: flex; flex-direction: column; align-items: flex-end; }
    .overlay-total-label { font-size: 0.64rem; text-transform: uppercase; letter-spacing: 0.12em; color: var(--muted); font-weight: 600; }
    .overlay-total-value { font-family: 'Bricolage Grotesque', system-ui, sans-serif; font-size: 1.5rem; font-weight: 800; color: var(--paper); line-height: 1.05; font-variant-numeric: tabular-nums; }
    .leaderboard-items { display: flex; flex-direction: column; gap: 2px; }
    .leaderboard-row { display: flex; align-items: center; gap: 16px; background: transparent; border-bottom: 1px solid rgba(194, 170, 126, 0.14); padding: 10px 4px; }
    .leaderboard-row:last-child { border-bottom: none; }
    .leaderboard-row.leader .row-rank { color: var(--oak); }
    .row-rank { font-family: 'Bricolage Grotesque', system-ui, sans-serif; font-variant-numeric: tabular-nums; font-size: 1rem; font-weight: 700; width: 32px; text-align: left; color: var(--muted); }
    .row-info { flex: 1; min-width: 0; }
    .row-title-row { display: flex; align-items: baseline; flex-wrap: wrap; gap: 6px 10px; margin-bottom: 6px; }
    .row-title { font-family: 'Bricolage Grotesque', system-ui, sans-serif; font-weight: 700; font-size: 0.98rem; color: var(--paper); }
    .row-author { font-size: 0.78rem; color: var(--muted); }
    .row-progress-container { height: 3px; background: rgba(255, 255, 255, 0.08); border-radius: 1px; overflow: hidden; }
    .row-progress-bar { height: 100%; background: var(--oak); border-radius: 1px; transition: width 0.18s ease-out; }
    .row-votes-box { min-width: 78px; text-align: right; }
    .row-votes-num { font-family: 'Bricolage Grotesque', system-ui, sans-serif; font-size: 1.12rem; font-weight: 700; color: var(--paper); font-variant-numeric: tabular-nums; }
    .row-votes-percent { font-size: 0.72rem; color: var(--muted); font-variant-numeric: tabular-nums; }
    .overlay-footer-row { display: flex; justify-content: space-between; align-items: center; margin-top: 12px; padding-top: 10px; border-top: 1px solid rgba(194, 170, 126, 0.22); font-size: 0.76rem; color: var(--muted); }
    .overlay-footer-row strong { color: var(--oak); }
    @keyframes slideInUp { from { transform: translateY(24px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
    @media (prefers-reduced-motion: reduce) { .overlay-banner-wrapper, .row-progress-bar { animation: none; transition: none; } }
  </style>
</head>
<body data-scale="${escapeHtml(scaleAttr)}" data-anim="${escapeHtml(animAttr)}">
  <div class="overlay-banner-wrapper">
    <div class="overlay-top-header">
      <div class="overlay-brand">
        <div class="overlay-logo-frame"><img src="${escapeHtml(whiteLogoSrc)}" alt="AISFF Logo" width="42" height="42"></div>
        <div>
          <span class="overlay-kicker">Ąžuolynas International Students Film Festival</span>
          <div class="overlay-title">Live Broadcast Results</div>
        </div>
      </div>
      <div class="overlay-status-cluster">
        <span class="overlay-live-label">Live On Air</span>
        <div class="overlay-total-box"><span class="overlay-total-label">Total Votes</span><span class="overlay-total-value" id="lbTotalVotes">${totalVotes}</span></div>
      </div>
    </div>
    <div class="leaderboard-items" id="lbRows">${snapshotRowsHtml}</div>
    <div class="overlay-footer-row">
      <span>Vote on your device: <strong>${escapeHtml(votingDisplay)}</strong></span>
      <span>${escapeHtml(organizerText)}</span>
    </div>
  </div>
</body>
</html>`;
    },

    /**
     * Generate standalone self-contained Ceremony Presentation HTML (Full Deck OR Individual Scene)
     */
    generateCeremonyHtml(rawPayload = {}, options = {}) {
      const payload = rawPayload || {};
      const opts = options || {};
      const films = Array.isArray(payload.films) ? payload.films : [];
      const rawMeta = normalizeMetaEnglishOnly({ ...(payload.ceremonyMeta || payload.festivalMeta || {}) });

      if (!rawMeta.embeddedTransparentLogoSrc) {
        rawMeta.embeddedTransparentLogoSrc = logoCache.transparent;
      }
      if (!rawMeta.embeddedWhiteBadgeLogoSrc) {
        rawMeta.embeddedWhiteBadgeLogoSrc = logoCache.whiteBadge;
      }

      const accent = sanitizeHex(rawMeta.accentColor, "#C2AA7E");
      const surf = sanitizeHex(rawMeta.surfaceColor, "#102218");
      const bg = sanitizeHex(rawMeta.bgColor, "#09140E");
      const editionYear = escapeHtml(rawMeta.editionYear || "2027");
      const votingUrl = rawMeta.votingUrl || VOTING_URL;
      const qrSvg = buildQrSvgMarkup(votingUrl, "#09140E");
      const scaleAttr = ["cinema", "compact", "standard"].includes(rawMeta.typographyScale) ? rawMeta.typographyScale : "standard";
      const animAttr = ["sweep", "fade", "none"].includes(rawMeta.animationStyle) ? rawMeta.animationStyle : "sweep";

      let preparedSlides = [];
      if (window.FestivalCeremony && typeof window.FestivalCeremony.buildCeremonySlides === "function") {
        const slides = window.FestivalCeremony.buildCeremonySlides({ films, festivalMeta: rawMeta });
        preparedSlides = slides.map((s) => {
          let html = window.FestivalCeremony.renderSlideMarkup(s);
          if (s.type === "outro") {
            html = html.replace(
              /<div id="outroQrContainer"[^>]*><\/div>/,
              `<div id="outroQrContainer" style="width:220px; height:220px; display:flex; align-items:center; justify-content:center;">${qrSvg}</div>`
            );
          }
          return {
            id: s.id,
            type: s.type,
            sectionLabel: s.sectionLabel || "Ceremony",
            drawerLabel: s.drawerLabel || s.sectionLabel || s.id,
            html
          };
        });
      } else {
        preparedSlides = buildCeremonySlidesFallback(films, rawMeta);
      }

      const sceneFilter = opts.sceneFilter || payload.sceneFilter || "all";
      const filteredSlides = filterSlidesByScene(preparedSlides, sceneFilter);
      const isSinglePlate = opts.obsClean === true || filteredSlides.length === 1;

      const bgUrlSafe = safeUrl(rawMeta.bgImageUrl || "");
      const bgLayerCss = bgUrlSafe
        ? `linear-gradient(180deg, rgba(6, 13, 9, 0.84) 0%, rgba(9, 20, 14, 0.9) 100%), url("${bgUrlSafe.replace(/["'()\\]/g, "")}")`
        : "none";

      const firstSlide = filteredSlides[0] || { sectionLabel: "Ceremony", html: "" };
      const slidesJson = serializeForInlineScript(filteredSlides);
      const bodyClassAttr = isSinglePlate ? ' class="obs-clean single-plate"' : "";

      return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>AISFF ${editionYear} — ${escapeHtml(firstSlide.sectionLabel || "Ceremony Presentation")}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,600;12..96,700;12..96,800&family=Schibsted+Grotesk:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: ${bg};
      --bg-deep: #060D09;
      --surf: ${surf};
      --surf-elevated: #142B1E;
      --moss: #234632;
      --leaf: #7FA67E;
      --oak: ${accent};
      --bark: #8C6E49;
      --paper: #DDE3D0;
      --muted: #9FB09D;
      --sage: #AEBD9F;
      --font-display: 'Bricolage Grotesque', system-ui, sans-serif;
      --font-ui: 'Schibsted Grotesk', system-ui, sans-serif;
      --type-intro-title: clamp(2.8rem, 6vw, 5.1rem);
      --type-intro-sub: clamp(1.15rem, 2.2vw, 1.8rem);
      --type-intro-theme: clamp(1.25rem, 2.5vw, 2rem);
      --type-cat-num: clamp(4.5rem, 9vw, 7.5rem);
      --type-cat-heading: clamp(2.1rem, 4.2vw, 3.6rem);
      --type-film-title: clamp(2rem, 3.8vw, 3.4rem);
      --type-film-dir: clamp(1.15rem, 1.9vw, 1.55rem);
      --type-nom-heading: clamp(1.7rem, 3vw, 2.5rem);
      --type-outro-heading: clamp(2rem, 4vw, 3.3rem);
    }
    body[data-scale="cinema"] {
      --type-intro-title: clamp(3.3rem, 7.2vw, 6.2rem);
      --type-intro-sub: clamp(1.3rem, 2.5vw, 2.1rem);
      --type-intro-theme: clamp(1.45rem, 2.9vw, 2.35rem);
      --type-cat-num: clamp(5.2rem, 10vw, 8.6rem);
      --type-cat-heading: clamp(2.4rem, 4.8vw, 4.2rem);
      --type-film-title: clamp(2.35rem, 4.5vw, 4.1rem);
      --type-film-dir: clamp(1.3rem, 2.2vw, 1.8rem);
      --type-nom-heading: clamp(2rem, 3.5vw, 3rem);
      --type-outro-heading: clamp(2.3rem, 4.5vw, 3.85rem);
    }
    body[data-scale="compact"] {
      --type-intro-title: clamp(2.2rem, 4.6vw, 3.8rem);
      --type-intro-sub: clamp(1rem, 1.8vw, 1.45rem);
      --type-intro-theme: clamp(1.1rem, 2vw, 1.65rem);
      --type-cat-num: clamp(3.5rem, 7vw, 5.8rem);
      --type-cat-heading: clamp(1.75rem, 3.2vw, 2.8rem);
      --type-film-title: clamp(1.7rem, 3vw, 2.65rem);
      --type-film-dir: clamp(1.05rem, 1.55vw, 1.32rem);
      --type-nom-heading: clamp(1.45rem, 2.5vw, 2.1rem);
      --type-outro-heading: clamp(1.65rem, 3.2vw, 2.6rem);
    }
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100%; height: 100%; overflow: hidden;
      background-color: var(--bg); color: var(--paper); font-family: var(--font-ui);
      -webkit-font-smoothing: antialiased;
    }
    body {
      position: relative; display: flex; flex-direction: column;
      background-color: var(--bg);
      background-image: ${bgLayerCss};
      background-size: cover; background-position: center;
    }
    .ceremony-frame-grid { position: fixed; inset: 22px; border: 1px solid rgba(194, 170, 126, 0.2); pointer-events: none; z-index: 1; }
    .ceremony-top-bar { position: relative; z-index: 5; display: flex; justify-content: space-between; align-items: center; padding: 36px 56px 14px; font-size: 0.78rem; letter-spacing: 0.14em; text-transform: uppercase; color: var(--muted); }
    .ceremony-top-left { display: flex; align-items: center; gap: 14px; font-weight: 700; color: var(--oak); }
    .ceremony-top-divider { width: 24px; height: 1px; background: rgba(194, 170, 126, 0.45); }
    .ceremony-top-right { display: flex; align-items: center; gap: 16px; font-variant-numeric: tabular-nums; color: var(--sage); font-weight: 600; }
    .ceremony-stage { position: relative; z-index: 4; flex: 1; display: flex; align-items: center; justify-content: center; padding: 16px 56px 76px; min-height: 0; }
    .slide-surface { width: 100%; max-width: 1360px; height: 100%; display: flex; align-items: center; justify-content: center; animation: sceneReveal 0.65s cubic-bezier(0.16, 1, 0.3, 1); }
    body[data-anim="fade"] .slide-surface { animation: sceneFadeOnly 0.45s ease both; }
    body[data-anim="none"] .slide-surface, body[data-anim="none"] .intro-logo-wrap, body[data-anim="none"] .intro-rule,
    body[data-anim="none"] .intro-eyebrow, body[data-anim="none"] .intro-title, body[data-anim="none"] .intro-subtitle,
    body[data-anim="none"] .intro-theme-block, body[data-anim="none"] .film-title, body[data-anim="none"] .film-director-line,
    body[data-anim="none"] .film-meta-grid, body[data-anim="none"] .film-sponsor-col, body[data-anim="none"] .cat-numeral-box,
    body[data-anim="none"] .cat-body, body[data-anim="none"] .nom-card, body[data-anim="none"] .outro-text-col,
    body[data-anim="none"] .outro-qr-col { animation: none !important; }
    @keyframes sceneReveal { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: translateY(0); } }
    @keyframes sceneFadeOnly { from { opacity: 0; } to { opacity: 1; } }
    @keyframes itemRise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: translateY(0); } }
    @keyframes introLogoRise { 0% { opacity: 0; transform: scale(0.92) translateY(20px); } 100% { opacity: 1; transform: scale(1) translateY(0); } }
    @keyframes introRuleExpand { from { transform: scaleX(0); opacity: 0; } to { transform: scaleX(1); opacity: 1; } }
    body[data-anim="sweep"] .intro-eyebrow { animation: itemRise 0.55s 0.08s cubic-bezier(0.16, 1, 0.3, 1) both; }
    body[data-anim="sweep"] .intro-title { animation: itemRise 0.6s 0.14s cubic-bezier(0.16, 1, 0.3, 1) both; }
    body[data-anim="sweep"] .intro-subtitle { animation: itemRise 0.6s 0.2s cubic-bezier(0.16, 1, 0.3, 1) both; }
    body[data-anim="sweep"] .intro-theme-block { animation: itemRise 0.65s 0.26s cubic-bezier(0.16, 1, 0.3, 1) both; }
    body[data-anim="sweep"] .cat-numeral-box { animation: itemRise 0.55s 0.06s cubic-bezier(0.16, 1, 0.3, 1) both; }
    body[data-anim="sweep"] .cat-body { animation: itemRise 0.6s 0.14s cubic-bezier(0.16, 1, 0.3, 1) both; }
    body[data-anim="sweep"] .film-title { animation: itemRise 0.55s 0.08s cubic-bezier(0.16, 1, 0.3, 1) both; }
    body[data-anim="sweep"] .film-director-line { animation: itemRise 0.55s 0.14s cubic-bezier(0.16, 1, 0.3, 1) both; }
    body[data-anim="sweep"] .film-meta-grid { animation: itemRise 0.6s 0.2s cubic-bezier(0.16, 1, 0.3, 1) both; }
    body[data-anim="sweep"] .film-sponsor-col { animation: itemRise 0.65s 0.24s cubic-bezier(0.16, 1, 0.3, 1) both; }
    body[data-anim="sweep"] .nom-card { animation: itemRise 0.55s 0.12s cubic-bezier(0.16, 1, 0.3, 1) both; }
    body[data-anim="sweep"] .outro-text-col { animation: itemRise 0.55s 0.08s cubic-bezier(0.16, 1, 0.3, 1) both; }
    body[data-anim="sweep"] .outro-qr-col { animation: itemRise 0.65s 0.18s cubic-bezier(0.16, 1, 0.3, 1) both; }
    .intro-scene { text-align: center; max-width: 1040px; width: 100%; display: flex; flex-direction: column; align-items: center; gap: 18px; }
    .intro-logo-wrap { display: flex; align-items: center; justify-content: center; padding: 6px; animation: introLogoRise 0.9s cubic-bezier(0.16, 1, 0.3, 1); }
    .intro-logo-white-frame { background: #FFFFFF; border-radius: 3px; padding: 14px 20px; display: inline-flex; align-items: center; justify-content: center; box-shadow: 0 12px 32px rgba(0, 0, 0, 0.35); }
    .intro-logo-img { width: clamp(160px, 22vh, 240px); height: auto; object-fit: contain; background: transparent; }
    .intro-eyebrow { font-size: 0.84rem; font-weight: 600; letter-spacing: 0.22em; text-transform: uppercase; color: var(--oak); }
    .intro-title { font-family: var(--font-display); font-size: var(--type-intro-title); font-weight: 800; line-height: 1.02; letter-spacing: -0.03em; color: var(--paper); text-transform: uppercase; }
    .intro-subtitle { font-family: var(--font-display); font-size: var(--type-intro-sub); font-weight: 500; color: var(--sage); }
    .intro-rule { width: 112px; height: 1px; background: var(--oak); transform-origin: center; animation: introRuleExpand 0.8s 0.2s cubic-bezier(0.16, 1, 0.3, 1) both; }
    .intro-theme-block { margin-top: 8px; padding: 16px 38px; border-top: 1px solid rgba(194, 170, 126, 0.45); border-bottom: 1px solid rgba(194, 170, 126, 0.22); background: transparent; }
    .intro-theme-kicker { font-size: 0.72rem; letter-spacing: 0.16em; text-transform: uppercase; color: var(--muted); margin-bottom: 6px; }
    .intro-theme-value { font-family: var(--font-display); font-size: var(--type-intro-theme); font-weight: 700; color: var(--oak); }
    .intro-meta-row { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px 26px; font-size: 0.88rem; color: var(--muted); margin-top: 6px; }
    .category-scene { width: 100%; max-width: 1120px; background: rgba(16, 34, 24, 0.9); border: 1px solid rgba(194, 170, 126, 0.22); border-top: 2px solid var(--oak); border-radius: 3px; padding: clamp(36px, 5vw, 64px); display: grid; grid-template-columns: auto 1fr; gap: clamp(28px, 4vw, 56px); align-items: center; }
    .cat-numeral-box { display: flex; flex-direction: column; align-items: flex-start; padding-right: clamp(20px, 3vw, 44px); border-right: 1px solid rgba(194, 170, 126, 0.32); }
    .cat-numeral { font-family: var(--font-display); font-variant-numeric: tabular-nums; font-size: var(--type-cat-num); font-weight: 800; line-height: 0.9; color: var(--oak); }
    .cat-numeral-label { margin-top: 10px; font-size: 0.74rem; font-weight: 700; letter-spacing: 0.16em; text-transform: uppercase; color: var(--muted); }
    .cat-body { display: flex; flex-direction: column; gap: 14px; }
    .cat-eyebrow { font-size: 0.82rem; font-weight: 700; letter-spacing: 0.16em; text-transform: uppercase; color: var(--leaf); }
    .cat-heading { font-family: var(--font-display); font-size: var(--type-cat-heading); font-weight: 800; line-height: 1.06; color: var(--paper); }
    .cat-desc { font-size: clamp(1rem, 1.5vw, 1.22rem); line-height: 1.55; color: var(--sage); max-width: 62ch; }
    .cat-stats-row { display: grid; grid-template-columns: repeat(3, minmax(120px, 1fr)); gap: 16px; margin-top: 10px; padding-top: 18px; border-top: 1px solid var(--moss); }
    .cat-stat-item { display: flex; flex-direction: column; gap: 4px; }
    .cat-stat-lbl { font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.12em; color: var(--muted); }
    .cat-stat-val { font-family: var(--font-display); font-variant-numeric: tabular-nums; font-size: 1.25rem; font-weight: 700; color: var(--paper); }
    .film-scene { width: 100%; max-width: 1280px; background: rgba(16, 34, 24, 0.9); border: 1px solid rgba(194, 170, 126, 0.22); border-top: 2px solid var(--oak); border-radius: 3px; padding: clamp(32px, 4.5vw, 56px); display: grid; grid-template-columns: minmax(0, 1.45fr) minmax(260px, 0.85fr); gap: clamp(28px, 3.8vw, 52px); align-items: stretch; }
    .film-scene.no-sponsor { grid-template-columns: 1fr; max-width: 1080px; }
    .film-main-col { display: flex; flex-direction: column; justify-content: space-between; gap: 18px; min-width: 0; }
    .film-kicker-bar { display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 10px; padding-bottom: 12px; border-bottom: 1px solid rgba(194, 170, 126, 0.24); }
    .film-cat-label { font-size: 0.8rem; font-weight: 700; letter-spacing: 0.16em; text-transform: uppercase; color: var(--oak); }
    .film-index-readout { font-family: var(--font-display); font-variant-numeric: tabular-nums; font-size: 0.95rem; font-weight: 700; color: var(--muted); }
    .film-title { font-family: var(--font-display); font-size: var(--type-film-title); font-weight: 800; line-height: 1.08; color: var(--paper); overflow-wrap: anywhere; }
    .film-director-line { font-family: var(--font-display); font-size: var(--type-film-dir); font-weight: 600; color: var(--leaf); }
    .film-meta-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(175px, 1fr)); gap: 14px 22px; padding: 16px 0; border-top: 1px solid rgba(194, 170, 126, 0.22); border-bottom: 1px solid rgba(194, 170, 126, 0.22); }
    .film-meta-cell { display: flex; flex-direction: column; gap: 3px; }
    .film-meta-label { font-size: 0.68rem; text-transform: uppercase; letter-spacing: 0.12em; color: var(--muted); font-weight: 600; }
    .film-meta-value { font-size: 1rem; font-weight: 600; color: var(--paper); line-height: 1.35; }
    .film-synopsis { font-size: clamp(0.98rem, 1.35vw, 1.15rem); line-height: 1.62; color: var(--sage); max-width: 68ch; display: -webkit-box; -webkit-line-clamp: 5; -webkit-box-orient: vertical; overflow: hidden; }
    .film-sponsor-col { display: flex; flex-direction: column; justify-content: center; gap: 14px; padding: 20px 0 20px 28px; background: transparent; border-left: 1px solid rgba(194, 170, 126, 0.24); text-align: center; }
    .sponsor-kicker { font-size: 0.7rem; font-weight: 700; letter-spacing: 0.16em; text-transform: uppercase; color: var(--oak); }
    .sponsor-white-card { background: #FFFFFF; border-radius: 3px; padding: 18px 22px; display: flex; align-items: center; justify-content: center; min-height: 140px; box-shadow: 0 10px 28px rgba(0, 0, 0, 0.28); }
    .sponsor-white-card img { max-width: 100%; max-height: 170px; object-fit: contain; display: block; }
    .sponsor-title { font-family: var(--font-display); font-size: 1.25rem; font-weight: 700; color: var(--paper); }
    .sponsor-note { font-size: 0.92rem; line-height: 1.5; color: var(--muted); }
    .nominations-scene { width: 100%; max-width: 1280px; background: rgba(16, 34, 24, 0.9); border: 1px solid rgba(194, 170, 126, 0.22); border-top: 2px solid var(--oak); border-radius: 3px; padding: clamp(28px, 4vw, 50px); display: flex; flex-direction: column; gap: 24px; max-height: 100%; overflow: hidden; }
    .nom-header { display: flex; justify-content: space-between; align-items: flex-end; flex-wrap: wrap; gap: 12px; padding-bottom: 14px; border-bottom: 1px solid rgba(194, 170, 126, 0.24); }
    .nom-eyebrow { font-size: 0.78rem; font-weight: 700; letter-spacing: 0.16em; text-transform: uppercase; color: var(--oak); margin-bottom: 4px; }
    .nom-heading { font-family: var(--font-display); font-size: var(--type-nom-heading); font-weight: 800; color: var(--paper); line-height: 1.1; }
    .nom-subtitle { font-size: 0.92rem; color: var(--muted); }
    .nom-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 18px 24px; }
    .nom-card { background: transparent; border: none; border-top: 1px solid rgba(194, 170, 126, 0.24); border-radius: 0; padding: 16px 4px; display: flex; flex-direction: column; gap: 8px; }
    .nom-card.is-winner { border-top: 2px solid var(--oak); background: rgba(9, 20, 14, 0.36); padding: 16px 18px; }
    .nom-award-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; font-size: 0.76rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; color: var(--oak); font-variant-numeric: tabular-nums; }
    .nom-film-title { font-family: var(--font-display); font-size: 1.35rem; font-weight: 700; color: var(--paper); line-height: 1.2; }
    .nom-film-author { font-size: 0.95rem; font-weight: 600; color: var(--leaf); }
    .nom-film-school { font-size: 0.84rem; color: var(--muted); }
    .nom-sponsor-inline { margin-top: 6px; padding-top: 8px; border-top: 1px solid rgba(35, 70, 50, 0.75); display: flex; align-items: center; gap: 10px; font-size: 0.78rem; color: var(--sage); }
    .nom-sponsor-thumb { background: #FFFFFF; border-radius: 3px; padding: 3px 6px; display: inline-flex; align-items: center; justify-content: center; }
    .nom-sponsor-thumb img { max-height: 22px; max-width: 68px; object-fit: contain; display: block; }
    .nom-nominees-footer { padding-top: 12px; border-top: 1px solid rgba(35, 70, 50, 0.85); display: flex; flex-direction: column; gap: 6px; }
    .nom-nominees-lbl { font-size: 0.72rem; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: var(--muted); }
    .nom-nominees-list { font-size: 0.92rem; color: var(--sage); line-height: 1.5; }
    .outro-scene { width: 100%; max-width: 1120px; background: rgba(16, 34, 24, 0.9); border: 1px solid rgba(194, 170, 126, 0.22); border-top: 2px solid var(--oak); border-radius: 3px; padding: clamp(32px, 4.5vw, 58px); display: grid; grid-template-columns: minmax(0, 1.3fr) auto; gap: clamp(28px, 4vw, 56px); align-items: center; }
    .outro-text-col { display: flex; flex-direction: column; gap: 16px; }
    .outro-eyebrow { font-size: 0.82rem; font-weight: 700; letter-spacing: 0.18em; text-transform: uppercase; color: var(--oak); }
    .outro-heading { font-family: var(--font-display); font-size: var(--type-outro-heading); font-weight: 800; line-height: 1.08; color: var(--paper); }
    .outro-body { font-size: clamp(1rem, 1.4vw, 1.18rem); line-height: 1.6; color: var(--sage); max-width: 52ch; }
    .outro-url-box { padding: 10px 0; background: transparent; border-top: 1px solid rgba(194, 170, 126, 0.35); border-bottom: 1px solid rgba(194, 170, 126, 0.22); display: inline-flex; flex-direction: column; gap: 3px; align-self: flex-start; }
    .outro-url-label { font-size: 0.68rem; text-transform: uppercase; letter-spacing: 0.12em; color: var(--muted); }
    .outro-url-val { font-family: var(--font-display); font-size: 1.15rem; font-weight: 700; color: var(--oak); }
    .outro-credits { font-size: 0.86rem; color: var(--muted); padding-top: 8px; border-top: 1px solid var(--moss); }
    .outro-qr-col { display: flex; flex-direction: column; align-items: center; gap: 12px; }
    .outro-qr-frame { background: #FFFFFF; border: 2px solid var(--oak); border-radius: 4px; padding: 16px; display: flex; align-items: center; justify-content: center; }
    .outro-qr-caption { font-size: 0.76rem; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: var(--oak); text-align: center; }
    .ceremony-hud { position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); z-index: 20; display: flex; align-items: center; gap: 8px; background: var(--bg); border: 1px solid var(--oak); border-radius: 4px; padding: 8px 12px; }
    body.obs-clean .ceremony-hud, body.hud-hidden .ceremony-hud { opacity: 0; pointer-events: none; }
    .hud-btn { appearance: none; border: 1px solid var(--moss); background: var(--surf); color: var(--paper); font-family: var(--font-ui); font-size: 0.78rem; font-weight: 600; padding: 7px 12px; border-radius: 4px; cursor: pointer; }
    .hud-btn:hover { background: var(--surf-elevated); border-color: var(--oak); }
    .hud-btn.active { background: var(--oak); color: var(--bg); border-color: var(--oak); }
    .hud-select { appearance: none; border: 1px solid var(--moss); background: var(--surf); color: var(--paper); font-family: var(--font-ui); font-size: 0.76rem; padding: 7px 10px; border-radius: 4px; cursor: pointer; }
    .hud-counter { font-family: var(--font-display); font-variant-numeric: tabular-nums; font-size: 0.82rem; font-weight: 700; color: var(--oak); padding: 0 8px; min-width: 64px; text-align: center; }
    .scene-drawer { position: fixed; right: 28px; bottom: 84px; width: min(380px, calc(100vw - 40px)); max-height: 62vh; overflow-y: auto; background: var(--bg); border: 1px solid var(--oak); border-radius: 4px; padding: 14px; z-index: 25; display: none; flex-direction: column; gap: 6px; }
    .scene-drawer.open { display: flex; }
    .scene-drawer-header { display: flex; justify-content: space-between; align-items: center; padding-bottom: 8px; margin-bottom: 4px; border-bottom: 1px solid var(--moss); font-size: 0.78rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.12em; color: var(--oak); }
    .scene-jump-btn { width: 100%; text-align: left; background: transparent; border: 1px solid transparent; color: var(--sage); padding: 8px 10px; border-radius: 4px; cursor: pointer; font-family: var(--font-ui); font-size: 0.82rem; display: flex; justify-content: space-between; gap: 10px; align-items: center; }
    .scene-jump-btn:hover { background: var(--surf); border-color: var(--moss); color: var(--paper); }
    .scene-jump-btn.current { background: var(--surf-elevated); border-color: var(--oak); color: var(--paper); font-weight: 700; }
    .scene-jump-idx { font-variant-numeric: tabular-nums; font-size: 0.74rem; color: var(--oak); flex-shrink: 0; }
    @media (max-width: 920px) {
      .ceremony-top-bar { padding: 28px 28px 10px; }
      .ceremony-stage { padding: 12px 24px 76px; }
      .category-scene, .film-scene, .outro-scene { grid-template-columns: 1fr; }
      .cat-numeral-box { border-right: none; border-bottom: 1px solid rgba(194, 170, 126, 0.32); padding-right: 0; padding-bottom: 16px; }
      .film-sponsor-col { border-left: none; border-top: 1px solid rgba(194, 170, 126, 0.24); padding: 20px 0 0; }
      .ceremony-hud { flex-wrap: wrap; justify-content: center; max-width: calc(100vw - 24px); }
    }
    @media (prefers-reduced-motion: reduce) {
      .slide-surface, .intro-logo-wrap, .intro-rule, .intro-eyebrow, .intro-title,
      .intro-subtitle, .intro-theme-block, .cat-numeral-box, .cat-body, .film-title,
      .film-director-line, .film-meta-grid, .film-sponsor-col, .nom-card,
      .outro-text-col, .outro-qr-col { animation: none !important; }
    }
  </style>
</head>
<body data-scale="${escapeHtml(scaleAttr)}" data-anim="${escapeHtml(animAttr)}"${bodyClassAttr}>
  <div class="ceremony-frame-grid" aria-hidden="true"></div>
  <header class="ceremony-top-bar">
    <div class="ceremony-top-left">
      <span id="ceremonyTopBrand">AISFF · Ceremony</span>
      <span class="ceremony-top-divider" aria-hidden="true"></span>
      <span id="ceremonyTopSection">${escapeHtml(firstSlide.sectionLabel)}</span>
    </div>
    <div class="ceremony-top-right">
      <span id="ceremonyTopEdition">${editionYear}</span>
      <span id="ceremonyTopCounter">01 / ${String(filteredSlides.length || 1).padStart(2, "0")}</span>
    </div>
  </header>
  <main class="ceremony-stage" id="ceremonyStage" aria-live="polite">
    <div class="slide-surface" id="ceremonySlideRoot">${firstSlide.html}</div>
  </main>
  <aside class="scene-drawer" id="sceneDrawer" aria-label="Ceremony scene index">
    <div class="scene-drawer-header">
      <span>Ceremony Scenes</span>
      <button type="button" class="hud-btn" id="btnCloseDrawer" style="padding:3px 8px;">Close</button>
    </div>
    <div id="sceneDrawerList" style="display:flex; flex-direction:column; gap:4px;"></div>
  </aside>
  <nav class="ceremony-hud" id="ceremonyHud" aria-label="Ceremony controls">
    <button type="button" class="hud-btn" id="btnPrevSlide">← Prev</button>
    <span class="hud-counter" id="hudSlideCounter">01 / ${String(filteredSlides.length || 1).padStart(2, "0")}</span>
    <button type="button" class="hud-btn" id="btnNextSlide">Next →</button>
    <button type="button" class="hud-btn" id="btnAutoPlay">▶ Autoplay</button>
    <select class="hud-select" id="selectAutoInterval">
      <option value="8000">8s</option>
      <option value="12000" selected>12s</option>
      <option value="18000">18s</option>
      <option value="25000">25s</option>
    </select>
    <button type="button" class="hud-btn" id="btnToggleDrawer">Scenes</button>
    <button type="button" class="hud-btn" id="btnFullscreen">Fullscreen</button>
    <button type="button" class="hud-btn" id="btnHideHud">Hide HUD (H)</button>
  </nav>
  <script id="ceremonySlidesData" type="application/json">${slidesJson}</script>
  <script>
    (function () {
      var dataEl = document.getElementById('ceremonySlidesData');
      var slides = [];
      try { slides = JSON.parse(dataEl ? dataEl.textContent : '[]'); } catch (e) {}
      if (!slides.length) return;
      var idx = 0;
      var autoPlay = false;
      var intervalMs = 12000;
      var timerId = null;
      var params = new URLSearchParams(window.location.search);
      if (params.get('obs') === '1') document.body.classList.add('obs-clean');

      function pad2(n) { return String(n).padStart(2, '0'); }
      function renderDrawer() {
        var list = document.getElementById('sceneDrawerList');
        if (!list) return;
        list.innerHTML = slides.map(function (s, i) {
          return '<button type="button" class="scene-jump-btn' + (i === idx ? ' current' : '') + '" data-idx="' + i + '"><span>' + s.drawerLabel + '</span><span class="scene-jump-idx">' + pad2(i + 1) + '</span></button>';
        }).join('');
      }
      function show(i) {
        idx = ((i % slides.length) + slides.length) % slides.length;
        var s = slides[idx];
        var root = document.getElementById('ceremonySlideRoot');
        var sec = document.getElementById('ceremonyTopSection');
        var topC = document.getElementById('ceremonyTopCounter');
        var hudC = document.getElementById('hudSlideCounter');
        var label = pad2(idx + 1) + ' / ' + pad2(slides.length);
        if (root) {
          root.style.animation = 'none';
          void root.offsetWidth;
          root.style.animation = '';
          root.innerHTML = s.html || '';
        }
        if (sec) sec.textContent = s.sectionLabel || 'Ceremony';
        if (topC) topC.textContent = label;
        if (hudC) hudC.textContent = label;
        renderDrawer();
      }
      function toggleAuto(on) {
        autoPlay = Boolean(on);
        if (timerId) { clearInterval(timerId); timerId = null; }
        if (autoPlay && slides.length > 1) timerId = setInterval(function () { show(idx + 1); }, intervalMs);
        var btn = document.getElementById('btnAutoPlay');
        if (btn) {
          btn.classList.toggle('active', autoPlay);
          btn.textContent = autoPlay ? '⏸ Pause' : '▶ Autoplay';
        }
      }
      document.getElementById('btnPrevSlide').addEventListener('click', function () { show(idx - 1); });
      document.getElementById('btnNextSlide').addEventListener('click', function () { show(idx + 1); });
      document.getElementById('btnAutoPlay').addEventListener('click', function () { toggleAuto(!autoPlay); });
      document.getElementById('selectAutoInterval').addEventListener('change', function (e) {
        intervalMs = Math.max(3000, Number(e.target.value) || 12000);
        if (autoPlay) toggleAuto(true);
      });
      var drawer = document.getElementById('sceneDrawer');
      document.getElementById('btnToggleDrawer').addEventListener('click', function () { drawer.classList.toggle('open'); });
      document.getElementById('btnCloseDrawer').addEventListener('click', function () { drawer.classList.remove('open'); });
      document.getElementById('sceneDrawerList').addEventListener('click', function (e) {
        var btn = e.target.closest('button[data-idx]');
        if (!btn) return;
        show(Number(btn.getAttribute('data-idx') || 0));
        drawer.classList.remove('open');
      });
      document.getElementById('btnFullscreen').addEventListener('click', function () {
        if (!document.fullscreenElement && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(function () {});
        else if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () {});
      });
      document.getElementById('btnHideHud').addEventListener('click', function () { document.body.classList.toggle('hud-hidden'); });
      document.addEventListener('keydown', function (e) {
        if (e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
        if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); show(idx + 1); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); show(idx - 1); }
        else if (e.key === 'h' || e.key === 'H') document.body.classList.toggle('hud-hidden');
        else if (e.key === 'p' || e.key === 'P') toggleAuto(!autoPlay);
        else if (e.key === 'm' || e.key === 'M') drawer.classList.toggle('open');
        else if (e.key === 'f' || e.key === 'F') {
          if (!document.fullscreenElement && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(function () {});
          else if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () {});
        } else if (e.key === 'Escape') drawer.classList.remove('open');
      });
      if (params.get('auto') === '1') toggleAuto(true);
      show(0);
    })();
  </script>
</body>
</html>`;
    },

    /**
     * Generate standalone 16:9 Stage Background Canvas HTML (zero text clutter, ready for OBS / display backdrops)
     */
    generateBackgroundHtml(rawPayload = {}) {
      const payload = rawPayload || {};
      const cm = normalizeMetaEnglishOnly({ ...(payload.ceremonyMeta || payload.festivalMeta || {}) });
      const bg = sanitizeHex(cm.bgColor, "#09140E");
      const surf = sanitizeHex(cm.surfaceColor, "#102218");
      const accent = sanitizeHex(cm.accentColor, "#C2AA7E");
      const editionYear = escapeHtml(cm.editionYear || "2027");
      const bgUrlSafe = safeUrl(cm.bgImageUrl || "");
      const bgLayerCss = bgUrlSafe
        ? `linear-gradient(180deg, rgba(6, 13, 9, 0.72) 0%, rgba(9, 20, 14, 0.86) 100%), url("${bgUrlSafe.replace(/["'()\\]/g, "")}")`
        : `radial-gradient(ellipse 75% 65% at 50% 42%, ${surf} 0%, ${bg} 78%, #050C08 100%)`;
      const logoSrc = (cm.embeddedTransparentLogoSrc && safeUrl(cm.embeddedTransparentLogoSrc)) || logoCache.transparent;
      const showWatermark = cm.introLogoMode !== "none";

      return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>AISFF ${editionYear} — Stage Background Plate (16:9)</title>
  <style>
    :root { --bg: ${bg}; --surf: ${surf}; --oak: ${accent}; }
    * { box-sizing: border-box; margin: 0; padding: 0; pointer-events: none !important; user-select: none; }
    html, body {
      width: 100vw;
      height: 100vh;
      overflow: hidden;
      background-color: var(--bg);
      background-image: ${bgLayerCss};
      background-size: cover;
      background-position: center;
      position: relative;
    }
    .stage-gallery-border {
      position: fixed;
      inset: 24px;
      border: 1px solid rgba(194, 170, 126, 0.22);
    }
    .stage-ambient-glow {
      position: fixed;
      inset: 0;
      background: radial-gradient(circle at 50% 50%, rgba(194, 170, 126, 0.06) 0%, transparent 62%);
    }
    .stage-watermark {
      position: fixed;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      opacity: 0.085;
    }
    .stage-watermark img {
      width: clamp(220px, 28vh, 340px);
      height: auto;
      object-fit: contain;
    }
  </style>
</head>
<body>
  <div class="stage-ambient-glow" aria-hidden="true"></div>
  <div class="stage-gallery-border" aria-hidden="true"></div>
  ${showWatermark ? `<div class="stage-watermark" aria-hidden="true"><img src="${escapeHtml(logoSrc)}" alt="" width="300" height="260"></div>` : ""}
</body>
</html>`;
    },

    downloadOBSHtml(rawPayload, filename = "aisff-obs-lower-third.html") {
      const htmlContent = this.generateOBSHtml(rawPayload);
      this.triggerDownload(htmlContent, filename, "text/html;charset=utf-8;");
    },

    downloadLeaderboardHtml(rawPayload, filename = "aisff-leaderboard-overlay.html") {
      const htmlContent = this.generateLeaderboardHtml(rawPayload);
      this.triggerDownload(htmlContent, filename, "text/html;charset=utf-8;");
    },

    downloadBackgroundHtml(rawPayload, filename = "aisff-stage-background.html") {
      const htmlContent = this.generateBackgroundHtml(rawPayload);
      this.triggerDownload(htmlContent, filename, "text/html;charset=utf-8;");
    },

    downloadCeremonyHtml(rawPayload, filename = "aisff-ceremony-presentation.html", options = {}) {
      const htmlContent = this.generateCeremonyHtml(rawPayload, options);
      this.triggerDownload(htmlContent, filename, "text/html;charset=utf-8;");
    },

    downloadSingleGraphicHtml(sceneKey, rawPayload = {}, filename) {
      const key = String(sceneKey || "intro").trim();
      const dateStamp = new Date().toISOString().slice(0, 10);
      if (key === "obs-lower-third") {
        this.downloadOBSHtml(rawPayload, filename || `aisff-obs-lower-third-${dateStamp}.html`);
        return;
      }
      if (key === "leaderboard-overlay") {
        this.downloadLeaderboardHtml(rawPayload, filename || `aisff-leaderboard-overlay-${dateStamp}.html`);
        return;
      }
      if (key === "background") {
        this.downloadBackgroundHtml(rawPayload, filename || `aisff-stage-background-${dateStamp}.html`);
        return;
      }
      const slug = key.replace(/[^a-z0-9-]+/gi, "-").toLowerCase();
      this.downloadCeremonyHtml(
        rawPayload,
        filename || `aisff-graphic-${slug}-${dateStamp}.html`,
        { sceneFilter: key, obsClean: !["all", "all-films", "noms"].includes(key) }
      );
    },

    triggerDownload(content, filename, mimeType) {
      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 300);
    }
  };

  window.H2HExport = H2HExport;
})(typeof window !== "undefined" ? window : globalThis);
