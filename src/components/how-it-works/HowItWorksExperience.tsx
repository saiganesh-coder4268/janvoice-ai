"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowRight, MapPin } from "lucide-react";
import { useI18n } from "@/lib/i18n/I18nContext";
import { useLiveComplaints } from "@/lib/hooks/useLiveComplaints";
import { StoryNavigation } from "./StoryNavigation";
import { StoryNarration } from "./StoryNarration";
import {
  AuthorityDeskInline,
  buildWardBarsData,
  CityGridLabelsOverlay,
  FieldProgressInline,
  LetterboxedProofStage,
  PriorityLegendInline,
  ProofCaseSelectorInline,
  StructuredTagsInline,
  VoiceCaptureInline,
} from "./ChapterVisuals";
import type { HowItWorksScene as HowItWorksSceneType } from "./engine/HowItWorksScene";
import {
  CHAPTER_COLOR_SCRIPT,
  clamp01,
  resolveActiveChapterWithHysteresis,
  SceneBarProjection,
  STORY_CHAPTER_COUNT,
} from "./storyTypes";

function subscribeMedia(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getReducedMotionSnapshot() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function subscribeSaveData(callback: () => void) {
  if (typeof navigator === "undefined") return () => {};
  const conn = (navigator as Navigator & { connection?: EventTarget & { saveData?: boolean } })
    .connection;
  conn?.addEventListener?.("change", callback);
  return () => conn?.removeEventListener?.("change", callback);
}

function getSaveDataSnapshot() {
  if (typeof navigator === "undefined") return false;
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return Boolean(conn?.saveData);
}

function parseChapterHash(hash: string): number | null {
  const m = hash.match(/^#chapter-([1-9])$/);
  if (!m) return null;
  const idx = Number(m[1]) - 1;
  return idx >= 0 && idx < STORY_CHAPTER_COUNT ? idx : null;
}

export function HowItWorksExperience() {
  const { t, locale } = useI18n();
  const { complaints } = useLiveComplaints();
  const reducedMotion = useSyncExternalStore(
    subscribeMedia,
    getReducedMotionSnapshot,
    () => false
  );
  const saveData = useSyncExternalStore(
    subscribeSaveData,
    getSaveDataSnapshot,
    () => false
  );

  const stageHostRef = useRef<HTMLDivElement>(null);
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLElement>(null);
  const sceneRef = useRef<HowItWorksSceneType | null>(null);

  const [activeChapterIdx, setActiveChapterIdx] = useState(0);
  const activeIdxRef = useRef(0);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [webglReady, setWebglReady] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);
  const [proofCaseIdx, setProofCaseIdx] = useState(0);
  const [projectedBars, setProjectedBars] = useState<SceneBarProjection[]>([]);

  const chapters = t.howItWorksPage.chapters;
  const wardBarsData = useMemo(() => buildWardBarsData(complaints), [complaints]);
  const initialWardBarsRef = useRef(wardBarsData);

  const scrollToChapter = useCallback(
    (idx: number, instant = false) => {
      const clampedIdx = Math.max(0, Math.min(chapters.length - 1, idx));
      const target = trackRef.current?.querySelector<HTMLElement>(
        `[data-chapter-idx="${clampedIdx}"]`
      );
      if (!target) return;

      activeIdxRef.current = clampedIdx;
      setActiveChapterIdx(clampedIdx);

      if (typeof window !== "undefined") {
        window.history.replaceState(null, "", `#${chapters[clampedIdx].id}`);
      }

      target.scrollIntoView({
        behavior: instant || reducedMotion ? "auto" : "smooth",
        block: "start",
      });
    },
    [chapters, reducedMotion]
  );

  // Lazy-mount WebGL diorama after initial LCP poster paint via IntersectionObserver + dynamic import
  useEffect(() => {
    const stageHost = stageHostRef.current;
    const canvasHost = canvasHostRef.current;
    if (!stageHost || !canvasHost) return;

    if (reducedMotion || saveData || webglFailed) {
      return;
    }

    let instance: HowItWorksSceneType | null = null;
    let disposed = false;
    let idleTimer: ReturnType<typeof setTimeout> | null = null;

    const bootScene = async () => {
      if (disposed || instance) return;
      try {
        const { HowItWorksScene } = await import("./engine/HowItWorksScene");
        if (disposed || instance) return;
        const isMobileViewport = window.innerWidth < 768;
        instance = new HowItWorksScene(canvasHost, false, {
          maxDpr: isMobileViewport ? 1.5 : 2,
          wardBarsData: initialWardBarsRef.current,
          onFirstFrame: () => setWebglReady(true),
          onContextLost: () => setWebglFailed(true),
          onBarsProjected: (bars) => setProjectedBars(bars),
        });
        sceneRef.current = instance;
        await instance.startAsync();
      } catch {
        if (!disposed) setWebglFailed(true);
      }
    };

    let detachTrigger: (() => void) | null = null;

    const scheduleBoot = () => {
      const triggerNow = () => {
        if (idleTimer !== null) clearTimeout(idleTimer);
        window.removeEventListener("pointerdown", triggerNow);
        window.removeEventListener("pointermove", triggerNow);
        window.removeEventListener("wheel", triggerNow);
        window.removeEventListener("scroll", triggerNow);
        window.removeEventListener("keydown", triggerNow);
        window.removeEventListener("touchstart", triggerNow);
        void bootScene();
      };
      detachTrigger = () => {
        window.removeEventListener("pointerdown", triggerNow);
        window.removeEventListener("pointermove", triggerNow);
        window.removeEventListener("wheel", triggerNow);
        window.removeEventListener("scroll", triggerNow);
        window.removeEventListener("keydown", triggerNow);
        window.removeEventListener("touchstart", triggerNow);
      };
      window.addEventListener("pointerdown", triggerNow, { passive: true, once: true });
      window.addEventListener("pointermove", triggerNow, { passive: true, once: true });
      window.addEventListener("wheel", triggerNow, { passive: true, once: true });
      window.addEventListener("scroll", triggerNow, { passive: true, once: true });
      window.addEventListener("keydown", triggerNow, { passive: true, once: true });
      window.addEventListener("touchstart", triggerNow, { passive: true, once: true });
      // Gracefully defer unattended WebGL shader compile past initial page-load interactive window
      idleTimer = setTimeout(triggerNow, 5800);
    };

    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          scheduleBoot();
          io.disconnect();
        }
      },
      { threshold: 0.01, rootMargin: "120px" }
    );
    io.observe(stageHost);

    return () => {
      disposed = true;
      io.disconnect();
      detachTrigger?.();
      if (idleTimer !== null) clearTimeout(idleTimer);
      if (instance) {
        instance.dispose();
        sceneRef.current = null;
      }
    };
  }, [reducedMotion, saveData, webglFailed]);

  // Synchronized master ScrollTrigger + single chapter hysteresis state machine + #chapter-N support
  useEffect(() => {
    const article = trackRef.current;
    if (!article) return;

    gsap.registerPlugin(ScrollTrigger);
    let lastUiUpdate = 0;

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: article,
        start: "top top",
        end: "bottom bottom",
        scrub: true,
        onUpdate: (self) => {
          const p = clamp01(self.progress);
          sceneRef.current?.setTargetProgress(p);

          const nextIdx = resolveActiveChapterWithHysteresis(
            p,
            activeIdxRef.current,
            chapters.length
          );
          if (nextIdx !== activeIdxRef.current) {
            activeIdxRef.current = nextIdx;
            setActiveChapterIdx(nextIdx);
          }

          const now = performance.now();
          if (now - lastUiUpdate > 32) {
            lastUiUpdate = now;
            setScrollProgress(p);
          }
        },
      });
    }, article);

    // Handle deep link on initial load or hashchange
    const syncFromHash = () => {
      const idx = parseChapterHash(window.location.hash);
      if (idx !== null) {
        requestAnimationFrame(() => scrollToChapter(idx, true));
      }
    };
    syncFromHash();
    window.addEventListener("hashchange", syncFromHash);

    return () => {
      window.removeEventListener("hashchange", syncFromHash);
      ctx.revert();
    };
  }, [chapters.length, scrollToChapter]);

  // Keyboard navigation across chapters (Arrows / PageUp / PageDown / Home / End)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.getAttribute("role") === "slider" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === "ArrowDown" || e.key === "ArrowRight" || e.key === "PageDown") {
        e.preventDefault();
        scrollToChapter(activeIdxRef.current + 1);
      } else if (e.key === "ArrowUp" || e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        scrollToChapter(activeIdxRef.current - 1);
      } else if (e.key === "Home") {
        e.preventDefault();
        scrollToChapter(0);
      } else if (e.key === "End") {
        e.preventDefault();
        scrollToChapter(chapters.length - 1);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [chapters.length, scrollToChapter]);

  const activeChapter = chapters[activeChapterIdx] ?? chapters[0];
  const useStaticPoster = reducedMotion || saveData || webglFailed || !webglReady;

  const navItems = useMemo(
    () =>
      chapters.map((ch) => ({
        id: ch.id,
        num: ch.num,
        shortTitle: ch.shortTitle,
      })),
    [chapters]
  );

  return (
    <MotionConfig reducedMotion="user">
      <div
        ref={stageHostRef}
        data-active-chapter={activeChapterIdx + 1}
        data-webgl-active={!useStaticPoster ? "true" : "false"}
        className="relative min-h-screen w-full overflow-x-clip bg-[#07141f] selection:bg-[#2563EB]/30 selection:text-white"
      >
        {/* Continuous Color Script Atmosphere Layer */}
        <div
          aria-hidden="true"
          className="fixed inset-0 z-0 transition-all duration-700"
          style={{
            background:
              CHAPTER_COLOR_SCRIPT[Math.min(activeChapterIdx, CHAPTER_COLOR_SCRIPT.length - 1)],
          }}
        />

        {/* 3D Stylized WebGL Diorama Canvas Layer (non-blocking pointer pass-through) */}
        <div
          ref={canvasHostRef}
          aria-hidden="true"
          className="fixed inset-0 z-0 pointer-events-none"
        />

        {/* Static WebP Fallback Poster Sequence (active for reduced-motion / Save-Data / WebGL loss / pre-first-frame) */}
        <div
          aria-hidden="true"
          className={`fixed inset-0 z-0 pointer-events-none transition-opacity duration-500 ${
            useStaticPoster ? "opacity-100" : "opacity-0"
          }`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/how-it-works/chapter-${activeChapterIdx + 1}.webp`}
            alt=""
            fetchPriority="high"
            className="h-full w-full object-cover"
          />
        </div>

        {/* Minimal Restrained Story Navigation Header + 9-Dot Chapter Rail */}
        <StoryNavigation
          chapters={navItems}
          activeChapterIdx={activeChapterIdx}
          scrollProgress={scrollProgress}
          onSelectChapter={scrollToChapter}
        />
        <StoryNarration
          chapterIndex={activeChapterIdx}
          title={activeChapter.title}
          copy={activeChapter.copy}
          locale={locale}
          reducedMotion={reducedMotion}
        />

        {/* Chapter 05: Live 3D-Projected Ward Bar Labels over City Grid */}
        <CityGridLabelsOverlay bars={projectedBars} visible={activeChapterIdx === 4} />

        {/* Chapter 08: Full-Bleed Edge-to-Edge Letterboxed Before/After Stage */}
        <AnimatePresence>
          {activeChapterIdx === 7 && (
            <motion.div
              key="proof-letterbox"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
              className="fixed inset-0 z-10 pointer-events-none"
            >
              <LetterboxedProofStage caseIdx={proofCaseIdx} />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Directional Deep-Teal Gradient Scrim (Desktop Left-Third Only — >=4.5:1 Contrast without #000000) */}
        <div
          aria-hidden="true"
          className="hidden md:block pointer-events-none fixed inset-y-0 left-0 z-20 w-[46%] lg:w-[42%]"
          style={{
            background:
              "linear-gradient(90deg, rgba(7,20,31,0.9) 0%, rgba(7,20,31,0.68) 58%, rgba(7,20,31,0.18) 84%, transparent 100%)",
          }}
        />

        {/* Screen Reader Live Chapter Announcement */}
        <div role="status" aria-live="polite" className="sr-only">
          {`${activeChapter.num} — ${activeChapter.title}. ${activeChapter.copy}`}
        </div>

        {/* ONE Spatial Layout System: Desktop Left-Third Editorial Container / Mobile Compact Bottom Sheet */}
        <div className="fixed inset-x-3 bottom-16 z-30 md:inset-x-auto md:left-8 lg:left-14 md:top-[20%] md:bottom-8 md:w-[min(420px,42vw)] lg:w-[420px] md:max-w-[420px] flex md:items-center pointer-events-none">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeChapter.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.25, ease: "easeOut" }}
              className="pointer-events-auto w-full max-h-[38vh] md:max-h-[72vh] overflow-y-auto md:overflow-visible rounded-2xl md:rounded-none bg-[#07141f]/92 md:bg-transparent border border-white/15 md:border-none px-4 py-3.5 md:p-0 shadow-2xl md:shadow-none space-y-2.5 md:space-y-3.5"
            >
              {/* Serif Chapter Numeral (no decorative mono label) */}
              <span className="block font-botanical text-2xl md:text-4xl text-sky-300/90 leading-none tabular-nums">
                {activeChapter.num}
              </span>

              {/* Primary Display Serif Headline (40-64px desktop) */}
              <h1 className="font-editorial font-normal text-[1.75rem] sm:text-[2.15rem] md:text-[clamp(2.5rem,3.6vw,3.75rem)] leading-[1.06] tracking-[-0.025em] text-slate-50">
                {activeChapter.title}
              </h1>

              {/* Telugu Subtitle directly beneath chapter title */}
              {locale !== "te" ? (
                <p
                  lang="te"
                  className="text-sm md:text-[15px] text-sky-200/90 leading-snug"
                  style={{ fontFamily: "'Noto Sans Telugu', var(--font-sans), sans-serif" }}
                >
                  {activeChapter.teluguSubtitle}
                </p>
              ) : (
                <p className="text-sm md:text-[15px] text-sky-200/90 leading-snug">
                  {activeChapter.teluguSubtitle}
                </p>
              )}

              {/* Concise Plain-Language Copy */}
              <p className="text-[15px] sm:text-base md:text-[17px] leading-[1.55] text-slate-200">
                {activeChapter.copy}
              </p>

              {/* Focused Contextual Interaction Inside the Single Left-Third Container */}
              {activeChapterIdx === 1 && <VoiceCaptureInline liveComplaints={complaints} />}
              {activeChapterIdx === 3 && <StructuredTagsInline liveComplaints={complaints} />}
              {activeChapterIdx === 4 && <PriorityLegendInline />}
              {activeChapterIdx === 5 && <AuthorityDeskInline liveComplaints={complaints} />}
              {activeChapterIdx === 6 && <FieldProgressInline />}
              {activeChapterIdx === 7 && (
                <ProofCaseSelectorInline
                  caseIdx={proofCaseIdx}
                  onSelectCase={setProofCaseIdx}
                />
              )}

              {/* Chapter 09 Editorial Quote + Clear Direct Actions */}
              {activeChapterIdx === 8 && (
                <div className="pt-2 border-t border-white/15 space-y-3">
                  <blockquote className="font-editorial italic text-base md:text-lg text-amber-100/95 leading-snug">
                    &ldquo;{t.howItWorksPage.finaleQuote}&rdquo;
                  </blockquote>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Link
                      href="/citizen/new"
                      className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-5 rounded-full bg-[#2563EB] hover:bg-blue-500 text-white text-sm font-semibold transition-colors"
                    >
                      <span>{t.howItWorksPage.finaleCtaReport}</span>
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </Link>
                    <Link
                      href="/map"
                      className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-5 rounded-full bg-white/12 hover:bg-white/20 text-white border border-white/25 text-sm font-medium transition-colors"
                    >
                      <MapPin className="w-4 h-4 text-sky-300 shrink-0" />
                      <span>{t.howItWorksPage.finaleCtaMap}</span>
                    </Link>
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Scroll Anchor Track (`#chapter-1` .. `#chapter-9` exact 1:1 progress geometry) */}
        <main id="main-content" className="relative z-0">
          <article ref={trackRef} aria-label="JanVoice story chapters">
            {chapters.map((ch, idx) => (
              <section
                key={ch.id}
                id={ch.id}
                data-chapter-idx={idx}
                aria-label={`${ch.num}: ${ch.shortTitle}`}
                className={idx < chapters.length - 1 ? "h-[110vh] w-full" : "h-screen w-full"}
              />
            ))}
          </article>
        </main>
      </div>
    </MotionConfig>
  );
}
