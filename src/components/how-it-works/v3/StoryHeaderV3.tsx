"use client";

import { useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useI18n } from "@/lib/i18n/I18nContext";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { prefetchRouteOnce } from "@/lib/nav/prefetchOnce";

export interface StoryHeaderChapterItem {
  id: string;
  num: string;
  shortTitle: string;
}

interface StoryHeaderV3Props {
  chapters: StoryHeaderChapterItem[];
  activeChapterIdx: number;
  scrollProgress: number;
  isLightSurface: boolean;
  onSelectChapter: (idx: number) => void;
  onExitHome?: () => void;
}

/**
 * Editorial story navigation bar + discrete 6-chapter dot rail.
 * Polarity adapts smoothly between twilight scenes (01-05) and morning open-sky finale (06).
 */
export function StoryHeaderV3({
  chapters,
  activeChapterIdx,
  scrollProgress,
  isLightSurface,
  onSelectChapter,
  onExitHome,
}: StoryHeaderV3Props) {
  const router = useRouter();
  const { t } = useI18n();
  const clamped = Math.max(0, Math.min(1, scrollProgress));

  useEffect(() => {
    const id = window.setTimeout(() => {
      prefetchRouteOnce(router, "/");
      prefetchRouteOnce(router, "/map");
      prefetchRouteOnce(router, "/citizen/new");
    }, 180);
    return () => window.clearTimeout(id);
  }, [router]);

  return (
    <>
      <header
        className={`fixed top-0 left-0 right-0 z-50 transition-colors duration-500 ${
          isLightSurface
            ? "bg-gradient-to-b from-[#eff6fc]/92 via-[#eff6fc]/65 to-transparent text-slate-900"
            : "bg-gradient-to-b from-[#090e1c]/88 via-[#090e1c]/46 to-transparent text-slate-100"
        }`}
      >
        {/* Continuous top scroll hairline */}
        <div
          className={`h-[2px] w-full ${
            isLightSurface ? "bg-slate-900/10" : "bg-white/15"
          }`}
        >
          <div
            className="h-full origin-left bg-[#2563EB] transition-transform duration-75"
            style={{ transform: `scaleX(${clamped})` }}
          />
        </div>

        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-2 px-3 sm:px-6 lg:px-10">
          {/* Left: Back to Home + JanVoice mark */}
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
            <Link
              href="/"
              prefetch={true}
              onPointerEnter={() => prefetchRouteOnce(router, "/")}
              onClick={() => onExitHome?.()}
              aria-label={t.howItWorksV3.backToHome}
              className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-full border px-3 text-xs font-medium tracking-wide focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 ${
                isLightSurface
                  ? "border-slate-300/80 bg-white/90 text-slate-900 shadow-xs hover:bg-white"
                  : "border-white/15 bg-[#0b1222]/75 text-slate-100 hover:bg-[#13203b]"
              }`}
            >
              <ArrowLeft className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">{t.howItWorksV3.backToHome}</span>
            </Link>

            <Link
              href="/"
              prefetch={true}
              onPointerEnter={() => prefetchRouteOnce(router, "/")}
              onClick={() => onExitHome?.()}
              className={`flex min-h-[38px] items-center rounded-xl border px-2.5 py-1 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 ${
                isLightSurface
                  ? "border-slate-300/75 bg-white/85 shadow-xs"
                  : "border-white/12 bg-white/95 shadow-sm"
              }`}
            >
              <Image
                src="/janvoice-logo-sticker.png"
                alt={t.common.appName}
                width={132}
                height={36}
                preload
                className="h-5 w-auto object-contain sm:h-6"
              />
            </Link>
          </div>

          {/* Center: deliberately quiet six-beat navigation rail */}
          <nav
            aria-label="Story chapters"
            className="hidden md:flex items-center gap-2"
          >
            {chapters.map((ch, idx) => {
              const isActive = idx === activeChapterIdx;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => onSelectChapter(idx)}
                  aria-label={`${ch.num} ${ch.shortTitle}`}
                  aria-current={isActive ? "step" : undefined}
                  className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 ${
                    isActive
                      ? isLightSurface
                        ? "bg-slate-900"
                        : "bg-white"
                      : isLightSurface
                      ? "hover:bg-slate-900/8"
                      : "hover:bg-white/10"
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${isActive ? "bg-blue-500" : isLightSurface ? "bg-slate-500" : "bg-slate-300"}`} />
                  <span className="sr-only">{ch.num} {ch.shortTitle}</span>
                </button>
              );
            })}
          </nav>

          {/* Right: language switcher */}
          <div className="flex shrink-0 items-center gap-2">
            <LanguageSwitcher compact />
          </div>
        </div>
      </header>

      {/* Mobile compact bottom chapter bar (< 768px) */}
      <nav
        aria-label="Chapter progress"
        className={`fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-full border px-2.5 py-1.5 md:hidden ${
          isLightSurface
            ? "border-slate-300/80 bg-white/95 text-slate-900 shadow-md"
            : "border-white/15 bg-[#0b1222]/92 text-slate-100 shadow-lg"
        }`}
      >
        {chapters.map((ch, idx) => {
          const isActive = idx === activeChapterIdx;
          return (
            <button
              key={ch.id}
              type="button"
              onClick={() => onSelectChapter(idx)}
              aria-label={`Jump to chapter ${ch.num}`}
              aria-current={isActive ? "step" : undefined}
              className={`flex h-7 w-7 items-center justify-center rounded-full transition-all ${
                isActive
                  ? "bg-blue-600"
                  : isLightSurface
                  ? "hover:bg-slate-900/8"
                  : "hover:bg-white/10"
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${isActive ? "bg-white" : isLightSurface ? "bg-slate-500" : "bg-slate-300"}`} />
              <span className="sr-only">{ch.num} {ch.shortTitle}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
