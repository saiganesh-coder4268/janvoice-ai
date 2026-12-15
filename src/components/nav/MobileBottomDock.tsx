"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LayoutGroup, motion } from "framer-motion";
import { useI18n } from "@/lib/i18n/I18nContext";
import { prewarmLeaderboardData } from "@/lib/recognition/client";
import { prefetchRouteOnce } from "@/lib/nav/prefetchOnce";
import {
  CivicCommunityGlyph,
  CivicFeedGlyph,
  CivicHomeGlyph,
  CivicMapGlyph,
  CivicVoiceGlyph,
} from "@/components/icons/CivicIcons";

const MOBILE_DOCK_SPRING = {
  type: "spring" as const,
  stiffness: 460,
  damping: 35,
  mass: 0.7,
};

/**
 * Ergonomic thumb-zone floating navigation dock exclusively for mobile & tablet (<1024px).
 * Mirrors desktop DestinationDock's floating island material language while spotlighting
 * the primary Voice/Photo Report action directly under the user's thumb.
 */
export function MobileBottomDock() {
  const pathname = usePathname() || "/";
  const router = useRouter();
  const { locale, t } = useI18n();

  const hiddenRoute =
    pathname.startsWith("/mp") || pathname.startsWith("/how-it-works");

  useEffect(() => {
    if (hiddenRoute) return;
    const id = window.setTimeout(() => {
      ["/", "/map", "/citizen/new", "/citizen", "/community"].forEach((href) =>
        prefetchRouteOnce(router, href)
      );
    }, 360);
    return () => window.clearTimeout(id);
  }, [hiddenRoute, router]);

  if (hiddenRoute) return null;

  const isHome = pathname === "/";
  const isMap = pathname === "/map";
  const isReport = pathname === "/citizen/new";
  const isFeed = pathname === "/citizen";
  const isCommunity =
    pathname.startsWith("/community") || pathname.startsWith("/profile");

  const reportShortLabel =
    locale === "te" ? "నమోదు" : locale === "hi" ? "रिपोर्ट" : "Report";

  const sideItems = [
    {
      id: "home",
      label: t.nav.home,
      href: "/",
      icon: CivicHomeGlyph,
      active: isHome,
    },
    {
      id: "map",
      label: t.nav.map,
      href: "/map",
      icon: CivicMapGlyph,
      active: isMap,
    },
    null, // Center thumb action slot (/citizen/new)
    {
      id: "feed",
      label: t.nav.issues,
      href: "/citizen",
      icon: CivicFeedGlyph,
      active: isFeed,
    },
    {
      id: "community",
      label: t.nav.community,
      href: "/community",
      icon: CivicCommunityGlyph,
      active: isCommunity,
    },
  ] as const;

  return (
    <div
      className="fixed bottom-2.5 inset-x-3 z-40 lg:hidden pointer-events-none"
      style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
    >
      <LayoutGroup id="mobile-bottom-dock">
        <nav
          aria-label="Mobile quick navigation"
          className="pointer-events-auto mx-auto max-w-[440px] rounded-[24px] px-1.5 py-1.5 janvoice-dock-surface shadow-[inset_0_1px_0_rgba(255,255,255,0.65),0_16px_42px_-10px_rgba(15,23,42,0.34)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_18px_46px_-8px_rgba(0,0,0,0.72)] border border-border/90"
        >
          <div className="grid grid-cols-[minmax(0,0.9fr)_minmax(0,0.82fr)_minmax(0,1.08fr)_minmax(0,0.95fr)_minmax(0,1.25fr)] items-center gap-0.5 select-none">
            {sideItems.map((item) => {
              if (!item) {
                return (
                  <Link
                    key="report-center"
                    href="/citizen/new"
                    prefetch={true}
                    onPointerDown={() => prefetchRouteOnce(router, "/citizen/new")}
                    aria-label={t.nav.reportIssue}
                    aria-current={isReport ? "page" : undefined}
                    className={`relative -my-0.5 flex flex-col items-center justify-center rounded-[17px] py-1.5 px-1 transition-all duration-150 active:scale-[0.92] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                      isReport
                        ? "bg-gradient-to-b from-blue-600 to-blue-700 text-white ring-2 ring-blue-400/50 shadow-[0_10px_26px_-4px_rgba(37,99,235,0.75)]"
                        : "bg-gradient-to-b from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white shadow-[0_10px_22px_-6px_rgba(37,99,235,0.62)]"
                    }`}
                  >
                    <CivicVoiceGlyph className="h-[18px] w-[18px] shrink-0" />
                    <span className="mt-0.5 max-w-full truncate px-0.5 text-[10px] font-semibold leading-none tracking-[-0.01em]">
                      {reportShortLabel}
                    </span>
                  </Link>
                );
              }

              const Icon = item.icon;
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  prefetch={true}
                  onPointerDown={() => {
                    prefetchRouteOnce(router, item.href);
                    if (item.id === "community") prewarmLeaderboardData();
                  }}
                  aria-current={item.active ? "page" : undefined}
                  className={`relative z-10 flex flex-col items-center justify-center rounded-[16px] py-1.5 px-1 transition-all duration-150 active:scale-[0.93] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                    item.active
                      ? "janvoice-dock-text-active font-semibold"
                      : "text-muted-foreground font-medium hover:text-foreground"
                  }`}
                >
                  {item.active && (
                    <motion.span
                      layoutId="mobile-dock-active-pill"
                      transition={MOBILE_DOCK_SPRING}
                      aria-hidden="true"
                      className="absolute inset-0 -z-10 rounded-[16px] janvoice-dock-active-pill"
                    />
                  )}
                  <Icon
                    className={`h-[18px] w-[18px] shrink-0 transition-transform duration-200 ${
                      item.active ? "janvoice-dock-icon-active scale-105" : ""
                    }`}
                  />
                  <span className="mt-0.5 max-w-full truncate px-0.5 text-[10px] leading-tight">
                    {item.label}
                  </span>
                </Link>
              );
            })}
          </div>
        </nav>
      </LayoutGroup>
    </div>
  );
}
