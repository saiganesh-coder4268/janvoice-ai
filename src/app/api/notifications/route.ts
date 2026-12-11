import { NextResponse } from "next/server";
import { requireAuthenticatedCaller } from "@/lib/auth/serverAuth";
import {
  listUserNotificationsServer,
  markNotificationReadServer,
} from "@/lib/notifications/store";

export async function GET(req: Request) {
  const { caller, errorResponse } = await requireAuthenticatedCaller(req, {
    allowDemoMode: true,
    demoUidHint: new URL(req.url).searchParams.get("demoUid"),
  });
  if (errorResponse || !caller) {
    return errorResponse!;
  }

  if (caller.isDemoCaller || !caller.idToken) {
    return NextResponse.json({
      notifications: [],
      unreadCount: 0,
      source: "demo-client",
    });
  }

  const notifications = await listUserNotificationsServer(caller.uid, caller.idToken);
  const unreadCount = notifications.filter((n) => !n.read).length;

  return NextResponse.json({
    notifications,
    unreadCount,
    source: "firestore",
  });
}

export async function PATCH(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    notificationId?: string;
    markAllRead?: boolean;
    demoUid?: string;
  };

  const { caller, errorResponse } = await requireAuthenticatedCaller(req, {
    allowDemoMode: true,
    demoUidHint: body.demoUid,
  });
  if (errorResponse || !caller) {
    return errorResponse!;
  }

  if (caller.isDemoCaller || !caller.idToken) {
    return NextResponse.json({ ok: true, source: "demo-client" });
  }

  if (body.markAllRead) {
    const list = await listUserNotificationsServer(caller.uid, caller.idToken);
    const unread = list.filter((n) => !n.read);
    await Promise.allSettled(
      unread.map((item) => markNotificationReadServer(item.id, caller.idToken))
    );
    return NextResponse.json({ ok: true, markedCount: unread.length });
  }

  if (typeof body.notificationId === "string" && body.notificationId.trim()) {
    const id = body.notificationId.trim();
    const list = await listUserNotificationsServer(caller.uid, caller.idToken);
    const target = list.find((n) => n.id === id);
    if (!target) {
      return NextResponse.json({ error: "Notification not found." }, { status: 404 });
    }
    const ok = await markNotificationReadServer(id, caller.idToken);
    return NextResponse.json({ ok });
  }

  return NextResponse.json({ error: "Specify notificationId or markAllRead." }, { status: 400 });
}
