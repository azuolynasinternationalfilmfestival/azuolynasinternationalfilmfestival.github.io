import { db, auth, DEFAULT_CONTENT, PRIMARY_SUPERADMIN_EMAIL, AUTHORIZED_ADMIN_EMAILS } from "./firebase-init.js";
import { showToast, showAdminConfirm } from "./ui-feedback.js";
import { sendAdminInviteLink } from "./auth.js";

let unsubscribeSettings = null;
let unsubscribeMail = null;

async function hasBackendServer() {
  try {
    return Boolean(typeof window !== "undefined" && window.FestivalApi && typeof window.FestivalApi.hasServer === "function" && await window.FestivalApi.hasServer());
  } catch {
    return false;
  }
}

export function resolveVotingStatus(d = {}) {
  const raw = String(d.votingStatus || "").trim().toLowerCase();
  if (["upcoming", "open", "closed", "published"].includes(raw)) return raw;
  if (d.showResults === true || d.publicWinners === true) return "published";
  if (d.votingActive === true || d.votingOpen === true) return "open";
  if (d.showVoting === false) return "upcoming";
  return "closed";
}

export function buildVotingStatusPatch(status) {
  const clean = ["upcoming", "open", "closed", "published"].includes(status) ? status : "closed";
  if (clean === "upcoming") {
    return {
      votingStatus: "upcoming",
      votingActive: false,
      votingOpen: false,
      showVoting: false,
      showResults: false,
      publicWinners: false
    };
  }
  if (clean === "open") {
    return {
      votingStatus: "open",
      votingActive: true,
      votingOpen: true,
      showVoting: true,
      showResults: false,
      publicWinners: false
    };
  }
  if (clean === "published") {
    return {
      votingStatus: "published",
      votingActive: false,
      votingOpen: false,
      showVoting: true,
      showResults: true,
      publicWinners: true
    };
  }
  return {
    votingStatus: "closed",
    votingActive: false,
    votingOpen: false,
    showVoting: true,
    showResults: false,
    publicWinners: false
  };
}

function syncVotingLifecycleUi(status) {
  const patch = buildVotingStatusPatch(status);
  const votingElem = document.getElementById("cfgVotingActive");
  const statusSelect = document.getElementById("cfgVotingStatus");
  const showVotingElem = document.getElementById("cfgShowVoting");
  const showResultsElem = document.getElementById("cfgShowResults");
  const vBadge = document.getElementById("badgeVotingActive");
  if (votingElem) votingElem.checked = patch.votingActive;
  if (statusSelect) statusSelect.value = patch.votingStatus;
  if (showVotingElem) showVotingElem.checked = patch.showVoting;
  if (showResultsElem) showResultsElem.checked = patch.showResults;
  if (vBadge) {
    vBadge.style.display = patch.votingStatus === "open" ? "inline-flex" : "none";
    vBadge.textContent = patch.votingStatus === "open" ? "Atidarytas" : "Uždarytas";
  }
}

export function initSettings() {
  const saveBtn = document.getElementById("saveSettingsBtn");
  if (saveBtn) {
    saveBtn.addEventListener("click", saveSettings);
  }

  const sendInviteBtn = document.getElementById("sendInviteBtn");
  if (sendInviteBtn) {
    sendInviteBtn.addEventListener("click", handleSendAdminInvite);
  }

  // Bind email sender and SMTP testing controls
  bindEmailSenderControls();

  // Bind Instant Global Control Tumblers (tied to single settings/festival Firestore doc)
  const maintenanceSwitch = document.getElementById("cfgMaintenanceMode");
  if (maintenanceSwitch) {
    maintenanceSwitch.addEventListener("change", async (e) => {
      const isEnabled = e.target.checked;
      await updateGlobalTumbler({
        maintenanceMode: isEnabled
      }, isEnabled ? "Profilaktikos režimas ĮJUNGTAS (Platformos prieiga apribota)" : "Profilaktikos režimas IŠJUNGTAS (Platforma atvira lankytojams)", e.target);
    });
  }

  const votingSwitch = document.getElementById("cfgVotingActive");
  if (votingSwitch) {
    votingSwitch.addEventListener("change", async (e) => {
      const isEnabled = e.target.checked;
      const patch = buildVotingStatusPatch(isEnabled ? "open" : "closed");
      syncVotingLifecycleUi(patch.votingStatus);

      await updateGlobalTumbler(
        patch,
        isEnabled ? "Žiūrovų balsavimas ATIDARYTAS (Balsavimo skiltis aktyvi)" : "Žiūrovų balsavimas UŽDARYTAS (Apklausa sustabdyta)",
        e.target
      );
    });
  }

  const votingStatusSelect = document.getElementById("cfgVotingStatus");
  if (votingStatusSelect) {
    votingStatusSelect.addEventListener("change", async (e) => {
      const prevStatus = e.target.dataset.prevStatus || "closed";
      const nextStatus = e.target.value;
      const patch = buildVotingStatusPatch(nextStatus);
      syncVotingLifecycleUi(patch.votingStatus);
      e.target.dataset.prevStatus = patch.votingStatus;

      const labels = {
        upcoming: "Balsavimo etapas: Neprasidėjęs",
        open: "Balsavimo etapas: Atviras balsavimas",
        closed: "Balsavimo etapas: Uždarytas (laukiama rezultatų)",
        published: "Balsavimo etapas: Rezultatai paskelbti"
      };
      const ok = await updateGlobalTumbler(patch, labels[patch.votingStatus] || "Balsavimo etapas atnaujintas", e.target);
      if (!ok) {
        syncVotingLifecycleUi(prevStatus);
        e.target.dataset.prevStatus = prevStatus;
      }
    });
  }

  const showVotingResultsSwitch = document.getElementById("cfgShowVotingResults");
  if (showVotingResultsSwitch) {
    showVotingResultsSwitch.addEventListener("change", async (e) => {
      const isEnabled = e.target.checked;
      await updateGlobalTumbler({
        showVotingResults: isEnabled
      }, isEnabled ? "Vieši balsavimo rezultatai ĮJUNGTI (balsai ir lyderiai matomi svetainėje)" : "Vieši balsavimo rezultatai PASLĖPTI (svetainėje išlaikoma intriga)", e.target);
    });
  }

  const showVotingSwitch = document.getElementById("cfgShowVoting");
  const showResultsSwitch = document.getElementById("cfgShowResults");
  if (showVotingSwitch) {
    showVotingSwitch.addEventListener("change", () => {
      const isOpen = Boolean(document.getElementById("cfgVotingActive")?.checked);
      const isPub = Boolean(document.getElementById("cfgShowResults")?.checked);
      const nextStatus = isPub ? "published" : (isOpen ? "open" : (showVotingSwitch.checked ? "closed" : "upcoming"));
      const statusSelect = document.getElementById("cfgVotingStatus");
      if (statusSelect) statusSelect.value = nextStatus;
    });
  }
  if (showResultsSwitch) {
    showResultsSwitch.addEventListener("change", () => {
      const isOpen = Boolean(document.getElementById("cfgVotingActive")?.checked);
      const showVoting = Boolean(document.getElementById("cfgShowVoting")?.checked);
      const nextStatus = showResultsSwitch.checked ? "published" : (isOpen ? "open" : (showVoting ? "closed" : "upcoming"));
      const statusSelect = document.getElementById("cfgVotingStatus");
      if (statusSelect) statusSelect.value = nextStatus;
    });
  }

  const archiveSwitch = document.getElementById("cfgArchiveVisibility");
  if (archiveSwitch) {
    archiveSwitch.addEventListener("change", async (e) => {
      const isEnabled = e.target.checked;
      // Keep cfgShowArchive in sync
      const showArchiveElem = document.getElementById("cfgShowArchive");
      if (showArchiveElem) showArchiveElem.checked = isEnabled;

      await updateGlobalTumbler({
        archiveVisibility: isEnabled,
        showArchive: isEnabled
      }, isEnabled ? "Archyvas MATOMAS (Retrospektyva viešai pasiekiama)" : "Archyvas PASLĖPTAS (Retrospektyvos skiltis išjungta)", e.target);
    });
  }

  const refreshSiteModeBadge = () => {
    const badge = document.getElementById("badgeSiteModeEffective");
    if (!badge) return;
    const mode = document.getElementById("cfgSiteMode")?.value || "normal";
    const startAt = (document.getElementById("cfgSiteModeStartAt")?.value || "").trim();
    const endAt = (document.getElementById("cfgSiteModeEndAt")?.value || "").trim();
    const helper = window.FestivalSiteMode;
    const effective = helper && typeof helper.resolveEffectiveSiteMode === "function"
      ? helper.resolveEffectiveSiteMode({ siteMode: mode, siteModeStartAt: startAt, siteModeEndAt: endAt })
      : mode;
    const labels = {
      normal: "NORMAL",
      ceremony_day: "CEREMONY DAY",
      voting_only: "VOTING ONLY"
    };
    badge.textContent = labels[effective] || "NORMAL";
    badge.className = effective === "normal"
      ? "status-pill status-accepted"
      : (effective === "ceremony_day" ? "status-pill status-pending" : "status-pill status-rejected");
  };

  const siteModeSelect = document.getElementById("cfgSiteMode");
  if (siteModeSelect) {
    siteModeSelect.addEventListener("change", async (e) => {
      const nextMode = e.target.value || "normal";
      if (nextMode === "voting_only") {
        const ok = typeof showAdminConfirm === "function"
          ? await showAdminConfirm({
            title: "Perjungti į VOTING ONLY režimą?",
            message: "Vieši puslapiai bus laikinai nukreipti (302) į /voting. Admin ir stream-overlay liks pasiekiami.",
            confirmText: "Perjungti",
            cancelText: "Atšaukti",
            danger: true
          })
          : true;
        if (!ok) {
          e.target.value = e.target.dataset.prevMode || "normal";
          refreshSiteModeBadge();
          return;
        }
      }
      e.target.dataset.prevMode = nextMode;
      refreshSiteModeBadge();
      const startAt = (document.getElementById("cfgSiteModeStartAt")?.value || "").trim();
      const endAt = (document.getElementById("cfgSiteModeEndAt")?.value || "").trim();
      await updateGlobalTumbler(
        { siteMode: nextMode, siteModeStartAt: startAt, siteModeEndAt: endAt },
        `Svetainės režimas pakeistas į ${nextMode.toUpperCase()}`,
        e.target
      );
    });
  }

  ["cfgSiteModeStartAt", "cfgSiteModeEndAt"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener("change", refreshSiteModeBadge);
  });

  const recPubSwitch = document.getElementById("cfgRecordingPublished");
  if (recPubSwitch) {
    recPubSwitch.addEventListener("change", async (e) => {
      const isPub = e.target.checked;
      await updateGlobalTumbler(
        { recordingPublished: isPub },
        isPub ? "Ceremonijos įrašo puslapis PASKELBTAS" : "Ceremonijos įrašo puslapis PASLĖPTAS",
        e.target
      );
    });
  }

  const subOpenSwitch = document.getElementById("cfgSubmissionsOpen");
  if (subOpenSwitch) {
    subOpenSwitch.addEventListener("change", async (e) => {
      const isOpen = e.target.checked;
      const closeAt = (document.getElementById("cfgSubmissionsCloseAt")?.value || "").trim();
      await updateGlobalTumbler(
        { submissionsOpen: isOpen, submissionsCloseAt: closeAt },
        isOpen ? "Paraiškų priėmimas ATIDARYTAS" : "Paraiškų priėmimas UŽDARYTAS",
        e.target
      );
    });
  }

  const btnShowAllTabs = document.getElementById("btnShowAllTabs");
  if (btnShowAllTabs) {
    btnShowAllTabs.addEventListener("click", () => {
      const allSwitches = [
        "cfgShowAbout", "cfgShowTerms", "cfgShowFaq", "cfgShowCategories",
        "cfgShowEditions", "cfgShowArchive", "cfgShowCurrentEdition",
        "cfgShowResults", "cfgShowVoting", "cfgShowScreening", "cfgShowSubmit",
        "cfgVotingActive", "cfgArchiveVisibility"
      ];
      allSwitches.forEach((id) => {
        const elem = document.getElementById(id);
        if (elem) elem.checked = true;
      });
      showToast("Visi skirtukai pažymėti kaip matomi!");
    });
  }

  // 2027 Theme & Date Presets
  const btnThemePurpose = document.getElementById("btnThemePresetPurpose");
  if (btnThemePurpose) {
    btnThemePurpose.addEventListener("click", () => {
      const ltTopic = document.getElementById("cfgLtTopic");
      const enTopic = document.getElementById("cfgEnTopic");
      const ltTopicDesc = document.getElementById("cfgLtTopicDesc");
      const enTopicDesc = document.getElementById("cfgEnTopicDesc");

      if (ltTopic) ltTopic.value = "Mano pašaukimas";
      if (enTopic) enTopic.value = "MY PURPOSE";
      if (ltTopicDesc) ltTopicDesc.value = "Ką norite veikti savo gyvenime ir kaip atrasti tikrąjį pašaukimą? Ieškome istorijų apie savo kelio paieškas, karjeros pasirinkimus ir vidinių abejonių įveikimą. Papasakokite, ko reikia, kad sektumėte savo aistra, kai aplinkiniai tikisi kažko kito – ar tai būtų šeimos spaudimas rinktis „rimtą“ profesiją, pavyzdžiui, mediciną ar teisę, ar jūsų pačių baimė žengti į meną, muziką ar kūrybines sritis. Parodykite šios kelionės tikrovę, kliūtis pakeliui ir tą akimirką, kai jūs ar jūsų herojai suprato, ką iš tiesų lemta daryti.";
      if (enTopicDesc) enTopicDesc.value = "What do you want to do with your life, and how do you find your true calling? We are looking for stories about discovering your path, making career choices, and overcoming self-doubt. Tell us what it takes to follow your passion when the people around you expect something different—whether it is family pressure to pursue a \"serious\" career like medicine or law, or your own fear of stepping into the arts, music, or creative fields. Show the reality of this journey, the obstacles along the way, and the exact moment you or your characters realized what you were meant to do.";

      showToast("Nustatyta tema: „Mano pašaukimas“ / MY PURPOSE");
    });
  }

  const btnDate2027 = document.getElementById("btnDatePreset2027");
  if (btnDate2027) {
    btnDate2027.addEventListener("click", () => {
      const ltOpening = document.getElementById("cfgLtOpening");
      const ltDeadline = document.getElementById("cfgLtDeadline");
      const ltEvent = document.getElementById("cfgLtEvent");
      const ltDates = document.getElementById("cfgLtDates");

      const enOpening = document.getElementById("cfgEnOpening");
      const enDeadline = document.getElementById("cfgEnDeadline");
      const enEvent = document.getElementById("cfgEnEvent");
      const enDates = document.getElementById("cfgEnDates");

      if (ltOpening) ltOpening.value = "2026 m. lapkričio 1 d.";
      if (ltDeadline) ltDeadline.value = "2027 m. balandžio 5 d.";
      if (ltEvent) ltEvent.value = "2027 m. balandžio 27 d. (Kino festivalis ir tiesioginė transliacija)";
      if (ltDates) ltDates.value = "Nuo 2026 m. lapkričio 1 d. iki 2027 m. balandžio 5 d.";

      if (enOpening) enOpening.value = "November 1, 2026";
      if (enDeadline) enDeadline.value = "April 5, 2027";
      if (enEvent) enEvent.value = "April 27th, 2027 (Film Festival & Live Stream)";
      if (enDates) enDates.value = "November 1, 2026 – April 5, 2027";

      showToast("Nustatytos oficialios festivalio datos: 2026 m. lapkričio 1 d. • 2027 m. balandžio 5 d. • 2027 m. balandžio 27 d.", "success");
    });
  }
}

async function updateGlobalTumbler(patchData, successMsg, toggleInput) {
  if (toggleInput) toggleInput.disabled = true;

  try {
    const callerEmail = (auth && auth.currentUser && auth.currentUser.email)
      ? auth.currentUser.email.toLowerCase()
      : (sessionStorage.getItem("admin_user_email") || "azuolynasfilmfestival@gmail.com").toLowerCase();

    if (auth && !auth.currentUser) {
      throw {
        code: "auth/unauthenticated",
        message: "Privalote būti prisijungęs su Firebase Auth administratoriaus paskyra."
      };
    }

    const payload = {
      ...patchData,
      adminEmail: callerEmail,
      updatedAt: new Date().toISOString()
    };

    // 1. Primary: Atomic batch write to Firestore
    if (db && typeof db.collection === "function") {
      if (typeof db.batch === "function") {
        const batch = db.batch();
        batch.set(db.collection("settings").doc("festival"), payload, { merge: true });
        batch.set(db.collection("settings").doc("global"), payload, { merge: true });
        if ("votingStatus" in payload || "showVotingResults" in payload) {
          const streamPatch = { updatedAt: payload.updatedAt };
          if ("votingStatus" in payload) {
            streamPatch.votingStatus = payload.votingStatus;
            streamPatch.votingActive = payload.votingActive;
            streamPatch.showVoting = payload.showVoting;
            streamPatch.showResults = payload.showResults;
          }
          if ("showVotingResults" in payload) {
            streamPatch.showVotingResults = payload.showVotingResults;
          }
          batch.set(db.collection("stream_config").doc("broadcast"), streamPatch, { merge: true });
        }
        await batch.commit();
      } else {
        await db.collection("settings").doc("festival").set(payload, { merge: true });
        await db.collection("settings").doc("global").set(payload, { merge: true });
      }
    }

    // 2. Secondary: Mirror to local Node backend API only when backend server exists
    if (await hasBackendServer()) {
      try {
        await fetch("/api/admin/settings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
      } catch (apiErr) {
        // Benign if backend restarts
      }
    }

    showToast(successMsg, "success");
    window.dispatchEvent(new CustomEvent("refresh-notifications"));
    return true;
  } catch (err) {
    console.error("Error updating settings tumbler:", err);
    if (toggleInput && toggleInput.type === "checkbox") {
      toggleInput.checked = !toggleInput.checked;
    }
    const errCode = err.code || "ERR_FIRESTORE";
    showToast(`[${errCode}] Klaida keičiant nustatymą: ${err.message || String(err)}`, "error");
    return false;
  } finally {
    if (toggleInput) toggleInput.disabled = false;
  }
}


export function evaluateAdminPrivileges(user) {
  const inviteCard = document.getElementById("adminInviteCard");
  if (!inviteCard) return;

  const isSuperAdmin = user && user.email && AUTHORIZED_ADMIN_EMAILS.includes(user.email.toLowerCase());
  if (isSuperAdmin) {
    inviteCard.classList.remove("d-none");
  } else {
    inviteCard.classList.add("d-none");
  }
}

async function handleSendAdminInvite() {
  const input = document.getElementById("inviteAdminEmail");
  const btn = document.getElementById("sendInviteBtn");
  const email = input.value.trim().toLowerCase();

  if (!email) {
    showToast("Įveskite el. pašto adresą!", "error");
    return;
  }

  btn.disabled = true;
  const origText = btn.textContent;
  btn.textContent = "Siunčiama...";

  try {
    await sendAdminInviteLink(email);
    input.value = "";
    showToast(`Prieigos nuoroda su žetonu sėkmingai išsiųsta į ${email}!`, "success");
  } catch (err) {
    showToast("Klaida: " + err.message, "error");
  } finally {
    btn.disabled = false;
    btn.textContent = origText;
  }
}

function applySettingsToForm(d) {
  if (!d) d = DEFAULT_CONTENT;
  const lt = d.lt || DEFAULT_CONTENT.lt;
  const en = d.en || DEFAULT_CONTENT.en;

  // Global Control Tumblers (tied to settings/festival)
  const isMaintenance = d.maintenanceMode === true;
  const votingStatus = resolveVotingStatus(d);
  const isVotingActive = votingStatus === "open";
  const isArchiveVisible = (d.archiveVisibility !== false && d.showArchive !== false);

  const mElem = document.getElementById("cfgMaintenanceMode");
  if (mElem) mElem.checked = isMaintenance;
  const mBadge = document.getElementById("badgeMaintenanceMode");
  if (mBadge) mBadge.style.display = isMaintenance ? "inline-flex" : "none";
  const mHeaderTag = document.getElementById("maintenanceHeaderIndicator");
  if (mHeaderTag) mHeaderTag.classList.toggle("d-none", !isMaintenance);

  const mAlert = document.getElementById("maintenanceActiveAlert");
  if (mAlert) {
    if (isMaintenance) {
      mAlert.classList.remove("d-none");
    } else {
      mAlert.classList.add("d-none");
    }
  }

  const vElem = document.getElementById("cfgVotingActive");
  if (vElem) vElem.checked = isVotingActive;
  const vStatusElem = document.getElementById("cfgVotingStatus");
  if (vStatusElem) {
    vStatusElem.value = votingStatus;
    vStatusElem.dataset.prevStatus = votingStatus;
  }
  const vBadge = document.getElementById("badgeVotingActive");
  if (vBadge) {
    vBadge.style.display = isVotingActive ? "inline-flex" : "none";
    vBadge.textContent = isVotingActive ? "Atidarytas" : "Uždarytas";
  }

  const aElem = document.getElementById("cfgArchiveVisibility");
  if (aElem) aElem.checked = isArchiveVisible;
  const aBadge = document.getElementById("badgeArchiveVisibility");
  if (aBadge) {
    aBadge.className = isArchiveVisible ? "status-pill status-accepted" : "status-pill status-rejected";
    aBadge.textContent = isArchiveVisible ? "Matomas" : "Paslėptas";
  }

  // Tab Visibilities (default true unless explicitly set to false; voting and results default false)
  const showAboutElem = document.getElementById("cfgShowAbout");
  if (showAboutElem) showAboutElem.checked = d.showAbout !== false;
  const showTermsElem = document.getElementById("cfgShowTerms");
  if (showTermsElem) showTermsElem.checked = d.showTerms !== false;
  const showFaqElem = document.getElementById("cfgShowFaq");
  if (showFaqElem) showFaqElem.checked = d.showFaq !== false;
  const showCatElem = document.getElementById("cfgShowCategories");
  if (showCatElem) showCatElem.checked = d.showCategories !== false;
  const showEdElem = document.getElementById("cfgShowEditions");
  if (showEdElem) showEdElem.checked = d.showEditions !== false;
  const showArchElem = document.getElementById("cfgShowArchive");
  if (showArchElem) showArchElem.checked = d.showArchive !== false;
  const showCurrElem = document.getElementById("cfgShowCurrentEdition");
  if (showCurrElem) showCurrElem.checked = d.showCurrentEdition !== false;
  const showResElem = document.getElementById("cfgShowResults");
  if (showResElem) showResElem.checked = d.showResults === true;
  const showVoteResElem = document.getElementById("cfgShowVotingResults");
  if (showVoteResElem) showVoteResElem.checked = d.showVotingResults === true;
  const showVoteElem = document.getElementById("cfgShowVoting");
  if (showVoteElem) showVoteElem.checked = d.showVoting === true;
  const showScreenElem = document.getElementById("cfgShowScreening");
  if (showScreenElem) showScreenElem.checked = d.showScreening !== false;
  const showSubElem = document.getElementById("cfgShowSubmit");
  if (showSubElem) showSubElem.checked = d.showSubmit !== false;

  const recUrlElem = document.getElementById("cfgRecordingUrl");
  if (recUrlElem) recUrlElem.value = d.recordingVideoUrl || "";
  const recPubElem = document.getElementById("cfgRecordingPublished");
  if (recPubElem) recPubElem.checked = d.recordingPublished === true;
  const subOpenElem = document.getElementById("cfgSubmissionsOpen");
  if (subOpenElem) subOpenElem.checked = d.submissionsOpen !== false;
  const subCloseElem = document.getElementById("cfgSubmissionsCloseAt");
  if (subCloseElem) subCloseElem.value = d.submissionsCloseAt || "";

  const siteModeVal = ["normal", "ceremony_day", "voting_only"].includes(String(d.siteMode || "").toLowerCase())
    ? String(d.siteMode).toLowerCase()
    : "normal";
  const siteModeElem = document.getElementById("cfgSiteMode");
  if (siteModeElem) {
    siteModeElem.value = siteModeVal;
    siteModeElem.dataset.prevMode = siteModeVal;
  }
  const siteModeStartElem = document.getElementById("cfgSiteModeStartAt");
  if (siteModeStartElem) siteModeStartElem.value = d.siteModeStartAt || "";
  const siteModeEndElem = document.getElementById("cfgSiteModeEndAt");
  if (siteModeEndElem) siteModeEndElem.value = d.siteModeEndAt || "";
  const siteModeBadge = document.getElementById("badgeSiteModeEffective");
  if (siteModeBadge) {
    const helper = window.FestivalSiteMode;
    const effective = helper && typeof helper.resolveEffectiveSiteMode === "function"
      ? helper.resolveEffectiveSiteMode({ siteMode: siteModeVal, siteModeStartAt: d.siteModeStartAt || "", siteModeEndAt: d.siteModeEndAt || "" })
      : siteModeVal;
    const labels = { normal: "NORMAL", ceremony_day: "CEREMONY DAY", voting_only: "VOTING ONLY" };
    siteModeBadge.textContent = labels[effective] || "NORMAL";
    siteModeBadge.className = effective === "normal"
      ? "status-pill status-accepted"
      : (effective === "ceremony_day" ? "status-pill status-pending" : "status-pill status-rejected");
  }

  const ttlElem = document.getElementById("cfgSessionTtlMinutes");
  if (ttlElem) {
    const rawTtl = Number(d.sessionTtlMinutes || 480);
    const validTtl = Number.isFinite(rawTtl) && rawTtl >= 5 && rawTtl <= 43200 ? String(Math.round(rawTtl)) : "480";
    if (!Array.from(ttlElem.options || []).some(o => o.value === validTtl)) {
      const opt = document.createElement("option");
      opt.value = validTtl;
      opt.textContent = `${validTtl} min.`;
      ttlElem.appendChild(opt);
    }
    ttlElem.value = validTtl;
  }

  const ltTopicElem = document.getElementById("cfgLtTopic");
  if (ltTopicElem) ltTopicElem.value = lt.topic || "Mano pašaukimas";
  const ltTopicDescElem = document.getElementById("cfgLtTopicDesc");
  if (ltTopicDescElem) ltTopicDescElem.value = lt.topicDesc || "Ką norite veikti savo gyvenime ir kaip atrasti tikrąjį pašaukimą? Ieškome istorijų apie savo kelio paieškas, karjeros pasirinkimus ir vidinių abejonių įveikimą. Papasakokite, ko reikia, kad sektumėte savo aistra, kai aplinkiniai tikisi kažko kito – ar tai būtų šeimos spaudimas rinktis „rimtą“ profesiją, pavyzdžiui, mediciną ar teisę, ar jūsų pačių baimė žengti į meną, muziką ar kūrybines sritis. Parodykite šios kelionės tikrovę, kliūtis pakeliui ir tą akimirką, kai jūs ar jūsų herojai suprato, ką iš tiesų lemta daryti.";
  const ltOpeningElem = document.getElementById("cfgLtOpening");
  if (ltOpeningElem) ltOpeningElem.value = lt.openingDate || "2026 m. lapkričio 1 d.";
  const ltDeadlineElem = document.getElementById("cfgLtDeadline");
  if (ltDeadlineElem) ltDeadlineElem.value = lt.deadlineDate || "2027 m. balandžio 5 d.";
  const ltEventElem = document.getElementById("cfgLtEvent");
  if (ltEventElem) ltEventElem.value = lt.dateEvent || lt.eventDate || "2027 m. balandžio 27 d. (Kino festivalis ir tiesioginė transliacija)";
  const ltDatesElem = document.getElementById("cfgLtDates");
  if (ltDatesElem) ltDatesElem.value = lt.datesSubmissions || "Nuo 2026 m. lapkričio 1 d. iki 2027 m. balandžio 5 d.";
  const ltAboutElem = document.getElementById("cfgLtAbout");
  if (ltAboutElem) ltAboutElem.value = lt.aboutText || "";
  const ltHeroBadgeElem = document.getElementById("cfgLtHeroBadge");
  if (ltHeroBadgeElem) ltHeroBadgeElem.value = lt.heroBadge || "7-asis Tarptautinis Mokinių Filmų Festivalis";
  const ltTargetElem = document.getElementById("cfgLtTarget");
  if (ltTargetElem) ltTargetElem.value = lt.targetAudience || "Mokiniai (10–18 m.)";
  const ltRecPhElem = document.getElementById("cfgLtRecordingPh");
  if (ltRecPhElem) ltRecPhElem.value = lt.recordingPlaceholder || "Festivalio ir tiesioginės transliacijos vaizdo įrašas bus pasiekiamas 2027 m. balandžio 27 d.";

  const enTopicElem = document.getElementById("cfgEnTopic");
  if (enTopicElem) enTopicElem.value = en.topic || "MY PURPOSE";
  const enTopicDescElem = document.getElementById("cfgEnTopicDesc");
  if (enTopicDescElem) enTopicDescElem.value = en.topicDesc || "What do you want to do with your life, and how do you find your true calling? We are looking for stories about discovering your path, making career choices, and overcoming self-doubt. Tell us what it takes to follow your passion when the people around you expect something different—whether it is family pressure to pursue a \"serious\" career like medicine or law, or your own fear of stepping into the arts, music, or creative fields. Show the reality of this journey, the obstacles along the way, and the exact moment you or your characters realized what you were meant to do.";
  const enOpeningElem = document.getElementById("cfgEnOpening");
  if (enOpeningElem) enOpeningElem.value = en.openingDate || "November 1, 2026";
  const enDeadlineElem = document.getElementById("cfgEnDeadline");
  if (enDeadlineElem) enDeadlineElem.value = en.deadlineDate || "April 5, 2027";
  const enEventElem = document.getElementById("cfgEnEvent");
  if (enEventElem) enEventElem.value = en.dateEvent || en.eventDate || "April 27th, 2027 (Film Festival & Live Stream)";
  const enDatesElem = document.getElementById("cfgEnDates");
  if (enDatesElem) enDatesElem.value = en.datesSubmissions || "November 1, 2026 – April 5, 2027";
  const enAboutElem = document.getElementById("cfgEnAbout");
  if (enAboutElem) enAboutElem.value = en.aboutText || "";
  const enHeroBadgeElem = document.getElementById("cfgEnHeroBadge");
  if (enHeroBadgeElem) enHeroBadgeElem.value = en.heroBadge || "The 7th International Students Film Festival";
  const enTargetElem = document.getElementById("cfgEnTarget");
  if (enTargetElem) enTargetElem.value = en.targetAudience || "Students (10–18 yrs)";
  const enRecPhElem = document.getElementById("cfgEnRecordingPh");
  if (enRecPhElem) enRecPhElem.value = en.recordingPlaceholder || "The official festival recording and live stream replay will be published here on April 27th, 2027.";

  if (d.smtp && typeof d.smtp === "object") {
    if (document.getElementById("cfgSmtpHost")) document.getElementById("cfgSmtpHost").value = d.smtp.host || "smtp.gmail.com";
    if (document.getElementById("cfgSmtpPort")) document.getElementById("cfgSmtpPort").value = d.smtp.port || "587";
    if (document.getElementById("cfgSmtpUser")) document.getElementById("cfgSmtpUser").value = d.smtp.user || "azuolynasfilmfestival@gmail.com";
    if (document.getElementById("cfgEmailFrom")) document.getElementById("cfgEmailFrom").value = d.smtp.from || '"Ąžuolynas Film Fest" <azuolynasfilmfestival@gmail.com>';
  }

  try {
    window.dispatchEvent(new CustomEvent("festival-settings-updated", { detail: d }));
  } catch (e) { /* ignore */ }
}

export async function loadSettingsFromApi() {
  if (!(await hasBackendServer())) return;
  try {
    const res = await fetch("/api/admin/settings");
    if (res.ok) {
      const data = await res.json();
      if (data && data.settings) {
        applySettingsToForm(data.settings);
      }
    }
  } catch (err) {
    console.warn("Could not load settings from backend API:", err);
  }
}

export function subscribeSettings() {
  refreshEmailStatusDisplay();
  if (unsubscribeSettings) {
    unsubscribeSettings();
  }

  // Always load from server backend first so form is immediately filled
  loadSettingsFromApi();

  if (db && typeof db.collection === "function") {
    try {
      unsubscribeSettings = db.collection("settings").doc("festival")
        .onSnapshot((doc) => {
          if (doc.exists) {
            const data = doc.data();
            if (data && Object.keys(data).length > 0) {
              applySettingsToForm(data);
            }
          }
        }, (err) => {
          console.warn("Firestore settings stream notice:", err.message);
        });
    } catch (e) {
      console.warn("Firestore subscribeSettings notice:", e);
    }
  }
}

export function unsubscribeSettingsListener() {
  if (unsubscribeSettings) {
    unsubscribeSettings();
    unsubscribeSettings = null;
  }
  if (unsubscribeMail) {
    unsubscribeMail();
    unsubscribeMail = null;
  }
  document.getElementById("emailDeliveryLog")?.replaceChildren();
}

async function saveSettings() {
  const btn = document.getElementById("saveSettingsBtn");
  btn.disabled = true;

  const maintenanceChecked = document.getElementById("cfgMaintenanceMode") ? document.getElementById("cfgMaintenanceMode").checked : false;
  const votingChecked = document.getElementById("cfgVotingActive") ? document.getElementById("cfgVotingActive").checked : false;
  const archiveChecked = document.getElementById("cfgArchiveVisibility") ? document.getElementById("cfgArchiveVisibility").checked : true;

  const ltOpening = (document.getElementById("cfgLtOpening")?.value || "").trim() || "2026 m. lapkričio 1 d.";
  const ltDeadline = (document.getElementById("cfgLtDeadline")?.value || "").trim() || "2027 m. balandžio 5 d.";
  const ltEvent = (document.getElementById("cfgLtEvent")?.value || "").trim() || "2027 m. balandžio 27 d. (Kino festivalis ir tiesioginė transliacija)";
  const ltDates = (document.getElementById("cfgLtDates")?.value || "").trim() || "Nuo 2026 m. lapkričio 1 d. iki 2027 m. balandžio 5 d.";
  const ltTopicDesc = (document.getElementById("cfgLtTopicDesc")?.value || "").trim() || "Ką norite veikti savo gyvenime ir kaip atrasti tikrąjį pašaukimą? Ieškome istorijų apie savo kelio paieškas, karjeros pasirinkimus ir vidinių abejonių įveikimą. Papasakokite, ko reikia, kad sektumėte savo aistra, kai aplinkiniai tikisi kažko kito – ar tai būtų šeimos spaudimas rinktis „rimtą“ profesiją, pavyzdžiui, mediciną ar teisę, ar jūsų pačių baimė žengti į meną, muziką ar kūrybines sritis. Parodykite šios kelionės tikrovę, kliūtis pakeliui ir tą akimirką, kai jūs ar jūsų herojai suprato, ką iš tiesų lemta daryti.";

  const enOpening = (document.getElementById("cfgEnOpening")?.value || "").trim() || "November 1, 2026";
  const enDeadline = (document.getElementById("cfgEnDeadline")?.value || "").trim() || "April 5, 2027";
  const enEvent = (document.getElementById("cfgEnEvent")?.value || "").trim() || "April 27th, 2027 (Film Festival & Live Stream)";
  const enDates = (document.getElementById("cfgEnDates")?.value || "").trim() || "November 1, 2026 – April 5, 2027";
  const enTopicDesc = (document.getElementById("cfgEnTopicDesc")?.value || "").trim() || "What do you want to do with your life, and how do you find your true calling? We are looking for stories about discovering your path, making career choices, and overcoming self-doubt. Tell us what it takes to follow your passion when the people around you expect something different—whether it is family pressure to pursue a \"serious\" career like medicine or law, or your own fear of stepping into the arts, music, or creative fields. Show the reality of this journey, the obstacles along the way, and the exact moment you or your characters realized what you were meant to do.";

  const rawTtlInput = Number(document.getElementById("cfgSessionTtlMinutes")?.value || 480);
  const sessionTtlMinutes = Number.isFinite(rawTtlInput) ? Math.min(43200, Math.max(5, Math.round(rawTtlInput))) : 480;

  const rawStatus = document.getElementById("cfgVotingStatus")?.value;
  const fallbackStatus = votingChecked
    ? "open"
    : (document.getElementById("cfgShowResults")?.checked ? "published" : (document.getElementById("cfgShowVoting")?.checked === false ? "upcoming" : "closed"));
  const votingPatch = buildVotingStatusPatch(rawStatus || fallbackStatus);

  const updated = {
    selectedYear: "2027",
    sessionTtlMinutes,
    maintenanceMode: maintenanceChecked,
    ...votingPatch,
    archiveVisibility: archiveChecked,
    showAbout: document.getElementById("cfgShowAbout") ? document.getElementById("cfgShowAbout").checked : true,
    showTerms: document.getElementById("cfgShowTerms") ? document.getElementById("cfgShowTerms").checked : true,
    showFaq: document.getElementById("cfgShowFaq") ? document.getElementById("cfgShowFaq").checked : true,
    showCategories: document.getElementById("cfgShowCategories") ? document.getElementById("cfgShowCategories").checked : true,
    showEditions: document.getElementById("cfgShowEditions") ? document.getElementById("cfgShowEditions").checked : true,
    showArchive: archiveChecked,
    showCurrentEdition: document.getElementById("cfgShowCurrentEdition") ? document.getElementById("cfgShowCurrentEdition").checked : true,
    showVotingResults: document.getElementById("cfgShowVotingResults") ? document.getElementById("cfgShowVotingResults").checked : false,
    showScreening: document.getElementById("cfgShowScreening") ? document.getElementById("cfgShowScreening").checked : true,
    showSubmit: document.getElementById("cfgShowSubmit") ? document.getElementById("cfgShowSubmit").checked : true,
    siteMode: document.getElementById("cfgSiteMode") ? (document.getElementById("cfgSiteMode").value || "normal") : "normal",
    siteModeStartAt: document.getElementById("cfgSiteModeStartAt") ? document.getElementById("cfgSiteModeStartAt").value.trim() : "",
    siteModeEndAt: document.getElementById("cfgSiteModeEndAt") ? document.getElementById("cfgSiteModeEndAt").value.trim() : "",
    recordingPublished: document.getElementById("cfgRecordingPublished") ? document.getElementById("cfgRecordingPublished").checked : false,
    submissionsOpen: document.getElementById("cfgSubmissionsOpen") ? document.getElementById("cfgSubmissionsOpen").checked : true,
    submissionsCloseAt: document.getElementById("cfgSubmissionsCloseAt") ? document.getElementById("cfgSubmissionsCloseAt").value.trim() : "",
    recordingVideoUrl: document.getElementById("cfgRecordingUrl") ? document.getElementById("cfgRecordingUrl").value.trim() : "",
    lt: {
      topic: (document.getElementById("cfgLtTopic")?.value || "").trim() || "Mano pašaukimas",
      topicDesc: ltTopicDesc,
      openingDate: ltOpening,
      deadlineDate: ltDeadline,
      eventDate: ltEvent,
      datesSubmissions: ltDates,
      dateEvent: ltEvent,
      aboutText: (document.getElementById("cfgLtAbout")?.value || "").trim(),
      heroBadge: (document.getElementById("cfgLtHeroBadge")?.value || "").trim() || "7-asis Tarptautinis Mokinių Filmų Festivalis",
      targetAudience: (document.getElementById("cfgLtTarget")?.value || "").trim() || "Mokiniai (10–18 m.)",
      recordingPlaceholder: (document.getElementById("cfgLtRecordingPh")?.value || "").trim() || "Festivalio ir tiesioginės transliacijos vaizdo įrašas bus pasiekiamas 2027 m. balandžio 27 d."
    },
    en: {
      topic: (document.getElementById("cfgEnTopic")?.value || "").trim() || "MY PURPOSE",
      topicDesc: enTopicDesc,
      openingDate: enOpening,
      deadlineDate: enDeadline,
      eventDate: enEvent,
      datesSubmissions: enDates,
      dateEvent: enEvent,
      aboutText: (document.getElementById("cfgEnAbout")?.value || "").trim(),
      heroBadge: (document.getElementById("cfgEnHeroBadge")?.value || "").trim() || "The 7th International Students Film Festival",
      targetAudience: (document.getElementById("cfgEnTarget")?.value || "").trim() || "Students (10–18 yrs)",
      recordingPlaceholder: (document.getElementById("cfgEnRecordingPh")?.value || "").trim() || "The official festival recording and live stream replay will be published here on April 27th, 2027."
    }
  };

  try {
    const callerEmail = (auth && auth.currentUser && auth.currentUser.email)
      ? auth.currentUser.email.toLowerCase()
      : (sessionStorage.getItem("admin_user_email") || "azuolynasfilmfestival@gmail.com").toLowerCase();

    if (auth && !auth.currentUser) {
      throw {
        code: "auth/unauthenticated",
        message: "Privalote būti prisijungęs su Firebase Auth administratoriaus paskyra."
      };
    }

    const payload = {
      ...updated,
      adminEmail: callerEmail,
      updatedAt: new Date().toISOString()
    };

    // 1. Primary: Atomic batch write to Firestore for static deployment reliability
    if (db && typeof db.collection === "function") {
      if (typeof db.batch === "function") {
        const batch = db.batch();
        batch.set(db.collection("settings").doc("festival"), payload, { merge: true });
        batch.set(db.collection("settings").doc("global"), payload, { merge: true });
        batch.set(db.collection("stream_config").doc("broadcast"), {
          votingStatus: updated.votingStatus,
          votingActive: updated.votingActive,
          showVoting: updated.showVoting,
          showResults: updated.showResults,
          showVotingResults: updated.showVotingResults,
          updatedAt: payload.updatedAt
        }, { merge: true });
        await batch.commit();
      } else {
        await db.collection("settings").doc("festival").set(payload, { merge: true });
        await db.collection("settings").doc("global").set(payload, { merge: true });
      }
    }

    // 2. Secondary: Mirror to local Node backend API only when backend server exists
    if (await hasBackendServer()) {
      try {
        await fetch("/api/admin/settings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
      } catch (apiErr) {
        // Benign
      }
    }

    showToast("Nustatymai sėkmingai išsaugoti!", "success");
    window.dispatchEvent(new CustomEvent("refresh-notifications"));
  } catch (err) {
    console.error("Error saving settings:", err);
    const errCode = err.code || "ERR_FIRESTORE";
    showToast(`[${errCode}] Klaida išsaugant nustatymus: ${err.message || String(err)}`, "error");
  } finally {
    btn.disabled = false;
  }
}

// ---------------------------------------------------------------------------
// EMAIL SENDER & SMTP SERVICE CLIENT CONTROLS
// ---------------------------------------------------------------------------

export function bindEmailSenderControls() {
  const btnRefresh = document.getElementById("btnRefreshEmailStatus");
  if (btnRefresh) {
    btnRefresh.addEventListener("click", refreshEmailStatusDisplay);
  }

  const btnSendTest = document.getElementById("btnSendTestEmail");
  if (btnSendTest) {
    btnSendTest.addEventListener("click", handleSendTestEmail);
  }

  const btnSendDirect = document.getElementById("btnSendDirectEmail");
  if (btnSendDirect) {
    btnSendDirect.addEventListener("click", handleSendDirectEmail);
  }

  const btnSaveSmtp = document.getElementById("btnSaveSmtpConfig");
  if (btnSaveSmtp) {
    btnSaveSmtp.addEventListener("click", handleSaveSmtpConfig);
  }

  const tplSelect = document.getElementById("directEmailTemplate");
  const broadcastFieldsWrap = document.getElementById("directEmailBroadcastFields");
  if (tplSelect) {
    const syncDirectEmailFields = (val) => {
      const isCustom = val === "custom";
      const isBroadcastReminder = val === "broadcastReminder";
      const subjInput = document.getElementById("directEmailSubject");
      if (subjInput && !isCustom) {
        subjInput.placeholder = "Šablono tema paruošta automatiškai";
      } else if (subjInput) {
        subjInput.placeholder = "Ąžuolynas Film Fest | Pranešimas";
      }
      if (broadcastFieldsWrap) {
        broadcastFieldsWrap.classList.toggle("d-none", !isBroadcastReminder);
      }
    };
    tplSelect.addEventListener("change", (e) => syncDirectEmailFields(e.target.value));
    syncDirectEmailFields(tplSelect.value);
  }
}

async function refreshEmailStatusDisplay() {
  const badge = document.getElementById("smtpStatusBadge");
  const note = document.getElementById("emailTransportNote");
  try {
    const hasServer = await window.FestivalApi.hasServer();
    const drawer = document.getElementById("smtpConfigDrawer");
    if (drawer) drawer.hidden = !hasServer;
    if (note) note.textContent = hasServer
      ? "Laiškus siunčia serveris. Nepavykus SMTP, naudojama Firestore eilė."
      : "Laiškus siunčia Firestore plėtinys. SMTP nustatymus keiskite Firebase plėtinio konfigūracijoje.";
    if (!hasServer) {
      if (badge) badge.textContent = "Firestore laiškų eilė";
    } else {
      const data = await window.FestivalApi.json("/api/admin/email-status");
      if (badge) badge.textContent = data.smtpConfigured ? `SMTP nustatytas (${data.smtpUser})` : "Firestore laiškų eilė";
      for (const [id, value] of Object.entries({cfgSmtpHost: data.smtpHost, cfgSmtpPort: data.smtpPort,
        cfgSmtpUser: data.smtpUser, cfgEmailFrom: data.emailFrom})) {
        const input = document.getElementById(id);
        if (input && !input.value && value) input.value = value;
      }
    }
    if (db && auth?.currentUser && !unsubscribeMail) {
      unsubscribeMail = db.collection("mail").orderBy("createdAt", "desc").limit(10).onSnapshot(snapshot => {
        const log = document.getElementById("emailDeliveryLog");
        if (!log) return;
        log.replaceChildren();
        for (const doc of snapshot.docs) {
          const mail = doc.data();
          const state = mail.delivery?.state;
          const status = state === 'SUCCESS' ? 'Pristatyta pašto serveriui' : state === 'ERROR' ? 'Siuntimo klaida'
            : ['PROCESSING', 'RETRY'].includes(state) ? 'Siunčiama' : 'Eilėje';
          const row = document.createElement('p');
          row.textContent = `${Array.isArray(mail.to) ? mail.to.join(', ') : mail.to} — ${mail.message?.subject || ''} — ${status}${mail.delivery?.error ? ': ' + mail.delivery.error : ''}`;
          log.appendChild(row);
        }
        if (!snapshot.docs.length) log.textContent = "Laiškų eilė tuščia. Galite išsiųsti bandomąjį laišką.";
      }, error => {
        const log = document.getElementById("emailDeliveryLog");
        if (log) log.textContent = "Nepavyko perskaityti laiškų būsenų: " + error.message;
      });
    }
  } catch (err) {
    if (badge) badge.textContent = "Būsena nepasiekiama";
    if (note) note.textContent = err.message;
  }
}

async function handleSendTestEmail() {
  const input = document.getElementById("testEmailRecipient");
  const btn = document.getElementById("btnSendTestEmail");
  const targetEmail = (input ? input.value : "").trim();
  if (!targetEmail || !targetEmail.includes("@")) {
    showToast("Nurodykite teisingą gavėjo el. pašto adresą!", "error");
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.textContent = "Siunčiama...";
  }

  try {
    const callerEmail = sessionStorage.getItem("admin_user_email") || PRIMARY_SUPERADMIN_EMAIL;
    let data;
    if (await window.FestivalApi.hasServer()) {
      data = await window.FestivalApi.json("/api/admin/email/test", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ testEmail: targetEmail, adminEmail: callerEmail })
      });
    } else {
      data = await window.MailClient.send(db, { to: targetEmail, subject: "Ąžuolynas Film Fest — bandomasis laiškas",
        html: window.generateEmailHtml('submissionReceived', 'lt', { name: 'Bandomasis gavėjas', filmTitle: 'Bandomasis laiškas' }) });
    }
    if (data.success) {
      showToast(data.message || `Bandomasis laiškas sėkmingai išsiųstas į ${targetEmail}!`, "success");
      refreshEmailStatusDisplay();
    } else {
      showToast(data.error || "Nepavyko išsiųsti bandomojo laiško.", "error");
    }
  } catch (err) {
    showToast("Ryšio klaida siunčiant laišką: " + err.message, "error");
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>
        <span>Siųsti Bandomąjį Laišką</span>
      `;
    }
  }
}

async function handleSendDirectEmail() {
  const recipientInput = document.getElementById("directEmailRecipient");
  const tplSelect = document.getElementById("directEmailTemplate");
  const langSelect = document.getElementById("directEmailLang");
  const subjectInput = document.getElementById("directEmailSubject");
  const bodyInput = document.getElementById("directEmailBody");
  const btn = document.getElementById("btnSendDirectEmail");

  const to = (recipientInput ? recipientInput.value : "").trim();
  const template = tplSelect ? tplSelect.value : "custom";
  const lang = langSelect ? langSelect.value : "lt";
  let subject = (subjectInput ? subjectInput.value : "").trim();
  const body = (bodyInput ? bodyInput.value : "").trim();

  if (!to || !to.includes("@")) {
    showToast("Nurodykite galiojantį gavėjo el. pašto adresą!", "error");
    return;
  }

  if (template === "custom" && !subject) {
    subject = lang === "en" ? "Ąžuolynas Film Fest Notification" : "Ąžuolynas Film Fest Pranešimas";
  }

  if (btn) {
    btn.disabled = true;
    btn.textContent = "Siunčiama...";
  }

  try {
    const callerEmail = sessionStorage.getItem("admin_user_email") || PRIMARY_SUPERADMIN_EMAIL;
    const escape = value => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    let liveToken = (document.getElementById("directEmailLiveToken")?.value || "").trim();
    const eventTime = (document.getElementById("directEmailEventTime")?.value || "").trim();
    let streamUrlInput = (document.getElementById("directEmailStreamUrl")?.value || "").trim();
    let resolvedName = to.split("@")[0];

    if (template === "broadcastReminder" && db && typeof db.collection === "function") {
      try {
        const cleanTo = to.toLowerCase();
        if (!liveToken) {
          const viewerSnap = await db.collection("live_viewers").where("email", "==", cleanTo).limit(1).get();
          if (viewerSnap && viewerSnap.docs && viewerSnap.docs.length > 0) {
            const vData = viewerSnap.docs[0].data() || {};
            liveToken = vData.token || viewerSnap.docs[0].id || "";
            if (vData.classroomLabel || vData.name) resolvedName = vData.classroomLabel || vData.name;
          }
        }
        if (!liveToken) {
          const subSnap = await db.collection("submissions").where("email", "==", cleanTo).limit(1).get();
          if (subSnap && subSnap.docs && subSnap.docs.length > 0) {
            const firstSub = subSnap.docs[0];
            const sData = firstSub.data() || {};
            liveToken = sData.liveToken || "";
            if (!liveToken && typeof firstSub.ref?.collection === "function") {
              const dossierSnap = await firstSub.ref.collection("private").doc("dossier").get().catch(() => null);
              if (dossierSnap && dossierSnap.exists) {
                liveToken = dossierSnap.data()?.liveToken || "";
              }
            }
            if (sData.name || sData.directorFirstName) {
              resolvedName = [sData.directorFirstName, sData.directorLastName].filter(Boolean).join(" ").trim() || sData.name;
            }
          }
        }
      } catch { /* fallback cleanly without token */ }
    }

    const origin = (typeof window !== "undefined" && window.location && window.location.origin)
      ? window.location.origin
      : "https://www.azuolynasfilmfestival.lt";
    const resolvedStreamUrl = streamUrlInput || (liveToken ? `${origin}/live.html?t=${encodeURIComponent(liveToken)}` : `${origin}/live.html`);

    const templateData = {
      name: resolvedName,
      email: to,
      customMessage: body,
      ...(liveToken ? { liveToken, streamCode: liveToken } : {}),
      ...(eventTime ? { eventTime, eventDate: eventTime } : {}),
      ...(template === "broadcastReminder" ? { liveStreamUrl: resolvedStreamUrl, streamLink: resolvedStreamUrl, ctaUrl: resolvedStreamUrl } : {})
    };

    const resolvedSubject = subject || window.getEmailSubject(template, lang, templateData);
    const resolvedHtml = template === 'custom'
      ? `<div style="font-family:sans-serif;padding:24px;"><p>${escape(body).replace(/\n/g, '<br>')}</p></div>`
      : window.generateEmailHtml(template, lang, templateData);
    const resolvedText = template === 'custom'
      ? (body || resolvedSubject)
      : (typeof window.generateSubmissionPlainText === "function" ? window.generateSubmissionPlainText(template, lang, templateData) : (body || resolvedSubject));

    const data = await window.MailClient.send(db, {
      to,
      subject: resolvedSubject,
      html: resolvedHtml,
      text: resolvedText
    });
    if (data.success) {
      showToast(data.message || `El. laiškas sėkmingai išsiųstas į ${to}!`, "success");
      if (recipientInput) recipientInput.value = "";
      if (bodyInput) bodyInput.value = "";
    } else {
      showToast(data.error || "Nepavyko išsiųsti laiško", "error");
    }
  } catch (err) {
    showToast("Ryšio klaida siunčiant laišką: " + err.message, "error");
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path><polyline points="22,6 12,13 2,6"></polyline></svg>
        <span>Išsiųsti El. Laišką</span>
      `;
    }
  }
}

async function handleSaveSmtpConfig() {
  const host = (document.getElementById("cfgSmtpHost")?.value || "").trim();
  const port = parseInt(document.getElementById("cfgSmtpPort")?.value || "587", 10);
  const user = (document.getElementById("cfgSmtpUser")?.value || "").trim();
  const pass = (document.getElementById("cfgSmtpPass")?.value || "").trim();
  const from = (document.getElementById("cfgEmailFrom")?.value || "").trim();

  const btn = document.getElementById("btnSaveSmtpConfig");
  if (btn) btn.disabled = true;

  try {
    const callerEmail = sessionStorage.getItem("admin_user_email") || PRIMARY_SUPERADMIN_EMAIL;
    const data = await window.FestivalApi.json("/api/admin/email/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        host,
        port,
        user,
        pass,
        from,
        adminEmail: callerEmail
      })
    });
    if (data.success) {
      showToast("SMTP nustatymai sėkmingai išsaugoti!", "success");
      refreshEmailStatusDisplay();
    } else {
      showToast(data.error || "Nepavyko išsaugoti SMTP nustatymų", "error");
    }
  } catch (err) {
    showToast("Ryšio klaida saugant SMTP: " + err.message, "error");
  } finally {
    if (btn) btn.disabled = false;
  }
}
