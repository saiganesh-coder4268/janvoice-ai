"use client";

import Link from "next/link";
import { useI18n } from "@/lib/i18n/I18nContext";
import { useCommunityVotes, useLiveComplaints } from "@/lib/hooks/useLiveComplaints";

export default function ProfileStats() {
  const { t } = useI18n();
  const { complaints } = useLiveComplaints();
  const { votedIds } = useCommunityVotes();

  const reportedCount = complaints.filter((c) => c.status !== "resolved").length;
  const resolvedCount = complaints.filter((c) => c.status === "resolved").length;
  const upvotesCount = votedIds.length;

  return (
    <div className="grid grid-cols-3 gap-2 p-6 border-b border-border">
      <Link
        href="/my-complaints?status=reported"
        className="flex flex-col items-center justify-center text-center p-2 rounded-lg bg-secondary/50 hover:bg-secondary transition-colors cursor-pointer group"
      >
        <span className="text-xl font-bold text-foreground group-hover:text-primary transition-colors">
          {reportedCount}
        </span>
        <span className="text-[10px] uppercase font-semibold text-muted-foreground mt-1 group-hover:text-foreground transition-colors">
          {t.profile.reported}
        </span>
      </Link>
      <Link
        href="/my-complaints?status=resolved"
        className="flex flex-col items-center justify-center text-center p-2 rounded-lg bg-secondary/50 hover:bg-secondary transition-colors cursor-pointer group"
      >
        <span className="text-xl font-bold text-foreground group-hover:text-emerald-500 transition-colors">
          {resolvedCount}
        </span>
        <span className="text-[10px] uppercase font-semibold text-muted-foreground mt-1 group-hover:text-foreground transition-colors">
          {t.profile.resolved}
        </span>
      </Link>
      <div className="flex flex-col items-center justify-center text-center p-2 rounded-lg bg-secondary/50">
        <span className="text-xl font-bold text-foreground">{upvotesCount}</span>
        <span className="text-[10px] uppercase font-semibold text-muted-foreground mt-1">
          {t.profile.upvotes}
        </span>
      </div>
    </div>
  );
}
