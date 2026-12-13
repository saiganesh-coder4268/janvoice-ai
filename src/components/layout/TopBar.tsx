"use client";

import { useEffect, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Search } from "lucide-react";
import { useAuth } from "@/lib/auth/AuthContext";
import { useI18n } from "@/lib/i18n/I18nContext";
import { TranslationDictionary } from "@/lib/i18n/types";
import { DestinationDock } from "@/components/nav/DestinationDock";
import { getPrimaryNavItems } from "@/components/nav/primaryNav";
import { DynamicUtilityIsland } from "@/components/nav/DynamicUtilityIsland";
import { LanguageIsland } from "@/components/nav/LanguageIsland";
import ProfilePanel from "../profile/ProfilePanel";
import { prefetchRouteOnce } from "@/lib/nav/prefetchOnce";
import {
  CivicDashboardGlyph,
  CivicFeedGlyph,
  CivicMapGlyph,
  CivicReportGlyph,
} from "@/components/icons/CivicIcons";

export interface Tab {
  name: string;
  href: string;
  i18nKey?: keyof TranslationDictionary["nav"];
}

interface TopBarProps {
  tabs?: Tab[];
}

export default function TopBar({ tabs = [] }: TopBarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, signInWithGoogle, clearError } = useAuth();
  const { t } = useI18n();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileQuery, setMobileQuery] = useState("");

  const primaryItems = getPrimaryNavItems(pathname, t);

  useEffect(() => {
    const id = window.setTimeout(() => {
      prefetchRouteOnce(router, "/");
    }, 220);
    return () => window.clearTimeout(id);
  }, [pathname, router]);

  const subTabs = tabs.map((tab) => {
    const isRootSegment = tab.href === "/mp" || tab.href === "/citizen";
    const isActive = isRootSegment
      ? pathname === tab.href
      : pathname === tab.href || pathname.startsWith(tab.href + "/");
    const label = tab.i18nKey ? t.nav[tab.i18nKey] : tab.name;
    const Icon = tab.href.includes("map")
      ? CivicMapGlyph
      : tab.href === "/mp"
      ? CivicDashboardGlyph
      : tab.href === "/citizen/new"
      ? CivicReportGlyph
      : CivicFeedGlyph;

    return {
      ...tab,
      label,
      isActive,
      Icon,
    };
  });

  const handleMobileSearch = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = mobileQuery.trim();
    setMobileOpen(false);
    router.push(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : "/search");
  };

  return (
    <>
      <header
        className={`sticky top-0 z-50 w-full transition-colors ${
          subTabs.length > 0
            ? "bg-background/90 backdrop-blur-[8px] border-b border-border/75"
            : "pointer-events-none pt-3 pb-2"
        }`}
      >
        <div
          className={`max-w-[1440px] mx-auto flex items-center justify-between lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:items-center gap-2.5 lg:gap-4 px-4 sm:px-6 lg:px-8 ${
            subTabs.length > 0 ? "h-[68px]" : ""
          }`}
        >
          {/* Left Zone: Brand Capsule + Balanced Language Switcher */}
          <div className="pointer-events-auto justify-self-start flex items-center gap-2 shrink-0">
            <Link
              href="/"
              prefetch={true}
              onPointerEnter={() => prefetchRouteOnce(router, "/")}
              className={`flex items-center shrink-0 transition-transform duration-200 hover:-translate-y-px ${
                subTabs.length > 0
                  ? "h-11 rounded-[12px] px-1.5"
                  : "h-11 rounded-[14px] px-3 janvoice-dock-surface"
              }`}
            >
              <Image
                src="/janvoice-logo-sticker.png"
                alt={t.common.appName}
                width={160}
                height={46}
                className="h-6 sm:h-[26px] w-auto object-contain object-left"
              />
            </Link>
            <LanguageIsland compactSurface={subTabs.length > 0} />
          </div>

          {/* Center Zone: Truly Viewport-Centered Dynamic Destination Island */}
          <div className="pointer-events-auto hidden lg:flex justify-self-center items-center justify-center">
            <DestinationDock
              items={primaryItems}
              layoutPrefix="topbar-primary-nav"
              ariaLabel="Primary navigation"
            />
          </div>

          {/* Right Zone: Balanced Utility Island */}
          <div className="pointer-events-auto justify-self-end flex items-center shrink-0">
            <DynamicUtilityIsland
              layoutPrefix="topbar-utility"
              hideLanguage
              showMobileMenuTrigger
              mobileMenuOpen={mobileOpen}
              onToggleMobileMenu={() => setMobileOpen((prev) => !prev)}
            />
          </div>
        </div>

        {/* Contextual Workspace Sub-Navigation Ribbon (rendered underneath when a route has workspace tabs) */}
        {subTabs.length > 0 && (
          <div className="border-t border-border/60 bg-muted/35">
            <div className="max-w-[1440px] mx-auto px-4 sm:px-7 lg:px-10 h-11 flex items-center justify-between gap-4 overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
              <nav aria-label="Workspace views" className="flex items-center gap-1.5">
                {subTabs.map((sub) => {
                  const Icon = sub.Icon;
                  return (
                    <Link
                      key={sub.href}
                      href={sub.href}
                      aria-current={sub.isActive ? "page" : undefined}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                        sub.isActive
                          ? "bg-card text-foreground border border-border shadow-xs font-semibold"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted/70"
                      }`}
                    >
                      <Icon
                        className={`w-3.5 h-3.5 ${
                          sub.isActive ? "text-blue-600 dark:text-blue-400" : "text-muted-foreground"
                        }`}
                      />
                      <span>{sub.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>
          </div>
        )}

        {/* Responsive Mobile / Tablet Expandable Menu (<1024px) */}
        <AnimatePresence>
          {mobileOpen && (
            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ type: "spring", stiffness: 440, damping: 32 }}
              className="pointer-events-auto lg:hidden mx-4 mb-3 rounded-[16px] border border-border bg-card shadow-[0_16px_38px_-10px_rgba(15,23,42,0.22)] p-3 flex flex-col gap-2"
            >
              <form
                onSubmit={handleMobileSearch}
                className="flex items-center gap-2 rounded-[10px] border border-border bg-background px-3 py-2"
              >
                <Search className="h-4 w-4 text-muted-foreground shrink-0" />
                <input
                  type="text"
                  value={mobileQuery}
                  onChange={(e) => setMobileQuery(e.target.value)}
                  placeholder={t.searchPage.placeholder}
                  aria-label={t.common.search}
                  className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
                />
              </form>

              <div className="grid grid-cols-1 gap-1 pt-0.5">
                {primaryItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.id}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={`flex items-center justify-between px-3 py-2.5 rounded-[10px] text-sm font-medium transition-colors ${
                        item.isActive
                          ? "bg-muted text-foreground font-semibold"
                          : "text-foreground/85 hover:bg-muted/75"
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        {Icon && <Icon className="h-4 w-4 text-blue-600 dark:text-blue-400" />}
                        <span>{item.label}</span>
                      </span>
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          item.isActive ? "bg-blue-600" : "bg-border"
                        }`}
                      />
                    </Link>
                  );
                })}
              </div>

              {!user && (
                <div className="pt-2 border-t border-border/70 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      clearError();
                      void signInWithGoogle();
                    }}
                    className="w-full text-xs font-semibold text-background bg-foreground px-3.5 py-2.5 rounded-[10px] cursor-pointer"
                  >
                    {t.common.signIn}
                  </button>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      <ProfilePanel />
    </>
  );
}
