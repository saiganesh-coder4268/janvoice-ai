"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import Image from "next/image";
import Lenis from "lenis";
import { ArrowDown, ArrowRight, ArrowUpRight, MapPin, Pause, Play } from "lucide-react";
import { useI18n } from "@/lib/i18n/I18nContext";
import { StoryHeaderV3 } from "../v3/StoryHeaderV3";
import type { LivingCityDirector as DirectorType } from "./LivingCityDirector";

const CHAPTER_TARGETS = [0.02, 0.28, 0.42, 0.62, 0.8, 0.995];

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
 * Full 6-Scene Living City Story Experience (`/how-it-works` default):
 * Preserves existing ?story=3d (V5.1) and ?story=illustrated fallbacks while presenting
 * an asset-driven coastal urban district, real character interactions, and 1d28a1d morning finale.
 */
export function LivingCityView() {
  const { t } = useI18n();
  const reducedMotion = useSyncExternalStore(subscribeReducedMotion, getReducedMotion, () => false);

  const stageRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLElement>(null);
  const hairlineRef = useRef<HTMLDivElement>(null);
  const scrollCueRef = useRef<HTMLDivElement>(null);
  const directorRef = useRef<DirectorType | null>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const copyRef = useRef(t.howItWorksV3);
  const scrollProgressRef = useRef(0);

  const [ready, setReady] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [activeChapterIdx, setActiveChapterIdx] = useState(0);
  const [isLightSurface, setIsLightSurface] = useState(false);
  const [isFinaleOpen, setIsFinaleOpen] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);

  const chapters = t.howItWorksV3.chapters;
  const activeChapter = chapters[activeChapterIdx] || chapters[0];

  const headerChapters = useMemo(
    () =>
      chapters.map((c) => ({
        id: c.id,
        num: c.num,
        shortTitle: c.shortTitle,
      })),
    [chapters]
  );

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
      const { LivingCityDirector } = await import("./LivingCityDirector");
      if (disposed) return;
      instance = new LivingCityDirector(host, copyRef.current, {
        reducedMotion,
        onReady: () => setReady(true),
        onChapterChange: (idx) => setActiveChapterIdx(idx),
        onLightSurfaceChange: (light) => setIsLightSurface(light),
        onFinaleChange: (fin) => setIsFinaleOpen(fin),
        onAutoProgress: (p) => {
          if (hairlineRef.current) hairlineRef.current.style.transform = `scaleX(${p})`;
          if (scrollCueRef.current) scrollCueRef.current.style.opacity = p < 0.04 ? "1" : "0";
          if (p >= 1) setIsPlaying(false);
        },
        onContextLost: () => setContextLost(true),
      });
      directorRef.current = instance;
      await instance.startAsync();
      if (!disposed && scrollProgressRef.current > 0.001) {
        instance.setTargetProgress(scrollProgressRef.current, true);
      }
    };

    void init().catch((err) => {
      console.error("[LivingCityView] Initialization failed:", err);
      setContextLost(true);
    });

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

    let cachedMaxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const updateMaxScroll = () => {
      cachedMaxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    };
    const ro = new ResizeObserver(updateMaxScroll);
    ro.observe(document.documentElement);
    window.addEventListener("resize", updateMaxScroll, { passive: true });

    const applyScrollProgress = () => {
      const p = Math.max(0, Math.min(1, window.scrollY / cachedMaxScroll));
      scrollProgressRef.current = p;
      if (directorRef.current?.isAutoPlaying()) {
        setIsPlaying(false);
      }
      if (hairlineRef.current) {
        hairlineRef.current.style.transform = `scaleX(${p})`;
      }
      if (scrollCueRef.current) {
        scrollCueRef.current.style.opacity = p < 0.04 ? "1" : "0";
      }
      directorRef.current?.setTargetProgress(p);
    };

    let rafId = 0;
    let lenis: Lenis | null = null;
    if (!reducedMotion) {
      lenis = new Lenis({
        lerp: 0.14,
        smoothWheel: true,
        wheelMultiplier: 0.96,
        touchMultiplier: 1.25,
      });
      lenisRef.current = lenis;
      lenis.on("scroll", applyScrollProgress);
      const raf = (time: number) => {
        lenis?.raf(time);
        rafId = requestAnimationFrame(raf);
      };
      rafId = requestAnimationFrame(raf);
    } else {
      window.addEventListener("scroll", applyScrollProgress, { passive: true });
    }

    applyScrollProgress();

    return () => {
      ro.disconnect();
      window.removeEventListener("resize", updateMaxScroll);
      if (reducedMotion) {
        window.removeEventListener("scroll", applyScrollProgress);
      }
      if (rafId) cancelAnimationFrame(rafId);
      if (lenis) {
        lenis.destroy();
        lenisRef.current = null;
      }
    };
  }, [reducedMotion]);

  const jumpToChapter = useCallback(
    (idx: number) => {
      const clampedIdx = Math.max(0, Math.min(5, idx));
      const maxS = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const targetTop = Math.round(CHAPTER_TARGETS[clampedIdx] * maxS);
      if (lenisRef.current && !reducedMotion) {
        lenisRef.current.scrollTo(targetTop, { duration: 1.1 });
      } else {
        window.scrollTo({
          top: targetTop,
          behavior: reducedMotion ? "auto" : "smooth",
        });
      }
    },
    [reducedMotion]
  );

  const togglePlay = useCallback(() => {
    setIsPlaying((prev) => {
      const next = !prev;
      directorRef.current?.setAutoPlay(next);
      return next;
    });
  }, []);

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
  }, [activeChapterIdx, jumpToChapter]);

  const handleExitStory = useCallback(() => {
    lenisRef.current?.stop();
    lenisRef.current?.destroy();
    lenisRef.current = null;
    directorRef.current?.prepareExit();
  }, []);

  return (
    <div
      data-story-ready={ready ? "true" : "false"}
      data-chapter={activeChapterIdx + 1}
      data-finale={isFinaleOpen ? "true" : "false"}
      className={`relative min-h-screen w-full overflow-x-clip transition-colors duration-700 ${
        isLightSurface ? "bg-[#c4ddf4]" : "bg-[#0f1b2e]"
      }`}
    >
      <style>{`
        @keyframes jvCityFadeIn {
          from { opacity: 0.92; transform: translateY(4px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      {/* Instant opening visual plate matching Frame 0 (zero wait screen or duplicate glitch) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-0 transition-opacity duration-500 ${
          ready ? "opacity-0" : "opacity-100"
        }`}
      >
        <Image
          src="/how-it-works/city-opening-frame.webp"
          alt=""
          fill
          priority
          unoptimized
          sizes="100vw"
          className="object-cover object-center"
        />
      </div>

      <div
        ref={stageRef}
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-0 transition-opacity duration-500 ${
          ready ? "opacity-100" : "opacity-0"
        }`}
      />

      <div className="pointer-events-none fixed top-0 left-0 right-0 z-[55] h-[2px] bg-white/10">
        <div ref={hairlineRef} className="h-full origin-left bg-[#2563EB]" style={{ transform: "scaleX(0)" }} />
      </div>

      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/95 p-6 text-center text-white">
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

      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-10 transition-opacity duration-500">
        {!isFinaleOpen ? (
          <>
            <div
              className="hidden h-full w-full md:block"
              style={{
                background: isLightSurface
                  ? "linear-gradient(12deg, rgba(232,243,253,0.9) 0%, rgba(232,243,253,0.48) 30%, rgba(232,243,253,0) 58%)"
                  : "linear-gradient(12deg, rgba(10,16,26,0.9) 0%, rgba(10,16,26,0.52) 28%, rgba(10,16,26,0) 56%)",
              }}
            />
            <div
              className="block h-[42%] w-full md:hidden"
              style={{
                background: isLightSurface
                  ? "linear-gradient(180deg, rgba(232,243,253,0.94) 0%, rgba(232,243,253,0.58) 60%, rgba(232,243,253,0) 100%)"
                  : "linear-gradient(180deg, rgba(12,20,30,0.9) 0%, rgba(12,20,30,0.5) 58%, rgba(12,20,30,0) 100%)",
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
        scrollProgress={0}
        isLightSurface={isLightSurface}
        onSelectChapter={jumpToChapter}
        onExitHome={handleExitStory}
      />

      {ready && !isFinaleOpen && (
        <div className="fixed right-4 bottom-[4.35rem] z-40 md:top-16 md:right-10 md:bottom-auto">
          <button
            type="button"
            onClick={togglePlay}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-white/20 bg-[#0b1222]/92 px-3.5 py-1.5 text-xs font-medium text-slate-100 shadow-sm hover:bg-[#13203b]"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5 text-blue-500" /> : <Play className="h-3.5 w-3.5 text-blue-500" />}
            <span>{isPlaying ? "Pause Film" : "Play Story"}</span>
          </button>
        </div>
      )}

      {!isFinaleOpen ? (
        <div
          key={`city-chapter-${activeChapterIdx}`}
          style={{ animation: reducedMotion ? "none" : "jvCityFadeIn 200ms ease-out both" }}
          className="pointer-events-none fixed inset-x-4 top-16 z-30 md:inset-x-auto md:top-auto md:bottom-10 md:left-8 md:w-[min(370px,31vw)] lg:left-12 lg:w-[385px]"
        >
          <div className="pointer-events-auto space-y-2 md:space-y-2.5">
            <div
              className={`text-[11px] font-semibold uppercase tracking-[0.16em] tabular-nums ${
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
        </div>
      ) : (
        <section
          key="city-finale-1d28a1d"
          aria-label="JanVoice closing statement"
          style={{ animation: reducedMotion ? "none" : "jvCityFadeIn 260ms ease-out both" }}
          className="fixed inset-0 z-30 flex flex-col justify-between pt-20 pb-20 sm:pt-28 sm:pb-10"
        >
          <div className="mx-auto w-full max-w-[860px] space-y-4 px-5 text-center sm:px-10">
            <div className="inline-flex items-center justify-center opacity-95">
              <Image src="/janvoice-logo-sticker.png" alt={t.common.appName} width={160} height={44} className="h-7 w-auto object-contain sm:h-8" />
            </div>

            <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700 tabular-nums">
              {activeChapter.num} · {activeChapter.shortTitle}
            </div>

            <blockquote className="font-editorial pb-1 text-3xl font-normal leading-[1.18] tracking-[-0.025em] text-slate-950 sm:text-5xl lg:text-[3.1rem]">
              “{t.howItWorksV3.finaleMotto}”
            </blockquote>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link
                href="/citizen/new"
                prefetch={true}
                onClick={handleExitStory}
                className="inline-flex items-center gap-2 rounded-full bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white shadow-md transition-colors hover:bg-blue-700"
              >
                <span>{t.howItWorksV3.finaleCtaReport}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>

              <Link
                href="/map"
                prefetch={true}
                onClick={handleExitStory}
                className="inline-flex items-center gap-2 rounded-full border border-slate-300 bg-white/95 px-6 py-2.5 text-sm font-semibold text-slate-900 shadow-xs transition-colors hover:bg-white"
              >
                <MapPin className="h-4 w-4 text-blue-600" />
                <span>{t.howItWorksV3.finaleCtaMap}</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-slate-500" />
              </Link>

              <Link
                href="/"
                prefetch={true}
                onClick={handleExitStory}
                className="inline-flex items-center gap-1 rounded-full border border-slate-300/80 bg-white/90 px-4 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:bg-white hover:text-slate-950"
              >
                <span>{t.howItWorksV3.backToHome}</span>
              </Link>
            </div>
          </div>

          <div className="px-4 pb-2 text-center">
            <span className="inline-block rounded-full border border-slate-200/80 bg-white/92 px-4 py-1.5 text-[11px] font-medium text-slate-700 shadow-xs">
              {t.howItWorksV3.humanSupportsNote}
            </span>
          </div>
        </section>
      )}

      {!isFinaleOpen && (
        <div
          ref={scrollCueRef}
          className="pointer-events-none fixed right-6 bottom-8 z-20 hidden items-center gap-2 rounded-full border border-white/15 bg-[#0b1222]/85 px-3.5 py-2 text-xs font-medium text-slate-200 transition-opacity duration-300 md:flex"
        >
          <span>{t.howItWorksV3.scrollHint}</span>
          <ArrowDown className="h-3.5 w-3.5 text-sky-400" />
        </div>
      )}

      <main id="main-content" className="relative z-0">
        <article ref={trackRef} aria-label="JanVoice Living City six-chapter story journey">
          <section className="h-[1050vh] w-full" />
        </article>
      </main>
    </div>
  );
}
