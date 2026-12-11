"use client";

import type { RefObject } from "react";
import { ComplaintCategory, ComplaintSeverity, ComplaintStatus } from "@/types";
import { useI18n } from "@/lib/i18n/I18nContext";
import type { Section3StoryData } from "./section3StoryData";

export interface Section3CardRefs {
  cardContainerRef: RefObject<HTMLDivElement | null>;
  cardProgressRef: RefObject<HTMLDivElement | null>;
  tagSpokenRef: RefObject<HTMLSpanElement | null>;
  tagUnderstoodRef: RefObject<HTMLDivElement | null>;
  tagResolvedRef: RefObject<HTMLSpanElement | null>;
  locationChipRef: RefObject<HTMLSpanElement | null>;
  stage1BodyRef: RefObject<HTMLDivElement | null>;
  stage2BodyRef: RefObject<HTMLDivElement | null>;
  rankNoteRef: RefObject<HTMLDivElement | null>;
  scoreValueRef: RefObject<HTMLSpanElement | null>;
  rankedPanelRef: RefObject<HTMLDivElement | null>;
  stage4BodyRef: RefObject<HTMLDivElement | null>;
  lifecycleBarRef: RefObject<HTMLDivElement | null>;
  lifecycleNodesRef: RefObject<Array<HTMLDivElement | null>>;
}

interface Section3NarrativeCardProps {
  story: Section3StoryData;
  /** Pass staticStage (1..4) for non-pinned mobile/tablet/reduced-motion layout */
  staticStage?: 1 | 2 | 3 | 4;
  cardRefs?: Section3CardRefs;
}

const STATIC_WAVEFORM_BARS = [
  14, 24, 18, 32, 40, 26, 44, 30, 20, 36, 42, 28, 18, 30, 22, 14,
];

function getSeverityBadgeStyles(severity: ComplaintSeverity): string {
  switch (severity) {
    case "critical":
      return "bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/25";
    case "high":
      return "bg-orange-500/10 text-orange-700 dark:text-orange-300 border-orange-500/25";
    case "medium":
      return "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
}

function getSeverityAccentHex(severity: ComplaintSeverity): string {
  switch (severity) {
    case "critical":
      return "#DC2626";
    case "high":
      return "#EA580C";
    case "medium":
      return "#D97706";
    default:
      return "#64748B";
  }
}

function formatShortStatus(
  status: ComplaintStatus,
  labels: Record<string, string>
): string {
  return labels[status] || status.replace("_", " ");
}

export function Section3NarrativeCard({
  story,
  staticStage,
  cardRefs,
}: Section3NarrativeCardProps) {
  const { t } = useI18n();
  const s3 = t.home.section3;

  const isStatic = staticStage !== undefined;
  const { primary, rankedList, lifecycleMaxIndex, resolutionMessage } = story;
  const teluguWords = primary.teTranscript.split(" ");

  const catLabel =
    t.categoryLabels[primary.category as ComplaintCategory] || primary.category;
  const sevLabel =
    t.severityLabels[primary.severity] || primary.severity;

  const lifecycleSteps: Array<{ key: ComplaintStatus; label: string }> = [
    { key: "reported", label: t.statusLabels.reported },
    { key: "under_review", label: t.statusLabels.under_review },
    { key: "assigned", label: t.statusLabels.assigned },
    { key: "resolved", label: t.statusLabels.resolved },
  ];

  // Static visibility flags for Mobile / Tablet / Reduced Motion
  const showSpoken = !isStatic || staticStage === 1;
  const showUnderstood = !isStatic || staticStage === 2 || staticStage === 3;
  const showRankedRows = !isStatic || staticStage === 3;
  const showFixed = !isStatic || staticStage === 4;

  const staticProgressScale =
    staticStage === 1
      ? 0.25
      : staticStage === 2
      ? 0.5
      : staticStage === 3
      ? 0.75
      : staticStage === 4
      ? 1
      : 0.25;

  const companionRows = rankedList.slice(1, 3);
  const categoryBackdropPath = `/category-art/${primary.category || "other"}.jpg`;
  const thumbSrc = primary.citizenPhotoUrl || categoryBackdropPath;

  return (
    <div className="w-full max-w-[540px] mx-auto relative">
      {/* ONE Unified Editorial Product Ledger Card */}
      <div
        ref={cardRefs?.cardContainerRef}
        className="relative z-20 rounded-2xl bg-card text-card-foreground border border-border shadow-[0_24px_56px_-28px_rgba(0,0,0,0.22)] dark:shadow-[0_28px_68px_-28px_rgba(0,0,0,0.72)] overflow-hidden will-change-transform"
      >
        {/* Top Precision Progression Bar */}
        <div className="h-[3px] w-full bg-muted overflow-hidden" aria-hidden="true">
          <div
            ref={cardRefs?.cardProgressRef}
            className="h-full bg-blue-600 origin-left"
            style={
              isStatic ? { transform: `scaleX(${staticProgressScale})` } : undefined
            }
          />
        </div>

        {/* Persistent Document Header Bar */}
        <div className="px-4 sm:px-7 py-3.5 sm:py-4 border-b border-border flex flex-wrap items-center justify-between gap-2 bg-muted/35">
          <div className="min-w-0 flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-blue-600 shrink-0" aria-hidden="true" />
            <span className="font-mono text-[11px] font-semibold tracking-wider text-muted-foreground shrink-0">
              {primary.refCode}
            </span>
            <span
              ref={cardRefs?.locationChipRef}
              className="text-xs font-medium text-foreground/80 truncate flex items-center gap-2"
              style={
                isStatic && staticStage === 1
                  ? { opacity: 0, width: 0, overflow: "hidden" }
                  : undefined
              }
            >
              <span className="text-border" aria-hidden="true">
                ·
              </span>
              <span className="truncate">{primary.locationLabel}</span>
            </span>
          </div>

          {/* Right Context Badge Slot */}
          <div className="relative h-7 flex items-center justify-end shrink-0">
            {showSpoken && (
              <span
                ref={cardRefs?.tagSpokenRef}
                className="inline-flex items-center rounded-full border border-blue-600/25 bg-blue-600/10 px-2.5 py-0.5 text-[11px] font-medium text-blue-700 dark:text-blue-300 whitespace-nowrap"
                style={isStatic ? { opacity: staticStage === 1 ? 1 : 0 } : undefined}
              >
                {s3.spokenCardMode}
              </span>
            )}

            {showUnderstood && (
              <div
                ref={cardRefs?.tagUnderstoodRef}
                className={`flex items-center gap-1.5 ${
                  !isStatic ? "absolute right-0" : ""
                }`}
              >
                <span className="rounded-full border border-border bg-background px-2.5 py-0.5 text-[11px] font-medium text-foreground whitespace-nowrap">
                  {catLabel}
                </span>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${getSeverityBadgeStyles(
                    primary.severity
                  )}`}
                >
                  {sevLabel}
                </span>
              </div>
            )}

            {showFixed && (
              <span
                ref={cardRefs?.tagResolvedRef}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                  !isStatic ? "absolute right-0" : ""
                } ${
                  primary.status === "resolved"
                    ? "bg-emerald-600 text-white"
                    : "bg-blue-600 text-white"
                }`}
              >
                {formatShortStatus(primary.status, t.statusLabels)}
              </span>
            )}
          </div>
        </div>

        {/* Morphing Card Body Area */}
        <div
          className={`relative p-4 sm:p-6 ${
            !isStatic ? "min-h-[290px] sm:min-h-[312px]" : ""
          }`}
        >
          {/* ── STAGE 01 CONTENT: SPOKEN / VOICE TRANSCRIPTION ──────────── */}
          {showSpoken && (
            <div
              ref={cardRefs?.stage1BodyRef}
              className="space-y-4"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  {s3.spokenCardInputLabel}
                </span>

                {/* Clean Static Waveform Envelope */}
                <div className="flex items-center gap-[3px] h-5" aria-hidden="true">
                  {STATIC_WAVEFORM_BARS.map((h, i) => (
                    <span
                      key={i}
                      className="w-[2.5px] rounded-full bg-blue-600 dark:bg-blue-400"
                      style={{
                        height: `${Math.round((h / 44) * 18)}px`,
                        opacity: i % 3 === 0 ? 0.85 : 0.32,
                      }}
                    />
                  ))}
                </div>
              </div>

              <div className="rounded-xl bg-muted/40 border border-border/80 p-4 sm:p-5 space-y-3">
                <p
                  lang="te"
                  className="text-[19px] sm:text-[21px] font-medium leading-[1.6] text-foreground"
                >
                  {teluguWords.map((word, idx) => (
                    <span
                      key={idx}
                      data-te-word
                      className="inline-block mr-[0.28em]"
                    >
                      {word}
                    </span>
                  ))}
                </p>

                <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed border-t border-border/75 pt-2.5">
                  &ldquo;{primary.translatedSummary}&rdquo;
                </p>
              </div>

              {/* Documentary Context Strip Connecting Section 02 Imagery */}
              <div className="flex items-center gap-3 rounded-xl border border-border/80 bg-muted/25 p-2.5">
                <div className="relative h-12 w-16 shrink-0 overflow-hidden rounded-lg border border-border/70 bg-muted">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={thumbSrc}
                    alt={primary.translatedSummary}
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold text-foreground truncate">
                    {primary.citizenPhotoUrl ? "Attached Field Photo" : `${catLabel} Context`}
                  </p>
                  <p className="text-[11px] text-muted-foreground truncate">
                    {primary.locationLabel}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* ── STAGE 02 / 03 CONTENT: UNDERSTOOD + PRIORITY READOUT ──── */}
          {showUnderstood && (
            <div
              ref={cardRefs?.stage2BodyRef}
              className={!isStatic ? "absolute inset-5 sm:inset-6 flex flex-col justify-between gap-4" : "space-y-5"}
            >
              {/* Preserved Citizen Words at Top */}
              <div className="border-l-2 border-blue-600 pl-3.5 space-y-1">
                <p
                  lang="te"
                  className="text-xs font-medium text-muted-foreground line-clamp-1"
                >
                  {primary.teTranscript}
                </p>
                <p className="text-[15px] font-semibold text-foreground leading-snug">
                  {primary.translatedSummary}
                </p>
              </div>

              {/* Structured Triage Details + Prominent Tabular Priority Score */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-end pt-3 border-t border-border/80">
                <dl className="sm:col-span-7 space-y-2.5 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-muted-foreground text-xs">{t.common.category}</dt>
                    <dd className="font-semibold text-foreground">{catLabel}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-muted-foreground text-xs">{t.common.location}</dt>
                    <dd className="font-medium text-foreground/85 text-right">
                      {primary.locationLabel}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-muted-foreground text-xs">{s3.severityLabel}</dt>
                    <dd>
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getSeverityBadgeStyles(
                          primary.severity
                        )}`}
                      >
                        {sevLabel}
                      </span>
                    </dd>
                  </div>
                </dl>

                {primary.priorityScore !== null ? (
                  <div className="sm:col-span-5 sm:text-right border-t sm:border-t-0 sm:border-l border-border/80 pt-3 sm:pt-0 sm:pl-5">
                    <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground mb-1">
                      {s3.priorityScoreLabel}
                    </div>
                    <div className="flex sm:justify-end items-baseline gap-1.5">
                      <span
                        ref={cardRefs?.scoreValueRef}
                        className="font-serif text-[64px] sm:text-[84px] leading-[0.88] font-semibold tracking-[-0.045em] tabular-nums"
                        style={{ color: getSeverityAccentHex(primary.severity) }}
                      >
                        {isStatic ? primary.priorityScore : 0}
                      </span>
                      <span className="text-xs font-mono font-medium text-muted-foreground tabular-nums">
                        / 100
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="sm:col-span-5 text-xs text-muted-foreground border-t sm:border-t-0 sm:border-l border-border/80 pt-3 sm:pt-0 sm:pl-5">
                    {s3.severityLabel}: <strong className="text-foreground">{sevLabel}</strong>
                  </div>
                )}
              </div>

              {(isStatic ? staticStage === 3 : true) && (
                <div
                  ref={cardRefs?.rankNoteRef}
                  className="pt-2.5 border-t border-border/80 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="font-semibold text-blue-600 dark:text-blue-400">
                    #1 · {s3.primaryRankBadge}
                  </span>
                  <span className="text-muted-foreground">{s3.potentialMatchBadge}</span>
                </div>
              )}
            </div>
          )}

          {/* ── STAGE 04 CONTENT: FIXED, AND TOLD ─────────────────────── */}
          {showFixed && (
            <div
              ref={cardRefs?.stage4BodyRef}
              className={!isStatic ? "absolute inset-5 sm:inset-6 flex flex-col justify-between gap-4" : "space-y-5"}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                  <span>{s3.currentStatusLabel}</span>
                  <span className="font-mono text-[11px]">
                    {primary.refCode}
                  </span>
                </div>

                <div className="pt-1 pb-1">
                  <div className="relative h-[3px] w-full bg-muted rounded-full overflow-hidden">
                    <div
                      ref={cardRefs?.lifecycleBarRef}
                      className="h-full bg-emerald-600 origin-left rounded-full"
                      style={
                        isStatic
                          ? { transform: `scaleX(${(lifecycleMaxIndex + 1) / 4})` }
                          : undefined
                      }
                    />
                  </div>

                  <div className="mt-3 grid grid-cols-4 gap-2">
                    {lifecycleSteps.map((step, i) => {
                      const active = i <= lifecycleMaxIndex;
                      const finalGreen = active && i === 3 && lifecycleMaxIndex === 3;
                      return (
                        <div
                          key={step.key}
                          ref={(el) => {
                            if (cardRefs?.lifecycleNodesRef.current) {
                              cardRefs.lifecycleNodesRef.current[i] = el;
                            }
                          }}
                          className={`flex flex-col items-start gap-1 ${
                            active ? "opacity-100" : "opacity-45"
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full ${
                              finalGreen
                                ? "bg-emerald-600"
                                : active
                                ? "bg-blue-600"
                                : "bg-muted-foreground/30"
                            }`}
                          />
                          <span
                            className={`text-[11px] leading-tight font-medium ${
                              finalGreen
                                ? "text-emerald-700 dark:text-emerald-400 font-semibold"
                                : "text-foreground/85"
                            }`}
                          >
                            {step.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Citizen-Facing Update Message */}
              <div
                className={`rounded-xl border p-4 space-y-1.5 ${
                  primary.status === "resolved"
                    ? "bg-emerald-500/10 border-emerald-500/25"
                    : "bg-muted/40 border-border"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-xs font-semibold ${
                      primary.status === "resolved"
                        ? "text-emerald-700 dark:text-emerald-400"
                        : "text-foreground"
                    }`}
                  >
                    {s3.resolvedUpdateTitle}
                  </span>
                  <span className="text-[11px] font-medium text-muted-foreground">
                    {primary.locationLabel}
                  </span>
                </div>
                <p className="text-sm text-foreground/90 leading-relaxed">
                  {resolutionMessage}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── STAGE 03 COMPACT RANKED QUEUE COMPANION ROWS (Max 3 total incl. Hero Card) ── */}
      {showRankedRows && companionRows.length > 0 && (
        <div
          ref={cardRefs?.rankedPanelRef}
          className={!isStatic ? "mt-2.5 space-y-2 relative z-10" : "mt-3 space-y-2"}
        >
          {companionRows.map((row, i) => {
            const rCat =
              t.categoryLabels[row.category as ComplaintCategory] || row.category;
            return (
              <div
                key={row.id}
                className="rounded-xl bg-popover text-popover-foreground border border-border/90 shadow-sm px-4 py-3 flex items-center justify-between gap-4"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span className="font-mono font-semibold text-foreground/70">
                      #{i + 2}
                    </span>
                    <span>{rCat}</span>
                    {row.address && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{row.address}</span>
                      </>
                    )}
                  </div>
                  <p className="text-sm font-medium text-foreground truncate">
                    {row.title}
                  </p>
                  {row.relationNote === "potentialMatch" && (
                    <span className="inline-block text-[11px] font-medium text-blue-600 dark:text-blue-400">
                      {s3.potentialMatchBadge}
                    </span>
                  )}
                </div>

                {row.priorityScore !== null && (
                  <span className="font-mono text-sm font-semibold text-foreground/85 tabular-nums shrink-0">
                    {row.priorityScore}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
