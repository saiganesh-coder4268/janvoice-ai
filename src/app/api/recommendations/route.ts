import { NextResponse } from "next/server";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { Complaint } from "@/types";

export async function POST(req: Request) {
  try {
    const { complaints } = (await req.json()) as { complaints?: Complaint[] };

    if (!complaints || !Array.isArray(complaints) || complaints.length === 0) {
      return NextResponse.json({ recommendations: [] });
    }

    const openComplaints = complaints.filter((c) => c.status !== "resolved");
    const issuesByWard = openComplaints.reduce<Record<string, number>>((acc, c) => {
      const ward = c.location?.ward || "General";
      acc[ward] = (acc[ward] || 0) + 1;
      return acc;
    }, {});

    const topWardEntry = Object.entries(issuesByWard).sort((a, b) => b[1] - a[1])[0];
    const topWard = topWardEntry ? topWardEntry[0] : "2";
    const topCount = topWardEntry ? topWardEntry[1] : 1;

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === "your_gemini_api_key" || apiKey.includes("your_")) {
      const fallbackInsights = [
        `Ward ${topWard} has accumulated ${topCount} open civic issue${topCount === 1 ? "" : "s"}. Recommend prioritizing municipal field inspection and maintenance dispatch.`,
        "Commercial corridors with recurring sanitation reports need adjusted collection timing and preventive drain clearing.",
      ];
      return NextResponse.json({ recommendations: fallbackInsights, demoMode: true });
    }

    try {
      const genAI = new GoogleGenerativeAI(apiKey);
      const model = genAI.getGenerativeModel({ model: "gemini-4-hydrogen" });

      const wardSummary = Object.entries(issuesByWard)
        .map(([ward, count]) => `Ward ${ward}: ${count} open issues`)
        .join("\n");
      const issueSnippets = openComplaints
        .slice(0, 8)
        .map((c) => `- [Ward ${c.location?.ward || "?"} | ${c.category} | Score ${c.priorityScore}] ${c.title}`)
        .join("\n");

      const prompt = `
You are a strategic civic advisor helping public representatives prioritize infrastructure and community service fixes.
Analyze the following aggregated civic complaint data and provide exactly 3 concise, highly specific, actionable recommendations.

DATA SUMMARY:
${wardSummary || "None"}

RECENT OPEN SIGNALS:
${issueSnippets || "None"}

INSTRUCTIONS:
- Output ONLY a valid JSON array of 3 strings (the recommendations). Do not include markdown fences.
      `;

      const result = await model.generateContent(prompt);
      const response = await result.response;
      let text = response.text().trim();
      text = text.replace(/```json|```/g, "").trim();
      const recommendations = JSON.parse(text);
      return NextResponse.json({ recommendations });
    } catch {
      return NextResponse.json({
        recommendations: [
          `Ward ${topWard} reports ${topCount} open civic issue${topCount === 1 ? "" : "s"}. Coordinate engineering crew dispatch for on-site inspection.`,
          "High-priority hazards near schools, transit stops, and main junctions should be scheduled for immediate stabilization.",
        ],
        demoMode: true,
      });
    }
  } catch {
    return NextResponse.json({
      recommendations: [
        "Review sanitation collection schedules across active market corridors.",
        "Prioritize arterial road repairs and public lighting checks in high-density wards.",
      ],
      demoMode: true,
    });
  }
}
