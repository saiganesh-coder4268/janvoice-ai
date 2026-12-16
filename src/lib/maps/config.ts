"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { APILoadingStatus, useApiLoadingStatus } from "@vis.gl/react-google-maps";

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

// Track ONLY explicit Google Maps AuthService key/origin rejection (`window.gm_authFailure`),
// never transient load delays or background DOM cleanup errors.
let globalAuthFailureFired = false;

/**
 * Watches a live Google Map container and the official `@vis.gl/react-google-maps` API loading status.
 * Keeps Google Maps primary through normal/slow loading and route transitions, and activates
 * the OpenStreetMap fallback strictly when Google Maps genuinely cannot initialize.
 */
export function useGoogleMapsFailureGuard(
  containerRef: RefObject<HTMLElement | null>,
  routeKey: string,
  active = true
): {
  failedReason: MapFailureReason;
  markRuntimeFailure: () => void;
  readyToken: string | null;
  markTilesLoaded: (token?: string) => void;
  retryPrimary: () => void;
  attempt: number;
} {
  const apiKey = getGoogleMapsApiKey();
  const apiStatus = useApiLoadingStatus();

  const [detectedReason, setDetectedReason] = useState<{
    key: string;
    attempt: number;
    reason: MapFailureReason;
  } | null>(null);
  const [readyState, setReadyState] = useState<{ key: string; token: string } | null>(null);
  const [retryAttempt, setRetryAttempt] = useState(0);

  const failedRef = useRef(false);
  const hasInitializedSurfaceRef = useRef(false);
  const readyStateRef = useRef<{ key: string; token: string } | null>(null);
  const readyTimerRef = useRef<number | null>(null);

  const clearReadyTimer = useCallback(() => {
    if (readyTimerRef.current !== null && typeof window !== "undefined") {
      window.clearTimeout(readyTimerRef.current);
      readyTimerRef.current = null;
    }
  }, []);

  const triggerFail = useCallback(
    (reason: MapFailureReason, forceOverride = false) => {
      if (!reason) return;
      // Never replace an already rendered Google Map unless Google explicitly reports an auth or error overlay
      if (
        !forceOverride &&
        hasInitializedSurfaceRef.current &&
        reason === "runtime_error"
      ) {
        return;
      }
      failedRef.current = true;
      clearReadyTimer();
      setDetectedReason((prev) =>
        prev?.key === routeKey && prev.attempt === retryAttempt && prev.reason
          ? prev
          : { key: routeKey, attempt: retryAttempt, reason }
      );
    },
    [clearReadyTimer, retryAttempt, routeKey]
  );

  const retryPrimary = useCallback(() => {
    globalAuthFailureFired = false;
    failedRef.current = false;
    hasInitializedSurfaceRef.current = false;
    readyStateRef.current = null;
    clearReadyTimer();
    setReadyState(null);
    setDetectedReason(null);
    setRetryAttempt((n) => n + 1);
  }, [clearReadyTimer]);

  // Reset per-route state cleanly when routeKey changes
  useEffect(() => {
    failedRef.current = globalAuthFailureFired;
    hasInitializedSurfaceRef.current = false;
    readyStateRef.current = null;
    clearReadyTimer();
    return () => {
      clearReadyTimer();
    };
  }, [clearReadyTimer, routeKey, retryAttempt]);

  // Core SDK status & DOM error-overlay watcher
  useEffect(() => {
    if (!apiKey || !active || typeof window === "undefined") return;

    if (globalAuthFailureFired || apiStatus === APILoadingStatus.AUTH_FAILURE) {
      globalAuthFailureFired = true;
      Promise.resolve().then(() => triggerFail("auth_failure", true));
      return;
    }

    const win = window as Window & { gm_authFailure?: () => void };
    const prevAuthFailure = win.gm_authFailure;
    win.gm_authFailure = () => {
      globalAuthFailureFired = true;
      triggerFail("auth_failure", true);
      if (typeof prevAuthFailure === "function" && prevAuthFailure !== win.gm_authFailure) {
        try {
          prevAuthFailure();
        } catch {}
      }
    };

    const inspectContainer = () => {
      const root = containerRef.current;
      if (!root) return false;
      if (root.querySelector(".gm-err-container, .gm-err-title, .gm-err-message")) {
        triggerFail("error_overlay", true);
        return true;
      }
      if (root.querySelector(".gm-style canvas, .gm-style img")) {
        hasInitializedSurfaceRef.current = true;
      }
      return false;
    };

    const observer = new MutationObserver(() => {
      inspectContainer();
    });
    if (containerRef.current) {
      observer.observe(containerRef.current, { childList: true, subtree: true });
      inspectContainer();
    }

    const overlayChecks = [150, 450, 1200, 2600, 4800].map((ms) =>
      window.setTimeout(inspectContainer, ms)
    );

    let scriptTimeoutId: number | null = null;
    let renderTimeoutId: number | null = null;

    if (apiStatus === APILoadingStatus.FAILED) {
      // Wait briefly before falling back in case a retry or late load settles
      scriptTimeoutId = window.setTimeout(() => {
        if (!hasInitializedSurfaceRef.current && !inspectContainer()) {
          triggerFail("runtime_error");
        }
      }, 1500);
    } else if (
      apiStatus === APILoadingStatus.NOT_LOADED ||
      apiStatus === APILoadingStatus.LOADING
    ) {
      // Generous timeout ONLY while Google Maps script itself hasn't loaded (slow 3G / blocked CDN)
      scriptTimeoutId = window.setTimeout(() => {
        if (!hasInitializedSurfaceRef.current && !inspectContainer()) {
          const loadedNow = Boolean((window as Window & { google?: { maps?: unknown } }).google?.maps);
          if (!loadedNow) {
            triggerFail("runtime_error");
          }
        }
      }, 18000);
    } else if (apiStatus === APILoadingStatus.LOADED) {
      // Once SDK is loaded and map container is active, allow generous 10s for first tile/surface paint
      renderTimeoutId = window.setTimeout(() => {
        if (failedRef.current || hasInitializedSurfaceRef.current || readyStateRef.current?.key === routeKey) {
          return;
        }
        const root = containerRef.current;
        const hasSurface = Boolean(root?.querySelector(".gm-style canvas, .gm-style img, .gm-style"));
        if (!hasSurface && !inspectContainer()) {
          triggerFail("runtime_error");
        }
      }, 10000);
    }

    return () => {
      observer.disconnect();
      overlayChecks.forEach((id) => window.clearTimeout(id));
      if (scriptTimeoutId !== null) window.clearTimeout(scriptTimeoutId);
      if (renderTimeoutId !== null) window.clearTimeout(renderTimeoutId);
      if (win.gm_authFailure !== prevAuthFailure) {
        win.gm_authFailure = prevAuthFailure;
      }
    };
  }, [active, apiKey, apiStatus, containerRef, routeKey, retryAttempt, triggerFail]);

  const markRuntimeFailure = useCallback(() => {
    triggerFail("runtime_error", true);
  }, [triggerFail]);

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
          triggerFail("error_overlay", true);
          return;
        }
        const hasMapDom = Boolean(root?.querySelector(".gm-style canvas, .gm-style img, .gm-style"));
        if (hasMapDom) {
          if (root?.querySelector(".gm-style canvas, .gm-style img")) {
            hasInitializedSurfaceRef.current = true;
          }
          const next = { key: routeKey, token };
          readyStateRef.current = next;
          setReadyState((prev) =>
            prev?.key === routeKey && prev.token === token ? prev : next
          );
          return;
        }
        if (attemptsLeft > 0) {
          readyTimerRef.current = window.setTimeout(() => verifyAndArm(attemptsLeft - 1), 220);
        }
      };

      readyTimerRef.current = window.setTimeout(() => verifyAndArm(15), 160);
    },
    [clearReadyTimer, containerRef, routeKey, triggerFail]
  );

  const activeDetected =
    detectedReason && detectedReason.key === routeKey && detectedReason.attempt === retryAttempt
      ? detectedReason.reason
      : null;

  const failedReason: MapFailureReason = !apiKey
    ? "missing_key"
    : globalAuthFailureFired
      ? "auth_failure"
      : activeDetected;

  const readyToken = !failedReason && readyState?.key === routeKey ? readyState.token : null;

  return { failedReason, markRuntimeFailure, readyToken, markTilesLoaded, retryPrimary, attempt: retryAttempt };
}
