"use client";

import Image from "next/image";

function extractAvatarNum(avatarId?: string | null): string {
  if (!avatarId) return "01";
  const match = avatarId.match(/game-avatar-(\d+)/);
  if (match) return match[1];
  const digits = avatarId.match(/(\d{2})/);
  return digits ? digits[1] : "01";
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
