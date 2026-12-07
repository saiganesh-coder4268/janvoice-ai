"use client";

interface ArchitecturalBackdropProps {
  /** Scroll progress in [0, 1] fading subtle blueprint ticks cleanly alongside the street diorama */
  progress: number;
}

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(e0: number, e1: number, x: number) {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

/**
 * Feather-light SVG/Canvas architectural drafting margin contours echoing the
 * miniature street perspective on the active theme canvas, fading gently out as
 * the Earth dissolves into the centered quote.
 */
export function ArchitecturalBackdrop({ progress }: ArchitecturalBackdropProps) {
  const p = clamp01(progress);
  const backdropFade = 1 - smoothstep(0.74, 0.92, p);

  return (
    <svg
      viewBox="0 0 1440 900"
      preserveAspectRatio="xMidYMid slice"
      className="absolute inset-0 w-full h-full pointer-events-none select-none text-foreground"
      style={{ opacity: backdropFade }}
      aria-hidden="true"
    >
      {/* Subtle architectural drafting ticks & faint horizon construction arcs */}
      <g stroke="currentColor" strokeOpacity="0.14" strokeWidth="0.8" fill="none">
        <line x1="48" y1="64" x2="72" y2="64" />
        <line x1="60" y1="52" x2="60" y2="76" />
        <line x1="1368" y1="64" x2="1392" y2="64" />
        <line x1="1380" y1="52" x2="1380" y2="76" />
        <line x1="48" y1="836" x2="72" y2="836" />
        <line x1="1368" y1="836" x2="1392" y2="836" />
        <line x1="80" y1="515" x2="1360" y2="515" strokeDasharray="3 10" strokeOpacity="0.09" />
      </g>

      {/* Delicate ink perspective skyline continuation behind diorama buildings */}
      <g fill="none" stroke="currentColor" strokeOpacity="0.11" strokeWidth="0.85">
        <path d="M0 240 L185 305 L185 605 L0 675" />
        <path d="M1440 240 L1255 305 L1255 605 L1440 675" />
        <path d="M185 335 L285 372 L285 555 L185 595" />
        <path d="M1255 335 L1155 372 L1155 555 L1255 595" />
      </g>
    </svg>
  );
}
