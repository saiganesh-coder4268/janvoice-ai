"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/auth/AuthContext";
import { ComplaintCategory } from "@/types";
import { Clock, CheckCircle, FileText, Radio, ThumbsUp, User as UserIcon } from "lucide-react";
import { isDemoMode } from "@/lib/demo/demoData";
import { useI18n } from "@/lib/i18n/I18nContext";
import { formatCivicDate } from "@/lib/formatDate";
import { ComplaintTranslator } from "@/components/i18n/ComplaintTranslator";
import { useCommunityVotes, useLiveComplaints } from "@/lib/hooks/useLiveComplaints";
import { computeLivePlatformStats } from "@/lib/complaints/stats";
import {
  CivicArrowRightGlyph,
  CivicCategoryArtwork,
  CivicPinGlyph,
  CivicVoiceGlyph,
} from "@/components/icons/CivicIcons";

function CitizenFeedFallback() {
  return (
    <div className="flex justify-center p-12">
      <div className="animate-pulse flex space-x-4 w-full max-w-2xl">
        <div className="flex-1 space-y-4 py-1">
          <div className="h-4 bg-secondary rounded w-3/4" />
          <div className="space-y-2">
            <div className="h-4 bg-secondary rounded" />
            <div className="h-4 bg-secondary rounded w-5/6" />
          </div>
        </div>
      </div>
    </div>
  );
}

function CitizenDashboardContent() {
  const { isDemo } = useAuth();
  const { locale, t } = useI18n();
  const searchParams = useSearchParams();
  const focusedIssueId = searchParams.get("issue");
  const { complaints: rawComplaints, source, loading } = useLiveComplaints();
  const { votedIds, voteCounts, toggleVote, voteError } = useCommunityVotes();
  const { scopedComplaints: complaints } = computeLivePlatformStats(rawComplaints, {
    allowDemoIds: source === "demo",
  });
  const [activeTab, setActiveTab] = useState<"all" | "pending" | "resolved">("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");

  useEffect(() => {
    if (!loading && focusedIssueId) {
      const target = document.getElementById(`complaint-card-${focusedIssueId}`);
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }
  }, [loading, focusedIssueId]);

  if (loading) {
    return <CitizenFeedFallback />;
  }

  const allIssues = complaints;
  const pendingIssues = complaints.filter((c) => c.status !== "resolved");
  const resolvedIssues = complaints.filter((c) => c.status === "resolved");

  const statusFiltered =
    activeTab === "all" ? allIssues : activeTab === "pending" ? pendingIssues : resolvedIssues;

  const activeComplaints =
    categoryFilter === "all"
      ? statusFiltered
      : statusFiltered.filter((c) => c.category === categoryFilter);

  const presentCategories = Array.from(new Set(complaints.map((c) => c.category)));

  return (
    <div className="space-y-6 sm:space-y-8 pb-4 sm:pb-0">

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-border/80 pb-6">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-3xl sm:text-4xl font-semibold text-foreground tracking-[-0.028em]">{t.citizen.feed.title}</h1>
            {(isDemo || isDemoMode()) && (
              <span className="text-xs bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-mono font-medium px-2.5 py-0.5 rounded-md border border-emerald-500/25 flex items-center gap-1.5">
                <Radio className="h-3 w-3" /> {t.citizen.feed.demoBadge}
              </span>
            )}
          </div>
          <p className="text-muted-foreground">{t.citizen.feed.subtitle}</p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/citizen/new"
            className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 transition-colors shrink-0 shadow-sm"
          >
            <CivicVoiceGlyph className="h-4 w-4" />
            <span>{t.citizen.feed.voiceTextReport}</span>
          </Link>
        </div>
      </div>

      {/* Tabs & Category Filters */}
      {voteError && (
        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-sm text-amber-800 dark:text-amber-200">
          {voteError}
        </div>
      )}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border pb-1">
        <div className="flex space-x-8 overflow-x-auto whitespace-nowrap [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          <button
            onClick={() => setActiveTab("all")}
            className={`flex items-center gap-2 pb-3 text-sm font-semibold border-b-2 transition-all cursor-pointer ${
              activeTab === "all"
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-muted-foreground hover:text-foreground hover:border-border"
            }`}
          >
            <FileText className="h-4.5 w-4.5" />
            {t.citizen.feed.tabAll}
            <span
              className={`ml-1 px-2 py-0.5 text-xs font-semibold rounded-full ${
                activeTab === "all"
                  ? "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300"
                  : "bg-muted text-muted-foreground"
              }`}
            >
              {allIssues.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab("pending")}
            className={`flex items-center gap-2 pb-3 text-sm font-semibold border-b-2 transition-all cursor-pointer ${
              activeTab === "pending"
                ? "border-amber-500 text-amber-600"
                : "border-transparent text-muted-foreground hover:text-foreground hover:border-border"
            }`}
          >
            <Clock className="h-4.5 w-4.5" />
            {t.citizen.feed.tabPending}
            <span
              className={`ml-1 px-2 py-0.5 text-xs font-semibold rounded-full ${
                activeTab === "pending"
                  ? "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                  : "bg-muted text-muted-foreground"
              }`}
            >
              {pendingIssues.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab("resolved")}
            className={`flex items-center gap-2 pb-3 text-sm font-semibold border-b-2 transition-all cursor-pointer ${
              activeTab === "resolved"
                ? "border-green-600 text-green-600"
                : "border-transparent text-muted-foreground hover:text-foreground hover:border-border"
            }`}
          >
            <CheckCircle className="h-4.5 w-4.5" />
            {t.citizen.feed.tabResolved}
            <span
              className={`ml-1 px-2 py-0.5 text-xs font-semibold rounded-full ${
                activeTab === "resolved"
                  ? "bg-green-100 text-green-700 dark:bg-green-950/40 dark:text-green-300"
                  : "bg-muted text-muted-foreground"
              }`}
            >
              {resolvedIssues.length}
            </span>
          </button>
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label={t.common.category}
          className="mb-2 md:mb-0 px-3 py-1.5 rounded-lg border border-border bg-card text-xs font-medium text-foreground outline-none"
        >
          <option value="all">{t.citizen.feed.allCategories}</option>
          {presentCategories.map((cat) => (
            <option key={cat} value={cat}>
              {t.categoryLabels[cat as ComplaintCategory] || cat}
            </option>
          ))}
        </select>
      </div>

      {/* Grid List */}
      {activeComplaints.length === 0 ? (
        <div className="bg-card border border-border rounded-xl p-12 flex flex-col items-center text-center shadow-sm">
          <FileText className="h-12 w-12 text-muted-foreground mb-3" />
          <h3 className="text-xl font-semibold mb-2">{t.citizen.feed.emptyTitle}</h3>
          <p className="text-muted-foreground max-w-sm mb-4">{t.citizen.feed.emptyDesc}</p>
          <Link href="/citizen/new" className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium">
            {t.citizen.feed.reportFirst}
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {activeComplaints.map((complaint) => {
            const id = complaint.id || complaint.title;
            const isVoted = votedIds.includes(id);
            const isFocused = focusedIssueId === id;
            const formattedDate = formatCivicDate(complaint.createdAt, locale);

            return (
              <div
                key={id}
                id={`complaint-card-${id}`}
                className={`bg-card border rounded-2xl overflow-hidden shadow-xs hover:shadow-md transition-all flex flex-col justify-between ${
                  isFocused
                    ? "border-blue-600 ring-2 ring-blue-600/35 shadow-md"
                    : "border-border"
                }`}
              >
                {complaint.imageURLs?.[0] && (
                  <div className="relative h-44 w-full bg-muted overflow-hidden border-b border-border">
                    <img
                      src={complaint.imageURLs[0]}
                      alt={complaint.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}

                <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex justify-between items-start mb-3 gap-2">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-md bg-muted text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                          <CivicCategoryArtwork category={complaint.category} className="w-4 h-4" />
                        </span>
                        <span
                          className={`px-2.5 py-1 text-xs font-semibold rounded-full border ${
                            complaint.status === "resolved"
                              ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
                              : complaint.status === "reported"
                              ? "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25"
                              : complaint.status === "under_review"
                              ? "bg-blue-500/12 text-blue-700 dark:text-blue-300 border-blue-500/25"
                              : "bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border-indigo-500/25"
                          }`}
                        >
                          {t.statusLabels[complaint.status] || complaint.status.replace("_", " ")}
                        </span>
                      </div>
                      <span className="text-xs font-mono font-semibold px-2.5 py-0.5 rounded-md bg-muted text-foreground border border-border tabular-nums">
                        {t.common.score}: {complaint.priorityScore}
                      </span>
                    </div>
                    <h3 className="font-semibold text-lg tracking-tight text-foreground mb-2 line-clamp-2">{complaint.title}</h3>
                    <p className="text-sm text-muted-foreground mb-3 line-clamp-3">{complaint.description}</p>
                    <ComplaintTranslator
                      complaintId={complaint.id}
                      title={complaint.title}
                      description={complaint.description}
                      compact
                    />
                  </div>

                  <div className="pt-4 border-t border-border space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <CivicPinGlyph className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                        <span className="truncate">
                          {complaint.location.address} ({t.common.ward} {complaint.location.ward})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void toggleVote(id)}
                        className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold transition-colors cursor-pointer ${
                          isVoted
                            ? "bg-blue-600 text-white border-blue-600"
                            : "bg-muted/50 text-foreground border-border hover:border-blue-500/60"
                        }`}
                      >
                        <ThumbsUp className="w-3 h-3" />
                        <span>{isVoted ? t.citizen.feed.supported : t.citizen.feed.supportIssue}</span>
                        {(voteCounts[id] || 0) > 0 && (
                          <span className="tabular-nums opacity-85">({voteCounts[id]})</span>
                        )}
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center justify-between text-xs text-muted-foreground gap-2">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
                        {formattedDate && (
                          <span className="inline-flex items-center gap-1.5">
                            <Clock className="h-3.5 w-3.5 shrink-0" />
                            <span>{formattedDate}</span>
                          </span>
                        )}
                        {complaint.authorName &&
                          complaint.authorName.trim().length >= 2 &&
                          !complaint.authorName.includes("@") && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-foreground/85 truncate max-w-[140px]">
                              <UserIcon className="h-3 w-3 shrink-0 text-blue-600 dark:text-blue-400" />
                              <span className="truncate">{complaint.authorName.trim()}</span>
                            </span>
                          )}
                      </div>

                      <Link
                        href={`/map?issue=${encodeURIComponent(id)}`}
                        className="shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-blue-600/25 bg-blue-600/10 px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:bg-blue-600 hover:text-white transition-colors"
                      >
                        <CivicPinGlyph className="w-3.5 h-3.5 shrink-0" />
                        <span>{t.citizen.feed.viewOnMap}</span>
                        <CivicArrowRightGlyph className="w-3 h-3 shrink-0" />
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function CitizenDashboard() {
  return (
    <Suspense fallback={<CitizenFeedFallback />}>
      <CitizenDashboardContent />
    </Suspense>
  );
}
