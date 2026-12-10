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
  enamelDark: string;
  enamelMid: string;
  dishTop: string;
  dishLow: string;
  recess: string;
  engrave: string;
  specEdge: string;
}

const TIER_PALETTES: Record<MedalTier, TierPalette> = {
  bronze: {
    rimBright: "#FDE2C8",
    rimMid: "#C97D49",
    rimDeep: "#4E240B",
    faceHighlight: "#FFF0E0",
    faceTop: "#E39F6D",
    faceMid: "#B66835",
    faceLow: "#6B3310",
    enamelDark: "#521E0C",
    enamelMid: "#7A2E14",
    dishTop: "#A75C2C",
    dishLow: "#783B14",
    recess: "#3D1B06",
    engrave: "#270F02",
    specEdge: "#FFEBD7",
  },
  silver: {
    rimBright: "#FFFFFF",
    rimMid: "#CBD5E1",
    rimDeep: "#475569",
    faceHighlight: "#FFFFFF",
    faceTop: "#F1F5F9",
    faceMid: "#BCC8D6",
    faceLow: "#6D7D92",
    enamelDark: "#1E3A5F",
    enamelMid: "#2B548A",
    dishTop: "#B3C1D1",
    dishLow: "#7D8DA3",
    recess: "#46556B",
    engrave: "#162032",
    specEdge: "#FFFFFF",
  },
  gold: {
    rimBright: "#FFFBE6",
    rimMid: "#E5B43B",
    rimDeep: "#694204",
    faceHighlight: "#FFFDF2",
    faceTop: "#FBE07D",
    faceMid: "#DAA023",
    faceLow: "#8B5A07",
    enamelDark: "#17326E",
    enamelMid: "#1E40AF",
    dishTop: "#CF931D",
    dishLow: "#9D680B",
    recess: "#5B3903",
    engrave: "#331D00",
    specEdge: "#FFF8D2",
  },
};

interface SilhouetteSpec {
  outer: string;
  collar: string;
  bevel: string;
  inner: string;
  enamelRingR: number;
  dishR: number;
  milledEdge?: boolean;
  crownLug?: boolean;
}

function getSilhouetteSpec(badgeId: AchievementId): SilhouetteSpec {
  switch (badgeId) {
    case "first-contribution":
      // Sculpted Corner-Chamfered Civic Tablet (Bronze)
      return {
        outer: "M50 4 L92 43 Q96 50 92 57 L50 96 L8 57 Q4 50 8 43 Z",
        collar: "M50 8 L88 44 Q91 50 88 56 L50 92 L12 56 Q9 50 12 44 Z",
        bevel: "M50 12 L84 46 L84 54 L50 88 L16 54 L16 46 Z",
        inner: "M50 19 L77 47 L77 53 L50 81 L23 53 L23 47 Z",
        enamelRingR: 26,
        dishR: 22.5,
      };
    case "evidence-contributor":
      // Six-Faceted Optical Aperture Medallion (Bronze)
      return {
        outer: "M50 4 L90 27 L90 73 L50 96 L10 73 L10 27 Z",
        collar: "M50 8 L86 29 L86 71 L50 92 L14 71 L14 29 Z",
        bevel: "M50 12 L82 31 L82 69 L50 88 L18 69 L18 31 Z",
        inner: "M50 18 L77 34 L77 66 L50 82 L23 66 L23 34 Z",
        enamelRingR: 27,
        dishR: 23.5,
      };
    case "community-voice":
      // Heraldic Pennant Escutcheon (Bronze)
      return {
        outer: "M13 8 L87 8 L87 55 Q87 77 50 96 Q13 77 13 55 Z",
        collar: "M17 12 L83 12 L83 54 Q83 74 50 91 Q17 74 17 54 Z",
        bevel: "M21 16 L79 16 L79 54 Q79 70 50 86 Q21 70 21 54 Z",
        inner: "M26 22 L74 22 L74 53 Q74 66 50 79 Q26 66 26 53 Z",
        enamelRingR: 25,
        dishR: 21.5,
      };
    case "persistent-contributor":
      // Precision 8-Side Compass Octagon (Silver)
      return {
        outer: "M30 5 L70 5 L95 30 L95 70 L70 95 L30 95 L5 70 L5 30 Z",
        collar: "M32 9 L68 9 L91 32 L91 68 L68 91 L32 91 L9 68 L9 32 Z",
        bevel: "M34 13 L66 13 L87 34 L87 66 L66 87 L34 87 L13 66 L13 34 Z",
        inner: "M50 18 A32 32 0 1 1 49.9 18 Z",
        enamelRingR: 29,
        dishR: 25,
        milledEdge: true,
      };
    case "resolution-supporter":
      // Civic Keystone Triumphal Arch (Silver)
      return {
        outer: "M16 12 Q50 2 84 12 L92 52 L68 94 L32 94 L8 52 Z",
        collar: "M20 16 Q50 6 80 16 L88 52 L65 90 L35 90 L12 52 Z",
        bevel: "M24 20 Q50 11 76 20 L83 51 L62 85 L38 85 L17 51 Z",
        inner: "M29 25 Q50 17 71 25 L77 51 L59 79 L41 79 L23 51 Z",
        enamelRingR: 27,
        dishR: 23,
        milledEdge: true,
      };
    case "community-guardian":
      // Crowned Bastion Escutcheon Shield (Silver)
      return {
        outer: "M11 16 L36 6 L50 12 L64 6 L89 16 L85 57 Q78 82 50 96 Q22 82 15 57 Z",
        collar: "M15 19 L37 10 L50 15 L63 10 L85 19 L81 56 Q75 78 50 92 Q25 78 19 56 Z",
        bevel: "M19 22 L38 14 L50 19 L62 14 L81 22 L78 55 Q72 74 50 87 Q28 74 22 55 Z",
        inner: "M25 27 L41 21 L50 25 L59 21 L75 27 L72 54 Q67 69 50 80 Q33 69 28 54 Z",
        enamelRingR: 26,
        dishR: 22.5,
        milledEdge: true,
        crownLug: true,
      };
    case "trusted-reporter":
      // 20-Flute Coin-Edge Sovereign Bullion Seal (Gold)
      return {
        outer:
          "M50 3 L58 7 L67 5 L73 12 L82 13 L86 22 L93 26 L93 36 L97 44 L94 53 L97 62 L91 70 L89 79 L80 83 L75 91 L65 92 L58 97 L50 94 L42 97 L35 92 L25 91 L20 83 L11 79 L9 70 L3 62 L6 53 L3 44 L7 36 L7 26 L14 22 L18 13 L27 12 L33 5 L42 7 Z",
        collar: "M50 10 A40 40 0 1 1 49.9 10 Z",
        bevel: "M50 14 A36 36 0 1 1 49.9 14 Z",
        inner: "M50 18 A32 32 0 1 1 49.9 18 Z",
        enamelRingR: 30,
        dishR: 25.5,
        milledEdge: true,
        crownLug: true,
      };
    case "civic-champion":
    default:
      // Imperial 12-Point Starburst Sunburst Rosette (Gold Highest Honor)
      return {
        outer:
          "M50 2 L57 15 L71 8 L72 23 L87 22 L82 36 L96 42 L86 52 L96 63 L81 67 L85 82 L69 80 L65 95 L53 87 L45 97 L37 86 L25 93 L25 78 L10 80 L16 65 L3 58 L14 48 L6 36 L20 33 L17 18 L32 21 L35 7 L46 15 Z",
        collar: "M50 12 A38 38 0 1 1 49.9 12 Z",
        bevel: "M50 15.5 A34.5 34.5 0 1 1 49.9 15.5 Z",
        inner: "M50 19 A31 31 0 1 1 49.9 19 Z",
        enamelRingR: 29,
        dishR: 24.5,
        milledEdge: true,
        crownLug: true,
      };
  }
}

function renderLaurelWreath(engrave: string, specEdge: string) {
  return (
    <g fill="none" strokeLinecap="round">
      <path d="M35 70 Q21 54 28 32" stroke={engrave} strokeWidth="2.1" opacity="0.88" />
      <path
        d="M32 64 L23 59 M29 56 L21 50 M28 47 L22 41 M29 39 L26 33"
        stroke={engrave}
        strokeWidth="2.3"
        opacity="0.92"
      />
      <path
        d="M32 64 L23 59 M29 56 L21 50 M28 47 L22 41"
        stroke={specEdge}
        strokeWidth="0.7"
        opacity="0.5"
        transform="translate(0.5, 0.4)"
      />
      <path d="M65 70 Q79 54 72 32" stroke={engrave} strokeWidth="2.1" opacity="0.88" />
      <path
        d="M68 64 L77 59 M71 56 L79 50 M72 47 L78 41 M71 39 L74 33"
        stroke={engrave}
        strokeWidth="2.3"
        opacity="0.92"
      />
      <path
        d="M68 64 L77 59 M71 56 L79 50 M72 47 L78 41"
        stroke={specEdge}
        strokeWidth="0.7"
        opacity="0.5"
        transform="translate(-0.5, 0.4)"
      />
    </g>
  );
}

function renderCentralEmblem(
  badgeId: AchievementId,
  engrave: string,
  specEdge: string,
  earned: boolean
) {
  switch (badgeId) {
    case "first-contribution":
      return (
        <g>
          {/* Fluted civic plinth & rising signal monument */}
          <path d="M36 67 L64 67 M39.5 61.5 L60.5 61.5" stroke={engrave} strokeWidth="3" strokeLinecap="round" />
          <path d="M44 60 L46.2 33 L50 25.5 L53.8 33 L56 60 Z" fill={engrave} />
          {earned && (
            <>
              <path d="M50 25.5 L53.8 33 L55.4 60 L50 60 Z" fill={specEdge} opacity="0.32" />
              <path d="M50 21 V18 M42 24 L40 21 M58 24 L60 21" stroke={specEdge} strokeWidth="1.4" strokeLinecap="round" opacity="0.8" />
            </>
          )}
          <circle cx="50" cy="36.5" r="2.1" fill={specEdge} opacity="0.9" />
        </g>
      );

    case "evidence-contributor":
      return (
        <g>
          <polygon
            points="50,27 68.5,38 68.5,62 50,73 31.5,62 31.5,38"
            fill="none"
            stroke={engrave}
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <circle cx="50" cy="50" r="11" fill="none" stroke={engrave} strokeWidth="2.8" />
          <path
            d="M44 43 L52 39 M56 44 L59 52 M42 54 L48 61"
            stroke={engrave}
            strokeWidth="1.35"
            strokeLinecap="round"
            opacity="0.82"
          />
          <circle cx="50" cy="50" r="4.3" fill={engrave} />
          {earned && <circle cx="48.7" cy="48.5" r="1.45" fill={specEdge} opacity="0.95" />}
        </g>
      );

    case "community-voice":
      return (
        <g fill="none" strokeLinecap="round">
          <line x1="50" y1="28" x2="50" y2="70" stroke={engrave} strokeWidth="3.4" />
          <path d="M43 70 H57" stroke={engrave} strokeWidth="2.6" />
          <path d="M39 36.5 A15 15 0 0 0 39 60.5 M61 36.5 A15 15 0 0 1 61 60.5" stroke={engrave} strokeWidth="2.8" />
          <path d="M32 30.5 A22.5 22.5 0 0 0 32 66.5 M68 30.5 A22.5 22.5 0 0 1 68 66.5" stroke={engrave} strokeWidth="2.1" opacity="0.84" />
          <circle cx="50" cy="48.5" r="3.4" fill={specEdge} />
        </g>
      );

    case "persistent-contributor":
      return (
        <g fill="none">
          <circle cx="50" cy="50" r="20.5" stroke={engrave} strokeWidth="1.6" strokeDasharray="2 3" />
          <path
            d="M50 24 L55.8 44.2 L76 50 L55.8 55.8 L50 76 L44.2 55.8 L24 50 L44.2 44.2 Z"
            fill={engrave}
          />
          {earned && (
            <>
              <path d="M50 24 L55.8 44.2 L50 50 Z" fill={specEdge} opacity="0.52" />
              <path d="M50 76 L44.2 55.8 L50 50 Z" fill={specEdge} opacity="0.28" />
            </>
          )}
          <circle cx="50" cy="50" r="3.1" fill={specEdge} />
        </g>
      );

    case "resolution-supporter":
      return (
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          {renderLaurelWreath(engrave, specEdge)}
          <path d="M36 65 H64 M40 65 V48 A10 10 0 0 1 60 48 V65" stroke={engrave} strokeWidth="2.8" />
          <polygon points="46.5,27 53.5,27 52,38.5 48,38.5" fill={engrave} />
          <path d="M44.5 53.5 L48.5 57.8 L56.5 49" stroke={engrave} strokeWidth="2.9" />
          {earned && (
            <path d="M44.5 53.5 L48.5 57.8 L56.5 49" stroke={specEdge} strokeWidth="0.8" opacity="0.65" transform="translate(0, -0.6)" />
          )}
        </g>
      );

    case "community-guardian":
      return (
        <g fill="none" strokeLinecap="round">
          {renderLaurelWreath(engrave, specEdge)}
          <path d="M50 29 V68 M42 66 H58" stroke={engrave} strokeWidth="3.1" />
          <path d="M39.5 38 H60.5 L58.5 54 L50 61 L41.5 54 Z" fill={engrave} opacity="0.92" />
          {earned && <path d="M50 38 H60.5 L58.5 54 L50 61 Z" fill={specEdge} opacity="0.28" />}
        </g>
      );

    case "trusted-reporter":
      return (
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          {renderLaurelWreath(engrave, specEdge)}
          <circle cx="50" cy="50" r="14.5" stroke={engrave} strokeWidth="2.1" />
          <path d="M42 50.5 L47.6 56.2 L59 44" stroke={engrave} strokeWidth="3.7" />
          {earned && (
            <path
              d="M42 50.5 L47.6 56.2 L59 44"
              stroke={specEdge}
              strokeWidth="1"
              opacity="0.62"
              transform="translate(0, -0.6)"
            />
          )}
        </g>
      );

    case "civic-champion":
    default:
      return (
        <g fill="none">
          {renderLaurelWreath(engrave, specEdge)}
          <path
            d="M50 27 L55.2 40.5 L68.5 42 L58.5 51.5 L61.5 65 L50 58.2 L38.5 65 L41.5 51.5 L31.5 42 L44.8 40.5 Z"
            fill={engrave}
          />
          {earned && <path d="M50 27 L55.2 40.5 L50 49 L44.8 40.5 Z" fill={specEdge} opacity="0.5" />}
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
  const pal = TIER_PALETTES[tier];
  const geo = getSilhouetteSpec(badgeId);
  const showMicroDetail = size !== "xs";
  const showSuspension = Boolean(geo.crownLug && (size === "lg" || size === "hero"));

  const faceRadialId = `jvFace-${uid}`;
  const rimLinearId = `jvRim-${uid}`;
  const dishGradId = `jvDish-${uid}`;
  const enamelGradId = `jvEnamel-${uid}`;
  const sheenGradId = `jvSheen-${uid}`;
  const clipId = `jvClip-${uid}`;
  const shadowId = `jvShadow-${uid}`;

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
          <radialGradient id={faceRadialId} cx="32%" cy="24%" r="76%" fx="27%" fy="19%">
            <stop offset="0%" stopColor={pal.faceHighlight} />
            <stop offset="28%" stopColor={pal.faceTop} />
            <stop offset="68%" stopColor={pal.faceMid} />
            <stop offset="100%" stopColor={pal.faceLow} />
          </radialGradient>

          <linearGradient id={rimLinearId} x1="8%" y1="6%" x2="92%" y2="94%">
            <stop offset="0%" stopColor={pal.rimBright} />
            <stop offset="46%" stopColor={pal.rimMid} />
            <stop offset="100%" stopColor={pal.rimDeep} />
          </linearGradient>

          <linearGradient id={enamelGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={pal.enamelMid} />
            <stop offset="100%" stopColor={pal.enamelDark} />
          </linearGradient>

          <linearGradient id={dishGradId} x1="85%" y1="85%" x2="15%" y2="15%">
            <stop offset="0%" stopColor={pal.dishTop} />
            <stop offset="60%" stopColor={pal.dishLow} />
            <stop offset="100%" stopColor={pal.recess} />
          </linearGradient>

          <linearGradient id={sheenGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="44%" stopColor="#FFFFFF" stopOpacity="0.68" />
            <stop offset="56%" stopColor="#FFFFFF" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>

          <filter id={shadowId} x="-15%" y="-15%" width="130%" height="135%">
            <feDropShadow dx="0" dy="3.5" stdDeviation="2.6" floodColor={pal.engrave} floodOpacity="0.34" />
          </filter>

          <clipPath id={clipId}>
            <path d={geo.outer} />
          </clipPath>
        </defs>

        {earned ? (
          <g filter={showMicroDetail ? `url(#${shadowId})` : undefined}>
            {/* Optional top bullion bale loop on showcase gold/guardian honors */}
            {showSuspension && (
              <g>
                <circle
                  cx="50"
                  cy="-2.5"
                  r="4.5"
                  fill="none"
                  stroke={`url(#${rimLinearId})`}
                  strokeWidth="2.3"
                />
                <rect x="46" y="0" width="8" height="4.5" rx="1.5" fill={pal.rimMid} />
              </g>
            )}

            {/* 1. Struck Cast Metal Body & Bevel Edge */}
            <path
              d={geo.outer}
              fill={`url(#${faceRadialId})`}
              stroke={`url(#${rimLinearId})`}
              strokeWidth="3.2"
            />

            {/* 2. Recessed Perimeter Coin Collar */}
            <path
              d={geo.collar}
              fill="none"
              stroke={pal.recess}
              strokeWidth={showMicroDetail ? "1" : "1.2"}
              opacity="0.45"
            />

            {/* 3. Brushed Chamfer Catchline */}
            <path
              d={geo.bevel}
              fill="none"
              stroke={pal.specEdge}
              strokeWidth="0.9"
              opacity="0.58"
            />

            {/* 4. Precision Milled Coin Reeded Ring on Silver/Gold Tiers */}
            {geo.milledEdge && showMicroDetail && (
              <circle
                cx="50"
                cy="50"
                r="34"
                fill="none"
                stroke={pal.recess}
                strokeWidth="1.6"
                strokeDasharray="1.3 2.5"
                opacity="0.58"
              />
            )}

            {/* 5. Enamel Cloisonne Accent Collar separating bullion rim from relief well */}
            <circle
              cx="50"
              cy="50"
              r={geo.enamelRingR}
              fill={`url(#${enamelGradId})`}
              opacity={showMicroDetail ? "0.94" : "0.86"}
            />
            <circle
              cx="50"
              cy="50"
              r={geo.enamelRingR}
              fill="none"
              stroke={pal.specEdge}
              strokeWidth="0.65"
              opacity="0.55"
            />

            {/* 6. Stamped Central Relief Well */}
            <circle cx="50" cy="50" r={geo.dishR} fill={`url(#${dishGradId})`} />
            <circle
              cx="50"
              cy="50"
              r={geo.dishR}
              fill="none"
              stroke={pal.recess}
              strokeWidth="1.25"
              opacity="0.9"
            />
            <circle
              cx="50"
              cy="50"
              r={geo.dishR + 0.7}
              fill="none"
              stroke={pal.specEdge}
              strokeWidth="0.6"
              opacity="0.52"
            />

            {/* 7. Guilloche subtle radial sunburst lines on hero/lg gold tiers */}
            {showMicroDetail && tier === "gold" && (
              <g stroke={pal.faceHighlight} strokeWidth="0.45" opacity="0.18">
                <line x1="50" y1="26" x2="50" y2="74" />
                <line x1="26" y1="50" x2="74" y2="50" />
                <line x1="33" y1="33" x2="67" y2="67" />
                <line x1="67" y1="33" x2="33" y2="67" />
              </g>
            )}

            {/* 8. Outer Inscribed Perimeter Groove */}
            <path d={geo.inner} fill="none" stroke={pal.recess} strokeWidth="1.15" opacity="0.72" />

            {/* 9. Controlled Brushed Metal Top Flare */}
            <ellipse
              cx="44"
              cy="25"
              rx="22"
              ry="8.5"
              fill={pal.faceHighlight}
              opacity="0.24"
              clipPath={`url(#${clipId})`}
            />

            {/* 10. Struck High-Relief Emblem & Laurels */}
            {renderCentralEmblem(badgeId, pal.engrave, pal.specEdge, true)}

            {/* 11. Single Controlled Specular Light Sweep on Unlock */}
            {animateSweep && (
              <g clipPath={`url(#${clipId})`}>
                <motion.rect
                  x="-70"
                  y="-15"
                  width="52"
                  height="130"
                  fill={`url(#${sheenGradId})`}
                  transform="rotate(24 50 50)"
                  initial={{ x: -85, opacity: 0 }}
                  animate={{ x: 140, opacity: [0, 0.94, 0] }}
                  transition={{ duration: 0.95, delay: 0.42, ease: [0.22, 1, 0.36, 1] }}
                />
              </g>
            )}
          </g>
        ) : (
          /* Quiet Draftsman Blueprint Etched Locked State */
          <g className="text-slate-400 dark:text-slate-600" opacity="0.54">
            <path
              d={geo.outer}
              fill="currentColor"
              fillOpacity="0.08"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeDasharray="3 2"
            />
            <circle
              cx="50"
              cy="50"
              r={geo.dishR}
              fill="none"
              stroke="currentColor"
              strokeWidth="1"
              opacity="0.45"
            />
            <g opacity="0.45">
              {renderCentralEmblem(badgeId, "currentColor", "currentColor", false)}
            </g>
          </g>
        )}
      </svg>
    </div>
  );
}
