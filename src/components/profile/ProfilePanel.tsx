"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { useUIStore } from "@/store/useUIStore";
import { useAuth } from "@/lib/auth/AuthContext";
import { useI18n } from "@/lib/i18n/I18nContext";
import ProfileHeader from "./ProfileHeader";
import ProfileStats from "./ProfileStats";
import ThemeSwitcher from "./ThemeSwitcher";
import AvatarPicker from "./AvatarPicker";
import ProfileNavList from "./ProfileNavList";
import LogoutConfirmDialog from "./LogoutConfirmDialog";
import { ArrowLeft, Home, LogOut, X } from "lucide-react";

export default function ProfilePanel() {
  const { isProfilePanelOpen, closeProfilePanel } = useUIStore();
  const { logout } = useAuth();
  const { t } = useI18n();
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isProfilePanelOpen) {
        if (showLogoutConfirm) setShowLogoutConfirm(false);
        else closeProfilePanel();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isProfilePanelOpen, showLogoutConfirm, closeProfilePanel]);

  const handleLogoutClick = () => {
    setShowLogoutConfirm(true);
  };

  const confirmLogout = () => {
    setShowLogoutConfirm(false);
    closeProfilePanel();
    logout();
  };

  return (
    <>
      <AnimatePresence>
        {isProfilePanelOpen && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeProfilePanel}
              className="fixed inset-0 z-[100] bg-black/20 backdrop-blur-sm"
              aria-hidden="true"
            />

            {/* Slide-in Panel */}
            <motion.div
              ref={panelRef}
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", bounce: 0, duration: 0.4 }}
              className="fixed top-0 right-0 bottom-0 z-[101] flex w-full max-w-[400px] flex-col bg-background shadow-2xl border-l border-border"
              role="dialog"
              aria-modal="true"
              aria-label="User Profile"
            >
              <div className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-border/80 bg-background/95 backdrop-blur-md px-4 py-3">
                <button
                  type="button"
                  onClick={closeProfilePanel}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-border/80 bg-muted/65 px-3 text-xs font-semibold text-foreground hover:bg-muted transition-colors cursor-pointer"
                  aria-label={t.common.back}
                >
                  <ArrowLeft className="w-4 h-4 shrink-0" />
                  <span>{t.common.back}</span>
                </button>

                <span className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  {t.common.account}
                </span>

                <div className="flex items-center gap-1.5">
                  <Link
                    href="/"
                    onClick={closeProfilePanel}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-blue-600/25 bg-blue-600/10 px-3 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:bg-blue-600 hover:text-white transition-colors"
                  >
                    <Home className="w-3.5 h-3.5 shrink-0" />
                    <span>{t.nav.home}</span>
                  </Link>
                  <button
                    type="button"
                    onClick={closeProfilePanel}
                    aria-label={t.common.close}
                    className="hidden sm:inline-flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-border/80 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
                <ProfileHeader />
                <ProfileStats />
                <ThemeSwitcher />
                <AvatarPicker />
                <ProfileNavList />
                
                {/* Logout Action */}
                <div className="p-6">
                  <button
                    onClick={handleLogoutClick}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 py-3 text-sm font-semibold text-red-600 transition-colors hover:bg-red-100 hover:text-red-700 dark:border-red-900/30 dark:bg-red-500/10 dark:text-red-500 dark:hover:bg-red-500/20 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    {t.profile.signOut}
                  </button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <LogoutConfirmDialog
        isOpen={showLogoutConfirm}
        onClose={() => setShowLogoutConfirm(false)}
        onConfirm={confirmLogout}
      />
    </>
  );
}
