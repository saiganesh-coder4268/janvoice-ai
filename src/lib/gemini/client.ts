import { GoogleGenAI } from "@google/genai";
import { z } from "zod";

export function getGeminiApiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim() || "";
  if (!key || key === "your_gemini_api_key" || key.includes("your_")) {
    return null;
  }
  return key;
}

export function hasGeminiKey(): boolean {
  return Boolean(getGeminiApiKey());
}

export function createGeminiClient(timeoutMs = 7500, attempts = 1): GoogleGenAI | null {
  const apiKey = getGeminiApiKey();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      apiVersion: "v1beta",
      timeout: timeoutMs,
      retryOptions: { attempts },
    },
  });
}

export const SUPPORTED_TRANSCRIBE_LANGUAGES = [
  "te-IN",
  "hi-IN",
  "en-IN",
] as const;

export const CIVIC_CUSTOM_VOCABULARY = [
  "JanVoice",
  "GVMC",
  "Visakhapatnam",
  "Vizag",
  "Madhurawada",
  "Gajuwaka",
  "Marikavalasa",
  "Kondapeta",
  "Pandurangapuram",
  "Seethammadhara",
  "Dwaraka Nagar",
  "Maddilapalem",
  "Rushikonda",
  "pothole",
  "drainage",
  "streetlight",
  "pipeline",
  "sanitation",
];

export interface GeminiTranscriptionResult {
  transcript: string;
  detectedLanguages: string[];
  modelUsed: "gemini-3.5-transcribe";
}

export async function transcribeAudioWithGemini(params: {
  base64Audio: string;
  mimeType: string;
  languageHint?: "auto" | "te" | "hi" | "en";
}): Promise<GeminiTranscriptionResult> {
  const ai = createGeminiClient(18_000, 2);
  if (!ai) {
    throw new Error("GEMINI_API_KEY is missing or unconfigured.");
  }

  const normalizedMime = params.mimeType.split(";")[0].trim().toLowerCase();
  const languageCodes: string[] =
    params.languageHint === "te"
      ? ["te-IN", "en-IN"]
      : params.languageHint === "hi"
        ? ["hi-IN", "en-IN"]
        : params.languageHint === "en"
          ? ["en-IN"]
          : [];

  const response = await ai.interactions.create({
    model: "gemini-3.5-transcribe",
    input: [
      {
        type: "audio",
        data: params.base64Audio,
        mime_type: normalizedMime,
      },
    ],
    generation_config: {
      transcription_config: {
        language_codes: languageCodes,
        mode: "verbatim",
        custom_vocabulary: CIVIC_CUSTOM_VOCABULARY,
      },
    },
    store: false,
  });

  const transcript = (response.output_text || "").trim();
  return {
    transcript,
    detectedLanguages: languageCodes,
    modelUsed: "gemini-3.5-transcribe",
  };
}

export async function callGeminiStructuredJson<T>(params: {
  prompt: string;
  schema: z.ZodType<T>;
  jsonSchema: Record<string, unknown>;
  models?: string[];
  timeoutMs?: number;
}): Promise<{ data: T; modelUsed: string; isFallback: false }> {
  const ai = createGeminiClient(params.timeoutMs ?? 6500, 1);
  if (!ai) {
    throw new Error("NO_KEY");
  }

  const candidateModels = params.models ?? ["gemini-4-hydrogen", "gemini-3.5-flash-lite"];
  let lastError: unknown = null;

  for (const modelName of candidateModels) {
    try {
      const response = await ai.interactions.create({
        model: modelName,
        input: params.prompt,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: params.jsonSchema,
        },
        store: false,
      });

      const rawText = (response.output_text || "").trim().replace(/```json|```/g, "").trim();
      if (!rawText) {
        throw new Error(`Empty response from ${modelName}`);
      }
      const parsedJson = JSON.parse(rawText);
      const validated = params.schema.safeParse(parsedJson);
      if (!validated.success) {
        throw new Error(`Schema validation failed (${modelName}): ${validated.error.message}`);
      }
      return {
        data: validated.data,
        modelUsed: modelName,
        isFallback: false,
      };
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Gemini structured call failed");
}
