"use client";

import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, MapPin } from "lucide-react";
import { useI18n } from "@/lib/i18n/I18nContext";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";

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
}: StoryHeaderV3Props) {
  const { t } = useI18n();
  const clamped = Math.max(0, Math.min(1, scrollProgress));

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
              aria-label={t.howItWorksV3.backToHome}
              className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-full px-2.5 text-xs font-medium tracking-wide transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 ${
                isLightSurface
                  ? "text-slate-800 hover:bg-slate-900/8"
                  : "text-slate-100 hover:bg-white/12"
              }`}
            >
              <ArrowLeft className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">{t.howItWorksV3.backToHome}</span>
            </Link>

            <Link
              href="/"
              className="flex min-h-[44px] items-center rounded-md px-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
            >
              <Image
                src="/janvoice-logo-sticker.png"
                alt={t.common.appName}
                width={132}
                height={36}
                preload
                className="h-6 w-auto object-contain sm:h-7"
              />
            </Link>
          </div>

          {/* Center: Compact current chapter indicator (small screens) or 6-chapter step index */}
          <nav
            aria-label="Story chapters"
            className="hidden md:flex items-center gap-1.5"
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
                  className={`group flex min-h-[36px] items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 ${
                    isActive
                      ? isLightSurface
                        ? "bg-slate-900 text-white shadow-xs"
                        : "bg-white/95 text-slate-950 shadow-xs"
                      : isLightSurface
                      ? "text-slate-600 hover:bg-slate-900/8 hover:text-slate-950"
                      : "text-slate-300 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <span className="font-mono text-[10px] opacity-75">{ch.num}</span>
                  {isActive && (
                    <span className="max-w-[115px] truncate">{ch.shortTitle}</span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right: Language switcher + direct map utility */}
          <div className="flex shrink-0 items-center gap-2">
            <LanguageSwitcher compact />
            <Link
              href="/map"
              className={`hidden sm:inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 ${
                isLightSurface
                  ? "border-slate-300 bg-white/85 text-slate-800 hover:bg-white"
                  : "border-white/20 bg-white/8 text-slate-100 hover:bg-white/16"
              }`}
            >
              <MapPin className="h-3.5 w-3.5 text-blue-500" />
              <span>{t.howItWorksV3.skipToEnd}</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Mobile compact bottom chapter bar (< 768px) */}
      <nav
        aria-label="Chapter progress"
        className={`fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-full border px-2.5 py-1.5 backdrop-blur-md md:hidden ${
          isLightSurface
            ? "border-slate-300/80 bg-white/85 text-slate-900 shadow-md"
            : "border-white/15 bg-[#0b1222]/80 text-slate-100 shadow-lg"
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
              className={`flex h-7 min-w-[28px] items-center justify-center rounded-full px-1.5 font-mono text-[10px] transition-all ${
                isActive
                  ? "bg-blue-600 font-semibold text-white"
                  : isLightSurface
                  ? "text-slate-600"
                  : "text-slate-300"
              }`}
            >
              {ch.num}
            </button>
          );
        })}
      </nav>
    </>
  );
}
