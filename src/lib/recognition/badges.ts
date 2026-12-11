import { AchievementDefinition, AchievementId } from "./types";

export const ACHIEVEMENTS_CATALOG: AchievementDefinition[] = [
  {
    id: "first-contribution",
    tier: "bronze",
    title: "First Contribution",
    shortLabel: "First Signal",
    description:
      "Submitted your first complete, eligible civic report with clear location and detail.",
    criteriaText: "Submit at least 1 non-duplicate, non-flagged civic report.",
    silhouetteName: "Chamfered Disc",
    pointsWeight: 1,
  },
  {
    id: "evidence-contributor",
    tier: "bronze",
    title: "Evidence Contributor",
    shortLabel: "Documented",
    description:
      "Strengthened public records with original photographic or voice evidence alongside complete neighborhood context.",
    criteriaText:
      "Submit an eligible report containing uploaded photo or recorded voice evidence plus ward location.",
    silhouetteName: "Faceted Hexagon",
    pointsWeight: 2,
  },
  {
    id: "community-voice",
    tier: "bronze",
    title: "Community Voice",
    shortLabel: "Corroborated",
    description:
      "Raised a neighborhood issue independently corroborated by fellow residents or related corridor reports.",
    criteriaText:
      "Author an eligible report supported by independent neighbor votes or an independent same-ward report.",
    silhouetteName: "Heater Shield",
    pointsWeight: 3,
  },
  {
    id: "persistent-contributor",
    tier: "silver",
    title: "Persistent Contributor",
    shortLabel: "Consistent",
    description:
      "Maintained reliable civic reporting across multiple distinct issues or separate days without duplicate noise.",
    criteriaText:
      "Submit at least 3 distinct eligible reports or contribute across 2+ separate calendar days.",
    silhouetteName: "Cut Octagon",
    pointsWeight: 4,
  },
  {
    id: "resolution-supporter",
    tier: "silver",
    title: "Resolution Supporter",
    shortLabel: "Outcome",
    description:
      "Contributed an eligible report whose documented status genuinely progressed to Resolved by authorities.",
    criteriaText:
      "Have at least 1 eligible submission verified as Resolved through the status workflow.",
    silhouetteName: "Keystone Shield",
    pointsWeight: 5,
  },
  {
    id: "community-guardian",
    tier: "silver",
    title: "Community Guardian",
    shortLabel: "Guardian",
    description:
      "Stepped up across multiple civic domains—roads, water, sanitation, or lighting—with consistent quality.",
    criteriaText:
      "Contribute across at least 2 distinct civic categories and reach 75+ contribution points.",
    silhouetteName: "Bastion Shield",
    pointsWeight: 6,
  },
  {
    id: "trusted-reporter",
    tier: "gold",
    title: "Trusted Reporter",
    shortLabel: "Reliable",
    description:
      "Built an exemplary record of thorough, well-located reports with zero flagged submissions.",
    criteriaText:
      "Author 3+ eligible reports with zero flagged records and >= 20 average quality points per report.",
    silhouetteName: "Sovereign Disc",
    pointsWeight: 7,
  },
  {
    id: "civic-champion",
    tier: "gold",
    title: "Civic Champion",
    shortLabel: "Steward",
    description:
      "Achieved distinguished civic standing through verified evidence, corroboration, and resolved public outcomes.",
    criteriaText:
      "Reach 150+ contribution points, 1+ resolved outcome, and at least 1 corroborated or evidence-backed report.",
    silhouetteName: "Faceted Rosette",
    pointsWeight: 8,
  },
];

export const ACHIEVEMENT_BY_ID: Record<AchievementId, AchievementDefinition> =
  ACHIEVEMENTS_CATALOG.reduce((acc, item) => {
    acc[item.id] = item;
    return acc;
  }, {} as Record<AchievementId, AchievementDefinition>);

export function getHighestAchievementId(
  earnedIds: AchievementId[]
): AchievementId | null {
  if (earnedIds.length === 0) return null;
  let best: AchievementId | null = null;
  let bestWeight = -1;
  for (const id of earnedIds) {
    const def = ACHIEVEMENT_BY_ID[id];
    if (def && def.pointsWeight > bestWeight) {
      best = id;
      bestWeight = def.pointsWeight;
    }
  }
  return best;
}

export function getContributorLevel(score: number): string {
  if (score >= 300) return "Distinguished Contributor";
  if (score >= 160) return "Civic Steward";
  if (score >= 80) return "Ward Advocate";
  if (score >= 30) return "Neighborhood Contributor";
  return "Active Resident";
}
