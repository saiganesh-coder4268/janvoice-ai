import { Complaint } from "@/types";
import { deduplicateComplaints, isEligibleLiveComplaint } from "@/lib/complaints/stats";

export const SYNTHETIC_TEST_UID_RE = /^(smoke-test|test_user_\d+|dummy_user_\d+)$/i;

export function isSyntheticTestUid(uid: string): boolean {
  return SYNTHETIC_TEST_UID_RE.test(uid.trim());
}

export interface UserComplaintCounts {
  items: Complaint[];
  totalSubmitted: number;
  pendingCount: number;
  resolvedCount: number;
}

/**
 * Single canonical user complaint scoping helper shared by ProfileStats (drawer),
 * `/my-complaints`, and profile views so displayed counts match strictly 1:1.
 */
export function filterComplaintsForUser(
  complaints: Complaint[],
  uid: string | null | undefined,
  options?: { isDemoSession?: boolean }
): Complaint[] {
  if (!uid) {
    return [];
  }
  const isDemoUser = Boolean(options?.isDemoSession || uid.startsWith("demo_"));
  const deduped = deduplicateComplaints(complaints);
  return deduped.filter((c) => {
    if (!isEligibleLiveComplaint(c, { allowDemoIds: isDemoUser, excludeSyntheticAuthors: true })) {
      return false;
    }
    const creator = c.createdBy || "";
    if (creator === uid) return true;
    if (isDemoUser && uid === "demo_user_vizag" && creator === "demo_citizen") return true;
    return false;
  });
}

export function summarizeUserComplaints(
  complaints: Complaint[],
  uid: string | null | undefined,
  options?: { isDemoSession?: boolean }
): UserComplaintCounts {
  const items = filterComplaintsForUser(complaints, uid, options);
  const resolvedCount = items.filter((c) => c.status === "resolved").length;
  const pendingCount = items.length - resolvedCount;
  return {
    items,
    totalSubmitted: items.length,
    pendingCount,
    resolvedCount,
  };
}
