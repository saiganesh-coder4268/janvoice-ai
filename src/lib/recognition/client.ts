import { User as FirebaseUser } from "firebase/auth";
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

export function getEffectiveDemoUid(
  user: { uid: string } | null | undefined,
  firebaseUser: FirebaseUser | null | undefined,
  isDemo: boolean
): string | undefined {
  if (!user || firebaseUser) return undefined;
  if (isDemo || user.uid.startsWith("demo_")) return user.uid;
  return undefined;
}

export function emitRecognitionRefresh() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(RECOGNITION_EVENT_NAME));
  }
}

export function subscribeRecognitionRefresh(listener: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(RECOGNITION_EVENT_NAME, listener);
  return () => window.removeEventListener(RECOGNITION_EVENT_NAME, listener);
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
      // Ignore token refresh transient errors
    }
  }
  return headers;
}

function getDemoComplaintsFromStorage(): Complaint[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem("janvoice_demo_complaints");
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((c: Complaint) => ({
      ...c,
      imageURLs: Array.isArray(c.imageURLs)
        ? c.imageURLs.map((u) => (typeof u === "string" && u.startsWith("data:") ? "uploaded-photo-data" : u))
        : [],
    }));
  } catch {
    return [];
  }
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

  const headers = await buildAuthHeaders(params.firebaseUser);
  const res = await fetch(`/api/recognition/leaderboard?${sp.toString()}`, {
    method: "GET",
    headers,
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Leaderboard request failed (${res.status})`);
  }
  return (await res.json()) as RecognitionLeaderboardResponse;
}

export async function fetchProfileData(params: {
  uid?: string;
  demoUid?: string;
  firebaseUser?: FirebaseUser | null;
}): Promise<RecognitionProfileResponse> {
  const headers = await buildAuthHeaders(params.firebaseUser);
  const demoComplaints = params.demoUid ? getDemoComplaintsFromStorage() : [];

  if (params.demoUid && demoComplaints.length > 0) {
    const res = await fetch("/api/recognition/profile", {
      method: "POST",
      headers,
      body: JSON.stringify({
        uid: params.uid,
        demoUid: params.demoUid,
        demoComplaints,
      }),
      cache: "no-store",
    });
    if (!res.ok) {
      throw new Error(`Profile request failed (${res.status})`);
    }
    return (await res.json()) as RecognitionProfileResponse;
  }

  const sp = new URLSearchParams();
  if (params.uid) sp.set("uid", params.uid);
  if (params.demoUid) sp.set("demoUid", params.demoUid);

  const res = await fetch(`/api/recognition/profile?${sp.toString()}`, {
    method: "GET",
    headers,
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Profile request failed (${res.status})`);
  }
  return (await res.json()) as RecognitionProfileResponse;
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
