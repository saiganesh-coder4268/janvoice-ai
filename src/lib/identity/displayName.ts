const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/g;
const HTML_TAG_RE = /<[^>]*>/g;

export function sanitizeDisplayText(raw: string, maxLen = 48): string {
  return raw
    .replace(HTML_TAG_RE, "")
    .replace(CONTROL_CHARS_RE, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

export function isSensitiveIdentityText(raw: string): boolean {
  const s = raw.trim();
  if (!s) return true;
  if (s.includes("@")) return true;
  if (/^\+?\d[\d\s-]{6,}$/.test(s)) return true;
  const lower = s.toLowerCase();
  return (
    lower === "citizen" ||
    lower === "anonymous contributor" ||
    lower === "private contributor" ||
    lower === "contributor"
  );
}

/**
 * Extracts a safe default display name from the local-part before `@` of an email
 * without ever leaking domains or full email addresses publicly.
 */
export function deriveEmailDefaultName(email?: string | null): string {
  if (typeof email !== "string") return "";
  const trimmed = email.trim();
  if (!trimmed) return "";
  const atIndex = trimmed.indexOf("@");
  const rawLocal = atIndex > 0 ? trimmed.slice(0, atIndex) : trimmed;
  const cleaned = sanitizeDisplayText(rawLocal, 48);
  if (cleaned.length < 2 || isSensitiveIdentityText(cleaned)) return "";
  return cleaned;
}

/**
 * Resolves the active profile display name:
 * 1. Explicit custom/saved profile name (`publicName` or `storedName`)
 * 2. Default derived from email local-part (`deriveEmailDefaultName(email)`)
 * 3. Auth provider / legacy fallback (`providerDisplayName` / `authDisplayName` / `firstLoggedName`)
 */
export function resolveProfileDisplayName(params: {
  publicName?: string | null;
  storedName?: string | null;
  email?: string | null;
  providerDisplayName?: string | null;
  authDisplayName?: string | null;
  firstLoggedName?: string | null;
}): string {
  const emailDefault = deriveEmailDefaultName(params.email);
  const candidates = [
    params.publicName,
    params.storedName,
    emailDefault,
    params.providerDisplayName,
    params.authDisplayName,
    params.firstLoggedName,
  ];
  for (const raw of candidates) {
    if (typeof raw !== "string") continue;
    const cleaned = sanitizeDisplayText(raw, 48);
    if (cleaned.length >= 2 && !isSensitiveIdentityText(cleaned)) {
      return cleaned;
    }
  }
  return "";
}
