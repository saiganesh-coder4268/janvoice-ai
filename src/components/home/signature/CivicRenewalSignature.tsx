"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useI18n } from "@/lib/i18n/I18nContext";
import { ArchitecturalBackdrop } from "./ArchitecturalBackdrop";
import { ArtDirectedQuote, updateQuoteDomProgress } from "./ArtDirectedQuote";
import { RenewalFallbackView } from "./RenewalFallbackView";
import type { CivicRenewalScene as CivicRenewalSceneType } from "./CivicRenewalScene";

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

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(e0: number, e1: number, x: number) {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

export function CivicRenewalSignature() {
  const { t } = useI18n();
  const sectionRef = useRef<HTMLElement>(null);
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const backdropHostRef = useRef<HTMLDivElement>(null);
  const quoteHostRef = useRef<HTMLDivElement>(null);
  const scrollHintRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<CivicRenewalSceneType | null>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);

  const prefersReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getServerFalse
  );

  // Quantized discrete stage state (max 5 React updates across full Band 4 scroll -> zero RAF React churn)
  const [stageIdx, setStageIdx] = useState(0);

  useEffect(() => {
    const section = sectionRef.current;
    const host = canvasHostRef.current;
    if (prefersReducedMotion || !section || !host) {
      return;
    }

    let disposed = false;
    let st: { kill: () => void; refresh?: () => void } | null = null;
    let engine: CivicRenewalSceneType | null = null;
    let themeObserver: MutationObserver | null = null;
    let visIo: IntersectionObserver | null = null;
    let domResizeObserver: ResizeObserver | null = null;
    let scrollRafId: number | null = null;
    let loaded = false;

    const getIsDark = () =>
      typeof document !== "undefined" &&
      document.documentElement.getAttribute("data-theme") === "dark";

    const computeScrollProgress = () => {
      const sec = sectionRef.current;
      if (!sec) return 0;
      const rect = sec.getBoundingClientRect();
      const span = Math.max(1, sec.offsetHeight - window.innerHeight);
      return clamp01(-rect.top / span);
    };

    const syncUiFromProgress = (p: number) => {
      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${p.toFixed(4)})`;
      }
      if (backdropHostRef.current) {
        backdropHostRef.current.style.opacity = String(1 - smoothstep(0.74, 0.92, p));
      }
      if (scrollHintRef.current) {
        const showHint = p < 0.08;
        scrollHintRef.current.style.opacity = showHint ? "1" : "0";
        scrollHintRef.current.style.display = showHint ? "" : "none";
      }
      updateQuoteDomProgress(quoteHostRef.current, smoothstep(0.76, 0.93, p));

      const nextStage =
        p < 0.13 ? 0 : p < 0.36 ? 1 : p < 0.56 ? 2 : p < 0.78 ? 3 : 4;
      setStageIdx((prev) => (prev === nextStage ? prev : nextStage));
    };

    const handleDirectScroll = () => {
      if (scrollRafId !== null) return;
      scrollRafId = requestAnimationFrame(() => {
        scrollRafId = null;
        if (disposed) return;
        const p = computeScrollProgress();
        if (engine) {
          engine.setTargetProgress(p);
        } else {
          syncUiFromProgress(p);
        }
      });
    };

    window.addEventListener("scroll", handleDirectScroll, { passive: true });
    window.addEventListener("resize", handleDirectScroll, { passive: true });
    handleDirectScroll();

    const bootBand4 = async () => {
      if (loaded || disposed) return;
      loaded = true;
      try {
        const [{ CivicRenewalScene }, gsapMod, stMod] = await Promise.all([
          import("./CivicRenewalScene"),
          import("gsap"),
          import("gsap/ScrollTrigger"),
        ]);
        if (disposed || !sectionRef.current || !canvasHostRef.current) return;

        const gsap = gsapMod.default;
        const ScrollTrigger = stMod.ScrollTrigger;
        gsap.registerPlugin(ScrollTrigger);
        ScrollTrigger.config({ ignoreMobileResize: true });

        const newEngine = new CivicRenewalScene(canvasHostRef.current, getIsDark(), (p) => {
          syncUiFromProgress(p);
        });
        engine = newEngine;
        sceneRef.current = newEngine;

        st = ScrollTrigger.create({
          trigger: section,
          start: "top top",
          end: "bottom bottom",
          scrub: true,
          onUpdate: (self) => {
            newEngine.setTargetProgress(self.progress);
          },
        });
        if (typeof ResizeObserver !== "undefined") {
          domResizeObserver = new ResizeObserver(() => {
            ScrollTrigger.refresh();
            newEngine.setTargetProgress(computeScrollProgress());
          });
          domResizeObserver.observe(document.body);
        }
        newEngine.setTargetProgress(computeScrollProgress());

        themeObserver = new MutationObserver(() => {
          newEngine.setDarkTheme(getIsDark());
        });
        themeObserver.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ["data-theme"],
        });

        visIo = new IntersectionObserver(
          (entries) => {
            newEngine.setVisible(entries[0]?.isIntersecting ?? true);
          },
          { rootMargin: "240px 0px" }
        );
        visIo.observe(section);

        await newEngine.initAsync();
        if (!disposed) {
          newEngine.setTargetProgress(computeScrollProgress());
        }
      } catch {
        // Resilient fallback if WebGL context is unavailable on constrained devices
      }
    };

    // Warm CPU textures in chunked slices cleanly on idle, and boot Band 4 WebGL as user scrolls past Section 2->3
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    const warmTexturesOnly = () => {
      void import("./earthAndStreetTextures").then((m) => m.warmEarthAndStreetTexturesAsync()).catch(() => {});
      void import("./wasteTextures").then((m) => m.warmWasteSurfaceMapsAsync()).catch(() => {});
    };
    const idleTimer =
      typeof win.requestIdleCallback === "function"
        ? win.requestIdleCallback(warmTexturesOnly, { timeout: 1100 })
        : window.setTimeout(warmTexturesOnly, 700);

    // Pre-boot Band 4 shortly after hero settles OR immediately when approaching Band 4
    const earlyBootTimer = window.setTimeout(() => {
      if (!disposed) void bootBand4();
    }, 1200);

    const proximityIo = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          proximityIo.disconnect();
          void bootBand4();
        }
      },
      { rootMargin: "3200px 0px" }
    );
    proximityIo.observe(section);

    return () => {
      disposed = true;
      window.removeEventListener("scroll", handleDirectScroll);
      window.removeEventListener("resize", handleDirectScroll);
      if (scrollRafId !== null) cancelAnimationFrame(scrollRafId);
      window.clearTimeout(earlyBootTimer);
      if (typeof win.requestIdleCallback === "function" && typeof win.cancelIdleCallback === "function") {
        win.cancelIdleCallback(idleTimer);
      } else {
        window.clearTimeout(idleTimer);
      }
      proximityIo.disconnect();
      domResizeObserver?.disconnect();
      st?.kill();
      visIo?.disconnect();
      themeObserver?.disconnect();
      if (engine) {
        const e = engine;
        setTimeout(() => e.dispose(), 16);
      }
      sceneRef.current = null;
    };
  }, [prefersReducedMotion]);

  if (prefersReducedMotion) {
    return (
      <section aria-label={t.home.signature.attribution}>
        <RenewalFallbackView />
      </section>
    );
  }

  const chapters = t.home.signature.chapters;
  const activeLabel = chapters[stageIdx]?.label || chapters[0]?.label;

  return (
    <section
      ref={sectionRef}
      aria-label={t.home.signature.attribution}
      className="relative w-full h-[320vh] md:h-[360vh] bg-background"
    >
      {/* Continuous Unified Stage Immediately Before Footer */}
      <div className="sticky top-0 h-[100svh] lg:h-[100dvh] w-full overflow-hidden flex items-center justify-center bg-background">
        {/* Layer 1: Subtle Illustrated Drafting Contour Ground (imperative opacity updates) */}
        <div
          ref={backdropHostRef}
          className="absolute inset-0 pointer-events-none"
          aria-hidden="true"
        >
          <ArchitecturalBackdrop progress={0} />
        </div>

        {/* Layer 2: Continuous 3D Miniature Street + Waste Sphere + Mother Earth + Soft Clouds */}
        <div
          ref={canvasHostRef}
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        />

        {/* Layer 3: Editorial Conclusion Emerges Smoothly Out of Earth & Cloud Dissolve */}
        <div ref={quoteHostRef} className="relative z-10 w-full pointer-events-none pb-16 lg:pb-0">
          <ArtDirectedQuote progress={0} />
        </div>

        {/* Fine Bottom HUD Row (prevents mobile overlap while keeping desktop bottom-6 edges intact) */}
        <div className="absolute bottom-[88px] lg:bottom-6 inset-x-4 sm:inset-x-10 z-20 pointer-events-none flex items-center justify-between gap-2">
          <div className="min-w-0 inline-flex items-center gap-2 sm:gap-2.5 bg-background/95 border border-border/75 px-2.5 sm:px-3 py-1 rounded-md shadow-xs">
            <span aria-hidden="true" className="h-px w-3 sm:w-3.5 bg-blue-600 inline-block shrink-0" />
            <span className="truncate text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.12em] sm:tracking-[0.14em] text-foreground/85">
              {activeLabel}
            </span>
          </div>

          <div
            ref={scrollHintRef}
            aria-hidden="true"
            className="shrink-0 transition-opacity duration-300 bg-background/95 border border-border/75 px-2 sm:px-3 py-1 rounded-md shadow-xs"
            style={{ opacity: 1 }}
          >
            <span className="text-[9.5px] sm:text-[11px] font-medium uppercase tracking-[0.1em] sm:tracking-[0.14em] text-foreground/80 whitespace-nowrap">
              {t.home.signature.scrollHint}
            </span>
          </div>
        </div>

        {/* Centered Refined Scroll Progress Pill (fades cleanly before footer instead of drawing a full-width stripe) */}
        <div
          aria-hidden="true"
          className="hidden sm:block sm:bottom-[80px] lg:bottom-[34px] absolute left-1/2 -translate-x-1/2 w-28 sm:w-36 h-[2px] rounded-full bg-border/55 overflow-hidden z-20 pointer-events-none"
        >
          <div
            ref={progressBarRef}
            className="h-full rounded-full bg-blue-600/80 dark:bg-blue-400/80 origin-left"
            style={{ transform: "scaleX(0)" }}
          />
        </div>
      </div>
    </section>
  );
}
