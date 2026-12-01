/**
 * voting-analytics.js
 * Real-Time Voting Management, Per-Member Jury Evaluation Console & Live Laureates Editor
 * Ąžuolynas International Students Film Festival
 */

import { db } from "./firebase-init.js";
import { showToast } from "./ui-feedback.js";
import { getSubmissionsList, getSubmissionYear } from "./submissions.js";
import { getJuryMembersList, getJuryPrivateMap } from "./jury-members.js";

let evaluationsData = [];
let serverAnalyticsSummary = null;
let liveVotesDocsCount = 0;
let currentJudgeFilm = null;
let currentLoadedEvalId = null;
let unsubscribeEvalsListener = null;
let unsubscribeVotesListener = null;
let listenersBound = false;

const STAGE_LABELS = {
  submitted: { label: "Pateikta", className: "status-submitted" },
  accepted: { label: "Priimta", className: "status-accepted" },
  semifinal: { label: "Pusfinalis", className: "status-semifinal" },
  final: { label: "Finalas", className: "status-final" },
  winner: { label: "Laureatas", className: "status-winner" },
  rejected: { label: "Atmesta", className: "status-rejected" }
};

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
    .replace(/^_+|_+$/g, "") || "member";
}

function isJudgeOnlySession() {
  return (sessionStorage.getItem("admin_user_role") || "").toLowerCase() === "judge";
}

export function resolveEvaluatorKey({ memberId = "", judgeName = "", judgeEmail = "" } = {}) {
  if (memberId && memberId !== "__custom__") {
    return slugKey(memberId);
  }
  const cleanName = String(judgeName || "").trim();
  if (cleanName) {
    return `custom_${slugKey(cleanName)}`;
  }
  const cleanEmail = String(judgeEmail || "").trim().toLowerCase();
  if (cleanEmail) {
    return `email_${slugKey(cleanEmail)}`;
  }
  return "member";
}

export function findMemberEvaluation(filmId, identity) {
  if (!filmId || !identity) return null;
  const list = (evaluationsData || []).filter((e) => e && e.filmId === filmId);
  if (list.length === 0) return null;

  if (identity.juryMemberId) {
    const byMember = list.find((e) => e.juryMemberId === identity.juryMemberId);
    if (byMember) return byMember;
  }

  if (identity.evalKey) {
    const byEvalKey = list.find(
      (e) => e.evalKey === identity.evalKey || e.id === `${filmId}__${identity.evalKey}`
    );
    if (byEvalKey) return byEvalKey;
  }

  if (identity.matchEmailLower) {
    const byEmail = list.find(
      (e) =>
        !e.juryMemberId &&
        String(e.judgeEmail || "").trim().toLowerCase() === identity.matchEmailLower
    );
    if (byEmail) return byEmail;
  }

  if (identity.judgeName) {
    const targetName = String(identity.judgeName).trim().toLowerCase();
    const byName = list.find(
      (e) => String(e.judgeName || "").trim().toLowerCase() === targetName
    );
    if (byName) return byName;
  }

  return null;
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
    const total = list.reduce((sum, item) => sum + Number(item.averageScore || 0), 0);
    summaries[filmId] = {
      judgeCount: list.length,
      averageJudgeScore: Number((total / list.length).toFixed(1)),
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

  const memberSelect = document.getElementById("judgeEvalMemberSelect");
  if (memberSelect) {
    memberSelect.addEventListener("change", () => {
      if (!currentJudgeFilm) return;
      syncEvaluatorInputsFromSelect();
      loadSelectedEvaluatorScoresIntoForm();
    });
  }

  const nameInput = document.getElementById("judgeEvalNameInput");
  if (nameInput) {
    nameInput.addEventListener("input", () => {
      if (!currentJudgeFilm) return;
      const sel = document.getElementById("judgeEvalMemberSelect");
      if (!sel || sel.value === "__custom__") {
        loadSelectedEvaluatorScoresIntoForm();
      }
    });
  }

  ["scoreCreativity", "scoreDirecting", "scoreCamera", "scoreSound", "scoreImpact"].forEach((id) => {
    const input = document.getElementById(id);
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
    if (el) el.addEventListener("change", renderVotingLeaderboard);
  });

  const refreshBtn = document.getElementById("btnRefreshVotingAnalytics");
  if (refreshBtn) {
    refreshBtn.addEventListener("click", async () => {
      showToast("Atnaujinama balsavimo ir komisijos statistika...");
      await loadVotingAnalytics();
    });
  }

  initWinnerEditModal();

  if (!listenersBound) {
    listenersBound = true;
    window.addEventListener("submissions-updated", () => {
      renderVotingMetrics();
      renderVotingLeaderboard();
    });
    window.addEventListener("jury-members-updated", () => {
      if (currentJudgeFilm) {
        const modal = document.getElementById("judgeEvalModal");
        if (modal && !modal.classList.contains("d-none")) {
          populateJudgeMemberSelect(document.getElementById("judgeEvalMemberSelect")?.value);
        }
      }
      renderVotingLeaderboard();
    });
  }

  window.openWinnerEditModal = openWinnerEditModal;
}

export function subscribeVotingAnalytics() {
  unsubscribeVotingAnalyticsListener();
  if (!db || typeof db.collection !== "function") return;

  try {
    unsubscribeEvalsListener = db.collection("judge_evaluations").onSnapshot(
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

  try {
    unsubscribeVotesListener = db.collection("votes").onSnapshot(
      (snap) => {
        liveVotesDocsCount = snap.size || 0;
        renderVotingMetrics();
      },
      () => {}
    );
  } catch {
    // Silent fallback
  }
}

export function unsubscribeVotingAnalyticsListener() {
  if (unsubscribeEvalsListener) {
    unsubscribeEvalsListener();
    unsubscribeEvalsListener = null;
  }
  if (unsubscribeVotesListener) {
    unsubscribeVotesListener();
    unsubscribeVotesListener = null;
  }
}

export async function loadVotingAnalytics() {
  try {
    if (db && typeof db.collection === "function") {
      try {
        const evalSnap = await db.collection("judge_evaluations").get();
        const fsEvals = [];
        evalSnap.forEach((doc) => fsEvals.push({ id: doc.id, ...doc.data() }));
        if (fsEvals.length > 0 || evaluationsData.length === 0) {
          evaluationsData = fsEvals;
        }
      } catch (fsErr) {
        console.warn("Firestore judge_evaluations read notice:", fsErr.message);
      }
    }

    if (await hasBackendServer()) {
      const [evalsRes, analyticsRes] = await Promise.all([
        fetch("/api/admin/judge-evaluations").catch(() => null),
        fetch("/api/admin/voting-analytics").catch(() => null)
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
    }

    renderVotingMetrics();
    renderVotingLeaderboard();
  } catch (err) {
    console.warn("Error loading voting analytics:", err);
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

  if (evaluationsData.length > 0) {
    const avg = evaluationsData.reduce((acc, e) => acc + Number(e.averageScore || 0), 0) / evaluationsData.length;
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

  let list = submissions.filter((s) => {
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

  const jurySorted = [...list].sort((a, b) => {
    const aJudge = judgeSummaries[a.id]?.averageJudgeScore ?? -1;
    const bJudge = judgeSummaries[b.id]?.averageJudgeScore ?? -1;
    if (bJudge !== aJudge) return bJudge - aJudge;
    return Number(b.votesCount ?? b.votes ?? 0) - Number(a.votesCount ?? a.votes ?? 0);
  });
  const juryRankMap = new Map();
  jurySorted.forEach((f, idx) => juryRankMap.set(f.id, idx + 1));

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

    // Default: pure Jury score ranking (independent of audience votes; votes only tie-break)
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
    const jCount = jSummary ? jSummary.judgeCount : 0;
    const evals = jSummary?.evaluations || [];
    const isWinner = film.status === "winner" || film.isWinner === true;
    const participantName = getParticipantName(film) || "Nenurodyta";
    const stageMeta = STAGE_LABELS[film.status || "submitted"] || { label: film.status || "Pateikta", className: "status-submitted" };
    const audienceRank = audienceRankMap.get(film.id);
    const juryRank = juryRankMap.get(film.id);

    const juryPlaceBadge = film.juryPlace
      ? `<span class="badge" style="background:rgba(194,170,126,0.16); border:1px solid #8C6E49; color:#C2AA7E; font-size:0.68rem; font-family:var(--font-ui); font-variant-numeric:tabular-nums;">#${escapeHtml(film.juryPlace)} vieta</span>`
      : "";

    const memberBreakdownHtml = evals.length > 0
      ? `<div style="display:flex; flex-wrap:wrap; gap:4px; justify-content:center; margin-top:6px;">
          ${evals.map((ev) => {
            const mKey = escapeHtml(ev.juryMemberId || ev.evalKey || ev.judgeName || "");
            const shortName = escapeHtml((ev.judgeName || ev.judgeEmail || "Teisėjas").split(" ")[0]);
            return `<button type="button" class="btn-judge-member-chip" data-film-id="${escapeHtml(film.id)}" data-member-key="${mKey}" data-judge-name="${escapeHtml(ev.judgeName || "")}" title="${escapeHtml(ev.judgeName || "Komisijos narys")}: ${ev.averageScore}/10 — spustelėkite redaguoti" style="background:var(--surface-light); border:1px solid var(--border-color); color:var(--paper); border-radius:4px; padding:2px 6px; font-size:0.68rem; cursor:pointer; font-variant-numeric:tabular-nums;">
              ${shortName}: <strong>${Number(ev.averageScore || 0).toFixed(1)}</strong>
            </button>`;
          }).join("")}
        </div>`
      : "";

    return `
      <tr data-film-row="${escapeHtml(film.id)}">
        <td style="font-weight:700; font-family:var(--font-ui); font-variant-numeric:tabular-nums; color:${index === 0 ? '#C2AA7E' : index === 1 ? '#DDE3D0' : index === 2 ? '#AEBD9F' : 'var(--text-muted)'}; width:52px; text-align:center;">
          #${index + 1}
        </td>
        <td>
          <div style="font-weight:600; color:var(--text-color); font-family:var(--font-cinema); font-size:0.96rem;">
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
          ${jScore !== null ? `
            <span class="badge" style="background:rgba(194,170,126,0.14); border:1px solid #8C6E49; color:#C2AA7E; font-weight:700; font-size:0.84rem; border-radius:4px;">
              ${jScore} / 10
            </span>
            <span style="font-size:0.68rem; color:var(--text-muted); display:block;">#${juryRank} komisijoje (${jCount} nar.)</span>
            ${memberBreakdownHtml}
          ` : `
            <span style="font-size:0.75rem; color:var(--text-subtle);">Neįvertinta</span>
          `}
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
              Vertinti (Komisija)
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

  tbody.querySelectorAll(".btn-judge-member-chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetFilm = submissions.find((s) => s.id === btn.dataset.filmId);
      if (targetFilm) {
        openJudgeEvalModal(targetFilm, {
          memberKey: btn.dataset.memberKey,
          judgeName: btn.dataset.judgeName
        });
      }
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

function populateJudgeMemberSelect(preferredKey = "") {
  const select = document.getElementById("judgeEvalMemberSelect");
  if (!select) return;

  const members = getJuryMembersList();
  const privMap = getJuryPrivateMap();
  const currentUserEmail = (sessionStorage.getItem("admin_user_email") || "").trim().toLowerCase();
  const judgeOnly = isJudgeOnlySession();

  let optionsHtml = "";
  let linkedMemberId = "";

  members.forEach((m) => {
    const privEmail = (privMap[m.id]?.email || "").toLowerCase();
    if (judgeOnly && privEmail && privEmail === currentUserEmail) {
      linkedMemberId = m.id;
    }
    const label = m.role ? `${m.name} (${m.role})` : m.name;
    optionsHtml += `<option value="${escapeHtml(m.id)}">${escapeHtml(label)}</option>`;
  });

  optionsHtml += `<option value="__custom__">+ Kitas vertintojas (įvesti ranka)</option>`;
  select.innerHTML = optionsHtml;

  if (judgeOnly && linkedMemberId) {
    select.value = linkedMemberId;
    select.disabled = true;
  } else {
    select.disabled = false;
    if (preferredKey && members.some((m) => m.id === preferredKey)) {
      select.value = preferredKey;
    } else if (members.length > 0 && preferredKey !== "__custom__") {
      select.value = members[0].id;
    } else {
      select.value = "__custom__";
    }
  }
}

function syncEvaluatorInputsFromSelect() {
  const select = document.getElementById("judgeEvalMemberSelect");
  const nameInput = document.getElementById("judgeEvalNameInput");
  const customWrap = document.getElementById("judgeEvalCustomNameWrap");
  const members = getJuryMembersList();

  if (!select) return;
  const val = select.value;

  if (val && val !== "__custom__") {
    const m = members.find((x) => x.id === val);
    if (nameInput && m) {
      nameInput.value = m.name;
    }
    if (customWrap) customWrap.classList.add("d-none");
  } else {
    if (customWrap) customWrap.classList.remove("d-none");
    if (nameInput) {
      const currentDefault = sessionStorage.getItem("admin_user_name") || "";
      if (!nameInput.value || members.some((m) => m.name === nameInput.value)) {
        nameInput.value = currentDefault;
      }
    }
  }
}

function getCurrentSelectedEvaluatorIdentity() {
  const select = document.getElementById("judgeEvalMemberSelect");
  const nameInput = document.getElementById("judgeEvalNameInput");
  const members = getJuryMembersList();
  const privMap = getJuryPrivateMap();
  const sessionEmail = (sessionStorage.getItem("admin_user_email") || "azuolynasfilmfestival@gmail.com").trim().toLowerCase();

  const selectedId = select ? select.value : "__custom__";
  if (selectedId && selectedId !== "__custom__") {
    const member = members.find((m) => m.id === selectedId);
    const priv = privMap[selectedId] || {};
    const judgeEmail = (priv.email || "").trim().toLowerCase();
    const judgeName = member ? member.name : (nameInput?.value || "Komisijos narys").trim();
    const evalKey = resolveEvaluatorKey({ memberId: selectedId, judgeName, judgeEmail });
    return {
      juryMemberId: selectedId,
      judgeName,
      judgeEmail: judgeEmail || sessionEmail,
      matchEmailLower: judgeEmail,
      evalKey
    };
  }

  const judgeName = (nameInput?.value || sessionStorage.getItem("admin_user_name") || "Komisijos narys").trim();
  const evalKey = resolveEvaluatorKey({ memberId: "", judgeName, judgeEmail: sessionEmail });
  return {
    juryMemberId: "",
    judgeName,
    judgeEmail: sessionEmail,
    matchEmailLower: sessionEmail,
    evalKey
  };
}

function loadSelectedEvaluatorScoresIntoForm() {
  if (!currentJudgeFilm) return;
  const identity = getCurrentSelectedEvaluatorIdentity();
  const existing = findMemberEvaluation(currentJudgeFilm.id, identity);
  const statusBadge = document.getElementById("judgeEvalStatusBadge");
  const deleteBtn = document.getElementById("deleteJudgeEvalBtn");

  if (existing && existing.scores) {
    currentLoadedEvalId = existing.id;
    document.getElementById("scoreCreativity").value = existing.scores.creativity || 5;
    document.getElementById("scoreDirecting").value = existing.scores.directing || 5;
    document.getElementById("scoreCamera").value = existing.scores.cinematography || 5;
    document.getElementById("scoreSound").value = existing.scores.sound || 5;
    document.getElementById("scoreImpact").value = existing.scores.impact || 5;
    document.getElementById("judgeEvalNotes").value = existing.notes || "";
    if (statusBadge) {
      statusBadge.textContent = `Įvertinta (${Number(existing.averageScore || 0).toFixed(1)} / 10)`;
      statusBadge.className = "badge badge-accepted";
    }
    if (deleteBtn) deleteBtn.classList.toggle("d-none", isJudgeOnlySession());
  } else {
    currentLoadedEvalId = null;
    document.getElementById("scoreCreativity").value = 5;
    document.getElementById("scoreDirecting").value = 5;
    document.getElementById("scoreCamera").value = 5;
    document.getElementById("scoreSound").value = 5;
    document.getElementById("scoreImpact").value = 5;
    document.getElementById("judgeEvalNotes").value = "";
    if (statusBadge) {
      statusBadge.textContent = "Dar neįvertinta";
      statusBadge.className = "badge";
    }
    if (deleteBtn) deleteBtn.classList.add("d-none");
  }

  updateEvalCalculations();
}

export function openJudgeEvalModal(film, opts = {}) {
  currentJudgeFilm = film;
  const modal = document.getElementById("judgeEvalModal");
  if (!modal) return;

  const participant = getParticipantName(film);
  document.getElementById("judgeEvalFilmTitle").textContent = film.filmTitle || film.title || "Filmo vertinimas";
  document.getElementById("judgeEvalAuthorMeta").textContent = `${participant}${film.category ? ` (${film.category})` : ""}`;

  populateJudgeMemberSelect(opts.memberKey || "");
  if (opts.memberKey === "__custom__" || (!opts.memberKey && getJuryMembersList().length === 0)) {
    const nameInput = document.getElementById("judgeEvalNameInput");
    if (nameInput && opts.judgeName) nameInput.value = opts.judgeName;
  } else if (opts.judgeName && document.getElementById("judgeEvalMemberSelect")?.value === "__custom__") {
    const nameInput = document.getElementById("judgeEvalNameInput");
    if (nameInput) nameInput.value = opts.judgeName;
  }

  syncEvaluatorInputsFromSelect();
  loadSelectedEvaluatorScoresIntoForm();
  modal.classList.remove("d-none");
}

function updateEvalCalculations() {
  const c = Number(document.getElementById("scoreCreativity")?.value || 5);
  const d = Number(document.getElementById("scoreDirecting")?.value || 5);
  const cam = Number(document.getElementById("scoreCamera")?.value || 5);
  const s = Number(document.getElementById("scoreSound")?.value || 5);
  const imp = Number(document.getElementById("scoreImpact")?.value || 5);

  document.getElementById("valCreativity").textContent = c;
  document.getElementById("valDirecting").textContent = d;
  document.getElementById("valCamera").textContent = cam;
  document.getElementById("valSound").textContent = s;
  document.getElementById("valImpact").textContent = imp;

  const avg = ((c + d + cam + s + imp) / 5).toFixed(1);
  const avgElem = document.getElementById("judgeEvalAverageDisplay");
  if (avgElem) {
    avgElem.textContent = avg + " / 10";
  }
}

async function handleSaveJudgeEvaluation() {
  if (!currentJudgeFilm) return;

  const identity = getCurrentSelectedEvaluatorIdentity();
  if (!identity.judgeName) {
    showToast("Pasirinkite komisijos narį arba įveskite vertintojo vardą.", "error");
    return;
  }

  const saveBtn = document.getElementById("saveJudgeEvalBtn");
  if (saveBtn) saveBtn.disabled = true;

  const scores = {
    creativity: Number(document.getElementById("scoreCreativity").value),
    directing: Number(document.getElementById("scoreDirecting").value),
    cinematography: Number(document.getElementById("scoreCamera").value),
    sound: Number(document.getElementById("scoreSound").value),
    impact: Number(document.getElementById("scoreImpact").value)
  };

  const averageScore = Number(
    ((scores.creativity + scores.directing + scores.cinematography + scores.sound + scores.impact) / 5).toFixed(1)
  );
  const notes = (document.getElementById("judgeEvalNotes")?.value || "").trim();
  const filmTitleVal = currentJudgeFilm.filmTitle || currentJudgeFilm.title || "Filmas";
  const enteredByAdminEmail = (sessionStorage.getItem("admin_user_email") || "azuolynasfilmfestival@gmail.com").trim().toLowerCase();

  const existing = findMemberEvaluation(currentJudgeFilm.id, identity);
  const docId = existing?.id || `${currentJudgeFilm.id}__${identity.evalKey}`;

  const evalRecord = {
    id: docId,
    filmId: currentJudgeFilm.id,
    filmTitle: filmTitleVal,
    juryMemberId: identity.juryMemberId,
    evalKey: identity.evalKey,
    judgeEmail: identity.judgeEmail,
    judgeName: identity.judgeName,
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
      throw new Error("Nepavyko išsaugoti vertinimo duomenų bazėje");
    }

    const idx = evaluationsData.findIndex((e) => e.id === docId);
    if (idx >= 0) {
      evaluationsData[idx] = evalRecord;
    } else {
      evaluationsData.push(evalRecord);
    }

    showToast(`Komisijos nario „${identity.judgeName}“ įvertinimas filmui „${filmTitleVal}“ (${averageScore}/10) išsaugotas!`, "success");
    document.getElementById("judgeEvalModal")?.classList.add("d-none");
    renderVotingMetrics();
    renderVotingLeaderboard();
    window.dispatchEvent(new CustomEvent("refresh-notifications"));
  } catch (err) {
    showToast("Klaida saugant įvertinimą: " + err.message, "error");
  } finally {
    if (saveBtn) saveBtn.disabled = false;
  }
}

async function handleDeleteJudgeEvaluation() {
  if (!currentJudgeFilm || !currentLoadedEvalId || isJudgeOnlySession()) return;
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
    showToast("Šio komisijos nario vertinimas pašalintas.", "success");
    loadSelectedEvaluatorScoresIntoForm();
    renderVotingMetrics();
    renderVotingLeaderboard();
  } catch (err) {
    showToast("Nepavyko pašalinti vertinimo: " + (err?.message || err), "error");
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
  const jText = jSummary ? `${jSummary.averageJudgeScore} / 10 (${jSummary.judgeCount} vert.)` : "Neįvertinta";
  const isWinner = film.isWinner === true || film.status === "winner";

  document.getElementById("winnerEditFilmId").value = film.id;
  document.getElementById("winnerEditFilmTitle").textContent = film.filmTitle || film.title || "Be pavadinimo";
  document.getElementById("winnerEditAuthorMeta").textContent = `${participant}${film.category ? ` • ${film.category}` : ""}`;
  document.getElementById("winnerEditMetricsBadge").textContent =
    `Žiūrovų balsai: ${Number(film.votesCount ?? film.votes ?? 0)} • Komisijos balas: ${jText}`;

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
    showToast("Įveskite laureato nominaciją (pvz. „1-oji vieta“ arba „Grand Prix“).", "error");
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

  const participant = getParticipantName(film) || "Autorius";
  const nowPlaying = {
    id: film.id,
    title: film.filmTitle || film.title || "Filmas",
    director: participant,
    category: film.category || "Bendroji",
    country: film.location || film.country || "Lietuva"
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
      const res = await fetch("/api/broadcast/overlay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nowPlaying, isPublicVisible: true })
      }).catch(() => null);
      if (res && res.ok) saved = true;
    }
    if (!saved) throw new Error("Nepavyko atnaujinti tiesioginio eterio");
    if (typeof window.refreshBroadcastOverlaySelects === "function") {
      window.refreshBroadcastOverlaySelects(submissions);
    }
    showToast(`„${nowPlaying.title}“ (${participant}) perduotas į tiesioginį eterį!`, "success");
  } catch (err) {
    showToast("Klaida siunčiant į eterį: " + err.message, "error");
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
