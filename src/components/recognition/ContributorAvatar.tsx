"use client";

import Image from "next/image";
import { UserRound } from "lucide-react";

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
  size?: "sm" | "md" | "lg" | "podiumSide" | "podiumLead" | "xl";
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<ContributorAvatarProps["size"]>, string> = {
  sm: "h-9 w-9 rounded-lg",
  md: "h-11 w-11 rounded-xl",
  lg: "h-14 w-14 rounded-2xl",
  podiumSide: "h-16 w-16 rounded-2xl",
  podiumLead: "h-20 w-20 rounded-2xl",
  xl: "h-20 w-20 rounded-2xl",
};

const ICON_SIZES: Record<NonNullable<ContributorAvatarProps["size"]>, string> = {
  sm: "h-4 w-4",
  md: "h-5 w-5",
  lg: "h-6 w-6",
  podiumSide: "h-7 w-7",
  podiumLead: "h-8 w-8",
  xl: "h-8 w-8",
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
  size = "md",
  className = "",
}: ContributorAvatarProps) {
  const num = extractAvatarNum(avatarId);

  if (!num) {
    return (
      <div
        aria-label={`${name} neutral avatar`}
        className={`relative shrink-0 flex items-center justify-center border border-border/80 bg-muted text-muted-foreground ${SIZE_CLASSES[size]} ${className}`}
      >
        <UserRound className={ICON_SIZES[size]} />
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
        sizes={IMAGE_SIZES[size]}
        className="object-cover"
      />
    </div>
  );
}
