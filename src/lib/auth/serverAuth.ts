import { NextResponse } from "next/server";
import { isDemoMode } from "@/lib/demo/demoData";
import { getFirestoreDoc } from "@/lib/firebase/restServer";
import { UserRole } from "@/types";

export function isSandboxDemoUid(uid: string): boolean {
  return (
    uid === "demo_user_vizag" ||
    uid === "demo_mp_vizag" ||
    uid === "demo_citizen" ||
    uid.startsWith("demo_citizen_")
  );
}

const FIREBASE_API_KEY = (process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "").trim();

export interface AuthenticatedCaller {
  uid: string;
  email: string;
  displayName?: string;
  role: UserRole;
  idToken: string | null;
  isDemoCaller: boolean;
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function getClientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || "local";
  return fwd.split(",")[0].trim() || "local";
}

/**
 * Simple in-memory sliding window rate limiter for API routes.
 */
export function checkRateLimit(
  bucketKey: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  if (rateBuckets.size > 4000) {
    for (const [k, v] of rateBuckets) {
      if (v.resetAt <= now) rateBuckets.delete(k);
    }
  }
  const existing = rateBuckets.get(bucketKey);
  if (!existing || existing.resetAt <= now) {
    rateBuckets.set(bucketKey, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }
  if (existing.count >= maxRequests) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }
  existing.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

export async function verifyBearerToken(
  req: Request
): Promise<AuthenticatedCaller | null> {
  const authHeader = req.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token || !FIREBASE_API_KEY || FIREBASE_API_KEY.includes("your_")) {
    return null;
  }

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FIREBASE_API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken: token }),
        signal: AbortSignal.timeout(4500),
      }
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      users?: Array<{ localId?: string; email?: string; displayName?: string }>;
    };
    const fbUser = json.users?.[0];
    if (!fbUser?.localId) return null;

    const uid = String(fbUser.localId);
    const userDoc = await getFirestoreDoc<{ role?: UserRole }>("users", uid, token);
    const role: UserRole =
      userDoc?.role === "mp" || userDoc?.role === "authority" || userDoc?.role === "admin"
        ? userDoc.role
        : "citizen";

    return {
      uid,
      email: String(fbUser.email || ""),
      displayName: fbUser.displayName || undefined,
      role,
      idToken: token,
      isDemoCaller: false,
    };
  } catch {
    return null;
  }
}

export async function requireAuthenticatedCaller(
  req: Request,
  options?: {
    allowedRoles?: UserRole[];
    allowDemoMode?: boolean;
    demoUidHint?: string | null;
  }
): Promise<
  | { caller: AuthenticatedCaller; errorResponse: null }
  | { caller: null; errorResponse: NextResponse }
> {
  const verified = await verifyBearerToken(req);
  if (verified) {
    if (options?.allowedRoles && !options.allowedRoles.includes(verified.role)) {
      return {
        caller: null,
        errorResponse: NextResponse.json(
          { error: "Insufficient permissions for this operation." },
          { status: 403 }
        ),
      };
    }
    return { caller: verified, errorResponse: null };
  }

  // Only allow demo sandbox identity when explicit demo mode is enabled (never in live production)
  if (options?.allowDemoMode && isDemoMode()) {
    const demoUid = options.demoUidHint && isSandboxDemoUid(options.demoUidHint)
      ? options.demoUidHint
      : "demo_user_vizag";
    const demoRole: UserRole = demoUid === "demo_mp_vizag" ? "mp" : "citizen";
    if (options?.allowedRoles && !options.allowedRoles.includes(demoRole)) {
      return {
        caller: null,
        errorResponse: NextResponse.json(
          { error: "Role mismatch in demo mode." },
          { status: 403 }
        ),
      };
    }
    return {
      caller: {
        uid: demoUid,
        email: demoRole === "mp" ? "mp@vizag.gov.in" : "demo@janvoice.gov.in",
        displayName: demoRole === "mp" ? "Demo Authority" : "Demo Citizen",
        role: demoRole,
        idToken: null,
        isDemoCaller: true,
      },
      errorResponse: null,
    };
  }

  return {
    caller: null,
    errorResponse: NextResponse.json(
      { error: "Authentication required. Please sign in to continue." },
      { status: 401 }
    ),
  };
}

/**
 * Inspects file magic bytes so spoofed Content-Type headers cannot disguise arbitrary files.
 */
export function inspectFileMagicBytes(buffer: Buffer, declaredMime: string): boolean {
  if (buffer.length < 12) return false;
  const normalizedMime = declaredMime.split(";")[0].trim().toLowerCase();

  if (normalizedMime === "image/jpeg" || normalizedMime === "image/jpg") {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (normalizedMime === "image/png") {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (normalizedMime === "image/webp") {
    return (
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  if (normalizedMime === "audio/webm") {
    return (
      buffer[0] === 0x1a &&
      buffer[1] === 0x45 &&
      buffer[2] === 0xdf &&
      buffer[3] === 0xa3
    );
  }
  if (normalizedMime === "audio/ogg") {
    return buffer.subarray(0, 4).toString("ascii") === "OggS";
  }
  if (normalizedMime === "audio/wav" || normalizedMime === "audio/wave") {
    return (
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WAVE"
    );
  }
  if (normalizedMime === "audio/mp4" || normalizedMime === "audio/m4a") {
    return buffer.subarray(4, 8).toString("ascii") === "ftyp";
  }
  if (normalizedMime === "audio/mpeg" || normalizedMime === "audio/mp3") {
    const isId3 = buffer.subarray(0, 3).toString("ascii") === "ID3";
    const isSync = buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0;
    return isId3 || isSync;
  }

  return false;
}
