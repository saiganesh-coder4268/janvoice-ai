"use client";

import Link from "next/link";
import { ArrowUpRight, CheckCircle2, Camera } from "lucide-react";
import { ACHIEVEMENT_BY_ID } from "@/lib/recognition/badges";
import { ContributorSummary } from "@/lib/recognition/types";
import { CivicMedal } from "./CivicMedal";
import { ContributorAvatar } from "./ContributorAvatar";

interface PodiumTopThreeProps {
  contributors: ContributorSummary[];
}

const RANK_STYLE: Record<
  1 | 2 | 3,
  {
    label: string;
    numeral: string;
    borderClass: string;
    badgePillClass: string;
    desktopOrder: string;
    mobileOrder: string;
    elevation: string;
  }
> = {
  1: {
    label: "1st Place",
    numeral: "01",
    borderClass:
      "border-yellow-600/35 dark:border-yellow-500/35 shadow-[0_18px_40px_-24px_rgba(161,98,7,0.45)]",
    badgePillClass:
      "border-yellow-600/30 bg-yellow-500/12 text-yellow-800 dark:text-yellow-300",
    desktopOrder: "md:order-2",
    mobileOrder: "order-1",
    elevation: "md:-translate-y-2.5",
  },
  2: {
    label: "2nd Place",
    numeral: "02",
    borderClass:
      "border-slate-400/45 dark:border-slate-500/40 shadow-[0_14px_30px_-22px_rgba(15,23,42,0.3)]",
    badgePillClass:
      "border-slate-500/30 bg-slate-500/10 text-slate-700 dark:text-slate-200",
    desktopOrder: "md:order-1",
    mobileOrder: "order-2",
    elevation: "",
  },
  3: {
    label: "3rd Place",
    numeral: "03",
    borderClass:
      "border-amber-700/35 dark:border-amber-600/35 shadow-[0_14px_30px_-22px_rgba(120,53,15,0.3)]",
    badgePillClass:
      "border-amber-700/30 bg-amber-700/10 text-amber-800 dark:text-amber-300",
    desktopOrder: "md:order-3",
    mobileOrder: "order-3",
    elevation: "",
  },
};

export function PodiumTopThree({ contributors }: PodiumTopThreeProps) {
  if (contributors.length === 0) return null;

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 lg:gap-5 items-end pt-2">
      {contributors.slice(0, 3).map((person, idx) => {
        const slotRank = ((idx + 1) as 1 | 2 | 3) || 3;
        const cfg = RANK_STYLE[slotRank];
        const highestBadge = person.highestBadgeId
          ? ACHIEVEMENT_BY_ID[person.highestBadgeId]
          : null;

        return (
          <Link
            key={person.uid}
            href={`/profile?contributor=${encodeURIComponent(person.uid)}`}
            className={`group relative flex flex-col justify-between rounded-2xl border bg-card p-5 transition-all duration-200 hover:-translate-y-1 hover:border-blue-600/45 ${cfg.borderClass} ${cfg.mobileOrder} ${cfg.desktopOrder} ${cfg.elevation}`}
          >
            {/* Subtle top hairline accent for #1 */}
            {slotRank === 1 && (
              <div className="pointer-events-none absolute inset-x-5 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-yellow-500/70 to-transparent" />
            )}

            <div>
              {/* Header row: Rank & Highest Medal */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-mono font-semibold ${cfg.badgePillClass}`}
                  >
                    #{person.rank} · {cfg.label}
                  </span>
                  {person.isCurrentUser && (
                    <span className="inline-flex items-center rounded-full border border-blue-600/30 bg-blue-600/10 px-2 py-0.5 text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                      You
                    </span>
                  )}
                </div>

                {highestBadge && (
                  <div className="shrink-0" title={highestBadge.title}>
                    <CivicMedal
                      badgeId={highestBadge.id}
                      tier={highestBadge.tier}
                      earned
                      size={slotRank === 1 ? "md" : "sm"}
                    />
                  </div>
                )}
              </div>

              {/* Identity */}
              <div className="mt-4 flex items-center gap-3.5 min-w-0">
                <ContributorAvatar
                  avatarId={person.avatarId}
                  name={person.displayName}
                  size={slotRank === 1 ? "lg" : "md"}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <h3 className="truncate text-base sm:text-[17px] font-semibold tracking-tight text-foreground group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                      {person.displayName}
                    </h3>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                  <p className="text-xs text-muted-foreground truncate">
                    {person.username ? `${person.username} · ` : ""}
                    {person.level}
                  </p>
                </div>
              </div>
            </div>

            {/* Score & Honest Breakdown */}
            <div className="mt-5 pt-4 border-t border-border/70 flex items-end justify-between gap-4">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
                  Contribution Score
                </p>
                <p className="mt-0.5 font-serif text-2xl sm:text-[28px] leading-none font-semibold tracking-tight text-foreground tabular-nums">
                  {person.score}
                  <span className="ml-1 font-sans text-xs font-medium text-muted-foreground">
                    pts
                  </span>
                </p>
              </div>

              <div className="text-right space-y-1 text-xs text-muted-foreground">
                <div className="inline-flex items-center justify-end gap-1 font-medium text-foreground/85">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{person.resolvedReportsCount} resolved</span>
                </div>
                <div className="inline-flex items-center justify-end gap-1 text-[11px] whitespace-nowrap">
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
  );
}
