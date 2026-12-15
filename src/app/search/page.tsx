"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import TopBar from "@/components/layout/TopBar";
import { Search, Clock, AlertTriangle, AlertCircle } from "lucide-react";
import { motion } from "framer-motion";
import { useI18n } from "@/lib/i18n/I18nContext";
import { formatCivicDate } from "@/lib/formatDate";
import { ComplaintTranslator } from "@/components/i18n/ComplaintTranslator";
import { useLiveComplaints } from "@/lib/hooks/useLiveComplaints";
import {
  CivicArrowRightGlyph,
  CivicCategoryArtwork,
  CivicPinGlyph,
  CivicTextGlyph,
  CivicVerifiedSeal,
} from "@/components/icons/CivicIcons";

function SearchContent() {
  const { locale, t } = useI18n();
  const searchParams = useSearchParams();
  const urlQuery = searchParams?.get("q") ?? "";
  const [userQuery, setSearchQuery] = useState<string | null>(null);
  const { complaints: allComplaints, loading: isLoading } = useLiveComplaints();

  const searchQuery = userQuery ?? urlQuery;

  const lowerQ = searchQuery.trim().toLowerCase();
  const results = !lowerQ
    ? []
    : allComplaints.filter(
        (c) =>
          c.title?.toLowerCase().includes(lowerQ) ||
          c.description?.toLowerCase().includes(lowerQ) ||
          c.location?.address?.toLowerCase().includes(lowerQ) ||
          c.category?.toLowerCase().includes(lowerQ) ||
          String(c.location?.ward || "").toLowerCase().includes(lowerQ) ||
          c.id?.toLowerCase().includes(lowerQ)
      );

  const getStatusColor = (status: string) => {
    switch (status) {
      case "resolved":
        return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/25";
      case "under_review":
        return "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/25";
      case "assigned":
        return "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/25";
      default:
        return "bg-muted text-muted-foreground border-border";
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "resolved":
        return <CivicVerifiedSeal className="h-3.5 w-3.5" />;
      case "under_review":
        return <AlertTriangle className="h-3.5 w-3.5" />;
      case "assigned":
        return <Clock className="h-3.5 w-3.5" />;
      default:
        return <AlertCircle className="h-3.5 w-3.5" />;
    }
  };

  const formatDate = (timestamp: unknown) => {
    return formatCivicDate(timestamp, locale) || t.notifications.recently;
  };

  const sampleLocationQuery = allComplaints[0]?.location?.address?.split(",")[0] || "Road";
  const sampleCategoryQuery = allComplaints[0]?.category || "roads";
  const sampleIdQuery = allComplaints[0]?.id || "demo-complaint-1";

  return (
    <main className="min-h-screen bg-background flex flex-col">
      <TopBar />

      <div className="flex-1 max-w-4xl w-full mx-auto px-5 sm:px-8 pt-8 pb-28 md:py-14 lg:pb-14">
        <div className="text-center mb-8 space-y-2.5">
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-[-0.028em] text-foreground">{t.searchPage.title}</h1>
          <p className="text-muted-foreground">{t.searchPage.subtitle}</p>
        </div>

        <div className="relative mb-8 shadow-xs rounded-2xl overflow-hidden">
          <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-muted-foreground">
            <Search className="h-5 w-5" />
          </div>
          <input
            type="text"
            className="w-full pl-12 pr-4 py-4.5 text-base bg-card border border-border rounded-2xl text-foreground focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/20 transition-all placeholder:text-muted-foreground"
            placeholder={t.searchPage.placeholder}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        {isLoading ? (
          <div className="flex justify-center py-10">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
          </div>
        ) : !searchQuery ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <button
              type="button"
              onClick={() => setSearchQuery(sampleLocationQuery)}
              className="text-left bg-card p-5 rounded-2xl border border-border shadow-xs hover:shadow-md hover:border-blue-400/50 transition-all cursor-pointer"
            >
              <div className="h-10 w-10 bg-blue-500/12 rounded-xl flex items-center justify-center text-blue-600 dark:text-blue-400 mb-3">
                <CivicPinGlyph className="h-5 w-5" />
              </div>
              <h3 className="font-semibold text-foreground mb-1">{t.searchPage.cardLocationTitle}</h3>
              <p className="text-xs text-muted-foreground">{t.searchPage.cardLocationDesc}</p>
            </button>

            <button
              type="button"
              onClick={() => setSearchQuery(sampleCategoryQuery)}
              className="text-left bg-card p-5 rounded-2xl border border-border shadow-xs hover:shadow-md hover:border-emerald-400/50 transition-all cursor-pointer"
            >
              <div className="h-10 w-10 bg-emerald-500/12 rounded-xl flex items-center justify-center text-emerald-600 dark:text-emerald-400 mb-3">
                <CivicCategoryArtwork category="roads" className="h-5 w-5" />
              </div>
              <h3 className="font-semibold text-foreground mb-1">{t.searchPage.cardCategoryTitle}</h3>
              <p className="text-xs text-muted-foreground">{t.searchPage.cardCategoryDesc}</p>
            </button>

            <button
              type="button"
              onClick={() => setSearchQuery(sampleIdQuery)}
              className="text-left bg-card p-5 rounded-2xl border border-border shadow-xs hover:shadow-md hover:border-indigo-400/50 transition-all cursor-pointer"
            >
              <div className="h-10 w-10 bg-indigo-500/12 rounded-xl flex items-center justify-center text-indigo-600 dark:text-indigo-400 mb-3">
                <CivicTextGlyph className="h-5 w-5" />
              </div>
              <h3 className="font-semibold text-foreground mb-1">{t.searchPage.cardIdTitle}</h3>
              <p className="text-xs text-muted-foreground">{t.searchPage.cardIdDesc}</p>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {results.length === 0 ? (
              <div className="text-center py-12 bg-card rounded-xl border border-border border-dashed">
                <p className="text-muted-foreground">
                  {t.searchPage.noResultsPrefix} &ldquo;{searchQuery}&rdquo;
                </p>
              </div>
            ) : (
              results.map((issue, i) => (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.05 }}
                  key={issue.id}
                  className="bg-card rounded-xl shadow-sm border border-border overflow-hidden hover:shadow-md transition-shadow"
                >
                  <div className="p-4 sm:p-5 flex flex-col sm:flex-row gap-4">
                    {issue.imageURLs?.[0] && (
                      <div className="w-full sm:w-32 flex justify-center items-center rounded-lg overflow-hidden shrink-0 bg-muted/50">
                        <img
                          src={issue.imageURLs[0]}
                          alt={issue.title}
                          className="w-full h-auto object-contain max-h-[200px]"
                        />
                      </div>
                    )}

                    <div className="flex-1 flex flex-col justify-center">
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <h3 className="font-semibold text-base text-foreground line-clamp-1">{issue.title}</h3>
                        <div
                          className={`flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${getStatusColor(
                            issue.status
                          )} shrink-0`}
                        >
                          {getStatusIcon(issue.status)}
                          <span>{t.statusLabels[issue.status] || issue.status.replace("_", " ")}</span>
                        </div>
                      </div>

                      <p className="text-sm text-muted-foreground mb-3">{issue.description}</p>

                      <div className="mb-3">
                        <ComplaintTranslator
                          complaintId={issue.id}
                          title={issue.title}
                          description={issue.description}
                          compact
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-medium text-muted-foreground">
                        <div className="flex flex-wrap items-center gap-3">
                          <div className="flex items-center gap-1.5 bg-muted px-2 py-1 rounded-md text-muted-foreground">
                            <CivicPinGlyph className="h-3.5 w-3.5 text-blue-600" />
                            <span className="truncate max-w-[160px]">{issue.location?.address || "—"}</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Clock className="h-3 w-3" />
                            <span>{formatDate(issue.createdAt)}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <Link
                            href={`/map?issue=${encodeURIComponent(issue.id || issue.title)}`}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                          >
                            <CivicPinGlyph className="w-3.5 h-3.5" />
                            <span>{t.citizen.feed.viewOnMap}</span>
                          </Link>
                          <Link
                            href={`/citizen?issue=${encodeURIComponent(issue.id || issue.title)}`}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-foreground/80 hover:text-foreground hover:underline"
                          >
                            <span>{t.home.spotlight.inspectReport}</span>
                            <CivicArrowRightGlyph className="w-3.5 h-3.5" />
                          </Link>
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.div>
              ))
            )}
          </div>
        )}
      </div>
    </main>
  );
}

export default function SearchPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-background flex flex-col">
          <TopBar />
        </main>
      }
    >
      <SearchContent />
    </Suspense>
  );
}
