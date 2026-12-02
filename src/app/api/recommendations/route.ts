import { NextResponse } from 'next/server';
import { GoogleGenerativeAI } from '@google/generative-ai';

export async function POST(req: Request) {
  try {
    const { complaints } = await req.json();

    if (!complaints || !Array.isArray(complaints) || complaints.length === 0) {
      return NextResponse.json({ recommendations: [] });
    }

    const openComplaints = complaints.filter((c: any) => c.status !== 'resolved');
    const issuesByWard = openComplaints.reduce((acc: any, c: any) => {
      const ward = c.location?.ward || 'Unknown';
      acc[ward] = (acc[ward] || 0) + 1;
      return acc;
    }, {});

    const topWardEntry = Object.entries(issuesByWard).sort((a: any, b: any) => b[1] - a[1])[0];
    const topWard = topWardEntry ? topWardEntry[0] : "2";
    const topCount = topWardEntry ? topWardEntry[1] : 1;

    // Check Gemini API key
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === "your_gemini_api_key" || apiKey.includes("your_")) {
      // High-quality mock insights based on actual complaints in the system
      const fallbackInsights = [
        `Ward ${topWard} has accumulated ${topCount} open civic issues, primarily road safety hazards. Recommend emergency road maintenance sweep.`,
        "Sanitation bins in commercial corridors require updated contractor schedules to prevent recurring waste overflow.",
      ];
      return NextResponse.json({ recommendations: fallbackInsights, demoMode: true });
    }

    try {
      const genAI = new GoogleGenerativeAI(apiKey);
      const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

      const wardSummary = Object.entries(issuesByWard).map(([ward, count]) => `Ward ${ward}: ${count} open issues`).join('\n');
      const prompt = `
You are a strategic civic advisor to a Member of Parliament (MP) in Visakhapatnam, India.
Analyze the following aggregated civic complaint data and provide exactly 2 brief, highly-specific, and actionable strategic recommendations.

**DATA SUMMARY:**
Open Issues by Ward:
${wardSummary || "None"}

**INSTRUCTIONS:**
- Output the response ONLY as a valid JSON array of 2 strings (the recommendations). Do not use Markdown formatting or code blocks.
- Example: ["3 pothole reports clustered in Ward 2 requires immediate emergency dispatch.", "Ward 1 currently has sanitation delays; recommend auditing contractor."]
      `;

      const result = await model.generateContent(prompt);
      const response = await result.response;
      let text = response.text().trim();
      text = text.replace(/```json|```/g, '').trim();
      const recommendations = JSON.parse(text);
      return NextResponse.json({ recommendations });
    } catch {
      return NextResponse.json({
        recommendations: [
          `Ward ${topWard} reports ${topCount} open infrastructure issues. Recommend coordinating with GVMC engineering wing for on-site inspection.`,
          "Critical intersections near school zones require immediate pothole repairs and improved street lighting."
        ],
        demoMode: true
      });
    }

  } catch (error) {
    return NextResponse.json({
      recommendations: [
        "Audit garbage collection contractor schedules across Ward 1 and Ward 2.",
        "Deploy emergency road repair teams to Madhurawada main roads."
      ],
      demoMode: true
    });
  }
}
