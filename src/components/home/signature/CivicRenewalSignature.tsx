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
    let st: { kill: () => void } | null = null;
    let engine: CivicRenewalSceneType | null = null;
    let themeObserver: MutationObserver | null = null;
    let visIo: IntersectionObserver | null = null;
    let loaded = false;

    const getIsDark = () =>
      typeof document !== "undefined" &&
      document.documentElement.getAttribute("data-theme") === "dark";

    const bootBand4 = async () => {
      if (loaded || disposed) return;
      loaded = true;
      const [{ CivicRenewalScene }, gsapMod, stMod] = await Promise.all([
        import("./CivicRenewalScene"),
        import("gsap"),
        import("gsap/ScrollTrigger"),
      ]);
      if (disposed || !sectionRef.current || !canvasHostRef.current) return;

      const gsap = gsapMod.default;
      const ScrollTrigger = stMod.ScrollTrigger;
      gsap.registerPlugin(ScrollTrigger);

      let lastStage = 0;
      const newEngine = new CivicRenewalScene(canvasHostRef.current, getIsDark(), (p) => {
        if (progressBarRef.current) {
          progressBarRef.current.style.transform = `scaleX(${p.toFixed(4)})`;
        }
        if (backdropHostRef.current) {
          backdropHostRef.current.style.opacity = String(1 - smoothstep(0.74, 0.92, p));
        }
        if (scrollHintRef.current) {
          scrollHintRef.current.style.opacity = p < 0.08 ? "1" : "0";
        }
        updateQuoteDomProgress(quoteHostRef.current, smoothstep(0.76, 0.93, p));

        const nextStage =
          p < 0.13 ? 0 : p < 0.36 ? 1 : p < 0.56 ? 2 : p < 0.78 ? 3 : 4;
        if (nextStage !== lastStage) {
          lastStage = nextStage;
          setStageIdx(nextStage);
        }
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
      newEngine.setTargetProgress(st ? clamp01((window.scrollY - section.offsetTop) / Math.max(1, section.offsetHeight - window.innerHeight)) : 0);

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
        ? win.requestIdleCallback(warmTexturesOnly, { timeout: 1400 })
        : window.setTimeout(warmTexturesOnly, 900);

    // Pre-boot Band 4 on idle ~2.4s after hero settles OR immediately when user scrolls near Band 4
    const earlyBootTimer = window.setTimeout(() => {
      if (!disposed) void bootBand4();
    }, 2400);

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
      window.clearTimeout(earlyBootTimer);
      if (typeof win.requestIdleCallback === "function" && typeof win.cancelIdleCallback === "function") {
        win.cancelIdleCallback(idleTimer);
      } else {
        window.clearTimeout(idleTimer);
      }
      proximityIo.disconnect();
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
      className="relative w-full h-[320vh] md:h-[360vh] bg-background border-t border-border"
    >
      {/* Continuous Unified Stage Immediately Before Footer */}
      <div className="sticky top-0 h-[100dvh] w-full overflow-hidden flex items-center justify-center bg-background">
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
        <div ref={quoteHostRef} className="relative z-10 w-full pointer-events-none">
          <ArtDirectedQuote progress={0} />
        </div>

        {/* Fine Bottom-Left Stage Indicator (solid high-contrast surface -> zero backdrop blur over WebGL) */}
        <div className="absolute bottom-6 left-5 sm:left-10 z-20 pointer-events-none inline-flex items-center gap-2.5 bg-background/95 border border-border/75 px-3 py-1 rounded-md shadow-xs">
          <span aria-hidden="true" className="h-px w-3.5 bg-blue-600 inline-block" />
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-foreground/85">
            {activeLabel}
          </span>
        </div>

        {/* Subtle Entrance Scroll Instruction */}
        <div
          ref={scrollHintRef}
          aria-hidden="true"
          className="absolute bottom-6 right-5 sm:right-10 z-20 pointer-events-none transition-opacity duration-300 bg-background/95 border border-border/75 px-3 py-1 rounded-md shadow-xs"
          style={{ opacity: 1 }}
        >
          <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-foreground/80">
            {t.home.signature.scrollHint}
          </span>
        </div>

        {/* Fine 2px Scrub Progress Hairline */}
        <div
          aria-hidden="true"
          className="absolute bottom-0 left-0 right-0 h-[2px] bg-border z-20 pointer-events-none"
        >
          <div
            ref={progressBarRef}
            className="h-full bg-blue-600 origin-left"
            style={{ transform: "scaleX(0)" }}
          />
        </div>
      </div>
    </section>
  );
}
