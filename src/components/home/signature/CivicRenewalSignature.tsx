"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useI18n } from "@/lib/i18n/I18nContext";
import { ArchitecturalBackdrop } from "./ArchitecturalBackdrop";
import { CivicRenewalScene } from "./CivicRenewalScene";
import { ArtDirectedQuote } from "./ArtDirectedQuote";
import { RenewalFallbackView } from "./RenewalFallbackView";

gsap.registerPlugin(ScrollTrigger);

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
  const sceneRef = useRef<CivicRenewalScene | null>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);

  const prefersReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getServerFalse
  );

  const [scrollProgress, setScrollProgress] = useState(0);

  useEffect(() => {
    if (prefersReducedMotion || !sectionRef.current || !canvasHostRef.current) {
      return;
    }

    const getIsDark = () =>
      typeof document !== "undefined" &&
      document.documentElement.getAttribute("data-theme") === "dark";

    const host = canvasHostRef.current;
    const engine = new CivicRenewalScene(host, getIsDark(), (p) => {
      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${p.toFixed(4)})`;
      }
      setScrollProgress(p);
    });
    sceneRef.current = engine;

    const themeObserver = new MutationObserver(() => {
      engine.setDarkTheme(getIsDark());
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    const io = new IntersectionObserver(
      (entries) => {
        engine.setVisible(entries[0]?.isIntersecting ?? true);
      },
      { rootMargin: "160px 0px" }
    );
    io.observe(sectionRef.current);

    const st = ScrollTrigger.create({
      trigger: sectionRef.current,
      start: "top top",
      end: "bottom bottom",
      scrub: true,
      onUpdate: (self) => {
        engine.setTargetProgress(self.progress);
      },
    });

    return () => {
      st.kill();
      io.disconnect();
      themeObserver.disconnect();
      engine.dispose();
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
