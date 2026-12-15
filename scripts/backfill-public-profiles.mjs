/**
 * Safe one-time backfill utility for syncing existing `users/{uid}` records
 * into sanitized `publicProfiles/{uid}` documents without overwriting privacy
 * preferences or copying email/phone/role/score PII.
 *
 * Usage:
 *   node scripts/backfill-public-profiles.mjs           # dry-run (default; zero writes)
 *   node scripts/backfill-public-profiles.mjs --apply   # requires authorized access token
 *
 * Auth for --apply (owner/service account):
 *   Set FIRESTORE_ACCESS_TOKEN (e.g. from `gcloud auth print-access-token` or
 *   Firebase Admin service account OAuth2 token) OR GOOGLE_APPLICATION_CREDENTIALS.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const repoRoot = process.cwd();
const applyMode = process.argv.includes("--apply");

function loadEnvLocal() {
  const envPath = path.join(repoRoot, ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq).trim();
    let v = trimmed.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    if (!(k in process.env)) process.env[k] = v;
  }
}

loadEnvLocal();

const PROJECT_ID = (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "").trim();
const SYNTHETIC_UID_RE = /^(smoke-test|test_user_\d+|dummy_user_\d+|demo_)/i;

function isSensitiveName(s) {
  const clean = String(s || "").trim();
  if (clean.length < 2) return true;
  if (clean.includes("@") || /^\+?\d[\d\s-]{6,}$/.test(clean)) return true;
  const lower = clean.toLowerCase();
  return lower === "citizen" || lower === "anonymous contributor" || lower === "private contributor";
}

function sanitizeHandle(raw) {
  if (typeof raw !== "string") return "";
  const cleaned = raw
    .trim()
    .replace(/^@+/, "")
    .replace(/[^a-zA-Z0-9_.-]/g, "")
    .slice(0, 24)
    .toLowerCase();
  return cleaned.length >= 2 && !isSensitiveName(cleaned) ? cleaned : "";
}

function decodeValue(v) {
  if (!v || typeof v !== "object") return undefined;
  if ("nullValue" in v) return null;
  if ("stringValue" in v) return v.stringValue;
  if ("booleanValue" in v) return Boolean(v.booleanValue);
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return Number(v.doubleValue);
  if ("timestampValue" in v) return v.timestampValue;
  return undefined;
}

function encodeValue(val) {
  if (val === null || val === undefined) return { nullValue: null };
  if (val instanceof Date) return { timestampValue: val.toISOString() };
  if (typeof val === "string") return { stringValue: val };
  if (typeof val === "boolean") return { booleanValue: val };
  return { stringValue: String(val) };
}

export function defaultAvatarForUid(uid) {
  const clean = String(uid || "").trim();
  if (!clean) return "game-avatar-01";
  let h = 2166136261;
  for (let i = 0; i < clean.length; i += 1) {
    h ^= clean.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const idx = (h >>> 0) % 30;
  return `game-avatar-${String(idx + 1).padStart(2, "0")}`;
}

export function buildSafePublicProfilePayload(uid, userFields) {
  const rawBase = String(userFields.firstLoggedName || userFields.name || userFields.publicName || "")
    .trim()
    .slice(0, 48);
  const firstLoggedName = !isSensitiveName(rawBase) ? rawBase : "";
  const avatarId =
    typeof userFields.avatarId === "string" && userFields.avatarId.startsWith("game-avatar-")
      ? userFields.avatarId.slice(0, 48)
      : defaultAvatarForUid(uid);

  if (!firstLoggedName) {
    return null;
  }

  return {
    uid,
    displayMode: "full_name",
    profileSetup: "complete",
    publicName: firstLoggedName,
    displayName: firstLoggedName,
    publicUsername: "",
    avatarId,
    isPublicProfile: true,
    showActivityPublic: userFields.showActivityPublic !== false,
  };
}

async function getAdminAccessToken() {
  if (process.env.FIRESTORE_ACCESS_TOKEN) {
    return process.env.FIRESTORE_ACCESS_TOKEN.trim();
  }
  const credPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (!credPath || !fs.existsSync(credPath)) return null;

  const sa = JSON.parse(fs.readFileSync(credPath, "utf8"));
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
  const claims = Buffer.from(
    JSON.stringify({
      iss: sa.client_email,
      scope: "https://www.googleapis.com/auth/datastore",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    })
  ).toString("base64url");
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(`${header}.${claims}`);
  const sig = signer.sign(sa.private_key, "base64url");

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${header}.${claims}.${sig}`,
    }),
  });
  if (!tokenRes.ok) throw new Error(`OAuth token exchange failed: HTTP ${tokenRes.status}`);
  const tokenJson = await tokenRes.json();
  return tokenJson.access_token;
}

async function main() {
  if (!PROJECT_ID || PROJECT_ID === "janvoice-demo") {
    console.error("NEXT_PUBLIC_FIREBASE_PROJECT_ID is not configured.");
    process.exit(1);
  }
  const accessToken = await getAdminAccessToken();
  if (!accessToken) {
    console.log(
      JSON.stringify(
        {
          mode: applyMode ? "apply" : "dry-run",
          projectId: PROJECT_ID,
          status: "skipped_no_admin_token",
          hint: "Set FIRESTORE_ACCESS_TOKEN or GOOGLE_APPLICATION_CREDENTIALS to inspect private users/{uid} records.",
        },
        null,
        2
      )
    );
    return;
  }

  const base = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(PROJECT_ID)}/databases/(default)/documents`;
  const listAll = async (col) => {
    const out = [];
    let pageToken;
    for (let i = 0; i < 10; i += 1) {
      const qs = new URLSearchParams({ pageSize: "300" });
      if (pageToken) qs.set("pageToken", pageToken);
      const res = await fetch(`${base}/${col}?${qs}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!res.ok) throw new Error(`GET ${col} failed: HTTP ${res.status}`);
      const json = await res.json();
      out.push(...(json.documents || []));
      if (!json.nextPageToken) break;
      pageToken = json.nextPageToken;
    }
    return out;
  };

  const [userDocs, publicDocs] = await Promise.all([listAll("users"), listAll("publicProfiles")]);
  const existingPublicIds = new Set(publicDocs.map((d) => d.name.split("/").pop()));

  let prepared = 0;
  let skippedExisting = 0;
  let skippedNoSafeIdentity = 0;
  let written = 0;

  for (const docItem of userDocs) {
    const uid = docItem.name.split("/").pop();
    if (!uid || SYNTHETIC_UID_RE.test(uid)) continue;
    if (existingPublicIds.has(uid)) {
      skippedExisting += 1;
      continue;
    }
    const raw = {};
    for (const [k, v] of Object.entries(docItem.fields || {})) raw[k] = decodeValue(v);
    const payload = buildSafePublicProfilePayload(uid, raw);
    if (!payload) {
      skippedNoSafeIdentity += 1;
      continue;
    }
    prepared += 1;

    if (applyMode) {
      const fields = {};
      for (const [k, v] of Object.entries({ ...payload, updatedAt: new Date() })) {
        if (v !== undefined) fields[k] = encodeValue(v);
      }
      const patchRes = await fetch(`${base}/publicProfiles/${encodeURIComponent(uid)}`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ fields }),
      });
      if (patchRes.ok) written += 1;
    }
  }

  console.log(
    JSON.stringify(
      {
        mode: applyMode ? "apply" : "dry-run",
        projectId: PROJECT_ID,
        totalUsers: userDocs.length,
        existingPublicProfiles: existingPublicIds.size,
        skippedExisting,
        skippedNoSafeIdentity,
        prepared,
        written,
      },
      null,
      2
    )
  );
}

import { pathToFileURL } from "node:url";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
