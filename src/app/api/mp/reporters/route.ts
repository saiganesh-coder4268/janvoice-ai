import { NextResponse } from "next/server";
import { z } from "zod";
import { isSandboxDemoUid, requireAuthenticatedCaller } from "@/lib/auth/serverAuth";
import { getFirestoreDoc } from "@/lib/firebase/restServer";
import { defaultAvatarForUid } from "@/lib/recognition/display";
import { pickSafeAvatarId, sanitizeDisplayText } from "@/lib/recognition/serverData";

const ReportersQuerySchema = z.object({
  uids: z.array(z.string().min(2).max(128)).max(80),
});

export interface ReporterSummary {
  name: string;
  avatarId?: string;
}

export async function POST(req: Request) {
  const { caller, errorResponse } = await requireAuthenticatedCaller(req, {
    allowedRoles: ["mp", "authority", "admin"],
    allowDemoMode: true,
  });
  if (errorResponse || !caller) {
    return errorResponse!;
  }

  const body = await req.json().catch(() => null);
  const parsed = ReportersQuerySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid reporter lookup payload." }, { status: 400 });
  }

  const uniqueUids = Array.from(
    new Set(parsed.data.uids.map((u) => u.trim()).filter(Boolean))
  ).slice(0, 60);

  const reporters: Record<string, ReporterSummary> = {};

  if (caller.isDemoCaller || !caller.idToken) {
    for (const uid of uniqueUids) {
      if (uid === "demo_user_vizag" || uid === "demo_citizen") {
        reporters[uid] = { name: "Demo Citizen", avatarId: "game-avatar-01" };
      } else if (uid === "demo_mp_vizag") {
        reporters[uid] = { name: "Demo Authority", avatarId: "game-avatar-02" };
      }
    }
    return NextResponse.json({ reporters });
  }

  const realUids = uniqueUids.filter((u) => !isSandboxDemoUid(u));
  const batchSize = 10;
  for (let i = 0; i < realUids.length; i += batchSize) {
    const batch = realUids.slice(i, i + batchSize);
    const settled = await Promise.all(
      batch.map(async (uid) => {
        try {
          const doc = await getFirestoreDoc<{
            firstLoggedName?: string;
            name?: string;
            publicName?: string;
            email?: string;
            displayMode?: string;
            avatarId?: string;
          }>("users", uid, caller.idToken);
          if (!doc) return null;
          const emailLocal =
            typeof doc.email === "string" && doc.email.includes("@")
              ? doc.email.split("@")[0]
              : "";
          const candidate =
            doc.publicName || doc.name || emailLocal || doc.firstLoggedName || "";
          const cleanName = sanitizeDisplayText(String(candidate), 48);
          if (cleanName.length < 2 || cleanName.includes("@")) return null;
          const resolvedAvatar = pickSafeAvatarId(doc.avatarId) || defaultAvatarForUid(uid);
          return {
            uid,
            summary: {
              name: cleanName,
              avatarId: resolvedAvatar,
            },
          };
        } catch {
          return null;
        }
      })
    );
    for (const entry of settled) {
      if (entry) {
        reporters[entry.uid] = entry.summary;
      }
    }
  }

  return NextResponse.json({ reporters });
}
