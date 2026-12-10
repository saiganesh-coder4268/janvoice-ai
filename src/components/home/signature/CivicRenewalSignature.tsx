"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useI18n } from "@/lib/i18n/I18nContext";
import { ArchitecturalBackdrop } from "./ArchitecturalBackdrop";
import { ArtDirectedQuote } from "./ArtDirectedQuote";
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
  const sceneRef = useRef<CivicRenewalSceneType | null>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);

  const prefersReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getServerFalse
  );

  const [scrollProgress, setScrollProgress] = useState(0);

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

      const newEngine = new CivicRenewalScene(canvasHostRef.current, getIsDark(), (p) => {
        if (progressBarRef.current) {
          progressBarRef.current.style.transform = `scaleX(${p.toFixed(4)})`;
        }
        setScrollProgress(p);
      });
      engine = newEngine;
      sceneRef.current = newEngine;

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
        { rootMargin: "160px 0px" }
      );
      visIo.observe(section);

      st = ScrollTrigger.create({
        trigger: section,
        start: "top top",
        end: "bottom bottom",
        scrub: true,
        onUpdate: (self) => {
          newEngine.setTargetProgress(self.progress);
        },
      });
    };

    // Defer Three.js + WebGL context creation on `/` until visitor approaches bottom Band 4
    const proximityIo = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          proximityIo.disconnect();
          void bootBand4();
        }
      },
      { rootMargin: "420px 0px" }
    );
    proximityIo.observe(section);

    return () => {
      disposed = true;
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

  const stageIdx =
    scrollProgress < 0.13
      ? 0
      : scrollProgress < 0.36
      ? 1
      : scrollProgress < 0.56
      ? 2
      : scrollProgress < 0.78
      ? 3
      : 4;

  const chapters = t.home.signature.chapters;
  const activeLabel = chapters[stageIdx]?.label || chapters[0]?.label;
  const quoteReveal = smoothstep(0.76, 0.93, scrollProgress);

  return (
    <section
      ref={sectionRef}
      aria-label={t.home.signature.attribution}
      className="relative w-full h-[320vh] md:h-[360vh] bg-background border-t border-border"
    >
      {/* Continuous Unified Stage Immediately Before Footer */}
      <div className="sticky top-0 h-[100dvh] w-full overflow-hidden flex items-center justify-center bg-background">
        {/* Layer 1: Subtle Illustrated Drafting Contour Ground */}
        <ArchitecturalBackdrop progress={scrollProgress} />

        {/* Layer 2: Continuous 3D Miniature Street + Waste Sphere + Mother Earth + Soft Clouds */}
        <div
          ref={canvasHostRef}
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        />

        {/* Layer 3: Editorial Conclusion Emerges Smoothly Out of Earth & Cloud Dissolve */}
        <div className="relative z-10 w-full pointer-events-none">
          <ArtDirectedQuote progress={quoteReveal} />
        </div>

        {/* Fine Bottom-Left Stage Indicator */}
        <div className="absolute bottom-6 left-5 sm:left-10 z-20 pointer-events-none inline-flex items-center gap-2.5 bg-background/85 backdrop-blur-sm border border-border/60 px-2.5 py-1 rounded-sm">
          <span className="h-1.5 w-1.5 bg-blue-600 inline-block" />
          <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-foreground/85">
            {activeLabel}
          </span>
        </div>

        {/* Subtle Entrance Scroll Instruction */}
        <div
          aria-hidden="true"
          className="absolute bottom-6 right-5 sm:right-10 z-20 pointer-events-none transition-opacity duration-300 bg-background/85 backdrop-blur-sm border border-border/60 px-2.5 py-1 rounded-sm"
          style={{ opacity: scrollProgress < 0.08 ? 1 : 0 }}
        >
          <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-foreground/80">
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
