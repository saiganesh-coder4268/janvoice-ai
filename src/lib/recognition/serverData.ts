import { collection, getDocs, orderBy, query } from "firebase/firestore";
import { db } from "@/lib/firebase/config";
import { INITIAL_DEMO_COMPLAINTS, isDemoMode } from "@/lib/demo/demoData";
import {
  listFirestoreCollection,
  listFirestoreCollectionWithStatus,
  setFirestoreDoc,
} from "@/lib/firebase/restServer";
import { AIAnalysis, Complaint } from "@/types";
import { AppreciationRecord, VoteRecord } from "./engine";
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

export function computePublicNameForMode(params: {
  displayMode: CommunityDisplayMode;
  fullName?: string | null;
  nickname?: string | null;
}): string {
  if (params.displayMode === "private") return "";
  if (params.displayMode === "nickname") {
    const nick = sanitizeDisplayText(params.nickname || "", 24);
    return SAFE_NICKNAME_RE.test(nick) ? nick : "";
  }
  let base = sanitizeDisplayText(params.fullName || "", 48);
  // Never leak email addresses or phone numbers in public display names
  if (base.includes("@")) {
    base = base.split("@")[0].replace(/[._-]+/g, " ").trim();
  }
  if (/^\+?\d[\d\s-]{6,}$/.test(base)) {
    return "";
  }
  if (!base || base.toLowerCase() === "citizen" || base.toLowerCase() === "anonymous contributor") {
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
}

export interface ServerUserRecognitionDoc extends PublicProfilePreferences {
  contributionScore?: number;
  contributorLevel?: string;
  earnedAchievementIds?: string[];
  presentedAchievementIds?: string[];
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
          return {
            uid: String(fbUser.localId),
            idToken: token,
            isDemoCaller: false,
            displayName: fbUser.displayName || undefined,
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
      const safePublicName = sanitizeDisplayText(String(doc.publicName || doc.displayName || ""), 48);
      userPrefsMap[doc.id] = {
        displayName: safePublicName || undefined,
        publicName: safePublicName || undefined,
        displayMode: doc.displayMode,
        profileSetup: doc.profileSetup,
        publicUsername: doc.publicUsername,
        avatarId: doc.avatarId,
        isPublicProfile:
          doc.displayMode === "private" ? false : doc.isPublicProfile,
        showActivityPublic: doc.showActivityPublic,
      };
    }
  }

  if (!caller) return { userPrefsMap, publicProfilesBlocked };

  const uniqueUids = new Set<string>();
  uniqueUids.add(caller.uid);
  for (const c of complaints) {
    if (c.createdBy && !isSandboxDemoUid(c.createdBy)) {
      uniqueUids.add(c.createdBy);
    }
    if (uniqueUids.size >= 100) break;
  }

  if (caller.idToken) {
    const callerOwnDoc = await fetchAuthenticatedUserDoc(caller.uid, caller.idToken);
    if (callerOwnDoc) {
      const hasLegacyPublic =
        callerOwnDoc.isPublicProfile === true ||
        callerOwnDoc.displayMode === "full_name" ||
        callerOwnDoc.displayMode === "first_initial" ||
        callerOwnDoc.displayMode === "nickname";
      const resolvedMode: CommunityDisplayMode =
        callerOwnDoc.displayMode ||
        (callerOwnDoc.isPublicProfile === false ? "private" : hasLegacyPublic ? "full_name" : "private");
      const resolvedSetup: ProfileSetupStatus =
        callerOwnDoc.profileSetup === "complete" || hasLegacyPublic ? "complete" : "pending";
      const safeName =
        resolvedMode === "private" || resolvedSetup === "pending"
          ? ""
          : sanitizeDisplayText(
              callerOwnDoc.publicName ||
                computePublicNameForMode({
                  displayMode: resolvedMode,
                  fullName: callerOwnDoc.displayName || caller.displayName,
                }),
              48
            );
      userPrefsMap[caller.uid] = {
        displayName: callerOwnDoc.displayName || caller.displayName,
        publicName: safeName,
        displayMode: resolvedMode,
        profileSetup: resolvedSetup,
        publicUsername: callerOwnDoc.publicUsername,
        avatarId: callerOwnDoc.avatarId,
        isPublicProfile: resolvedSetup === "complete" && resolvedMode !== "private",
        showActivityPublic: callerOwnDoc.showActivityPublic,
      };
    }
  }

  // Keep caller identity synced cleanly
  const baseCallerPref = userPrefsMap[caller.uid] || {};
  const validLocalAvatar =
    callerAppliedOverrides?.avatarId &&
    callerAppliedOverrides.avatarId.startsWith("game-avatar-")
      ? callerAppliedOverrides.avatarId
      : undefined;
  userPrefsMap[caller.uid] = {
    ...baseCallerPref,
    displayName:
      baseCallerPref.displayName ||
      caller.displayName ||
      (caller.isDemoCaller ? callerAppliedOverrides?.displayName || undefined : undefined),
    avatarId: caller.isDemoCaller
      ? validLocalAvatar || baseCallerPref.avatarId
      : baseCallerPref.avatarId || validLocalAvatar,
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
  const mode: CommunityDisplayMode =
    prefs.displayMode || (prefs.isPublicProfile === false ? "private" : "full_name");
  const setup: ProfileSetupStatus = prefs.profileSetup || "complete";
  const isPublic = mode !== "private" && prefs.isPublicProfile !== false;
  const safePublicName =
    isPublic && setup === "complete"
      ? sanitizeDisplayText(String(prefs.publicName || prefs.displayName || ""), 48)
      : "";

  return setFirestoreDoc(
    "publicProfiles",
    uid,
    {
      uid,
      displayMode: mode,
      profileSetup: setup,
      publicName: safePublicName,
      ...(safePublicName ? { displayName: safePublicName } : {}),
      ...(prefs.publicUsername !== undefined && isPublic
        ? { publicUsername: prefs.publicUsername }
        : { publicUsername: "" }),
      ...(prefs.avatarId ? { avatarId: prefs.avatarId } : {}),
      isPublicProfile: isPublic,
      showActivityPublic: isPublic && prefs.showActivityPublic !== false,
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
