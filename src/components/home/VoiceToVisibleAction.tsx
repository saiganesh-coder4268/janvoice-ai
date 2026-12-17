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
const STAGE_HOLD_FRACTIONS = [0.08, 0.36, 0.62, 0.85] as const;

const GRAIN_SVG_DATA_URI =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='120' height='120' filter='url(%23n)' opacity='1'/%3E%3C/svg%3E\")";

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

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(e0: number, e1: number, x: number) {
  const t = clamp01((x - e0) / Math.max(0.0001, e1 - e0));
  return t * t * (3 - 2 * t);
}

/**
 * Computes staggered opaque-backed crossfade weights & vertical glides so incoming stages
 * cleanly replace outgoing ones with max(w_i) >= 0.72 everywhere (never blank, no muddy text soup).
 */
function computeOverlappingWeights(p: number): { weights: [number, number, number, number]; shifts: [number, number, number, number] } {
  const rampIn = (t: number) => Math.pow(smoothstep(0.05, 0.44, t), 0.55);
  const rampOut = (t: number) => Math.pow(1 - smoothstep(0.14, 0.54, t), 0.6);

  const s1 = clamp01((p - 0.215) / 0.045); // Transition 1->2
  const s2 = clamp01((p - 0.465) / 0.045); // Transition 2->3
  const s3 = clamp01((p - 0.715) / 0.045); // Transition 3->4

  const w0 = rampOut(s1);
  const w1 = rampIn(s1) * rampOut(s2);
  const w2 = rampIn(s2) * rampOut(s3);
  const w3 = rampIn(s3);

  const y0 = -s1 * 22;
  const y1 = (1 - smoothstep(0.05, 0.44, s1)) * 22 - s2 * 22;
  const y2 = (1 - smoothstep(0.05, 0.44, s2)) * 22 - s3 * 22;
  const y3 = (1 - smoothstep(0.05, 0.44, s3)) * 22;

  return {
    weights: [w0, w1, w2, w3],
    shifts: [y0, y1, y2, y3],
  };
}

function stageBucketFromProgress(p: number): 0 | 1 | 2 | 3 {
  if (p < 0.24) return 0;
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
  const [activeStageIdx, setActiveStageIdx] = useState<0 | 1 | 2 | 3>(0);

  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const story = useMemo(() => selectSection3Story(complaints), [complaints]);

  const useDesktopPinned =
    mounted && viewportWidth >= DESKTOP_PIN_BREAKPOINT && !prefersReducedMotion;
  const useMobileInteractive =
    mounted && viewportWidth < DESKTOP_PIN_BREAKPOINT && !prefersReducedMotion;

  const trackRef = useRef<HTMLDivElement>(null);
  const mobileTrackRef = useRef<HTMLDivElement>(null);
  const mobileProgressBarRef = useRef<HTMLDivElement>(null);
  const pinStageRef = useRef<HTMLDivElement>(null);
  const innerStageRef = useRef<HTMLDivElement>(null);
  const ribbonPathRef = useRef<SVGPathElement>(null);
  const ribbonGlowDotRef = useRef<SVGCircleElement>(null);
  const scrollTriggerRef = useRef<{ start: number; end: number } | null>(null);

  const headlineRefs = useRef<Array<HTMLDivElement | null>>([null, null, null, null]);

  const cardContainerRef = useRef<HTMLDivElement>(null);
  const stage1BodyRef = useRef<HTMLDivElement>(null);
  const stage2BodyRef = useRef<HTMLDivElement>(null);
  const stage3BodyRef = useRef<HTMLDivElement>(null);
  const stage4BodyRef = useRef<HTMLDivElement>(null);
  const scoreValueRef = useRef<HTMLSpanElement>(null);
  const lifecycleBarRef = useRef<HTMLDivElement>(null);
  const lifecycleNodesRef = useRef<Array<HTMLDivElement | null>>([
    null,
    null,
    null,
    null,
  ]);

  const cardRefs: Section3CardRefs = {
    cardContainerRef,
    stage1BodyRef,
    stage2BodyRef,
    stage3BodyRef,
    stage4BodyRef,
    scoreValueRef,
    lifecycleBarRef,
    lifecycleNodesRef,
  };

  const stagesMeta = useMemo(
    () => [
      {
        id: "spoken",
        headline: s3.spokenHeadline,
        body: s3.spokenBody,
        dotLabel: s3.stageLabels[0] || s3.spokenHeadline,
      },
      {
        id: "understood",
        headline: s3.understoodHeadline,
        body: s3.understoodBody,
        dotLabel: s3.stageLabels[1] || s3.understoodHeadline,
      },
      {
        id: "ranked",
        headline: s3.rankedHeadline,
        body: s3.rankedBody,
        dotLabel: s3.stageLabels[2] || s3.rankedHeadline,
      },
      {
        id: "fixed",
        headline: s3.fixedHeadline,
        body: s3.fixedBody,
        dotLabel: s3.stageLabels[3] || s3.fixedHeadline,
      },
    ],
    [s3]
  );

  const applyProgressFrame = useCallback(
    (p: number) => {
      const { weights, shifts } = computeOverlappingWeights(p);

      // Update left headline column & card layers in lockstep (never blank)
      headlineRefs.current.forEach((el, idx) => {
        if (!el) return;
        const w = weights[idx];
        el.style.opacity = w.toFixed(4);
        el.style.transform = `translate3d(0, ${shifts[idx].toFixed(2)}px, 0)`;
        el.style.pointerEvents = w > 0.35 ? "auto" : "none";
      });

      const bodyEls = [
        stage1BodyRef.current,
        stage2BodyRef.current,
        stage3BodyRef.current,
        stage4BodyRef.current,
      ];
      bodyEls.forEach((el, idx) => {
        if (!el) return;
        const w = weights[idx];
        el.style.opacity = w.toFixed(4);
        el.style.transform = `translate3d(0, ${(shifts[idx] * 0.7).toFixed(2)}px, 0)`;
        el.style.pointerEvents = w > 0.35 ? "auto" : "none";
      });

      // Count up score cleanly during Stage 2 appearance
      const targetScore = story.primary.priorityScore;
      if (scoreValueRef.current && targetScore !== null) {
        const countT = smoothstep(0.18, 0.36, p);
        scoreValueRef.current.textContent = String(
          Math.round(targetScore * countT)
        );
      }

      // Stage 4 lifecycle progress fill & nodes
      if (lifecycleBarRef.current) {
        const barFill = smoothstep(0.70, 0.86, p);
        const maxPct =
          story.primary.status === "resolved"
            ? 1
            : (story.lifecycleMaxIndex + 1) / 4;
        lifecycleBarRef.current.style.transform = `scaleX(${Math.max(
          0.12,
          barFill * maxPct
        ).toFixed(4)})`;
      }
      lifecycleNodesRef.current.forEach((node, idx) => {
        if (!node) return;
        const threshold = 0.70 + idx * 0.036;
        const maxActive =
          story.primary.status === "resolved" ? 3 : story.lifecycleMaxIndex;
        const reached = idx <= maxActive && p >= threshold;
        node.style.opacity = reached ? "1" : "0.45";
      });

      // Continuous thin brand-blue SVG continuity line connecting left headline to right card
      const pathEl = ribbonPathRef.current;
      if (pathEl) {
        const totalLen = pathEl.getTotalLength();
        if (totalLen > 0) {
          const drawP = Math.max(0.18, clamp01(p * 1.08));
          pathEl.style.strokeDasharray = `${totalLen}`;
          pathEl.style.strokeDashoffset = `${(totalLen * (1 - drawP)).toFixed(2)}`;
          if (ribbonGlowDotRef.current) {
            const pt = pathEl.getPointAtLength(totalLen * drawP);
            ribbonGlowDotRef.current.setAttribute("cx", pt.x.toFixed(1));
            ribbonGlowDotRef.current.setAttribute("cy", pt.y.toFixed(1));
          }
        }
      }

      // Mobile scroll scrub rail & subtle focal card depth pulse
      if (mobileProgressBarRef.current) {
        mobileProgressBarRef.current.style.transform = `scaleX(${Math.max(0.06, clamp01(p)).toFixed(4)})`;
      }
      if (cardContainerRef.current && mobileTrackRef.current) {
        const pulse1 = Math.sin(clamp01((p - 0.18) / 0.11) * Math.PI);
        const pulse2 = Math.sin(clamp01((p - 0.43) / 0.11) * Math.PI);
        const pulse3 = Math.sin(clamp01((p - 0.68) / 0.11) * Math.PI);
        const transitionPulse = Math.max(pulse1, pulse2, pulse3);
        const scale = 1 - transitionPulse * 0.025;
        const lift = transitionPulse * 6;
        cardContainerRef.current.style.transform = `translate3d(0, ${lift.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
      } else if (cardContainerRef.current) {
        cardContainerRef.current.style.transform = "";
      }

      // Safe exit: fade out stage cleanly before release edge so nothing slides under HomeNav
      if (innerStageRef.current) {
        const exitFade = 1 - smoothstep(0.915, 0.985, p);
        const exitLift = smoothstep(0.915, 0.985, p) * -18;
        innerStageRef.current.style.opacity = exitFade.toFixed(4);
        innerStageRef.current.style.transform = `translate3d(0, ${exitLift.toFixed(2)}px, 0)`;
      }
    },
    [story]
  );

  useEffect(() => {
    if (!useDesktopPinned) return;
    const track = trackRef.current;
    const pinStage = pinStageRef.current;
    if (!track || !pinStage) return;

    let ctx: { revert: () => void } | null = null;
    let cancelled = false;

    const init = async () => {
      const [{ default: gsap }, { ScrollTrigger }] = await Promise.all([
        import("gsap"),
        import("gsap/ScrollTrigger"),
      ]);
      if (cancelled || !trackRef.current || !pinStageRef.current) return;

      gsap.registerPlugin(ScrollTrigger);

      ctx = gsap.context(() => {
        const st = ScrollTrigger.create({
          trigger: track,
          start: "top top",
          end: "bottom bottom",
          pin: pinStage,
          scrub: 0.45,
          anticipatePin: 1,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            const p = clamp01(self.progress);
            applyProgressFrame(p);
            const bucket = stageBucketFromProgress(p);
            setActiveStageIdx((prev) => (prev === bucket ? prev : bucket));
          },
        });
        scrollTriggerRef.current = { start: st.start, end: st.end };
        applyProgressFrame(clamp01(st.progress));
      }, track);
    };

    void init();
    return () => {
      cancelled = true;
      ctx?.revert();
      scrollTriggerRef.current = null;
    };
  }, [useDesktopPinned, applyProgressFrame]);

  useEffect(() => {
    if (!useMobileInteractive) return;
    const track = mobileTrackRef.current;
    if (!track) return;

    let rafId: number | null = null;
    let lastTime = performance.now();
    let targetProgress = 0;
    let smoothProgress = 0;
    let initialized = false;

    const readTarget = () => {
      const el = mobileTrackRef.current;
      if (!el) return 0;
      const rect = el.getBoundingClientRect();
      const maxTravel = Math.max(1, el.offsetHeight - window.innerHeight);
      return clamp01(-rect.top / maxTravel);
    };

    const tick = (now: number) => {
      rafId = null;
      const dt = Math.min(0.05, Math.max(0.008, (now - lastTime) / 1000));
      lastTime = now;
      targetProgress = readTarget();

      if (!initialized) {
        initialized = true;
        smoothProgress = targetProgress;
      } else {
        // Silky GSAP-equivalent scrub damping (smooths touch flicks cleanly)
        const alpha = 1 - Math.exp(-11.5 * dt);
        smoothProgress += (targetProgress - smoothProgress) * alpha;
        if (Math.abs(targetProgress - smoothProgress) < 0.0012) {
          smoothProgress = targetProgress;
        }
      }

      applyProgressFrame(smoothProgress);
      const bucket = stageBucketFromProgress(smoothProgress);
      setActiveStageIdx((prev) => (prev === bucket ? prev : bucket));

      if (Math.abs(targetProgress - smoothProgress) >= 0.0012) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const scheduleSync = () => {
      if (rafId !== null) return;
      lastTime = performance.now();
      rafId = requestAnimationFrame(tick);
    };

    targetProgress = readTarget();
    smoothProgress = targetProgress;
    applyProgressFrame(smoothProgress);
    setActiveStageIdx(stageBucketFromProgress(smoothProgress));

    window.addEventListener("scroll", scheduleSync, { passive: true });
    window.addEventListener("resize", scheduleSync, { passive: true });
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", scheduleSync);
      window.removeEventListener("resize", scheduleSync);
    };
  }, [useMobileInteractive, applyProgressFrame]);

  const jumpToStage = useCallback(
    (idx: number) => {
      const clamped = Math.max(0, Math.min(3, idx));
      if (useMobileInteractive) {
        const track = mobileTrackRef.current;
        if (track) {
          const trackTop = track.getBoundingClientRect().top + window.scrollY;
          const span = Math.max(1, track.offsetHeight - window.innerHeight);
          window.scrollTo({
            top: Math.round(trackTop + span * STAGE_HOLD_FRACTIONS[clamped]),
            behavior: prefersReducedMotion ? "auto" : "smooth",
          });
          return;
        }
      }
      if (!useDesktopPinned) {
        const el = document.getElementById(`section3-stage-${clamped + 1}`);
        el?.scrollIntoView({
          behavior: prefersReducedMotion ? "auto" : "smooth",
          block: "center",
        });
        return;
      }

      const track = trackRef.current;
      if (!track) return;
      const bounds = scrollTriggerRef.current;
      const start = bounds ? bounds.start : track.offsetTop;
      const span = bounds
        ? bounds.end - bounds.start
        : Math.max(1, track.offsetHeight - window.innerHeight);

      window.scrollTo({
        top: Math.round(start + span * STAGE_HOLD_FRACTIONS[clamped]),
        behavior: prefersReducedMotion ? "auto" : "smooth",
      });
    },
    [useDesktopPinned, useMobileInteractive, prefersReducedMotion]
  );

  return (
    <section
      id="voice-to-visible-action"
      aria-label="JanVoice workflow from citizen speech to resolved action"
      className="relative w-full bg-[#0B1220] text-[#E6EAF2]"
    >
      {/* 4% subtle editorial film grain */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-30 opacity-[0.04]"
        style={{ backgroundImage: GRAIN_SVG_DATA_URI, backgroundRepeat: "repeat" }}
      />

      {/* Cubic-eased top atmospheric dissolve from preceding Band 2 surface into deep navy stage */}
      <div
        aria-hidden="true"
        className="pointer-events-none relative z-20 h-40 sm:h-52 lg:h-60 w-full overflow-hidden"
      >
        <div
          className="absolute inset-0"
          style={{
            backgroundImage:
              "radial-gradient(50% 42% at 50% 60%, rgba(37, 99, 235, 0.14), transparent 72%)",
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            backgroundImage:
              "linear-gradient(to bottom, hsl(var(--background)) 0%, hsl(var(--background) / 0.90) 18%, hsl(var(--background) / 0.62) 42%, hsl(var(--background) / 0.26) 70%, hsl(var(--background) / 0.06) 89%, transparent 100%)",
          }}
        />
      </div>

      {useDesktopPinned ? (
        <div ref={trackRef} className="relative z-20 h-[380vh] w-full">
          <div
            ref={pinStageRef}
            className="relative h-screen w-full pt-20 pb-10 flex items-center justify-center overflow-hidden"
          >
            {/* Unified Pinned Composition: 40% Headline Left + 50% Card Right on ONE vertical centerline */}
            <div
              ref={innerStageRef}
              className="relative max-w-[1440px] w-full mx-auto px-8 lg:px-10 xl:px-14"
            >
              {/* Continuous Thin Brand-Blue Light Line Linking Headline Gap to Card across All Four Stages */}
              <svg
                aria-hidden="true"
                viewBox="0 0 1200 120"
                preserveAspectRatio="none"
                className="pointer-events-none absolute left-0 right-0 top-1/2 -translate-y-1/2 w-full h-24 z-10 overflow-visible"
              >
                <path
                  d="M 480 60 C 540 60, 560 44, 640 60"
                  fill="none"
                  stroke="rgba(37, 99, 235, 0.24)"
                  strokeWidth="2"
                />
                <path
                  ref={ribbonPathRef}
                  d="M 480 60 C 540 60, 560 44, 640 60"
                  fill="none"
                  stroke="#3B82F6"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <circle
                  ref={ribbonGlowDotRef}
                  cx="480"
                  cy="60"
                  r="4.5"
                  fill="#60A5FA"
                />
              </svg>

              <div className="relative z-20 flex items-center justify-between gap-6">
                {/* Headline Column (~42% width so single-word display titles never split mid-word) */}
                <div className="w-[42%] shrink-0 grid grid-cols-1 grid-rows-1 content-center">
                  {stagesMeta.map((stage, idx) => (
                    <div
                      key={stage.id}
                      ref={(el) => {
                        headlineRefs.current[idx] = el;
                      }}
                      className="[grid-area:1/1] w-full h-full flex flex-col justify-center bg-[#0B1220] py-3 space-y-5 will-change-[opacity,transform]"
                      style={{
                        opacity: idx === 0 ? 1 : 0,
                        pointerEvents: idx === 0 ? "auto" : "none",
                      }}
                    >
                      <h2
                        className="font-editorial font-normal text-white tracking-[-0.036em] leading-[0.94] pb-1"
                        style={{ fontSize: "clamp(56px, 7.1vw, 114px)" }}
                      >
                        {stage.headline}
                      </h2>

                      <p className="text-[20px] leading-[1.55] text-[#E6EAF2] max-w-[36ch] border-l-2 border-blue-500 pl-4">
                        {stage.body}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Bright Focal Card Column (~50% width, scaled ~1.25x on wide desktop) */}
                <div className="w-[50%] shrink-0 flex items-center justify-center">
                  <div className="w-full lg:scale-[1.06] xl:scale-[1.18] 2xl:scale-[1.24] origin-center">
                    <Section3NarrativeCard story={story} cardRefs={cardRefs} />
                  </div>
                </div>
              </div>
            </div>

            {/* Thin 4-Dot Progress Indicator Only */}
            <nav
              aria-label="Story progress"
              className="absolute bottom-6 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2.5"
            >
              {stagesMeta.map((stage, idx) => {
                const isActive = activeStageIdx === idx;
                return (
                  <button
                    key={stage.id}
                    type="button"
                    onClick={() => jumpToStage(idx)}
                    aria-label={stage.dotLabel}
                    aria-current={isActive ? "step" : undefined}
                    className={`h-2 rounded-full transition-all duration-300 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400 ${
                      isActive
                        ? "w-8 bg-blue-500"
                        : "w-2.5 bg-white/30 hover:bg-white/60"
                    }`}
                  />
                );
              })}
            </nav>
          </div>
        </div>
      ) : useMobileInteractive ? (
        /* Mobile & Tablet (<1024px) Sticky Interactive Scroll + Tap Cinema Stage */
        <div ref={mobileTrackRef} className="relative z-20 h-[340vh] w-full">
          <div className="sticky top-0 h-[100svh] w-full pt-[72px] pb-24 px-4 sm:px-8 flex flex-col justify-center overflow-hidden">
            <div ref={innerStageRef} className="max-w-[540px] w-full mx-auto flex flex-col gap-2.5 sm:gap-3.5">
              {/* Interactive Stage Switcher Bar + Continuous Scroll Progress Track */}
              <div className="space-y-1.5">
                <nav
                  aria-label="Mobile workflow stage"
                  className="flex items-center gap-1 rounded-full bg-white/8 border border-white/12 p-1 backdrop-blur-xs"
                >
                  {stagesMeta.map((stage, idx) => {
                    const isActive = activeStageIdx === idx;
                    return (
                      <button
                        key={stage.id}
                        type="button"
                        onClick={() => jumpToStage(idx)}
                        aria-current={isActive ? "step" : undefined}
                        className={`py-1.5 rounded-full text-[11px] font-semibold transition-all duration-200 cursor-pointer ${
                          isActive
                            ? "shrink-0 px-3 bg-blue-600 text-white shadow-[0_4px_14px_-2px_rgba(37,99,235,0.65)]"
                            : "flex-1 min-w-0 px-1.5 truncate text-center text-[#C8D2E3] hover:text-white hover:bg-white/8"
                        }`}
                      >
                        <span className="tabular-nums opacity-75 mr-1">0{idx + 1}</span>
                        <span>{stage.dotLabel}</span>
                      </button>
                    );
                  })}
                </nav>
                <div
                  aria-hidden="true"
                  className="h-[2px] w-full rounded-full bg-white/10 overflow-hidden px-1"
                >
                  <div
                    ref={mobileProgressBarRef}
                    className="h-full w-full bg-gradient-to-r from-blue-500 via-sky-400 to-emerald-400 origin-left"
                    style={{ transform: "scaleX(0.06)" }}
                  />
                </div>
              </div>

              {/* Stacked Opaque Crossfading Headline & Insight */}
              <div className="grid grid-cols-1 grid-rows-1">
                {stagesMeta.map((stage, idx) => (
                  <div
                    key={stage.id}
                    ref={(el) => {
                      headlineRefs.current[idx] = el;
                    }}
                    className="[grid-area:1/1] bg-[#0B1220] py-1 space-y-2 will-change-[opacity,transform]"
                    style={{
                      opacity: idx === 0 ? 1 : 0,
                      pointerEvents: idx === 0 ? "auto" : "none",
                    }}
                  >
                    <h2
                      className="font-editorial font-normal text-white tracking-[-0.03em] leading-[0.95]"
                      style={{ fontSize: "clamp(34px, 10vw, 52px)" }}
                    >
                      {stage.headline}
                    </h2>
                    <p className="text-[13.5px] sm:text-[15.5px] leading-[1.45] text-[#E6EAF2] border-l-2 border-blue-500 pl-3 max-w-[40ch]">
                      {stage.body}
                    </p>
                  </div>
                ))}
              </div>

              {/* Animated Vertical Brand-Blue Continuity Pulse Line */}
              <div className="flex justify-center -my-1" aria-hidden="true">
                <svg viewBox="0 0 36 34" className="w-7 h-8 overflow-visible">
                  <path
                    d="M 18 0 C 18 10, 18 24, 18 34"
                    fill="none"
                    stroke="rgba(37, 99, 235, 0.28)"
                    strokeWidth="2.5"
                  />
                  <path
                    ref={ribbonPathRef}
                    d="M 18 0 C 18 10, 18 24, 18 34"
                    fill="none"
                    stroke="#3B82F6"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  <circle ref={ribbonGlowDotRef} cx="18" cy="14" r="4.5" fill="#60A5FA" />
                </svg>
              </div>

              {/* Single Morphing Focal Card */}
              <Section3NarrativeCard story={story} cardRefs={cardRefs} compactMobile />
            </div>
          </div>
        </div>
      ) : (
        /* Reduced-Motion / Initial SSR Fallback: Accessible Stacked Stages */
        <div className="relative z-20 max-w-[1440px] mx-auto px-5 sm:px-8">
          {stagesMeta.map((stage, idx) => {
            const stepNum = (idx + 1) as 1 | 2 | 3 | 4;
            return (
              <div
                key={stage.id}
                id={`section3-stage-${stepNum}`}
                className="min-h-[100svh] flex flex-col lg:flex-row lg:items-center lg:justify-between justify-center gap-5 sm:gap-8 pt-24 pb-12 sm:pt-28 sm:pb-16 scroll-mt-16 border-b border-white/10 last:border-b-0"
              >
                <div className="space-y-4 lg:w-[40%] shrink-0">
                  <h2
                    className="font-editorial font-normal text-white tracking-[-0.03em] leading-[0.95] break-words"
                    style={{ fontSize: "clamp(56px, 8vw, 120px)" }}
                  >
                    {stage.headline}
                  </h2>

                  <p className="text-[20px] leading-[1.55] text-[#E6EAF2] border-l-2 border-blue-500 pl-4 max-w-[38ch]">
                    {stage.body}
                  </p>
                </div>

                {/* Vertical brand-blue continuity line on stacked viewports */}
                <div className="flex lg:hidden justify-center -my-3" aria-hidden="true">
                  <svg width="4" height="36" viewBox="0 0 4 36">
                    <line
                      x1="2"
                      y1="0"
                      x2="2"
                      y2="36"
                      stroke="#3B82F6"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>

                <div className="w-full lg:w-[50%]">
                  <Section3NarrativeCard story={story} staticStage={stepNum} />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Single Primary CTA cleanly placed after Stage 4 */}
      <div className="relative z-20 flex justify-center px-5 pt-8 pb-6">
        <Link
          href="/citizen/new"
          className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-full text-base font-semibold bg-blue-600 text-white hover:bg-blue-500 shadow-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400"
        >
          <span>{s3.ctaReport}</span>
          <CivicArrowRightGlyph className="w-4 h-4" />
        </Link>
      </div>

      {/* Cubic-eased bottom twilight dissolve back into Band 4 surface */}
      <div
        aria-hidden="true"
        className="pointer-events-none relative z-20 h-40 sm:h-52 lg:h-60 w-full overflow-hidden"
      >
        <div
          className="absolute inset-0"
          style={{
            backgroundImage:
              "radial-gradient(50% 42% at 50% 40%, rgba(37, 99, 235, 0.12), transparent 72%)",
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            backgroundImage:
              "linear-gradient(to bottom, transparent 0%, hsl(var(--background) / 0.06) 12%, hsl(var(--background) / 0.26) 32%, hsl(var(--background) / 0.64) 62%, hsl(var(--background) / 0.92) 85%, hsl(var(--background)) 100%)",
          }}
        />
      </div>
    </section>
  );
}
