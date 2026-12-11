import { INITIAL_DEMO_COMPLAINTS, isDemoMode } from "@/lib/demo/demoData";
import { deduplicateComplaints, isEligibleLiveComplaint } from "@/lib/complaints/stats";
import { Complaint, ComplaintCategory } from "@/types";

export interface ResolvedCardMedia {
  src: string;
  isCitizenSubmitted: boolean;
  isRemote: boolean;
  isFallbackCategoryArt: boolean;
}

export interface CuratedHomepageComplaint {
  complaint: Complaint;
  id: string;
  cleanTitle: string;
  cleanLocality: string | null;
  media: ResolvedCardMedia;
}

const ILLUSTRATIVE_STATIC_PATHS = new Set<string>([
  "/before-pothole.jpg",
  "/after-pothole.jpg",
  "/before-garbage.jpg",
  "/after-garbage.jpg",
  "/before.jpg.jpg",
  "/after.png",
]);

const CATEGORY_PHOTO_POOLS: Record<ComplaintCategory, string[]> = {
  roads: ["/category-art/roads.jpg", "/before-pothole.jpg"],
  sanitation: ["/category-art/sanitation.jpg", "/before-garbage.jpg", "/after-garbage.jpg"],
  water: ["/category-art/water.jpg"],
  electricity: ["/category-art/electricity.jpg"],
  health: ["/category-art/health.jpg"],
  safety: ["/category-art/safety.jpg"],
  other: ["/category-art/other.jpg"],
};

const DEBUG_OR_SPAM_PATTERN =
  /(\b(test|testing|asdf|qwerty|dummy|lorem ipsum|sample text|foo|bar)\b|soo+\s+ridiculously|!{3,}|\?\?\?)/i;

const JUNK_LOCATION_PATTERN =
  /^(auto[- ]?detected.*|current location|unknown|n\/a|none|null|undefined|other|select ward|pin location.*)$/i;

function safeStr(value: unknown): string {
  if (typeof value === "string") return value;
  if (value == null) return "";
  return String(value);
}

function normalizeSlug(text: unknown): string {
  return safeStr(text)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Exclude unreviewed test dumps, internal debug strings, and excessively informal
 * seed fragments from homepage presentation without touching the underlying database.
 */
export function isPresentableHomepageComplaint(c: Complaint): boolean {
  const title = safeStr(c?.title).trim();
  const desc = safeStr(c?.description).trim();
  if (title.length < 8) return false;
  if (DEBUG_OR_SPAM_PATTERN.test(title) || DEBUG_OR_SPAM_PATTERN.test(desc)) {
    return false;
  }
  return true;
}

/**
 * Cleanly format locality for editorial presentation; return null when only
 * synthetic/auto-detected placeholder text is available (never fabricate a place).
 */
export function formatCuratedLocality(
  address: unknown,
  ward: unknown,
  wardLabel: string
): string | null {
  const rawWard = safeStr(ward).trim();
  const hasRealWard =
    rawWard.length > 0 &&
    rawWard.toLowerCase() !== "other" &&
    !JUNK_LOCATION_PATTERN.test(rawWard);
  const wardText = hasRealWard ? `${safeStr(wardLabel).trim()} ${rawWard}` : "";

  const segments = safeStr(address)
    .split(",")
    .map((s) => s.replace(/^\d+[\w/-]*\s+/, "").trim())
    .filter((s) => s.length >= 3 && !JUNK_LOCATION_PATTERN.test(s) && !/^ward\s+\d+$/i.test(s));

  const cleanArea = segments[0] || "";

  if (wardText && cleanArea) return `${wardText} · ${cleanArea}`;
  if (wardText) return wardText;
  if (cleanArea) return cleanArea;
  return null;
}

export function cleanEditorialTitle(raw: unknown): string {
  const trimmed = safeStr(raw).replace(/\s+/g, " ").trim();
  if (!trimmed) return "";
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

function isStaticOrSeedImageUrl(url: string): boolean {
  return (
    ILLUSTRATIVE_STATIC_PATHS.has(url) ||
    url.startsWith("/category-art/")
  );
}

/**
 * Strict 3-tier media assignment per complaint:
 * 1. Genuine citizen upload from complaint.imageURLs[0] (never substitute it).
 * 2. Matching category documentary photography (also replaces /citizen/new default
 *    pothole asset when attached to unrelated non-road categories).
 * 3. Deterministic category fallback on broken image error.
 */
export function resolveComplaintCardMedia(
  complaint: Complaint,
  brokenUrls: Record<string, boolean>,
  preferredPoolIndex = 0
): ResolvedCardMedia {
  const id = safeStr(complaint.id || complaint.title);
  const category = (safeStr(complaint.category) as ComplaintCategory) || "other";
  const rawUrl = safeStr(complaint.imageURLs?.[0]).trim();
  const createdBy = safeStr(complaint.createdBy);
  const isDemoRecord =
    id.startsWith("demo-") ||
    createdBy.startsWith("demo");

  const isFailed = Boolean(brokenUrls[id]);

  // Tier 1: Authentic citizen upload (not demo seed, not static placeholder path)
  if (
    rawUrl &&
    !isFailed &&
    !isDemoRecord &&
    !isStaticOrSeedImageUrl(rawUrl)
  ) {
    return {
      src: rawUrl,
      isCitizenSubmitted: true,
      isRemote: /^https?:\/\//i.test(rawUrl),
      isFallbackCategoryArt: false,
    };
  }

  // Known illustrative seed images when matched cleanly to their category
  if (rawUrl && !isFailed && ILLUSTRATIVE_STATIC_PATHS.has(rawUrl)) {
    const isPotholeAsset =
      rawUrl === "/before-pothole.jpg" ||
      rawUrl === "/after-pothole.jpg" ||
      rawUrl === "/before.jpg.jpg";
    const isGarbageAsset =
      rawUrl === "/before-garbage.jpg" || rawUrl === "/after-garbage.jpg";

    const matchesRoads = isPotholeAsset && category === "roads";
    const matchesSanitation = isGarbageAsset && category === "sanitation";

    if (matchesRoads || matchesSanitation) {
      return {
        src: rawUrl,
        isCitizenSubmitted: false,
        isRemote: false,
        isFallbackCategoryArt: false,
      };
    }
  }

  // Tier 2 / 3: Curated documentary category photography (deterministic)
  const pool = CATEGORY_PHOTO_POOLS[category] || CATEGORY_PHOTO_POOLS.other;
  const fallbackSrc = pool[preferredPoolIndex % pool.length] || "/category-art/other.jpg";

  return {
    src: fallbackSrc,
    isCitizenSubmitted: false,
    isRemote: false,
    isFallbackCategoryArt: true,
  };
}

/**
 * Curate, deduplicate, resolve imagery, and interleave homepage spotlight records
 * so every visible card is legible, credible, and avoids adjacent duplicate photography.
 */
export function curateHomepageComplaints(
  complaints: Complaint[],
  selectedCategory: string,
  wardLabel: string,
  brokenUrls: Record<string, boolean>
): CuratedHomepageComplaint[] {
  const allowDemo = isDemoMode();
  const presentableLive = deduplicateComplaints(
    Array.isArray(complaints) ? complaints : []
  ).filter(
    (c) =>
      isEligibleLiveComplaint(c, { allowDemoIds: allowDemo }) &&
      isPresentableHomepageComplaint(c)
  );

  // Only include illustrative demo items when explicitly running in Demo Mode
  const mergedSource =
    allowDemo && presentableLive.length < 5
      ? [...presentableLive, ...INITIAL_DEMO_COMPLAINTS]
      : presentableLive;

  const bySlug = new Map<string, Complaint>();
  for (const item of mergedSource) {
    const slug = normalizeSlug(item.title);
    if (!slug) continue;
    const existing = bySlug.get(slug);
    if (!existing) {
      bySlug.set(slug, item);
      continue;
    }
    const itemUrl = safeStr(item.imageURLs?.[0]).trim();
    const existingUrl = safeStr(existing.imageURLs?.[0]).trim();
    const itemHasUpload = Boolean(itemUrl) && !isStaticOrSeedImageUrl(itemUrl);
    const existingHasUpload = Boolean(existingUrl) && !isStaticOrSeedImageUrl(existingUrl);
    if (itemHasUpload && !existingHasUpload) {
      bySlug.set(slug, item);
    }
  }

  let pool = Array.from(bySlug.values());
  if (selectedCategory !== "all") {
    pool = pool.filter((c) => c.category === selectedCategory);
  }

  // Sort deterministically: real citizen photo uploads first, then priority score, then ID
  pool.sort((a, b) => {
    const aMedia = resolveComplaintCardMedia(a, brokenUrls);
    const bMedia = resolveComplaintCardMedia(b, brokenUrls);
    if (aMedia.isCitizenSubmitted !== bMedia.isCitizenSubmitted) {
      return bMedia.isCitizenSubmitted ? 1 : -1;
    }
    const diff = (Number(b.priorityScore) || 0) - (Number(a.priorityScore) || 0);
    if (diff !== 0) return diff;
    return safeStr(a.id || a.title).localeCompare(safeStr(b.id || b.title));
  });

  // Track category-art indices so identical categories use distinct secondary shots when available
  const categoryFallbackCount = new Map<string, number>();
  const resolved: CuratedHomepageComplaint[] = [];
  const usedFallbackImages = new Set<string>();

  for (const item of pool) {
    const id = safeStr(item.id || item.title);
    const cat = (safeStr(item.category) as ComplaintCategory) || "other";
    const count = categoryFallbackCount.get(cat) || 0;
    const media = resolveComplaintCardMedia(item, brokenUrls, count);

    if (!media.isCitizenSubmitted) {
      // Avoid reusing the exact same illustrative stock image across homepage cards
      if (usedFallbackImages.has(media.src)) {
        const altPool = CATEGORY_PHOTO_POOLS[cat] || CATEGORY_PHOTO_POOLS.other;
        const alternative = altPool.find((candidate) => !usedFallbackImages.has(candidate));
        if (alternative) {
          media.src = alternative;
        } else if (selectedCategory === "all" && resolved.length >= 4) {
          continue;
        }
      }
      usedFallbackImages.add(media.src);
      categoryFallbackCount.set(cat, count + 1);
    }

    resolved.push({
      complaint: item,
      id,
      cleanTitle: cleanEditorialTitle(item.title),
      cleanLocality: formatCuratedLocality(
        item.location?.address,
        item.location?.ward,
        wardLabel
      ),
      media,
    });
  }

  // Interleave categories in "All" so no two cards within +/- 2 slots repeat a category or image
  if (selectedCategory !== "all" || resolved.length <= 2) {
    return resolved;
  }

  const ordered: CuratedHomepageComplaint[] = [];
  const remaining = [...resolved];
  while (remaining.length > 0) {
    const prev1 = ordered[ordered.length - 1];
    const prev2 = ordered[ordered.length - 2];

    let pickedIdx = remaining.findIndex(
      (candidate) =>
        candidate.complaint.category !== prev1?.complaint.category &&
        candidate.complaint.category !== prev2?.complaint.category &&
        candidate.media.src !== prev1?.media.src &&
        candidate.media.src !== prev2?.media.src
    );
    if (pickedIdx < 0) {
      pickedIdx = remaining.findIndex(
        (candidate) =>
          candidate.complaint.category !== prev1?.complaint.category &&
          candidate.media.src !== prev1?.media.src
      );
    }
    if (pickedIdx < 0) {
      pickedIdx = remaining.findIndex(
        (candidate) => candidate.media.src !== prev1?.media.src
      );
    }
    ordered.push(remaining.splice(pickedIdx >= 0 ? pickedIdx : 0, 1)[0]);
  }

  return ordered;
}
