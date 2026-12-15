import { Component, type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Theme = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';
type Accent = 'default' | 'cinematic';

interface UIState {
  isProfilePanelOpen: boolean;
  theme: Theme;
  accent: Accent;
  avatarId?: string;
  selectedAvatarId: string;
  avatarOwnerUid: string;
  displayMode: "full_name" | "first_initial" | "nickname" | "private";
  publicName: string;
  profileSetup: "complete" | "pending";
  publicUsername: string;
  isPublicProfile: boolean;
  showActivityPublic: boolean;
  presentedAchievementIds: string[];

  toggleProfilePanel: () => void;
  closeProfilePanel: () => void;
  openProfilePanel: () => void;
  setTheme: (theme: Theme) => void;
  setAccent: (accent: Accent) => void;
  setAvatar: (avatarId: string, ownerUid?: string) => void;
  setPublicProfileSettings: (patch: {
    displayMode?: "full_name" | "first_initial" | "nickname" | "private";
    publicName?: string;
    profileSetup?: "complete" | "pending";
    publicUsername?: string;
    isPublicProfile?: boolean;
    showActivityPublic?: boolean;
  }) => void;
  markAchievementsPresented: (awardIds: string[]) => void;
}

export const useUIStore = create<UIState>()(
  persist(
    (set) => ({
      isProfilePanelOpen: false,
      theme: 'system',
      accent: 'default',
      selectedAvatarId: 'game-avatar-01',
      avatarOwnerUid: '',
      displayMode: 'full_name',
      publicName: '',
      profileSetup: 'complete',
      publicUsername: '',
      isPublicProfile: true,
      showActivityPublic: true,
      presentedAchievementIds: [],

      toggleProfilePanel: () => set((state) => ({ isProfilePanelOpen: !state.isProfilePanelOpen })),
      closeProfilePanel: () => set({ isProfilePanelOpen: false }),
      openProfilePanel: () => set({ isProfilePanelOpen: true }),
      setTheme: (theme) => {
        set({ theme });
        if (typeof document !== 'undefined') {
          const resolved =
            theme === 'system'
              ? window.matchMedia('(prefers-color-scheme: dark)').matches
                ? 'dark'
                : 'light'
              : theme;
          document.documentElement.setAttribute('data-theme', resolved);
          document.documentElement.classList.toggle('dark', resolved === 'dark');
          document.documentElement.style.colorScheme = resolved;
        }
      },
      setAccent: (accent) => {
        set({ accent });
        if (typeof document !== 'undefined') {
          document.documentElement.setAttribute('data-accent', accent);
        }
      },
      setAvatar: (avatarId, ownerUid) =>
        set((state) => ({
          selectedAvatarId: avatarId,
          avatarOwnerUid: ownerUid !== undefined ? ownerUid : state.avatarOwnerUid,
        })),
      setPublicProfileSettings: (patch) =>
        set((state) => ({
          displayMode: patch.displayMode !== undefined ? patch.displayMode : state.displayMode,
          publicName: patch.publicName !== undefined ? patch.publicName : state.publicName,
          profileSetup: patch.profileSetup !== undefined ? patch.profileSetup : state.profileSetup,
          publicUsername: patch.publicUsername !== undefined ? patch.publicUsername : state.publicUsername,
          isPublicProfile: patch.isPublicProfile !== undefined ? patch.isPublicProfile : state.isPublicProfile,
          showActivityPublic:
            patch.showActivityPublic !== undefined ? patch.showActivityPublic : state.showActivityPublic,
        })),
      markAchievementsPresented: (awardIds) =>
        set((state) => {
          const merged = new Set(state.presentedAchievementIds);
          for (const id of awardIds) {
            if (id) merged.add(id);
          }
          return { presentedAchievementIds: Array.from(merged) };
        }),
    }),
    {
      name: 'janvoice_ui_settings',
      partialize: (state) => ({
        theme: state.theme,
        accent: state.accent,
        selectedAvatarId: state.selectedAvatarId,
        avatarOwnerUid: state.avatarOwnerUid,
        displayMode: state.displayMode,
        publicName: state.publicName,
        profileSetup: state.profileSetup,
        publicUsername: state.publicUsername,
        isPublicProfile: state.isPublicProfile,
        showActivityPublic: state.showActivityPublic,
        presentedAchievementIds: state.presentedAchievementIds,
      }), // Persist only these
      onRehydrateStorage: () => (state) => {
        // Run after hydration to ensure initial state is synced with DOM
        if (state && typeof document !== 'undefined') {
          state.setTheme(state.theme);
          state.setAccent(state.accent);
        }
      }
    }
  )
);

const subscribeResolvedTheme = (cb: () => void) => {
  if (typeof window === 'undefined') return () => {};
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  const onMediaChange = () => {
    // Keep DOM attributes synchronized whenever System mode tracks live OS changes
    if (useUIStore.getState().theme === 'system') {
      const resolved = mq.matches ? 'dark' : 'light';
      document.documentElement.setAttribute('data-theme', resolved);
      document.documentElement.classList.toggle('dark', resolved === 'dark');
      document.documentElement.style.colorScheme = resolved;
    }
    cb();
  };
  mq.addEventListener('change', onMediaChange);
  const observer = new MutationObserver(() => cb());
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  return () => {
    mq.removeEventListener('change', onMediaChange);
    observer.disconnect();
  };
};

const getClientResolvedTheme = (): ResolvedTheme => {
  const theme = useUIStore.getState().theme;
  if (theme === 'dark') return 'dark';
  if (theme === 'light') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
};

const getServerResolvedTheme = (): ResolvedTheme | null => null;

/**
 * Reactively resolves the app theme ('light' | 'dark'), honoring explicit toggles
 * and live OS 'prefers-color-scheme' updates when theme === 'system'.
 */
export function useResolvedTheme(): ResolvedTheme | null {
  const theme = useUIStore((s) => s.theme);
  const snapshot = useSyncExternalStore(
    subscribeResolvedTheme,
    getClientResolvedTheme,
    getServerResolvedTheme
  );
  if (snapshot === null) return null;
  if (theme === 'dark') return 'dark';
  if (theme === 'light') return 'light';
  return snapshot;
}

/**
 * Safely unmounts and disposes an active WebGL map instance before remounting with
 * the next colorScheme, ensuring two WebGL maps never coexist simultaneously.
 */
export function useDisposableMapTheme(
  targetTheme: ResolvedTheme | null,
  onBeforeRemount?: () => void
): ResolvedTheme | null {
  const [mountedTheme, setMountedTheme] = useState<ResolvedTheme | null>(null);
  const disposedPreviousRef = useRef(false);
  const onBeforeRemountRef = useRef(onBeforeRemount);

  useEffect(() => {
    onBeforeRemountRef.current = onBeforeRemount;
  }, [onBeforeRemount]);

  useEffect(() => {
    if (!targetTheme) return;

    if (mountedTheme === targetTheme) {
      disposedPreviousRef.current = false;
      return;
    }

    // Old map instance still active while targetTheme changed: snapshot camera and unmount first
    if (mountedTheme !== null) {
      const unmountRaf = window.requestAnimationFrame(() => {
        onBeforeRemountRef.current?.();
        disposedPreviousRef.current = true;
        setMountedTheme(null);
      });
      return () => window.cancelAnimationFrame(unmountRaf);
    }

    // Hold neutral map surface briefly after disposing an old WebGL map before mounting the next one
    if (disposedPreviousRef.current) {
      const remountTimer = window.setTimeout(() => {
        setMountedTheme(targetTheme);
      }, 60);
      return () => window.clearTimeout(remountTimer);
    }

    // Initial mount (StrictMode-safe: re-schedules cleanly if first effect is cancelled before RAF)
    const mountRaf = window.requestAnimationFrame(() => {
      setMountedTheme(targetTheme);
    });
    return () => window.cancelAnimationFrame(mountRaf);
  }, [targetTheme, mountedTheme]);

  return mountedTheme;
}

/**
 * Isolates Google Maps / AdvancedMarker lifecycle errors (for instance when
 * demo key quota exhaustion invalidates an active map during theme remount)
 * so the page stays interactive over its neutral map backdrop.
 */
export class MapErrorBoundary extends Component<
  { children: ReactNode; fallback?: ReactNode; onError?: () => void },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch() {
    this.props.onError?.();
  }

  render() {
    return this.state.hasError ? (this.props.fallback ?? null) : this.props.children;
  }
}
