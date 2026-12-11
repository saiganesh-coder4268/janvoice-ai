import { AchievementDefinition, AchievementId } from "./types";

export const ACHIEVEMENTS_CATALOG: AchievementDefinition[] = [
  {
    id: "first-contribution",
    tier: "bronze",
    title: "First Signal",
    shortLabel: "Signal",
    description:
      "Spoke up for your neighborhood with a complete, verifiable report that put a local issue on the public record.",
    criteriaText: "Submit at least 1 non-duplicate, non-flagged civic report.",
    silhouetteName: "Chamfered Disc",
    pointsWeight: 1,
  },
  {
    id: "evidence-contributor",
    tier: "bronze",
    title: "Field Witness",
    shortLabel: "Witness",
    description:
      "Anchored a public issue with firsthand photographic or voice evidence tied to the exact neighborhood corridor.",
    criteriaText:
      "Submit an eligible report containing uploaded photo or recorded voice evidence plus ward location.",
    silhouetteName: "Faceted Hexagon",
    pointsWeight: 2,
  },
  {
    id: "community-voice",
    tier: "bronze",
    title: "Shared Concern",
    shortLabel: "Corroborated",
    description:
      "Raised a hazardous street condition that fellow neighbors independently backed and corroborated.",
    criteriaText:
      "Author an eligible report supported by independent neighbor votes or an independent same-ward report.",
    silhouetteName: "Heater Shield",
    pointsWeight: 3,
  },
  {
    id: "persistent-contributor",
    tier: "silver",
    title: "Steady Presence",
    shortLabel: "Steadfast",
    description:
      "Returned consistently with distinct, verified civic reports across multiple issues or separate days.",
    criteriaText:
      "Submit at least 3 distinct eligible reports or contribute across 2+ separate calendar days.",
    silhouetteName: "Cut Octagon",
    pointsWeight: 4,
  },
  {
    id: "resolution-supporter",
    tier: "silver",
    title: "Civic Catalyst",
    shortLabel: "Catalyst",
    description:
      "Helped move a documented neighborhood problem from initial public report through confirmed authority resolution.",
    criteriaText:
      "Have at least 1 eligible submission verified as Resolved through the status workflow.",
    silhouetteName: "Keystone Shield",
    pointsWeight: 5,
  },
  {
    id: "community-guardian",
    tier: "silver",
    title: "Ward Steward",
    shortLabel: "Steward",
    description:
      "Watched over multiple civic fronts—roads, water, sanitation, and public lighting—with sustained diligence.",
    criteriaText:
      "Contribute across at least 2 distinct civic categories and reach 75+ contribution points.",
    silhouetteName: "Bastion Shield",
    pointsWeight: 6,
  },
  {
    id: "trusted-reporter",
    tier: "gold",
    title: "Trusted Witness",
    shortLabel: "Trusted",
    description:
      "Built an unblemished record of clear, location-verified civic reports with strong community reliability.",
    criteriaText:
      "Author 3+ eligible reports with zero flagged records and >= 20 average quality points per report.",
    silhouetteName: "Sovereign Disc",
    pointsWeight: 7,
  },
  {
    id: "civic-champion",
    tier: "gold",
    title: "Civic Pillar",
    shortLabel: "Pillar",
    description:
      "Earned JanVoice's highest citizen honor through thorough evidence, community consensus, and resolved public outcomes.",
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

export function getHighestAchievementId(ids: AchievementId[]): AchievementId | null {
  if (!ids.length) return null;
  let best = ids[0];
  let bestWeight = ACHIEVEMENT_BY_ID[best]?.pointsWeight || 0;
  for (const id of ids) {
    const w = ACHIEVEMENT_BY_ID[id]?.pointsWeight || 0;
    if (w > bestWeight) {
      bestWeight = w;
      best = id;
    }
  }
  return best;
}

export function getContributorLevel(score: number): string {
  if (score >= 220) return "Senior Steward";
  if (score >= 120) return "Ward Advocate";
  if (score >= 55) return "Active Civic Voice";
  if (score >= 20) return "Neighborhood Contributor";
  return "New Contributor";
}
