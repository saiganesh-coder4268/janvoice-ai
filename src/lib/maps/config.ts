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
  readyToken: string | null;
  markTilesLoaded: (token?: string) => void;
} {
  const apiKey = getGoogleMapsApiKey();
  const [detectedReason, setDetectedReason] = useState<{
    key: string;
    reason: MapFailureReason;
  } | null>(null);
  const [readyState, setReadyState] = useState<{ key: string; token: string } | null>(null);
  const failedRef = useRef(false);
  const readyStateRef = useRef<{ key: string; token: string } | null>(null);
  const readyTimerRef = useRef<number | null>(null);

  const clearReadyTimer = useCallback(() => {
    if (readyTimerRef.current !== null && typeof window !== "undefined") {
      window.clearTimeout(readyTimerRef.current);
      readyTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    failedRef.current = !apiKey;
    readyStateRef.current = null;
    clearReadyTimer();
    if (!apiKey || typeof window === "undefined") return;

    const triggerFail = (reason: MapFailureReason) => {
      failedRef.current = true;
      clearReadyTimer();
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

    const timers = [100, 250, 600, 1600, 3200].map((ms) =>
      window.setTimeout(checkOverlay, ms)
    );

    return () => {
      observer.disconnect();
      clearReadyTimer();
      timers.forEach((id) => window.clearTimeout(id));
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
          setDetectedReason((prev) =>
            prev?.key === routeKey && prev.reason ? prev : { key: routeKey, reason: "error_overlay" }
          );
          return;
        }
        // Google Maps fires an initial tilesloaded before AuthenticationService finishes on blocked
        // URLs; only mount AdvancedMarkers once rendered map surface (canvas/img) is present after auth settles.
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
          readyTimerRef.current = window.setTimeout(() => verifyAndArm(attemptsLeft - 1), 300);
        }
      };

      readyTimerRef.current = window.setTimeout(() => verifyAndArm(10), 750);
    },
    [clearReadyTimer, containerRef, routeKey]
  );

  const failedReason: MapFailureReason = !apiKey
    ? "missing_key"
    : detectedReason?.key === routeKey
      ? detectedReason.reason
      : null;

  const readyToken = readyState?.key === routeKey ? readyState.token : null;

  return { failedReason, markRuntimeFailure, readyToken, markTilesLoaded };
}
