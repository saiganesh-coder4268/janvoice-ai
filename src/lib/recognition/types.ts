import { ComplaintCategory, ComplaintStatus } from "@/types";

export type MedalTier = "bronze" | "silver" | "gold";

export type AchievementId =
  | "first-contribution"
  | "evidence-contributor"
  | "community-voice"
  | "persistent-contributor"
  | "resolution-supporter"
  | "community-guardian"
  | "trusted-reporter"
  | "civic-champion";

export interface AchievementDefinition {
  id: AchievementId;
  tier: MedalTier;
  title: string;
  shortLabel: string;
  description: string;
  criteriaText: string;
  silhouetteName: string;
  pointsWeight: number;
}

export interface EarnedAchievement {
  awardId: string; // Deterministic & idempotent: `${uid}::${badgeId}`
  badgeId: AchievementId;
  uid: string;
  tier: MedalTier;
  title: string;
  reason: string;
  earnedAt: string; // ISO timestamp anchored to qualifying event
  qualifyingComplaintId: string | null;
  qualifyingComplaintTitle: string | null;
}

export interface ContributionDimensions {
  baseReports: number;
  completeness: number;
  supportingEvidence: number;
  corroboration: number;
  verifiedOutcomes: number;
}

export type CommunityDisplayMode = "full_name" | "first_initial" | "nickname" | "private";
export type ProfileSetupStatus = "complete" | "pending";

export interface PublicProfilePreferences {
  displayName?: string;
  firstLoggedName?: string;
  publicName?: string;
  displayMode?: CommunityDisplayMode;
  profileSetup?: ProfileSetupStatus;
  publicUsername?: string;
  avatarId?: string;
  isPublicProfile?: boolean;
  showActivityPublic?: boolean;
}

export interface ContributorSummary {
  uid: string;
  rank: number;
  isTiedRank?: boolean;
  displayName: string;
  displayMode?: CommunityDisplayMode;
  isPrivateContributor?: boolean;
  hasPublicProfile?: boolean;
  wardBadge?: string | null;
  username: string | null;
  avatarId: string;
  level: string;
  score: number;
  dimensions: ContributionDimensions;
  earnedBadges: EarnedAchievement[];
  highestBadgeId: AchievementId | null;
  eligibleReportsCount: number;
  duplicateOrIneligibleCount: number;
  resolvedReportsCount: number;
  evidenceReportsCount: number;
  corroboratedReportsCount: number;
  firstReportMs?: number;
  primaryWards: string[];
  topCategories: ComplaintCategory[];
  isPublicProfile: boolean;
  showActivityPublic: boolean;
  isCurrentUser?: boolean;
  isAnonymousFallback?: boolean;
  isDemoContributor?: boolean;
  appreciationCount?: number;
  hasAppreciated?: boolean;
}

export type CivicActivityType =
  | "report_submitted"
  | "evidence_added"
  | "corroboration_received"
  | "status_progressed"
  | "resolution_confirmed"
  | "achievement_earned";

export interface CivicActivityEvent {
  id: string;
  type: CivicActivityType;
  actorId: string;
  actorName: string;
  actorIsPrivate?: boolean;
  actorHasPublicProfile?: boolean;
  actorWard?: string | null;
  actorAvatarId: string;
  actorHandle: string | null;
  ward: string | null;
  category: ComplaintCategory | null;
  status: ComplaintStatus | null;
  title: string;
  summary: string;
  complaintId: string | null;
  badgeId: AchievementId | null;
  timestamp: string;
}

export interface RecognitionAuditStats {
  totalRawRecords: number;
  excludedTestOrSynthetic: number;
  scopedComplaintsEvaluated: number;
  eligibleComplaints: number;
  excludedDuplicateOrIncomplete: number;
  resolvedEligibleComplaints: number;
  evidenceBackedComplaints: number;
  totalAwardedPoints: number;
  hiddenPrivateContributors: number;
  publicProfilesBlocked?: boolean;
  breakdownMismatchCount?: number;
  integrityIssues?: string[];
}

export interface RecognitionLeaderboardResponse {
  ruleVersion: string;
  generatedAt: string;
  dataSource: "firestore" | "demo";
  availableWards: string[];
  historicalRankingAvailable: boolean;
  topThree: ContributorSummary[];
  rankedList: ContributorSummary[];
  allContributorsCount: number;
  currentUserSummary: ContributorSummary | null;
  recentActivity: CivicActivityEvent[];
  audit: RecognitionAuditStats;
  scoringRulesSummary: {
    baseReport: number;
    completeness: number;
    supportingEvidence: number;
    corroboration: number;
    inProgressOutcome: number;
    resolvedOutcome: number;
  };
}

export interface RecognitionProfileResponse {
  ruleVersion: string;
  dataSource: "firestore" | "demo";
  contributor: ContributorSummary | null;
  isOwnProfile: boolean;
  isHiddenByPrivacy: boolean;
  profileSetup?: ProfileSetupStatus;
  displayMode?: CommunityDisplayMode;
  publicName?: string;
  earnedBadges: EarnedAchievement[];
  lockedBadges: AchievementDefinition[];
  timeline: CivicActivityEvent[];
  evaluatedReports: {
    id: string;
    title: string;
    category: ComplaintCategory;
    ward: string | null;
    status: ComplaintStatus;
    createdAt: string;
    eligible: boolean;
    duplicateReason: string | null;
    dimensions: ContributionDimensions;
    earnedPoints: number;
    hasEvidence: boolean;
    corroborated: boolean;
    reasons?: string[];
  }[];
}
