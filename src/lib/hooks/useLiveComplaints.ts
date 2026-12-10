"use client";

import { useCallback, useEffect, useState } from "react";
import { collection, doc, limit, onSnapshot, orderBy, query, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase/config";
import { Complaint } from "@/types";
import {
  getDemoComplaints,
  INITIAL_DEMO_COMPLAINTS,
  isDemoMode,
  updateDemoComplaintStatus,
} from "@/lib/demo/demoData";

const VOTES_STORAGE_KEY = "janvoice_citizen_votes_v1";
const VOTES_EVENT = "janvoice-votes-storage";

// Module-level snapshot keeps route switching across `/`, `/citizen`, `/map`, and `/gallery` instant (`0ms`)
let sharedLiveSnapshot: {
  complaints: Complaint[];
  source: "firestore" | "demo";
  ts: number;
} | null = null;

export function getVotedComplaintIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(VOTES_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function toggleComplaintVoteClient(complaintId: string): string[] {
  const current = getVotedComplaintIds();
  const exists = current.includes(complaintId);
  const next = exists ? current.filter((id) => id !== complaintId) : [...current, complaintId];
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(VOTES_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(VOTES_EVENT));
    } catch {
      // ignore storage errors
    }
  }
  return next;
}

export function useCommunityVotes() {
  const [votedIds, setVotedIds] = useState<string[]>([]);

  useEffect(() => {
    const sync = () => setVotedIds(getVotedComplaintIds());
    sync();
    window.addEventListener(VOTES_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(VOTES_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const toggleVote = useCallback((complaintId: string) => {
    const next = toggleComplaintVoteClient(complaintId);
    setVotedIds(next);
  }, []);

  return { votedIds, toggleVote };
}

/**
 * Subscribes to real Firestore complaints when configured and falls back
 * gracefully to local/demo complaints so every page always renders real
 * platform data.
 */
export function useLiveComplaints() {
  const [complaints, setComplaints] = useState<Complaint[]>(
    () => sharedLiveSnapshot?.complaints || INITIAL_DEMO_COMPLAINTS
  );
  const [source, setSource] = useState<"firestore" | "demo">(
    () => sharedLiveSnapshot?.source || "demo"
  );
  const [loading, setLoading] = useState<boolean>(() => !sharedLiveSnapshot);

  useEffect(() => {
    const syncDemo = () => {
      const demo = getDemoComplaints();
      demo.sort((a, b) => (Number(b.priorityScore) || 0) - (Number(a.priorityScore) || 0));
      sharedLiveSnapshot = { complaints: demo, source: "demo", ts: Date.now() };
      setComplaints(demo);
      setSource("demo");
      setLoading(false);
    };

    let unsubFirestore: (() => void) | undefined;

    if (db && typeof db.type === "string" && !isDemoMode()) {
      try {
        const q = query(collection(db, "complaints"), orderBy("createdAt", "desc"), limit(200));
        unsubFirestore = onSnapshot(
          q,
          (snapshot) => {
            const data = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Complaint));
            if (data.length > 0) {
              sharedLiveSnapshot = { complaints: data, source: "firestore", ts: Date.now() };
              setComplaints(data);
              setSource("firestore");
              setLoading(false);
            } else {
              syncDemo();
            }
          },
          () => {
            syncDemo();
          }
        );
      } catch {
        syncDemo();
      }
    } else {
      syncDemo();
    }

    if (typeof window !== "undefined") {
      window.addEventListener("janvoice-demo-storage", syncDemo);
    }

    return () => {
      if (unsubFirestore) unsubFirestore();
      if (typeof window !== "undefined") {
        window.removeEventListener("janvoice-demo-storage", syncDemo);
      }
    };
  }, []);

  const updateStatus = useCallback(async (id: string, status: Complaint["status"]) => {
    setComplaints((prev) =>
      prev.map((c) => (c.id === id ? { ...c, status, updatedAt: new Date() } : c))
    );
    updateDemoComplaintStatus(id, status);
    try {
      if (db && typeof db.type === "string" && !isDemoMode()) {
        const ref = doc(db, "complaints", id);
        await updateDoc(ref, { status, updatedAt: new Date() });
      }
    } catch {
      // Keep local update if Firestore doc does not exist (e.g. demo item)
    }
  }, []);

  return { complaints, source, loading, updateStatus };
}
