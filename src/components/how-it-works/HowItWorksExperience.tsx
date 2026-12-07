"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import Image from "next/image";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { MotionConfig } from "framer-motion";
import { ArrowDown, ArrowRight, ArrowUpRight, Compass, MapPin } from "lucide-react";
import { useI18n } from "@/lib/i18n/I18nContext";
import { useLiveComplaints } from "@/lib/hooks/useLiveComplaints";
import { HowItWorksScene } from "./engine/HowItWorksScene";
import { StoryNavigation } from "./StoryNavigation";
import {
  AIStructuredDecomposition,
  AuthorityQueuePreview,
  PrioritizationPanel,
  ProofShowcaseSection,
  ReportingWorkbench,
  StatusLifecycleTracker,
} from "./ChapterVisuals";

function subscribeReducedMotion(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

function getReducedMotionSnapshot() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function getReducedMotionServerSnapshot() {
  return false;
}

const BACKDROP_TONES = [
  "linear-gradient(180deg, #3b2d54 0%, #995e74 52%, #1d2238 100%)",
  "linear-gradient(180deg, #362a4f 0%, #865773 55%, #1c2036 100%)",
  "linear-gradient(180deg, #2b274d 0%, #5c4c77 56%, #181e34 100%)",
  "linear-gradient(180deg, #162044 0%, #273768 60%, #10172f 100%)",
  "linear-gradient(180deg, #111c3d 0%, #1f3366 60%, #0d142a 100%)",
  "linear-gradient(180deg, #152145 0%, #24386c 60%, #111933 100%)",
  "linear-gradient(180deg, #1b284d 0%, #2d3f72 60%, #161d36 100%)",
  "linear-gradient(180deg, #759bc4 0%, #bcd4ea 58%, #eef4f9 100%)",
  "linear-gradient(180deg, #8bb6dc 0%, #cde3f4 60%, #f5f9fc 100%)",
  "linear-gradient(180deg, #98c4e8 0%, #d9ecf9 62%, #f8fbfe 100%)",
];

export function HowItWorksExperience() {
  const { t } = useI18n();
  const { complaints } = useLiveComplaints();
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot
  );

  const canvasHostRef = useRef<HTMLDivElement>(null);
  const articleRef = useRef<HTMLElement>(null);
  const sceneRef = useRef<HowItWorksScene | null>(null);

  const [activeChapterIdx, setActiveChapterIdx] = useState(0);
  const [scrollProgress, setScrollProgress] = useState(0);

  const chapters = t.howItWorksPage.chapters;

  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    let instance: HowItWorksScene | null = null;
    try {
      instance = new HowItWorksScene(host, reducedMotion);
      sceneRef.current = instance;
    } catch {
      sceneRef.current = null;
    }

    return () => {
      if (instance) {
        instance.dispose();
        sceneRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    sceneRef.current?.setReducedMotion(reducedMotion);
  }, [reducedMotion]);

  // Synchronized Master GSAP ScrollTrigger Timeline + Progressive Per-Beat Choreography
  useEffect(() => {
    const article = articleRef.current;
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
          sceneRef.current?.setTargetProgress(self.progress);
          const now = performance.now();
          if (now - lastUiUpdate > 32) {
            lastUiUpdate = now;
            setScrollProgress(self.progress);
          }
        },
      });

      if (!reducedMotion) {
        const blocks = article.querySelectorAll<HTMLElement>("[data-chapter-reveal]");
        blocks.forEach((el) => {
          gsap.fromTo(
            el,
            { y: 20, opacity: 0.72 },
            {
              y: 0,
              opacity: 1,
              duration: 0.68,
              ease: "power2.out",
              scrollTrigger: {
                trigger: el,
                start: "top 85%",
                toggleActions: "play none none reverse",
              },
            }
          );
        });
      }
    }, article);

    const observer = new IntersectionObserver(
      (entries) => {
        let bestIdx = -1;
        let bestRatio = 0;
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio > bestRatio) {
            const idxAttr = entry.target.getAttribute("data-chapter-idx");
            if (idxAttr !== null) {
              bestIdx = Number(idxAttr);
              bestRatio = entry.intersectionRatio;
            }
          }
        }
        if (bestIdx >= 0) {
          setActiveChapterIdx(bestIdx);
        }
      },
      {
        rootMargin: "-15% 0px -25% 0px",
        threshold: [0.15, 0.35, 0.6],
      }
    );

    const chapterEls = article.querySelectorAll<HTMLElement>("[data-chapter-idx]");
    chapterEls.forEach((el) => observer.observe(el));

    return () => {
      observer.disconnect();
      ctx.revert();
    };
  }, [chapters.length, reducedMotion]);

  const scrollToChapter = useCallback(
    (idx: number) => {
      const target = articleRef.current?.querySelector<HTMLElement>(`[data-chapter-idx="${idx}"]`);
      if (!target) return;
      target.scrollIntoView({
        behavior: reducedMotion ? "auto" : "smooth",
        block: "start",
      });
      setActiveChapterIdx(idx);
    },
    [reducedMotion]
  );

  const c0 = chapters[0];
  const c1 = chapters[1];
  const c2 = chapters[2];
  const c3 = chapters[3];
  const c4 = chapters[4];
  const c5 = chapters[5];
  const c6 = chapters[6];
  const c7 = chapters[7];
  const c8 = chapters[8];
  const c9 = chapters[9];

  const navItems = chapters.map((ch) => ({
    id: ch.id,
    num: ch.num,
    shortTitle: ch.shortTitle,
  }));

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen w-full overflow-x-clip bg-[#0b1020] selection:bg-blue-500/30 selection:text-white">
        <div
          aria-hidden="true"
          className="fixed inset-0 z-0 transition-all duration-700"
          style={{
            background: BACKDROP_TONES[Math.min(activeChapterIdx, BACKDROP_TONES.length - 1)],
          }}
        />

        <div
          ref={canvasHostRef}
          aria-hidden="true"
          className="fixed inset-0 z-0 pointer-events-none"
        />

        <StoryNavigation
          chapters={navItems}
          activeChapterIdx={activeChapterIdx}
          scrollProgress={scrollProgress}
          onSelectChapter={scrollToChapter}
        />

        <main id="main-content" className="relative z-10">
          <article ref={articleRef} className="relative">
            {/* ==============================================================
                CH 00 — OPENING: Cinema Horizon Title Spread (Wide Dusk Avenue)
               ============================================================== */}
            <section
              id={c0.id}
              data-chapter-idx={0}
              className="relative min-h-[100vh] flex flex-col justify-end pb-20 sm:pb-24 pt-28"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-[56%] bg-gradient-to-t from-[#080c19]/88 via-[#080c19]/42 to-transparent"
              />

              <div className="relative z-10 max-w-[1380px] w-full mx-auto px-5 sm:px-10 lg:pr-16">
                <div className="max-w-[680px] space-y-4">
                  <div className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.22em] text-amber-200/90">
                    <Compass className="h-3.5 w-3.5" />
                    <span>
                      {t.howItWorksPage.chapterPrefix} {c0.num} · {c0.shortTitle}
                    </span>
                  </div>

                  <h1 className="font-editorial text-4xl sm:text-6xl lg:text-[4.35rem] leading-[1.08] tracking-[-0.025em] text-white font-normal pb-2">
                    {c0.title}
                  </h1>

                  <p className="text-xl sm:text-2xl font-medium text-amber-200 leading-[1.35]">
                    {t.howItWorksPage.openingSecondary}
                  </p>

                  <p className="text-sm sm:text-base text-slate-200/85 max-w-[48ch] leading-[1.65]">
                    {c0.supporting}
                  </p>

                  <div className="pt-3">
                    <button
                      type="button"
                      onClick={() => scrollToChapter(1)}
                      className="inline-flex items-center gap-2.5 rounded-full bg-white text-slate-950 px-5 py-2.5 text-xs sm:text-sm font-semibold shadow-lg transition-transform hover:-translate-y-0.5 cursor-pointer"
                    >
                      <span>{t.howItWorksPage.scrollPrompt}</span>
                      <ArrowDown className="h-4 w-4 text-blue-600" />
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* ==============================================================
                CH 01 — A PROBLEM IS NOTICED: Marginal Scene Annotation + Vector Pointer
               ============================================================== */}
            <section
              id={c1.id}
              data-chapter-idx={1}
              className="relative min-h-[100vh] flex items-center py-24"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 w-full lg:w-[46%] bg-gradient-to-l from-[#080c19]/80 via-[#080c19]/35 to-transparent"
              />
              <div className="relative z-10 max-w-[1380px] w-full mx-auto px-5 sm:px-10 lg:pr-16 flex justify-end">
                <div data-chapter-reveal className="max-w-[410px] space-y-3 text-right">
                  <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-amber-300">
                    {c1.num} · {c1.shortTitle}
                  </div>
                  <h2 className="font-editorial text-3xl sm:text-4xl leading-[1.15] text-white font-normal">
                    {c1.title}
                  </h2>
                  <p className="text-sm sm:text-base text-amber-200/95 font-medium">{c1.copy}</p>

                  {/* Delicate Horizontal Vector Callout gesturing across canyon toward roadside hazard */}
                  <div className="flex items-center justify-end gap-3 pt-2 text-slate-300">
                    <svg viewBox="0 0 110 16" className="w-24 h-4 text-amber-300" aria-hidden="true">
                      <circle cx="6" cy="8" r="3" fill="currentColor" />
                      <line x1="10" y1="8" x2="108" y2="8" stroke="currentColor" strokeWidth="1.2" strokeDasharray="3 3" />
                    </svg>
                    <span className="text-xs text-slate-200/90 max-w-[28ch] text-right">
                      {c1.supporting}
                    </span>
                  </div>
                </div>
              </div>
            </section>

            {/* ==============================================================
                CH 02 — CITIZEN REPORTS: Upper-Right Caption + Slim Viewfinder HUD
               ============================================================== */}
            <section
              id={c2.id}
              data-chapter-idx={2}
              className="relative min-h-[100vh] flex flex-col justify-between py-24"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 w-full lg:w-[48%] bg-gradient-to-l from-[#080c19]/82 via-[#080c19]/35 to-transparent"
              />
              <div className="relative z-10 max-w-[1380px] w-full mx-auto px-5 sm:px-10 lg:pr-16 flex flex-col items-end space-y-6 my-auto">
                <div data-chapter-reveal className="max-w-[400px] text-right space-y-2">
                  <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-sky-300">
                    {c2.num} · {c2.shortTitle}
                  </div>
                  <h2 className="font-editorial text-3xl sm:text-4xl leading-[1.15] text-white font-normal">
                    {c2.title}
                  </h2>
                  <p className="text-sm font-medium text-amber-200">{c2.copy}</p>
                </div>

                <div className="w-full flex justify-end">
                  <ReportingWorkbench liveComplaints={complaints} />
                </div>
              </div>
            </section>

            {/* ==============================================================
                CH 03 — ENTERS THE SYSTEM: Minimal Subtitle Tracking Signal Crossing Street
               ============================================================== */}
            <section
              id={c3.id}
              data-chapter-idx={3}
              className="relative min-h-[100vh] flex items-end pb-20 sm:pb-24"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-[44%] bg-gradient-to-t from-[#080d1e]/85 via-[#080d1e]/35 to-transparent"
              />
              <div className="relative z-10 max-w-[1380px] w-full mx-auto px-5 sm:px-10 lg:pr-16">
                <div
                  data-chapter-reveal
                  className="max-w-[460px] border-l-2 border-sky-400/70 pl-4 space-y-2"
                >
                  <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-sky-300">
                    {c3.num} · {c3.shortTitle}
                  </div>
                  <h2 className="font-editorial text-2xl sm:text-4xl leading-[1.16] text-white font-normal">
                    {c3.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-200/85 leading-relaxed">{c3.supporting}</p>
                </div>
              </div>
            </section>

            {/* ==============================================================
                CH 04 — AI UNDERSTANDS: Asymmetric Upper Caption + Bottom Inline Breakdown
               ============================================================== */}
            <section
              id={c4.id}
              data-chapter-idx={4}
              className="relative min-h-[100vh] flex flex-col justify-between py-24"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 w-full lg:w-[48%] bg-gradient-to-r from-[#080d1e]/82 via-[#080d1e]/36 to-transparent"
              />
              <div className="relative z-10 max-w-[1380px] w-full mx-auto px-5 sm:px-10 lg:pr-16 my-auto space-y-5">
                <div data-chapter-reveal className="max-w-[440px] space-y-2.5">
                  <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-sky-300">
                    {c4.num} · {c4.shortTitle}
                  </div>
                  <h2 className="font-editorial text-3xl sm:text-4xl leading-[1.14] text-white font-normal">
                    {c4.title}
                  </h2>
                  <p className="text-sm text-amber-200 font-medium">{c4.copy}</p>
                </div>

                <AIStructuredDecomposition />
              </div>
            </section>

            {/* ==============================================================
                CH 05 — PRIORITIZATION: Lower-Left Index Opposite Elevated 3D Map Table
               ============================================================== */}
            <section
              id={c5.id}
              data-chapter-idx={5}
              className="relative min-h-[100vh] flex items-end pb-20 sm:pb-24"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 w-full lg:w-[46%] bg-gradient-to-r from-[#080d1e]/84 via-[#080d1e]/40 to-transparent"
              />
              <div className="relative z-10 max-w-[1380px] w-full mx-auto px-5 sm:px-10 lg:pr-16 space-y-5">
                <div data-chapter-reveal className="max-w-[440px] space-y-2">
                  <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-amber-300">
                    {c5.num} · {c5.shortTitle}
                  </div>
                  <h2 className="font-editorial text-3xl sm:text-4xl leading-[1.14] text-white font-normal">
                    {c5.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-200/85 leading-relaxed">
                    {c5.supporting}
                  </p>
                </div>

                <PrioritizationPanel liveComplaints={complaints} />
              </div>
            </section>

            {/* ==============================================================
                CH 06 — AUTHORITY CONNECTION: Left Representative Digest Opposite Meera & Console
               ============================================================== */}
            <section
              id={c6.id}
              data-chapter-idx={6}
              className="relative min-h-[100vh] flex items-center py-24"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 w-full lg:w-[46%] bg-gradient-to-r from-[#080d1e]/86 via-[#080d1e]/42 to-transparent"
              />
              <div className="relative z-10 max-w-[1380px] w-full mx-auto px-5 sm:px-10 lg:pr-16 space-y-5">
                <div data-chapter-reveal className="max-w-[430px] space-y-2.5">
                  <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-sky-300">
                    {c6.num} · {c6.shortTitle}
                  </div>
                  <h2 className="font-editorial text-3xl sm:text-4xl leading-[1.14] text-white font-normal">
                    {c6.title}
                  </h2>
                  <p className="text-sm text-amber-200 font-medium">{c6.copy}</p>
                </div>

                <AuthorityQueuePreview liveComplaints={complaints} />
              </div>
            </section>

            {/* ==============================================================
                CH 07 — ACTION & PROGRESS: Warm Dawn Cinema Headline + Clean Bottom Pill Tracker
               ============================================================== */}
            <section
              id={c7.id}
              data-chapter-idx={7}
              className="relative min-h-[100vh] flex flex-col justify-between pt-28 pb-20 sm:pb-24"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 w-full lg:w-[50%] bg-gradient-to-l from-[#0a1022]/78 via-[#0a1022]/36 to-transparent"
              />
              <div className="relative z-10 max-w-[1380px] w-full mx-auto px-5 sm:px-10 lg:pr-16 my-auto flex flex-col items-end space-y-5">
                <div data-chapter-reveal className="max-w-[450px] text-right space-y-2.5">
                  <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-amber-300">
                    {c7.num} · {c7.shortTitle}
                  </div>
                  <h2 className="font-editorial text-3xl sm:text-4xl leading-[1.15] text-white font-normal drop-shadow-sm">
                    {c7.title}
                  </h2>
                  <p className="text-sm text-amber-200 font-medium">{c7.copy}</p>
                  <p className="text-xs sm:text-sm text-slate-100/90 leading-relaxed">
                    {c7.supporting}
                  </p>
                </div>

                <StatusLifecycleTracker />
              </div>
            </section>

            {/* ==============================================================
                CH 08 — TRANSPARENCY & PROOF: Clean Left Editorial Heading + Interactive Proof Folio
               ============================================================== */}
            <section
              id={c8.id}
              data-chapter-idx={8}
              className="relative min-h-[100vh] flex items-end py-20 sm:py-24"
            >
              <div className="relative z-10 max-w-[1380px] w-full mx-auto px-5 sm:px-10 lg:pr-16 space-y-5">
                <div
                  data-chapter-reveal
                  className="max-w-[540px] rounded-[14px] border border-slate-200/80 bg-white/92 p-5 sm:p-6 shadow-lg space-y-2"
                >
                  <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-blue-700 font-semibold">
                    {c8.num} · {c8.shortTitle}
                  </div>
                  <h2 className="font-editorial text-3xl sm:text-4xl leading-[1.14] text-slate-950 font-normal">
                    {c8.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">{c8.supporting}</p>
                </div>

                <div className="max-w-[820px]">
                  <ProofShowcaseSection />
                </div>
              </div>
            </section>

            {/* ==============================================================
                CH 09 — DEDICATED OPEN-SKY CINEMA FINALE (ZERO RECTANGULAR CARD)
               ============================================================== */}
            <section
              id={c9.id}
              data-chapter-idx={9}
              className="relative min-h-[100vh] flex flex-col justify-between pt-24 sm:pt-28 pb-20 sm:pb-12"
            >
              {/* Soft upper pastel zenith wash keeping the sunlit town completely vibrant below! */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-[56%] bg-gradient-to-b from-[#eff6fc]/94 via-[#e9f3fb]/80 to-transparent"
              />

              <div
                data-chapter-reveal
                className="relative z-10 max-w-[860px] w-full mx-auto px-5 sm:px-10 text-center space-y-4 pt-2 sm:pt-3"
              >
                <div className="inline-flex items-center justify-center opacity-95">
                  <Image
                    src="/janvoice-logo-sticker.png"
                    alt={t.common.appName}
                    width={160}
                    height={44}
                    className="h-7 sm:h-8 w-auto object-contain"
                  />
                </div>

                <div className="font-mono text-[10px] uppercase tracking-[0.26em] text-emerald-700 font-semibold">
                  {t.howItWorksPage.chapterPrefix} {c9.num} · {c9.shortTitle}
                </div>

                <blockquote className="font-editorial text-3xl sm:text-5xl lg:text-[3.15rem] leading-[1.2] tracking-[-0.025em] text-slate-950 font-normal pb-1">
                  “{t.howItWorksPage.finaleMotto}”
                </blockquote>

                <div className="pt-2 flex flex-wrap items-center justify-center gap-3.5">
                  <Link
                    href="/citizen/new"
                    className="inline-flex items-center gap-2 rounded-full bg-blue-600 text-white px-6 py-2.5 text-sm font-semibold shadow-md hover:bg-blue-700 transition-colors"
                  >
                    <span>{t.howItWorksPage.finaleCtaReport}</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>

                  <Link
                    href="/map"
                    className="inline-flex items-center gap-2 rounded-full border border-slate-300 bg-white/95 text-slate-900 px-6 py-2.5 text-sm font-semibold shadow-xs hover:bg-white transition-colors"
                  >
                    <MapPin className="h-4 w-4 text-blue-600" />
                    <span>{t.howItWorksPage.finaleCtaMap}</span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-slate-500" />
                  </Link>

                  <Link
                    href="/"
                    className="inline-flex items-center gap-1 rounded-full border border-slate-300/80 bg-white/90 px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-white hover:text-slate-950 transition-colors"
                  >
                    <span>{t.howItWorksPage.backToHome}</span>
                  </Link>
                </div>
              </div>

              <div className="relative z-10 text-center pb-2 px-4">
                <span className="inline-block rounded-full bg-white/92 border border-slate-200/80 px-4 py-1.5 text-[11px] font-mono text-slate-700 shadow-xs">
                  {t.howItWorksPage.humanSupportsNote}
                </span>
              </div>
            </section>
          </article>
        </main>
      </div>
    </MotionConfig>
  );
}
