import { NextResponse } from "next/server";
import { SCORING_WEIGHTS, evaluateCivicContributions } from "@/lib/recognition/engine";
import {
  fetchAccessibleUserPrefsWithDiagnostics,
  fetchServerRecognitionInputs,
  resolveVerifiedCaller,
} from "@/lib/recognition/serverData";
import { RecognitionLeaderboardResponse } from "@/lib/recognition/types";
import { Complaint } from "@/types";

export const dynamic = "force-dynamic";

async function handleLeaderboardRequest(params: {
  req: Request;
  scopeParam: string | null;
  wardParam: string | null;
  windowParam: string | null;
  viewerDemoUid: string | null;
  appliedAvatarId: string | null;
  demoName: string | null;
  demoComplaints?: Complaint[];
}) {
  try {
    const {
      req,
      scopeParam,
      wardParam,
      windowParam,
      viewerDemoUid,
      appliedAvatarId,
      demoName,
      demoComplaints = [],
    } = params;

    const timeWindow =
      windowParam === "week" || windowParam === "month" ? windowParam : "all";
    const scopeWard =
      scopeParam === "ward" && wardParam && wardParam !== "all" ? wardParam : null;

    const caller = await resolveVerifiedCaller(req, viewerDemoUid);
    const viewerUid = caller?.uid || null;
    const allowSandboxMerge = Boolean(caller?.isDemoCaller && demoComplaints.length > 0);

    const { complaints, aiAnalyses, votes, appreciations, dataSource } =
      await fetchServerRecognitionInputs(
        allowSandboxMerge ? demoComplaints : [],
        allowSandboxMerge
      );

    const effectiveSource = allowSandboxMerge && caller?.isDemoCaller ? "demo" : dataSource;

    const { userPrefsMap, publicProfilesBlocked } =
      await fetchAccessibleUserPrefsWithDiagnostics(complaints, caller, {
        avatarId: appliedAvatarId,
        displayName: demoName,
      });

    const result = evaluateCivicContributions({
      complaints,
      aiAnalyses,
      votes,
      appreciations,
      userPrefsMap,
      dataSource: effectiveSource,
      scopeWard,
      timeWindow,
      viewerUid,
    });

    const auditWithDiagnostics = publicProfilesBlocked
      ? {
          ...result.audit,
          publicProfilesBlocked: true,
          integrityIssues: Array.from(
            new Set([...(result.audit.integrityIssues || []), "publicProfiles_permission_denied"])
          ),
        }
      : result.audit;

    const payload: RecognitionLeaderboardResponse = {
      ruleVersion: result.ruleVersion,
      generatedAt: new Date().toISOString(),
      dataSource: effectiveSource,
      availableWards: result.availableWards,
      historicalRankingAvailable: false,
      topThree: result.topThree,
      rankedList: result.rankedList,
      allContributorsCount: result.contributors.length,
      currentUserSummary: result.currentUserSummary,
      recentActivity: result.recentActivity,
      audit: auditWithDiagnostics,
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

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  return handleLeaderboardRequest({
    req,
    scopeParam: searchParams.get("scope"),
    wardParam: searchParams.get("ward"),
    windowParam: searchParams.get("window"),
    viewerDemoUid: searchParams.get("demoUid"),
    appliedAvatarId: searchParams.get("avatarId"),
    demoName: searchParams.get("demoName"),
  });
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    scope?: string;
    ward?: string;
    window?: string;
    demoUid?: string;
    avatarId?: string;
    demoName?: string;
    demoComplaints?: Complaint[];
  };
  return handleLeaderboardRequest({
    req,
    scopeParam: typeof body.scope === "string" ? body.scope : null,
    wardParam: typeof body.ward === "string" ? body.ward : null,
    windowParam: typeof body.window === "string" ? body.window : null,
    viewerDemoUid: typeof body.demoUid === "string" ? body.demoUid : null,
    appliedAvatarId: typeof body.avatarId === "string" ? body.avatarId : null,
    demoName: typeof body.demoName === "string" ? body.demoName : null,
    demoComplaints: Array.isArray(body.demoComplaints) ? body.demoComplaints : [],
  });
}
