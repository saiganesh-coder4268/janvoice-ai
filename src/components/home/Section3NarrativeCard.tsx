"use client";

import type { RefObject } from "react";
import { Check, CheckCircle2, MapPin, Mic } from "lucide-react";
import { ComplaintCategory, ComplaintSeverity } from "@/types";
import { useI18n } from "@/lib/i18n/I18nContext";
import type { Section3StoryData } from "./section3StoryData";

export interface Section3CardRefs {
  cardContainerRef: RefObject<HTMLDivElement | null>;
  stage1BodyRef: RefObject<HTMLDivElement | null>;
  stage2BodyRef: RefObject<HTMLDivElement | null>;
  stage3BodyRef: RefObject<HTMLDivElement | null>;
  stage4BodyRef: RefObject<HTMLDivElement | null>;
  scoreValueRef: RefObject<HTMLSpanElement | null>;
  lifecycleBarRef: RefObject<HTMLDivElement | null>;
  lifecycleNodesRef: RefObject<Array<HTMLDivElement | null>>;
}

interface Section3NarrativeCardProps {
  story: Section3StoryData;
  /** Pass staticStage (1..4) for reduced-motion / SSR fallback layout */
  staticStage?: 1 | 2 | 3 | 4;
  cardRefs?: Section3CardRefs;
  /** Compact vertical rhythm strictly for mobile sticky interactive view (<1024px) */
  compactMobile?: boolean;
}

const STATIC_WAVEFORM_BARS = [
  14, 24, 18, 32, 40, 26, 44, 30, 20, 36, 42, 28, 18, 30, 22, 14,
];

/**
 * Maps JanVoice severity tiers directly to existing map priority colors
 * with guaranteed WCAG AA contrast on the crisp white card surface.
 */
function getSeverityAccent(severity: ComplaintSeverity) {
  switch (severity) {
    case "critical":
    case "high":
      return {
        dotHex: "#FF003C",
        scoreHex: "#E10034",
        badgeClass: "bg-[#FF003C]/10 text-[#B8002B] border-[#FF003C]/25",
      };
    case "medium":
      return {
        dotHex: "#FF9D00",
        scoreHex: "#B45309",
        badgeClass: "bg-[#FF9D00]/12 text-[#92400E] border-[#FF9D00]/30",
      };
    default:
      return {
        dotHex: "#A855F7",
        scoreHex: "#7E22CE",
        badgeClass: "bg-[#A855F7]/10 text-[#6B21A8] border-[#A855F7]/25",
      };
  }
}

const EXISTING_GREEN_TEXT = "#15803D";
const EXISTING_GREEN_DOT = "#00FF40";

export function Section3NarrativeCard({
  story,
  staticStage,
  cardRefs,
  compactMobile = false,
}: Section3NarrativeCardProps) {
  const { t } = useI18n();
  const s3 = t.home.section3;
  const { primary } = story;

  const isStatic = Boolean(staticStage);
  const categoryLabel =
    t.categoryLabels[primary.category as ComplaintCategory] || primary.category;
  const severityLabel =
    t.severityLabels[primary.severity] || primary.severity.toUpperCase();
  const severityAccent = getSeverityAccent(primary.severity);

  const rankedRows = story.rankedList.slice(0, 3);

  const lifecycleSteps = [
    { key: "reported", label: t.statusLabels.reported },
    { key: "under_review", label: t.statusLabels.under_review },
    { key: "assigned", label: t.statusLabels.assigned },
    { key: "resolved", label: t.statusLabels.resolved },
  ];

  const staticResolutionIdx =
    primary.status === "resolved"
      ? 3
      : Math.max(0, Math.min(3, story.lifecycleMaxIndex));

  const resolutionMessage =
    primary.status === "resolved"
      ? story.resolutionMessage
      : `${s3.currentStatusLabel}: ${
          t.statusLabels[primary.status] || primary.status
        }.`;

  const layerStyle = (stageNum: 1 | 2 | 3 | 4) => {
    if (isStatic) {
      return undefined;
    }
    return {
      opacity: stageNum === 1 ? 1 : 0,
      pointerEvents: stageNum === 1 ? ("auto" as const) : ("none" as const),
    };
  };

  return (
    <div className="w-full max-w-[520px] mx-auto relative">
      {/* Bright focal product card floating over #0B1220 deep navy stage */}
      <div
        ref={cardRefs?.cardContainerRef}
        className="relative z-20 rounded-2xl bg-white text-[#0F172A] border border-white/25 shadow-[0_32px_90px_-24px_rgba(0,0,0,0.72)] overflow-hidden will-change-transform"
      >
        {/* Minimal Persistent Record Header (wraps location cleanly on narrow 390px viewports) */}
        <div
          className={`flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-3 gap-y-1 border-b border-slate-200/80 bg-slate-50/90 ${
            compactMobile ? "px-4 py-2.5 sm:px-5 sm:py-3.5" : "px-4 sm:px-6 py-3.5 sm:py-4"
          }`}
        >
          <span className="font-mono text-[13px] font-semibold tracking-wider text-slate-600 shrink-0">
            {primary.refCode}
          </span>
          <span aria-hidden="true" className="hidden sm:inline text-slate-300 shrink-0">
            ·
          </span>
          <span className="order-3 basis-full sm:order-none sm:basis-auto sm:flex-1 min-w-0 inline-flex items-center gap-1.5 text-[15px] font-medium text-slate-700">
            <MapPin className="w-4 h-4 text-blue-600 shrink-0" />
            <span className="truncate">{primary.locationLabel}</span>
          </span>

          <span
            className="order-2 sm:order-none inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[13px] font-semibold shrink-0"
            style={{
              borderColor: `${severityAccent.dotHex}44`,
              backgroundColor: `${severityAccent.dotHex}12`,
              color: severityAccent.scoreHex,
            }}
          >
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: severityAccent.dotHex }}
              aria-hidden="true"
            />
            {categoryLabel}
          </span>
        </div>

        {/* Stacked Internal Crossfade Body ([grid-area:1/1] bg-white prevents double-text mud while never blank) */}
        <div
          className={
            isStatic
              ? "p-4 sm:p-7"
              : compactMobile
              ? "grid grid-cols-1 grid-rows-1 p-4 sm:p-6 min-h-[256px] sm:min-h-[300px]"
              : "grid grid-cols-1 grid-rows-1 p-6 sm:p-7 min-h-[340px]"
          }
        >
          {/* ── STAGE 01: SPOKEN ── */}
          {(!isStatic || staticStage === 1) && (
            <div
              ref={!isStatic ? cardRefs?.stage1BodyRef : undefined}
              style={layerStyle(1)}
              className={`${!isStatic ? "[grid-area:1/1] bg-white" : ""} flex flex-col justify-between gap-4 sm:gap-5`}
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2.5 text-[15px] font-medium text-slate-600">
                    <span className="w-8 h-8 rounded-full bg-blue-600/10 text-blue-600 flex items-center justify-center shrink-0">
                      <Mic className="w-4 h-4" />
                    </span>
                    <span>{s3.spokenCardInputLabel}</span>
                  </div>

                  {/* Restrained static voice waveform */}
                  <div className="flex items-center gap-[3px] h-7" aria-hidden="true">
                    {STATIC_WAVEFORM_BARS.map((h, i) => (
                      <span
                        key={i}
                        style={{ height: `${Math.round((h / 44) * 24 + 4)}px` }}
                        className="w-[2.5px] rounded-full bg-blue-600/65"
                      />
                    ))}
                  </div>
                </div>

                {/* Primary Telugu Transcript */}
                <div
                  className={`rounded-xl bg-slate-50 border border-slate-200/80 ${
                    compactMobile ? "px-4 py-3.5 sm:px-5 sm:py-4" : "px-5 py-5"
                  }`}
                >
                  <p
                    lang={primary.hasNativeTelugu ? "te" : undefined}
                    className={`leading-[1.48] font-medium text-[#0F172A] tracking-[-0.01em] ${
                      compactMobile ? "text-[17.5px] sm:text-[21px]" : "text-[22px] leading-[1.52]"
                    }`}
                  >
                    “{primary.teTranscript}”
                  </p>
                </div>
              </div>

              <div
                className={`flex items-center justify-between gap-3 pt-1 text-slate-600 ${
                  compactMobile ? "text-[13.5px] sm:text-[15px]" : "pt-2 text-[16px]"
                }`}
              >
                <span className="truncate">{primary.translatedSummary}</span>
                <span className="shrink-0 font-semibold text-blue-700">తెలుగు → Text</span>
              </div>
            </div>
          )}

          {/* ── STAGE 02: UNDERSTOOD ── */}
          {(!isStatic || staticStage === 2) && (
            <div
              ref={!isStatic ? cardRefs?.stage2BodyRef : undefined}
              style={layerStyle(2)}
              className={`${!isStatic ? "[grid-area:1/1] bg-white" : ""} flex flex-col justify-between gap-4 sm:gap-5`}
            >
              <div className="flex items-center justify-between gap-4 rounded-xl bg-slate-50 border border-slate-200/80 px-5 py-4">
                <div className="min-w-0 space-y-2">
                  <div className="text-[14px] font-semibold uppercase tracking-[0.06em] text-slate-500">
                    {s3.priorityScoreLabel}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center px-3 py-1 rounded-full text-[15px] font-semibold border ${severityAccent.badgeClass}`}
                    >
                      {severityLabel}
                    </span>
                    <span className="text-[16px] font-medium text-slate-700">
                      {categoryLabel}
                    </span>
                  </div>
                  <p className="text-[15px] text-slate-600 leading-snug max-w-[26ch]">
                    {s3.understoodDisclaimer}
                  </p>
                </div>

                {primary.priorityScore !== null && (
                  <div className="shrink-0 text-right pl-2">
                    <span
                      ref={!isStatic ? cardRefs?.scoreValueRef : undefined}
                      style={{
                        fontSize: compactMobile
                          ? "clamp(58px, 14vw, 88px)"
                          : "clamp(96px, 7.2vw, 132px)",
                        color: severityAccent.scoreHex,
                      }}
                      className="font-editorial font-normal tabular-nums leading-[0.86] tracking-[-0.035em] block select-none"
                    >
                      {primary.priorityScore}
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <h3
                  className={`font-semibold text-[#0F172A] leading-snug ${
                    compactMobile ? "text-[15.5px] sm:text-[17px]" : "text-[18px]"
                  }`}
                >
                  {primary.translatedSummary}
                </h3>
                <p
                  className={`text-slate-600 leading-relaxed line-clamp-2 ${
                    compactMobile ? "text-[13.5px] sm:text-[15px]" : "text-[16px]"
                  }`}
                >
                  {primary.originalWording}
                </p>
              </div>
            </div>
          )}

          {/* ── STAGE 03: RANKED ── */}
          {(!isStatic || staticStage === 3) && (
            <div
              ref={!isStatic ? cardRefs?.stage3BodyRef : undefined}
              style={layerStyle(3)}
              className={`${!isStatic ? "[grid-area:1/1] bg-white" : ""} flex flex-col justify-between gap-3`}
            >
              <div className="flex items-center justify-between text-[15px] font-semibold text-slate-700 pb-1">
                <span>{s3.rankedHeadline}</span>
                <span className="text-blue-700">{s3.primaryRankBadge}</span>
              </div>

              <div className={compactMobile ? "space-y-2" : "space-y-2.5"}>
                {rankedRows.map((row, idx) => {
                  const rowCat =
                    t.categoryLabels[row.category as ComplaintCategory] || row.category;
                  const rowAccent = getSeverityAccent(row.severity);
                  const isHero = idx === 0 || row.isPrimary;

                  return (
                    <div
                      key={row.id}
                      className={`rounded-xl flex items-center justify-between gap-3 border ${
                        compactMobile ? "px-3.5 py-2 sm:px-4 sm:py-2.5" : "px-4 py-3"
                      } ${
                        isHero
                          ? "bg-blue-50/90 border-blue-600/35"
                          : "bg-slate-50 border-slate-200/80"
                      }`}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 text-[13px] sm:text-[14px] text-slate-600">
                          <span
                            className={`font-semibold tabular-nums ${
                              isHero ? "text-blue-700" : "text-slate-500"
                            }`}
                          >
                            #{idx + 1}
                          </span>
                          <span className="font-medium text-slate-800">{rowCat}</span>
                          {row.address && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">{row.address}</span>
                            </>
                          )}
                        </div>
                        <p
                          className={`font-semibold text-[#0F172A] truncate ${
                            compactMobile ? "text-[14px] sm:text-[15.5px]" : "text-[16px]"
                          }`}
                        >
                          {row.title}
                        </p>
                        {row.relationNote === "potentialMatch" && (
                          <span className="inline-block text-[12px] sm:text-[14px] font-medium text-blue-700">
                            {s3.potentialMatchBadge}
                          </span>
                        )}
                      </div>

                      {row.priorityScore !== null && (
                        <span
                          className={`font-editorial font-medium tabular-nums shrink-0 ${
                            compactMobile ? "text-[19px] sm:text-[22px]" : "text-[22px]"
                          }`}
                          style={{ color: isHero ? severityAccent.scoreHex : rowAccent.scoreHex }}
                        >
                          {row.priorityScore}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ── STAGE 04: FIXED, AND TOLD ── */}
          {(!isStatic || staticStage === 4) && (
            <div
              ref={!isStatic ? cardRefs?.stage4BodyRef : undefined}
              style={layerStyle(4)}
              className={`${!isStatic ? "[grid-area:1/1] bg-white" : ""} flex flex-col justify-between gap-3.5 sm:gap-5`}
            >
              <div className={compactMobile ? "space-y-3" : "space-y-4"}>
                <div className="flex items-start justify-between gap-3">
                  <h3
                    className={`font-semibold text-[#0F172A] leading-snug ${
                      compactMobile ? "text-[15.5px] sm:text-[17px]" : "text-[18px]"
                    }`}
                  >
                    {primary.translatedSummary}
                  </h3>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full font-semibold shrink-0 bg-[#062E18] text-[#00FF40] ${
                      compactMobile ? "px-2.5 py-0.5 text-[12.5px] sm:text-[14px]" : "px-3 py-1 text-[15px]"
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{t.statusLabels[primary.status] || primary.status}</span>
                  </span>
                </div>

                {/* 4-Step Resolution Rail */}
                <div className="relative pt-1 pb-1">
                  <div className="h-[3px] w-full bg-slate-200 rounded-full overflow-hidden">
                    <div
                      ref={!isStatic ? cardRefs?.lifecycleBarRef : undefined}
                      className="h-full origin-left rounded-full"
                      style={{
                        backgroundColor:
                          primary.status === "resolved" ? EXISTING_GREEN_DOT : "#2563EB",
                        transform: isStatic
                          ? `scaleX(${(staticResolutionIdx + 1) / 4})`
                          : "scaleX(1)",
                      }}
                    />
                  </div>

                  <div className="mt-3 grid grid-cols-4 gap-2">
                    {lifecycleSteps.map((step, idx) => {
                      const active = idx <= staticResolutionIdx;
                      const finalGreen =
                        idx === 3 && primary.status === "resolved";
                      return (
                        <div
                          key={step.key}
                          ref={(el) => {
                            if (!isStatic && cardRefs?.lifecycleNodesRef.current) {
                              cardRefs.lifecycleNodesRef.current[idx] = el;
                            }
                          }}
                          className={`flex flex-col items-start gap-1.5 ${
                            active ? "opacity-100" : "opacity-45"
                          }`}
                        >
                          <span
                            className="w-5 h-5 rounded-full flex items-center justify-center border"
                            style={{
                              backgroundColor: finalGreen
                                ? "#062E18"
                                : active
                                ? "#2563EB"
                                : "#F1F5F9",
                              borderColor: finalGreen
                                ? EXISTING_GREEN_DOT
                                : active
                                ? "#2563EB"
                                : "#CBD5E1",
                              color: finalGreen ? EXISTING_GREEN_DOT : "#FFFFFF",
                            }}
                          >
                            {active && <Check className="w-3 h-3" strokeWidth={2.5} />}
                          </span>
                          <span
                            className={`leading-tight font-semibold ${
                              compactMobile ? "text-[11.5px] sm:text-[14px]" : "text-[12.5px] sm:text-[15px]"
                            }`}
                            style={{
                              color: finalGreen
                                ? EXISTING_GREEN_TEXT
                                : active
                                ? "#0F172A"
                                : "#64748B",
                            }}
                          >
                            {step.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Citizen Update Callout filling card cleanly with zero dead space */}
              <div
                className={`rounded-xl border space-y-1.5 sm:space-y-2 ${
                  compactMobile ? "p-3.5 sm:p-4" : "p-5"
                } ${
                  primary.status === "resolved"
                    ? "bg-emerald-50/90 border-emerald-600/25"
                    : "bg-slate-50 border-slate-200"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-2 font-semibold ${
                      compactMobile ? "text-[14px] sm:text-[15px]" : "text-[16px]"
                    }`}
                    style={{
                      color:
                        primary.status === "resolved"
                          ? EXISTING_GREEN_TEXT
                          : "#0F172A",
                    }}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{
                        backgroundColor:
                          primary.status === "resolved"
                            ? EXISTING_GREEN_DOT
                            : "#2563EB",
                      }}
                      aria-hidden="true"
                    />
                    {s3.resolvedUpdateTitle}
                  </span>
                  <span className="text-[12.5px] sm:text-[14px] font-medium text-slate-600 truncate">
                    {primary.locationLabel}
                  </span>
                </div>
                <p
                  className={`text-[#0F172A] leading-relaxed ${
                    compactMobile ? "text-[13.5px] sm:text-[15px]" : "text-[16px]"
                  }`}
                >
                  {resolutionMessage}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Clean compact card footer (single small example note + canonical DB resolved ratio) */}
        <div
          className={`flex items-center justify-between gap-4 border-t border-slate-200/80 bg-slate-50 text-xs text-slate-600 ${
            compactMobile ? "px-4 py-2.5 sm:px-6" : "px-6 py-3"
          }`}
        >
          <span>
            {story.footnoteIsExample
              ? s3.exampleFootnote
              : `Record #${primary.id.slice(0, 8)}`}
          </span>
          {story.aggregateStats && (
            <span className="font-medium tabular-nums text-slate-800">
              {story.aggregateStats.resolvedCount} /{" "}
              {story.aggregateStats.totalCount} {s3.liveStatsResolvedSuffix}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
