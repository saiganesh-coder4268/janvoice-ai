"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Bell,
  Check,
  CheckCheck,
  CheckCircle2,
  Languages,
  LayoutGrid,
  MapPin,
  Search,
  X,
} from "lucide-react";
import { useAuth } from "@/lib/auth/AuthContext";
import { useUIStore } from "@/store/useUIStore";
import { useI18n } from "@/lib/i18n/I18nContext";
import { SUPPORTED_LOCALES } from "@/lib/i18n/types";
import { useLiveComplaints, useUserNotifications } from "@/lib/hooks/useLiveComplaints";
import GameAvatar from "@/components/profile/GameAvatar";

type ExpandMode = "idle" | "lang" | "search" | "notifications";

interface DynamicUtilityIslandProps {
  layoutPrefix?: string;
  hideLanguage?: boolean;
  showMobileMenuTrigger?: boolean;
  mobileMenuOpen?: boolean;
  onToggleMobileMenu?: () => void;
  onCloseMobileMenu?: () => void;
}

const ISLAND_SPRING = {
  type: "spring" as const,
  stiffness: 450,
  damping: 33,
  mass: 0.72,
};

/**
 * Cohesive Dynamic-Island-inspired utility capsule integrating Language Switcher,
 * Live Quick Search, Recent Resolution Notifications, and Auth/Profile into one
 * expandable, responsive surface.
 */
export function DynamicUtilityIsland({
  layoutPrefix = "utility-island",
  hideLanguage = false,
  showMobileMenuTrigger = false,
  mobileMenuOpen = false,
  onToggleMobileMenu,
  onCloseMobileMenu,
}: DynamicUtilityIslandProps) {
  const router = useRouter();
  const { locale, setLocale, t } = useI18n();
  const { user, signInWithGoogle, error: authError, clearError } = useAuth();
  const { toggleProfilePanel, selectedAvatarId } = useUIStore();
  const { complaints } = useLiveComplaints();
  const { notifications, unreadCount, markRead, markAllRead } = useUserNotifications();

  const [mode, setMode] = useState<ExpandMode>("idle");
  const [quickQuery, setQuickQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const currentLocale =
    SUPPORTED_LOCALES.find((l) => l.code === locale) || SUPPORTED_LOCALES[0];

  const recentNotifications = useMemo(() => notifications.slice(0, 4), [notifications]);

  const quickResults = useMemo(() => {
    const q = quickQuery.trim().toLowerCase();
    if (!q) return [];
    return complaints
      .filter(
        (c) =>
          c.title?.toLowerCase().includes(q) ||
          c.description?.toLowerCase().includes(q) ||
          c.location?.address?.toLowerCase().includes(q) ||
          c.category?.toLowerCase().includes(q) ||
          String(c.location?.ward || "").toLowerCase().includes(q) ||
          c.id?.toLowerCase().includes(q)
      )
      .slice(0, 4);
  }, [complaints, quickQuery]);

  // Outside click, Escape key, and "/" quick-search shortcut
  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setMode("idle");
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMode("idle");
        return;
      }
      if (
        e.key === "/" &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA" &&
        !(document.activeElement as HTMLElement | null)?.isContentEditable
      ) {
        e.preventDefault();
        setMode("search");
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  useEffect(() => {
    if (mode === "search") {
      const id = setTimeout(() => searchInputRef.current?.focus(), 60);
      return () => clearTimeout(id);
    }
  }, [mode]);

  const toggleMode = (target: ExpandMode) => {
    onCloseMobileMenu?.();
    setMode((prev) => (prev === target ? "idle" : target));
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = quickQuery.trim();
    setMode("idle");
    router.push(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : "/search");
  };

  return (
      <div ref={containerRef} className="relative flex items-center shrink-0">
        {/* Unified Floating Utility Island (exact 44px height & matching radius across header) */}
        <div
          className={`relative flex h-11 items-center gap-1 px-1.5 rounded-[14px] janvoice-dock-surface transition-colors ${
            mode !== "idle" ? "ring-1 ring-blue-600/25" : ""
          }`}
        >
          {/* 1. Language Switcher Segment (omitted when rendered in the left header zone) */}
          {!hideLanguage && (
            <div className="flex items-center">
            {mode === "lang" ? (
              <>
                {/* Desktop & Tablet inline Dynamic-Island horizontal selector */}
                <motion.div
                  key="lang-inline-desktop"
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={ISLAND_SPRING}
                  role="listbox"
                  aria-label={t.language.switchLanguage}
                  className="hidden sm:flex items-center gap-0.5 pr-0.5 shrink-0"
                >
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
                          setMode("idle");
                        }}
                        className={`relative inline-flex items-center gap-1 rounded-[8px] px-2.5 py-1.5 text-xs transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? "text-foreground font-semibold"
                            : "text-muted-foreground hover:text-foreground hover:bg-muted/75 font-medium"
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId={`${layoutPrefix}-lang-pill`}
                            transition={ISLAND_SPRING}
                            className="absolute inset-0 -z-10 rounded-[8px] bg-background border border-border/85 shadow-[0_1px_2px_rgba(15,23,42,0.06)]"
                          />
                        )}
                        <span>{item.nativeName}</span>
                        {active && <Check className="h-3 w-3 text-blue-600 shrink-0" />}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setMode("idle")}
                    aria-label={t.common.close}
                    className="p-1.5 rounded-[8px] text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </motion.div>

                {/* Mobile compact trigger stays anchored when lang tray drops below */}
                <button
                  type="button"
                  onClick={() => toggleMode("lang")}
                  aria-expanded={true}
                  aria-label={`${t.language.switchLanguage}: ${currentLocale.nativeName}`}
                  className="sm:hidden inline-flex items-center gap-1 rounded-[9px] bg-background border border-border/80 px-2.5 py-1.5 text-xs font-semibold text-foreground cursor-pointer"
                >
                  <Languages className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                  <span>{currentLocale.shortLabel}</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => toggleMode("lang")}
                aria-expanded={false}
                aria-haspopup="listbox"
                aria-label={`${t.language.switchLanguage}: ${currentLocale.nativeName}`}
                className="inline-flex items-center gap-1.5 rounded-[9px] px-2.5 py-1.5 text-xs font-medium text-foreground/85 hover:text-foreground hover:bg-muted/85 transition-colors cursor-pointer"
              >
                <Languages className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                <span className="sm:hidden leading-none">{currentLocale.shortLabel}</span>
                <span className="hidden sm:inline leading-none">
                  {currentLocale.code === "en" ? "EN" : currentLocale.nativeName}
                </span>
              </button>
            )}
            </div>
          )}

          {/* 2. Expandable Quick Search Segment (mobile tray + desktop inline) */}
          <div className="flex items-center">
            {mode === "search" ? (
              <>
                <button
                  type="button"
                  onClick={() => setMode("idle")}
                  aria-expanded={true}
                  aria-label={t.common.close}
                  className="sm:hidden inline-flex items-center justify-center rounded-[9px] p-1.5 bg-background border border-border/80 text-blue-600 shadow-[0_1px_2px_rgba(15,23,42,0.05)] cursor-pointer"
                >
                  <Search className="h-4 w-4" />
                </button>
                <motion.form
                  key="search-inline"
                  onSubmit={handleSearchSubmit}
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={ISLAND_SPRING}
                  className="hidden sm:flex items-center gap-1.5 rounded-[9px] bg-background border border-border/90 pl-2.5 pr-1 py-1"
                >
                  <Search className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={quickQuery}
                    onChange={(e) => setQuickQuery(e.target.value)}
                    placeholder={t.common.search}
                    aria-label={t.common.search}
                    className="w-36 md:w-48 bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setQuickQuery("");
                      setMode("idle");
                    }}
                    aria-label={t.common.close}
                    className="p-1 rounded-[6px] text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </motion.form>
              </>
            ) : (
              <button
                type="button"
                onClick={() => toggleMode("search")}
                aria-expanded={false}
                aria-label={t.common.search}
                className="inline-flex items-center justify-center rounded-[9px] p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted/85 transition-colors cursor-pointer"
              >
                <Search className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* 3. Civic Updates / Notifications Expandable Control */}
          <div className="flex items-center">
            <button
              type="button"
              onClick={() => toggleMode("notifications")}
              aria-expanded={mode === "notifications"}
              aria-label={t.common.notifications}
              className={`relative inline-flex items-center justify-center rounded-[9px] p-1.5 transition-colors cursor-pointer ${
                mode === "notifications"
                  ? "bg-background border border-border/80 text-foreground shadow-[0_1px_2px_rgba(15,23,42,0.05)]"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/85"
              }`}
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-emerald-500 ring-2 ring-card"
                />
              )}
            </button>
          </div>

          {/* Subtle Architectural Micro-Divider */}
          <span
            className="hidden sm:block h-4 w-px bg-border/80 mx-0.5 shrink-0"
            aria-hidden="true"
          />

          {/* 4. Integrated Auth / User Identity Segment */}
          <div className="flex items-center">
            {user ? (
              <button
                type="button"
                onClick={() => {
                  onCloseMobileMenu?.();
                  setMode("idle");
                  toggleProfilePanel();
                }}
                title={t.profile.editProfile}
                aria-label={`${user.name} — ${t.profile.editProfile}`}
                className="inline-flex h-8 items-center gap-2 rounded-[10px] pl-1 xl:pl-2.5 pr-1 bg-background/60 hover:bg-muted/90 border border-transparent hover:border-border/70 transition-all cursor-pointer"
              >
                <span className="hidden xl:block text-xs font-medium text-foreground max-w-[104px] truncate">
                  {user.name}
                </span>
                <span className="flex items-center justify-center h-6 w-6 overflow-hidden bg-secondary text-brand-accent rounded-[7px] border border-border/60 shrink-0">
                  <GameAvatar avatarId={selectedAvatarId} size="topbar" />
                </span>
              </button>
            ) : (
              <div className="hidden sm:flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    clearError();
                    void signInWithGoogle();
                  }}
                  className="h-8 text-xs font-semibold bg-foreground text-background hover:opacity-90 active:scale-[0.98] px-3 rounded-[10px] transition-all cursor-pointer whitespace-nowrap"
                >
                  {t.common.signIn}
                </button>
              </div>
            )}

            {/* Mobile Menu Trigger Integrated inside the Capsule */}
            {showMobileMenuTrigger && (
              <button
                type="button"
                onClick={() => {
                  setMode("idle");
                  onToggleMobileMenu?.();
                }}
                aria-expanded={mobileMenuOpen}
                aria-label={mobileMenuOpen ? t.common.close : "Explore more"}
                className={`lg:hidden inline-flex items-center justify-center rounded-[9px] p-1.5 ml-0.5 transition-colors cursor-pointer ${
                  mobileMenuOpen
                    ? "bg-foreground text-background"
                    : "text-foreground hover:bg-muted/85"
                }`}
              >
                {mobileMenuOpen ? <X className="h-4 w-4" /> : <LayoutGrid className="h-4 w-4" />}
              </button>
            )}
          </div>
        </div>

        {/* Floating Dismissible Auth Error Banner (visible across all viewports) */}
        {authError && (
          <div
            role="alert"
            className="absolute right-0 top-[calc(100%+8px)] w-72 sm:w-80 rounded-[12px] border border-red-500/35 bg-card/95 backdrop-blur-md px-3 py-2.5 text-xs text-red-700 dark:text-red-300 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.2)] flex items-start justify-between gap-2 z-[96]"
          >
            <span className="leading-snug">{authError}</span>
            <button
              type="button"
              onClick={clearError}
              aria-label={t.common.close}
              className="p-0.5 rounded text-muted-foreground hover:text-foreground shrink-0 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Attached Dynamic Drop Trays (anchored flush underneath the utility island) */}
        <AnimatePresence>
          {/* Mobile Language Selector Popover */}
          {mode === "lang" && (
            <motion.div
              key="tray-mobile-lang"
              initial={{ opacity: 0, y: -4, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.96 }}
              transition={ISLAND_SPRING}
              className="sm:hidden absolute right-0 top-[calc(100%+8px)] w-44 rounded-[14px] border border-border bg-card shadow-[0_12px_32px_-8px_rgba(15,23,42,0.16)] p-1.5 z-[95]"
              role="listbox"
              aria-label={t.language.switchLanguage}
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
                      setMode("idle");
                    }}
                    className={`w-full flex items-center justify-between px-2.5 py-2 rounded-[9px] text-xs transition-colors cursor-pointer ${
                      active
                        ? "bg-blue-600/10 text-blue-600 font-semibold"
                        : "text-foreground hover:bg-muted/85 font-medium"
                    }`}
                  >
                    <span>{item.nativeName}</span>
                    {active && <Check className="h-3.5 w-3.5 text-blue-600 shrink-0" />}
                  </button>
                );
              })}
            </motion.div>
          )}

          {/* Live Search Expanded Preview Tray */}
          {mode === "search" && (
            <motion.div
              key="tray-search"
              initial={{ opacity: 0, y: -4, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.97 }}
              transition={ISLAND_SPRING}
              className="fixed inset-x-3 top-[66px] sm:absolute sm:inset-x-auto sm:right-0 sm:top-[calc(100%+8px)] sm:w-80 rounded-[16px] sm:rounded-[14px] border border-border bg-card shadow-[0_18px_42px_-10px_rgba(15,23,42,0.26)] overflow-hidden z-[95]"
            >
              {/* Mobile Dedicated Search Bar inside Tray (< sm) */}
              <form
                onSubmit={handleSearchSubmit}
                className="sm:hidden flex items-center gap-2 border-b border-border/75 bg-muted/35 px-3 py-2.5"
              >
                <Search className="h-4 w-4 text-blue-600 shrink-0" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={quickQuery}
                  onChange={(e) => setQuickQuery(e.target.value)}
                  placeholder={t.searchPage.placeholder}
                  aria-label={t.common.search}
                  className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
                />
                {quickQuery && (
                  <button
                    type="button"
                    onClick={() => setQuickQuery("")}
                    aria-label={t.common.close}
                    className="p-1 rounded text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </form>

              <div className="px-3.5 py-2.5 border-b border-border/70 flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  {t.searchPage.title}
                </span>
                <Link
                  href={quickQuery.trim() ? `/search?q=${encodeURIComponent(quickQuery.trim())}` : "/search"}
                  onClick={() => setMode("idle")}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline"
                >
                  <span>{t.mp.dashboard.viewAll}</span>
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </div>

              <div className="p-1.5 max-h-64 overflow-y-auto">
                {!quickQuery.trim() ? (
                  <p className="px-2.5 py-3 text-xs text-muted-foreground">
                    {t.searchPage.placeholder}
                  </p>
                ) : quickResults.length > 0 ? (
                  quickResults.map((item) => {
                    const targetQ = item.title || quickQuery.trim();
                    return (
                      <Link
                        key={item.id}
                        href={`/search?q=${encodeURIComponent(targetQ)}`}
                        onClick={() => setMode("idle")}
                        className="flex items-start justify-between gap-2.5 px-2.5 py-2 rounded-[9px] hover:bg-muted/85 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-foreground truncate">
                            {item.title || item.description}
                          </div>
                          {item.location?.ward && (
                            <div className="flex items-center gap-1 text-[11px] text-muted-foreground mt-0.5">
                              <MapPin className="h-3 w-3 shrink-0" />
                              <span className="truncate">{item.location.ward}</span>
                            </div>
                          )}
                        </div>
                        <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded bg-muted text-muted-foreground shrink-0">
                          {item.priorityScore ?? 50}
                        </span>
                      </Link>
                    );
                  })
                ) : (
                  <p className="px-2.5 py-3 text-xs text-muted-foreground">
                    {t.searchPage.noResultsPrefix} &ldquo;{quickQuery.trim()}&rdquo;
                  </p>
                )}
              </div>
            </motion.div>
          )}

          {/* Civic Updates / Notifications Expandable Capsule Tray */}
          {mode === "notifications" && (
            <motion.div
              key="tray-notifications"
              initial={{ opacity: 0, y: -4, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.97 }}
              transition={ISLAND_SPRING}
              className="absolute right-0 top-[calc(100%+8px)] w-72 sm:w-80 rounded-[14px] border border-border bg-card shadow-[0_14px_36px_-8px_rgba(15,23,42,0.18)] overflow-hidden z-[95]"
            >
            <div className="px-3.5 py-2.5 border-b border-border/70 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      unreadCount > 0 ? "bg-emerald-500" : "bg-muted-foreground/40"
                    }`}
                  />
                  <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-foreground">
                    {t.notifications.title}
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={() => void markAllRead()}
                      title="Mark all read"
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      <CheckCheck className="h-3 w-3" />
                      <span>Read</span>
                    </button>
                  )}
                  <Link
                    href="/notifications"
                    onClick={() => setMode("idle")}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline"
                  >
                    <span>{t.mp.dashboard.viewAll}</span>
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              </div>

              <div className="p-1.5 space-y-0.5">
                {recentNotifications.length > 0 ? (
                  recentNotifications.map((item) => {
                    const href = item.complaintId
                      ? `/citizen?issue=${encodeURIComponent(item.complaintId)}`
                      : item.type === "achievement" || item.type === "appreciation"
                        ? "/profile"
                        : "/notifications";
                    return (
                      <Link
                        key={item.id}
                        href={href}
                        onClick={() => {
                          if (!item.read) void markRead(item.id);
                          setMode("idle");
                        }}
                        className={`flex items-start gap-2.5 px-2.5 py-2 rounded-[9px] hover:bg-muted/85 transition-colors ${
                          item.read ? "opacity-75" : ""
                        }`}
                      >
                        <CheckCircle2
                          className={`h-3.5 w-3.5 mt-0.5 shrink-0 ${
                            item.read ? "text-muted-foreground" : "text-emerald-600 dark:text-emerald-400"
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium text-foreground line-clamp-1">
                            {item.title}
                          </div>
                          <div className="text-[11px] text-muted-foreground mt-0.5 line-clamp-1">
                            {item.message}
                          </div>
                        </div>
                      </Link>
                    );
                  })
                ) : (
                  <p className="px-2.5 py-3 text-xs text-muted-foreground">
                    {user ? t.notifications.emptyTitle : "Sign in to view your notifications."}
                  </p>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
  );
}
