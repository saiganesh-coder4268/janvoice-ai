import { NextResponse } from "next/server";
import { ACHIEVEMENTS_CATALOG } from "@/lib/recognition/badges";
import { evaluateCivicContributions } from "@/lib/recognition/engine";
import {
  fetchAuthenticatedUserDoc,
  fetchServerRecognitionInputs,
  patchAuthenticatedUserDoc,
  resolveVerifiedCaller,
} from "@/lib/recognition/serverData";
import { PublicProfilePreferences, RecognitionProfileResponse } from "@/lib/recognition/types";
import { GAME_AVATAR_IDS } from "@/components/profile/GameAvatar";
import { Complaint } from "@/types";

const VALID_AVATARS = new Set<string>(GAME_AVATAR_IDS);

async function handleProfileRead(
  req: Request,
  requestedUid: string | null,
  demoUid: string | null,
  demoComplaints: Complaint[] = []
) {
  try {
    const caller = await resolveVerifiedCaller(req, demoUid);
    const targetUid = requestedUid || caller?.uid || "demo_user_vizag";
    const isOwnProfile = Boolean(caller && caller.uid === targetUid);
    const allowSandboxMerge = Boolean(caller?.isDemoCaller && isOwnProfile);

    const [{ complaints, aiAnalyses, votes, dataSource }, callerDoc] =
      await Promise.all([
        fetchServerRecognitionInputs(
          allowSandboxMerge ? demoComplaints : [],
          allowSandboxMerge
        ),
        isOwnProfile && caller?.idToken
          ? fetchAuthenticatedUserDoc(caller.uid, caller.idToken)
          : Promise.resolve(null),
      ]);

    const userPrefsMap: Record<string, PublicProfilePreferences> = {};
    if (isOwnProfile && callerDoc) {
      userPrefsMap[targetUid] = {
        displayName: callerDoc.displayName || caller?.displayName,
        publicUsername: callerDoc.publicUsername,
        avatarId: callerDoc.avatarId,
        isPublicProfile: callerDoc.isPublicProfile,
        showActivityPublic: callerDoc.showActivityPublic,
      };
    }

    const evaluation = evaluateCivicContributions({
      complaints,
      aiAnalyses,
      votes,
      userPrefsMap,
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
      earnedPoints: r.totalPoints,
      hasEvidence: r.hasEvidence,
      corroborated: r.corroborated,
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
    searchParams.get("uid"),
    searchParams.get("demoUid"),
    []
  );
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    uid?: string;
    demoUid?: string;
    demoComplaints?: Complaint[];
  };
  return handleProfileRead(
    req,
    typeof body.uid === "string" ? body.uid : null,
    typeof body.demoUid === "string" ? body.demoUid : null,
    Array.isArray(body.demoComplaints) ? body.demoComplaints : []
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
