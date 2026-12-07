"use client";

import { ComplaintCategory } from "@/types";
import { CivicCategoryArtwork } from "@/components/icons/CivicIcons";

/**
 * Concentric signal arcs communicating an active civic broadcast.
 */
export function SignalPulseEmblem({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <circle cx="14" cy="14" r="3" fill="currentColor" />
      <path
        d="M9.2 9.2a6.8 6.8 0 0 1 9.6 0M18.8 18.8a6.8 6.8 0 0 1-9.6 0"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.75"
      />
      <path
        d="M5.6 5.6a11.9 11.9 0 0 1 16.8 0M22.4 22.4a11.9 11.9 0 0 1-16.8 0"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.35"
      />
    </svg>
  );
}

/**
 * Proprietary semi-dimensional category illustrations for JanVoice complaint categories.
 */
export function CategorySymbol({
  category,
  className = "w-5 h-5",
}: {
  category: ComplaintCategory;
  className?: string;
}) {
  return <CivicCategoryArtwork category={category} className={className} />;
}

/**
 * Subtle voice waveform spectrum representing multilingual citizen audio capture.
 */
export function VoiceWaveformSVG({ active = true }: { active?: boolean }) {
  const heights = [12, 22, 16, 30, 38, 24, 42, 28, 18, 34, 44, 26, 16, 32, 22, 14, 28, 36, 20, 14];
  return (
    <svg viewBox="0 0 220 52" fill="none" className="w-full h-12" aria-hidden="true">
      {heights.map((h, i) => {
        const y = (52 - h) / 2;
        const x = 6 + i * 10.6;
        return (
          <rect
            key={i}
            x={x}
            y={y}
            width="3.2"
            height={h}
            rx="1.6"
            fill="currentColor"
            opacity={active ? (i % 3 === 0 ? 0.95 : 0.45) : 0.25}
          />
        );
      })}
    </svg>
  );
}

/**
 * Editorial connected-node illustration representing individual citizen voices
 * converging into structured collective intelligence and visible civic action.
 */
export function SignalConstellationSVG({
  className = "w-full h-auto",
  labels = {
    individual: "INDIVIDUAL VOICES",
    collective: "COLLECTIVE SIGNAL",
    verified: "VERIFIED ACTION",
  },
}: {
  className?: string;
  labels?: {
    individual: string;
    collective: string;
    verified: string;
  };
}) {
  return (
    <svg viewBox="0 0 640 240" fill="none" className={className} aria-hidden="true">
      {/* Subtle cartographic rings centered on collective intelligence hub */}
      <circle cx="340" cy="120" r="46" stroke="rgba(59,130,246,0.28)" strokeWidth="1" />
      <circle cx="340" cy="120" r="88" stroke="rgba(59,130,246,0.16)" strokeWidth="1" strokeDasharray="3 5" />
      <circle cx="340" cy="120" r="132" stroke="rgba(148,163,184,0.12)" strokeWidth="1" />

      {/* Individual Citizen Signal Paths -> Collective Hub */}
      <path
        d="M44 48 C140 48, 210 92, 340 120"
        stroke="#3B82F6"
        strokeWidth="1.25"
        strokeOpacity="0.65"
        className="civic-signal-line"
      />
      <path
        d="M72 118 C170 112, 230 116, 340 120"
        stroke="#FF9D00"
        strokeWidth="1.25"
        strokeOpacity="0.6"
        className="civic-signal-line"
      />
      <path
        d="M36 188 C145 192, 225 148, 340 120"
        stroke="#FF003C"
        strokeWidth="1.25"
        strokeOpacity="0.6"
        className="civic-signal-line"
      />
      <path
        d="M150 28 C215 62, 275 88, 340 120"
        stroke="#A855F7"
        strokeWidth="1.15"
        strokeOpacity="0.55"
        className="civic-signal-line"
      />
      <path
        d="M158 212 C222 178, 276 150, 340 120"
        stroke="#3B82F6"
        strokeWidth="1.15"
        strokeOpacity="0.5"
        className="civic-signal-line"
      />

      {/* Collective Hub -> Action & Verified Resolution */}
      <path d="M340 120 L488 76" stroke="#60A5FA" strokeWidth="1.5" strokeOpacity="0.75" />
      <path d="M340 120 L586 120" stroke="#00FF40" strokeWidth="1.6" strokeOpacity="0.85" />
      <path d="M340 120 L488 166" stroke="#94A3B8" strokeWidth="1.25" strokeOpacity="0.55" />

      {/* Individual Citizen Nodes */}
      <circle cx="44" cy="48" r="4.5" fill="#3B82F6" />
      <circle cx="72" cy="118" r="4.5" fill="#FF9D00" />
      <circle cx="36" cy="188" r="5" fill="#FF003C" />
      <circle cx="150" cy="28" r="4" fill="#A855F7" />
      <circle cx="158" cy="212" r="4" fill="#60A5FA" />

      {/* AI Structuring Hub */}
      <circle cx="340" cy="120" r="14" fill="#0F172A" stroke="#3B82F6" strokeWidth="2" />
      <circle cx="340" cy="120" r="5" fill="#3B82F6" />

      {/* Action / Verification Nodes */}
      <circle cx="488" cy="76" r="5.5" fill="#0F172A" stroke="#60A5FA" strokeWidth="1.75" />
      <circle cx="586" cy="120" r="6.5" fill="#0F172A" stroke="#00FF40" strokeWidth="2" />
      <circle cx="488" cy="166" r="5" fill="#0F172A" stroke="#94A3B8" strokeWidth="1.5" />

      {/* Crisp Micro Labels */}
      <text x="14" y="218" fill="#94A3B8" fontSize="9.5" fontFamily="sans-serif" letterSpacing="1.2">
        {labels.individual}
      </text>
      <text x="278" y="198" fill="#60A5FA" fontSize="9.5" fontFamily="sans-serif" letterSpacing="1.2">
        {labels.collective}
      </text>
      <text x="512" y="146" fill="#00FF40" fontSize="9.5" fontFamily="sans-serif" letterSpacing="1.2">
        {labels.verified}
      </text>
    </svg>
  );
}
