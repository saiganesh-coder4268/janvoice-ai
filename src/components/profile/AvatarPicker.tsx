"use client";

import { useState } from "react";
import Image from "next/image";
import { Check, ChevronDown } from "lucide-react";
import { useAuth } from "@/lib/auth/AuthContext";
import { useI18n } from "@/lib/i18n/I18nContext";
import { emitRecognitionRefresh, getEffectiveDemoUid } from "@/lib/recognition/client";
import { useUIStore } from "@/store/useUIStore";
import { GAME_AVATAR_IDS } from "./GameAvatar";

function getAvatarImageSrc(avatarId: string): string {
  const match = avatarId.match(/game-avatar-(\d+)/);
  const num = match ? match[1] : "01";
  return `/avatars/game/avatar-${num}.png`;
}

function getAvatarNumber(avatarId: string): string {
  const match = avatarId.match(/game-avatar-(\d+)/);
  return match ? match[1] : "01";
}

interface AvatarPickerProps {
  defaultOpen?: boolean;
  onSelectComplete?: () => void;
}

export default function AvatarPicker({
  defaultOpen = false,
  onSelectComplete,
}: AvatarPickerProps) {
  const { selectedAvatarId, setAvatar } = useUIStore();
  const { firebaseUser, user, isDemo, updateAvatar } = useAuth();
  const { t } = useI18n();
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [syncing, setSyncing] = useState(false);

  const handleSelectAvatar = async (avatarId: string) => {
    setAvatar(avatarId, user?.uid || "");

    if (user) {
      setSyncing(true);
      try {
        await updateAvatar(avatarId);
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
        };
        if (firebaseUser) {
          const token = await firebaseUser.getIdToken();
          headers.Authorization = `Bearer ${token}`;
        }
        const patchRes = await fetch("/api/recognition/profile", {
          method: "PATCH",
          headers,
          body: JSON.stringify({
            avatarId,
            demoUid: getEffectiveDemoUid(user, firebaseUser, isDemo),
          }),
        });
        if (patchRes.ok && typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("janvoice-user-profile-sync", {
              detail: { avatarId },
            })
          );
        }
        emitRecognitionRefresh();
      } catch {
        // Local persistence in useUIStore still preserves selection cleanly
      } finally {
        setSyncing(false);
      }
    }

    onSelectComplete?.();
  };

  const selectedNum = getAvatarNumber(selectedAvatarId);

  return (
    <div className="px-5 py-4 border-b border-border/60">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-border bg-muted/40">
            <Image
              src={getAvatarImageSrc(selectedAvatarId)}
              alt={`Selected avatar ${selectedNum}`}
              fill
              sizes="44px"
              className="object-cover"
            />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
              {t.recognition.chooseAvatar}
            </p>
            <p className="text-xs font-medium text-foreground truncate">
              Avatar #{selectedNum} {syncing ? "· Saving" : ""}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-controls="civic-avatar-picker-grid"
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted/70 transition-colors cursor-pointer shrink-0"
        >
          <span>{isOpen ? t.recognition.hideAvatarGrid : t.common.save === "Save" ? "Change" : t.recognition.chooseAvatar}</span>
          <ChevronDown
            className={`h-3.5 w-3.5 text-muted-foreground transition-transform duration-200 ${
              isOpen ? "rotate-180" : ""
            }`}
          />
        </button>
      </div>

      {isOpen && (
        <div
          id="civic-avatar-picker-grid"
          role="listbox"
          aria-label={t.recognition.chooseAvatar}
          className="mt-3.5 max-w-md rounded-xl border border-border/80 bg-muted/25 p-3"
        >
          <div className="grid grid-cols-5 gap-2 max-h-60 overflow-y-auto pr-1">
            {GAME_AVATAR_IDS.map((avatarId) => {
              const isSelected = selectedAvatarId === avatarId;
              const num = getAvatarNumber(avatarId);

              return (
                <button
                  key={avatarId}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  aria-label={`Select avatar ${num}`}
                  onClick={() => handleSelectAvatar(avatarId)}
                  className={`group relative aspect-square overflow-hidden rounded-xl border transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600 focus-visible:outline-offset-1 ${
                    isSelected
                      ? "border-blue-600 ring-2 ring-blue-600/30 bg-blue-600/10"
                      : "border-border/70 bg-background hover:border-foreground/35 hover:scale-[1.03]"
                  }`}
                >
                  <Image
                    src={getAvatarImageSrc(avatarId)}
                    alt={`Avatar ${num}`}
                    fill
                    sizes="64px"
                    className="object-cover"
                  />
                  {isSelected && (
                    <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-blue-600 text-white shadow-xs">
                      <Check className="h-2.5 w-2.5 stroke-[2.5]" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <p className="mt-2.5 text-[11px] text-muted-foreground">
            {GAME_AVATAR_IDS.length} illustrated civic avatars available. Your selection updates across your profile and leaderboard card.
          </p>
        </div>
      )}
    </div>
  );
}
