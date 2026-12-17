"use client";

import { useEffect } from "react";
import Link from "next/link";
import { motion, MotionConfig } from "framer-motion";
import { useLiveComplaints } from "@/lib/hooks/useLiveComplaints";
import { computeLivePlatformStats } from "@/lib/complaints/stats";
import { useI18n } from "@/lib/i18n/I18nContext";
import { HomeNav } from "./HomeNav";
import { LiveHeroMap } from "./LiveHeroMap";
import { CitizenComplaintCarousel } from "./CitizenComplaintCarousel";
import { VoiceToVisibleAction } from "./VoiceToVisibleAction";
import { CivicRenewalSignature } from "./signature/CivicRenewalSignature";
import { prewarmLivingCityStory } from "@/components/how-it-works/living-city/livingCityPreload";
import {
  CivicArrowRightGlyph,
  CivicDashboardGlyph,
  CivicMapGlyph,
  CivicReportGlyph,
} from "@/components/icons/CivicIcons";

export function HomeLanding() {
  const { complaints, source, loading } = useLiveComplaints();
  const { locale, t } = useI18n();

  const { scopedComplaints, stats } = computeLivePlatformStats(complaints, {
    allowDemoIds: source === "demo",
  });
  const openCount = stats.activeOpenCount;
  const wardCount = stats.activeWardsCount;

  useEffect(() => {
    // Gently prewarm How It Works Stage-1 bundle on browser idle after initial hero paint
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    const runPrewarm = () => {
      prewarmLivingCityStory();
      void import("./signature/earthAndStreetTextures")
        .then((m) => m.warmEarthAndStreetTexturesAsync())
        .catch(() => {});
      void import("./signature/wasteTextures")
        .then((m) => m.warmWasteSurfaceMapsAsync())
        .catch(() => {});
    };
    if (typeof win.requestIdleCallback === "function") {
      const idleId = win.requestIdleCallback(runPrewarm, { timeout: 2200 });
      return () => win.cancelIdleCallback?.(idleId);
    }
    const id = window.setTimeout(runPrewarm, 1400);
    return () => window.clearTimeout(id);
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col bg-background text-foreground selection:bg-blue-600 selection:text-white">
        <HomeNav />

        <main className="flex-1">
          {/* ================================================================
              BAND 1 — FULL-VIEWPORT BLENDED CARTOGRAPHIC HERO
             ================================================================ */}
          <section className="relative lg:h-[100svh] lg:min-h-[680px] overflow-hidden bg-background flex flex-col">
            {/* Desktop Right-Weighted Full-Bleed Live Map Layer (clear of left editorial column) */}
            <div className="hidden lg:block absolute inset-y-0 right-0 left-[38%] z-0">
              <LiveHeroMap complaints={scopedComplaints} source={source} fullBleed />
            </div>

            {/* Feathered Horizontal Editorial Scrim (Seamless Soft Edge From 38% Across 58%) */}
            <div
              aria-hidden="true"
              className="hidden lg:block absolute inset-0 z-10 pointer-events-none"
              style={{
                background: [
                  "linear-gradient(90deg, hsl(var(--background)) 0%, hsl(var(--background)) 38%, hsl(var(--background) / 0.88) 42.5%, hsl(var(--background) / 0.56) 47.5%, hsl(var(--background) / 0.22) 52.5%, transparent 58%)",
                  "linear-gradient(180deg, hsl(var(--background) / 0.56) 0%, hsl(var(--background) / 0.14) 8%, transparent 15%)",
                ].join(", "),
                WebkitMaskImage:
                  "radial-gradient(56px 15px at calc(38% + 34px) calc(100% - 9px), rgba(0,0,0,0.22) 0%, rgba(0,0,0,0.55) 55%, #000 95%)",
                maskImage:
                  "radial-gradient(56px 15px at calc(38% + 34px) calc(100% - 9px), rgba(0,0,0,0.22) 0%, rgba(0,0,0,0.55) 55%, #000 95%)",
              }}
            />

            {/* Feathered Bottom Horizon Dissolve (Melts Map Into Band 2 Seamlessly, Keeps Map Attribution Crisp) */}
            <div
              aria-hidden="true"
              className="hidden lg:block absolute inset-y-0 right-0 left-[38%] z-10 pointer-events-none"
              style={{
                background:
                  "linear-gradient(180deg, transparent 70%, hsl(var(--background) / 0.14) 79%, hsl(var(--background) / 0.48) 88%, hsl(var(--background) / 0.86) 95%, hsl(var(--background)) 99.5%)",
                WebkitMaskImage:
                  "radial-gradient(68px 16px at 38px calc(100% - 9px), transparent 0%, transparent 45%, #000 94%), radial-gradient(385px 14px at calc(100% - 192px) calc(100% - 7px), transparent 0%, transparent 52%, #000 96%)",
                maskImage:
                  "radial-gradient(68px 16px at 38px calc(100% - 9px), transparent 0%, transparent 45%, #000 94%), radial-gradient(385px 14px at calc(100% - 192px) calc(100% - 7px), transparent 0%, transparent 52%, #000 96%)",
                WebkitMaskComposite: "source-in",
                maskComposite: "intersect",
              }}
            />

            {/* Foreground Editorial Statement & Preserved Three Primary Actions */}
            <div className="relative z-20 pointer-events-none lg:flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12 pt-[74px] pb-2 sm:pt-24 sm:pb-5 lg:pt-28 lg:pb-12 flex flex-col justify-between">
              <div className="max-w-lg xl:max-w-[590px] space-y-3 sm:space-y-4 lg:space-y-6 lg:my-auto pointer-events-auto">
                <div className="flex items-center gap-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  <span aria-hidden="true" className="h-px w-4 bg-blue-600/80 inline-block" />
                  <span>{t.home.hero.eyebrow}</span>
                </div>

                <h1
                  className={`font-semibold text-foreground max-w-lg xl:max-w-xl ${
                    locale === "en"
                      ? "text-[33px] sm:text-5xl xl:text-[62px] tracking-[-0.035em] leading-[1.03]"
                      : "text-[27px] sm:text-[42px] xl:text-[50px] tracking-normal leading-[1.24]"
                  }`}
                >
                  {t.home.hero.titleStart}{" "}
                  <span className="font-editorial italic font-normal text-foreground">
                    {t.home.hero.titleEmphasis}
                  </span>{" "}
                  <span className="block">{t.home.hero.titleEnd}</span>
                </h1>

                <p className="text-[14px] sm:text-base text-foreground/80 leading-[1.5] lg:leading-relaxed max-w-md">
                  {t.home.hero.subtitle}
                </p>

                {/* Three Preserved Primary Actions (Mobile 2-col crisp grid, Desktop inline wrap untouched) */}
                <div className="pt-0.5 sm:pt-2 grid grid-cols-2 lg:flex lg:flex-wrap items-center gap-2 sm:gap-2.5">
                  <Link
                    href="/citizen"
                    className="col-span-2 lg:col-span-1 inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-[13.5px] px-4.5 py-2.5 rounded-xl lg:rounded-lg shadow-[0_8px_22px_-6px_rgba(37,99,235,0.48)] transition-all active:scale-[0.98] group"
                  >
                    <CivicReportGlyph className="w-4 h-4 shrink-0" />
                    <span>{t.home.hero.ctaReport}</span>
                    <CivicArrowRightGlyph className="w-4 h-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
                  </Link>

                  <Link
                    href="/map"
                    className="inline-flex items-center justify-center gap-1.5 lg:gap-2 bg-card/95 hover:bg-muted text-foreground border border-border hover:border-foreground/40 font-medium text-[12.5px] sm:text-[13.5px] px-3 sm:px-4 py-2.5 rounded-xl lg:rounded-lg shadow-xs transition-all active:scale-[0.98]"
                  >
                    <CivicMapGlyph className="w-4 h-4 shrink-0 text-blue-600 dark:text-blue-400" />
                    <span className="truncate">{t.home.hero.ctaMap}</span>
                  </Link>

                  <Link
                    href="/mp"
                    className="inline-flex items-center justify-center gap-1.5 lg:gap-2 bg-card/95 hover:bg-muted text-foreground border border-border hover:border-foreground/40 font-medium text-[12.5px] sm:text-[13.5px] px-3 sm:px-4 py-2.5 rounded-xl lg:rounded-lg shadow-xs transition-all active:scale-[0.98]"
                  >
                    <CivicDashboardGlyph className="w-4 h-4 shrink-0 text-muted-foreground" />
                    <span className="truncate">{t.home.hero.ctaDashboard}</span>
                  </Link>
                </div>
              </div>

              {/* Grounded Bottom Telemetry Line */}
              <div className="pt-3 mt-2 lg:pt-6 lg:mt-6 w-full max-w-[560px] flex flex-wrap items-center justify-between gap-x-5 gap-y-2 text-[11px] sm:text-xs font-medium text-muted-foreground pointer-events-auto">
                <span className="tabular-nums tracking-wide">
                  {loading ? "—" : stats.totalRegistered} {t.home.hero.liveSignals} ·{" "}
                  {loading ? "—" : openCount} {t.home.hero.activeSignals} ·{" "}
                  {loading ? "—" : stats.resolvedCount} {t.home.section3.liveStatsResolvedSuffix} ·{" "}
                  {loading ? "—" : wardCount} {t.home.spotlight.metricWards}
                </span>
                <span className="hidden lg:inline">{t.home.hero.mapHint}</span>
              </div>
            </div>

            {/* Mobile / Tablet Framed Live Map Card Inside First Viewport (clears dock cleanly with zero Band-2 peek) */}
            <div className="lg:hidden relative px-4 pt-3 pb-24 sm:px-8 sm:pt-4 sm:pb-24">
              <div className="relative rounded-[20px] overflow-hidden border border-border/85 shadow-[0_20px_50px_-18px_rgba(15,23,42,0.48)]">
                <LiveHeroMap complaints={scopedComplaints} source={source} />
              </div>
            </div>
          </section>

          {/* ================================================================
              BAND 2 — CENTER-FOCUSED CITIZEN COMPLAINT CAROUSEL
             ================================================================ */}
          <motion.section
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.08 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="relative scroll-mt-24 pt-8 pb-12 sm:pt-12 sm:pb-18 lg:pt-16 lg:pb-24 overflow-hidden bg-background"
          >
            {/* Atmospheric Continuity Glow Gliding Cleanly From Hero Into Neighborhood Feed */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-60 bg-[radial-gradient(62%_82%_at_50%_0%,rgba(37,99,235,0.065),transparent_72%)] dark:bg-[radial-gradient(62%_82%_at_50%_0%,rgba(59,130,246,0.11),transparent_72%)]"
            />
            <CitizenComplaintCarousel complaints={scopedComplaints} />
          </motion.section>

          {/* ================================================================
              BAND 3 — ONE REPORT, FOLLOWED ALL THE WAY (SECTION 03)
             ================================================================ */}
          <section
            id="how-it-works"
            className="relative scroll-mt-24 bg-background"
          >
            <VoiceToVisibleAction complaints={scopedComplaints} />
          </section>

          {/* ================================================================
              BAND 4 — EDITORIAL CIVIC CLOSING BAND (BEFORE FOOTER)
             ================================================================ */}
          <CivicRenewalSignature />
        </main>

        {/* Continuous Soft Surface Footer */}
        <footer className="relative bg-gradient-to-b from-background via-muted/35 to-muted/70 dark:from-background dark:via-[#121214]/85 dark:to-[#121214] text-muted-foreground">
          <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 pt-9 pb-28 lg:py-10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
            <p className="font-medium tracking-wider uppercase text-muted-foreground">{t.common.madeForIndia}</p>
            <div className="flex flex-wrap items-center justify-center gap-6">
              <Link href="/citizen" className="hover:text-foreground transition-colors">
                {t.nav.reportIssue}
              </Link>
              <Link href="/map" className="hover:text-foreground transition-colors">
                {t.nav.publicMap}
              </Link>
              <Link href="/how-it-works" className="hover:text-foreground transition-colors">
                {t.nav.howItWorks}
              </Link>
              <Link href="/mp" className="hover:text-foreground transition-colors">
                {t.home.hero.ctaDashboard}
              </Link>
              <Link href="/gallery" className="hover:text-foreground transition-colors">
                {t.nav.gallery}
              </Link>
            </div>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}
