/**
 * Cloud Functions v2 (Local preparation only — NOT deployed automatically).
 * Dispatches GitHub Actions `sync-seo` workflow whenever Firestore `content/{docId}`
 * or `settings/festival` is updated so static SEO/meta tags stay synchronized.
 *
 * Requires secret GITHUB_DISPATCH_TOKEN configured in Google Cloud Secret Manager:
 *   firebase functions:secrets:set GITHUB_DISPATCH_TOKEN
 */
const { onDocumentWritten } = require("firebase-functions/v2/firestore");
const { defineSecret } = require("firebase-functions/params");

const GITHUB_DISPATCH_TOKEN = defineSecret("GITHUB_DISPATCH_TOKEN");
const FIRESTORE_DATABASE = "ai-studio-azuolynasinterna-cd7ce36e-5213-4751-8aa0-a7141d397a83";
const GITHUB_REPO = process.env.GITHUB_REPOSITORY || "azuolynasfilmfest/azuolynasfilmfestival.lt";

async function dispatchSyncSeo(reason) {
  const token = GITHUB_DISPATCH_TOKEN.value();
  if (!token) {
    console.warn("GITHUB_DISPATCH_TOKEN secret not set; skipping GitHub dispatch for:", reason);
    return;
  }

  const url = `https://api.github.com/repos/${GITHUB_REPO}/dispatches`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
      "User-Agent": "aisff-cloud-function"
    },
    body: JSON.stringify({
      event_type: "sync-seo",
      client_payload: {
        reason,
        triggeredAt: new Date().toISOString()
      }
    })
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`GitHub repository_dispatch failed (${res.status}): ${body.slice(0, 300)}`);
  }
}

exports.onContentWrittenSyncSeo = onDocumentWritten(
  {
    document: "content/{docId}",
    database: FIRESTORE_DATABASE,
    region: "europe-west1",
    secrets: [GITHUB_DISPATCH_TOKEN]
  },
  async (event) => {
    await dispatchSyncSeo(`content/${event.params.docId}`);
  }
);

exports.onSettingsWrittenSyncSeo = onDocumentWritten(
  {
    document: "settings/festival",
    database: FIRESTORE_DATABASE,
    region: "europe-west1",
    secrets: [GITHUB_DISPATCH_TOKEN]
  },
  async () => {
    await dispatchSyncSeo("settings/festival");
  }
);
