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
  xs: 30,
  sm: 42,
  md: 64,
  lg: 92,
  hero: 156,
};

interface TierPalette {
  rimLight: string;
  rimMid: string;
  rimDark: string;
  faceHighlight: string;
  faceTop: string;
  faceMid: string;
  faceBottom: string;
  dishTop: string;
  dishBottom: string;
  recess: string;
  engrave: string;
  specEdge: string;
  glowTint: string;
}

const TIER_PALETTES: Record<MedalTier, TierPalette> = {
  bronze: {
    rimLight: "#FAD2AF",
    rimMid: "#C87E4B",
    rimDark: "#5A2C11",
    faceHighlight: "#FCE3CB",
    faceTop: "#DF9C6B",
    faceMid: "#B66A36",
    faceBottom: "#713815",
    dishTop: "#A45B2A",
    dishBottom: "#86461D",
    recess: "#4D240B",
    engrave: "#311404",
    specEdge: "#FFE7D1",
    glowTint: "rgba(180, 106, 54, 0.28)",
  },
  silver: {
    rimLight: "#FFFFFF",
    rimMid: "#CBD5E1",
    rimDark: "#475569",
    faceHighlight: "#FFFFFF",
    faceTop: "#F8FAFC",
    faceMid: "#CBD5E1",
    faceBottom: "#7C8BA1",
    dishTop: "#B7C4D4",
    dishBottom: "#8B9AAF",
    recess: "#5B697D",
    engrave: "#1E293B",
    specEdge: "#FFFFFF",
    glowTint: "rgba(148, 163, 184, 0.3)",
  },
  gold: {
    rimLight: "#FFFBE0",
    rimMid: "#E6B442",
    rimDark: "#784D06",
    faceHighlight: "#FFFDF0",
    faceTop: "#FCE38A",
    faceMid: "#DDA42F",
    faceBottom: "#9A660C",
    dishTop: "#D29822",
    dishBottom: "#AC7510",
    recess: "#6E4705",
    engrave: "#422701",
    specEdge: "#FFF8D4",
    glowTint: "rgba(218, 165, 32, 0.34)",
  },
};

interface SilhouetteGeometry {
  outer: string;
  bevel: string;
  dishCircleR?: number;
  inner: string;
  mintRing?: boolean;
}

function renderOuterSilhouette(badgeId: AchievementId): SilhouetteGeometry {
  switch (badgeId) {
    case "first-contribution":
      // Beveled Civic Plinth Lozenge (Bronze Foundation)
      return {
        outer: "M50 4 L92 43 Q96 50 92 57 L50 96 L8 57 Q4 50 8 43 Z",
        bevel: "M50 10 L86 45 Q89 50 86 55 L50 90 L14 55 Q11 50 14 45 Z",
        inner: "M50 18 L79 47 L79 53 L50 82 L21 53 L21 47 Z",
        dishCircleR: 25,
      };
    case "evidence-contributor":
      // Sculpted Six-Facet Aperture Medallion (Bronze Evidence)
      return {
        outer: "M50 4 L89 26 L89 74 L50 96 L11 74 L11 26 Z",
        bevel: "M50 10 L83 29 L83 71 L50 90 L17 71 L17 29 Z",
        inner: "M50 17 L77 33 L77 67 L50 83 L23 67 L23 33 Z",
        dishCircleR: 27,
      };
    case "community-voice":
      // Heraldic Pennant Escutcheon (Bronze Corroboration)
      return {
        outer: "M13 9 L87 9 L87 56 Q87 76 50 95 Q13 76 13 56 Z",
        bevel: "M19 15 L81 15 L81 55 Q81 71 50 88 Q19 71 19 55 Z",
        inner: "M25 21 L75 21 L75 54 Q75 67 50 81 Q25 67 25 54 Z",
        dishCircleR: 24,
      };
    case "persistent-contributor":
      // Precision 8-Point Cut Compass Octagon (Silver Persistence)
      return {
        outer: "M31 6 L69 6 L94 31 L94 69 L69 94 L31 94 L6 69 L6 31 Z",
        bevel: "M34 12 L66 12 L88 34 L88 66 L66 88 L34 88 L12 66 L12 34 Z",
        inner: "M50 18 A32 32 0 1 1 49.9 18 Z",
        dishCircleR: 28,
        mintRing: true,
      };
    case "resolution-supporter":
      // Civic Keystone Arch Crest (Silver Verified Outcome)
      return {
        outer: "M17 13 Q50 2 83 13 L91 52 L67 93 L33 93 L9 52 Z",
        bevel: "M22 18 Q50 9 78 18 L85 51 L63 87 L37 87 L15 51 Z",
        inner: "M28 24 Q50 16 72 24 L78 51 L59 80 L41 80 L22 51 Z",
        dishCircleR: 26,
        mintRing: true,
      };
    case "community-guardian":
      // Crowned Shoulder Heater Bastion Shield (Silver Guardian)
      return {
        outer: "M11 16 L36 7 L50 13 L64 7 L89 16 L85 57 Q78 81 50 96 Q22 81 15 57 Z",
        bevel: "M17 21 L38 13 L50 18 L62 13 L83 21 L79 55 Q73 75 50 89 Q27 75 21 55 Z",
        inner: "M24 27 L40 21 L50 25 L60 21 L76 27 L73 54 Q68 69 50 81 Q32 69 27 54 Z",
        dishCircleR: 25,
        mintRing: true,
      };
    case "trusted-reporter":
      // 16-Flute Coin-Edge Mint Sovereign Seal (Gold Trust)
      return {
        outer:
          "M50 3 L59 8 L69 6 L76 14 L86 16 L89 26 L96 34 L94 44 L97 54 L91 63 L90 73 L81 79 L76 89 L66 91 L58 96 L48 95 L38 97 L30 90 L20 89 L16 79 L7 72 L9 62 L3 53 L7 43 L6 33 L14 26 L17 16 L27 14 L34 6 L44 8 Z",
        bevel: "M50 11 A39 39 0 1 1 49.9 11 Z",
        inner: "M50 17 A33 33 0 1 1 49.9 17 Z",
        dishCircleR: 29,
        mintRing: true,
      };
    case "civic-champion":
    default:
      // Imperial 10-Point Crowned Civic Star Rosette (Gold Highest Honor)
      return {
        outer:
          "M50 2 L59 17 L76 9 L76 27 L94 31 L84 46 L97 60 L81 69 L85 87 L67 84 L58 98 L50 87 L42 98 L33 84 L15 87 L19 69 L3 60 L16 46 L6 31 L24 27 L24 9 L41 17 Z",
        bevel: "M50 13 A37 37 0 1 1 49.9 13 Z",
        inner: "M50 19 A31 31 0 1 1 49.9 19 Z",
        dishCircleR: 28,
        mintRing: true,
      };
  }
}

function renderLaurelArcs(engrave: string, specEdge: string) {
  return (
    <g fill="none" strokeLinecap="round">
      {/* Left laurel stem & paired leaves */}
      <path d="M36 70 Q23 55 29 33" stroke={engrave} strokeWidth="2.1" opacity="0.85" />
      <path
        d="M32 63 L24 58 M30 55 L22 49 M29 46 L23 40 M30 38 L27 32"
        stroke={engrave}
        strokeWidth="2.2"
        opacity="0.9"
      />
      <path
        d="M32 63 L24 58 M30 55 L22 49 M29 46 L23 40"
        stroke={specEdge}
        strokeWidth="0.7"
        opacity="0.45"
        transform="translate(0.5, 0.5)"
      />
      {/* Right laurel stem & paired leaves */}
      <path d="M64 70 Q77 55 71 33" stroke={engrave} strokeWidth="2.1" opacity="0.85" />
      <path
        d="M68 63 L76 58 M70 55 L78 49 M71 46 L77 40 M70 38 L73 32"
        stroke={engrave}
        strokeWidth="2.2"
        opacity="0.9"
      />
      <path
        d="M68 63 L76 58 M70 55 L78 49 M71 46 L77 40"
        stroke={specEdge}
        strokeWidth="0.7"
        opacity="0.45"
        transform="translate(-0.5, 0.5)"
      />
    </g>
  );
}

function renderCentralEngraving(
  badgeId: AchievementId,
  engrave: string,
  specEdge: string,
  earned: boolean
) {
  switch (badgeId) {
    case "first-contribution":
      return (
        <g>
          {/* Fluted civic plinth & rising signal obelisk */}
          <path d="M35 67 L65 67 M39 61 L61 61" stroke={engrave} strokeWidth="3.2" strokeLinecap="round" />
          <path
            d="M44 59 L46 33 L50 26 L54 33 L56 59 Z"
            fill={engrave}
          />
          {earned && (
            <path d="M50 26 L54 33 L55 59 L50 59 Z" fill={specEdge} opacity="0.28" />
          )}
          <circle cx="50" cy="36" r="2.1" fill={specEdge} opacity="0.85" />
        </g>
      );

    case "evidence-contributor":
      return (
        <g>
          {/* Architectural viewfinder lens */}
          <polygon
            points="50,27 69,38 69,62 50,73 31,62 31,38"
            fill="none"
            stroke={engrave}
            strokeWidth="3.1"
            strokeLinejoin="round"
          />
          <circle cx="50" cy="50" r="10.5" fill="none" stroke={engrave} strokeWidth="3" />
          <circle cx="50" cy="50" r="4" fill={engrave} />
          {earned && (
            <circle cx="48.8" cy="48.5" r="1.4" fill={specEdge} opacity="0.9" />
          )}
        </g>
      );

    case "community-voice":
      return (
        <g fill="none" strokeLinecap="round">
          <line x1="50" y1="27" x2="50" y2="70" stroke={engrave} strokeWidth="3.5" />
          <path d="M39 36 A15 15 0 0 0 39 61 M61 36 A15 15 0 0 1 61 61" stroke={engrave} strokeWidth="2.9" />
          <path d="M31 30 A23 23 0 0 0 31 67 M69 30 A23 23 0 0 1 69 67" stroke={engrave} strokeWidth="2.2" opacity="0.85" />
          <circle cx="50" cy="48" r="3.2" fill={specEdge} />
        </g>
      );

    case "persistent-contributor":
      return (
        <g fill="none">
          <circle cx="50" cy="50" r="22" stroke={engrave} strokeWidth="1.8" strokeDasharray="2.2 3.2" />
          <path
            d="M50 23 L56.5 44 L77 50 L56.5 56 L50 77 L43.5 56 L23 50 L43.5 44 Z"
            fill={engrave}
          />
          {earned && (
            <>
              <path d="M50 23 L56.5 44 L50 50 Z" fill={specEdge} opacity="0.48" />
              <path d="M50 77 L43.5 56 L50 50 Z" fill={specEdge} opacity="0.25" />
            </>
          )}
          <circle cx="50" cy="50" r="3" fill={specEdge} />
        </g>
      );

    case "resolution-supporter":
      return (
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          {renderLaurelArcs(engrave, specEdge)}
          <path d="M37 64 L63 64 M40 64 L40 48 A10 10 0 0 1 60 48 L60 64" stroke={engrave} strokeWidth="2.8" />
          <polygon points="46,27 54,27 52,39 48,39" fill={engrave} />
          <path d="M44.5 53 L48.5 57.5 L56.5 49" stroke={engrave} strokeWidth="2.8" />
        </g>
      );

    case "community-guardian":
      return (
        <g fill="none" strokeLinecap="round">
          {renderLaurelArcs(engrave, specEdge)}
          <path d="M50 30 L50 68 M43 66 L57 66" stroke={engrave} strokeWidth="3.2" />
          <path d="M40 39 H60 L58 55 L50 61 L42 55 Z" fill={engrave} opacity="0.9" />
          {earned && (
            <path d="M50 39 H60 L58 55 L50 61 Z" fill={specEdge} opacity="0.24" />
          )}
        </g>
      );

    case "trusted-reporter":
      return (
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          {renderLaurelArcs(engrave, specEdge)}
          <circle cx="50" cy="50" r="15" stroke={engrave} strokeWidth="2.2" />
          <path d="M41.5 50.5 L47.5 56.5 L59.5 43.5" stroke={engrave} strokeWidth="3.8" />
          {earned && (
            <path d="M41.5 50.5 L47.5 56.5 L59.5 43.5" stroke={specEdge} strokeWidth="1" opacity="0.55" transform="translate(0, -0.7)" />
          )}
        </g>
      );

    case "civic-champion":
    default:
      return (
        <g fill="none">
          {renderLaurelArcs(engrave, specEdge)}
          <path
            d="M50 28 L55 41 L68 42.5 L58.5 51.5 L61 65 L50 58.5 L39 65 L41.5 51.5 L32 42.5 L45 41 Z"
            fill={engrave}
          />
          {earned && (
            <path d="M50 28 L55 41 L50 49 L45 41 Z" fill={specEdge} opacity="0.45" />
          )}
          <circle cx="50" cy="49" r="3.4" fill={specEdge} />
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
  const geo = renderOuterSilhouette(badgeId);

  const faceRadialId = `faceRad-${uid}`;
  const rimLinearId = `rimLin-${uid}`;
  const dishGradId = `dishGrad-${uid}`;
  const sheenGradId = `sheen-${uid}`;
  const clipId = `clip-${uid}`;
  const dropShadowId = `shadow-${uid}`;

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
          {/* Radial studio key-light gradient across milled bullion surface */}
          <radialGradient id={faceRadialId} cx="34%" cy="26%" r="76%" fx="28%" fy="20%">
            <stop offset="0%" stopColor={palette.faceHighlight} />
            <stop offset="28%" stopColor={palette.faceTop} />
            <stop offset="68%" stopColor={palette.faceMid} />
            <stop offset="100%" stopColor={palette.faceBottom} />
          </radialGradient>

          {/* Directional bevel rim gradient */}
          <linearGradient id={rimLinearId} x1="8%" y1="6%" x2="92%" y2="94%">
            <stop offset="0%" stopColor={palette.rimLight} />
            <stop offset="45%" stopColor={palette.rimMid} />
            <stop offset="100%" stopColor={palette.rimDark} />
          </linearGradient>

          {/* Sunken central dish gradient (inverted light direction for real deboss depth!) */}
          <linearGradient id={dishGradId} x1="85%" y1="85%" x2="15%" y2="15%">
            <stop offset="0%" stopColor={palette.dishTop} />
            <stop offset="55%" stopColor={palette.dishBottom} />
            <stop offset="100%" stopColor={palette.recess} />
          </linearGradient>

          {/* Specular sweep overlay */}
          <linearGradient id={sheenGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="44%" stopColor="#FFFFFF" stopOpacity="0.65" />
            <stop offset="56%" stopColor="#FFFFFF" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>

          <filter id={dropShadowId} x="-15%" y="-15%" width="130%" height="135%">
            <feDropShadow dx="0" dy="3" stdDeviation="2.5" floodColor={palette.engrave} floodOpacity="0.34" />
          </filter>

          <clipPath id={clipId}>
            <path d={geo.outer} />
          </clipPath>
        </defs>

        {earned ? (
          <g filter={size !== "xs" ? `url(#${dropShadowId})` : undefined}>
            {/* 1. Struck Physical Cast Metal Body + Rim */}
            <path
              d={geo.outer}
              fill={`url(#${faceRadialId})`}
              stroke={`url(#${rimLinearId})`}
              strokeWidth="3.2"
            />

            {/* 2. Chamfered Inner Bevel Catchline */}
            <path
              d={geo.bevel}
              fill="none"
              stroke={palette.specEdge}
              strokeWidth="0.9"
              opacity="0.55"
            />

            {/* 3. Fine Lathe Milled Tick Ring on Silver/Gold Medals */}
            {geo.mintRing && (
              <circle
                cx="50"
                cy="50"
                r="34"
                fill="none"
                stroke={palette.recess}
                strokeWidth="1.6"
                strokeDasharray="1.4 2.6"
                opacity="0.55"
              />
            )}

            {/* 4. Sunken Stamped Inner Dish Well (gives real three-dimensional coin relief) */}
            {geo.dishCircleR && (
              <>
                <circle
                  cx="50"
                  cy="50"
                  r={geo.dishCircleR}
                  fill={`url(#${dishGradId})`}
                  opacity="0.72"
                />
                <circle
                  cx="50"
                  cy="50"
                  r={geo.dishCircleR}
                  fill="none"
                  stroke={palette.recess}
                  strokeWidth="1.3"
                  opacity="0.85"
                />
                <circle
                  cx="50"
                  cy="50"
                  r={geo.dishCircleR + 0.8}
                  fill="none"
                  stroke={palette.specEdge}
                  strokeWidth="0.7"
                  opacity="0.52"
                />
              </>
            )}

            {/* 5. Outer Engraved Groove */}
            <path
              d={geo.inner}
              fill="none"
              stroke={palette.recess}
              strokeWidth="1.35"
              opacity="0.8"
            />

            {/* 6. Soft Brushed Metal Top Highlight Flare */}
            <ellipse
              cx="45"
              cy="25"
              rx="23"
              ry="9"
              fill={palette.faceHighlight}
              opacity="0.22"
              clipPath={`url(#${clipId})`}
            />

            {/* 7. Struck Relief Civic Emblem & Laurels */}
            {renderCentralEngraving(badgeId, palette.engrave, palette.specEdge, true)}

            {/* 8. Single Controlled Specular Light Sweep on Unlock */}
            {animateSweep && (
              <g clipPath={`url(#${clipId})`}>
                <motion.rect
                  x="-70"
                  y="-15"
                  width="54"
                  height="130"
                  fill={`url(#${sheenGradId})`}
                  transform="rotate(24 50 50)"
                  initial={{ x: -85, opacity: 0 }}
                  animate={{ x: 140, opacity: [0, 0.92, 0] }}
                  transition={{ duration: 0.95, delay: 0.42, ease: [0.22, 1, 0.36, 1] }}
                />
              </g>
            )}
          </g>
        ) : (
          /* Quiet Etched Locked State — High-craft blueprint silhouette without flat clutter */
          <g className="text-slate-400 dark:text-slate-600" opacity="0.52">
            <path
              d={geo.outer}
              fill="currentColor"
              fillOpacity="0.1"
              stroke="currentColor"
              strokeWidth="2"
              strokeDasharray="3 2"
            />
            <path
              d={geo.inner}
              fill="none"
              stroke="currentColor"
              strokeWidth="1.1"
              opacity="0.55"
            />
            <g opacity="0.45">
              {renderCentralEngraving(badgeId, "currentColor", "currentColor", false)}
            </g>
          </g>
        )}
      </svg>
    </div>
  );
}
