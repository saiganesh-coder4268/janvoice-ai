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
  gold: "Sovereign Gold Medal",
};

const TIER_PILL_CLASSES: Record<MedalTier, string> = {
  bronze:
    "border-[#AF7248]/35 bg-[#AF7248]/10 text-[#6F3E1D] dark:border-[#B27247]/35 dark:bg-[#B27247]/15 dark:text-[#E8BA94]",
  silver:
    "border-neutral-400/40 bg-neutral-500/10 text-neutral-700 dark:border-neutral-500/40 dark:bg-neutral-400/14 dark:text-neutral-200",
  gold:
    "border-[#C9962B]/40 bg-[#C9962B]/12 text-[#7A5409] dark:border-[#CFA136]/40 dark:bg-[#CFA136]/15 dark:text-[#F4D98A]",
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
        {/* Dimmed neutral charcoal stage backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.28 }}
          onClick={() => finishAll(false)}
          className="fixed inset-0 bg-black/78 backdrop-blur-sm"
        />

        {/* Presentation Monolith */}
        <motion.div
          key={current.awardId}
          initial={
            prefersReducedMotion
              ? { opacity: 1 }
              : { opacity: 0, scale: 0.94, y: 12 }
          }
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 8 }}
          transition={
            prefersReducedMotion
              ? { duration: 0 }
              : { type: "spring", stiffness: 300, damping: 28 }
          }
          className="relative z-10 w-full max-w-[460px] overflow-hidden rounded-2xl border border-border bg-card text-foreground shadow-[0_32px_76px_-18px_rgba(0,0,0,0.65)]"
        >
          <button
            type="button"
            onClick={() => finishAll(false)}
            aria-label={t.recognition.dismiss}
            className="absolute right-3.5 top-3.5 z-20 flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>

          {/* Collectible Presentation Plinth */}
          <div className="relative flex flex-col items-center px-6 pt-8 pb-6 text-center border-b border-border/75 bg-muted/25">
            <div className="mb-3 flex items-center gap-2">
              <span className="text-[11px] font-mono uppercase tracking-[0.16em] text-blue-600 dark:text-blue-400 font-semibold">
                {t.recognition.unlockEyebrow}
              </span>
              {achievements.length > 1 && (
                <span className="rounded-full border border-border bg-background/85 px-2 py-0.5 text-[11px] font-mono text-muted-foreground">
                  {index + 1} {t.recognition.ofSeparator} {achievements.length}
                </span>
              )}
            </div>

            {/* Restrained Calibration Ring + Controlled Metallic Specular Reveal */}
            <div className="relative my-2 flex h-44 w-44 items-center justify-center">
              <motion.div
                aria-hidden="true"
                initial={prefersReducedMotion ? false : { rotate: -14, opacity: 0 }}
                animate={{ rotate: 0, opacity: 1 }}
                transition={{ duration: prefersReducedMotion ? 0 : 0.7, ease: [0.22, 1, 0.36, 1] }}
                className="pointer-events-none absolute inset-0 rounded-full border border-dashed border-border"
              />
              <motion.div
                initial={
                  prefersReducedMotion
                    ? false
                    : { scale: 0.74, rotate: -6, opacity: 0 }
                }
                animate={{ scale: 1, rotate: 0, opacity: 1 }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { type: "spring", stiffness: 250, damping: 21, delay: 0.08 }
                }
                className="relative z-10 flex items-center justify-center drop-shadow-[0_16px_28px_rgba(15,23,42,0.24)]"
              >
                <CivicMedal
                  badgeId={current.badgeId}
                  tier={current.tier}
                  earned
                  size="hero"
                  animateSweep={!prefersReducedMotion}
                />
              </motion.div>
            </div>

            <span
              className={`mt-1 inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${TIER_PILL_CLASSES[current.tier]}`}
            >
              {TIER_LABELS[current.tier]} · {def.silhouetteName}
            </span>

            <h2
              id="achievement-unlock-title"
              className="mt-3 font-serif text-2xl sm:text-[28px] leading-tight font-semibold tracking-tight text-foreground"
            >
              {def.title}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground max-w-[36ch]">
              {def.description}
            </p>
          </div>

          {/* Provenance & Actions */}
          <div className="px-6 py-5 space-y-4">
            <div className="rounded-xl border border-border/80 bg-muted/35 p-3.5 text-left">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div className="min-w-0 space-y-1">
                  <p className="text-xs font-semibold text-foreground">
                    Added to your Civic Collection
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
                {isLast ? t.recognition.dismiss : "Next Honor"}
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
