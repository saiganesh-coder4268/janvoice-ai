import { NextResponse } from "next/server";
import { z } from "zod";
import {
  checkRateLimit,
  getClientIp,
  requireAuthenticatedCaller,
} from "@/lib/auth/serverAuth";
import { callGeminiStructuredJson } from "@/lib/gemini/client";
import { computeLivePlatformStats } from "@/lib/complaints/stats";
import { Complaint } from "@/types";

const RecommendationsOutputSchema = z.object({
  recommendations: z.array(z.string().min(10).max(240)).min(1).max(3),
});

export async function POST(req: Request) {
  const rl = checkRateLimit(`recommendations:${getClientIp(req)}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const rawBody = (await req.json().catch(() => ({}))) as {
    complaints?: Complaint[];
    demoUid?: string;
  };

  const { caller, errorResponse } = await requireAuthenticatedCaller(req, {
    allowedRoles: ["mp", "authority", "admin"],
    allowDemoMode: true,
    demoUidHint: rawBody.demoUid,
  });
  if (errorResponse || !caller) {
    return errorResponse!;
  }

  const rawComplaints = Array.isArray(rawBody.complaints) ? rawBody.complaints : [];
  const { scopedComplaints } = computeLivePlatformStats(rawComplaints, {
    allowDemoIds: caller.isDemoCaller,
  });

  if (scopedComplaints.length === 0) {
    return NextResponse.json({ recommendations: [], isFallback: false });
  }

  const openComplaints = scopedComplaints.filter((c) => c.status !== "resolved");
  const issuesByWard = openComplaints.reduce<Record<string, number>>((acc, c) => {
    const ward = c.location?.ward || "General";
    acc[ward] = (acc[ward] || 0) + 1;
    return acc;
  }, {});

  const topWardEntry = Object.entries(issuesByWard).sort((a, b) => b[1] - a[1])[0];
  const topWard = topWardEntry ? topWardEntry[0] : "active corridors";
  const topCount = topWardEntry ? topWardEntry[1] : openComplaints.length;

  const fallbackInsights =
    openComplaints.length > 0
      ? [
          `Ward ${topWard} currently has ${topCount} active unresolved civic report${
            topCount === 1 ? "" : "s"
          }. Prioritize field verification and crew dispatch.`,
          "Schedule targeted follow-ups on open high-priority road, water, and sanitation complaints before closing inspection cycles.",
        ]
      : [
          "All currently tracked civic complaints have reached resolved status. Review closed cases to confirm citizen resolution evidence.",
        ];

  try {
    const wardSummary = Object.entries(issuesByWard)
      .slice(0, 12)
      .map(([ward, count]) => `Ward ${ward}: ${count} open issues`)
      .join("\n");
    const issueSnippets = openComplaints
      .slice(0, 8)
      .map(
        (c) =>
          `- [Ward ${c.location?.ward || "?"} | ${c.category} | Score ${c.priorityScore}] ${String(
            c.title || ""
          ).slice(0, 120)}`
      )
      .join("\n");

    const prompt = `You are a strategic civic advisor helping public representatives prioritize infrastructure and civic service fixes.
Analyze ONLY the aggregated complaint data below and return 3 concise, grounded, actionable recommendations without inventing facts, dates, or partnerships.

DATA SUMMARY:
${wardSummary || "No open issues"}

RECENT OPEN SIGNALS:
${issueSnippets || "None"}`;

    const { data, modelUsed } = await callGeminiStructuredJson({
      prompt,
      schema: RecommendationsOutputSchema,
      jsonSchema: {
        type: "object",
        properties: {
          recommendations: {
            type: "array",
            items: { type: "string" },
            minItems: 1,
            maxItems: 3,
          },
        },
        required: ["recommendations"],
      },
    });

    return NextResponse.json({
      recommendations: data.recommendations,
      modelUsed,
      isFallback: false,
    });
  } catch {
    return NextResponse.json({
      recommendations: fallbackInsights,
      isFallback: true,
    });
  }
}
