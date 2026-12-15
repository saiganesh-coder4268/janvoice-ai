"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import { useAuth } from "@/lib/auth/AuthContext";
import { useI18n } from "@/lib/i18n/I18nContext";
import { getPrimaryNavItems } from "./primaryNav";
import { prewarmLivingCityStory } from "@/components/how-it-works/living-city/livingCityPreload";
import { prefetchRouteOnce } from "@/lib/nav/prefetchOnce";
import {
  CivicCompassGlyph,
  CivicDashboardGlyph,
  CivicGalleryGlyph,
} from "@/components/icons/CivicIcons";

interface MobileSecondaryDrawerProps {
  open: boolean;
  onClose: () => void;
  /** Optional wrapper margin class so HomeNav and TopBar position flush */
  className?: string;
}

/**
 * Focused <1024px "More / Explore" floating card.
 * Never duplicates Home, Map, Report, Issues, or Community links that already live
 * in MobileBottomDock (falls back to full links only on /mp routes where bottom dock is hidden).
 */
export function MobileSecondaryDrawer({
  open,
  onClose,
  className = "mt-2.5",
}: MobileSecondaryDrawerProps) {
  const pathname = usePathname() || "/";
  const router = useRouter();
  const { user, signInWithGoogle, clearError } = useAuth();
  const { t } = useI18n();

  const isMpRoute = pathname.startsWith("/mp");
  const primaryItems = getPrimaryNavItems(pathname, t);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const secondaryItems = [
    {
      id: "how-it-works",
      label: t.nav.howItWorks,
      href: "/how-it-works",
      icon: CivicCompassGlyph,
      active: pathname === "/how-it-works",
      accent: "from-blue-600/15 to-sky-500/5 border-blue-600/25 text-blue-600 dark:text-blue-400",
      onWarm: () => {
        prewarmLivingCityStory();
        prefetchRouteOnce(router, "/how-it-works");
      },
    },
    {
      id: "gallery",
      label: t.nav.gallery,
      href: "/gallery",
      icon: CivicGalleryGlyph,
      active: pathname === "/gallery",
      accent: "from-emerald-600/15 to-teal-500/5 border-emerald-600/25 text-emerald-600 dark:text-emerald-400",
      onWarm: () => prefetchRouteOnce(router, "/gallery"),
    },
    {
      id: "authority",
      label: t.home.hero.ctaDashboard,
      href: "/mp",
      icon: CivicDashboardGlyph,
      active: pathname.startsWith("/mp"),
      accent: "from-slate-500/15 to-slate-500/5 border-border text-foreground/85",
      onWarm: () => prefetchRouteOnce(router, "/mp"),
    },
  ];

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="explore-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            aria-hidden="true"
            className="pointer-events-auto lg:hidden fixed inset-0 -z-10 bg-black/15 dark:bg-black/35 backdrop-blur-[1px]"
          />
          <motion.div
            key="explore-card"
            initial={{ opacity: 0, y: -8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 460, damping: 32 }}
            className={`pointer-events-auto lg:hidden ${className} ml-auto w-full max-w-[330px] rounded-[20px] border border-border bg-card/98 backdrop-blur-xl shadow-[0_22px_52px_-14px_rgba(15,23,42,0.38)] p-2.5 flex flex-col gap-2`}
          >
          {isMpRoute ? (
            <div className="grid grid-cols-1 gap-1">
              {primaryItems.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    onClick={(e) => {
                      item.onSelect?.(e);
                      onClose();
                    }}
                    className={`flex items-center justify-between px-3 py-2.5 rounded-[12px] text-sm font-medium transition-colors ${
                      item.isActive
                        ? "bg-muted text-foreground font-semibold"
                        : "text-foreground/85 hover:bg-muted/75"
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      {Icon && <Icon className="h-4 w-4 text-blue-600 dark:text-blue-400" />}
                      <span>{item.label}</span>
                    </span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-1.5">
              {secondaryItems.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    prefetch={true}
                    onPointerDown={item.onWarm}
                    onClick={() => onClose()}
                    className={`group flex items-center justify-between gap-3 rounded-[14px] px-3 py-2.5 transition-all active:scale-[0.98] ${
                      item.active
                        ? "bg-muted/90 border border-border font-semibold text-foreground"
                        : "hover:bg-muted/65 border border-transparent text-foreground"
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-gradient-to-br border ${item.accent}`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="text-[13.5px] font-medium truncate">
                        {item.label}
                      </span>
                    </span>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-foreground group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                  </Link>
                );
              })}
            </div>
          )}

          {!user && (
            <div className="pt-1.5 border-t border-border/70">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  clearError();
                  void signInWithGoogle();
                }}
                className="w-full h-10 text-xs font-semibold text-background bg-foreground hover:opacity-90 active:scale-[0.98] px-3.5 rounded-[12px] transition-all cursor-pointer"
              >
                {t.common.signIn}
              </button>
            </div>
          )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
