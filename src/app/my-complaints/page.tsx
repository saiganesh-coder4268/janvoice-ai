"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth/AuthContext";
import { getDemoComplaints } from "@/lib/demo/demoData";
import { summarizeUserComplaints } from "@/lib/recognition/userCounts";
import { motion } from "framer-motion";
import { Clock, AlertCircle } from "lucide-react";
import TopBar from "@/components/layout/TopBar";
import { useRouter } from "next/navigation";
import { useI18n } from "@/lib/i18n/I18nContext";
import { formatCivicDate } from "@/lib/formatDate";
import { ComplaintTranslator } from "@/components/i18n/ComplaintTranslator";
import { useLiveComplaints } from "@/lib/hooks/useLiveComplaints";
import { CivicArrowRightGlyph, CivicPinGlyph, CivicVerifiedSeal } from "@/components/icons/CivicIcons";

function subscribeDemoStore(onChange: () => void) {
  window.addEventListener("janvoice-demo-storage", onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener("janvoice-demo-storage", onChange);
    window.removeEventListener("storage", onChange);
  };
}

function getClientDemoSnapshot() {
  try {
    return window.localStorage.getItem("janvoice_demo_complaints_v1") ?? "initialized";
  } catch {
    return "initialized";
  }
}

function getServerDemoSnapshot() {
  return "ssr";
}

export default function MyComplaintsPage() {
  const { user, isDemo, loading: authLoading } = useAuth();
  const { locale, t } = useI18n();
  const { complaints: allComplaints, loading: complaintsLoading } = useLiveComplaints();
  const router = useRouter();
  const demoSnapshot = useSyncExternalStore(subscribeDemoStore, getClientDemoSnapshot, getServerDemoSnapshot);
  const isClientReady = demoSnapshot !== "ssr";

  const [filter, setFilter] = useState<string>(() => {
    if (typeof window !== "undefined") {
      const statusParam = new URLSearchParams(window.location.search).get("status");
      if (statusParam === "reported" || statusParam === "resolved") return statusParam;
    }
    return "all";
  });

  const isDemoSession = isDemo || Boolean(user?.uid?.startsWith("demo_"));
  const userUid = user?.uid || (isDemoSession ? "demo_user_vizag" : null);
  const effectiveSource = isClientReady && isDemoSession ? getDemoComplaints() : allComplaints;
  const counts = summarizeUserComplaints(effectiveSource, userUid, { isDemoSession });
  const myComplaints = counts.items;

  const visibleComplaints = myComplaints.filter(
    (c) => filter === "all" || (filter === "reported" ? c.status !== "resolved" : c.status === "resolved")
  );

  if (!isClientReady || authLoading || (!isDemoSession && complaintsLoading)) {
    return (
      <div className="min-h-screen bg-background">
        <TopBar />
        <div className="flex items-center justify-center h-[calc(100vh-4rem)]">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <TopBar />
      <main className="flex-1 container mx-auto px-4 pt-6 pb-28 lg:py-8 max-w-4xl">
        <div className="mb-8">
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-[-0.028em] text-foreground mb-2">{t.myComplaints.title}</h1>
          <p className="text-muted-foreground">{t.myComplaints.subtitle}</p>
        </div>

        {myComplaints.length === 0 ? (
          <div className="bg-card border border-border rounded-xl p-12 text-center">
            <div className="inline-flex h-16 w-16 rounded-full bg-secondary items-center justify-center mb-4">
              <AlertCircle className="w-8 h-8 text-muted-foreground" />
            </div>
            <h3 className="text-xl font-semibold mb-2">{t.myComplaints.noFound}</h3>
            <p className="text-muted-foreground mb-6">{t.myComplaints.noneYet}</p>
            <button
              onClick={() => router.push("/citizen/new")}
              className="bg-primary text-primary-foreground px-6 py-2 rounded-lg font-medium hover:bg-primary/90 transition-colors cursor-pointer"
            >
              {t.myComplaints.reportAction}
            </button>
          </div>
        ) : (
          <>
            <div className="flex gap-2 mb-6 border-b border-border pb-px">
              <button
                onClick={() => setFilter("all")}
                className={`px-4 py-2 font-medium text-sm transition-colors border-b-2 cursor-pointer ${
                  filter === "all"
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground hover:border-border"
                }`}
              >
                {t.myComplaints.filterAll} ({counts.totalSubmitted})
              </button>
              <button
                onClick={() => setFilter("reported")}
                className={`px-4 py-2 font-medium text-sm transition-colors border-b-2 cursor-pointer ${
                  filter === "reported"
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground hover:border-border"
                }`}
              >
                {t.myComplaints.filterPending} ({counts.pendingCount})
              </button>
              <button
                onClick={() => setFilter("resolved")}
                className={`px-4 py-2 font-medium text-sm transition-colors border-b-2 cursor-pointer ${
                  filter === "resolved"
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground hover:border-border"
                }`}
              >
                {t.myComplaints.filterResolved} ({counts.resolvedCount})
              </button>
            </div>

            <div className="grid gap-6">
              {visibleComplaints.map((complaint, index) => {
                const isResolved = complaint.status === "resolved";
                const formattedDate =
                  formatCivicDate(complaint.createdAt, locale) || t.myComplaints.unknownDate;

                return (
                  <motion.div
                    key={complaint.id || index}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3, delay: index * 0.05 }}
                    className="bg-card border border-border rounded-xl p-6 shadow-sm hover:shadow-md transition-shadow"
                  >
                    <div className="flex flex-col md:flex-row gap-6">
                      {complaint.imageURLs && complaint.imageURLs.length > 0 ? (
                        <div className="w-full md:w-48 flex justify-center items-center rounded-xl overflow-hidden shrink-0 border border-border bg-muted/50">
                          <img
                            src={complaint.imageURLs[0]}
                            alt={complaint.title}
                            className="w-full h-auto object-contain max-h-[250px]"
                          />
                        </div>
                      ) : (
                        <div className="w-full md:w-48 h-32 rounded-xl bg-muted/60 flex items-center justify-center shrink-0 border border-border">
                          <CivicPinGlyph className="w-8 h-8 text-blue-600/70 dark:text-blue-400/70" />
                        </div>
                      )}

                      <div className="flex-1 flex flex-col">
                        <div className="flex items-start justify-between gap-4 mb-2">
                          <h3 className="text-xl font-semibold line-clamp-1">{complaint.title}</h3>
                          <div
                            className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                              isResolved
                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30"
                                : "bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-400 border border-orange-200 dark:border-orange-500/30"
                            }`}
                          >
                            {isResolved ? (
                              <>
                                <CivicVerifiedSeal className="w-3.5 h-3.5" />
                                <span>{t.statusLabels.resolved}</span>
                              </>
                            ) : (
                              <>
                                <Clock className="w-3.5 h-3.5" />
                                <span>{t.statusLabels.pending}</span>
                              </>
                            )}
                          </div>
                        </div>

                        <p className="text-muted-foreground text-sm mb-3">{complaint.description}</p>

                        <div className="mb-4">
                          <ComplaintTranslator
                            complaintId={complaint.id}
                            title={complaint.title}
                            description={complaint.description}
                            compact
                          />
                        </div>

                        <div className="mt-auto flex flex-wrap items-center gap-4 text-xs font-medium text-muted-foreground">
                          <div className="flex items-center gap-1.5 bg-secondary px-2.5 py-1 rounded-md">
                            <CivicPinGlyph className="w-3.5 h-3.5 text-blue-600" />
                            <span className="truncate max-w-[150px] sm:max-w-[200px]">{complaint.location.address}</span>
                          </div>
                          <div className="flex items-center gap-1.5 bg-secondary px-2.5 py-1 rounded-md">
                            <span>{t.categoryLabels[complaint.category] || complaint.category}</span>
                          </div>
                          <div className="flex items-center gap-1.5 bg-secondary px-2.5 py-1 rounded-md">
                            <span>{formattedDate}</span>
                          </div>
                          <Link
                            href={`/map?issue=${encodeURIComponent(complaint.id || complaint.title)}`}
                            className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-blue-600/25 bg-blue-600/10 px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:bg-blue-600 hover:text-white transition-colors"
                          >
                            <CivicPinGlyph className="w-3.5 h-3.5" />
                            <span>{t.citizen.feed.viewOnMap}</span>
                            <CivicArrowRightGlyph className="w-3 h-3" />
                          </Link>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                );
              })}

              {visibleComplaints.length === 0 && (
                <div className="text-center py-12 text-muted-foreground bg-secondary/30 rounded-xl border border-dashed border-border">
                  {t.myComplaints.noFilterMatch}
                </div>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
