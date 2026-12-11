import { db } from "./firebase-init.js";
import { initAuth } from "./auth.js";
import {
  initSubmissions,
  subscribeSubmissions,
  unsubscribeSubmissionsListener,
  getSubmissionsList
} from "./submissions.js";
import {
  initSettings,
  subscribeSettings,
  unsubscribeSettingsListener,
  evaluateAdminPrivileges
} from "./settings.js";
import {
  initContent,
  subscribeContent,
  unsubscribeContentListener
} from "./content.js";
import {
  initUsers,
  subscribeUsers,
  unsubscribeUsersListener,
  evaluateUserManagementAccess
} from "./users.js";
import { initInviteModal } from "./invite-modal.js";
import {
  initVotingAnalytics,
  loadVotingAnalytics,
  subscribeVotingAnalytics,
  unsubscribeVotingAnalyticsListener
} from "./voting-analytics.js";
import {
  initJuryMembers,
  subscribeJuryMembers,
  unsubscribeJuryMembersListener
} from "./jury-members.js";
import { initStreamAdmin, loadStreamData } from "./stream-admin.js";
import { initNotificationsLog, loadActivityLogs } from "./notifications-log.js";
import { initDiagnostics, loadDiagnosticsData } from "./diagnostics.js";
import { showToast } from "./ui-feedback.js";

function bootAdmin() {
  // 1. Initialize Authentication FIRST so the login interface is immediately responsive
  try {
    initAuth({
      onLoginSuccess: async (user) => {
        try { evaluateAdminPrivileges(user); } catch (e) { console.error("evaluateAdminPrivileges error:", e); }
        let hasUserManagementAccess = false;
        try {
          hasUserManagementAccess = await evaluateUserManagementAccess(user);
        } catch (e) {
          console.error("evaluateUserManagementAccess error:", e);
        }
        try { subscribeSubmissions(); } catch (e) { console.error("subscribeSubmissions error:", e); }
        try { subscribeContent(); } catch (e) { console.error("subscribeContent error:", e); }
        try { subscribeVotingAnalytics(); } catch (e) { console.error("subscribeVotingAnalytics error:", e); }
        try { subscribeJuryMembers(); } catch (e) { console.error("subscribeJuryMembers error:", e); }
        try { loadVotingAnalytics(); } catch (e) { console.error("loadVotingAnalytics error:", e); }
        try { loadStreamData(); } catch (e) { console.error("loadStreamData error:", e); }
        try { loadActivityLogs(); } catch (e) { console.error("loadActivityLogs error:", e); }
        if (hasUserManagementAccess) {
          try { subscribeUsers(); } catch (e) { console.error("subscribeUsers error:", e); }
        }
        try { loadDiagnosticsData(); } catch (e) { console.error("loadDiagnosticsData error:", e); }
        try { subscribeSettings(); } catch (e) { console.error("subscribeSettings error:", e); }
        try { if (window.refreshBroadcastOverlaySelects) window.refreshBroadcastOverlaySelects(); } catch (e) {}
      },
      onLogout: () => {
        try { evaluateUserManagementAccess(null); } catch (e) { console.error(e); }
        try { unsubscribeSubmissionsListener(); } catch (e) { console.error(e); }
        try { unsubscribeContentListener(); } catch (e) { console.error(e); }
        try { unsubscribeVotingAnalyticsListener(); } catch (e) { console.error(e); }
        try { unsubscribeJuryMembersListener(); } catch (e) { console.error(e); }
        try { unsubscribeUsersListener(); } catch (e) { console.error(e); }
        try { unsubscribeSettingsListener(); } catch (e) { console.error(e); }
      }
    });
  } catch (authInitErr) {
    console.error("Critical error in initAuth:", authInitErr);
  }

  // 2. Initialize management panel tabs and subsystems
  try { initSubmissions(); } catch (e) { console.error("initSubmissions error:", e); }
  try { initJuryMembers(); } catch (e) { console.error("initJuryMembers error:", e); }
  try { initVotingAnalytics(); } catch (e) { console.error("initVotingAnalytics error:", e); }
  try { initStreamAdmin(); } catch (e) { console.error("initStreamAdmin error:", e); }
  try { initGraphicsManager(); } catch (e) { console.error("initGraphicsManager error:", e); }
  try { initContent(); } catch (e) { console.error("initContent error:", e); }
  try { initNotificationsLog(); } catch (e) { console.error("initNotificationsLog error:", e); }
  try { initDiagnostics(); } catch (e) { console.error("initDiagnostics error:", e); }
  try { initUsers(); } catch (e) { console.error("initUsers error:", e); }
  try { initInviteModal(); } catch (e) { console.error("initInviteModal error:", e); }
  try { initSettings(); } catch (e) { console.error("initSettings error:", e); }
  try { initTabNavigation(); } catch (e) { console.error("initTabNavigation error:", e); }
  try { initMobileSidebarToggle(); } catch (e) { console.error("initMobileSidebarToggle error:", e); }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootAdmin);
} else {
  bootAdmin();
}

function initTabNavigation() {
  const sectionTitles = {
    dashboard: "Apžvalga",
    submissions: "Paraiškos",
    voting: "Balsavimas ir žiūri",
    content: "Turinys",
    streamGraphics: "Transliacija ir grafika",
    users: "Komanda",
    settings: "Nustatymai",
    notifications: "Veiklos žurnalas",
    diagnostics: "Sistemos diagnostika"
  };

  const allContentIds = [
    "dashboardTab",
    "submissionsTab",
    "votingTab",
    "streamTab",
    "graphicsTab",
    "contentTab",
    "usersTab",
    "notificationsTab",
    "diagnosticsTab",
    "settingsTab"
  ];

  const streamSubTabs = [
    { btn: "tabStreamBtn", content: "streamTab" },
    { btn: "tabGraphicsBtn", content: "graphicsTab" }
  ];

  let activeStreamSub = "tabStreamBtn";

  function syncNavHighlights(sectionKey) {
    document.querySelectorAll("[data-admin-section]").forEach((el) => {
      el.classList.toggle("active", el.getAttribute("data-admin-section") === sectionKey);
    });
    const titleElem = document.getElementById("adminCurrentSectionTitle");
    if (titleElem) {
      titleElem.textContent = sectionTitles[sectionKey] || "Apžvalga";
    }
  }

  function showOnlyTabContent(targetId) {
    allContentIds.forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.classList.toggle("d-none", id !== targetId);
    });
  }

  function toggleSubNavGroups(sectionKey) {
    const streamNav = document.getElementById("streamGraphicsSubNav");
    if (streamNav) streamNav.classList.toggle("d-none", sectionKey !== "streamGraphics");
  }

  function activateSubTab(groupList, btnId) {
    groupList.forEach((item) => {
      const b = document.getElementById(item.btn);
      if (b) b.classList.toggle("active", item.btn === btnId);
    });
    const matched = groupList.find((item) => item.btn === btnId) || groupList[0];
    if (matched) {
      showOnlyTabContent(matched.content);
    }
  }

  function closeMobileSheet() {
    const sheet = document.getElementById("adminMobileSheet");
    const backdrop = document.getElementById("adminMobileSheetBackdrop");
    const openBtn = document.getElementById("btnOpenMobileMenuSheet");
    if (sheet) {
      sheet.classList.remove("is-open");
      sheet.classList.add("d-none");
    }
    if (backdrop) {
      backdrop.classList.remove("is-open");
      backdrop.classList.add("d-none");
    }
    if (openBtn) openBtn.setAttribute("aria-expanded", "false");
  }

  function activateSection(sectionKey) {
    if (sectionKey === "users") {
      const usersBtn = document.getElementById("tabUsersBtn");
      if (usersBtn && usersBtn.classList.contains("d-none")) return;
    }

    toggleSubNavGroups(sectionKey);
    syncNavHighlights(sectionKey);

    if (sectionKey === "dashboard") {
      showOnlyTabContent("dashboardTab");
    } else if (sectionKey === "submissions") {
      showOnlyTabContent("submissionsTab");
    } else if (sectionKey === "voting") {
      showOnlyTabContent("votingTab");
    } else if (sectionKey === "content") {
      showOnlyTabContent("contentTab");
    } else if (sectionKey === "streamGraphics") {
      activateSubTab(streamSubTabs, activeStreamSub);
    } else if (sectionKey === "users") {
      showOnlyTabContent("usersTab");
    } else if (sectionKey === "settings") {
      showOnlyTabContent("settingsTab");
    } else if (sectionKey === "notifications") {
      showOnlyTabContent("notificationsTab");
      try { loadActivityLogs(); } catch (e) {}
    } else if (sectionKey === "diagnostics") {
      showOnlyTabContent("diagnosticsTab");
      try { loadDiagnosticsData(); } catch (e) {}
    }

    closeMobileSheet();
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  // Bind all sidebar, mobile bottom nav, and mobile sheet primary section triggers
  document.querySelectorAll("[data-admin-section]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.getAttribute("data-admin-section");
      if (target) activateSection(target);
    });
  });

  // Bind sub-tabs inside "Transliacija ir grafika"
  streamSubTabs.forEach((item) => {
    const b = document.getElementById(item.btn);
    if (!b) return;
    b.addEventListener("click", () => {
      activeStreamSub = item.btn;
      toggleSubNavGroups("streamGraphics");
      syncNavHighlights("streamGraphics");
      activateSubTab(streamSubTabs, item.btn);
    });
  });

  // Top header bell button opens activity log cleanly without taking a menu slot
  const topBellBtn = document.getElementById("btnHeaderNotifications");
  if (topBellBtn) {
    topBellBtn.addEventListener("click", () => activateSection("notifications"));
  }

  // Keep mobile sheet "Komanda" item synchronized with #tabUsersBtn visibility
  const sidebarUsersBtn = document.getElementById("tabUsersBtn");
  const sheetUsersBtn = document.getElementById("mobileSheetUsersBtn");
  if (sidebarUsersBtn && sheetUsersBtn) {
    const syncUsersVisibility = () => {
      sheetUsersBtn.classList.toggle("d-none", sidebarUsersBtn.classList.contains("d-none"));
    };
    syncUsersVisibility();
    if (typeof MutationObserver !== "undefined") {
      const obs = new MutationObserver(syncUsersVisibility);
      obs.observe(sidebarUsersBtn, { attributes: true, attributeFilter: ["class"] });
    }
  }

  // Mirror logout clicks from sidebar footer and mobile sheet
  ["sidebarLogoutMirrorBtn", "mobileSheetLogoutBtn"].forEach((mirrorId) => {
    const mirrorBtn = document.getElementById(mirrorId);
    if (mirrorBtn) {
      mirrorBtn.addEventListener("click", () => {
        closeMobileSheet();
        document.getElementById("logoutBtn")?.click();
      });
    }
  });
}

function initMobileSidebarToggle() {
  const openBtn = document.getElementById("btnOpenMobileMenuSheet");
  const closeBtn = document.getElementById("btnCloseMobileMenuSheet");
  const sheet = document.getElementById("adminMobileSheet");
  const backdrop = document.getElementById("adminMobileSheetBackdrop");

  function openSheet() {
    if (!sheet || !backdrop) return;
    backdrop.classList.remove("d-none");
    sheet.classList.remove("d-none");
    requestAnimationFrame(() => {
      backdrop.classList.add("is-open");
      sheet.classList.add("is-open");
    });
    if (openBtn) openBtn.setAttribute("aria-expanded", "true");
  }

  function closeSheet() {
    if (!sheet || !backdrop) return;
    sheet.classList.remove("is-open");
    backdrop.classList.remove("is-open");
    if (openBtn) openBtn.setAttribute("aria-expanded", "false");
    setTimeout(() => {
      if (!sheet.classList.contains("is-open")) {
        sheet.classList.add("d-none");
        backdrop.classList.add("d-none");
      }
    }, 180);
  }

  if (openBtn) {
    openBtn.addEventListener("click", () => {
      if (sheet && sheet.classList.contains("is-open")) {
        closeSheet();
      } else {
        openSheet();
      }
    });
  }
  if (closeBtn) closeBtn.addEventListener("click", closeSheet);
  if (backdrop) backdrop.addEventListener("click", closeSheet);
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (sheet && sheet.classList.contains("is-open")) {
      closeSheet();
    }
    const entryModal = document.getElementById("entryModal");
    if (entryModal && entryModal.classList.contains("active")) {
      document.getElementById("modalCloseBtn")?.click();
    }
    [
      "judgeEvalModal",
      "winnerEditModal",
      "tokenQrModal",
      "contentPreviewModal",
      "userEditModal",
      "userDeleteModal",
      "userInviteModal",
      "passwordResetModal",
      "taskModal"
    ].forEach((modalId) => {
      const m = document.getElementById(modalId);
      if (m && !m.classList.contains("d-none")) {
        m.classList.add("d-none");
        m.classList.remove("active");
      }
    });
  });
}

function formatDirectorName(film) {
  if (!film) return "";
  const full = [film.directorFirstName, film.directorLastName]
    .filter((v) => typeof v === "string" && v.trim())
    .join(" ")
    .trim();
  return full || film.director || film.directorName || film.name || "";
}

async function hasBackendServer() {
  if (window.FestivalApi && typeof window.FestivalApi.hasServer === "function") {
    try {
      return await window.FestivalApi.hasServer();
    } catch {
      return false;
    }
  }
  return false;
}

function initGraphicsManager() {
  const npSelect = document.getElementById("graphicsNowPlayingSelect");
  const nextSelect = document.getElementById("graphicsNextSelect");
  const publicCb = document.getElementById("graphicsPublicVisible");
  const saveBtn = document.getElementById("btnSaveBroadcastOverlay");
  const resetBtn = document.getElementById("btnResetCeremonyGraphics");
  const previewTitle = document.getElementById("previewOverlayTitle");
  const previewDir = document.getElementById("previewOverlayDirector");

  const btnCeremonyHtml = document.getElementById("btnDownloadCeremonyHtml");
  const btnH2hHtml = document.getElementById("btnDownloadH2hHtml");
  const btnH2hJson = document.getElementById("btnDownloadH2hJson");
  const btnH2hCsv = document.getElementById("btnDownloadH2hCsv");
  const btnVotingCsv = document.getElementById("btnDownloadVotingCsv");

  const previewFrame = document.getElementById("gfxLivePreviewFrame");
  const previewSceneTabs = document.getElementById("gfxPreviewSceneTabs");
  const previewFilmSelect = document.getElementById("gfxPreviewFilmSelect");

  let allFilms = [];
  let cachedOverlayState = null;
  let cachedCeremonyMeta = null;
  let activePreviewScene = "intro";

  function getDefaultCeremonyMeta() {
    if (window.FestivalCeremony && window.FestivalCeremony.DEFAULT_FESTIVAL_META) {
      return { ...window.FestivalCeremony.DEFAULT_FESTIVAL_META };
    }
    return {
      editionYear: "2027",
      festivalName: "Ąžuolynas",
      festivalSubtitle: "International Students Film Festival",
      organizer: "Kauno Tarptautinė Gimnazija · Vytauto pr. 50, Kaunas",
      themeLt: "Mano pašaukimas",
      themeEn: "My Purpose",
      dateText: "2027 m. pavasaris · Kaunas",
      introLogoMode: "transparent",
      introLogoUrl: "",
      cat1Eyebrow: "I Kategorija · Junior",
      cat1Title: "Jaunieji kino kūrėjai",
      cat1Desc: "",
      cat2Eyebrow: "II Kategorija · Senior",
      cat2Title: "Vyresnieji kino kūrėjai",
      cat2Desc: "",
      outroEyebrow: "Ačiū visiems kūrėjams ir žiūrovams",
      outroHeading: "Atiduokite balsą už mėgstamiausią filmą",
      outroBody: "Nuskenuokite QR kodą telefonu arba apsilankykite balsavimo puslapyje ir išrinkite žiūrovų simpatijų laureatą.",
      outroQrCaption: "Skenuokite ir balsuokite",
      outroCredits: "",
      showOutroQr: true,
      votingUrl: "https://www.azuolynasfilmfestival.lt/voting.html",
      votingDisplayUrl: "www.azuolynasfilmfestival.lt/voting.html",
      accentColor: "#C2AA7E",
      surfaceColor: "#102218",
      bgColor: "#09140E",
      bgImageUrl: "",
      showFilmDuration: true,
      showFilmSynopsis: true,
      defaultSponsorName: "",
      defaultSponsorLogoUrl: "",
      defaultSponsorInfo: ""
    };
  }

  function normalizeHex(val, fallback) {
    if (typeof val !== "string") return fallback;
    const t = val.trim();
    return /^#[0-9a-fA-F]{6}$/.test(t) ? t.toUpperCase() : fallback;
  }

  function valOf(id, fallback = "") {
    const el = document.getElementById(id);
    return el ? String(el.value || "") : fallback;
  }

  function setVal(id, value) {
    const el = document.getElementById(id);
    if (el && value !== undefined && value !== null) {
      el.value = String(value);
    }
  }

  function checkOf(id, fallback = true) {
    const el = document.getElementById(id);
    return el ? Boolean(el.checked) : fallback;
  }

  function setCheck(id, value) {
    const el = document.getElementById(id);
    if (el && typeof value === "boolean") {
      el.checked = value;
    }
  }

  function readCeremonyMetaFromForm() {
    const defaults = getDefaultCeremonyMeta();
    const votingUrlRaw = valOf("gfxVotingUrl", defaults.votingUrl).trim() || defaults.votingUrl;
    const votingDisplay = votingUrlRaw.replace(/^https?:\/\//i, "");
    const raw = {
      ...defaults,
      editionYear: valOf("gfxEditionYear", defaults.editionYear).trim() || defaults.editionYear,
      dateText: valOf("gfxDateText", defaults.dateText).trim() || defaults.dateText,
      festivalName: valOf("gfxFestivalName", defaults.festivalName).trim() || defaults.festivalName,
      festivalSubtitle: valOf("gfxFestivalSubtitle", defaults.festivalSubtitle).trim() || defaults.festivalSubtitle,
      organizer: valOf("gfxOrganizer", defaults.organizer).trim() || defaults.organizer,
      themeLt: valOf("gfxThemeLt", defaults.themeLt).trim(),
      themeEn: valOf("gfxThemeEn", defaults.themeEn).trim(),
      introLogoMode: valOf("gfxIntroLogoMode", defaults.introLogoMode) || "transparent",
      introLogoUrl: valOf("gfxIntroLogoUrl", "").trim(),
      cat1Title: valOf("gfxCat1Title", defaults.cat1Title).trim() || defaults.cat1Title,
      cat1Desc: valOf("gfxCat1Desc", "").trim(),
      cat2Title: valOf("gfxCat2Title", defaults.cat2Title).trim() || defaults.cat2Title,
      cat2Desc: valOf("gfxCat2Desc", "").trim(),
      accentColor: normalizeHex(valOf("gfxAccentHex", defaults.accentColor), defaults.accentColor),
      surfaceColor: normalizeHex(valOf("gfxSurfaceHex", defaults.surfaceColor), defaults.surfaceColor),
      bgColor: normalizeHex(valOf("gfxBgHex", defaults.bgColor), defaults.bgColor),
      bgImageUrl: valOf("gfxBgImageUrl", "").trim(),
      showFilmDuration: checkOf("gfxShowFilmDuration", true),
      showFilmSynopsis: checkOf("gfxShowFilmSynopsis", true),
      defaultSponsorName: valOf("gfxDefaultSponsorName", "").trim(),
      defaultSponsorLogoUrl: valOf("gfxDefaultSponsorLogo", "").trim(),
      outroEyebrow: valOf("gfxOutroEyebrow", defaults.outroEyebrow).trim() || defaults.outroEyebrow,
      outroHeading: valOf("gfxOutroHeading", defaults.outroHeading).trim() || defaults.outroHeading,
      outroBody: valOf("gfxOutroBody", defaults.outroBody).trim() || defaults.outroBody,
      votingUrl: votingUrlRaw,
      votingDisplayUrl: votingDisplay,
      outroQrCaption: valOf("gfxOutroQrCaption", defaults.outroQrCaption).trim() || defaults.outroQrCaption,
      outroCredits: valOf("gfxOutroCredits", "").trim(),
      showOutroQr: checkOf("gfxShowOutroQr", true)
    };
    if (window.FestivalCeremony && typeof window.FestivalCeremony.normalizeCeremonyMeta === "function") {
      return window.FestivalCeremony.normalizeCeremonyMeta(raw);
    }
    return raw;
  }

  function applyCeremonyMetaToForm(meta) {
    const m = (window.FestivalCeremony && typeof window.FestivalCeremony.normalizeCeremonyMeta === "function")
      ? window.FestivalCeremony.normalizeCeremonyMeta(meta)
      : { ...getDefaultCeremonyMeta(), ...(meta || {}) };
    cachedCeremonyMeta = m;

    setVal("gfxEditionYear", m.editionYear);
    setVal("gfxDateText", m.dateText);
    setVal("gfxFestivalName", m.festivalName);
    setVal("gfxFestivalSubtitle", m.festivalSubtitle);
    setVal("gfxOrganizer", m.organizer);
    setVal("gfxThemeLt", m.themeLt);
    setVal("gfxThemeEn", m.themeEn);
    setVal("gfxIntroLogoMode", m.introLogoMode || "transparent");
    setVal("gfxIntroLogoUrl", m.introLogoUrl || "");
    setVal("gfxCat1Title", m.cat1Title);
    setVal("gfxCat1Desc", m.cat1Desc || "");
    setVal("gfxCat2Title", m.cat2Title);
    setVal("gfxCat2Desc", m.cat2Desc || "");
    setVal("gfxAccentColor", m.accentColor);
    setVal("gfxAccentHex", m.accentColor);
    setVal("gfxSurfaceColor", m.surfaceColor);
    setVal("gfxSurfaceHex", m.surfaceColor);
    setVal("gfxBgColor", m.bgColor);
    setVal("gfxBgHex", m.bgColor);
    setVal("gfxBgImageUrl", m.bgImageUrl || "");
    setCheck("gfxShowFilmDuration", m.showFilmDuration !== false);
    setCheck("gfxShowFilmSynopsis", m.showFilmSynopsis !== false);
    setVal("gfxDefaultSponsorName", m.defaultSponsorName || "");
    setVal("gfxDefaultSponsorLogo", m.defaultSponsorLogoUrl || "");
    setVal("gfxOutroEyebrow", m.outroEyebrow);
    setVal("gfxOutroHeading", m.outroHeading);
    setVal("gfxOutroBody", m.outroBody);
    setVal("gfxVotingUrl", m.votingUrl);
    setVal("gfxOutroQrCaption", m.outroQrCaption);
    setVal("gfxOutroCredits", m.outroCredits || "");
    setCheck("gfxShowOutroQr", m.showOutroQr !== false);
  }

  function buildQrSvgInline(url) {
    try {
      if (window.FestivalQR && typeof window.FestivalQR.encodeMatrix === "function") {
        const qr = window.FestivalQR.encodeMatrix(url || "https://www.azuolynasfilmfestival.lt/voting.html");
        if (qr && qr.matrix && qr.size) {
          const N = qr.size;
          const total = N + 4;
          let path = "";
          for (let r = 0; r < N; r++) {
            for (let c = 0; c < N; c++) {
              if (qr.matrix[r][c]) path += `M${c + 2},${r + 2}h1v1h-1z`;
            }
          }
          return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="110" height="110" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#FFFFFF"/><path d="${path}" fill="#09140E"/></svg>`;
        }
      }
    } catch {}
    return `<div style="font-size:10px; color:#09140E; font-weight:700;">QR</div>`;
  }

  function renderCeremonyLivePreview() {
    if (!previewFrame) return;
    const meta = readCeremonyMetaFromForm();
    const filmsPool = allFilms.length > 0 ? allFilms : [{
      id: "sample_film_preview",
      filmTitle: "Pirmoji pamoka",
      directorFirstName: "Domantas",
      directorLastName: "Žukauskas",
      age: 15,
      category: "II Kategorija (14-18 m.)",
      location: "Kaunas, Lietuva",
      institution: "Kauno Tarptautinė Gimnazija",
      videoDurationSeconds: 142,
      synopsis: "Trumpametražis mokinio pasakojimas apie kūrybinį kelią ir drąsą rinktis.",
      status: "final",
      inVoting: true
    }];

    const fc = window.FestivalCeremony;
    let slideObj = null;
    let slideHtml = "";
    if (fc && typeof fc.buildCeremonySlides === "function" && typeof fc.renderSlideMarkup === "function") {
      const slides = fc.buildCeremonySlides({ films: filmsPool, festivalMeta: meta });
      if (activePreviewScene === "intro") {
        slideObj = slides.find((s) => s.id === "intro");
      } else if (activePreviewScene === "cat1") {
        slideObj = slides.find((s) => s.id === "cat-1-intro");
      } else if (activePreviewScene === "film") {
        const chosenId = previewFilmSelect && previewFilmSelect.value ? previewFilmSelect.value : "";
        slideObj = (chosenId && slides.find((s) => s.id === `film-${chosenId}`)) || slides.find((s) => s.type === "film");
        if (!slideObj && filmsPool[0]) {
          slideObj = {
            id: `film-${filmsPool[0].id || "sample"}`,
            type: "film",
            categoryTitle: filmsPool[0].category || "Konkursinė programa",
            indexInCategory: 1,
            totalInCategory: 1,
            film: filmsPool[0],
            meta,
            sectionLabel: "Filmo kortelė"
          };
        }
      } else if (activePreviewScene === "noms") {
        slideObj = slides.find((s) => s.id === "nominations-cat1") || slides.find((s) => s.type === "nomination-group");
      } else if (activePreviewScene === "outro") {
        slideObj = slides.find((s) => s.id === "outro");
      }
      if (!slideObj) slideObj = slides[0];
      slideHtml = fc.renderSlideMarkup(slideObj);
      if (slideObj && slideObj.type === "outro") {
        const qrSvg = buildQrSvgInline(meta.votingUrl);
        slideHtml = slideHtml.replace(
          /<div id="outroQrContainer"[^>]*><\/div>/,
          `<div id="outroQrContainer" style="width:110px; height:110px; display:flex; align-items:center; justify-content:center;">${qrSvg}</div>`
        );
      }
    } else {
      slideHtml = `<div style="text-align:center;"><h2>${escapeHtml(meta.festivalName)}</h2><p>${escapeHtml(meta.themeLt)}</p></div>`;
    }

    const bgUrlSafe = meta.bgImageUrl && /^(https:\/\/|assets\/|public\/)/i.test(meta.bgImageUrl)
      ? `linear-gradient(180deg, rgba(6,13,9,0.84) 0%, rgba(9,20,14,0.9) 100%), url("${meta.bgImageUrl.replace(/["'()\\]/g, "")}")`
      : "none";

    previewFrame.srcdoc = `<!DOCTYPE html>
<html lang="lt"><head><meta charset="UTF-8"><base href="/">
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700;12..96,800&family=Schibsted+Grotesk:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
:root{--bg:${meta.bgColor};--surf:${meta.surfaceColor};--oak:${meta.accentColor};--moss:#234632;--leaf:#7FA67E;--bark:#8C6E49;--paper:#DDE3D0;--muted:#9FB09D;--sage:#AEBD9F;--font-display:'Bricolage Grotesque',system-ui,sans-serif;--font-ui:'Schibsted Grotesk',system-ui,sans-serif;}
*{box-sizing:border-box;margin:0;padding:0;}
html,body{width:100%;height:100%;overflow:hidden;background-color:var(--bg);background-image:${bgUrlSafe};background-size:cover;background-position:center;color:var(--paper);font-family:var(--font-ui);}
body{padding:14px 18px;display:flex;flex-direction:column;justify-content:space-between;position:relative;}
.frame{position:fixed;inset:7px;border:1px solid var(--moss);pointer-events:none;}
.topbar{display:flex;justify-content:space-between;font-size:9px;letter-spacing:0.12em;text-transform:uppercase;color:var(--oak);font-weight:700;position:relative;z-index:2;}
.stage{flex:1;display:flex;align-items:center;justify-content:center;position:relative;z-index:2;min-height:0;overflow:hidden;}
.intro-scene{text-align:center;display:flex;flex-direction:column;align-items:center;gap:6px;max-width:92%;}
.intro-logo-white-frame{background:#fff;border:1px solid var(--oak);border-radius:4px;padding:5px 8px;display:inline-flex;}
.intro-logo-img{height:48px;width:auto;object-fit:contain;}
.intro-eyebrow{font-size:8px;letter-spacing:0.16em;text-transform:uppercase;color:var(--oak);font-weight:700;}
.intro-title{font-family:var(--font-display);font-size:28px;font-weight:800;line-height:1.04;text-transform:uppercase;color:var(--paper);}
.intro-subtitle{font-size:12px;color:var(--sage);font-weight:500;}
.intro-rule{width:54px;height:2px;background:var(--oak);}
.intro-theme-block{padding:7px 14px;border:1px solid var(--moss);border-top:2px solid var(--oak);border-radius:4px;background:var(--surf);}
.intro-theme-kicker{font-size:7px;text-transform:uppercase;letter-spacing:0.12em;color:var(--muted);}
.intro-theme-value{font-family:var(--font-display);font-size:13px;font-weight:700;color:var(--oak);}
.intro-meta-row{display:flex;gap:8px;font-size:9px;color:var(--muted);}
.category-scene,.film-scene,.outro-scene,.nominations-scene{width:96%;background:var(--surf);border:1px solid var(--moss);border-top:2px solid var(--oak);border-radius:4px;padding:16px 20px;}
.category-scene{display:grid;grid-template-columns:auto 1fr;gap:18px;align-items:center;}
.cat-numeral-box{padding-right:14px;border-right:1px solid rgba(194,170,126,0.3);}
.cat-numeral{font-family:var(--font-display);font-size:44px;font-weight:800;line-height:0.9;color:var(--oak);}
.cat-numeral-label{font-size:8px;text-transform:uppercase;color:var(--muted);margin-top:4px;}
.cat-eyebrow{font-size:8px;font-weight:700;text-transform:uppercase;letter-spacing:0.14em;color:var(--leaf);}
.cat-heading{font-family:var(--font-display);font-size:22px;font-weight:800;color:var(--paper);margin:3px 0 6px;}
.cat-desc{font-size:10px;line-height:1.45;color:var(--sage);margin-bottom:8px;}
.cat-stats-row{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;border-top:1px solid var(--moss);padding-top:8px;}
.cat-stat-lbl{display:block;font-size:7px;text-transform:uppercase;color:var(--muted);}
.cat-stat-val{font-family:var(--font-display);font-size:11px;font-weight:700;color:var(--paper);}
.film-scene{display:grid;grid-template-columns:1.4fr 0.85fr;gap:14px;align-items:stretch;}
.film-scene.no-sponsor{grid-template-columns:1fr;}
.film-main-col{display:flex;flex-direction:column;gap:8px;}
.film-kicker-bar{display:flex;justify-content:space-between;border-bottom:1px solid var(--moss);padding-bottom:4px;font-size:8px;font-weight:700;text-transform:uppercase;color:var(--oak);}
.film-title{font-family:var(--font-display);font-size:20px;font-weight:800;color:var(--paper);line-height:1.1;}
.film-director-line{font-size:12px;font-weight:600;color:var(--leaf);margin-top:2px;}
.film-meta-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:7px 0;border-top:1px solid var(--moss);border-bottom:1px solid var(--moss);}
.film-meta-label{display:block;font-size:7px;text-transform:uppercase;color:var(--muted);}
.film-meta-value{font-size:9px;font-weight:600;color:var(--paper);}
.film-synopsis{font-size:10px;line-height:1.45;color:var(--sage);display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;}
.film-sponsor-col{background:var(--bg);border:1px solid var(--moss);border-radius:4px;padding:10px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;text-align:center;}
.sponsor-kicker{font-size:7px;text-transform:uppercase;letter-spacing:0.12em;color:var(--oak);font-weight:700;}
.sponsor-white-card{background:#fff;border:1px solid var(--oak);border-radius:4px;padding:6px 10px;}
.sponsor-white-card img{max-height:44px;max-width:110px;object-fit:contain;}
.sponsor-title{font-size:11px;font-weight:700;color:var(--paper);}
.sponsor-note{font-size:8px;color:var(--muted);}
.nominations-scene{display:flex;flex-direction:column;gap:8px;max-height:100%;}
.nom-header{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:1px solid var(--moss);padding-bottom:6px;}
.nom-eyebrow{font-size:8px;text-transform:uppercase;color:var(--oak);font-weight:700;}
.nom-heading{font-family:var(--font-display);font-size:17px;font-weight:800;color:var(--paper);}
.nom-subtitle{font-size:8px;color:var(--muted);}
.nom-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;}
.nom-card{background:var(--bg);border:1px solid var(--moss);border-radius:4px;padding:8px 10px;}
.nom-card.is-winner{border-color:var(--oak);border-top:2px solid var(--oak);}
.nom-award-row{display:flex;justify-content:space-between;font-size:7px;text-transform:uppercase;color:var(--oak);font-weight:700;}
.nom-film-title{font-family:var(--font-display);font-size:11px;font-weight:700;color:var(--paper);margin:3px 0 2px;}
.nom-film-author{font-size:9px;color:var(--leaf);}
.nom-film-school,.nom-nominees-footer,.nom-sponsor-inline{display:none;}
.outro-scene{display:grid;grid-template-columns:1.3fr auto;gap:16px;align-items:center;}
.outro-eyebrow{font-size:8px;text-transform:uppercase;letter-spacing:0.14em;color:var(--oak);font-weight:700;}
.outro-heading{font-family:var(--font-display);font-size:20px;font-weight:800;color:var(--paper);margin:4px 0 6px;line-height:1.1;}
.outro-body{font-size:10px;color:var(--sage);line-height:1.45;margin-bottom:8px;}
.outro-url-box{background:var(--bg);border:1px solid var(--bark);border-radius:4px;padding:6px 10px;display:inline-flex;flex-direction:column;}
.outro-url-label{font-size:7px;text-transform:uppercase;color:var(--muted);}
.outro-url-val{font-family:var(--font-display);font-size:10px;font-weight:700;color:var(--oak);}
.outro-credits{font-size:8px;color:var(--muted);margin-top:8px;border-top:1px solid var(--moss);padding-top:5px;}
.outro-qr-col{display:flex;flex-direction:column;align-items:center;gap:6px;}
.outro-qr-frame{background:#fff;border:2px solid var(--oak);border-radius:4px;padding:8px;display:flex;align-items:center;justify-content:center;}
.outro-qr-caption{font-size:8px;text-transform:uppercase;font-weight:700;color:var(--oak);}
</style></head>
<body>
  <div class="frame"></div>
  <div class="topbar"><span>AISFF &middot; ${escapeHtml((slideObj && slideObj.sectionLabel) || "Ceremonija")}</span><span>${escapeHtml(meta.editionYear)} m.</span></div>
  <div class="stage">${slideHtml}</div>
</body></html>`;
  }

  async function fetchSubmissionsSafe() {
    if (typeof getSubmissionsList === "function") {
      const cached = getSubmissionsList();
      if (Array.isArray(cached) && cached.length > 0) {
        return cached;
      }
    }

    if (db && typeof db.collection === "function") {
      try {
        const snap = await db.collection("submissions").orderBy("submittedAt", "desc").get();
        const docs = [];
        snap.forEach((doc) => docs.push({ id: doc.id, ...doc.data() }));
        if (docs.length > 0) return docs;
      } catch (e) {
        console.warn("[Graphics] Firestore submissions query note:", e.message);
      }
    }

    if (!(await hasBackendServer())) {
      return [];
    }

    if (window.FirebaseClient && typeof window.FirebaseClient.request === "function") {
      try {
        const res = await window.FirebaseClient.request("submissions");
        if (res && res.ok) {
          const data = await res.json();
          if (Array.isArray(data.submissions) && data.submissions.length > 0) {
            return data.submissions;
          }
        }
      } catch (err) {
        console.warn("[Graphics] FirebaseClient submissions notice:", err.message);
      }
    }

    try {
      const token = sessionStorage.getItem("admin_session_token");
      const headers = token ? { "Authorization": `Bearer ${token}` } : {};
      const res = await fetch("/api/admin/submissions", { headers });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.submissions)) return data.submissions;
      }
    } catch (e) {}

    try {
      const res = await fetch("/api/submissions");
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.submissions)) return data.submissions;
      }
    } catch (e) {}

    return [];
  }

  function sortFilmsForBroadcast(films) {
    const score = (f) => {
      if (f.isWinner || f.status === "winner") return 4;
      if (f.inVoting === true) return 3;
      if (f.status === "final") return 2;
      if (f.status === "accepted") return 1;
      return 0;
    };
    return [...(films || [])].sort((a, b) => {
      const diff = score(b) - score(a);
      if (diff !== 0) return diff;
      return (b.votesCount || 0) - (a.votesCount || 0);
    });
  }

  function buildRealNominations(films) {
    const selected = (films || []).filter(
      (f) => f.inVoting === true || f.isWinner === true || f.status === "final" || f.status === "winner"
    );
    const pool = selected.length > 0 ? selected : (films || []);
    const byCategory = new Map();
    pool.forEach((f) => {
      const cat = (f.category || "Konkursinė programa").trim();
      if (!byCategory.has(cat)) byCategory.set(cat, []);
      byCategory.get(cat).push({
        id: f.id,
        title: f.filmTitle || f.title || "Be pavadinimo",
        director: formatDirectorName(f) || "Autorius",
        country: f.country || f.location || "Lietuva",
        duration: f.videoDurationSeconds ? `${f.videoDurationSeconds}s` : (f.duration || ""),
        votes: Number(f.votesCount || f.votes || 0),
        sponsorName: f.sponsorName || "",
        sponsorLogoUrl: f.sponsorLogoUrl || ""
      });
    });

    return Array.from(byCategory.entries()).map(([cat, list]) => ({
      id: cat.toLowerCase().replace(/[^a-z0-9]+/g, "_"),
      title: cat,
      category: cat,
      films: list.sort((a, b) => b.votes - a.votes)
    }));
  }

  async function fetchOverlayStateSafe() {
    if (db && typeof db.collection === "function") {
      try {
        const [broadcastDoc, ceremonyDoc] = await Promise.all([
          db.collection("stream_config").doc("broadcast").get().catch(() => null),
          db.collection("stream_config").doc("ceremony").get().catch(() => null)
        ]);
        if (broadcastDoc && broadcastDoc.exists) {
          cachedOverlayState = broadcastDoc.data();
        }
        if (ceremonyDoc && ceremonyDoc.exists) {
          cachedCeremonyMeta = ceremonyDoc.data();
        }
        if (cachedOverlayState || cachedCeremonyMeta) {
          return { ...(cachedOverlayState || {}), ceremonyConfig: cachedCeremonyMeta || (cachedOverlayState && cachedOverlayState.ceremonyConfig) || null };
        }
      } catch (e) {
        console.warn("[Graphics] Firestore stream_config read note:", e.message);
      }
    }

    if (await hasBackendServer()) {
      try {
        const bRes = await fetch("/api/broadcast/overlay");
        if (bRes.ok) {
          cachedOverlayState = await bRes.json();
          if (cachedOverlayState && cachedOverlayState.ceremonyConfig) {
            cachedCeremonyMeta = cachedOverlayState.ceremonyConfig;
          }
          return cachedOverlayState;
        }
      } catch (e) {}
    }

    return cachedOverlayState || {};
  }

  async function buildCurrentBroadcastPayload() {
    if (allFilms.length === 0) {
      allFilms = await fetchSubmissionsSafe();
    }
    const npFilm = npSelect ? allFilms.find((f) => f.id === npSelect.value) : null;
    const nextFilm = nextSelect ? allFilms.find((f) => f.id === nextSelect.value) : null;
    const saved = cachedOverlayState || (await fetchOverlayStateSafe()) || {};
    const ceremonyConfig = readCeremonyMetaFromForm();

    const toBroadcastFilm = (f) => ({
      id: f.id,
      title: f.filmTitle || f.title || "Be pavadinimo",
      director: formatDirectorName(f) || "Autorius",
      category: f.category || "Bendroji",
      country: f.country || f.location || "Lietuva",
      duration: f.videoDurationSeconds ? `${f.videoDurationSeconds}s` : (f.duration || ""),
      synopsis: f.synopsis || "",
      awardTitle: f.awardTitle || "",
      sponsorName: f.sponsorName || "",
      sponsorLogoUrl: f.sponsorLogoUrl || "",
      sponsorInfo: f.sponsorInfo || ""
    });

    const nowPlaying = npFilm ? toBroadcastFilm(npFilm) : (saved.nowPlaying || null);
    const nextUp = nextFilm ? toBroadcastFilm(nextFilm) : (saved.nextFilm || null);
    const nominations = buildRealNominations(allFilms);

    return {
      nowPlaying,
      nextFilm: nextUp,
      isPublicVisible: publicCb ? publicCb.checked : (typeof saved.isPublicVisible === "boolean" ? saved.isPublicVisible : true),
      nominations,
      ceremonyConfig,
      ceremonyMeta: ceremonyConfig
    };
  }

  async function populateSelects(optionalFilms) {
    try {
      allFilms = Array.isArray(optionalFilms) && optionalFilms.length > 0
        ? optionalFilms
        : await fetchSubmissionsSafe();

      const sortedFilms = sortFilmsForBroadcast(allFilms);

      if (npSelect && nextSelect) {
        const curNp = npSelect.value;
        const curNext = nextSelect.value;

        if (sortedFilms.length === 0) {
          npSelect.innerHTML = '<option value="">-- Nėra pateiktų filmų --</option>';
          nextSelect.innerHTML = '<option value="">-- Nėra pateiktų filmų --</option>';
        } else {
          const optionsHtml = '<option value="">-- Nepasirinkta --</option>' +
            sortedFilms.map((f) => {
              const title = f.filmTitle || f.title || "Be pavadinimo";
              const cat = f.category || "Bendroji";
              const author = formatDirectorName(f) || "Autorius";
              const stageTag = (f.isWinner || f.status === "winner")
                ? " [LAUREATAS]"
                : (f.inVoting ? " [BALSAVIMAS]" : (f.status === "final" ? " [FINALAS]" : ""));
              return `<option value="${f.id}">${escapeHtml(title)} — ${escapeHtml(author)} (${escapeHtml(cat)})${stageTag}</option>`;
            }).join("");

          npSelect.innerHTML = optionsHtml;
          nextSelect.innerHTML = optionsHtml;

          if (curNp) npSelect.value = curNp;
          if (curNext) nextSelect.value = curNext;
        }
      }

      if (previewFilmSelect) {
        const curPreview = previewFilmSelect.value;
        const eligiblePreview = sortedFilms.filter((f) => {
          const st = String(f.status || "").toLowerCase();
          return st !== "rejected" && st !== "draft";
        });
        const list = eligiblePreview.length > 0 ? eligiblePreview : sortedFilms;
        previewFilmSelect.innerHTML = list.length
          ? list.map((f) => `<option value="${f.id}">${escapeHtml(f.filmTitle || f.title || "Filmas")}${f.sponsorName ? " [Rėmėjas]" : ""}</option>`).join("")
          : '<option value="">Pavyzdinis filmas</option>';
        if (curPreview && list.some((x) => x.id === curPreview)) {
          previewFilmSelect.value = curPreview;
        }
      }

      const bData = await fetchOverlayStateSafe();
      if (bData) {
        if (bData.ceremonyConfig) {
          applyCeremonyMetaToForm(bData.ceremonyConfig);
        }
        if (bData.nowPlaying && bData.nowPlaying.id && npSelect && (!npSelect.value || !optionalFilms)) {
          npSelect.value = bData.nowPlaying.id;
        }
        if (bData.nextFilm && bData.nextFilm.id && nextSelect && (!nextSelect.value || !optionalFilms)) {
          nextSelect.value = bData.nextFilm.id;
        }
        if (publicCb && typeof bData.isPublicVisible === "boolean") {
          publicCb.checked = bData.isPublicVisible;
        }
        if (bData.nowPlaying) {
          updatePreview(bData.nowPlaying);
        } else if (npSelect && npSelect.value) {
          const sel = allFilms.find((x) => x.id === npSelect.value);
          updatePreview(sel ? { title: sel.filmTitle || sel.title, director: formatDirectorName(sel), category: sel.category } : null);
        }
      }
      renderCeremonyLivePreview();
    } catch (e) {
      console.warn("populateSelects error:", e);
    }
  }

  function updatePreview(film) {
    if (previewTitle && previewDir) {
      if (film && film.title) {
        previewTitle.textContent = film.title;
        previewDir.textContent = `Režisierius: ${film.director || "Autorius"} · ${film.category || "Filmas"}`;
      } else {
        previewTitle.textContent = "Pasirinkite filmą iš sąrašo";
        previewDir.textContent = "Režisierius · Kategorija";
      }
    }
  }

  // Sub-tabs inside Graphics editor
  document.querySelectorAll(".gfx-subtab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetId = btn.dataset.gfxPane;
      document.querySelectorAll(".gfx-subtab-btn").forEach((b) => {
        const active = b === btn;
        b.classList.toggle("active", active);
        b.setAttribute("aria-selected", active ? "true" : "false");
      });
      document.querySelectorAll(".gfx-section-pane").forEach((pane) => {
        pane.classList.toggle("d-none", pane.id !== targetId);
      });
    });
  });

  // Preview stage scene tabs
  if (previewSceneTabs) {
    previewSceneTabs.addEventListener("click", (e) => {
      const btn = e.target.closest(".gfx-preview-scene-btn");
      if (!btn) return;
      activePreviewScene = btn.dataset.previewScene || "intro";
      previewSceneTabs.querySelectorAll(".gfx-preview-scene-btn").forEach((b) => {
        b.classList.toggle("active", b === btn);
      });
      if (previewFilmSelect) {
        previewFilmSelect.classList.toggle("d-none", activePreviewScene !== "film");
      }
      renderCeremonyLivePreview();
    });
  }

  if (previewFilmSelect) {
    previewFilmSelect.addEventListener("change", renderCeremonyLivePreview);
  }

  // Background presets
  document.querySelectorAll("[data-gfx-bg]").forEach((chip) => {
    chip.addEventListener("click", () => {
      setVal("gfxBgImageUrl", chip.dataset.gfxBg || "");
      renderCeremonyLivePreview();
    });
  });

  // Sync color pickers and hex text fields
  [
    ["gfxAccentColor", "gfxAccentHex", "#C2AA7E"],
    ["gfxSurfaceColor", "gfxSurfaceHex", "#102218"],
    ["gfxBgColor", "gfxBgHex", "#09140E"]
  ].forEach(([pickerId, hexId, fallback]) => {
    const picker = document.getElementById(pickerId);
    const hexInput = document.getElementById(hexId);
    if (picker && hexInput) {
      picker.addEventListener("input", () => {
        hexInput.value = picker.value.toUpperCase();
        renderCeremonyLivePreview();
      });
      hexInput.addEventListener("input", () => {
        const clean = normalizeHex(hexInput.value, fallback);
        if (/^#[0-9a-fA-F]{6}$/.test(hexInput.value.trim())) {
          picker.value = clean;
        }
        renderCeremonyLivePreview();
      });
    }
  });

  // Real-time preview binding on all graphics config fields
  [
    "gfxEditionYear", "gfxDateText", "gfxFestivalName", "gfxFestivalSubtitle",
    "gfxOrganizer", "gfxThemeLt", "gfxThemeEn", "gfxIntroLogoMode", "gfxIntroLogoUrl",
    "gfxCat1Title", "gfxCat1Desc", "gfxCat2Title", "gfxCat2Desc", "gfxBgImageUrl",
    "gfxShowFilmDuration", "gfxShowFilmSynopsis", "gfxDefaultSponsorName",
    "gfxDefaultSponsorLogo", "gfxOutroEyebrow", "gfxOutroHeading", "gfxOutroBody",
    "gfxVotingUrl", "gfxOutroQrCaption", "gfxOutroCredits", "gfxShowOutroQr"
  ].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      const evt = (el.type === "checkbox" || el.tagName === "SELECT") ? "change" : "input";
      el.addEventListener(evt, renderCeremonyLivePreview);
    }
  });

  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      applyCeremonyMetaToForm(getDefaultCeremonyMeta());
      renderCeremonyLivePreview();
      showToast("Ceremonijos grafikos nustatymai atstatyti į pradinius", "info");
    });
  }

  // Interactive live preview updates when Now Playing dropdown changes
  if (npSelect) {
    npSelect.addEventListener("change", () => {
      const selectedId = npSelect.value;
      const f = allFilms.find((x) => x.id === selectedId);
      if (f) {
        updatePreview({
          title: f.filmTitle || f.title,
          director: formatDirectorName(f),
          category: f.category
        });
      } else {
        updatePreview(null);
      }
    });
  }

  if (saveBtn) {
    saveBtn.addEventListener("click", async () => {
      saveBtn.disabled = true;
      saveBtn.textContent = "Saugoma...";
      try {
        const payload = await buildCurrentBroadcastPayload();
        let fsSaved = false;
        let apiSaved = false;

        if (db && typeof db.collection === "function") {
          const tsVal = (typeof firebase !== "undefined" && firebase.firestore && firebase.firestore.FieldValue)
            ? firebase.firestore.FieldValue.serverTimestamp()
            : new Date().toISOString();

          const fsBroadcastPayload = { ...payload, updatedAt: tsVal };
          const fsCeremonyPayload = { ...payload.ceremonyConfig, updatedAt: tsVal };

          await Promise.all([
            db.collection("stream_config").doc("broadcast").set(fsBroadcastPayload, { merge: true }),
            db.collection("stream_config").doc("ceremony").set(fsCeremonyPayload, { merge: true })
          ]);
          fsSaved = true;
        }

        if (await hasBackendServer()) {
          const res = await fetch("/api/broadcast/overlay", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
          }).catch(() => null);
          if (res && res.ok) apiSaved = true;
        }

        if (fsSaved || apiSaved) {
          cachedOverlayState = payload;
          cachedCeremonyMeta = payload.ceremonyConfig;
          updatePreview(payload.nowPlaying);
          renderCeremonyLivePreview();
          showToast("Eterio titrai ir ceremonijos grafika sėkmingai išsaugoti!", "success");
        } else {
          showToast("Nepavyko išsaugoti grafikos nustatymų", "error");
        }
      } catch (err) {
        showToast("Klaida išsaugant grafiką: " + err.message, "error");
      } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = "Išsaugoti ir Paskelbti Grafiką";
      }
    });
  }

  // Download full standalone dynamic Ceremony Presentation HTML
  if (btnCeremonyHtml) {
    btnCeremonyHtml.addEventListener("click", async () => {
      try {
        if (allFilms.length === 0) {
          allFilms = await fetchSubmissionsSafe();
        }
        const ceremonyMeta = readCeremonyMetaFromForm();
        if (window.H2HExport && typeof window.H2HExport.downloadCeremonyHtml === "function") {
          window.H2HExport.downloadCeremonyHtml(
            { films: allFilms, ceremonyMeta, nominations: buildRealNominations(allFilms) },
            `asiff-ceremony-${ceremonyMeta.editionYear || "2027"}-${new Date().toISOString().slice(0, 10)}.html`
          );
          showToast("Ceremonijos HTML prezentacija sugeneruota su tikrais filmais ir rėmėjais!", "success");
        } else {
          showToast("Ceremonijos eksportuotojas nepasiekiamas", "error");
        }
      } catch (e) {
        showToast("Klaida generuojant Ceremonijos HTML: " + e.message, "error");
      }
    });
  }

  // Standalone HTML Download for OBS Browser Source (Lower Third)
  if (btnH2hHtml) {
    btnH2hHtml.addEventListener("click", async () => {
      try {
        const data = await buildCurrentBroadcastPayload();
        if (window.H2HExport && typeof window.H2HExport.downloadOBSHtml === "function") {
          window.H2HExport.downloadOBSHtml(data, `asiff-h2h-overlay-${new Date().toISOString().slice(0, 10)}.html`);
          showToast("OBS Lower-Third HTML failas sugeneruotas ir atsisiųstas!", "success");
        } else {
          showToast("H2H eksportuotojas nepasiekiamas", "error");
        }
      } catch (e) {
        showToast("Klaida atsisiunčiant H2H HTML: " + e.message, "error");
      }
    });
  }

  if (btnH2hJson) {
    btnH2hJson.addEventListener("click", async () => {
      try {
        const data = await buildCurrentBroadcastPayload();
        if (window.H2HExport && typeof window.H2HExport.downloadJSON === "function") {
          window.H2HExport.downloadJSON(data, `asiff-h2h-graphics-${new Date().toISOString().slice(0, 10)}.json`);
          showToast("H2H JSON grafikos duomenys sėkmingai atsisiųsti!", "success");
        }
      } catch (e) {
        showToast("Klaida eksportuojant JSON", "error");
      }
    });
  }

  if (btnH2hCsv) {
    btnH2hCsv.addEventListener("click", async () => {
      try {
        const data = await buildCurrentBroadcastPayload();
        if (window.H2HExport && typeof window.H2HExport.downloadCSV === "function") {
          window.H2HExport.downloadCSV(data, `asiff-rundown-${new Date().toISOString().slice(0, 10)}.csv`);
          showToast("Transliacijos Rundown CSV atsisiųstas!", "success");
        }
      } catch (e) {
        showToast("Klaida eksportuojant CSV", "error");
      }
    });
  }

  if (btnVotingCsv) {
    btnVotingCsv.addEventListener("click", async () => {
      try {
        if (allFilms.length === 0) {
          allFilms = await fetchSubmissionsSafe();
        }
        const rows = [["ID", "FILM_TITLE", "PARTICIPANT_DIRECTOR", "CATEGORY", "VOTES", "IN_VOTING", "IS_WINNER", "AWARD_TITLE", "JURY_PLACE", "STATUS"]];
        allFilms.forEach((f) => {
          rows.push([
            f.id,
            f.filmTitle || f.title,
            formatDirectorName(f),
            f.category,
            f.votesCount || 0,
            f.inVoting ? "YES" : "NO",
            f.isWinner ? "YES" : "NO",
            f.awardTitle || "",
            f.juryPlace || "",
            f.status || "submitted"
          ]);
        });
        const csv = "\uFEFF" + rows.map((r) => r.map((c) => `"${String(c || "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `asiff-voting-statistics-${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        showToast("Balsavimo statistikos CSV atsisiųstas!", "success");
      } catch (e) {
        showToast("Klaida eksportuojant CSV: " + e.message, "error");
      }
    });
  }

  function escapeHtml(str) {
    if (!str) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  renderCeremonyLivePreview();

  window.addEventListener("submissions-updated", (e) => {
    const list = Array.isArray(e.detail) ? e.detail : e.detail?.submissions;
    populateSelects(list);
  });

  window.refreshBroadcastOverlaySelects = populateSelects;
}


