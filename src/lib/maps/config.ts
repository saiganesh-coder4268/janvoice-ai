"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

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

// Once Google Maps reports an API key / demo-quota overlay in the current page session,
// subsequent client route transitions activate the fallback map immediately instead of
// hanging on a blank container across Next.js App Router navigations.
let sessionHardFailure: MapFailureReason = null;
const GMAPS_FAILURE_EVENT = "janvoice-gmaps-session-failure";

export function markGoogleMapsSessionFailure(reason: MapFailureReason = "runtime_error") {
  if (!reason) return;
  sessionHardFailure = reason;
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent<MapFailureReason>(GMAPS_FAILURE_EVENT, { detail: reason }));
  }
}

/**
 * Watches a Google Map container for API key / RefererNotAllowedMapError / quota failures
 * (`window.gm_authFailure`, `.gm-err-container`, or stalled/crashed Maps SDK init)
 * and cleanly activates the interactive fallback view instead of leaving a blank white/dark box.
 */
export function useGoogleMapsFailureGuard(
  containerRef: RefObject<HTMLElement | null>,
  routeKey: string
): {
  failedReason: MapFailureReason;
  markRuntimeFailure: () => void;
  readyToken: string | null;
  markTilesLoaded: (token?: string) => void;
} {
  const apiKey = getGoogleMapsApiKey();
  const [detectedReason, setDetectedReason] = useState<{
    key: string;
    reason: MapFailureReason;
  } | null>(() => (sessionHardFailure ? { key: routeKey, reason: sessionHardFailure } : null));
  const [readyState, setReadyState] = useState<{ key: string; token: string } | null>(null);
  const failedRef = useRef(Boolean(sessionHardFailure));
  const readyStateRef = useRef<{ key: string; token: string } | null>(null);
  const readyTimerRef = useRef<number | null>(null);

  const clearReadyTimer = useCallback(() => {
    if (readyTimerRef.current !== null && typeof window !== "undefined") {
      window.clearTimeout(readyTimerRef.current);
      readyTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    failedRef.current = !apiKey || Boolean(sessionHardFailure);
    readyStateRef.current = null;
    clearReadyTimer();
    if (!apiKey || typeof window === "undefined") return;

    const triggerFail = (reason: MapFailureReason, sticky = false) => {
      failedRef.current = true;
      if (sticky && reason) {
        sessionHardFailure = reason;
      }
      clearReadyTimer();
      setDetectedReason((prev) =>
        prev?.key === routeKey && prev.reason ? prev : { key: routeKey, reason }
      );
    };

    const win = window as Window & { gm_authFailure?: () => void };
    const prevAuthFailure = win.gm_authFailure;
    win.gm_authFailure = () => {
      triggerFail("auth_failure", true);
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
        triggerFail("error_overlay", true);
        return true;
      }
      return false;
    };

    const handleGlobalRejection = (ev: PromiseRejectionEvent) => {
      const msg = String(ev.reason?.message || ev.reason || "");
      if (msg.includes("getRootNode") || msg.includes("IntersectionObserver") || msg.includes("maps.googleapis")) {
        triggerFail("runtime_error", false);
      }
    };
    window.addEventListener("unhandledrejection", handleGlobalRejection);

    const handleProviderFailure = (ev: Event) => {
      const reason = (ev as CustomEvent<MapFailureReason>).detail || "runtime_error";
      triggerFail(reason, true);
    };
    window.addEventListener(GMAPS_FAILURE_EVENT, handleProviderFailure);

    const observer = new MutationObserver(() => {
      checkOverlay();
    });
    if (containerRef.current) {
      observer.observe(containerRef.current, { childList: true, subtree: true });
    }

    const overlayTimers = [100, 250, 600, 1400, 2600].map((ms) =>
      window.setTimeout(checkOverlay, ms)
    );

    // Watchdog: if Google Maps neither fails cleanly nor mounts a rendered .gm-style surface within 7.5s,
    // activate InteractiveFallbackMap so a slow network or client-side route return never leaves an empty void.
    const renderWatchdog = window.setTimeout(() => {
      if (failedRef.current || readyStateRef.current?.key === routeKey) return;
      const root = containerRef.current;
      const hasRenderedSurface = Boolean(root?.querySelector(".gm-style canvas, .gm-style img"));
      if (!hasRenderedSurface && !checkOverlay()) {
        const sdkLoaded = Boolean((window as Window & { google?: { maps?: unknown } }).google?.maps);
        triggerFail("runtime_error", !sdkLoaded);
      }
    }, 7500);

    return () => {
      observer.disconnect();
      clearReadyTimer();
      window.removeEventListener("unhandledrejection", handleGlobalRejection);
      window.removeEventListener(GMAPS_FAILURE_EVENT, handleProviderFailure);
      overlayTimers.forEach((id) => window.clearTimeout(id));
      window.clearTimeout(renderWatchdog);
      if (win.gm_authFailure !== prevAuthFailure) {
        win.gm_authFailure = prevAuthFailure;
      }
    };
  }, [apiKey, clearReadyTimer, containerRef, routeKey]);

  const markRuntimeFailure = useCallback(() => {
    failedRef.current = true;
    clearReadyTimer();
    setDetectedReason({ key: routeKey, reason: "runtime_error" });
  }, [clearReadyTimer, routeKey]);

  const markTilesLoaded = useCallback(
    (token = "default") => {
      if (failedRef.current || typeof window === "undefined") return;
      if (readyStateRef.current?.key === routeKey && readyStateRef.current.token === token) {
        return;
      }
      clearReadyTimer();

      const verifyAndArm = (attemptsLeft: number) => {
        if (failedRef.current) return;
        const root = containerRef.current;
        if (root?.querySelector(".gm-err-container, .gm-err-title, .gm-err-message")) {
          failedRef.current = true;
          sessionHardFailure = "error_overlay";
          setDetectedReason((prev) =>
            prev?.key === routeKey && prev.reason ? prev : { key: routeKey, reason: "error_overlay" }
          );
          return;
        }
        const hasRenderedSurface = Boolean(root?.querySelector(".gm-style canvas, .gm-style img"));
        if (hasRenderedSurface) {
          const next = { key: routeKey, token };
          readyStateRef.current = next;
          setReadyState((prev) =>
            prev?.key === routeKey && prev.token === token ? prev : next
          );
          return;
        }
        if (attemptsLeft > 0) {
          readyTimerRef.current = window.setTimeout(() => verifyAndArm(attemptsLeft - 1), 280);
        } else {
          failedRef.current = true;
          setDetectedReason((prev) =>
            prev?.key === routeKey && prev.reason ? prev : { key: routeKey, reason: "runtime_error" }
          );
        }
      };

      readyTimerRef.current = window.setTimeout(() => verifyAndArm(10), 420);
    },
    [clearReadyTimer, containerRef, routeKey]
  );

  const effectiveFailure = sessionHardFailure || (detectedReason?.key === routeKey ? detectedReason.reason : null);
  const failedReason: MapFailureReason = !apiKey ? "missing_key" : effectiveFailure;

  const readyToken = !failedReason && readyState?.key === routeKey ? readyState.token : null;

  return { failedReason, markRuntimeFailure, readyToken, markTilesLoaded };
}
