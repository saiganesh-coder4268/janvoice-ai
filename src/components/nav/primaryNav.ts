"use client";

import type { TranslationDictionary } from "@/lib/i18n/types";
import type { DockNavItem } from "./DestinationDock";
import {
  CivicCompassGlyph,
  CivicCommunityGlyph,
  CivicFeedGlyph,
  CivicGalleryGlyph,
  CivicHomeGlyph,
  CivicMapGlyph,
} from "@/components/icons/CivicIcons";

/**
 * Single source of truth for JanVoice's 5 primary navigation destinations.
 * Every route and responsive header renders these exact destinations so
 * selecting any route never hides or drops sibling destinations.
 */
export function getPrimaryNavItems(
  pathname: string,
  t: TranslationDictionary
): DockNavItem[] {
  return [
    {
      id: "home",
      label: t.nav.home,
      href: "/",
      icon: CivicHomeGlyph,
      isActive: pathname === "/",
    },
    {
      id: "public-map",
      label: t.nav.publicMap,
      href: "/map",
      icon: CivicMapGlyph,
      isActive: pathname === "/map",
    },
    {
      id: "citizen-feed",
      label: t.nav.citizenFeed,
      href: "/citizen",
      icon: CivicFeedGlyph,
      isActive: pathname.startsWith("/citizen"),
    },
    {
      id: "community",
      label: t.nav.community,
      href: "/community",
      icon: CivicCommunityGlyph,
      isActive: pathname.startsWith("/community") || pathname.startsWith("/profile"),
    },
    {
      id: "how-it-works",
      label: t.nav.howItWorks,
      href: "/how-it-works",
      icon: CivicCompassGlyph,
      isActive: pathname === "/how-it-works",
    },
    {
      id: "gallery",
      label: t.nav.gallery,
      href: "/gallery",
      icon: CivicGalleryGlyph,
      isActive: pathname === "/gallery",
    },
  ];
}
