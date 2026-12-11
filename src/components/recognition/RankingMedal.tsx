"use client";

import { useId } from "react";
import { motion } from "framer-motion";

export type RankingPosition = 1 | 2 | 3;

interface RankingMedalProps {
  rank: RankingPosition;
  size?: "sm" | "md" | "lg" | "hero";
  interactive?: boolean;
  className?: string;
}

const SIZE_MAP: Record<NonNullable<RankingMedalProps["size"]>, { w: number; h: number }> = {
  sm: { w: 40, h: 48 },
  md: { w: 68, h: 82 },
  lg: { w: 92, h: 112 },
  hero: { w: 112, h: 136 },
};

interface MetalFinish {
  label: string;
  rimBright: string;
  rimMid: string;
  rimDark: string;
  faceHighlight: string;
  faceUpper: string;
  faceMid: string;
  faceLower: string;
  wellTop: string;
  wellBottom: string;
  recessStroke: string;
  engraveDark: string;
  engraveHighlight: string;
  starLightFacet: string;
  starShadowFacet: string;
  ribbonPrimary: string;
  ribbonDeep: string;
  ribbonTrim: string;
}

const METAL_FINISHES: Record<RankingPosition, MetalFinish> = {
  1: {
    label: "Gold Ranking Medal",
    rimBright: "#FBF0B9",
    rimMid: "#CFA034",
    rimDark: "#704E0D",
    faceHighlight: "#FDF5CE",
    faceUpper: "#E8BF55",
    faceMid: "#C9962B",
    faceLower: "#8F6512",
    wellTop: "#BF8D23",
    wellBottom: "#A07316",
    recessStroke: "#6E4C0C",
    engraveDark: "#5A3D08",
    engraveHighlight: "#F7E29B",
    starLightFacet: "#FCECA8",
    starShadowFacet: "#8B6110",
    ribbonPrimary: "#1B2B4B",
    ribbonDeep: "#101B32",
    ribbonTrim: "#DCB044",
  },
  2: {
    // Neutral cool silver without blue cast
    label: "Silver Ranking Medal",
    rimBright: "#F8F8F9",
    rimMid: "#BCBEC2",
    rimDark: "#5E6167",
    faceHighlight: "#FAFAFB",
    faceUpper: "#DCDEDF",
    faceMid: "#B4B7BC",
    faceLower: "#7B7E84",
    wellTop: "#ADB0B5",
    wellBottom: "#8D9096",
    recessStroke: "#53565C",
    engraveDark: "#45484E",
    engraveHighlight: "#F2F3F4",
    starLightFacet: "#F7F8F8",
    starShadowFacet: "#75787E",
    ribbonPrimary: "#2B2E33",
    ribbonDeep: "#1B1D21",
    ribbonTrim: "#C6C9CE",
  },
  3: {
    // Muted architectural bronze with copper warmth
    label: "Bronze Ranking Medal",
    rimBright: "#F1CDB0",
    rimMid: "#AF7248",
    rimDark: "#522E16",
    faceHighlight: "#F5D7BE",
    faceUpper: "#CE8F62",
    faceMid: "#A6683F",
    faceLower: "#6F3F20",
    wellTop: "#9B6038",
    wellBottom: "#7C4927",
    recessStroke: "#4C2912",
    engraveDark: "#3C1E0B",
    engraveHighlight: "#ECC3A2",
    starLightFacet: "#F0CAA9",
    starShadowFacet: "#6D3E1E",
    ribbonPrimary: "#3D261B",
    ribbonDeep: "#271710",
    ribbonTrim: "#BA7D52",
  },
};

/**
 * Family A — Top Three Leaderboard Ranking Medals (1st Gold, 2nd Silver, 3rd Bronze).
 * Shared precision-machined circular metalwork: multi-step milled edge, radial brushed
 * face, symmetrical engraved laurel wreath, faceted 4-point center star, and swallowtail ribbon.
 */
export function RankingMedal({
  rank,
  size = "lg",
  interactive = true,
  className = "",
}: RankingMedalProps) {
  const uid = useId().replace(/:/g, "");
  const fin = METAL_FINISHES[rank];
  const dims = SIZE_MAP[size];

  const rimGrad = `rkRim-${uid}`;
  const faceGrad = `rkFace-${uid}`;
  const wellGrad = `rkWell-${uid}`;
  const ribbonGrad = `rkRib-${uid}`;
  const sheenGrad = `rkSheen-${uid}`;
  const clipCoin = `rkClip-${uid}`;
  const dropShadow = `rkDrop-${uid}`;

  return (
    <div
      className={`group/medal relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={{ width: dims.w, height: dims.h }}
      aria-label={fin.label}
    >
      <svg
        viewBox="0 0 120 146"
        width={dims.w}
        height={dims.h}
        className="w-full h-full overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={rimGrad} x1="12%" y1="6%" x2="88%" y2="94%">
            <stop offset="0%" stopColor={fin.rimBright} />
            <stop offset="45%" stopColor={fin.rimMid} />
            <stop offset="100%" stopColor={fin.rimDark} />
          </linearGradient>

          <radialGradient id={faceGrad} cx="36%" cy="28%" r="72%" fx="30%" fy="22%">
            <stop offset="0%" stopColor={fin.faceHighlight} />
            <stop offset="28%" stopColor={fin.faceUpper} />
            <stop offset="68%" stopColor={fin.faceMid} />
            <stop offset="100%" stopColor={fin.faceLower} />
          </radialGradient>

          <linearGradient id={wellGrad} x1="20%" y1="15%" x2="80%" y2="88%">
            <stop offset="0%" stopColor={fin.wellTop} />
            <stop offset="100%" stopColor={fin.wellBottom} />
          </linearGradient>

          <linearGradient id={ribbonGrad} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={fin.ribbonDeep} />
            <stop offset="32%" stopColor={fin.ribbonPrimary} />
            <stop offset="100%" stopColor={fin.ribbonDeep} />
          </linearGradient>

          <linearGradient id={sheenGrad} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="46%" stopColor="#FFFFFF" stopOpacity="0.48" />
            <stop offset="56%" stopColor="#FFFFFF" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>

          <filter id={dropShadow} x="-14%" y="-12%" width="128%" height="132%">
            <feDropShadow dx="0" dy="3.2" stdDeviation="2.4" floodColor="#000000" floodOpacity="0.28" />
          </filter>

          <clipPath id={clipCoin}>
            <circle cx="60" cy="56" r="46" />
          </clipPath>
        </defs>

        {/* Forked Swallowtail Suspension Ribbon */}
        <g filter={`url(#${dropShadow})`}>
          <path
            d="M41.5 88 L41.5 137.5 L60 127 L78.5 137.5 L78.5 88 Z"
            fill={`url(#${ribbonGrad})`}
            stroke={fin.ribbonDeep}
            strokeWidth="0.9"
          />
          <path
            d="M45 90 L45 132.4 L60 123.6 L75 132.4 L75 90"
            fill="none"
            stroke={fin.ribbonTrim}
            strokeWidth="1.5"
            opacity="0.92"
          />
          <path
            d="M48.5 92 L48.5 129.5 L60 122.4 L71.5 129.5 L71.5 92"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="0.45"
            opacity="0.16"
          />
          {/* Subtle shadow cast by medallion over ribbon top */}
          <ellipse cx="60" cy="98" rx="19.5" ry="6.5" fill="#000000" opacity="0.34" />
        </g>

        {/* Precision Circular Medallion */}
        <g filter={`url(#${dropShadow})`}>
          {/* 1. Outer Machined Coin Bevel */}
          <circle cx="60" cy="56" r="47.2" fill={`url(#${rimGrad})`} />

          {/* Subtle reeded edge flutes around the outer bevel */}
          <circle
            cx="60"
            cy="56"
            r="46.2"
            fill="none"
            stroke={fin.rimDark}
            strokeWidth="1.65"
            strokeDasharray="1.15 1.85"
            opacity="0.52"
          />

          {/* 2. Brushed Satin Primary Face */}
          <circle cx="60" cy="56" r="44.2" fill={`url(#${faceGrad})`} />

          {/* Soft directional radial brushed-metal sheen wedges */}
          <g clipPath={`url(#${clipCoin})`} opacity="0.14">
            <path d="M60 56 L12 10 L38 6 Z" fill="#FFFFFF" />
            <path d="M60 56 L108 102 L82 106 Z" fill="#FFFFFF" />
            <path d="M60 56 L112 36 L106 64 Z" fill="#000000" />
            <path d="M60 56 L8 76 L14 48 Z" fill="#000000" />
          </g>

          {/* 3. Outer Precision Recessed Step */}
          <circle
            cx="60"
            cy="56"
            r="39.8"
            fill="none"
            stroke={fin.recessStroke}
            strokeWidth="1.15"
            opacity="0.72"
          />
          <circle
            cx="60"
            cy="56"
            r="39"
            fill="none"
            stroke={fin.engraveHighlight}
            strokeWidth="0.65"
            opacity="0.55"
          />

          {/* 4. Central Recessed Satin Dish */}
          <circle cx="60" cy="56" r="35.6" fill={`url(#${wellGrad})`} />
          <circle
            cx="60"
            cy="56"
            r="35.6"
            fill="none"
            stroke={fin.recessStroke}
            strokeWidth="1.2"
            opacity="0.82"
          />
          <circle
            cx="60"
            cy="56"
            r="34.7"
            fill="none"
            stroke={fin.engraveHighlight}
            strokeWidth="0.55"
            opacity="0.42"
          />

          {/* 5. Symmetrical Engraved Laurel Wreath */}
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            {/* Left & right main curving stems crossing at bottom */}
            <path
              d="M65.5 81.5 Q42 82.5 32.5 64 Q27 50 35 34"
              stroke={fin.engraveDark}
              strokeWidth="1.45"
              opacity="0.82"
            />
            <path
              d="M54.5 81.5 Q78 82.5 87.5 64 Q93 50 85 34"
              stroke={fin.engraveDark}
              strokeWidth="1.45"
              opacity="0.82"
            />

            {/* Sculpted engraved laurel leaf pairs — Left branch */}
            {[
              { p: "M53 81 Q47 84 42 79.5 Q47.5 77 53 81 Z", angle: 0 },
              { p: "M46 78 Q38.5 79.5 34 73.5 Q40.5 72 46 78 Z", angle: 0 },
              { p: "M40 72.5 Q32 72.5 29.5 65.5 Q36 66 40 72.5 Z", angle: 0 },
              { p: "M35.5 65 Q28 63 27.5 55.5 Q33.5 57.5 35.5 65 Z", angle: 0 },
              { p: "M33.5 56.5 Q27 53 28.5 45.5 Q34 48.5 33.5 56.5 Z", angle: 0 },
              { p: "M34 47.5 Q29.5 42.5 32.5 35.5 Q36.5 39.5 34 47.5 Z", angle: 0 },
              { p: "M37 39.5 Q35 33.5 40 28.5 Q41 34 37 39.5 Z", angle: 0 },
              // Inside complementary leaves
              { p: "M45.5 76.5 Q44 70.5 49.5 68.5 Q50.5 73.5 45.5 76.5 Z", angle: 0 },
              { p: "M39 69 Q39 62.5 45 62 Q44.5 66.5 39 69 Z", angle: 0 },
              { p: "M35.5 60 Q36.5 53.5 42.5 54 Q40.5 58 35.5 60 Z", angle: 0 },
              { p: "M34.5 50.5 Q37 44.5 42.5 46 Q40 49.5 34.5 50.5 Z", angle: 0 },
              { p: "M36 42 Q40 37 45 39.5 Q41 42.5 36 42 Z", angle: 0 },
            ].map((leaf, i) => (
              <path
                key={`ll-${i}`}
                d={leaf.p}
                fill={i % 2 === 0 ? fin.faceUpper : fin.faceHighlight}
                stroke={fin.engraveDark}
                strokeWidth="0.7"
                opacity="0.92"
              />
            ))}

            {/* Mirror Right branch cleanly around cx = 60 */}
            <g transform="translate(120, 0) scale(-1, 1)">
              {[
                { p: "M53 81 Q47 84 42 79.5 Q47.5 77 53 81 Z" },
                { p: "M46 78 Q38.5 79.5 34 73.5 Q40.5 72 46 78 Z" },
                { p: "M40 72.5 Q32 72.5 29.5 65.5 Q36 66 40 72.5 Z" },
                { p: "M35.5 65 Q28 63 27.5 55.5 Q33.5 57.5 35.5 65 Z" },
                { p: "M33.5 56.5 Q27 53 28.5 45.5 Q34 48.5 33.5 56.5 Z" },
                { p: "M34 47.5 Q29.5 42.5 32.5 35.5 Q36.5 39.5 34 47.5 Z" },
                { p: "M37 39.5 Q35 33.5 40 28.5 Q41 34 37 39.5 Z" },
                { p: "M45.5 76.5 Q44 70.5 49.5 68.5 Q50.5 73.5 45.5 76.5 Z" },
                { p: "M39 69 Q39 62.5 45 62 Q44.5 66.5 39 69 Z" },
                { p: "M35.5 60 Q36.5 53.5 42.5 54 Q40.5 58 35.5 60 Z" },
                { p: "M34.5 50.5 Q37 44.5 42.5 46 Q40 49.5 34.5 50.5 Z" },
                { p: "M36 42 Q40 37 45 39.5 Q41 42.5 36 42 Z" },
              ].map((leaf, i) => (
                <path
                  key={`rl-${i}`}
                  d={leaf.p}
                  fill={i % 2 === 0 ? fin.faceHighlight : fin.faceMid}
                  stroke={fin.engraveDark}
                  strokeWidth="0.7"
                  opacity="0.92"
                />
              ))}
            </g>
          </g>

          {/* 6. Minimal Faceted Four-Point Center Star (Identical relief across all 3 ranks) */}
          <g>
            {/* Top-Left / Bottom-Left light vs shadow facets */}
            <polygon points="60,56 60,40.5 55.6,51.6" fill={fin.starLightFacet} />
            <polygon points="60,56 60,40.5 64.4,51.6" fill={fin.faceMid} />
            <polygon points="60,56 75.5,56 64.4,51.6" fill={fin.faceHighlight} />
            <polygon points="60,56 75.5,56 64.4,60.4" fill={fin.starShadowFacet} />
            <polygon points="60,56 60,71.5 64.4,60.4" fill={fin.starShadowFacet} />
            <polygon points="60,56 60,71.5 55.6,60.4" fill={fin.faceMid} />
            <polygon points="60,56 44.5,56 55.6,60.4" fill={fin.faceMid} />
            <polygon points="60,56 44.5,56 55.6,51.6" fill={fin.starLightFacet} />
            <path
              d="M60 40.5 L64.4 51.6 L75.5 56 L64.4 60.4 L60 71.5 L55.6 60.4 L44.5 56 L55.6 51.6 Z"
              fill="none"
              stroke={fin.engraveDark}
              strokeWidth="0.6"
              opacity="0.55"
            />
          </g>

          {/* 7. Restrained Hover Specular Sheen */}
          {interactive && (
            <g clipPath={`url(#${clipCoin})`}>
              <motion.rect
                x="-65"
                y="-10"
                width="44"
                height="135"
                fill={`url(#${sheenGrad})`}
                transform="rotate(24 60 56)"
                className="transition-transform duration-700 ease-out group-hover/medal:translate-x-[185px]"
              />
            </g>
          )}
        </g>
      </svg>
    </div>
  );
}
