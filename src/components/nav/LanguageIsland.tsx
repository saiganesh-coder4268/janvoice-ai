"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Languages } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useI18n } from "@/lib/i18n/I18nContext";
import { SUPPORTED_LOCALES } from "@/lib/i18n/types";

interface LanguageIslandProps {
  /** Compact bare pill styling when embedded in full-width workspace headers */
  compactSurface?: boolean;
}

const POPOVER_SPRING = {
  type: "spring" as const,
  stiffness: 450,
  damping: 33,
  mass: 0.72,
};

/**
 * Floating language switcher capsule anchored cleanly beside the JanVoice mark
 * to balance left and right header zones while keeping the Dynamic Island centered.
 */
export function LanguageIsland({ compactSurface = false }: LanguageIslandProps) {
  const { locale, setLocale, t } = useI18n();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const current =
    SUPPORTED_LOCALES.find((l) => l.code === locale) || SUPPORTED_LOCALES[0];

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  return (
    <div ref={containerRef} className="relative flex items-center shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${t.language.switchLanguage}: ${current.nativeName}`}
        className={`inline-flex h-11 items-center gap-1.5 rounded-[14px] px-3 text-xs font-medium text-foreground transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/60 ${
          compactSurface
            ? "border border-border/80 bg-background/85 hover:bg-muted/85"
            : "janvoice-dock-surface hover:-translate-y-px"
        } ${open ? "ring-1 ring-blue-600/25" : ""}`}
      >
        <Languages className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
        <span className="sm:hidden leading-none">{current.shortLabel}</span>
        <span className="hidden sm:inline leading-none">
          {current.code === "en" ? "EN" : current.nativeName}
        </span>
        <ChevronDown
          className={`h-3 w-3 text-muted-foreground transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            key="left-lang-popover"
            initial={{ opacity: 0, y: -4, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.96 }}
            transition={POPOVER_SPRING}
            role="listbox"
            aria-label={t.language.switchLanguage}
            className="absolute left-0 top-[calc(100%+8px)] w-44 rounded-[14px] border border-border bg-card shadow-[0_14px_36px_-8px_rgba(15,23,42,0.18)] p-1.5 z-[95]"
          >
            <div className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              {t.language.switchLanguage}
            </div>
            {SUPPORTED_LOCALES.map((item) => {
              const active = item.code === locale;
              return (
                <button
                  key={item.code}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => {
                    setLocale(item.code);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-[9px] text-xs transition-colors cursor-pointer ${
                    active
                      ? "bg-blue-600/10 text-blue-600 dark:text-blue-400 font-semibold"
                      : "text-foreground hover:bg-muted/85 font-medium"
                  }`}
                >
                  <span>{item.nativeName}</span>
                  {active && <Check className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400 shrink-0" />}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
