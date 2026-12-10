"use client";

import { useId } from "react";
import { motion } from "framer-motion";
import { AchievementId, MedalTier } from "@/lib/recognition/types";

interface CivicMedalProps {
  badgeId: AchievementId;
  tier: MedalTier;
  earned?: boolean;
  size?: "xs" | "sm" | "md" | "lg" | "hero";
  animateSweep?: boolean;
  className?: string;
}

const SIZE_PX: Record<NonNullable<CivicMedalProps["size"]>, number> = {
  xs: 28,
  sm: 38,
  md: 56,
  lg: 84,
  hero: 148,
};

interface TierPalette {
  rimLight: string;
  rimDark: string;
  faceTop: string;
  faceMid: string;
  faceBottom: string;
  recess: string;
  engrave: string;
  highlight: string;
}

const TIER_PALETTES: Record<MedalTier, TierPalette> = {
  bronze: {
    rimLight: "#ECC19B",
    rimDark: "#6E3A1B",
    faceTop: "#D99B6D",
    faceMid: "#B46D3D",
    faceBottom: "#7D441E",
    recess: "#613314",
    engrave: "#3C1D09",
    highlight: "#FBE5CF",
  },
  silver: {
    rimLight: "#FFFFFF",
    rimDark: "#64748B",
    faceTop: "#F1F5F9",
    faceMid: "#CBD5E1",
    faceBottom: "#8A99AE",
    recess: "#748399",
    engrave: "#273447",
    highlight: "#FFFFFF",
  },
  gold: {
    rimLight: "#FFF6CF",
    rimDark: "#8F6012",
    faceTop: "#FCE488",
    faceMid: "#DFAC3B",
    faceBottom: "#A57214",
    recess: "#875B0B",
    engrave: "#4A2E03",
    highlight: "#FFFDF2",
  },
};

function renderOuterSilhouette(badgeId: AchievementId) {
  switch (badgeId) {
    case "first-contribution":
      // Chamfered Diamond Plinth
      return {
        outer:
          "M50 5 L92 44 Q95 50 92 56 L50 95 L8 56 Q5 50 8 44 Z",
        inner:
          "M50 14 L84 47 L84 53 L50 86 L16 53 L16 47 Z",
      };
    case "evidence-contributor":
      // Beveled Vertical Hexagon Slate
      return {
        outer:
          "M50 5 L88 26 L88 74 L50 95 L12 74 L12 26 Z",
        inner:
          "M50 14 L80 31 L80 69 L50 86 L20 69 L20 31 Z",
      };
    case "community-voice":
      // Architectural Heraldic Pennant
      return {
        outer:
          "M14 10 L86 10 L86 56 Q86 74 50 94 Q14 74 14 56 Z",
        inner:
          "M22 18 L78 18 L78 55 Q78 69 50 85 Q22 69 22 55 Z",
      };
    case "persistent-contributor":
      // Cut Eight-Point Octagon Medallion
      return {
        outer:
          "M32 7 L68 7 L93 32 L93 68 L68 93 L32 93 L7 68 L7 32 Z",
        inner:
          "M35 15 L65 15 L85 35 L85 65 L65 85 L35 85 L15 65 L15 35 Z",
      };
    case "resolution-supporter":
      // Keystone Civic Arch Crest
      return {
        outer:
          "M18 14 Q50 3 82 14 L90 52 L66 92 L34 92 L10 52 Z",
        inner:
          "M25 22 Q50 13 75 22 L81 51 L61 83 L39 83 L19 51 Z",
      };
    case "community-guardian":
      // Wrought Heater Shield with Crowned Shoulders
      return {
        outer:
          "M12 16 L36 8 L50 14 L64 8 L88 16 L84 56 Q78 80 50 95 Q22 80 16 56 Z",
        inner:
          "M21 23 L38 17 L50 22 L62 17 L79 23 L76 54 Q71 73 50 86 Q29 73 24 54 Z",
      };
    case "trusted-reporter":
      // Reeded 12-Flute Mint Sovereign Seal
      return {
        outer:
          "M50 4 L61 9 L73 8 L81 18 L92 25 L92 38 L96 50 L92 62 L92 75 L81 82 L73 92 L61 91 L50 96 L39 91 L27 92 L19 82 L8 75 L8 62 L4 50 L8 38 L8 25 L19 18 L27 8 L39 9 Z",
        inner:
          "M50 14 A36 36 0 1 1 49.9 14 Z",
      };
    case "civic-champion":
    default:
      // Grand 8-Point Sculpted Civic Star Rosette
      return {
        outer:
          "M50 3 L60 18 L77 11 L75 29 L93 33 L82 48 L95 62 L78 70 L81 88 L63 83 L50 97 L37 83 L19 88 L22 70 L5 62 L18 48 L7 33 L25 29 L23 11 L40 18 Z",
        inner:
          "M50 17 A33 33 0 1 1 49.9 17 Z",
      };
  }
}

function renderCentralEngraving(
  badgeId: AchievementId,
  engraveColor: string,
  highlightColor: string
) {
  switch (badgeId) {
    case "first-contribution":
      // Upright Civic Beacon Pillar over stepped foundation
      return (
        <g>
          <path
            d="M36 66 L64 66 M40 60 L60 60 M45 56 L45 34 L50 28 L55 34 L55 56"
            stroke={engraveColor}
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <circle cx="50" cy="36" r="2.2" fill={highlightColor} opacity="0.85" />
        </g>
      );
    case "evidence-contributor":
      // Geometric Aperture Frame & Viewfinder Reticle
      return (
        <g>
          <polygon
            points="50,27 68,38 68,62 50,73 32,62 32,38"
            fill="none"
            stroke={engraveColor}
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <circle
            cx="50"
            cy="50"
            r="9.5"
            fill="none"
            stroke={engraveColor}
            strokeWidth="3"
          />
          <circle cx="50" cy="50" r="3.5" fill={engraveColor} />
          <path d="M50 32 L50 37 M50 63 L50 68" stroke={highlightColor} strokeWidth="1.6" opacity="0.7" />
        </g>
      );
    case "community-voice":
      // Dual Symmetric Civic Resonance Arcs from Center Axis
      return (
        <g fill="none" strokeLinecap="round">
          <line x1="50" y1="27" x2="50" y2="69" stroke={engraveColor} strokeWidth="3.4" />
          <path d="M40 36 A15 15 0 0 0 40 60 M60 36 A15 15 0 0 1 60 60" stroke={engraveColor} strokeWidth="2.8" />
          <path d="M33 31 A23 23 0 0 0 33 65 M67 31 A23 23 0 0 1 67 65" stroke={engraveColor} strokeWidth="2.3" opacity="0.82" />
          <circle cx="50" cy="48" r="3" fill={highlightColor} />
        </g>
      );
    case "persistent-contributor":
      // Architectural Compass Spire & Cardinal Calibration Ticks
      return (
        <g fill="none">
          <circle cx="50" cy="50" r="21" stroke={engraveColor} strokeWidth="2" strokeDasharray="3 4" />
          <path
            d="M50 25 L56 46 L74 50 L56 54 L50 75 L44 54 L26 50 L44 46 Z"
            fill={engraveColor}
          />
          <path d="M50 25 L56 46 L50 50 Z" fill={highlightColor} opacity="0.55" />
          <circle cx="50" cy="50" r="3" fill={highlightColor} />
        </g>
      );
    case "resolution-supporter":
      // Architectural Keystone Span & Crown Lock
      return (
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M29 64 L71 64 M34 64 L34 46 A16 16 0 0 1 66 46 L66 64" stroke={engraveColor} strokeWidth="3.2" />
          <polygon points="44,26 56,26 53,42 47,42" fill={engraveColor} />
          <path d="M44 53 L48.5 57.5 L57 48.5" stroke={engraveColor} strokeWidth="2.8" />
        </g>
      );
    case "community-guardian":
      // Symmetrical Laurel Fronds Flanking Central Bastion
      return (
        <g fill="none" strokeLinecap="round">
          <path d="M50 28 L50 70 M43 66 L57 66" stroke={engraveColor} strokeWidth="3.2" />
          <path d="M38 66 Q27 54 33 36 M41 59 L31 54 M39 50 L31 45 M39 42 L34 37" stroke={engraveColor} strokeWidth="2.5" />
          <path d="M62 66 Q73 54 67 36 M59 59 L69 54 M61 50 L69 45 M61 42 L66 37" stroke={engraveColor} strokeWidth="2.5" />
          <polygon points="50,24 55,31 45,31" fill={highlightColor} opacity="0.85" />
        </g>
      );
    case "trusted-reporter":
      // Reeded Plumb Crest + Interlocked Verification Geometry
      return (
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="50" cy="50" r="24" stroke={engraveColor} strokeWidth="1.6" strokeDasharray="2 3" />
          <path d="M36 51 L46 61 L66 38" stroke={engraveColor} strokeWidth="4.2" />
          <path d="M36 51 L46 61 L66 38" stroke={highlightColor} strokeWidth="1.3" opacity="0.45" />
          <path d="M39 34 L61 34" stroke={engraveColor} strokeWidth="2" opacity="0.7" />
          <path d="M43 67 L57 67" stroke={engraveColor} strokeWidth="2" opacity="0.7" />
        </g>
      );
    case "civic-champion":
    default:
      // Sovereign Rosette Crest: Sun Rays + Multi-Faceted Civic Seal
      return (
        <g fill="none">
          <circle cx="50" cy="50" r="23" stroke={engraveColor} strokeWidth="1.8" strokeDasharray="1.8 3.2" />
          <path
            d="M50 28 L55.5 41.5 L69.5 43 L59 52.5 L61.5 66.5 L50 59.5 L38.5 66.5 L41 52.5 L30.5 43 L44.5 41.5 Z"
            fill={engraveColor}
          />
          <path d="M50 28 L55.5 41.5 L50 50 L44.5 41.5 Z" fill={highlightColor} opacity="0.45" />
          <circle cx="50" cy="50" r="4.2" fill={highlightColor} />
        </g>
      );
  }
}

export function CivicMedal({
  badgeId,
  tier,
  earned = true,
  size = "md",
  animateSweep = false,
  className = "",
}: CivicMedalProps) {
  const uid = useId().replace(/:/g, "");
  const px = SIZE_PX[size];
  const palette = TIER_PALETTES[tier];
  const paths = renderOuterSilhouette(badgeId);

  const faceGradId = `face-${uid}`;
  const rimGradId = `rim-${uid}`;
  const sheenGradId = `sheen-${uid}`;
  const clipId = `clip-${uid}`;

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={{ width: px, height: px }}
    >
      <svg
        viewBox="0 0 100 100"
        width={px}
        height={px}
        className="w-full h-full overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={faceGradId} x1="12%" y1="6%" x2="88%" y2="94%">
            <stop offset="0%" stopColor={palette.faceTop} />
            <stop offset="52%" stopColor={palette.faceMid} />
            <stop offset="100%" stopColor={palette.faceBottom} />
          </linearGradient>
          <linearGradient id={rimGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={palette.rimLight} />
            <stop offset="50%" stopColor={palette.faceMid} />
            <stop offset="100%" stopColor={palette.rimDark} />
          </linearGradient>
          <linearGradient id={sheenGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="45%" stopColor="#FFFFFF" stopOpacity="0.6" />
            <stop offset="55%" stopColor="#FFFFFF" stopOpacity="0.2" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          <clipPath id={clipId}>
            <path d={paths.outer} />
          </clipPath>
        </defs>

        {earned ? (
          <g>
            {/* Outer Carved Rim */}
            <path
              d={paths.outer}
              fill={`url(#${faceGradId})`}
              stroke={`url(#${rimGradId})`}
              strokeWidth="2.8"
            />
            {/* Fine Engraved Inner Groove */}
            <path
              d={paths.inner}
              fill="none"
              stroke={palette.recess}
              strokeWidth="1.5"
              opacity="0.85"
            />
            <path
              d={paths.inner}
              fill="none"
              stroke={palette.highlight}
              strokeWidth="0.7"
              opacity="0.55"
              transform="translate(0.4, 0.5)"
            />

            {/* Radial Top Specular Arc */}
            <ellipse
              cx="50"
              cy="28"
              rx="22"
              ry="10"
              fill={palette.highlight}
              opacity="0.2"
              clipPath={`url(#${clipId})`}
            />

            {/* Bespoke Engraved Emblem */}
            {renderCentralEngraving(badgeId, palette.engrave, palette.highlight)}

            {/* One-Time Metallic Light Sweep during Unlock Presentation */}
            {animateSweep && (
              <g clipPath={`url(#${clipId})`}>
                <motion.rect
                  x="-70"
                  y="-15"
                  width="54"
                  height="130"
                  fill={`url(#${sheenGradId})`}
                  transform="rotate(24 50 50)"
                  initial={{ x: -80, opacity: 0 }}
                  animate={{ x: 135, opacity: [0, 0.9, 0] }}
                  transition={{ duration: 0.95, delay: 0.45, ease: [0.22, 1, 0.36, 1] }}
                />
              </g>
            )}
          </g>
        ) : (
          /* Quiet Low-Contrast Etched Locked State */
          <g className="text-slate-400 dark:text-slate-600" opacity="0.48">
            <path
              d={paths.outer}
              fill="currentColor"
              fillOpacity="0.12"
              stroke="currentColor"
              strokeWidth="2"
              strokeDasharray="3 2"
            />
            <path
              d={paths.inner}
              fill="none"
              stroke="currentColor"
              strokeWidth="1.1"
              opacity="0.55"
            />
            <g opacity="0.45">
              {renderCentralEngraving(badgeId, "currentColor", "currentColor")}
            </g>
          </g>
        )}
      </svg>
    </div>
  );
}
