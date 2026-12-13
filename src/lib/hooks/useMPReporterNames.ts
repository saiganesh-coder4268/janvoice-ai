"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/lib/auth/AuthContext";
import { Complaint } from "@/types";

export interface ResolvedReporterInfo {
  name: string;
  avatarId?: string;
}

const AUTHORITY_ROLES = new Set(["mp", "authority", "admin"]);

export function resolveComplaintReporterName(
  complaint: Complaint,
  reportersByUid: Record<string, ResolvedReporterInfo>
): string | null {
  const fromDoc = complaint.authorName?.trim();
  if (fromDoc && fromDoc.length >= 2 && !fromDoc.includes("@")) {
    return fromDoc;
  }
  const uid = complaint.createdBy?.trim();
  if (uid && reportersByUid[uid]?.name) {
    return reportersByUid[uid].name;
  }
  return null;
}

export function useMPReporterNames(complaints: Complaint[]) {
  const { user, firebaseUser } = useAuth();
  const [reportersByUid, setReportersByUid] = useState<Record<string, ResolvedReporterInfo>>({});
  const fetchedUidsRef = useRef<Set<string>>(new Set());

  const candidateUids = useMemo(() => {
    const out = new Set<string>();
    for (const c of complaints) {
      if (c.authorName && c.authorName.trim().length >= 2) continue;
      const uid = c.createdBy?.trim();
      if (!uid) continue;
      out.add(uid);
      if (out.size >= 60) break;
    }
    return Array.from(out);
  }, [complaints]);

  const candidateKey = candidateUids.join("|");

  useEffect(() => {
    if (!user || !AUTHORITY_ROLES.has(user.role) || candidateUids.length === 0) {
      return;
    }

    const toFetch = candidateUids.filter((uid) => !fetchedUidsRef.current.has(uid));
    if (toFetch.length === 0) return;

    let cancelled = false;
    for (const uid of toFetch) {
      fetchedUidsRef.current.add(uid);
    }

    (async () => {
      try {
        const headers: Record<string, string> = { "Content-Type": "application/json" };
        if (firebaseUser) {
          const token = await firebaseUser.getIdToken();
          headers.Authorization = `Bearer ${token}`;
        }
        const res = await fetch("/api/mp/reporters", {
          method: "POST",
          headers,
          body: JSON.stringify({ uids: toFetch }),
        });
        if (!res.ok) return;
        const json = (await res.json()) as {
          reporters?: Record<string, ResolvedReporterInfo>;
        };
        if (cancelled || !json.reporters) return;
        setReportersByUid((prev) => ({ ...prev, ...json.reporters }));
      } catch {
        // Non-fatal; fallback leaves unresolved reporters cleanly omitted
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user, firebaseUser, candidateKey, candidateUids]);

  return reportersByUid;
}
