"use client";

import { useUIStore } from "@/store/useUIStore";
import { Moon, Sun, Monitor } from "lucide-react";
import { motion } from "framer-motion";
import { useI18n } from "@/lib/i18n/I18nContext";

export default function ThemeSwitcher() {
  const { theme, setTheme } = useUIStore();
  const { t } = useI18n();

  const themeOptions = [
    { id: "light", icon: Sun, label: t.profile.light },
    { id: "dark", icon: Moon, label: t.profile.dark },
    { id: "system", icon: Monitor, label: t.profile.system },
  ] as const;

  return (
    <div className="p-6 border-b border-border">
      <h3 className="text-sm font-semibold text-foreground mb-4">{t.profile.appearance}</h3>
      
      <div className="flex items-center p-1 bg-secondary rounded-lg mb-4">
        {themeOptions.map((opt) => {
          const isActive = theme === opt.id;
          const Icon = opt.icon;
          return (
            <button
              key={opt.id}
              onClick={() => setTheme(opt.id)}
              className={`relative flex-1 flex items-center justify-center gap-2 py-2 text-sm font-medium rounded-md transition-colors z-10 cursor-pointer ${
                isActive ? "text-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="hidden sm:inline">{opt.label}</span>
              {isActive && (
                <motion.div
                  layoutId="theme-bubble"
                  className="absolute inset-0 bg-background shadow-sm rounded-md -z-10"
                  transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
