/**
 * js/stream-admin.js
 * Cloudflare Stream Live Preview, OBS Parameters, Viewer Signed Tokens & RSVP
 * Ąžuolynas International Film Festival Admin
 */

import { db } from "./firebase-init.js";
import { getSubmissionsList } from "./submissions.js";
import { showToast, showAdminConfirm } from "./ui-feedback.js";

const VIEWERS_PAGE_SIZE = 50;
let streamConfig = null;
let allSubmissions = [];
let authorizedViewers = [];
let activeViewerCount = 0;
let lastViewerCursor = null;
let hasMoreViewers = false;
let isLoadingMoreViewers = false;
let totalViewersCount = null;

async function parseApiError(res, fallbackMsg) {
  try {
    const contentType = res.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      const data = await res.json();
      if (data && (data.error || data.message)) {
        return `${data.error || data.message} (HTTP ${res.status})`;
      }
    } else {
      const txt = (await res.text() || "").trim();
      if (txt && txt.length < 200) {
        return `${txt} (HTTP ${res.status})`;
      }
    }
  } catch {
    // Ignore parse error
  }
  return `${fallbackMsg} (HTTP ${res.status})`;
}

export function initStreamAdmin() {
  // 1. Stream State Buttons
  const btnSetLive = document.getElementById("btnSetStreamLive");
  const btnSetPaused = document.getElementById("btnSetStreamPaused");
  const btnSetEnded = document.getElementById("btnSetStreamEnded");

  if (btnSetLive) btnSetLive.addEventListener("click", () => updateStreamState("live"));
  if (btnSetPaused) btnSetPaused.addEventListener("click", () => updateStreamState("paused"));
  if (btnSetEnded) btnSetEnded.addEventListener("click", () => updateStreamState("ended"));

  // 2. Setup OBS copy buttons
  setupCopyButtons();

  // 3. Search and filter for participants
  const searchInput = document.getElementById("filterStreamRsvpSearch");
  if (searchInput) searchInput.addEventListener("input", renderRsvpTable);

  const typeFilter = document.getElementById("filterStreamRsvpType");
  if (typeFilter) typeFilter.addEventListener("change", renderRsvpTable);

  // 4. Search and filter for authorized signed viewers
  const viewerSearchInput = document.getElementById("filterSignedViewersSearch");
  if (viewerSearchInput) viewerSearchInput.addEventListener("input", renderAuthorizedViewersTable);

  const viewerTypeFilter = document.getElementById("filterSignedViewersType");
  if (viewerTypeFilter) viewerTypeFilter.addEventListener("change", renderAuthorizedViewersTable);

  // 5. Classroom vs Individual Radio Handlers
  initViewerTypeToggles();

  // 6. Bulk Classroom Tokens Drawer & Actions
  initBulkClassroomHandlers();

  // 7. QR Modal Actions
  initTokenQrModalHandlers();

  // 8. Add Viewer & Generate Signed Token Form
  initViewerTokenForm();

  // 9. Iframe URL edit & save handlers
  initStreamIframeUrlControls();

  // 10. Refresh & pagination buttons
  const refreshBtn = document.getElementById("btnRefreshStreamAdmin");
  if (refreshBtn) {
    refreshBtn.addEventListener("click", () => {
      showToast("Atnaujinama transliacijos ir žiūrovų informacija...");
      loadStreamData();
    });
  }

  const loadMoreViewersBtn = document.getElementById("btnLoadMoreStreamViewers");
  if (loadMoreViewersBtn) {
    loadMoreViewersBtn.addEventListener("click", () => {
      loadMoreAuthorizedViewers();
    });
  }

  window.addEventListener("submissions-updated", (e) => {
    const updated = Array.isArray(e.detail) ? e.detail : e.detail?.submissions;
    if (Array.isArray(updated)) {
      allSubmissions = updated;
      renderRsvpTable();
    }
  });
}

export async function loadStreamData() {
  await Promise.all([
    fetchStreamStatus(),
    fetchSubmissionsList(),
    fetchAuthorizedViewers(false),
    fetchViewerCount()
  ]);
  renderStreamControls();
  renderLivePreviewIframe();
  renderAuthorizedViewersTable();
  renderRsvpTable();
}

async function fetchStreamStatus() {
  try {
    const res = await FirebaseClient.request("live.status");
    if (res.ok) {
      streamConfig = await res.json();
    }
  } catch (err) {
    console.warn("Klaida gaunant transliacijos būseną:", err);
  }
}

async function fetchSubmissionsList() {
  try {
    const cached = typeof getSubmissionsList === "function" ? getSubmissionsList() : [];
    if (Array.isArray(cached) && cached.length > 0) {
      allSubmissions = cached;
      return;
    }
    if (db && typeof db.collection === "function") {
      const snap = await db.collection("submissions").orderBy("submittedAt", "desc").limit(50).get();
      allSubmissions = snap.docs.map((d) => ({ id: d.id, ...(d.data() || {}) }));
      return;
    }
    const res = await FirebaseClient.request("submissions");
    if (res.ok) {
      const data = await res.json();
      allSubmissions = data.submissions || [];
    }
  } catch (err) {
    console.warn("Klaida gaunant dalyvių sąrašą:", err);
  }
}

function updateStreamViewersLoadMoreUi() {
  const wrap = document.getElementById("streamViewersLoadMoreWrap");
  const btn = document.getElementById("btnLoadMoreStreamViewers");
  if (!wrap) return;
  wrap.classList.toggle("d-none", !hasMoreViewers);
  if (btn) {
    btn.disabled = isLoadingMoreViewers;
    btn.textContent = isLoadingMoreViewers ? "Kraunama..." : "Rodyti daugiau";
  }
}

async function refreshViewersTotalCount() {
  if (!db || typeof db.collection !== "function") return;
  try {
    const colRef = db.collection("live_viewers");
    if (typeof colRef.count === "function") {
      const cSnap = await colRef.count().get();
      const countVal = Number(cSnap?.data?.()?.count);
      if (Number.isFinite(countVal)) totalViewersCount = countVal;
    }
  } catch {
    // Keep client count fallback
  }
}

async function fetchAuthorizedViewers(append = false) {
  try {
    if (db && typeof db.collection === "function") {
      if (!append) {
        lastViewerCursor = null;
        await refreshViewersTotalCount();
      }
      let q = db.collection("live_viewers").orderBy("createdAt", "desc");
      if (append && lastViewerCursor) {
        q = q.startAfter(lastViewerCursor);
      }
      const snap = await q.limit(VIEWERS_PAGE_SIZE).get();
      const rows = snap.docs.map((d) => ({ token: d.id, id: d.id, ...(d.data() || {}) }));
      if (append) {
        const seen = new Set(authorizedViewers.map((v) => v.token || v.id));
        rows.forEach((r) => {
          if (!seen.has(r.token || r.id)) {
            authorizedViewers.push(r);
          }
        });
      } else {
        authorizedViewers = rows;
      }
      lastViewerCursor = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
      hasMoreViewers = snap.docs.length === VIEWERS_PAGE_SIZE;
      updateStreamViewersLoadMoreUi();
      return;
    }
    const res = await FirebaseClient.request("stream.viewers");
    if (res.ok) {
      const data = await res.json();
      authorizedViewers = data.viewers || [];
      hasMoreViewers = false;
      updateStreamViewersLoadMoreUi();
    }
  } catch (err) {
    console.warn("Klaida gaunant autorizuotų žiūrovų sąrašą:", err);
  }
}

async function loadMoreAuthorizedViewers() {
  if (isLoadingMoreViewers || !hasMoreViewers || !lastViewerCursor) return;
  isLoadingMoreViewers = true;
  updateStreamViewersLoadMoreUi();
  try {
    await fetchAuthorizedViewers(true);
    renderAuthorizedViewersTable();
  } finally {
    isLoadingMoreViewers = false;
    updateStreamViewersLoadMoreUi();
  }
}

async function fetchViewerCount() {
  try {
    const res = await FirebaseClient.request("live.viewers");
    if (res.ok) {
      const data = await res.json();
      activeViewerCount = data.activeViewers || 0;
    }
  } catch (err) {
    console.warn("Klaida gaunant žiūrovų skaičių:", err);
  }
}

function renderLivePreviewIframe() {
  const iframeContainer = document.getElementById("adminStreamLiveIframeContainer");
  const iframeEl = document.getElementById("adminStreamLiveIframe");
  if (!iframeContainer || !streamConfig) return;

  const defaultIframeUrl = "https://customer-auu36r7owuzogvfb.cloudflarestream.com/937d1a8b2c545a980c9fabc8502d8af4/iframe";
  const url = streamConfig.iframeUrl || defaultIframeUrl;

  if (iframeEl && iframeEl.getAttribute("src") !== url) {
    iframeEl.setAttribute("src", url);
  }

  const inputEl = document.getElementById("adminStreamIframeUrlInput");
  if (inputEl && document.activeElement !== inputEl && inputEl.dataset.edited !== "true") {
    inputEl.value = url;
  }

  const permSelect = document.getElementById("adminStreamViewPermissionSelect");
  if (permSelect && streamConfig.viewPermission) {
    permSelect.value = streamConfig.viewPermission;
  }

  const permDisplay = document.getElementById("lblCurrentViewPermissionDisplay");
  if (permDisplay) {
    const permLabels = {
      token_only: "Token Only (Tik su žetonu)",
      public: "Vieša transliacija (Public)",
      restricted: "Apribota (Tik admin/žiuri)"
    };
    permDisplay.textContent = permLabels[streamConfig.viewPermission] || streamConfig.viewPermission || "Token Only";
  }

  const displayEl = document.getElementById("lblCurrentIframeUrlDisplay");
  if (displayEl) {
    displayEl.textContent = url.length > 60 ? (url.slice(0, 57) + "...") : url;
    displayEl.title = url;
  }
}

function initStreamIframeUrlControls() {
  const btnSaveIframe = document.getElementById("btnSaveStreamIframeUrl");
  const btnResetIframe = document.getElementById("btnResetStreamIframeUrl");
  const inputIframe = document.getElementById("adminStreamIframeUrlInput");
  const selectPermission = document.getElementById("adminStreamViewPermissionSelect");
  const form = document.getElementById("streamIframeUrlForm");

  inputIframe?.addEventListener("input", () => { inputIframe.dataset.edited = "true"; });

  if (form && btnSaveIframe && inputIframe) {
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const newUrl = inputIframe.value.trim();
      const viewPermission = selectPermission ? selectPermission.value : (streamConfig?.viewPermission || "token_only");
      if (!newUrl) {
        showToast("Įveskite galiojančią iframe nuorodą", "error");
        return;
      }
      btnSaveIframe.disabled = true;
      try {
        const callerEmail = sessionStorage.getItem("admin_user_email") || "azuolynasfilmfestival@gmail.com";
        const res = await FirebaseClient.request("stream.iframe-url", {
          method: "POST",
          body: {
            iframeUrl: newUrl,
            viewPermission,
            adminEmail: callerEmail
          }
        });
        const data = await res.json();
        if (res.ok && data.success) {
          showToast("Iframe nuoroda ir prieigos teisės sėkmingai atnaujintos!", "success");
          streamConfig = {
            ...streamConfig,
            iframeUrl: data.iframeUrl,
            viewPermission: data.viewPermission || viewPermission
          };
          inputIframe.dataset.edited = "false";
          renderLivePreviewIframe();
          renderStreamControls();
        } else {
          showToast("Klaida saugant nustatymus: " + (data.error || "Serverio klaida"), "error");
        }
      } catch (err) {
        showToast("Tinklo klaida: " + err.message, "error");
      } finally {
        btnSaveIframe.disabled = false;
      }
    });
  }

  // OBS configuration form
  const obsForm = document.getElementById("obsStreamSettingsForm");
  if (obsForm) {
    obsForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const serverUrl = document.getElementById("obsServerUrlInput")?.value.trim();
      const streamKey = document.getElementById("obsStreamKeyInput")?.value.trim();
      const btn = document.getElementById("btnSaveObsSettings");
      if (btn) btn.disabled = true;
      try {
        const callerEmail = sessionStorage.getItem("admin_user_email") || "azuolynasfilmfestival@gmail.com";
        const res = await FirebaseClient.request("stream.iframe-url", {
          method: "POST",
          body: {
            serverUrl,
            streamKey,
            adminEmail: callerEmail
          }
        });
        const data = await res.json();
        if (res.ok && data.success) {
          showToast("OBS transliacijos nustatymai išsaugoti!", "success");
          streamConfig = { ...streamConfig, serverUrl, streamKey };
        } else {
          showToast("Nepavyko išsaugoti OBS nustatymų", "error");
        }
      } catch (err) {
        showToast("Tinklo klaida: " + err.message, "error");
      } finally {
        if (btn) btn.disabled = false;
      }
    });
  }

  if (btnResetIframe && inputIframe) {
    btnResetIframe.addEventListener("click", () => {
      inputIframe.value = "https://customer-auu36r7owuzogvfb.cloudflarestream.com/937d1a8b2c545a980c9fabc8502d8af4/iframe";
      inputIframe.dataset.edited = "true";
    });
  }
}

function renderStreamControls() {
  if (!streamConfig) return;

  const badge = document.getElementById("streamStateBadge");
  const state = streamConfig.streamState || (streamConfig.isLive ? "live" : "paused");

  if (badge) {
    if (state === "live") {
      badge.className = "status-pill status-accepted";
      badge.innerHTML = `<span style="display:inline-block; width:6px; height:6px; background:#ef4444; border-radius:1px;"></span><span>LIVE Transliacija Aktyvi</span>`;
    } else if (state === "paused") {
      badge.className = "status-pill";
      badge.style.background = "rgba(255, 255, 255, 0.08)";
      badge.style.color = "#E2E8F0";
      badge.style.border = "1px solid rgba(255, 255, 255, 0.2)";
      badge.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg><span>PAUSED Pristabdyta</span>`;
    } else {
      badge.className = "status-pill status-rejected";
      badge.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><rect x="4" y="4" width="16" height="16" rx="2"></rect></svg><span>ENDED Pasibaigusi</span>`;
    }
  }

  // Update OBS inputs if present
  const serverInput = document.getElementById("obsServerUrlInput");
  if (serverInput) serverInput.value = streamConfig.serverUrl || "rtmps://live.cloudflare.com:443/live/";

  const keyInput = document.getElementById("obsStreamKeyInput");
  if (keyInput) keyInput.value = streamConfig.streamKey || "";

  // Active viewers metric
  const viewerElem = document.getElementById("statStreamLiveViewers");
  if (viewerElem) viewerElem.textContent = activeViewerCount;
}

// ============================================================================
// CLASSROOM & TOKEN TYPE TOGGLES & BULK ACTIONS
// ============================================================================
function initViewerTypeToggles() {
  const radioIndiv = document.getElementById("viewerTypeIndividual");
  const radioClass = document.getElementById("viewerTypeClassroom");
  const classroomRow = document.getElementById("classroomSettingsRow");
  const lblName = document.getElementById("lblViewerName");
  const roleSelect = document.getElementById("newViewerRole");

  function updateState() {
    const isClassroom = radioClass ? radioClass.checked : true;
    if (classroomRow) {
      classroomRow.style.display = isClassroom ? "grid" : "none";
    }
    if (lblName) {
      lblName.textContent = isClassroom ? "Mokytojo Vardas, Pavardė *" : "Žiūrovo Vardas, Pavardė *";
    }
    if (roleSelect && isClassroom && (!roleSelect.value || roleSelect.value === "classroom_viewer" || roleSelect.value === "guest_viewer")) {
      roleSelect.value = "teacher_classroom";
    }
  }

  if (radioIndiv) radioIndiv.addEventListener("change", updateState);
  if (radioClass) radioClass.addEventListener("change", updateState);
  updateState();
}

function initBulkClassroomHandlers() {
  const toggleBtn = document.getElementById("btnToggleBulkClassroomBox");
  const drawer = document.getElementById("bulkClassroomDrawer");
  const runBtn = document.getElementById("btnRunBulkClassroomGenerate");
  const exportBtn = document.getElementById("btnExportClassroomCsv");

  if (toggleBtn && drawer) {
    toggleBtn.addEventListener("click", () => {
      drawer.classList.toggle("d-none");
    });
  }

  if (runBtn) {
    runBtn.addEventListener("click", runBulkClassroomGenerate);
  }

  if (exportBtn) {
    exportBtn.addEventListener("click", exportClassroomTokensCsv);
  }
}

function initTokenQrModalHandlers() {
  const modal = document.getElementById("tokenQrModal");
  const closeBtn = document.getElementById("closeTokenQrModalBtn");
  const cancelBtn = document.getElementById("btnCancelTokenQrModal");
  const copyLinkBtn = document.getElementById("btnCopyTokenQrLink");
  const printBtn = document.getElementById("btnPrintTokenQr");

  if (closeBtn) closeBtn.addEventListener("click", closeTokenQrModal);
  if (cancelBtn) cancelBtn.addEventListener("click", closeTokenQrModal);

  if (modal) {
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeTokenQrModal();
    });
  }

  if (copyLinkBtn) {
    copyLinkBtn.addEventListener("click", () => {
      const input = document.getElementById("tokenQrDirectLinkInput");
      if (input && input.value) {
        navigator.clipboard.writeText(input.value).then(() => {
          showToast("Transliacijos nuoroda nukopijuota į iškarpinę!", "success");
        }).catch(() => {
          showToast("Nepavyko nukopijuoti", "error");
        });
      }
    });
  }

  if (printBtn) {
    printBtn.addEventListener("click", () => {
      const printArea = document.getElementById("tokenQrPrintableArea");
      const sheet = document.getElementById("tokenQrPrintSheet");
      const sheetBody = document.getElementById("tokenQrPrintSheetBody");
      const name = document.getElementById("tokenQrTargetName")?.textContent || "Prieiga";
      const link = document.getElementById("tokenQrDirectLinkInput")?.value || "";
      if (!printArea || !sheet || !sheetBody) {
        window.print();
        return;
      }

      const canvasEl = printArea.querySelector("canvas");
      const qrImgHtml = canvasEl && typeof canvasEl.toDataURL === "function"
        ? `<img src="${canvasEl.toDataURL("image/png")}" alt="QR" style="width:200px; height:200px; display:block; margin:14px auto;">`
        : printArea.innerHTML;

      sheetBody.innerHTML = `
        <div class="qr-print-card">
          <h1>ĄŽUOLYNAS FILM FESTIVAL</h1>
          <p>Mokyklos / Klasės Transliacijos QR Prieiga<br><strong>${escapeHtml(name)}</strong></p>
          ${qrImgHtml}
          <div class="link">Tiesioginė nuoroda: ${escapeHtml(link)}</div>
        </div>
      `;

      const cleanupPrint = () => {
        document.body.classList.remove("printing-qr-card");
        sheet.classList.add("d-none");
        window.removeEventListener("afterprint", cleanupPrint);
      };
      window.addEventListener("afterprint", cleanupPrint);
      sheet.classList.remove("d-none");
      document.body.classList.add("printing-qr-card");
      window.print();
      setTimeout(cleanupPrint, 1500);
    });
  }
}

export function openTokenQrModal(viewer) {
  const modal = document.getElementById("tokenQrModal");
  if (!modal || !viewer) return;

  const targetName = document.getElementById("tokenQrTargetName");
  const typeBadge = document.getElementById("tokenQrTypeBadge");
  const codeDisplay = document.getElementById("tokenQrCodeDisplay");
  const linkInput = document.getElementById("tokenQrDirectLinkInput");
  const qrContainer = document.getElementById("tokenQrCanvasContainer");

  const isClassroom = viewer.tokenType === "classroom";
  const nameLabel = isClassroom ? (viewer.classroomLabel || viewer.name || "Mokytojo / Klasės transliacija") : (viewer.name || viewer.email || "Žiūrovas");
  const liveLink = `${window.location.origin}/live.html?t=${encodeURIComponent(viewer.token)}`;

  if (targetName) targetName.textContent = nameLabel;
  if (typeBadge) {
    if (isClassroom) {
      typeBadge.textContent = "Mokytojo / Klasės Transliacija (Projektoriui)";
      typeBadge.style.background = "rgba(255,255,255,0.08)";
      typeBadge.style.color = "#DDE3D0";
      typeBadge.style.borderColor = "rgba(255,255,255,0.2)";
    } else {
      typeBadge.textContent = "Individualus žiūrovas";
      typeBadge.style.background = "rgba(127, 166, 126,0.2)";
      typeBadge.style.color = "#AEBD9F";
      typeBadge.style.borderColor = "rgba(127, 166, 126,0.4)";
    }
  }
  if (codeDisplay) codeDisplay.textContent = viewer.token;
  if (linkInput) linkInput.value = liveLink;

  if (qrContainer && window.FestivalQR) {
    window.FestivalQR.render(liveLink, qrContainer, { size: 190 });
  }

  modal.classList.remove("d-none");
}

export function closeTokenQrModal() {
  const modal = document.getElementById("tokenQrModal");
  if (modal) modal.classList.add("d-none");
}

// ============================================================================
// AUTHORIZED VIEWERS & CLOUDFLARE SIGNED TOKENS LIST
// ============================================================================
export function renderAuthorizedViewersTable() {
  const tableBody = document.getElementById("streamAuthorizedViewersTableBody");
  if (!tableBody) return;

  const searchVal = (document.getElementById("filterSignedViewersSearch")?.value || "").toLowerCase().trim();
  const typeFilter = document.getElementById("filterSignedViewersType")?.value || "all";

  // Metrics
  const totalViewersElem = document.getElementById("statStreamTotalViewers");
  if (totalViewersElem) {
    totalViewersElem.textContent = totalViewersCount !== null ? totalViewersCount : authorizedViewers.length;
  }

  const filtered = authorizedViewers.filter(v => {
    if (typeFilter === "classroom" && v.tokenType !== "classroom") return false;
    if (typeFilter === "individual" && v.tokenType === "classroom") return false;

    if (!searchVal) return true;
    const matchEmail = (v.email || "").toLowerCase().includes(searchVal);
    const matchName = (v.name || "").toLowerCase().includes(searchVal);
    const matchClass = (v.classroomLabel || "").toLowerCase().includes(searchVal);
    const matchToken = (v.token || "").toLowerCase().includes(searchVal);
    const matchRole = (v.role || "").toLowerCase().includes(searchVal);
    return matchEmail || matchName || matchClass || matchToken || matchRole;
  });

  if (filtered.length === 0) {
    tableBody.innerHTML = `
      <tr>
        <td colspan="6" style="text-align:center; padding:32px 16px; color:var(--text-muted);">
          Autorizuotų žiūrovų su Prieigos žetonais nerasta. Pasinaudokite aukščiau esančia forma naujam žiūrovui ar klasei pridėti.
        </td>
      </tr>
    `;
    return;
  }

  tableBody.innerHTML = filtered.map(viewer => {
    const liveLink = `${window.location.origin}/live.html?t=${encodeURIComponent(viewer.token)}`;
    const isClassroom = viewer.tokenType === "classroom";
    const dateFormatted = viewer.createdAt ? new Date(viewer.createdAt).toLocaleDateString("lt-LT") : "—";

    return `
      <tr>
        <td>
          ${isClassroom ? `
            <strong style="color:#DDE3D0; font-size:0.92rem;">${escapeHtml(viewer.classroomLabel || viewer.name)}</strong>
            <div style="font-size:0.75rem; color:var(--text-muted);">${escapeHtml(viewer.email)} &bull; ${escapeHtml(viewer.name)}</div>
          ` : `
            <strong style="color:var(--text-color); font-size:0.92rem;">${escapeHtml(viewer.name || viewer.email)}</strong>
            <div style="font-size:0.75rem; color:var(--text-muted);">${escapeHtml(viewer.email)} &bull; Sukurta: ${dateFormatted}</div>
          `}
        </td>
        <td>
          ${isClassroom ? `
            <span class="badge" style="background:rgba(255,255,255,0.08); color:#DDE3D0; border:1px solid rgba(255,255,255,0.2); font-size:0.75rem; border-radius:2px;">
              Mokytojas / Klasė
            </span>
          ` : `
            <span class="badge" style="background:rgba(127, 166, 126,0.18); color:#AEBD9F; border:1px solid rgba(127, 166, 126,0.35); font-size:0.75rem; border-radius:2px;">
              Asmeninis žiūrovas
            </span>
          `}
        </td>
        <td>
          <div style="display:flex; align-items:center; gap:6px;">
            <code style="background:rgba(0,0,0,0.35); padding:3px 8px; border-radius:2px; color:#DDE3D0; font-size:0.78rem; border:1px solid rgba(255,255,255,0.15);">
              ${escapeHtml(viewer.token)}
            </code>
            <button type="button" class="btn-icon-copy btn-copy-raw-token" data-token="${escapeHtml(viewer.token)}" title="Kopijuoti žetoną">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
            </button>
          </div>
        </td>
        <td>
          <span class="badge" style="background:rgba(127, 166, 126,0.18); color:#7FA67E; border:1px solid rgba(127, 166, 126,0.35); font-size:0.75rem;">
            Autorizuotas
          </span>
        </td>
        <td>
          <div style="display:flex; align-items:center; gap:6px;">
            <input type="text" readonly value="${escapeHtml(liveLink)}" style="background:rgba(0,0,0,0.3); border:1px solid var(--border-color); color:var(--text-muted); padding:3px 6px; font-size:0.75rem; width:130px; border-radius:2px;" title="${escapeHtml(liveLink)}">
            <button type="button" class="btn-outline btn-xs btn-copy-viewer-link" data-link="${escapeHtml(liveLink)}" title="Kopijuoti nuorodą">
              <span>Kopijuoti</span>
            </button>
          </div>
        </td>
        <td style="text-align:right;">
          <div style="display:inline-flex; align-items:center; gap:5px;">
            <button type="button" class="btn-solid btn-xs btn-open-qr-row" data-token="${escapeHtml(viewer.token)}" style="background:#C2AA7E; color:#09140E; font-weight:700; border-radius:2px;" title="Rodyti QR kodą ir nuorodą">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="14" y="14" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect></svg>
              <span>QR</span>
            </button>
            <button type="button" class="btn-outline btn-xs btn-resend-viewer-token" data-token="${escapeHtml(viewer.token)}" title="Išsiųsti el. laišką su žetonu">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path><polyline points="22,6 12,13 2,6"></polyline></svg>
            </button>
            <button type="button" class="btn-outline btn-xs btn-remind-viewer-token" data-token="${escapeHtml(viewer.token)}" title="Siųsti priminimą apie transliaciją">
              <span>Priminimas</span>
            </button>
            <button type="button" class="btn-outline btn-xs btn-delete-viewer" data-token="${escapeHtml(viewer.token)}" style="color:#f87171; border-color:rgba(239,68,68,0.3);" title="Pašalinti prieigą">
              &times;
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join("");

  // Attach event handlers
  tableBody.querySelectorAll(".btn-open-qr-row").forEach(btn => {
    btn.onclick = () => {
      const tok = btn.getAttribute("data-token");
      const v = authorizedViewers.find(x => x.token === tok);
      if (v) openTokenQrModal(v);
    };
  });

  tableBody.querySelectorAll(".btn-copy-raw-token").forEach(btn => {
    btn.onclick = () => {
      const tok = btn.getAttribute("data-token");
      if (tok) {
        navigator.clipboard.writeText(tok).then(() => showToast(`Signed Token nukopijuotas: ${tok}`, "success"));
      }
    };
  });

  tableBody.querySelectorAll(".btn-copy-viewer-link").forEach(btn => {
    btn.onclick = () => {
      const link = btn.getAttribute("data-link");
      if (link) {
        navigator.clipboard.writeText(link).then(() => showToast("Transliacijos nuoroda nukopijuota į iškarpinę!", "success"));
      }
    };
  });

  tableBody.querySelectorAll(".btn-resend-viewer-token").forEach(btn => {
    btn.onclick = async () => {
      const token = btn.getAttribute("data-token");
      if (!token) return;
      btn.disabled = true;
      try {
        showToast("Siunčiamas transliacijos žetono laiškas...");
        const res = await FirebaseClient.request("stream.viewers.resend", {
          method: "POST",
          body: { token }
        });
        if (res.ok) {
          showToast("Laiškas įrašytas į siuntimo eilę.", "success");
        } else {
          const msg = await parseApiError(res, "Klaida siunčiant laišką");
          showToast(msg, "error");
        }
      } catch (err) {
        showToast(`Nepavyko siųsti laiško: ${err?.message || "Serveris nepasiekiamas"}`, "error");
      } finally {
        btn.disabled = false;
      }
    };
  });

  tableBody.querySelectorAll(".btn-remind-viewer-token").forEach(btn => {
    btn.onclick = async () => {
      const token = btn.getAttribute("data-token");
      if (!token) return;
      btn.disabled = true;
      try {
        showToast("Siunčiamas priminimas apie tiesioginę transliaciją...");
        const res = await FirebaseClient.request("stream.viewers.resend", {
          method: "POST",
          body: { token, template: "broadcastReminder" }
        });
        if (res.ok) {
          showToast("Priminimas apie transliaciją įrašytas į siuntimo eilę.", "success");
        } else {
          const msg = await parseApiError(res, "Klaida siunčiant priminimą");
          showToast(msg, "error");
        }
      } catch (err) {
        showToast(`Nepavyko siųsti priminimo: ${err?.message || "Serveris nepasiekiamas"}`, "error");
      } finally {
        btn.disabled = false;
      }
    };
  });

  tableBody.querySelectorAll(".btn-delete-viewer").forEach(btn => {
    btn.onclick = async () => {
      const token = btn.getAttribute("data-token");
      if (!token) return;
      const confirmed = await showAdminConfirm({
        title: "Atšaukti prieigos žetoną?",
        message: "Ar tikrai norite atšaukti šį žiūrovo ar klasės transliacijos prieigos žetoną?",
        confirmLabel: "Taip, atšaukti",
        dangerous: true
      });
      if (!confirmed) return;
      try {
        const res = await FirebaseClient.request("stream.viewers.delete", {
          method: "POST",
          body: { token }
        });
        if (res.ok) {
          authorizedViewers = authorizedViewers.filter(v => v.token !== token);
          renderAuthorizedViewersTable();
          showToast("Žiūrovo prieiga sėkmingai pašalinta.", "success");
        } else {
          const msg = await parseApiError(res, "Nepavyko pašalinti prieigos");
          showToast(msg, "error");
        }
      } catch (err) {
        showToast(`Nepavyko pašalinti prieigos: ${err?.message || "Serveris nepasiekiamas"}`, "error");
      }
    };
  });
}

function initViewerTokenForm() {
  const form = document.getElementById("formAddStreamViewer");
  if (!form) return;

  form.onsubmit = async (e) => {
    e.preventDefault();
    const btn = document.getElementById("btnAddStreamViewerSubmit");
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Generuojama...";
    }

    try {
      const email = document.getElementById("newViewerEmail")?.value.trim();
      const name = document.getElementById("newViewerName")?.value.trim();
      const customToken = document.getElementById("newViewerCustomToken")?.value.trim();
      const role = document.getElementById("newViewerRole")?.value || "teacher_classroom";
      const expiresInHours = document.getElementById("newViewerExpires")?.value || "48";
      const sendEmail = document.getElementById("newViewerSendEmail")?.checked === true;

      const isClassroom = document.getElementById("viewerTypeIndividual")?.checked ? false : true;
      const tokenType = isClassroom ? "classroom" : "individual";
      const classroomLabel = document.getElementById("newViewerClassroomLabel")?.value.trim() || "";

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showToast("Įveskite galiojantį el. pašto adresą.", "error");
        return;
      }
      if (!name) {
        showToast(isClassroom ? "Įveskite mokytojo vardą ir pavardę." : "Įveskite žiūrovo vardą ir pavardę.", "error");
        return;
      }

      const res = await FirebaseClient.request("stream.viewers.create", {
        method: "POST",
        body: {
          email,
          name,
          customToken,
          role,
          expiresInHours,
          sendEmail,
          tokenType,
          classroomLabel
        }
      });

      if (res.ok) {
        const data = await res.json();
        const kindLabel = isClassroom ? "Mokytojo prieigos žetonas" : "Asmeninis prieigos žetonas";
        showToast(`${kindLabel} sėkmingai sugeneruotas: ${data.viewer?.token}!`, "success");
        form.reset();
        const rClass = document.getElementById("viewerTypeClassroom");
        if (rClass) rClass.checked = true;
        const cRow = document.getElementById("classroomSettingsRow");
        if (cRow) cRow.style.display = "grid";
        const rRole = document.getElementById("newViewerRole");
        if (rRole) rRole.value = "teacher_classroom";

        await fetchAuthorizedViewers();
        renderAuthorizedViewersTable();

        // Open QR & Direct Link modal automatically
        if (data.viewer) {
          openTokenQrModal(data.viewer);
        }
      } else {
        const msg = await parseApiError(res, "Nepavyko sugeneruoti žetono");
        showToast(msg, "error");
      }
    } catch (err) {
      showToast(`Nepavyko sukurti prieigos žetono: ${err?.message || "Serveris nepasiekiamas"}`, "error");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = "Sugeneruoti Prieigos Žetoną";
      }
    }
  };
}

// Bulk generate from pasted lines
async function runBulkClassroomGenerate() {
  const textarea = document.getElementById("bulkClassroomInput");
  const text = (textarea?.value || "").trim();
  if (!text) {
    showToast("Įklijuokite bent vieną mokytojo / klasės eilutę", "error");
    return;
  }

  const lines = text.split("\n").map(l => l.trim()).filter(Boolean);
  const items = [];

  for (const line of lines) {
    const parts = line.split(",").map(p => p.trim());
    if (parts.length >= 1) {
      const name = parts[0] || "Mokytojas";
      const classroomLabel = parts[1] || name;
      const email = (parts[2] && parts[2].includes("@")) ? parts[2] : `mokytojas_${Date.now()}_${Math.random().toString(36).substring(2, 6)}@mokykla.lt`;

      items.push({
        name,
        classroomLabel,
        email,
        tokenType: "classroom"
      });
    }
  }

  if (items.length === 0) {
    showToast("Nepavyko nuskaityti eilučių", "error");
    return;
  }

  const btn = document.getElementById("btnRunBulkClassroomGenerate");
  if (btn) btn.disabled = true;

  try {
    showToast(`Generuojami ${items.length} mokytojų prieigos žetonai...`, "info");
    const res = await FirebaseClient.request("stream.viewers.bulk-create", {
      method: "POST",
      body: { items }
    });

    if (res.ok) {
      const data = await res.json();
      showToast(`Sėkmingai sugeneruoti ${data.count} mokytojų žetonai!`, "success");
      if (textarea) textarea.value = "";
      await fetchAuthorizedViewers();
      renderAuthorizedViewersTable();
    } else {
      const msg = await parseApiError(res, "Klaida generuojant žetonus");
      showToast(msg, "error");
    }
  } catch (err) {
    showToast(`Nepavyko sugeneruoti žetonų: ${err?.message || "Serveris nepasiekiamas"}`, "error");
  } finally {
    if (btn) btn.disabled = false;
  }
}

// CSV Export for Classroom tokens
function exportClassroomTokensCsv() {
  const classrooms = authorizedViewers.filter(v => v.tokenType === "classroom");
  const listToExport = classrooms.length > 0 ? classrooms : authorizedViewers;

  if (listToExport.length === 0) {
    showToast("Nėra autorizuotų žetonų eksportavimui", "error");
    return;
  }

  const headers = ["Mokytojas / Klasė", "El. Paštas", "Prieigos Žetonas", "Tiesioginė Nuoroda", "Galioja Iki"];
  const rows = listToExport.map(v => {
    const liveLink = `${window.location.origin}/live.html?t=${encodeURIComponent(v.token)}`;
    const label = v.classroomLabel || v.name || "";
    const expires = v.expiresAt || "";
    return [
      `"${label.replace(/"/g, '""')}"`,
      `"${(v.email || '').replace(/"/g, '""')}"`,
      `"${(v.token || '').replace(/"/g, '""')}"`,
      `"${liveLink}"`,
      `"${expires}"`
    ].join(",");
  });

  const csvContent = "\uFEFF" + [headers.join(","), ...rows].join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `asiff-klasiu-zetonai-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  showToast(`Eksportuota ${listToExport.length} žetonų į CSV failą!`, "success");
}

// ============================================================================
// RSVP & REMOTE PARTICIPANTS SUBMISSIONS TABLE
// ============================================================================
export function renderRsvpTable() {
  const tableBody = document.getElementById("streamRsvpTableBody");
  if (!tableBody) return;

  const searchVal = (document.getElementById("filterStreamRsvpSearch")?.value || "").toLowerCase().trim();
  const typeFilter = document.getElementById("filterStreamRsvpType")?.value || "all";

  // Calculate metrics
  let inPersonCount = 0;
  let remoteCount = 0;
  allSubmissions.forEach(sub => {
    if (sub.attendanceType === "in_person") {
      inPersonCount++;
    } else {
      remoteCount++;
    }
  });

  const total = allSubmissions.length;
  const inPersonElem = document.getElementById("statStreamInPerson");
  if (inPersonElem) inPersonElem.textContent = inPersonCount;

  const remoteElem = document.getElementById("statStreamRemote");
  if (remoteElem) remoteElem.textContent = remoteCount;

  const totalElem = document.getElementById("statStreamTotalRsvp");
  if (totalElem) totalElem.textContent = total;

  // Filter
  const filtered = allSubmissions.filter(sub => {
    if (typeFilter === "remote" && sub.attendanceType !== "remote") return false;
    if (typeFilter === "in_person" && sub.attendanceType !== "in_person") return false;

    if (searchVal) {
      const matchName = (sub.name || "").toLowerCase().includes(searchVal);
      const matchEmail = (sub.email || "").toLowerCase().includes(searchVal);
      const matchFilm = (sub.filmTitle || "").toLowerCase().includes(searchVal);
      const matchToken = (sub.liveToken || "").toLowerCase().includes(searchVal);
      const matchLoc = (sub.location || "").toLowerCase().includes(searchVal);
      if (!matchName && !matchEmail && !matchFilm && !matchToken && !matchLoc) return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    tableBody.innerHTML = `
      <tr>
        <td colspan="7" style="text-align:center; padding:32px 16px; color:var(--text-muted);">
          Dalyvių pagal pasirinktus kriterijus nerasta.
        </td>
      </tr>
    `;
    return;
  }

  tableBody.innerHTML = filtered.map(sub => {
    const isRemote = sub.attendanceType === "remote";
    const rsvpBadge = isRemote
      ? `<span class="badge" style="background:rgba(59,130,246,0.18); color:#60a5fa; border:1px solid rgba(59,130,246,0.35); display:inline-flex; align-items:center; gap:5px;"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="2"></circle><path d="M16.24 7.76a6 6 0 0 1 0 8.49m-8.48-.01a6 6 0 0 1 0-8.49m11.31-2.82a10 10 0 0 1 0 14.14m-14.14 0a10 10 0 0 1 0-14.14"></path></svg><span>Nuotolinis</span></span>`
      : `<span class="badge" style="background:rgba(127, 166, 126,0.18); color:#7FA67E; border:1px solid rgba(127, 166, 126,0.35); display:inline-flex; align-items:center; gap:5px;"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path><polyline points="9 22 9 12 15 12 15 22"></polyline></svg><span>Gyvai vietoje</span></span>`;

    const token = sub.liveToken || "—";
    const liveLink = sub.liveStreamUrl || `${window.location.origin}/live.html?t=${encodeURIComponent(token)}`;

    return `
      <tr>
        <td>
          <strong style="color:var(--text-color);">${escapeHtml(sub.name || 'Dalyvis')}</strong>
          <div style="font-size:0.75rem; color:var(--text-muted);">${escapeHtml(sub.institution || sub.location || '')}</div>
        </td>
        <td>
          <a href="mailto:${escapeHtml(sub.email)}" style="color:var(--accent-light); font-size:0.85rem;">
            ${escapeHtml(sub.email)}
          </a>
        </td>
        <td>
          <span style="font-family:var(--font-display); color:var(--text-color); font-weight:600;">
            ${escapeHtml(sub.filmTitle || '—')}
          </span>
          <div style="font-size:0.74rem; color:var(--text-muted);">${escapeHtml(sub.category || '')}</div>
        </td>
        <td>${rsvpBadge}</td>
        <td>
          <code style="background:rgba(0,0,0,0.35); padding:3px 8px; border-radius:2px; color:#DDE3D0; font-size:0.8rem; border:1px solid rgba(255,255,255,0.15);">
            ${escapeHtml(token)}
          </code>
        </td>
        <td>
          <div style="display:flex; align-items:center; gap:6px;">
            <input type="text" readonly value="${escapeHtml(liveLink)}" style="background:rgba(0,0,0,0.3); border:1px solid var(--border-color); color:var(--text-muted); padding:3px 6px; font-size:0.75rem; width:150px; border-radius:2px;" title="${escapeHtml(liveLink)}">
            <button type="button" class="btn-outline btn-xs btn-copy-link" data-link="${escapeHtml(liveLink)}" title="Kopijuoti nuorodą">
              <span>Kopijuoti</span>
            </button>
          </div>
        </td>
        <td>
          <div style="display:inline-flex; align-items:center; gap:6px; flex-wrap:wrap;">
            <button type="button" class="btn-solid btn-xs btn-resend-token" data-sub-id="${escapeHtml(sub.id)}" title="Išsiųsti el. laišką su žetonu ir nuoroda">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path><polyline points="22,6 12,13 2,6"></polyline></svg>
              <span>Siųsti el. laišką</span>
            </button>
            <button type="button" class="btn-outline btn-xs btn-remind-rsvp-token" data-sub-id="${escapeHtml(sub.id)}" title="Siųsti priminimą apie transliaciją">
              <span>Priminimas</span>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join("");

  // Attach event handlers
  tableBody.querySelectorAll(".btn-copy-link").forEach(btn => {
    btn.addEventListener("click", () => {
      const link = btn.getAttribute("data-link");
      if (link) {
        navigator.clipboard.writeText(link).then(() => {
          showToast("Nuoroda nukopijuota į iškarpinę!", "success");
        }).catch(() => {
          const rowInput = btn.parentElement?.querySelector("input");
          if (rowInput) {
            rowInput.focus();
            rowInput.select();
          }
          showToast("Nepavyko nukopijuoti automatiškai — nuoroda pažymėta laukelyje.", "info");
        });
      }
    });
  });

  tableBody.querySelectorAll(".btn-resend-token").forEach(btn => {
    btn.addEventListener("click", () => {
      const subId = btn.getAttribute("data-sub-id");
      resendLiveTokenEmail(subId, "remoteLivePass");
    });
  });

  tableBody.querySelectorAll(".btn-remind-rsvp-token").forEach(btn => {
    btn.addEventListener("click", () => {
      const subId = btn.getAttribute("data-sub-id");
      resendLiveTokenEmail(subId, "broadcastReminder");
    });
  });
}

async function updateStreamState(newState) {
  try {
    showToast(`Keičiama transliacijos būsena į: ${newState.toUpperCase()}...`);
    const res = await FirebaseClient.request("stream.status", {
      method: "POST",

      body: { state: newState }
    });
    if (res.ok) {
      const data = await res.json();
      streamConfig = data.streamConfig;
      renderStreamControls();
      renderLivePreviewIframe();
      showToast(`Transliacijos būsena sėkmingai atnaujinta į ${newState.toUpperCase()}`, "success");
      window.dispatchEvent(new CustomEvent("refresh-notifications"));
    } else {
      const msg = await parseApiError(res, "Nepavyko atnaujinti transliacijos būsenos");
      showToast(msg, "error");
    }
  } catch (err) {
    showToast(`Nepavyko atnaujinti transliacijos būsenos: ${err?.message || "Serveris nepasiekiamas"}`, "error");
  }
}

async function resendLiveTokenEmail(submissionId, template = "remoteLivePass") {
  try {
    showToast(template === "broadcastReminder" ? "Siunčiamas priminimas apie transliaciją..." : "Siunčiamas el. laiškas dalyviui...");
    const res = await FirebaseClient.request("resend-live-link", {
      method: "POST",

      body: { submissionId, template }
    });
    if (res.ok) {
      showToast(template === "broadcastReminder" ? "Priminimas apie transliaciją įrašytas į siuntimo eilę." : "Laiškas su prieigos nuoroda įrašytas į siuntimo eilę.", "success");
      window.dispatchEvent(new CustomEvent("refresh-notifications"));
    } else {
      const msg = await parseApiError(res, "Klaida siunčiant laišką");
      showToast(msg, "error");
    }
  } catch (err) {
    showToast(`Nepavyko išsiųsti nuorodos: ${err?.message || "Serveris nepasiekiamas"}`, "error");
  }
}

function setupCopyButtons() {
  const copyServerBtn = document.getElementById("btnCopyObsServer");
  if (copyServerBtn) {
    copyServerBtn.addEventListener("click", () => {
      const val = document.getElementById("obsServerUrlInput")?.value || "rtmps://live.cloudflare.com:443/live/";
      navigator.clipboard.writeText(val).then(() => showToast("OBS Server URL nukopijuotas!", "success"));
    });
  }

  const copyKeyBtn = document.getElementById("btnCopyObsKey");
  if (copyKeyBtn) {
    copyKeyBtn.addEventListener("click", () => {
      const val = document.getElementById("obsStreamKeyInput")?.value || "";
      navigator.clipboard.writeText(val).then(() => showToast("OBS Stream Key nukopijuotas!", "success"));
    });
  }

  const copyIframeBtn = document.getElementById("btnCopyStreamIframe");
  if (copyIframeBtn) {
    copyIframeBtn.addEventListener("click", () => {
      const code = `<div style="position: relative; padding-top: 56.25%;">
  <iframe
    src="https://customer-auu36r7owuzogvfb.cloudflarestream.com/937d1a8b2c545a980c9fabc8502d8af4/iframe"
    style="border: none; position: absolute; top: 0; left: 0; height: 100%; width: 100%;"
    allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture;"
    allowfullscreen="true"
  ></iframe>
</div>`;
      navigator.clipboard.writeText(code).then(() => showToast("Cloudflare Stream iframe kodas nukopijuotas!", "success"));
    });
  }

  const copyCeremonyObsBtn = document.getElementById("btnCopyCeremonyObsUrl");
  if (copyCeremonyObsBtn) {
    copyCeremonyObsBtn.addEventListener("click", () => {
      const url = `${window.location.origin}/ceremony.html?obs=1`;
      navigator.clipboard.writeText(url).then(() => showToast("OBS Ceremonijos URL nukopijuotas!", "success"));
    });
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
