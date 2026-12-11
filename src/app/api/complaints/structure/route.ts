import { NextResponse } from "next/server";
import { z } from "zod";
import {
  checkRateLimit,
  getClientIp,
  requireAuthenticatedCaller,
} from "@/lib/auth/serverAuth";
import { callGeminiStructuredJson } from "@/lib/gemini/client";
import gvmcWards from "@/lib/data/gvmc-wards.json";

const StructureInputSchema = z.object({
  transcript: z.string().trim().min(5).max(3000),
  ward: z.string().trim().max(40).optional(),
  address: z.string().trim().max(300).optional(),
  demoUid: z.string().optional(),
});

const StructureOutputSchema = z.object({
  detectedLanguage: z.string().min(2).max(16),
  translatedText: z.string().max(3000),
  title: z.string().min(4).max(140),
  summary: z.string().min(6).max(400),
  keywords: z.array(z.string().max(40)).max(6),
  category: z.enum(["roads", "water", "health", "sanitation", "safety", "electricity", "other"]),
  severity: z.enum(["critical", "high", "medium", "low"]),
  uncertainDetails: z.array(z.string().max(160)).max(4),
});

export function heuristicStructureFallback(transcript: string, ward?: string) {
  const lower = transcript.toLowerCase();
  let category: z.infer<typeof StructureOutputSchema>["category"] = "other";
  let severity: z.infer<typeof StructureOutputSchema>["severity"] = "medium";

  if (/(pothole|road|crater|asphalt|junction|traffic|గుంత|రోడ్డు|गड्ढा|सड़क)/i.test(lower)) {
    category = "roads";
    severity = /(accident|deep|school|bus|highway|ప్రమాద|लोत|खतरनाक)/i.test(lower) ? "high" : "medium";
  } else if (/(water|pipe|leak|drinking|నీరు|పైపు|లైన్|पानी|पाइप)/i.test(lower)) {
    category = "water";
    severity = /(drinking|burst|flood|gush|తాగునీరు|पीने)/i.test(lower) ? "high" : "medium";
  } else if (/(garbage|trash|waste|drain|sewage|smell|చెత్త|డ్రైన్|కంపు|कचरा|नाला)/i.test(lower)) {
    category = "sanitation";
    severity = /(overflow|days|blocked|పొంగి|जाम)/i.test(lower) ? "medium" : "low";
  } else if (/(light|dark|wire|power|pole|దీప|కరెంట్|अंधेरा|बिजली)/i.test(lower)) {
    category = "electricity";
    severity = /(dark|unsafe|live wire|shock|చీకటి|भय|तार)/i.test(lower) ? "high" : "medium";
  } else if (/(hospital|fever|dengue|mosquito|health|దోమలు|ఆసుపత్రి|डेंगू|अस्पताल)/i.test(lower)) {
    category = "health";
    severity = "high";
  } else if (/(safety|crime|theft|harass|భద్రత|सुरक्षा)/i.test(lower)) {
    category = "safety";
    severity = "critical";
  }

  const hasTelugu = /[\u0C00-\u0C7F]/.test(transcript);
  const hasHindi = /[\u0900-\u097F]/.test(transcript);
  const detectedLanguage = hasTelugu ? "te" : hasHindi ? "hi" : "en";
  const words = transcript.trim().split(/\s+/).slice(0, 7).join(" ");

  return {
    detectedLanguage,
    translatedText: transcript,
    title: words.length > 5 ? words : `${category} issue report`,
    summary: transcript.slice(0, 160),
    keywords: [category, ward ? `Ward ${ward}` : "Civic Report"],
    category,
    severity,
    uncertainDetails: [] as string[],
  };
}

export async function POST(req: Request) {
  const rl = checkRateLimit(`structure:${getClientIp(req)}`, 25, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const rawBody = await req.json().catch(() => null);
  const parsed = StructureInputSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: "Please provide at least 5 characters of complaint text." }, { status: 400 });
  }

  const { caller, errorResponse } = await requireAuthenticatedCaller(req, {
    allowDemoMode: true,
    demoUidHint: parsed.data.demoUid,
  });
  if (errorResponse || !caller) {
    return errorResponse!;
  }

  const { transcript, ward, address } = parsed.data;
  const wardInfo = gvmcWards.find((w) => w.wardNumber === ward);

  const prompt = `Extract structured civic complaint metadata from the citizen's exact statement below.
STRICT ACCURACY RULES:
- Preserve exact facts stated by the citizen. Never invent locations, wards, numbers, or causes.
- Do NOT translate the citizen's statement into another language unless generating the separate "translatedText" field in English.
- The statement may be Telugu, Hindi, Indian English, or code-switched (e.g., Telugu-English).
- If location/severity/issue details are unclear or missing in the text, list them honestly in "uncertainDetails" rather than guessing.
- If insufficient evidence exists for a specific category, use "other".

Citizen Statement: "${transcript}"
Provided Ward (optional context only): ${ward || "not specified"} (${wardInfo?.wardName || "unspecified"})
Provided Address (optional context only): ${address || "not specified"}`;

  try {
    const { data, modelUsed } = await callGeminiStructuredJson({
      prompt,
      schema: StructureOutputSchema,
      jsonSchema: {
        type: "object",
        properties: {
          detectedLanguage: { type: "string" },
          translatedText: { type: "string" },
          title: { type: "string" },
          summary: { type: "string" },
          keywords: { type: "array", items: { type: "string" } },
          category: {
            type: "string",
            enum: ["roads", "water", "health", "sanitation", "safety", "electricity", "other"],
          },
          severity: {
            type: "string",
            enum: ["critical", "high", "medium", "low"],
          },
          uncertainDetails: { type: "array", items: { type: "string" } },
        },
        required: [
          "detectedLanguage",
          "translatedText",
          "title",
          "summary",
          "keywords",
          "category",
          "severity",
          "uncertainDetails",
        ],
      },
      timeoutMs: 7000,
    });

    return NextResponse.json({
      structured: data,
      modelUsed,
      isFallback: false,
    });
  } catch {
    return NextResponse.json({
      structured: heuristicStructureFallback(transcript, ward),
      modelUsed: "rule-based-fallback",
      isFallback: true,
    });
  }
}
