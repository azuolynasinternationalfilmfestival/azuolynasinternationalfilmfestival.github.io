/**
 * Ąžuolynas Film Festival - Cloudflare Worker Entry (Static Assets + Stream Token Validator)
 *
 * Serves static site assets via env.ASSETS and validates Cloudflare Stream
 * viewer access tokens at POST /api/stream-auth (or standalone POST when
 * deployed without static assets).
 *
 * Optional Worker Secrets / Variables (Cloudflare Dashboard -> Settings -> Variables):
 * - CLOUDFLARE_STREAM_KEY_ID
 * - CLOUDFLARE_STREAM_JWK (or PEM base64)
 * - CLOUDFLARE_STREAM_VIDEO_ID (defaults to 937d1a8b2c545a980c9fabc8502d8af4)
 * - CLOUDFLARE_ACCOUNT_ID
 * - FIREBASE_PROJECT_ID (defaults to filmfest-509606)
 * - FIREBASE_DATABASE_ID (defaults to ai-studio-azuolynasinterna-cd7ce36e-5213-4751-8aa0-a7141d397a83)
 */

const STREAM_AUTH_PATH = "/api/stream-auth";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Content-Type": "application/json; charset=utf-8"
};

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: CORS_HEADERS
  });
}

async function handleStreamAuth(request, env) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (request.method !== "POST") {
    return jsonResponse({ valid: false, error: "method_not_allowed", message: "Method not allowed" }, 405);
  }

  try {
    const body = await request.json().catch(() => ({}));
    const rawToken = typeof body.token === "string" ? body.token.trim() : "";

    if (!rawToken || rawToken.length < 6) {
      return jsonResponse({
        valid: false,
        error: "invalid",
        message: "Nurodytas neteisingas žetono formatas."
      }, 400);
    }

    // Compute SHA-256 hash of token
    const hashBuffer = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(rawToken));
    const tokenHash = Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");

    // Query Firestore document via REST API
    const projId = env?.FIREBASE_PROJECT_ID || "filmfest-509606";
    const dbId = env?.FIREBASE_DATABASE_ID || "ai-studio-azuolynasinterna-cd7ce36e-5213-4751-8aa0-a7141d397a83";
    const fsUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projId)}/databases/${encodeURIComponent(dbId)}/documents/stream_tokens/${tokenHash}`;

    const fsRes = await fetch(fsUrl);
    if (fsRes.status === 404) {
      return jsonResponse({
        valid: false,
        error: "invalid",
        message: "Prieigos žetonas nerastas. Patikrinkite kodą ir bandykite vėl."
      }, 403);
    }

    if (!fsRes.ok) {
      return jsonResponse({
        valid: false,
        error: "upstream_error",
        message: "Nepavyko patikrinti žetono. Bandykite vėl po kelių sekundžių."
      }, 502);
    }

    const doc = await fsRes.json().catch(() => null);
    const fields = doc && doc.fields ? doc.fields : null;
    if (!fields) {
      return jsonResponse({
        valid: false,
        error: "invalid",
        message: "Prieigos žetonas nerastas. Patikrinkite kodą ir bandykite vėl."
      }, 403);
    }

    const isActive = fields.isActive ? fields.isActive.booleanValue !== false : true;
    const maxUses = fields.maxUses ? parseInt(fields.maxUses.integerValue || "1", 10) : 1;
    const currentUses = fields.currentUses ? parseInt(fields.currentUses.integerValue || "0", 10) : 0;
    const expiresAt = fields.expiresAt && fields.expiresAt.timestampValue ? new Date(fields.expiresAt.timestampValue) : null;
    const label = fields.label ? fields.label.stringValue : "Žiūrovas";

    if (!isActive) {
      return jsonResponse({
        valid: false,
        error: "revoked",
        message: "Šis prieigos žetonas buvo atšauktas administratoriaus."
      }, 403);
    }

    if (expiresAt && !Number.isNaN(expiresAt.getTime()) && expiresAt.getTime() < Date.now()) {
      return jsonResponse({
        valid: false,
        error: "expired",
        message: "Šio prieigos žetono galiojimo laikas yra pasibaigęs."
      }, 403);
    }

    if (Number.isFinite(maxUses) && Number.isFinite(currentUses) && currentUses >= maxUses) {
      return jsonResponse({
        valid: false,
        error: "max_uses_reached",
        message: "Pasiektas maksimalus šio žetono prisijungimų limitas."
      }, 403);
    }

    const videoUid = env?.CLOUDFLARE_STREAM_VIDEO_ID || "937d1a8b2c545a980c9fabc8502d8af4";
    const playerUrl = `https://customer-auu36r7owuzogvfb.cloudflarestream.com/${videoUid}/iframe`;

    return jsonResponse({
      valid: true,
      label,
      playbackUrl: playerUrl,
      expiresAt: expiresAt && !Number.isNaN(expiresAt.getTime()) ? expiresAt.toISOString() : null
    }, 200);
  } catch {
    return jsonResponse({
      valid: false,
      error: "server_error",
      message: "Serverio ryšio klaida tikrinant žetoną."
    }, 500);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Handle /api/stream-auth directly (and standalone Worker root POST/OPTIONS when no ASSETS binding is attached)
    if (url.pathname === STREAM_AUTH_PATH || (!env?.ASSETS && (request.method === "POST" || request.method === "OPTIONS"))) {
      return handleStreamAuth(request, env);
    }

    if (env?.ASSETS && typeof env.ASSETS.fetch === "function") {
      return env.ASSETS.fetch(request);
    }

    return jsonResponse({ valid: false, error: "not_found", message: "Not found" }, 404);
  }
};
