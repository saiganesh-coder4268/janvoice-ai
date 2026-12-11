/**
 * Client/server Gemini civic triage pipeline types and helper reference.
 * Server-side calls run through `/api/transcribe`, `/api/complaints/structure`,
 * `/api/complaints`, `/api/translate`, and `/api/recommendations` using `@google/genai`.
 */

export async function requestStructuredPreview(params: {
  transcript: string;
  ward?: string;
  address?: string;
  idToken?: string | null;
}) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (params.idToken) {
    headers.Authorization = `Bearer ${params.idToken}`;
  }
  const res = await fetch("/api/complaints/structure", {
    method: "POST",
    headers,
    body: JSON.stringify({
      transcript: params.transcript,
      ward: params.ward,
      address: params.address,
    }),
  });
  if (!res.ok) {
    throw new Error(`Structure preview failed (HTTP ${res.status})`);
  }
  return res.json();
}
