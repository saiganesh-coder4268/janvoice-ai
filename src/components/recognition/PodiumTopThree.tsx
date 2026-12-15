"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, Camera, CheckCircle2, Lock } from "lucide-react";
import { useI18n } from "@/lib/i18n/I18nContext";
import { ACHIEVEMENT_BY_ID } from "@/lib/recognition/badges";
import { formatContributorDisplayName } from "@/lib/recognition/display";
import { ContributorSummary } from "@/lib/recognition/types";
import { CivicMedal } from "./CivicMedal";
import { ContributorAvatar } from "./ContributorAvatar";
import { RankingMedal, RankingPosition } from "./RankingMedal";

interface PodiumTopThreeProps {
  contributors: ContributorSummary[];
}

interface SlotComposition {
  rankLabel: string;
  tierName: string;
  standingSummary: string;
  plinthHeightClass: string;
  shellClass: string;
  pedimentRibbonClass: string;
  crestAccentColor: string;
  sealHaloClass: string;
  avatarRingClass: string;
  desktopOrder: string;
  mobileOrder: string;
  pedestalStepHeight: string;
  staggerDelay: number;
}

const PODIUM_SLOTS: Record<RankingPosition, SlotComposition> = {
  1: {
    rankLabel: "1st",
    tierName: "Gold Standing",
    standingSummary: "Leading Civic Impact",
    plinthHeightClass: "min-h-[228px] md:min-h-[388px] z-10",
    shellClass:
      "border-[#D4A63B]/45 dark:border-[#CFA136]/40 bg-card shadow-[0_22px_44px_-28px_rgba(161,98,7,0.28)] dark:shadow-[0_24px_48px_-28px_rgba(0,0,0,0.65)]",
    pedimentRibbonClass:
      "border-[#C9962B]/35 bg-[#C9962B]/10 text-[#7A5409] dark:border-[#CFA136]/35 dark:bg-[#CFA136]/14 dark:text-[#F4D98A]",
    crestAccentColor: "from-[#CFA136]/45 via-[#E8BF55] to-[#CFA136]/45",
    sealHaloClass:
      "border-[#CFA136]/22 bg-[#C9962B]/[0.045] dark:border-[#CFA136]/20 dark:bg-[#CFA136]/[0.06]",
    avatarRingClass: "ring-2 ring-[#CFA136]/55 border-[#C9962B]/50",
    desktopOrder: "order-2 md:order-2",
    mobileOrder: "order-2",
    pedestalStepHeight: "h-4 md:h-5",
    staggerDelay: 0.04,
  },
  2: {
    rankLabel: "2nd",
    tierName: "Silver Standing",
    standingSummary: "Distinguished Civic Record",
    plinthHeightClass: "min-h-[202px] md:min-h-[338px]",
    shellClass:
      "border-neutral-400/45 dark:border-neutral-600/50 bg-card shadow-[0_18px_36px_-26px_rgba(0,0,0,0.18)] dark:shadow-[0_20px_42px_-26px_rgba(0,0,0,0.58)]",
    pedimentRibbonClass:
      "border-neutral-400/45 bg-neutral-500/10 text-neutral-700 dark:border-neutral-500/40 dark:bg-neutral-400/12 dark:text-neutral-200",
    crestAccentColor: "from-neutral-400/40 via-neutral-300 to-neutral-400/40",
    sealHaloClass:
      "border-neutral-400/25 bg-neutral-500/[0.045] dark:border-neutral-500/25 dark:bg-neutral-400/[0.05]",
    avatarRingClass: "ring-2 ring-neutral-400/45 border-neutral-400/55",
    desktopOrder: "order-1 md:order-1",
    mobileOrder: "order-1",
    pedestalStepHeight: "h-2.5 md:h-3",
    staggerDelay: 0.12,
  },
  3: {
    rankLabel: "3rd",
    tierName: "Bronze Standing",
    standingSummary: "Consistent Civic Contribution",
    plinthHeightClass: "min-h-[192px] md:min-h-[316px]",
    shellClass:
      "border-[#B27247]/40 dark:border-[#A86A41]/40 bg-card shadow-[0_16px_32px_-24px_rgba(120,53,15,0.2)] dark:shadow-[0_18px_38px_-26px_rgba(0,0,0,0.56)]",
    pedimentRibbonClass:
      "border-[#AF7248]/35 bg-[#AF7248]/10 text-[#6F3E1D] dark:border-[#B27247]/35 dark:bg-[#B27247]/14 dark:text-[#E8BA94]",
    crestAccentColor: "from-[#AF7248]/40 via-[#CA8B5F] to-[#AF7248]/40",
    sealHaloClass:
      "border-[#AF7248]/22 bg-[#AF7248]/[0.045] dark:border-[#AF7248]/20 dark:bg-[#AF7248]/[0.06]",
    avatarRingClass: "ring-2 ring-[#AF7248]/45 border-[#AF7248]/50",
    desktopOrder: "order-3 md:order-3",
    mobileOrder: "order-3",
    pedestalStepHeight: "h-1.5 md:h-2",
    staggerDelay: 0.18,
  },
};

export function PodiumTopThree({ contributors }: PodiumTopThreeProps) {
  const prefersReducedMotion = useReducedMotion();
  const { t } = useI18n();
  const r = t.recognition;

  if (contributors.length === 0) return null;

  return (
    <div className="relative">
      {/* Stepped Monumental Podium Composition: 2nd (Left) · 1st (Center Gold Hero) · 3rd (Right) across ALL viewports */}
      <div className="grid grid-cols-[1fr_1.16fr_1fr] gap-2 md:gap-4 lg:gap-5 items-end pt-1 md:pt-2">
        {contributors.slice(0, 3).map((person, idx) => {
          const slotRank = ((idx + 1) as RankingPosition) || 3;
          const medalRank = (Math.min(3, Math.max(1, person.rank || slotRank)) as RankingPosition);
          const isLead = slotRank === 1;
          const theme = PODIUM_SLOTS[slotRank];
          const medalTheme = PODIUM_SLOTS[medalRank];
          const highestBadge = person.highestBadgeId
            ? ACHIEVEMENT_BY_ID[person.highestBadgeId]
            : null;
          const primaryWard = person.primaryWards[0] || null;
          const displayName = formatContributorDisplayName(person, r);

          return (
            <motion.div
              key={person.uid}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : {
                      type: "spring",
                      stiffness: 280,
                      damping: 26,
                      delay: theme.staggerDelay,
                    }
              }
              className={`flex flex-col min-w-0 ${theme.desktopOrder}`}
            >
              <Link
                href={`/profile?contributor=${encodeURIComponent(person.uid)}`}
                className={`group relative flex flex-col justify-between overflow-hidden rounded-t-xl md:rounded-t-2xl rounded-b-none border p-2.5 sm:p-4 md:p-6 transition-all duration-200 hover:-translate-y-1 hover:border-blue-600/50 ${theme.shellClass} ${theme.plinthHeightClass}`}
              >
                {/* Top Metallic Crest Fillet */}
                <div
                  className={`pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r ${theme.crestAccentColor}`}
                />

                {/* Top Pediment: Standing Badge + Verification Indicators */}
                <div className="flex items-center justify-between gap-1 md:gap-2">
                  <div className="flex flex-wrap items-center gap-1 md:gap-1.5 min-w-0">
                    <span
                      className={`inline-flex items-center gap-1 md:gap-1.5 rounded-full border px-2 md:px-2.5 py-0.5 text-[10px] md:text-[11px] font-medium ${medalTheme.pedimentRibbonClass}`}
                    >
                      <span className="font-serif font-bold">#{person.rank || medalRank}</span>
                      <span className="hidden md:inline" aria-hidden="true">·</span>
                      <span className="hidden md:inline">{medalTheme.tierName}</span>
                    </span>
                    {person.isTiedRank && (
                      <span className="hidden md:inline-flex items-center rounded-full border border-border bg-muted/60 px-2 py-0.5 text-[10px] font-medium text-foreground">
                        {r.tiedRankBadge}
                      </span>
                    )}
                    {person.isCurrentUser && (
                      <span className="inline-flex items-center rounded-full border border-blue-600/35 bg-blue-600/12 px-1.5 md:px-2 py-0.5 text-[9px] md:text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                        You
                      </span>
                    )}
                    {person.isDemoContributor && (
                      <span className="hidden md:inline-flex items-center rounded-full border border-border bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
                        Demo
                      </span>
                    )}
                  </div>
                  <ArrowUpRight className="hidden md:block h-4 w-4 shrink-0 text-muted-foreground opacity-45 group-hover:opacity-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-all" />
                </div>

                {/* Family A Gold/Silver/Bronze Ranking Medal + Contributor Avatar Lockup */}
                <div
                  className={`relative mt-2 md:mt-4 rounded-xl md:rounded-2xl border px-1.5 py-2 md:px-4 ${
                    isLead ? "md:pt-7 md:pb-6 py-2.5" : "md:py-4 py-2"
                  } ${theme.sealHaloClass}`}
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none hidden md:flex absolute inset-0 items-center justify-center opacity-35"
                  >
                    <div
                      className={`rounded-full border border-current/10 ${
                        isLead ? "h-40 w-40" : "h-32 w-32"
                      }`}
                    />
                  </div>

                  {/* Mobile Compact Paired Avatar + Medal (< md) */}
                  <div className="relative z-10 flex md:hidden items-center justify-center gap-1">
                    <ContributorAvatar
                      avatarId={person.avatarId}
                      name={displayName}
                      isPrivate={person.isPrivateContributor}
                      hasPublicProfile={person.hasPublicProfile}
                      wardBadge={person.wardBadge}
                      primaryWard={primaryWard}
                      size={isLead ? "md" : "sm"}
                      className={theme.avatarRingClass}
                    />
                    <div className="shrink-0">
                      <RankingMedal
                        rank={medalRank}
                        size="sm"
                        interactive={false}
                        className={isLead ? "scale-[0.95]" : "scale-[0.78] -mx-1"}
                      />
                    </div>
                  </div>

                  {/* Desktop Full-Scale Avatar + Medal (md+) */}
                  <div className="relative z-10 hidden md:flex items-center justify-center gap-4 sm:gap-5">
                    <ContributorAvatar
                      avatarId={person.avatarId}
                      name={displayName}
                      isPrivate={person.isPrivateContributor}
                      hasPublicProfile={person.hasPublicProfile}
                      wardBadge={person.wardBadge}
                      primaryWard={primaryWard}
                      size={isLead ? "podiumLead" : "podiumSide"}
                      className={theme.avatarRingClass}
                    />

                    <div className="transition-transform duration-300 group-hover:scale-[1.04]">
                      <RankingMedal
                        rank={medalRank}
                        size={isLead ? "hero" : "lg"}
                        interactive
                      />
                    </div>
                  </div>
                </div>

                {/* Contributor Name & Civic Area */}
                <div className="mt-2 md:mt-4 text-center min-w-0">
                  <div className="flex items-start justify-center gap-1 md:gap-1.5 min-w-0">
                    {person.isPrivateContributor && (
                      <span
                        title={r.privateTooltip}
                        aria-label={r.privateTooltip}
                        className="mt-0.5 md:mt-1 inline-flex shrink-0 text-muted-foreground"
                      >
                        <Lock className="h-3 w-3 md:h-3.5 md:w-3.5" />
                      </span>
                    )}
                    <h3
                      title={displayName}
                      className={`font-serif font-semibold tracking-tight text-foreground group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors leading-tight md:leading-snug line-clamp-2 break-words flex items-center justify-center min-h-[30px] md:min-h-0 ${
                        isLead ? "text-[13px] sm:text-base md:text-2xl" : "text-[11.5px] sm:text-sm md:text-xl"
                      }`}
                    >
                      {displayName}
                    </h3>
                  </div>
                  <p className="hidden md:block mt-0.5 text-xs text-muted-foreground line-clamp-1">
                    {person.username ? `${person.username} · ` : ""}
                    {person.level}
                    {primaryWard ? ` · ${primaryWard}` : ""}
                  </p>
                </div>

                {/* Verifiable Additive Score Breakdown Bar (Desktop md+) */}
                <div className="hidden md:grid mt-4 grid-cols-[0.82fr_0.9fr_0.9fr_1.56fr_0.92fr] gap-0.5 rounded-xl border border-border/70 bg-muted/30 px-2 py-2 text-center text-[9px] sm:text-[9.5px]">
                  <div className="min-w-0 px-0.5">
                    <span className="block text-muted-foreground leading-tight whitespace-nowrap">Base</span>
                    <span className="mt-0.5 block font-mono font-semibold text-foreground tabular-nums">
                      +{person.dimensions.baseReports}
                    </span>
                  </div>
                  <div className="min-w-0 px-0.5">
                    <span className="block text-muted-foreground leading-tight whitespace-nowrap">Detail</span>
                    <span className="mt-0.5 block font-mono font-semibold text-foreground tabular-nums">
                      +{person.dimensions.completeness}
                    </span>
                  </div>
                  <div className="min-w-0 px-0.5">
                    <span className="block text-muted-foreground leading-tight whitespace-nowrap">Media</span>
                    <span className="mt-0.5 block font-mono font-semibold text-foreground tabular-nums">
                      +{person.dimensions.supportingEvidence}
                    </span>
                  </div>
                  <div className="min-w-0 px-0.5">
                    <span className="block text-muted-foreground leading-tight">
                      {r.corroboratedLabel}
                    </span>
                    <span className="mt-0.5 block font-mono font-semibold text-foreground tabular-nums">
                      +{person.dimensions.corroboration}
                    </span>
                  </div>
                  <div className="min-w-0 px-0.5">
                    <span className="block text-muted-foreground leading-tight whitespace-nowrap">Result</span>
                    <span className="mt-0.5 block font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      +{person.dimensions.verifiedOutcomes}
                    </span>
                  </div>
                </div>

                {/* Engraved Plinth Score & Highest Achievement Credit */}
                <div className="mt-2 md:mt-4 pt-2 md:pt-3.5 border-t border-border/75 flex flex-col md:flex-row items-center md:items-end justify-between gap-1 md:gap-3 text-center md:text-left">
                  <div>
                    <p className="hidden md:block text-[11px] font-medium text-muted-foreground">
                      {theme.standingSummary}
                    </p>
                    <p
                      className={`font-serif leading-none font-semibold tracking-tight text-foreground tabular-nums md:mt-0.5 ${
                        isLead ? "text-xl md:text-[36px]" : "text-lg md:text-[28px]"
                      }`}
                    >
                      {person.score}
                      <span className="ml-0.5 md:ml-1 font-sans text-[10px] md:text-xs font-medium text-muted-foreground">
                        pts
                      </span>
                    </p>
                  </div>

                  {/* Mobile concise report stats (< md) */}
                  <p className="md:hidden text-[10px] font-medium text-muted-foreground tabular-nums whitespace-nowrap">
                    {person.eligibleReportsCount} {person.eligibleReportsCount === 1 ? "rep" : "reps"} ·{" "}
                    <span className="text-emerald-600 dark:text-emerald-400">
                      {person.resolvedReportsCount} fixed
                    </span>
                  </p>

                  {/* Desktop report stats & highest badge (md+) */}
                  <div className="hidden md:block text-right space-y-1 text-xs shrink-0">
                    <div className="inline-flex items-center justify-end gap-1 font-medium text-foreground/90 whitespace-nowrap">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <span>
                        {person.eligibleReportsCount}{" "}
                        {person.eligibleReportsCount === 1 ? "report" : "reports"} ·{" "}
                        {person.resolvedReportsCount} resolved
                      </span>
                    </div>
                    <div className="flex items-center justify-end gap-1.5 text-[11px] text-muted-foreground whitespace-nowrap">
                      {highestBadge ? (
                        <>
                          <CivicMedal
                            badgeId={highestBadge.id}
                            tier={highestBadge.tier}
                            earned
                            size="xs"
                            className="h-4 w-4 scale-[0.58] -mx-1"
                          />
                          <span>{highestBadge.title}</span>
                        </>
                      ) : (
                        <>
                          <Camera className="h-3 w-3 shrink-0 text-blue-600 dark:text-blue-400" />
                          <span>{person.evidenceReportsCount} with evidence</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </Link>

              {/* Architectural Stepped Plinth Base (Down-Up-Down Silhouette) */}
              <div
                aria-hidden="true"
                className={`flex items-center px-2.5 md:px-4 rounded-b-xl border-x border-b border-border/80 bg-muted/40 ${theme.pedestalStepHeight}`}
              >
                <span className="h-px w-full bg-border/60" />
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
