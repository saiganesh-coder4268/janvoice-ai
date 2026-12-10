"use client";

import type { ComplaintCategory } from "@/types";
import { CivicCategoryArtwork } from "@/components/icons/CivicIcons";

interface CivicCardGraphicProps {
  category: ComplaintCategory;
  markerColor: string;
  ward?: string;
}

const CATEGORY_TINTS: Record<ComplaintCategory, { bg: string; accent: string }> = {
  roads: { bg: "from-slate-900 via-slate-900 to-[#162033]", accent: "rgba(59,130,246,0.16)" },
  sanitation: { bg: "from-[#111b22] via-slate-900 to-[#122624]", accent: "rgba(20,184,166,0.16)" },
  water: { bg: "from-[#0e1a2b] via-[#102136] to-[#0f172a]", accent: "rgba(37,99,235,0.2)" },
  electricity: { bg: "from-[#141726] via-slate-900 to-[#1e1b2e]", accent: "rgba(245,158,11,0.16)" },
  health: { bg: "from-[#161a24] via-slate-900 to-[#1a2232]", accent: "rgba(16,185,129,0.15)" },
  safety: { bg: "from-[#1a1523] via-slate-900 to-[#1f1628]", accent: "rgba(244,63,94,0.14)" },
  other: { bg: "from-slate-900 via-[#121926] to-slate-950", accent: "rgba(96,165,250,0.14)" },
};

/**
 * Architectural typographic & cartographic card backing rendered for text/voice citizen
 * submissions that have no attached field photo (avoids generic repetitive AI artwork).
 */
export function CivicCardGraphic({ category, markerColor, ward }: CivicCardGraphicProps) {
  const palette = CATEGORY_TINTS[category] || CATEGORY_TINTS.other;

  return (
    <div
      aria-hidden="true"
      className={`absolute inset-0 bg-gradient-to-br ${palette.bg} overflow-hidden select-none`}
    >
      {/* Subtle architectural drafting grid */}
      <div
        className="absolute inset-0 opacity-35"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(148,163,184,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.12) 1px, transparent 1px)",
          backgroundSize: "36px 36px",
        }}
      />

      {/* Calibrated focal wash */}
      <div
        className="absolute inset-0"
        style={{
          background: `radial-gradient(circle at 68% 30%, ${palette.accent}, transparent 66%)`,
        }}
      />

      {/* Centered category structural mark */}
      <div className="absolute inset-x-0 top-[22%] flex flex-col items-center justify-center gap-3 text-slate-200/85">
        <div className="relative w-16 h-16 rounded-2xl border border-white/12 bg-white/[0.04] flex items-center justify-center shadow-inner">
          <span
            className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full ring-2 ring-slate-950"
            style={{ backgroundColor: markerColor }}
          />
          <CivicCategoryArtwork category={category} className="w-8 h-8 text-blue-400" />
        </div>
        <span className="font-mono text-[9px] uppercase tracking-[0.22em] text-slate-400/90">
          {ward ? `WARD ${ward} · ` : ""}TEXT / VOICE RECORD
        </span>
      </div>
    </div>
  );
}
