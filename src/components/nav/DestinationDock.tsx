"use client";

import { useState, type MouseEvent, type PointerEvent } from "react";
import Link from "next/link";
import { LayoutGroup, motion } from "framer-motion";
import type { ComponentType } from "react";
import { prewarmLivingCityStory } from "@/components/how-it-works/living-city/livingCityPreload";
import { prewarmLeaderboardData } from "@/lib/recognition/client";

export interface DockNavItem {
  id: string;
  label: string;
  href: string;
  icon?: ComponentType<{ className?: string }>;
  isActive?: boolean;
  onSelect?: (e: MouseEvent<HTMLAnchorElement>) => void;
}

interface DestinationDockProps {
  items: DockNavItem[];
  layoutPrefix?: string;
  ariaLabel?: string;
  className?: string;
}

const DOCK_SPRING = {
  type: "spring" as const,
  stiffness: 480,
  damping: 36,
  mass: 0.7,
};

/**
 * Refined floating destination dock unified visually with DynamicUtilityIsland.
 * Uses Framer Motion shared layoutId transitions for smooth gliding hover and
 * active pills, subtle pointer-tracked surface sheen, and clean contrast.
 */
export function DestinationDock({
  items,
  layoutPrefix = "primary-dock",
  ariaLabel = "Primary navigation",
  className = "",
}: DestinationDockProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [sheen, setSheen] = useState({ x: 50, y: 50 });

  if (items.length === 0) return null;

  const handlePointerMove = (e: PointerEvent<HTMLAnchorElement>) => {
    if (e.pointerType === "touch") return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / Math.max(rect.height, 1)) * 100));
    setSheen({ x, y });
  };

  return (
    <LayoutGroup id={layoutPrefix}>
      <nav
        aria-label={ariaLabel}
        onMouseLeave={() => setHoveredId(null)}
        className={`relative inline-flex items-center p-1 rounded-[13px] janvoice-dock-surface overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] ${className}`}
      >
        <div className="relative flex items-center gap-0.5 select-none">
          {items.map((item) => {
            const Icon = item.icon;
            const active = Boolean(item.isActive);
            const hovered = hoveredId === item.id;
            const isCompass = item.href.includes("how-it-works");
            const isCommunity = item.href.startsWith("/community");

            return (
              <Link
                key={item.id}
                href={item.href}
                onClick={item.onSelect}
                onPointerEnter={(e) => {
                  if (e.pointerType !== "touch") setHoveredId(item.id);
                  if (isCompass) prewarmLivingCityStory();
                  if (isCommunity) prewarmLeaderboardData();
                }}
                onPointerMove={handlePointerMove}
                onFocus={() => {
                  setHoveredId(item.id);
                  if (isCompass) prewarmLivingCityStory();
                  if (isCommunity) prewarmLeaderboardData();
                }}
                onBlur={() => setHoveredId(null)}
                aria-current={active ? "page" : undefined}
                className={`group relative z-10 inline-flex items-center justify-center whitespace-nowrap rounded-[9.5px] px-2 lg:px-2.5 xl:px-3 py-1.5 text-xs xl:text-[13px] transition-all duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/60 ${
                  active
                    ? "janvoice-dock-text-active font-semibold"
                    : hovered
                    ? "janvoice-dock-text-active font-medium"
                    : "text-muted-foreground font-medium"
                }`}
              >
                {/* Shared Gliding Hover Pill with Subtle Pointer Sheen */}
                {hovered && !active && (
                  <motion.span
                    layoutId={`${layoutPrefix}-hover`}
                    transition={DOCK_SPRING}
                    aria-hidden="true"
                    className="absolute inset-0 -z-10 overflow-hidden rounded-[9.5px] janvoice-dock-hover-pill"
                  >
                    <span
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background: `radial-gradient(64px circle at ${sheen.x}% ${sheen.y}%, rgba(37, 99, 235, 0.08), transparent 72%)`,
                      }}
                    />
                  </motion.span>
                )}

                {/* Shared Gliding Active Route Pill */}
                {active && (
                  <motion.span
                    layoutId={`${layoutPrefix}-active`}
                    transition={DOCK_SPRING}
                    aria-hidden="true"
                    className="absolute inset-0 -z-10 overflow-hidden rounded-[9.5px] janvoice-dock-active-pill"
                  />
                )}

                {/* Icon + Text Alignment */}
                <span
                  className={`relative z-10 inline-flex items-center transition-all duration-200 ${
                    active || hovered ? "gap-2 px-0.5" : "gap-1.5"
                  }`}
                >
                  {Icon && (
                    <Icon
                      className={`h-3.5 w-3.5 shrink-0 transition-transform duration-300 ${
                        active
                          ? `janvoice-dock-icon-active scale-105 ${isCompass ? "rotate-12" : ""}`
                          : hovered
                          ? `janvoice-dock-icon-active scale-105 ${isCompass ? "rotate-[22deg]" : ""}`
                          : "text-muted-foreground/80"
                      }`}
                    />
                  )}
                  <span>{item.label}</span>
                  {active && (
                    <motion.span
                      layoutId={`${layoutPrefix}-dot`}
                      transition={DOCK_SPRING}
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full janvoice-dock-dot shrink-0"
                    />
                  )}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </LayoutGroup>
  );
}
