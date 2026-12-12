"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Languages, Loader2, RotateCcw, X } from "lucide-react";
import { useI18n } from "@/lib/i18n/I18nContext";
import { Locale, SUPPORTED_LOCALES } from "@/lib/i18n/types";

interface TranslatedResult {
  title?: string;
  description: string;
  targetLanguage: Locale;
  unavailable?: boolean;
  errorMessage?: string;
}

const memoryCache = new Map<string, TranslatedResult>();

interface ComplaintTranslatorProps {
  complaintId?: string;
  title?: string;
  description: string;
  compact?: boolean;
  variant?: "default" | "dropdown";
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
  variant = "default",
}: ComplaintTranslatorProps) {
  const { locale, t } = useI18n();
  const [manualTarget, setManualTarget] = useState<Locale | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<TranslatedResult | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const inFlightKeyRef = useRef<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const targetLang = manualTarget ?? locale;

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
      inFlightKeyRef.current = null;
    };
  }, [complaintId, description]);

  useEffect(() => {
    if (variant !== "dropdown" || !menuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [variant, menuOpen]);

  const runTranslation = useCallback(
    async (lang: Locale) => {
      setManualTarget(lang);
      setIsOpen(true);
      setMenuOpen(false);

      const cacheKey = `${complaintId || description.slice(0, 48)}::${title || ""}::${lang}`;
      const cached = memoryCache.get(cacheKey);
      if (cached) {
        abortRef.current?.abort();
        inFlightKeyRef.current = null;
        setIsLoading(false);
        setResult(cached);
        return;
      }

      if (
        inFlightKeyRef.current === cacheKey &&
        abortRef.current &&
        !abortRef.current.signal.aborted
      ) {
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      inFlightKeyRef.current = cacheKey;

      setIsLoading(true);
      setResult(null);
      try {
        const res = await fetch("/api/translate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            title,
            description,
            targetLanguage: lang,
          }),
        });
        if (controller.signal.aborted) return;

        const data = (await res.json().catch(() => ({}))) as {
          title?: string;
          description?: string;
          unavailable?: boolean;
          error?: string;
        };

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
            errorMessage:
              res.status === 429
                ? t.mapCard.translationError
                : data.error || t.mapCard.translationError,
          });
        }
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setResult({
          title,
          description,
          targetLanguage: lang,
          unavailable: true,
          errorMessage: t.mapCard.translationError,
        });
      } finally {
        if (!controller.signal.aborted) {
          inFlightKeyRef.current = null;
          setIsLoading(false);
        }
      }
    },
    [complaintId, description, t.mapCard.translationError, title]
  );

  const targetMeta = SUPPORTED_LOCALES.find((l) => l.code === targetLang) || SUPPORTED_LOCALES[0];
  const compactLangLabel = targetMeta.code === "en" ? "EN" : targetMeta.nativeName;

  if (variant === "dropdown") {
    return (
      <div className="space-y-2">
        <div ref={dropdownRef} className="relative inline-block">
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-haspopup="listbox"
            aria-expanded={menuOpen}
            aria-label={`${t.language.translateComplaint}: ${targetMeta.nativeName}`}
            className="inline-flex items-center gap-1.5 min-h-[44px] md:min-h-[34px] px-3 py-1.5 rounded-lg border border-border bg-muted/60 hover:bg-muted text-foreground text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1"
          >
            <Languages className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>{t.language.translateComplaint}</span>
            <span aria-hidden="true" className="text-muted-foreground">·</span>
            <span className="font-semibold">{compactLangLabel}</span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-muted-foreground transition-transform duration-150 ${
                menuOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {menuOpen && (
            <div
              role="listbox"
              aria-label={t.language.translateComplaint}
              className="absolute left-0 top-[calc(100%+6px)] min-w-[152px] rounded-lg border border-border bg-card shadow-lg p-1 z-30"
            >
              {SUPPORTED_LOCALES.map((item) => {
                const isSelected = isOpen && targetLang === item.code;
                return (
                  <button
                    key={item.code}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => void runTranslation(item.code)}
                    className={`w-full flex items-center justify-between gap-2 min-h-[44px] md:min-h-[34px] px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                      isSelected
                        ? "bg-blue-600/10 text-blue-700 dark:text-blue-300 font-semibold"
                        : "text-foreground hover:bg-muted"
                    }`}
                  >
                    <span>{item.code === "en" ? "EN · English" : item.nativeName}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {isOpen && (
          <div className="rounded-lg border border-blue-500/25 bg-blue-500/5 p-3 space-y-1.5 text-left">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] uppercase tracking-wider text-blue-700 dark:text-blue-300 font-semibold">
                {t.language.translatedTo} {targetMeta.nativeName}
              </span>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label={t.language.hideTranslation}
                className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] md:min-h-[26px] md:min-w-[26px] -m-1.5 md:m-0 text-muted-foreground hover:text-foreground rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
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
              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <p className="text-xs text-muted-foreground">
                  {result.errorMessage || t.language.translationUnavailable}
                </p>
                <button
                  type="button"
                  onClick={() => void runTranslation(targetLang)}
                  className="inline-flex items-center gap-1 min-h-[44px] md:min-h-[28px] px-2.5 py-1 rounded-md border border-border bg-card hover:bg-muted text-xs font-medium text-foreground cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>{t.mapCard.retry}</span>
                </button>
              </div>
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
