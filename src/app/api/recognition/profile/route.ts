import { NextResponse } from "next/server";
import { ACHIEVEMENTS_CATALOG } from "@/lib/recognition/badges";
import { evaluateCivicContributions } from "@/lib/recognition/engine";
import {
  fetchAccessibleUserPrefsMap,
  fetchAuthenticatedUserDoc,
  fetchServerRecognitionInputs,
  invalidateRecognitionServerCache,
  patchAuthenticatedUserDoc,
  resolveVerifiedCaller,
  syncPublicProfileDoc,
} from "@/lib/recognition/serverData";
import { RecognitionProfileResponse } from "@/lib/recognition/types";
import { GAME_AVATAR_IDS } from "@/components/profile/GameAvatar";
import { Complaint } from "@/types";

const VALID_AVATARS = new Set<string>(GAME_AVATAR_IDS);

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

    const payload: RecognitionProfileResponse = {
      ruleVersion: evaluation.ruleVersion,
      dataSource,
      contributor: isHiddenByPrivacy ? null : contributor,
      isOwnProfile,
      isHiddenByPrivacy,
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
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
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

    // Security check: explicitly reject attempts to tamper with server-calculated score or badges
    if (
      "contributionScore" in body ||
      "score" in body ||
      "earnedAchievementIds" in body ||
      "achievements" in body ||
      "rank" in body
    ) {
      return NextResponse.json(
        { error: "Contribution scores and achievements are server-computed and cannot be modified." },
        { status: 403 }
      );
    }

    const sanitizedUpdates: Record<string, unknown> = {};
    if (typeof body.displayName === "string") {
      const cleanName = body.displayName.trim().slice(0, 60);
      if (cleanName.length >= 2) sanitizedUpdates.name = cleanName;
    }
    if (typeof body.publicUsername === "string") {
      const cleanHandle = body.publicUsername
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_.-]/g, "")
        .slice(0, 28);
      sanitizedUpdates.publicUsername = cleanHandle;
    }
    if (typeof body.avatarId === "string" && VALID_AVATARS.has(body.avatarId)) {
      sanitizedUpdates.avatarId = body.avatarId;
    }
    if (typeof body.isPublicProfile === "boolean") {
      sanitizedUpdates.isPublicProfile = body.isPublicProfile;
    }
    if (typeof body.showActivityPublic === "boolean") {
      sanitizedUpdates.showActivityPublic = body.showActivityPublic;
    }

    const persisted = caller.idToken
      ? await patchAuthenticatedUserDoc(caller.uid, caller.idToken, sanitizedUpdates)
      : false;
    if (caller.idToken) {
      const existing = await fetchAuthenticatedUserDoc(caller.uid, caller.idToken);
      await syncPublicProfileDoc(caller.uid, caller.idToken, {
        displayName:
          (typeof sanitizedUpdates.name === "string"
            ? sanitizedUpdates.name
            : existing?.displayName) || caller.displayName,
        publicUsername:
          typeof sanitizedUpdates.publicUsername === "string"
            ? sanitizedUpdates.publicUsername
            : existing?.publicUsername,
        avatarId:
          typeof sanitizedUpdates.avatarId === "string"
            ? sanitizedUpdates.avatarId
            : existing?.avatarId,
        isPublicProfile:
          typeof sanitizedUpdates.isPublicProfile === "boolean"
            ? sanitizedUpdates.isPublicProfile
            : existing?.isPublicProfile,
        showActivityPublic:
          typeof sanitizedUpdates.showActivityPublic === "boolean"
            ? sanitizedUpdates.showActivityPublic
            : existing?.showActivityPublic,
      }).catch(() => {});
    }
    invalidateRecognitionServerCache(caller.uid);

    return NextResponse.json({
      ok: true,
      uid: caller.uid,
      updated: sanitizedUpdates,
      persistedToFirestore: persisted,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Update failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
