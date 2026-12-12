"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth/AuthContext";
import {
  evaluateRecognitionClient,
  getEffectiveDemoUid,
  markAchievementsPresentedClient,
  subscribeRecognitionRefresh,
} from "@/lib/recognition/client";
import { EarnedAchievement } from "@/lib/recognition/types";
import { useUIStore } from "@/store/useUIStore";
import { AchievementUnlockOverlay } from "./AchievementUnlockOverlay";
import { ProfileConsentDialog } from "./ProfileConsentDialog";

const DEFER_KEY = "janvoice_consent_deferred_uid";

/**
 * Evaluates authenticated/demo citizen contributions cleanly when entering core
 * civic flows and presents newly unlocked medals once without replay on refresh.
 */
export function RecognitionUnlockWatcher() {
  const pathname = usePathname();
  const { user, firebaseUser, isDemo, loading } = useAuth();
  const markAchievementsPresented = useUIStore((s) => s.markAchievementsPresented);
  const setAvatar = useUIStore((s) => s.setAvatar);
  const setPublicProfileSettings = useUIStore((s) => s.setPublicProfileSettings);
  const [deferredForUid, setDeferredForUid] = useState<string | null>(null);
  const [completedInSessionUid, setCompletedInSessionUid] = useState<string | null>(null);
  const [storageChecked, setStorageChecked] = useState(false);

  useEffect(() => {
    Promise.resolve().then(() => {
      try {
        const stored = window.sessionStorage.getItem(DEFER_KEY);
        if (stored) setDeferredForUid(stored);
      } catch {}
      setStorageChecked(true);
    });
  }, []);

  useEffect(() => {
    if (!user) return;
    if (user.avatarId) setAvatar(user.avatarId);
    if (
      user.displayMode !== undefined ||
      user.publicName !== undefined ||
      user.profileSetup !== undefined ||
      user.publicUsername !== undefined ||
      user.isPublicProfile !== undefined ||
      user.showActivityPublic !== undefined
    ) {
      setPublicProfileSettings({
        displayMode: user.displayMode,
        publicName: user.publicName,
        profileSetup: user.profileSetup,
        publicUsername: user.publicUsername,
        isPublicProfile: user.isPublicProfile,
        showActivityPublic: user.showActivityPublic,
      });
    }
  }, [user, setAvatar, setPublicProfileSettings]);

  const [pendingQueue, setPendingQueue] = useState<EarnedAchievement[]>([]);
  const runningRef = useRef(false);

  const runCheck = useCallback(async () => {
    if (loading || !user || runningRef.current) return;
    // Do not interrupt active home hero / interactive story playback with overlays
    if (pathname === "/how-it-works") return;

    const effectiveDemoUid = getEffectiveDemoUid(user, firebaseUser, isDemo);
    if (!firebaseUser && !effectiveDemoUid) return;

    runningRef.current = true;
    try {
      const result = await evaluateRecognitionClient({
        firebaseUser,
        demoUid: effectiveDemoUid,
      });

      const localSeen = new Set(useUIStore.getState().presentedAchievementIds);
      const serverSeen = result.presentedAchievementIds || [];
      if (serverSeen.length > 0) {
        markAchievementsPresented(serverSeen);
        for (const id of serverSeen) localSeen.add(id);
      }

      const unpresented = (result.newlyAwardedForPresentation || []).filter(
        (badge) => !localSeen.has(badge.awardId)
      );

      if (unpresented.length > 0) {
        // Persist presented state immediately before reveal so hard reloads cannot duplicate animation
        const idsToMark = unpresented.map((b) => b.awardId);
        markAchievementsPresented(idsToMark);
        markAchievementsPresentedClient({
          awardIds: idsToMark,
          firebaseUser,
          demoUid: effectiveDemoUid,
        }).catch(() => {});

        setPendingQueue(unpresented);
      }
    } catch {
      // Quietly degrade if network or API is offline
    } finally {
      runningRef.current = false;
    }
  }, [loading, user, firebaseUser, isDemo, pathname, markAchievementsPresented]);

  useEffect(() => {
    if (!user || loading) return;
    const timer = setTimeout(() => {
      runCheck();
    }, 350);
    return () => clearTimeout(timer);
  }, [user, loading, pathname, runCheck]);

  useEffect(() => {
    return subscribeRecognitionRefresh(() => {
      runCheck();
    });
  }, [runCheck]);

  const handleComplete = (presentedIds: string[]) => {
    if (presentedIds.length > 0) {
      markAchievementsPresented(presentedIds);
    }
    setPendingQueue([]);
  };

  const showConsentPrompt = Boolean(
    storageChecked &&
      !loading &&
      user &&
      !isDemo &&
      !user.uid.startsWith("demo_") &&
      pathname !== "/how-it-works" &&
      user.profileSetup !== "complete" &&
      completedInSessionUid !== user.uid &&
      deferredForUid !== user.uid &&
      pendingQueue.length === 0
  );

  const effectiveDemoUid = getEffectiveDemoUid(user, firebaseUser, isDemo);

  return (
    <>
      {pendingQueue.length > 0 && (
        <AchievementUnlockOverlay
          achievements={pendingQueue}
          onComplete={handleComplete}
        />
      )}
      {showConsentPrompt && user && (
        <ProfileConsentDialog
          user={user}
          firebaseUser={firebaseUser}
          demoUid={effectiveDemoUid}
          onComplete={() => {
            setCompletedInSessionUid(user.uid);
          }}
          onDefer={() => {
            try {
              window.sessionStorage.setItem(DEFER_KEY, user.uid);
            } catch {}
            setDeferredForUid(user.uid);
          }}
        />
      )}
    </>
  );
}
