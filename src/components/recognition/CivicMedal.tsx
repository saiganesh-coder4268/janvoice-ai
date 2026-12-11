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
  xs: 32,
  sm: 44,
  md: 74,
  lg: 108,
  hero: 164,
};

interface TierPalette {
  rimBright: string;
  rimMid: string;
  rimDeep: string;
  faceHighlight: string;
  faceTop: string;
  faceMid: string;
  faceLow: string;
  enamelTop: string;
  enamelBottom: string;
  recess: string;
  emblemBright: string;
  emblemMid: string;
  emblemShadow: string;
}

/**
 * Refined satin metallic finishes matching Medal Design System V4:
 * neutral cool silver without blue cast, rich muted bronze, warm champagne gold.
 */
const TIER_PALETTES: Record<MedalTier, TierPalette> = {
  bronze: {
    rimBright: "#F0CAA9",
    rimMid: "#AF7248",
    rimDeep: "#4E2B14",
    faceHighlight: "#F5D9BF",
    faceTop: "#CA8B5F",
    faceMid: "#A2643C",
    faceLow: "#6C3E1F",
    enamelTop: "#2F221B",
    enamelBottom: "#1E1612",
    recess: "#3D200E",
    emblemBright: "#F0CAA9",
    emblemMid: "#C88A5E",
    emblemShadow: "#5C3318",
  },
  silver: {
    // Strictly neutral cool graphite-silver with zero blue tint
    rimBright: "#F7F8F9",
    rimMid: "#BFC1C4",
    rimDeep: "#56585D",
    faceHighlight: "#FAFAFB",
    faceTop: "#D9DBDF",
    faceMid: "#B2B5BA",
    faceLow: "#787B81",
    enamelTop: "#2A2C30",
    enamelBottom: "#1B1C1F",
    recess: "#46494E",
    emblemBright: "#F4F5F6",
    emblemMid: "#C3C6CB",
    emblemShadow: "#62656B",
  },
  gold: {
    rimBright: "#FBF0BA",
    rimMid: "#CFA136",
    rimDeep: "#6D4C0D",
    faceHighlight: "#FDF5CE",
    faceTop: "#E7BE56",
    faceMid: "#C8952A",
    faceLow: "#8D6312",
    enamelTop: "#1C2944",
    enamelBottom: "#121B2E",
    recess: "#5B3E09",
    emblemBright: "#FBF0BA",
    emblemMid: "#D8A93E",
    emblemShadow: "#78530E",
  },
};

interface SilhouetteSpec {
  outer: string;
  collar: string;
  enamelShape: string;
  innerRing: string;
  isCircularRim?: boolean;
}

function getSilhouetteSpec(badgeId: AchievementId): SilhouetteSpec {
  switch (badgeId) {
    case "first-contribution":
      // Chamfered Precision Disc (Bronze)
      return {
        outer: "M50 6 A44 44 0 1 1 49.9 6 Z",
        collar: "M50 11 A39 39 0 1 1 49.9 11 Z",
        enamelShape: "M50 16 A34 34 0 1 1 49.9 16 Z",
        innerRing: "M50 20 A30 30 0 1 1 49.9 20 Z",
        isCircularRim: true,
      };
    case "evidence-contributor":
      // Precision Six-Cut Hexagon (Bronze)
      return {
        outer: "M50 6 L88 28 L88 72 L50 94 L12 72 L12 28 Z",
        collar: "M50 10.5 L84 30 L84 70 L50 89.5 L16 70 L16 30 Z",
        enamelShape: "M50 15.5 L79.5 32.5 L79.5 67.5 L50 84.5 L20.5 67.5 L20.5 32.5 Z",
        innerRing: "M50 20 A30 30 0 1 1 49.9 20 Z",
      };
    case "community-voice":
      // Sculpted Heater Shield Escutcheon (Bronze)
      return {
        outer: "M16 11 H84 V51 Q84 78 50 94 Q16 78 16 51 Z",
        collar: "M20.5 15.5 H79.5 V50.5 Q79.5 74 50 89 Q20.5 74 20.5 50.5 Z",
        enamelShape: "M25 20 H75 V50 Q75 70 50 83.5 Q25 70 25 50 Z",
        innerRing: "M50 24 A25.5 25.5 0 1 1 49.9 24 Z",
      };
    case "persistent-contributor":
      // Cut Architectural Octagon (Silver)
      return {
        outer: "M31 7 H69 L93 31 V69 L69 93 H31 L7 69 V31 Z",
        collar: "M33 11.5 H67 L88.5 33 V67 L67 88.5 H33 L11.5 67 V33 Z",
        enamelShape: "M35.5 16 H64.5 L84 35.5 V64.5 L64.5 84 H35.5 L16 64.5 V35.5 Z",
        innerRing: "M50 21 A29 29 0 1 1 49.9 21 Z",
      };
    case "resolution-supporter":
      // Precision Keystone Shield (Silver)
      return {
        outer: "M19 10 Q50 5 81 10 L87 50 Q80 78 50 94 Q20 78 13 50 Z",
        collar: "M23 14.5 Q50 9.5 77 14.5 L82.5 50 Q76 74 50 89 Q24 74 17.5 50 Z",
        enamelShape: "M27 19 Q50 14.5 73 19 L77.5 49.5 Q72 70 50 83.5 Q28 70 22.5 49.5 Z",
        innerRing: "M50 22 A27.5 27.5 0 1 1 49.9 22 Z",
      };
    case "community-guardian":
      // Faceted Bastion Shield (Silver)
      return {
        outer: "M21 9 H79 L89 27 V53 Q84 78 50 94 Q16 78 11 53 V27 Z",
        collar: "M24.5 13.5 H75.5 L84.5 29 V52.5 Q80 74 50 89 Q20 74 15.5 52.5 V29 Z",
        enamelShape: "M28 18.5 H72 L80 31.5 V52 Q76 70 50 83.5 Q24 70 20 52 V31.5 Z",
        innerRing: "M50 23 A26.5 26.5 0 1 1 49.9 23 Z",
      };
    case "trusted-reporter":
      // Twin-Step Sovereign Seal Disc (Gold)
      return {
        outer: "M50 5 A45 45 0 1 1 49.9 5 Z",
        collar: "M50 10.5 A39.5 39.5 0 1 1 49.9 10.5 Z",
        enamelShape: "M50 16.5 A33.5 33.5 0 1 1 49.9 16.5 Z",
        innerRing: "M50 20.5 A29.5 29.5 0 1 1 49.9 20.5 Z",
        isCircularRim: true,
      };
    case "civic-champion":
    default:
      // Precision Chamfered Eight-Facet Sovereign Rosette (Gold Highest Honor)
      return {
        outer:
          "M50 4 L61 12 L75 11 L82 23 L93 31 L90 45 L96 57 L85 67 L84 81 L70 84 L59 95 L46 90 L34 95 L25 84 L13 79 L15 65 L5 55 L11 43 L8 29 L21 23 L27 11 L41 13 Z",
        collar: "M50 12 A38 38 0 1 1 49.9 12 Z",
        enamelShape: "M50 17.5 A32.5 32.5 0 1 1 49.9 17.5 Z",
        innerRing: "M50 21 A29 29 0 1 1 49.9 21 Z",
        isCircularRim: true,
      };
  }
}

/**
 * Abstract, legible Family B engraved motifs (strictly avoiding arbitrary pins, bells, towers, or cartoon bloat).
 */
function renderAbstractEmblem(
  badgeId: AchievementId,
  bright: string,
  mid: string,
  shadow: string,
  earned: boolean
) {
  const fillLight = earned ? bright : "currentColor";
  const fillMid = earned ? mid : "currentColor";
  const strokeSubtle = earned ? shadow : "currentColor";

  switch (badgeId) {
    case "first-contribution":
      // Abstract rising dual-leaf sprout above clean ground arc
      return (
        <g strokeLinecap="round" strokeLinejoin="round">
          <path d="M35 66 Q50 61 65 66" fill="none" stroke={fillMid} strokeWidth="2.4" />
          <line x1="50" y1="62" x2="50" y2="39" stroke={fillLight} strokeWidth="2.6" />
          <path d="M50 51 Q33 49 32 34 Q47 34 50 48 Z" fill={fillLight} stroke={strokeSubtle} strokeWidth="0.7" />
          <path d="M50 47 Q67 45 68 30 Q53 30 50 44 Z" fill={fillMid} stroke={strokeSubtle} strokeWidth="0.7" />
          <circle cx="50" cy="31" r="2.2" fill={fillLight} />
        </g>
      );

    case "evidence-contributor":
      // Abstract precision optical aperture & viewfinder framing marks
      return (
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M31 38 V31 H38 M62 31 H69 V38 M69 62 V69 H62 M38 69 H31 V62"
            stroke={fillMid}
            strokeWidth="2.6"
          />
          <circle cx="50" cy="50" r="13.5" stroke={fillLight} strokeWidth="2.4" />
          <path d="M44 40 L52 44 M56 41 L58 51 M55 58 L46 56 M41 53 L43 44" stroke={fillMid} strokeWidth="1.35" opacity="0.85" />
          <circle cx="50" cy="50" r="4.8" fill={fillLight} stroke={strokeSubtle} strokeWidth="0.7" />
        </g>
      );

    case "community-voice":
      // Abstract central civic node emitting symmetric harmonic resonance arcs
      return (
        <g fill="none" strokeLinecap="round">
          <path d="M38.5 39 A15.5 15.5 0 0 0 38.5 61" stroke={fillLight} strokeWidth="2.6" />
          <path d="M61.5 39 A15.5 15.5 0 0 1 61.5 61" stroke={fillLight} strokeWidth="2.6" />
          <path d="M31 32.5 A24 24 0 0 0 31 67.5" stroke={fillMid} strokeWidth="2.1" opacity="0.88" />
          <path d="M69 32.5 A24 24 0 0 1 69 67.5" stroke={fillMid} strokeWidth="2.1" opacity="0.88" />
          <polygon points="50,39 58.5,50 50,61 41.5,50" fill={fillLight} stroke={strokeSubtle} strokeWidth="0.7" />
          <circle cx="50" cy="50" r="2.6" fill={strokeSubtle} />
        </g>
      );

    case "persistent-contributor":
      // Abstract steady geometric rhythm: three rising parallel progression chevrons inside horizon gauge
      return (
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="50" cy="50" r="18.5" stroke={fillMid} strokeWidth="1.2" strokeDasharray="1.8 3.2" opacity="0.75" />
          <path d="M37 59 L50 49.5 L63 59" stroke={fillMid} strokeWidth="2.7" opacity="0.8" />
          <path d="M37 50.5 L50 41 L63 50.5" stroke={fillLight} strokeWidth="2.9" />
          <path d="M37 42 L50 32.5 L63 42" stroke={fillLight} strokeWidth="2.9" />
        </g>
      );

    case "resolution-supporter":
      // Abstract completed closure seal: crisp segmented outer ring closing onto central check facet
      return (
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M65 37 A19.5 19.5 0 1 0 68.5 55" stroke={fillMid} strokeWidth="2.6" />
          <path d="M40.5 51 L47.5 58 L66 39" stroke={fillLight} strokeWidth="3.6" />
          <circle cx="50" cy="50" r="23" stroke={fillMid} strokeWidth="0.9" opacity="0.45" />
        </g>
      );

    case "community-guardian":
      // Abstract dual concentric bastion chevrons guarding a core diamond
      return (
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M32 39 L50 28 L68 39 V53 Q68 65 50 73 Q32 65 32 53 Z" stroke={fillMid} strokeWidth="2.2" />
          <path d="M38.5 44 L50 37 L61.5 44 V52 Q61.5 59.5 50 65 Q38.5 59.5 38.5 52 Z" stroke={fillLight} strokeWidth="2" />
          <polygon points="50,43.5 55.5,51 50,58.5 44.5,51" fill={fillLight} stroke={strokeSubtle} strokeWidth="0.6" />
        </g>
      );

    case "trusted-reporter":
      // Minimal engraved laurel arcs flanking a geometric beacon prism
      return (
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M46 70 Q32 66 30 48 Q29.5 38 35 31" stroke={fillMid} strokeWidth="2" />
          <path d="M35 62 L27 57 M32 53 L26 46 M32 43 L29 36" stroke={fillMid} strokeWidth="2" />
          <path d="M54 70 Q68 66 70 48 Q70.5 38 65 31" stroke={fillMid} strokeWidth="2" />
          <path d="M65 62 L73 57 M68 53 L74 46 M68 43 L71 36" stroke={fillMid} strokeWidth="2" />
          <polygon points="50,33 58,50 50,64 42,50" fill={fillLight} stroke={strokeSubtle} strokeWidth="0.7" />
          <polygon points="50,33 58,50 50,50" fill={fillMid} opacity="0.65" />
        </g>
      );

    case "civic-champion":
    default:
      // Sculpted multi-faceted 8-point sovereign star & crisp hairline ring
      return (
        <g>
          <circle cx="50" cy="50" r="21" fill="none" stroke={fillMid} strokeWidth="0.9" opacity="0.55" />
          <path
            d="M50 28 L54 43 L68 38 L58 49 L72 56 L56 56 L58 70 L50 59 L42 70 L44 56 L28 56 L42 49 L32 38 L46 43 Z"
            fill={fillMid}
            stroke={strokeSubtle}
            strokeWidth="0.6"
          />
          <polygon points="50,31 54.4,45.6 69,50 54.4,54.4 50,69 45.6,54.4 31,50 45.6,45.6" fill={fillLight} />
          <polygon points="50,31 54.4,45.6 50,50" fill={fillMid} opacity="0.55" />
          <polygon points="50,69 45.6,54.4 50,50" fill={fillMid} opacity="0.75" />
          <circle cx="50" cy="50" r="3" fill={strokeSubtle} />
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
  const pal = TIER_PALETTES[tier];
  const geo = getSilhouetteSpec(badgeId);
  const showMicroDetail = size !== "xs";

  const faceGrad = `jvFace-${uid}`;
  const rimGrad = `jvRim-${uid}`;
  const enamelGrad = `jvEnm-${uid}`;
  const sheenGrad = `jvSheen-${uid}`;
  const clipId = `jvClip-${uid}`;
  const shadowId = `jvShadow-${uid}`;

  return (
    <div
      className={`group/badge relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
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
          <radialGradient id={faceGrad} cx="35%" cy="28%" r="74%" fx="29%" fy="22%">
            <stop offset="0%" stopColor={pal.faceHighlight} />
            <stop offset="30%" stopColor={pal.faceTop} />
            <stop offset="70%" stopColor={pal.faceMid} />
            <stop offset="100%" stopColor={pal.faceLow} />
          </radialGradient>

          <linearGradient id={rimGrad} x1="10%" y1="6%" x2="90%" y2="94%">
            <stop offset="0%" stopColor={pal.rimBright} />
            <stop offset="48%" stopColor={pal.rimMid} />
            <stop offset="100%" stopColor={pal.rimDeep} />
          </linearGradient>

          <linearGradient id={enamelGrad} x1="15%" y1="10%" x2="85%" y2="90%">
            <stop offset="0%" stopColor={pal.enamelTop} />
            <stop offset="100%" stopColor={pal.enamelBottom} />
          </linearGradient>

          <linearGradient id={sheenGrad} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="46%" stopColor="#FFFFFF" stopOpacity="0.52" />
            <stop offset="56%" stopColor="#FFFFFF" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>

          <filter id={shadowId} x="-15%" y="-15%" width="130%" height="135%">
            <feDropShadow dx="0" dy="3" stdDeviation="2.2" floodColor="#000000" floodOpacity="0.28" />
          </filter>

          <clipPath id={clipId}>
            <path d={geo.outer} />
          </clipPath>
        </defs>

        {earned ? (
          <g filter={showMicroDetail ? `url(#${shadowId})` : undefined}>
            {/* 1. Struck Machined Metallic Silhouette */}
            <path d={geo.outer} fill={`url(#${rimGrad})`} />
            <path
              d={geo.outer}
              fill={`url(#${faceGrad})`}
              stroke={`url(#${rimGrad})`}
              strokeWidth="2.4"
            />

            {/* Optional precision milled edge ticks on circular/rosette medallions */}
            {geo.isCircularRim && showMicroDetail && (
              <circle
                cx="50"
                cy="50"
                r="37.5"
                fill="none"
                stroke={pal.recess}
                strokeWidth="1.2"
                strokeDasharray="1.1 1.75"
                opacity="0.48"
              />
            )}

            {/* 2. Chamfered Inner Collar Catchline */}
            <path
              d={geo.collar}
              fill="none"
              stroke={pal.rimBright}
              strokeWidth="0.7"
              opacity="0.46"
            />

            {/* 3. Matte Deep Enamel Central Core */}
            <path d={geo.enamelShape} fill={`url(#${enamelGrad})`} />
            <path
              d={geo.enamelShape}
              fill="none"
              stroke={pal.recess}
              strokeWidth="1.3"
              opacity="0.9"
            />

            {/* 4. Subtle Brushed Enamel Perimeter Guide Ring */}
            {showMicroDetail && (
              <path
                d={geo.innerRing}
                fill="none"
                stroke={pal.emblemMid}
                strokeWidth="0.6"
                opacity="0.34"
              />
            )}

            {/* 5. Minimal Abstract Engraved Symbol */}
            {renderAbstractEmblem(
              badgeId,
              pal.emblemBright,
              pal.emblemMid,
              pal.emblemShadow,
              true
            )}

            {/* 6. Controlled Specular Sweep on Unlock or Hover */}
            <g clipPath={`url(#${clipId})`}>
              {animateSweep ? (
                <motion.rect
                  x="-70"
                  y="-15"
                  width="46"
                  height="130"
                  fill={`url(#${sheenGrad})`}
                  transform="rotate(24 50 50)"
                  initial={{ x: -85, opacity: 0 }}
                  animate={{ x: 140, opacity: [0, 0.9, 0] }}
                  transition={{ duration: 0.9, delay: 0.35, ease: [0.22, 1, 0.36, 1] }}
                />
              ) : (
                <rect
                  x="-70"
                  y="-15"
                  width="42"
                  height="130"
                  fill={`url(#${sheenGrad})`}
                  transform="rotate(24 50 50)"
                  className="transition-transform duration-700 ease-out group-hover/badge:translate-x-[185px]"
                />
              )}
            </g>
          </g>
        ) : (
          /* Clean Graphite Un-Minted Die (No Bluish Cast, Clear in Light & Dark Modes) */
          <g className="text-neutral-500 dark:text-neutral-500" opacity="0.58">
            <path
              d={geo.outer}
              fill="currentColor"
              fillOpacity="0.07"
              stroke="currentColor"
              strokeWidth="1.65"
              strokeDasharray="3 2.2"
            />
            <path
              d={geo.enamelShape}
              fill="none"
              stroke="currentColor"
              strokeWidth="0.9"
              opacity="0.45"
            />
            <g opacity="0.55">
              {renderAbstractEmblem(
                badgeId,
                "currentColor",
                "currentColor",
                "currentColor",
                false
              )}
            </g>
          </g>
        )}
      </svg>
    </div>
  );
}
