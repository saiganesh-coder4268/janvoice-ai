"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { collection, onSnapshot, orderBy, query } from "firebase/firestore";
import { db } from "@/lib/firebase/config";
import { useAuth } from "@/lib/auth/AuthContext";
import { AppNotification, Complaint } from "@/types";
import {
  getDemoComplaints,
  isDemoMode,
  updateDemoComplaintStatus,
} from "@/lib/demo/demoData";
import {
  deduplicateComplaints,
  isEligibleLiveComplaint,
} from "@/lib/complaints/stats";
import {
  DEMO_NOTIFICATIONS_EVENT,
  getDemoNotificationsClient,
  markDemoNotificationsReadClient,
  pushDemoNotificationClient,
} from "@/lib/notifications/store";
import { emitRecognitionRefresh } from "@/lib/recognition/client";

const DEMO_VOTES_STORAGE_PREFIX = "janvoice_citizen_votes_v2::";
const VOTES_EVENT = "janvoice-votes-storage";

interface SharedComplaintsState {
  complaints: Complaint[];
  rawComplaints: Complaint[];
  source: "firestore" | "demo";
  loading: boolean;
}

let moduleState: SharedComplaintsState = {
  complaints: [],
  rawComplaints: [],
  source: isDemoMode() ? "demo" : "firestore",
  loading: true,
};

const complaintsSubscribers = new Set<(next: SharedComplaintsState) => void>();
let firestoreUnsub: (() => void) | null = null;
let demoListenerAttached = false;

function broadcastComplaintsState(next: SharedComplaintsState) {
  moduleState = next;
  for (const listener of complaintsSubscribers) {
    listener(next);
  }
}

function loadDemoSnapshot() {
  const demo = deduplicateComplaints(getDemoComplaints()).filter((c) =>
    isEligibleLiveComplaint(c, { allowDemoIds: true })
  );
  demo.sort((a, b) => (Number(b.priorityScore) || 0) - (Number(a.priorityScore) || 0));
  broadcastComplaintsState({
    complaints: demo,
    rawComplaints: demo,
    source: "demo",
    loading: false,
  });
}

function ensureSharedComplaintsSubscription() {
  if (firestoreUnsub || demoListenerAttached) return;

  if (isDemoMode() || !db || typeof db.type !== "string") {
    demoListenerAttached = true;
    loadDemoSnapshot();
    if (typeof window !== "undefined") {
      window.addEventListener("janvoice-demo-storage", loadDemoSnapshot);
    }
    return;
  }

  const fallbackViaRest = () => {
    if (typeof window === "undefined") {
      broadcastComplaintsState({
        complaints: [],
        rawComplaints: [],
        source: "firestore",
        loading: false,
      });
      return;
    }
    fetch("/api/complaints", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { complaints: [] }))
      .then((json: { complaints?: Complaint[] }) => {
        const list = Array.isArray(json.complaints) ? json.complaints : [];
        broadcastComplaintsState({
          complaints: list,
          rawComplaints: list,
          source: "firestore",
          loading: false,
        });
      })
      .catch(() => {
        broadcastComplaintsState({
          complaints: [],
          rawComplaints: [],
          source: "firestore",
          loading: false,
        });
      });
  };

  try {
    const q = query(collection(db, "complaints"), orderBy("createdAt", "desc"));
    firestoreUnsub = onSnapshot(
      q,
      (snapshot) => {
        const raw = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Complaint));
        const cleaned = deduplicateComplaints(raw).filter((c) =>
          isEligibleLiveComplaint(c, { allowDemoIds: false })
        );
        broadcastComplaintsState({
          complaints: cleaned,
          rawComplaints: raw,
          source: "firestore",
          loading: false,
        });
      },
      () => {
        fallbackViaRest();
      }
    );
  } catch {
    fallbackViaRest();
  }

  if (typeof window !== "undefined") {
    demoListenerAttached = true;
    window.addEventListener("janvoice-demo-storage", () => {
      if (isDemoMode()) loadDemoSnapshot();
    });
  }
}

function maybeTeardownSharedSubscription() {
  if (complaintsSubscribers.size > 0) return;
  if (firestoreUnsub) {
    firestoreUnsub();
    firestoreUnsub = null;
  }
  if (demoListenerAttached && typeof window !== "undefined") {
    window.removeEventListener("janvoice-demo-storage", loadDemoSnapshot);
    demoListenerAttached = false;
  }
}

export function injectComplaintIntoLiveCache(complaint: Complaint) {
  const deduped = deduplicateComplaints([complaint, ...moduleState.complaints]);
  broadcastComplaintsState({
    ...moduleState,
    complaints: deduped,
    loading: false,
  });
}

/**
 * Shared singleton subscription to real database complaints (or explicit Demo sandbox when enabled).
 * Eliminates duplicate Firestore onSnapshot listeners across navbar, drawers, maps, and pages.
 */
export function useLiveComplaints() {
  const [state, setState] = useState<SharedComplaintsState>(moduleState);

  useEffect(() => {
    let active = true;
    complaintsSubscribers.add(setState);
    ensureSharedComplaintsSubscription();
    // Sync immediate snapshot asynchronously after registering
    Promise.resolve().then(() => {
      if (active) setState(moduleState);
    });

    return () => {
      active = false;
      complaintsSubscribers.delete(setState);
      maybeTeardownSharedSubscription();
    };
  }, []);

  const { user, firebaseUser } = useAuth();

  const updateStatus = useCallback(
    async (
      id: string,
      status: Complaint["status"],
      extra?: { authorityNote?: string; resolvedImageURLs?: string[] }
    ) => {
      const prevComplaints = moduleState.complaints;
      const target = prevComplaints.find((c) => c.id === id);

      broadcastComplaintsState({
        ...moduleState,
        complaints: prevComplaints.map((c) =>
          c.id === id ? { ...c, status, updatedAt: new Date() } : c
        ),
      });

      if (isDemoMode()) {
        updateDemoComplaintStatus(id, status);
        if (target?.createdBy && target.status !== status) {
          pushDemoNotificationClient({
            eventKey: `${target.createdBy}__status__${id}__${status}`,
            recipientUid: target.createdBy,
            type: extra?.authorityNote ? "authority_update" : "status_change",
            title: `Status updated: ${status.replace("_", " ")}`,
            message: extra?.authorityNote
              ? `${target.title} — "${extra.authorityNote}"`
              : `Your report "${target.title}" moved to ${status.replace("_", " ")}.`,
            complaintId: id,
            actorUid: user?.uid || "demo_mp_vizag",
          });
        }
        return { ok: true };
      }

      try {
        const token = firebaseUser ? await firebaseUser.getIdToken() : null;
        if (!token) {
          broadcastComplaintsState({ ...moduleState, complaints: prevComplaints });
          return { ok: false, error: "Sign in as an authorized MP/officer to update status." };
        }
        const res = await fetch("/api/complaints/status", {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            complaintId: id,
            status,
            authorityNote: extra?.authorityNote,
            resolvedImageURLs: extra?.resolvedImageURLs,
          }),
        });
        if (!res.ok) {
          broadcastComplaintsState({ ...moduleState, complaints: prevComplaints });
          const json = (await res.json().catch(() => ({}))) as { error?: string };
          return { ok: false, error: json.error || "Status update rejected." };
        }
        emitRecognitionRefresh();
        return { ok: true };
      } catch {
        broadcastComplaintsState({ ...moduleState, complaints: prevComplaints });
        return { ok: false, error: "Network error updating complaint status." };
      }
    },
    [firebaseUser, user?.uid]
  );

  return {
    complaints: state.complaints,
    source: state.source,
    loading: state.loading,
    updateStatus,
  };
}

// =========================================================================
// Shared Community Votes (Real Firestore `communityVotes` + scoped Demo)
// =========================================================================

export function getVotedComplaintIds(uid?: string | null): string[] {
  if (typeof window === "undefined" || !uid) return [];
  try {
    const raw = window.localStorage.getItem(`${DEMO_VOTES_STORAGE_PREFIX}${uid}`);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function useCommunityVotes() {
  const { user, firebaseUser, isDemo } = useAuth();
  const [votedIds, setVotedIds] = useState<string[]>([]);
  const [voteCounts, setVoteCounts] = useState<Record<string, number>>({});
  const [pendingIds, setPendingIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const inFlightVotesRef = useRef<Set<string>>(new Set());

  const uid = user?.uid || null;
  const isDemoSession = isDemo || isDemoMode() || Boolean(uid?.startsWith("demo_"));

  useEffect(() => {
    if (isDemoSession || !db || typeof db.type !== "string" || isDemoMode()) {
      const syncDemoVotes = () => {
        const list = getVotedComplaintIds(uid);
        setVotedIds(list);
        const counts: Record<string, number> = {};
        for (const cid of list) {
          counts[cid] = (counts[cid] || 0) + 1;
        }
        setVoteCounts(counts);
      };
      syncDemoVotes();
      window.addEventListener(VOTES_EVENT, syncDemoVotes);
      window.addEventListener("storage", syncDemoVotes);
      return () => {
        window.removeEventListener(VOTES_EVENT, syncDemoVotes);
        window.removeEventListener("storage", syncDemoVotes);
      };
    }

    const q = query(collection(db, "communityVotes"));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const userVoted: string[] = [];
        const counts: Record<string, number> = {};
        for (const d of snap.docs) {
          const data = d.data() as {
            complaintId?: string;
            userId?: string;
            vote?: string;
          };
          if (!data.complaintId || data.vote !== "yes") continue;
          counts[data.complaintId] = (counts[data.complaintId] || 0) + 1;
          if (uid && data.userId === uid) {
            userVoted.push(data.complaintId);
          }
        }
        setVotedIds(userVoted);
        setVoteCounts(counts);
      },
      () => {
        setVotedIds([]);
        setVoteCounts({});
      }
    );

    return () => unsub();
  }, [uid, isDemoSession]);

  const toggleVote = useCallback(
    async (complaintId: string) => {
      if (inFlightVotesRef.current.has(complaintId)) {
        return { ok: false, error: "Request already in progress." };
      }

      setError(null);
      if (!uid) {
        setError("Please sign in to support an issue.");
        return { ok: false, error: "Sign in required." };
      }

      if (isDemoSession && isDemoMode()) {
        const current = getVotedComplaintIds(uid);
        const exists = current.includes(complaintId);
        const next = exists
          ? current.filter((id) => id !== complaintId)
          : [...current, complaintId];
        window.localStorage.setItem(`${DEMO_VOTES_STORAGE_PREFIX}${uid}`, JSON.stringify(next));
        window.dispatchEvent(new Event(VOTES_EVENT));
        setVotedIds(next);
        return { ok: true, supported: !exists };
      }

      if (!firebaseUser) {
        setError("Sign in with a verified account to record community support.");
        return { ok: false, error: "Verified sign-in required." };
      }

      inFlightVotesRef.current.add(complaintId);
      setPendingIds((prev) => (prev.includes(complaintId) ? prev : [...prev, complaintId]));

      const prevVoted = votedIds;
      const wasVoted = prevVoted.includes(complaintId);
      setVotedIds(
        wasVoted ? prevVoted.filter((id) => id !== complaintId) : [...prevVoted, complaintId]
      );
      setVoteCounts((prev) => ({
        ...prev,
        [complaintId]: Math.max(0, (prev[complaintId] || 0) + (wasVoted ? -1 : 1)),
      }));

      try {
        const token = await firebaseUser.getIdToken();
        const res = await fetch("/api/complaints/support", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ complaintId }),
        });
        if (!res.ok) {
          const j = (await res.json().catch(() => ({}))) as { error?: string };
          if (res.status === 401 || res.status === 403) {
            throw new Error(j.error || "Sign in required to confirm this issue.");
          }
          if (res.status === 429) {
            throw new Error(j.error || "Too many requests. Please wait a moment and retry.");
          }
          if (res.status >= 500) {
            throw new Error(j.error || "Server error while saving support. Please retry.");
          }
          throw new Error(j.error || "Support update failed.");
        }
        emitRecognitionRefresh();
        return { ok: true, supported: !wasVoted };
      } catch (err) {
        setVotedIds(prevVoted);
        setVoteCounts((prev) => ({
          ...prev,
          [complaintId]: Math.max(0, (prev[complaintId] || 0) + (wasVoted ? 1 : -1)),
        }));
        const msg =
          typeof navigator !== "undefined" && !navigator.onLine
            ? "Offline. Reconnect and retry."
            : err instanceof Error
            ? err.message
            : "Could not record support.";
        setError(msg);
        return { ok: false, error: msg };
      } finally {
        inFlightVotesRef.current.delete(complaintId);
        setPendingIds((prev) => prev.filter((id) => id !== complaintId));
      }
    },
    [uid, isDemoSession, firebaseUser, votedIds]
  );

  return { votedIds, voteCounts, pendingIds, toggleVote, voteError: error };
}

// =========================================================================
// Genuine Event-Driven User Notifications
// =========================================================================

export function useUserNotifications() {
  const { user, firebaseUser, isDemo } = useAuth();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const uid = user?.uid || null;
  const isDemoSession = isDemo || isDemoMode() || Boolean(uid?.startsWith("demo_"));

  const refresh = useCallback(async () => {
    if (!uid) {
      setNotifications([]);
      setLoading(false);
      return;
    }

    if (isDemoSession && isDemoMode()) {
      setNotifications(getDemoNotificationsClient(uid));
      setLoading(false);
      return;
    }

    if (!firebaseUser) {
      setNotifications([]);
      setLoading(false);
      return;
    }

    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch("/api/notifications", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (!res.ok) {
        setNotifications([]);
      } else {
        const json = (await res.json()) as { notifications?: AppNotification[] };
        setNotifications(Array.isArray(json.notifications) ? json.notifications : []);
      }
    } catch {
      setNotifications([]);
    } finally {
      setLoading(false);
    }
  }, [uid, isDemoSession, firebaseUser]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!active) return;
      await refresh();
    };
    void load();

    if (isDemoSession && isDemoMode() && typeof window !== "undefined") {
      window.addEventListener(DEMO_NOTIFICATIONS_EVENT, refresh);
      return () => {
        active = false;
        window.removeEventListener(DEMO_NOTIFICATIONS_EVENT, refresh);
      };
    }

    return () => {
      active = false;
    };
  }, [refresh, isDemoSession]);

  const markRead = useCallback(
    async (notificationId: string) => {
      if (!uid) return;
      setNotifications((prev) =>
        prev.map((n) => (n.id === notificationId ? { ...n, read: true } : n))
      );
      if (isDemoSession && isDemoMode()) {
        markDemoNotificationsReadClient(uid, [notificationId]);
        return;
      }
      if (!firebaseUser) return;
      const token = await firebaseUser.getIdToken();
      await fetch("/api/notifications", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ notificationId }),
      }).catch(() => {});
    },
    [uid, isDemoSession, firebaseUser]
  );

  const markAllRead = useCallback(async () => {
    if (!uid) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    if (isDemoSession && isDemoMode()) {
      markDemoNotificationsReadClient(uid);
      return;
    }
    if (!firebaseUser) return;
    const token = await firebaseUser.getIdToken();
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ markAllRead: true }),
    }).catch(() => {});
  }, [uid, isDemoSession, firebaseUser]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  return {
    notifications,
    unreadCount,
    loading,
    refresh,
    markRead,
    markAllRead,
  };
}
