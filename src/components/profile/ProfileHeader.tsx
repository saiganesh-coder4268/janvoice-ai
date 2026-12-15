"use client";

import { useUIStore } from "@/store/useUIStore";
import { useAuth } from "@/lib/auth/AuthContext";
import { useI18n } from "@/lib/i18n/I18nContext";
import GameAvatar from "./GameAvatar";
import ProfileNameEditor from "./ProfileNameEditor";

export default function ProfileHeader() {
  const { user } = useAuth();
  const { t } = useI18n();
  const selectedAvatarId = useUIStore((state) => state.selectedAvatarId);

  const isMP = user?.email?.includes("mp") || user?.role === "mp";
  const roleName = isMP ? t.profile.roleMP : t.profile.roleCitizen;

  return (
    <div className="flex flex-col items-center justify-center p-6 border-b border-border">
      <div
        className="relative w-24 h-24 bg-secondary dark:bg-muted overflow-hidden mb-4 transition-all"
        style={{ clipPath: "polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)" }}
      >
        <GameAvatar avatarId={selectedAvatarId} size="profile" />
      </div>

      <div className="mb-2 w-full flex justify-center">
        <ProfileNameEditor compact />
      </div>

      <div
        className={`text-xs font-semibold px-3 py-1 rounded-full mb-2 ${
          isMP
            ? "bg-brand-accent/15 text-brand-accent"
            : "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400"
        }`}
      >
        {roleName}
      </div>

      <p className="text-[11px] text-muted-foreground text-center max-w-[260px]">
        {t.profile.emailDefaultHint}
      </p>
    </div>
  );
}
