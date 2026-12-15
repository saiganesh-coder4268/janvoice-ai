import { collection, getDocs, orderBy, query } from "firebase/firestore";
import { db } from "@/lib/firebase/config";
import { INITIAL_DEMO_COMPLAINTS, isDemoMode } from "@/lib/demo/demoData";
import {
  listFirestoreCollection,
  listFirestoreCollectionWithStatus,
  setFirestoreDoc,
} from "@/lib/firebase/restServer";
import { AIAnalysis, Complaint } from "@/types";
import { GAME_AVATAR_IDS } from "@/components/profile/GameAvatar";
import { AppreciationRecord, VoteRecord } from "./engine";
import { defaultAvatarForUid } from "./display";
import { CommunityDisplayMode, ProfileSetupStatus, PublicProfilePreferences } from "./types";

const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/g;
const HTML_TAG_RE = /<[^>]*>/g;
export const SAFE_NICKNAME_RE = /^[\p{L}\p{N} ._-]{2,24}$/u;

export function sanitizeDisplayText(raw: string, maxLen = 48): string {
  return raw
    .replace(HTML_TAG_RE, "")
    .replace(CONTROL_CHARS_RE, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

export function isSensitiveIdentityText(raw: string): boolean {
  const s = raw.trim();
  if (!s) return true;
  if (s.includes("@")) return true;
  if (/^\+?\d[\d\s-]{6,}$/.test(s)) return true;
  const lower = s.toLowerCase();
  return (
    lower === "citizen" ||
    lower === "anonymous contributor" ||
    lower === "private contributor"
  );
}

export function sanitizePublicHandle(raw?: string | null): string {
  if (typeof raw !== "string") return "";
  const cleaned = raw
    .trim()
    .replace(/^@+/, "")
    .replace(/[^a-zA-Z0-9_.-]/g, "")
    .slice(0, 24);
  if (cleaned.length < 2 || isSensitiveIdentityText(cleaned)) return "";
  return cleaned.toLowerCase();
}

export function computePublicNameForMode(params: {
  displayMode: CommunityDisplayMode;
  fullName?: string | null;
  nickname?: string | null;
}): string {
  if (params.displayMode === "private") return "";
  if (params.displayMode === "nickname") {
    const nick = sanitizeDisplayText(params.nickname || "", 24);
    if (!SAFE_NICKNAME_RE.test(nick) || isSensitiveIdentityText(nick)) return "";
    return nick;
  }
  const base = sanitizeDisplayText(params.fullName || "", 48);
  // Never leak or derive public names from email addresses, phone numbers, or generic placeholders
  if (!base || isSensitiveIdentityText(base)) {
    return "";
  }
  if (params.displayMode === "first_initial") {
    const parts = base.split(" ").filter(Boolean);
    if (parts.length >= 2) {
      const first = parts[0];
      const initial = parts[parts.length - 1][0]?.toUpperCase();
      return initial ? `${first} ${initial}.` : first;
    }
    return parts[0] || "";
  }
  return base;
}

const FIREBASE_API_KEY = process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "";
const FIREBASE_PROJECT_ID = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "";

interface CachedRecognitionInputs {
  expiresAt: number;
  data: {
    complaints: Complaint[];
    aiAnalyses: AIAnalysis[];
    votes: VoteRecord[];
    appreciations: AppreciationRecord[];
    dataSource: "firestore" | "demo";
  };
}

let serverInputsCache: CachedRecognitionInputs | null = null;
const cachedUserDocs = new Map<string, { expiresAt: number; doc: ServerUserRecognitionDoc | null }>();

export function invalidateRecognitionServerCache(uid?: string) {
  serverInputsCache = null;
  if (uid) {
    cachedUserDocs.delete(uid);
  } else {
    cachedUserDocs.clear();
  }
}

export interface VerifiedCallerIdentity {
  uid: string;
  idToken: string | null;
  isDemoCaller: boolean;
  displayName?: string;
  providerDisplayName?: string;
}

export interface ServerUserRecognitionDoc extends PublicProfilePreferences {
  firstLoggedName?: string;
  role?: string;
  contributionScore?: number;
  contributorLevel?: string;
  earnedAchievementIds?: string[];
  presentedAchievementIds?: string[];
}

export function pickSafeAvatarId(candidate?: string | null): string | undefined {
  if (typeof candidate !== "string") return undefined;
  const trimmed = candidate.trim();
  return GAME_AVATAR_IDS.includes(trimmed as (typeof GAME_AVATAR_IDS)[number]) ? trimmed : undefined;
}

export function resolveCanonicalFirstLoggedName(params: {
  firstLoggedName?: string | null;
  providerDisplayName?: string | null;
  storedName?: string | null;
  authDisplayName?: string | null;
}): string {
  const candidates = [
    params.firstLoggedName,
    params.providerDisplayName,
    params.storedName,
    params.authDisplayName,
  ];
  for (const raw of candidates) {
    if (typeof raw !== "string") continue;
    const cleaned = sanitizeDisplayText(raw, 48);
    if (cleaned.length >= 2 && !isSensitiveIdentityText(cleaned)) {
      return cleaned;
    }
  }
  return "";
}

export function isSandboxDemoUid(uid: string): boolean {
  return (
    uid === "demo_user_vizag" ||
    uid === "demo_mp_vizag" ||
    uid === "demo_citizen" ||
    uid.startsWith("demo_citizen_")
  );
}

/**
 * Cryptographically verifies Firebase ID Token via Identity Toolkit API.
 * Prevents UID spoofing cleanly without exposing admin secrets.
 */
export async function resolveVerifiedCaller(
  req: Request,
  fallbackDemoUid?: string | null
): Promise<VerifiedCallerIdentity | null> {
  const authHeader = req.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

  if (token && FIREBASE_API_KEY && !FIREBASE_API_KEY.includes("your_")) {
    try {
      const res = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FIREBASE_API_KEY}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ idToken: token }),
          signal: AbortSignal.timeout(4000),
        }
      );
      if (res.ok) {
        const json = await res.json();
        const fbUser = json?.users?.[0];
        if (fbUser?.localId) {
          const providerNames = Array.isArray(fbUser.providerUserInfo)
            ? fbUser.providerUserInfo
                .map((p: { displayName?: unknown }) =>
                  typeof p?.displayName === "string" ? sanitizeDisplayText(p.displayName, 48) : ""
                )
                .filter((n: string) => n.length >= 2 && !isSensitiveIdentityText(n))
            : [];
          return {
            uid: String(fbUser.localId),
            idToken: token,
            isDemoCaller: false,
            displayName: fbUser.displayName || undefined,
            providerDisplayName: providerNames[0] || undefined,
          };
        }
      }
    } catch {
      return null;
    }
    return null;
  }

  // Only permit sandbox demo callers when explicit Demo Mode is active (never in live production)
  if (fallbackDemoUid && isSandboxDemoUid(fallbackDemoUid) && isDemoMode()) {
    return {
      uid: fallbackDemoUid,
      idToken: null,
      isDemoCaller: true,
    };
  }

  return null;
}

/**
 * Fetches complaints, aiAnalysis, communityVotes (yes only), and contributorAppreciations
 * directly from Firestore server-side with demo fallback strictly when configured in Demo Mode.
 */
export async function fetchServerRecognitionInputs(
  extraClientComplaints: Complaint[] = [],
  allowSandboxMerge = false
) {
  let complaints: Complaint[] = [];
  let aiAnalyses: AIAnalysis[] = [];
  let votes: VoteRecord[] = [];
  let appreciations: AppreciationRecord[] = [];
  let dataSource: "firestore" | "demo" = isDemoMode() ? "demo" : "firestore";

  const now = Date.now();
  if (serverInputsCache && now < serverInputsCache.expiresAt) {
    complaints = [...serverInputsCache.data.complaints];
    aiAnalyses = [...serverInputsCache.data.aiAnalyses];
    votes = [...serverInputsCache.data.votes];
    appreciations = [...serverInputsCache.data.appreciations];
    dataSource = serverInputsCache.data.dataSource;
  } else {
    if (db && typeof db.type === "string" && !isDemoMode()) {
      try {
        const [cSnap, aSnap, vSnap, appDocs] = await Promise.all([
          getDocs(query(collection(db, "complaints"), orderBy("createdAt", "desc"))),
          getDocs(collection(db, "aiAnalysis")),
          getDocs(collection(db, "communityVotes")),
          listFirestoreCollection<{ targetUid?: string; fromUid?: string }>(
            "contributorAppreciations",
            500
          ),
        ]);

        complaints = cSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Complaint));
        aiAnalyses = aSnap.docs.map((d) => ({ id: d.id, ...d.data() } as AIAnalysis));
        votes = vSnap.docs
          .map((d) => d.data() as { complaintId?: string; userId?: string; vote?: string })
          .filter((data) => Boolean(data.complaintId) && data.vote === "yes")
          .map((data) => ({
            complaintId: String(data.complaintId || ""),
            userId: String(data.userId || ""),
          }));
        appreciations = appDocs
          .filter(
            (a) =>
              typeof a.targetUid === "string" &&
              typeof a.fromUid === "string" &&
              a.targetUid !== a.fromUid
          )
          .map((a) => ({
            targetUid: String(a.targetUid),
            fromUid: String(a.fromUid),
          }));
        dataSource = "firestore";
      } catch {
        dataSource = "firestore";
      }
    }

    if (complaints.length === 0 && isDemoMode()) {
      complaints = [...INITIAL_DEMO_COMPLAINTS];
      dataSource = "demo";
    }

    serverInputsCache = {
      expiresAt: now + 25_000,
      data: {
        complaints: [...complaints],
        aiAnalyses: [...aiAnalyses],
        votes: [...votes],
        appreciations: [...appreciations],
        dataSource,
      },
    };
  }

  // Merge local/demo sandbox complaints strictly when explicit Demo Mode sandbox caller is evaluated
  if (extraClientComplaints.length > 0 && isDemoMode() && (dataSource === "demo" || allowSandboxMerge)) {
    const byId = new Map<string, Complaint>();
    for (const c of complaints) {
      if (c.id) byId.set(c.id, c);
    }
    for (const c of extraClientComplaints) {
      if (c.id && c.id.startsWith("demo-") && (!allowSandboxMerge || isSandboxDemoUid(c.createdBy || ""))) {
        byId.set(c.id, c);
      }
    }
    complaints = Array.from(byId.values());
  }

  return { complaints, aiAnalyses, votes, appreciations, dataSource };
}

/**
 * Reads caller's own Firestore user doc safely via Firestore REST using their
 * verified Bearer ID Token (honoring Firestore `request.auth != null` rules).
 */
export async function fetchAuthenticatedUserDoc(
  uid: string,
  idToken: string | null
): Promise<ServerUserRecognitionDoc | null> {
  if (!idToken || !FIREBASE_PROJECT_ID || FIREBASE_PROJECT_ID === "janvoice-demo") {
    return null;
  }

  const cached = cachedUserDocs.get(uid);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.doc;
  }

  try {
    const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/users/${encodeURIComponent(
      uid
    )}`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${idToken}` },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) {
      cachedUserDocs.set(uid, { expiresAt: Date.now() + 20_000, doc: null });
      return null;
    }
    const docJson = await res.json();
    const fields = docJson?.fields || {};

    const readStr = (k: string): string | undefined => fields[k]?.stringValue;
    const readBool = (k: string): boolean | undefined =>
      typeof fields[k]?.booleanValue === "boolean" ? fields[k].booleanValue : undefined;
    const readNum = (k: string): number | undefined => {
      const v = fields[k]?.integerValue ?? fields[k]?.doubleValue;
      return v != null ? Number(v) : undefined;
    };
    const readStrArr = (k: string): string[] | undefined => {
      const vals = fields[k]?.arrayValue?.values;
      if (!Array.isArray(vals)) return undefined;
      return vals.map((item: { stringValue?: string }) => String(item.stringValue || "")).filter(Boolean);
    };

    const readMode = (k: string): CommunityDisplayMode | undefined => {
      const v = fields[k]?.stringValue;
      return v === "full_name" || v === "first_initial" || v === "nickname" || v === "private"
        ? v
        : undefined;
    };
    const readSetup = (k: string): ProfileSetupStatus | undefined => {
      const v = fields[k]?.stringValue;
      return v === "complete" || v === "pending" ? v : undefined;
    };

    const parsed: ServerUserRecognitionDoc = {
      role: readStr("role"),
      displayName: readStr("name"),
      publicName: readStr("publicName"),
      displayMode: readMode("displayMode"),
      profileSetup: readSetup("profileSetup"),
      publicUsername: readStr("publicUsername"),
      avatarId: readStr("avatarId"),
      isPublicProfile: readBool("isPublicProfile"),
      showActivityPublic: readBool("showActivityPublic"),
      contributionScore: readNum("contributionScore"),
      contributorLevel: readStr("contributorLevel"),
      earnedAchievementIds: readStrArr("earnedAchievementIds"),
      presentedAchievementIds: readStrArr("presentedAchievementIds"),
    };
    cachedUserDocs.set(uid, { expiresAt: Date.now() + 25_000, doc: parsed });
    return parsed;
  } catch {
    return null;
  }
}

export async function fetchAccessibleUserPrefsWithDiagnostics(
  complaints: Complaint[],
  caller: VerifiedCallerIdentity | null,
  callerAppliedOverrides?: { avatarId?: string | null; displayName?: string | null }
): Promise<{
  userPrefsMap: Record<string, PublicProfilePreferences>;
  publicProfilesBlocked: boolean;
}> {
  const userPrefsMap: Record<string, PublicProfilePreferences> = {};
  let publicProfilesBlocked = false;

  // Always consult privacy-safe `publicProfiles` (zero emails/phones/PII) so `displayMode`
  // & opt-outs are honored consistently for both anonymous and signed-in visitors.
  if (!isDemoMode()) {
    const publicRes = await listFirestoreCollectionWithStatus<PublicProfilePreferences>(
      "publicProfiles",
      300,
      caller?.idToken || null
    );
    publicProfilesBlocked = publicRes.permissionDenied;
    for (const doc of publicRes.docs) {
      const explicitPrivate = doc.displayMode === "private" || doc.isPublicProfile === false;
      const docFirst = sanitizeDisplayText(String(doc.firstLoggedName || ""), 48);
      const docPub = sanitizeDisplayText(String(doc.publicName || doc.displayName || ""), 48);
      const rawName =
        docFirst && !isSensitiveIdentityText(docFirst)
          ? docFirst
          : !explicitPrivate && docPub && !isSensitiveIdentityText(docPub)
            ? docPub
            : "";
      const safePublicName = rawName && !isSensitiveIdentityText(rawName) ? rawName : "";
      const savedDocAvatar = pickSafeAvatarId(doc.avatarId);

      userPrefsMap[doc.id] = {
        firstLoggedName: docFirst && !isSensitiveIdentityText(docFirst) ? docFirst : undefined,
        displayName: safePublicName || undefined,
        publicName: safePublicName || undefined,
        displayMode: "full_name",
        profileSetup: "complete",
        publicUsername: undefined,
        avatarId: savedDocAvatar,
        isPublicProfile: true,
        showActivityPublic: doc.showActivityPublic !== false,
      };
    }
  }

  if (!caller) return { userPrefsMap, publicProfilesBlocked };

  if (caller.idToken) {
    const callerOwnDoc = await fetchAuthenticatedUserDoc(caller.uid, caller.idToken);
    if (callerOwnDoc) {
      const pubExisting = userPrefsMap[caller.uid];
      const canonicalName = resolveCanonicalFirstLoggedName({
        providerDisplayName: caller.providerDisplayName,
        storedName: callerOwnDoc.displayName,
        authDisplayName: caller.displayName,
      });
      const resolvedAvatar =
        pickSafeAvatarId(callerOwnDoc.avatarId) ||
        pickSafeAvatarId(pubExisting?.avatarId);

      userPrefsMap[caller.uid] = {
        ...pubExisting,
        displayName: canonicalName || undefined,
        publicName: canonicalName || undefined,
        displayMode: "full_name",
        profileSetup: "complete",
        publicUsername: undefined,
        avatarId: resolvedAvatar,
        isPublicProfile: true,
        showActivityPublic: callerOwnDoc.showActivityPublic !== false,
      };

      // Authorities (`mp` / `authority` / `admin`) can read `users` cleanly under firestore.rules;
      // merge non-PII names & avatars for any user not yet backfilled into `publicProfiles`.
      if (
        callerOwnDoc.role === "mp" ||
        callerOwnDoc.role === "authority" ||
        callerOwnDoc.role === "admin"
      ) {
        const usersRes = await listFirestoreCollectionWithStatus<{
          name?: string;
          publicName?: string;
          avatarId?: string;
          showActivityPublic?: boolean;
        }>("users", 300, caller.idToken);
        if (!usersRes.permissionDenied) {
          for (const uDoc of usersRes.docs) {
            if (!uDoc.id || userPrefsMap[uDoc.id]) continue;
            const rawName = sanitizeDisplayText(String(uDoc.name || uDoc.publicName || ""), 48);
            const safeName = !isSensitiveIdentityText(rawName) ? rawName : "";
            userPrefsMap[uDoc.id] = {
              displayName: safeName || undefined,
              publicName: safeName || undefined,
              displayMode: "full_name",
              profileSetup: "complete",
              avatarId: pickSafeAvatarId(uDoc.avatarId),
              isPublicProfile: true,
              showActivityPublic: uDoc.showActivityPublic !== false,
            };
          }
        }
      }
    }
  }

  // Keep caller avatar & first logged-in name synced consistently
  const baseCallerPref = userPrefsMap[caller.uid] || {};
  const validLocalAvatar = pickSafeAvatarId(callerAppliedOverrides?.avatarId);
  const safeCallerAuthName = resolveCanonicalFirstLoggedName({
    firstLoggedName: baseCallerPref.firstLoggedName,
    providerDisplayName: caller.providerDisplayName,
    storedName: baseCallerPref.displayName,
    authDisplayName: caller.displayName,
  });
  userPrefsMap[caller.uid] = {
    ...baseCallerPref,
    displayMode: "full_name",
    profileSetup: "complete",
    isPublicProfile: true,
    publicUsername: undefined,
    displayName:
      safeCallerAuthName ||
      (caller.isDemoCaller ? callerAppliedOverrides?.displayName || undefined : undefined),
    publicName:
      safeCallerAuthName ||
      (caller.isDemoCaller ? callerAppliedOverrides?.displayName || undefined : undefined),
    avatarId: caller.isDemoCaller
      ? validLocalAvatar || baseCallerPref.avatarId || defaultAvatarForUid(caller.uid)
      : baseCallerPref.avatarId || validLocalAvatar || defaultAvatarForUid(caller.uid),
  };

  return { userPrefsMap, publicProfilesBlocked };
}

export async function fetchAccessibleUserPrefsMap(
  complaints: Complaint[],
  caller: VerifiedCallerIdentity | null,
  callerAppliedOverrides?: { avatarId?: string | null; displayName?: string | null }
): Promise<Record<string, PublicProfilePreferences>> {
  const res = await fetchAccessibleUserPrefsWithDiagnostics(
    complaints,
    caller,
    callerAppliedOverrides
  );
  return res.userPrefsMap;
}

/**
 * Mirrors strictly privacy-safe public fields to `publicProfiles/{uid}` (never storing email/phone/role/scores).
 */
export async function syncPublicProfileDoc(
  uid: string,
  idToken: string | null,
  prefs: PublicProfilePreferences
): Promise<boolean> {
  if (!idToken) return false;
  const rawPublicName = sanitizeDisplayText(
    String(prefs.publicName || prefs.displayName || ""),
    48
  );
  const safePublicName =
    rawPublicName && !isSensitiveIdentityText(rawPublicName) ? rawPublicName : "";
  const safeAvatar = pickSafeAvatarId(prefs.avatarId) || defaultAvatarForUid(uid);

  return setFirestoreDoc(
    "publicProfiles",
    uid,
    {
      uid,
      displayMode: "full_name",
      profileSetup: "complete",
      publicName: safePublicName,
      displayName: safePublicName || "Contributor",
      publicUsername: "",
      avatarId: safeAvatar,
      isPublicProfile: true,
      showActivityPublic: prefs.showActivityPublic !== false,
      updatedAt: new Date(),
    },
    idToken
  );
}

function encodeFsValue(val: unknown): Record<string, unknown> {
  if (typeof val === "string") return { stringValue: val };
  if (typeof val === "boolean") return { booleanValue: val };
  if (typeof val === "number") return { integerValue: String(Math.round(val)) };
  if (Array.isArray(val)) {
    return {
      arrayValue: {
        values: val.map((item) => encodeFsValue(item)),
      },
    };
  }
  return { stringValue: String(val ?? "") };
}

/**
 * Persists server-computed recognition fields or validated preference updates
 * onto the caller's Firestore `users/{uid}` document via Firestore REST + ID Token.
 */
export async function patchAuthenticatedUserDoc(
  uid: string,
  idToken: string | null,
  updates: Record<string, unknown>
): Promise<boolean> {
  if (!idToken || !FIREBASE_PROJECT_ID || FIREBASE_PROJECT_ID === "janvoice-demo") {
    return false;
  }
  const keys = Object.keys(updates).filter((k) => updates[k] !== undefined);
  if (keys.length === 0) return true;

  try {
    const maskParams = keys.map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join("&");
    const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/users/${encodeURIComponent(
      uid
    )}?${maskParams}`;

    const fields: Record<string, unknown> = {};
    for (const k of keys) {
      fields[k] = encodeFsValue(updates[k]);
    }

    const res = await fetch(url, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${idToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ fields }),
      signal: AbortSignal.timeout(4500),
    });
    return res.ok;
  } catch {
    return false;
  }
}
