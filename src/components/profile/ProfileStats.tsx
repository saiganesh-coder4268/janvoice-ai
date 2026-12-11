"use client";

import Link from "next/link";
import { useAuth } from "@/lib/auth/AuthContext";
import { getDemoComplaints } from "@/lib/demo/demoData";
import { useI18n } from "@/lib/i18n/I18nContext";
import { useCommunityVotes, useLiveComplaints } from "@/lib/hooks/useLiveComplaints";
import { summarizeUserComplaints } from "@/lib/recognition/userCounts";

export default function ProfileStats() {
  const { user, isDemo } = useAuth();
  const { t } = useI18n();
  const { complaints } = useLiveComplaints();
  const { votedIds } = useCommunityVotes();

  const isDemoSession = isDemo || Boolean(user?.uid?.startsWith("demo_"));
  const effectiveSource = isDemoSession ? getDemoComplaints() : complaints;

  const counts = summarizeUserComplaints(effectiveSource, user?.uid, { isDemoSession });
  const upvotesCount = user ? votedIds.length : 0;

  return (
    <div className="p-6 border-b border-border space-y-2.5">
      <div className="grid grid-cols-3 gap-2">
        <Link
          href="/my-complaints?status=reported"
          className="flex flex-col items-center justify-center text-center p-2.5 rounded-lg bg-secondary/50 hover:bg-secondary transition-colors cursor-pointer group"
        >
          <span className="text-xl font-bold text-foreground group-hover:text-primary transition-colors tabular-nums">
            {counts.pendingCount}
          </span>
          <span className="text-[10px] uppercase font-semibold text-muted-foreground mt-1 group-hover:text-foreground transition-colors">
            Pending
          </span>
        </Link>
        <Link
          href="/my-complaints?status=resolved"
          className="flex flex-col items-center justify-center text-center p-2.5 rounded-lg bg-secondary/50 hover:bg-secondary transition-colors cursor-pointer group"
        >
          <span className="text-xl font-bold text-foreground group-hover:text-emerald-500 transition-colors tabular-nums">
            {counts.resolvedCount}
          </span>
          <span className="text-[10px] uppercase font-semibold text-muted-foreground mt-1 group-hover:text-foreground transition-colors">
            {t.profile.resolved}
          </span>
        </Link>
        <div className="flex flex-col items-center justify-center text-center p-2.5 rounded-lg bg-secondary/50">
          <span className="text-xl font-bold text-foreground tabular-nums">{upvotesCount}</span>
          <span className="text-[10px] uppercase font-semibold text-muted-foreground mt-1">
            {t.profile.upvotes}
          </span>
        </div>
      </div>

      {user && (
        <div className="flex items-center justify-between text-[11px] text-muted-foreground px-1">
          <span>Total submitted: {counts.totalSubmitted}</span>
          <Link href="/my-complaints" className="text-blue-600 dark:text-blue-400 hover:underline font-medium">
            View all ({counts.totalSubmitted})
          </Link>
        </div>
      )}
    </div>
  );
}
