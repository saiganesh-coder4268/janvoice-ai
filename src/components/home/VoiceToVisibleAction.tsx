"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import { Complaint } from "@/types";
import { useI18n } from "@/lib/i18n/I18nContext";
import { selectSection3Story } from "./section3StoryData";
import { Section3CardRefs, Section3NarrativeCard } from "./Section3NarrativeCard";
import { CivicArrowRightGlyph } from "@/components/icons/CivicIcons";

const DESKTOP_PIN_BREAKPOINT = 1024;
const STAGE_HOLD_FRACTIONS = [0.09, 0.37, 0.63, 0.89] as const;

let cachedGrainTileUrl: string | null = null;
function getCachedFilmGrainTile(): string | null {
  if (cachedGrainTileUrl) return cachedGrainTileUrl;
  if (typeof document === "undefined") return null;
  try {
    const size = 96;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const img = ctx.createImageData(size, size);
    let seed = 1337;
    for (let i = 0; i < img.data.length; i += 4) {
      seed = (seed * 16807) % 2147483647;
      const v = (seed & 0xff) > 128 ? 255 : 0;
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    cachedGrainTileUrl = canvas.toDataURL("image/png");
    return cachedGrainTileUrl;
  } catch {
    return null;
  }
}

function subscribeReducedMotion(cb: () => void) {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function getReducedMotionSnapshot() {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function getServerFalse() {
  return false;
}

function subscribeViewport(cb: () => void) {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia?.("(min-width: 1024px)");
  window.addEventListener("resize", cb, { passive: true });
  mq?.addEventListener("change", cb);
  return () => {
    window.removeEventListener("resize", cb);
    mq?.removeEventListener("change", cb);
  };
}

function getViewportSnapshot() {
  if (typeof window === "undefined") return 1440;
  return window.innerWidth;
}

function getViewportServer() {
  return 1440;
}

function stageBucketFromProgress(p: number): 0 | 1 | 2 | 3 {
  if (p < 0.23) return 0;
  if (p < 0.49) return 1;
  if (p < 0.74) return 2;
  return 3;
}

export function VoiceToVisibleAction({ complaints }: { complaints: Complaint[] }) {
  const { t } = useI18n();
  const s3 = t.home.section3;

  const prefersReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getServerFalse
  );
  const viewportWidth = useSyncExternalStore(
    subscribeViewport,
    getViewportSnapshot,
    getViewportServer
  );

  const [mounted, setMounted] = useState(false);
  const [grainTileUrl, setGrainTileUrl] = useState<string | null>(null);
  const [activeStageIdx, setActiveStageIdx] = useState<0 | 1 | 2 | 3>(0);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setMounted(true);
    });
    const grainTimer = window.setTimeout(() => {
      setGrainTileUrl(getCachedFilmGrainTile());
    }, 850);
    return () => {
      cancelAnimationFrame(id);
      window.clearTimeout(grainTimer);
    };
  }, []);

  const story = useMemo(() => selectSection3Story(complaints), [complaints]);

  const useDesktopPinned =
    mounted && viewportWidth >= DESKTOP_PIN_BREAKPOINT && !prefersReducedMotion;

  // Refs for zero-rerender GSAP choreography
  const wrapperRef = useRef<HTMLDivElement>(null);
  const pinTrackRef = useRef<HTMLDivElement>(null);
  const pinStageRef = useRef<HTMLDivElement>(null);
  const scrollTriggerRef = useRef<{ start: number; end: number } | null>(null);
  const ribbonPathRef = useRef<SVGPathElement>(null);

  const headlineRefs = useRef<Array<HTMLDivElement | null>>([null, null, null, null]);

  const cardContainerRef = useRef<HTMLDivElement>(null);
  const cardProgressRef = useRef<HTMLDivElement>(null);
  const tagSpokenRef = useRef<HTMLSpanElement>(null);
  const tagUnderstoodRef = useRef<HTMLDivElement>(null);
  const tagResolvedRef = useRef<HTMLSpanElement>(null);
  const locationChipRef = useRef<HTMLSpanElement>(null);
  const stage1BodyRef = useRef<HTMLDivElement>(null);
  const stage2BodyRef = useRef<HTMLDivElement>(null);
  const rankNoteRef = useRef<HTMLDivElement>(null);
  const scoreValueRef = useRef<HTMLSpanElement>(null);
  const rankedPanelRef = useRef<HTMLDivElement>(null);
  const stage4BodyRef = useRef<HTMLDivElement>(null);
  const lifecycleBarRef = useRef<HTMLDivElement>(null);
  const lifecycleNodesRef = useRef<Array<HTMLDivElement | null>>([
    null,
    null,
    null,
    null,
  ]);

  const cardRefs: Section3CardRefs = {
    cardContainerRef,
    cardProgressRef,
    tagSpokenRef,
    tagUnderstoodRef,
    tagResolvedRef,
    locationChipRef,
    stage1BodyRef,
    stage2BodyRef,
    rankNoteRef,
    scoreValueRef,
    rankedPanelRef,
    stage4BodyRef,
    lifecycleBarRef,
    lifecycleNodesRef,
  };

  useEffect(() => {
    if (!useDesktopPinned) {
      scrollTriggerRef.current = null;
      return;
    }

    const wrapper = wrapperRef.current;
    const trackEl = pinTrackRef.current;
    const stageEl = pinStageRef.current;
    if (!wrapper || !trackEl || !stageEl) return;

    let disposed = false;
    let ctxRevert: (() => void) | null = null;
    let lastBucket: 0 | 1 | 2 | 3 = 0;

    const setupGsap = async () => {
      const [gsapMod, stMod] = await Promise.all([
        import("gsap"),
        import("gsap/ScrollTrigger"),
      ]);
      if (disposed || !wrapperRef.current || !pinTrackRef.current || !pinStageRef.current) return;

      const gsap = gsapMod.default;
      const ScrollTrigger = stMod.ScrollTrigger;
      gsap.registerPlugin(ScrollTrigger);

      const ctx = gsap.context(() => {
        const heads = headlineRefs.current;
        const teWords = stage1BodyRef.current?.querySelectorAll("[data-te-word]");
        const scoreTarget = story.primary.priorityScore ?? 0;
        const hasScore = story.primary.priorityScore !== null;
        const scoreProxy = { val: 0 };

        // Baseline deterministic initial state at p = 0
        gsap.set(heads[0], { opacity: 1, y: 0, pointerEvents: "auto" });
        gsap.set([heads[1], heads[2], heads[3]], {
          opacity: 0,
          y: 22,
          pointerEvents: "none",
        });

        gsap.set(cardContainerRef.current, { y: 0, scale: 1 });
        gsap.set(cardProgressRef.current, { scaleX: 0.25 });
        gsap.set(tagSpokenRef.current, { opacity: 1 });
        gsap.set(tagUnderstoodRef.current, { opacity: 0 });
        gsap.set(tagResolvedRef.current, { opacity: 0 });
        gsap.set(locationChipRef.current, { opacity: 0 });
        gsap.set(stage1BodyRef.current, { opacity: 1, pointerEvents: "auto" });
        gsap.set(stage2BodyRef.current, { opacity: 0, pointerEvents: "none" });
        gsap.set(rankNoteRef.current, { opacity: 0 });
        if (teWords && teWords.length > 4) {
          gsap.set(Array.from(teWords).slice(4), { opacity: 0.24 });
        }
        gsap.set(rankedPanelRef.current, { opacity: 0, y: 20, pointerEvents: "none" });
        gsap.set(stage4BodyRef.current, { opacity: 0, pointerEvents: "none" });
        gsap.set(lifecycleBarRef.current, { scaleX: 0.12 });
        if (scoreValueRef.current && hasScore) {
          scoreValueRef.current.textContent = "0";
        }

        const ribbonLen = ribbonPathRef.current?.getTotalLength?.() || 520;
        if (ribbonPathRef.current) {
          ribbonPathRef.current.style.strokeDasharray = `${ribbonLen}`;
          ribbonPathRef.current.style.strokeDashoffset = `${Math.round(
            ribbonLen * 0.78
          )}`;
        }

        const tl = gsap.timeline({
          defaults: { ease: "power3.inOut" },
          scrollTrigger: {
            trigger: trackEl,
            start: "top top",
            end: "bottom bottom",
            scrub: 0.65,
            invalidateOnRefresh: true,
            onUpdate: (self) => {
              scrollTriggerRef.current = {
                start: self.start,
                end: self.end,
              };
              const bucket = stageBucketFromProgress(self.progress);
              if (bucket !== lastBucket) {
                lastBucket = bucket;
                setActiveStageIdx(bucket);
              }
            },
          },
        });

        // Pin initial ScrollTrigger bounds cleanly
        const st = tl.scrollTrigger;
        if (st) {
          scrollTriggerRef.current = { start: st.start, end: st.end };
        }

        // Total scrubbed timeline = 10 virtual units -> 4 distinct holds with calm plateaus
        // Stage 01 Hold: 0.0 -> 2.1 (Voice transcript reveals progressively)
        if (teWords && teWords.length > 4) {
          const tailWords = Array.from(teWords).slice(4);
          tl.to(
            tailWords,
            {
              opacity: 1,
              duration: 1.15,
              stagger: 0.04,
              ease: "power2.out",
            },
            0.15
          );
        }

        // Transition 1 -> 2 (t = 2.1 -> 2.8)
        tl.to(
          heads[0],
          { opacity: 0, y: -18, pointerEvents: "none", duration: 0.45 },
          2.1
        )
          .to(
            [stage1BodyRef.current, tagSpokenRef.current],
            { opacity: 0, pointerEvents: "none", duration: 0.42 },
            2.1
          )
          .to(
            heads[1],
            { opacity: 1, y: 0, pointerEvents: "auto", duration: 0.5 },
            2.4
          )
          .to(
            [stage2BodyRef.current, tagUnderstoodRef.current, locationChipRef.current],
            { opacity: 1, pointerEvents: "auto", duration: 0.48 },
            2.4
          )
          .to(
            cardProgressRef.current,
            { scaleX: 0.52, duration: 0.55 },
            2.3
          );

        if (ribbonPathRef.current) {
          tl.to(
            ribbonPathRef.current,
            {
              strokeDashoffset: Math.round(ribbonLen * 0.52),
              duration: 0.55,
            },
            2.3
          );
        }

        // Genuine Priority Score count-up during Stage 02 arrival
        if (hasScore) {
          tl.to(
            scoreProxy,
            {
              val: scoreTarget,
              duration: 1.0,
              ease: "power3.out",
              onUpdate: () => {
                if (scoreValueRef.current) {
                  scoreValueRef.current.textContent = String(
                    Math.round(scoreProxy.val)
                  );
                }
              },
            },
            2.45
          );
        }

        // Stage 02 Hold: 2.9 -> 4.7

        // Transition 2 -> 3: Primary card lifts smoothly & companion ranked rows appear (t = 4.7 -> 5.45)
        tl.to(
          heads[1],
          { opacity: 0, y: -18, pointerEvents: "none", duration: 0.45 },
          4.7
        )
          .to(
            heads[2],
            { opacity: 1, y: 0, pointerEvents: "auto", duration: 0.5 },
            5.0
          )
          .to(
            cardContainerRef.current,
            { y: -32, scale: 0.965, duration: 0.55 },
            4.85
          )
          .to(rankNoteRef.current, { opacity: 1, duration: 0.45 }, 5.05)
          .to(
            rankedPanelRef.current,
            { opacity: 1, y: -22, pointerEvents: "auto", duration: 0.52 },
            4.95
          )
          .to(cardProgressRef.current, { scaleX: 0.76, duration: 0.55 }, 4.9);

        if (ribbonPathRef.current) {
          tl.to(
            ribbonPathRef.current,
            {
              strokeDashoffset: Math.round(ribbonLen * 0.24),
              duration: 0.55,
            },
            4.9
          );
        }

        // Stage 03 Hold: 5.5 -> 7.2

        // Transition 3 -> 4: Card returns to center, status advances to Resolved (t = 7.2 -> 8.2)
        tl.to(
          heads[2],
          { opacity: 0, y: -18, pointerEvents: "none", duration: 0.45 },
          7.2
        )
          .to(
            [rankedPanelRef.current, rankNoteRef.current, stage2BodyRef.current, tagUnderstoodRef.current],
            { opacity: 0, pointerEvents: "none", duration: 0.42 },
            7.2
          )
          .to(
            cardContainerRef.current,
            { y: 0, scale: 1, duration: 0.58 },
            7.35
          )
          .to(
            heads[3],
            { opacity: 1, y: 0, pointerEvents: "auto", duration: 0.5 },
            7.55
          )
          .to(
            [stage4BodyRef.current, tagResolvedRef.current],
            { opacity: 1, pointerEvents: "auto", duration: 0.48 },
            7.55
          )
          .to(cardProgressRef.current, { scaleX: 1, duration: 0.55 }, 7.5)
          .to(
            lifecycleBarRef.current,
            {
              scaleX: Math.max(0.25, (story.lifecycleMaxIndex + 1) / 4),
              duration: 0.85,
              ease: "power3.out",
            },
            7.6
          );

        if (ribbonPathRef.current) {
          tl.to(
            ribbonPathRef.current,
            {
              strokeDashoffset: 0,
              duration: 0.65,
            },
            7.5
          );
        }

        // Stage 04 Hold plateau through end of timeline (t = 10.0)
        tl.to({}, { duration: 1.05 }, 8.95);
      }, wrapper);

      ctxRevert = () => ctx.revert();
    };

    void setupGsap();

    return () => {
      disposed = true;
      ctxRevert?.();
      scrollTriggerRef.current = null;
    };
  }, [useDesktopPinned, story.mode, story.primary.id, story.lifecycleMaxIndex, story.primary.priorityScore]);

  const jumpToStage = useCallback((idx: 0 | 1 | 2 | 3) => {
    const trackEl = pinTrackRef.current;
    if (trackEl && trackEl.offsetHeight > window.innerHeight + 20) {
      const trackTop = trackEl.getBoundingClientRect().top + window.scrollY;
      const scrollable = Math.max(1, trackEl.offsetHeight - window.innerHeight);
      const targetY = trackTop + scrollable * STAGE_HOLD_FRACTIONS[idx];
      window.scrollTo({ top: Math.round(targetY), behavior: "smooth" });
      return;
    }
    const stBounds = scrollTriggerRef.current;
    if (stBounds && stBounds.end > stBounds.start) {
      const targetY =
        stBounds.start +
        (stBounds.end - stBounds.start) * STAGE_HOLD_FRACTIONS[idx];
      window.scrollTo({ top: Math.round(targetY), behavior: "smooth" });
      return;
    }
    const el = document.getElementById(`section3-stage-${idx + 1}`);
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const stagesMeta = [
    {
      idx: 0 as const,
      num: "01",
      headline: s3.spokenHeadline,
      body: s3.spokenBody,
      label: s3.stageLabels[0],
    },
    {
      idx: 1 as const,
      num: "02",
      headline: s3.understoodHeadline,
      body: s3.understoodBody,
      disclaimer: s3.understoodDisclaimer,
      label: s3.stageLabels[1],
    },
    {
      idx: 2 as const,
      num: "03",
      headline: s3.rankedHeadline,
      body: s3.rankedBody,
      label: s3.stageLabels[2],
    },
    {
      idx: 3 as const,
      num: "04",
      headline: s3.fixedHeadline,
      body: s3.fixedBody,
      showCtas: true,
      label: s3.stageLabels[3],
    },
  ];

  const footerFootnote = (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-xs text-muted-foreground">
      {story.footnoteIsExample ? (
        <p>{s3.exampleFootnote}</p>
      ) : (
        <p>Live complaint record #{story.primary.id.slice(0, 8)}</p>
      )}
      {story.aggregateStats && (
        <p className="font-mono tabular-nums text-foreground/80">
          {story.aggregateStats.resolvedCount} / {story.aggregateStats.totalCount}{" "}
          {s3.liveStatsResolvedSuffix}
        </p>
      )}
    </div>
  );

  return (
    <div
      ref={wrapperRef}
      className="relative bg-background text-foreground"
      aria-label={s3.eyebrow}
    >
      {/* Subtle Shared Architectural Drafting Horizon Pattern */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 civic-architectural-grid opacity-35 dark:opacity-20"
      />
      {grainTileUrl && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.025] dark:opacity-[0.032]"
          style={{
            backgroundImage: `url("${grainTileUrl}")`,
            backgroundRepeat: "repeat",
            backgroundSize: "96px 96px",
          }}
        />
      )}

      {/* Architectural Spine Connector Thread from Section 02 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 h-10 w-px bg-gradient-to-b from-blue-600/50 to-transparent"
      />

      {/* Screen-Reader Discrete Stage Live Announcer */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {`Stage ${activeStageIdx + 1} of 4: ${stagesMeta[activeStageIdx].headline} ${stagesMeta[activeStageIdx].body}`}
      </div>

      {/* ================================================================
          DESKTOP STICKY CINEMATIC TRACK (>= 1024px & motion-safe)
          Fixed 400dvh outer track prevents post-hydration layout shifts (CLS = 0)
         ================================================================ */}
      <div
        ref={pinTrackRef}
        className="hidden lg:block motion-reduce:hidden relative h-[400dvh]"
      >
        <div
          ref={pinStageRef}
          className="sticky top-0 w-full h-[100dvh] flex flex-col justify-between pt-20 pb-8 px-5 sm:px-8 lg:px-12 overflow-x-clip"
        >
          <div className="max-w-[1440px] w-full mx-auto flex-1 flex flex-col justify-between gap-5">
            {/* Unified Editorial Progression Header + Architectural Progress Conduit */}
            <div className="relative pt-1 pb-4 border-b border-border/80 flex items-center justify-between gap-6">
              <div className="flex items-center gap-3">
                <span aria-hidden="true" className="h-px w-6 bg-blue-600/80" />
                <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                  {s3.eyebrow}
                </span>
              </div>

              {/* Clean Architectural Progress Conduit SVG */}
              <svg
                viewBox="0 0 360 10"
                fill="none"
                className="hidden xl:block w-[280px] h-2.5 text-blue-600 dark:text-blue-400 shrink-0"
                aria-hidden="true"
              >
                <line
                  x1="2"
                  y1="5"
                  x2="358"
                  y2="5"
                  stroke="currentColor"
                  strokeOpacity="0.16"
                  strokeWidth="1.5"
                />
                <path
                  ref={ribbonPathRef}
                  d="M2 5 L358 5"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>

              {/* Accessible Keyboard Chapter Jump Controls */}
              <nav aria-label={s3.eyebrow} className="flex items-center gap-1.5 rounded-xl border border-border bg-card/85 p-1 shadow-xs">
                {stagesMeta.map((stage) => {
                  const active = activeStageIdx === stage.idx;
                  return (
                    <button
                      key={stage.num}
                      type="button"
                      onClick={() => jumpToStage(stage.idx)}
                      aria-current={active ? "step" : undefined}
                      className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                        active
                          ? "bg-foreground text-background shadow-xs font-semibold"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                      }`}
                    >
                      <span
                        className={`font-mono text-[10px] mr-1.5 ${
                          active ? "text-blue-400 dark:text-blue-600" : "text-blue-600 dark:text-blue-400"
                        }`}
                      >
                        {stage.num}
                      </span>
                      <span>{stage.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* Split Stage: Left Editorial Narrative + Right Architectural Product Record */}
            <div className="grid grid-cols-[1.02fr_0.98fr] gap-8 lg:gap-12 items-center my-auto">
              {/* Left Narrative Slot — Fixed Grid Overlap so Zero Collisions */}
              <div className="grid items-center pr-2">
                {stagesMeta.map((stage) => (
                  <div
                    key={stage.num}
                    ref={(el) => {
                      headlineRefs.current[stage.idx] = el;
                    }}
                    className={`[grid-area:1/1] space-y-5 pb-2 ${
                      stage.idx === 0 ? "opacity-100" : "opacity-0 pointer-events-none"
                    }`}
                  >
                    <div className="inline-flex items-center gap-2.5">
                      <span className="inline-flex h-6 items-center rounded-full border border-blue-600/25 bg-blue-600/8 px-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-blue-700 dark:text-blue-300 tabular-nums">
                        Stage {stage.num} / 04
                      </span>
                      <span className="h-px w-8 bg-border" aria-hidden="true" />
                    </div>

                    <h2
                      className="font-editorial font-normal text-foreground tracking-[-0.032em] leading-[0.98] pb-1"
                      style={{ fontSize: "clamp(46px, 6.2vw, 88px)" }}
                    >
                      {stage.headline}
                    </h2>

                    <p className="text-[17px] xl:text-[19px] leading-[1.6] text-foreground/80 max-w-lg border-l-2 border-blue-600/55 pl-4">
                      {stage.body}
                    </p>

                    {stage.disclaimer && (
                      <p className="text-xs text-muted-foreground pl-4 max-w-md">
                        {stage.disclaimer}
                      </p>
                    )}

                    {stage.showCtas && (
                      <div className="pt-3 flex flex-wrap items-center gap-3">
                        <Link
                          href="/citizen/new"
                          className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold px-5 py-2.5 shadow-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                        >
                          <span>{s3.ctaReport}</span>
                          <CivicArrowRightGlyph className="w-4 h-4" />
                        </Link>
                        <Link
                          href="/mp"
                          className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-border bg-card hover:bg-muted text-foreground text-sm font-medium px-5 py-2.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                        >
                          <span>{s3.ctaDashboard}</span>
                        </Link>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Right Column: ONE Unified Architectural Record Card */}
              <div className="flex items-center justify-center">
                <Section3NarrativeCard story={story} cardRefs={cardRefs} />
              </div>
            </div>

            {/* Bottom Single Footnote + Genuine Live Aggregate Stat */}
            <div className="pt-3.5 border-t border-border/80">{footerFootnote}</div>
          </div>
        </div>
      </div>

      {/* ================================================================
          TABLET / MOBILE & REDUCED MOTION STACKED STAGES
         ================================================================ */}
      <div className="lg:hidden motion-reduce:block max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 pb-12 space-y-6">
        {/* Top Eyebrow */}
        <div className="pt-10 pb-5 border-b border-border/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span aria-hidden="true" className="h-px w-5 bg-blue-600/80" />
            <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
              {s3.eyebrow}
            </span>
          </div>
          {story.aggregateStats && (
            <span className="font-mono text-xs tabular-nums text-muted-foreground">
              {story.aggregateStats.resolvedCount} / {story.aggregateStats.totalCount}{" "}
              {s3.liveStatsResolvedSuffix}
            </span>
          )}
        </div>

        <div className="divide-y divide-border/80">
          {stagesMeta.map((stage) => {
            const stepNum = (stage.idx + 1) as 1 | 2 | 3 | 4;
            return (
              <article
                key={stage.num}
                id={`section3-stage-${stepNum}`}
                className="py-12 md:py-16 flex flex-col justify-center gap-8"
              >
                {/* Headline First */}
                <div className="space-y-4 max-w-2xl">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-6 items-center rounded-full border border-blue-600/25 bg-blue-600/8 px-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-blue-700 dark:text-blue-300">
                      Stage {stage.num} / 04
                    </span>
                    <span className="h-px flex-1 max-w-[100px] bg-border" />
                  </div>

                  <h2
                    className="font-editorial font-normal text-foreground tracking-[-0.03em] leading-[0.98] pb-1"
                    style={{ fontSize: "clamp(42px, 7.5vw, 76px)" }}
                  >
                    {stage.headline}
                  </h2>

                  <p className="text-[17px] sm:text-[19px] leading-[1.6] text-foreground/80 border-l-2 border-blue-600/55 pl-4">
                    {stage.body}
                  </p>

                  {stage.disclaimer && (
                    <p className="text-xs text-muted-foreground pl-4">
                      {stage.disclaimer}
                    </p>
                  )}

                  {stage.showCtas && (
                    <div className="pt-2 flex flex-wrap items-center gap-3">
                      <Link
                        href="/citizen/new"
                        className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold px-5 py-3 transition-colors"
                      >
                        <span>{s3.ctaReport}</span>
                        <CivicArrowRightGlyph className="w-4 h-4" />
                      </Link>
                      <Link
                        href="/mp"
                        className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-border bg-card hover:bg-muted text-foreground text-sm font-medium px-5 py-3 transition-colors"
                      >
                        <span>{s3.ctaDashboard}</span>
                      </Link>
                    </div>
                  )}
                </div>

                {/* Card Underneath */}
                <Section3NarrativeCard story={story} staticStage={stepNum} />
              </article>
            );
          })}
        </div>

        <div className="pt-4 border-t border-border/80">{footerFootnote}</div>
      </div>
    </div>
  );
}
