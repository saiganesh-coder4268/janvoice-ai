"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";
import { Locale, TranslationDictionary } from "./types";
import { en } from "./locales/en";
import { te } from "./locales/te";
import { hi } from "./locales/hi";

const STORAGE_KEY = "janvoice_language";
const LOCALE_EVENT = "janvoice-language-change";

const LOCALE_MAP: Record<Locale, TranslationDictionary> = {
  en,
  te,
  hi,
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Recursively falls back to English if any key is missing in a locale dictionary.
 */
function mergeWithFallback<T>(base: T, override: unknown): T {
  if (!isPlainObject(base) || !isPlainObject(override)) {
    return (override !== undefined ? override : base) as T;
  }

  const result: Record<string, unknown> = { ...base };
  for (const key of Object.keys(base)) {
    const baseVal = (base as Record<string, unknown>)[key];
    const overrideVal = override[key];
    if (overrideVal === undefined) {
      result[key] = baseVal;
    } else if (isPlainObject(baseVal) && isPlainObject(overrideVal)) {
      result[key] = mergeWithFallback(baseVal, overrideVal);
    } else {
      result[key] = overrideVal;
    }
  }
  return result as T;
}

function getClientSnapshot(): Locale {
  if (typeof window === "undefined") return "en";
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "en" || saved === "te" || saved === "hi") {
      return saved;
    }
  } catch {
    // Ignore storage read errors
  }
  return "en";
}

function getServerSnapshot(): Locale {
  return "en";
}

function subscribeLocale(onStoreChange: () => void) {
  if (typeof window === "undefined") return () => {};
  const handler = () => onStoreChange();
  window.addEventListener("storage", handler);
  window.addEventListener(LOCALE_EVENT, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(LOCALE_EVENT, handler);
  };
}

interface I18nContextValue {
  locale: Locale;
  setLocale: (next: Locale) => void;
  t: TranslationDictionary;
}

const I18nContext = createContext<I18nContextValue>({
  locale: "en",
  setLocale: () => {},
  t: en,
});

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const locale = useSyncExternalStore(subscribeLocale, getClientSnapshot, getServerSnapshot);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = locale;
    }
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
      window.dispatchEvent(new Event(LOCALE_EVENT));
    } catch {
      // Ignore storage failures in private browsing
    }
    if (typeof document !== "undefined") {
      document.documentElement.lang = next;
    }
  }, []);

  const t = useMemo(() => {
    if (locale === "en") return en;
    return mergeWithFallback(en, LOCALE_MAP[locale]);
  }, [locale]);

  const value = useMemo(() => ({ locale, setLocale, t }), [locale, setLocale, t]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}
