"use client";

import Image from "next/image";
import { Lock } from "lucide-react";
import { extractInitials, extractWardShortBadge } from "@/lib/recognition/display";

function extractAvatarNum(avatarId?: string | null): string | null {
  if (!avatarId || !avatarId.trim()) return null;
  const match = avatarId.match(/game-avatar-(\d+)/);
  if (match) return match[1];
  const digits = avatarId.match(/^(\d{2})$/);
  return digits ? digits[1] : null;
}

interface ContributorAvatarProps {
  avatarId?: string | null;
  name: string;
  isPrivate?: boolean;
  hasPublicProfile?: boolean;
  wardBadge?: string | null;
  primaryWard?: string | null;
  size?: "sm" | "md" | "lg" | "podiumSide" | "podiumLead" | "xl";
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<ContributorAvatarProps["size"]>, string> = {
  sm: "h-9 w-9 rounded-lg text-[11px]",
  md: "h-11 w-11 rounded-xl text-xs",
  lg: "h-14 w-14 rounded-2xl text-sm",
  podiumSide: "h-16 w-16 rounded-2xl text-base",
  podiumLead: "h-20 w-20 rounded-2xl text-lg",
  xl: "h-20 w-20 rounded-2xl text-lg",
};

const ICON_SIZES: Record<NonNullable<ContributorAvatarProps["size"]>, string> = {
  sm: "h-3.5 w-3.5",
  md: "h-4 w-4",
  lg: "h-5 w-5",
  podiumSide: "h-6 w-6",
  podiumLead: "h-7 w-7",
  xl: "h-7 w-7",
};

const IMAGE_SIZES: Record<NonNullable<ContributorAvatarProps["size"]>, string> = {
  sm: "36px",
  md: "44px",
  lg: "56px",
  podiumSide: "64px",
  podiumLead: "80px",
  xl: "80px",
};

export function ContributorAvatar({
  avatarId,
  name,
  isPrivate = false,
  hasPublicProfile = true,
  wardBadge,
  primaryWard,
  size = "md",
  className = "",
}: ContributorAvatarProps) {
  const num = extractAvatarNum(avatarId);

  if (!num) {
    if (isPrivate) {
      return (
        <div
          aria-label={name}
          className={`relative shrink-0 flex items-center justify-center border border-border/85 bg-slate-500/10 dark:bg-slate-400/10 text-slate-600 dark:text-slate-300 ${SIZE_CLASSES[size]} ${className}`}
        >
          <Lock className={ICON_SIZES[size]} />
        </div>
      );
    }

    const shortWard = wardBadge || extractWardShortBadge(primaryWard);
    if (!hasPublicProfile && shortWard) {
      return (
        <div
          aria-label={`${name} ward badge ${shortWard}`}
          className={`relative shrink-0 flex items-center justify-center border border-blue-600/30 bg-blue-600/10 dark:bg-blue-500/15 font-serif font-semibold tracking-tight text-blue-700 dark:text-blue-300 ${SIZE_CLASSES[size]} ${className}`}
        >
          {shortWard}
        </div>
      );
    }

    const initials = extractInitials(name);
    return (
      <div
        aria-label={`${name} monogram`}
        className={`relative shrink-0 flex items-center justify-center border border-border/85 bg-muted/70 font-serif font-semibold tracking-tight text-foreground/85 ${SIZE_CLASSES[size]} ${className}`}
      >
        {initials}
      </div>
    );
  }

  return (
    <div
      className={`relative shrink-0 overflow-hidden border border-border/80 bg-muted/40 ${SIZE_CLASSES[size]} ${className}`}
    >
      <Image
        src={`/avatars/game/avatar-${num}.png`}
        alt={`${name} civic avatar`}
        fill
        loading="eager"
        sizes={IMAGE_SIZES[size]}
        className="object-cover"
      />
    </div>
  );
}
