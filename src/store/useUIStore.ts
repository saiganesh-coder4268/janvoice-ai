import { create } from 'zustand';
import { persist } from 'zustand/middleware';

type Theme = 'light' | 'dark' | 'system';
type Accent = 'default' | 'cinematic';

interface UIState {
  isProfilePanelOpen: boolean;
  theme: Theme;
  accent: Accent;
  avatarId?: string;
  selectedAvatarId: string;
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
  setAvatar: (avatarId: string) => void;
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
      displayMode: 'private',
      publicName: '',
      profileSetup: 'pending',
      publicUsername: '',
      isPublicProfile: false,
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
      setAvatar: (avatarId) => set({ selectedAvatarId: avatarId }),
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
