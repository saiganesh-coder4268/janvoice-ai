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
import { evaluateCivicContributions } from "@/lib/recognition/engine";
import {
  fetchAccessibleUserPrefsMap,
  fetchServerRecognitionInputs,
  invalidateRecognitionServerCache,
} from "@/lib/recognition/serverData";

const AppreciateSchema = z.object({
  targetUid: z.string().min(2).max(128),
  demoUid: z.string().optional(),
});

export async function POST(req: Request) {
  const rl = checkRateLimit(`appreciate:${getClientIp(req)}`, 40, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many appreciation requests. Please wait before trying again." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const rawBody = await req.json().catch(() => null);
  const parsed = AppreciateSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid contributor identifier." }, { status: 400 });
  }

  const { targetUid, demoUid } = parsed.data;
  const { caller, errorResponse } = await requireAuthenticatedCaller(req, {
    allowDemoMode: true,
    demoUidHint: demoUid,
  });
  if (errorResponse || !caller) {
    return errorResponse!;
  }

  // Prevent self-appreciation strictly on the backend
  if (caller.uid === targetUid) {
    return NextResponse.json(
      { error: "Self-appreciation is not permitted." },
      { status: 403 }
    );
  }

  if (caller.isDemoCaller || !caller.idToken) {
    return NextResponse.json({
      ok: true,
      targetUid,
      appreciated: true,
      source: "demo-client",
    });
  }

  // Verify target has an eligible public civic contribution before recording appreciation
  const { complaints, aiAnalyses, votes, appreciations, dataSource } =
    await fetchServerRecognitionInputs([], false);
  const userPrefsMap = await fetchAccessibleUserPrefsMap(complaints, caller);
  const evalResult = evaluateCivicContributions({
    complaints,
    aiAnalyses,
    votes,
    appreciations,
    userPrefsMap,
    dataSource,
    viewerUid: caller.uid,
  });

  const targetContributor = evalResult.contributors.find((c) => c.uid === targetUid);
  if (!targetContributor || targetContributor.eligibleReportsCount < 1) {
    return NextResponse.json(
      { error: "Contributor has no eligible public reports to appreciate." },
      { status: 404 }
    );
  }

  const docId = `${targetUid}__${caller.uid}`;
  const existing = await getFirestoreDoc("contributorAppreciations", docId, caller.idToken);

  if (existing) {
    const removed = await deleteFirestoreDoc("contributorAppreciations", docId, caller.idToken);
    if (!removed) {
      return NextResponse.json({ error: "Could not remove appreciation." }, { status: 502 });
    }
    invalidateRecognitionServerCache();
    return NextResponse.json({
      ok: true,
      targetUid,
      appreciated: false,
      appreciationCount: Math.max(0, (targetContributor.appreciationCount || 1) - 1),
    });
  }

  const created = await setFirestoreDoc(
    "contributorAppreciations",
    docId,
    {
      targetUid,
      fromUid: caller.uid,
      createdAt: new Date(),
    },
    caller.idToken
  );

  if (!created) {
    return NextResponse.json({ error: "Could not record appreciation." }, { status: 502 });
  }

  if (!isSandboxDemoUid(targetUid)) {
    await recordFirestoreNotification(
      {
        eventKey: `${targetUid}__kudos__${caller.uid}`,
        recipientUid: targetUid,
        type: "appreciation",
        title: "Civic appreciation received",
        message: "A community member appreciated your civic contributions.",
        actorUid: caller.uid,
      },
      caller.idToken
    ).catch(() => {});
  }

  invalidateRecognitionServerCache();
  return NextResponse.json({
    ok: true,
    targetUid,
    appreciated: true,
    appreciationCount: (targetContributor.appreciationCount || 0) + 1,
  });
}
