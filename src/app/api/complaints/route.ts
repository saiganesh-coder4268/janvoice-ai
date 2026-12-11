import { NextResponse } from "next/server";
import { collection, doc, setDoc, Timestamp } from "firebase/firestore";
import { db } from "@/lib/firebase/config";
import { Complaint } from "@/types";
import gvmcWards from "@/lib/data/gvmc-wards.json";
import { isDemoMode } from "@/lib/demo/demoData";

export const maxDuration = 60;

// Rule-based fallback classifier when Gemini API is unavailable or without key
function fallbackClassifier(description: string, ward: string) {
  const text = description.toLowerCase();
  let category: Complaint["category"] = "other";
  let severity: Complaint["severity"] = "medium";
  let priorityScore = 55;

  if (text.includes("pothole") || text.includes("road") || text.includes("crater") || text.includes("traffic") || text.includes("accident")) {
    category = "roads";
    severity = text.includes("deep") || text.includes("accident") || text.includes("massive") ? "high" : "medium";
    priorityScore = severity === "high" ? 85 : 65;
  } else if (text.includes("garbage") || text.includes("trash") || text.includes("waste") || text.includes("drain") || text.includes("smell") || text.includes("dump")) {
    category = "sanitation";
    severity = text.includes("overflow") || text.includes("days") ? "medium" : "low";
    priorityScore = severity === "medium" ? 65 : 45;
  } else if (text.includes("water") || text.includes("leak") || text.includes("pipe") || text.includes("gush") || text.includes("drinking")) {
    category = "water";
    severity = text.includes("drinking") || text.includes("major") || text.includes("gush") ? "critical" : "high";
    priorityScore = severity === "critical" ? 92 : 75;
  } else if (text.includes("light") || text.includes("dark") || text.includes("wire") || text.includes("power") || text.includes("pole")) {
    category = "electricity";
    severity = text.includes("dark") || text.includes("unsafe") ? "high" : "medium";
    priorityScore = severity === "high" ? 78 : 58;
  } else if (text.includes("hospital") || text.includes("health") || text.includes("fever") || text.includes("dengue") || text.includes("mosquito")) {
    category = "health";
    severity = "high";
    priorityScore = 80;
  } else if (text.includes("safety") || text.includes("crime") || text.includes("theft") || text.includes("harass")) {
    category = "safety";
    severity = "critical";
    priorityScore = 90;
  }

  // Adjust by ward density
  const wardData = gvmcWards.find(w => w.wardNumber === ward);
  if (wardData?.densityTier === "High") {
    priorityScore = Math.min(100, priorityScore + 5);
  }

  const words = description.split(" ").slice(0, 6).join(" ");
  const title = words.length > 5 ? words.charAt(0).toUpperCase() + words.slice(1) : `${category.toUpperCase()} issue reported`;

  return {
    detectedLanguage: "en",
    translatedText: description,
    title,
    summary: description.slice(0, 140) + (description.length > 140 ? "..." : ""),
    keywords: [category, ward ? `Ward ${ward}` : "Civic Area", "Civic Report"],
    category,
    severity,
    confidenceScore: 92,
    priorityScore,
    priorityReasoning: `Classified via ${category} heuristics weighted by Ward ${ward} population density.`
  };
}

interface AIClassificationResult {
  detectedLanguage?: string;
  translatedText?: string;
  title: string;
  summary: string;
  keywords: string[];
  category: "roads" | "water" | "health" | "sanitation" | "safety" | "electricity" | "other";
  severity: "critical" | "high" | "medium" | "low";
  confidenceScore: number;
  priorityScore: number;
  priorityReasoning: string;
}

// Helper function to call Gemini API with JSON parsing and retry logic
async function callGemini(prompt: string, retries = 1): Promise<AIClassificationResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "your_gemini_api_key" || apiKey.includes("your_")) {
    throw new Error("NO_KEY");
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent?key=${apiKey}`;
  
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(5000),
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
        }
      })
    });

    if (!response.ok) {
      throw new Error(`Gemini API error: ${response.statusText}`);
    }

    const data = await response.json();
    let text = data.candidates[0].content.parts[0].text;
    text = text.replace(/```json|```/g, '').trim();
    return JSON.parse(text) as AIClassificationResult;
  } catch (error: unknown) {
    if (error instanceof Error && error.message === "NO_KEY") throw error;
    if (retries > 0) {
      return callGemini(prompt, retries - 1);
    }
    throw error;
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { description, location, createdBy } = body;

    if (!description || !location) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const ward = location.ward || "2";
    const wardData = gvmcWards.find(w => w.wardNumber === ward);
    const densityTier = wardData ? wardData.densityTier : "Medium";
    const wardName = wardData ? wardData.wardName : "Civic Area";

    const classificationPrompt = `
You are an advanced civic complaint intelligence system. Analyze the following 
citizen submission and calculate a Priority Score (0-100) based on severity, neighborhood density, and potential public safety impact.

Context Information:
- Submission text: "${description}"
- Ward: ${ward} (${wardName})
- Population Density Tier: ${densityTier}

Return ONLY valid JSON in the exact structure below:
{
  "detectedLanguage": "ISO 639-1 code",
  "translatedText": "English translation if not already English, else the original text",
  "title": "concise 5-8 word title",
  "summary": "1-2 sentence plain-language summary",
  "keywords": ["array", "of", "keywords"],
  "category": "roads" | "water" | "health" | "sanitation" | "safety" | "electricity" | "other",
  "severity": "critical" | "high" | "medium" | "low",
  "confidenceScore": <integer 0-100>,
  "priorityScore": <integer 0-100>,
  "priorityReasoning": "<one sentence explaining why this priority score was assigned based on the context>"
}
`;

    let aiResult: AIClassificationResult;
    try {
      aiResult = await callGemini(classificationPrompt, 1);
    } catch {
      // Graceful fallback to rule-based engine in demo mode or when key is absent
      aiResult = fallbackClassifier(description, ward);
    }

    const totalPriorityScore = typeof aiResult.priorityScore === 'number' ? aiResult.priorityScore : 50;
    const complaintId = `complaint-${Date.now()}`;

    const newComplaint: Complaint = {
      id: complaintId,
      title: aiResult.title,
      description: description,
      originalLanguage: aiResult.detectedLanguage,
      translatedText: aiResult.translatedText,
      category: aiResult.category,
      severity: aiResult.severity,
      priorityScore: totalPriorityScore,
      status: "reported",
      location: location,
      imageURLs: body.imageURLs || [],
      voiceURL: body.voiceURL || null,
      createdBy: createdBy || "demo_citizen",
      ...(typeof body.authorName === "string" && body.authorName.trim().length >= 2
        ? { authorName: body.authorName.trim().slice(0, 60) }
        : {}),
      ...(typeof body.authorAvatarId === "string" && body.authorAvatarId.startsWith("game-avatar-")
        ? { authorAvatarId: body.authorAvatarId.slice(0, 32) }
        : {}),
      ...(typeof body.authorPublicUsername === "string" && body.authorPublicUsername.trim().length >= 2
        ? { authorPublicUsername: body.authorPublicUsername.trim().slice(0, 28) }
        : {}),
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    // Save to Firestore if available and not in demo mode, with timeout protection so offline environments never stall
    if (db && typeof db.type === "string" && !isDemoMode()) {
      try {
        const complaintRef = doc(collection(db, "complaints"));
        newComplaint.id = complaintRef.id;
        const aiAnalysisRef = doc(db, "aiAnalysis", newComplaint.id);
        const writeTask = Promise.all([
          setDoc(complaintRef, {
            ...newComplaint,
            createdAt: Timestamp.fromDate(newComplaint.createdAt),
            updatedAt: Timestamp.fromDate(newComplaint.updatedAt)
          }),
          setDoc(aiAnalysisRef, {
            complaintId: newComplaint.id,
            summary: aiResult.summary,
            keywords: aiResult.keywords,
            confidenceScore: aiResult.confidenceScore,
            recommendation: aiResult.priorityReasoning,
          }),
        ]);
        const timeoutTask = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("Firestore write timeout")), 3500)
        );
        await Promise.race([writeTask, timeoutTask]);
      } catch (firestoreError) {
        console.warn("Firestore save skipped/failed, returning mock complaint:", firestoreError);
      }
    }

    return NextResponse.json({
      success: true,
      complaintId: newComplaint.id,
      priorityScore: totalPriorityScore,
      complaint: newComplaint,
      aiSummary: aiResult.summary,
      priorityReasoning: aiResult.priorityReasoning,
      demoMode: isDemoMode()
    });

  } catch (error) {
    const message = error instanceof Error ? error.message : "Internal Server Error";
    console.error("API Error:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
