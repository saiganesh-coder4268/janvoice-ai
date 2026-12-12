"use client";

import { useState } from "react";
import Link from "next/link";
import { Award, Camera, CheckCircle2, ChevronDown, FileCheck2, Lock, Users } from "lucide-react";
import { useI18n } from "@/lib/i18n/I18nContext";
import { formatActivityActorName } from "@/lib/recognition/display";
import { CivicActivityEvent, CivicActivityType } from "@/lib/recognition/types";
import { ContributorAvatar } from "./ContributorAvatar";

interface CommunityActivityFeedProps {
  events: CivicActivityEvent[];
  emptyMessage?: string;
  initialLimit?: number;
}

const TYPE_META: Record<
  CivicActivityType,
  { label: string; icon: typeof FileCheck2; toneClass: string }
> = {
  report_submitted: {
    label: "Filed",
    icon: FileCheck2,
    toneClass: "text-blue-700 dark:text-blue-300 bg-blue-600/10 border-blue-600/25",
  },
  evidence_added: {
    label: "Evidence",
    icon: Camera,
    toneClass: "text-cyan-700 dark:text-cyan-300 bg-cyan-600/10 border-cyan-600/25",
  },
  corroboration_received: {
    label: "Corroborated",
    icon: Users,
    toneClass: "text-indigo-700 dark:text-indigo-300 bg-indigo-600/10 border-indigo-600/25",
  },
  status_progressed: {
    label: "In Progress",
    icon: FileCheck2,
    toneClass: "text-amber-700 dark:text-amber-300 bg-amber-500/10 border-amber-500/25",
  },
  resolution_confirmed: {
    label: "Resolved",
    icon: CheckCircle2,
    toneClass: "text-emerald-700 dark:text-emerald-300 bg-emerald-600/10 border-emerald-600/25",
  },
  achievement_earned: {
    label: "Medal Earned",
    icon: Award,
    toneClass: "text-yellow-800 dark:text-yellow-300 bg-yellow-500/12 border-yellow-600/30",
  },
};

function formatActivityDate(iso: string, uiLocale: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const intlLocale =
    uiLocale === "te" ? "te-IN" : uiLocale === "hi" ? "hi-IN" : "en-IN";
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return new Intl.DateTimeFormat(
    intlLocale,
    sameYear
      ? { day: "numeric", month: "short" }
      : { day: "numeric", month: "short", year: "numeric" }
  ).format(date);
}

export function CommunityActivityFeed({
  events,
  emptyMessage = "No public civic milestones recorded for this filter yet.",
  initialLimit = 5,
}: CommunityActivityFeedProps) {
  const { locale, t } = useI18n();
  const r = t.recognition;
  const [expanded, setExpanded] = useState(false);

  if (events.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-card/50 px-5 py-8 text-center">
        <p className="text-xs text-muted-foreground">{emptyMessage}</p>
      </div>
    );
  }

  const hasOverflow = events.length > initialLimit;
  const displayedEvents = expanded ? events : events.slice(0, initialLimit);

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card">
      <div className="divide-y divide-border/70">
        {displayedEvents.map((ev) => {
          const meta = TYPE_META[ev.type] || TYPE_META.report_submitted;
          const Icon = meta.icon;
          const actorName = formatActivityActorName(ev, r);

          return (
            <div key={ev.id} className="px-4 py-3 flex items-start gap-3">
              <Link
                href={`/profile?contributor=${encodeURIComponent(ev.actorId)}`}
                className="shrink-0 mt-0.5"
                aria-label={`View profile for ${actorName}`}
              >
                <ContributorAvatar
                  avatarId={ev.actorAvatarId}
                  name={actorName}
                  isPrivate={ev.actorIsPrivate}
                  hasPublicProfile={ev.actorHasPublicProfile}
                  primaryWard={ev.actorWard || ev.ward}
                  size="sm"
                />
              </Link>

              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {ev.actorIsPrivate && (
                      <span
                        title={r.privateTooltip}
                        aria-label={r.privateTooltip}
                        className="inline-flex text-muted-foreground shrink-0"
                      >
                        <Lock className="h-3 w-3" />
                      </span>
                    )}
                    <Link
                      href={`/profile?contributor=${encodeURIComponent(ev.actorId)}`}
                      title={actorName}
                      className="line-clamp-1 break-words text-xs font-semibold text-foreground hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                    >
                      {actorName}
                    </Link>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold shrink-0 ${meta.toneClass}`}
                    >
                      <Icon className="h-2.5 w-2.5" />
                      {meta.label}
                    </span>
                  </div>
                  <span className="text-[11px] text-muted-foreground shrink-0 tabular-nums">
                    {formatActivityDate(ev.timestamp, locale)}
                  </span>
                </div>

                <p className="text-xs font-medium text-foreground leading-snug line-clamp-1">
                  {ev.title}
                </p>

                <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                  <span className="line-clamp-1">{ev.summary}</span>
                  {ev.ward && (
                    <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-foreground/80 shrink-0">
                      {ev.ward}
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {hasOverflow && (
        <div className="border-t border-border/70 bg-muted/25 px-4 py-2.5">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            className="inline-flex w-full min-h-[34px] items-center justify-center gap-1.5 text-xs font-medium text-foreground hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer"
          >
            <span>
              {expanded
                ? `Show fewer (top ${initialLimit})`
                : `View all ${events.length} recent milestones`}
            </span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${
                expanded ? "rotate-180" : ""
              }`}
            />
          </button>
        </div>
      )}
    </div>
  );
}
