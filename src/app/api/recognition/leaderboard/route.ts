import { NextResponse } from "next/server";
import { SCORING_WEIGHTS, evaluateCivicContributions } from "@/lib/recognition/engine";
import {
  fetchAccessibleUserPrefsMap,
  fetchServerRecognitionInputs,
  resolveVerifiedCaller,
} from "@/lib/recognition/serverData";
import { RecognitionLeaderboardResponse } from "@/lib/recognition/types";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const scopeParam = searchParams.get("scope");
    const wardParam = searchParams.get("ward");
    const windowParam = searchParams.get("window");
    const viewerDemoUid = searchParams.get("demoUid");
    const appliedAvatarId = searchParams.get("avatarId");
    const demoName = searchParams.get("demoName");

    const timeWindow =
      windowParam === "week" || windowParam === "month" ? windowParam : "all";
    const scopeWard =
      scopeParam === "ward" && wardParam && wardParam !== "all" ? wardParam : null;

    const caller = await resolveVerifiedCaller(req, viewerDemoUid);
    const viewerUid = caller?.uid || null;

    const { complaints, aiAnalyses, votes, dataSource } =
      await fetchServerRecognitionInputs();

    const userPrefsMap = await fetchAccessibleUserPrefsMap(complaints, caller, {
      avatarId: appliedAvatarId,
      displayName: demoName,
    });

    const result = evaluateCivicContributions({
      complaints,
      aiAnalyses,
      votes,
      userPrefsMap,
      scopeWard,
      timeWindow,
      viewerUid,
    });

    const payload: RecognitionLeaderboardResponse = {
      ruleVersion: result.ruleVersion,
      generatedAt: new Date().toISOString(),
      dataSource,
      availableWards: result.availableWards,
      historicalRankingAvailable: false,
      topThree: result.topThree,
      rankedList: result.rankedList,
      allContributorsCount: result.contributors.length,
      currentUserSummary: result.currentUserSummary,
      recentActivity: result.recentActivity,
      scoringRulesSummary: {
        baseReport: SCORING_WEIGHTS.baseReport,
        completeness: SCORING_WEIGHTS.completeness,
        supportingEvidence: SCORING_WEIGHTS.supportingEvidence,
        corroboration: SCORING_WEIGHTS.corroboration,
        inProgressOutcome: SCORING_WEIGHTS.inProgressOutcome,
        resolvedOutcome: SCORING_WEIGHTS.resolvedOutcome,
      },
    };

    return NextResponse.json(payload);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to compute leaderboard";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
