"use client";

import { useEffect } from "react";
import Link from "next/link";
import { motion, MotionConfig } from "framer-motion";
import { useLiveComplaints } from "@/lib/hooks/useLiveComplaints";
import { useI18n } from "@/lib/i18n/I18nContext";
import { prewarmLivingCityStory } from "@/components/how-it-works/living-city/livingCityPreload";
import { HomeNav } from "./HomeNav";
import { LiveHeroMap } from "./LiveHeroMap";
import { CitizenComplaintCarousel } from "./CitizenComplaintCarousel";
import { VoiceToVisibleAction } from "./VoiceToVisibleAction";
import { BeforeAfterEvidence } from "./BeforeAfterEvidence";
import { CivicRenewalSignature } from "./signature/CivicRenewalSignature";
import {
  CivicArrowRightGlyph,
  CivicDashboardGlyph,
  CivicMapGlyph,
  CivicReportGlyph,
} from "@/components/icons/CivicIcons";

export function HomeLanding() {
  const { complaints, source } = useLiveComplaints();
  const { t } = useI18n();

  const openCount = complaints.filter((c) => c.status !== "resolved").length;
  const wardCount = new Set(complaints.map((c) => c.location?.ward).filter(Boolean)).size;

  useEffect(() => {
    const id = window.setTimeout(() => prewarmLivingCityStory(), 1200);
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
          <section className="relative min-h-[100svh] lg:h-[100svh] lg:min-h-[680px] border-b border-border overflow-hidden bg-background flex flex-col">
            {/* Desktop Full-Bleed Live Map Layer */}
            <div className="hidden lg:block absolute inset-0 z-0">
              <LiveHeroMap complaints={complaints} source={source} fullBleed />
            </div>

            {/* Feathered Multi-Stop Edge Merge (Zero Hard Dividing Border) */}
            <div
              aria-hidden="true"
              className="hidden lg:block absolute inset-0 z-10 pointer-events-none"
              style={{
                background: [
                  "linear-gradient(90deg, hsl(var(--background)) 0%, hsl(var(--background)) 26%, hsl(var(--background) / 0.94) 37%, hsl(var(--background) / 0.54) 49%, hsl(var(--background) / 0.12) 61%, transparent 73%)",
                  "linear-gradient(180deg, hsl(var(--background) / 0.58) 0%, transparent 13%, transparent 86%, hsl(var(--background) / 0.72) 100%)",
                ].join(", "),
              }}
            />

            {/* Foreground Editorial Statement & Preserved Three Primary Actions */}
            <div className="relative z-20 pointer-events-none flex-1 w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 pt-24 pb-8 lg:pt-28 lg:pb-12 flex flex-col justify-between">
              <div className="max-w-xl xl:max-w-[610px] space-y-6 my-auto pointer-events-auto">
                <div className="flex items-center gap-2.5 text-[11px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
                  <span className="h-1.5 w-1.5 rounded-full bg-blue-600 inline-block" />
                  <span>{t.home.hero.eyebrow}</span>
                </div>

                <h1 className="text-4xl sm:text-5xl xl:text-[62px] font-semibold tracking-[-0.035em] leading-[1.03] text-foreground max-w-lg xl:max-w-xl">
                  {t.home.hero.titleStart}{" "}
                  <span className="font-editorial italic font-normal text-foreground">
                    {t.home.hero.titleEmphasis}
                  </span>{" "}
                  <span className="block">{t.home.hero.titleEnd}</span>
                </h1>

                <p className="text-base text-foreground/80 leading-relaxed max-w-md">
                  {t.home.hero.subtitle}
                </p>

                {/* Three Preserved Primary Actions */}
                <div className="pt-2 flex flex-wrap items-center gap-2.5">
                  <Link
                    href="/citizen"
                    className="inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-[13.5px] px-4.5 py-2.5 rounded-lg shadow-[0_8px_22px_-6px_rgba(37,99,235,0.48)] transition-all group"
                  >
                    <CivicReportGlyph className="w-4 h-4" />
                    <span>{t.home.hero.ctaReport}</span>
                    <CivicArrowRightGlyph className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                  </Link>

                  <Link
                    href="/map"
                    className="inline-flex items-center justify-center gap-2 bg-card/95 hover:bg-muted text-foreground border border-border hover:border-foreground/40 font-medium text-[13.5px] px-4 py-2.5 rounded-lg shadow-xs transition-all"
                  >
                    <CivicMapGlyph className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span>{t.home.hero.ctaMap}</span>
                  </Link>

                  <Link
                    href="/mp"
                    className="inline-flex items-center justify-center gap-2 bg-card/95 hover:bg-muted text-foreground border border-border hover:border-foreground/40 font-medium text-[13.5px] px-4 py-2.5 rounded-lg shadow-xs transition-all"
                  >
                    <CivicDashboardGlyph className="w-4 h-4 text-muted-foreground" />
                    <span>{t.home.hero.ctaDashboard}</span>
                  </Link>
                </div>
              </div>

              {/* Grounded Bottom Telemetry Line */}
              <div className="pt-8 mt-8 max-w-md flex flex-wrap items-center justify-between gap-4 text-xs font-mono text-muted-foreground pointer-events-auto">
                <span className="tabular-nums">
                  {openCount} {t.home.hero.activeSignals.toUpperCase()} · {wardCount}{" "}
                  {t.home.spotlight.metricWards.toUpperCase()}
                </span>
                <span className="hidden lg:inline">{t.home.hero.mapHint}</span>
              </div>
            </div>

            {/* Mobile / Tablet Live Map Canvas with Soft Top Edge Blend */}
            <div className="lg:hidden relative">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 inset-x-0 h-10 z-10"
                style={{
                  background: "linear-gradient(180deg, hsl(var(--background)) 0%, transparent 100%)",
                }}
              />
              <LiveHeroMap complaints={complaints} source={source} />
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
            className="relative scroll-mt-24 pt-28 pb-20 lg:pt-32 lg:pb-28 border-b border-border overflow-hidden bg-background"
          >
            {/* Shared Architectural Thread Connecting Hero -> Feed -> Workflow */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 h-9 w-px bg-gradient-to-b from-blue-600/50 to-transparent"
            />
            <CitizenComplaintCarousel complaints={complaints} />
          </motion.section>

          {/* ================================================================
              BAND 3 — FROM VOICE TO VISIBLE PUBLIC ACTION
             ================================================================ */}
          <motion.section
            id="how-it-works"
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.06 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="relative scroll-mt-24 py-24 lg:py-28 bg-muted/25 dark:bg-muted/15 border-b border-border"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 h-9 w-px bg-gradient-to-b from-blue-600/45 to-transparent"
            />
            <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12">
              <VoiceToVisibleAction complaints={complaints} />
            </div>
          </motion.section>

          {/* ================================================================
              BAND 4 — ILLUSTRATIVE BEFORE & AFTER STREET DOCUMENTATION
             ================================================================ */}
          <motion.section
            id="evidence"
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.08 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="relative scroll-mt-24 py-20 lg:py-24 bg-background border-b border-border"
          >
            <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12">
              <BeforeAfterEvidence />
            </div>
          </motion.section>

          {/* ================================================================
              BAND 5 — EDITORIAL CIVIC CLOSING BAND (BEFORE FOOTER)
             ================================================================ */}
          <CivicRenewalSignature />
        </main>

        {/* Crisp Architectural Footer */}
        <footer className="bg-[#0B111E] dark:bg-card/85 border-t border-slate-800 dark:border-border text-slate-300 dark:text-muted-foreground">
          <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 py-9 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
            <p className="font-mono tracking-wider uppercase text-slate-400 dark:text-muted-foreground">{t.common.madeForIndia}</p>
            <div className="flex flex-wrap items-center justify-center gap-6">
              <Link href="/citizen" className="hover:text-white dark:hover:text-foreground transition-colors">
                {t.nav.reportIssue}
              </Link>
              <Link href="/map" className="hover:text-white dark:hover:text-foreground transition-colors">
                {t.nav.publicMap}
              </Link>
              <Link href="/how-it-works" className="hover:text-white dark:hover:text-foreground transition-colors">
                {t.nav.howItWorks}
              </Link>
              <Link href="/mp" className="hover:text-white dark:hover:text-foreground transition-colors">
                {t.home.hero.ctaDashboard}
              </Link>
              <Link href="/gallery" className="hover:text-white dark:hover:text-foreground transition-colors">
                {t.nav.gallery}
              </Link>
            </div>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}
