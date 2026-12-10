"use client";

import { useMemo } from "react";
import Image from "next/image";
import Link from "next/link";
import { Complaint, ComplaintCategory, ComplaintStatus } from "@/types";
import { useI18n } from "@/lib/i18n/I18nContext";
import { curateHomepageComplaints } from "./complaintPresentation";
import { getJanVoiceMarkerStyle } from "./LiveHeroMap";
import {
  CivicArrowRightGlyph,
  CivicDashboardGlyph,
  CivicPinGlyph,
  CivicReportGlyph,
  CivicVerifiedSeal,
} from "@/components/icons/CivicIcons";

function getSeverityBadgeClass(severity: string, status: ComplaintStatus): string {
  if (status === "resolved") {
    return "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25";
  }
  switch (severity) {
    case "critical":
      return "bg-red-500/12 text-red-700 dark:text-red-300 border-red-500/25";
    case "high":
      return "bg-orange-500/12 text-orange-700 dark:text-orange-300 border-orange-500/25";
    case "medium":
      return "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
}

export function VoiceToVisibleAction({ complaints }: { complaints: Complaint[] }) {
  const { t } = useI18n();
  const journey = t.home.howItWorks.journey;

  const curatedQueueRows = useMemo(
    () => curateHomepageComplaints(complaints, "all", t.common.ward, {}).slice(0, 3),
    [complaints, t.common.ward]
  );

  const lifecycleSteps: Array<{ key: ComplaintStatus; label: string }> = [
    { key: "reported", label: journey.statusReported },
    { key: "under_review", label: journey.statusReview },
    { key: "assigned", label: journey.statusAssigned },
    { key: "resolved", label: journey.statusResolved },
  ];

  return (
    <div className="space-y-16 lg:space-y-24">
      {/* Section Header */}
      <div className="max-w-3xl space-y-4">
        <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-muted-foreground">
          {t.home.howItWorks.eyebrow}
        </p>

        <h2 className="text-3xl sm:text-5xl lg:text-[52px] font-semibold tracking-[-0.032em] leading-[1.06] text-foreground">
          {t.home.howItWorks.titleStart}{" "}
          <span className="font-editorial italic font-normal text-blue-600 dark:text-blue-400">
            {t.home.howItWorks.titleEmphasis}
          </span>
        </h2>

        <p className="text-sm sm:text-base text-muted-foreground leading-relaxed max-w-2xl">
          {t.home.howItWorks.subtitle}
        </p>
      </div>

      {/* Continuous Three-Stage Editorial Chronicle (Always Visible, Zero Tab Clicks Required) */}
      <div className="divide-y divide-border/80 border-t border-border/80">
        {/* ================================================================
            STAGE 01 — REPORT (/citizen/new)
           ================================================================ */}
        <article className="py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-center">
          {/* Editorial Narrative */}
          <div className="lg:col-span-5 space-y-5">
            <div className="inline-flex items-center gap-2.5 text-xs font-mono uppercase tracking-[0.18em] text-blue-600 dark:text-blue-400 font-semibold">
              <span>01</span>
              <span className="text-border" aria-hidden="true">
                /
              </span>
              <span>{journey.stepReportLabel}</span>
            </div>

            <h3 className="text-2xl sm:text-3xl font-semibold tracking-[-0.025em] leading-[1.15] text-foreground">
              {journey.stepReportTitle}
            </h3>

            <p className="text-sm sm:text-[15px] text-foreground/78 leading-relaxed">
              {journey.stepReportDesc}
            </p>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium text-muted-foreground pt-1">
              <span>{journey.modeVoice}</span>
              <span aria-hidden="true">·</span>
              <span>{journey.modePhoto}</span>
              <span aria-hidden="true">·</span>
              <span>{journey.modeText}</span>
              <span aria-hidden="true">·</span>
              <span>{t.common.ward}</span>
            </div>

            <div className="pt-2">
              <Link
                href="/citizen/new"
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold px-4.5 py-2.5 shadow-[0_8px_20px_-6px_rgba(37,99,235,0.4)] transition-colors"
              >
                <CivicReportGlyph className="w-4 h-4" />
                <span>{journey.openReporterCta}</span>
                <CivicArrowRightGlyph className="w-4 h-4" />
              </Link>
            </div>
          </div>

          {/* Authentic Product Preview Modeled on /citizen/new */}
          <div className="lg:col-span-7">
            <div className="rounded-2xl border border-border bg-card shadow-[0_14px_38px_-20px_rgba(15,23,42,0.16)] dark:shadow-[0_18px_42px_-20px_rgba(0,0,0,0.65)] overflow-hidden">
              <div className="px-5 py-3 bg-muted/45 border-b border-border flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-foreground">
                  {t.citizen.newForm.title}
                </span>
                <span className="font-mono text-[10px] text-muted-foreground">
                  {journey.illustrativeFormTag}
                </span>
              </div>

              <div className="p-5 sm:p-6 space-y-5">
                {/* Field 1: Description */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-foreground">
                      {journey.whatIsIssueLabel}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      తెలుగు / {journey.modeVoice} &amp; {journey.modeText}
                    </span>
                  </div>
                  <div className="rounded-xl border border-border bg-background p-4 space-y-2">
                    <p className="text-sm sm:text-[15px] font-medium text-foreground leading-relaxed">
                      &ldquo;{journey.voiceSampleQuoteTe}&rdquo;
                    </p>
                    <p className="text-xs text-muted-foreground leading-relaxed border-t border-border/70 pt-2">
                      {journey.voiceSampleQuoteEn}
                    </p>
                  </div>
                </div>

                {/* Field 2 & 3: Ward Location & Street Photo */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-stretch">
                  <div className="sm:col-span-7 rounded-xl border border-border bg-background p-4 flex flex-col justify-between gap-3">
                    <span className="text-xs font-semibold text-foreground">
                      {journey.locationTagLabel}
                    </span>
                    <div className="space-y-1.5">
                      <div className="flex items-start gap-2 text-sm text-foreground font-medium">
                        <CivicPinGlyph className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                        <span>{journey.photoGpsTag}</span>
                      </div>
                      <p className="text-xs text-muted-foreground pl-6">
                        {t.citizen.newForm.wardLabel} · 18
                      </p>
                    </div>
                  </div>

                  <div className="sm:col-span-5 rounded-xl border border-border bg-background overflow-hidden flex flex-col">
                    <div className="relative h-28 sm:h-full min-h-[112px] w-full bg-muted">
                      <Image
                        src="/category-art/water.jpg"
                        alt={journey.attachedPhotoLabel}
                        fill
                        sizes="(max-width: 640px) 100vw, 240px"
                        className="object-cover"
                      />
                    </div>
                    <div className="px-3 py-1.5 border-t border-border bg-muted/35 text-[11px] font-medium text-muted-foreground">
                      {journey.attachedPhotoLabel}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </article>

        {/* ================================================================
            STAGE 02 — AI TRIAGE (Unstructured Note -> Structured Record)
           ================================================================ */}
        <article className="py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-center">
          {/* Editorial Narrative (Second on desktop for alternating cadence, First on mobile) */}
          <div className="lg:col-span-5 lg:order-2 space-y-5">
            <div className="inline-flex items-center gap-2.5 text-xs font-mono uppercase tracking-[0.18em] text-blue-600 dark:text-blue-400 font-semibold">
              <span>02</span>
              <span className="text-border" aria-hidden="true">
                /
              </span>
              <span>{journey.stepUnderstandLabel}</span>
            </div>

            <h3 className="text-2xl sm:text-3xl font-semibold tracking-[-0.025em] leading-[1.15] text-foreground">
              {journey.stepUnderstandTitle}
            </h3>

            <p className="text-sm sm:text-[15px] text-foreground/78 leading-relaxed">
              {journey.stepUnderstandDesc}
            </p>

            <p className="text-xs text-muted-foreground leading-relaxed border-l-2 border-blue-600/40 pl-3">
              {journey.triageNote}
            </p>
          </div>

          {/* Real Translation & Structured Schema Extraction Illustration */}
          <div className="lg:col-span-7 lg:order-1">
            <div className="rounded-2xl border border-border bg-card shadow-[0_14px_38px_-20px_rgba(15,23,42,0.16)] dark:shadow-[0_18px_42px_-20px_rgba(0,0,0,0.65)] p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border text-xs">
                <span className="font-semibold text-foreground">
                  {journey.rawInputHeading} → {journey.structuredOutputHeading}
                </span>
                <span className="font-mono text-[10px] text-muted-foreground">
                  {t.home.proof.illustrativeBadge}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
                {/* Original Unstructured Citizen Input */}
                <div className="md:col-span-5 rounded-xl border border-border bg-muted/40 p-4 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <span className="inline-block text-[11px] font-medium text-muted-foreground">
                      {journey.rawInputHeading}
                    </span>
                    <p className="text-sm text-foreground leading-relaxed">
                      &ldquo;{journey.voiceSampleQuoteTe}&rdquo;
                    </p>
                  </div>
                  <div className="pt-2 border-t border-border/70 text-xs text-muted-foreground">
                    {journey.photoGpsTag}
                  </div>
                </div>

                {/* Directional Connector */}
                <div
                  aria-hidden="true"
                  className="md:col-span-1 flex items-center justify-center py-1"
                >
                  <CivicArrowRightGlyph className="w-4 h-4 text-blue-600 dark:text-blue-400 rotate-90 md:rotate-0" />
                </div>

                {/* Structured Platform Record Matching Complaint & AIAnalysis Schema */}
                <div className="md:col-span-6 rounded-xl border border-blue-600/25 dark:border-blue-400/25 bg-background p-4 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                      {journey.structuredOutputHeading}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold border bg-orange-500/12 text-orange-700 dark:text-orange-300 border-orange-500/25">
                      {t.severityLabels.high}
                    </span>
                  </div>

                  <dl className="space-y-2.5 text-xs">
                    <div className="flex items-baseline justify-between gap-3 border-b border-border/60 pb-2">
                      <dt className="text-muted-foreground shrink-0">
                        {journey.triageCategoryLabel}
                      </dt>
                      <dd className="font-semibold text-foreground text-right">
                        {t.categoryLabels.water}
                      </dd>
                    </div>
                    <div className="flex items-baseline justify-between gap-3 border-b border-border/60 pb-2">
                      <dt className="text-muted-foreground shrink-0">
                        {journey.triageLocationLabel}
                      </dt>
                      <dd className="font-medium text-foreground text-right">
                        {journey.photoGpsTag}
                      </dd>
                    </div>
                    <div className="space-y-1">
                      <dt className="text-muted-foreground">
                        {journey.triageSummaryLabel}
                      </dt>
                      <dd className="text-sm font-medium text-foreground leading-snug">
                        {journey.voiceSampleQuoteEn}
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>
            </div>
          </div>
        </article>

        {/* ================================================================
            STAGE 03 — ACTION (Authority Review Queue /mp/issues)
           ================================================================ */}
        <article className="pt-12 lg:pt-16 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-center">
          {/* Editorial Narrative & Primary/Secondary CTAs */}
          <div className="lg:col-span-5 space-y-5">
            <div className="inline-flex items-center gap-2.5 text-xs font-mono uppercase tracking-[0.18em] text-blue-600 dark:text-blue-400 font-semibold">
              <span>03</span>
              <span className="text-border" aria-hidden="true">
                /
              </span>
              <span>{journey.stepActionLabel}</span>
            </div>

            <h3 className="text-2xl sm:text-3xl font-semibold tracking-[-0.025em] leading-[1.15] text-foreground">
              {journey.stepActionTitle}
            </h3>

            <p className="text-sm sm:text-[15px] text-foreground/78 leading-relaxed">
              {journey.stepActionDesc}
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <Link
                href="/mp"
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold px-4.5 py-2.5 shadow-[0_8px_20px_-6px_rgba(37,99,235,0.4)] transition-colors"
              >
                <CivicDashboardGlyph className="w-4 h-4" />
                <span>{journey.openDashboardCta}</span>
                <CivicArrowRightGlyph className="w-4 h-4" />
              </Link>

              <Link
                href="/how-it-works"
                className="inline-flex items-center gap-2 rounded-lg border border-border bg-card hover:bg-muted text-foreground text-sm font-medium px-4 py-2.5 transition-colors"
              >
                <span>{journey.howItWorksCta}</span>
              </Link>
            </div>
          </div>

          {/* Authentic Product Workspace View Modeled on /mp/issues */}
          <div className="lg:col-span-7">
            <div className="rounded-2xl border border-border bg-card shadow-[0_14px_38px_-20px_rgba(15,23,42,0.16)] dark:shadow-[0_18px_42px_-20px_rgba(0,0,0,0.65)] overflow-hidden">
              <div className="px-5 py-3 bg-muted/45 border-b border-border flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-foreground">
                  {journey.queueLabel}
                </span>
                <span className="font-mono text-[10px] text-muted-foreground">
                  {journey.queueHeading}
                </span>
              </div>

              {/* Clean Curated Issue Rows */}
              <div className="divide-y divide-border/75">
                {curatedQueueRows.map((row) => {
                  const { complaint, id, cleanTitle, cleanLocality } = row;
                  const marker = getJanVoiceMarkerStyle(
                    complaint.priorityScore,
                    complaint.status
                  );
                  const statusLabel =
                    t.statusLabels[complaint.status] ||
                    String(complaint.status || "").replace("_", " ");
                  const sevLabel =
                    complaint.status === "resolved"
                      ? t.statusLabels.resolved
                      : t.severityLabels[complaint.severity] || complaint.severity;
                  const catLabel =
                    t.categoryLabels[complaint.category as ComplaintCategory] ||
                    complaint.category;

                  return (
                    <div
                      key={id}
                      className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: marker.bg }}
                            aria-hidden="true"
                          />
                          <p className="text-sm font-semibold text-foreground truncate">
                            {cleanTitle}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground pl-4">
                          <span>{catLabel}</span>
                          {cleanLocality && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{cleanLocality}</span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 pl-4 sm:pl-0 shrink-0">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${getSeverityBadgeClass(
                            complaint.severity,
                            complaint.status
                          )}`}
                        >
                          {complaint.status === "resolved" && (
                            <CivicVerifiedSeal className="w-3 h-3" />
                          )}
                          <span>{sevLabel}</span>
                        </span>

                        {complaint.status !== "resolved" && (
                          <span className="text-[11px] font-medium text-muted-foreground">
                            {statusLabel}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Grounded Public Status Lifecycle Bar */}
              <div className="px-5 py-4 bg-muted/35 border-t border-border space-y-2.5">
                <div className="flex items-center justify-between text-[11px] font-medium text-muted-foreground">
                  <span>{journey.statusPipelineLabel}</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {lifecycleSteps.map((step, index) => (
                    <div
                      key={step.key}
                      className="flex items-center gap-2 rounded-lg border border-border/80 bg-background px-3 py-2 text-xs font-medium text-foreground"
                    >
                      <span className="font-mono text-[10px] text-blue-600 dark:text-blue-400">
                        0{index + 1}
                      </span>
                      <span className="truncate">{step.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </article>
      </div>
    </div>
  );
}
