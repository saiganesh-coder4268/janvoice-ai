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

interface SlotTheme {
  tierTitle: string;
  plinthLabel: string;
  pedestalClass: string;
  surfaceClass: string;
  topBarClass: string;
  rankPillClass: string;
  avatarRingClass: string;
  desktopOrder: string;
  mobileOrder: string;
}

const PODIUM_SLOTS: Record<1 | 2 | 3, SlotTheme> = {
  1: {
    tierTitle: "First Honors",
    plinthLabel: "GOLD STANDING",
    pedestalClass: "md:min-h-[304px] md:-translate-y-2 z-10",
    surfaceClass:
      "border-yellow-600/40 dark:border-yellow-500/40 bg-gradient-to-b from-yellow-500/[0.08] via-card to-card dark:from-yellow-500/[0.11] dark:via-card dark:to-card shadow-[0_24px_48px_-24px_rgba(161,98,7,0.42)]",
    topBarClass: "bg-gradient-to-r from-yellow-600/40 via-yellow-500 to-yellow-600/40",
    rankPillClass:
      "border-yellow-600/35 bg-yellow-500/15 text-yellow-800 dark:text-yellow-300",
    avatarRingClass: "ring-2 ring-yellow-500/40 border-yellow-600/40",
    desktopOrder: "md:order-2",
    mobileOrder: "order-1",
  },
  2: {
    tierTitle: "Second Honors",
    plinthLabel: "SILVER STANDING",
    pedestalClass: "md:min-h-[268px]",
    surfaceClass:
      "border-slate-400/45 dark:border-slate-500/40 bg-gradient-to-b from-slate-400/[0.08] via-card to-card dark:from-slate-400/[0.09] dark:via-card dark:to-card shadow-[0_16px_34px_-24px_rgba(15,23,42,0.28)]",
    topBarClass: "bg-gradient-to-r from-slate-400/30 via-slate-400 to-slate-400/30",
    rankPillClass:
      "border-slate-500/35 bg-slate-500/12 text-slate-700 dark:text-slate-200",
    avatarRingClass: "ring-2 ring-slate-400/35 border-slate-400/50",
    desktopOrder: "md:order-1",
    mobileOrder: "order-2",
  },
  3: {
    tierTitle: "Third Honors",
    plinthLabel: "BRONZE STANDING",
    pedestalClass: "md:min-h-[250px]",
    surfaceClass:
      "border-amber-700/35 dark:border-amber-600/35 bg-gradient-to-b from-amber-700/[0.08] via-card to-card dark:from-amber-600/[0.10] dark:via-card dark:to-card shadow-[0_14px_30px_-22px_rgba(120,53,15,0.28)]",
    topBarClass: "bg-gradient-to-r from-amber-700/30 via-amber-600 to-amber-700/30",
    rankPillClass:
      "border-amber-700/35 bg-amber-700/12 text-amber-800 dark:text-amber-300",
    avatarRingClass: "ring-2 ring-amber-700/35 border-amber-700/45",
    desktopOrder: "md:order-3",
    mobileOrder: "order-3",
  },
};

export function PodiumTopThree({ contributors }: PodiumTopThreeProps) {
  if (contributors.length === 0) return null;

  return (
    <div className="relative">
      {/* Connected Stepped Podium Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 lg:gap-5 items-end pt-2">
        {contributors.slice(0, 3).map((person, idx) => {
          const slotRank = ((idx + 1) as 1 | 2 | 3) || 3;
          const isLead = slotRank === 1;
          const theme = PODIUM_SLOTS[slotRank];
          const highestBadge = person.highestBadgeId
            ? ACHIEVEMENT_BY_ID[person.highestBadgeId]
            : null;
          const primaryWard = person.primaryWards[0] || null;

          return (
            <Link
              key={person.uid}
              href={`/profile?contributor=${encodeURIComponent(person.uid)}`}
              className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl border p-5 sm:p-6 transition-all duration-200 hover:-translate-y-1 hover:border-blue-600/45 ${theme.surfaceClass} ${theme.pedestalClass} ${theme.mobileOrder} ${theme.desktopOrder}`}
            >
              {/* Top Metallic Architectural Accent Rim */}
              <div className={`pointer-events-none absolute inset-x-0 top-0 h-[3px] ${theme.topBarClass}`} />

              <div>
                {/* Top Rank Bar + Standing Label */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-mono font-semibold ${theme.rankPillClass}`}
                    >
                      #{String(person.rank).padStart(2, "0")} · {theme.tierTitle}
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

                  <ArrowUpRight className="h-4 w-4 text-muted-foreground opacity-40 group-hover:opacity-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-all" />
                </div>

                {/* Distinct Portrait (Person) + Sculpted Medal (Achievement) Stage */}
                <div className="mt-5 flex items-center justify-between gap-4">
                  <ContributorAvatar
                    avatarId={person.avatarId}
                    name={person.displayName}
                    size={isLead ? "podiumLead" : "podiumSide"}
                    className={theme.avatarRingClass}
                  />

                  {highestBadge && (
                    <div
                      className="flex flex-col items-center gap-1 shrink-0"
                      title={highestBadge.title}
                    >
                      <CivicMedal
                        badgeId={highestBadge.id}
                        tier={highestBadge.tier}
                        earned
                        size={isLead ? "lg" : "md"}
                      />
                      <span className="text-[10px] font-mono tracking-wide text-muted-foreground">
                        {highestBadge.shortLabel}
                      </span>
                    </div>
                  )}
                </div>

                {/* Identity Block */}
                <div className="mt-4 min-w-0">
                  <h3
                    className={`font-serif font-semibold tracking-tight text-foreground group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors leading-snug ${
                      isLead ? "text-xl sm:text-[22px]" : "text-lg"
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
              </div>

              {/* Grounded Score & Verified Contributions Footer */}
              <div className="mt-5 pt-4 border-t border-border/75 flex items-end justify-between gap-3">
                <div>
                  <p className="text-[10px] font-mono uppercase tracking-[0.08em] text-muted-foreground">
                    {theme.plinthLabel}
                  </p>
                  <p
                    className={`mt-0.5 font-serif leading-none font-semibold tracking-tight text-foreground tabular-nums ${
                      isLead ? "text-3xl sm:text-[34px]" : "text-2xl sm:text-[28px]"
                    }`}
                  >
                    {person.score}
                    <span className="ml-1 font-sans text-xs font-medium text-muted-foreground">
                      pts
                    </span>
                  </p>
                </div>

                <div className="text-right space-y-1 text-xs">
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
          );
        })}
      </div>

      {/* Subtle architectural baseline step under desktop podium */}
      <div
        aria-hidden="true"
        className="hidden md:block h-2 mx-2 rounded-b-xl bg-gradient-to-r from-border/40 via-border to-border/40"
      />
    </div>
  );
}
