import { NextResponse } from "next/server";
import { z } from "zod";
import {
  checkRateLimit,
  getClientIp,
  isSandboxDemoUid,
  requireAuthenticatedCaller,
} from "@/lib/auth/serverAuth";
import {
  deleteFirestoreDoc,
  getFirestoreDoc,
  setFirestoreDoc,
} from "@/lib/firebase/restServer";
import { recordFirestoreNotification } from "@/lib/notifications/store";
import { invalidateRecognitionServerCache } from "@/lib/recognition/serverData";
import { Complaint } from "@/types";

const SupportSchema = z.object({
  complaintId: z.string().min(2).max(120),
  demoUid: z.string().optional(),
});

export async function POST(req: Request) {
  const rl = checkRateLimit(`support:${getClientIp(req)}`, 45, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many support requests. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const rawBody = await req.json().catch(() => null);
  const parsed = SupportSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid complaintId." }, { status: 400 });
  }

  const { complaintId, demoUid } = parsed.data;
  const { caller, errorResponse } = await requireAuthenticatedCaller(req, {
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
      supported: true,
      source: "demo-client",
    });
  }

  const complaint = await getFirestoreDoc<Complaint>("complaints", complaintId, caller.idToken);
  if (!complaint) {
    return NextResponse.json({ error: "Complaint not found." }, { status: 404 });
  }
  if (complaint.status === "flagged" || complaint.archived) {
    return NextResponse.json(
      { error: "Cannot endorse flagged or archived reports." },
      { status: 400 }
    );
  }

  const voteId = `${complaintId}_${caller.uid}`;
  const existingVote = await getFirestoreDoc("communityVotes", voteId, caller.idToken);

  if (existingVote) {
    const deleted = await deleteFirestoreDoc("communityVotes", voteId, caller.idToken);
    if (!deleted) {
      return NextResponse.json({ error: "Could not remove support." }, { status: 502 });
    }
    invalidateRecognitionServerCache();
    return NextResponse.json({
      ok: true,
      complaintId,
      supported: false,
    });
  }

  const created = await setFirestoreDoc(
    "communityVotes",
    voteId,
    {
      complaintId,
      userId: caller.uid,
      vote: "yes",
      timestamp: new Date(),
    },
    caller.idToken
  );

  if (!created) {
    return NextResponse.json({ error: "Could not record support." }, { status: 502 });
  }

  // Idempotent notification for complaint author (never self-notify)
  const recipientUid = String(complaint.createdBy || "");
  if (
    recipientUid &&
    recipientUid !== caller.uid &&
    !isSandboxDemoUid(recipientUid)
  ) {
    await recordFirestoreNotification(
      {
        eventKey: `${recipientUid}__vote__${complaintId}__${caller.uid}`,
        recipientUid,
        type: "appreciation",
        title: "A citizen corroborated your report",
        message: `Someone supported "${complaint.title}" in your community.`,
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
    supported: true,
  });
}
