"use client";

import { Suspense, useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  Heart,
  Lock,
  PlusCircle,
  ShieldCheck,
} from "lucide-react";
import TopBar from "@/components/layout/TopBar";
import AvatarPicker from "@/components/profile/AvatarPicker";
import { BadgeShowcaseGrid } from "@/components/recognition/BadgeShowcaseGrid";
import { CivicMedal } from "@/components/recognition/CivicMedal";
import { CommunityActivityFeed } from "@/components/recognition/CommunityActivityFeed";
import { ContributorAvatar } from "@/components/recognition/ContributorAvatar";
import { useAuth } from "@/lib/auth/AuthContext";
import { useI18n } from "@/lib/i18n/I18nContext";
import { isDemoMode } from "@/lib/demo/demoData";
import { ACHIEVEMENT_BY_ID } from "@/lib/recognition/badges";
import {
  fetchProfileData,
  getEffectiveDemoUid,
  patchProfilePreferencesClient,
  subscribeRecognitionRefresh,
  toggleContributorAppreciationClient,
} from "@/lib/recognition/client";
import { formatContributorDisplayName } from "@/lib/recognition/display";
import { CommunityDisplayMode, RecognitionProfileResponse } from "@/lib/recognition/types";
import { useUIStore } from "@/store/useUIStore";

function ProfilePageContent() {
  const searchParams = useSearchParams();
  const contributorParam = searchParams.get("contributor")?.trim() || "";

  const { user, firebaseUser, isDemo, error: authError, signInWithGoogle, signInAsDemo, loading: authLoading } =
    useAuth();
  const { t } = useI18n();
  const r = t.recognition;
  const {
    selectedAvatarId,
    displayMode: storeDisplayMode,
    publicName: storePublicName,
    publicUsername,
    isPublicProfile,
    showActivityPublic,
    setPublicProfileSettings,
  } = useUIStore();

  const targetUid = contributorParam || user?.uid || "";

  const [data, setData] = useState<RecognitionProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const [displayModeInput, setDisplayModeInput] = useState<CommunityDisplayMode>(
    user?.displayMode === "nickname" || user?.displayMode === "first_initial"
      ? user.displayMode
      : storeDisplayMode === "nickname" || storeDisplayMode === "first_initial"
        ? storeDisplayMode
        : "full_name"
  );
  const [nicknameInput, setNicknameInput] = useState(
    user?.displayMode === "nickname" ? user?.publicName || storePublicName : ""
  );
  const [usernameInput, setUsernameInput] = useState(publicUsername);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [appreciating, setAppreciating] = useState(false);
  const [appreciationNotice, setAppreciationNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const triggerReload = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;

    if (!targetUid) {
      Promise.resolve().then(() => {
        if (cancelled) return;
        setData(null);
        setLoading(false);
      });
      return () => {
        cancelled = true;
      };
    }

    fetchProfileData({
      uid: targetUid,
      demoUid: getEffectiveDemoUid(user, firebaseUser, isDemo),
      firebaseUser,
    })
      .then((res) => {
        if (cancelled) return;
        setData(res);
        setError(null);
      if (res.isOwnProfile) {
        const syncedMode: CommunityDisplayMode =
          res.displayMode === "nickname" || res.displayMode === "first_initial"
            ? res.displayMode
            : user?.displayMode === "nickname" || user?.displayMode === "first_initial"
              ? user.displayMode
              : "full_name";
        setDisplayModeInput(syncedMode);
        if (syncedMode === "nickname") {
          setNicknameInput(res.publicName || user?.publicName || "");
        }
        if (res.contributor?.username) {
          setUsernameInput(res.contributor.username.replace(/^@/, ""));
        } else if (user?.publicUsername) {
          setUsernameInput(user.publicUsername.replace(/^@/, ""));
        }
      }
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Could not load contributor profile.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authLoading, targetUid, isDemo, user, firebaseUser, refreshTick]);

  useEffect(() => {
    return subscribeRecognitionRefresh(() => {
      triggerReload();
    });
  }, [triggerReload]);

  const handleSavePrivacyAndHandle = async (
    e?: FormEvent,
    override?: {
      displayMode?: CommunityDisplayMode;
      isPublicProfile?: boolean;
      showActivityPublic?: boolean;
    }
  ) => {
    if (e) e.preventDefault();
    if (!user) return;
    setSavingPrefs(true);
    setSaveMessage(null);
    setSaveError(null);

    const nextMode: CommunityDisplayMode =
      override?.displayMode ||
      (override?.isPublicProfile !== undefined
        ? override.isPublicProfile
          ? displayModeInput === "private"
            ? "full_name"
            : displayModeInput
          : "private"
        : displayModeInput);
    const nextPublic = nextMode !== "private";
    const nextActivity =
      override?.showActivityPublic !== undefined
        ? override.showActivityPublic
        : nextPublic
        ? showActivityPublic
        : false;
    const cleanHandle = usernameInput.replace(/^@/, "").trim();
    const cleanNick = nicknameInput.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();

    if (
      nextMode === "nickname" &&
      !/^[\p{L}\p{N} ._-]{2,24}$/u.test(cleanNick)
    ) {
      setSavingPrefs(false);
      setSaveError(r.nicknameRuleHint);
      return;
    }

    try {
      const res = await patchProfilePreferencesClient({
        patch: {
          displayMode: nextMode,
          ...(nextMode === "nickname" ? { nickname: cleanNick, publicName: cleanNick } : {}),
          profileSetup: "complete",
          publicUsername: cleanHandle,
          isPublicProfile: nextPublic,
          showActivityPublic: nextActivity,
          avatarId: selectedAvatarId,
        },
        firebaseUser,
        demoUid: getEffectiveDemoUid(user, firebaseUser, isDemo),
      });

      const resolvedName =
        typeof res?.publicName === "string"
          ? res.publicName
          : nextMode === "nickname"
          ? cleanNick
          : "";

      setDisplayModeInput(nextMode);
      setPublicProfileSettings({
        displayMode: nextMode,
        publicName: resolvedName,
        profileSetup: "complete",
        publicUsername: cleanHandle ? `@${cleanHandle.toLowerCase()}` : "",
        isPublicProfile: nextPublic,
        showActivityPublic: nextActivity,
      });

      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("janvoice-user-profile-sync", {
            detail: {
              displayMode: nextMode,
              publicName: resolvedName,
              profileSetup: "complete",
              publicUsername: cleanHandle ? `@${cleanHandle.toLowerCase()}` : "",
              isPublicProfile: nextPublic,
              showActivityPublic: nextActivity,
            },
          })
        );
      }

      if (res?.publicDirectorySynced === false && res?.publicSyncWarning) {
        setSaveMessage(String(res.publicSyncWarning));
      } else {
        setSaveMessage("Profile preferences saved.");
      }
      triggerReload();
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Could not save profile preferences."
      );
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleToggleAppreciation = async () => {
    if (!contributor) return;
    if (!user) {
      setAppreciationNotice({
        type: "error",
        text: "Sign in to appreciate this contributor.",
      });
      return;
    }
    setAppreciating(true);
    setAppreciationNotice(null);
    try {
      const result = await toggleContributorAppreciationClient({
        targetUid: contributor.uid,
        firebaseUser,
        demoUid: getEffectiveDemoUid(user, firebaseUser, isDemo),
      });
      setData((prev) =>
        prev && prev.contributor
          ? {
              ...prev,
              contributor: {
                ...prev.contributor,
                appreciationCount: result.appreciationCount,
                hasAppreciated: result.appreciated,
              },
            }
          : prev
      );
      setAppreciationNotice({
        type: "success",
        text: result.appreciated
          ? "Appreciation sent (separate from verified score and ranking)."
          : "Appreciation removed.",
      });
    } catch (err) {
      setAppreciationNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Unable to update appreciation.",
      });
    } finally {
      setAppreciating(false);
    }
  };

  if (authLoading || loading) {
    return (
      <main className="flex-1 w-full max-w-[1160px] mx-auto px-4 sm:px-7 lg:px-10 py-10 space-y-6">
        <div className="h-44 rounded-2xl border border-border bg-card/70 animate-pulse" />
        <div className="h-72 rounded-2xl border border-border bg-card/70 animate-pulse" />
      </main>
    );
  }

  // Signed-out own-profile prompt
  if (!targetUid) {
    return (
      <main className="flex-1 w-full max-w-[920px] mx-auto px-4 sm:px-7 py-14">
        <div className="rounded-2xl border border-border bg-card p-8 sm:p-10 text-center space-y-4">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-blue-600 dark:text-blue-400">
            Civic Contributor Profile
          </p>
          <h1 className="font-serif text-3xl font-semibold text-foreground">
            Sign in to view your medals and contribution record
          </h1>
          <p className="text-sm text-muted-foreground max-w-lg mx-auto leading-relaxed">
            Your reports, evidence contributions, civic achievements, and public visibility
            preferences live here. You can also explore public contributors directly from the
            leaderboard.
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="min-h-[44px] rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition-colors cursor-pointer"
            >
              Sign in with Google
            </button>
            {isDemoMode() && (
              <button
                type="button"
                onClick={() => signInAsDemo("citizen")}
                className="min-h-[44px] rounded-xl border border-border bg-background px-5 py-2.5 text-sm font-medium text-foreground hover:bg-muted transition-colors cursor-pointer"
              >
                Try Demo Citizen
              </button>
            )}
            <Link
              href="/community"
              className="min-h-[44px] inline-flex items-center rounded-xl border border-border bg-background px-5 py-2.5 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              Explore Leaderboard
            </Link>
          </div>
          {authError && (
            <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
              {authError}
            </p>
          )}
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="flex-1 w-full max-w-[920px] mx-auto px-4 sm:px-7 py-14">
        <div className="rounded-2xl border border-red-500/30 bg-red-500/5 p-6 space-y-3">
          <p className="text-sm font-semibold text-foreground">Unable to load profile</p>
          <p className="text-xs text-muted-foreground">{error}</p>
          <Link
            href="/community"
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Community</span>
          </Link>
        </div>
      </main>
    );
  }

  if (data?.isHiddenByPrivacy) {
    return (
      <main className="flex-1 w-full max-w-[920px] mx-auto px-4 sm:px-7 py-14">
        <div className="rounded-2xl border border-border bg-card p-8 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-border bg-muted text-muted-foreground">
            <Lock className="h-5 w-5" />
          </div>
          <h1 className="font-serif text-2xl font-semibold text-foreground">
            Private Contributor Profile
          </h1>
          <p className="text-sm text-muted-foreground max-w-md mx-auto">
            This citizen has opted to keep their detailed civic profile private.
          </p>
          <Link
            href="/community"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-background px-5 py-2 text-sm font-medium hover:bg-muted"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Return to Community Leaderboard</span>
          </Link>
        </div>
      </main>
    );
  }

  const contributor = data?.contributor;
  const isOwn = Boolean(data?.isOwnProfile);
  const effectiveAvatar = isOwn ? selectedAvatarId : contributor?.avatarId;
  const effectiveName =
    (isOwn && user?.name && user.name.trim()) ||
    (contributor ? formatContributorDisplayName(contributor, r) : r.contributorFallback);
  const effectiveHandle =
    contributor?.username || (isOwn && publicUsername ? publicUsername : null);
  const highestDef = contributor?.highestBadgeId
    ? ACHIEVEMENT_BY_ID[contributor.highestBadgeId]
    : null;

  const dimensions = contributor?.dimensions || {
    baseReports: 0,
    completeness: 0,
    supportingEvidence: 0,
    corroboration: 0,
    verifiedOutcomes: 0,
  };

  return (
    <main className="flex-1 w-full max-w-[1160px] mx-auto px-4 sm:px-7 lg:px-10 py-8 sm:py-10 space-y-8 overflow-x-clip">
      {/* Breadcrumb back link */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/community"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Community Leaderboard</span>
        </Link>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-[11px] font-mono text-muted-foreground">
          <ShieldCheck className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
          <span>
            {contributor?.isDemoContributor || (isOwn && (isDemo || user?.uid?.startsWith("demo_")))
              ? "Demo Sandbox Profile"
              : data?.dataSource === "firestore"
                ? "Verified Platform Record"
                : "Demo Fixtures Active"}
          </span>
        </span>
      </div>

      {/* Contributor Identity Header Card */}
      <section className="rounded-2xl border border-border bg-card p-6 sm:p-7 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-start sm:items-center gap-4 sm:gap-5 min-w-0">
            <ContributorAvatar
              avatarId={effectiveAvatar}
              name={effectiveName}
              isPrivate={contributor?.isPrivateContributor}
              hasPublicProfile={isOwn ? true : contributor?.hasPublicProfile}
              wardBadge={contributor?.wardBadge}
              primaryWard={contributor?.primaryWards?.[0] || null}
              size="xl"
            />
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-serif text-2xl sm:text-3xl font-semibold tracking-tight text-foreground break-words">
                  {effectiveName}
                </h1>
                {isOwn && (
                  <span className="rounded-full border border-blue-600/30 bg-blue-600/10 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 dark:text-blue-300">
                    Your Profile
                  </span>
                )}
                {contributor?.isDemoContributor && (
                  <span className="rounded-full border border-border bg-muted px-2.5 py-0.5 text-[11px] font-mono text-muted-foreground">
                    Demo Fixture
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                {effectiveHandle && (
                  <span className="font-mono text-foreground/85">{effectiveHandle}</span>
                )}
                <span>{contributor?.level || "New Contributor"}</span>
                {contributor && contributor.rank > 0 && (
                  <span>· Ranked #{contributor.rank}</span>
                )}
                {contributor && contributor.primaryWards.length > 0 && (
                  <span>· {contributor.primaryWards.join(", ")}</span>
                )}
              </div>
            </div>
          </div>

          {/* Key Quantitative Standing + Highest Medal */}
          <div className="flex items-center gap-5 shrink-0 border-t md:border-t-0 md:border-l border-border/70 pt-4 md:pt-0 md:pl-6">
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Quality Score
              </p>
              <p className="font-serif text-3xl font-semibold text-foreground tabular-nums">
                {contributor?.score ?? 0}
                <span className="ml-1 font-sans text-xs font-medium text-muted-foreground">
                  pts
                </span>
              </p>
              <p className="text-xs text-muted-foreground">
                {contributor?.eligibleReportsCount ?? 0} scored
                {(contributor?.duplicateOrIneligibleCount ?? 0) > 0
                  ? ` · ${contributor?.duplicateOrIneligibleCount} excluded`
                  : ""}{" "}
                · {contributor?.resolvedReportsCount ?? 0} resolved (
                {(contributor?.eligibleReportsCount ?? 0) +
                  (contributor?.duplicateOrIneligibleCount ?? 0)}{" "}
                total)
              </p>
            </div>

            {highestDef && (
              <div className="flex flex-col items-center gap-1 pl-2" title={highestDef.title}>
                <CivicMedal
                  badgeId={highestDef.id}
                  tier={highestDef.tier}
                  earned
                  size="lg"
                />
                <span className="text-[10px] font-medium text-muted-foreground">
                  {highestDef.shortLabel}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Peer Appreciation Row (strictly decoupled from score & verified badges) */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2.5 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border/75 bg-muted/35 px-3 py-1 font-mono text-foreground tabular-nums">
              <Heart className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
              <span>{contributor?.appreciationCount ?? 0} community appreciations</span>
            </span>
            <span className="text-[11px]">
              Recognized separately from verified report points & rank.
            </span>
          </div>

          {!isOwn && contributor && (
            <button
              type="button"
              disabled={appreciating}
              onClick={handleToggleAppreciation}
              aria-pressed={Boolean(contributor.hasAppreciated)}
              className={`inline-flex min-h-[38px] items-center gap-2 rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                contributor.hasAppreciated
                  ? "border-rose-500/45 bg-rose-500/12 text-rose-700 dark:text-rose-300 hover:bg-rose-500/18"
                  : "border-border bg-background text-foreground hover:border-rose-500/40 hover:bg-muted/60"
              }`}
            >
              <Heart
                className={`h-3.5 w-3.5 ${
                  contributor.hasAppreciated ? "fill-current" : ""
                }`}
              />
              <span>
                {contributor.hasAppreciated ? "Appreciated" : "Appreciate"}
              </span>
            </button>
          )}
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

        {/* 5-Dimension Point Breakdown (Verified Equation = Quality Score) */}
        <div className="pt-4 border-t border-border/70 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
            <span>Verified Score Breakdown</span>
            <span className="font-mono text-foreground font-medium tabular-nums">
              {dimensions.baseReports} + {dimensions.completeness} +{" "}
              {dimensions.supportingEvidence} + {dimensions.corroboration} +{" "}
              {dimensions.verifiedOutcomes} ={" "}
              {dimensions.baseReports +
                dimensions.completeness +
                dimensions.supportingEvidence +
                dimensions.corroboration +
                dimensions.verifiedOutcomes}{" "}
              pts
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div className="rounded-xl border border-border/70 bg-muted/30 p-3">
              <p className="text-[11px] text-muted-foreground">Valid Reports</p>
              <p className="mt-0.5 font-mono text-base font-semibold text-foreground tabular-nums">
                +{dimensions.baseReports}
              </p>
            </div>
            <div className="rounded-xl border border-border/70 bg-muted/30 p-3">
              <p className="text-[11px] text-muted-foreground">Completeness</p>
              <p className="mt-0.5 font-mono text-base font-semibold text-foreground tabular-nums">
                +{dimensions.completeness}
              </p>
            </div>
            <div className="rounded-xl border border-border/70 bg-muted/30 p-3">
              <p className="text-[11px] text-muted-foreground">Photo / Voice</p>
              <p className="mt-0.5 font-mono text-base font-semibold text-foreground tabular-nums">
                +{dimensions.supportingEvidence}
              </p>
            </div>
            <div className="rounded-xl border border-border/70 bg-muted/30 p-3">
              <p className="text-[11px] text-muted-foreground">Corroboration</p>
              <p className="mt-0.5 font-mono text-base font-semibold text-foreground tabular-nums">
                +{dimensions.corroboration}
              </p>
            </div>
            <div className="col-span-2 sm:col-span-1 rounded-xl border border-border/70 bg-muted/30 p-3">
              <p className="text-[11px] text-muted-foreground">Outcomes</p>
              <p className="mt-0.5 font-mono text-base font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                +{dimensions.verifiedOutcomes}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Own Profile: Avatar Selector + Public Handle & Privacy Controls */}
      {isOwn && user && (
        <section className="rounded-2xl border border-border bg-card overflow-hidden">
          <div className="px-6 py-4 border-b border-border/70 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-lg font-semibold text-foreground">
                Appearance & Privacy Controls
              </h2>
              <p className="text-xs text-muted-foreground">
                Manage your illustrated civic avatar, public handle, and visibility on the
                leaderboard.
              </p>
            </div>
            <Link
              href="/citizen/new"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 transition-colors"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              <span>File New Report</span>
            </Link>
          </div>

          <AvatarPicker />

          <form
            onSubmit={handleSavePrivacyAndHandle}
            className="px-6 py-5 space-y-5"
          >
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-foreground">
                  {r.editVisibilityTitle}
                </p>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/40 px-2.5 py-0.5 text-[11px] text-muted-foreground">
                  <span>{r.editVisibilityPreview}</span>
                  <strong className="font-semibold text-foreground">
                    {displayModeInput === "private"
                      ? r.privateContributor
                      : displayModeInput === "nickname"
                        ? nicknameInput.trim() || r.modeNickname
                        : displayModeInput === "first_initial"
                          ? (() => {
                              const parts = (user.name || "").trim().split(/\s+/).filter(Boolean);
                              return parts.length >= 2
                                ? `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`
                                : parts[0] || r.contributorFallback;
                            })()
                          : user.name || r.contributorFallback}
                  </strong>
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {(
                  [
                    { value: "full_name", label: r.modeFullName, desc: r.modeFullNameDesc },
                    { value: "first_initial", label: r.modeFirstInitial, desc: r.modeFirstInitialDesc },
                    { value: "nickname", label: r.modeNickname, desc: r.modeNicknameDesc },
                    { value: "private", label: r.modePrivate, desc: r.modePrivateDesc },
                  ] as const
                ).map((modeOpt) => {
                  const active = displayModeInput === modeOpt.value;
                  return (
                    <button
                      key={modeOpt.value}
                      type="button"
                      onClick={() => {
                        setDisplayModeInput(modeOpt.value);
                        setSaveError(null);
                      }}
                      className={`rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                        active
                          ? "border-blue-600 bg-blue-600/8 dark:bg-blue-500/12"
                          : "border-border bg-background hover:bg-muted/45"
                      }`}
                    >
                      <span className="flex items-center justify-between gap-1 text-xs font-semibold text-foreground">
                        <span>{modeOpt.label}</span>
                        {modeOpt.value === "private" && <Lock className="h-3.5 w-3.5 shrink-0" />}
                      </span>
                      <span className="mt-1 block text-[11px] text-muted-foreground line-clamp-2">
                        {modeOpt.desc}
                      </span>
                    </button>
                  );
                })}
              </div>

              {displayModeInput === "nickname" && (
                <div className="space-y-1.5 max-w-md pt-1">
                  <label
                    htmlFor="profile-nickname-input"
                    className="block text-xs font-medium text-foreground"
                  >
                    {r.modeNickname}
                  </label>
                  <input
                    id="profile-nickname-input"
                    type="text"
                    value={nicknameInput}
                    onChange={(e) => setNicknameInput(e.target.value)}
                    placeholder={r.nicknamePlaceholder}
                    maxLength={24}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  />
                  <p className="text-[11px] text-muted-foreground">{r.nicknameRuleHint}</p>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-end pt-2 border-t border-border/60">
              <div className="md:col-span-4 space-y-1.5">
                <label
                  htmlFor="public-username-input"
                  className="block text-xs font-medium text-foreground"
                >
                  Optional Public Handle
                </label>
                <div className="flex items-center rounded-xl border border-border bg-background px-3 py-2 focus-within:ring-2 focus-within:ring-blue-600/30">
                  <span className="text-xs font-mono text-muted-foreground mr-1">@</span>
                  <input
                    id="public-username-input"
                    type="text"
                    value={usernameInput}
                    onChange={(e) => setUsernameInput(e.target.value)}
                    placeholder="vizag_resident"
                    maxLength={24}
                    disabled={displayModeInput === "private"}
                    className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none disabled:opacity-50"
                  />
                </div>
              </div>

              <div className="md:col-span-5 flex flex-col gap-2.5">
                <button
                  type="button"
                  role="switch"
                  aria-checked={showActivityPublic && displayModeInput !== "private"}
                  disabled={displayModeInput === "private"}
                  onClick={() => {
                    const next = !showActivityPublic;
                    handleSavePrivacyAndHandle(undefined, { showActivityPublic: next });
                  }}
                  className="flex min-h-[42px] items-center justify-between gap-3 rounded-xl border border-border bg-background px-3.5 py-2 text-left text-xs transition-colors hover:bg-muted/50 disabled:opacity-60 cursor-pointer"
                >
                  <span className="flex items-center gap-2 font-medium text-foreground">
                    {showActivityPublic && displayModeInput !== "private" ? (
                      <Eye className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                    ) : (
                      <EyeOff className="h-4 w-4 text-muted-foreground" />
                    )}
                    <span>Show public civic milestones in feed</span>
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      showActivityPublic && displayModeInput !== "private"
                        ? "bg-blue-600/15 text-blue-700 dark:text-blue-300"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {showActivityPublic && displayModeInput !== "private" ? "Visible" : "Hidden"}
                  </span>
                </button>
              </div>

              <div className="md:col-span-3 flex flex-col items-stretch gap-2">
                <button
                  type="submit"
                  disabled={savingPrefs}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-foreground px-4 py-2 text-xs font-semibold text-background hover:opacity-90 disabled:opacity-60 transition-opacity cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>{savingPrefs ? "Saving..." : r.savePreference}</span>
                </button>
                {saveError && (
                  <p role="alert" className="text-[11px] text-red-600 dark:text-red-400 text-center">
                    {saveError}
                  </p>
                )}
                {saveMessage && !saveError && (
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-400 text-center">
                    {saveMessage}
                  </p>
                )}
              </div>
            </div>
          </form>
        </section>
      )}

      {/* Full Custom Medal Collection */}
      <section className="rounded-2xl border border-border bg-card/40 p-5 sm:p-6">
        <BadgeShowcaseGrid earnedBadges={data?.earnedBadges || []} />
      </section>

      {/* Evaluated Submissions Ledger + Chronological Activity */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-xl font-semibold text-foreground">
              Evaluated Submissions
            </h2>
            <span className="text-xs font-mono text-muted-foreground">
              {data?.evaluatedReports.length || 0} records
            </span>
          </div>

          {!data?.evaluatedReports.length ? (
            <div className="rounded-2xl border border-dashed border-border bg-card/50 px-6 py-10 text-center space-y-2">
              <p className="text-sm font-medium text-foreground">
                No civic submissions evaluated yet
              </p>
              <p className="text-xs text-muted-foreground">
                File a complete civic report with location and photo or voice evidence to earn your
                First Contribution medal.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border/70 overflow-hidden rounded-2xl border border-border bg-card">
              {data.evaluatedReports.map((rep) => (
                <div
                  key={rep.id}
                  className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <FileText className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      <p className="text-sm font-medium text-foreground truncate">{rep.title}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                      <span className="capitalize">{rep.category}</span>
                      {rep.ward && <span>· {rep.ward}</span>}
                      <span>· Status: {rep.status.replace("_", " ")}</span>
                      {rep.hasEvidence && <span>· Evidence attached</span>}
                      {rep.corroborated && <span>· Corroborated</span>}
                    </div>
                    {rep.eligible && rep.dimensions && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10px] font-mono text-muted-foreground">
                        <span className="rounded border border-border/60 bg-muted/30 px-1.5 py-0.5">
                          +{rep.dimensions.baseReports} valid
                        </span>
                        {rep.dimensions.completeness > 0 && (
                          <span className="rounded border border-border/60 bg-muted/30 px-1.5 py-0.5">
                            +{rep.dimensions.completeness} detail
                          </span>
                        )}
                        {rep.dimensions.supportingEvidence > 0 && (
                          <span className="rounded border border-border/60 bg-muted/30 px-1.5 py-0.5">
                            +{rep.dimensions.supportingEvidence} media
                          </span>
                        )}
                        {rep.dimensions.corroboration > 0 && (
                          <span className="rounded border border-border/60 bg-muted/30 px-1.5 py-0.5">
                            +{rep.dimensions.corroboration} corrob
                          </span>
                        )}
                        {rep.dimensions.verifiedOutcomes > 0 && (
                          <span className="rounded border border-emerald-600/25 bg-emerald-600/10 px-1.5 py-0.5 text-emerald-700 dark:text-emerald-400">
                            +{rep.dimensions.verifiedOutcomes} outcome
                          </span>
                        )}
                      </div>
                    )}
                    {rep.reasons && rep.reasons.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {rep.reasons.map((reason) => (
                          <span
                            key={reason}
                            className="rounded-md border border-border/60 bg-background px-1.5 py-0.5 text-[10px] text-muted-foreground"
                          >
                            {reason}
                          </span>
                        ))}
                      </div>
                    )}
                    {rep.duplicateReason && (
                      <p className="text-[11px] text-amber-700 dark:text-amber-400">
                        Excluded ({rep.duplicateReason}) — 0 points awarded
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {rep.status === "resolved" && (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    )}
                    <span
                      className={`rounded-lg border px-2.5 py-1 font-mono text-xs font-semibold tabular-nums ${
                        rep.eligible
                          ? "border-border bg-muted/40 text-foreground"
                          : "border-border/60 bg-muted/20 text-muted-foreground"
                      }`}
                    >
                      +{rep.earnedPoints} pts
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-3">
          <h2 className="font-serif text-xl font-semibold text-foreground">
            Contribution Timeline
          </h2>
          <CommunityActivityFeed
            events={(data?.timeline || []).map((ev) =>
              isOwn && effectiveAvatar ? { ...ev, actorAvatarId: effectiveAvatar } : ev
            )}
            initialLimit={5}
            emptyMessage="No milestone events logged for this contributor yet."
          />
        </div>
      </section>
    </main>
  );
}

export default function ProfilePage() {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <TopBar />
      <Suspense
        fallback={
          <main className="flex-1 w-full max-w-[1160px] mx-auto px-4 sm:px-7 lg:px-10 py-10">
            <div className="h-44 rounded-2xl border border-border bg-card/70 animate-pulse" />
          </main>
        }
      >
        <ProfilePageContent />
      </Suspense>
    </div>
  );
}
