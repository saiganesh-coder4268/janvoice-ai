"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import Image from "next/image";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { ArrowDown, ArrowRight, ArrowUpRight, MapPin } from "lucide-react";
import { useI18n } from "@/lib/i18n/I18nContext";
import { StoryHeaderV3 } from "../v3/StoryHeaderV3";
import type { CinematicPerfStats, CinematicStoryDirector as DirectorType } from "./CinematicStoryDirector";

const CHAPTER_RANGES: Array<[number, number, number]> = [
  [0.0, 0.17, 0.08],   // 0: Notice
  [0.17, 0.34, 0.29],  // 1: Speak
  [0.34, 0.5, 0.41],   // 2: Understand
  [0.5, 0.68, 0.62],   // 3: Focus
  [0.68, 0.84, 0.8],   // 4: Track & Verify
  [0.84, 1.0, 0.99],   // 5: Resolved & Finale
];

const HYSTERESIS = 0.014;

function computeChapterIndex(p: number, prevIdx: number): number {
  const [curStart, curEnd] = CHAPTER_RANGES[prevIdx] || CHAPTER_RANGES[0];
  if (p >= curStart - HYSTERESIS && p <= curEnd + HYSTERESIS) {
    // Allow boundary step cleanly past hysteresis margin
    if (p > curEnd + HYSTERESIS && prevIdx < 5) return Math.min(5, prevIdx + 1);
    if (p < curStart - HYSTERESIS && prevIdx > 0) return Math.max(0, prevIdx - 1);
    return prevIdx;
  }
  for (let i = 0; i < CHAPTER_RANGES.length; i++) {
    if (p >= CHAPTER_RANGES[i][0] && p <= CHAPTER_RANGES[i][1]) return i;
  }
  return p >= 0.84 ? 5 : 0;
}

function subscribeReducedMotion(cb: () => void) {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function getReducedMotion() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Full 6-Scene Continuous Interactive WebGL Story View:
 * Connects citizen discovery, voice reporting, structured AI intelligence, authority triage,
 * dawn verification transparency, and open-sky 1d28a1d sunlit civic finale inside one street world.
 */
export function CinematicStoryView() {
  const { t } = useI18n();
  const reducedMotion = useSyncExternalStore(subscribeReducedMotion, getReducedMotion, () => false);

  const stageRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLElement>(null);
  const directorRef = useRef<DirectorType | null>(null);
  const copyRef = useRef(t.howItWorksV3);

  const [ready, setReady] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [progress, setProgress] = useState(0);
  const [activeChapterIdx, setActiveChapterIdx] = useState(0);
  const [stats, setStats] = useState<CinematicPerfStats | null>(null);

  const chapters = t.howItWorksV3.chapters;
  const activeChapter = chapters[activeChapterIdx] || chapters[0];
  const isLightSurface = progress >= 0.78;
  const isFinaleOpen = progress >= 0.92;

  const headerChapters = useMemo(
    () =>
      chapters.map((c) => ({
        id: c.id,
        num: c.num,
        shortTitle: c.shortTitle,
      })),
    [chapters]
  );

  // Sync runtime language changes cleanly into 3D hardware canvas textures
  useEffect(() => {
    copyRef.current = t.howItWorksV3;
    directorRef.current?.setCopy(t.howItWorksV3);
  }, [t.howItWorksV3]);

  useEffect(() => {
    const host = stageRef.current;
    if (!host) return;

    let disposed = false;
    let instance: DirectorType | null = null;

    const init = async () => {
      const { CinematicStoryDirector } = await import("./CinematicStoryDirector");
      if (disposed) return;
      instance = new CinematicStoryDirector(host, copyRef.current, {
        reducedMotion,
        onFirstFrame: () => setReady(true),
        onStats: (s) => setStats(s),
        onContextLost: () => setContextLost(true),
      });
      directorRef.current = instance;
      await instance.startAsync();
    };

    void init();

    return () => {
      disposed = true;
      if (instance) {
        instance.dispose();
        directorRef.current = null;
      }
    };
  }, [reducedMotion]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    gsap.registerPlugin(ScrollTrigger);
    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: track,
        start: "top top",
        end: "bottom bottom",
        scrub: true,
        onUpdate: (self) => {
          const p = Math.max(0, Math.min(1, self.progress));
          setProgress(p);
          setActiveChapterIdx((prev) => computeChapterIndex(p, prev));
          directorRef.current?.setTargetProgress(p);
        },
      });
    }, track);

    return () => ctx.revert();
  }, []);

  const jumpToChapter = (idx: number) => {
    const clampedIdx = Math.max(0, Math.min(5, idx));
    const maxS = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const targetP = CHAPTER_RANGES[clampedIdx][2];
    window.scrollTo({
      top: Math.round(targetP * maxS),
      behavior: reducedMotion ? "auto" : "smooth",
    });
  };

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.target instanceof HTMLInputElement || ev.target instanceof HTMLTextAreaElement) return;
      if (ev.key >= "1" && ev.key <= "6") {
        jumpToChapter(Number(ev.key) - 1);
      } else if (ev.key === "PageDown" || (ev.key === "ArrowRight" && ev.altKey)) {
        ev.preventDefault();
        jumpToChapter(activeChapterIdx + 1);
      } else if (ev.key === "PageUp" || (ev.key === "ArrowLeft" && ev.altKey)) {
        ev.preventDefault();
        jumpToChapter(activeChapterIdx - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <MotionConfig reducedMotion="user">
      <div
        data-story-ready={ready ? "true" : "false"}
        data-chapter={activeChapterIdx + 1}
        data-finale={isFinaleOpen ? "true" : "false"}
        data-shot={stats?.shot ?? ""}
        data-fps={stats?.fps ?? ""}
        data-frame-ms={stats?.avgFrameMs ?? ""}
        data-tier={stats?.tier ?? ""}
        className={`relative min-h-screen w-full overflow-x-clip transition-colors duration-700 ${
          isLightSurface ? "bg-[#cbe1f6]" : "bg-[#131e2c]"
        }`}
      >
        {/* Fixed Full-Viewport Real-Time WebGL World */}
        <div
          ref={stageRef}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0"
        />

        {/* Graceful Fallback Notice if WebGL Context Fails */}
        {contextLost && (
          <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/95 p-6 text-center text-white">
            <div className="max-w-md space-y-4">
              <p className="text-lg font-medium">{activeChapter.headline}</p>
              <p className="text-sm text-slate-300">{activeChapter.supportingCopy}</p>
              <Link
                href="/how-it-works?story=illustrated"
                className="inline-flex items-center gap-2 rounded-full bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white"
              >
                <span>Open Illustrated Edition</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        )}

        {/* Adaptive Scrim Preserving Open-Sky Zenith (Scene 06) and Legible Twilight Copy (Scenes 01–05) */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-10 transition-opacity duration-500"
        >
          {!isFinaleOpen ? (
            <>
              <div
                className="hidden h-full w-full md:block"
                style={{
                  background: isLightSurface
                    ? "linear-gradient(12deg, rgba(232,243,253,0.88) 0%, rgba(232,243,253,0.45) 30%, rgba(232,243,253,0) 58%)"
                    : "linear-gradient(12deg, rgba(10,16,26,0.88) 0%, rgba(10,16,26,0.52) 28%, rgba(10,16,26,0) 56%)",
                }}
              />
              <div
                className="block h-[42%] w-full md:hidden"
                style={{
                  background: isLightSurface
                    ? "linear-gradient(180deg, rgba(232,243,253,0.92) 0%, rgba(232,243,253,0.55) 60%, rgba(232,243,253,0) 100%)"
                    : "linear-gradient(180deg, rgba(12,20,30,0.88) 0%, rgba(12,20,30,0.48) 58%, rgba(12,20,30,0) 100%)",
                }}
              />
            </>
          ) : (
            <div
              className="h-[62%] w-full"
              style={{
                background:
                  "linear-gradient(180deg, rgba(239,246,252,0.95) 0%, rgba(233,243,251,0.82) 55%, rgba(233,243,251,0) 100%)",
              }}
            />
          )}
        </div>

        <StoryHeaderV3
          chapters={headerChapters}
          activeChapterIdx={activeChapterIdx}
          scrollProgress={progress}
          isLightSurface={isLightSurface}
          onSelectChapter={jumpToChapter}
        />

        {/* Single Strictly Crossfading Editorial Chapter Layer (`250ms transition, zero overlap`) */}
        <AnimatePresence mode="wait">
          {!isFinaleOpen ? (
            <motion.div
              key={`chapter-${activeChapterIdx}`}
              initial={{ opacity: 0, y: reducedMotion ? 0 : 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: reducedMotion ? 0 : -6 }}
              transition={{ duration: reducedMotion ? 0.05 : 0.25, ease: "easeOut" }}
              className="pointer-events-none fixed inset-x-4 top-16 z-30 md:inset-x-auto md:top-auto md:bottom-10 md:left-8 md:w-[min(370px,31vw)] lg:left-12 lg:w-[385px]"
            >
              <div className="pointer-events-auto space-y-2 md:space-y-2.5">
                <div
                  className={`font-mono text-[10px] font-semibold uppercase tracking-[0.22em] ${
                    isLightSurface ? "text-blue-700" : "text-sky-300"
                  }`}
                >
                  {activeChapter.num} · {activeChapter.shortTitle}
                </div>
                <h1
                  className={`font-botanical text-[1.72rem] font-semibold leading-[1.06] tracking-[-0.025em] sm:text-[2.1rem] md:text-[clamp(2.05rem,2.7vw,2.9rem)] ${
                    isLightSurface ? "text-slate-950" : "text-white"
                  }`}
                >
                  {activeChapter.headline}
                </h1>
                <p
                  lang="te"
                  className={`text-sm font-medium leading-snug md:text-[14px] ${
                    isLightSurface ? "text-blue-800" : "text-sky-200"
                  }`}
                >
                  {activeChapter.teluguLine}
                </p>
                <p
                  className={`max-w-[36ch] text-[15px] leading-relaxed md:text-[16px] ${
                    isLightSurface ? "text-slate-800" : "text-slate-100"
                  }`}
                >
                  {activeChapter.supportingCopy}
                </p>
              </div>
            </motion.div>
          ) : (
            <motion.section
              key="finale-1d28a1d"
              aria-label="JanVoice closing statement"
              initial={{ opacity: 0, y: reducedMotion ? 0 : 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reducedMotion ? 0.05 : 0.3, ease: "easeOut" }}
              className="fixed inset-0 z-30 flex flex-col justify-between pt-20 pb-20 sm:pt-28 sm:pb-10"
            >
              <div className="mx-auto w-full max-w-[860px] space-y-4 px-5 text-center sm:px-10">
                <div className="inline-flex items-center justify-center opacity-95">
                  <Image
                    src="/janvoice-logo-sticker.png"
                    alt={t.common.appName}
                    width={160}
                    height={44}
                    className="h-7 w-auto object-contain sm:h-8"
                  />
                </div>

                <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.26em] text-emerald-700">
                  {activeChapter.num} · {activeChapter.shortTitle}
                </div>

                <blockquote className="font-editorial pb-1 text-3xl font-normal leading-[1.18] tracking-[-0.025em] text-slate-950 sm:text-5xl lg:text-[3.1rem]">
                  “{t.howItWorksV3.finaleMotto}”
                </blockquote>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <Link
                    href="/citizen/new"
                    className="inline-flex items-center gap-2 rounded-full bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white shadow-md transition-colors hover:bg-blue-700"
                  >
                    <span>{t.howItWorksV3.finaleCtaReport}</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>

                  <Link
                    href="/map"
                    className="inline-flex items-center gap-2 rounded-full border border-slate-300 bg-white/95 px-6 py-2.5 text-sm font-semibold text-slate-900 shadow-xs transition-colors hover:bg-white"
                  >
                    <MapPin className="h-4 w-4 text-blue-600" />
                    <span>{t.howItWorksV3.finaleCtaMap}</span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-slate-500" />
                  </Link>

                  <Link
                    href="/"
                    className="inline-flex items-center gap-1 rounded-full border border-slate-300/80 bg-white/90 px-4 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:bg-white hover:text-slate-950"
                  >
                    <span>{t.howItWorksV3.backToHome}</span>
                  </Link>
                </div>
              </div>

              <div className="px-4 pb-2 text-center">
                <span className="inline-block rounded-full border border-slate-200/80 bg-white/92 px-4 py-1.5 font-mono text-[11px] text-slate-700 shadow-xs">
                  {t.howItWorksV3.humanSupportsNote}
                </span>
              </div>
            </motion.section>
          )}
        </AnimatePresence>

        {/* Opening Subtle Scroll Cue (`disappears cleanly once user scrolls`) */}
        {progress < 0.04 && !isFinaleOpen && (
          <div className="pointer-events-none fixed right-6 bottom-8 z-20 hidden items-center gap-2 rounded-full border border-white/15 bg-[#0b1222]/85 px-3.5 py-2 text-xs font-medium text-slate-200 md:flex">
            <span>{t.howItWorksV3.scrollHint}</span>
            <ArrowDown className="h-3.5 w-3.5 animate-bounce text-sky-400" />
          </div>
        )}

        {/* Continuous 6-Scene Scroll Timeline Track (`1050vh`) */}
        <main id="main-content" className="relative z-0">
          <article ref={trackRef} aria-label="JanVoice six-chapter story journey">
            <section className="h-[1050vh] w-full" />
          </article>
        </main>
      </div>
    </MotionConfig>
  );
}
