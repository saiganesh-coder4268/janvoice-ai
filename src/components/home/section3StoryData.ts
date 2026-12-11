import { Complaint, ComplaintCategory, ComplaintSeverity, ComplaintStatus } from "@/types";

export interface RankedQueueRow {
  id: string;
  title: string;
  category: ComplaintCategory;
  severity: ComplaintSeverity;
  priorityScore: number | null;
  ward: string | null;
  address: string | null;
  status: ComplaintStatus;
  isPrimary?: boolean;
  relationNote?: string;
}

export interface Section3StoryData {
  mode: "live" | "example";
  footnoteIsExample: boolean;
  aggregateStats: {
    totalCount: number;
    resolvedCount: number;
  } | null;
  primary: {
    id: string;
    refCode: string;
    teTranscript: string;
    originalWording: string;
    translatedSummary: string;
    hasNativeTelugu: boolean;
    category: ComplaintCategory;
    severity: ComplaintSeverity;
    priorityScore: number | null;
    ward: string | null;
    locationLabel: string;
    status: ComplaintStatus;
    citizenPhotoUrl: string | null;
  };
  rankedList: RankedQueueRow[];
  lifecycleMaxIndex: number; // 0: reported, 1: under_review, 2: assigned, 3: resolved
  resolutionMessage: string;
}

const TELUGU_SCRIPT_RE = /[\u0C00-\u0C7F]/;
const UNCLEAN_TEXT_RE = /\b(rediculously|munsipal|soo+\s+bad|test|dummy|asdf)\b/i;

const STATIC_ASSETS = new Set<string>([
  "/before-pothole.jpg",
  "/after-pothole.jpg",
  "/before-garbage.jpg",
  "/after-garbage.jpg",
  "/before.jpg.jpg",
  "/after.png",
]);

function safeText(val: unknown): string {
  if (typeof val === "string") return val.trim();
  if (val == null) return "";
  return String(val).trim();
}

function getStatusStepIndex(status: ComplaintStatus): number {
  switch (status) {
    case "resolved":
      return 3;
    case "assigned":
      return 2;
    case "under_review":
      return 1;
    default:
      return 0;
  }
}

function cleanWard(ward: unknown): string | null {
  const raw = safeText(ward);
  if (!raw || raw.toLowerCase() === "other" || /unknown|auto/i.test(raw)) return null;
  return raw;
}

function cleanLocation(address: unknown, ward: unknown): string {
  const w = cleanWard(ward);
  const addrParts = safeText(address)
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length >= 3 && !/auto[- ]?detected|unknown|other/i.test(s));
  const area = addrParts[0] || "";
  if (w && area) return `Ward ${w} · ${area}`;
  if (w) return `Ward ${w}`;
  if (area) return area;
  return "Neighborhood corridor";
}

function hasGenuineCitizenPhoto(complaint: Complaint): string | null {
  const url = safeText(complaint.imageURLs?.[0]);
  if (!url) return null;
  if (STATIC_ASSETS.has(url) || url.startsWith("/category-art/")) return null;
  if (safeText(complaint.id).startsWith("demo-") || safeText(complaint.createdBy).startsWith("demo")) {
    return null;
  }
  return url;
}

/**
 * Deterministic selection for Section 03 ("One report, followed all the way"):
 * Inspects real records first for a complete, clean Telugu + resolved lifecycle.
 * Never mixes unresolved live complaints with invented resolution events;
 * falls back cleanly to a clearly footnoted illustrative example report.
 */
export function selectSection3Story(complaints: Complaint[]): Section3StoryData {
  const dedupedIds = new Set<string>();
  const validLive = (Array.isArray(complaints) ? complaints : []).filter((c) => {
    const id = safeText(c?.id);
    if (!id || dedupedIds.has(id)) return false;
    if (c.archived || c.deletedAt || c.status === "flagged") return false;
    const creator = safeText(c.createdBy);
    if (/^(smoke-test|test_user_\d+|dummy_user_\d+)$/i.test(creator)) return false;
    if (id.startsWith("demo-") || safeText(c.title).length < 8) return false;
    dedupedIds.add(id);
    return true;
  });

  const aggregateStats =
    validLive.length > 0
      ? {
          totalCount: validLive.length,
          resolvedCount: validLive.filter((c) => c.status === "resolved").length,
        }
      : null;

  // Deterministic live candidate search: requires genuine Telugu script, clean copy,
  // valid category & priority score, valid location, and genuinely reached Resolved status.
  const sortedCandidates = [...validLive].sort((a, b) => {
    const scoreDiff = (Number(b.priorityScore) || 0) - (Number(a.priorityScore) || 0);
    if (scoreDiff !== 0) return scoreDiff;
    return safeText(a.id).localeCompare(safeText(b.id));
  });

  const completeLiveMatch = sortedCandidates.find((c) => {
    const desc = safeText(c.description);
    const title = safeText(c.title);
    if (UNCLEAN_TEXT_RE.test(desc) || UNCLEAN_TEXT_RE.test(title)) return false;
    const hasTelugu = TELUGU_SCRIPT_RE.test(desc) || TELUGU_SCRIPT_RE.test(title);
    const hasWard = cleanWard(c.location?.ward) !== null;
    const hasScore = Number(c.priorityScore) > 0;
    const isResolved = c.status === "resolved";
    return hasTelugu && hasWard && hasScore && isResolved;
  });

  if (completeLiveMatch) {
    const id = safeText(completeLiveMatch.id);
    const ward = cleanWard(completeLiveMatch.location?.ward);
    const sameCategoryOrWard = sortedCandidates
      .filter((other) => safeText(other.id) !== id && !UNCLEAN_TEXT_RE.test(safeText(other.description)))
      .slice(0, 2);

    const rankedList: RankedQueueRow[] = [
      {
        id,
        title: safeText(completeLiveMatch.title),
        category: completeLiveMatch.category,
        severity: completeLiveMatch.severity,
        priorityScore: Number(completeLiveMatch.priorityScore) || null,
        ward,
        address: cleanLocation(completeLiveMatch.location?.address, ward),
        status: completeLiveMatch.status,
        isPrimary: true,
      },
      ...sameCategoryOrWard.map((item) => {
        const isRelated =
          item.category === completeLiveMatch.category ||
          (ward !== null && cleanWard(item.location?.ward) === ward);
        return {
          id: safeText(item.id),
          title: safeText(item.title),
          category: item.category,
          severity: item.severity,
          priorityScore: Number(item.priorityScore) || null,
          ward: cleanWard(item.location?.ward),
          address: cleanLocation(item.location?.address, item.location?.ward),
          status: item.status,
          relationNote: isRelated ? "potentialMatch" : undefined,
        };
      }),
    ];

    return {
      mode: "live",
      footnoteIsExample: false,
      aggregateStats,
      primary: {
        id,
        refCode: `#JV-${id.slice(0, 6).toUpperCase()}`,
        teTranscript: safeText(completeLiveMatch.description),
        originalWording: safeText(completeLiveMatch.description),
        translatedSummary: safeText(completeLiveMatch.translatedText || completeLiveMatch.title),
        hasNativeTelugu: true,
        category: completeLiveMatch.category,
        severity: completeLiveMatch.severity,
        priorityScore: Number(completeLiveMatch.priorityScore) || null,
        ward,
        locationLabel: cleanLocation(completeLiveMatch.location?.address, ward),
        status: completeLiveMatch.status,
        citizenPhotoUrl: hasGenuineCitizenPhoto(completeLiveMatch),
      },
      rankedList,
      lifecycleMaxIndex: getStatusStepIndex(completeLiveMatch.status),
      resolutionMessage:
        "Status recorded as Resolved following authority review. Public tracking remains accessible in JanVoice.",
    };
  }

  // Cohesive, clearly footnoted illustrative example report (mode: "example")
  // Never combines an unresolved real citizen submission with an invented resolution.
  const exampleTe =
    "ప్రాథమిక పాఠశాల గేటు దగ్గర ఉదయం నుండి తాగునీటి పైపు పగిలి నీరు రోడ్డుపైకి వస్తోంది.";
  const exampleEn =
    "Main drinking water pipeline leaking near the primary school gate since morning.";

  return {
    mode: "example",
    footnoteIsExample: true,
    aggregateStats,
    primary: {
      id: "example-jv-104",
      refCode: "#JV-EX-104",
      teTranscript: exampleTe,
      originalWording: exampleTe,
      translatedSummary: exampleEn,
      hasNativeTelugu: true,
      category: "water",
      severity: "high",
      priorityScore: 84,
      ward: "18",
      locationLabel: "Ward 18 · School Gate Corridor",
      status: "resolved",
      citizenPhotoUrl: null,
    },
    rankedList: [
      {
        id: "example-jv-104",
        title: exampleEn,
        category: "water",
        severity: "high",
        priorityScore: 84,
        ward: "18",
        address: "Ward 18 · School Gate Corridor",
        status: "resolved",
        isPrimary: true,
        relationNote: "potentialMatch",
      },
      {
        id: "example-jv-108",
        title: "Low water pressure and valve seepage along adjacent school lane",
        category: "water",
        severity: "high",
        priorityScore: 76,
        ward: "18",
        address: "Ward 18 · East Feeder Lane",
        status: "under_review",
        relationNote: "potentialMatch",
      },
      {
        id: "example-jv-112",
        title: "Streetlights inactive along community junction crossing",
        category: "electricity",
        severity: "medium",
        priorityScore: 58,
        ward: "14",
        address: "Ward 14 · Station Approach",
        status: "reported",
      },
    ],
    lifecycleMaxIndex: 3,
    resolutionMessage:
      "Reviewing office marked this record Resolved after field inspection notice. Progress remains visible in the public record.",
  };
}
