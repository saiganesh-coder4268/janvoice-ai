import { AIAnalysis, Complaint, ComplaintCategory, ComplaintStatus } from "@/types";
import { GAME_AVATAR_IDS } from "@/components/profile/GameAvatar";
import { defaultAvatarForUid } from "./display";
import {
  ACHIEVEMENT_BY_ID,
  ACHIEVEMENTS_CATALOG,
  getContributorLevel,
  getHighestAchievementId,
} from "./badges";
import {
  AchievementId,
  CivicActivityEvent,
  CommunityDisplayMode,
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

const TEST_ACCOUNT_RE = /^(smoke-test|test_user_\d+|dummy_user_\d+)$/i;

function isDemoAccountUid(uid: string): boolean {
  return (
    uid === "demo_user_vizag" ||
    uid === "demo_mp_vizag" ||
    uid === "demo_citizen" ||
    uid.startsWith("demo_citizen_")
  );
}

export interface VoteRecord {
  complaintId: string;
  userId: string;
}

export interface AppreciationRecord {
  targetUid: string;
  fromUid: string;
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
  reasons: string[];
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
  if (
    voice.length > 0 &&
    voice !== "voice-memo-recorded" &&
    (voice.startsWith("/uploads/") || voice.startsWith("https://"))
  ) {
    return true;
  }
  if (!url) return false;
  if (url.startsWith("/category-art/")) return false;
  if (DEFAULT_FALLBACK_PHOTO_ASSETS.has(url)) {
    const id = safeStr(c.id);
    return id.startsWith("demo-complaint-");
  }
  return true;
}

function extractWardBadge(primaryWard?: string | null): string | null {
  if (!primaryWard || /^other$/i.test(primaryWard) || /^unknown$/i.test(primaryWard)) {
    return null;
  }
  const numMatch = primaryWard.match(/\d+/);
  if (numMatch) return `W${numMatch[0]}`;
  const clean = primaryWard.replace(/^ward\s+/i, "").trim();
  return clean ? clean.slice(0, 4).toUpperCase() : null;
}

function formatNeighbourLabel(primaryWard?: string | null): string {
  if (!primaryWard || /^other$/i.test(primaryWard) || /^unknown$/i.test(primaryWard)) {
    return "Contributor";
  }
  const wardText = /^ward\s+/i.test(primaryWard) ? primaryWard : `Ward ${primaryWard}`;
  return `Neighbour · ${wardText}`;
}

function isDisallowedPublicName(raw: string): boolean {
  const s = raw.trim();
  if (s.length < 2) return true;
  if (s.includes("@")) return true;
  if (/^\+?\d[\d\s-]{6,}$/.test(s)) return true;
  const lower = s.toLowerCase();
  return (
    lower === "citizen" ||
    lower === "anonymous contributor" ||
    lower === "private contributor"
  );
}

function sanitizeCleanHandle(raw?: string | null): string {
  const s = String(raw || "")
    .trim()
    .replace(/^@+/, "")
    .replace(/[^a-zA-Z0-9_.-]/g, "")
    .slice(0, 24);
  if (s.length < 2 || isDisallowedPublicName(s)) return "";
  return s.toLowerCase();
}

function resolveDisplayIdentity(
  uid: string,
  pref?: PublicProfilePreferences,
  primaryWard?: string | null
): {
  displayName: string;
  displayMode?: CommunityDisplayMode;
  isPrivateContributor: boolean;
  hasPublicProfile: boolean;
  isAnonymousFallback: boolean;
  isDemoContributor: boolean;
  resolvedFromHandleOnly?: boolean;
} {
  const isDemoAccount = isDemoAccountUid(uid);
  if (pref?.profileSetup === "pending") {
    return {
      displayName: formatNeighbourLabel(primaryWard),
      displayMode: undefined,
      isPrivateContributor: false,
      hasPublicProfile: false,
      isAnonymousFallback: true,
      isDemoContributor: isDemoAccount,
    };
  }
  const isExplicitPrivate =
    pref?.displayMode === "private" || pref?.isPublicProfile === false;
  if (isExplicitPrivate) {
    return {
      displayName: "Private contributor",
      displayMode: "private",
      isPrivateContributor: true,
      hasPublicProfile: false,
      isAnonymousFallback: false,
      isDemoContributor: isDemoAccount,
    };
  }

  const candidateName = String(pref?.publicName || pref?.displayName || "").trim();
  const hasVisibleName = !isDisallowedPublicName(candidateName);
  const cleanHandle = sanitizeCleanHandle(pref?.publicUsername);

  if (hasVisibleName) {
    return {
      displayName: candidateName,
      displayMode: pref?.displayMode || "full_name",
      isPrivateContributor: false,
      hasPublicProfile: true,
      isAnonymousFallback: false,
      isDemoContributor: isDemoAccount,
    };
  }

  if (cleanHandle) {
    return {
      displayName: `@${cleanHandle}`,
      displayMode: pref?.displayMode || "full_name",
      isPrivateContributor: false,
      hasPublicProfile: true,
      isAnonymousFallback: false,
      isDemoContributor: isDemoAccount,
      resolvedFromHandleOnly: true,
    };
  }

  if (uid === "demo_user_vizag" || uid === "demo_citizen") {
    return {
      displayName: "Demo Citizen",
      displayMode: "full_name",
      isPrivateContributor: false,
      hasPublicProfile: true,
      isAnonymousFallback: false,
      isDemoContributor: true,
    };
  }

  // Neutral ward fallback only when no public profile or safe author attribution exists
  return {
    displayName: formatNeighbourLabel(primaryWard),
    displayMode: undefined,
    isPrivateContributor: false,
    hasPublicProfile: false,
    isAnonymousFallback: true,
    isDemoContributor: isDemoAccount,
  };
}

export function evaluateCivicContributions(params: {
  complaints: Complaint[];
  aiAnalyses?: AIAnalysis[];
  votes?: VoteRecord[];
  appreciations?: AppreciationRecord[];
  userPrefsMap?: Record<string, PublicProfilePreferences>;
  dataSource?: "firestore" | "demo";
  scopeWard?: string | null;
  timeWindow?: "all" | "month" | "week";
  viewerUid?: string | null;
  nowMs?: number;
}) {
  const {
    complaints,
    aiAnalyses = [],
    votes = [],
    appreciations = [],
    userPrefsMap = {},
    dataSource = "demo",
    scopeWard = null,
    timeWindow = "all",
    viewerUid = null,
    nowMs = Date.now(),
  } = params;

  const appreciationsByTarget = new Map<string, Set<string>>();
  for (const app of appreciations) {
    if (!app.targetUid || !app.fromUid || app.targetUid === app.fromUid) continue;
    let set = appreciationsByTarget.get(app.targetUid);
    if (!set) {
      set = new Set<string>();
      appreciationsByTarget.set(app.targetUid, set);
    }
    set.add(app.fromUid);
  }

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
  const publicAttrByAuthor = new Map<
    string,
    { displayName?: string; avatarId?: string; publicUsername?: string }
  >();
  let excludedTestOrSynthetic = 0;
  let scopedComplaintsEvaluated = 0;

  for (const c of complaints) {
    let author = safeStr(c.createdBy);
    if (dataSource === "demo" && author === "demo_citizen") {
      author = "demo_user_vizag";
    }
    if (
      !author ||
      TEST_ACCOUNT_RE.test(author) ||
      (dataSource === "firestore" && isDemoAccountUid(author) && author !== viewerUid)
    ) {
      excludedTestOrSynthetic++;
      continue;
    }

    const existingAttr = publicAttrByAuthor.get(author) || {};
    if (c.authorName && c.authorName.trim().length >= 2) {
      existingAttr.displayName = c.authorName.trim();
    }
    if (c.authorAvatarId && c.authorAvatarId.startsWith("game-avatar-")) {
      existingAttr.avatarId = c.authorAvatarId;
    }
    if (c.authorPublicUsername && c.authorPublicUsername.trim().length >= 2) {
      existingAttr.publicUsername = c.authorPublicUsername.trim();
    }
    if (existingAttr.displayName || existingAttr.avatarId || existingAttr.publicUsername) {
      publicAttrByAuthor.set(author, existingAttr);
    }

    const ward = cleanWard(c.location?.ward);
    if (ward) availableWardsSet.add(ward);

    const createdMs = extractTimestampMs(c.createdAt) || nowMs;
    if (cutoffMs > 0 && createdMs < cutoffMs) continue;
    if (normalizedScopeWard && ward !== normalizedScopeWard) continue;

    scopedComplaintsEvaluated++;
    const list = complaintsByAuthor.get(author) || [];
    list.push(c);
    complaintsByAuthor.set(author, list);
  }

  // Include every registered user in `userPrefsMap` even if they have 0 complaints yet
  if (!normalizedScopeWard) {
    for (const uid of Object.keys(userPrefsMap)) {
      if (
        !uid ||
        TEST_ACCOUNT_RE.test(uid) ||
        (dataSource === "firestore" && isDemoAccountUid(uid) && uid !== viewerUid)
      ) {
        continue;
      }
      if (!complaintsByAuthor.has(uid)) {
        complaintsByAuthor.set(uid, []);
      }
    }
  }

  const contributors: ContributorSummary[] = [];
  const allTimelineEvents: CivicActivityEvent[] = [];
  const evaluatedByUser = new Map<string, EvaluatedComplaintResult[]>();
  let breakdownMismatchCount = 0;
  const integrityIssues: string[] = [];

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
          reasons: [],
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

      const reasons: string[] = ["Eligible civic report"];
      if (isComplete) reasons.push("Complete report");
      if (hasEvidence) reasons.push("Relevant evidence");
      if (corroborated) reasons.push("Independent corroboration");
      if (c.status === "resolved") reasons.push("Confirmed resolution contribution");
      else if (c.status === "under_review" || c.status === "assigned") reasons.push("Authority review update");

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
        reasons,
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

    const storedPref = userPrefsMap[uid];
    const complaintAttr = publicAttrByAuthor.get(uid);
    const storedIsPending = storedPref?.profileSetup === "pending";
    const storedIsPrivate =
      !storedIsPending &&
      (storedPref?.displayMode === "private" || storedPref?.isPublicProfile === false);
    const mergedPref: PublicProfilePreferences | undefined = storedIsPending
      ? {
          displayMode: storedPref?.displayMode || "private",
          profileSetup: "pending",
          isPublicProfile: false,
          showActivityPublic: false,
        }
      : storedIsPrivate
        ? {
            displayMode: "private",
            profileSetup: storedPref?.profileSetup || "complete",
            isPublicProfile: false,
            showActivityPublic: false,
          }
        : storedPref || complaintAttr
        ? {
            displayName: storedPref?.publicName || storedPref?.displayName || complaintAttr?.displayName,
            publicName: storedPref?.publicName,
            displayMode: storedPref?.displayMode,
            profileSetup: storedPref?.profileSetup,
            publicUsername: storedPref?.publicUsername || complaintAttr?.publicUsername,
            avatarId: storedPref?.avatarId || complaintAttr?.avatarId,
            isPublicProfile: storedPref?.isPublicProfile,
            showActivityPublic: storedPref?.showActivityPublic,
          }
        : undefined;
    const identity = resolveDisplayIdentity(uid, mergedPref, primaryWards[0] || null);
    const isPrivateContributor = identity.isPrivateContributor;
    const isPublicProfile = !isPrivateContributor;
    const showActivityPublic =
      !isPrivateContributor && mergedPref?.showActivityPublic !== false;
    const displayName = identity.displayName;
    const hasValidAppliedAvatar =
      !isPrivateContributor &&
      mergedPref?.avatarId &&
      GAME_AVATAR_IDS.includes(mergedPref.avatarId as (typeof GAME_AVATAR_IDS)[number]);
    // Every visible contributor resolves to their stored live avatar or deterministic UID avatar
    const avatarId = isPrivateContributor
      ? ""
      : hasValidAppliedAvatar
        ? (mergedPref!.avatarId as string)
        : defaultAvatarForUid(uid);
    const cleanHandle = sanitizeCleanHandle(mergedPref?.publicUsername);
    const username =
      !isPrivateContributor &&
      !identity.resolvedFromHandleOnly &&
      identity.hasPublicProfile &&
      cleanHandle.length >= 2
        ? `@${cleanHandle}`
        : null;
    const wardBadge = extractWardBadge(primaryWards[0] || null);

    const eligibleItems = evaluatedList.filter((e) => e.eligible);
    const firstReportMs =
      eligibleItems.length > 0
        ? Math.min(...eligibleItems.map((e) => e.createdAtMs || Number.MAX_SAFE_INTEGER))
        : Number.MAX_SAFE_INTEGER;

    // Server-side score breakdown invariant assertion: sum(dimensions) must equal score
    const verifiedDimensionSum =
      totalDimensions.baseReports +
      totalDimensions.completeness +
      totalDimensions.supportingEvidence +
      totalDimensions.corroboration +
      totalDimensions.verifiedOutcomes;
    if (verifiedDimensionSum !== totalScore) {
      const uidHint = uid.length > 10 ? `${uid.slice(0, 6)}...${uid.slice(-3)}` : uid;
      console.error(
        `[RecognitionIntegrity] Score breakdown mismatch for ${uidHint}: breakdown=${verifiedDimensionSum} !== score=${totalScore}`
      );
      breakdownMismatchCount += 1;
      integrityIssues.push(`breakdown_mismatch:${uidHint}`);
      continue;
    }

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

    const targetAppSet = appreciationsByTarget.get(uid);
    const summary: ContributorSummary = {
      uid,
      rank: 0,
      displayName,
      displayMode: identity.displayMode,
      isPrivateContributor,
      hasPublicProfile: identity.hasPublicProfile,
      wardBadge,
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
      firstReportMs,
      primaryWards,
      topCategories,
      isPublicProfile,
      showActivityPublic,
      isCurrentUser: viewerUid ? uid === viewerUid : false,
      isAnonymousFallback: identity.isAnonymousFallback,
      isDemoContributor: identity.isDemoContributor,
      appreciationCount: targetAppSet ? targetAppSet.size : 0,
      hasAppreciated: Boolean(viewerUid && targetAppSet?.has(viewerUid)),
    };

    contributors.push(summary);
    evaluatedByUser.set(uid, evaluatedList);

    // Emit ONE grouped primary milestone event per complaint (avoiding repetitive duplicate feed rows)
    if (showActivityPublic || uid === viewerUid) {
      for (const item of eligibleItems) {
        const evidenceNote = item.hasEvidence ? " · Evidence attached" : "";
        const wardNote = item.ward ? ` in ${item.ward}` : "";

        if (item.status === "resolved") {
          allTimelineEvents.push({
            id: `evt-milestone-${item.id}`,
            type: "resolution_confirmed",
            actorId: uid,
            actorName: displayName,
            actorIsPrivate: isPrivateContributor,
            actorHasPublicProfile: identity.hasPublicProfile,
            actorWard: primaryWards[0] || null,
            actorAvatarId: avatarId,
            actorHandle: username,
            ward: item.ward,
            category: item.category,
            status: "resolved",
            title: item.title,
            summary: `Verified resolved${wardNote}${evidenceNote}.`,
            complaintId: item.id,
            badgeId: null,
            timestamp: item.updatedAtIso,
          });
        } else if (item.status === "under_review" || item.status === "assigned") {
          allTimelineEvents.push({
            id: `evt-milestone-${item.id}`,
            type: "status_progressed",
            actorId: uid,
            actorName: displayName,
            actorIsPrivate: isPrivateContributor,
            actorHasPublicProfile: identity.hasPublicProfile,
            actorWard: primaryWards[0] || null,
            actorAvatarId: avatarId,
            actorHandle: username,
            ward: item.ward,
            category: item.category,
            status: item.status,
            title: item.title,
            summary: `Moved to ${item.status.replace("_", " ")}${wardNote}${evidenceNote}.`,
            complaintId: item.id,
            badgeId: null,
            timestamp: item.updatedAtIso,
          });
        } else if (item.corroborated) {
          allTimelineEvents.push({
            id: `evt-milestone-${item.id}`,
            type: "corroboration_received",
            actorId: uid,
            actorName: displayName,
            actorIsPrivate: isPrivateContributor,
            actorHasPublicProfile: identity.hasPublicProfile,
            actorWard: primaryWards[0] || null,
            actorAvatarId: avatarId,
            actorHandle: username,
            ward: item.ward,
            category: item.category,
            status: item.status,
            title: item.title,
            summary: `Corroborated by community${wardNote}${evidenceNote}.`,
            complaintId: item.id,
            badgeId: null,
            timestamp: item.updatedAtIso,
          });
        } else if (item.hasEvidence) {
          allTimelineEvents.push({
            id: `evt-milestone-${item.id}`,
            type: "evidence_added",
            actorId: uid,
            actorName: displayName,
            actorIsPrivate: isPrivateContributor,
            actorHasPublicProfile: identity.hasPublicProfile,
            actorWard: primaryWards[0] || null,
            actorAvatarId: avatarId,
            actorHandle: username,
            ward: item.ward,
            category: item.category,
            status: item.status,
            title: item.title,
            summary: `Submitted ${item.category} report with photo/voice evidence${wardNote}.`,
            complaintId: item.id,
            badgeId: null,
            timestamp: item.createdAtIso,
          });
        } else {
          allTimelineEvents.push({
            id: `evt-milestone-${item.id}`,
            type: "report_submitted",
            actorId: uid,
            actorName: displayName,
            actorIsPrivate: isPrivateContributor,
            actorHasPublicProfile: identity.hasPublicProfile,
            actorWard: primaryWards[0] || null,
            actorAvatarId: avatarId,
            actorHandle: username,
            ward: item.ward,
            category: item.category,
            status: item.status,
            title: item.title,
            summary: `Submitted ${item.category} report${wardNote}.`,
            complaintId: item.id,
            badgeId: null,
            timestamp: item.createdAtIso,
          });
        }
      }

      // Include most recent earned badge per contributor in public stream so badges feel special without flooding
      const newestBadge = earnedBadges[earnedBadges.length - 1];
      if (newestBadge) {
        allTimelineEvents.push({
          id: `evt-award-${newestBadge.awardId}`,
          type: "achievement_earned",
          actorId: uid,
          actorName: displayName,
          actorIsPrivate: isPrivateContributor,
          actorHasPublicProfile: identity.hasPublicProfile,
          actorWard: primaryWards[0] || null,
          actorAvatarId: avatarId,
          actorHandle: username,
          ward: primaryWards[0] || null,
          category: null,
          status: null,
          title: `${newestBadge.title} Medal`,
          summary: newestBadge.reason,
          complaintId: newestBadge.qualifyingComplaintId,
          badgeId: newestBadge.badgeId,
          timestamp: newestBadge.earnedAt,
        });
      }
    }
  }

  // Include all eligible reporters plus all registered platform members (`userPrefsMap`),
  // ordered by points desc -> resolved count desc -> earliest report asc -> name asc
  const publicContributors = contributors
    .filter((c) => c.eligibleReportsCount > 0 || Boolean(userPrefsMap[c.uid]))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.resolvedReportsCount !== a.resolvedReportsCount) {
        return b.resolvedReportsCount - a.resolvedReportsCount;
      }
      const aFirst = a.firstReportMs ?? Number.MAX_SAFE_INTEGER;
      const bFirst = b.firstReportMs ?? Number.MAX_SAFE_INTEGER;
      if (aFirst !== bFirst) {
        return aFirst - bFirst;
      }
      const byName = a.displayName.localeCompare(b.displayName);
      if (byName !== 0) return byName;
      return a.uid.localeCompare(b.uid);
    });

  let activeRank = 1;
  const rankCounts = new Map<number, number>();
  publicContributors.forEach((c, idx) => {
    if (idx > 0) {
      const prev = publicContributors[idx - 1];
      const exactTie =
        prev.score === c.score &&
        prev.resolvedReportsCount === c.resolvedReportsCount &&
        (prev.firstReportMs ?? Number.MAX_SAFE_INTEGER) ===
          (c.firstReportMs ?? Number.MAX_SAFE_INTEGER);
      if (!exactTie) {
        activeRank = idx + 1;
      }
    }
    c.rank = activeRank;
    rankCounts.set(activeRank, (rankCounts.get(activeRank) || 0) + 1);
  });
  publicContributors.forEach((c) => {
    c.isTiedRank = (rankCounts.get(c.rank) || 0) > 1;
  });

  allTimelineEvents.sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));

  const availableWards = Array.from(availableWardsSet).sort((a, b) => {
    const na = Number(a);
    const nb = Number(b);
    if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
    return a.localeCompare(b);
  });

  const hiddenPrivateContributors = contributors.filter(
    (c) => c.eligibleReportsCount > 0 && c.isPrivateContributor
  ).length;

  const excludedDuplicateOrIncomplete = contributors.reduce(
    (sum, c) => sum + c.duplicateOrIneligibleCount,
    0
  );
  const eligibleComplaints = publicContributors.reduce(
    (sum, c) => sum + c.eligibleReportsCount,
    0
  );
  const resolvedEligibleComplaints = publicContributors.reduce(
    (sum, c) => sum + c.resolvedReportsCount,
    0
  );
  const evidenceBackedComplaints = publicContributors.reduce(
    (sum, c) => sum + c.evidenceReportsCount,
    0
  );
  const totalAwardedPoints = publicContributors.reduce((sum, c) => sum + c.score, 0);

  return {
    ruleVersion: SCORING_RULE_VERSION,
    availableWards,
    contributors: publicContributors,
    topThree: publicContributors.slice(0, 3),
    rankedList: publicContributors.slice(3),
    currentUserSummary: viewerUid
      ? publicContributors.find((c) => c.uid === viewerUid) || null
      : null,
    recentActivity: allTimelineEvents.slice(0, 12),
    evaluatedByUser,
    catalogCount: ACHIEVEMENTS_CATALOG.length,
    audit: {
      totalRawRecords: complaints.length,
      excludedTestOrSynthetic,
      scopedComplaintsEvaluated,
      eligibleComplaints,
      excludedDuplicateOrIncomplete,
      resolvedEligibleComplaints,
      evidenceBackedComplaints,
      totalAwardedPoints,
      hiddenPrivateContributors,
      breakdownMismatchCount,
      integrityIssues,
    },
  };
}
