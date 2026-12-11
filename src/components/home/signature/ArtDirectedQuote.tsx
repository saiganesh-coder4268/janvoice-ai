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
export function updateQuoteDomProgress(root: HTMLElement | null, progress: number) {
  if (!root) return;
  const p = clamp01(progress);
  const line1P = easeOutCubic(p / 0.42);
  const line2P = easeOutCubic((p - 0.14) / 0.44);
  const line3P = easeOutCubic((p - 0.28) / 0.46);
  const metaP = easeOutCubic((p - 0.46) / 0.36);
  const containerOpacity = clamp01(p * 3.4);

  const qRoot = root.querySelector<HTMLElement>("[data-quote-root]");
  if (qRoot) qRoot.style.opacity = containerOpacity.toFixed(4);
  const qHeader = root.querySelector<HTMLElement>("[data-quote-header]");
  if (qHeader) {
    qHeader.style.opacity = line1P.toFixed(4);
    qHeader.style.transform = `translate3d(0, ${((1 - line1P) * 12).toFixed(2)}px, 0)`;
  }
  const l1 = root.querySelector<HTMLElement>("[data-quote-line='1']");
  if (l1) {
    l1.style.opacity = line1P.toFixed(4);
    l1.style.transform = `translate3d(0, ${((1 - line1P) * 26).toFixed(2)}px, 0)`;
  }
  const l2 = root.querySelector<HTMLElement>("[data-quote-line='2']");
  if (l2) {
    l2.style.opacity = line2P.toFixed(4);
    l2.style.transform = `translate3d(0, ${((1 - line2P) * 26).toFixed(2)}px, 0)`;
  }
  const l3 = root.querySelector<HTMLElement>("[data-quote-line='3']");
  if (l3) {
    l3.style.opacity = line3P.toFixed(4);
    l3.style.transform = `translate3d(0, ${((1 - line3P) * 26).toFixed(2)}px, 0)`;
  }
  const qMeta = root.querySelector<HTMLElement>("[data-quote-meta]");
  if (qMeta) {
    qMeta.style.opacity = metaP.toFixed(4);
    qMeta.style.transform = `translate3d(0, ${((1 - metaP) * 14).toFixed(2)}px, 0)`;
  }
}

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
      data-quote-root
      className="relative max-w-5xl mx-auto px-6 sm:px-14 py-8 text-center select-none"
      style={{ opacity: containerOpacity }}
    >
      {/* Minimal Nature Herbarium Emblem & Aligned Horizon Rules */}
      <div
        data-quote-header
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
          <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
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
            data-quote-line="1"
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
            data-quote-line="2"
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
            data-quote-line="3"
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
        data-quote-meta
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
        <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
          {t.home.signature.attribution}
        </p>
      </div>
    </div>
  );
}
