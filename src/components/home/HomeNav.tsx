"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useI18n } from "@/lib/i18n/I18nContext";
import { DestinationDock } from "@/components/nav/DestinationDock";
import { getPrimaryNavItems } from "@/components/nav/primaryNav";
import { DynamicUtilityIsland } from "@/components/nav/DynamicUtilityIsland";
import { LanguageIsland } from "@/components/nav/LanguageIsland";
import { MobileBottomDock } from "@/components/nav/MobileBottomDock";
import { MobileSecondaryDrawer } from "@/components/nav/MobileSecondaryDrawer";
import ProfilePanel from "@/components/profile/ProfilePanel";
import { prewarmLivingCityStory } from "@/components/how-it-works/living-city/livingCityPreload";
import { prefetchRouteOnce } from "@/lib/nav/prefetchOnce";

export function HomeNav() {
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useI18n();

  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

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

  return (
    <>
      <header
        className={`fixed top-0 left-0 right-0 z-50 pointer-events-none pt-3 sm:pt-3.5 px-4 sm:px-6 lg:px-8 transition-colors duration-200 ${
          scrolled
            ? "pb-3 bg-gradient-to-b from-background/90 via-background/55 to-transparent lg:pb-0 lg:bg-none"
            : ""
        }`}
      >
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
              onCloseMobileMenu={() => setMobileOpen(false)}
            />
          </div>
        </div>

        {/* Focused Secondary Mobile Explore Sheet (zero duplication with Bottom Dock) */}
        <MobileSecondaryDrawer open={mobileOpen} onClose={() => setMobileOpen(false)} />
      </header>

      <MobileBottomDock />
      <ProfilePanel />
    </>
  );
}
