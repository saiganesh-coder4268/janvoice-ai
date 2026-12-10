import { AIAnalysis, Complaint, ComplaintCategory, ComplaintStatus } from "@/types";
import { GAME_AVATAR_IDS } from "@/components/profile/GameAvatar";
import {
  ACHIEVEMENT_BY_ID,
  ACHIEVEMENTS_CATALOG,
  getContributorLevel,
  getHighestAchievementId,
} from "./badges";
import {
  AchievementId,
  CivicActivityEvent,
  ContributionDimensions,
  ContributorSummary,
  EarnedAchievement,
  PublicProfilePreferences,
} from "./types";

export const SCORING_RULE_VERSION = "1.0.0";

export const SCORING_WEIGHTS = {
  baseReport: 10,
  completeness: 10,
  supportingEvidence: 15,
  corroboration: 10,
  inProgressOutcome: 5,
  resolvedOutcome: 15,
} as const;

const DEFAULT_FALLBACK_PHOTO_ASSETS = new Set<string>([
  "/before-pothole.jpg",
  "/after-pothole.jpg",
  "/before-garbage.jpg",
  "/after-garbage.jpg",
  "/before.jpg.jpg",
  "/after.png",
]);

const SYNTHETIC_ADDRESS_RE =
  /^(auto[- ]?detected.*|current location|unknown|other|n\/a|none|null|undefined)$/i;

const TEST_ACCOUNT_RE = /^(smoke-test|test_user_\d+)$/i;

export interface VoteRecord {
  complaintId: string;
  userId: string;
}

export interface EvaluatedComplaintResult {
  id: string;
  title: string;
  category: ComplaintCategory;
  ward: string | null;
  status: ComplaintStatus;
  createdAtMs: number;
  createdAtIso: string;
  updatedAtIso: string;
  eligible: boolean;
  duplicateReason: string | null;
  hasEvidence: boolean;
  isComplete: boolean;
  corroborated: boolean;
  dimensions: ContributionDimensions;
  totalPoints: number;
}

function safeStr(v: unknown): string {
  if (typeof v === "string") return v.trim();
  if (v == null) return "";
  return String(v).trim();
}

export function extractTimestampMs(raw: unknown): number {
  if (!raw) return 0;
  if (raw instanceof Date) return raw.getTime();
  if (typeof raw === "number") return raw;
  if (typeof raw === "string") {
    const t = Date.parse(raw);
    return Number.isNaN(t) ? 0 : t;
  }
  const maybeFs = raw as { toDate?: () => Date; seconds?: number };
  if (typeof maybeFs.toDate === "function") return maybeFs.toDate().getTime();
  if (typeof maybeFs.seconds === "number") return maybeFs.seconds * 1000;
  return 0;
}

function normalizeTokenSet(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3)
  );
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const w of a) {
    if (b.has(w)) inter++;
  }
  return inter / Math.max(1, a.size + b.size - inter);
}

function cleanWard(ward: unknown): string | null {
  const s = safeStr(ward);
  if (!s || s.toLowerCase() === "other" || SYNTHETIC_ADDRESS_RE.test(s)) return null;
  if (/^\d+$/.test(s)) return `Ward ${s}`;
  return s;
}

function cleanAddressForPrivacy(address: unknown): string | null {
  const s = safeStr(address);
  if (!s || SYNTHETIC_ADDRESS_RE.test(s)) return null;
  // Expose neighborhood/corridor only (strip leading house/door numbers)
  const firstSegment = s
    .split(",")[0]
    ?.replace(/^\d+[\w/-]*\s+/, "")
    .trim();
  if (!firstSegment || firstSegment.length < 4 || SYNTHETIC_ADDRESS_RE.test(firstSegment)) {
    return null;
  }
  return firstSegment;
}

function hasRealEvidenceAsset(c: Complaint): boolean {
  const url = safeStr(c.imageURLs?.[0]);
  const voice = safeStr(c.voiceURL);
  if (voice.length > 0) return true;
  if (!url) return false;
  if (url.startsWith("/category-art/")) return false;
  // /citizen/new previously injected /before-pothole.jpg on skip; only count demo-complaint-1/2/5 or real uploads
  if (DEFAULT_FALLBACK_PHOTO_ASSETS.has(url)) {
    const id = safeStr(c.id);
    return id.startsWith("demo-complaint-");
  }
  return true;
}

function deterministicHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function defaultAvatarForUid(uid: string): string {
  const idx = deterministicHash(uid) % GAME_AVATAR_IDS.length;
  return GAME_AVATAR_IDS[idx] || "game-avatar-01";
}

function buildPrivacySafeDisplayName(
  uid: string,
  primaryWards: string[],
  pref?: PublicProfilePreferences
): string {
  if (pref?.displayName && pref.displayName.trim().length >= 2) {
    return pref.displayName.trim();
  }
  if (uid === "demo_user_vizag" || uid === "demo_citizen") return "Demo Citizen";
  if (uid.startsWith("demo_citizen_")) {
    const suffix = uid.replace("demo_citizen_", "");
    return primaryWards[0] ? `Resident ${suffix} · Ward ${primaryWards[0]}` : `Resident ${suffix}`;
  }
  const tag = deterministicHash(uid).toString(36).toUpperCase().slice(0, 4);
  if (primaryWards[0]) return `${primaryWards[0]} Contributor #${tag}`;
  return `Civic Contributor #${tag}`;
}

export function evaluateCivicContributions(params: {
  complaints: Complaint[];
  aiAnalyses?: AIAnalysis[];
  votes?: VoteRecord[];
  userPrefsMap?: Record<string, PublicProfilePreferences>;
  scopeWard?: string | null;
  timeWindow?: "all" | "month" | "week";
  viewerUid?: string | null;
  nowMs?: number;
}) {
  const {
    complaints,
    aiAnalyses = [],
    votes = [],
    userPrefsMap = {},
    scopeWard = null,
    timeWindow = "all",
    viewerUid = null,
    nowMs = Date.now(),
  } = params;

  const normalizedScopeWard = scopeWard ? cleanWard(scopeWard) || scopeWard.trim() : null;

  const analysisByComplaint = new Map<string, AIAnalysis>();
  for (const a of aiAnalyses) {
    if (a.complaintId) analysisByComplaint.set(a.complaintId, a);
  }

  const votesByComplaint = new Map<string, Set<string>>();
  for (const v of votes) {
    if (!v.complaintId || !v.userId) continue;
    const set = votesByComplaint.get(v.complaintId) || new Set<string>();
    set.add(v.userId);
    votesByComplaint.set(v.complaintId, set);
  }

  // Time window cutoff
  const cutoffMs =
    timeWindow === "week"
      ? nowMs - 7 * 86400000
      : timeWindow === "month"
      ? nowMs - 30 * 86400000
      : 0;

  // Build index for cross-author independent corroboration (distinct author + same ward + same category)
  const wardCategoryAuthors = new Map<string, Set<string>>();
  for (const c of complaints) {
    if (c.status === "flagged") continue;
    const ward = cleanWard(c.location?.ward);
    if (!ward) continue;
    const author = safeStr(c.createdBy);
    if (!author || TEST_ACCOUNT_RE.test(author)) continue;
    const key = `${ward}::${c.category}`;
    const set = wardCategoryAuthors.get(key) || new Set<string>();
    set.add(author);
    wardCategoryAuthors.set(key, set);
  }

  // Group non-test complaints by author
  const availableWardsSet = new Set<string>();
  const complaintsByAuthor = new Map<string, Complaint[]>();

  for (const c of complaints) {
    const author = safeStr(c.createdBy);
    if (!author || TEST_ACCOUNT_RE.test(author)) continue;

    const ward = cleanWard(c.location?.ward);
    if (ward) availableWardsSet.add(ward);

    const createdMs = extractTimestampMs(c.createdAt) || nowMs;
    if (cutoffMs > 0 && createdMs < cutoffMs) continue;
    if (normalizedScopeWard && ward !== normalizedScopeWard) continue;

    const list = complaintsByAuthor.get(author) || [];
    list.push(c);
    complaintsByAuthor.set(author, list);
  }

  const contributors: ContributorSummary[] = [];
  const allTimelineEvents: CivicActivityEvent[] = [];
  const evaluatedByUser = new Map<string, EvaluatedComplaintResult[]>();

  for (const [uid, rawList] of complaintsByAuthor.entries()) {
    // Process chronologically so original submission gets credit and same-author repeats do not
    const sorted = [...rawList].sort(
      (a, b) => extractTimestampMs(a.createdAt) - extractTimestampMs(b.createdAt)
    );

    const seenByAuthor: Array<{
      category: ComplaintCategory;
      ward: string | null;
      tokens: Set<string>;
      ms: number;
    }> = [];

    const evaluatedList: EvaluatedComplaintResult[] = [];
    const totalDimensions: ContributionDimensions = {
      baseReports: 0,
      completeness: 0,
      supportingEvidence: 0,
      corroboration: 0,
      verifiedOutcomes: 0,
    };

    const wardCounts = new Map<string, number>();
    const catCounts = new Map<ComplaintCategory, number>();
    const distinctEligibleDays = new Set<string>();

    let eligibleReportsCount = 0;
    let duplicateOrIneligibleCount = 0;
    let resolvedReportsCount = 0;
    let evidenceReportsCount = 0;
    let corroboratedReportsCount = 0;
    let flaggedCount = 0;

    for (const c of sorted) {
      const id = safeStr(c.id || c.title);
      const title = safeStr(c.title);
      const desc = safeStr(c.description);
      const ward = cleanWard(c.location?.ward);
      const area = cleanAddressForPrivacy(c.location?.address);
      const createdMs = extractTimestampMs(c.createdAt) || nowMs;
      const createdIso = new Date(createdMs).toISOString();
      const updatedMs = extractTimestampMs(c.updatedAt) || createdMs;
      const updatedIso = new Date(updatedMs).toISOString();

      if (c.status === "flagged") {
        flaggedCount++;
      }

      const ai = analysisByComplaint.get(id);
      const titleTokens = normalizeTokenSet(`${title} ${desc}`);

      let duplicateReason: string | null = null;
      if (c.status === "flagged") {
        duplicateReason = "Flagged report excluded from contribution credit";
      } else if (ai?.duplicateOf) {
        duplicateReason = "Matched existing report (anti-duplicate protection)";
      } else if (title.length < 6 || desc.length < 12) {
        duplicateReason = "Insufficient detail for eligible contribution";
      } else {
        const repeat = seenByAuthor.find(
          (prev) =>
            prev.category === c.category &&
            (jaccardSimilarity(prev.tokens, titleTokens) >= 0.65 ||
              (ward !== null && prev.ward === ward && Math.abs(createdMs - prev.ms) < 86400000))
        );
        if (repeat) {
          duplicateReason = "Repeated same-category submission by same contributor";
        }
      }

      if (duplicateReason) {
        duplicateOrIneligibleCount++;
        evaluatedList.push({
          id,
          title,
          category: c.category,
          ward,
          status: c.status,
          createdAtMs: createdMs,
          createdAtIso: createdIso,
          updatedAtIso: updatedIso,
          eligible: false,
          duplicateReason,
          hasEvidence: false,
          isComplete: false,
          corroborated: false,
          dimensions: {
            baseReports: 0,
            completeness: 0,
            supportingEvidence: 0,
            corroboration: 0,
            verifiedOutcomes: 0,
          },
          totalPoints: 0,
        });
        continue;
      }

      seenByAuthor.push({ category: c.category, ward, tokens: titleTokens, ms: createdMs });
      eligibleReportsCount++;
      distinctEligibleDays.add(createdIso.slice(0, 10));
      if (ward) wardCounts.set(ward, (wardCounts.get(ward) || 0) + 1);
      catCounts.set(c.category, (catCounts.get(c.category) || 0) + 1);

      const isComplete = Boolean(ward && area && desc.length >= 30);
      const hasEvidence = hasRealEvidenceAsset(c);

      const voters = votesByComplaint.get(id);
      const nonAuthorVotes = voters
        ? Array.from(voters).filter((voterId) => voterId !== uid).length
        : 0;
      const wardAuthorsCount = ward
        ? (wardCategoryAuthors.get(`${ward}::${c.category}`)?.size || 0)
        : 0;
      const corroborated = nonAuthorVotes >= 1 || wardAuthorsCount >= 2;

      const dims: ContributionDimensions = {
        baseReports: SCORING_WEIGHTS.baseReport,
        completeness: isComplete ? SCORING_WEIGHTS.completeness : 0,
        supportingEvidence: hasEvidence ? SCORING_WEIGHTS.supportingEvidence : 0,
        corroboration: corroborated ? SCORING_WEIGHTS.corroboration : 0,
        verifiedOutcomes:
          c.status === "resolved"
            ? SCORING_WEIGHTS.resolvedOutcome
            : c.status === "under_review" || c.status === "assigned"
            ? SCORING_WEIGHTS.inProgressOutcome
            : 0,
      };

      const totalPoints =
        dims.baseReports +
        dims.completeness +
        dims.supportingEvidence +
        dims.corroboration +
        dims.verifiedOutcomes;

      totalDimensions.baseReports += dims.baseReports;
      totalDimensions.completeness += dims.completeness;
      totalDimensions.supportingEvidence += dims.supportingEvidence;
      totalDimensions.corroboration += dims.corroboration;
      totalDimensions.verifiedOutcomes += dims.verifiedOutcomes;

      if (hasEvidence) evidenceReportsCount++;
      if (corroborated) corroboratedReportsCount++;
      if (c.status === "resolved") resolvedReportsCount++;

      evaluatedList.push({
        id,
        title,
        category: c.category,
        ward,
        status: c.status,
        createdAtMs: createdMs,
        createdAtIso: createdIso,
        updatedAtIso: updatedIso,
        eligible: true,
        duplicateReason: null,
        hasEvidence,
        isComplete,
        corroborated,
        dimensions: dims,
        totalPoints,
      });
    }

    const totalScore =
      totalDimensions.baseReports +
      totalDimensions.completeness +
      totalDimensions.supportingEvidence +
      totalDimensions.corroboration +
      totalDimensions.verifiedOutcomes;

    const primaryWards = Array.from(wardCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([w]) => w);
    const topCategories = Array.from(catCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([cat]) => cat);

    const pref = userPrefsMap[uid];
    const displayName = buildPrivacySafeDisplayName(uid, primaryWards, pref);
    const avatarId = pref?.avatarId || defaultAvatarForUid(uid);
    const username = pref?.publicUsername ? pref.publicUsername.replace(/^@+/, "") : null;
    const isPublicProfile = pref?.isPublicProfile !== false;
    const showActivityPublic = pref?.showActivityPublic !== false;

    // Deterministic idempotent achievement evaluation
    const eligibleItems = evaluatedList.filter((e) => e.eligible);
    const earnedBadges: EarnedAchievement[] = [];

    const addBadge = (
      badgeId: AchievementId,
      qualifying: EvaluatedComplaintResult | undefined,
      reason: string
    ) => {
      const def = ACHIEVEMENT_BY_ID[badgeId];
      if (!def || !qualifying) return;
      earnedBadges.push({
        awardId: `${uid}::${badgeId}`,
        badgeId,
        uid,
        tier: def.tier,
        title: def.title,
        reason,
        earnedAt:
          badgeId === "resolution-supporter" ? qualifying.updatedAtIso : qualifying.createdAtIso,
        qualifyingComplaintId: qualifying.id,
        qualifyingComplaintTitle: qualifying.title,
      });
    };

    if (eligibleItems.length >= 1) {
      addBadge(
        "first-contribution",
        eligibleItems[0],
        `First eligible report submitted: "${eligibleItems[0].title}".`
      );
    }

    const evidenceItem = eligibleItems.find((e) => e.hasEvidence && e.isComplete);
    if (evidenceItem) {
      addBadge(
        "evidence-contributor",
        evidenceItem,
        `Provided supporting evidence with ward details for "${evidenceItem.title}".`
      );
    }

    const corrItem = eligibleItems.find((e) => e.corroborated);
    if (corrItem) {
      addBadge(
        "community-voice",
        corrItem,
        `Report corroborated independently across neighborhood activity: "${corrItem.title}".`
      );
    }

    if (eligibleItems.length >= 3 || distinctEligibleDays.size >= 2) {
      const target = eligibleItems[Math.min(2, eligibleItems.length - 1)];
      addBadge(
        "persistent-contributor",
        target,
        `Sustained ${eligibleItems.length} non-duplicate eligible contributions across ${distinctEligibleDays.size} day(s).`
      );
    }

    const resolvedItem = eligibleItems.find((e) => e.status === "resolved");
    if (resolvedItem) {
      addBadge(
        "resolution-supporter",
        resolvedItem,
        `Submission reached Verified Resolved status: "${resolvedItem.title}".`
      );
    }

    if (catCounts.size >= 2 && totalScore >= 75) {
      addBadge(
        "community-guardian",
        eligibleItems[eligibleItems.length - 1],
        `Contributed reliably across ${catCounts.size} civic categories (${totalScore} pts).`
      );
    }

    const avgQuality =
      eligibleItems.length > 0 ? totalScore / eligibleItems.length : 0;
    if (eligibleItems.length >= 3 && flaggedCount === 0 && avgQuality >= 20) {
      addBadge(
        "trusted-reporter",
        eligibleItems[eligibleItems.length - 1],
        `Maintained zero flagged reports with ${Math.round(avgQuality)} avg quality points per submission.`
      );
    }

    if (
      totalScore >= 150 &&
      resolvedItem &&
      (evidenceItem || corrItem)
    ) {
      addBadge(
        "civic-champion",
        resolvedItem,
        `Reached ${totalScore} quality-weighted civic points with verified community impact.`
      );
    }

    const highestBadgeId = getHighestAchievementId(earnedBadges.map((b) => b.badgeId));

    const summary: ContributorSummary = {
      uid,
      rank: 0,
      displayName,
      username,
      avatarId,
      level: getContributorLevel(totalScore),
      score: totalScore,
      dimensions: totalDimensions,
      earnedBadges,
      highestBadgeId,
      eligibleReportsCount,
      duplicateOrIneligibleCount,
      resolvedReportsCount,
      evidenceReportsCount,
      corroboratedReportsCount,
      primaryWards,
      topCategories,
      isPublicProfile,
      showActivityPublic,
      isCurrentUser: viewerUid ? uid === viewerUid : false,
    };

    contributors.push(summary);
    evaluatedByUser.set(uid, evaluatedList);

    // Derive genuine real activity events for this contributor
    if (showActivityPublic || uid === viewerUid) {
      for (const item of eligibleItems) {
        allTimelineEvents.push({
          id: `evt-submit-${item.id}`,
          type: "report_submitted",
          actorId: uid,
          actorName: displayName,
          actorAvatarId: avatarId,
          actorHandle: username,
          ward: item.ward,
          category: item.category,
          status: item.status,
          title: item.title,
          summary: `Submitted ${item.category} report${item.ward ? ` in Ward ${item.ward}` : ""}.`,
          complaintId: item.id,
          badgeId: null,
          timestamp: item.createdAtIso,
        });

        if (item.hasEvidence) {
          allTimelineEvents.push({
            id: `evt-evidence-${item.id}`,
            type: "evidence_added",
            actorId: uid,
            actorName: displayName,
            actorAvatarId: avatarId,
            actorHandle: username,
            ward: item.ward,
            category: item.category,
            status: item.status,
            title: item.title,
            summary: `Attached supporting evidence for "${item.title}".`,
            complaintId: item.id,
            badgeId: null,
            timestamp: item.createdAtIso,
          });
        }

        if (item.corroborated) {
          allTimelineEvents.push({
            id: `evt-corroborated-${item.id}`,
            type: "corroboration_received",
            actorId: uid,
            actorName: displayName,
            actorAvatarId: avatarId,
            actorHandle: username,
            ward: item.ward,
            category: item.category,
            status: item.status,
            title: item.title,
            summary: `Received independent community corroboration on "${item.title}".`,
            complaintId: item.id,
            badgeId: null,
            timestamp: item.updatedAtIso,
          });
        }

        if (item.status === "resolved") {
          allTimelineEvents.push({
            id: `evt-resolved-${item.id}`,
            type: "resolution_confirmed",
            actorId: uid,
            actorName: displayName,
            actorAvatarId: avatarId,
            actorHandle: username,
            ward: item.ward,
            category: item.category,
            status: "resolved",
            title: item.title,
            summary: `Issue updated to Resolved by reviewing authorities.`,
            complaintId: item.id,
            badgeId: null,
            timestamp: item.updatedAtIso,
          });
        } else if (item.status === "under_review" || item.status === "assigned") {
          allTimelineEvents.push({
            id: `evt-progress-${item.id}`,
            type: "status_progressed",
            actorId: uid,
            actorName: displayName,
            actorAvatarId: avatarId,
            actorHandle: username,
            ward: item.ward,
            category: item.category,
            status: item.status,
            title: item.title,
            summary: `Report progressed to ${item.status.replace("_", " ")}.`,
            complaintId: item.id,
            badgeId: null,
            timestamp: item.updatedAtIso,
          });
        }
      }

      for (const badge of earnedBadges) {
        allTimelineEvents.push({
          id: `evt-award-${badge.awardId}`,
          type: "achievement_earned",
          actorId: uid,
          actorName: displayName,
          actorAvatarId: avatarId,
          actorHandle: username,
          ward: primaryWards[0] || null,
          category: null,
          status: null,
          title: badge.title,
          summary: badge.reason,
          complaintId: badge.qualifyingComplaintId,
          badgeId: badge.badgeId,
          timestamp: badge.earnedAt,
        });
      }
    }
  }

  // Filter strictly to eligible contributors and rank deterministically
  const publicContributors = contributors
    .filter((c) => c.eligibleReportsCount > 0 && (c.isPublicProfile || c.uid === viewerUid))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.resolvedReportsCount !== a.resolvedReportsCount) {
        return b.resolvedReportsCount - a.resolvedReportsCount;
      }
      if (b.evidenceReportsCount !== a.evidenceReportsCount) {
        return b.evidenceReportsCount - a.evidenceReportsCount;
      }
      return a.uid.localeCompare(b.uid);
    });

  publicContributors.forEach((c, idx) => {
    c.rank = idx + 1;
  });

  allTimelineEvents.sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));

  const availableWards = Array.from(availableWardsSet).sort((a, b) => {
    const na = Number(a);
    const nb = Number(b);
    if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
    return a.localeCompare(b);
  });

  return {
    ruleVersion: SCORING_RULE_VERSION,
    availableWards,
    contributors: publicContributors,
    topThree: publicContributors.slice(0, 3),
    rankedList: publicContributors.slice(3),
    currentUserSummary: viewerUid
      ? publicContributors.find((c) => c.uid === viewerUid) || null
      : null,
    recentActivity: allTimelineEvents.slice(0, 24),
    evaluatedByUser,
    catalogCount: ACHIEVEMENTS_CATALOG.length,
  };
}
