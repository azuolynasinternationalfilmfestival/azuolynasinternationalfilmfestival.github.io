/**
 * js/ceremony.js
 * Unified HTML Ceremony Presentation Controller (English Broadcast Edition)
 * Sequence: Intro -> Category I & Films -> Category II & Films -> Nominations Intro & Categories -> Outro + QR
 */

(function (root) {
  "use strict";

  const FS_BASE = "https://firestore.googleapis.com/v1/projects/filmfest-509606/databases/ai-studio-azuolynasinterna-cd7ce36e-5213-4751-8aa0-a7141d397a83/documents";
  const VOTING_URL = "https://www.azuolynasfilmfestival.lt/voting.html";
  const VOTING_DISPLAY_URL = "www.azuolynasfilmfestival.lt/voting.html";
  const TRANSPARENT_LOGO_SRC = "assets/azuolynas-logo-tamsiam-fonui.png";
  const WHITE_BADGE_LOGO_SRC = "public/assets/aistudio/IMG_7102_3932b9fb.png";

  const DEFAULT_FESTIVAL_META = {
    editionYear: "2027",
    festivalName: "Ąžuolynas",
    festivalSubtitle: "International Students Film Festival",
    organizer: "Kaunas International Gymnasium · Vytauto pr. 50, Kaunas",
    themeLt: "My Purpose",
    themeEn: "My Purpose",
    dateText: "Spring 2027 · Kaunas, Lithuania",
    introEyebrow: "",
    introThemeLabel: "",
    introMetaLine: "International Students Film Festival",
    introLogoMode: "transparent",
    introLogoUrl: "",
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
    showOutroQr: true,
    votingUrl: VOTING_URL,
    votingDisplayUrl: VOTING_DISPLAY_URL,
    accentColor: "#C2AA7E",
    surfaceColor: "#102218",
    bgColor: "#09140E",
    bgImageUrl: "",
    showFilmDuration: true,
    showFilmSynopsis: true,
    defaultSponsorName: "",
    defaultSponsorLogoUrl: "",
    defaultSponsorInfo: "",
    typographyScale: "standard",
    animationStyle: "sweep",
    showObsLogo: true
  };

  function sanitizeHexColor(val, fallback) {
    if (typeof val !== "string") return fallback;
    const trimmed = val.trim();
    return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed.toUpperCase() : fallback;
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
    if (
      /\bii\b/.test(cat) ||
      cat.includes("senior") ||
      cat.includes("14-18") ||
      cat.includes("14–18") ||
      cat.includes("antroji")
    ) {
      return "Category II · Senior · 14–18 yrs";
    }
    if (
      /\bi\b/.test(cat) ||
      cat.includes("junior") ||
      cat.includes("10-13") ||
      cat.includes("10–13") ||
      cat.includes("pirmoji")
    ) {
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
    if (!raw) return placeFallback || "Festival Laureate";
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

  const ENGLISH_COERCED_META_KEYS = new Set([
    "festivalSubtitle",
    "dateText",
    "themeEn",
    "themeLt",
    "introEyebrow",
    "introThemeLabel",
    "introMetaLine",
    "cat1Eyebrow",
    "cat1Title",
    "cat1Desc",
    "cat2Eyebrow",
    "cat2Title",
    "cat2Desc",
    "outroEyebrow",
    "outroHeading",
    "outroBody",
    "outroQrCaption",
    "outroCredits",
    "defaultSponsorName",
    "defaultSponsorInfo"
  ]);

  function normalizeCeremonyMeta(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    const merged = { ...DEFAULT_FESTIVAL_META };
    Object.keys(DEFAULT_FESTIVAL_META).forEach((key) => {
      if (src[key] !== undefined && src[key] !== null) {
        if (typeof DEFAULT_FESTIVAL_META[key] === "boolean") {
          merged[key] = Boolean(src[key]);
        } else {
          const valStr = String(src[key]);
          merged[key] = ENGLISH_COERCED_META_KEYS.has(key)
            ? coerceEnglishText(valStr, DEFAULT_FESTIVAL_META[key])
            : valStr;
        }
      }
    });
    if (!merged.themeEn || containsLithuanianText(merged.themeEn)) {
      merged.themeEn = DEFAULT_FESTIVAL_META.themeEn;
    }
    // Enforce English-only theme so legacy themeLt never introduces Lithuanian copy
    merged.themeLt = merged.themeEn;
    merged.accentColor = sanitizeHexColor(merged.accentColor, DEFAULT_FESTIVAL_META.accentColor);
    merged.surfaceColor = sanitizeHexColor(merged.surfaceColor, DEFAULT_FESTIVAL_META.surfaceColor);
    merged.bgColor = sanitizeHexColor(merged.bgColor, DEFAULT_FESTIVAL_META.bgColor);
    if (!["transparent", "white-badge", "custom", "none"].includes(merged.introLogoMode)) {
      merged.introLogoMode = "transparent";
    }
    if (!["standard", "cinema", "compact"].includes(merged.typographyScale)) {
      merged.typographyScale = "standard";
    }
    if (!["sweep", "fade", "none"].includes(merged.animationStyle)) {
      merged.animationStyle = "sweep";
    }
    if (typeof src.embeddedTransparentLogoSrc === "string" && src.embeddedTransparentLogoSrc.startsWith("data:image/")) {
      merged.embeddedTransparentLogoSrc = src.embeddedTransparentLogoSrc;
    }
    if (typeof src.embeddedWhiteBadgeLogoSrc === "string" && src.embeddedWhiteBadgeLogoSrc.startsWith("data:image/")) {
      merged.embeddedWhiteBadgeLogoSrc = src.embeddedWhiteBadgeLogoSrc;
    }
    return merged;
  }

  let state = {
    films: [],
    meta: { ...DEFAULT_FESTIVAL_META },
    slides: [],
    currentIndex: 0,
    autoPlay: false,
    autoIntervalMs: 12000,
    autoTimerId: null,
    pollTimerId: null
  };

  function escapeHtml(str) {
    if (str === undefined || str === null) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function safeImageUrl(rawUrl) {
    if (!rawUrl) return "";
    const trimmed = String(rawUrl).trim();
    if (
      /^https:\/\//i.test(trimmed) ||
      /^assets\//i.test(trimmed) ||
      /^public\//i.test(trimmed) ||
      /^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,/i.test(trimmed)
    ) {
      return trimmed;
    }
    return "";
  }

  function formatStudentName(film) {
    if (!film) return "";
    const joined = [film.directorFirstName, film.directorLastName]
      .filter((v) => typeof v === "string" && v.trim())
      .join(" ")
      .trim();
    return joined || String(film.director || film.directorName || film.author || film.name || "Student Filmmaker").trim();
  }

  function classifyCategory(film) {
    const cat = String((film && film.category) || "").toLowerCase();
    if (
      /\bii\b/.test(cat) ||
      cat.includes("senior") ||
      cat.includes("14-18") ||
      cat.includes("14–18") ||
      cat.includes("antroji")
    ) {
      return "cat2";
    }
    if (
      /\bi\b/.test(cat) ||
      cat.includes("junior") ||
      cat.includes("10-13") ||
      cat.includes("10–13") ||
      cat.includes("pirmoji")
    ) {
      return "cat1";
    }
    const age = Number(film && film.age);
    if (!Number.isNaN(age) && age >= 14) return "cat2";
    return "cat1";
  }

  function formatCategoryDisplay(film) {
    const key = classifyCategory(film);
    return key === "cat2" ? "Category II · Ages 14–18" : "Category I · Ages 10–13";
  }

  function padTwo(num) {
    return String(Math.max(0, Number(num) || 0)).padStart(2, "0");
  }

  function groupFilmsForCeremony(rawFilms) {
    const list = Array.isArray(rawFilms) ? rawFilms : [];
    const eligible = list.filter((item) => {
      if (!item || typeof item !== "object") return false;
      const st = String(item.status || "").toLowerCase();
      if (st === "rejected" || st === "draft") return false;
      return (
        item.inVoting === true ||
        item.isWinner === true ||
        st === "winner" ||
        st === "final" ||
        st === "semifinal" ||
        st === "accepted"
      );
    });

    const sortByTitle = (a, b) =>
      String(a.filmTitle || a.title || "").localeCompare(String(b.filmTitle || b.title || ""), "en");

    const cat1Films = eligible.filter((f) => classifyCategory(f) === "cat1").sort(sortByTitle);
    const cat2Films = eligible.filter((f) => classifyCategory(f) === "cat2").sort(sortByTitle);

    const winnersAll = eligible.filter((f) => f.isWinner === true || String(f.status || "").toLowerCase() === "winner");
    const sortWinners = (a, b) => {
      const pa = Number(a.juryPlace || 99);
      const pb = Number(b.juryPlace || 99);
      if (pa !== pb) return pa - pb;
      return Number(b.votesCount || b.votes || 0) - Number(a.votesCount || a.votes || 0);
    };

    const cat1Winners = winnersAll.filter((f) => classifyCategory(f) === "cat1").sort(sortWinners);
    const cat2Winners = winnersAll.filter((f) => classifyCategory(f) === "cat2").sort(sortWinners);
    const specialWinners = winnersAll.filter((f) => {
      const aw = String(f.awardTitle || "").toLowerCase();
      return aw.includes("žiūrov") || aw.includes("audience") || aw.includes("special");
    }).sort(sortWinners);

    return {
      eligible,
      cat1Films,
      cat2Films,
      winnersAll,
      cat1Winners,
      cat2Winners,
      specialWinners
    };
  }

  function sanitizeCssImageUrl(rawUrl) {
    const safe = safeImageUrl(rawUrl);
    if (!safe) return "";
    return safe.replace(/["'()\\]/g, "");
  }

  function applyCeremonyVisualTokens(meta, targetDoc) {
    const docRef = targetDoc || (typeof document !== "undefined" ? document : null);
    if (!docRef || !docRef.documentElement) return;
    const m = normalizeCeremonyMeta(meta);
    const rootStyle = docRef.documentElement.style;
    rootStyle.setProperty("--oak", m.accentColor);
    rootStyle.setProperty("--surf", m.surfaceColor);
    rootStyle.setProperty("--bg", m.bgColor);

    const bgUrl = sanitizeCssImageUrl(m.bgImageUrl);
    if (docRef.body) {
      docRef.body.setAttribute("data-scale", m.typographyScale || "standard");
      docRef.body.setAttribute("data-anim", m.animationStyle || "sweep");
      if (docRef.body.style) {
        if (bgUrl) {
          docRef.body.style.setProperty(
            "--ceremony-bg-layer",
            `linear-gradient(180deg, rgba(6, 13, 9, 0.84) 0%, rgba(9, 20, 14, 0.9) 100%), url("${bgUrl}")`
          );
        } else {
          docRef.body.style.removeProperty("--ceremony-bg-layer");
        }
      }
    }
  }

  function resolveThemeDisplayText(meta) {
    const en = coerceEnglishText(String(meta.themeEn || ""), "");
    const ltFallback = coerceEnglishText(String(meta.themeLt || ""), "");
    return escapeHtml(en || ltFallback || "My Purpose");
  }

  function buildCeremonySlides(options = {}) {
    const meta = normalizeCeremonyMeta(options.festivalMeta || {});
    const grouped = groupFilmsForCeremony(options.films || []);
    const slides = [];
    const themeLabelText = meta.themeEn || meta.themeLt || "My Purpose";

    slides.push({
      id: "intro",
      type: "intro",
      sectionLabel: "Festival Opening",
      drawerLabel: "Festival Intro",
      meta
    });

    const cat1DefaultDesc = `Original short films created independently by junior students exploring the ${meta.editionYear} theme “${themeLabelText}”.`;
    slides.push({
      id: "cat-1-intro",
      type: "category",
      categoryKey: "cat1",
      numeral: "01",
      eyebrow: meta.cat1Eyebrow || "Category I · Junior",
      title: meta.cat1Title || "Young Filmmakers",
      ageRange: "10–13 yrs",
      maxDuration: "Up to 3 min",
      formatNote: "Phone or Tablet",
      description: meta.cat1Desc && meta.cat1Desc.trim() ? meta.cat1Desc : cat1DefaultDesc,
      filmCount: grouped.cat1Films.length,
      sectionLabel: "Category I · 10–13 yrs",
      drawerLabel: "Category I (10–13 yrs) · Intro",
      meta
    });

    grouped.cat1Films.forEach((film, idx) => {
      slides.push({
        id: `film-${film.id || `c1_${idx}`}`,
        type: "film",
        categoryKey: "cat1",
        categoryTitle: "Category I · Junior · 10–13 yrs",
        indexInCategory: idx + 1,
        totalInCategory: grouped.cat1Films.length,
        film,
        meta,
        sectionLabel: "Category I · Films",
        drawerLabel: `Cat I · ${film.filmTitle || film.title || `Film #${idx + 1}`}`
      });
    });

    const cat2DefaultDesc = `Independent student cinema from our senior group reflecting personal perspectives on “${themeLabelText}”.`;
    slides.push({
      id: "cat-2-intro",
      type: "category",
      categoryKey: "cat2",
      numeral: "02",
      eyebrow: meta.cat2Eyebrow || "Category II · Senior",
      title: meta.cat2Title || "Senior Filmmakers",
      ageRange: "14–18 yrs",
      maxDuration: "Up to 3 min",
      formatNote: "Phone or Tablet",
      description: meta.cat2Desc && meta.cat2Desc.trim() ? meta.cat2Desc : cat2DefaultDesc,
      filmCount: grouped.cat2Films.length,
      sectionLabel: "Category II · 14–18 yrs",
      drawerLabel: "Category II (14–18 yrs) · Intro",
      meta
    });

    grouped.cat2Films.forEach((film, idx) => {
      slides.push({
        id: `film-${film.id || `c2_${idx}`}`,
        type: "film",
        categoryKey: "cat2",
        categoryTitle: "Category II · Senior · 14–18 yrs",
        indexInCategory: idx + 1,
        totalInCategory: grouped.cat2Films.length,
        film,
        meta,
        sectionLabel: "Category II · Films",
        drawerLabel: `Cat II · ${film.filmTitle || film.title || `Film #${idx + 1}`}`
      });
    });

    slides.push({
      id: "nominations-intro",
      type: "nominations-intro",
      sectionLabel: "Nominations & Laureates",
      drawerLabel: "Nominations Overview",
      meta,
      winnersCount: grouped.winnersAll.length,
      filmsCount: grouped.eligible.length
    });

    slides.push({
      id: "nominations-cat1",
      type: "nomination-group",
      categoryKey: "cat1",
      eyebrow: "Nominations & Winners · Category I",
      title: "Category I (10–13 yrs)",
      subtitle: "Jury-selected laureates and official category nominees",
      winners: grouped.cat1Winners,
      nominees: grouped.cat1Films,
      meta,
      sectionLabel: "Nominations · Category I",
      drawerLabel: "Nominations · Category I"
    });

    slides.push({
      id: "nominations-cat2",
      type: "nomination-group",
      categoryKey: "cat2",
      eyebrow: "Nominations & Winners · Category II",
      title: "Category II (14–18 yrs)",
      subtitle: "Jury-selected laureates and official category nominees",
      winners: grouped.cat2Winners,
      nominees: grouped.cat2Films,
      meta,
      sectionLabel: "Nominations · Category II",
      drawerLabel: "Nominations · Category II"
    });

    if (grouped.specialWinners.length > 0) {
      slides.push({
        id: "nominations-special",
        type: "nomination-group",
        categoryKey: "special",
        eyebrow: "Special Honors",
        title: "Audience Choice & Special Awards",
        subtitle: "Awards presented by audience vote and festival partners",
        winners: grouped.specialWinners,
        nominees: grouped.eligible,
        meta,
        sectionLabel: "Nominations · Special Awards",
        drawerLabel: "Nominations · Audience & Special Awards"
      });
    }

    slides.push({
      id: "outro",
      type: "outro",
      sectionLabel: "Closing · Audience Voting QR",
      drawerLabel: "Outro · Audience Voting QR",
      meta,
      votingUrl: meta.votingUrl || VOTING_URL,
      votingDisplayUrl: meta.votingDisplayUrl || VOTING_DISPLAY_URL
    });

    return slides;
  }

  function renderIntroLogoHtml(meta) {
    const mode = meta.introLogoMode || "transparent";
    if (mode === "none") return "";
    if (mode === "white-badge") {
      const badgeSrc = meta.embeddedWhiteBadgeLogoSrc || WHITE_BADGE_LOGO_SRC;
      return `
        <div class="intro-logo-wrap">
          <div class="intro-logo-white-frame">
            <img
              src="${escapeHtml(badgeSrc)}"
              alt="Ąžuolynas International Students Film Festival"
              class="intro-logo-img"
              width="240"
              height="210"
            >
          </div>
        </div>
      `;
    }
    const customUrl = mode === "custom" ? safeImageUrl(meta.introLogoUrl || "") : "";
    const logoSrc = customUrl || meta.embeddedTransparentLogoSrc || TRANSPARENT_LOGO_SRC;
    return `
      <div class="intro-logo-wrap">
        <img
          src="${escapeHtml(logoSrc)}"
          alt="Ąžuolynas International Students Film Festival"
          class="intro-logo-img"
          width="240"
          height="210"
        >
      </div>
    `;
  }

  function renderSlideMarkup(slide) {
    if (!slide) return "";

    if (slide.type === "intro") {
      const m = normalizeCeremonyMeta(slide.meta || DEFAULT_FESTIVAL_META);
      const eyebrowText = (m.introEyebrow && m.introEyebrow.trim()) ? m.introEyebrow : m.organizer;
      const themeLabel = (m.introThemeLabel && m.introThemeLabel.trim())
        ? m.introThemeLabel
        : `${m.editionYear} Festival Theme`;
      const metaLine = (m.introMetaLine && m.introMetaLine.trim())
        ? m.introMetaLine
        : "International Students Film Festival";
      const hasTheme = Boolean((m.themeEn && m.themeEn.trim()) || (m.themeLt && m.themeLt.trim()));
      const themeDisplay = resolveThemeDisplayText(m);

      return `
        <section class="intro-scene">
          ${renderIntroLogoHtml(m, true)}
          <div class="intro-eyebrow">${escapeHtml(eyebrowText)}</div>
          <h1 class="intro-title">${escapeHtml(m.festivalName)}</h1>
          <div class="intro-subtitle">${escapeHtml(m.festivalSubtitle)}</div>
          <div class="intro-rule" aria-hidden="true"></div>
          ${hasTheme ? `
            <div class="intro-theme-block">
              <div class="intro-theme-kicker">${escapeHtml(themeLabel)}</div>
              <div class="intro-theme-value">${themeDisplay}</div>
            </div>
          ` : ""}
          <div class="intro-meta-row">
            <span>${escapeHtml(metaLine)}</span>
            <span>·</span>
            <span>${escapeHtml(m.dateText)}</span>
          </div>
        </section>
      `;
    }

    if (slide.type === "category") {
      return `
        <section class="category-scene">
          <div class="cat-numeral-box">
            <div class="cat-numeral">${escapeHtml(slide.numeral)}</div>
            <div class="cat-numeral-label">Category</div>
          </div>
          <div class="cat-body">
            <div class="cat-eyebrow">${escapeHtml(slide.eyebrow)}</div>
            <h2 class="cat-heading">${escapeHtml(slide.title)}</h2>
            <p class="cat-desc">${escapeHtml(slide.description)}</p>
            <div class="cat-stats-row">
              <div class="cat-stat-item">
                <span class="cat-stat-lbl">Participant Age</span>
                <span class="cat-stat-val">${escapeHtml(slide.ageRange)}</span>
              </div>
              <div class="cat-stat-item">
                <span class="cat-stat-lbl">Runtime &amp; Format</span>
                <span class="cat-stat-val">${escapeHtml(slide.maxDuration)} · ${escapeHtml(slide.formatNote)}</span>
              </div>
              <div class="cat-stat-item">
                <span class="cat-stat-lbl">Official Selection</span>
                <span class="cat-stat-val">${slide.filmCount}</span>
              </div>
            </div>
          </div>
        </section>
      `;
    }

    if (slide.type === "film") {
      const m = normalizeCeremonyMeta(slide.meta || DEFAULT_FESTIVAL_META);
      const f = slide.film || {};
      const studentName = formatStudentName(f);
      const ageText = f.age ? `${f.age} yrs` : "—";
      const locationText = translateLocationEnglish(f.location || f.countryCity || f.country || "Lithuania");
      const schoolText = f.institution || f.school || "Not specified";
      const durationText = f.videoDurationSeconds ? `${f.videoDurationSeconds} s` : "Up to 3 min";
      const synopsisText = f.synopsis || "Official competition short film presented in the festival programme.";

      const perFilmLogo = safeImageUrl(f.sponsorLogoUrl || "");
      const perFilmName = String(f.sponsorName || "").trim();
      const perFilmInfo = String(f.sponsorInfo || "").trim();
      const hasPerFilmSponsor = Boolean(perFilmLogo || perFilmName || perFilmInfo);

      const sponsorLogo = hasPerFilmSponsor ? perFilmLogo : safeImageUrl(m.defaultSponsorLogoUrl || "");
      const sponsorName = hasPerFilmSponsor ? perFilmName : String(m.defaultSponsorName || "").trim();
      const sponsorInfo = hasPerFilmSponsor ? perFilmInfo : String(m.defaultSponsorInfo || "").trim();
      const hasSponsor = Boolean(sponsorLogo || sponsorName || sponsorInfo);
      const sponsorKicker = hasPerFilmSponsor ? "Production Sponsor" : "Festival Sponsor";

      const sponsorHtml = hasSponsor ? `
        <aside class="film-sponsor-col" aria-label="Film sponsor">
          <div class="sponsor-kicker">${sponsorKicker}</div>
          ${sponsorLogo ? `
            <div class="sponsor-white-card">
              <img src="${escapeHtml(sponsorLogo)}" alt="${escapeHtml(sponsorName || "Sponsor logo")}">
            </div>
          ` : ""}
          ${sponsorName ? `<div class="sponsor-title">${escapeHtml(sponsorName)}</div>` : ""}
          ${sponsorInfo ? `<p class="sponsor-note">${escapeHtml(sponsorInfo)}</p>` : ""}
        </aside>
      ` : "";

      return `
        <section class="film-scene ${hasSponsor ? "" : "no-sponsor"}">
          <div class="film-main-col">
            <div class="film-kicker-bar">
              <span class="film-cat-label">${escapeHtml(slide.categoryTitle)}</span>
              <span class="film-index-readout">${padTwo(slide.indexInCategory)} / ${padTwo(slide.totalInCategory)}</span>
            </div>

            <div>
              <h2 class="film-title">“${escapeHtml(f.filmTitle || f.title || "Untitled Film")}”</h2>
              <div class="film-director-line">${escapeHtml(studentName)}</div>
            </div>

            <div class="film-meta-grid">
              <div class="film-meta-cell">
                <span class="film-meta-label">Age</span>
                <span class="film-meta-value">${escapeHtml(ageText)}</span>
              </div>
              <div class="film-meta-cell">
                <span class="film-meta-label">City / Country</span>
                <span class="film-meta-value">${escapeHtml(locationText)}</span>
              </div>
              <div class="film-meta-cell">
                <span class="film-meta-label">School / Studio</span>
                <span class="film-meta-value">${escapeHtml(schoolText)}</span>
              </div>
              ${m.showFilmDuration !== false ? `
                <div class="film-meta-cell">
                  <span class="film-meta-label">Runtime</span>
                  <span class="film-meta-value">${escapeHtml(durationText)}</span>
                </div>
              ` : ""}
            </div>

            ${m.showFilmSynopsis !== false ? `<p class="film-synopsis">${escapeHtml(synopsisText)}</p>` : ""}
          </div>
          ${sponsorHtml}
        </section>
      `;
    }

    if (slide.type === "nominations-intro") {
      const m = normalizeCeremonyMeta(slide.meta || DEFAULT_FESTIVAL_META);
      return `
        <section class="intro-scene">
          ${renderIntroLogoHtml(m, false)}
          <div class="intro-eyebrow">${escapeHtml(m.editionYear)} Awards Ceremony</div>
          <h2 class="intro-title">Nominations &amp; Laureates</h2>
          <div class="intro-subtitle">Best ${escapeHtml(m.editionYear)} Student Short Films by Category</div>
          <div class="intro-rule" aria-hidden="true"></div>
          <div class="intro-meta-row">
            <span>Category I (10–13 yrs)</span>
            <span>·</span>
            <span>Category II (14–18 yrs)</span>
            <span>·</span>
            <span>Selected Films: ${slide.filmsCount}</span>
          </div>
        </section>
      `;
    }

    if (slide.type === "nomination-group") {
      const winners = Array.isArray(slide.winners) ? slide.winners : [];
      const nominees = Array.isArray(slide.nominees) ? slide.nominees : [];

      const cardsHtml = winners.length > 0
        ? winners.map((w, idx) => {
            const placeText = w.juryPlace ? `Place ${w.juryPlace}` : `Laureate #${idx + 1}`;
            const awardText = translateAwardEnglish(w.awardTitle, w.juryPlace) || placeText;
            const student = formatStudentName(w);
            const school = [w.institution, translateLocationEnglish(w.location || "")].filter(Boolean).join(" · ");
            const sLogo = safeImageUrl(w.sponsorLogoUrl || "");
            const sName = String(w.sponsorName || "").trim();
            return `
              <article class="nom-card is-winner">
                <div class="nom-award-row">
                  <span>${escapeHtml(awardText)}</span>
                  <span>${escapeHtml(placeText)}</span>
                </div>
                <div class="nom-film-title">“${escapeHtml(w.filmTitle || w.title || "Untitled Film")}”</div>
                <div class="nom-film-author">${escapeHtml(student)}</div>
                ${school ? `<div class="nom-film-school">${escapeHtml(school)}</div>` : ""}
                ${(sLogo || sName) ? `
                  <div class="nom-sponsor-inline">
                    ${sLogo ? `<span class="nom-sponsor-thumb"><img src="${escapeHtml(sLogo)}" alt="${escapeHtml(sName || "Sponsor")}"></span>` : ""}
                    <span>Sponsor: <strong>${escapeHtml(sName || "Partner")}</strong></span>
                  </div>
                ` : ""}
              </article>
            `;
          }).join("")
        : nominees.slice(0, 6).map((n, idx) => {
            const student = formatStudentName(n);
            const school = [n.institution, translateLocationEnglish(n.location || "")].filter(Boolean).join(" · ");
            return `
              <article class="nom-card">
                <div class="nom-award-row">
                  <span>Nominee · ${padTwo(idx + 1)}</span>
                  <span>${escapeHtml(formatCategoryDisplay(n))}</span>
                </div>
                <div class="nom-film-title">“${escapeHtml(n.filmTitle || n.title || "Untitled Film")}”</div>
                <div class="nom-film-author">${escapeHtml(student)}</div>
                ${school ? `<div class="nom-film-school">${escapeHtml(school)}</div>` : ""}
              </article>
            `;
          }).join("");

      const emptyFallback = nominees.length === 0 && winners.length === 0
        ? `<div class="nom-card"><div class="nom-film-title">Category selections and laureates will be announced during the live broadcast.</div></div>`
        : "";

      const nomineeNamesLine = nominees.length > 0
        ? nominees.map((n) => `“${n.filmTitle || n.title || "Untitled Film"}” (${formatStudentName(n)})`).join("  ·  ")
        : "Official nominee list syncs live from the festival platform.";

      return `
        <section class="nominations-scene">
          <div class="nom-header">
            <div>
              <div class="nom-eyebrow">${escapeHtml(slide.eyebrow)}</div>
              <h2 class="nom-heading">${escapeHtml(slide.title)}</h2>
            </div>
            <div class="nom-subtitle">${escapeHtml(slide.subtitle)}</div>
          </div>

          <div class="nom-grid">
            ${cardsHtml || emptyFallback}
          </div>

          ${winners.length > 0 && nominees.length > 0 ? `
            <div class="nom-nominees-footer">
              <div class="nom-nominees-lbl">All Official Nominees in Category (${nominees.length})</div>
              <div class="nom-nominees-list">${escapeHtml(nomineeNamesLine)}</div>
            </div>
          ` : ""}
        </section>
      `;
    }

    if (slide.type === "outro") {
      const m = normalizeCeremonyMeta(slide.meta || DEFAULT_FESTIVAL_META);
      const showQr = m.showOutroQr !== false;
      const creditsText = (m.outroCredits && m.outroCredits.trim())
        ? m.outroCredits
        : `${m.organizer} · ${m.festivalName} ${m.editionYear}`;
      return `
        <section class="outro-scene" ${showQr ? "" : 'style="grid-template-columns:1fr;"'}>
          <div class="outro-text-col">
            <div class="outro-eyebrow">${escapeHtml(m.outroEyebrow)}</div>
            <h2 class="outro-heading">${escapeHtml(m.outroHeading)}</h2>
            <p class="outro-body">${escapeHtml(m.outroBody)}</p>
            <div class="outro-url-box">
              <span class="outro-url-label">Audience Voting</span>
              <span class="outro-url-val">${escapeHtml(slide.votingDisplayUrl || m.votingDisplayUrl || VOTING_DISPLAY_URL)}</span>
            </div>
            <div class="outro-credits">${escapeHtml(creditsText)}</div>
          </div>
          ${showQr ? `
            <div class="outro-qr-col">
              <div class="outro-qr-frame">
                <div id="outroQrContainer" style="width:220px; height:220px; display:flex; align-items:center; justify-content:center;"></div>
              </div>
              <div class="outro-qr-caption">${escapeHtml(m.outroQrCaption)}</div>
            </div>
          ` : ""}
        </section>
      `;
    }

    return "";
  }

  function decodeFirestoreValue(val) {
    if (!val || typeof val !== "object") return undefined;
    if ("stringValue" in val) return val.stringValue;
    if ("booleanValue" in val) return val.booleanValue;
    if ("integerValue" in val) return Number(val.integerValue);
    if ("doubleValue" in val) return Number(val.doubleValue);
    if ("nullValue" in val) return null;
    if ("arrayValue" in val) return (val.arrayValue.values || []).map(decodeFirestoreValue);
    if ("mapValue" in val) {
      const out = {};
      const fields = val.mapValue.fields || {};
      Object.keys(fields).forEach((k) => {
        out[k] = decodeFirestoreValue(fields[k]);
      });
      return out;
    }
    return undefined;
  }

  function decodeFirestoreDoc(doc) {
    const id = (doc.name || "").split("/").pop();
    const fields = doc.fields || {};
    const out = { id };
    Object.keys(fields).forEach((k) => {
      out[k] = decodeFirestoreValue(fields[k]);
    });
    return out;
  }

  async function fetchFirestoreWithAppCheck(url, options = {}) {
    const headers = new Headers(options.headers || {});
    try {
      let acToken = null;
      if (root.FestivalFirebasePublic && typeof root.FestivalFirebasePublic.getAppCheckToken === "function") {
        acToken = await root.FestivalFirebasePublic.getAppCheckToken();
      }
      if (acToken) {
        headers.set("X-Firebase-AppCheck", acToken);
      }
    } catch {}
    return fetch(url, { ...options, headers });
  }

  async function loadFestivalMetaAndFilms() {
    let meta = { ...DEFAULT_FESTIVAL_META };
    const mergedFilms = new Map();

    // 1. Hydrate content/home, content/2027, settings/festival, and stream_config/ceremony
    try {
      const [homeRes, ed2027Res, settingsRes, ceremonyCfgRes] = await Promise.all([
        fetchFirestoreWithAppCheck(`${FS_BASE}/content/home`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetchFirestoreWithAppCheck(`${FS_BASE}/content/2027`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetchFirestoreWithAppCheck(`${FS_BASE}/settings/festival`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetchFirestoreWithAppCheck(`${FS_BASE}/stream_config/ceremony`).then((r) => (r.ok ? r.json() : null)).catch(() => null)
      ]);
      const home = homeRes && homeRes.fields ? decodeFirestoreDoc(homeRes) : null;
      const ed2027 = ed2027Res && ed2027Res.fields ? decodeFirestoreDoc(ed2027Res) : null;
      const festSet = settingsRes && settingsRes.fields ? decodeFirestoreDoc(settingsRes) : null;
      const ceremonyCfg = ceremonyCfgRes && ceremonyCfgRes.fields ? decodeFirestoreDoc(ceremonyCfgRes) : null;

      if (festSet && festSet.selectedYear) meta.editionYear = String(festSet.selectedYear);
      if (ed2027 && ed2027.themeEn) meta.themeEn = coerceEnglishText(ed2027.themeEn, meta.themeEn);
      else if (home && home.themeEn) meta.themeEn = coerceEnglishText(home.themeEn, meta.themeEn);
      meta.themeLt = meta.themeEn;
      if (ed2027 && ed2027.dateEn) meta.dateText = coerceEnglishText(ed2027.dateEn, meta.dateText);

      if (ceremonyCfg) {
        meta = normalizeCeremonyMeta({ ...meta, ...ceremonyCfg });
      } else {
        meta = normalizeCeremonyMeta(meta);
      }
    } catch {}

    // 2. Express /api/submissions and /api/broadcast/overlay when local server exists
    let loadedFromServer = false;
    try {
      const hasServer = root.FestivalApi && typeof root.FestivalApi.hasServer === "function"
        ? await root.FestivalApi.hasServer().catch(() => false)
        : false;
      if (hasServer) {
        const [subsRes, overlayRes] = await Promise.all([
          fetch("/api/submissions").catch(() => null),
          fetch("/api/broadcast/overlay").catch(() => null)
        ]);
        if (subsRes && subsRes.ok) {
          const data = await subsRes.json().catch(() => null);
          const rows = (data && data.submissions) || [];
          rows.forEach((row) => {
            if (row && row.id) mergedFilms.set(row.id, row);
          });
          loadedFromServer = rows.length > 0;
        }
        if (overlayRes && overlayRes.ok) {
          const ov = await overlayRes.json().catch(() => null);
          if (ov && ov.ceremonyConfig && typeof ov.ceremonyConfig === "object") {
            meta = normalizeCeremonyMeta({ ...meta, ...ov.ceremonyConfig });
          }
        }
      }
    } catch {}

    // 3. Public Firestore REST query (inVoting == true || isWinner == true)
    if (!loadedFromServer) {
      try {
        const queryBody = (field) => JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: "submissions" }],
            where: {
              fieldFilter: {
                field: { fieldPath: field },
                op: "EQUAL",
                value: { booleanValue: true }
              }
            }
          }
        });
        const [inVotingRes, winnerRes] = await Promise.all([
          fetchFirestoreWithAppCheck(`${FS_BASE}:runQuery`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: queryBody("inVoting")
          }).catch(() => null),
          fetchFirestoreWithAppCheck(`${FS_BASE}:runQuery`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: queryBody("isWinner")
          }).catch(() => null)
        ]);

        for (const res of [inVotingRes, winnerRes]) {
          if (!res || !res.ok) continue;
          const rows = await res.json().catch(() => []);
          if (!Array.isArray(rows)) continue;
          rows.forEach((row) => {
            if (!row || !row.document) return;
            const d = decodeFirestoreDoc(row.document);
            delete d.email;
            delete d.phone;
            mergedFilms.set(d.id, d);
          });
        }
      } catch {}
    }

    return {
      meta,
      films: Array.from(mergedFilms.values())
    };
  }

  function renderCurrentSlide() {
    const slide = state.slides[state.currentIndex];
    const rootEl = document.getElementById("ceremonySlideRoot");
    const topSection = document.getElementById("ceremonyTopSection");
    const topEdition = document.getElementById("ceremonyTopEdition");
    const topCounter = document.getElementById("ceremonyTopCounter");
    const hudCounter = document.getElementById("hudSlideCounter");
    if (!slide || !rootEl) return;

    applyCeremonyVisualTokens(state.meta, document);

    rootEl.style.animation = "none";
    void rootEl.offsetWidth;
    rootEl.style.animation = "";
    rootEl.innerHTML = renderSlideMarkup(slide);

    const counterLabel = `${padTwo(state.currentIndex + 1)} / ${padTwo(state.slides.length)}`;
    if (topSection) topSection.textContent = slide.sectionLabel || "Ceremony";
    if (topEdition) topEdition.textContent = `${state.meta.editionYear}`;
    if (topCounter) topCounter.textContent = counterLabel;
    if (hudCounter) hudCounter.textContent = counterLabel;

    if (slide.type === "outro" && state.meta.showOutroQr !== false) {
      const qrBox = document.getElementById("outroQrContainer");
      if (qrBox && root.FestivalQR && typeof root.FestivalQR.render === "function") {
        root.FestivalQR.render(slide.votingUrl || VOTING_URL, qrBox, {
          size: 220,
          colorDark: "#09140E"
        });
      }
    }

    renderDrawerList();
  }

  function renderDrawerList() {
    const listEl = document.getElementById("sceneDrawerList");
    if (!listEl) return;
    listEl.innerHTML = state.slides.map((s, idx) => `
      <button
        type="button"
        class="scene-jump-btn ${idx === state.currentIndex ? "current" : ""}"
        data-slide-idx="${idx}"
      >
        <span>${escapeHtml(s.drawerLabel || s.sectionLabel || `Scene ${idx + 1}`)}</span>
        <span class="scene-jump-idx">${padTwo(idx + 1)}</span>
      </button>
    `).join("");
  }

  function goToSlide(idx) {
    if (!state.slides.length) return;
    const total = state.slides.length;
    state.currentIndex = ((idx % total) + total) % total;
    renderCurrentSlide();
  }

  function nextSlide() {
    goToSlide(state.currentIndex + 1);
  }

  function prevSlide() {
    goToSlide(state.currentIndex - 1);
  }

  function setAutoPlay(enabled) {
    state.autoPlay = Boolean(enabled);
    if (state.autoTimerId) {
      clearInterval(state.autoTimerId);
      state.autoTimerId = null;
    }
    if (state.autoPlay) {
      state.autoTimerId = setInterval(nextSlide, state.autoIntervalMs);
    }
    const btn = document.getElementById("btnAutoPlay");
    if (btn) {
      btn.classList.toggle("active", state.autoPlay);
      btn.textContent = state.autoPlay ? "⏸ Pause" : "▶ Autoplay";
    }
  }

  async function refreshCeremonyData(preserveActiveSlide = true) {
    const prevSlideId = preserveActiveSlide && state.slides[state.currentIndex]
      ? state.slides[state.currentIndex].id
      : null;

    const { meta, films } = await loadFestivalMetaAndFilms();
    state.meta = meta;
    state.films = films;
    state.slides = buildCeremonySlides({ films: state.films, festivalMeta: state.meta });

    if (prevSlideId) {
      const matched = state.slides.findIndex((s) => s.id === prevSlideId);
      state.currentIndex = matched >= 0 ? matched : Math.min(state.currentIndex, state.slides.length - 1);
    } else {
      state.currentIndex = 0;
    }

    renderCurrentSlide();
  }

  function bindPresenterControls() {
    const prevBtn = document.getElementById("btnPrevSlide");
    const nextBtn = document.getElementById("btnNextSlide");
    const autoBtn = document.getElementById("btnAutoPlay");
    const intervalSel = document.getElementById("selectAutoInterval");
    const drawerBtn = document.getElementById("btnToggleDrawer");
    const closeDrawerBtn = document.getElementById("btnCloseDrawer");
    const drawer = document.getElementById("sceneDrawer");
    const drawerList = document.getElementById("sceneDrawerList");
    const refreshBtn = document.getElementById("btnRefreshData");
    const fsBtn = document.getElementById("btnFullscreen");
    const hideBtn = document.getElementById("btnHideHud");
    const guidesBtn = document.getElementById("btnToggleGuides");
    const guidesEl = document.getElementById("gd");

    const toggleGuides = () => {
      if (!guidesEl) return;
      const isOn = guidesEl.classList.toggle("on");
      if (guidesBtn) guidesBtn.classList.toggle("active", isOn);
    };

    if (prevBtn) prevBtn.addEventListener("click", prevSlide);
    if (nextBtn) nextBtn.addEventListener("click", nextSlide);
    if (autoBtn) autoBtn.addEventListener("click", () => setAutoPlay(!state.autoPlay));
    if (intervalSel) {
      intervalSel.addEventListener("change", (e) => {
        state.autoIntervalMs = Math.max(3000, Number(e.target.value) || 12000);
        if (state.autoPlay) setAutoPlay(true);
      });
    }
    if (drawerBtn && drawer) {
      drawerBtn.addEventListener("click", () => drawer.classList.toggle("open"));
    }
    if (closeDrawerBtn && drawer) {
      closeDrawerBtn.addEventListener("click", () => drawer.classList.remove("open"));
    }
    if (drawerList) {
      drawerList.addEventListener("click", (e) => {
        const btn = e.target.closest("button[data-slide-idx]");
        if (!btn) return;
        goToSlide(Number(btn.dataset.slideIdx || 0));
        if (drawer) drawer.classList.remove("open");
      });
    }
    if (refreshBtn) {
      refreshBtn.addEventListener("click", () => refreshCeremonyData(true));
    }
    if (guidesBtn) {
      guidesBtn.addEventListener("click", toggleGuides);
    }
    if (fsBtn) {
      fsBtn.addEventListener("click", () => {
        if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
          document.documentElement.requestFullscreen().catch(() => {});
        } else if (document.fullscreenElement && document.exitFullscreen) {
          document.exitFullscreen().catch(() => {});
        }
      });
    }
    if (hideBtn) {
      hideBtn.addEventListener("click", () => document.body.classList.toggle("hud-hidden"));
    }

    document.addEventListener("keydown", (e) => {
      if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "SELECT" || e.target.tagName === "TEXTAREA")) {
        return;
      }
      if (e.key === "ArrowRight" || e.key === " ") {
        e.preventDefault();
        nextSlide();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        prevSlide();
      } else if (e.key === "g" || e.key === "G") {
        toggleGuides();
      } else if (e.key === "h" || e.key === "H") {
        document.body.classList.toggle("hud-hidden");
      } else if (e.key === "p" || e.key === "P") {
        setAutoPlay(!state.autoPlay);
      } else if (e.key === "m" || e.key === "M") {
        if (drawer) drawer.classList.toggle("open");
      } else if (e.key === "r" || e.key === "R") {
        refreshCeremonyData(true);
      } else if (e.key === "f" || e.key === "F") {
        if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
          document.documentElement.requestFullscreen().catch(() => {});
        } else if (document.fullscreenElement && document.exitFullscreen) {
          document.exitFullscreen().catch(() => {});
        }
      } else if (e.key === "Escape" && drawer) {
        drawer.classList.remove("open");
      }
    });
  }

  function fitCeremonyStage() {
    if (typeof document === "undefined" || typeof window === "undefined") return;
    const stage = document.getElementById("stage");
    if (!stage) return;
    const k = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    stage.style.transform = `scale(${k}) translate(-50%, -50%)`;
    stage.style.transformOrigin = "0 0";
  }

  async function initCeremony() {
    if (typeof document === "undefined") return;
    const params = new URLSearchParams(root.location ? root.location.search : "");
    if (params.get("obs") === "1") {
      document.body.classList.add("obs-clean");
    }
    const guidesEl = document.getElementById("gd");
    if (guidesEl && params.get("guides") === "1") {
      guidesEl.classList.add("on");
      const guidesBtn = document.getElementById("btnToggleGuides");
      if (guidesBtn) guidesBtn.classList.add("active");
    }

    fitCeremonyStage();
    if (typeof window !== "undefined") {
      window.addEventListener("resize", fitCeremonyStage);
    }

    // Immediate initial render with Intro slide so there is zero blank flash
    state.slides = buildCeremonySlides({ films: [], festivalMeta: state.meta });
    renderCurrentSlide();
    bindPresenterControls();

    await refreshCeremonyData(false);

    const requestedSlide = params.get("slide");
    if (requestedSlide) {
      const idx = state.slides.findIndex((s) => s.id === requestedSlide);
      if (idx >= 0) goToSlide(idx);
      else if (!Number.isNaN(Number(requestedSlide))) goToSlide(Number(requestedSlide));
    }

    if (params.get("auto") === "1") {
      setAutoPlay(true);
    }

    state.pollTimerId = setInterval(() => {
      refreshCeremonyData(true);
    }, 15000);
  }

  root.FestivalCeremony = {
    DEFAULT_FESTIVAL_META,
    classifyCategory,
    groupFilmsForCeremony,
    buildCeremonySlides,
    renderSlideMarkup,
    formatStudentName,
    normalizeCeremonyMeta,
    applyCeremonyVisualTokens,
    coerceEnglishText,
    translateCategoryEnglish,
    translateLocationEnglish,
    translateAwardEnglish,
    VOTING_URL,
    VOTING_DISPLAY_URL,
    TRANSPARENT_LOGO_SRC,
    WHITE_BADGE_LOGO_SRC
  };

  if (typeof document !== "undefined") {
    const bootIfStagePresent = () => {
      if (document.getElementById("ceremonySlideRoot")) {
        initCeremony();
      }
    };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", bootIfStagePresent);
    } else {
      bootIfStagePresent();
    }
  }
})(typeof window !== "undefined" ? window : globalThis);
