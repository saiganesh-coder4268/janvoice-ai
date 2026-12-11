import { NextResponse } from "next/server";
import {
  checkRateLimit,
  getClientIp,
  inspectFileMagicBytes,
  requireAuthenticatedCaller,
} from "@/lib/auth/serverAuth";
import { hasGeminiKey, transcribeAudioWithGemini } from "@/lib/gemini/client";

export const maxDuration = 60;

const ALLOWED_AUDIO_MIMES = new Set([
  "audio/webm",
  "audio/ogg",
  "audio/wav",
  "audio/wave",
  "audio/mp3",
  "audio/mpeg",
  "audio/mp4",
  "audio/m4a",
]);

const MAX_AUDIO_BYTES = 8 * 1024 * 1024;
const MIN_AUDIO_BYTES = 128;

export async function POST(req: Request) {
  const rl = checkRateLimit(`transcribe:${getClientIp(req)}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many transcription requests. Please wait before retrying." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const formData = await req.formData().catch(() => null);
  if (!formData) {
    return NextResponse.json({ error: "Expected multipart form data with audio." }, { status: 400 });
  }

  const demoUid = formData.get("demoUid");
  const { caller, errorResponse } = await requireAuthenticatedCaller(req, {
    allowDemoMode: true,
    demoUidHint: typeof demoUid === "string" ? demoUid : null,
  });
  if (errorResponse || !caller) {
    return errorResponse!;
  }

  const sessionIdRaw = formData.get("sessionId");
  const sessionId = typeof sessionIdRaw === "string" ? sessionIdRaw.trim().slice(0, 80) : "";
  if (!sessionId) {
    return NextResponse.json({ error: "Missing recording sessionId." }, { status: 400 });
  }

  const languageHintRaw = formData.get("languageHint");
  const languageHint =
    languageHintRaw === "te" || languageHintRaw === "hi" || languageHintRaw === "en"
      ? languageHintRaw
      : "auto";

  const file = formData.get("audio") as File | null;
  if (!file) {
    return NextResponse.json({ error: "No audio recording uploaded." }, { status: 400 });
  }

  const baseMime = (file.type || "audio/webm").split(";")[0].trim().toLowerCase();
  if (!ALLOWED_AUDIO_MIMES.has(baseMime)) {
    return NextResponse.json(
      { error: `Unsupported audio format (${baseMime}). Use WebM, OGG, WAV, MP3, or M4A.` },
      { status: 400 }
    );
  }

  if (file.size < MIN_AUDIO_BYTES) {
    return NextResponse.json(
      { error: "Recording is too short. Please record for at least 1 second." },
      { status: 400 }
    );
  }

  if (file.size > MAX_AUDIO_BYTES) {
    return NextResponse.json(
      { error: "Audio file exceeds 8MB limit. Keep recordings under 90 seconds." },
      { status: 400 }
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (!inspectFileMagicBytes(buffer, baseMime)) {
    return NextResponse.json(
      { error: "Audio file signature failed validation." },
      { status: 400 }
    );
  }

  if (!hasGeminiKey()) {
    return NextResponse.json(
      {
        error:
          "Speech transcription service is unavailable because GEMINI_API_KEY is not configured. Please type your description directly.",
      },
      { status: 503 }
    );
  }

  try {
    const result = await transcribeAudioWithGemini({
      base64Audio: buffer.toString("base64"),
      mimeType: baseMime,
      languageHint,
    });

    const uncertain = result.transcript.length === 0 || result.transcript.length < 4;

    return NextResponse.json({
      sessionId,
      transcript: result.transcript,
      detectedLanguages: result.detectedLanguages,
      modelUsed: result.modelUsed,
      uncertain,
      message: uncertain
        ? "Audio had unclear or very quiet speech. Please review/edit text below or re-record."
        : "Speech transcribed. Please verify wording before structuring.",
    });
  } catch (err) {
    console.error("Transcription failed:", err);
    return NextResponse.json(
      {
        sessionId,
        error: "Transcription service failed to process this recording. Please retry or type manually.",
      },
      { status: 502 }
    );
  }
}
