"use client";

import { clamp01 } from "./storyV3Data";

interface StoryRibbonSvgProps {
  /** Normalized global scroll progress across all 6 chapters (0..1) */
  progress: number;
  activeChapterIdx: number;
}

/**
 * Handcrafted continuous SVG ribbon linking Chapter 02 voice capture
 * through rooftop signal (Ch 03), authority desk (Ch 04), pre-dawn action (Ch 05),
 * and dissolving cleanly into the open sunlit horizon of Chapter 06.
 * Clean flowing silk S-curve without distracting loops.
 */
export function StoryRibbonSvg({ progress, activeChapterIdx }: StoryRibbonSvgProps) {
  const fadeIn = clamp01((progress - 0.12) / 0.06);
  const fadeOut = clamp01((0.86 - progress) / 0.07);
  const opacity = fadeIn * fadeOut * 0.72;

  const TOTAL_LEN = 1980;
  const drawRatio = clamp01((progress - 0.14) / 0.68);
  const dashOffset = TOTAL_LEN * (1 - drawRatio);

  const isLight = activeChapterIdx === 5;

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1440 900"
      preserveAspectRatio="none"
      className="pointer-events-none fixed inset-0 z-10 hidden h-full w-full transition-opacity duration-500 md:block"
      style={{ opacity }}
    >
      <defs>
        <linearGradient id="jv-silk-ribbon" x1="15%" y1="65%" x2="90%" y2="25%">
          <stop offset="0%" stopColor={isLight ? "#2563EB" : "#eab875"} stopOpacity="0.82" />
          <stop offset="50%" stopColor="#60a5fa" stopOpacity="0.88" />
          <stop offset="100%" stopColor={isLight ? "#059669" : "#f3d5a5"} stopOpacity="0.65" />
        </linearGradient>

        <linearGradient id="jv-silk-secondary" x1="0%" y1="50%" x2="100%" y2="50%">
          <stop offset="0%" stopColor="#93c5fd" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#f5c784" stopOpacity="0.28" />
        </linearGradient>
      </defs>

      {/* Subtle companion silk glow trail */}
      <path
        d="M 885 570 C 760 495, 690 420, 775 335 C 865 245, 1020 310, 1140 245 C 1255 180, 1340 225, 1460 190"
        fill="none"
        stroke="url(#jv-silk-secondary)"
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeDasharray={TOTAL_LEN}
        strokeDashoffset={dashOffset}
        opacity="0.22"
      />

      {/* Delicate single primary silk thread */}
      <path
        d="M 885 570 C 760 495, 690 420, 775 335 C 865 245, 1020 310, 1140 245 C 1255 180, 1340 225, 1460 190"
        fill="none"
        stroke="url(#jv-silk-ribbon)"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeDasharray={TOTAL_LEN}
        strokeDashoffset={dashOffset}
      />
    </svg>
  );
}
