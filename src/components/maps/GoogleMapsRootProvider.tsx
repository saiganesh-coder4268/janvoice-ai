"use client";

import { useCallback, type ReactNode } from "react";
import { APIProvider } from "@vis.gl/react-google-maps";
import { getGoogleMapsApiKey } from "@/lib/maps/config";

/**
 * Single app-wide Google Maps APIProvider mounted once at root layout.
 * Keeping one persistent provider across Next.js client navigation prevents
 * `@vis.gl/react-google-maps` script/registry teardown errors when navigating
 * between `/`, `/citizen`, and `/map`.
 */
export function GoogleMapsRootProvider({ children }: { children: ReactNode }) {
  const apiKey = getGoogleMapsApiKey();
  const handleError = useCallback((err: unknown) => {
    console.warn("Google Maps API loader reported an error:", err);
  }, []);

  if (!apiKey) {
    return <>{children}</>;
  }

  return (
    <APIProvider apiKey={apiKey} onError={handleError}>
      {children}
    </APIProvider>
  );
}
