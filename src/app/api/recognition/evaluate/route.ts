import { NextResponse } from "next/server";
import { evaluateCivicContributions } from "@/lib/recognition/engine";
import { recordFirestoreNotification } from "@/lib/notifications/store";
import {
  fetchAuthenticatedUserDoc,
  fetchServerRecognitionInputs,
  invalidateRecognitionServerCache,
  patchAuthenticatedUserDoc,
  resolveProfileDisplayName,
  resolveVerifiedCaller,
} from "@/lib/recognition/serverData";
import { PublicProfilePreferences } from "@/lib/recognition/types";
import { Complaint } from "@/types";

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      action?: "evaluate" | "mark_presented";
      demoUid?: string;
      demoComplaints?: Complaint[];
      awardIds?: string[];
    };

    const caller = await resolveVerifiedCaller(req, body.demoUid);
    if (!caller) {
      return NextResponse.json(
        { error: "Authentication required to evaluate contributor achievements." },
        { status: 401 }
      );
    }

    const existingDoc = caller.idToken
      ? await fetchAuthenticatedUserDoc(caller.uid, caller.idToken)
      : null;

    if (body.action === "mark_presented") {
      const incoming = Array.isArray(body.awardIds)
        ? body.awardIds.filter((id) => typeof id === "string" && id.startsWith(`${caller.uid}::`))
        : [];
      if (caller.idToken && incoming.length > 0) {
        const merged = Array.from(
          new Set([...(existingDoc?.presentedAchievementIds || []), ...incoming])
        );
        await patchAuthenticatedUserDoc(caller.uid, caller.idToken, {
          presentedAchievementIds: merged,
        });
        invalidateRecognitionServerCache(caller.uid);
      }
      return NextResponse.json({ ok: true, markedIds: incoming });
    }

    // Server-side deterministic re-evaluation (explicitly ignores any client-submitted scores/badges)
    const { complaints, aiAnalyses, votes, appreciations, dataSource } =
      await fetchServerRecognitionInputs(
        caller.isDemoCaller && Array.isArray(body.demoComplaints)
          ? body.demoComplaints
          : [],
        caller.isDemoCaller
      );

    const userPrefsMap: Record<string, PublicProfilePreferences> = {};
    if (existingDoc || caller.email || caller.displayName || caller.providerDisplayName) {
      const resolved = resolveProfileDisplayName({
        publicName: existingDoc?.publicName,
        storedName: existingDoc?.displayName,
        email: caller.email,
        providerDisplayName: caller.providerDisplayName,
        authDisplayName: caller.displayName,
        firstLoggedName: existingDoc?.firstLoggedName,
      });
      userPrefsMap[caller.uid] = {
        displayName: resolved || undefined,
        publicName: resolved || undefined,
        displayMode: "full_name",
        profileSetup: "complete",
        avatarId: existingDoc?.avatarId,
        isPublicProfile: true,
        showActivityPublic: existingDoc?.showActivityPublic !== false,
      };
    }

    const evaluation = evaluateCivicContributions({
      complaints,
      aiAnalyses,
      votes,
      appreciations,
      userPrefsMap,
      dataSource,
      viewerUid: caller.uid,
    });

    const summary = evaluation.currentUserSummary;
    const earnedBadges = summary?.earnedBadges || [];
    const alreadyPresented = new Set(existingDoc?.presentedAchievementIds || []);
    const newlyAwardedForPresentation = earnedBadges.filter(
      (b) => !alreadyPresented.has(b.awardId)
    );

    if (caller.idToken && summary) {
      await Promise.allSettled(
        newlyAwardedForPresentation.map((badge) =>
          recordFirestoreNotification(
            {
              eventKey: `${caller.uid}__badge__${badge.badgeId}`,
              recipientUid: caller.uid,
              type: "achievement",
              title: `Medal unlocked: ${badge.title}`,
              message: badge.reason,
              badgeId: badge.badgeId,
              ...(badge.qualifyingComplaintId
                ? { complaintId: badge.qualifyingComplaintId }
                : {}),
            },
            caller.idToken
          )
        )
      );
      invalidateRecognitionServerCache(caller.uid);
    }

    return NextResponse.json({
      ruleVersion: evaluation.ruleVersion,
      dataSource,
      uid: caller.uid,
      score: summary?.score || 0,
      level: summary?.level || "New Contributor",
      rank: summary?.rank || null,
      earnedBadges,
      newlyAwardedForPresentation,
      presentedAchievementIds: existingDoc?.presentedAchievementIds || [],
      persistedToFirestore: Boolean(caller.idToken),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Evaluation failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
