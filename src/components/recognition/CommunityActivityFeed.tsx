"use client";

import Link from "next/link";
import { Award, CheckCircle2, Camera, FileCheck2, Users } from "lucide-react";
import { CivicActivityEvent, CivicActivityType } from "@/lib/recognition/types";
import { ContributorAvatar } from "./ContributorAvatar";

interface CommunityActivityFeedProps {
  events: CivicActivityEvent[];
  emptyMessage?: string;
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

function formatActivityDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Recent";
  const diffMs = Date.now() - date.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) return `${Math.max(1, mins)}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function CommunityActivityFeed({
  events,
  emptyMessage = "No public civic milestones recorded for this filter yet.",
}: CommunityActivityFeedProps) {
  if (events.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-card/50 px-5 py-8 text-center">
        <p className="text-xs text-muted-foreground">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className="divide-y divide-border/70 overflow-hidden rounded-2xl border border-border bg-card">
      {events.map((ev) => {
        const meta = TYPE_META[ev.type] || TYPE_META.report_submitted;
        const Icon = meta.icon;

        return (
          <div key={ev.id} className="px-4 py-3.5 flex items-start gap-3">
            <Link
              href={`/profile?contributor=${encodeURIComponent(ev.actorId)}`}
              className="shrink-0 mt-0.5"
              aria-label={`View profile for ${ev.actorName}`}
            >
              <ContributorAvatar
                avatarId={ev.actorAvatarId}
                name={ev.actorName}
                size="sm"
              />
            </Link>

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Link
                    href={`/profile?contributor=${encodeURIComponent(ev.actorId)}`}
                    className="truncate text-xs font-semibold text-foreground hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                  >
                    {ev.actorName}
                  </Link>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.toneClass}`}
                  >
                    <Icon className="h-2.5 w-2.5" />
                    {meta.label}
                  </span>
                </div>
                <span className="text-[11px] font-mono text-muted-foreground shrink-0">
                  {formatActivityDate(ev.timestamp)}
                </span>
              </div>

              <p className="text-xs font-medium text-foreground leading-snug line-clamp-2">
                {ev.title}
              </p>

              <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                <span>{ev.summary}</span>
                {ev.ward && (
                  <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-foreground/80">
                    {ev.ward}
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
