"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CheckCircle2, Lock } from "lucide-react";
import { ACHIEVEMENTS_CATALOG } from "@/lib/recognition/badges";
import { AchievementId, EarnedAchievement, MedalTier } from "@/lib/recognition/types";
import { CivicMedal } from "./CivicMedal";

interface BadgeShowcaseGridProps {
  earnedBadges: EarnedAchievement[];
}

const TIER_LABEL: Record<MedalTier, string> = {
  bronze: "Bronze Honor",
  silver: "Silver Honor",
  gold: "Sovereign Gold",
};

const TIER_PILL_STYLE: Record<MedalTier, string> = {
  bronze:
    "border-[#AF7248]/35 bg-[#AF7248]/10 text-[#6F3E1D] dark:border-[#B27247]/35 dark:bg-[#B27247]/15 dark:text-[#E8BA94]",
  silver:
    "border-neutral-400/40 bg-neutral-500/10 text-neutral-700 dark:border-neutral-500/40 dark:bg-neutral-400/14 dark:text-neutral-200",
  gold:
    "border-[#C9962B]/40 bg-[#C9962B]/12 text-[#7A5409] dark:border-[#CFA136]/40 dark:bg-[#CFA136]/15 dark:text-[#F4D98A]",
};

const TIER_ACCENT_BAR: Record<MedalTier, string> = {
  bronze: "from-[#AF7248]/25 via-[#CA8B5F] to-[#AF7248]/25",
  silver: "from-neutral-400/25 via-neutral-300 to-neutral-400/25",
  gold: "from-[#CFA136]/35 via-[#E8BF55] to-[#CFA136]/35",
};

export function BadgeShowcaseGrid({ earnedBadges }: BadgeShowcaseGridProps) {
  const prefersReducedMotion = useReducedMotion();
  const earnedMap = useMemo(() => {
    const map = new Map<AchievementId, EarnedAchievement>();
    for (const b of earnedBadges) {
      map.set(b.badgeId, b);
    }
    return map;
  }, [earnedBadges]);

  const initialSelected: AchievementId =
    earnedBadges[earnedBadges.length - 1]?.badgeId || ACHIEVEMENTS_CATALOG[0].id;
  const [selectedId, setSelectedId] = useState<AchievementId>(initialSelected);

  const selectedDef =
    ACHIEVEMENTS_CATALOG.find((d) => d.id === selectedId) || ACHIEVEMENTS_CATALOG[0];
  const selectedEarned = earnedMap.get(selectedDef.id) || null;

  return (
    <div className="space-y-6">
      {/* Header summary */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-serif text-xl sm:text-2xl font-semibold tracking-tight text-foreground">
            Civic Medals & Honors Vault
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Select any collectible below to examine its engraved design, unlock criteria, and verification record.
          </p>
        </div>
        <span className="rounded-full border border-border bg-card px-3.5 py-1 text-xs font-mono font-medium text-foreground">
          {earnedBadges.length} / {ACHIEVEMENTS_CATALOG.length} Unlocked
        </span>
      </div>

      {/* Featured Collectible Inspector Vitrine (Collectible-first Hero Plinth) */}
      <div
        aria-live="polite"
        className="relative overflow-hidden rounded-2xl border border-border bg-card p-5 sm:p-7"
      >
        {selectedEarned && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r ${TIER_ACCENT_BAR[selectedDef.tier]}`}
          />
        )}

        <div className="flex flex-col md:flex-row items-center gap-6">
          <div className="relative shrink-0 flex h-44 w-44 items-center justify-center rounded-2xl border border-border/80 bg-muted/35">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute h-36 w-36 rounded-full border border-border/70"
            />
            <AnimatePresence mode="wait">
              <motion.div
                key={`${selectedDef.id}-${Boolean(selectedEarned)}`}
                initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.9, rotate: -4 }}
                animate={{ opacity: 1, scale: 1, rotate: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.94 }}
                transition={{ duration: prefersReducedMotion ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
              >
                <CivicMedal
                  badgeId={selectedDef.id}
                  tier={selectedDef.tier}
                  earned={Boolean(selectedEarned)}
                  size="hero"
                  className="scale-[0.84] origin-center"
                />
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="min-w-0 flex-1 space-y-2.5 text-center md:text-left">
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                  selectedEarned
                    ? TIER_PILL_STYLE[selectedDef.tier]
                    : "border-border bg-muted text-muted-foreground"
                }`}
              >
                {TIER_LABEL[selectedDef.tier]} · {selectedDef.silhouetteName}
              </span>
              {selectedEarned ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-600/30 bg-emerald-600/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" />
                  Unlocked{" "}
                  {new Date(selectedEarned.earnedAt).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                  <Lock className="h-3 w-3" />
                  Locked Collectible
                </span>
              )}
            </div>

            <h3 className="font-serif text-2xl font-semibold text-foreground tracking-tight">
              {selectedDef.title}
            </h3>

            <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl">
              {selectedDef.description}
            </p>

            <div className="pt-2.5 border-t border-border/65 text-xs space-y-1">
              <p className="text-foreground/90">
                <span className="font-semibold">Rule Criterion: </span>
                {selectedDef.criteriaText}
              </p>
              {selectedEarned && (
                <p className="text-emerald-700 dark:text-emerald-400">
                  <span className="font-semibold">Verified Trigger: </span>
                  {selectedEarned.reason}
                  {selectedEarned.qualifyingComplaintTitle
                    ? ` — "${selectedEarned.qualifyingComplaintTitle}"`
                    : ""}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Distinct Collectible Selector Plaques (8 Individual Identity Pedestals) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        {ACHIEVEMENTS_CATALOG.map((def) => {
          const earned = earnedMap.get(def.id);
          const isSelected = selectedDef.id === def.id;

          return (
            <button
              key={def.id}
              type="button"
              onClick={() => setSelectedId(def.id)}
              aria-pressed={isSelected}
              className={`group relative flex flex-col items-center justify-between overflow-hidden rounded-2xl border p-4 text-center transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600 focus-visible:outline-offset-2 ${
                isSelected
                  ? "border-blue-600 ring-2 ring-blue-600/20 bg-card shadow-sm"
                  : earned
                    ? "border-border bg-card hover:border-foreground/30 hover:-translate-y-0.5"
                    : "border-border/55 bg-muted/20 hover:border-border/90 opacity-75 hover:opacity-100"
              }`}
            >
              {earned && (
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r ${TIER_ACCENT_BAR[def.tier]}`}
                />
              )}

              <div className="relative mt-1 flex h-[74px] w-[74px] items-center justify-center">
                <CivicMedal
                  badgeId={def.id}
                  tier={def.tier}
                  earned={Boolean(earned)}
                  size="md"
                  className="transition-transform duration-200 group-hover:scale-105"
                />
                {!earned && (
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full border border-border bg-background text-muted-foreground"
                  >
                    <Lock className="h-2.5 w-2.5" />
                  </span>
                )}
              </div>

              <div className="mt-3 w-full space-y-1">
                <span className="block font-serif text-[13px] font-semibold text-foreground leading-snug line-clamp-1">
                  {def.title}
                </span>
                <span className="block text-[10px] font-mono text-muted-foreground">
                  {def.silhouetteName}
                </span>
              </div>

              <span
                className={`mt-2 inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                  earned
                    ? TIER_PILL_STYLE[def.tier]
                    : "border-border/70 bg-background/70 text-muted-foreground"
                }`}
              >
                {earned ? def.tier.toUpperCase() : "Locked"}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
