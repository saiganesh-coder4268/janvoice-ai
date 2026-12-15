/**
 * Admin reset & avatar-link utility for JanVoice (`janvoice-ai-63dc5`).
 *
 * Resets all real user profiles (`users/{uid}` and `publicProfiles/{uid}`) to:
 *   1. Their canonical first logged-in name (from `firstLoggedName`, Google/provider
 *      `displayName`, or original `users/{uid}.name`) — removing any post-login
 *      nickname / handle / privacy overrides.
 *   2. Their persisted chosen avatar (`avatarId`), or deterministic per-UID fallback
 *      matching `defaultAvatarForUid(uid)` so every contributor displays an exact live
 *      avatar match across navbar, profile, and leaderboard.
 *
 * Usage:
 *   node --use-env-proxy scripts/reset-users-first-name-and-avatars.mjs           # dry-run (default)
 *   node --use-env-proxy scripts/reset-users-first-name-and-avatars.mjs --apply   # apply changes
 *
 * Authentication (owner/service account):
 *   Set GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account.json
 *   or FIRESTORE_ACCESS_TOKEN=<oauth2-token-for-project>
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
const VALID_AVATAR_RE = /^game-avatar-(0[1-9]|[12]\d|30)$/;

function deterministicAvatarHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function defaultAvatarForUid(uid) {
  const clean = String(uid || "").trim();
  if (!clean) return "game-avatar-01";
  const idx = deterministicAvatarHash(clean) % 30;
  return `game-avatar-${String(idx + 1).padStart(2, "0")}`;
}

function isSensitiveName(raw) {
  const clean = String(raw || "").trim();
  if (clean.length < 2) return true;
  if (clean.includes("@") || /^\+?\d[\d\s-]{6,}$/.test(clean)) return true;
  const lower = clean.toLowerCase();
  return (
    lower === "citizen" ||
    lower === "anonymous contributor" ||
    lower === "private contributor" ||
    lower === "contributor"
  );
}

function sanitizeName(raw) {
  return String(raw || "")
    .replace(/<[^>]*>/g, "")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 48);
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

export function computeResetPlanForUser(uid, { userDoc = {}, publicDoc = {}, authUser = {} } = {}) {
  const providerName = Array.isArray(authUser.providerUserInfo)
    ? authUser.providerUserInfo
        .map((p) => sanitizeName(p?.displayName))
        .find((n) => !isSensitiveName(n)) || ""
    : "";

  const candidates = [
    userDoc.firstLoggedName,
    providerName,
    userDoc.name,
    authUser.displayName,
  ];
  let firstLoggedName = "";
  for (const c of candidates) {
    const clean = sanitizeName(c);
    if (!isSensitiveName(clean)) {
      firstLoggedName = clean;
      break;
    }
  }

  const storedUserAvatar = VALID_AVATAR_RE.test(String(userDoc.avatarId || ""))
    ? String(userDoc.avatarId)
    : undefined;
  const storedPublicAvatar = VALID_AVATAR_RE.test(String(publicDoc.avatarId || ""))
    ? String(publicDoc.avatarId)
    : undefined;
  const avatarId = storedUserAvatar || storedPublicAvatar || defaultAvatarForUid(uid);

  const userPatch = {
    ...(firstLoggedName
      ? {
          name: firstLoggedName,
          publicName: firstLoggedName,
        }
      : {}),
    displayMode: "full_name",
    profileSetup: "complete",
    publicUsername: "",
    isPublicProfile: true,
    showActivityPublic: userDoc.showActivityPublic !== false,
    avatarId,
  };

  const publicPayload = {
    uid,
    displayMode: "full_name",
    profileSetup: "complete",
    publicName: firstLoggedName,
    displayName: firstLoggedName || "Contributor",
    publicUsername: "",
    avatarId,
    isPublicProfile: true,
    showActivityPublic: userDoc.showActivityPublic !== false,
  };

  return { uid, firstLoggedName, avatarId, userPatch, publicPayload };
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
      scope: "https://www.googleapis.com/auth/cloud-platform https://www.googleapis.com/auth/datastore",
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
          hint: "Set GOOGLE_APPLICATION_CREDENTIALS or FIRESTORE_ACCESS_TOKEN for janvoice-ai-63dc5 to reset users/{uid} & publicProfiles/{uid} offline.",
        },
        null,
        2
      )
    );
    return;
  }

  const fsBase = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(PROJECT_ID)}/databases/(default)/documents`;
  const listCol = async (col) => {
    const out = new Map();
    let pageToken;
    for (let i = 0; i < 10; i += 1) {
      const qs = new URLSearchParams({ pageSize: "300" });
      if (pageToken) qs.set("pageToken", pageToken);
      const res = await fetch(`${fsBase}/${col}?${qs}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!res.ok) throw new Error(`GET ${col} failed: HTTP ${res.status}`);
      const json = await res.json();
      for (const docItem of json.documents || []) {
        const id = docItem.name.split("/").pop();
        const obj = {};
        for (const [k, v] of Object.entries(docItem.fields || {})) obj[k] = decodeValue(v);
        out.set(id, obj);
      }
      if (!json.nextPageToken) break;
      pageToken = json.nextPageToken;
    }
    return out;
  };

  const [usersMap, publicMap] = await Promise.all([listCol("users"), listCol("publicProfiles")]);
  const authUsersMap = new Map();

  // Discover all Firebase Authentication users too (including accounts that haven't created users/{uid} yet)
  try {
    let nextPageToken = "";
    for (let page = 0; page < 10; page += 1) {
      const qs = new URLSearchParams({ maxResults: "500" });
      if (nextPageToken) qs.set("nextPageToken", nextPageToken);
      const batchRes = await fetch(
        `https://identitytoolkit.googleapis.com/v1/projects/${encodeURIComponent(PROJECT_ID)}/accounts:batchGet?${qs}`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      ).catch(() => null);
      if (!batchRes?.ok) break;
      const batchJson = await batchRes.json().catch(() => ({}));
      for (const u of batchJson.users || []) {
        if (u?.localId) authUsersMap.set(u.localId, u);
      }
      if (!batchJson.nextPageToken) break;
      nextPageToken = batchJson.nextPageToken;
    }
  } catch {}

  const allUids = new Set([...usersMap.keys(), ...publicMap.keys(), ...authUsersMap.keys()]);

  // Fallback per-UID Identity Toolkit lookup if batchGet wasn't permitted
  const missingAuthUids = Array.from(allUids).filter(
    (u) => u && !SYNTHETIC_UID_RE.test(u) && !authUsersMap.has(u)
  );
  for (let i = 0; i < missingAuthUids.length; i += 50) {
    const chunk = missingAuthUids.slice(i, i + 50);
    if (chunk.length === 0) continue;
    const authRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/projects/${encodeURIComponent(PROJECT_ID)}/accounts:lookup`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ localId: chunk }),
      }
    ).catch(() => null);
    if (authRes?.ok) {
      const authJson = await authRes.json().catch(() => ({}));
      for (const u of authJson.users || []) {
        if (u?.localId) authUsersMap.set(u.localId, u);
      }
    }
  }

  const actions = [];
  let appliedUsers = 0;
  let appliedPublic = 0;

  for (const uid of allUids) {
    if (!uid || SYNTHETIC_UID_RE.test(uid)) continue;
    const userDoc = usersMap.get(uid) || {};
    const publicDoc = publicMap.get(uid) || {};
    const authUser = authUsersMap.get(uid) || {};
    const plan = computeResetPlanForUser(uid, { userDoc, publicDoc, authUser });

    actions.push({
      uid: uid.length > 10 ? `${uid.slice(0, 6)}...${uid.slice(-3)}` : uid,
      prevPublicName: publicDoc.publicName || publicDoc.displayName || null,
      prevUserName: userDoc.name || null,
      resetFirstLoggedName: plan.firstLoggedName || null,
      prevAvatarId: publicDoc.avatarId || userDoc.avatarId || null,
      linkedAvatarId: plan.avatarId,
    });

    if (applyMode) {
      const userKeys = Object.keys(plan.userPatch);
      const maskParams = userKeys.map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join("&");
      const userFields = {};
      for (const k of userKeys) userFields[k] = encodeValue(plan.userPatch[k]);
      const uRes = await fetch(`${fsBase}/users/${encodeURIComponent(uid)}?${maskParams}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ fields: userFields }),
      });
      if (uRes.ok) appliedUsers += 1;

      const pubFields = {};
      for (const [k, v] of Object.entries({ ...plan.publicPayload, updatedAt: new Date() })) {
        if (v !== undefined) pubFields[k] = encodeValue(v);
      }
      const pRes = await fetch(`${fsBase}/publicProfiles/${encodeURIComponent(uid)}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ fields: pubFields }),
      });
      if (pRes.ok) appliedPublic += 1;
    }
  }

  console.log(
    JSON.stringify(
      {
        mode: applyMode ? "apply" : "dry-run",
        projectId: PROJECT_ID,
        totalAccountsScanned: actions.length,
        appliedUsers,
        appliedPublic,
        accounts: actions,
      },
      null,
      2
    )
  );
}

const isEntrypoint =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));

if (isEntrypoint) {
  main().catch((err) => {
    console.error("RESET_PROFILES_FAILED:", err);
    process.exit(1);
  });
}
