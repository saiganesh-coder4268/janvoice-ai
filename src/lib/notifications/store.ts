import { AppNotification } from "@/types";
import {
  patchFirestoreDoc,
  queryFirestoreCollection,
  setFirestoreDoc,
} from "@/lib/firebase/restServer";

const DEMO_NOTIFICATIONS_KEY = "janvoice_demo_notifications_v1";
export const DEMO_NOTIFICATIONS_EVENT = "janvoice-demo-notifications";

export function buildNotificationId(eventKey: string): string {
  return eventKey.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 120);
}

/**
 * Idempotently persists a genuine user notification in Firestore.
 * Uses deterministic eventKey as document ID so retries/duplicate listeners never create duplicate alerts.
 */
export async function recordFirestoreNotification(
  input: Omit<AppNotification, "id" | "read" | "createdAt">,
  idToken?: string | null
): Promise<AppNotification | null> {
  if (!input.recipientUid || !input.eventKey) return null;
  const id = buildNotificationId(input.eventKey);
  const notification: AppNotification = {
    ...input,
    id,
    read: false,
    readAt: null,
    createdAt: new Date().toISOString(),
  };
  const ok = await setFirestoreDoc(
    "notifications",
    id,
    {
      eventKey: notification.eventKey,
      recipientUid: notification.recipientUid,
      type: notification.type,
      title: notification.title,
      message: notification.message,
      ...(notification.complaintId ? { complaintId: notification.complaintId } : {}),
      ...(notification.badgeId ? { badgeId: notification.badgeId } : {}),
      ...(notification.actorUid ? { actorUid: notification.actorUid } : {}),
      read: false,
      readAt: null,
      createdAt: new Date(),
    },
    idToken
  );
  return ok ? notification : null;
}

export async function listUserNotificationsServer(
  uid: string,
  idToken?: string | null
): Promise<AppNotification[]> {
  if (!uid) return [];
  const docs = await queryFirestoreCollection<AppNotification>("notifications", {
    whereEquals: [{ field: "recipientUid", value: uid }],
    limit: 50,
    idToken,
  });
  return docs
    .map((d) => ({
      ...d,
      read: Boolean(d.read),
      createdAt: d.createdAt || new Date().toISOString(),
    }))
    .sort(
      (a, b) =>
        new Date(b.createdAt as string).getTime() - new Date(a.createdAt as string).getTime()
    );
}

export async function markNotificationReadServer(
  notificationId: string,
  idToken?: string | null
): Promise<boolean> {
  return patchFirestoreDoc(
    "notifications",
    notificationId,
    {
      read: true,
      readAt: new Date(),
    },
    idToken
  );
}

// Client-only Demo Sandbox helpers (isolated strictly to explicit demo sessions)
export function getDemoNotificationsClient(uid: string): AppNotification[] {
  if (typeof window === "undefined" || !uid) return [];
  try {
    const raw = window.localStorage.getItem(DEMO_NOTIFICATIONS_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as AppNotification[];
    return list
      .filter((n) => n.recipientUid === uid)
      .sort(
        (a, b) =>
          new Date(b.createdAt as string).getTime() - new Date(a.createdAt as string).getTime()
      );
  } catch {
    return [];
  }
}

export function pushDemoNotificationClient(
  input: Omit<AppNotification, "id" | "read" | "createdAt">
): void {
  if (typeof window === "undefined" || !input.recipientUid || !input.eventKey) return;
  try {
    const raw = window.localStorage.getItem(DEMO_NOTIFICATIONS_KEY);
    const list: AppNotification[] = raw ? (JSON.parse(raw) as AppNotification[]) : [];
    const id = buildNotificationId(input.eventKey);
    if (list.some((n) => n.id === id)) return;
    const next: AppNotification[] = [
      {
        ...input,
        id,
        read: false,
        readAt: null,
        createdAt: new Date().toISOString(),
      },
      ...list,
    ].slice(0, 60);
    window.localStorage.setItem(DEMO_NOTIFICATIONS_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(DEMO_NOTIFICATIONS_EVENT));
  } catch {
    // ignore storage quota errors
  }
}

export function markDemoNotificationsReadClient(uid: string, ids?: string[]): void {
  if (typeof window === "undefined" || !uid) return;
  try {
    const raw = window.localStorage.getItem(DEMO_NOTIFICATIONS_KEY);
    if (!raw) return;
    const list = JSON.parse(raw) as AppNotification[];
    const idSet = ids ? new Set(ids) : null;
    const nowIso = new Date().toISOString();
    const next = list.map((item) => {
      if (item.recipientUid !== uid) return item;
      if (idSet && !idSet.has(item.id)) return item;
      return { ...item, read: true, readAt: nowIso };
    });
    window.localStorage.setItem(DEMO_NOTIFICATIONS_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(DEMO_NOTIFICATIONS_EVENT));
  } catch {
    // ignore
  }
}
