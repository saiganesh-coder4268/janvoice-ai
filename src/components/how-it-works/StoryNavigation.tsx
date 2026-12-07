"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowUpRight, ChevronDown, ChevronUp } from "lucide-react";
import { useI18n } from "@/lib/i18n/I18nContext";
import { getPrimaryNavItems } from "@/components/nav/primaryNav";
import { DynamicUtilityIsland } from "@/components/nav/DynamicUtilityIsland";
import ProfilePanel from "@/components/profile/ProfilePanel";

interface ChapterNavItem {
  id: string;
  num: string;
  shortTitle: string;
}

interface StoryNavigationProps {
  chapters: ChapterNavItem[];
  activeChapterIdx: number;
  scrollProgress: number;
  onSelectChapter: (idx: number) => void;
}

/**
 * Unobtrusive film-grade navigation chrome: feather-quiet transparent header,
 * compact hairline right-edge dot scrubber (expanding titles only on focus/hover),
 * and compact mobile progress strip. Zero bulky persistent dashboard boxes.
 */
export function StoryNavigation({
  chapters,
  activeChapterIdx,
  scrollProgress,
  onSelectChapter,
}: StoryNavigationProps) {
  const { t } = useI18n();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const isLightAct = activeChapterIdx >= 8;
  const activeItem = chapters[activeChapterIdx] || chapters[0];
  const primaryItems = getPrimaryNavItems(pathname, t);

  return (
    <>
      {/* Subtle Top Gradient Veil + Lightweight Interactive Chrome */}
      <header className="fixed top-0 left-0 right-0 z-40 pointer-events-none">
        <div
          aria-hidden="true"
          className={`absolute inset-x-0 top-0 h-24 transition-colors duration-500 ${
            isLightAct
              ? "bg-gradient-to-b from-white/75 via-white/30 to-transparent"
              : "bg-gradient-to-b from-[#070b16]/75 via-[#070b16]/30 to-transparent"
          }`}
        />

        <div className="relative max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-10 h-[66px] flex items-center justify-between gap-3">
          {/* Left: Specialized Back to Home Film Control + Compact JanVoice Mark */}
          <div className="pointer-events-auto flex items-center gap-2.5 sm:gap-3 shrink-0">
            <Link
              href="/"
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium backdrop-blur-md transition-all shadow-xs ${
                isLightAct
                  ? "bg-white/88 text-slate-900 border border-slate-300/80 hover:bg-white hover:shadow-sm"
                  : "bg-black/35 text-white border border-white/20 hover:bg-black/55"
              }`}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{t.howItWorksPage.backToHome}</span>
            </Link>

            <Link
              href="/"
              className="hidden sm:inline-flex items-center gap-2 rounded-full px-2.5 py-1 bg-white/92 border border-slate-200/85 shadow-xs transition-transform hover:-translate-y-px"
            >
              <Image
                src="/janvoice-logo-sticker.png"
                alt={t.common.appName}
                width={136}
                height={38}
                priority
                className="h-5 sm:h-6 w-auto object-contain"
              />
            </Link>
          </div>

          {/* Right: Quick Action + Compact Explore Switcher + Utility Island */}
          <div className="pointer-events-auto flex items-center gap-2">
            <Link
              href="/citizen/new"
              className={`hidden sm:inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-medium backdrop-blur-md transition-colors ${
                isLightAct
                  ? "bg-white/88 text-slate-900 border border-slate-300/80 hover:bg-white"
                  : "bg-black/35 text-white border border-white/20 hover:bg-black/55"
              }`}
            >
              <span>{t.howItWorksPage.skipExperience}</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-blue-500" />
            </Link>

            <button
              type="button"
              onClick={() => setMobileOpen((p) => !p)}
              aria-expanded={mobileOpen}
              aria-label="Explore JanVoice pages"
              className={`hidden lg:inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium backdrop-blur-md transition-colors cursor-pointer ${
                isLightAct
                  ? "bg-white/88 text-slate-900 border border-slate-300/80 hover:bg-white"
                  : "bg-black/35 text-white border border-white/20 hover:bg-black/55"
              }`}
            >
              <span>{t.nav.publicMap.split(" ")[0]} / {t.nav.gallery}</span>
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${mobileOpen ? "rotate-180" : ""}`} />
            </button>

            <DynamicUtilityIsland
              layoutPrefix="story-utility"
              showMobileMenuTrigger
              mobileMenuOpen={mobileOpen}
              onToggleMobileMenu={() => setMobileOpen((p) => !p)}
            />
          </div>
        </div>

        {/* Clean Translucent Overlay Menu for Cross-Route Continuity without cluttering the 3D Sky */}
        <AnimatePresence>
          {mobileOpen && (
            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ type: "spring", stiffness: 440, damping: 32 }}
              className="pointer-events-auto ml-auto mr-4 sm:mr-8 lg:mr-10 mt-1 max-w-xs rounded-[16px] border border-border bg-card/96 backdrop-blur-md shadow-[0_20px_48px_-12px_rgba(15,23,42,0.32)] p-2.5 flex flex-col gap-1"
            >
              {primaryItems.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center justify-between px-3 py-2 rounded-[10px] text-xs sm:text-sm font-medium transition-colors ${
                      item.isActive
                        ? "bg-muted text-foreground font-semibold"
                        : "text-foreground/85 hover:bg-muted/75"
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      {Icon && <Icon className="h-4 w-4 text-blue-600 dark:text-blue-400" />}
                      <span>{item.label}</span>
                    </span>
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        item.isActive ? "bg-blue-600" : "bg-border"
                      }`}
                    />
                  </Link>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Razor-Thin 2px Film Progress Line */}
        <div className="relative w-full h-[2px] bg-white/10">
          <div
            className="h-full bg-blue-500 origin-left transition-transform duration-100"
            style={{ transform: `scaleX(${Math.max(0.015, Math.min(1, scrollProgress))})` }}
          />
        </div>
      </header>

      {/* Desktop Ultra-Minimal Hairline Chapter Scrubber (Zero Persistent Panel Box) */}
      <nav
        aria-label="Story Chapters"
        className="hidden lg:flex fixed right-5 top-1/2 -translate-y-1/2 z-40 flex-col items-end gap-2.5"
      >
        <div className="relative flex flex-col items-end gap-2 py-2">
          {/* Quiet Vertical Spine Thread */}
          <span
            aria-hidden="true"
            className={`absolute right-[5px] top-3 bottom-3 w-px transition-colors duration-300 ${
              isLightAct ? "bg-slate-400/45" : "bg-white/20"
            }`}
          />

          {chapters.map((ch, idx) => {
            const active = idx === activeChapterIdx;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => onSelectChapter(idx)}
                aria-current={active ? "step" : undefined}
                aria-label={`${ch.num} ${ch.shortTitle}`}
                className="group relative flex items-center justify-end gap-3 py-0.5 cursor-pointer focus-visible:outline-none"
              >
                {/* Label revealed gracefully ONLY on hover/focus */}
                <span
                  className={`pointer-events-none opacity-0 translate-x-1.5 group-hover:opacity-100 group-hover:translate-x-0 group-focus-visible:opacity-100 group-focus-visible:translate-x-0 transition-all duration-200 px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap shadow-sm ${
                    isLightAct
                      ? "bg-white/95 text-slate-900 border border-slate-300/80"
                      : "bg-[#090e1c]/90 text-white border border-white/15"
                  }`}
                >
                  <span className="font-mono text-[10px] opacity-70 mr-1.5">{ch.num}</span>
                  {ch.shortTitle}
                </span>

                {/* Fine Minimal Tactile Dot */}
                <span
                  className={`relative z-10 block rounded-full transition-all duration-200 ${
                    active
                      ? "h-2.5 w-2.5 bg-blue-500 ring-4 ring-blue-500/25"
                      : isLightAct
                      ? "h-2 w-2 bg-slate-400/70 group-hover:bg-slate-800 group-hover:scale-125"
                      : "h-2 w-2 bg-white/40 group-hover:bg-white group-hover:scale-125"
                  }`}
                />
              </button>
            );
          })}
        </div>
      </nav>

      {/* Mobile Compact Chapter Pill */}
      <div className="lg:hidden fixed bottom-3 left-1/2 -translate-x-1/2 z-40">
        <div
          className={`flex items-center gap-2 rounded-full border px-3 py-1.5 backdrop-blur-md shadow-md ${
            isLightAct
              ? "bg-white/90 border-slate-300/80 text-slate-900"
              : "bg-[#0a0f1e]/85 border-white/15 text-white"
          }`}
        >
          <button
            type="button"
            disabled={activeChapterIdx <= 0}
            onClick={() => onSelectChapter(Math.max(0, activeChapterIdx - 1))}
            aria-label="Previous chapter"
            className="p-0.5 disabled:opacity-30 cursor-pointer"
          >
            <ChevronUp className="h-3.5 w-3.5" />
          </button>

          <span className="font-mono text-[10px] tracking-wider uppercase whitespace-nowrap">
            {activeItem.num} · {activeItem.shortTitle}
          </span>

          <button
            type="button"
            disabled={activeChapterIdx >= chapters.length - 1}
            onClick={() => onSelectChapter(Math.min(chapters.length - 1, activeChapterIdx + 1))}
            aria-label="Next chapter"
            className="p-0.5 disabled:opacity-30 cursor-pointer"
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <ProfilePanel />
    </>
  );
}
