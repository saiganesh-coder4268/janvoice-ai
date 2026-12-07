"use client";

import { useState } from "react";
import { Languages, Loader2, X } from "lucide-react";
import { useI18n } from "@/lib/i18n/I18nContext";
import { Locale, SUPPORTED_LOCALES } from "@/lib/i18n/types";

interface TranslatedResult {
  title?: string;
  description: string;
  targetLanguage: Locale;
  unavailable?: boolean;
}

const memoryCache = new Map<string, TranslatedResult>();

interface ComplaintTranslatorProps {
  complaintId?: string;
  title?: string;
  description: string;
  compact?: boolean;
}

/**
 * Translates complaint text on demand between English, Telugu, and Hindi while
 * strictly preserving the original submission untouched above it.
 */
export function ComplaintTranslator({
  complaintId,
  title,
  description,
  compact = false,
}: ComplaintTranslatorProps) {
  const { locale, t } = useI18n();
  const [manualTarget, setManualTarget] = useState<Locale | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<TranslatedResult | null>(null);

  const targetLang = manualTarget ?? locale;

  const runTranslation = async (lang: Locale) => {
    setManualTarget(lang);
    setIsOpen(true);

    const cacheKey = `${complaintId || description.slice(0, 48)}::${title || ""}::${lang}`;
    const cached = memoryCache.get(cacheKey);
    if (cached) {
      setResult(cached);
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description,
          targetLanguage: lang,
        }),
      });
      const data = await res.json();
      if (res.ok && typeof data.description === "string") {
        const next: TranslatedResult = {
          title: data.title,
          description: data.description,
          targetLanguage: lang,
          unavailable: Boolean(data.unavailable),
        };
        if (!next.unavailable) {
          memoryCache.set(cacheKey, next);
        }
        setResult(next);
      } else {
        setResult({
          title,
          description,
          targetLanguage: lang,
          unavailable: true,
        });
      }
    } catch {
      setResult({
        title,
        description,
        targetLanguage: lang,
        unavailable: true,
      });
    } finally {
      setIsLoading(false);
    }
  };

  const targetMeta = SUPPORTED_LOCALES.find((l) => l.code === targetLang) || SUPPORTED_LOCALES[0];

  return (
    <div className="space-y-2">
      {/* Trigger Action Row */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => (isOpen ? setIsOpen(false) : runTranslation(targetLang))}
          className={`inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/50 hover:bg-muted text-foreground transition-colors cursor-pointer ${
            compact ? "px-2.5 py-1 text-[11px]" : "px-3 py-1 text-xs"
          } font-medium`}
        >
          <Languages className="w-3.5 h-3.5 text-blue-600 shrink-0" />
          <span>{isOpen ? t.language.hideTranslation : t.language.translateComplaint}</span>
        </button>

        {/* Direct Target Language Pills (EN / తెలుగు / हिन्दी) */}
        <div className="inline-flex items-center gap-1">
          {SUPPORTED_LOCALES.map((item) => {
            const isSelected = isOpen && targetLang === item.code;
            return (
              <button
                key={item.code}
                type="button"
                onClick={() => runTranslation(item.code)}
                className={`px-2 py-0.5 rounded-sm text-[11px] font-medium transition-colors cursor-pointer ${
                  isSelected
                    ? "bg-blue-600 text-white"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/70"
                }`}
                title={`${t.language.translateComplaint}: ${item.nativeName}`}
              >
                {item.code === "en" ? "EN" : item.nativeName}
              </button>
            );
          })}
        </div>
      </div>

      {/* Separate Translated Panel (Original Submission Remains Preserved Above) */}
      {isOpen && (
        <div className="rounded-md border border-blue-500/25 bg-blue-500/5 p-3 space-y-1.5 text-left">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-mono uppercase tracking-wider text-blue-700 dark:text-blue-300 font-semibold">
              {t.language.translatedTo} {targetMeta.nativeName}
            </span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label={t.language.hideTranslation}
              className="p-0.5 text-muted-foreground hover:text-foreground rounded-full transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {isLoading ? (
            <div className="flex items-center gap-2 text-xs text-muted-foreground py-1">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
              <span>{t.language.translating}</span>
            </div>
          ) : result?.unavailable ? (
            <p className="text-xs text-muted-foreground italic">
              {t.language.translationUnavailable}
            </p>
          ) : result ? (
            <div className="space-y-1">
              {result.title && (
                <p className="text-xs font-semibold text-foreground">{result.title}</p>
              )}
              <p className="text-xs sm:text-sm text-foreground/90 leading-relaxed">
                {result.description}
              </p>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
