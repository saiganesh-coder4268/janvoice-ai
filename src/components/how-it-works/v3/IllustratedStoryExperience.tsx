"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import Image from "next/image";
import { MotionConfig, motion } from "framer-motion";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { ArrowDown, ArrowRight, ArrowUpRight, MapPin } from "lucide-react";
import { useI18n } from "@/lib/i18n/I18nContext";
import { STORY_V3_CHAPTER_COUNT, STORY_V3_SCENES } from "./storyV3Data";
import { StoryHeaderV3 } from "./StoryHeaderV3";
import { StoryRibbonSvg } from "./StoryRibbonSvg";
import { EnvironmentalEffectsCanvas } from "./EnvironmentalEffectsCanvas";
import { CivicSignalCanvas } from "./CivicSignalCanvas";
import {
  AuthorityQueueProductPanel,
  ResolutionNotificationToast,
  StatusProgressionProductBar,
  StructuredRecordProductCard,
  VoiceReportProductWidget,
} from "./ProductShowcaseCards";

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

function subscribeSaveData(cb: () => void) {
  if (typeof navigator === "undefined") return () => {};
  const conn = (navigator as Navigator & { connection?: EventTarget & { saveData?: boolean } }).connection;
  conn?.addEventListener?.("change", cb);
  return () => conn?.removeEventListener?.("change", cb);
}
function getSaveData() {
  if (typeof navigator === "undefined") return false;
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return Boolean(conn?.saveData);
}

function subscribeMobile(cb: () => void) {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia("(max-width: 767px)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}
function getIsMobile() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(max-width: 767px)").matches;
}

/**
 * The supplied scene plates are optional at runtime. Keeping this fallback in
 * the story means an incomplete art hand-off never becomes a field of broken
 * images: it remains an intentionally quiet atmospheric placeholder instead.
 */
function SceneLayers({
  scene,
  localProgress,
  reducedMotion,
  saveData,
  mobile = false,
}: {
  scene: (typeof STORY_V3_SCENES)[number];
  localProgress: number;
  reducedMotion: boolean;
  saveData: boolean;
  mobile?: boolean;
}) {
  // The commissioned illustration plates are not in this checkout. Start in
  // the intentional code-native film state instead of attempting broken image
  // loads or presenting a static fallback as a cinematic scene.
  const [hasArtwork, setHasArtwork] = useState(false);
  const drift = (localProgress - 0.5) * -1;
  const layers = mobile || saveData ? ["sky", "far", "mid"] : ["sky", "far", "mid", "fore"];

  return (
    <div className="absolute inset-0 overflow-hidden" aria-hidden="true">
      <div
        className="absolute inset-0"
        style={{
          background: `radial-gradient(circle at 76% 20%, rgba(96,165,250,.20), transparent 34%), linear-gradient(145deg, ${scene.atmosphereBg}, #081421)`,
        }}
      />
      {hasArtwork && layers.map((layer) => {
        const depth = scene.parallax[layer as keyof typeof scene.parallax];
        const scale = layer === "fore" ? 1.08 : 1.06;
        const translateX = layer === "mid" ? drift * -6 : layer === "fore" ? drift * 10 : 0;
        return (
          <div
            key={layer}
            className="absolute inset-[-5%] will-change-transform"
            style={{
              transform: reducedMotion ? "none" : `translate3d(${translateX}px, ${drift * depth}px, 0) scale(${scale + (layer === "mid" ? localProgress * 0.025 : 0)})`,
            }}
          >
            <Image
              src={`${scene.folder}/${layer}.webp`}
              alt=""
              fill
              priority={scene.id === "chapter-1" || scene.id === "chapter-2"}
              sizes="100vw"
              className="object-cover"
              onError={() => setHasArtwork(false)}
            />
          </div>
        );
      })}
      {!hasArtwork && (
        <span className="absolute bottom-5 right-5 max-w-[15rem] text-right text-[10px] font-medium tracking-[0.08em] text-white/50">
          Illustrative scene plate unavailable
        </span>
      )}
      <div className={`absolute inset-0 ${scene.scrimClass}`} />
    </div>
  );
}

/**
 * Illustrated Cinematic Story V3 (`/how-it-works` default experience).
 * Combines painterly 4-layer parallax illustrations with authentic JanVoice UI,
 * continuous SVG narrative thread, Lenis + GSAP choreography on desktop,
 * and clean native vertical rhythm on mobile or reduced-motion environments.
 */
export function IllustratedStoryExperience() {
  const { t, locale } = useI18n();
  const reducedMotion = useSyncExternalStore(subscribeReducedMotion, getReducedMotion, () => false);
  const saveData = useSyncExternalStore(subscribeSaveData, getSaveData, () => false);
  const isMobile = useSyncExternalStore(subscribeMobile, getIsMobile, () => false);

  const disableEffects = reducedMotion || saveData;
  const disableSmoothScroll = disableEffects || isMobile;

  const trackRef = useRef<HTMLElement>(null);
  const sectionRefs = useRef<(HTMLElement | null)[]>([]);
  const lenisRef = useRef<Lenis | null>(null);

  const [activeChapterIdx, setActiveChapterIdx] = useState(0);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [chapterLocalProgress, setChapterLocalProgress] = useState<number[]>(
    Array.from({ length: STORY_V3_CHAPTER_COUNT }, () => 0)
  );

  const chapters = t.howItWorksV3.chapters;
  const navItems = chapters.map((ch) => ({
    id: ch.id,
    num: ch.num,
    shortTitle: ch.shortTitle,
  }));

  // Smooth Lenis + GSAP ScrollTrigger choreography on desktop
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);

    let lenis: Lenis | null = null;
    let tickFn: ((time: number) => void) | null = null;

    if (!disableSmoothScroll) {
      lenis = new Lenis({
        lerp: 0.085,
        smoothWheel: true,
      });
      lenisRef.current = lenis;
      lenis.on("scroll", ScrollTrigger.update);
      tickFn = (time: number) => lenis?.raf(time * 1000);
      gsap.ticker.add(tickFn);
      gsap.ticker.lagSmoothing(0);
    }

    const ctx = gsap.context(() => {
      if (trackRef.current) {
        ScrollTrigger.create({
          trigger: trackRef.current,
          start: "top top",
          end: "bottom bottom",
          scrub: true,
          onUpdate: (self) => {
            setScrollProgress(self.progress);
          },
        });
      }

      sectionRefs.current.forEach((sec, idx) => {
        if (!sec) return;
        ScrollTrigger.create({
          trigger: sec,
          start: "top center",
          end: "bottom center",
          onEnter: () => setActiveChapterIdx(idx),
          onEnterBack: () => setActiveChapterIdx(idx),
          onUpdate: (self) => {
            setChapterLocalProgress((prev) => {
              if (Math.abs(prev[idx] - self.progress) < 0.01) return prev;
              const next = [...prev];
              next[idx] = self.progress;
              return next;
            });
          },
        });
      });
    }, trackRef);

    return () => {
      ctx.revert();
      if (tickFn) gsap.ticker.remove(tickFn);
      if (lenis) {
        lenis.destroy();
        lenisRef.current = null;
      }
    };
  }, [disableSmoothScroll]);

  const handleSelectChapter = useCallback(
    (idx: number) => {
      const target = sectionRefs.current[idx];
      if (!target) return;
      if (lenisRef.current && !disableSmoothScroll) {
        lenisRef.current.scrollTo(target, { offset: 0, duration: 1.05 });
      } else {
        target.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
      }
    },
    [disableSmoothScroll, reducedMotion]
  );

  const activeScene = STORY_V3_SCENES[activeChapterIdx] ?? STORY_V3_SCENES[0];
  const isFinaleLightSurface = activeChapterIdx === 5;

  return (
    <MotionConfig reducedMotion="user">
      <div
        className="relative min-h-screen w-full overflow-x-clip transition-colors duration-700"
        style={{ backgroundColor: activeScene.atmosphereBg }}
      >
        <StoryHeaderV3
          chapters={navItems}
          activeChapterIdx={activeChapterIdx}
          scrollProgress={scrollProgress}
          isLightSurface={isFinaleLightSurface}
          onSelectChapter={handleSelectChapter}
        />

        {/* ================================================================
            DESKTOP FIXED MULTIPLANE ILLUSTRATION STAGE (>= 768px)
            Cross-dissolves seamlessly across the 6 painterly depth worlds
            ================================================================ */}
        {!isMobile && (
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
          >
            {STORY_V3_SCENES.map((scene, idx) => {
              const isActive = idx === activeChapterIdx;
              const isNeighbor = Math.abs(idx - activeChapterIdx) <= 1;
              if (!isNeighbor && idx !== 0 && idx !== 5) {
                return null;
              }
              const localP = chapterLocalProgress[idx] ?? 0;
              const drift = (localP - 0.5) * -1; // Smooth subtle vertical & zoom travel

              return (
                <div
                  key={scene.id}
                  className="absolute inset-0 transition-opacity duration-700 ease-out"
                  style={{ opacity: isActive ? 1 : 0 }}
                >
                  {/* Layer 1: Atmospheric Sky Dome */}
                  <div
                    className="absolute inset-[-4%] will-change-transform"
                    style={{
                      transform: reducedMotion
                        ? "none"
                        : `translate3d(0, ${drift * scene.parallax.sky}px, 0) scale(1.06)`,
                    }}
                  >
                    <Image
                      src={`${scene.folder}/sky.webp`}
                      alt=""
                      fill
                      priority={idx <= 1}
                      sizes="100vw"
                      className="object-cover"
                    />
                  </div>

                  {/* Layer 2: Distant Skyline / Horizon */}
                  <div
                    className="absolute inset-[-4%] will-change-transform"
                    style={{
                      transform: reducedMotion
                        ? "none"
                        : `translate3d(0, ${drift * scene.parallax.far}px, 0) scale(1.06)`,
                    }}
                  >
                    <Image
                      src={`${scene.folder}/far.webp`}
                      alt=""
                      fill
                      priority={idx <= 1}
                      sizes="100vw"
                      className="object-cover"
                    />
                  </div>

                  {/* Layer 3: Midground Architecture, Citizen & Lamps */}
                  <div
                    className="absolute inset-[-4%] will-change-transform"
                    style={{
                      transform: reducedMotion
                        ? "none"
                        : `translate3d(${drift * -6}px, ${drift * scene.parallax.mid}px, 0) scale(${
                            1.06 + localP * 0.025
                          })`,
                    }}
                  >
                    <Image
                      src={`${scene.folder}/mid.webp`}
                      alt=""
                      fill
                      priority={idx <= 1}
                      sizes="100vw"
                      className={`object-cover ${idx === 1 ? "object-[72%_center] lg:object-center" : "object-center"}`}
                    />
                  </div>

                  {/* Layer 4: Foreground Botanical Framing (Desktop + motion allowed only) */}
                  {!reducedMotion && !saveData && (
                    <div
                      className="absolute inset-[-5%] will-change-transform"
                      style={{
                        transform: `translate3d(${drift * 10}px, ${drift * scene.parallax.fore}px, 0) scale(1.08)`,
                      }}
                    >
                      <Image
                        src={`${scene.folder}/fore.webp`}
                        alt=""
                        fill
                        sizes="100vw"
                        className="object-cover"
                      />
                    </div>
                  )}

                  {/* Editorial edge contrast scrim guarding typography readability */}
                  <div className={`absolute inset-0 ${scene.scrimClass}`} />
                </div>
              );
            })}
          </div>
        )}

        {/* A single live scene sits above the legacy layered stack. It supplies
            the atmospheric placeholder until the commissioned WebP plates are
            present, then naturally becomes the animated depth composition. */}
        <div className="pointer-events-none fixed inset-0 z-[1] overflow-hidden">
          <SceneLayers
            scene={activeScene}
            localProgress={chapterLocalProgress[activeChapterIdx] ?? 0}
            reducedMotion={reducedMotion}
            saveData={saveData}
            mobile={isMobile}
          />
        </div>

        <CivicSignalCanvas
          activeChapter={activeChapterIdx}
          progress={scrollProgress}
          disabled={disableEffects}
        />

        {/* Lightweight atmospheric drizzle / dusk dust / morning motes */}
        <EnvironmentalEffectsCanvas
          activeChapter={activeChapterIdx}
          progress={scrollProgress}
          disabled={disableEffects}
        />

        {/* Continuous delicate SVG voice-to-civic silk thread */}
        <StoryRibbonSvg progress={scrollProgress} activeChapterIdx={activeChapterIdx} />

        {/* ================================================================
            6-CHAPTER EDITORIAL NARRATIVE TRACK
            ================================================================ */}
        <main ref={trackRef} className="relative z-20 w-full">
          {chapters.map((ch, idx) => {
            const scene = STORY_V3_SCENES[idx];
            const isLight = scene.polarity === "light";
            const localP = chapterLocalProgress[idx] ?? 0;

            return (
              <section
                key={ch.id}
                id={ch.id}
                ref={(el) => {
                  sectionRefs.current[idx] = el;
                }}
                aria-labelledby={`${ch.id}-title`}
                className={`relative w-full ${
                  idx === 5
                    ? "min-h-[190vh] flex flex-col justify-between pt-20 pb-8"
                    : "min-h-[115vh] md:min-h-[125vh] flex items-center pt-20 pb-14 md:py-24"
                }`}
              >
                {/* MOBILE ILLUSTRATED BACKDROP (< 768px: static, native scroll, background + mid only) */}
                {false && isMobile && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
                  >
                    <Image
                      src={`${scene.folder}/sky.webp`}
                      alt=""
                      fill
                      sizes="100vw"
                      className="object-cover"
                    />
                    <Image
                      src={`${scene.folder}/far.webp`}
                      alt=""
                      fill
                      sizes="100vw"
                      className="object-cover"
                    />
                    <Image
                      src={`${scene.folder}/mid.webp`}
                      alt=""
                      fill
                      sizes="100vw"
                      className={`object-cover ${idx === 1 ? "object-[72%_center]" : "object-center"}`}
                    />
                    <div
                      className={`absolute inset-0 ${
                        isLight
                          ? "bg-[linear-gradient(to_bottom,rgba(239,246,252,0.94)_0%,rgba(233,243,251,0.76)_55%,rgba(233,243,251,0.28)_100%)]"
                          : "bg-gradient-to-b from-[#090e1c]/82 via-[#090e1c]/66 to-[#090e1c]/84"
                      }`}
                    />
                  </div>
                )}

                {idx < 5 ? (
                  /* CHAPTERS 01 – 05: Left-aligned editorial typography + negative-space product showcase */
                  <div className="mx-auto flex w-full max-w-[1380px] flex-col gap-8 px-5 sm:px-10 lg:flex-row lg:items-center lg:justify-between">
                    {/* Masked editorial headline + bilingual secondary line + concise sentence */}
                    <motion.div
                      initial={reducedMotion ? false : { opacity: 0, y: 20 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 0.3 }}
                      transition={{ duration: 0.6, ease: "easeOut" }}
                      className="max-w-[540px] space-y-4"
                    >
                      <h1
                        id={`${ch.id}-title`}
                        className="font-botanical text-[clamp(2.35rem,5vw,4.75rem)] font-semibold leading-[1.06] tracking-[-0.025em] text-white"
                      >
                        {ch.headline}
                      </h1>

                      {locale === "en" && (
                        <p className="font-sans text-sm font-medium text-blue-200/90 sm:text-base">
                          {ch.teluguLine}
                        </p>
                      )}

                      <p className="max-w-[46ch] text-base leading-relaxed text-slate-200 sm:text-lg">
                        {ch.supportingCopy}
                      </p>

                      {idx === 0 && (
                        <div className="pt-2">
                          <button
                            type="button"
                            onClick={() => handleSelectChapter(1)}
                            className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-medium text-white backdrop-blur-xs transition-colors hover:bg-white/18"
                          >
                            <span>{t.howItWorksV3.scrollHint}</span>
                            <ArrowDown className="h-3.5 w-3.5 animate-bounce" />
                          </button>
                        </div>
                      )}
                    </motion.div>

                    {/* CHAPTER-SPECIFIC AUTHENTIC PRODUCT MODULE */}
                    <motion.div
                      initial={reducedMotion ? false : { opacity: 0, y: 24 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 0.25 }}
                      transition={{ duration: 0.6, delay: 0.1, ease: "easeOut" }}
                      className="flex w-full justify-start lg:w-auto lg:justify-end"
                    >
                      {idx === 1 && <VoiceReportProductWidget />}
                      {idx === 2 && <StructuredRecordProductCard localProgress={localP} />}
                      {idx === 3 && <AuthorityQueueProductPanel />}
                      {idx === 4 && <StatusProgressionProductBar localProgress={localP} />}
                    </motion.div>
                  </div>
                ) : (
                  /* ==========================================================
                     CHAPTER 06 — NOTIFICATION CLOSE + RESTORED OPEN-SKY FINALE
                     ========================================================== */
                  <div className="mx-auto flex w-full max-w-[1160px] flex-1 flex-col justify-between px-5 sm:px-10">
                    {/* Beat 6A: Dedicated 90vh opening resolution beat keeping #finale cleanly offscreen below */}
                    <motion.div
                      initial={reducedMotion ? false : { opacity: 0, y: 18 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 0.25 }}
                      transition={{ duration: 0.6 }}
                      className="flex min-h-[82vh] flex-col items-start justify-start gap-6 pt-8 md:flex-row md:items-start md:justify-between md:pt-12"
                    >
                      <div className="max-w-[490px] space-y-2.5">
                        <h2
                          id={`${ch.id}-title`}
                          className="font-botanical text-[clamp(2rem,4vw,3.35rem)] font-semibold leading-[1.08] tracking-[-0.02em] text-slate-950"
                        >
                          {ch.headline}
                        </h2>
                        <p className="text-sm leading-relaxed text-slate-700 sm:text-base">
                          {ch.supportingCopy}
                        </p>
                      </div>

                      <div className="w-full md:w-auto md:pt-2">
                        <ResolutionNotificationToast compact={isMobile} />
                      </div>
                    </motion.div>

                    {/* Beat 6B: RESTORED 1d28a1d OPEN-SKY EDITORIAL FINALE */}
                    <div
                      id="finale"
                      className="flex min-h-[96vh] flex-col justify-between pt-20 pb-24 text-center md:pb-6"
                    >
                      <div className="mx-auto max-w-[860px] space-y-5 pt-4 sm:pt-8">
                        <div className="inline-flex items-center justify-center opacity-95">
                          <Image
                            src="/janvoice-logo-sticker.png"
                            alt={t.common.appName}
                            width={160}
                            height={44}
                            className="h-7 w-auto object-contain sm:h-8"
                          />
                        </div>

                        <blockquote className="font-editorial text-3xl font-normal leading-[1.2] tracking-[-0.025em] text-slate-950 sm:text-5xl lg:text-[3.25rem]">
                          “{t.howItWorksV3.finaleMotto}”
                        </blockquote>

                        <div className="flex flex-wrap items-center justify-center gap-3.5 pt-2">
                          <Link
                            href="/citizen/new"
                            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#2563EB] px-6 py-2.5 text-sm font-semibold text-white shadow-md transition-colors hover:bg-blue-700"
                          >
                            <span>{t.howItWorksV3.finaleCtaReport}</span>
                            <ArrowRight className="h-4 w-4" />
                          </Link>

                          <Link
                            href="/map"
                            className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-slate-300 bg-white/95 px-6 py-2.5 text-sm font-semibold text-slate-900 shadow-xs transition-colors hover:bg-white"
                          >
                            <MapPin className="h-4 w-4 text-[#2563EB]" />
                            <span>{t.howItWorksV3.finaleCtaMap}</span>
                            <ArrowUpRight className="h-3.5 w-3.5 text-slate-500" />
                          </Link>

                          <Link
                            href="/"
                            className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-slate-300/80 bg-white/90 px-4 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:bg-white hover:text-slate-950"
                          >
                            <span>{t.howItWorksV3.backToHome}</span>
                          </Link>
                        </div>
                      </div>

                      <p className="px-2 pb-2 text-center text-xs text-slate-600">
                        {t.howItWorksV3.humanSupportsNote}
                      </p>
                    </div>
                  </div>
                )}
              </section>
            );
          })}
        </main>
      </div>
    </MotionConfig>
  );
}
