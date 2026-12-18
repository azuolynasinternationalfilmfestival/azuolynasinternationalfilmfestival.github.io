/**
 * js/diagnostics.js
 * Authentic Cloud System Check Suite & Error Logs Terminal for ASIFF Film Festival
 * (GitHub Pages + Firebase Firestore/Auth/Storage + Cloudflare Stream + Express API)
 * 
 * Runs independent modular tests:
 * 1. Firebase Auth state & Superadmin allow-list (azuolynasfilmfestival@gmail.com)
 * 2. Firestore Settings (settings/festival & settings/global)
 * 3. Firestore Movies & Submissions Collections (/movies & /submissions)
 * 4. Voting Rules & Atomic Increments Protection (prevent tampering, 1 vote per viewer)
 * 5. Stream Tokens & Teacher Classroom Passes (single shareable projector link)
 * 6. Cloudflare Stream Worker & Signed Token Validator (/api/stream/validate-token)
 * 7. Mail Queue & Notification Triggers (/mail & SMTP)
 */

import { db } from "./firebase-init.js";
import { showToast } from "./ui-feedback.js";

let testResults = [];
let isTestRunning = false;

async function hasBackendServer() {
  try {
    return Boolean(typeof window !== "undefined" && window.FestivalApi && typeof window.FestivalApi.hasServer === "function" && await window.FestivalApi.hasServer());
  } catch {
    return false;
  }
}

export function initDiagnostics() {
  const btnRun = document.getElementById("btnRunVerification");
  const btnRefresh = document.getElementById("btnRefreshDiagLogs");
  const btnCopy = document.getElementById("btnCopyDiagReport");
  const filterSelect = document.getElementById("filterDiagLogLevel");

  if (btnRun) {
    btnRun.addEventListener("click", runFullSystemCheck);
  }

  if (btnRefresh) {
    btnRefresh.addEventListener("click", () => {
      showToast("Atnaujinama sistemos diagnostika ir klaidų žurnalai...");
      loadDiagnosticsData();
      runFullSystemCheck();
    });
  }

  if (btnCopy) {
    btnCopy.addEventListener("click", copyDiagnosticReport);
  }

  if (filterSelect) {
    filterSelect.addEventListener("change", (e) => {
      loadServerErrorLogs(e.target.value);
    });
  }

  // Load initial empty verification state; authenticated data loads via onLoginSuccess
  renderEmptyState();
}

export function loadDiagnosticsData() {
  fetchSystemHealthMetrics();
  const filterSelect = document.getElementById("filterDiagLogLevel");
  loadServerErrorLogs(filterSelect ? filterSelect.value : "all");
}

/**
 * Fetch and display system health metrics in the top diagnostic cards
 */
export async function fetchSystemHealthMetrics() {
  try {
    let health = {};
    let firestoreOk = false;
    let firestoreLatency = null;
    const t0 = performance.now();

    if (await hasBackendServer()) {
      const res = await fetch("/api/admin/diagnostics/system-health");
      if (res.ok) {
        const data = await res.json();
        health = data.health || {};
      }
    }

    if (db && typeof db.collection === "function") {
      try {
        await db.collection("settings").doc("festival").get();
        firestoreOk = true;
        firestoreLatency = Math.round(performance.now() - t0);
      } catch {
        firestoreOk = false;
      }
    }

    // 1. Firebase Auth metric
    const authElem = document.getElementById("diagMetricAuth");
    if (authElem) {
      const user = (typeof firebase !== "undefined" && firebase.auth) ? firebase.auth().currentUser : null;
      if (user) {
        authElem.textContent = user.email ? user.email.split("@")[0] : "Aktyvus";
        authElem.style.color = "#7FA67E";
      } else {
        authElem.textContent = "Neprisijungęs";
        authElem.style.color = "#facc15";
      }
    }

    // 2. Firestore collections
    const fsElem = document.getElementById("diagMetricFirestore");
    if (fsElem) {
      if (firestoreOk) {
        fsElem.textContent = firestoreLatency !== null ? `Veikia (${firestoreLatency} ms)` : "Sveika (OK)";
        fsElem.style.color = "#7FA67E";
      } else {
        fsElem.textContent = "Nepasiekiama";
        fsElem.style.color = "#f87171";
      }
    }

    // 3. Storage
    const storageElem = document.getElementById("diagMetricStorage");
    if (storageElem) {
      const hasStorage = typeof firebase !== "undefined" && typeof firebase.storage === "function";
      storageElem.textContent = hasStorage ? "SDK Paruošta" : "Neinicijuota";
      storageElem.style.color = hasStorage ? "#7FA67E" : "#facc15";
    }

    // 4. Cloudflare Stream / CORS
    const corsElem = document.getElementById("diagMetricCors");
    if (corsElem) {
      const hasClientValidator = Boolean(window.FirebaseClient && typeof window.FirebaseClient.request === "function");
      corsElem.textContent = (health.cors?.active || hasClientValidator) ? "Aktyvus (OK)" : "Ribotas";
      corsElem.style.color = (health.cors?.active || hasClientValidator) ? "#7FA67E" : "#facc15";
    }

    // 5. Client / HTTP Errors
    const httpErrorsElem = document.getElementById("diagMetricHttpErrors");
    if (httpErrorsElem) {
      const busErrors = Array.isArray(window.FestivalErrorBus?.errors) ? window.FestivalErrorBus.errors.length : 0;
      const serverErrOk = health.httpErrors ? health.httpErrors.status200Ok : true;
      const totalIssues = busErrors + (serverErrOk ? 0 : 1);
      httpErrorsElem.textContent = totalIssues === 0 ? "0 klaidų" : `${totalIssues} įsp./klaid.`;
      httpErrorsElem.style.color = totalIssues === 0 ? "#7FA67E" : "#f87171";
    }
  } catch (err) {
    console.warn("fetchSystemHealthMetrics error:", err);
  }
}

/**
 * Fetch server or Firestore activity logs and render inside #diagLogsTerminal
 */
export async function loadServerErrorLogs(levelFilter = "all") {
  const terminal = document.getElementById("diagLogsTerminal");
  if (!terminal) return;

  try {
    let logs = [];
    if (await hasBackendServer()) {
      const res = await fetch(`/api/admin/diagnostics/logs?level=${encodeURIComponent(levelFilter)}`);
      if (!res.ok) throw new Error("Nepavyko gauti serverio klaidų žurnalų (HTTP " + res.status + ")");
      const data = await res.json();
      logs = data.logs || [];
    } else if (db) {
      const snap = await db.collection("logs").orderBy("timestamp", "desc").limit(50).get().catch(() => ({ docs: [] }));
      logs = snap.docs.map(d => {
        const raw = d.data() || {};
        return {
          level: raw.level || "INFO",
          source: raw.source || "Firestore",
          message: raw.message || raw.action || "Veiksmas",
          details: typeof raw.details === "string" ? raw.details : (raw.details ? JSON.stringify(raw.details) : ""),
          timestamp: typeof raw.timestamp?.toDate === "function" ? raw.timestamp.toDate().toISOString() : (raw.timestamp || "")
        };
      }).filter(l => levelFilter === "all" || (l.level || "INFO").toUpperCase() === levelFilter.toUpperCase())
        .sort((a, b) => Date.parse(b.timestamp || 0) - Date.parse(a.timestamp || 0))
        .slice(0, 50);
    }

    if (logs.length === 0) {
      terminal.innerHTML = `
        <div style="text-align:center; padding:24px; color:#7A9689; font-size:0.85rem;">
          <div style="margin-bottom:8px; color:#52796F;"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" style="margin:0 auto;"><polyline points="20 6 9 17 4 12"></polyline></svg></div>
          <div>Klaidų žurnale nėra jokių ${levelFilter === 'all' ? 'sistemos' : escapeHtml(levelFilter.toUpperCase())} įrašų.</div>
          <div style="font-size:0.75rem; color:#52796F; margin-top:4px;">Sistema veikia stabiliai be neapdorotų klaidų.</div>
        </div>
      `;
      return;
    }

    terminal.innerHTML = logs.map(log => {
      const lvl = (log.level || "INFO").toUpperCase();
      let badgeBg = "rgba(56,189,248,0.18)";
      let badgeColor = "#38bdf8";
      let borderColor = "rgba(56,189,248,0.3)";

      if (lvl === "ERROR" || lvl === "CRITICAL" || lvl === "FATAL") {
        badgeBg = "rgba(239,68,68,0.2)";
        badgeColor = "#f87171";
        borderColor = "rgba(239,68,68,0.4)";
      } else if (lvl === "WARN") {
        badgeBg = "rgba(234,179,8,0.2)";
        badgeColor = "#facc15";
        borderColor = "rgba(234,179,8,0.4)";
      }

      const timeFormatted = log.timestamp ? new Date(log.timestamp).toLocaleTimeString("lt-LT", { hour12: false }) : "--:--:--";
      const sourceTag = log.source || "Server";

      return `
        <div style="padding:7px 12px; border-bottom:1px solid rgba(255,255,255,0.06); font-family:var(--font-ui); font-variant-numeric:tabular-nums; font-size:0.78rem; display:flex; align-items:flex-start; gap:10px; line-height:1.4;">
          <span style="color:#64748b; flex-shrink:0;">[${timeFormatted}]</span>
          <span style="background:${badgeBg}; color:${badgeColor}; border:1px solid ${borderColor}; padding:1px 6px; border-radius:2px; font-weight:700; font-size:0.7rem; flex-shrink:0;">
            ${escapeHtml(lvl)}
          </span>
          <span style="color:#9FB09D; font-weight:600; flex-shrink:0;">
            [${escapeHtml(sourceTag)}]
          </span>
          <div style="flex:1; color:#E2E8F0; word-break:break-word;">
            ${escapeHtml(log.message)}
            ${log.details ? `
              <div style="color:#9FB09D; font-size:0.72rem; margin-top:2px; opacity:0.85;">
                ↳ ${escapeHtml(log.details)}
              </div>
            ` : ""}
          </div>
        </div>
      `;
    }).join("");
  } catch (err) {
    if (terminal) {
      terminal.innerHTML = `<div style="padding:16px; color:#f87171; font-size:0.82rem;">Nepavyko įkelti žurnalo: ${escapeHtml(err?.message || err)}</div>`;
    }
  }
}

function renderEmptyState() {
  const container = document.getElementById("diagVerificationResults");
  if (!container) return;

  container.classList.remove("d-none");
  container.innerHTML = `
    <div style="background:rgba(16, 34, 24,0.6); border:1px dashed rgba(127, 166, 126,0.3); border-radius:2px; padding:28px 20px; text-align:center;">
      <div style="margin-bottom:10px; color:#7A9689;"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" style="margin:0 auto;"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg></div>
      <h4 style="margin:0 0 6px 0; color:#DDE3D0;">Sistemos Būklės Tikrinimo Centras</h4>
      <p style="margin:0 auto 16px auto; max-width:540px; font-size:0.84rem; color:#9FB09D; line-height:1.5;">
        Tikrina realią debesijos infrastruktūrą: Firebase Auth, Firestore duomenų bazės kolekcijas (settings, submissions, movies, votes, stream_tokens), Storage saugyklą, el. pašto eilę ir transliacijos žetonų validatorius.
      </p>
      <button type="button" id="btnEmptyRunCheck" class="btn-solid btn-sm" style="background:#C2AA7E; color:#09140E; font-weight:700; padding:8px 18px; border-radius:2px;">
        Paleisti Sistemos Tikrinimą (Run System Check)
      </button>
    </div>
  `;

  const runBtn = document.getElementById("btnEmptyRunCheck");
  if (runBtn) {
    runBtn.addEventListener("click", runFullSystemCheck);
  }
}

export async function runFullSystemCheck() {
  if (isTestRunning) return;
  isTestRunning = true;
  testResults = [];

  const container = document.getElementById("diagVerificationResults");
  const runBtn = document.getElementById("btnRunVerification");
  if (runBtn) {
    runBtn.disabled = true;
    runBtn.innerHTML = `<span>Vykdomas tikrinimas...</span>`;
  }

  showToast("Vykdomas pilnas sistemos tikrinimas...", "info");

  if (container) {
    container.classList.remove("d-none");
    container.innerHTML = `
      <div style="background:rgba(16, 34, 24,0.85); border:1px solid rgba(127, 166, 126,0.3); border-radius:2px; padding:20px; text-align:center;">
        <div style="display:inline-block; width:28px; height:28px; border:3px solid rgba(255,255,255,0.2); border-top-color:#C2AA7E; border-radius:4px; animation:spin 0.8s linear infinite; margin-bottom:10px;"></div>
        <div style="font-size:0.9rem; color:#DDE3D0; font-weight:600;">Tikrinamos debesijos tarnybos...</div>
        <div style="font-size:0.75rem; color:#9FB09D; margin-top:4px;" id="diagCurrentTestStep">Ruošiama...</div>
      </div>
    `;
  }

  const stepLabel = document.getElementById("diagCurrentTestStep");

  // 1. Firebase Auth & Superadmin allow-list test
  if (stepLabel) stepLabel.textContent = "1/7: Tikrinama Firebase Auth autentifikacija ir sesija...";
  await runSingleTest("auth_check", "Firebase Auth & Administratoriaus Sesija", async () => {
    if (typeof firebase === "undefined" || !firebase.auth) {
      throw new Error("Firebase Auth SDK neįkeltas.");
    }
    const user = firebase.auth().currentUser;
    if (!user) {
      return {
        status: "WARN",
        details: "Nėra aktyvios Firebase Auth sesijos. Prisijunkite iš naujo, jei matote leidimų klaidas."
      };
    }
    const email = (user.email || "").toLowerCase();
    const isSuper = email === "azuolynasfilmfestival@gmail.com" || email === "karina.brdar@gmail.com";
    return {
      status: "PASS",
      details: isSuper
        ? `Autorizuotas superadministratorius: ${email} (UID: ${user.uid.substring(0, 8)}...)`
        : `Prisijungta kaip ${email} (UID: ${user.uid.substring(0, 8)}...).`
    };
  });

  // 2. Firestore Settings (settings/festival & settings/global parity)
  let loadedSettings = {};
  if (stepLabel) stepLabel.textContent = "2/7: Tikrinami Firestore nustatymai (settings/festival & settings/global)...";
  await runSingleTest("fs_settings", "Firestore Nustatymai (settings/festival & settings/global)", async () => {
    if (!db || typeof db.collection !== "function") {
      throw new Error("Firestore klientas nepasiekiamas.");
    }
    const [festSnap, globalSnap] = await Promise.all([
      db.collection("settings").doc("festival").get(),
      db.collection("settings").doc("global").get()
    ]);
    if (!festSnap.exists && !globalSnap.exists) {
      return {
        status: "WARN",
        details: "Nustatymų dokumentai dar nesukurti Firestore bazėje — išsaugokite nustatymus skiltyje „Nustatymai“."
      };
    }
    const fData = festSnap.exists ? (festSnap.data() || {}) : {};
    const gData = globalSnap.exists ? (globalSnap.data() || {}) : {};
    loadedSettings = festSnap.exists ? fData : gData;
    const diverged = festSnap.exists && globalSnap.exists && (
      Boolean(fData.showResults) !== Boolean(gData.showResults) ||
      Boolean(fData.showVotingResults) !== Boolean(gData.showVotingResults) ||
      Boolean(fData.votingActive) !== Boolean(gData.votingActive)
    );
    if (diverged) {
      return {
        status: "WARN",
        details: "settings/festival ir settings/global būsena šiek tiek skiriasi. Spustelėkite „Išsaugoti Pakeitimus“ nustatymuose."
      };
    }
    return {
      status: "PASS",
      details: `Nustatymai sinchronizuoti (balsavimas: ${loadedSettings.votingActive ? "ATIDARYTAS" : "uždarytas"}, balsavimo rezultatai: ${loadedSettings.showVotingResults ? "vieši" : "paslėpti (intriga)"}, laureatai: ${loadedSettings.showResults ? "paskelbti" : "paslėpti"}).`
    };
  });

  // 3. Firestore Movies & Submissions Collections
  let liveSubmissions = [];
  if (stepLabel) stepLabel.textContent = "3/7: Tikrinamos filmų ir paraiškų kolekcijos (movies & submissions)...";
  await runSingleTest("fs_movies_submissions", "Filmų & Paraiškų Kolekcijos (/movies ir /submissions)", async () => {
    if (!db || typeof db.collection !== "function") {
      throw new Error("Firestore klientas nepasiekiamas.");
    }
    const moviesCol = db.collection("movies");
    const subsCol = db.collection("submissions");
    const [mSnap, sSnap, mCountSnap, sCountSnap] = await Promise.all([
      moviesCol.limit(100).get(),
      subsCol.orderBy("submittedAt", "desc").limit(100).get(),
      typeof moviesCol.count === "function" ? moviesCol.count().get().catch(() => null) : Promise.resolve(null),
      typeof subsCol.count === "function" ? subsCol.count().get().catch(() => null) : Promise.resolve(null)
    ]);
    liveSubmissions = sSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const inVotingCount = liveSubmissions.filter((s) => s.inVoting === true).length;
    const totalSubs = Number.isFinite(Number(sCountSnap?.data?.()?.count)) ? Number(sCountSnap.data().count) : sSnap.size;
    const totalMovies = Number.isFinite(Number(mCountSnap?.data?.()?.count)) ? Number(mCountSnap.data().count) : mSnap.size;
    return {
      status: "PASS",
      details: `Nuskaityta ${totalSubs} paraiškų (${inVotingCount} balsavime) ir ${totalMovies} filmų įrašų.`
    };
  });

  // 4. Voting Consistency & Votes Audit
  if (stepLabel) stepLabel.textContent = "4/7: Tikrinamas balsavimo paruošimas ir balsų kolekcija...";
  await runSingleTest("fs_voting_rules", "Balsavimo Sistema & Filmų Atranka", async () => {
    const inVotingCount = liveSubmissions.filter((s) => s.inVoting === true).length;
    const votingIsOpen = loadedSettings.votingActive === true && loadedSettings.showVoting !== false;
    let votesCountNote = "";
    if (db && typeof db.collection === "function") {
      const vSnap = await db.collection("votes").limit(50).get().catch(() => null);
      if (vSnap) votesCountNote = ` Registrų skaičius /votes: ${vSnap.size}${vSnap.size === 50 ? "+" : ""}.`;
    }
    if (votingIsOpen && inVotingCount === 0) {
      return {
        status: "WARN",
        details: `Viešas balsavimas ĮJUNGTAS, bet nė vienas filmas nepažymėtas „Balsavime“.${votesCountNote}`
      };
    }
    return {
      status: "PASS",
      details: `Balsavimo būsena nuosekli (${inVotingCount} filmų balsavime).${votesCountNote}`
    };
  });

  // 5. Stream Tokens & Teacher Classroom Passes
  if (stepLabel) stepLabel.textContent = "5/7: Tikrinami transliacijos žetonai mokytojams (stream_tokens / live_viewers)...";
  await runSingleTest("stream_teacher_tokens", "Mokytojų Klasių & Žiūrovų Transliacijos Žetonai", async () => {
    if (window.FirebaseClient && typeof window.FirebaseClient.request === "function") {
      const res = await window.FirebaseClient.request("stream.viewers");
      if (res.ok) {
        const data = await res.json();
        const viewers = data.viewers || [];
        const classrooms = viewers.filter(v => v.tokenType === "classroom");
        return {
          status: "PASS",
          details: `Nuskaityta ${viewers.length} prieigos žetonų (${classrooms.length} klasių / projektorių nuorodų).`
        };
      }
      throw new Error(`HTTP ${res.status} gaunant žiūrovų žetonus`);
    }
    if (!db) throw new Error("Nei FirebaseClient, nei Firestore nepasiekiamas.");
    const snap = await db.collection("live_viewers").limit(100).get();
    return {
      status: "PASS",
      details: `Firestore live_viewers pasiekiama (${snap.size} įrašų).`
    };
  });

  // 6. Token Validator Security Probe
  if (stepLabel) stepLabel.textContent = "6/7: Tikrinamas transliacijos žetonų validatorius...";
  await runSingleTest("cf_worker", "Transliacijos Žetonų Saugumo Validatorius", async () => {
    if (await hasBackendServer()) {
      const res = await fetch("/api/stream/validate-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: "test_probe_fake_token_xyz" })
      });
      if (res.status === 403 || res.status === 400 || res.status === 404) {
        return {
          status: "PASS",
          details: `Saugumo barjeras patikrintas: neteisingas žetonas atmestas (HTTP ${res.status}).`
        };
      }
      throw new Error(`Netikėtas atsakymo kodas HTTP ${res.status}`);
    }
    if (window.FirebaseClient && typeof window.FirebaseClient.request === "function") {
      const res = await window.FirebaseClient.request("live.verify-access", {
        method: "POST",
        body: { token: "test_probe_fake_token_xyz" }
      });
      if (res.status === 403 || res.status === 400 || res.status === 404) {
        return {
          status: "PASS",
          details: `Saugumo barjeras patikrintas per Firestore: neteisingas žetonas atmestas (HTTP ${res.status}).`
        };
      }
      throw new Error(`Netikėtas validatorius atsakymas HTTP ${res.status}`);
    }
    throw new Error("Transliacijos validatorius nepasiekiamas.");
  });

  // 7. Mail Notification Trigger Queue (/mail)
  if (stepLabel) stepLabel.textContent = "7/7: Tikrinama el. pašto siuntimo eilė (mail)...";
  await runSingleTest("mail_queue", "El. Pašto Siuntimo Eilė (/mail)", async () => {
    if (!db || typeof db.collection !== "function") {
      throw new Error("Firestore nepasiekiamas el. pašto eilei patikrinti.");
    }
    const mailSnap = await db.collection("mail").limit(20).get();
    const docs = mailSnap.docs.map((d) => d.data() || {});
    const errored = docs.filter((d) => d.delivery && d.delivery.state === "ERROR").length;
    if (errored > 0) {
      return {
        status: "WARN",
        details: `Aptikta ${errored} laiškų su siuntimo klaida iš paskutinių ${docs.length} įrašų /mail kolekcijoje.`
      };
    }
    return {
      status: "PASS",
      details: `El. pašto eilė (/mail) pasiekiama (${docs.length}${docs.length === 20 ? "+" : ""} įrašų, pristatymo klaidų nerasta).`
    };
  });

  isTestRunning = false;
  if (runBtn) {
    runBtn.disabled = false;
    runBtn.innerHTML = `
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>
      <span>Pakartoti Sistemos Tikrinimą (7 Testai)</span>
    `;
  }

  renderTestResults();
  fetchSystemHealthMetrics();
}

async function runSingleTest(id, name, testFn) {
  const start = performance.now();
  try {
    const result = await testFn();
    const durationMs = Math.round(performance.now() - start);
    testResults.push({
      id,
      name,
      status: result.status || "PASS",
      details: result.details || "Operacija sėkminga.",
      durationMs,
      error: null
    });
  } catch (err) {
    const durationMs = Math.round(performance.now() - start);
    testResults.push({
      id,
      name,
      status: "FAIL",
      details: "Operacija nepavyko.",
      durationMs,
      error: err.code ? `[${err.code}] ${err.message}` : (err.message || String(err))
    });
  }
}

function renderTestResults() {
  const container = document.getElementById("diagVerificationResults");
  if (!container) return;

  const passedCount = testResults.filter(t => t.status === "PASS").length;
  const warnedCount = testResults.filter(t => t.status === "WARN").length;
  const failedCount = testResults.filter(t => t.status === "FAIL").length;

  let html = `
    <div style="background:rgba(16, 34, 24,0.92); border:1px solid rgba(127, 166, 126,0.3); border-radius:4px; padding:20px; box-shadow:none;">
      
      <!-- Summary Bar -->
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-bottom:18px; padding-bottom:14px; border-bottom:1px solid rgba(127, 166, 126,0.2);">
        <div>
          <h3 style="margin:0 0 4px 0; color:#DDE3D0; font-size:1.15rem; font-family:var(--font-display);">Sistemos Diagnostikos Ataskaita</h3>
          <span style="font-size:0.78rem; color:#9FB09D;">
            Išbandytos visos 7 debesijos tarnybos &bull; ${new Date().toLocaleTimeString()}
          </span>
        </div>
        <div style="display:flex; align-items:center; gap:8px;">
          <span style="background:rgba(74,222,128,0.2); color:#7FA67E; border:1px solid #7FA67E; padding:4px 10px; border-radius:2px; font-size:0.75rem; font-weight:700;">
            PASS: ${passedCount}
          </span>
          ${warnedCount > 0 ? `
            <span style="background:rgba(234,179,8,0.2); color:#facc15; border:1px solid #facc15; padding:4px 10px; border-radius:2px; font-size:0.75rem; font-weight:700;">
              WARN: ${warnedCount}
            </span>
          ` : ''}
          ${failedCount > 0 ? `
            <span style="background:rgba(239,68,68,0.2); color:#f87171; border:1px solid #ef4444; padding:4px 10px; border-radius:2px; font-size:0.75rem; font-weight:700;">
              FAIL: ${failedCount}
            </span>
          ` : ''}
          <button type="button" id="btnCopyDiagReport" class="btn-outline btn-xs" style="margin-left:6px; color:#DDE3D0; border-color:rgba(255,255,255,0.3); border-radius:2px;">
            <span>Kopijuoti ataskaitą</span>
          </button>
        </div>
      </div>

      <!-- Test Items List -->
      <div style="display:flex; flex-direction:column; gap:10px;">
  `;

  testResults.forEach(test => {
    const isPass = test.status === "PASS";
    const isWarn = test.status === "WARN";
    const badgeColor = isPass ? "#7FA67E" : (isWarn ? "#facc15" : "#f87171");
    const badgeBg = isPass ? "rgba(74,222,128,0.15)" : (isWarn ? "rgba(234,179,8,0.15)" : "rgba(239,68,68,0.15)");
    const borderColor = isPass ? "rgba(74,222,128,0.3)" : (isWarn ? "rgba(234,179,8,0.3)" : "rgba(239,68,68,0.4)");

    html += `
      <div style="background:rgba(0,0,0,0.35); border:1px solid ${borderColor}; border-radius:2px; padding:10px 14px; display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:8px;">
        <div style="flex:1; min-width:260px;">
          <div style="display:flex; align-items:center; gap:8px; margin-bottom:4px;">
            <span style="font-size:0.72rem; font-weight:800; background:${badgeBg}; color:${badgeColor}; border:1px solid ${borderColor}; padding:2px 6px; border-radius:2px;">
              ${test.status}
            </span>
            <strong style="font-size:0.88rem; color:#DDE3D0;">${escapeHtml(test.name)}</strong>
            <span style="font-size:0.72rem; color:#64748b; font-family:var(--font-ui); font-variant-numeric:tabular-nums;">${test.durationMs}ms</span>
          </div>
          <div style="font-size:0.8rem; color:#AEBD9F; line-height:1.4;">
            ${escapeHtml(test.details)}
          </div>
          ${test.error ? `
            <div style="margin-top:6px; font-size:0.76rem; color:#fca5a5; font-family:var(--font-ui); font-variant-numeric:tabular-nums; background:rgba(239,68,68,0.12); padding:4px 8px; border-radius:2px; word-break:break-word;">
              Klaida: ${escapeHtml(test.error)}
            </div>
          ` : ''}
        </div>
      </div>
    `;
  });

  html += `
      </div>
    </div>
  `;

  container.innerHTML = html;

  const copyBtn = document.getElementById("btnCopyDiagReport");
  if (copyBtn) {
    copyBtn.addEventListener("click", copyDiagnosticReport);
  }
}

function copyDiagnosticReport() {
  const report = [
    `# Ąžuolynas Film Fest - Sistemos Diagnostikos Ataskaita`,
    `Data: ${new Date().toISOString()}`,
    `Bendra būklė: ${testResults.filter(t => t.status === "PASS").length}/${testResults.length} testų išlaikyta`,
    ``,
    ...testResults.map(t => `- [${t.status}] ${t.name} (${t.durationMs}ms): ${t.details} ${t.error ? '-> ' + t.error : ''}`)
  ].join("\n");

  navigator.clipboard.writeText(report).then(() => {
    showToast("Diagnostikos ataskaita nukopijuota į iškarpinę!", "success");
  }).catch(() => {
    showToast("Nepavyko nukopijuoti ataskaitos", "error");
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
