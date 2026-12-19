/**
 * site-mode.js
 * Shared AISFF site mode resolver & client-side handler (NORMAL | CEREMONY DAY | VOTING ONLY).
 * Uses Europe/Vilnius wall-clock time for scheduled windows and keeps NORMAL as the safe default.
 */
(function (global) {
  "use strict";

  var VALID_MODES = { normal: true, ceremony_day: true, voting_only: true };
  var VILNIUS_TZ = "Europe/Vilnius";

  var CEREMONY_COPY = {
    lt: {
      label: "Ceremonijos diena · 2027 m. balandžio 27 d.",
      notice: "Ceremonija vyks balandžio 27 d. Įrašas bus paskelbtas po montavimo, maždaug po mėnesio, mūsų „YouTube“ kanale ir (arba) šioje svetainėje.",
      cta: "Balsuoti už filmus"
    },
    en: {
      label: "Ceremony Day · 27 April 2027",
      notice: "The ceremony takes place on 27 April. The recording will be published after editing, in about a month, on our YouTube channel and/or on this website.",
      cta: "Vote for the films"
    }
  };

  function getOffsetMinutes(date, timeZone) {
    try {
      var fmt = new Intl.DateTimeFormat("en-US", {
        timeZone: timeZone || VILNIUS_TZ,
        hour12: false,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
      });
      var parts = fmt.formatToParts(date);
      var map = {};
      for (var i = 0; i < parts.length; i++) {
        map[parts[i].type] = parts[i].value;
      }
      var hour = Number(map.hour);
      if (hour === 24) hour = 0;
      var asUtc = Date.UTC(
        Number(map.year),
        Number(map.month) - 1,
        Number(map.day),
        hour,
        Number(map.minute),
        Number(map.second)
      );
      return Math.round((asUtc - date.getTime()) / 60000);
    } catch (e) {
      return 120;
    }
  }

  function parseVilniusTimestamp(raw) {
    var val = String(raw || "").trim();
    if (!val) return null;
    if (/(Z|[+-]\d{2}:\d{2})$/i.test(val)) {
      var explicitMs = Date.parse(val);
      return Number.isFinite(explicitMs) ? explicitMs : null;
    }
    var m = val.match(/^(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2})(?::(\d{2}))?$/);
    if (!m) {
      var fallbackMs = Date.parse(val);
      return Number.isFinite(fallbackMs) ? fallbackMs : null;
    }
    var approxUtc = Date.UTC(
      Number(m[1]),
      Number(m[2]) - 1,
      Number(m[3]),
      Number(m[4]),
      Number(m[5]),
      Number(m[6] || 0)
    );
    var offset1 = getOffsetMinutes(new Date(approxUtc), VILNIUS_TZ);
    var corrected = approxUtc - offset1 * 60000;
    var offset2 = getOffsetMinutes(new Date(corrected), VILNIUS_TZ);
    return approxUtc - offset2 * 60000;
  }

  function normalizeSiteMode(raw) {
    var val = String(raw || "normal").trim().toLowerCase().replace(/[\s-]+/g, "_");
    return VALID_MODES[val] ? val : "normal";
  }

  function resolveEffectiveSiteMode(settings, nowInput) {
    if (!settings || typeof settings !== "object") return "normal";
    var configured = normalizeSiteMode(settings.siteMode);
    if (configured === "normal") return "normal";

    var nowMs = nowInput instanceof Date ? nowInput.getTime() : (Number.isFinite(Number(nowInput)) ? Number(nowInput) : Date.now());
    var startMs = parseVilniusTimestamp(settings.siteModeStartAt);
    var endMs = parseVilniusTimestamp(settings.siteModeEndAt);

    if (startMs !== null && nowMs < startMs) return "normal";
    if (endMs !== null && nowMs >= endMs) return "normal";
    return configured;
  }

  function detectLang() {
    if (typeof document !== "undefined") {
      var htmlLang = String(document.documentElement.getAttribute("lang") || "").toLowerCase();
      if (htmlLang.indexOf("en") === 0) return "en";
    }
    if (typeof location !== "undefined") {
      if (/\/en(\/|$)/i.test(location.pathname || "")) return "en";
      var match = String(location.search || "").match(/[?&]lang=(en|lt)\b/i);
      if (match) return match[1].toLowerCase();
    }
    return "lt";
  }

  function isExemptPath(pathname) {
    var p = String(pathname || "").toLowerCase();
    return (
      p === "/voting" ||
      p.endsWith("/voting.html") ||
      p.endsWith("/admin.html") ||
      p.indexOf("/admin") === 0 ||
      p.indexOf("/dash") === 0 ||
      p.endsWith("/stream-overlay.html") ||
      p === "/stream-overlay"
    );
  }

  function renderCeremonyBanner(lang) {
    if (typeof document === "undefined") return;
    var existing = document.getElementById("siteModeCeremonyBanner");
    var main = document.getElementById("main") || document.querySelector("main");
    if (!main) return;

    var copy = CEREMONY_COPY[lang === "en" ? "en" : "lt"];
    var votingHref = /\/(lt|en)\//.test(location.pathname || "")
      ? "../voting.html?lang=" + encodeURIComponent(lang === "en" ? "en" : "lt")
      : "voting.html?lang=" + encodeURIComponent(lang === "en" ? "en" : "lt");

    if (!existing) {
      existing = document.createElement("section");
      existing.id = "siteModeCeremonyBanner";
      existing.className = "site-mode-banner";
      existing.setAttribute("role", "region");
      existing.setAttribute("aria-label", copy.label);
      existing.innerHTML =
        '<div class="site-mode-banner-inner">' +
          '<p class="site-mode-banner-label"></p>' +
          '<p class="site-mode-banner-text"></p>' +
          '<a class="site-mode-banner-cta" href="' + votingHref + '"></a>' +
        "</div>";
      main.insertBefore(existing, main.firstChild);
    }

    var labelEl = existing.querySelector(".site-mode-banner-label");
    var textEl = existing.querySelector(".site-mode-banner-text");
    var ctaEl = existing.querySelector(".site-mode-banner-cta");
    if (labelEl) labelEl.textContent = copy.label;
    if (textEl) textEl.textContent = copy.notice;
    if (ctaEl) {
      ctaEl.textContent = copy.cta;
      ctaEl.setAttribute("href", votingHref);
    }
    existing.hidden = false;
  }

  function hideCeremonyBanner() {
    if (typeof document === "undefined") return;
    var existing = document.getElementById("siteModeCeremonyBanner");
    if (existing) existing.hidden = true;
  }

  function applyClientSiteMode(settings) {
    if (typeof window === "undefined" || typeof location === "undefined") return "normal";
    var mode = resolveEffectiveSiteMode(settings);
    var lang = detectLang();

    if (document.body) {
      document.body.setAttribute("data-site-mode", mode);
    }

    if (mode === "voting_only") {
      var noRedirect = /[?&]no_redirect=1\b/.test(location.search || "");
      if (!noRedirect && !isExemptPath(location.pathname || "")) {
        var target = /\/(lt|en)\//.test(location.pathname || "")
          ? "../voting.html?lang=" + encodeURIComponent(lang)
          : "voting.html?lang=" + encodeURIComponent(lang);
        location.replace(target);
      }
      return mode;
    }

    if (mode === "ceremony_day") {
      if (!isExemptPath(location.pathname || "")) {
        renderCeremonyBanner(lang);
      }
      return mode;
    }

    hideCeremonyBanner();
    return mode;
  }

  function applyRecordingState(settings) {
    if (typeof document === "undefined") return;
    var pendingBox = document.getElementById("recordingPendingBox");
    var liveBox = document.getElementById("recordingAvailableBox");
    var linkEl = document.getElementById("recordingWatchLink");
    if (!pendingBox && !liveBox) return;

    var published = settings && settings.recordingPublished === true;
    var url = settings && typeof settings.recordingVideoUrl === "string" ? settings.recordingVideoUrl.trim() : "";
    var isSafe = /^https?:\/\//i.test(url);

    if (published && isSafe) {
      if (pendingBox) pendingBox.hidden = true;
      if (liveBox) liveBox.hidden = false;
      if (linkEl) linkEl.setAttribute("href", url);
    } else {
      if (pendingBox) pendingBox.hidden = false;
      if (liveBox) liveBox.hidden = true;
    }
  }

  function isSubmissionsClosed(settings, nowInput) {
    if (!settings || typeof settings !== "object") return false;
    if (settings.submissionsOpen === false) return true;
    var closeMs = parseVilniusTimestamp(settings.submissionsCloseAt);
    if (closeMs !== null) {
      var nowMs = nowInput instanceof Date ? nowInput.getTime() : (Number.isFinite(Number(nowInput)) ? Number(nowInput) : Date.now());
      if (nowMs >= closeMs) return true;
    }
    return false;
  }

  function applySubmissionsState(settings) {
    if (typeof document === "undefined") return;
    var closedBanner = document.getElementById("submissionsClosedNotice");
    var form = document.getElementById("submissionForm") || document.getElementById("festivalForm");
    if (!closedBanner) return;
    var closed = isSubmissionsClosed(settings);
    closedBanner.hidden = !closed;
    if (form) form.hidden = closed;
  }

  function initAgeCategoryCards() {
    if (typeof document === "undefined") return;
    var select = document.getElementById("participantCategory");
    var cards = document.querySelectorAll(".age-card[data-category-value]");
    if (!select || !cards.length) return;

    function syncCards() {
      var current = select.value || "";
      for (var i = 0; i < cards.length; i++) {
        var isMatch = cards[i].getAttribute("data-category-value") === current;
        cards[i].setAttribute("aria-pressed", isMatch ? "true" : "false");
      }
    }

    for (var j = 0; j < cards.length; j++) {
      cards[j].addEventListener("click", function () {
        var val = this.getAttribute("data-category-value") || "";
        select.value = val;
        select.dispatchEvent(new Event("change", { bubbles: true }));
        syncCards();
      });
    }
    select.addEventListener("change", syncCards);
    syncCards();
  }

  function boot() {
    if (typeof window === "undefined") return;
    initAgeCategoryCards();
    var onSettings = function (data) {
      if (!data) return;
      applyClientSiteMode(data);
      applyRecordingState(data);
      applySubmissionsState(data);
    };

    if (global.FestivalApi && typeof global.FestivalApi.hasServer === "function") {
      global.FestivalApi.hasServer()
        .then(function (ok) {
          if (!ok) return null;
          return fetch("/api/settings", { cache: "no-store" })
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (payload) {
              if (payload && payload.settings) onSettings(payload.settings);
            });
        })
        .catch(function () {});
    }

    var attachDb = function (activeDb) {
      if (!activeDb || typeof activeDb.collection !== "function") return;
      try {
        activeDb.collection("settings").doc("festival").onSnapshot(function (doc) {
          if (doc && doc.exists) onSettings(doc.data());
        }, function () {});
      } catch (e) {}
    };

    if (global.db && typeof global.db.collection === "function") {
      attachDb(global.db);
    } else if (global.FestivalFirebasePublic && typeof global.FestivalFirebasePublic.onReady === "function") {
      global.FestivalFirebasePublic.onReady(attachDb);
    }
  }

  global.FestivalSiteMode = {
    parseVilniusTimestamp: parseVilniusTimestamp,
    normalizeSiteMode: normalizeSiteMode,
    resolveEffectiveSiteMode: resolveEffectiveSiteMode,
    isSubmissionsClosed: isSubmissionsClosed,
    applyClientSiteMode: applyClientSiteMode,
    applyRecordingState: applyRecordingState,
    applySubmissionsState: applySubmissionsState
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = global.FestivalSiteMode;
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", boot);
    } else {
      boot();
    }
  }
})(typeof window !== "undefined" ? window : globalThis);
