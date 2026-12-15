"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronLeft, ChevronRight, Heart, Lock } from "lucide-react";
import { useI18n } from "@/lib/i18n/I18nContext";
import { ACHIEVEMENT_BY_ID } from "@/lib/recognition/badges";
import { formatContributorDisplayName } from "@/lib/recognition/display";
import { ContributorSummary } from "@/lib/recognition/types";
import { CivicMedal } from "./CivicMedal";
import { ContributorAvatar } from "./ContributorAvatar";

interface LeaderboardLedgerProps {
  contributors: ContributorSummary[];
  currentUserSummary: ContributorSummary | null;
  onAppreciate?: (targetUid: string) => void;
  appreciatingUid?: string | null;
  canAppreciate?: boolean;
}

const PAGE_SIZE = 25;

export function LeaderboardLedger({
  contributors,
  currentUserSummary,
  onAppreciate,
  appreciatingUid,
  canAppreciate = false,
}: LeaderboardLedgerProps) {
  const { t } = useI18n();
  const r = t.recognition;
  const [page, setPage] = useState(0);
  const [expandedUid, setExpandedUid] = useState<string | null>(null);

  const totalPages = Math.max(1, Math.ceil(contributors.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const visibleSlice = contributors.slice(
    safePage * PAGE_SIZE,
    (safePage + 1) * PAGE_SIZE
  );

  const currentUserInVisible =
    currentUserSummary &&
    visibleSlice.some((c) => c.uid === currentUserSummary.uid);

  if (contributors.length === 0 && !currentUserSummary) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-card/50 px-6 py-8 text-center">
        <p className="text-sm font-medium text-foreground">
          No additional ranked contributors for this filter.
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Switch to All Time or All Contributors above to view more rankings.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Pinned personal summary strip if current user is ranked outside Top 3 & current page */}
      {currentUserSummary &&
        currentUserSummary.rank > 3 &&
        !currentUserInVisible && (
          <Link
            href="/profile"
            className="flex items-center justify-between gap-3 rounded-xl border border-blue-600/35 bg-blue-600/[0.06] px-4 py-3 transition-colors hover:bg-blue-600/[0.1]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-7 text-xs font-mono font-semibold text-blue-700 dark:text-blue-300">
                #{String(currentUserSummary.rank).padStart(2, "0")}
              </span>
              <ContributorAvatar
                avatarId={currentUserSummary.avatarId}
                name={formatContributorDisplayName(currentUserSummary, r)}
                isPrivate={currentUserSummary.isPrivateContributor}
                hasPublicProfile={currentUserSummary.hasPublicProfile}
                wardBadge={currentUserSummary.wardBadge}
                primaryWard={currentUserSummary.primaryWards?.[0] || null}
                size="sm"
              />
              <div className="min-w-0">
                <p
                  title={formatContributorDisplayName(currentUserSummary, r)}
                  className="line-clamp-2 break-words text-sm font-semibold text-foreground"
                >
                  {formatContributorDisplayName(currentUserSummary, r)} (You)
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {currentUserSummary.level} · {currentUserSummary.earnedBadges.length}{" "}
                  {currentUserSummary.earnedBadges.length === 1 ? "medal" : "medals"}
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
          <div className="px-5 py-7 text-center text-xs text-muted-foreground">
            All qualifying contributors in this view are featured on the podium above.
          </div>
        ) : (
          visibleSlice.map((person) => {
            const highest = person.highestBadgeId
              ? ACHIEVEMENT_BY_ID[person.highestBadgeId]
              : null;
            const isExpanded = expandedUid === person.uid;
            const displayName = formatContributorDisplayName(person, r);

            return (
              <div
                key={person.uid}
                className={person.isCurrentUser ? "bg-blue-600/[0.04]" : ""}
              >
                <div className="flex items-center justify-between gap-1.5 sm:gap-2 px-3 sm:px-5 py-3 sm:py-3.5 hover:bg-muted/45 transition-colors min-w-0">
                  <Link
                    href={`/profile?contributor=${encodeURIComponent(person.uid)}`}
                    className="group flex items-center justify-between gap-2 sm:gap-4 min-w-0 flex-1"
                  >
                    <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
                      <span className="w-5.5 sm:w-8 shrink-0 font-serif text-xs sm:text-sm font-semibold text-muted-foreground tabular-nums">
                        #{String(person.rank).padStart(2, "0")}
                      </span>

                      <ContributorAvatar
                        avatarId={person.avatarId}
                        name={displayName}
                        isPrivate={person.isPrivateContributor}
                        hasPublicProfile={person.hasPublicProfile}
                        wardBadge={person.wardBadge}
                        primaryWard={person.primaryWards?.[0] || null}
                        size="sm"
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {person.isPrivateContributor && (
                            <span
                              title={r.privateTooltip}
                              aria-label={r.privateTooltip}
                              className="inline-flex shrink-0 text-muted-foreground"
                            >
                              <Lock className="h-3.5 w-3.5" />
                            </span>
                          )}
                          <span
                            title={displayName}
                            className="line-clamp-2 break-words font-serif text-[14px] sm:text-[15px] font-semibold leading-tight sm:leading-snug text-foreground group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors"
                          >
                            {displayName}
                          </span>
                          {person.isTiedRank && (
                            <span className="hidden sm:inline-flex shrink-0 rounded-full border border-border bg-muted/60 px-1.5 py-0.5 text-[10px] font-medium text-foreground">
                              {r.tiedRankBadge}
                            </span>
                          )}
                          {person.isCurrentUser && (
                            <span className="shrink-0 rounded-full border border-blue-600/30 bg-blue-600/10 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                              You
                            </span>
                          )}
                          {person.isDemoContributor && (
                            <span className="hidden sm:inline-flex shrink-0 rounded-full border border-border bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                              Demo
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] sm:text-xs text-muted-foreground mt-0.5 truncate">
                          {person.isTiedRank && (
                            <span className="sm:hidden">{r.tiedRankBadge} · </span>
                          )}
                          {person.level}
                          {person.primaryWards.length > 0
                            ? ` · ${person.primaryWards[0]}`
                            : ""}
                          <span className="sm:hidden">
                            {" "}
                            · {person.eligibleReportsCount}{" "}
                            {person.eligibleReportsCount === 1 ? "report" : "reports"}
                          </span>
                        </p>
                      </div>
                    </div>

                    {/* Desktop & Tablet concise contribution record */}
                    <div className="hidden sm:flex items-center gap-2 shrink-0 text-[11px] font-mono text-muted-foreground tabular-nums">
                      <span className="rounded-md border border-border/70 bg-muted/35 px-2 py-0.5">
                        {person.eligibleReportsCount}{" "}
                        {person.eligibleReportsCount === 1 ? "report" : "reports"}
                      </span>
                      <span className="rounded-md border border-emerald-600/25 bg-emerald-600/10 px-2 py-0.5 text-emerald-700 dark:text-emerald-300">
                        {person.resolvedReportsCount} resolved
                      </span>
                    </div>

                    {/* Highest Achievement Badge + Exact Score */}
                    <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
                      {highest && (
                        <div
                          className="hidden sm:block"
                          title={`${highest.title} (${highest.silhouetteName})`}
                        >
                          <CivicMedal
                            badgeId={highest.id}
                            tier={highest.tier}
                            earned
                            size="sm"
                          />
                        </div>
                      )}
                      <div className="text-right min-w-[40px] sm:min-w-[50px]">
                        <span className="block font-serif text-[15px] sm:text-base font-semibold text-foreground tabular-nums leading-none">
                          {person.score}
                        </span>
                        <span className="block mt-0.5 text-[10px] text-muted-foreground">
                          pts
                        </span>
                      </div>
                      <ChevronRight className="hidden sm:block h-4 w-4 text-muted-foreground group-hover:translate-x-0.5 transition-transform shrink-0" />
                    </div>
                  </Link>

                  {onAppreciate && (
                    <button
                      type="button"
                      disabled={
                        Boolean(person.isCurrentUser) ||
                        appreciatingUid === person.uid
                      }
                      onClick={() => onAppreciate(person.uid)}
                      aria-pressed={Boolean(person.hasAppreciated)}
                      aria-label={
                        person.isCurrentUser
                          ? `You have ${person.appreciationCount ?? 0} community appreciations`
                          : !canAppreciate
                            ? "Sign in to appreciate this contributor"
                            : person.hasAppreciated
                              ? `Remove appreciation from ${displayName}`
                              : `Appreciate ${displayName}'s civic contributions`
                      }
                      title={
                        person.isCurrentUser
                          ? "Self-appreciation is disabled"
                          : !canAppreciate
                            ? "Sign in to appreciate contributors"
                            : "Community appreciation (does not affect rank or verified score)"
                      }
                      className={`inline-flex h-7 sm:h-8 shrink-0 items-center gap-1 rounded-lg border px-1.5 sm:px-2 text-[11px] font-mono tabular-nums transition-colors ${
                        person.isCurrentUser
                          ? "border-border/50 bg-muted/20 text-muted-foreground cursor-not-allowed opacity-70"
                          : person.hasAppreciated
                            ? "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 cursor-pointer hover:bg-rose-500/15"
                            : "border-border/70 bg-background text-muted-foreground hover:border-rose-500/35 hover:text-foreground cursor-pointer"
                      }`}
                    >
                      <Heart
                        className={`h-3 w-3 ${
                          person.hasAppreciated ? "fill-current" : ""
                        }`}
                      />
                      <span>{person.appreciationCount ?? 0}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      setExpandedUid((prev) => (prev === person.uid ? null : person.uid))
                    }
                    aria-expanded={isExpanded}
                    aria-label={`Inspect score breakdown for ${displayName}`}
                    title="Inspect score math"
                    className="inline-flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-background text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
                  >
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform duration-200 ${
                        isExpanded ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                </div>

                {/* Inline Additive Score Verification Receipt */}
                {isExpanded && (
                  <div className="border-t border-border/60 bg-muted/25 px-4 sm:px-5 py-3 text-[11px] text-muted-foreground flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums">
                      <span>+{person.dimensions.baseReports} valid</span>
                      <span>+{person.dimensions.completeness} detail</span>
                      <span>+{person.dimensions.supportingEvidence} media</span>
                      <span>+{person.dimensions.corroboration} {r.corroboratedLabel}</span>
                      <span className="text-emerald-700 dark:text-emerald-400">
                        +{person.dimensions.verifiedOutcomes} outcome
                      </span>
                      <span className="font-semibold text-foreground">
                        = {person.score} pts
                      </span>
                    </div>
                    <span>
                      {person.eligibleReportsCount} eligible
                      {person.duplicateOrIneligibleCount > 0
                        ? ` · ${person.duplicateOrIneligibleCount} excluded`
                        : ""}
                    </span>
                  </div>
                )}
              </div>
            );
          })
        )}

        {/* Pagination footer when contributors exceed PAGE_SIZE */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between gap-3 bg-muted/25 px-4 py-2.5 text-xs text-muted-foreground">
            <span className="font-mono">
              Showing {safePage * PAGE_SIZE + 1}–
              {Math.min((safePage + 1) * PAGE_SIZE, contributors.length)} of{" "}
              {contributors.length}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                aria-label="Previous page"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-foreground hover:bg-muted disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages - 1}
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                aria-label="Next page"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-foreground hover:bg-muted disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
