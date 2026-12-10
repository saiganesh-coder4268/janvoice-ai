"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, CheckCircle2, X } from "lucide-react";
import { ACHIEVEMENT_BY_ID } from "@/lib/recognition/badges";
import { EarnedAchievement, MedalTier } from "@/lib/recognition/types";
import { useI18n } from "@/lib/i18n/I18nContext";
import { CivicMedal } from "./CivicMedal";

interface AchievementUnlockOverlayProps {
  achievements: EarnedAchievement[];
  onComplete: (presentedIds: string[]) => void;
}

const TIER_LABELS: Record<MedalTier, string> = {
  bronze: "Bronze Medal",
  silver: "Silver Medal",
  gold: "Gold Medal",
};

const TIER_PILL_CLASSES: Record<MedalTier, string> = {
  bronze:
    "border-amber-700/35 bg-amber-900/10 text-amber-800 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300",
  silver:
    "border-slate-500/35 bg-slate-500/10 text-slate-700 dark:border-slate-400/35 dark:bg-slate-400/15 dark:text-slate-200",
  gold:
    "border-yellow-600/40 bg-yellow-500/15 text-yellow-800 dark:border-yellow-400/40 dark:bg-yellow-400/15 dark:text-yellow-300",
};

export function AchievementUnlockOverlay({
  achievements,
  onComplete,
}: AchievementUnlockOverlayProps) {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();
  const { t } = useI18n();
  const [index, setIndex] = useState(0);

  const current = achievements[index] || null;
  const def = current ? ACHIEVEMENT_BY_ID[current.badgeId] : null;
  const isLast = index >= achievements.length - 1;

  const finishAll = (navigateToProfile = false) => {
    const allIds = achievements.map((a) => a.awardId);
    onComplete(allIds);
    if (navigateToProfile) {
      router.push("/profile");
    }
  };

  useEffect(() => {
    if (!current) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        finishAll(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, achievements]);

  if (!current || !def) return null;

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-[120] flex items-center justify-center p-4 sm:p-6"
        role="dialog"
        aria-modal="true"
        aria-labelledby="achievement-unlock-title"
      >
        {/* Atmospheric scrim */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.25 }}
          onClick={() => finishAll(false)}
          className="fixed inset-0 bg-slate-950/72 backdrop-blur-sm"
        />

        {/* Presentation Stage Card */}
        <motion.div
          key={current.awardId}
          initial={
            prefersReducedMotion
              ? { opacity: 1 }
              : { opacity: 0, scale: 0.94, y: 14 }
          }
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 8 }}
          transition={
            prefersReducedMotion
              ? { duration: 0 }
              : { type: "spring", stiffness: 320, damping: 28 }
          }
          className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border border-border bg-card text-foreground shadow-[0_28px_72px_-16px_rgba(2,6,23,0.55)]"
        >
          {/* Close icon */}
          <button
            type="button"
            onClick={() => finishAll(false)}
            aria-label={t.recognition.dismiss}
            className="absolute right-3.5 top-3.5 z-20 flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>

          {/* Subtle archival plinth background behind the medal */}
          <div className="relative flex flex-col items-center px-6 pt-8 pb-5 text-center border-b border-border/70 bg-gradient-to-b from-muted/50 via-background/40 to-card">
            <div className="mb-3 flex items-center gap-2">
              <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-blue-600 dark:text-blue-400 font-semibold">
                {t.recognition.unlockEyebrow}
              </span>
              {achievements.length > 1 && (
                <span className="rounded-full border border-border bg-background/80 px-2 py-0.5 text-[11px] font-mono text-muted-foreground">
                  {index + 1} {t.recognition.ofSeparator} {achievements.length}
                </span>
              )}
            </div>

            {/* Hero Medal Focus with disciplined reveal */}
            <motion.div
              initial={
                prefersReducedMotion
                  ? false
                  : { scale: 0.72, rotate: -7, opacity: 0 }
              }
              animate={{ scale: 1, rotate: 0, opacity: 1 }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { type: "spring", stiffness: 260, damping: 20, delay: 0.08 }
              }
              className="my-2 flex items-center justify-center drop-shadow-[0_14px_26px_rgba(15,23,42,0.22)]"
            >
              <CivicMedal
                badgeId={current.badgeId}
                tier={current.tier}
                earned
                size="hero"
                animateSweep={!prefersReducedMotion}
              />
            </motion.div>

            <span
              className={`mt-2 inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${TIER_PILL_CLASSES[current.tier]}`}
            >
              {TIER_LABELS[current.tier]} · {def.silhouetteName}
            </span>

            <h2
              id="achievement-unlock-title"
              className="mt-3 font-serif text-2xl sm:text-[26px] font-semibold tracking-tight text-foreground"
            >
              {def.title}
            </h2>
          </div>

          {/* Story, criteria earned, and qualifying report */}
          <div className="px-6 py-5 space-y-4">
            <p className="text-sm leading-relaxed text-muted-foreground text-center">
              {def.description}
            </p>

            <div className="rounded-xl border border-border/80 bg-muted/35 p-3.5 text-left">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div className="min-w-0 space-y-1">
                  <p className="text-xs font-semibold text-foreground">
                    Verified Civic Trigger
                  </p>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {current.reason}
                  </p>
                  {current.qualifyingComplaintTitle && (
                    <p className="pt-0.5 text-[11px] font-mono text-foreground/80 truncate">
                      Record: {current.qualifyingComplaintTitle}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  if (isLast) {
                    finishAll(false);
                  } else {
                    setIndex((i) => i + 1);
                  }
                }}
                className="min-h-[44px] flex-1 rounded-xl border border-border bg-background px-4 py-2.5 text-sm font-medium text-foreground hover:bg-muted/80 transition-colors cursor-pointer"
              >
                {isLast ? t.recognition.dismiss : "Next Achievement"}
              </button>

              <button
                type="button"
                onClick={() => finishAll(true)}
                className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition-colors cursor-pointer"
              >
                <span>{t.recognition.viewInProfile}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
