"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { ACHIEVEMENT_BY_ID } from "@/lib/recognition/badges";
import { ContributorSummary } from "@/lib/recognition/types";
import { CivicMedal } from "./CivicMedal";
import { ContributorAvatar } from "./ContributorAvatar";

interface LeaderboardLedgerProps {
  contributors: ContributorSummary[];
  currentUserSummary: ContributorSummary | null;
}

export function LeaderboardLedger({
  contributors,
  currentUserSummary,
}: LeaderboardLedgerProps) {
  const currentUserInList =
    currentUserSummary &&
    contributors.some((c) => c.uid === currentUserSummary.uid);

  if (contributors.length === 0 && !currentUserSummary) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-card/50 px-6 py-10 text-center">
        <p className="text-sm font-medium text-foreground">
          No additional ranked contributors for this filter.
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Switch to All Time or All Wards above to inspect the full city ledger.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {/* Pinned personal summary strip if current user sits outside visible top 3 / slice */}
      {currentUserSummary && currentUserSummary.rank > 3 && !currentUserInList && (
        <Link
          href="/profile"
          className="flex items-center justify-between gap-3 rounded-xl border border-blue-600/35 bg-blue-600/[0.05] px-4 py-3 transition-colors hover:bg-blue-600/[0.09]"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-7 text-xs font-mono font-semibold text-blue-700 dark:text-blue-300">
              #{currentUserSummary.rank}
            </span>
            <ContributorAvatar
              avatarId={currentUserSummary.avatarId}
              name={currentUserSummary.displayName}
              size="sm"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">
                {currentUserSummary.displayName} (You)
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {currentUserSummary.level} · {currentUserSummary.earnedBadges.length} medals
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="font-mono text-sm font-semibold text-foreground tabular-nums">
              {currentUserSummary.score} pts
            </span>
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
          </div>
        </Link>
      )}

      <div className="divide-y divide-border/70 overflow-hidden rounded-2xl border border-border bg-card">
        {contributors.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-muted-foreground">
            All qualifying contributors in this view are featured on the Top 3 Podium above.
          </div>
        ) : (
          contributors.map((person) => {
            const highest = person.highestBadgeId
              ? ACHIEVEMENT_BY_ID[person.highestBadgeId]
              : null;

            return (
              <Link
                key={person.uid}
                href={`/profile?contributor=${encodeURIComponent(person.uid)}`}
                className={`group flex items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-muted/50 ${
                  person.isCurrentUser ? "bg-blue-600/[0.04]" : ""
                }`}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <span className="w-7 shrink-0 text-xs font-mono font-semibold text-muted-foreground tabular-nums">
                    #{String(person.rank).padStart(2, "0")}
                  </span>

                  <ContributorAvatar
                    avatarId={person.avatarId}
                    name={person.displayName}
                    size="sm"
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="truncate text-sm font-semibold text-foreground group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                        {person.displayName}
                      </span>
                      {person.isCurrentUser && (
                        <span className="shrink-0 rounded-full border border-blue-600/30 bg-blue-600/10 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                          You
                        </span>
                      )}
                    </div>
                    <p className="truncate text-xs text-muted-foreground">
                      {person.level}
                      {person.primaryWards.length > 0
                        ? ` · ${/^\d+$/.test(person.primaryWards[0]) ? `Ward ${person.primaryWards[0]}` : person.primaryWards[0]}`
                        : ""}
                    </p>
                  </div>
                </div>

                {/* Desktop detail pills */}
                <div className="hidden sm:flex items-center gap-4 shrink-0 text-xs text-muted-foreground tabular-nums">
                  <span>
                    {person.eligibleReportsCount}{" "}
                    {person.eligibleReportsCount === 1 ? "report" : "reports"}
                  </span>
                  <span>{person.resolvedReportsCount} resolved</span>
                </div>

                {/* Highest Medal + Score */}
                <div className="flex items-center gap-2.5 shrink-0">
                  {highest && (
                    <div title={highest.title}>
                      <CivicMedal
                        badgeId={highest.id}
                        tier={highest.tier}
                        earned
                        size="xs"
                      />
                    </div>
                  )}
                  <div className="text-right min-w-[58px]">
                    <span className="block font-mono text-sm font-semibold text-foreground tabular-nums">
                      {person.score}
                    </span>
                    <span className="block text-[10px] uppercase tracking-wider text-muted-foreground">
                      pts
                    </span>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:translate-x-0.5 transition-transform" />
                </div>
              </Link>
            );
          })
        )}
      </div>
    </div>
  );
}
