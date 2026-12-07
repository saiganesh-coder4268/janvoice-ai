"use client";

import { ArtDirectedQuote } from "./ArtDirectedQuote";

/**
 * Accessible static Stage 5 conclusion rendered when `prefers-reduced-motion` is set,
 * showing the high-contrast editorial typography integrated directly on the website canvas.
 */
export function RenewalFallbackView() {
  return (
    <div className="relative w-full min-h-[70vh] flex items-center justify-center overflow-hidden bg-background border-t border-border">
      <div className="relative z-10 w-full py-20">
        <ArtDirectedQuote progress={1} staticMode />
      </div>
    </div>
  );
}
