import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit, getClientIp } from "@/lib/auth/serverAuth";
import { ACHIEVEMENTS_CATALOG } from "@/lib/recognition/badges";
import { defaultAvatarForUid } from "@/lib/recognition/display";
import { evaluateCivicContributions } from "@/lib/recognition/engine";
import {
  fetchAccessibleUserPrefsMap,
  fetchAuthenticatedUserDoc,
  fetchServerRecognitionInputs,
  invalidateRecognitionServerCache,
  patchAuthenticatedUserDoc,
  pickSafeAvatarId,
  resolveCanonicalFirstLoggedName,
  resolveVerifiedCaller,
  syncPublicProfileDoc,
} from "@/lib/recognition/serverData";
import { getFirestoreDoc } from "@/lib/firebase/restServer";
import { PublicProfilePreferences, RecognitionProfileResponse } from "@/lib/recognition/types";
import { GAME_AVATAR_IDS } from "@/components/profile/GameAvatar";
import { Complaint } from "@/types";

export const dynamic = "force-dynamic";

const VALID_AVATARS = new Set<string>(GAME_AVATAR_IDS);

const profilePatchSchema = z
  .object({
    avatarId: z.string().max(48).optional(),
    showActivityPublic: z.boolean().optional(),
    demoUid: z.string().max(64).nullish(),
  })
  .strict();

async function handleProfileRead(
  req: Request,
  requestedUid: string | null,
  demoUid: string | null,
  demoComplaints: Complaint[] = [],
  appliedOverrides?: { avatarId?: string | null; displayName?: string | null; healPublic?: boolean }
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

    // Non-own profiles must strictly resolve via publicProfiles only (never cross-read private users/{uid})
    const userPrefsMap = await fetchAccessibleUserPrefsMap(complaints, caller, appliedOverrides);
    const callerOwnDoc =
      isOwnProfile && caller?.idToken
        ? await fetchAuthenticatedUserDoc(caller.uid, caller.idToken)
        : null;

    const callerPref = isOwnProfile ? userPrefsMap[targetUid] : undefined;

    if (
      isOwnProfile &&
      caller?.idToken &&
      appliedOverrides?.healPublic &&
      callerOwnDoc
    ) {
      const existingPublic = await getFirestoreDoc<PublicProfilePreferences>(
        "publicProfiles",
        caller.uid,
        caller.idToken
      );
      const canonicalName = resolveCanonicalFirstLoggedName({
        firstLoggedName: callerOwnDoc.firstLoggedName,
        providerDisplayName: caller.providerDisplayName,
        storedName: callerOwnDoc.displayName,
        authDisplayName: caller.displayName,
      });
      const overrideAvatarId =
        appliedOverrides?.avatarId && VALID_AVATARS.has(appliedOverrides.avatarId)
          ? appliedOverrides.avatarId
          : undefined;
      const healAvatarId =
        pickSafeAvatarId(callerOwnDoc.avatarId) ||
        pickSafeAvatarId(existingPublic?.avatarId) ||
        overrideAvatarId ||
        defaultAvatarForUid(caller.uid);

      const userNeedsReset =
        (Boolean(canonicalName) && callerOwnDoc.displayName !== canonicalName) ||
        (Boolean(canonicalName) && callerOwnDoc.publicName !== canonicalName) ||
        callerOwnDoc.displayMode !== "full_name" ||
        callerOwnDoc.profileSetup !== "complete" ||
        Boolean(callerOwnDoc.publicUsername) ||
        callerOwnDoc.isPublicProfile === false ||
        pickSafeAvatarId(callerOwnDoc.avatarId) !== healAvatarId;

      if (userNeedsReset) {
        await patchAuthenticatedUserDoc(caller.uid, caller.idToken, {
          ...(canonicalName
            ? {
                name: canonicalName,
                publicName: canonicalName,
              }
            : {}),
          displayMode: "full_name",
          profileSetup: "complete",
          publicUsername: "",
          isPublicProfile: true,
          showActivityPublic: callerOwnDoc.showActivityPublic !== false,
          avatarId: healAvatarId,
        }).catch(() => false);
      }

      const existingPublicName = existingPublic?.publicName || "";
      const needsPublicSync =
        !existingPublic ||
        existingPublic.displayMode !== "full_name" ||
        existingPublic.profileSetup !== "complete" ||
        existingPublic.isPublicProfile === false ||
        Boolean(existingPublic.publicUsername) ||
        (Boolean(canonicalName) &&
          (existingPublicName !== canonicalName ||
            existingPublic.displayName !== canonicalName)) ||
        pickSafeAvatarId(existingPublic.avatarId) !== healAvatarId;

      if (needsPublicSync) {
        await syncPublicProfileDoc(caller.uid, caller.idToken, {
          displayMode: "full_name",
          profileSetup: "complete",
          publicName: canonicalName,
          displayName: canonicalName,
          publicUsername: "",
          avatarId: healAvatarId,
          isPublicProfile: true,
          showActivityPublic: callerOwnDoc.showActivityPublic !== false,
        }).catch(() => false);
        invalidateRecognitionServerCache(caller.uid);
      }

      userPrefsMap[caller.uid] = {
        ...userPrefsMap[caller.uid],
        displayName: canonicalName || undefined,
        publicName: canonicalName || undefined,
        displayMode: "full_name",
        profileSetup: "complete",
        publicUsername: undefined,
        avatarId: healAvatarId,
        isPublicProfile: true,
        showActivityPublic: callerOwnDoc.showActivityPublic !== false,
      };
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

    const canonicalOwnName = isOwnProfile
      ? resolveCanonicalFirstLoggedName({
          firstLoggedName: callerOwnDoc?.firstLoggedName,
          providerDisplayName: caller?.providerDisplayName,
          storedName: callerOwnDoc?.displayName,
          authDisplayName: caller?.displayName,
        })
      : "";

    const payload: RecognitionProfileResponse = {
      ruleVersion: evaluation.ruleVersion,
      dataSource,
      contributor,
      isOwnProfile,
      isHiddenByPrivacy: false,
      profileSetup: "complete",
      displayMode: "full_name",
      publicName: isOwnProfile
        ? canonicalOwnName || callerPref?.publicName || contributor?.displayName || ""
        : contributor?.displayName || "",
      earnedBadges,
      lockedBadges,
      timeline,
      evaluatedReports,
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
      healPublic: searchParams.get("healPublic") === "1",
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

    // Security & identity lock: reject score tampering, PII fields, AND post-login name/nickname/privacy overrides
    if (
      "contributionScore" in body ||
      "score" in body ||
      "earnedAchievementIds" in body ||
      "achievements" in body ||
      "rank" in body ||
      "email" in body ||
      "phone" in body ||
      "phoneNumber" in body ||
      "role" in body ||
      "displayName" in body ||
      "publicName" in body ||
      "nickname" in body ||
      "publicUsername" in body ||
      "displayMode" in body ||
      "isPublicProfile" in body ||
      "firstLoggedName" in body
    ) {
      return NextResponse.json(
        {
          error:
            "Public contributor names are locked to your first signed-in account name and cannot be changed.",
        },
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

    const canonicalName = resolveCanonicalFirstLoggedName({
      firstLoggedName: existing?.firstLoggedName,
      providerDisplayName: caller.providerDisplayName,
      storedName: existing?.displayName,
      authDisplayName: caller.displayName,
    });
    const nextAvatarId =
      typeof input.avatarId === "string"
        ? input.avatarId
        : pickSafeAvatarId(existing?.avatarId) || defaultAvatarForUid(caller.uid);

    if (typeof input.avatarId === "string" && !VALID_AVATARS.has(input.avatarId)) {
      return NextResponse.json({ error: "Invalid avatar identifier." }, { status: 400 });
    }

    const sanitizedUpdates: Record<string, unknown> = {
      ...(canonicalName
        ? {
            name: canonicalName,
            publicName: canonicalName,
          }
        : {}),
      displayMode: "full_name",
      profileSetup: "complete",
      publicUsername: "",
      isPublicProfile: true,
      avatarId: nextAvatarId,
      showActivityPublic:
        typeof input.showActivityPublic === "boolean"
          ? input.showActivityPublic
          : existing?.showActivityPublic !== false,
    };

    const persisted = caller.idToken
      ? await patchAuthenticatedUserDoc(caller.uid, caller.idToken, sanitizedUpdates)
      : false;

    let publicDirectorySynced = true;
    if (caller.idToken) {
      publicDirectorySynced = await syncPublicProfileDoc(caller.uid, caller.idToken, {
        displayMode: "full_name",
        profileSetup: "complete",
        publicName: canonicalName,
        displayName: canonicalName,
        publicUsername: "",
        avatarId: nextAvatarId,
        isPublicProfile: true,
        showActivityPublic:
          typeof input.showActivityPublic === "boolean"
            ? input.showActivityPublic
            : existing?.showActivityPublic !== false,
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
      displayName: canonicalName || existing?.displayName || "",
      displayMode: "full_name",
      profileSetup: "complete",
      publicName: canonicalName,
      publicUsername: "",
      avatarId: nextAvatarId,
      isPublicProfile: true,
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
