"use client";

import type { ReactNode } from "react";
import { APIProvider } from "@vis.gl/react-google-maps";
import { getGoogleMapsApiKey, markGoogleMapsSessionFailure } from "@/lib/maps/config";

/**
 * Single app-wide Google Maps APIProvider mounted once at root layout.
 * Keeping one persistent provider across Next.js client navigation prevents
 * `@vis.gl/react-google-maps` script/registry teardown crashes (`getRootNode` /
 * `IntersectionObserver`) when navigating between `/`, `/citizen`, and `/map`.
 */
export function GoogleMapsRootProvider({ children }: { children: ReactNode }) {
  const apiKey = getGoogleMapsApiKey();
  if (!apiKey) {
    return <>{children}</>;
  }
  return (
    <APIProvider
      apiKey={apiKey}
      onError={() => markGoogleMapsSessionFailure("runtime_error")}
    >
      {children}
    </APIProvider>
  );
}
