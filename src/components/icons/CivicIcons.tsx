"use client";

import { ComplaintCategory } from "@/types";

/**
 * Architectural two-tone filled iconography system replacing generic monoline Lucide strokes.
 * Uses cohesive geometry: deep structural solid fills paired with calibrated accent facets.
 */

export function CivicReportGlyph({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M4 10.5C4 9.67 4.67 9 5.5 9H9l8.5-4.5v15L9 15H5.5C4.67 15 4 14.33 4 13.5v-3Z"
        fill="currentColor"
      />
      <path d="M7.5 15h3l1.2 4.5H8.8L7.5 15Z" fill="currentColor" opacity="0.65" />
      <rect x="19" y="8" width="2.2" height="8" rx="1.1" fill="currentColor" opacity="0.85" />
    </svg>
  );
}

export function CivicMapGlyph({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M3 5.5 8.5 3.5v15L3 20.5v-15Z" fill="currentColor" opacity="0.45" />
      <path d="M8.5 3.5 15.5 6v15l-7-2.5v-15Z" fill="currentColor" opacity="0.82" />
      <path d="M15.5 6 21 4v15l-5.5 2V6Z" fill="currentColor" />
      <circle cx="15.5" cy="10.5" r="2.2" fill="#FFFFFF" />
    </svg>
  );
}

export function CivicDashboardGlyph({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect x="3" y="3" width="8.5" height="10" rx="1.5" fill="currentColor" />
      <rect x="13" y="3" width="8" height="6" rx="1.5" fill="currentColor" opacity="0.55" />
      <rect x="13" y="10.5" width="8" height="10.5" rx="1.5" fill="currentColor" opacity="0.85" />
      <rect x="3" y="14.5" width="8.5" height="6.5" rx="1.5" fill="currentColor" opacity="0.45" />
    </svg>
  );
}

export function CivicFeedGlyph({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect x="3" y="4" width="18" height="4.2" rx="1.2" fill="currentColor" />
      <rect x="3" y="10.2" width="13" height="4.2" rx="1.2" fill="currentColor" opacity="0.72" />
      <rect x="3" y="16.4" width="16" height="3.6" rx="1.2" fill="currentColor" opacity="0.45" />
      <circle cx="19.2" cy="12.3" r="2.2" fill="currentColor" />
    </svg>
  );
}

export function CivicCompassGlyph({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M12 2.2 21.8 12 12 21.8 2.2 12 12 2.2Z" fill="currentColor" opacity="0.22" />
      <path d="m14.8 9.2-1.8 5.2-5.2 1.8 1.8-5.2 5.2-1.8Z" fill="currentColor" />
      <circle cx="12" cy="12" r="1.2" fill="#FFFFFF" />
    </svg>
  );
}

export function CivicGalleryGlyph({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect x="5" y="4" width="16" height="13" rx="2" fill="currentColor" opacity="0.35" />
      <rect x="3" y="7" width="16" height="13" rx="2" fill="currentColor" />
      <path d="m5.5 17.5 3.6-4.2 2.7 2.8 2.4-2.5 2.8 3.9H5.5Z" fill="#FFFFFF" opacity="0.9" />
    </svg>
  );
}

export function CivicCommunityGlyph({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect x="3" y="13.5" width="5" height="7" rx="1" fill="currentColor" opacity="0.52" />
      <rect x="9.5" y="9.5" width="5" height="11" rx="1" fill="currentColor" />
      <rect x="16" y="15.5" width="5" height="5" rx="1" fill="currentColor" opacity="0.72" />
      <path d="M12 3.2 13.9 6l2.9.8-2 2.2.3 3-3.1-1.3-3.1 1.3.3-3-2-2.2 2.9-.8L12 3.2Z" fill="currentColor" opacity="0.88" />
    </svg>
  );
}

export function CivicVoiceGlyph({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect x="8.5" y="3" width="7" height="11" rx="3.5" fill="currentColor" />
      <path
        d="M5.5 11.5a6.5 6.5 0 0 0 13 0v-1h2v1a8.5 8.5 0 0 1-7.5 8.44V22h-2v-2.06A8.5 8.5 0 0 1 3.5 11.5v-1h2v1Z"
        fill="currentColor"
        opacity="0.72"
      />
    </svg>
  );
}

export function CivicCameraGlyph({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M8.5 4.5h7l1.8 2.5H20a2 2 0 0 1 2 2v9.5a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h2.7l1.8-2.5Z"
        fill="currentColor"
      />
      <circle cx="12" cy="13.2" r="3.8" fill="#FFFFFF" opacity="0.92" />
      <circle cx="12" cy="13.2" r="2" fill="currentColor" />
    </svg>
  );
}

export function CivicTextGlyph({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M4 4.5A1.5 1.5 0 0 1 5.5 3h9.8L20 7.7v11.8a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19.5v-15Z" fill="currentColor" opacity="0.24" />
      <path d="M15 3l5 5h-5V3Z" fill="currentColor" />
      <rect x="7" y="10" width="10" height="2" rx="1" fill="currentColor" />
      <rect x="7" y="14" width="7" height="2" rx="1" fill="currentColor" />
    </svg>
  );
}

export function CivicArrowRightGlyph({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M3.5 9.25h9.6l-3.4-3.4 1.15-1.15L16.35 10l-5.5 5.3-1.15-1.15 3.4-3.4H3.5v-1.5Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function CivicVerifiedSeal({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="m12 2.2 2.7 1.6 3.1-.3 1.4 2.8 2.8 1.4-.3 3.1 1.6 2.7-1.6 2.7.3 3.1-2.8 1.4-1.4 2.8-3.1-.3L12 21.8l-2.7-1.6-3.1.3-1.4-2.8L2 16.3l.3-3.1L.7 10.5l1.6-2.7-.3-3.1 2.8-1.4L6.2 3.5l3.1.3L12 2.2Z"
        fill="currentColor"
      />
      <path
        d="m8.8 12.2 2.2 2.2 4.5-4.6"
        stroke="#FFFFFF"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function CivicPinGlyph({ className = "w-3.5 h-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M10 2C6.7 2 4 4.65 4 7.9c0 4.4 6 10.1 6 10.1s6-5.7 6-10.1C16 4.65 13.3 2 10 2Z"
        fill="currentColor"
      />
      <circle cx="10" cy="7.8" r="2.3" fill="#FFFFFF" />
    </svg>
  );
}

export function CivicHomeGlyph({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M12 3 3.5 10.2V20a1 1 0 0 0 1 1h5.2v-6h4.6v6h5.2a1 1 0 0 0 1-1v-9.8L12 3Z"
        fill="currentColor"
      />
      <path d="M12 3 3.5 10.2h2.8L12 5.4l5.7 4.8h2.8L12 3Z" fill="currentColor" opacity="0.55" />
    </svg>
  );
}

export function CivicChevronLeftGlyph({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M12.7 4.3a1 1 0 0 1 0 1.4L8.4 10l4.3 4.3a1 1 0 0 1-1.4 1.4l-5-5a1 1 0 0 1 0-1.4l5-5a1 1 0 0 1 1.4 0Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function CivicChevronRightGlyph({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M7.3 4.3a1 1 0 0 0 0 1.4L11.6 10l-4.3 4.3a1 1 0 0 0 1.4 1.4l5-5a1 1 0 0 0 0-1.4l-5-5a1 1 0 0 0-1.4 0Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function CivicPauseGlyph({ className = "w-3.5 h-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <rect x="4.5" y="4" width="4" height="12" rx="1.2" fill="currentColor" />
      <rect x="11.5" y="4" width="4" height="12" rx="1.2" fill="currentColor" />
    </svg>
  );
}

export function CivicPlayGlyph({ className = "w-3.5 h-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path d="M5.5 4.2a1 1 0 0 1 1.5-.86l9.2 5.8a1 1 0 0 1 0 1.72l-9.2 5.8a1 1 0 0 1-1.5-.86V4.2Z" fill="currentColor" />
    </svg>
  );
}

/**
 * Proprietary semi-dimensional category illustrations crafted specifically for civic categories
 * (no generic outline circles or default icon packs). Pairs warm foreground volume with subtle
 * translucent secondary architectural planes.
 */
export function CivicCategoryArtwork({
  category,
  className = "w-8 h-8",
}: {
  category: ComplaintCategory;
  className?: string;
}) {
  switch (category) {
    case "sanitation":
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <rect x="6" y="11" width="24" height="5" rx="1.5" fill="currentColor" opacity="0.3" />
          <path d="M9 14h18l-2 15.5a2 2 0 0 1-2 1.7H13a2 2 0 0 1-2-1.7L9 14Z" fill="currentColor" />
          <rect x="13.5" y="6" width="9" height="4" rx="1.5" fill="currentColor" opacity="0.72" />
          <rect x="14" y="18" width="2.2" height="9" rx="1" fill="#FFFFFF" opacity="0.85" />
          <rect x="19.8" y="18" width="2.2" height="9" rx="1" fill="#FFFFFF" opacity="0.85" />
        </svg>
      );
    case "roads":
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <path d="M4 30 11.5 6h13L32 30H4Z" fill="currentColor" opacity="0.22" />
          <path d="M7.5 30 13 6h10l5.5 24h-21Z" fill="currentColor" />
          <rect x="16.9" y="8.5" width="2.2" height="4.5" rx="0.8" fill="#FFFFFF" />
          <rect x="16.9" y="16" width="2.2" height="5" rx="0.8" fill="#FFFFFF" />
          <rect x="16.9" y="24" width="2.2" height="4" rx="0.8" fill="#FFFFFF" />
          <ellipse cx="23.5" cy="22.5" rx="3.4" ry="2.1" fill="#F59E0B" />
        </svg>
      );
    case "water":
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <rect x="4" y="23" width="28" height="5" rx="1.5" fill="currentColor" opacity="0.28" />
          <path
            d="M18 5S9.5 14.2 9.5 20.5a8.5 8.5 0 0 0 17 0C26.5 14.2 18 5 18 5Z"
            fill="currentColor"
          />
          <path
            d="M14.2 21.5a3.8 3.8 0 0 0 3.8 3.8"
            stroke="#FFFFFF"
            strokeWidth="2.2"
            strokeLinecap="round"
            opacity="0.9"
          />
        </svg>
      );
    case "electricity":
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <rect x="15.5" y="4" width="5" height="27" rx="1.5" fill="currentColor" opacity="0.28" />
          <path d="M19.8 4.5 9 19.5h8L14.5 31.5 27 16h-8.2l1-11.5Z" fill="currentColor" />
        </svg>
      );
    case "safety":
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <path
            d="M18 4 6.5 8.8v8.4c0 6.8 4.9 11.7 11.5 14.3 6.6-2.6 11.5-7.5 11.5-14.3V8.8L18 4Z"
            fill="currentColor"
          />
          <path
            d="M18 8.5 26 11.8v5.4c0 4.8-3.2 8.4-8 10.6V8.5Z"
            fill="#FFFFFF"
            opacity="0.22"
          />
          <rect x="16.7" y="11.5" width="2.6" height="7.5" rx="1.3" fill="#FFFFFF" />
          <circle cx="18" cy="22.5" r="1.6" fill="#FFFFFF" />
        </svg>
      );
    case "health":
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <rect x="5" y="10" width="26" height="20" rx="3" fill="currentColor" opacity="0.24" />
          <rect x="8" y="7" width="20" height="22" rx="2.5" fill="currentColor" />
          <rect x="16.2" y="12.5" width="3.6" height="11" rx="1" fill="#FFFFFF" />
          <rect x="12.5" y="16.2" width="11" height="3.6" rx="1" fill="#FFFFFF" />
        </svg>
      );
    case "other":
    default:
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <rect x="5" y="25" width="26" height="5" rx="1.5" fill="currentColor" opacity="0.26" />
          <path d="M9 25V12l9-5 9 5v13H9Z" fill="currentColor" />
          <rect x="14.5" y="15" width="7" height="10" rx="1" fill="#FFFFFF" opacity="0.9" />
          <rect x="16.5" y="10.2" width="3" height="3" rx="0.8" fill="#FFFFFF" opacity="0.72" />
        </svg>
      );
  }
}
