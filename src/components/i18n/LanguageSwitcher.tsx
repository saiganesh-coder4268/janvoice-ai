"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Languages } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useI18n } from "@/lib/i18n/I18nContext";
import { SUPPORTED_LOCALES } from "@/lib/i18n/types";

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { locale, setLocale, t } = useI18n();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const current = SUPPORTED_LOCALES.find((l) => l.code === locale) || SUPPORTED_LOCALES[0];

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, []);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${t.language.switchLanguage}: ${current.nativeName}`}
        className={`inline-flex items-center gap-1.5 rounded-md border border-border bg-background hover:bg-muted/70 transition-colors cursor-pointer text-xs font-medium text-foreground ${
          compact ? "px-2.5 py-1.5" : "px-3 py-1.5"
        }`}
      >
        <Languages className="w-3.5 h-3.5 text-blue-600 shrink-0" />
        <span className="leading-none">
          {compact ? current.shortLabel : current.code === "en" ? "EN" : current.nativeName}
        </span>
        <ChevronDown
          className={`w-3 h-3 text-muted-foreground transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="listbox"
            aria-label={t.language.switchLanguage}
            initial={{ opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: 0.15 }}
            className="absolute right-0 mt-1.5 w-40 rounded-md bg-card border border-border shadow-lg p-1 z-[90]"
          >
            <div className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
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
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-sm text-xs transition-colors cursor-pointer ${
                    active
                      ? "bg-blue-600/10 text-blue-600 font-semibold"
                      : "text-foreground hover:bg-muted/80 font-medium"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span>{item.nativeName}</span>
                  </span>
                  {active && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
