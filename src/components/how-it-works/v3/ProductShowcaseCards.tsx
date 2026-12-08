"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Check, Mic, MicOff, Send } from "lucide-react";
import { useI18n } from "@/lib/i18n/I18nContext";
import {
  CivicCategoryArtwork,
  CivicPinGlyph,
  CivicVerifiedSeal,
} from "@/components/icons/CivicIcons";
import { clamp01 } from "./storyV3Data";

const VOICE_WAVE_HEIGHTS = [24, 54, 82, 46, 92, 68, 34, 86, 62, 40, 76, 48, 30, 64, 42];

export function VoiceReportProductWidget() {
  const { t, locale, setLocale } = useI18n();
  const [recording, setRecording] = useState(true);
  const [submitted, setSubmitted] = useState(false);
  const [pulse, setPulse] = useState(0);
  const transcript = t.howItWorksV3.voiceUi.recordedSampleTe;
  const typedTranscript = submitted
    ? transcript
    : transcript.slice(0, Math.max(1, Math.min(transcript.length, pulse)));

  useEffect(() => {
    if (!recording || submitted) return;
    const timer = window.setInterval(() => {
      setPulse((value) => (value >= transcript.length ? 0 : value + 1));
    }, 48);
    return () => window.clearInterval(timer);
  }, [recording, submitted, transcript.length]);

  return (
    <div className="w-full max-w-[410px] rounded-2xl border border-white/14 bg-[#0f172a]/92 p-4 text-slate-100 shadow-2xl backdrop-blur-md sm:p-5">
      <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div className="flex items-center gap-2">
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              recording ? "animate-pulse bg-red-500" : "bg-emerald-400"
            }`}
          />
          <span className="text-xs font-semibold tracking-wide text-slate-200">
            {submitted
              ? t.howItWorksV3.voiceUi.submittedToast
              : recording
              ? t.howItWorksV3.voiceUi.listening
              : t.howItWorksV3.voiceUi.micReady}
          </span>
        </div>

        {/* Language selector mirrors citizen/new voice input modes */}
        <div className="flex items-center gap-1 rounded-full border border-white/12 bg-white/5 p-0.5 text-[11px]">
          {(["te", "en", "hi"] as const).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => setLocale(code)}
              className={`rounded-full px-2 py-0.5 font-medium transition-colors ${
                locale === code
                  ? "bg-[#2563EB] text-white"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              {code === "te" ? "తె" : code === "hi" ? "हि" : "EN"}
            </button>
          ))}
        </div>
      </div>

      {/* Live spoken Telugu utterance + translated line */}
      <div className="mt-3.5 space-y-2 rounded-xl border border-white/10 bg-[#162036]/85 p-3">
        <p aria-live="polite" className="min-h-[3.2rem] font-sans text-sm leading-relaxed text-slate-100">
          “{typedTranscript}<span className={recording && !submitted ? "ml-0.5 inline-block h-4 w-px animate-pulse bg-blue-300 align-middle" : ""} />”
        </p>
        {locale !== "te" && (
          <p className="border-t border-white/10 pt-2 text-xs leading-relaxed text-slate-300">
            {t.howItWorksV3.voiceUi.translatedSample}
          </p>
        )}
      </div>

      {/* Audio waveform bars */}
      <div className="mt-3 flex h-8 items-center justify-between gap-1 px-1" aria-hidden="true">
        {VOICE_WAVE_HEIGHTS.map((h, i) => (
          <span
            key={i}
            className={`w-1.5 rounded-full transition-all duration-300 ${
              recording ? "bg-[#60a5fa]" : "bg-slate-600"
            }`}
            style={{
              height: recording ? `${Math.max(20, ((h + Math.sin(pulse * 0.38 + i) * 22) % 80) + 18)}%` : "22%",
              opacity: recording ? 0.85 : 0.45,
            }}
          />
        ))}
      </div>

      {/* Location attachment + Mic toggle + Submit */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-1">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-300">
          <CivicPinGlyph className="h-3.5 w-3.5 text-blue-400" />
          <span>{t.howItWorksV3.voiceUi.attachLocation}</span>
        </span>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSubmitted(false);
              setRecording((r) => !r);
            }}
            aria-label={recording ? "Pause microphone" : "Start microphone"}
            className={`inline-flex h-9 w-9 items-center justify-center rounded-full text-white transition-colors ${
              recording
                ? "bg-red-600 hover:bg-red-700"
                : "bg-[#2563EB] hover:bg-blue-700"
            }`}
          >
            {recording ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => {
              setRecording(false);
              setSubmitted(true);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#2563EB] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
          >
            {submitted ? <Check className="h-3.5 w-3.5" /> : <Send className="h-3.5 w-3.5" />}
            <span>
              {submitted
                ? t.howItWorksV3.voiceUi.submittedToast
                : t.howItWorksV3.voiceUi.submitReport}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function StructuredRecordProductCard({ localProgress }: { localProgress: number }) {
  const { t } = useI18n();
  const stage = clamp01(localProgress * 1.45);
  const fields = [
    {
      label: t.howItWorksV3.understandingUi.categoryLabel,
      value: t.howItWorksV3.understandingUi.sampleCategory,
      threshold: 0.08,
      badge: "roads",
    },
    {
      label: t.howItWorksV3.understandingUi.summaryLabel,
      value: t.howItWorksV3.understandingUi.sampleSummary,
      threshold: 0.24,
    },
    {
      label: t.howItWorksV3.understandingUi.locationLabel,
      value: t.howItWorksV3.understandingUi.sampleLocation,
      threshold: 0.42,
      pin: true,
    },
    {
      label: t.howItWorksV3.understandingUi.severityLabel,
      value: t.howItWorksV3.understandingUi.sampleSeverity,
      threshold: 0.58,
      severity: true,
    },
  ];

  return (
    <div className="w-full max-w-[440px] rounded-2xl border border-white/14 bg-[#0f172a]/92 p-4 text-slate-100 shadow-2xl backdrop-blur-md sm:p-5">
      <div className="flex items-center gap-3 border-b border-white/10 pb-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/15 text-blue-400">
          <CivicCategoryArtwork category="roads" className="h-6 w-6" />
        </div>
        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-blue-300">
            {t.categoryLabels.roads}
          </p>
          <p className="truncate text-xs text-slate-300">
            “{t.howItWorksV3.voiceUi.recordedSampleTe}”
          </p>
        </div>
      </div>

      <dl className="mt-3.5 space-y-2.5">
        {fields.map((f) => {
          const visible = stage >= f.threshold;
          return (
            <div
              key={f.label}
              className={`rounded-xl border border-white/8 bg-white/[0.04] px-3 py-2.5 transition-all duration-500 ${
                visible ? "translate-y-0 opacity-100" : "translate-y-2 opacity-30"
              }`}
            >
              <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400">
                {f.label}
              </dt>
              <dd className="mt-1 flex items-center gap-2 text-sm font-medium text-slate-100">
                {f.pin && <CivicPinGlyph className="h-4 w-4 shrink-0 text-blue-400" />}
                {f.severity ? (
                  <span className="inline-flex items-center rounded-full border border-orange-400/35 bg-orange-500/15 px-2.5 py-0.5 text-xs font-semibold text-orange-300">
                    {f.value}
                  </span>
                ) : (
                  <span className="leading-snug">{f.value}</span>
                )}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}

export function AuthorityQueueProductPanel() {
  const { t } = useI18n();
  const [merged, setMerged] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setMerged(true), 900);
    return () => window.clearTimeout(timer);
  }, []);

  const rows = [
    {
      title: t.howItWorksV3.understandingUi.sampleSummary,
      category: t.howItWorksV3.understandingUi.sampleCategory,
      categoryKey: "roads" as const,
      score: 91,
      severityLabel: t.severityLabels.high,
      severityClass: "border-orange-500/35 bg-orange-500/15 text-orange-300",
      status: t.statusLabels.under_review,
      groupedNote: merged ? `4 ${t.howItWorksV3.deskUi.groupedReportsSuffix}` : t.statusLabels.reported,
      highlighted: true,
    },
    {
      title: t.howItWorksV3.deskUi.row2Title,
      category: t.howItWorksV3.deskUi.row2Category,
      categoryKey: "sanitation" as const,
      score: 78,
      severityLabel: t.severityLabels.medium,
      severityClass: "border-amber-500/35 bg-amber-500/15 text-amber-300",
      status: t.statusLabels.assigned,
      highlighted: false,
    },
    {
      title: t.howItWorksV3.deskUi.row3Title,
      category: t.howItWorksV3.deskUi.row3Category,
      categoryKey: "electricity" as const,
      score: 64,
      severityLabel: t.severityLabels.low,
      severityClass: "border-slate-500/35 bg-slate-500/15 text-slate-300",
      status: t.statusLabels.reported,
      highlighted: false,
    },
  ];

  return (
    <div className="w-full max-w-[490px] rounded-2xl border border-white/14 bg-[#12141b]/92 p-4 text-slate-100 shadow-2xl backdrop-blur-md sm:p-5">
      <div className="flex items-center justify-between border-b border-white/10 pb-3">
        <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-amber-200/90">
          {t.howItWorksV3.deskUi.workspaceLabel}
        </span>
        <span className="rounded-full bg-white/8 px-2.5 py-0.5 font-mono text-[10px] text-slate-300">
          {t.howItWorksV3.deskUi.priorityLabel}
        </span>
      </div>

      <div className="mt-3 space-y-2.5">
        {rows.map((row) => (
          <div
            key={row.title}
            className={`rounded-xl border p-3 transition-all duration-700 ${
              row.highlighted
                ? `border-blue-400/45 bg-blue-950/35 ${merged ? "translate-y-0" : "translate-y-3"}`
                : "border-white/8 bg-white/[0.03]"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-2.5">
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/8">
                  <CivicCategoryArtwork category={row.categoryKey} className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold leading-snug text-slate-100 sm:text-sm">
                    {row.title}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-300">
                    <span>{row.category}</span>
                    {row.groupedNote && (
                      <span className="rounded-full border border-blue-400/35 bg-blue-500/15 px-2 py-0.5 text-[10px] font-medium text-blue-200">
                        {row.groupedNote}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="shrink-0 text-right">
                <div className="font-mono text-base font-bold text-white">{row.score}</div>
                <div className="font-mono text-[9px] uppercase text-slate-400">/ 100</div>
              </div>
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-white/8 pt-2">
              <span
                className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${row.severityClass}`}
              >
                {row.severityLabel}
              </span>
              <span className="font-mono text-[11px] text-slate-300">{row.status}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

const ORDERED_STATUSES = ["reported", "under_review", "assigned", "resolved"] as const;

export function StatusProgressionProductBar({ localProgress }: { localProgress: number }) {
  const { t } = useI18n();
  const [manualIdx, setManualIdx] = useState<number | null>(null);

  const autoIdx = Math.min(3, Math.floor(clamp01(localProgress * 1.15) * 4));
  const currentIdx = manualIdx !== null ? manualIdx : autoIdx;

  return (
    <div className="w-full max-w-[480px] rounded-2xl border border-white/16 bg-[#131b2c]/90 p-4 text-slate-100 shadow-2xl backdrop-blur-md sm:p-5">
      <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
        <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-amber-200">
          {t.howItWorksV3.actionUi.trackingLabel}
        </span>
        <span className="font-mono text-[11px] text-slate-300">
          {t.howItWorksV3.actionUi.stepPrefix} {currentIdx + 1} / 4
        </span>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {ORDERED_STATUSES.map((key, idx) => {
          const isDone = idx <= currentIdx;
          const isCurrent = idx === currentIdx;
          const isResolved = key === "resolved" && isDone;

          return (
            <button
              key={key}
              type="button"
              onClick={() => setManualIdx(idx)}
              className={`flex flex-col items-start rounded-xl border px-3 py-2.5 text-left transition-all ${
                isResolved
                  ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-100"
                  : isCurrent
                  ? "border-blue-400/60 bg-blue-600/25 text-white"
                  : isDone
                  ? "border-white/20 bg-white/10 text-slate-100"
                  : "border-white/8 bg-white/[0.02] text-slate-400 hover:bg-white/[0.06]"
              }`}
            >
              <div className="flex w-full items-center justify-between gap-1">
                <span className="font-mono text-[10px] opacity-75">0{idx + 1}</span>
                {isResolved ? (
                  <CivicVerifiedSeal className="h-4 w-4 text-emerald-300" />
                ) : isDone ? (
                  <Check className="h-3.5 w-3.5 text-blue-300" />
                ) : null}
              </div>
              <span className="mt-1.5 text-xs font-semibold leading-tight">
                {t.statusLabels[key]}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function ResolutionNotificationToast({ compact }: { compact?: boolean }) {
  const { t } = useI18n();
  const [showAfter, setShowAfter] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => setShowAfter((visible) => !visible), 2000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div
      className={`mx-auto w-full rounded-2xl border border-slate-200/95 bg-white/94 text-left text-slate-900 shadow-lg backdrop-blur-md ${
        compact ? "max-w-[360px] p-3" : "max-w-[460px] p-3.5 sm:p-4"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <CivicVerifiedSeal className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-800">
                {t.statusLabels.resolved}
              </span>
              <span className="font-mono text-[10px] text-slate-500">
                {t.howItWorksV3.understandingUi.sampleLocation}
              </span>
            </div>
            <p className="mt-1 text-sm font-semibold text-slate-950">
              {t.howItWorksV3.notificationUi.toastTitle}
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
              {t.howItWorksV3.notificationUi.toastBody}
            </p>
          </div>
        </div>

        {/* Subtle inline field photo confirmation thumbnail (inside notification card, NOT a standalone comparison stage) */}
        <div className="relative hidden h-11 w-20 shrink-0 overflow-hidden rounded-lg border border-slate-200 sm:block">
          <div className={`absolute inset-0 transition-opacity duration-700 ${showAfter ? "opacity-0" : "opacity-100"}`}>
            <Image
              src="/before-pothole.jpg"
              alt={t.howItWorksV3.notificationUi.beforeLabel}
              fill
              sizes="80px"
              className="object-cover"
            />
          </div>
          <div className={`absolute inset-0 transition-opacity duration-700 ${showAfter ? "opacity-100" : "opacity-0"}`}>
            <Image
              src="/after-pothole.jpg"
              alt={t.howItWorksV3.notificationUi.afterLabel}
              fill
              sizes="80px"
              className="object-cover"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
