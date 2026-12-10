"use client";

import Link from "next/link";
import { ArrowUpRight, Camera, CheckCircle2 } from "lucide-react";
import { ACHIEVEMENT_BY_ID } from "@/lib/recognition/badges";
import { ContributorSummary } from "@/lib/recognition/types";
import { CivicMedal } from "./CivicMedal";
import { ContributorAvatar } from "./ContributorAvatar";

interface PodiumTopThreeProps {
  contributors: ContributorSummary[];
}

interface SlotComposition {
  roman: string;
  tierTitle: string;
  plinthCaption: string;
  plinthHeightClass: string;
  shellClass: string;
  pedimentRibbonClass: string;
  crestAccentColor: string;
  sealHaloClass: string;
  avatarRingClass: string;
  desktopOrder: string;
  mobileOrder: string;
  pedestalStepHeight: string;
}

const PODIUM_SLOTS: Record<1 | 2 | 3, SlotComposition> = {
  1: {
    roman: "I",
    tierTitle: "First Honors",
    plinthCaption: "SOVEREIGN GOLD STANDING",
    plinthHeightClass: "md:min-h-[372px] z-10",
    shellClass:
      "border-yellow-600/45 dark:border-yellow-500/40 bg-card shadow-[0_24px_44px_-26px_rgba(161,98,7,0.36)] dark:shadow-[0_24px_48px_-24px_rgba(234,179,8,0.18)]",
    pedimentRibbonClass:
      "border-yellow-600/40 bg-yellow-500/12 text-yellow-900 dark:border-yellow-400/40 dark:bg-yellow-500/15 dark:text-yellow-200",
    crestAccentColor: "from-yellow-600/55 via-amber-400 to-yellow-600/55",
    sealHaloClass:
      "border-yellow-600/20 bg-yellow-500/[0.06] dark:border-yellow-400/20 dark:bg-yellow-500/[0.08]",
    avatarRingClass: "ring-2 ring-yellow-500/50 border-yellow-600/55",
    desktopOrder: "md:order-2",
    mobileOrder: "order-1",
    pedestalStepHeight: "md:h-5",
  },
  2: {
    roman: "II",
    tierTitle: "Second Honors",
    plinthCaption: "STERLING SILVER STANDING",
    plinthHeightClass: "md:min-h-[322px]",
    shellClass:
      "border-slate-400/50 dark:border-slate-500/40 bg-card shadow-[0_18px_34px_-24px_rgba(15,23,42,0.22)]",
    pedimentRibbonClass:
      "border-slate-400/45 bg-slate-500/10 text-slate-800 dark:border-slate-400/35 dark:bg-slate-400/15 dark:text-slate-200",
    crestAccentColor: "from-slate-400/40 via-slate-300 to-slate-400/40",
    sealHaloClass:
      "border-slate-400/25 bg-slate-500/[0.05] dark:border-slate-400/20 dark:bg-slate-400/[0.07]",
    avatarRingClass: "ring-2 ring-slate-400/40 border-slate-400/55",
    desktopOrder: "md:order-1",
    mobileOrder: "order-2",
    pedestalStepHeight: "md:h-3",
  },
  3: {
    roman: "III",
    tierTitle: "Third Honors",
    plinthCaption: "CAST BRONZE STANDING",
    plinthHeightClass: "md:min-h-[300px]",
    shellClass:
      "border-amber-700/40 dark:border-amber-600/40 bg-card shadow-[0_14px_30px_-22px_rgba(120,53,15,0.22)]",
    pedimentRibbonClass:
      "border-amber-700/35 bg-amber-700/10 text-amber-900 dark:border-amber-500/35 dark:bg-amber-600/15 dark:text-amber-200",
    crestAccentColor: "from-amber-700/40 via-amber-600 to-amber-700/40",
    sealHaloClass:
      "border-amber-700/20 bg-amber-700/[0.05] dark:border-amber-500/20 dark:bg-amber-600/[0.07]",
    avatarRingClass: "ring-2 ring-amber-700/40 border-amber-700/50",
    desktopOrder: "md:order-3",
    mobileOrder: "order-3",
    pedestalStepHeight: "md:h-2",
  },
};

export function PodiumTopThree({ contributors }: PodiumTopThreeProps) {
  if (contributors.length === 0) return null;

  return (
    <div className="relative">
      {/* Stepped Monumental Podium Composition: II (Left) · I (Sovereign Center Hero) · III (Right) */}
      <div className="grid grid-cols-1 md:grid-cols-[1fr_1.18fr_1fr] gap-4 lg:gap-5 items-end pt-2">
        {contributors.slice(0, 3).map((person, idx) => {
          const slotRank = ((idx + 1) as 1 | 2 | 3) || 3;
          const isLead = slotRank === 1;
          const theme = PODIUM_SLOTS[slotRank];
          const highestBadge = person.highestBadgeId
            ? ACHIEVEMENT_BY_ID[person.highestBadgeId]
            : null;
          const primaryWard = person.primaryWards[0] || null;

          return (
            <div
              key={person.uid}
              className={`flex flex-col ${theme.mobileOrder} ${theme.desktopOrder}`}
            >
              <Link
                href={`/profile?contributor=${encodeURIComponent(person.uid)}`}
                className={`group relative flex flex-col justify-between overflow-hidden rounded-t-2xl md:rounded-b-none rounded-b-2xl border p-5 sm:p-6 transition-all duration-200 hover:-translate-y-1 hover:border-blue-600/50 ${theme.shellClass} ${theme.plinthHeightClass}`}
              >
                {/* Top Metallic Crest Fillet */}
                <div
                  className={`pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r ${theme.crestAccentColor}`}
                />

                {/* Top Pediment: Roman Honor Numeral + Verified Indicators */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-mono font-semibold tracking-wide ${theme.pedimentRibbonClass}`}
                    >
                      <span className="font-serif font-bold">{theme.roman}</span>
                      <span aria-hidden="true">·</span>
                      <span>{theme.tierTitle}</span>
                    </span>
                    {person.isCurrentUser && (
                      <span className="inline-flex items-center rounded-full border border-blue-600/35 bg-blue-600/12 px-2 py-0.5 text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                        You
                      </span>
                    )}
                    {person.isDemoContributor && (
                      <span className="inline-flex items-center rounded-full border border-border bg-muted px-2 py-0.5 text-[10px] font-mono text-muted-foreground">
                        Demo
                      </span>
                    )}
                  </div>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground opacity-45 group-hover:opacity-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-all" />
                </div>

                {/* Collectible-First Center Stage: Precision Concentric Medallion Showcase */}
                <div
                  className={`relative mt-5 rounded-2xl border px-4 ${
                    isLead ? "pt-6 pb-5 sm:pt-7 sm:pb-5" : "py-4"
                  } ${theme.sealHaloClass}`}
                >
                  {/* Subtle hairline concentric target ring behind the lockup */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-45"
                  >
                    <div
                      className={`rounded-full border border-current/10 ${
                        isLead ? "h-36 w-36" : "h-28 w-28"
                      }`}
                    />
                  </div>

                  <div className="relative z-10 flex items-center justify-center gap-4 sm:gap-5">
                    {/* Person Avatar */}
                    <div className="flex flex-col items-center">
                      <ContributorAvatar
                        avatarId={person.avatarId}
                        name={person.displayName}
                        size={isLead ? "podiumLead" : "podiumSide"}
                        className={theme.avatarRingClass}
                      />
                    </div>

                    {/* Paired Signature Collectible Medal */}
                    {highestBadge && (
                      <div
                        className="flex flex-col items-center shrink-0 transition-transform duration-300 group-hover:scale-[1.04]"
                        title={`${highestBadge.title} (${highestBadge.silhouetteName})`}
                      >
                        <CivicMedal
                          badgeId={highestBadge.id}
                          tier={highestBadge.tier}
                          earned
                          size={isLead ? "lg" : "lg"}
                          className={isLead ? "scale-[1.12] origin-center" : ""}
                        />
                      </div>
                    )}
                  </div>

                  {highestBadge && (
                    <p className="relative z-10 mt-2.5 text-center text-[10px] font-mono uppercase tracking-[0.14em] text-muted-foreground">
                      {highestBadge.title}
                    </p>
                  )}
                </div>

                {/* Contributor Name & Standing Classification */}
                <div className="mt-4 text-center min-w-0">
                  <h3
                    className={`font-serif font-semibold tracking-tight text-foreground group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors leading-snug truncate ${
                      isLead ? "text-xl sm:text-2xl" : "text-lg sm:text-xl"
                    }`}
                  >
                    {person.displayName}
                  </h3>
                  <p className="mt-0.5 text-xs text-muted-foreground truncate">
                    {person.username ? `${person.username} · ` : ""}
                    {person.level}
                    {primaryWard ? ` · ${primaryWard}` : ""}
                  </p>
                </div>

                {/* Engraved Plinth Score & Field Ledger Strip */}
                <div className="mt-5 pt-4 border-t border-border/75 flex items-end justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-mono uppercase tracking-[0.09em] text-muted-foreground">
                      {theme.plinthCaption}
                    </p>
                    <p
                      className={`mt-0.5 font-serif leading-none font-semibold tracking-tight text-foreground tabular-nums ${
                        isLead ? "text-3xl sm:text-[36px]" : "text-2xl sm:text-[28px]"
                      }`}
                    >
                      {person.score}
                      <span className="ml-1 font-sans text-xs font-medium text-muted-foreground">
                        pts
                      </span>
                    </p>
                  </div>

                  <div className="text-right space-y-1 text-xs shrink-0">
                    <div className="inline-flex items-center justify-end gap-1 font-medium text-foreground/90 whitespace-nowrap">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <span>{person.resolvedReportsCount} resolved</span>
                    </div>
                    <div className="flex items-center justify-end gap-1 text-[11px] text-muted-foreground whitespace-nowrap">
                      <Camera className="h-3 w-3 shrink-0 text-blue-600 dark:text-blue-400" />
                      <span>
                        {person.evidenceReportsCount} evidence · {person.earnedBadges.length}{" "}
                        {person.earnedBadges.length === 1 ? "medal" : "medals"}
                      </span>
                    </div>
                  </div>
                </div>
              </Link>

              {/* Stepped Architectural Masonry Plinth Foot connecting the Top 3 */}
              <div
                aria-hidden="true"
                className={`hidden md:flex items-center justify-center rounded-b-xl border-x border-b border-border/80 bg-muted/55 ${theme.pedestalStepHeight}`}
              >
                <span className="h-[1px] w-1/2 bg-border/90" />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
