"use client";

import { useEffect, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Search } from "lucide-react";
import { useAuth } from "@/lib/auth/AuthContext";
import { useI18n } from "@/lib/i18n/I18nContext";
import { DestinationDock } from "@/components/nav/DestinationDock";
import { getPrimaryNavItems } from "@/components/nav/primaryNav";
import { DynamicUtilityIsland } from "@/components/nav/DynamicUtilityIsland";
import { LanguageIsland } from "@/components/nav/LanguageIsland";
import ProfilePanel from "@/components/profile/ProfilePanel";
import { prewarmLivingCityStory } from "@/components/how-it-works/living-city/livingCityPreload";
import { prefetchRouteOnce } from "@/lib/nav/prefetchOnce";

export function HomeNav() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, signInWithGoogle, clearError } = useAuth();
  const { t } = useI18n();

  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileQuery, setMobileQuery] = useState("");

  useEffect(() => {
    const onScroll = () => {
      const next = window.scrollY > 24;
      setScrolled((prev) => (prev === next ? prev : next));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const navItems = getPrimaryNavItems(pathname, t);

  useEffect(() => {
    const id = window.setTimeout(() => {
      prefetchRouteOnce(router, "/");
    }, 300);
    return () => window.clearTimeout(id);
  }, [pathname, router]);

  const handleMobileSearch = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = mobileQuery.trim();
    setMobileOpen(false);
    router.push(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : "/search");
  };

  return (
    <>
      <header className="fixed top-0 left-0 right-0 z-50 pointer-events-none pt-3 sm:pt-3.5 px-4 sm:px-6 lg:px-8">
        <div
          style={{ transform: scrolled ? "translateY(-1px) scale(0.994)" : "translateY(0) scale(1)" }}
          className="max-w-[1440px] mx-auto flex items-center justify-between lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:items-center gap-2.5 lg:gap-4 transition-transform duration-200 will-change-transform"
        >
          {/* Left Zone: Brand Capsule + Balanced Language Switcher */}
          <div className="pointer-events-auto justify-self-start flex items-center gap-2 shrink-0">
            <Link
              href="/"
              prefetch={true}
              onPointerEnter={() => prefetchRouteOnce(router, "/")}
              className="group relative flex h-11 items-center shrink-0 rounded-[14px] px-3 janvoice-dock-surface transition-transform duration-200 hover:-translate-y-px"
            >
              <Image
                src="/janvoice-logo-sticker.png"
                alt={t.common.appName}
                width={180}
                height={52}
                priority
                className="h-6 sm:h-[26px] w-auto object-contain"
              />
            </Link>
            <LanguageIsland />
          </div>

          {/* Center Zone: Truly Viewport-Centered Dynamic Destination Island */}
          <div className="pointer-events-auto hidden lg:flex justify-self-center items-center justify-center">
            <DestinationDock
              items={navItems}
              layoutPrefix="home-nav"
              ariaLabel="Primary navigation"
            />
          </div>

          {/* Right Zone: Balanced Expandable Utility Island */}
          <div className="pointer-events-auto justify-self-end flex items-center shrink-0">
            <DynamicUtilityIsland
              layoutPrefix="home-utility"
              hideLanguage
              showMobileMenuTrigger
              mobileMenuOpen={mobileOpen}
              onToggleMobileMenu={() => {
                prewarmLivingCityStory();
                setMobileOpen((prev) => !prev);
              }}
            />
          </div>
        </div>

        {/* Dynamic-Island-Inspired Mobile Expandable Drawer */}
        <AnimatePresence>
          {mobileOpen && (
            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ type: "spring", stiffness: 440, damping: 32 }}
              className="pointer-events-auto lg:hidden mt-2.5 rounded-[16px] border border-border bg-card/95 backdrop-blur-md shadow-[0_16px_38px_-10px_rgba(15,23,42,0.22)] p-3 flex flex-col gap-2"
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
                {navItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.id}
                      href={item.href}
                      onClick={(e) => {
                        item.onSelect?.(e);
                        setMobileOpen(false);
                      }}
                      className={`flex items-center justify-between px-3 py-2.5 rounded-[10px] text-sm font-medium transition-colors ${
                        item.isActive
                          ? "bg-muted text-foreground font-semibold"
                          : "text-foreground/85 hover:bg-muted/75"
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        {Icon && <Icon className="h-4 w-4 text-blue-600" />}
                        <span>{item.label}</span>
                      </span>
                      <span className="h-1.5 w-1.5 rounded-full bg-border" />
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
