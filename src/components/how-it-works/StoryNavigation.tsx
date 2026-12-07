"use client";

import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { useI18n } from "@/lib/i18n/I18nContext";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";

export interface StoryNavChapter {
  id: string;
  num: string;
  shortTitle: string;
}

interface StoryNavigationProps {
  chapters: StoryNavChapter[];
  activeChapterIdx: number;
  scrollProgress: number;
  onSelectChapter: (idx: number) => void;
}

/**
 * Minimal story chrome bar:
 * Resting state reveals ONLY back arrow, JanVoice logo, thin progress line,
 * 9-dot chapter rail, and language switch.
 * Secondary platform routes surface cleanly on header hover or focus-within.
 */
export function StoryNavigation({
  chapters,
  activeChapterIdx,
  scrollProgress,
  onSelectChapter,
}: StoryNavigationProps) {
  const { t } = useI18n();
  const clamped = Math.max(0, Math.min(1, scrollProgress));

  return (
    <>
      <header className="group fixed top-0 left-0 right-0 z-50 bg-gradient-to-b from-[#07141f]/86 via-[#07141f]/48 to-transparent transition-colors duration-300">
        {/* Hairline continuous progress line */}
        <div className="h-[2px] w-full bg-white/15">
          <div
            className="h-full origin-left bg-[#2563EB] transition-transform duration-75"
            style={{ transform: `scaleX(${clamped})` }}
          />
        </div>

        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-10 h-14 flex items-center justify-between gap-2">
          {/* Left: Back arrow + JanVoice logo */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <Link
              href="/"
              aria-label={t.howItWorksPage.backToHome}
              className="inline-flex items-center justify-center gap-1.5 min-w-[44px] min-h-[44px] px-2.5 rounded-full text-slate-100 hover:bg-white/12 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 transition-colors"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline text-xs font-medium tracking-wide">
                {t.howItWorksPage.backToHome}
              </span>
            </Link>

            <Link
              href="/"
              className="flex items-center min-h-[44px] px-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 rounded-md"
            >
              <Image
                src="/janvoice-logo-sticker.png"
                alt={t.common.appName}
                width={132}
                height={36}
                preload={true}
                className="h-6 sm:h-7 w-auto object-contain brightness-0 invert"
              />
            </Link>
          </div>

          {/* Center: 9-dot chapter rail (desktop/tablet inline in minimal header) */}
          <nav
            aria-label="Story chapters"
            className="hidden md:flex items-center gap-0.5 rounded-full px-2 py-0.5"
          >
            {chapters.map((ch, idx) => {
              const active = idx === activeChapterIdx;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => onSelectChapter(idx)}
                  aria-current={active ? "step" : undefined}
                  aria-label={`${ch.num}: ${ch.shortTitle}`}
                  title={`${ch.num} — ${ch.shortTitle}`}
                  className="group/dot relative flex items-center justify-center min-w-[28px] min-h-[44px] px-1 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-400 rounded-full"
                >
                  <span
                    className={`block rounded-full transition-all duration-250 ${
                      active
                        ? "w-5 h-2 bg-sky-300 shadow-[0_0_8px_rgba(125,211,252,0.75)]"
                        : "w-2 h-2 bg-white/40 group-hover/dot:bg-white/85"
                    }`}
                  />
                </button>
              );
            })}
          </nav>

          {/* Right: Hover/focus-revealed secondary links + always-visible Language switch */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <div className="hidden lg:flex items-center gap-1.5 opacity-0 pointer-events-none -translate-y-0.5 group-hover:opacity-100 group-hover:pointer-events-auto group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:pointer-events-auto group-focus-within:translate-y-0 transition-all duration-200">
              <Link
                href="/map"
                className="inline-flex items-center min-h-[36px] px-3 rounded-full text-xs font-medium text-slate-200 hover:text-white hover:bg-white/10 transition-colors"
              >
                {t.howItWorksPage.exploreMap}
              </Link>
              <Link
                href="/citizen"
                className="inline-flex items-center min-h-[36px] px-3 rounded-full text-xs font-medium text-slate-200 hover:text-white hover:bg-white/10 transition-colors"
              >
                {t.howItWorksPage.citizenFeed}
              </Link>
              <Link
                href="/citizen/new"
                className="inline-flex items-center gap-1 min-h-[36px] px-3.5 rounded-full text-xs font-semibold bg-[#2563EB] text-white hover:bg-blue-500 transition-colors"
              >
                <span>{t.howItWorksPage.reportIssue}</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="min-h-[44px] flex items-center">
              <LanguageSwitcher compact />
            </div>
          </div>
        </div>
      </header>

      {/* Mobile bottom 9-dot chapter rail (hidden on md+ where top rail shows cleanly) */}
      <nav
        aria-label="Mobile story chapters"
        className="md:hidden fixed bottom-2.5 left-1/2 -translate-x-1/2 z-50 flex items-center gap-0.5 rounded-full bg-[#07141f]/90 border border-white/15 px-2.5 shadow-lg"
      >
        {chapters.map((ch, idx) => {
          const active = idx === activeChapterIdx;
          return (
            <button
              key={ch.id}
              type="button"
              onClick={() => onSelectChapter(idx)}
              aria-current={active ? "step" : undefined}
              aria-label={`${ch.num}: ${ch.shortTitle}`}
              className="flex items-center justify-center min-w-[30px] min-h-[44px] cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-400 rounded-full"
            >
              <span
                className={`block rounded-full transition-all duration-200 ${
                  active ? "w-4 h-1.5 bg-sky-300" : "w-1.5 h-1.5 bg-white/45"
                }`}
              />
            </button>
          );
        })}
      </nav>
    </>
  );
}
