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
      return "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]";
    case "high":
      return "bg-[#FFF7ED] text-[#C2410C] border-[#FED7AA]";
    case "medium":
      return "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]";
    default:
      return "bg-slate-100 text-slate-700 border-slate-200";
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
      return "#475569";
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

  return (
    <div className="w-full max-w-[540px] mx-auto relative">
      {/* ONE Primary Transforming Card — Brightest Element on #0B1220 */}
      <div
        ref={cardRefs?.cardContainerRef}
        className="relative z-20 rounded-2xl bg-white text-[#0F172A] border border-slate-200/90 shadow-[0_24px_60px_-28px_rgba(0,0,0,0.65)] overflow-hidden will-change-transform"
      >
        {/* Brand-Blue Connecting Ribbon Along Card Top Edge */}
        <div className="h-[3px] w-full bg-slate-100 overflow-hidden" aria-hidden="true">
          <div
            ref={cardRefs?.cardProgressRef}
            className="h-full bg-[#2563EB] origin-left"
            style={
              isStatic ? { transform: `scaleX(${staticProgressScale})` } : undefined
            }
          />
        </div>

        {/* Persistent Top Header Bar */}
        <div className="px-4 sm:px-7 py-3.5 sm:py-4 border-b border-slate-200/85 flex flex-wrap items-center justify-between gap-2 bg-[#FAFBFD]">
          <div className="min-w-0 flex items-center gap-2">
            <span className="font-mono text-[11px] font-semibold tracking-wider text-slate-600 shrink-0">
              {primary.refCode}
            </span>
            <span
              ref={cardRefs?.locationChipRef}
              className="text-xs font-medium text-slate-700 truncate flex items-center gap-2"
              style={
                isStatic && staticStage === 1
                  ? { opacity: 0, width: 0, overflow: "hidden" }
                  : undefined
              }
            >
              <span className="text-slate-300" aria-hidden="true">
                ·
              </span>
              <span className="truncate">{primary.locationLabel}</span>
            </span>
          </div>

          {/* Right Context Badge Slot */}
          <div className="relative h-7 flex items-center justify-end shrink-0">
            {/* Stage 1 Tag */}
            {showSpoken && (
              <span
                ref={cardRefs?.tagSpokenRef}
                className="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-medium text-blue-700 whitespace-nowrap"
                style={isStatic ? { opacity: staticStage === 1 ? 1 : 0 } : undefined}
              >
                {s3.spokenCardMode}
              </span>
            )}

            {/* Stage 2 / 3 Structured Badges */}
            {showUnderstood && (
              <div
                ref={cardRefs?.tagUnderstoodRef}
                className={`flex items-center gap-1.5 ${
                  !isStatic ? "absolute right-0" : ""
                }`}
              >
                <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-700 whitespace-nowrap">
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

            {/* Stage 4 Status Tag */}
            {showFixed && (
              <span
                ref={cardRefs?.tagResolvedRef}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                  !isStatic ? "absolute right-0" : ""
                } ${
                  primary.status === "resolved"
                    ? "bg-[#059669] text-white"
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
            !isStatic ? "min-h-[280px] sm:min-h-[304px]" : ""
          }`}
        >
          {/* ── STAGE 01 CONTENT: SPOKEN / VOICE TRANSCRIPTION ──────────── */}
          {showSpoken && (
            <div
              ref={cardRefs?.stage1BodyRef}
              className={!isStatic ? "space-y-5" : "space-y-5"}
            >
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium uppercase tracking-[0.14em] text-slate-500">
                  {s3.spokenCardInputLabel}
                </span>

                {/* Restrained Static Waveform Envelope (zero loop / fake recording) */}
                <div
                  className="flex items-center gap-[3px] h-6"
                  aria-hidden="true"
                >
                  {STATIC_WAVEFORM_BARS.map((h, i) => (
                    <span
                      key={i}
                      className="w-[2.5px] rounded-full bg-[#2563EB]"
                      style={{
                        height: `${Math.round((h / 44) * 20)}px`,
                        opacity: i % 3 === 0 ? 0.85 : 0.35,
                      }}
                    />
                  ))}
                </div>
              </div>

              <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-4 sm:p-5 space-y-3">
                <p
                  lang="te"
                  className="text-[19px] sm:text-[22px] font-medium leading-[1.6] text-[#0F172A]"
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

                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed border-t border-slate-200/75 pt-2.5">
                  &ldquo;{primary.translatedSummary}&rdquo;
                </p>
              </div>

              {/* Render uploaded photo ONLY when backing live record has a genuine citizen photo */}
              {primary.citizenPhotoUrl && (
                <div className="rounded-lg border border-slate-200 overflow-hidden bg-slate-50">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={primary.citizenPhotoUrl}
                    alt={primary.translatedSummary}
                    className="w-full h-32 object-cover"
                  />
                </div>
              )}
            </div>
          )}

          {/* ── STAGE 02 / 03 CONTENT: UNDERSTOOD + PRIORITY READOUT ──── */}
          {showUnderstood && (
            <div
              ref={cardRefs?.stage2BodyRef}
              className={!isStatic ? "absolute inset-5 sm:inset-6 flex flex-col justify-between gap-4" : "space-y-5"}
            >
              {/* Preserved Citizen Words at Top */}
              <div className="border-l-2 border-[#2563EB] pl-3.5 space-y-1">
                <p
                  lang="te"
                  className="text-xs font-medium text-slate-500 line-clamp-1"
                >
                  {primary.teTranscript}
                </p>
                <p className="text-[15px] font-semibold text-[#0F172A] leading-snug">
                  {primary.translatedSummary}
                </p>
              </div>

              {/* Structured Triage Details + Prominent Tabular Priority Score */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-end pt-2 border-t border-slate-200/80">
                <dl className="sm:col-span-7 space-y-2.5 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-500 text-xs">{t.common.category}</dt>
                    <dd className="font-semibold text-slate-900">{catLabel}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-500 text-xs">{t.common.location}</dt>
                    <dd className="font-medium text-slate-800 text-right">
                      {primary.locationLabel}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-500 text-xs">{s3.severityLabel}</dt>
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

                {/* Genuine / Illustrative Stored Priority Score Numeral (96–112px desktop) */}
                {primary.priorityScore !== null ? (
                  <div className="sm:col-span-5 sm:text-right border-t sm:border-t-0 sm:border-l border-slate-200/80 pt-3 sm:pt-0 sm:pl-5">
                    <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-slate-500 mb-1">
                      {s3.priorityScoreLabel}
                    </div>
                    <div className="flex sm:justify-end items-baseline gap-1.5">
                      <span
                        ref={cardRefs?.scoreValueRef}
                        className="text-[64px] sm:text-[96px] leading-[0.88] font-semibold tracking-[-0.045em] tabular-nums"
                        style={{ color: getSeverityAccentHex(primary.severity) }}
                      >
                        {isStatic ? primary.priorityScore : 0}
                      </span>
                      <span className="text-sm font-medium text-slate-400 tabular-nums">
                        / 100
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="sm:col-span-5 text-xs text-slate-600 border-t sm:border-t-0 sm:border-l border-slate-200/80 pt-3 sm:pt-0 sm:pl-5">
                    {s3.severityLabel}: <strong className="text-slate-900">{sevLabel}</strong>
                  </div>
                )}
              </div>

              {/* Ranked Context Strip inside Primary Card when in Stage 03 */}
              {(isStatic ? staticStage === 3 : true) && (
                <div
                  ref={cardRefs?.rankNoteRef}
                  className="pt-2 border-t border-slate-200/80 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="font-semibold text-[#2563EB]">
                    #1 · {s3.primaryRankBadge}
                  </span>
                  <span className="text-slate-500">{s3.potentialMatchBadge}</span>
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
              {/* 4-Step Honest Status Lifecycle Track */}
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                  <span>{s3.currentStatusLabel}</span>
                  <span className="font-mono text-[11px] text-slate-500">
                    {primary.refCode}
                  </span>
                </div>

                {/* Segmented Progress Track Matching 4 Columns Precisely */}
                <div className="pt-1 pb-1">
                  <div className="relative h-[3px] w-full bg-slate-200 rounded-full overflow-hidden">
                    <div
                      ref={cardRefs?.lifecycleBarRef}
                      className="h-full bg-[#059669] origin-left rounded-full"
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
                                ? "bg-[#059669]"
                                : active
                                ? "bg-[#2563EB]"
                                : "bg-slate-300"
                            }`}
                          />
                          <span
                            className={`text-[11px] leading-tight font-medium ${
                              finalGreen
                                ? "text-[#047857] font-semibold"
                                : "text-slate-700"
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
                    ? "bg-[#ECFDF5] border-[#A7F3D0]"
                    : "bg-[#F8FAFC] border-slate-200"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-xs font-semibold ${
                      primary.status === "resolved"
                        ? "text-[#065F46]"
                        : "text-slate-800"
                    }`}
                  >
                    {s3.resolvedUpdateTitle}
                  </span>
                  <span className="text-[11px] font-medium text-slate-600">
                    {primary.locationLabel}
                  </span>
                </div>
                <p className="text-sm text-slate-800 leading-relaxed">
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
                className="rounded-xl bg-[#E8EEF6] text-[#0F172A] border border-slate-300/60 px-4 py-3 flex items-center justify-between gap-4"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 text-xs text-slate-600">
                    <span className="font-mono font-semibold text-slate-500">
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
                  <p className="text-sm font-medium text-slate-900 truncate">
                    {row.title}
                  </p>
                  {row.relationNote === "potentialMatch" && (
                    <span className="inline-block text-[11px] font-medium text-blue-700">
                      {s3.potentialMatchBadge}
                    </span>
                  )}
                </div>

                {row.priorityScore !== null && (
                  <span className="font-mono text-sm font-semibold text-slate-700 tabular-nums shrink-0">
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
