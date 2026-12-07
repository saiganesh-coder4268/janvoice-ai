"use client";

import { useI18n } from "@/lib/i18n/I18nContext";

interface ArtDirectedQuoteProps {
  /** Reveal progress in [0, 1] */
  progress: number;
  staticMode?: boolean;
}

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t: number) {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 3);
}

/**
 * Editorial nature-textured typography artwork emerging softly alongside the dissipating clouds.
 * Uses fine botanical leaf-vein internal ink shading and delicate herbarium line framing
 * with verified WCAG high contrast across both light paper and dark obsidian canvases.
 */
export function ArtDirectedQuote({ progress, staticMode = false }: ArtDirectedQuoteProps) {
  const { t } = useI18n();
  const p = staticMode ? 1 : clamp01(progress);

  const line1P = easeOutCubic(p / 0.42);
  const line2P = easeOutCubic((p - 0.14) / 0.44);
  const line3P = easeOutCubic((p - 0.28) / 0.46);
  const metaP = easeOutCubic((p - 0.46) / 0.36);

  const containerOpacity = staticMode ? 1 : clamp01(p * 3.4);

  return (
    <div
      className="relative max-w-5xl mx-auto px-6 sm:px-14 py-8 text-center select-none"
      style={{ opacity: containerOpacity }}
    >
      {/* Minimal Nature Herbarium Emblem & Aligned Horizon Rules */}
      <div
        className="flex flex-col items-center gap-3 mb-5 sm:mb-7"
        style={{
          opacity: line1P,
          transform: `translate3d(0, ${(1 - line1P) * 12}px, 0)`,
        }}
      >
        <svg
          width="36"
          height="18"
          viewBox="0 0 36 18"
          fill="none"
          aria-hidden="true"
          className="text-emerald-700/75 dark:text-emerald-400/75"
        >
          <path
            d="M2 15 C9 15, 13 8, 18 3 C23 8, 27 15, 34 15"
            stroke="currentColor"
            strokeWidth="1.15"
            strokeLinecap="round"
          />
          <path
            d="M18 3 C14 9, 10 11, 7 9.5 C10.5 7, 14 5.5, 18 3 Z M18 3 C22 9, 26 11, 29 9.5 C25.5 7, 22 5.5, 18 3 Z"
            fill="currentColor"
            fillOpacity="0.22"
            stroke="currentColor"
            strokeWidth="0.9"
            strokeLinejoin="round"
          />
        </svg>

        <div className="flex items-center justify-center gap-3.5">
          <span className="h-px w-10 sm:w-14 bg-emerald-800/25 dark:bg-emerald-300/25" />
          <span className="font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.26em] text-muted-foreground">
            {t.common.appName}
          </span>
          <span className="h-px w-10 sm:w-14 bg-emerald-800/25 dark:bg-emerald-300/25" />
        </div>
      </div>

      {/* High-Contrast Botanical-Textured Editorial Typography */}
      <blockquote
        aria-label={`${t.home.signature.quoteLine1} ${t.home.signature.quoteLine2} ${t.home.signature.quoteLine3}`}
        className="font-editorial tracking-[-0.022em] leading-[1.2] sm:leading-[1.16]"
        style={{ fontSize: "clamp(1.5rem, 3.2vw, 3.15rem)" }}
      >
        <span className="block overflow-hidden pb-1.5">
          <span
            className="block font-normal nature-editorial-ink will-change-transform"
            style={{
              opacity: line1P,
              transform: `translate3d(0, ${(1 - line1P) * 26}px, 0)`,
            }}
          >
            {t.home.signature.quoteLine1}
          </span>
        </span>

        <span className="block overflow-hidden pb-1.5">
          <span
            className="block italic font-normal nature-editorial-botanical will-change-transform"
            style={{
              opacity: line2P,
              transform: `translate3d(0, ${(1 - line2P) * 26}px, 0)`,
            }}
          >
            {t.home.signature.quoteLine2}
          </span>
        </span>

        <span className="block overflow-hidden pb-2">
          <span
            className="block font-medium nature-editorial-ink will-change-transform"
            style={{
              opacity: line3P,
              transform: `translate3d(0, ${(1 - line3P) * 26}px, 0)`,
            }}
          >
            {t.home.signature.quoteLine3}
          </span>
        </span>
      </blockquote>

      {/* Botanical Attribution Divider */}
      <div
        className="mt-7 sm:mt-9 flex flex-col items-center gap-3 will-change-transform"
        style={{
          opacity: metaP,
          transform: `translate3d(0, ${(1 - metaP) * 14}px, 0)`,
        }}
      >
        <div className="flex items-center gap-2">
          <span
            className="h-px w-12 sm:w-16 bg-emerald-700/55 dark:bg-emerald-400/55 origin-right"
            style={{ transform: `scaleX(${metaP})` }}
          />
          <span className="h-1.5 w-1.5 rotate-45 border border-emerald-700/65 dark:border-emerald-400/65" />
          <span
            className="h-px w-12 sm:w-16 bg-emerald-700/55 dark:bg-emerald-400/55 origin-left"
            style={{ transform: `scaleX(${metaP})` }}
          />
        </div>
        <p className="font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.24em] text-muted-foreground">
          {t.home.signature.attribution}
        </p>
      </div>
    </div>
  );
}
