import { User as FirebaseUser } from "firebase/auth";
import { getDemoComplaints, isDemoMode } from "@/lib/demo/demoData";
import { Complaint } from "@/types";
import {
  EarnedAchievement,
  PublicProfilePreferences,
  RecognitionLeaderboardResponse,
  RecognitionProfileResponse,
} from "./types";

export interface EvaluateRecognitionResult {
  ruleVersion: string;
  dataSource: "firestore" | "demo";
  uid: string;
  score: number;
  level: string;
  rank: number | null;
  earnedBadges: EarnedAchievement[];
  newlyAwardedForPresentation: EarnedAchievement[];
  presentedAchievementIds?: string[];
  persistedToFirestore: boolean;
}

const RECOGNITION_EVENT_NAME = "janvoice:recognition-refresh";

// Fast client SWR cache for instant route switching without waiting spinners
const leaderboardClientCache = new Map<string, { ts: number; data: RecognitionLeaderboardResponse }>();
const profileClientCache = new Map<string, { ts: number; data: RecognitionProfileResponse }>();

export function invalidateClientRecognitionCache() {
  leaderboardClientCache.clear();
  profileClientCache.clear();
}

export function getEffectiveDemoUid(
  user: { uid: string } | null | undefined,
  firebaseUser: FirebaseUser | null | undefined,
  isDemo: boolean
): string | undefined {
  if (!user || firebaseUser) return undefined;
  if (isDemo || user.uid.startsWith("demo_")) return user.uid;
  return undefined;
}

function getLocalAppliedProfileHints(expectedUid?: string): { avatarId?: string; demoName?: string } {
  if (typeof window === "undefined" || !expectedUid) return {};
  try {
    let avatarId: string | undefined;
    let demoName: string | undefined;
    const uiRaw = window.localStorage.getItem("janvoice_ui_settings");
    if (uiRaw) {
      const uiParsed = JSON.parse(uiRaw);
      const ownerUid = uiParsed?.state?.avatarOwnerUid;
      const savedAvatar = uiParsed?.state?.selectedAvatarId;
      if (
        typeof savedAvatar === "string" &&
        savedAvatar.startsWith("game-avatar-") &&
        (ownerUid === expectedUid || (!ownerUid && savedAvatar !== "game-avatar-01"))
      ) {
        avatarId = savedAvatar;
      }
    }
    const demoRaw = window.localStorage.getItem("janvoice_demo_logged_in_user");
    if (demoRaw) {
      const demoParsed = JSON.parse(demoRaw);
      if (typeof demoParsed?.avatarId === "string") avatarId = demoParsed.avatarId;
      if (typeof demoParsed?.name === "string") demoName = demoParsed.name;
    }
    return { avatarId, demoName };
  } catch {
    return {};
  }
}

export function emitRecognitionRefresh() {
  invalidateClientRecognitionCache();
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(RECOGNITION_EVENT_NAME));
  }
}

export function subscribeRecognitionRefresh(listener: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(RECOGNITION_EVENT_NAME, listener);
  window.addEventListener("janvoice-demo-storage", listener);
  return () => {
    window.removeEventListener(RECOGNITION_EVENT_NAME, listener);
    window.removeEventListener("janvoice-demo-storage", listener);
  };
}

async function buildAuthHeaders(firebaseUser?: FirebaseUser | null): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (firebaseUser) {
    try {
      const token = await firebaseUser.getIdToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    } catch {
      // Ignore transient token refresh issues
    }
  }
  return headers;
}

function getDemoComplaintsFromStorage(): Complaint[] {
  if (typeof window === "undefined") return [];
  try {
    const stored = getDemoComplaints();
    return stored.map((c: Complaint) => ({
      ...c,
      imageURLs: Array.isArray(c.imageURLs)
        ? c.imageURLs.map((u) => (typeof u === "string" && u.startsWith("data:") ? "uploaded-photo-data" : u))
        : [],
    }));
  } catch {
    return [];
  }
}

export function getCachedLeaderboardSnapshot(params: {
  scope?: "overall" | "ward";
  ward?: string;
  window?: "all" | "month" | "week";
  viewerUid?: string | null;
}): RecognitionLeaderboardResponse | null {
  const viewerKey = params.viewerUid || "anon";
  const key = `${viewerKey}|${params.scope || "overall"}|${params.ward || ""}|${params.window || "all"}`;
  const hit = leaderboardClientCache.get(key);
  return hit && Date.now() - hit.ts < 60_000 ? hit.data : null;
}

export function prewarmLeaderboardData() {
  if (typeof window === "undefined") return;
  if (leaderboardClientCache.has("anon|overall||all")) return;
  void fetchLeaderboardData({ scope: "overall", window: "all" }).catch(() => {});
}

export async function fetchLeaderboardData(params: {
  scope?: "overall" | "ward";
  ward?: string;
  window?: "all" | "month" | "week";
  demoUid?: string;
  firebaseUser?: FirebaseUser | null;
}): Promise<RecognitionLeaderboardResponse> {
  const sp = new URLSearchParams();
  if (params.scope) sp.set("scope", params.scope);
  if (params.ward) sp.set("ward", params.ward);
  if (params.window) sp.set("window", params.window);
  if (params.demoUid) sp.set("demoUid", params.demoUid);

  const viewerHintUid = params.firebaseUser?.uid || params.demoUid;
  const hints = getLocalAppliedProfileHints(viewerHintUid);
  if ((params.firebaseUser || params.demoUid) && hints.avatarId) {
    sp.set("avatarId", hints.avatarId);
  }
  if (params.demoUid && hints.demoName) sp.set("demoName", hints.demoName);

  const headers = await buildAuthHeaders(params.firebaseUser);
  const demoComplaints = params.demoUid && isDemoMode() ? getDemoComplaintsFromStorage() : [];

  const res =
    params.demoUid && isDemoMode() && demoComplaints.length > 0
      ? await fetch("/api/recognition/leaderboard", {
          method: "POST",
          headers,
          body: JSON.stringify({
            scope: params.scope,
            ward: params.ward,
            window: params.window,
            demoUid: params.demoUid,
            demoComplaints,
            avatarId: hints.avatarId,
            demoName: hints.demoName,
          }),
          cache: "no-store",
        })
      : await fetch(`/api/recognition/leaderboard?${sp.toString()}`, {
          method: "GET",
          headers,
          cache: "no-store",
        });
  if (!res.ok) {
    throw new Error(`Leaderboard request failed (${res.status})`);
  }
  const data = (await res.json()) as RecognitionLeaderboardResponse;
  const viewerKey = params.firebaseUser?.uid || params.demoUid || "anon";
  const cacheKey = `${viewerKey}|${params.scope || "overall"}|${params.ward || ""}|${params.window || "all"}`;
  leaderboardClientCache.set(cacheKey, { ts: Date.now(), data });
  return data;
}

export async function fetchProfileData(params: {
  uid?: string;
  demoUid?: string;
  firebaseUser?: FirebaseUser | null;
}): Promise<RecognitionProfileResponse> {
  const headers = await buildAuthHeaders(params.firebaseUser);
  const demoComplaints =
    params.demoUid && isDemoMode() ? getDemoComplaintsFromStorage() : [];
  const hints = isDemoMode()
    ? getLocalAppliedProfileHints(params.firebaseUser?.uid || params.demoUid)
    : {};

  if (params.demoUid && isDemoMode() && demoComplaints.length > 0) {
    const res = await fetch("/api/recognition/profile", {
      method: "POST",
      headers,
      body: JSON.stringify({
        uid: params.uid,
        demoUid: params.demoUid,
        demoComplaints,
        avatarId: hints.avatarId,
        demoName: hints.demoName,
      }),
      cache: "no-store",
    });
    if (!res.ok) {
      throw new Error(`Profile request failed (${res.status})`);
    }
    const data = (await res.json()) as RecognitionProfileResponse;
    if (params.uid) profileClientCache.set(params.uid, { ts: Date.now(), data });
    return data;
  }

  const sp = new URLSearchParams();
  if (params.uid) sp.set("uid", params.uid);
  if (params.demoUid) sp.set("demoUid", params.demoUid);
  if (hints.avatarId) sp.set("avatarId", hints.avatarId);
  if (params.demoUid && hints.demoName) sp.set("demoName", hints.demoName);

  const res = await fetch(`/api/recognition/profile?${sp.toString()}`, {
    method: "GET",
    headers,
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Profile request failed (${res.status})`);
  }
  const data = (await res.json()) as RecognitionProfileResponse;
  if (params.uid) profileClientCache.set(params.uid, { ts: Date.now(), data });
  return data;
}

export async function evaluateRecognitionClient(params: {
  firebaseUser?: FirebaseUser | null;
  demoUid?: string;
}): Promise<EvaluateRecognitionResult> {
  const headers = await buildAuthHeaders(params.firebaseUser);
  const res = await fetch("/api/recognition/evaluate", {
    method: "POST",
    headers,
    body: JSON.stringify({
      action: "evaluate",
      demoUid: params.demoUid,
      demoComplaints: params.demoUid ? getDemoComplaintsFromStorage() : undefined,
    }),
  });
  if (!res.ok) {
    throw new Error(`Evaluation failed (${res.status})`);
  }
  return (await res.json()) as EvaluateRecognitionResult;
}

export async function markAchievementsPresentedClient(params: {
  awardIds: string[];
  firebaseUser?: FirebaseUser | null;
  demoUid?: string;
}) {
  const headers = await buildAuthHeaders(params.firebaseUser);
  const res = await fetch("/api/recognition/evaluate", {
    method: "POST",
    headers,
    body: JSON.stringify({
      action: "mark_presented",
      awardIds: params.awardIds,
      demoUid: params.demoUid,
    }),
  });
  return res.ok;
}

export async function patchProfilePreferencesClient(params: {
  patch: PublicProfilePreferences;
  firebaseUser?: FirebaseUser | null;
  demoUid?: string;
}) {
  const headers = await buildAuthHeaders(params.firebaseUser);
  const res = await fetch("/api/recognition/profile", {
    method: "PATCH",
    headers,
    body: JSON.stringify({
      ...params.patch,
      demoUid: params.demoUid,
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Profile update failed" }));
    throw new Error(err.error || `Profile update failed (${res.status})`);
  }
  emitRecognitionRefresh();
  return res.json();
}

export async function toggleContributorAppreciationClient(params: {
  targetUid: string;
  firebaseUser?: FirebaseUser | null;
  demoUid?: string;
}): Promise<{ ok: boolean; appreciated: boolean; appreciationCount: number }> {
  const headers = await buildAuthHeaders(params.firebaseUser);
  const res = await fetch("/api/recognition/appreciate", {
    method: "POST",
    headers,
    body: JSON.stringify({
      targetUid: params.targetUid,
      demoUid: params.demoUid,
    }),
  });
  const payload = await res.json().catch(() => ({ error: "Unable to record appreciation" }));
  if (!res.ok) {
    throw new Error(payload.error || `Appreciation request failed (${res.status})`);
  }
  emitRecognitionRefresh();
  return payload as { ok: boolean; appreciated: boolean; appreciationCount: number };
}
