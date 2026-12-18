/**
 * voting-analytics.js
 * Real-Time Voting Management, Joint Jury Evaluation Console, Age-Group Podiums & Live Laureates Editor
 * Ąžuolynas International Students Film Festival
 */

import { db } from "./firebase-init.js";
import { showToast } from "./ui-feedback.js";
import { getSubmissionsList, getSubmissionYear } from "./submissions.js";
import { resolveVotingStatus, buildVotingStatusPatch } from "./settings.js";

let evaluationsData = [];
let serverAnalyticsSummary = null;
let liveVotesDocsCount = 0;
let currentJudgeFilm = null;
let currentLoadedEvalId = null;
let currentVotingStatus = "closed";
let currentResultsPublished = false;
let currentVotingResultsPublished = false;
let unsubscribeEvalsListener = null;
let unsubscribeSettingsListener = null;
let listenersBound = false;

const STAGE_LABELS = {
  submitted: { label: "Pateikta", className: "status-submitted" },
  accepted: { label: "Priimta", className: "status-accepted" },
  semifinal: { label: "Pusfinalis", className: "status-semifinal" },
  final: { label: "Finalas", className: "status-final" },
  winner: { label: "Laureatas", className: "status-winner" },
  rejected: { label: "Atmesta", className: "status-rejected" }
};

const SCORE_INPUT_IDS = [
  { inputId: "scoreCreativity", badgeId: "valCreativity", key: "creativity" },
  { inputId: "scoreDirecting", badgeId: "valDirecting", key: "directing" },
  { inputId: "scoreCamera", badgeId: "valCamera", key: "cinematography" },
  { inputId: "scoreSound", badgeId: "valSound", key: "sound" },
  { inputId: "scoreImpact", badgeId: "valImpact", key: "impact" }
];

const PODIUM_SLOTS = [
  { selectId: "podiumCat1Place1", cat: "cat1", place: 1 },
  { selectId: "podiumCat1Place2", cat: "cat1", place: 2 },
  { selectId: "podiumCat1Place3", cat: "cat1", place: 3 },
  { selectId: "podiumCat2Place1", cat: "cat2", place: 1 },
  { selectId: "podiumCat2Place2", cat: "cat2", place: 2 },
  { selectId: "podiumCat2Place3", cat: "cat2", place: 3 }
];

async function hasBackendServer() {
  if (window.FestivalApi && typeof window.FestivalApi.hasServer === "function") {
    return window.FestivalApi.hasServer().catch(() => false);
  }
  return false;
}

function getParticipantName(film) {
  if (!film) return "";
  const full = `${film.directorFirstName || ""} ${film.directorLastName || ""}`.trim();
  return full || film.directorName || film.name || film.director || film.author || "";
}

function slugKey(str) {
  return String(str || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, "_")
    .replace(/^_+|_+$/g, "") || "joint";
}

function isSuperAdminSession() {
  const role = (sessionStorage.getItem("admin_user_role") || "").toLowerCase();
  return role === "admin" || role === "" || !role;
}

function isCategoryOne(film) {
  const cat = String(film?.category || "");
  return cat.includes("I") && !cat.includes("II");
}

function isCategoryTwo(film) {
  return String(film?.category || "").includes("II");
}

export function resolveEvaluatorKey({ memberId = "", judgeName = "", judgeEmail = "" } = {}) {
  if (!memberId && !judgeName && !judgeEmail) return "joint";
  if (memberId === "joint") return "joint";
  if (memberId && memberId !== "__custom__") return slugKey(memberId);
  const cleanName = String(judgeName || "").trim();
  if (cleanName) return `custom_${slugKey(cleanName)}`;
  const cleanEmail = String(judgeEmail || "").trim().toLowerCase();
  if (cleanEmail) return `email_${slugKey(cleanEmail)}`;
  return "joint";
}

export function findJointEvaluation(filmId) {
  if (!filmId) return null;
  const list = (evaluationsData || []).filter((e) => e && e.filmId === filmId);
  if (list.length === 0) return null;

  const jointDoc = list.find(
    (e) => e.id === `${filmId}__joint` || e.evalKey === "joint" || e.isJointDecision === true
  );
  if (jointDoc) return jointDoc;

  // Backward compatibility fallback to any legacy evaluation doc
  return list[0] || null;
}

export function findMemberEvaluation(filmId, identity) {
  if (!filmId) return null;
  if (!identity || identity.evalKey === "joint" || identity.juryMemberId === "joint") {
    return findJointEvaluation(filmId);
  }
  const list = (evaluationsData || []).filter((e) => e && e.filmId === filmId);
  if (list.length === 0) return null;
  if (identity.evalKey) {
    const byKey = list.find((e) => e.evalKey === identity.evalKey || e.id === `${filmId}__${identity.evalKey}`);
    if (byKey) return byKey;
  }
  return findJointEvaluation(filmId);
}

function computeJudgeSummaries() {
  const grouped = {};
  (evaluationsData || []).forEach((ev) => {
    if (!ev || !ev.filmId) return;
    if (!grouped[ev.filmId]) grouped[ev.filmId] = [];
    grouped[ev.filmId].push(ev);
  });

  const summaries = {};
  Object.keys(grouped).forEach((filmId) => {
    const list = grouped[filmId];
    const joint = list.find((e) => e.id === `${filmId}__joint` || e.evalKey === "joint" || e.isJointDecision === true);
    const numericScores = list
      .map((item) => (item.averageScore !== null && item.averageScore !== undefined ? Number(item.averageScore) : NaN))
      .filter((val) => Number.isFinite(val) && val > 0);

    let averageJudgeScore = null;
    if (joint && joint.averageScore !== null && joint.averageScore !== undefined && Number.isFinite(Number(joint.averageScore)) && Number(joint.averageScore) > 0) {
      averageJudgeScore = Number(Number(joint.averageScore).toFixed(1));
    } else if (numericScores.length > 0) {
      const total = numericScores.reduce((sum, v) => sum + v, 0);
      averageJudgeScore = Number((total / numericScores.length).toFixed(1));
    }

    const hasNotes = list.some((e) => Boolean(e.notes && String(e.notes).trim()));
    summaries[filmId] = {
      judgeCount: list.length,
      averageJudgeScore,
      hasNotes,
      isJointDecision: Boolean(joint),
      evaluations: list
    };
  });

  if (serverAnalyticsSummary && serverAnalyticsSummary.judgeSummaries) {
    Object.entries(serverAnalyticsSummary.judgeSummaries).forEach(([filmId, srvSummary]) => {
      if (!summaries[filmId]) {
        summaries[filmId] = srvSummary;
      }
    });
  }

  return summaries;
}

export function initVotingAnalytics() {
  const saveEvalBtn = document.getElementById("saveJudgeEvalBtn");
  if (saveEvalBtn) {
    saveEvalBtn.addEventListener("click", handleSaveJudgeEvaluation);
  }

  const deleteEvalBtn = document.getElementById("deleteJudgeEvalBtn");
  if (deleteEvalBtn) {
    deleteEvalBtn.addEventListener("click", handleDeleteJudgeEvaluation);
  }

  const closeJudgeModalBtn = document.getElementById("closeJudgeEvalModalBtn");
  const cancelJudgeModalBtn = document.getElementById("cancelJudgeEvalModalBtn");
  const judgeModal = document.getElementById("judgeEvalModal");

  if (closeJudgeModalBtn && judgeModal) {
    closeJudgeModalBtn.addEventListener("click", () => judgeModal.classList.add("d-none"));
  }
  if (cancelJudgeModalBtn && judgeModal) {
    cancelJudgeModalBtn.addEventListener("click", () => judgeModal.classList.add("d-none"));
  }

  SCORE_INPUT_IDS.forEach(({ inputId }) => {
    const input = document.getElementById(inputId);
    if (input) {
      input.addEventListener("input", updateEvalCalculations);
    }
  });

  [
    "filterVotingStage",
    "filterVotingAnalyticsCategory",
    "filterVotingYear",
    "filterVotingRankMode"
  ].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener("change", () => {
        renderVotingLeaderboard();
        populateCategoryPodiumSelects();
      });
    }
  });

  const refreshBtn = document.getElementById("btnRefreshVotingAnalytics");
  if (refreshBtn) {
    refreshBtn.addEventListener("click", async () => {
      showToast("Atnaujinama balsavimo ir komisijos statistika...");
      await loadVotingAnalytics();
    });
  }

  const savePodiumsBtn = document.getElementById("saveCategoryPodiumsBtn");
  if (savePodiumsBtn) {
    savePodiumsBtn.addEventListener("click", handleSaveCategoryPodiums);
  }

  const publishResultsBtn = document.getElementById("publishResultsToggleBtn");
  if (publishResultsBtn) {
    publishResultsBtn.addEventListener("click", handleTogglePublishResults);
  }

  const toggleVotingResultsBtn = document.getElementById("toggleVotingResultsBtn");
  if (toggleVotingResultsBtn) {
    toggleVotingResultsBtn.addEventListener("click", handleToggleVotingResultsPublic);
  }

  const quickStatusSelect = document.getElementById("votingQuickStatusSelect");
  if (quickStatusSelect) {
    quickStatusSelect.addEventListener("change", (e) => {
      handleChangeVotingLifecycle(e.target.value);
    });
  }

  initWinnerEditModal();

  if (!listenersBound) {
    listenersBound = true;
    window.addEventListener("submissions-updated", () => {
      renderVotingMetrics();
      renderVotingLeaderboard();
      populateCategoryPodiumSelects();
    });
  }

  window.openWinnerEditModal = openWinnerEditModal;
}

async function refreshVotesAggregateCount() {
  if (!db || typeof db.collection !== "function") return;
  try {
    const col = db.collection("votes");
    if (typeof col.count === "function") {
      const snap = await col.count().get();
      const countVal = Number(snap?.data?.()?.count);
      if (Number.isFinite(countVal) && countVal >= 0) {
        liveVotesDocsCount = countVal;
        renderVotingMetrics();
      }
    }
  } catch {
    // Aggregate unavailable in mock/offline mode; rely on submission votesCount sum
  }
}

function applyVotingSettingsToUi(d) {
  if (!d) return;
  const resolvedStatus = resolveVotingStatus(d);
  currentVotingStatus = resolvedStatus;
  currentResultsPublished = resolvedStatus === "published" || d.showResults === true || d.publicWinners === true;
  currentVotingResultsPublished = d.showVotingResults === true;
  updatePublishResultsButton();
  updateVotingResultsPublicButton();
  const quickSelect = document.getElementById("votingQuickStatusSelect");
  if (quickSelect) quickSelect.value = resolvedStatus;
  const cfgVotingStatus = document.getElementById("cfgVotingStatus");
  if (cfgVotingStatus) cfgVotingStatus.value = resolvedStatus;
  const cfgVotingActive = document.getElementById("cfgVotingActive");
  if (cfgVotingActive) cfgVotingActive.checked = resolvedStatus === "open";
  const cfgShowVoting = document.getElementById("cfgShowVoting");
  if (cfgShowVoting) cfgShowVoting.checked = resolvedStatus !== "upcoming";
  const cfgShowRes = document.getElementById("cfgShowResults");
  if (cfgShowRes) cfgShowRes.checked = currentResultsPublished;
  const cfgShowVotingRes = document.getElementById("cfgShowVotingResults");
  if (cfgShowVotingRes) cfgShowVotingRes.checked = currentVotingResultsPublished;
}

export function subscribeVotingAnalytics() {
  unsubscribeVotingAnalyticsListener();
  if (!db || typeof db.collection !== "function") return;

  try {
    unsubscribeEvalsListener = db.collection("judge_evaluations").limit(200).onSnapshot(
      (snap) => {
        const list = [];
        snap.forEach((doc) => {
          list.push({ id: doc.id, ...doc.data() });
        });
        evaluationsData = list;
        renderVotingMetrics();
        renderVotingLeaderboard();
      },
      (err) => {
        console.warn("Firestore judge_evaluations listener notice:", err.message);
      }
    );
  } catch (err) {
    console.warn("judge_evaluations listener setup error:", err.message);
  }

  refreshVotesAggregateCount();

  try {
    let festivalData = null;
    let globalData = null;
    const syncPublishedState = () => {
      const merged = festivalData || globalData;
      if (merged) applyVotingSettingsToUi(merged);
    };
    const unsubGlobal = db.collection("settings").doc("global").onSnapshot(
      (doc) => {
        globalData = doc.exists ? (doc.data() || {}) : null;
        syncPublishedState();
      },
      () => {}
    );
    const unsubFestival = db.collection("settings").doc("festival").onSnapshot(
      (doc) => {
        festivalData = doc.exists ? (doc.data() || {}) : null;
        syncPublishedState();
      },
      () => {}
    );
    unsubscribeSettingsListener = () => {
      try { unsubGlobal(); } catch {}
      try { unsubFestival(); } catch {}
    };
  } catch {
    // Silent fallback
  }
}

export function unsubscribeVotingAnalyticsListener() {
  if (unsubscribeEvalsListener) {
    unsubscribeEvalsListener();
    unsubscribeEvalsListener = null;
  }
  if (unsubscribeSettingsListener) {
    unsubscribeSettingsListener();
    unsubscribeSettingsListener = null;
  }
}

export async function loadVotingAnalytics() {
  try {
    if (db && typeof db.collection === "function") {
      try {
        const evalSnap = await db.collection("judge_evaluations").limit(200).get();
        const fsEvals = [];
        evalSnap.forEach((doc) => fsEvals.push({ id: doc.id, ...doc.data() }));
        if (fsEvals.length > 0 || evaluationsData.length === 0) {
          evaluationsData = fsEvals;
        }
      } catch (fsErr) {
        console.warn("Firestore judge_evaluations read notice:", fsErr.message);
      }

      await refreshVotesAggregateCount();

      try {
        const [festDoc, globalDoc] = await Promise.all([
          db.collection("settings").doc("festival").get().catch(() => null),
          db.collection("settings").doc("global").get().catch(() => null)
        ]);
        const primaryDoc = (festDoc && festDoc.exists) ? festDoc : globalDoc;
        if (primaryDoc && primaryDoc.exists) {
          applyVotingSettingsToUi(primaryDoc.data() || {});
        }
      } catch {
        // ignore
      }
    }

    if (await hasBackendServer()) {
      const [evalsRes, analyticsRes, settingsRes] = await Promise.all([
        fetch("/api/admin/judge-evaluations").catch(() => null),
        fetch("/api/admin/voting-analytics").catch(() => null),
        fetch("/api/settings").catch(() => null)
      ]);

      if (evalsRes && evalsRes.ok) {
        const data = await evalsRes.json().catch(() => null);
        if (data && Array.isArray(data.evaluations) && evaluationsData.length === 0) {
          evaluationsData = data.evaluations;
        }
      }

      if (analyticsRes && analyticsRes.ok) {
        serverAnalyticsSummary = await analyticsRes.json().catch(() => null);
      }

      if (settingsRes && settingsRes.ok) {
        const sd = await settingsRes.json().catch(() => null);
        if (sd && sd.settings) {
          applyVotingSettingsToUi(sd.settings);
        }
      }
    }

    renderVotingMetrics();
    renderVotingLeaderboard();
    populateCategoryPodiumSelects();
  } catch (err) {
    console.warn("Error loading voting analytics:", err);
  }
}

function updatePublishResultsButton() {
  const btn = document.getElementById("publishResultsToggleBtn");
  if (!btn) return;
  if (currentResultsPublished) {
    btn.textContent = "Rezultatai svetainėje: Paskelbti";
    btn.className = "btn-solid btn-xs";
  } else {
    btn.textContent = "Rezultatai svetainėje: Paslėpti";
    btn.className = "btn-outline btn-xs";
  }
}

function updateVotingResultsPublicButton() {
  const btn = document.getElementById("toggleVotingResultsBtn");
  const badge = document.getElementById("votingResultsPublicBadge");
  if (btn) {
    if (currentVotingResultsPublished) {
      btn.textContent = "Slėpti balsavimo rezultatus (Intriga)";
      btn.className = "btn-solid btn-sm";
    } else {
      btn.textContent = "Rodyti balsavimo rezultatus viešai";
      btn.className = "btn-outline btn-sm";
    }
  }
  if (badge) {
    badge.className = currentVotingResultsPublished ? "status-pill status-accepted" : "status-pill status-pending";
    badge.textContent = currentVotingResultsPublished ? "Balsai vieši" : "Intriga (Balsai paslėpti)";
  }
}

async function commitSettingsPatchBatch(patch) {
  let saved = false;
  const updatedAt = new Date().toISOString();
  const payload = { ...patch, updatedAt };
  if (db && typeof db.collection === "function") {
    if (typeof db.batch === "function") {
      const batch = db.batch();
      batch.set(db.collection("settings").doc("festival"), payload, { merge: true });
      batch.set(db.collection("settings").doc("global"), payload, { merge: true });
      const streamPatch = { updatedAt };
      for (const k of ["votingStatus", "votingActive", "showVoting", "showResults", "showVotingResults"]) {
        if (k in payload) streamPatch[k] = payload[k];
      }
      if (Object.keys(streamPatch).length > 1) {
        batch.set(db.collection("stream_config").doc("broadcast"), streamPatch, { merge: true });
      }
      await batch.commit();
    } else {
      await db.collection("settings").doc("festival").set(payload, { merge: true });
      await db.collection("settings").doc("global").set(payload, { merge: true });
    }
    saved = true;
  }

  if (await hasBackendServer()) {
    const callerEmail = sessionStorage.getItem("admin_user_email") || "azuolynasfilmfestival@gmail.com";
    const res = await fetch("/api/admin/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        settings: patch,
        adminEmail: callerEmail
      })
    }).catch(() => null);
    if (res && res.ok) saved = true;
  }
  return saved;
}

async function handleChangeVotingLifecycle(nextStatus) {
  const select = document.getElementById("votingQuickStatusSelect");
  const prevStatus = currentVotingStatus || "closed";
  if (select) select.disabled = true;

  try {
    const patch = buildVotingStatusPatch(nextStatus);
    const saved = await commitSettingsPatchBatch(patch);
    if (!saved) throw new Error("Nepavyko atnaujinti balsavimo etapo");

    applyVotingSettingsToUi(patch);
    const msgs = {
      upcoming: "Balsavimo etapas: Neprasidėjęs.",
      open: "Balsavimas atidarytas lankytojams.",
      closed: "Balsavimas uždarytas (laukiama rezultatų).",
      published: "Balsavimo ir laureatų rezultatai paskelbti."
    };
    showToast(msgs[patch.votingStatus] || "Balsavimo etapas atnaujintas.", "success");
    window.dispatchEvent(new CustomEvent("refresh-notifications"));
  } catch (err) {
    if (select) select.value = prevStatus;
    showToast("Klaida keičiant balsavimo etapą: " + (err?.message || err), "error");
  } finally {
    if (select) select.disabled = false;
  }
}

async function handleToggleVotingResultsPublic() {
  const btn = document.getElementById("toggleVotingResultsBtn");
  const nextVal = !currentVotingResultsPublished;
  if (btn) btn.disabled = true;

  try {
    const saved = await commitSettingsPatchBatch({ showVotingResults: nextVal });
    if (!saved) throw new Error("Nepavyko atnaujinti balsavimo rezultatų matomumo");
    currentVotingResultsPublished = nextVal;
    updateVotingResultsPublicButton();
    const cfgShowVotingRes = document.getElementById("cfgShowVotingResults");
    if (cfgShowVotingRes) cfgShowVotingRes.checked = nextVal;
    showToast(nextVal ? "Balsavimo rezultatai dabar matomi viešai svetainėje!" : "Balsavimo rezultatai paslėpti viešai (išlaikoma intriga).", "success");
  } catch (err) {
    showToast("Klaida keičiant balsavimo rezultatų matomumą: " + (err?.message || err), "error");
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function handleTogglePublishResults() {
  const btn = document.getElementById("publishResultsToggleBtn");
  const nextVal = !currentResultsPublished;
  if (btn) btn.disabled = true;

  try {
    const nextStatus = nextVal ? "published" : (currentVotingStatus === "open" ? "open" : "closed");
    const patch = buildVotingStatusPatch(nextStatus);
    const saved = await commitSettingsPatchBatch(patch);

    if (!saved) throw new Error("Nepavyko atnaujinti rezultatų matomumo");
    applyVotingSettingsToUi(patch);
    showToast(nextVal ? "Laureatų rezultatai dabar paskelbti svetainėje!" : "Laureatų rezultatai paslėpti svetainėje.", "success");
  } catch (err) {
    showToast("Klaida keičiant rezultatų matomumą: " + (err?.message || err), "error");
  } finally {
    if (btn) btn.disabled = false;
  }
}

function populateCategoryPodiumSelects() {
  const submissions = getSubmissionsList();
  const yearFilter = document.getElementById("filterVotingYear")?.value || document.getElementById("filterYear")?.value || "all";

  const scoped = submissions.filter((s) => {
    if (yearFilter !== "all" && String(getSubmissionYear(s) || "") !== yearFilter) return false;
    return s.status !== "rejected";
  });

  const cat1Films = scoped.filter(isCategoryOne);
  const cat2Films = scoped.filter(isCategoryTwo);

  PODIUM_SLOTS.forEach((slot) => {
    const sel = document.getElementById(slot.selectId);
    if (!sel) return;
    const pool = slot.cat === "cat1" ? cat1Films : cat2Films;

    const existingWinner = pool.find(
      (f) => (f.isWinner === true || f.status === "winner") && Number(f.juryPlace) === slot.place
    );

    let html = '<option value="">— Nepaskirta —</option>';
    pool.forEach((f) => {
      const author = getParticipantName(f) || "Be autoriaus";
      const title = f.filmTitle || f.title || "Be pavadinimo";
      const votes = Number(f.votesCount ?? f.votes ?? 0);
      html += `<option value="${escapeHtml(f.id)}">${escapeHtml(title)} — ${escapeHtml(author)} (${votes} bals.)</option>`;
    });

    sel.innerHTML = html;
    sel.value = existingWinner ? existingWinner.id : "";
  });
}

async function handleSaveCategoryPodiums() {
  if (!isSuperAdminSession()) {
    showToast("Tik administratorius gali paskelbti podiumo vietas.", "error");
    return;
  }

  const saveBtn = document.getElementById("saveCategoryPodiumsBtn");
  if (saveBtn) saveBtn.disabled = true;

  try {
    const submissions = getSubmissionsList();
    const callerEmail = sessionStorage.getItem("admin_user_email") || "azuolynasfilmfestival@gmail.com";
    const yearFilter = document.getElementById("filterVotingYear")?.value || document.getElementById("filterYear")?.value || "all";
    const fv = (typeof firebase !== "undefined" && firebase.firestore && firebase.firestore.FieldValue)
      ? firebase.firestore.FieldValue
      : null;

    // Validate no duplicate film across multiple slots in the same category
    const chosenByCat = { cat1: new Set(), cat2: new Set() };
    const assignments = [];

    for (const slot of PODIUM_SLOTS) {
      const sel = document.getElementById(slot.selectId);
      const filmId = sel ? sel.value.trim() : "";
      if (filmId) {
        if (chosenByCat[slot.cat].has(filmId)) {
          throw new Error("Tas pats filmas negali užimti kelių podiumo vietų toje pačioje kategorijoje.");
        }
        chosenByCat[slot.cat].add(filmId);
      }
      assignments.push({ ...slot, filmId });
    }

    const placeLabels = { 1: "1-oji vieta", 2: "2-oji vieta", 3: "3-ioji vieta" };
    let changesCount = 0;
    const useBatch = Boolean(db && typeof db.collection === "function" && typeof db.batch === "function");
    const fsBatch = useBatch ? db.batch() : null;
    let fsOps = 0;
    const apiTasks = [];

    for (const slot of assignments) {
      const pool = submissions.filter((s) => {
        if (yearFilter !== "all" && String(getSubmissionYear(s) || "") !== yearFilter) return false;
        return slot.cat === "cat1" ? isCategoryOne(s) : isCategoryTwo(s);
      });

      // Clear previous holders of this specific place if replaced
      const prevHolders = pool.filter(
        (f) => (f.isWinner === true || f.status === "winner") && Number(f.juryPlace) === slot.place && f.id !== slot.filmId
      );

      for (const prev of prevHolders) {
        if (db && typeof db.collection === "function") {
          const clearData = { isWinner: false, status: "final" };
          if (fv && typeof fv.delete === "function") {
            clearData.awardTitle = fv.delete();
            clearData.juryPlace = fv.delete();
          }
          const ref = db.collection("submissions").doc(prev.id);
          if (fsBatch) {
            fsBatch.update(ref, clearData);
            fsOps += 1;
          } else {
            await ref.update(clearData);
          }
        }
        apiTasks.push({ type: "revoke", filmId: prev.id });
        prev.isWinner = false;
        prev.status = "final";
        delete prev.awardTitle;
        delete prev.juryPlace;
        changesCount += 1;
      }

      if (slot.filmId) {
        const target = submissions.find((s) => s.id === slot.filmId);
        if (target) {
          const awardYear = (yearFilter !== "all" ? yearFilter : getSubmissionYear(target)) || "2027";
          const awardTitle = placeLabels[slot.place];

          if (
            target.isWinner !== true ||
            target.status !== "winner" ||
            Number(target.juryPlace) !== slot.place ||
            target.awardTitle !== awardTitle
          ) {
            if (db && typeof db.collection === "function") {
              const payload = {
                isWinner: true,
                status: "winner",
                juryPlace: slot.place,
                awardTitle,
                awardYear
              };
              if (fv && typeof fv.serverTimestamp === "function") {
                payload.lastUpdated = fv.serverTimestamp();
              }
              const ref = db.collection("submissions").doc(target.id);
              if (fsBatch) {
                fsBatch.update(ref, payload);
                fsOps += 1;
              } else {
                await ref.update(payload);
              }
            }
            apiTasks.push({ type: "declare", filmId: target.id, awardTitle, juryPlace: slot.place, awardYear });
            target.isWinner = true;
            target.status = "winner";
            target.juryPlace = slot.place;
            target.awardTitle = awardTitle;
            target.awardYear = awardYear;
            changesCount += 1;
          }
        }
      }
    }

    if (fsBatch && fsOps > 0) {
      await fsBatch.commit();
    }

    if (apiTasks.length > 0 && await hasBackendServer()) {
      for (const task of apiTasks) {
        if (task.type === "revoke") {
          await fetch("/api/admin/revoke-winner", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ filmId: task.filmId, adminEmail: callerEmail })
          }).catch(() => null);
        } else {
          await fetch("/api/admin/declare-winner", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              filmId: task.filmId,
              awardTitle: task.awardTitle,
              juryPlace: task.juryPlace,
              year: task.awardYear,
              adminEmail: callerEmail
            })
          }).catch(() => null);
        }
      }
    }

    renderVotingMetrics();
    renderVotingLeaderboard();
    populateCategoryPodiumSelects();
    window.dispatchEvent(new CustomEvent("submissions-updated", { detail: submissions }));
    window.dispatchEvent(new CustomEvent("refresh-notifications"));
    showToast(
      changesCount > 0
        ? "Komisijos podiumo vietos pagal amžiaus grupes išsaugotos!"
        : "Podiumo vietos išsaugotos (pakeitimų nereikėjo).",
      "success"
    );
  } catch (err) {
    showToast("Klaida saugant podiumo vietas: " + (err?.message || err), "error");
  } finally {
    if (saveBtn) saveBtn.disabled = false;
  }
}

function renderVotingMetrics() {
  const statAudienceVotes = document.getElementById("statTotalAudienceVotes");
  const statJudgeEvals = document.getElementById("statTotalJudgeEvals");
  const statTopFilm = document.getElementById("statTopRankedFilm");
  const statAvgScore = document.getElementById("statOverallAvgScore");

  const submissions = getSubmissionsList();
  const sumFilmVotes = submissions.reduce((acc, s) => acc + Number(s.votesCount ?? s.votes ?? 0), 0);
  const serverTotal = serverAnalyticsSummary ? Number(serverAnalyticsSummary.totalAudienceVotes || 0) : 0;
  const totalAudience = Math.max(sumFilmVotes, liveVotesDocsCount, serverTotal);
  const totalEvals = (evaluationsData || []).length;

  if (statAudienceVotes) statAudienceVotes.textContent = totalAudience;
  if (statJudgeEvals) statJudgeEvals.textContent = totalEvals;

  const numericEvals = (evaluationsData || []).filter(
    (e) => e && e.averageScore !== null && e.averageScore !== undefined && Number.isFinite(Number(e.averageScore)) && Number(e.averageScore) > 0
  );

  if (numericEvals.length > 0) {
    const avg = numericEvals.reduce((acc, e) => acc + Number(e.averageScore), 0) / numericEvals.length;
    if (statAvgScore) statAvgScore.textContent = avg.toFixed(1) + " / 10";
  } else if (statAvgScore) {
    statAvgScore.textContent = "—";
  }

  if (statTopFilm) {
    if (submissions.length > 0) {
      const sorted = [...submissions].sort((a, b) => Number(b.votesCount ?? b.votes ?? 0) - Number(a.votesCount ?? a.votes ?? 0));
      const top = sorted[0];
      statTopFilm.textContent = top.filmTitle || top.title || "—";
    } else {
      statTopFilm.textContent = "—";
    }
  }
}

export function renderVotingLeaderboard() {
  const tbody = document.getElementById("votingLeaderboardBody");
  if (!tbody) return;

  const submissions = getSubmissionsList();
  const stageFilter = document.getElementById("filterVotingStage")?.value || "selected";
  const catFilter = document.getElementById("filterVotingAnalyticsCategory")?.value || "all";
  const yearFilter = document.getElementById("filterVotingYear")?.value || "all";
  const rankMode = document.getElementById("filterVotingRankMode")?.value || "jury";

  const list = submissions.filter((s) => {
    const status = s.status || "submitted";
    const isWinner = s.isWinner === true || status === "winner";
    const isSelectedStage = ["accepted", "semifinal", "final", "winner"].includes(status) || s.inVoting === true || isWinner;

    if (stageFilter === "selected" && !isSelectedStage) return false;
    if (stageFilter === "inVoting" && s.inVoting !== true) return false;
    if (stageFilter === "final" && !["final", "winner"].includes(status) && !isWinner) return false;
    if (stageFilter === "winner" && !isWinner) return false;
    if (catFilter !== "all" && s.category !== catFilter) return false;
    if (yearFilter !== "all" && String(getSubmissionYear(s) || "") !== yearFilter) return false;
    return true;
  });

  const judgeSummaries = computeJudgeSummaries();

  const audienceSorted = [...list].sort(
    (a, b) => Number(b.votesCount ?? b.votes ?? 0) - Number(a.votesCount ?? a.votes ?? 0)
  );
  const audienceRankMap = new Map();
  audienceSorted.forEach((f, idx) => audienceRankMap.set(f.id, idx + 1));

  list.sort((a, b) => {
    if (rankMode === "audience") {
      const aVotes = Number(a.votesCount ?? a.votes ?? 0);
      const bVotes = Number(b.votesCount ?? b.votes ?? 0);
      if (bVotes !== aVotes) return bVotes - aVotes;
      return (judgeSummaries[b.id]?.averageJudgeScore ?? 0) - (judgeSummaries[a.id]?.averageJudgeScore ?? 0);
    }

    if (rankMode === "podium") {
      const aWinner = a.isWinner === true || a.status === "winner";
      const bWinner = b.isWinner === true || b.status === "winner";
      if (aWinner !== bWinner) return aWinner ? -1 : 1;
      const aPlace = Number(a.juryPlace || 99);
      const bPlace = Number(b.juryPlace || 99);
      if (aPlace !== bPlace) return aPlace - bPlace;
    }

    const aPlace = Number(a.juryPlace || 99);
    const bPlace = Number(b.juryPlace || 99);
    if (aPlace !== bPlace) return aPlace - bPlace;

    const aJudge = judgeSummaries[a.id]?.averageJudgeScore ?? -1;
    const bJudge = judgeSummaries[b.id]?.averageJudgeScore ?? -1;
    if (bJudge !== aJudge) return bJudge - aJudge;

    const aVotes = Number(a.votesCount ?? a.votes ?? 0);
    const bVotes = Number(b.votesCount ?? b.votes ?? 0);
    return bVotes - aVotes;
  });

  if (list.length === 0) {
    const emptyMsg = submissions.length > 0
      ? "Pagal pasirinktą filtrą filmų nėra. Perjunkite filtrą į „Visi pateikti filmai“ arba pakeiskite metų / etapo pasirinkimą."
      : "Kol kas pateiktų filmų sąrašas tuščias.";
    tbody.innerHTML = `
      <tr>
        <td colspan="7" style="text-align:center; padding:32px; color:var(--text-muted);">
          ${emptyMsg}
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = list.map((film, index) => {
    const jSummary = judgeSummaries[film.id];
    const jScore = jSummary ? jSummary.averageJudgeScore : null;
    const isWinner = film.status === "winner" || film.isWinner === true;
    const participantName = getParticipantName(film) || "Nenurodyta";
    const stageMeta = STAGE_LABELS[film.status || "submitted"] || { label: film.status || "Pateikta", className: "status-submitted" };
    const audienceRank = audienceRankMap.get(film.id);

    const juryPlaceBadge = film.juryPlace
      ? `<span class="badge" style="background:rgba(194,170,126,0.16); border:1px solid #8C6E49; color:#C2AA7E; font-size:0.68rem; font-family:var(--font-ui); font-variant-numeric:tabular-nums;">#${escapeHtml(film.juryPlace)} vieta</span>`
      : "";

    let juryCellHtml = `<span style="font-size:0.75rem; color:var(--text-subtle);">Neįrašyta</span>`;
    if (jScore !== null) {
      juryCellHtml = `
        <span class="badge" style="background:rgba(194,170,126,0.14); border:1px solid #8C6E49; color:#C2AA7E; font-weight:700; font-size:0.84rem; border-radius:4px;">
          ${jScore} / 10
        </span>
        <span style="font-size:0.68rem; color:var(--text-muted); display:block;">Bendras balas</span>
      `;
    } else if (jSummary && (jSummary.hasNotes || jSummary.judgeCount > 0)) {
      juryCellHtml = `
        <span class="badge" style="background:var(--surface-light); border:1px solid var(--border-color); color:var(--sage); font-size:0.74rem; border-radius:4px;">
          Pastabos įrašytos
        </span>
      `;
    }

    return `
      <tr data-film-row="${escapeHtml(film.id)}">
        <td style="font-weight:700; font-family:var(--font-ui); font-variant-numeric:tabular-nums; color:${index === 0 ? '#C2AA7E' : index === 1 ? '#DDE3D0' : index === 2 ? '#AEBD9F' : 'var(--text-muted)'}; width:52px; text-align:center;">
          #${index + 1}
        </td>
        <td>
          <div style="font-weight:600; color:var(--text-color); font-family:var(--font-display); font-size:0.96rem;">
            ${escapeHtml(film.filmTitle || film.title || "Be pavadinimo")}
          </div>
          <div style="font-size:0.76rem; color:var(--text-muted);">
            <strong style="color:var(--paper);">${escapeHtml(participantName)}</strong>
            ${(film.institution || film.location) ? ` &bull; ${escapeHtml([film.institution, film.location].filter(Boolean).join(" • "))}` : ""}
          </div>
        </td>
        <td>
          <span class="badge" style="background:var(--surface-light); border:1px solid var(--border-color); color:var(--oak); font-size:0.72rem; border-radius:4px;">
            ${escapeHtml(film.category || "Nenurodyta")}
          </span>
          <div style="font-size:0.68rem; color:var(--text-muted); margin-top:3px;">${escapeHtml(getSubmissionYear(film) || "2027")} m.</div>
        </td>
        <td style="text-align:center; font-weight:700; font-family:var(--font-ui); font-variant-numeric:tabular-nums; color:var(--leaf);">
          <span style="font-size:1.05rem;">${Number(film.votesCount ?? film.votes ?? 0)}</span>
          <span style="font-size:0.68rem; color:var(--text-muted); display:block;">balsai (#${audienceRank})</span>
        </td>
        <td style="text-align:center; font-family:var(--font-ui); font-variant-numeric:tabular-nums;">
          ${juryCellHtml}
        </td>
        <td>
          <div style="display:flex; flex-direction:column; gap:5px; align-items:flex-start;">
            <div style="display:flex; gap:5px; flex-wrap:wrap; align-items:center;">
              ${isWinner ? `
                <button type="button" class="badge badge-winner btn-edit-winner" data-film-id="${escapeHtml(film.id)}" title="Spustelėkite norėdami pakeisti laureato duomenis" style="display:inline-flex; align-items:center; gap:5px; cursor:pointer; border:1px solid #8C6E49;">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="7"></circle><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"></polyline></svg>
                  <span>${escapeHtml(film.awardTitle || "Laureatas")}</span>
                </button>
              ` : `
                <span class="status-pill ${stageMeta.className}">
                  <span class="status-dot"></span>
                  <span>${escapeHtml(stageMeta.label)}</span>
                </span>
              `}
              ${juryPlaceBadge}
            </div>
            <button type="button" class="admin-switch-btn ${film.inVoting ? "active" : ""} btn-toggle-live-voting" data-film-id="${escapeHtml(film.id)}" data-voting="${film.inVoting ? "true" : "false"}" style="padding:2px 8px 2px 4px; font-size:0.7rem;" title="Įjungti arba išjungti filmą viešame balsavime gyvai">
              <span class="admin-switch-knob"></span>
              <span>${film.inVoting ? "Gyvai balsavime" : "Nepaskelbta bals."}</span>
            </button>
          </div>
        </td>
        <td style="text-align:right;">
          <div style="display:inline-flex; gap:6px; flex-wrap:wrap; justify-content:flex-end;">
            <button type="button" class="btn-solid btn-xs btn-judge-eval" data-film-id="${escapeHtml(film.id)}">
              Komisijos sprendimas
            </button>
            <button type="button" class="btn-outline btn-xs btn-edit-winner" data-film-id="${escapeHtml(film.id)}" style="${isWinner ? "color:#C2AA7E; border-color:#8C6E49;" : ""} border-radius:4px;">
              ${isWinner ? "Keisti laureatą" : "Laureatas / Statusas"}
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join("");

  tbody.querySelectorAll(".btn-judge-eval").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetFilm = submissions.find((s) => s.id === btn.dataset.filmId);
      if (targetFilm) openJudgeEvalModal(targetFilm);
    });
  });

  tbody.querySelectorAll(".btn-edit-winner").forEach((btn) => {
    btn.addEventListener("click", () => {
      openWinnerEditModal(btn.dataset.filmId);
    });
  });

  tbody.querySelectorAll(".btn-toggle-live-voting").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const filmId = btn.dataset.filmId;
      const currentVoting = btn.dataset.voting === "true";
      await toggleLiveVotingStatus(filmId, !currentVoting, btn);
    });
  });
}

async function toggleLiveVotingStatus(filmId, nextVoting, btn) {
  const submissions = getSubmissionsList();
  const targetFilm = submissions.find((s) => s.id === filmId);
  if (!targetFilm) return;
  if (btn) btn.disabled = true;

  try {
    let fsSucceeded = false;
    let apiSucceeded = false;

    if (db && typeof db.collection === "function") {
      await db.collection("submissions").doc(filmId).update({
        inVoting: Boolean(nextVoting)
      });
      fsSucceeded = true;
    }

    if (await hasBackendServer()) {
      const callerEmail = sessionStorage.getItem("admin_user_email") || "azuolynasfilmfestival@gmail.com";
      const res = await fetch("/api/admin/submissions/toggle-voting", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: filmId, inVoting: Boolean(nextVoting), adminEmail: callerEmail })
      }).catch(() => null);
      if (res && res.ok) apiSucceeded = true;
    }

    if (!fsSucceeded && !apiSucceeded) {
      throw new Error("Nepavyko atnaujinti balsavimo būsenos");
    }

    targetFilm.inVoting = Boolean(nextVoting);
    renderVotingLeaderboard();
    window.dispatchEvent(new CustomEvent("submissions-updated", { detail: submissions }));
    showToast(nextVoting ? "Filmas įjungtas viešame balsavime gyvai!" : "Filmas išimtas iš viešo balsavimo.", "success");
  } catch (err) {
    showToast("Klaida keičiant balsavimo būseną: " + err.message, "error");
    if (btn) btn.disabled = false;
  }
}

function loadJointEvaluationIntoForm() {
  if (!currentJudgeFilm) return;
  const existing = findJointEvaluation(currentJudgeFilm.id);
  const statusBadge = document.getElementById("judgeEvalStatusBadge");
  const deleteBtn = document.getElementById("deleteJudgeEvalBtn");

  if (existing) {
    currentLoadedEvalId = existing.id;
    SCORE_INPUT_IDS.forEach(({ inputId, key }) => {
      const el = document.getElementById(inputId);
      if (!el) return;
      const val = existing.scores && existing.scores[key] !== undefined && existing.scores[key] !== null
        ? Number(existing.scores[key])
        : NaN;
      el.value = Number.isFinite(val) && val >= 1 && val <= 10 ? String(val) : "";
    });
    const notesEl = document.getElementById("judgeEvalNotes");
    if (notesEl) notesEl.value = existing.notes || "";

    if (statusBadge) {
      const hasAvg = existing.averageScore !== null && existing.averageScore !== undefined && Number.isFinite(Number(existing.averageScore)) && Number(existing.averageScore) > 0;
      statusBadge.textContent = hasAvg
        ? `Įrašyta (${Number(existing.averageScore).toFixed(1)} / 10)`
        : "Įrašyta (pastabos)";
      statusBadge.className = "badge badge-accepted";
    }
    if (deleteBtn) deleteBtn.classList.toggle("d-none", !isSuperAdminSession());
  } else {
    currentLoadedEvalId = null;
    SCORE_INPUT_IDS.forEach(({ inputId }) => {
      const el = document.getElementById(inputId);
      if (el) el.value = "";
    });
    const notesEl = document.getElementById("judgeEvalNotes");
    if (notesEl) notesEl.value = "";

    if (statusBadge) {
      statusBadge.textContent = "Dar neįrašyta";
      statusBadge.className = "badge";
    }
    if (deleteBtn) deleteBtn.classList.add("d-none");
  }

  updateEvalCalculations();
}

export function openJudgeEvalModal(film) {
  currentJudgeFilm = film;
  const modal = document.getElementById("judgeEvalModal");
  if (!modal) return;

  const participant = getParticipantName(film);
  document.getElementById("judgeEvalFilmTitle").textContent = film.filmTitle || film.title || "Filmo vertinimas";
  document.getElementById("judgeEvalAuthorMeta").textContent = `${participant}${film.category ? ` (${film.category})` : ""}`;

  loadJointEvaluationIntoForm();
  modal.classList.remove("d-none");
}

function readOptionalScoresFromForm() {
  const numericValues = [];
  const scores = {};

  SCORE_INPUT_IDS.forEach(({ inputId, badgeId, key }) => {
    const el = document.getElementById(inputId);
    const badge = document.getElementById(badgeId);
    const raw = el ? String(el.value || "").trim() : "";
    const num = raw !== "" ? Number(raw) : NaN;
    if (Number.isFinite(num) && num >= 1 && num <= 10) {
      const rounded = Math.round(num * 10) / 10;
      scores[key] = rounded;
      numericValues.push(rounded);
      if (badge) badge.textContent = String(rounded);
    } else {
      scores[key] = null;
      if (badge) badge.textContent = "—";
    }
  });

  if (numericValues.length === 0) {
    return { scores: null, averageScore: null };
  }

  const avg = Number((numericValues.reduce((sum, v) => sum + v, 0) / numericValues.length).toFixed(1));
  return { scores, averageScore: avg };
}

function updateEvalCalculations() {
  const { averageScore } = readOptionalScoresFromForm();
  const avgElem = document.getElementById("judgeEvalAverageDisplay");
  if (avgElem) {
    avgElem.textContent = averageScore !== null ? `${averageScore.toFixed(1)} / 10` : "—";
  }
}

async function handleSaveJudgeEvaluation() {
  if (!currentJudgeFilm) return;
  if (!isSuperAdminSession()) {
    showToast("Tik administratorius gali įrašyti bendrą komisijos sprendimą.", "error");
    return;
  }

  const { scores, averageScore } = readOptionalScoresFromForm();
  const notes = (document.getElementById("judgeEvalNotes")?.value || "").trim();

  if (averageScore === null && !notes) {
    showToast("Įveskite bendras komisijos pastabas arba bent vieną neprivalomą balą (1–10).", "error");
    return;
  }

  const saveBtn = document.getElementById("saveJudgeEvalBtn");
  if (saveBtn) saveBtn.disabled = true;

  const filmTitleVal = currentJudgeFilm.filmTitle || currentJudgeFilm.title || "Filmas";
  const enteredByAdminEmail = (sessionStorage.getItem("admin_user_email") || "azuolynasfilmfestival@gmail.com").trim().toLowerCase();
  const docId = `${currentJudgeFilm.id}__joint`;

  const evalRecord = {
    id: docId,
    filmId: currentJudgeFilm.id,
    filmTitle: filmTitleVal,
    juryMemberId: "joint",
    evalKey: "joint",
    isJointDecision: true,
    judgeEmail: enteredByAdminEmail,
    judgeName: "Vertinimo komisija (bendras sprendimas)",
    enteredByAdminEmail,
    year: getSubmissionYear(currentJudgeFilm) || "2027",
    scores,
    averageScore,
    notes,
    updatedAt: new Date().toISOString()
  };

  try {
    let fsSucceeded = false;
    let apiSucceeded = false;

    if (db && typeof db.collection === "function") {
      await db.collection("judge_evaluations").doc(docId).set(evalRecord, { merge: true });
      fsSucceeded = true;
    }

    if (await hasBackendServer()) {
      const res = await fetch("/api/admin/judge-evaluation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(evalRecord)
      }).catch(() => null);
      if (res && res.ok) {
        const data = await res.json().catch(() => null);
        if (data && data.success) apiSucceeded = true;
      }
    }

    if (!fsSucceeded && !apiSucceeded) {
      throw new Error("Nepavyko išsaugoti komisijos įrašo duomenų bazėje");
    }

    const idx = evaluationsData.findIndex((e) => e.id === docId);
    if (idx >= 0) {
      evaluationsData[idx] = evalRecord;
    } else {
      evaluationsData.push(evalRecord);
    }

    showToast(
      averageScore !== null
        ? `Bendras komisijos įrašas filmui „${filmTitleVal}“ (${averageScore}/10) išsaugotas!`
        : `Bendras komisijos įrašas filmui „${filmTitleVal}“ išsaugotas!`,
      "success"
    );
    document.getElementById("judgeEvalModal")?.classList.add("d-none");
    renderVotingMetrics();
    renderVotingLeaderboard();
    window.dispatchEvent(new CustomEvent("refresh-notifications"));
  } catch (err) {
    showToast("Klaida saugant komisijos įrašą: " + err.message, "error");
  } finally {
    if (saveBtn) saveBtn.disabled = false;
  }
}

async function handleDeleteJudgeEvaluation() {
  if (!currentJudgeFilm || !currentLoadedEvalId || !isSuperAdminSession()) return;
  const deleteBtn = document.getElementById("deleteJudgeEvalBtn");
  if (deleteBtn) deleteBtn.disabled = true;

  try {
    if (db && typeof db.collection === "function") {
      await db.collection("judge_evaluations").doc(currentLoadedEvalId).delete();
    }
    if (await hasBackendServer()) {
      await fetch(`/api/admin/judge-evaluation/${encodeURIComponent(currentLoadedEvalId)}`, {
        method: "DELETE"
      }).catch(() => null);
    }
    evaluationsData = evaluationsData.filter((e) => e.id !== currentLoadedEvalId);
    currentLoadedEvalId = null;
    showToast("Komisijos įrašas pašalintas.", "success");
    loadJointEvaluationIntoForm();
    renderVotingMetrics();
    renderVotingLeaderboard();
  } catch (err) {
    showToast("Nepavyko pašalinti įrašo: " + (err?.message || err), "error");
  } finally {
    if (deleteBtn) deleteBtn.disabled = false;
  }
}

function initWinnerEditModal() {
  const modal = document.getElementById("winnerEditModal");
  if (!modal) return;

  const closeBtn = document.getElementById("closeWinnerEditModalBtn");
  const cancelBtn = document.getElementById("cancelWinnerEditModalBtn");
  const saveBtn = document.getElementById("saveWinnerEditBtn");
  const revokeBtn = document.getElementById("winnerEditRevokeBtn");
  const liveBtn = document.getElementById("winnerEditSendToLiveBtn");
  const statusSelect = document.getElementById("winnerEditStatus");
  const isWinnerCb = document.getElementById("winnerEditIsWinner");

  if (closeBtn) closeBtn.addEventListener("click", () => modal.classList.add("d-none"));
  if (cancelBtn) cancelBtn.addEventListener("click", () => modal.classList.add("d-none"));
  modal.addEventListener("click", (e) => {
    if (e.target === modal) modal.classList.add("d-none");
  });

  if (isWinnerCb && statusSelect) {
    isWinnerCb.addEventListener("change", () => {
      if (isWinnerCb.checked) {
        statusSelect.value = "winner";
      } else if (statusSelect.value === "winner") {
        statusSelect.value = "final";
      }
    });
    statusSelect.addEventListener("change", () => {
      isWinnerCb.checked = statusSelect.value === "winner";
    });
  }

  if (saveBtn) {
    saveBtn.addEventListener("click", saveWinnerEditModal);
  }
  if (revokeBtn) {
    revokeBtn.addEventListener("click", revokeWinnerFromModal);
  }
  if (liveBtn) {
    liveBtn.addEventListener("click", pushFilmToLiveBroadcast);
  }
}

export function openWinnerEditModal(filmId) {
  const modal = document.getElementById("winnerEditModal");
  const submissions = getSubmissionsList();
  const film = submissions.find((s) => s.id === filmId);
  if (!modal || !film) return;

  const participant = getParticipantName(film) || "Nenurodyta";
  const summaries = computeJudgeSummaries();
  const jSummary = summaries[film.id];
  const jText = jSummary && jSummary.averageJudgeScore !== null
    ? `${jSummary.averageJudgeScore} / 10`
    : (jSummary ? "Įrašytos pastabos" : "Neįrašyta");
  const isWinner = film.isWinner === true || film.status === "winner";

  document.getElementById("winnerEditFilmId").value = film.id;
  document.getElementById("winnerEditFilmTitle").textContent = film.filmTitle || film.title || "Be pavadinimo";
  document.getElementById("winnerEditAuthorMeta").textContent = `${participant}${film.category ? ` • ${film.category}` : ""}`;
  document.getElementById("winnerEditMetricsBadge").textContent =
    `Žiūrovų balsai: ${Number(film.votesCount ?? film.votes ?? 0)} • Komisija: ${jText}`;

  document.getElementById("winnerEditStatus").value = isWinner ? "winner" : (film.status || "final");
  document.getElementById("winnerEditYear").value = film.awardYear || getSubmissionYear(film) || "2027";
  document.getElementById("winnerEditAwardTitle").value = film.awardTitle || "";
  document.getElementById("winnerEditJuryPlace").value = film.juryPlace ? String(film.juryPlace) : "";
  document.getElementById("winnerEditInVoting").checked = film.inVoting === true;
  document.getElementById("winnerEditIsWinner").checked = isWinner;

  const revokeBtn = document.getElementById("winnerEditRevokeBtn");
  if (revokeBtn) revokeBtn.classList.toggle("d-none", !isWinner);

  modal.classList.remove("d-none");
}

async function saveWinnerEditModal() {
  const modal = document.getElementById("winnerEditModal");
  const saveBtn = document.getElementById("saveWinnerEditBtn");
  const filmId = document.getElementById("winnerEditFilmId")?.value;
  if (!filmId) return;

  const submissions = getSubmissionsList();
  const film = submissions.find((s) => s.id === filmId);

  const isWinner = Boolean(document.getElementById("winnerEditIsWinner")?.checked);
  const rawStatus = document.getElementById("winnerEditStatus")?.value || "final";
  const status = isWinner ? "winner" : (rawStatus === "winner" ? "final" : rawStatus);
  const inVoting = Boolean(document.getElementById("winnerEditInVoting")?.checked);
  const awardTitle = (document.getElementById("winnerEditAwardTitle")?.value || "").trim();
  const juryPlaceRaw = document.getElementById("winnerEditJuryPlace")?.value || "";
  const juryPlace = juryPlaceRaw ? Number(juryPlaceRaw) : null;
  const awardYear = document.getElementById("winnerEditYear")?.value || "2027";

  if (isWinner && !awardTitle) {
    showToast("Įveskite laureato vietą (pvz. „1-oji vieta“ arba „Žiūrovų simpatijų prizas“).", "error");
    return;
  }

  if (saveBtn) saveBtn.disabled = true;

  try {
    const callerEmail = sessionStorage.getItem("admin_user_email") || "azuolynasfilmfestival@gmail.com";
    let fsSucceeded = false;
    let apiSucceeded = false;

    if (db && typeof db.collection === "function") {
      const fv = (typeof firebase !== "undefined" && firebase.firestore && firebase.firestore.FieldValue)
        ? firebase.firestore.FieldValue
        : null;
      const updates = {
        status,
        isWinner,
        inVoting,
        awardYear
      };
      if (fv && typeof fv.serverTimestamp === "function") {
        updates.lastUpdated = fv.serverTimestamp();
      }
      if (isWinner) {
        updates.awardTitle = awardTitle;
      } else if (fv && typeof fv.delete === "function") {
        updates.awardTitle = fv.delete();
      }
      if (juryPlace) {
        updates.juryPlace = juryPlace;
      } else if (fv && typeof fv.delete === "function") {
        updates.juryPlace = fv.delete();
      }
      await db.collection("submissions").doc(filmId).update(updates);
      fsSucceeded = true;
    }

    if (await hasBackendServer()) {
      const endpoint = isWinner ? "/api/admin/declare-winner" : "/api/admin/submissions/update";
      const body = isWinner
        ? { filmId, awardTitle, juryPlace, year: awardYear, adminEmail: callerEmail }
        : { id: filmId, updates: { status, isWinner: false, inVoting, awardTitle: "", juryPlace: null }, adminEmail: callerEmail };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      }).catch(() => null);
      if (res && res.ok) apiSucceeded = true;
    }

    if (!fsSucceeded && !apiSucceeded) {
      throw new Error("Nepavyko išsaugoti pakeitimų duomenų bazėje");
    }

    if (film) {
      film.status = status;
      film.isWinner = isWinner;
      film.inVoting = inVoting;
      film.awardYear = awardYear;
      if (isWinner) film.awardTitle = awardTitle;
      else delete film.awardTitle;
      if (juryPlace) film.juryPlace = juryPlace;
      else delete film.juryPlace;
    }

    modal?.classList.add("d-none");
    renderVotingMetrics();
    renderVotingLeaderboard();
    populateCategoryPodiumSelects();
    window.dispatchEvent(new CustomEvent("submissions-updated", { detail: submissions }));
    window.dispatchEvent(new CustomEvent("refresh-notifications"));
    showToast(isWinner ? `Laureatas atnaujintas gyvai: „${awardTitle}“!` : "Filmo statusas atnaujintas gyvai!", "success");
  } catch (err) {
    showToast("Klaida išsaugant pakeitimus: " + err.message, "error");
  } finally {
    if (saveBtn) saveBtn.disabled = false;
  }
}

async function revokeWinnerFromModal() {
  const modal = document.getElementById("winnerEditModal");
  const revokeBtn = document.getElementById("winnerEditRevokeBtn");
  const filmId = document.getElementById("winnerEditFilmId")?.value;
  if (!filmId) return;

  if (revokeBtn) revokeBtn.disabled = true;

  try {
    const callerEmail = sessionStorage.getItem("admin_user_email") || "azuolynasfilmfestival@gmail.com";
    let fsSucceeded = false;
    let apiSucceeded = false;

    if (db && typeof db.collection === "function") {
      const fv = (typeof firebase !== "undefined" && firebase.firestore && firebase.firestore.FieldValue)
        ? firebase.firestore.FieldValue
        : null;
      const revokeData = { isWinner: false, status: "final" };
      if (fv && typeof fv.delete === "function") {
        revokeData.awardTitle = fv.delete();
        revokeData.juryPlace = fv.delete();
      }
      await db.collection("submissions").doc(filmId).update(revokeData);
      fsSucceeded = true;
    }

    if (await hasBackendServer()) {
      const res = await fetch("/api/admin/revoke-winner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filmId, adminEmail: callerEmail })
      }).catch(() => null);
      if (res && res.ok) apiSucceeded = true;
    }

    if (!fsSucceeded && !apiSucceeded) {
      throw new Error("Nepavyko atšaukti laureato statuso");
    }

    const submissions = getSubmissionsList();
    const film = submissions.find((s) => s.id === filmId);
    if (film) {
      film.isWinner = false;
      film.status = "final";
      delete film.awardTitle;
      delete film.juryPlace;
    }

    modal?.classList.add("d-none");
    renderVotingMetrics();
    renderVotingLeaderboard();
    populateCategoryPodiumSelects();
    window.dispatchEvent(new CustomEvent("submissions-updated", { detail: submissions }));
    window.dispatchEvent(new CustomEvent("refresh-notifications"));
    showToast("Laureato statusas nuimtas (filmas liko finale).", "success");
  } catch (err) {
    showToast("Klaida atšaukiant laureatą: " + err.message, "error");
  } finally {
    if (revokeBtn) revokeBtn.disabled = false;
  }
}

async function pushFilmToLiveBroadcast() {
  const filmId = document.getElementById("winnerEditFilmId")?.value;
  const submissions = getSubmissionsList();
  const film = submissions.find((s) => s.id === filmId);
  if (!film) return;

  const participant = getParticipantName(film) || "Student Filmmaker";
  const fc = typeof window !== "undefined" ? window.FestivalCeremony : null;
  const englishCat = (fc && typeof fc.translateCategoryEnglish === "function")
    ? fc.translateCategoryEnglish(film.category || "General Competition", film.age)
    : (film.category || "General Competition");
  const englishCountry = (fc && typeof fc.translateLocationEnglish === "function")
    ? fc.translateLocationEnglish(film.location || film.country || "Lithuania")
    : String(film.location || film.country || "Lithuania").replace(/\bLietuva\b/gi, "Lithuania");
  const nowPlaying = {
    id: film.id,
    title: film.filmTitle || film.title || "Untitled Film",
    director: participant,
    category: englishCat,
    country: englishCountry,
    sponsorName: film.sponsorName || "",
    sponsorLogoUrl: film.sponsorLogoUrl || "",
    sponsorInfo: film.sponsorInfo || ""
  };

  try {
    let saved = false;
    if (db && typeof db.collection === "function") {
      await db.collection("stream_config").doc("broadcast").set({
        nowPlaying,
        isPublicVisible: true,
        updatedAt: new Date().toISOString()
      }, { merge: true });
      saved = true;
    }
    if (await hasBackendServer()) {
      const headers = { "Content-Type": "application/json" };
      const sessionTok = typeof sessionStorage !== "undefined" ? sessionStorage.getItem("admin_session_token") : "";
      const jwtTok = typeof sessionStorage !== "undefined" ? sessionStorage.getItem("admin_jwt_token") : "";
      let fbToken = "";
      try {
        if (typeof firebase !== "undefined" && firebase.auth && firebase.auth().currentUser) {
          fbToken = await firebase.auth().currentUser.getIdToken();
        }
      } catch {}
      const bearer = sessionTok || jwtTok || fbToken;
      if (bearer) headers["Authorization"] = `Bearer ${bearer}`;
      if (fbToken) headers["X-Firebase-ID-Token"] = fbToken;
      const res = await fetch("/api/broadcast/overlay", {
        method: "POST",
        headers,
        body: JSON.stringify({ nowPlaying, isPublicVisible: true })
      }).catch(() => null);
      if (res && res.ok) saved = true;
    }
    if (!saved) throw new Error("Failed to update live broadcast overlay");
    if (typeof window.refreshBroadcastOverlaySelects === "function") {
      window.refreshBroadcastOverlaySelects(submissions);
    }
    showToast(`“${nowPlaying.title}” (${participant}) pushed to Live On Air!`, "success");
  } catch (err) {
    showToast("Error pushing film to broadcast: " + err.message, "error");
  }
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
