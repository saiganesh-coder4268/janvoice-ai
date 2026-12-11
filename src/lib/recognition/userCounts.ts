import { Complaint } from "@/types";

const SYNTHETIC_TEST_UID_RE = /^(smoke-test|test_user_\d+|dummy_user_\d+)$/i;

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
    return complaints.filter((c) => !SYNTHETIC_TEST_UID_RE.test(c.createdBy || ""));
  }
  const isDemoUser = options?.isDemoSession || uid.startsWith("demo_");
  return complaints.filter((c) => {
    const creator = c.createdBy || "";
    if (SYNTHETIC_TEST_UID_RE.test(creator)) return false;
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
