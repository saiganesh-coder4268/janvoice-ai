"use client";

import { useEffect, useState, type RefObject } from "react";

const DEFAULT_PUBLIC_MAP_ID = "DEMO_PUBLIC_MAP_ID";

export function getGoogleMapsApiKey(): string {
  return (process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "").trim();
}

export function getGoogleMapId(isDark: boolean): string {
  if (isDark) {
    return (process.env.NEXT_PUBLIC_GOOGLE_MAP_ID || DEFAULT_PUBLIC_MAP_ID).trim();
  }
  return DEFAULT_PUBLIC_MAP_ID;
}

export type MapFailureReason = "missing_key" | "auth_failure" | "error_overlay" | "runtime_error" | null;

/**
 * Watches a Google Map container for API key / RefererNotAllowedMapError / quota failures
 * (`window.gm_authFailure` or `.gm-err-container` overlay) and cleanly activates the interactive
 * fallback view for that route instead of leaving Google's broken white screen.
 */
export function useGoogleMapsFailureGuard(
  containerRef: RefObject<HTMLElement | null>,
  routeKey: string
): {
  failedReason: MapFailureReason;
  markRuntimeFailure: () => void;
} {
  const apiKey = getGoogleMapsApiKey();
  const [detectedReason, setDetectedReason] = useState<{
    key: string;
    reason: MapFailureReason;
  } | null>(null);

  useEffect(() => {
    if (!apiKey || typeof window === "undefined") return;

    const triggerFail = (reason: MapFailureReason) => {
      setDetectedReason((prev) =>
        prev?.key === routeKey && prev.reason ? prev : { key: routeKey, reason }
      );
    };

    const win = window as Window & { gm_authFailure?: () => void };
    const prevAuthFailure = win.gm_authFailure;
    win.gm_authFailure = () => {
      triggerFail("auth_failure");
      if (typeof prevAuthFailure === "function" && prevAuthFailure !== win.gm_authFailure) {
        try {
          prevAuthFailure();
        } catch {}
      }
    };

    const checkOverlay = () => {
      const root = containerRef.current;
      if (!root) return false;
      if (root.querySelector(".gm-err-container, .gm-err-title, .gm-err-message")) {
        triggerFail("error_overlay");
        return true;
      }
      return false;
    };

    const observer = new MutationObserver(() => {
      checkOverlay();
    });
    if (containerRef.current) {
      observer.observe(containerRef.current, { childList: true, subtree: true });
    }

    const t1 = window.setTimeout(checkOverlay, 600);
    const t2 = window.setTimeout(checkOverlay, 1600);
    const t3 = window.setTimeout(checkOverlay, 3200);

    return () => {
      observer.disconnect();
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      if (win.gm_authFailure !== prevAuthFailure) {
        win.gm_authFailure = prevAuthFailure;
      }
    };
  }, [apiKey, containerRef, routeKey]);

  const markRuntimeFailure = () => {
    setDetectedReason({ key: routeKey, reason: "runtime_error" });
  };

  const failedReason: MapFailureReason = !apiKey
    ? "missing_key"
    : detectedReason?.key === routeKey
      ? detectedReason.reason
      : null;

  return { failedReason, markRuntimeFailure };
}
