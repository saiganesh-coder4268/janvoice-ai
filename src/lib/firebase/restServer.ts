const FIREBASE_PROJECT_ID = (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "").trim();

function isConfiguredProject(): boolean {
  return Boolean(FIREBASE_PROJECT_ID && FIREBASE_PROJECT_ID !== "janvoice-demo");
}

function baseDocUrl(collectionName: string, docId?: string): string {
  const base = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    FIREBASE_PROJECT_ID
  )}/databases/(default)/documents`;
  if (!docId) return `${base}/${encodeURIComponent(collectionName)}`;
  return `${base}/${encodeURIComponent(collectionName)}/${encodeURIComponent(docId)}`;
}

export function encodeFirestoreValue(val: unknown): Record<string, unknown> {
  if (val === null || val === undefined) return { nullValue: null };
  if (val instanceof Date) return { timestampValue: val.toISOString() };
  if (typeof val === "string") return { stringValue: val };
  if (typeof val === "boolean") return { booleanValue: val };
  if (typeof val === "number") {
    if (!Number.isFinite(val)) return { nullValue: null };
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (Array.isArray(val)) {
    return {
      arrayValue: {
        values: val.filter((item) => item !== undefined).map((item) => encodeFirestoreValue(item)),
      },
    };
  }
  if (typeof val === "object") {
    const fields: Record<string, Record<string, unknown>> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v === undefined) continue;
      fields[k] = encodeFirestoreValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

export function decodeFirestoreValue(value: Record<string, unknown> | undefined): unknown {
  if (!value || typeof value !== "object") return undefined;
  if ("nullValue" in value) return null;
  if ("stringValue" in value) return value.stringValue;
  if ("booleanValue" in value) return Boolean(value.booleanValue);
  if ("integerValue" in value) return Number(value.integerValue);
  if ("doubleValue" in value) return Number(value.doubleValue);
  if ("timestampValue" in value) return value.timestampValue;
  if ("arrayValue" in value) {
    const arr = value.arrayValue as { values?: Record<string, unknown>[] } | undefined;
    return (arr?.values || []).map((v) => decodeFirestoreValue(v));
  }
  if ("mapValue" in value) {
    const map = value.mapValue as { fields?: Record<string, Record<string, unknown>> } | undefined;
    return decodeFirestoreFields(map?.fields);
  }
  return undefined;
}

export function decodeFirestoreFields(
  fields: Record<string, Record<string, unknown>> | undefined
): Record<string, unknown> {
  if (!fields) return {};
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) {
    out[k] = decodeFirestoreValue(v);
  }
  return out;
}

function buildAuthHeaders(idToken?: string | null): HeadersInit {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (idToken) headers.Authorization = `Bearer ${idToken}`;
  return headers;
}

export async function getFirestoreDoc<T = Record<string, unknown>>(
  collectionName: string,
  docId: string,
  idToken?: string | null
): Promise<(T & { id: string }) | null> {
  if (!isConfiguredProject()) return null;
  try {
    const res = await fetch(baseDocUrl(collectionName, docId), {
      headers: buildAuthHeaders(idToken),
      signal: AbortSignal.timeout(4500),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      name?: string;
      fields?: Record<string, Record<string, unknown>>;
    };
    const resolvedId = json.name?.split("/").pop() || docId;
    return {
      ...(decodeFirestoreFields(json.fields) as T),
      id: resolvedId,
    };
  } catch {
    return null;
  }
}

export async function setFirestoreDoc(
  collectionName: string,
  docId: string,
  data: Record<string, unknown>,
  idToken?: string | null
): Promise<boolean> {
  if (!isConfiguredProject()) return false;
  const fields: Record<string, Record<string, unknown>> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v === undefined) continue;
    fields[k] = encodeFirestoreValue(v);
  }
  try {
    const res = await fetch(baseDocUrl(collectionName, docId), {
      method: "PATCH",
      headers: buildAuthHeaders(idToken),
      body: JSON.stringify({ fields }),
      signal: AbortSignal.timeout(5000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function patchFirestoreDoc(
  collectionName: string,
  docId: string,
  updates: Record<string, unknown>,
  idToken?: string | null
): Promise<boolean> {
  if (!isConfiguredProject()) return false;
  const keys = Object.keys(updates).filter((k) => updates[k] !== undefined);
  if (keys.length === 0) return true;
  const maskParams = keys.map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join("&");
  const fields: Record<string, Record<string, unknown>> = {};
  for (const k of keys) {
    fields[k] = encodeFirestoreValue(updates[k]);
  }
  try {
    const res = await fetch(`${baseDocUrl(collectionName, docId)}?${maskParams}`, {
      method: "PATCH",
      headers: buildAuthHeaders(idToken),
      body: JSON.stringify({ fields }),
      signal: AbortSignal.timeout(5000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function deleteFirestoreDoc(
  collectionName: string,
  docId: string,
  idToken?: string | null
): Promise<boolean> {
  if (!isConfiguredProject()) return false;
  try {
    const res = await fetch(baseDocUrl(collectionName, docId), {
      method: "DELETE",
      headers: buildAuthHeaders(idToken),
      signal: AbortSignal.timeout(4500),
    });
    return res.ok || res.status === 404;
  } catch {
    return false;
  }
}

export async function queryFirestoreCollection<T = Record<string, unknown>>(
  collectionName: string,
  opts: {
    whereEquals?: Array<{ field: string; value: string | boolean | number }>;
    orderByField?: string;
    orderDirection?: "ASCENDING" | "DESCENDING";
    limit?: number;
    idToken?: string | null;
  } = {}
): Promise<Array<T & { id: string }>> {
  if (!isConfiguredProject()) return [];
  const parentUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    FIREBASE_PROJECT_ID
  )}/databases/(default)/documents:runQuery`;

  const filters = (opts.whereEquals || []).map((f) => ({
    fieldFilter: {
      field: { fieldPath: f.field },
      op: "EQUAL",
      value: encodeFirestoreValue(f.value),
    },
  }));

  const structuredQuery: Record<string, unknown> = {
    from: [{ collectionId: collectionName }],
    limit: opts.limit ?? 100,
  };

  if (filters.length === 1) {
    structuredQuery.where = filters[0];
  } else if (filters.length > 1) {
    structuredQuery.where = {
      compositeFilter: {
        op: "AND",
        filters,
      },
    };
  }

  if (opts.orderByField) {
    structuredQuery.orderBy = [
      {
        field: { fieldPath: opts.orderByField },
        direction: opts.orderDirection || "DESCENDING",
      },
    ];
  }

  try {
    const res = await fetch(parentUrl, {
      method: "POST",
      headers: buildAuthHeaders(opts.idToken),
      body: JSON.stringify({ structuredQuery }),
      signal: AbortSignal.timeout(5500),
      cache: "no-store",
    });
    if (!res.ok) {
      if (res.status >= 400 && res.status !== 404) {
        console.warn(`[FirestoreREST] GET ${collectionName} returned HTTP ${res.status}`);
      }
      return [];
    }
    const rows = (await res.json()) as Array<{
      document?: { name?: string; fields?: Record<string, Record<string, unknown>> };
    }>;
    const out: Array<T & { id: string }> = [];
    for (const row of rows) {
      if (!row.document?.fields) continue;
      const id = row.document.name?.split("/").pop() || "";
      if (!id) continue;
      out.push({
        ...(decodeFirestoreFields(row.document.fields) as T),
        id,
      });
    }
    return out;
  } catch {
    return [];
  }
}

export interface CollectionListResult<T> {
  docs: Array<T & { id: string }>;
  httpStatus: number;
  permissionDenied: boolean;
}

export async function listFirestoreCollectionWithStatus<T = Record<string, unknown>>(
  collectionName: string,
  pageSize = 300,
  idToken?: string | null
): Promise<CollectionListResult<T>> {
  if (!isConfiguredProject()) {
    return { docs: [], httpStatus: 0, permissionDenied: false };
  }
  const safePageSize = Math.min(300, Math.max(1, pageSize));
  const allDocs: Array<T & { id: string }> = [];
  let pageToken: string | undefined;
  let lastStatus = 200;

  try {
    for (let page = 0; page < 5; page += 1) {
      const qs = new URLSearchParams({ pageSize: String(safePageSize) });
      if (pageToken) qs.set("pageToken", pageToken);

      const res = await fetch(`${baseDocUrl(collectionName)}?${qs.toString()}`, {
        headers: buildAuthHeaders(idToken),
        signal: AbortSignal.timeout(5500),
        cache: "no-store",
      });
      lastStatus = res.status;
      if (!res.ok) {
        if (res.status >= 400 && res.status !== 404) {
          console.warn(`[FirestoreREST] GET ${collectionName} returned HTTP ${res.status}`);
        }
        return {
          docs: allDocs,
          httpStatus: res.status,
          permissionDenied: res.status === 401 || res.status === 403,
        };
      }
      const json = (await res.json()) as {
        documents?: Array<{ name?: string; fields?: Record<string, Record<string, unknown>> }>;
        nextPageToken?: string;
      };
      const pageDocs = (json.documents || [])
        .map((docItem) => {
          const id = docItem.name?.split("/").pop() || "";
          return {
            ...(decodeFirestoreFields(docItem.fields) as T),
            id,
          };
        })
        .filter((d) => Boolean(d.id));
      allDocs.push(...pageDocs);

      if (!json.nextPageToken || pageSize <= safePageSize && page === 0 && !json.nextPageToken) {
        break;
      }
      pageToken = json.nextPageToken;
    }
    return { docs: allDocs, httpStatus: lastStatus, permissionDenied: false };
  } catch {
    return { docs: allDocs, httpStatus: 0, permissionDenied: false };
  }
}

export async function listFirestoreCollection<T = Record<string, unknown>>(
  collectionName: string,
  pageSize = 300,
  idToken?: string | null
): Promise<Array<T & { id: string }>> {
  const result = await listFirestoreCollectionWithStatus<T>(collectionName, pageSize, idToken);
  return result.docs;
}
