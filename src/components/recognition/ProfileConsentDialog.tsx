"use client";

import { useState, type FormEvent } from "react";
import { Eye, EyeOff, Lock, ShieldCheck, Sparkles, UserCheck, X } from "lucide-react";
import { useI18n } from "@/lib/i18n/I18nContext";
import { CommunityDisplayMode } from "@/lib/recognition/types";
import { patchProfilePreferencesClient } from "@/lib/recognition/client";
import { User as FirebaseUser } from "firebase/auth";
import { User } from "@/types";
import { useUIStore } from "@/store/useUIStore";

const SAFE_NICKNAME_CLIENT_RE = /^[\p{L}\p{N} ._-]{2,24}$/u;

interface ProfileConsentDialogProps {
  user: User;
  firebaseUser?: FirebaseUser | null;
  demoUid?: string;
  onComplete: (result: {
    displayMode: CommunityDisplayMode;
    publicName: string;
    profileSetup: "complete" | "pending";
  }) => void;
  onDefer: () => void;
}

export function ProfileConsentDialog({
  user,
  firebaseUser,
  demoUid,
  onComplete,
  onDefer,
}: ProfileConsentDialogProps) {
  const { t } = useI18n();
  const r = t.recognition;
  const setPublicProfileSettings = useUIStore((s) => s.setPublicProfileSettings);

  // Consent-first: default selection is strictly Stay private ("private")
  const [selectedMode, setSelectedMode] = useState<CommunityDisplayMode>("private");
  const [nickname, setNickname] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const trimmedAccountName = (user.name || "").trim();
  const hasSafeAccountName =
    trimmedAccountName.length >= 2 &&
    trimmedAccountName.toLowerCase() !== "citizen" &&
    trimmedAccountName.toLowerCase() !== "anonymous contributor" &&
    trimmedAccountName.toLowerCase() !== "private contributor" &&
    !trimmedAccountName.includes("@") &&
    !/^\+?\d[\d\s-]{6,}$/.test(trimmedAccountName);

  const previewFirstInitial = (() => {
    if (!hasSafeAccountName) return r.contributorFallback;
    const parts = trimmedAccountName.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
    }
    return parts[0] || r.contributorFallback;
  })();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if ((selectedMode === "full_name" || selectedMode === "first_initial") && !hasSafeAccountName) {
      setError("Your account has no public display name set. Choose Nickname or Stay private.");
      return;
    }

    const trimmedNick = nickname.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
    if (selectedMode === "nickname" && !SAFE_NICKNAME_CLIENT_RE.test(trimmedNick)) {
      setError(r.nicknameRuleHint);
      return;
    }

    setSaving(true);
    const currentAvatar = useUIStore.getState().selectedAvatarId;
    const avatarPatch =
      selectedMode !== "private" &&
      typeof currentAvatar === "string" &&
      currentAvatar.startsWith("game-avatar-") &&
      currentAvatar !== "game-avatar-01"
        ? { avatarId: currentAvatar }
        : {};
    try {
      const res = await patchProfilePreferencesClient({
        patch: {
          ...(hasSafeAccountName && (selectedMode === "full_name" || selectedMode === "first_initial")
            ? { displayName: trimmedAccountName }
            : {}),
          displayMode: selectedMode,
          ...(selectedMode === "nickname" ? { nickname: trimmedNick, publicName: trimmedNick } : {}),
          ...avatarPatch,
          profileSetup: "complete",
          isPublicProfile: selectedMode !== "private",
        },
        firebaseUser,
        demoUid,
      });

      const resolvedMode: CommunityDisplayMode =
        (res?.displayMode as CommunityDisplayMode) || selectedMode;
      const resolvedName =
        typeof res?.publicName === "string"
          ? res.publicName
          : selectedMode === "nickname"
          ? trimmedNick
          : "";

      setPublicProfileSettings({
        displayMode: resolvedMode,
        publicName: resolvedName,
        profileSetup: "complete",
        isPublicProfile: resolvedMode !== "private",
      });

      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("janvoice-user-profile-sync", {
            detail: {
              displayMode: resolvedMode,
              publicName: resolvedName,
              profileSetup: "complete",
              isPublicProfile: resolvedMode !== "private",
            },
          })
        );
      }

      onComplete({
        displayMode: resolvedMode,
        publicName: resolvedName,
        profileSetup: "complete",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save visibility preference.");
    } finally {
      setSaving(false);
    }
  };

  const options: Array<{
    value: CommunityDisplayMode;
    label: string;
    desc: string;
    preview: string;
    icon: typeof Lock;
  }> = [
    {
      value: "full_name",
      label: r.modeFullName,
      desc: r.modeFullNameDesc,
      preview: hasSafeAccountName ? trimmedAccountName : r.contributorFallback,
      icon: UserCheck,
    },
    {
      value: "first_initial",
      label: r.modeFirstInitial,
      desc: r.modeFirstInitialDesc,
      preview: previewFirstInitial,
      icon: Sparkles,
    },
    {
      value: "nickname",
      label: r.modeNickname,
      desc: r.modeNicknameDesc,
      preview: nickname.trim() || "CivicHelper",
      icon: Eye,
    },
    {
      value: "private",
      label: r.modePrivate,
      desc: r.modePrivateDesc,
      preview: r.privateContributor,
      icon: EyeOff,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-consent-title"
    >
      <div className="relative w-full max-w-lg rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
        <div className="flex items-start justify-between gap-4 border-b border-border/70 px-6 py-5">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400">
              <ShieldCheck className="h-4 w-4" />
              <span>{r.communityLeaderboard}</span>
            </div>
            <h2
              id="profile-consent-title"
              className="font-serif text-xl sm:text-2xl font-semibold tracking-tight text-foreground"
            >
              {r.consentTitle}
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
              {r.consentSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onDefer}
            aria-label={r.decideLater}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="space-y-2.5" role="radiogroup" aria-labelledby="profile-consent-title">
            {options.map((opt) => {
              const Icon = opt.icon;
              const isSelected = selectedMode === opt.value;
              return (
                <label
                  key={opt.value}
                  className={`flex items-start gap-3 rounded-xl border p-3.5 transition-colors cursor-pointer ${
                    isSelected
                      ? "border-blue-600 bg-blue-600/8 dark:bg-blue-500/12"
                      : "border-border bg-background hover:bg-muted/40"
                  }`}
                >
                  <input
                    type="radio"
                    name="community-display-mode"
                    value={opt.value}
                    checked={isSelected}
                    onChange={() => {
                      setSelectedMode(opt.value);
                      setError(null);
                    }}
                    className="mt-1 h-4 w-4 accent-blue-600 cursor-pointer shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground">
                        <Icon className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                        <span>{opt.label}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-md border border-border/70 bg-muted/45 px-2 py-0.5 text-[11px] font-medium text-foreground max-w-[180px] truncate">
                        {opt.value === "private" && <Lock className="h-3 w-3 shrink-0" />}
                        <span className="truncate">{opt.preview}</span>
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">{opt.desc}</p>
                  </div>
                </label>
              );
            })}
          </div>

          {selectedMode === "nickname" && (
            <div className="space-y-1.5 rounded-xl border border-border bg-muted/25 p-3.5">
              <label
                htmlFor="consent-nickname-input"
                className="block text-xs font-semibold text-foreground"
              >
                {r.modeNickname}
              </label>
              <input
                id="consent-nickname-input"
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                maxLength={24}
                placeholder={r.nicknamePlaceholder}
                autoFocus
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-blue-600/35"
              />
              <p className="text-[11px] text-muted-foreground">{r.nicknameRuleHint}</p>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
            >
              {error}
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onDefer}
              disabled={saving}
              className="min-h-[42px] rounded-xl border border-border px-4 py-2 text-xs font-medium text-muted-foreground hover:bg-muted/60 hover:text-foreground transition-colors cursor-pointer"
            >
              {r.decideLater}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[42px] rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {saving ? "..." : r.savePreference}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
