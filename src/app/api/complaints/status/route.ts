import { NextResponse } from "next/server";
import { z } from "zod";
import {
  checkRateLimit,
  getClientIp,
  isSandboxDemoUid,
  requireAuthenticatedCaller,
} from "@/lib/auth/serverAuth";
import { getFirestoreDoc, patchFirestoreDoc } from "@/lib/firebase/restServer";
import { recordFirestoreNotification } from "@/lib/notifications/store";
import { invalidateRecognitionServerCache } from "@/lib/recognition/serverData";
import { Complaint } from "@/types";

const StatusUpdateSchema = z.object({
  complaintId: z.string().min(2).max(120),
  status: z.enum(["reported", "under_review", "assigned", "resolved", "flagged"]),
  authorityNote: z.string().max(400).optional(),
  resolvedImageURLs: z.array(z.string().max(400)).max(5).optional(),
  demoUid: z.string().optional(),
});

const STATUS_LABELS: Record<Complaint["status"], string> = {
  reported: "Reported",
  under_review: "Under Review",
  assigned: "Assigned to Crew",
  resolved: "Resolved",
  flagged: "Flagged",
};

export async function PATCH(req: Request) {
  const rl = checkRateLimit(`status:${getClientIp(req)}`, 40, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please wait before updating more issues." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const rawBody = await req.json().catch(() => null);
  const parsed = StatusUpdateSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid status update payload." }, { status: 400 });
  }

  const { complaintId, status, authorityNote, resolvedImageURLs, demoUid } = parsed.data;

  const { caller, errorResponse } = await requireAuthenticatedCaller(req, {
    allowedRoles: ["mp", "authority", "admin"],
    allowDemoMode: true,
    demoUidHint: demoUid,
  });
  if (errorResponse || !caller) {
    return errorResponse!;
  }

  if (caller.isDemoCaller || !caller.idToken) {
    return NextResponse.json({
      ok: true,
      complaintId,
      status,
      source: "demo-client",
    });
  }

  const existing = await getFirestoreDoc<Complaint>("complaints", complaintId, caller.idToken);
  if (!existing) {
    return NextResponse.json({ error: "Complaint record not found." }, { status: 404 });
  }

  const updates: Record<string, unknown> = {
    status,
    updatedAt: new Date(),
    ...(status === "resolved" ? { resolvedAt: new Date() } : {}),
  };
  if (authorityNote !== undefined && authorityNote.trim()) {
    updates.authorityNote = authorityNote.trim();
  }
  if (resolvedImageURLs && resolvedImageURLs.length > 0) {
    updates.resolvedImageURLs = resolvedImageURLs;
  }

  const ok = await patchFirestoreDoc("complaints", complaintId, updates, caller.idToken);
  if (!ok) {
    return NextResponse.json(
      { error: "Failed to persist status update in Firestore." },
      { status: 502 }
    );
  }

  // Create genuine idempotent notification for the citizen who submitted this issue
  const recipientUid = String(existing.createdBy || "");
  if (recipientUid && !isSandboxDemoUid(recipientUid) && existing.status !== status) {
    const label = STATUS_LABELS[status] || status;
    await recordFirestoreNotification(
      {
        eventKey: `${recipientUid}__status__${complaintId}__${status}`,
        recipientUid,
        type: authorityNote?.trim() ? "authority_update" : "status_change",
        title: `Status updated: ${label}`,
        message: authorityNote?.trim()
          ? `${existing.title} — "${authorityNote.trim()}"`
          : `Your report "${existing.title}" moved to ${label}.`,
        complaintId,
        actorUid: caller.uid,
      },
      caller.idToken
    ).catch(() => {});
  }

  invalidateRecognitionServerCache();
  return NextResponse.json({
    ok: true,
    complaintId,
    status,
    updatedAt: new Date().toISOString(),
  });
}
