import { NextResponse } from "next/server";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import crypto from "crypto";
import {
  checkRateLimit,
  getClientIp,
  inspectFileMagicBytes,
  requireAuthenticatedCaller,
} from "@/lib/auth/serverAuth";

const ALLOWED_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/wav": "wav",
  "audio/wave": "wav",
  "audio/mp3": "mp3",
  "audio/mpeg": "mp3",
  "audio/mp4": "m4a",
  "audio/m4a": "m4a",
};

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_AUDIO_BYTES = 8 * 1024 * 1024;

export async function POST(request: Request) {
  const rl = checkRateLimit(`upload:${getClientIp(request)}`, 24, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { success: false, error: "Too many upload requests. Please wait a minute." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const data = await request.formData();
    const demoUid = data.get("demoUid");
    const { caller, errorResponse } = await requireAuthenticatedCaller(request, {
      allowDemoMode: true,
      demoUidHint: typeof demoUid === "string" ? demoUid : null,
    });
    if (errorResponse || !caller) {
      return errorResponse!;
    }

    const file: File | null = data.get("file") as unknown as File;
    if (!file) {
      return NextResponse.json({ success: false, error: "No file uploaded" }, { status: 400 });
    }

    const mime = (file.type || "").split(";")[0].trim().toLowerCase();
    const safeExt = ALLOWED_EXTENSIONS[mime];
    if (!safeExt) {
      return NextResponse.json(
        { success: false, error: "Only JPG, PNG, WebP images and standard voice audio formats are supported." },
        { status: 400 }
      );
    }

    const maxAllowed = mime.startsWith("audio/") ? MAX_AUDIO_BYTES : MAX_IMAGE_BYTES;
    if (file.size <= 0 || file.size > maxAllowed) {
      return NextResponse.json(
        {
          success: false,
          error: mime.startsWith("audio/")
            ? "Audio upload exceeds 8MB limit."
            : "Image file size exceeds 5MB limit.",
        },
        { status: 400 }
      );
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    if (!inspectFileMagicBytes(buffer, mime)) {
      return NextResponse.json(
        { success: false, error: "Uploaded file content does not match declared file format." },
        { status: 400 }
      );
    }

    const baseName =
      file.name
        .replace(/\.[^/.]+$/, "")
        .replace(/[^a-zA-Z0-9_-]/g, "")
        .slice(0, 32) || "evidence";
    const uniqueSuffix = crypto.randomBytes(6).toString("hex");
    const filename = `${Date.now()}-${uniqueSuffix}-${baseName}.${safeExt}`;

    const uploadDir = path.join(process.cwd(), "public", "uploads");
    try {
      await mkdir(uploadDir, { recursive: true });
      const filepath = path.join(uploadDir, filename);
      await writeFile(filepath, buffer);
      return NextResponse.json({ success: true, url: `/uploads/${filename}` });
    } catch {
      // On serverless read-only filesystems (e.g. Vercel EROFS), return validated bounded data URL
      if (buffer.length <= 1_100_000) {
        const base64Url = `data:${mime};base64,${buffer.toString("base64")}`;
        return NextResponse.json({ success: true, url: base64Url });
      }
      return NextResponse.json(
        {
          success: false,
          error: "File exceeds serverless inline limit (1MB). Please use a smaller compressed photo.",
        },
        { status: 413 }
      );
    }
  } catch (error) {
    console.error("Upload Error:", error);
    return NextResponse.json({ success: false, error: "Upload failed" }, { status: 500 });
  }
}
