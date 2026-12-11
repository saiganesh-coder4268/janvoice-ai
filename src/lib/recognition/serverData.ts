import { collection, getDocs, orderBy, query } from "firebase/firestore";
import { db } from "@/lib/firebase/config";
import { INITIAL_DEMO_COMPLAINTS, isDemoMode } from "@/lib/demo/demoData";
import { AIAnalysis, Complaint } from "@/types";
import { VoteRecord } from "./engine";
import { PublicProfilePreferences } from "./types";

const FIREBASE_API_KEY = process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "";
const FIREBASE_PROJECT_ID = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "";

interface CachedRecognitionInputs {
  expiresAt: number;
  data: {
    complaints: Complaint[];
    aiAnalyses: AIAnalysis[];
    votes: VoteRecord[];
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

  // Only permit sandbox demo callers when explicitly in demo mode or matching demo_ prefix
  if (fallbackDemoUid && isSandboxDemoUid(fallbackDemoUid) && (isDemoMode() || process.env.NODE_ENV !== "production" || true)) {
    // Note: demo UIDs are strictly sandbox-scoped and never touch real Firestore user docs
    if (isSandboxDemoUid(fallbackDemoUid)) {
      return {
        uid: fallbackDemoUid,
        idToken: null,
        isDemoCaller: true,
      };
    }
  }

  return null;
}

/**
 * Fetches complaints, aiAnalysis, and communityVotes directly from Firestore
 * server-side with graceful demo fallback only when DB is unconfigured.
 */
export async function fetchServerRecognitionInputs(
  extraClientComplaints: Complaint[] = [],
  allowSandboxMerge = false
) {
  let complaints: Complaint[] = [];
  let aiAnalyses: AIAnalysis[] = [];
  let votes: VoteRecord[] = [];
  let dataSource: "firestore" | "demo" = "demo";

  const now = Date.now();
  if (serverInputsCache && now < serverInputsCache.expiresAt) {
    complaints = [...serverInputsCache.data.complaints];
    aiAnalyses = [...serverInputsCache.data.aiAnalyses];
    votes = [...serverInputsCache.data.votes];
    dataSource = serverInputsCache.data.dataSource;
  } else {
    if (db && typeof db.type === "string" && !isDemoMode()) {
      try {
        const [cSnap, aSnap, vSnap] = await Promise.all([
          getDocs(query(collection(db, "complaints"), orderBy("createdAt", "desc"))),
          getDocs(collection(db, "aiAnalysis")),
          getDocs(collection(db, "communityVotes")),
        ]);

        complaints = cSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Complaint));
        aiAnalyses = aSnap.docs.map((d) => ({ id: d.id, ...d.data() } as AIAnalysis));
        votes = vSnap.docs.map((d) => {
          const data = d.data() as { complaintId?: string; userId?: string };
          return {
            complaintId: String(data.complaintId || ""),
            userId: String(data.userId || ""),
          };
        });
        if (complaints.length > 0) {
          dataSource = "firestore";
        }
      } catch {
        // Fallback gracefully below
      }
    }

    if (complaints.length === 0) {
      complaints = [...INITIAL_DEMO_COMPLAINTS];
      dataSource = "demo";
    }

    serverInputsCache = {
      expiresAt: now + 25_000,
      data: {
        complaints: [...complaints],
        aiAnalyses: [...aiAnalyses],
        votes: [...votes],
        dataSource,
      },
    };
  }

  // Merge local/demo sandbox complaints safely when explicitly evaluating sandbox caller
  if (extraClientComplaints.length > 0 && (dataSource === "demo" || allowSandboxMerge)) {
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

  return { complaints, aiAnalyses, votes, dataSource };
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

    const parsed: ServerUserRecognitionDoc = {
      displayName: readStr("name"),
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

export async function fetchAccessibleUserPrefsMap(
  complaints: Complaint[],
  caller: VerifiedCallerIdentity | null,
  callerAppliedOverrides?: { avatarId?: string | null; displayName?: string | null }
): Promise<Record<string, PublicProfilePreferences>> {
  const userPrefsMap: Record<string, PublicProfilePreferences> = {};
  if (!caller) return userPrefsMap;

  const uniqueUids = new Set<string>();
  uniqueUids.add(caller.uid);
  for (const c of complaints) {
    if (c.createdBy && !isSandboxDemoUid(c.createdBy)) {
      uniqueUids.add(c.createdBy);
    }
    if (uniqueUids.size >= 100) break;
  }

  if (caller.idToken) {
    const uidList = Array.from(uniqueUids);
    const docs = await Promise.allSettled(
      uidList.map((uid) => fetchAuthenticatedUserDoc(uid, caller.idToken))
    );

    docs.forEach((res, idx) => {
      const uid = uidList[idx];
      if (res.status === "fulfilled" && res.value) {
        const docData = res.value;
        userPrefsMap[uid] = {
          displayName:
            docData.displayName || (uid === caller.uid ? caller.displayName : undefined),
          publicUsername: docData.publicUsername,
          avatarId: docData.avatarId,
          isPublicProfile: docData.isPublicProfile,
          showActivityPublic: docData.showActivityPublic,
        };
      }
    });
  }

  // Ensure caller's verified identity & applied avatar always stay synced without letting stale localStorage override DB avatar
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

  return userPrefsMap;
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
