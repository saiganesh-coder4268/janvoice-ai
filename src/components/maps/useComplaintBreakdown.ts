"use client";

import { useCallback, useEffect, useState } from "react";
import { isDemoMode } from "@/lib/demo/demoData";
import { AIAnalysis } from "@/types";

export type PriorityBreakdownFactors = AIAnalysis["priorityBreakdown"];

export interface BreakdownState {
  status: "idle" | "loading" | "ready" | "missing" | "error";
  breakdown: PriorityBreakdownFactors | null;
  errorMessage: string | null;
  retry: () => void;
}

type CachedBreakdownEntry =
  | { status: "ready"; breakdown: PriorityBreakdownFactors }
  | { status: "missing" };

const breakdownCache = new Map<string, CachedBreakdownEntry>();
const inFlightRequests = new Map<string, Promise<CachedBreakdownEntry>>();

const FACTOR_KEYS: Array<keyof PriorityBreakdownFactors> = [
  "frequency",
  "severity",
  "infrastructure",
  "wardPopulationTier",
  "recurrence",
];

function parseFirestoreNum(field: unknown): number | null {
  if (!field || typeof field !== "object") return null;
  const f = field as { integerValue?: string | number; doubleValue?: string | number };
  if (f.integerValue !== undefined) {
    const n = Number(f.integerValue);
    return Number.isFinite(n) ? n : null;
  }
  if (f.doubleValue !== undefined) {
    const n = Number(f.doubleValue);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function normalizeBreakdown(
  rawFields: Record<string, unknown> | undefined,
  complaintPriorityScore: number
): CachedBreakdownEntry {
  if (!rawFields || typeof rawFields !== "object") {
    return { status: "missing" };
  }

  let hasAnyKey = false;
  let sum = 0;
  const parsed: PriorityBreakdownFactors = {
    frequency: 0,
    severity: 0,
    infrastructure: 0,
    wardPopulationTier: 0,
    recurrence: 0,
  };

  for (const key of FACTOR_KEYS) {
    const n = parseFirestoreNum(rawFields[key]);
    if (n !== null) {
      hasAnyKey = true;
      parsed[key] = n;
      sum += n;
    }
  }

  if (!hasAnyKey) return { status: "missing" };
  // Guard against unpopulated placeholder rows (e.g. all zeros on high-score legacy docs)
  if (complaintPriorityScore > 0 && sum <= 0) {
    return { status: "missing" };
  }

  return { status: "ready", breakdown: parsed };
}

async function fetchAiAnalysisBreakdown(
  complaintId: string,
  complaintPriorityScore: number
): Promise<CachedBreakdownEntry> {
  const existingPromise = inFlightRequests.get(complaintId);
  if (existingPromise) return existingPromise;

  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim();
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim();

  if (!projectId || !apiKey || isDemoMode()) {
    const res: CachedBreakdownEntry = { status: "missing" };
    breakdownCache.set(complaintId, res);
    return res;
  }

  const run = (async (): Promise<CachedBreakdownEntry> => {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/(default)/documents/aiAnalysis/${encodeURIComponent(complaintId)}?key=${encodeURIComponent(
      apiKey
    )}`;
    const response = await fetch(url, { cache: "no-store" });
    if (response.status === 404) {
      const missing: CachedBreakdownEntry = { status: "missing" };
      breakdownCache.set(complaintId, missing);
      return missing;
    }
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const json = (await response.json()) as {
      fields?: {
        priorityBreakdown?: {
          mapValue?: {
            fields?: Record<string, unknown>;
          };
        };
      };
    };
    const fields = json?.fields?.priorityBreakdown?.mapValue?.fields;
    const normalized = normalizeBreakdown(fields, complaintPriorityScore);
    breakdownCache.set(complaintId, normalized);
    return normalized;
  })();

  inFlightRequests.set(complaintId, run);
  try {
    return await run;
  } finally {
    inFlightRequests.delete(complaintId);
  }
}

/**
 * Fetches advisory `priorityBreakdown` metrics from Firestore `aiAnalysis/{complaintId}`
 * cleanly once per complaint ID with deduplication and never fabricates missing factors.
 */
export function useComplaintBreakdown(
  complaintId: string | undefined,
  priorityScore: number
): BreakdownState {
  const [asyncState, setAsyncState] = useState<{
    id: string;
    nonce: number;
    status: BreakdownState["status"];
    breakdown: PriorityBreakdownFactors | null;
    errorMessage: string | null;
  }>({
    id: "",
    nonce: -1,
    status: "idle",
    breakdown: null,
    errorMessage: null,
  });

  const [retryNonce, setRetryNonce] = useState(0);

  const retry = useCallback(() => {
    if (complaintId) {
      breakdownCache.delete(complaintId);
      setRetryNonce((n) => n + 1);
    }
  }, [complaintId]);

  const cached = complaintId ? breakdownCache.get(complaintId) : undefined;

  useEffect(() => {
    if (!complaintId || cached) return;

    let cancelled = false;
    fetchAiAnalysisBreakdown(complaintId, priorityScore)
      .then((res) => {
        if (cancelled) return;
        setAsyncState({
          id: complaintId,
          nonce: retryNonce,
          status: res.status,
          breakdown: res.status === "ready" ? res.breakdown : null,
          errorMessage: null,
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setAsyncState({
          id: complaintId,
          nonce: retryNonce,
          status: "error",
          breakdown: null,
          errorMessage: err instanceof Error ? err.message : "Failed to load",
        });
      });

    return () => {
      cancelled = true;
    };
  }, [complaintId, priorityScore, cached, retryNonce]);

  if (!complaintId) {
    return { status: "missing", breakdown: null, errorMessage: null, retry };
  }

  if (cached) {
    return {
      status: cached.status,
      breakdown: cached.status === "ready" ? cached.breakdown : null,
      errorMessage: null,
      retry,
    };
  }

  if (asyncState.id === complaintId && asyncState.nonce === retryNonce) {
    return {
      status: asyncState.status,
      breakdown: asyncState.breakdown,
      errorMessage: asyncState.errorMessage,
      retry,
    };
  }

  return { status: "loading", breakdown: null, errorMessage: null, retry };
}
