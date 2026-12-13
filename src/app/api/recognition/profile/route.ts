import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit, getClientIp } from "@/lib/auth/serverAuth";
import { ACHIEVEMENTS_CATALOG } from "@/lib/recognition/badges";
import { evaluateCivicContributions } from "@/lib/recognition/engine";
import {
  computePublicNameForMode,
  fetchAccessibleUserPrefsMap,
  fetchAuthenticatedUserDoc,
  fetchServerRecognitionInputs,
  invalidateRecognitionServerCache,
  patchAuthenticatedUserDoc,
  resolveVerifiedCaller,
  SAFE_NICKNAME_RE,
  sanitizeDisplayText,
  syncPublicProfileDoc,
} from "@/lib/recognition/serverData";
import { CommunityDisplayMode, RecognitionProfileResponse } from "@/lib/recognition/types";
import { GAME_AVATAR_IDS } from "@/components/profile/GameAvatar";
import { Complaint } from "@/types";

const VALID_AVATARS = new Set<string>(GAME_AVATAR_IDS);

const profilePatchSchema = z
  .object({
    displayMode: z.enum(["full_name", "first_initial", "nickname", "private"]).optional(),
    publicName: z.string().max(64).optional(),
    nickname: z.string().max(64).optional(),
    displayName: z.string().max(64).optional(),
    profileSetup: z.enum(["complete", "pending"]).optional(),
    publicUsername: z.string().max(32).optional(),
    avatarId: z.string().max(48).optional(),
    isPublicProfile: z.boolean().optional(),
    showActivityPublic: z.boolean().optional(),
    demoUid: z.string().max(64).nullish(),
  })
  .strict();

async function handleProfileRead(
  req: Request,
  requestedUid: string | null,
  demoUid: string | null,
  demoComplaints: Complaint[] = [],
  appliedOverrides?: { avatarId?: string | null; displayName?: string | null }
) {
  try {
    const caller = await resolveVerifiedCaller(req, demoUid);
    const targetUid = requestedUid || caller?.uid || null;
    if (!targetUid) {
      return NextResponse.json(
        { error: "Sign in or specify a public contributor identifier." },
        { status: 400 }
      );
    }
    const isOwnProfile = Boolean(caller && caller.uid === targetUid);
    const allowSandboxMerge = Boolean(caller?.isDemoCaller && isOwnProfile);

    const { complaints, aiAnalyses, votes, appreciations, dataSource } =
      await fetchServerRecognitionInputs(
        allowSandboxMerge ? demoComplaints : [],
        allowSandboxMerge
      );

    const userPrefsMap = await fetchAccessibleUserPrefsMap(complaints, caller, appliedOverrides);
    if (!isOwnProfile && caller?.idToken && !userPrefsMap[targetUid]) {
      const targetDoc = await fetchAuthenticatedUserDoc(targetUid, caller.idToken);
      if (targetDoc) {
        userPrefsMap[targetUid] = {
          displayName: targetDoc.displayName,
          publicUsername: targetDoc.publicUsername,
          avatarId: targetDoc.avatarId,
          isPublicProfile: targetDoc.isPublicProfile,
          showActivityPublic: targetDoc.showActivityPublic,
        };
      }
    }

    const evaluation = evaluateCivicContributions({
      complaints,
      aiAnalyses,
      votes,
      appreciations,
      userPrefsMap,
      dataSource,
      viewerUid: caller?.uid || null,
    });

    const contributor =
      evaluation.contributors.find((c) => c.uid === targetUid) || null;

    const isHiddenByPrivacy =
      Boolean(contributor) && !contributor!.isPublicProfile && !isOwnProfile;

    const earnedBadges = contributor?.earnedBadges || [];
    const earnedSet = new Set(earnedBadges.map((b) => b.badgeId));
    const lockedBadges = ACHIEVEMENTS_CATALOG.filter((b) => !earnedSet.has(b.id));

    const timeline = evaluation.recentActivity.filter(
      (evt) => evt.actorId === targetUid
    );

    const evaluatedRaw = evaluation.evaluatedByUser.get(targetUid) || [];
    const evaluatedReports = evaluatedRaw.map((r) => ({
      id: r.id,
      title: r.title,
      category: r.category,
      ward: r.ward,
      status: r.status,
      createdAt: r.createdAtIso,
      eligible: r.eligible,
      duplicateReason: r.duplicateReason,
      dimensions: r.dimensions,
      earnedPoints: r.totalPoints,
      hasEvidence: r.hasEvidence,
      corroborated: r.corroborated,
      reasons: r.reasons || [],
    }));

    const callerPref = isOwnProfile ? userPrefsMap[targetUid] : undefined;
    const payload: RecognitionProfileResponse = {
      ruleVersion: evaluation.ruleVersion,
      dataSource,
      contributor: isHiddenByPrivacy ? null : contributor,
      isOwnProfile,
      isHiddenByPrivacy,
      profileSetup: isOwnProfile
        ? callerPref?.profileSetup || "pending"
        : contributor?.hasPublicProfile
        ? "complete"
        : "pending",
      displayMode: isOwnProfile ? callerPref?.displayMode || "private" : contributor?.displayMode,
      publicName: isOwnProfile ? callerPref?.publicName || "" : contributor?.displayName || "",
      earnedBadges: isHiddenByPrivacy ? [] : earnedBadges,
      lockedBadges: isHiddenByPrivacy ? ACHIEVEMENTS_CATALOG : lockedBadges,
      timeline: isHiddenByPrivacy ? [] : timeline,
      evaluatedReports: isHiddenByPrivacy ? [] : evaluatedReports,
    };

    return NextResponse.json(payload);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load profile";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  return handleProfileRead(
    req,
    searchParams.get("uid") || searchParams.get("contributor"),
    searchParams.get("demoUid"),
    [],
    {
      avatarId: searchParams.get("avatarId"),
      displayName: searchParams.get("demoName"),
    }
  );
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    uid?: string;
    demoUid?: string;
    demoComplaints?: Complaint[];
    avatarId?: string;
    demoName?: string;
  };
  return handleProfileRead(
    req,
    typeof body.uid === "string" ? body.uid : null,
    typeof body.demoUid === "string" ? body.demoUid : null,
    Array.isArray(body.demoComplaints) ? body.demoComplaints : [],
    {
      avatarId: typeof body.avatarId === "string" ? body.avatarId : null,
      displayName: typeof body.demoName === "string" ? body.demoName : null,
    }
  );
}

export async function PATCH(req: Request) {
  try {
    const rawBody = await req.json().catch(() => null);
    if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
      return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
    }
    const body = rawBody as Record<string, unknown>;

    const caller = await resolveVerifiedCaller(
      req,
      typeof body.demoUid === "string" ? body.demoUid : null
    );

    if (!caller) {
      return NextResponse.json(
        { error: "Authentication required to update contributor profile." },
        { status: 401 }
      );
    }

    const rl = checkRateLimit(`recognition-profile:${caller.uid}:${getClientIp(req)}`, 25, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many profile updates. Please wait a moment and retry." },
        {
          status: 429,
          headers: { "Retry-After": String(rl.retryAfterSec) },
        }
      );
    }

    // Security check: explicitly reject attempts to tamper with server-calculated score, badges, or PII fields
    if (
      "contributionScore" in body ||
      "score" in body ||
      "earnedAchievementIds" in body ||
      "achievements" in body ||
      "rank" in body ||
      "email" in body ||
      "phone" in body ||
      "phoneNumber" in body ||
      "role" in body
    ) {
      return NextResponse.json(
        { error: "Protected identity or score fields cannot be modified through profile preferences." },
        { status: 403 }
      );
    }

    const parsed = profilePatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid profile preferences payload." },
        { status: 400 }
      );
    }
    const input = parsed.data;
    const existing = caller.idToken
      ? await fetchAuthenticatedUserDoc(caller.uid, caller.idToken)
      : null;

    const sanitizedUpdates: Record<string, unknown> = {};
    if (typeof input.displayName === "string") {
      const cleanName = sanitizeDisplayText(input.displayName, 48);
      if (cleanName.length < 2) {
        return NextResponse.json(
          { error: "Display name must be at least 2 characters." },
          { status: 400 }
        );
      }
      sanitizedUpdates.name = cleanName;
    }

    if (typeof input.publicUsername === "string") {
      const cleanHandle = input.publicUsername
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_.-]/g, "")
        .slice(0, 24);
      sanitizedUpdates.publicUsername = cleanHandle;
    }

    if (typeof input.avatarId === "string") {
      if (!VALID_AVATARS.has(input.avatarId)) {
        return NextResponse.json({ error: "Invalid avatar identifier." }, { status: 400 });
      }
      sanitizedUpdates.avatarId = input.avatarId;
    }

    let nextMode: CommunityDisplayMode | undefined = input.displayMode;
    if (!nextMode && typeof input.isPublicProfile === "boolean") {
      nextMode = input.isPublicProfile
        ? existing?.displayMode && existing.displayMode !== "private"
          ? existing.displayMode
          : "full_name"
        : "private";
    }

    if (nextMode) {
      sanitizedUpdates.displayMode = nextMode;
      sanitizedUpdates.profileSetup = input.profileSetup || "complete";
      sanitizedUpdates.isPublicProfile = nextMode !== "private";

      if (nextMode === "nickname") {
        const rawNick = input.nickname ?? input.publicName ?? "";
        const sanitizedNick = sanitizeDisplayText(rawNick, 24);
        if (!SAFE_NICKNAME_RE.test(sanitizedNick)) {
          return NextResponse.json(
            {
              error:
                "Nickname must be 2-24 characters using only letters, numbers, spaces, dots, hyphens, or underscores.",
            },
            { status: 400 }
          );
        }
        sanitizedUpdates.publicName = sanitizedNick;
      } else if (nextMode === "private") {
        sanitizedUpdates.publicName = "";
        sanitizedUpdates.isPublicProfile = false;
      } else {
        const baseFullName =
          (typeof sanitizedUpdates.name === "string" ? sanitizedUpdates.name : existing?.displayName) ||
          caller.displayName ||
          "";
        const computed = computePublicNameForMode({
          displayMode: nextMode,
          fullName: baseFullName,
        });
        if (!computed || computed.length < 2) {
          return NextResponse.json(
            { error: "Please set a valid profile name or choose Nickname / Stay private." },
            { status: 400 }
          );
        }
        sanitizedUpdates.publicName = computed;
      }
    } else if (input.profileSetup) {
      sanitizedUpdates.profileSetup = input.profileSetup;
    }

    if (typeof input.showActivityPublic === "boolean") {
      sanitizedUpdates.showActivityPublic =
        sanitizedUpdates.displayMode === "private" ? false : input.showActivityPublic;
    }

    const persisted = caller.idToken
      ? await patchAuthenticatedUserDoc(caller.uid, caller.idToken, sanitizedUpdates)
      : false;

    const finalMode: CommunityDisplayMode =
      (sanitizedUpdates.displayMode as CommunityDisplayMode | undefined) ||
      existing?.displayMode ||
      "private";
    const finalSetup =
      (sanitizedUpdates.profileSetup as "complete" | "pending" | undefined) ||
      existing?.profileSetup ||
      "pending";
    const finalPublicName =
      typeof sanitizedUpdates.publicName === "string"
        ? sanitizedUpdates.publicName
        : existing?.publicName || "";
    const finalIsPublic =
      finalSetup === "complete" &&
      finalMode !== "private" &&
      sanitizedUpdates.isPublicProfile !== false;

    let publicDirectorySynced = true;
    if (caller.idToken) {
      publicDirectorySynced = await syncPublicProfileDoc(caller.uid, caller.idToken, {
        displayMode: finalMode,
        profileSetup: finalSetup,
        publicName: finalPublicName,
        displayName: finalPublicName,
        publicUsername:
          typeof sanitizedUpdates.publicUsername === "string"
            ? sanitizedUpdates.publicUsername
            : existing?.publicUsername,
        avatarId:
          typeof sanitizedUpdates.avatarId === "string"
            ? sanitizedUpdates.avatarId
            : existing?.avatarId,
        isPublicProfile: finalIsPublic,
        showActivityPublic:
          typeof sanitizedUpdates.showActivityPublic === "boolean"
            ? sanitizedUpdates.showActivityPublic
            : existing?.showActivityPublic,
      }).catch(() => false);
    }
    invalidateRecognitionServerCache(caller.uid);

    const publicSyncWarning =
      persisted && !publicDirectorySynced && !caller.isDemoCaller
        ? "Saved to your account, but Firestore rules for 'publicProfiles' blocked public directory sync (HTTP 403). Deploy firestore.rules in Firebase Console to publish contributor names on the community board."
        : null;

    return NextResponse.json({
      ok: true,
      uid: caller.uid,
      displayMode: finalMode,
      profileSetup: finalSetup,
      publicName: finalPublicName,
      updated: sanitizedUpdates,
      persistedToFirestore: persisted,
      publicDirectorySynced,
      ...(publicSyncWarning ? { publicSyncWarning } : {}),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Update failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
