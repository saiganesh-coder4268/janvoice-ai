"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { doc, getDoc } from "firebase/firestore";
import { db } from "@/lib/firebase/config";
import { WeeklySummary } from "@/types";
import { Lightbulb, Calendar, TrendingUp, AlertTriangle, RefreshCw, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/I18nContext";
import { useAuth } from "@/lib/auth/AuthContext";
import { useLiveComplaints } from "@/lib/hooks/useLiveComplaints";

export default function InsightsPage() {
  const { t } = useI18n();
  const { firebaseUser } = useAuth();
  const { complaints, loading: complaintsLoading } = useLiveComplaints();
  const [summary, setSummary] = useState<WeeklySummary | null>(null);
  const [recommendations, setRecommendations] = useState<string[] | null>(null);
  const [refreshingRecs, setRefreshingRecs] = useState(false);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const hasAutoFetchedRef = useRef(false);

  const loadRecommendations = useCallback(async () => {
    if (complaints.length === 0) return [] as string[];
    try {
      const token = firebaseUser ? await firebaseUser.getIdToken() : null;
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch("/api/recommendations", {
        method: "POST",
        headers,
        body: JSON.stringify({ complaints: complaints.slice(0, 20) }),
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.recommendations) && data.recommendations.length > 0) {
          return data.recommendations as string[];
        }
      }
    } catch {
      // Fallback derived from live complaints
    }
    const open = complaints.filter((c) => c.status !== "resolved");
    return open[0]
      ? [`Prioritize ${open[0].title} (Ward ${open[0].location.ward}, Score ${open[0].priorityScore}).`]
      : [];
  }, [complaints, firebaseUser]);

  const handleRefresh = async () => {
    if (complaints.length === 0) return;
    setRefreshingRecs(true);
    try {
      const next = await loadRecommendations();
      setRecommendations(next);
    } finally {
      setRefreshingRecs(false);
    }
  };

  useEffect(() => {
    if (complaintsLoading || complaints.length === 0 || hasAutoFetchedRef.current) return;
    hasAutoFetchedRef.current = true;
    let cancelled = false;
    loadRecommendations().then((next) => {
      if (!cancelled) setRecommendations(next);
    });
    return () => {
      cancelled = true;
    };
  }, [complaintsLoading, complaints.length, loadRecommendations]);

  const recList = recommendations ?? [];
  const loadingRecs = refreshingRecs || (!complaintsLoading && complaints.length > 0 && recommendations === null);

  useEffect(() => {
    const fetchSummary = async () => {
      try {
        const docRef = doc(db, "weeklySummaries", "week_current");
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          const docData = docSnap.data() as WeeklySummary;
          // Reject stale static 2026-07-06 seed fixture when live complaints exist
          if (docData.weekOf && docData.weekOf !== "2026-07-06") {
            setSummary(docData);
          }
        }
      } catch {
        // Compute live weekly summary fallback below
      } finally {
        setLoadingSummary(false);
      }
    };
    fetchSummary();
  }, []);

  // Derive live weekly summary from actual open complaints if Firestore weeklySummaries doc is not present
  const openComplaints = complaints.filter((c) => c.status !== "resolved");
  const topWards = Array.from(
    openComplaints.reduce<Map<string, number>>((acc, c) => {
      const ward = c.location?.ward || "General";
      acc.set(ward, (acc.get(ward) || 0) + 1);
      return acc;
    }, new Map())
  )
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);

  const computedSummary: WeeklySummary = summary || {
    id: "live-computed",
    weekOf: new Date().toISOString().slice(0, 10),
    majorIssues: openComplaints
      .slice(0, 3)
      .map((c) => `${c.title} (${t.common.ward} ${c.location.ward} · ${t.common.score} ${c.priorityScore})`),
    topAreas: topWards.map(([ward, count]) => `${t.common.ward} ${ward} (${count})`),
    recommendedActions:
      recList.length > 0
        ? recList
        : openComplaints
            .slice(0, 3)
            .map((c) => `${t.categoryLabels[c.category] || c.category}: ${c.location.address}`),
    generatedAt: new Date(),
  };

  return (
    <div className="w-full h-full overflow-y-auto bg-background p-6 md:p-8">
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl sm:text-4xl font-semibold text-foreground tracking-[-0.028em]">{t.mp.insights.title}</h1>
            <p className="text-muted-foreground mt-1">{t.mp.insights.subtitle}</p>
          </div>
          <Button
            variant="outline"
            onClick={handleRefresh}
            disabled={loadingRecs || complaints.length === 0}
            className="gap-2 shrink-0"
          >
            <RefreshCw className={`h-4 w-4 ${loadingRecs ? "animate-spin" : ""}`} />
            <span>{loadingRecs ? t.mp.insights.analyzing : t.mp.insights.refreshAnalysis}</span>
          </Button>
        </div>

        {/* AI Recommendations Section */}
        <div className="bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
          <div className="p-6 border-b border-border bg-muted/40 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="bg-blue-500/12 border border-blue-500/25 p-2 rounded-xl text-blue-600 dark:text-blue-400">
                <Lightbulb className="h-5 w-5" />
              </div>
              <h2 className="text-xl font-semibold tracking-tight text-foreground">{t.mp.insights.activeRecs}</h2>
            </div>
            <span className="text-xs font-mono bg-blue-500/12 text-blue-700 dark:text-blue-300 border border-blue-500/25 px-2.5 py-1 rounded-full">
              {t.mp.dashboard.geminiBadge}
            </span>
          </div>

          <div className="p-6">
            {loadingRecs ? (
              <div className="space-y-3 animate-pulse">
                <div className="h-14 bg-muted rounded-xl" />
                <div className="h-14 bg-muted rounded-xl" />
              </div>
            ) : recList.length > 0 ? (
              <div className="space-y-3">
                {recList.map((rec, i) => (
                  <div
                    key={i}
                    className="p-4 rounded-xl border border-border bg-muted/40 flex items-start gap-3"
                  >
                    <Lightbulb className="h-5 w-5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                    <p className="text-sm text-foreground leading-relaxed">{rec}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-8 flex flex-col items-center justify-center text-center">
                <Lightbulb className="h-10 w-10 text-muted-foreground mb-3" />
                <h3 className="text-base font-semibold text-foreground mb-1">{t.mp.insights.noActiveRecs}</h3>
                <p className="text-sm text-muted-foreground max-w-md">{t.mp.insights.noActiveRecsDesc}</p>
              </div>
            )}
          </div>
        </div>

        {/* Priority Wards Strip */}
        {computedSummary.topAreas.length > 0 && (
          <div className="bg-card border border-border rounded-xl p-6 shadow-sm">
            <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider mb-3 flex items-center gap-2">
              <MapPin className="h-4 w-4 text-blue-600" />
              {t.mp.insights.topAffectedAreas}
            </h3>
            <div className="flex flex-wrap gap-2">
              {computedSummary.topAreas.map((area) => (
                <span
                  key={area}
                  className="px-3 py-1.5 rounded-full text-xs font-semibold bg-muted border border-border text-foreground"
                >
                  {area}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Weekly Summary Section */}
        <div className="bg-card border border-border rounded-xl shadow-sm overflow-hidden">
          <div className="p-6 border-b border-border bg-muted/50 flex justify-between items-center">
            <div className="flex items-center gap-3">
              <div className="bg-purple-100 dark:bg-purple-950/60 p-2 rounded-lg text-purple-600">
                <Calendar className="h-5 w-5" />
              </div>
              <h2 className="text-xl font-bold text-foreground">{t.mp.insights.weeklySummary}</h2>
            </div>
            <span className="text-sm font-medium text-muted-foreground bg-card px-3 py-1 rounded-full border border-border">
              {t.mp.insights.weekOf} {computedSummary.weekOf}
            </span>
          </div>

          <div className="p-6">
            {loadingSummary && complaintsLoading ? (
              <div className="animate-pulse space-y-4">
                <div className="h-4 bg-secondary rounded w-1/4 mb-6" />
                <div className="h-4 bg-secondary rounded w-full" />
                <div className="h-4 bg-secondary rounded w-5/6" />
              </div>
            ) : computedSummary.majorIssues.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div>
                  <h3 className="flex items-center gap-2 font-bold text-foreground mb-4">
                    <AlertTriangle className="h-4 w-4 text-orange-500" /> {t.mp.insights.majorIssues}
                  </h3>
                  <ul className="space-y-3">
                    {computedSummary.majorIssues.map((issue, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                        <span className="w-1.5 h-1.5 rounded-full bg-orange-400 mt-1.5 shrink-0" />
                        <span>{issue}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="flex items-center gap-2 font-bold text-foreground mb-4">
                    <TrendingUp className="h-4 w-4 text-green-500" /> {t.mp.insights.recommendedActions}
                  </h3>
                  <ul className="space-y-3">
                    {computedSummary.recommendedActions.map((action, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                        <span className="w-1.5 h-1.5 rounded-full bg-green-400 mt-1.5 shrink-0" />
                        <span>{action}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : (
              <div className="text-center py-8">
                <p className="text-muted-foreground">{t.mp.insights.noSummary}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
