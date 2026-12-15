"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Award, ChevronDown, Info, PlusCircle, RefreshCw, ShieldAlert, ShieldCheck } from "lucide-react";
import TopBar from "@/components/layout/TopBar";
import { CivicMedal } from "@/components/recognition/CivicMedal";
import { PodiumTopThree } from "@/components/recognition/PodiumTopThree";
import { LeaderboardLedger } from "@/components/recognition/LeaderboardLedger";
import { CommunityActivityFeed } from "@/components/recognition/CommunityActivityFeed";
import { useAuth } from "@/lib/auth/AuthContext";
import { useI18n } from "@/lib/i18n/I18nContext";
import {
  fetchLeaderboardData,
  getCachedLeaderboardSnapshot,
  getEffectiveDemoUid,
  subscribeRecognitionRefresh,
  toggleContributorAppreciationClient,
} from "@/lib/recognition/client";
import { RecognitionLeaderboardResponse } from "@/lib/recognition/types";

type TimeWindow = "all" | "month" | "week";

const IS_DEV = process.env.NODE_ENV !== "production";

function DevAuditDiagnosticPanel({
  data,
}: {
  data: RecognitionLeaderboardResponse;
}) {
  const searchParams = useSearchParams();
  if (!IS_DEV || searchParams.get("audit") !== "1") return null;

  const allShown = [...data.topThree, ...data.rankedList];
  const anyAnon = allShown.some((c) => c.displayName === "Anonymous Contributor");
  const breakdownViolations = allShown.filter((c) => {
    const sum =
      c.dimensions.baseReports +
      c.dimensions.completeness +
      c.dimensions.supportingEvidence +
      c.dimensions.corroboration +
      c.dimensions.verifiedOutcomes;
    return sum !== c.score;
  });

  return (
    <section
      aria-label="Development integrity audit panel"
      className="rounded-2xl border border-amber-500/40 bg-amber-500/[0.06] p-4 sm:p-5 text-xs space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
          <ShieldAlert className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          Dev Integrity Audit (`?audit=1`)
        </span>
        <span className="text-muted-foreground">
          Source: {data.dataSource} · Rule v{data.ruleVersion}
        </span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
        <div className="rounded-lg border border-border/70 bg-background/80 p-2.5">
          <span className="text-muted-foreground block">Raw / Scoped / Eligible</span>
          <span className="font-semibold text-foreground tabular-nums">
            {data.audit.totalRawRecords} / {data.audit.scopedComplaintsEvaluated} /{" "}
            {data.audit.eligibleComplaints}
          </span>
        </div>
        <div className="rounded-lg border border-border/70 bg-background/80 p-2.5">
          <span className="text-muted-foreground block">Synthetic Excluded</span>
          <span className="font-semibold text-foreground tabular-nums">
            {data.audit.excludedTestOrSynthetic}
          </span>
        </div>
        <div className="rounded-lg border border-border/70 bg-background/80 p-2.5">
          <span className="text-muted-foreground block">Breakdown Mismatches</span>
          <span
            className={`font-semibold tabular-nums ${
              breakdownViolations.length + (data.audit.breakdownMismatchCount || 0) === 0
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-red-600 dark:text-red-400"
            }`}
          >
            {breakdownViolations.length + (data.audit.breakdownMismatchCount || 0)}
          </span>
        </div>
        <div className="rounded-lg border border-border/70 bg-background/80 p-2.5">
          <span className="text-muted-foreground block">Legacy Anonymous Labels</span>
          <span
            className={`font-semibold tabular-nums ${
              anyAnon ? "text-red-600 dark:text-red-400" : "text-emerald-600 dark:text-emerald-400"
            }`}
          >
            {anyAnon ? "DETECTED" : "0"}
          </span>
        </div>
      </div>
      {data.audit.integrityIssues && data.audit.integrityIssues.length > 0 && (
        <p className="text-[11px] text-amber-800 dark:text-amber-300">
          Server issues flagged: {data.audit.integrityIssues.join(", ")}
        </p>
      )}
    </section>
  );
}

export default function CommunityPage() {
  const { user, firebaseUser, isDemo, loading: authLoading } = useAuth();
  const { t } = useI18n();

  const [scope, setScope] = useState<"overall" | "ward">("overall");
  const [ward, setWard] = useState<string>("");
  const [timeWindow, setTimeWindow] = useState<TimeWindow>("all");
  const [showRubric, setShowRubric] = useState(false);

  const [data, setData] = useState<RecognitionLeaderboardResponse | null>(() =>
    getCachedLeaderboardSnapshot({ scope: "overall", window: "all", viewerUid: user?.uid })
  );
  const [loading, setLoading] = useState<boolean>(
    () => !getCachedLeaderboardSnapshot({ scope: "overall", window: "all", viewerUid: user?.uid })
  );
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [appreciatingUid, setAppreciatingUid] = useState<string | null>(null);
  const [appreciationNotice, setAppreciationNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const handleAppreciate = useCallback(
    async (targetUid: string) => {
      if (!user) {
        setAppreciationNotice({
          type: "error",
          text: "Sign in to appreciate a contributor.",
        });
        return;
      }
      setAppreciatingUid(targetUid);
      setAppreciationNotice(null);
      try {
        const result = await toggleContributorAppreciationClient({
          targetUid,
          firebaseUser,
          demoUid: getEffectiveDemoUid(user, firebaseUser, isDemo),
        });
        setData((prev) => {
          if (!prev) return prev;
          const patchSummary = (c: (typeof prev.rankedList)[number]) =>
            c.uid === targetUid
              ? {
                  ...c,
                  appreciationCount: result.appreciationCount,
                  hasAppreciated: result.appreciated,
                }
              : c;
          return {
            ...prev,
            topThree: prev.topThree.map(patchSummary),
            rankedList: prev.rankedList.map(patchSummary),
            currentUserSummary: prev.currentUserSummary
              ? patchSummary(prev.currentUserSummary)
              : null,
          };
        });
        setAppreciationNotice({
          type: "success",
          text: result.appreciated
            ? "Community appreciation recorded (independent of score and rank)."
            : "Appreciation removed.",
        });
      } catch (err) {
        setAppreciationNotice({
          type: "error",
          text: err instanceof Error ? err.message : "Could not record appreciation.",
        });
      } finally {
        setAppreciatingUid(null);
      }
    },
    [user, firebaseUser, isDemo]
  );

  const triggerReload = useCallback(() => {
    setLoading(true);
    setError(null);
    setRefreshTick((tick) => tick + 1);
  }, []);

  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;

    fetchLeaderboardData({
      scope,
      ward: scope === "ward" ? ward : undefined,
      window: timeWindow,
      demoUid: getEffectiveDemoUid(user, firebaseUser, isDemo),
      firebaseUser,
    })
      .then((res) => {
        if (cancelled) return;
        setData(res);
        setError(null);
        if (scope === "ward" && !ward && res.availableWards.length > 0) {
          setWard(res.availableWards[0]);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : "Unable to load community recognition data."
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authLoading, scope, ward, timeWindow, isDemo, user, firebaseUser, refreshTick]);

  useEffect(() => {
    return subscribeRecognitionRefresh(() => {
      triggerReload();
    });
  }, [triggerReload]);

  const timeOptions: { id: TimeWindow; label: string }[] = [
    { id: "all", label: "All Time" },
    { id: "month", label: "This Month" },
    { id: "week", label: "This Week" },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <TopBar />

      <main className="flex-1 w-full max-w-[1280px] mx-auto px-3.5 sm:px-7 lg:px-10 pt-3 pb-28 sm:pt-10 sm:pb-28 lg:pb-12 space-y-3.5 md:space-y-7 overflow-x-clip">
        {/* Section 1: Civic Recognition Editorial Masthead */}
        <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-2.5 md:gap-4 border-b border-border/70 pb-3 md:pb-5">
          <div className="flex items-start justify-between gap-3 md:block md:space-y-2 max-w-2xl">
            <div className="space-y-1 md:space-y-2 min-w-0">
              <div className="hidden md:inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
                <ShieldCheck className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                <span>
                  {data?.dataSource === "demo"
                    ? "Demo Sandbox Records · Rule v" + (data?.ruleVersion || "1.0.0")
                    : "Verified Database Records · Rule v" + (data?.ruleVersion || "1.0.0")}
                </span>
              </div>

              <h1 className="font-serif text-[25px] sm:text-[38px] leading-[1.12] font-semibold tracking-tight text-foreground">
                {t.recognition.leaderboardTitle}
              </h1>
              <p className="hidden sm:block text-sm sm:text-[15px] text-muted-foreground leading-relaxed">
                {t.recognition.leaderboardSubtitle}
              </p>
            </div>

            {/* Mobile quick profile chip right next to heading so podium sits above the fold */}
            <Link
              href="/profile"
              className="md:hidden shrink-0 inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-muted/80"
            >
              <Award className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
              <span>{t.recognition.myProfile}</span>
            </Link>
          </div>

          <div className="hidden md:flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              href="/profile"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-card px-4 py-2 text-sm font-medium text-foreground hover:bg-muted/80 transition-colors"
            >
              <Award className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <span>{t.recognition.myProfile}</span>
            </Link>
            <Link
              href="/citizen/new"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 transition-colors"
            >
              <PlusCircle className="h-4 w-4" />
              <span>{t.nav.reportIssue}</span>
            </Link>
          </div>
        </section>

        {/* Section 2: Leaderboard Controls */}
        <section className="space-y-2.5 md:space-y-3.5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 md:gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div
                role="tablist"
                aria-label="Leaderboard scope"
                className="inline-flex rounded-xl border border-border bg-card p-0.5 md:p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={scope === "overall"}
                  onClick={() => setScope("overall")}
                  className={`min-h-[32px] md:min-h-[36px] rounded-lg px-2.5 md:px-3.5 text-[11.5px] md:text-xs font-medium transition-colors cursor-pointer ${
                    scope === "overall"
                      ? "bg-foreground text-background shadow-xs font-semibold"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  All Contributors
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={scope === "ward"}
                  onClick={() => {
                    setScope("ward");
                    if (!ward && data?.availableWards.length) {
                      setWard(data.availableWards[0]);
                    }
                  }}
                  className={`min-h-[32px] md:min-h-[36px] rounded-lg px-2.5 md:px-3.5 text-[11.5px] md:text-xs font-medium transition-colors cursor-pointer ${
                    scope === "ward"
                      ? "bg-foreground text-background shadow-xs font-semibold"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  By Ward / Area
                </button>
              </div>

              {scope === "ward" && data && data.availableWards.length > 0 && (
                <select
                  aria-label="Filter by ward"
                  value={ward}
                  onChange={(e) => setWard(e.target.value)}
                  className="min-h-[36px] md:min-h-[44px] rounded-xl border border-border bg-card px-3 md:px-3.5 py-1.5 md:py-2 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                >
                  {data.availableWards.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex items-center justify-between md:justify-end gap-2">
              <div
                role="group"
                aria-label="Time window"
                className="inline-flex rounded-xl border border-border bg-card p-0.5 md:p-1"
              >
                {timeOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={timeWindow === opt.id}
                    onClick={() => setTimeWindow(opt.id)}
                    className={`min-h-[32px] md:min-h-[36px] rounded-lg px-2.5 md:px-3 text-[11px] md:text-xs font-medium transition-colors cursor-pointer ${
                      timeWindow === opt.id
                        ? "bg-muted text-foreground font-semibold"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowRubric((p) => !p)}
                aria-expanded={showRubric}
                className="inline-flex min-h-[36px] md:min-h-[44px] items-center gap-1 md:gap-1.5 rounded-xl border border-border bg-card px-2.5 md:px-3.5 py-1.5 md:py-2 text-[11px] md:text-xs font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0"
              >
                <Info className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">How points work</span>
                <span className="sm:hidden">Points</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${
                    showRubric ? "rotate-180" : ""
                  }`}
                />
              </button>
            </div>
          </div>

          {showRubric && (
            <div className="rounded-2xl border border-border bg-card p-5 text-xs leading-relaxed text-muted-foreground space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-foreground">
                  Transparent Quality-First Contribution Model (Server Evaluated)
                </p>
                <span className="font-mono text-[11px] text-blue-600 dark:text-blue-400">
                  Deterministic Server Audit · Zero Simulated Totals
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="rounded-xl border border-border/70 bg-muted/30 p-3">
                  <p className="font-mono font-semibold text-foreground">+10 pts</p>
                  <p className="mt-0.5">Eligible non-duplicate report with valid detail</p>
                </div>
                <div className="rounded-xl border border-border/70 bg-muted/30 p-3">
                  <p className="font-mono font-semibold text-foreground">+10 pts</p>
                  <p className="mt-0.5">Completeness (specific address + ward + detail)</p>
                </div>
                <div className="rounded-xl border border-border/70 bg-muted/30 p-3">
                  <p className="font-mono font-semibold text-foreground">+15 pts</p>
                  <p className="mt-0.5">Uploaded photo or recorded voice evidence</p>
                </div>
                <div className="rounded-xl border border-border/70 bg-muted/30 p-3">
                  <p className="font-mono font-semibold text-foreground">+10 pts</p>
                  <p className="mt-0.5">Community corroboration (neighbors or votes)</p>
                </div>
                <div className="rounded-xl border border-border/70 bg-muted/30 p-3">
                  <p className="font-mono font-semibold text-foreground">+15 pts</p>
                  <p className="mt-0.5">Verified Resolution (+5 when In Review/Assigned)</p>
                </div>
              </div>
              {data?.audit && (
                <div className="rounded-xl border border-border/70 bg-background/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="text-foreground/90 font-medium">
                    Database Audit: {data.audit.totalRawRecords} raw records in store
                    {data.audit.excludedTestOrSynthetic > 0
                      ? ` · ${data.audit.excludedTestOrSynthetic} test/synthetic excluded`
                      : ""}
                    {data.audit.excludedDuplicateOrIncomplete > 0
                      ? ` · ${data.audit.excludedDuplicateOrIncomplete} duplicate/short excluded`
                      : ""}
                    {` · ${data.audit.eligibleComplaints} eligible scored`}
                  </span>
                  <span className="font-mono text-foreground font-semibold tabular-nums">
                    Sum across contributors: {data.audit.totalAwardedPoints} pts
                  </span>
                </div>
              )}
              <p className="text-[11px]">
                Duplicate, empty, synthetic test, or flagged reports earn 0 points. AI urgency scores never inflate citizen rankings or verify physical completion.
              </p>
            </div>
          )}
        </section>

        {/* Loading / Error / Data States */}
        {loading && !data ? (
          <div className="space-y-4 md:space-y-6" aria-busy="true">
            <div className="grid grid-cols-[1fr_1.16fr_1fr] gap-2 md:gap-5 items-end">
              <div className="h-44 md:h-64 rounded-2xl border border-border bg-card/70 animate-pulse" />
              <div className="h-52 md:h-72 rounded-2xl border border-border bg-card/70 animate-pulse" />
              <div className="h-40 md:h-60 rounded-2xl border border-border bg-card/70 animate-pulse" />
            </div>
            <div className="h-56 rounded-2xl border border-border bg-card/70 animate-pulse" />
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-red-500/30 bg-red-500/5 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-foreground">
                Could not load leaderboard data
              </p>
              <p className="text-xs text-muted-foreground mt-1">{error}</p>
            </div>
            <button
              type="button"
              onClick={triggerReload}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold hover:bg-muted cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{t.recognition.retryLoad}</span>
            </button>
          </div>
        ) : data && data.topThree.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-card/50 px-6 py-12 text-center space-y-3">
            <p className="font-serif text-xl font-semibold text-foreground">
              No qualifying contributions in this window
            </p>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              Only real verified reports within the selected time window and area are displayed.
              Switch to All Time or contribute a new civic report.
            </p>
            {timeWindow !== "all" && (
              <button
                type="button"
                onClick={() => setTimeWindow("all")}
                className="inline-flex min-h-[40px] items-center rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground hover:bg-muted cursor-pointer"
              >
                Show All Time Leaders
              </button>
            )}
          </div>
        ) : data ? (
          <>
            <Suspense fallback={null}>
              <DevAuditDiagnosticPanel data={data} />
            </Suspense>

            {/* Verifiable Database Totals Summary Strip */}
            {data.audit && (
              <>
                {/* Mobile Single-Row Compact Telemetry Bar (< md) */}
                <section
                  aria-label="Verified database contribution totals"
                  className="md:hidden grid grid-cols-4 gap-1.5"
                >
                  <div className="rounded-xl border border-border bg-card px-2 py-2 text-center">
                    <p className="text-[9.5px] text-muted-foreground truncate">Eligible</p>
                    <p className="mt-0.5 font-serif text-base font-semibold text-foreground tabular-nums leading-none">
                      {data.audit.eligibleComplaints}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border bg-card px-2 py-2 text-center">
                    <p className="text-[9.5px] text-muted-foreground truncate">Total pts</p>
                    <p className="mt-0.5 font-serif text-base font-semibold text-foreground tabular-nums leading-none">
                      {data.audit.totalAwardedPoints}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border bg-card px-2 py-2 text-center">
                    <p className="text-[9.5px] text-muted-foreground truncate">Resolved</p>
                    <p className="mt-0.5 font-serif text-base font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums leading-none">
                      {data.audit.resolvedEligibleComplaints}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border bg-card px-2 py-2 text-center">
                    <p className="text-[9.5px] text-muted-foreground truncate">Filtered</p>
                    <p className="mt-0.5 font-serif text-base font-semibold text-foreground tabular-nums leading-none">
                      {data.audit.excludedTestOrSynthetic + data.audit.excludedDuplicateOrIncomplete}
                    </p>
                  </div>
                </section>

                {/* Desktop 4-Card Totals Strip (md+) */}
                <section
                  aria-label="Verified database contribution totals"
                  className="hidden md:grid grid-cols-4 gap-3"
                >
                  <div className="rounded-2xl border border-border bg-card px-4 py-3.5">
                    <p className="text-[11px] text-muted-foreground">Eligible Reports</p>
                    <p className="mt-1 font-serif text-2xl font-semibold text-foreground tabular-nums leading-none">
                      {data.audit.eligibleComplaints}
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground tabular-nums">
                      of {data.audit.totalRawRecords} DB records
                    </p>
                  </div>

                  <div className="rounded-2xl border border-border bg-card px-4 py-3.5">
                    <p className="text-[11px] text-muted-foreground">Total Quality Score</p>
                    <p className="mt-1 font-serif text-2xl font-semibold text-foreground tabular-nums leading-none">
                      {data.audit.totalAwardedPoints}
                      <span className="ml-1 font-sans text-xs font-medium text-muted-foreground">
                        pts
                      </span>
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Sum across {data.allContributorsCount} contributors
                    </p>
                  </div>

                  <div className="rounded-2xl border border-border bg-card px-4 py-3.5">
                    <p className="text-[11px] text-muted-foreground">Verified Resolved</p>
                    <p className="mt-1 font-serif text-2xl font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums leading-none">
                      {data.audit.resolvedEligibleComplaints}
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {data.audit.evidenceBackedComplaints} with evidence
                    </p>
                  </div>

                  <div className="rounded-2xl border border-border bg-card px-4 py-3.5">
                    <p className="text-[11px] text-muted-foreground">Quality Filtered</p>
                    <p className="mt-1 font-serif text-2xl font-semibold text-foreground tabular-nums leading-none">
                      {data.audit.excludedTestOrSynthetic +
                        data.audit.excludedDuplicateOrIncomplete}
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground tabular-nums">
                      {data.audit.excludedTestOrSynthetic} test ·{" "}
                      {data.audit.excludedDuplicateOrIncomplete} repeat
                    </p>
                  </div>
                </section>
              </>
            )}

            {/* Section 3: Featured Top Three Stepped Podium */}
            <section
              id="leading-contributors"
              aria-labelledby="podium-heading"
              className="scroll-mt-24 pt-0.5 md:pt-1 space-y-2.5 md:space-y-4"
            >
              <div className="flex items-center justify-between gap-3">
                <h2
                  id="podium-heading"
                  className="scroll-mt-28 font-serif text-xl sm:text-2xl font-semibold tracking-tight text-foreground"
                >
                  {t.recognition.podiumHeading}
                </h2>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {data.allContributorsCount}{" "}
                  {data.allContributorsCount === 1 ? "member" : "members"} on board
                </span>
              </div>

              <PodiumTopThree contributors={data.topThree} />
            </section>

            {/* Section 4 & 5: Balanced Ledger (Left, Dominant) + Bounded Activity Stream */}
            <section className="scroll-mt-24 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
              <div className="lg:col-span-7 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-serif text-xl font-semibold tracking-tight text-foreground">
                    {t.recognition.contributorsHeading}
                  </h2>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {data.rankedList.length} {t.recognition.beyondTop3CountLabel}
                  </span>
                </div>

                {appreciationNotice && (
                  <div
                    role="status"
                    className={`rounded-xl border px-3.5 py-2 text-xs ${
                      appreciationNotice.type === "error"
                        ? "border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                        : "border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                    }`}
                  >
                    {appreciationNotice.text}
                  </div>
                )}

                <LeaderboardLedger
                  contributors={data.rankedList}
                  currentUserSummary={data.currentUserSummary}
                  onAppreciate={handleAppreciate}
                  appreciatingUid={appreciatingUid}
                  canAppreciate={Boolean(user)}
                />

                {/* Balanced Honor Tiers Showcase Bar inside Left Column (Collectibles-first preview) */}
                <Link
                  href="/profile"
                  className="group rounded-2xl border border-border/85 bg-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors hover:border-blue-600/40"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="flex items-center -space-x-2 shrink-0">
                      <CivicMedal badgeId="first-contribution" tier="bronze" earned size="sm" />
                      <CivicMedal badgeId="persistent-contributor" tier="silver" earned size="sm" />
                      <CivicMedal badgeId="civic-champion" tier="gold" earned size="sm" />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-serif text-sm font-semibold text-foreground group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                        Signature JanVoice Civic Medal Family
                      </p>
                      <p className="text-[11px] text-muted-foreground leading-relaxed line-clamp-2">
                        Bronze, Silver, and Sovereign Gold honors earned from verified evidence, corroboration, and resolved reports.
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex min-h-[38px] shrink-0 items-center justify-center rounded-xl border border-border bg-muted/40 px-3.5 py-1.5 text-xs font-semibold text-foreground group-hover:bg-blue-600 group-hover:text-white group-hover:border-blue-600 transition-colors">
                    Inspect All 8 Medals
                  </span>
                </Link>
              </div>

              <div className="lg:col-span-5 space-y-3 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-serif text-xl font-semibold tracking-tight text-foreground">
                    {t.recognition.activityHeading}
                  </h2>
                  {data.recentActivity.length > 0 && (
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {Math.min(4, data.recentActivity.length)}{" "}
                      {Math.min(4, data.recentActivity.length) === 1
                        ? t.recognition.milestoneSingular
                        : t.recognition.milestonesPlural}
                    </span>
                  )}
                </div>
                <CommunityActivityFeed events={data.recentActivity} initialLimit={4} />
              </div>
            </section>
          </>
        ) : null}
      </main>
    </div>
  );
}
