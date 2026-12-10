"use client";

import TopBar from "@/components/layout/TopBar";
import { Clock, Bell } from "lucide-react";
import { motion } from "framer-motion";
import Link from "next/link";
import { useI18n } from "@/lib/i18n/I18nContext";
import { ComplaintTranslator } from "@/components/i18n/ComplaintTranslator";
import { useLiveComplaints } from "@/lib/hooks/useLiveComplaints";
import { CivicPinGlyph, CivicVerifiedSeal } from "@/components/icons/CivicIcons";

export default function NotificationsPage() {
  const { t } = useI18n();
  const { complaints, loading } = useLiveComplaints();
  const resolvedIssues = complaints.filter((c) => c.status === "resolved");

  const formatDate = (timestamp: unknown) => {
    if (!timestamp) return t.notifications.recently;
    const maybeDoc = timestamp as { toDate?: () => Date };
    const date = maybeDoc.toDate ? maybeDoc.toDate() : new Date(timestamp as string | number | Date);
    const now = new Date();
    const diffDays = Math.max(0, Math.floor((now.getTime() - date.getTime()) / (1000 * 3600 * 24)));

    if (diffDays === 0) return t.notifications.today;
    if (diffDays === 1) return t.notifications.yesterday;
    return `${diffDays} ${t.notifications.daysAgoSuffix}`;
  };

  return (
    <main className="min-h-screen bg-background flex flex-col">
      <TopBar />

      <div className="flex-1 max-w-4xl w-full mx-auto px-5 sm:px-8 py-10 md:py-14">
        <div className="flex items-center gap-3.5 mb-8">
          <div className="h-10 w-10 rounded-xl bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
            <Bell className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-3xl sm:text-4xl font-semibold text-foreground tracking-[-0.028em]">{t.notifications.title}</h1>
            <p className="text-sm text-muted-foreground mt-1">{t.notifications.subtitle}</p>
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-20">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
          </div>
        ) : resolvedIssues.length > 0 ? (
          <div className="space-y-4">
            {resolvedIssues.map((issue, i) => (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
                key={issue.id}
                className="bg-card rounded-2xl shadow-xs border border-border overflow-hidden hover:shadow-md transition-shadow"
              >
                <div className="p-5 sm:p-6 flex flex-col sm:flex-row gap-6">
                  {issue.imageURLs?.[0] && (
                    <div className="w-full sm:w-48 relative flex justify-center items-center rounded-lg overflow-hidden shrink-0 bg-muted/50 border border-border">
                      <img
                        src={issue.imageURLs[0]}
                        alt={issue.title || t.notifications.resolvedBadge}
                        className="w-full h-auto object-contain max-h-[250px]"
                      />
                      <div className="absolute top-2 left-2 bg-card/90 backdrop-blur-sm px-2 py-1 rounded text-[10px] font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider flex items-center gap-1 shadow-sm">
                        <CivicVerifiedSeal className="h-3 w-3" /> {t.notifications.resolvedBadge}
                      </div>
                    </div>
                  )}

                  <div className="flex-1 flex flex-col justify-center">
                    <div className="flex items-start justify-between mb-2">
                      <h3 className="font-semibold text-lg text-foreground line-clamp-2">
                        {issue.title || issue.description || t.notifications.fallbackTitle}
                      </h3>
                    </div>

                    {issue.description && (
                      <div className="mb-3 space-y-2">
                        <p className="text-sm text-muted-foreground">{issue.description}</p>
                        <ComplaintTranslator
                          complaintId={issue.id}
                          title={issue.title}
                          description={issue.description}
                          compact
                        />
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs font-medium text-muted-foreground mb-4">
                      <div className="flex items-center gap-1.5 bg-muted px-2.5 py-1 rounded-full text-muted-foreground">
                        <CivicPinGlyph className="h-3.5 w-3.5 text-blue-600" />
                        <span className="truncate max-w-[200px]">{issue.location?.address || "—"}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5" />
                        <span>{formatDate(issue.createdAt)}</span>
                      </div>
                    </div>

                    <div className="mt-auto">
                      <Link
                        href="/map"
                        className="text-sm font-semibold text-green-600 hover:text-green-700 inline-flex items-center gap-1"
                      >
                        {t.notifications.viewLiveMap} <span aria-hidden="true">&rarr;</span>
                      </Link>
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        ) : (
          <div className="bg-card rounded-xl border border-border border-dashed p-12 text-center">
            <div className="h-12 w-12 rounded-xl bg-muted flex items-center justify-center text-emerald-600 mx-auto mb-4">
              <CivicVerifiedSeal className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-medium text-foreground mb-1">{t.notifications.emptyTitle}</h3>
            <p className="text-muted-foreground">{t.notifications.emptyDesc}</p>
          </div>
        )}
      </div>
    </main>
  );
}
