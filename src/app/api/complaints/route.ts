import { NextResponse } from "next/server";
import { z } from "zod";
import crypto from "crypto";
import gvmcWards from "@/lib/data/gvmc-wards.json";
import { isDemoMode } from "@/lib/demo/demoData";
import {
  checkRateLimit,
  getClientIp,
  isSandboxDemoUid,
  requireAuthenticatedCaller,
} from "@/lib/auth/serverAuth";
import {
  getFirestoreDoc,
  listFirestoreCollection,
  setFirestoreDoc,
} from "@/lib/firebase/restServer";
import { deduplicateComplaints, isEligibleLiveComplaint } from "@/lib/complaints/stats";
import { callGeminiStructuredJson } from "@/lib/gemini/client";
import { heuristicStructureFallback } from "@/app/api/complaints/structure/route";
import {
  computePublicNameForMode,
  fetchAuthenticatedUserDoc,
  invalidateRecognitionServerCache,
  sanitizeDisplayText,
} from "@/lib/recognition/serverData";
import { AIAnalysis, Complaint } from "@/types";

export const maxDuration = 60;

const ComplaintSubmissionSchema = z.object({
  description: z.string().trim().min(10).max(3000),
  originalTranscript: z.string().trim().max(3000).optional(),
  titleOverride: z.string().trim().max(140).optional(),
  categoryOverride: z
    .enum(["roads", "water", "health", "sanitation", "safety", "electricity", "other"])
    .optional(),
  severityOverride: z.enum(["critical", "high", "medium", "low"]).optional(),
  location: z.object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    address: z.string().trim().min(3).max(400),
    ward: z.string().trim().min(1).max(40),
    accuracyMeters: z.number().min(0).max(100_000).optional(),
    locationSource: z.enum(["gps", "pin", "search", "manual"]).optional(),
    locationConfirmed: z.boolean().optional(),
  }),
  imageURLs: z.array(z.string().max(1_600_000)).max(5).optional(),
  voiceURL: z.string().max(500).nullable().optional(),
  createdBy: z.string().max(128).optional(),
  authorName: z.string().max(60).optional(),
  authorAvatarId: z.string().max(40).optional(),
  authorPublicUsername: z.string().max(32).optional(),
  idempotencyKey: z
    .string()
    .regex(/^[a-zA-Z0-9_-]{8,80}$/)
    .optional(),
});

const GeminiTriageSchema = z.object({
  detectedLanguage: z.string().min(2).max(16),
  translatedText: z.string().max(3000),
  title: z.string().min(4).max(140),
  summary: z.string().min(6).max(420),
  keywords: z.array(z.string().max(40)).max(8),
  category: z.enum(["roads", "water", "health", "sanitation", "safety", "electricity", "other"]),
  severity: z.enum(["critical", "high", "medium", "low"]),
  confidenceScore: z.number().int().min(0).max(100),
  priorityScore: z.number().int().min(0).max(100),
  priorityReasoning: z.string().min(6).max(320),
  completenessAssessment: z.object({
    hasSpecificLocation: z.boolean(),
    hasActionableDescription: z.boolean(),
    hasClearEvidence: z.boolean(),
    qualityFlags: z.array(z.string().max(80)).max(5),
  }),
  priorityBreakdown: z.object({
    frequency: z.number().int().min(0).max(25),
    severity: z.number().int().min(0).max(30),
    infrastructure: z.number().int().min(0).max(20),
    wardPopulationTier: z.number().int().min(0).max(15),
    recurrence: z.number().int().min(0).max(10),
  }),
});

const recentIdempotencyCache = new Map<string, { expiresAt: number; payload: unknown }>();

function buildDeterministicTriageFallback(
  description: string,
  ward: string,
  hasSpecificLocation: boolean,
  hasMediaEvidence: boolean
) {
  const base = heuristicStructureFallback(description, ward);
  const severityScoreMap = { critical: 28, high: 22, medium: 14, low: 8 };
  const wardData = gvmcWards.find((w) => w.wardNumber === ward);
  const wardTier = wardData?.densityTier === "High" ? 13 : wardData?.densityTier === "Medium" ? 9 : 6;
  const infraScore = base.category === "water" || base.category === "roads" ? 16 : 12;
  const freqScore = 14;
  const recScore = 4;
  const sevScore = severityScoreMap[base.severity];
  const total = Math.min(100, Math.max(20, sevScore + wardTier + infraScore + freqScore + recScore));

  return {
    ...base,
    confidenceScore: 72,
    priorityScore: total,
    priorityReasoning: `Advisory triage (${base.category}, ${base.severity} severity) weighted by Ward ${ward} density. Pending field inspection.`,
    completenessAssessment: {
      hasSpecificLocation,
      hasActionableDescription: description.trim().length >= 30,
      hasClearEvidence: hasMediaEvidence,
      qualityFlags: [] as string[],
    },
    priorityBreakdown: {
      frequency: freqScore,
      severity: sevScore,
      infrastructure: infraScore,
      wardPopulationTier: wardTier,
      recurrence: recScore,
    },
  };
}

function sanitizeImageUrls(urls: string[] | undefined): string[] {
  if (!Array.isArray(urls)) return [];
  return urls
    .filter((u) => {
      if (typeof u !== "string") return false;
      const trimmed = u.trim();
      // Reject stock illustration fallback assets from posing as citizen evidence
      if (trimmed === "/before-pothole.jpg" || trimmed === "/before-garbage.jpg") return false;
      return (
        trimmed.startsWith("/uploads/") ||
        trimmed.startsWith("https://") ||
        trimmed.startsWith("data:image/")
      );
    })
    .slice(0, 5);
}

function sanitizeVoiceUrl(url: string | null | undefined): string | null {
  if (typeof url !== "string") return null;
  const trimmed = url.trim();
  if (!trimmed || trimmed === "voice-memo-recorded") return null;
  if (
    trimmed.startsWith("/uploads/") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("data:audio/")
  ) {
    return trimmed;
  }
  return null;
}

export async function GET() {
  try {
    const raw = await listFirestoreCollection<Complaint>("complaints", 250);
    const cleaned = deduplicateComplaints(raw).filter((c) =>
      isEligibleLiveComplaint(c, { allowDemoIds: false })
    );
    cleaned.sort((a, b) => {
      const tb = new Date(b.createdAt as string | Date).getTime() || 0;
      const ta = new Date(a.createdAt as string | Date).getTime() || 0;
      return tb - ta;
    });
    return NextResponse.json({ complaints: cleaned, source: "firestore" });
  } catch {
    return NextResponse.json({ complaints: [], source: "firestore" });
  }
}

export async function POST(req: Request) {
  const rl = checkRateLimit(`complaints:${getClientIp(req)}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many submissions from this client. Please wait before trying again." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const rawBody = await req.json().catch(() => null);
  const parsedBody = ComplaintSubmissionSchema.safeParse(rawBody);
  if (!parsedBody.success) {
    return NextResponse.json(
      { error: "Invalid complaint payload.", details: parsedBody.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const body = parsedBody.data;
  const { caller, errorResponse } = await requireAuthenticatedCaller(req, {
    allowDemoMode: true,
    demoUidHint: body.createdBy,
  });
  if (errorResponse || !caller) {
    return errorResponse!;
  }

  if (body.location.lat === 0 && body.location.lng === 0) {
    return NextResponse.json(
      { error: "Valid geographic coordinates or confirmed map pin required." },
      { status: 400 }
    );
  }

  // Idempotency guard against duplicate rapid submissions
  const idemKey = body.idempotencyKey ? `${caller.uid}__${body.idempotencyKey}` : null;
  if (idemKey) {
    const cached = recentIdempotencyCache.get(idemKey);
    if (cached && cached.expiresAt > Date.now()) {
      return NextResponse.json(cached.payload);
    }
  }

  const cleanImages = sanitizeImageUrls(body.imageURLs);
  const cleanVoice = sanitizeVoiceUrl(body.voiceURL);
  const hasEvidence = cleanImages.length > 0 || Boolean(cleanVoice);
  const hasSpecificLocation =
    Boolean(body.location.address.trim().length >= 5) &&
    Boolean(body.location.ward && body.location.ward !== "other");

  const ward = body.location.ward;
  const wardData = gvmcWards.find((w) => w.wardNumber === ward);
  const densityTier = wardData ? wardData.densityTier : "Medium";
  const wardName = wardData ? wardData.wardName : "Civic Area";

  const prompt = `You are a civic complaint triage assistant. Analyze ONLY the citizen's reported issue below.
RULES:
- AI assessment is advisory triage ONLY — never claim physical verification or ground-truth proof.
- Preserve exact facts from the complaint; never invent places, severity, or dates.
- Support Telugu, Hindi, Indian English, and mixed code-switching.
- Compute bounded integer priority breakdown components (total 0..100).

Context:
- Statement: "${body.description}"
- Ward: ${ward} (${wardName}, Density: ${densityTier})
- Citizen uploaded image count: ${cleanImages.length}, audio attached: ${Boolean(cleanVoice)}`;

  let triage: z.infer<typeof GeminiTriageSchema>;
  let modelUsed = "rule-based-fallback";
  let isFallback = true;

  try {
    const res = await callGeminiStructuredJson({
      prompt,
      schema: GeminiTriageSchema,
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
          confidenceScore: { type: "integer" },
          priorityScore: { type: "integer" },
          priorityReasoning: { type: "string" },
          completenessAssessment: {
            type: "object",
            properties: {
              hasSpecificLocation: { type: "boolean" },
              hasActionableDescription: { type: "boolean" },
              hasClearEvidence: { type: "boolean" },
              qualityFlags: { type: "array", items: { type: "string" } },
            },
            required: [
              "hasSpecificLocation",
              "hasActionableDescription",
              "hasClearEvidence",
              "qualityFlags",
            ],
          },
          priorityBreakdown: {
            type: "object",
            properties: {
              frequency: { type: "integer" },
              severity: { type: "integer" },
              infrastructure: { type: "integer" },
              wardPopulationTier: { type: "integer" },
              recurrence: { type: "integer" },
            },
            required: [
              "frequency",
              "severity",
              "infrastructure",
              "wardPopulationTier",
              "recurrence",
            ],
          },
        },
        required: [
          "detectedLanguage",
          "translatedText",
          "title",
          "summary",
          "keywords",
          "category",
          "severity",
          "confidenceScore",
          "priorityScore",
          "priorityReasoning",
          "completenessAssessment",
          "priorityBreakdown",
        ],
      },
      timeoutMs: 7500,
    });
    triage = res.data;
    modelUsed = res.modelUsed;
    isFallback = false;
  } catch {
    triage = buildDeterministicTriageFallback(
      body.description,
      ward,
      hasSpecificLocation,
      hasEvidence
    );
  }

  const finalCategory = body.categoryOverride ?? triage.category;
  const finalSeverity = body.severityOverride ?? triage.severity;
  const finalTitle = body.titleOverride?.trim() || triage.title;
  const now = new Date();

  const complaintId = body.idempotencyKey
    ? `cmp_${body.idempotencyKey}`
    : `${isSandboxDemoUid(caller.uid) ? "demo" : "cmp"}_${Date.now()}_${crypto
        .randomBytes(4)
        .toString("hex")}`;

  // If deterministic idempotency key already exists in Firestore, return existing doc without duplicate write
  if (body.idempotencyKey && caller.idToken && !isDemoMode()) {
    const existing = await getFirestoreDoc<Complaint>("complaints", complaintId, caller.idToken);
    if (existing) {
      return NextResponse.json({
        success: true,
        deduplicated: true,
        complaintId: existing.id,
        priorityScore: existing.priorityScore,
        complaint: existing,
        demoMode: false,
      });
    }
  }

  const callerDoc =
    caller.idToken && !isDemoMode()
      ? await fetchAuthenticatedUserDoc(caller.uid, caller.idToken)
      : null;
  const derivedAuthorName = (() => {
    if (typeof body.authorName === "string") {
      const cleaned = sanitizeDisplayText(body.authorName, 60);
      if (cleaned.length >= 2 && !cleaned.includes("@")) return cleaned;
    }
    if (callerDoc) {
      const candidate =
        callerDoc.displayMode === "nickname" && callerDoc.publicName
          ? callerDoc.publicName
          : callerDoc.publicName || callerDoc.displayName || caller.displayName || "";
      const clean = sanitizeDisplayText(candidate, 60);
      if (clean.length >= 2 && !clean.includes("@")) return clean;
    }
    if (caller.displayName && !caller.displayName.includes("@")) {
      return sanitizeDisplayText(caller.displayName, 60);
    }
    return "";
  })();

  const newComplaint: Complaint = {
    id: complaintId,
    title: finalTitle,
    description: body.description,
    ...(body.originalTranscript ? { originalTranscript: body.originalTranscript } : {}),
    originalLanguage: triage.detectedLanguage,
    translatedText: triage.translatedText,
    category: finalCategory,
    severity: finalSeverity,
    priorityScore: triage.priorityScore,
    status: "reported",
    archived: false,
    ...(body.idempotencyKey ? { idempotencyKey: body.idempotencyKey } : {}),
    location: {
      lat: body.location.lat,
      lng: body.location.lng,
      address: body.location.address,
      ward: body.location.ward,
      ...(body.location.accuracyMeters !== undefined
        ? { accuracyMeters: Math.round(body.location.accuracyMeters) }
        : {}),
      locationSource: body.location.locationSource || "manual",
      locationConfirmed: Boolean(body.location.locationConfirmed),
    },
    imageURLs: cleanImages,
    voiceURL: cleanVoice,
    createdBy: caller.uid,
    ...(derivedAuthorName.length >= 2 ? { authorName: derivedAuthorName } : {}),
    ...(typeof body.authorAvatarId === "string" && body.authorAvatarId.startsWith("game-avatar-")
      ? { authorAvatarId: body.authorAvatarId.slice(0, 32) }
      : callerDoc?.avatarId
        ? { authorAvatarId: callerDoc.avatarId.slice(0, 32) }
        : {}),
    ...(typeof body.authorPublicUsername === "string" && body.authorPublicUsername.trim().length >= 2
      ? { authorPublicUsername: body.authorPublicUsername.trim().slice(0, 28) }
      : {}),
    createdAt: now,
    updatedAt: now,
  };

  if (!isDemoMode() && caller.idToken) {
    const aiDoc: AIAnalysis = {
      complaintId,
      summary: triage.summary,
      keywords: triage.keywords,
      duplicateOf: null,
      duplicateHint: null,
      confidenceScore: triage.confidenceScore,
      recommendation: triage.priorityReasoning,
      model: modelUsed,
      ruleVersion: "1.1.0",
      isFallback,
      completenessAssessment: {
        hasSpecificLocation,
        hasActionableDescription: body.description.trim().length >= 30,
        hasClearEvidence: hasEvidence,
        qualityFlags: triage.completenessAssessment.qualityFlags,
      },
      priorityBreakdown: triage.priorityBreakdown,
    };

    const [cOk, aOk] = await Promise.all([
      setFirestoreDoc(
        "complaints",
        complaintId,
        {
          ...newComplaint,
          createdAt: now,
          updatedAt: now,
        },
        caller.idToken
      ),
      setFirestoreDoc("aiAnalysis", complaintId, aiDoc as unknown as Record<string, unknown>, caller.idToken),
    ]);

    if (!cOk) {
      return NextResponse.json(
        { error: "Failed to persist complaint to Firestore. Please retry." },
        { status: 502 }
      );
    }

    if (!aOk) {
      console.warn("[complaints POST] aiAnalysis write returned non-OK for", complaintId);
    }

    invalidateRecognitionServerCache(caller.uid);
  }

  const responsePayload = {
    success: true,
    complaintId: newComplaint.id,
    priorityScore: triage.priorityScore,
    complaint: newComplaint,
    aiSummary: triage.summary,
    priorityReasoning: triage.priorityReasoning,
    completenessAssessment: triage.completenessAssessment,
    modelUsed,
    isFallback,
    demoMode: isDemoMode() || caller.isDemoCaller,
  };

  if (idemKey) {
    recentIdempotencyCache.set(idemKey, {
      expiresAt: Date.now() + 120_000,
      payload: responsePayload,
    });
  }

  return NextResponse.json(responsePayload);
}
