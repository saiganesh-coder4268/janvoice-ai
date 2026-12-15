import type { Locale } from "@/lib/i18n/types";

const INTL_LOCALE_MAP: Record<Locale, string> = {
  en: "en-IN",
  te: "te-IN",
  hi: "hi-IN",
};

/**
 * Safely normalizes ISO strings, numbers, Date objects, and Firestore Timestamps into a valid Date.
 */
export function parseCivicDate(raw: unknown): Date | null {
  if (!raw) return null;
  if (raw instanceof Date) {
    return Number.isNaN(raw.getTime()) ? null : raw;
  }
  if (typeof raw === "number" || typeof raw === "string") {
    const parsed = new Date(raw);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  const maybeDoc = raw as { toDate?: () => Date; seconds?: number };
  if (typeof maybeDoc.toDate === "function") {
    const d = maybeDoc.toDate();
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof maybeDoc.seconds === "number") {
    const d = new Date(maybeDoc.seconds * 1000);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

/**
 * Formats dates strictly in Day-Month-Year order (e.g., "15 Dec 2026" or "15 Dec")
 * across English, Telugu, and Hindi regardless of the browser's OS region setting.
 */
export function formatCivicDate(
  raw: unknown,
  locale: Locale = "en",
  options?: { includeYear?: boolean; includeTime?: boolean }
): string {
  const date = parseCivicDate(raw);
  if (!date) return "";

  const intlLocale = INTL_LOCALE_MAP[locale] || "en-IN";
  const includeYear = options?.includeYear !== false;
  const includeTime = options?.includeTime === true;

  try {
    const parts = new Intl.DateTimeFormat(intlLocale, {
      day: "numeric",
      month: "short",
      ...(includeYear ? { year: "numeric" } : {}),
    }).formatToParts(date);

    const dayPart = parts.find((p) => p.type === "day")?.value;
    const monthPart = parts.find((p) => p.type === "month")?.value;
    const yearPart = parts.find((p) => p.type === "year")?.value;

    let dateLabel = "";
    if (dayPart && monthPart) {
      dateLabel = includeYear && yearPart
        ? `${dayPart} ${monthPart} ${yearPart}`
        : `${dayPart} ${monthPart}`;
    } else {
      dateLabel = new Intl.DateTimeFormat("en-IN", {
        day: "numeric",
        month: "short",
        ...(includeYear ? { year: "numeric" } : {}),
      }).format(date);
    }

    if (includeTime) {
      const timeStr = new Intl.DateTimeFormat(intlLocale, {
        hour: "2-digit",
        minute: "2-digit",
      }).format(date);
      return `${dateLabel}, ${timeStr}`;
    }
    return dateLabel;
  } catch {
    return "";
  }
}
