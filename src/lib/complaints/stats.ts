import { Complaint, ComplaintCategory, ComplaintSeverity } from "@/types";
import { isSyntheticTestUid } from "@/lib/recognition/userCounts";

export interface LivePlatformStats {
  totalRegistered: number;
  pendingCount: number;
  underReviewCount: number;
  activeOpenCount: number;
  resolvedCount: number;
  excludedCount: number;
  activeWardsCount: number;
  activeWards: string[];
  bySeverity: Record<ComplaintSeverity, number>;
  byCategory: Record<ComplaintCategory, number>;
}

const VALID_STATUSES = new Set([
  "reported",
  "under_review",
  "assigned",
  "resolved",
  "flagged",
]);

/**
 * Authoritative live-complaint eligibility rule:
 * - Excludes deleted/archived records
 * - Excludes flagged/invalid reports
 * - Excludes synthetic test accounts
 * - Optionally excludes demo-* records when live Firestore is active
 */
export function isEligibleLiveComplaint(
  complaint: Complaint,
  options?: { allowDemoIds?: boolean; excludeSyntheticAuthors?: boolean }
): boolean {
  if (!complaint || typeof complaint !== "object") return false;
  if (complaint.archived === true || Boolean(complaint.deletedAt)) return false;

  const status = String(complaint.status || "").toLowerCase();
  if (!VALID_STATUSES.has(status) || status === "flagged") return false;

  const id = String(complaint.id || "").trim();
  if (!id) return false;
  if (!options?.allowDemoIds && id.startsWith("demo-")) return false;

  const authorUid = String(complaint.createdBy || "").trim();
  if (options?.excludeSyntheticAuthors && isSyntheticTestUid(authorUid)) return false;
  if (!options?.allowDemoIds && authorUid.startsWith("demo_")) return false;

  const title = String(complaint.title || "").trim();
  const desc = String(complaint.description || "").trim();
  if (title.length < 3 && desc.length < 5) return false;

  return true;
}

/**
 * Deduplicates complaints by Firestore document ID and preserves chronological order.
 */
export function deduplicateComplaints(complaints: Complaint[]): Complaint[] {
  const byId = new Map<string, Complaint>();
  for (const item of Array.isArray(complaints) ? complaints : []) {
    const id = String(item?.id || "").trim();
    if (!id) continue;
    if (!byId.has(id)) {
      byId.set(id, item);
    }
  }
  return Array.from(byId.values());
}

/**
 * Computes consistent, authoritative dashboard/homepage metrics strictly from valid records.
 */
export function computeLivePlatformStats(
  complaints: Complaint[],
  options?: { allowDemoIds?: boolean; excludeSyntheticAuthors?: boolean }
): {
  scopedComplaints: Complaint[];
  stats: LivePlatformStats;
} {
  const deduped = deduplicateComplaints(complaints);
  const scopedComplaints = deduped.filter((c) => isEligibleLiveComplaint(c, options));
  const excludedCount = deduped.length - scopedComplaints.length;

  let pendingCount = 0;
  let underReviewCount = 0;
  let resolvedCount = 0;

  const wards = new Set<string>();
  const bySeverity: Record<ComplaintSeverity, number> = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
  };
  const byCategory: Record<ComplaintCategory, number> = {
    roads: 0,
    water: 0,
    health: 0,
    sanitation: 0,
    safety: 0,
    electricity: 0,
    other: 0,
  };

  for (const c of scopedComplaints) {
    if (c.status === "resolved") {
      resolvedCount += 1;
    } else if (c.status === "under_review" || c.status === "assigned") {
      underReviewCount += 1;
    } else {
      pendingCount += 1;
    }

    const ward = String(c.location?.ward || "").trim();
    if (ward && ward.toLowerCase() !== "other" && ward.toLowerCase() !== "general") {
      wards.add(ward);
    }

    const sev = c.severity in bySeverity ? c.severity : "medium";
    bySeverity[sev] += 1;

    const cat = c.category in byCategory ? c.category : "other";
    byCategory[cat] += 1;
  }

  return {
    scopedComplaints,
    stats: {
      totalRegistered: scopedComplaints.length,
      pendingCount,
      underReviewCount,
      activeOpenCount: pendingCount + underReviewCount,
      resolvedCount,
      excludedCount,
      activeWardsCount: wards.size,
      activeWards: Array.from(wards),
      bySeverity,
      byCategory,
    },
  };
}
