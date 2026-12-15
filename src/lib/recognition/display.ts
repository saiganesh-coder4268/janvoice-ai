import { GAME_AVATAR_IDS } from "@/components/profile/GameAvatar";
import { TranslationDictionary } from "@/lib/i18n/types";
import { CivicActivityEvent, ContributorSummary } from "./types";

function deterministicAvatarHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function defaultAvatarForUid(uid: string): string {
  const cleanUid = String(uid || "").trim();
  if (!cleanUid) return GAME_AVATAR_IDS[0] || "game-avatar-01";
  const idx = deterministicAvatarHash(cleanUid) % GAME_AVATAR_IDS.length;
  return GAME_AVATAR_IDS[idx] || "game-avatar-01";
}

export function extractWardShortBadge(ward?: string | null): string | null {
  if (!ward || /^other$/i.test(ward) || /^unknown$/i.test(ward)) {
    return null;
  }
  const numMatch = ward.match(/\d+/);
  if (numMatch) return `W${numMatch[0]}`;
  const stripped = ward.replace(/^ward\s+/i, "").trim();
  return stripped ? stripped.slice(0, 4).toUpperCase() : null;
}

export function extractInitials(name: string): string {
  const words = name
    .replace(/[^a-zA-Z\u0900-\u097F\u0C00-\u0C7F0-9\s]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "C";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

export function formatContributorDisplayName(
  contributor: Pick<
    ContributorSummary,
    "displayName" | "isPrivateContributor" | "hasPublicProfile" | "primaryWards"
  >,
  recognitionDict: TranslationDictionary["recognition"]
): string {
  if (contributor.isPrivateContributor) {
    return recognitionDict.privateContributor;
  }
  if (!contributor.hasPublicProfile) {
    const primaryWard = contributor.primaryWards?.[0];
    if (
      primaryWard &&
      !/^other$/i.test(primaryWard) &&
      !/^unknown$/i.test(primaryWard)
    ) {
      const wardLabel = /^ward\s+/i.test(primaryWard)
        ? primaryWard
        : `Ward ${primaryWard}`;
      return `${recognitionDict.neighbourLabel} · ${wardLabel}`;
    }
    return recognitionDict.contributorFallback;
  }
  return contributor.displayName || recognitionDict.contributorFallback;
}

export function formatActivityActorName(
  event: Pick<
    CivicActivityEvent,
    "actorName" | "actorIsPrivate" | "actorHasPublicProfile" | "actorWard" | "ward"
  >,
  recognitionDict: TranslationDictionary["recognition"]
): string {
  if (event.actorIsPrivate) {
    return recognitionDict.privateContributor;
  }
  if (!event.actorHasPublicProfile) {
    const w = event.actorWard || event.ward;
    if (w && !/^other$/i.test(w) && !/^unknown$/i.test(w)) {
      const wardLabel = /^ward\s+/i.test(w) ? w : `Ward ${w}`;
      return `${recognitionDict.neighbourLabel} · ${wardLabel}`;
    }
    return recognitionDict.contributorFallback;
  }
  return event.actorName || recognitionDict.contributorFallback;
}
