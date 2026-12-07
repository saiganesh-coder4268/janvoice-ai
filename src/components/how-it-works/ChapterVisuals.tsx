"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { MoveHorizontal } from "lucide-react";
import { Complaint, ComplaintStatus } from "@/types";
import { useI18n } from "@/lib/i18n/I18nContext";
import gvmcWards from "@/lib/data/gvmc-wards.json";
import {
  getPriorityColorForScore,
  PRIORITY_PALETTE,
  SceneBarProjection,
  WardBarInput,
} from "./storyTypes";

/**
 * Chapter 02 — Voice Transcript & Mode Toggle (inline inside left-third copy column)
 */
export function VoiceCaptureInline({ liveComplaints }: { liveComplaints: Complaint[] }) {
  const { t } = useI18n();
  const [channel, setChannel] = useState<"voice" | "photo" | "text">("voice");
  const sample = liveComplaints[0];

  return (
    <div className="pt-2 space-y-2.5 border-t border-white/15">
      <div className="flex items-center gap-1.5" role="tablist" aria-label="Input format">
        {(
          [
            { id: "voice", label: t.howItWorksPage.channels.voice },
            { id: "photo", label: t.howItWorksPage.channels.photo },
            { id: "text", label: t.howItWorksPage.channels.text },
          ] as const
        ).map((tab) => {
          const active = channel === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setChannel(tab.id)}
              className={`min-h-[44px] px-3.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                active
                  ? "bg-[#2563EB] text-white"
                  : "bg-white/10 text-slate-200 hover:bg-white/18"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {channel === "voice" && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1 h-4" aria-hidden="true">
            {[38, 72, 95, 58, 84, 96, 62, 48, 82, 90, 52, 68].map((h, i) => (
              <span
                key={i}
                className="flex-1 rounded-full bg-sky-300/80"
                style={{ height: `${h}%` }}
              />
            ))}
          </div>
          <p
            className="text-sm text-sky-100 leading-snug"
            style={{ fontFamily: "'Noto Sans Telugu', var(--font-sans), sans-serif" }}
          >
            &ldquo;{t.howItWorksPage.voiceTranscriptTe}&rdquo;
          </p>
          <p className="text-xs text-slate-300">
            &ldquo;{t.howItWorksPage.voiceTranscriptEn}&rdquo;
          </p>
        </div>
      )}

      {channel === "photo" && (
        <div className="flex items-center gap-3">
          <div className="relative h-12 w-16 shrink-0 overflow-hidden rounded-md border border-white/20">
            <Image
              src="/before-pothole.jpg"
              alt={t.howItWorksPage.proofLabels.before}
              fill
              sizes="64px"
              className="object-cover"
            />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-white truncate">
              {sample?.title || t.howItWorksPage.proofLabels.caseRoads}
            </p>
            <p className="font-mono text-[11px] text-sky-200/85 truncate">
              {t.howItWorksPage.aiFields.sampleLocation}
            </p>
          </div>
        </div>
      )}

      {channel === "text" && (
        <div className="space-y-1">
          <p className="text-xs text-slate-100 leading-relaxed">
            &ldquo;{sample?.description || t.howItWorksPage.voiceTranscriptEn}&rdquo;
          </p>
          <p className="font-mono text-[11px] text-sky-200/85">17.7285° N, 83.3150° E · Ward 2</p>
        </div>
      )}
    </div>
  );
}

/**
 * Chapter 04 — Tactile Extracted Tags (inline inside left-third copy column)
 */
export function StructuredTagsInline({ liveComplaints }: { liveComplaints: Complaint[] }) {
  const { t } = useI18n();
  const sample = liveComplaints[0];
  const score = sample?.priorityScore ? String(sample.priorityScore) : "88";

  const tags = [
    { k: t.howItWorksPage.aiFields.categoryLabel, v: t.howItWorksPage.aiFields.sampleCategory, dot: "#38BDF8" },
    { k: t.howItWorksPage.aiFields.severityLabel, v: t.howItWorksPage.aiFields.sampleSeverity, dot: PRIORITY_PALETTE.criticalHigh },
    { k: t.howItWorksPage.aiFields.locationLabel, v: t.howItWorksPage.aiFields.sampleLocation, dot: "#34D399" },
    { k: t.howItWorksPage.aiFields.scoreLabel, v: score, dot: PRIORITY_PALETTE.medium, mono: true },
  ];

  return (
    <div className="pt-2 border-t border-white/15 grid grid-cols-2 gap-2.5">
      {tags.map((item) => (
        <div key={item.k} className="border-l-2 pl-2.5 py-0.5" style={{ borderColor: item.dot }}>
          <span className="block text-[11px] text-slate-300">{item.k}</span>
          <span
            className={`block text-xs sm:text-sm font-medium text-white truncate ${
              item.mono ? "font-mono tabular-nums" : ""
            }`}
          >
            {item.v}
          </span>
        </div>
      ))}
    </div>
  );
}

const CLEAN_WARD_NAMES: Record<string, string> = {
  "1": "Kondapeta",
  "2": "Madhurawada",
  "3": "Marikavalasa",
  "14": "Gajuwaka",
  "98": "Bheemili",
};

/**
 * Computes real GVMC ward grid metrics paired with live complaint scores for Ch 05.
 */
export function buildWardBarsData(liveComplaints: Complaint[]): WardBarInput[] {
  const realWards = gvmcWards.filter((w) => w.wardNumber !== "other").slice(0, 5);

  return realWards.map((ward) => {
    const matching = liveComplaints.filter(
      (c) => String(c.location?.ward || "") === ward.wardNumber
    );
    const highest = matching.reduce(
      (max, c) => Math.max(max, Number(c.priorityScore) || 0),
      0
    );
    const fallbackScore =
      ward.wardNumber === "2"
        ? 88
        : ward.densityTier === "High"
        ? 76
        : ward.densityTier === "Medium"
        ? 54
        : 32;
    const score = highest > 0 ? Math.min(100, Math.round(highest)) : fallbackScore;
    const allResolved =
      matching.length > 0 && matching.every((c) => c.status === "resolved");

    return {
      wardNumber: ward.wardNumber,
      wardName:
        CLEAN_WARD_NAMES[ward.wardNumber] || ward.wardName.split("/")[0].trim(),
      densityTier: ward.densityTier,
      score,
      status: allResolved ? "resolved" : undefined,
      isFollowed: ward.wardNumber === "2",
    };
  });
}

/**
 * Chapter 05 — Compact 4-color Priority Legend inside the left-third copy column
 */
export function PriorityLegendInline() {
  const { t } = useI18n();
  const legendItems = [
    { label: t.howItWorksPage.legendLabels.criticalHigh, color: PRIORITY_PALETTE.criticalHigh },
    { label: t.howItWorksPage.legendLabels.medium, color: PRIORITY_PALETTE.medium },
    { label: t.howItWorksPage.legendLabels.low, color: PRIORITY_PALETTE.low },
    { label: t.howItWorksPage.legendLabels.resolved, color: PRIORITY_PALETTE.resolved },
  ];

  return (
    <div className="pt-2.5 border-t border-white/15 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-200">
      {legendItems.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1.5">
          <span
            className="h-2.5 w-2.5 rounded-full shrink-0"
            style={{ backgroundColor: item.color }}
          />
          <span>{item.label}</span>
        </span>
      ))}
    </div>
  );
}

/**
 * Chapter 05 — Projected Crisp HTML Labels anchored directly to every 3D extruded ward bar
 */
export function CityGridLabelsOverlay({
  bars,
  visible,
}: {
  bars: SceneBarProjection[];
  visible: boolean;
}) {
  const { t } = useI18n();
  if (!visible || bars.length === 0) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-20 pointer-events-none overflow-hidden"
    >
      {bars.map((bar) => {
        if (!bar.visible || bar.x < 0.06 || bar.x > 0.96 || bar.y < 0.1 || bar.y > 0.88) {
          return null;
        }
        return (
          <div
            key={bar.wardNumber}
            className={`absolute -translate-x-1/2 -translate-y-full pb-1.5 transition-opacity duration-200`}
            style={{
              left: `${(bar.x * 100).toFixed(2)}%`,
              top: `${(bar.y * 100).toFixed(2)}%`,
            }}
          >
            <div
              className={`flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] whitespace-nowrap shadow-md border ${
                bar.isFollowed
                  ? "bg-[#07141f]/95 text-white border-rose-400/80 ring-2 ring-[#FF003C]/45"
                  : "bg-[#07141f]/88 text-slate-100 border-white/20"
              }`}
            >
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: bar.color || getPriorityColorForScore(bar.score) }}
              />
              <span className="font-mono font-medium">
                {t.common.ward} {bar.wardNumber}
              </span>
              <span className="text-slate-300 hidden sm:inline">{bar.wardName}</span>
              <span className="font-mono font-semibold text-white tabular-nums">{bar.score}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Chapter 06 — Compact Active Authority Queue Preview (real complaints, inside left-third)
 */
export function AuthorityDeskInline({ liveComplaints }: { liveComplaints: Complaint[] }) {
  const topRows = useMemo(
    () =>
      [...liveComplaints]
        .sort((a, b) => (Number(b.priorityScore) || 0) - (Number(a.priorityScore) || 0))
        .slice(0, 3),
    [liveComplaints]
  );

  return (
    <div className="pt-2 border-t border-white/15 divide-y divide-white/10">
      {topRows.map((item) => {
        const score = Number(item.priorityScore) || 50;
        const dotColor = getPriorityColorForScore(score, item.status);
        return (
          <div key={item.id || item.title} className="py-1.5 flex items-center justify-between gap-2.5">
            <div className="min-w-0 flex items-center gap-2">
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: dotColor }}
              />
              <span className="text-xs font-medium text-white truncate">{item.title}</span>
            </div>
            <span className="font-mono text-[11px] text-slate-300 shrink-0 tabular-nums">
              W{item.location?.ward || "2"} · {score}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Chapter 07 — Clean Field Status Stages (inside left-third)
 */
export function FieldProgressInline() {
  const { t } = useI18n();
  const [stepIdx, setStepIdx] = useState(2);
  const stages: ComplaintStatus[] = ["reported", "under_review", "assigned", "resolved"];

  return (
    <div className="pt-2 border-t border-white/15 grid grid-cols-2 gap-1.5">
      {stages.map((st, idx) => {
        const active = idx === stepIdx;
        const complete = idx < stepIdx;
        return (
          <button
            key={st}
            type="button"
            onClick={() => setStepIdx(idx)}
            className={`min-h-[44px] px-3 rounded-lg text-left text-xs font-medium transition-colors cursor-pointer border ${
              active
                ? "bg-[#2563EB] border-sky-300/60 text-white"
                : complete
                ? "bg-[#00FF40]/15 border-[#00FF40]/45 text-emerald-100"
                : "bg-white/8 border-white/12 text-slate-200 hover:bg-white/14"
            }`}
          >
            {t.statusLabels[st]}
          </button>
        );
      })}
    </div>
  );
}

const PROOF_CASES = [
  {
    id: "roads",
    before: "/before-pothole.jpg",
    after: "/after-pothole.jpg",
  },
  {
    id: "sanitation",
    before: "/before-garbage.jpg",
    after: "/after-garbage.jpg",
  },
] as const;

/**
 * Chapter 08 — Case toggle buttons rendered inside the single left-third column
 */
export function ProofCaseSelectorInline({
  caseIdx,
  onSelectCase,
}: {
  caseIdx: number;
  onSelectCase: (idx: number) => void;
}) {
  const { t } = useI18n();
  const labels = [
    {
      title: t.howItWorksPage.proofLabels.caseRoads,
      loc: t.howItWorksPage.proofLabels.wardLocationRoads,
    },
    {
      title: t.howItWorksPage.proofLabels.caseSanitation,
      loc: t.howItWorksPage.proofLabels.wardLocationSanitation,
    },
  ];

  return (
    <div className="pt-2 border-t border-white/15 flex flex-col gap-1.5">
      {labels.map((item, idx) => {
        const active = idx === caseIdx;
        return (
          <button
            key={item.title}
            type="button"
            onClick={() => onSelectCase(idx)}
            className={`min-h-[44px] px-3 py-1.5 rounded-lg text-left transition-colors cursor-pointer border ${
              active
                ? "bg-white/16 border-sky-300/70 text-white"
                : "bg-white/6 border-white/12 text-slate-300 hover:bg-white/12"
            }`}
          >
            <span className="block text-xs font-medium">{item.title}</span>
            <span className="block font-mono text-[10px] text-sky-200/80">{item.loc}</span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * Chapter 08 — Full-Bleed Letterboxed Edge-to-Edge Before/After Comparison Stage
 * Replaces any clipped card overlay; zero unverified statistics.
 */
export function LetterboxedProofStage({ caseIdx }: { caseIdx: number }) {
  const { t } = useI18n();
  const [sliderPos, setSliderPos] = useState(64);
  const [dragging, setDragging] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);

  const pair = PROOF_CASES[caseIdx] ?? PROOF_CASES[0];
  const caseTitle =
    caseIdx === 0
      ? t.howItWorksPage.proofLabels.caseRoads
      : t.howItWorksPage.proofLabels.caseSanitation;

  const updateFromClientX = useCallback((clientX: number) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const minPct = window.innerWidth >= 768 ? 38 : 8;
    const raw = ((clientX - rect.left) / Math.max(rect.width, 1)) * 100;
    setSliderPos(Math.round(Math.max(minPct, Math.min(96, raw))));
  }, []);

  useEffect(() => {
    if (!dragging) return;
    const stop = () => setDragging(false);
    const onMove = (e: MouseEvent) => updateFromClientX(e.clientX);
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches[0]) updateFromClientX(e.touches[0].clientX);
    };
    window.addEventListener("mouseup", stop);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("touchend", stop);
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    return () => {
      window.removeEventListener("mouseup", stop);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("touchend", stop);
      window.removeEventListener("touchmove", onTouchMove);
    };
  }, [dragging, updateFromClientX]);

  return (
    <div className="fixed inset-0 z-10 flex flex-col justify-between bg-[#07141f] pointer-events-auto">
      {/* Upper letterbox cinema matte */}
      <div className="h-[7vh] sm:h-[8.5vh] shrink-0 bg-[#07141f]" aria-hidden="true" />

      {/* Full-bleed edge-to-edge comparison band */}
      <div
        ref={stageRef}
        role="slider"
        tabIndex={0}
        aria-label={`${caseTitle} — ${t.howItWorksPage.proofLabels.dragHint}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={sliderPos}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") {
            e.stopPropagation();
            setSliderPos((p) => Math.max(10, p - 4));
          } else if (e.key === "ArrowRight") {
            e.stopPropagation();
            setSliderPos((p) => Math.min(96, p + 4));
          }
        }}
        onMouseDown={(e) => {
          setDragging(true);
          updateFromClientX(e.clientX);
        }}
        onTouchStart={(e) => {
          setDragging(true);
          if (e.touches[0]) updateFromClientX(e.touches[0].clientX);
        }}
        className="relative flex-1 w-full overflow-hidden cursor-ew-resize select-none"
      >
        {/* After photograph */}
        <Image
          src={pair.after}
          alt={`${caseTitle} — ${t.howItWorksPage.proofLabels.after}`}
          fill
          sizes="100vw"
          className="object-cover"
          draggable={false}
        />

        {/* Before photograph clipped left of slider */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            clipPath: `polygon(0 0, ${sliderPos}% 0, ${sliderPos}% 100%, 0 100%)`,
          }}
        >
          <Image
            src={pair.before}
            alt={`${caseTitle} — ${t.howItWorksPage.proofLabels.before}`}
            fill
            sizes="100vw"
            className="object-cover"
            draggable={false}
          />
        </div>

        {/* Minimal crisp tags visible on both mobile and desktop without colliding */}
        <div className="flex absolute top-3 left-3 md:top-5 md:left-[44%] z-20 items-center gap-2 rounded-full bg-[#07141f]/90 px-3 py-1.5 text-xs text-white border border-white/15">
          <span
            className="h-2 w-2 rounded-full shrink-0"
            style={{ backgroundColor: PRIORITY_PALETTE.criticalHigh }}
          />
          <span>{t.howItWorksPage.proofLabels.before}</span>
        </div>

        <div className="absolute top-3 right-3 md:top-5 md:right-10 z-20 flex items-center gap-2 rounded-full bg-[#07141f]/90 px-3 py-1.5 text-xs text-white border border-white/15">
          <span
            className="h-2 w-2 rounded-full shrink-0"
            style={{ backgroundColor: PRIORITY_PALETTE.resolved }}
          />
          <span>{t.howItWorksPage.proofLabels.after}</span>
        </div>

        {/* Continuous horizontal divider & accessible 44px drag grip */}
        <div
          className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_16px_rgba(7,20,31,0.8)] z-20 pointer-events-none"
          style={{ left: `${sliderPos}%`, transform: "translateX(-50%)" }}
        >
          <div className="absolute top-1/2 -translate-y-1/2 left-1/2 -translate-x-1/2 w-11 h-11 rounded-full bg-[#07141f] border border-white/80 text-white shadow-xl flex items-center justify-center">
            <MoveHorizontal className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Lower letterbox cinema matte */}
      <div className="h-[7vh] sm:h-[8.5vh] shrink-0 bg-[#07141f] flex items-center justify-end px-6">
        <span className="hidden md:inline text-xs text-slate-300">
          {t.howItWorksPage.proofLabels.dragHint}
        </span>
      </div>
    </div>
  );
}
