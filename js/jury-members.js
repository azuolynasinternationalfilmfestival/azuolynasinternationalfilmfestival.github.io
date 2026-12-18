/**
 * jury-members.js
 * Admin CRUD management for AISFF Jury Members:
 * - Public display fields in `jury_members/{id}`
 * - Private contact/UID linkage in `jury_private/{id}`
 * Ąžuolynas International Students Film Festival
 */

import { db, storage, auth, PRIMARY_SUPERADMIN_EMAIL } from "./firebase-init.js";
import { showToast } from "./ui-feedback.js";

let juryMembersList = [];
let juryPrivateById = {};
let unsubscribePublic = null;
let unsubscribePrivate = null;
let initialized = false;

async function hasBackendServer() {
  if (window.FestivalApi && typeof window.FestivalApi.hasServer === "function") {
    return window.FestivalApi.hasServer().catch(() => false);
  }
  return false;
}

function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function isSuperAdminSession() {
  const role = (sessionStorage.getItem("admin_user_role") || "").toLowerCase();
  return role === "admin" || role === "" || !role;
}

function sortJuryMembers(list) {
  return [...(list || [])].sort((a, b) => {
    const oa = Number.isFinite(Number(a.order)) ? Number(a.order) : 99;
    const ob = Number.isFinite(Number(b.order)) ? Number(b.order) : 99;
    if (oa !== ob) return oa - ob;
    return String(a.name || "").localeCompare(String(b.name || ""), "lt");
  });
}

function notifyUpdated() {
  window.dispatchEvent(new CustomEvent("jury-members-updated", { detail: getJuryMembersList() }));
  renderJuryMembersManager();
}

export function getJuryMembersList() {
  return sortJuryMembers(juryMembersList);
}

export function getJuryPrivateMap() {
  return { ...juryPrivateById };
}

export function initJuryMembers() {
  if (initialized) return;
  initialized = true;

  const addBtn = document.getElementById("btnAddJuryMember");
  const saveBtn = document.getElementById("btnSaveJuryMember");
  const cancelBtn = document.getElementById("btnCancelJuryMemberEdit");
  const uploadInput = document.getElementById("juryMemberPhotoFile");

  if (addBtn) {
    addBtn.addEventListener("click", () => {
      resetJuryMemberForm();
      const formWrap = document.getElementById("juryMemberFormWrap");
      if (formWrap) {
        formWrap.classList.remove("d-none");
        document.getElementById("juryMemberName")?.focus();
      }
    });
  }

  if (cancelBtn) {
    cancelBtn.addEventListener("click", () => {
      resetJuryMemberForm();
      document.getElementById("juryMemberFormWrap")?.classList.add("d-none");
    });
  }

  if (saveBtn) {
    saveBtn.addEventListener("click", handleSaveJuryMember);
  }

  if (uploadInput) {
    uploadInput.addEventListener("change", handlePhotoUpload);
  }
}

export function subscribeJuryMembers() {
  unsubscribeJuryMembersListener();

  if (db && typeof db.collection === "function") {
    try {
      unsubscribePublic = db.collection("jury_members").limit(100).onSnapshot(
        (snap) => {
          const list = [];
          snap.forEach((doc) => list.push({ id: doc.id, ...doc.data() }));
          juryMembersList = sortJuryMembers(list);
          notifyUpdated();
        },
        (err) => {
          console.warn("jury_members snapshot notice:", err?.message || err);
        }
      );
    } catch (e) {
      console.warn("jury_members listener setup notice:", e?.message || e);
    }

    if (isSuperAdminSession()) {
      try {
        unsubscribePrivate = db.collection("jury_private").limit(100).onSnapshot(
          (snap) => {
            const map = {};
            snap.forEach((doc) => {
              map[doc.id] = doc.data() || {};
            });
            juryPrivateById = map;
            renderJuryMembersManager();
            window.dispatchEvent(new CustomEvent("jury-members-updated", { detail: getJuryMembersList() }));
          },
          () => {
            // Non-superadmin judge sessions are intentionally blocked from listing private emails
          }
        );
      } catch {
        // ignore
      }
    }
  }

  loadJuryMembersFallback();
}

export function unsubscribeJuryMembersListener() {
  if (unsubscribePublic) {
    unsubscribePublic();
    unsubscribePublic = null;
  }
  if (unsubscribePrivate) {
    unsubscribePrivate();
    unsubscribePrivate = null;
  }
}

async function loadJuryMembersFallback() {
  try {
    if (await hasBackendServer()) {
      const res = await fetch("/api/admin/jury-members").catch(() => null);
      if (res && res.ok) {
        const data = await res.json().catch(() => null);
        if (data && Array.isArray(data.members) && juryMembersList.length === 0) {
          juryMembersList = sortJuryMembers(data.members);
          if (data.privateMap && typeof data.privateMap === "object") {
            juryPrivateById = data.privateMap;
          }
          notifyUpdated();
        }
      }
    }
  } catch {
    // static mode
  }
}

function resetJuryMemberForm(member = null) {
  const priv = member ? (juryPrivateById[member.id] || {}) : {};
  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.value = val ?? "";
  };
  setVal("juryMemberEditId", member?.id || "");
  setVal("juryMemberName", member?.name || "");
  setVal("juryMemberRoleLt", member?.role || "");
  setVal("juryMemberRoleEn", member?.roleEn || "");
  setVal("juryMemberOrg", member?.organization || "");
  setVal("juryMemberCountry", member?.country || "");
  setVal("juryMemberOrder", member?.order ?? (juryMembersList.length + 1));
  setVal("juryMemberEmail", priv.email || member?.email || "");
  setVal("juryMemberPhotoUrl", member?.photoUrl || "");
  setVal("juryMemberBioLt", member?.bio || "");
  setVal("juryMemberBioEn", member?.bioEn || "");
  setVal("juryMemberPrivateNotes", priv.internalNotes || "");

  const showCb = document.getElementById("juryMemberShowOnSite");
  if (showCb) showCb.checked = member ? member.showOnSite === true : false;

  const titleEl = document.getElementById("juryMemberFormTitle");
  if (titleEl) {
    titleEl.textContent = member ? `Redaguoti narį: ${member.name}` : "Pridėti komisijos narį";
  }
}

async function handlePhotoUpload(e) {
  const file = e.target?.files?.[0];
  if (!file) return;
  if (!storage || typeof storage.ref !== "function") {
    showToast("Firebase Storage nepasiekiama — įklijuokite nuotraukos URL.", "error");
    return;
  }

  const statusEl = document.getElementById("juryPhotoUploadStatus");
  if (statusEl) statusEl.textContent = "Įkeliama nuotrauka...";

  try {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const ref = storage.ref(`content/jury/${Date.now()}_${safeName}`);
    const snap = await ref.put(file, { contentType: file.type || "image/jpeg" });
    const url = await snap.ref.getDownloadURL();
    const urlInput = document.getElementById("juryMemberPhotoUrl");
    if (urlInput) urlInput.value = url;
    if (statusEl) statusEl.textContent = "Nuotrauka įkelta.";
    showToast("Komisijos nario nuotrauka įkelta!", "success");
  } catch (err) {
    if (statusEl) statusEl.textContent = "";
    showToast("Nepavyko įkelti nuotraukos: " + (err?.message || err), "error");
  } finally {
    e.target.value = "";
  }
}

async function handleSaveJuryMember() {
  if (!isSuperAdminSession()) {
    showToast("Tik administratorius gali kurti ar keisti komisijos narius.", "error");
    return;
  }

  const name = (document.getElementById("juryMemberName")?.value || "").trim();
  if (!name) {
    showToast("Įveskite komisijos nario vardą ir pavardę.", "error");
    return;
  }

  const existingId = (document.getElementById("juryMemberEditId")?.value || "").trim();
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/gi, "_").replace(/^_+|_+$/g, "").slice(0, 32) || "jury";
  const memberId = existingId || `jury_${slug}_${Date.now().toString(36)}`;
  const callerEmail = (auth?.currentUser?.email || sessionStorage.getItem("admin_user_email") || PRIMARY_SUPERADMIN_EMAIL).toLowerCase();
  const nowIso = new Date().toISOString();

  const publicRecord = {
    id: memberId,
    name,
    role: (document.getElementById("juryMemberRoleLt")?.value || "").trim(),
    roleEn: (document.getElementById("juryMemberRoleEn")?.value || "").trim(),
    organization: (document.getElementById("juryMemberOrg")?.value || "").trim(),
    country: (document.getElementById("juryMemberCountry")?.value || "").trim(),
    bio: (document.getElementById("juryMemberBioLt")?.value || "").trim(),
    bioEn: (document.getElementById("juryMemberBioEn")?.value || "").trim(),
    photoUrl: (document.getElementById("juryMemberPhotoUrl")?.value || "").trim(),
    showOnSite: Boolean(document.getElementById("juryMemberShowOnSite")?.checked),
    order: Math.max(1, parseInt(document.getElementById("juryMemberOrder")?.value || "1", 10) || 1),
    updatedAt: nowIso,
    updatedBy: callerEmail
  };

  const privateEmail = (document.getElementById("juryMemberEmail")?.value || "").trim().toLowerCase();
  const privateNotes = (document.getElementById("juryMemberPrivateNotes")?.value || "").trim();
  const privateRecord = {
    memberId,
    email: privateEmail,
    internalNotes: privateNotes,
    updatedAt: nowIso,
    updatedBy: callerEmail
  };

  const saveBtn = document.getElementById("btnSaveJuryMember");
  if (saveBtn) saveBtn.disabled = true;

  try {
    let fsSaved = false;
    let apiSaved = false;

    if (db && typeof db.collection === "function") {
      if (typeof db.batch === "function") {
        const batch = db.batch();
        batch.set(db.collection("jury_members").doc(memberId), publicRecord, { merge: true });
        if (privateEmail || privateNotes) {
          batch.set(db.collection("jury_private").doc(memberId), privateRecord, { merge: true });
        }
        await batch.commit();
      } else {
        await db.collection("jury_members").doc(memberId).set(publicRecord, { merge: true });
        if (privateEmail || privateNotes) {
          await db.collection("jury_private").doc(memberId).set(privateRecord, { merge: true });
        }
      }
      fsSaved = true;
    }

    if (await hasBackendServer()) {
      const res = await fetch("/api/admin/jury-members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ member: publicRecord, privateData: privateRecord, adminEmail: callerEmail })
      }).catch(() => null);
      if (res && res.ok) apiSaved = true;
    }

    if (!fsSaved && !apiSaved) {
      throw new Error("Nepavyko išsaugoti komisijos nario.");
    }

    const idx = juryMembersList.findIndex((m) => m.id === memberId);
    if (idx >= 0) juryMembersList[idx] = publicRecord;
    else juryMembersList.push(publicRecord);
    juryMembersList = sortJuryMembers(juryMembersList);

    if (privateEmail || privateNotes) {
      juryPrivateById[memberId] = privateRecord;
    }

    document.getElementById("juryMemberFormWrap")?.classList.add("d-none");
    resetJuryMemberForm();
    notifyUpdated();
    showToast(`Komisijos narys „${name}“ išsaugotas!`, "success");
  } catch (err) {
    showToast("Klaida saugant komisijos narį: " + (err?.message || err), "error");
  } finally {
    if (saveBtn) saveBtn.disabled = false;
  }
}

async function toggleMemberShowOnSite(memberId, nextVal) {
  const target = juryMembersList.find((m) => m.id === memberId);
  if (!target || !isSuperAdminSession()) return;
  const nowIso = new Date().toISOString();
  try {
    if (db && typeof db.collection === "function") {
      await db.collection("jury_members").doc(memberId).set({ showOnSite: nextVal, updatedAt: nowIso }, { merge: true });
    }
    if (await hasBackendServer()) {
      await fetch("/api/admin/jury-members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ member: { ...target, showOnSite: nextVal, updatedAt: nowIso } })
      }).catch(() => null);
    }
    target.showOnSite = nextVal;
    notifyUpdated();
    showToast(nextVal ? `„${target.name}“ rodomas svetainėje.` : `„${target.name}“ paslėptas nuo svetainės.`, "success");
  } catch (err) {
    showToast("Nepavyko pakeisti matomumo: " + (err?.message || err), "error");
  }
}

async function deleteJuryMember(memberId) {
  const target = juryMembersList.find((m) => m.id === memberId);
  if (!target || !isSuperAdminSession()) return;
  try {
    let hasHistoricalEvals = false;
    const priv = juryPrivateById[memberId] || {};
    const targetEmail = String(priv.email || target.email || "").trim().toLowerCase();

    if (db && typeof db.collection === "function") {
      try {
        const byIdSnap = await db.collection("judge_evaluations")
          .where("juryMemberId", "==", memberId)
          .limit(1)
          .get();
        if (byIdSnap && !byIdSnap.empty && (byIdSnap.size > 0 || (byIdSnap.docs && byIdSnap.docs.length > 0))) {
          hasHistoricalEvals = true;
        }
        if (!hasHistoricalEvals && targetEmail) {
          const byEmailSnap = await db.collection("judge_evaluations")
            .where("judgeEmail", "==", targetEmail)
            .limit(1)
            .get();
          if (byEmailSnap && !byEmailSnap.empty && (byEmailSnap.size > 0 || (byEmailSnap.docs && byEmailSnap.docs.length > 0))) {
            hasHistoricalEvals = true;
          }
        }
      } catch {
        // ignore check failure and proceed safely
      }
    }

    if (hasHistoricalEvals) {
      const nowIso = new Date().toISOString();
      if (db && typeof db.collection === "function") {
        await db.collection("jury_members").doc(memberId).set({
          active: false,
          showOnSite: false,
          updatedAt: nowIso
        }, { merge: true });
      }
      if (await hasBackendServer()) {
        await fetch("/api/admin/jury-members", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ member: { ...target, active: false, showOnSite: false, updatedAt: nowIso } })
        }).catch(() => null);
      }
      target.active = false;
      target.showOnSite = false;
      notifyUpdated();
      showToast(`Komisijos narys „${target.name}“ turi istorinių vertinimų, todėl buvo archyvuotas ir paslėptas nuo svetainės.`, "info");
      return;
    }

    if (db && typeof db.collection === "function") {
      if (typeof db.batch === "function") {
        const batch = db.batch();
        batch.delete(db.collection("jury_members").doc(memberId));
        batch.delete(db.collection("jury_private").doc(memberId));
        await batch.commit();
      } else {
        await db.collection("jury_members").doc(memberId).delete();
        await db.collection("jury_private").doc(memberId).delete().catch(() => {});
      }
    }
    if (await hasBackendServer()) {
      await fetch(`/api/admin/jury-members/${encodeURIComponent(memberId)}`, { method: "DELETE" }).catch(() => null);
    }
    juryMembersList = juryMembersList.filter((m) => m.id !== memberId);
    delete juryPrivateById[memberId];
    notifyUpdated();
    showToast(`Komisijos narys „${target.name}“ pašalintas.`, "success");
  } catch (err) {
    showToast("Klaida šalinant narį: " + (err?.message || err), "error");
  }
}

export function renderJuryMembersManager() {
  const listEl = document.getElementById("juryMembersList");
  const countBadge = document.getElementById("juryOnSiteCountBadge");
  const addBtn = document.getElementById("btnAddJuryMember");
  if (!listEl) return;

  const isAdmin = isSuperAdminSession();
  if (addBtn) addBtn.classList.toggle("d-none", !isAdmin);

  const sorted = sortJuryMembers(juryMembersList);
  const publicCount = sorted.filter((m) => m.showOnSite === true).length;

  if (countBadge) {
    countBadge.textContent = `Svetainėje rodomi: ${publicCount} / ${sorted.length}`;
  }

  if (sorted.length === 0) {
    listEl.innerHTML = `
      <div style="padding:18px; border:1px dashed var(--border-color); border-radius:4px; text-align:center; color:var(--text-muted); font-size:0.86rem;">
        Komisijos narių dar nepridėta. Pridėkite tikrus komisijos narius ir pažymėkite, kuriuos rodyti viešoje svetainėje.
      </div>
    `;
    return;
  }

  listEl.innerHTML = sorted.map((m) => {
    const priv = juryPrivateById[m.id] || {};
    const emailNote = priv.email ? ` &bull; ${escapeHtml(priv.email)}` : "";
    const orgNote = [m.organization, m.country].filter(Boolean).map(escapeHtml).join(", ");
    const avatarHtml = m.photoUrl
      ? `<img src="${escapeHtml(m.photoUrl)}" alt="${escapeHtml(m.name)}" width="44" height="44" style="width:44px; height:44px; object-fit:cover; border-radius:4px; border:1px solid var(--border-color); flex-shrink:0;">`
      : `<div style="width:44px; height:44px; border-radius:4px; border:1px solid var(--border-color); background:var(--surface-light); color:var(--accent-light); display:flex; align-items:center; justify-content:center; font-weight:700; font-family:var(--font-display); flex-shrink:0;">${escapeHtml((m.name || "K").slice(0, 2).toUpperCase())}</div>`;

    return `
      <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap; padding:12px 14px; border:1px solid var(--border-color); border-radius:var(--site-radius); background:var(--surface-card);">
        <div style="display:flex; align-items:center; gap:12px; min-width:220px; flex:1;">
          ${avatarHtml}
          <div style="min-width:0;">
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              <span style="font-weight:700; color:var(--text-color); font-size:0.95rem;">#${Number(m.order || 1)} ${escapeHtml(m.name)}</span>
              ${m.showOnSite ? `<span class="badge badge-accepted" style="font-size:0.68rem;">Rodomas svetainėje</span>` : `<span class="badge" style="font-size:0.68rem;">Tik vidinis</span>`}
            </div>
            <div style="font-size:0.78rem; color:var(--text-muted); margin-top:2px;">
              ${escapeHtml(m.role || m.roleEn || "Komisijos narys")}${orgNote ? ` &bull; ${orgNote}` : ""}${emailNote}
            </div>
          </div>
        </div>
        ${isAdmin ? `
          <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
            <button type="button" class="btn-outline btn-xs btn-toggle-jury-public" data-member-id="${escapeHtml(m.id)}" data-next="${m.showOnSite ? "false" : "true"}">
              ${m.showOnSite ? "Paslėpti svetainėje" : "Rodyti svetainėje"}
            </button>
            <button type="button" class="btn-outline btn-xs btn-edit-jury-member" data-member-id="${escapeHtml(m.id)}">Redaguoti</button>
            <button type="button" class="btn-delete btn-xs btn-delete-jury-member" data-member-id="${escapeHtml(m.id)}">Šalinti</button>
          </div>
        ` : ""}
      </div>
    `;
  }).join("");

  listEl.querySelectorAll(".btn-toggle-jury-public").forEach((btn) => {
    btn.addEventListener("click", () => {
      toggleMemberShowOnSite(btn.dataset.memberId, btn.dataset.next === "true");
    });
  });

  listEl.querySelectorAll(".btn-edit-jury-member").forEach((btn) => {
    btn.addEventListener("click", () => {
      const m = juryMembersList.find((x) => x.id === btn.dataset.memberId);
      if (!m) return;
      resetJuryMemberForm(m);
      document.getElementById("juryMemberFormWrap")?.classList.remove("d-none");
    });
  });

  listEl.querySelectorAll(".btn-delete-jury-member").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.confirmPending === "true") {
        deleteJuryMember(btn.dataset.memberId);
      } else {
        btn.dataset.confirmPending = "true";
        btn.textContent = "Tikrai šalinti?";
        setTimeout(() => {
          if (document.contains(btn)) {
            btn.dataset.confirmPending = "";
            btn.textContent = "Šalinti";
          }
        }, 3500);
      }
    });
  });
}
