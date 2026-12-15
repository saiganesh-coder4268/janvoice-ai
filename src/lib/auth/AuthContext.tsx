"use client";

import { createContext, useContext, useEffect, useState, useCallback } from "react";
import {
  onAuthStateChanged,
  User as FirebaseUser,
  getRedirectResult,
  signInWithPopup,
  signInWithRedirect,
  GoogleAuthProvider,
  signOut,
  setPersistence,
  browserLocalPersistence,
  signInWithEmailAndPassword,
  updateProfile,
} from "firebase/auth";
import { auth, db } from "../firebase/config";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { User } from "../../types";
import { DEMO_USER, DEMO_MP_USER, isDemoMode } from "../demo/demoData";
import { emitRecognitionRefresh, patchProfilePreferencesClient } from "../recognition/client";
import { defaultAvatarForUid } from "../recognition/display";
import {
  deriveEmailDefaultName,
  isSensitiveIdentityText,
  resolveProfileDisplayName,
  sanitizeDisplayText,
} from "../identity/displayName";
import { GAME_AVATAR_IDS } from "@/components/profile/GameAvatar";
import { useUIStore } from "@/store/useUIStore";

export function formatFirebaseAuthError(err: unknown, flow: "google" | "email" = "google"): string {
  const authErr = err as { code?: string; message?: string };
  const code = authErr?.code || "";
  const rawMessage = authErr?.message || "";

  if (code === "auth/popup-blocked" || rawMessage.includes("popup-blocked")) {
    return "Sign-in popup was blocked by your browser. Redirecting to Google Sign-In...";
  }
  if (
    code === "auth/operation-not-allowed" ||
    rawMessage.includes("PASSWORD_LOGIN_DISABLED") ||
    rawMessage.includes("operation-not-allowed")
  ) {
    return flow === "email"
      ? "Email/password sign-in is disabled in Firebase Console for this project. Use Google Sign-In instead."
      : "Google Sign-In provider is disabled in Firebase Console.";
  }
  if (code === "auth/unauthorized-domain") {
    return "This domain is not authorized in Firebase Authentication settings.";
  }
  if (
    code === "auth/invalid-credential" ||
    code === "auth/wrong-password" ||
    code === "auth/user-not-found" ||
    code === "auth/invalid-email"
  ) {
    return "Incorrect email or password. Please verify your credentials.";
  }
  if (code === "auth/too-many-requests") {
    return "Too many sign-in attempts. Please wait a moment and try again.";
  }
  if (code === "auth/network-request-failed") {
    return "Network error contacting Firebase Authentication. Check your internet connection.";
  }
  if (code === "auth/account-exists-with-different-credential") {
    return "An account with this email already exists with a different sign-in provider.";
  }
  if (code === "auth/invalid-api-key" || code === "auth/internal-error") {
    return "Firebase authentication configuration error. Verify project keys and try again.";
  }

  const cleaned = rawMessage
    .replace(/^Firebase:\s*/i, "")
    .replace(/\s*\(auth\/[^)]+\)\.?$/i, "")
    .trim();
  return cleaned || (flow === "email" ? "Sign-in failed. Please try again." : "Google sign-in failed. Please try again.");
}

function sanitizePublicNameCandidate(raw?: string | null): string {
  const s = sanitizeDisplayText(raw || "", 48);
  if (!s || isSensitiveIdentityText(s)) return "";
  return s;
}

function pickValidGameAvatar(raw?: string | null): string | undefined {
  if (typeof raw !== "string") return undefined;
  const clean = raw.trim();
  return GAME_AVATAR_IDS.includes(clean as (typeof GAME_AVATAR_IDS)[number]) ? clean : undefined;
}

interface AuthContextType {
  user: User | null;
  firebaseUser: FirebaseUser | null;
  loading: boolean;
  error: string | null;
  isDemo: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signInAsDemo: (role?: "citizen" | "mp") => void;
  logout: () => Promise<void>;
  updateName: (newName: string) => Promise<void>;
  updateAvatar: (avatarId: string) => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  firebaseUser: null,
  loading: true,
  error: null,
  isDemo: false,
  signInWithGoogle: async () => {},
  signInWithEmail: async () => {},
  signInAsDemo: () => {},
  logout: async () => {},
  updateName: async () => {},
  updateAvatar: async () => {},
  clearError: () => {},
});

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isDemo, setIsDemo] = useState(() => isDemoMode());

  const clearError = useCallback(() => setError(null), []);

  const signInAsDemo = useCallback((role: "citizen" | "mp" = "citizen") => {
    if (!isDemoMode()) {
      setError("Demo sandbox mode is disabled in this environment.");
      return;
    }
    const demoProfile = role === "mp" ? DEMO_MP_USER : DEMO_USER;
    setUser(demoProfile);
    setIsDemo(true);
    if (typeof window !== "undefined") {
      localStorage.setItem("janvoice_demo_logged_in_user", JSON.stringify(demoProfile));
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const checkDemoMode = isDemoMode();

    // Only hydrate localStorage demo persona when NEXT_PUBLIC_DEMO_MODE=true
    if (typeof window !== "undefined") {
      if (!checkDemoMode) {
        try {
          localStorage.removeItem("janvoice_demo_logged_in_user");
        } catch {}
      } else {
        const saved = localStorage.getItem("janvoice_demo_logged_in_user");
        if (saved) {
          Promise.resolve().then(() => {
            if (cancelled) return;
            try {
              const parsed = JSON.parse(saved);
              setUser(parsed);
              setIsDemo(true);
            } catch {}
            setLoading(false);
          });
          return () => {
            cancelled = true;
          };
        }
        Promise.resolve().then(() => {
          if (cancelled) return;
          setUser(DEMO_USER);
          setIsDemo(true);
          setLoading(false);
        });
        return () => {
          cancelled = true;
        };
      }
    }

    if (!auth || typeof auth.onAuthStateChanged !== "function") {
      Promise.resolve().then(() => {
        if (cancelled) return;
        setUser(checkDemoMode ? DEMO_USER : null);
        setLoading(false);
      });
      return () => {
        cancelled = true;
      };
    }

    try {
      setPersistence(auth, browserLocalPersistence).catch(() => {});
      getRedirectResult(auth).catch((redirectErr) => {
        if (cancelled) return;
        const code = (redirectErr as { code?: string })?.code || "";
        if (
          code &&
          code !== "auth/popup-closed-by-user" &&
          code !== "auth/cancelled-popup-request"
        ) {
          setError(formatFirebaseAuthError(redirectErr, "google"));
        }
      });
    } catch {}

    const unsubscribe = onAuthStateChanged(
      auth,
      async (fbUser) => {
        if (fbUser) {
          setFirebaseUser(fbUser);
          try {
            if (db && typeof db.type === "string") {
              const userDocRef = doc(db, "users", fbUser.uid);
              const userDoc = await getDoc(userDocRef);

              if (userDoc.exists()) {
                const existing = userDoc.data() as User;
                let pubExisting: Partial<User> | null = null;
                try {
                  const pubSnap = await getDoc(doc(db, "publicProfiles", fbUser.uid));
                  if (pubSnap.exists()) {
                    pubExisting = pubSnap.data() as Partial<User>;
                  }
                } catch {
                  pubExisting = null;
                }

                // Preserve edited/saved profile name; fallback cleanly to email local-part default
                const providerName =
                  fbUser.providerData
                    ?.map((p) => sanitizePublicNameCandidate(p?.displayName))
                    .find(Boolean) || "";
                const resolvedPublicName = resolveProfileDisplayName({
                  publicName: existing.publicName,
                  storedName: existing.name,
                  email: fbUser.email || existing.email,
                  providerDisplayName: providerName,
                  authDisplayName: fbUser.displayName,
                  firstLoggedName: existing.firstLoggedName,
                });
                const resolvedName = resolvedPublicName || "Citizen";
                const resolvedShowActivity = existing.showActivityPublic !== false;

                const storeState =
                  typeof window !== "undefined" ? useUIStore.getState() : null;
                const localAvatarCandidate = pickValidGameAvatar(storeState?.selectedAvatarId);
                const ownLocalCustomAvatar =
                  localAvatarCandidate &&
                  localAvatarCandidate !== "game-avatar-01" &&
                  storeState &&
                  (!storeState.avatarOwnerUid || storeState.avatarOwnerUid === fbUser.uid)
                    ? localAvatarCandidate
                    : undefined;
                const resolvedAvatarId =
                  pickValidGameAvatar(existing.avatarId) ||
                  pickValidGameAvatar(pubExisting?.avatarId) ||
                  ownLocalCustomAvatar ||
                  defaultAvatarForUid(fbUser.uid);

                const needsIdentitySync =
                  !existing.name ||
                  isSensitiveIdentityText(existing.name) ||
                  !existing.publicName ||
                  isSensitiveIdentityText(existing.publicName) ||
                  existing.profileSetup !== "complete" ||
                  existing.displayMode !== "full_name" ||
                  existing.isPublicProfile === false ||
                  Boolean(existing.publicUsername) ||
                  existing.showActivityPublic === undefined ||
                  pickValidGameAvatar(existing.avatarId) !== resolvedAvatarId;

                if (needsIdentitySync) {
                  await setDoc(
                    userDocRef,
                    {
                      name: resolvedName,
                      profileSetup: "complete",
                      displayMode: "full_name",
                      publicName: resolvedPublicName,
                      publicUsername: "",
                      isPublicProfile: true,
                      showActivityPublic: resolvedShowActivity,
                      avatarId: resolvedAvatarId,
                    },
                    { merge: true }
                  ).catch(() => {});
                }

                if (resolvedPublicName && fbUser.displayName !== resolvedPublicName) {
                  updateProfile(fbUser, { displayName: resolvedPublicName }).catch(() => {});
                }

                // Auto-sync publicProfiles/{uid} with current saved profile name & avatar
                const existingPublicName = pubExisting?.publicName || "";
                const needsPublicResetOrHeal =
                  !pubExisting ||
                  pubExisting.displayMode !== "full_name" ||
                  pubExisting.profileSetup !== "complete" ||
                  pubExisting.isPublicProfile === false ||
                  Boolean(pubExisting.publicUsername) ||
                  (Boolean(resolvedPublicName) && existingPublicName !== resolvedPublicName) ||
                  pickValidGameAvatar(pubExisting.avatarId) !== resolvedAvatarId;

                if (needsPublicResetOrHeal) {
                  fbUser
                    .getIdToken()
                    .then((token) =>
                      fetch(
                        `/api/recognition/profile?uid=${encodeURIComponent(fbUser.uid)}&healPublic=1&avatarId=${encodeURIComponent(resolvedAvatarId)}`,
                        {
                          headers: { Authorization: `Bearer ${token}` },
                          cache: "no-store",
                        }
                      )
                    )
                    .then((res) => {
                      if (res?.ok && !cancelled) {
                        emitRecognitionRefresh();
                      }
                    })
                    .catch(() => {});
                }

                const resolvedUser: User = {
                  ...existing,
                  avatarId: resolvedAvatarId,
                  name: resolvedName,
                  profileSetup: "complete",
                  displayMode: "full_name",
                  publicName: resolvedPublicName,
                  publicUsername: "",
                  isPublicProfile: true,
                  showActivityPublic: resolvedShowActivity,
                };
                setUser(resolvedUser);
                useUIStore.getState().setPublicProfileSettings({
                  displayMode: "full_name",
                  publicName: resolvedPublicName,
                  profileSetup: "complete",
                  publicUsername: "",
                  isPublicProfile: true,
                  showActivityPublic: resolvedShowActivity,
                });
                useUIStore.getState().setAvatar(resolvedAvatarId, fbUser.uid);
              } else {
                const providerName =
                  fbUser.providerData
                    ?.map((p) => sanitizePublicNameCandidate(p?.displayName))
                    .find(Boolean) || "";
                const safeNewName =
                  deriveEmailDefaultName(fbUser.email) ||
                  providerName ||
                  sanitizePublicNameCandidate(fbUser.displayName);
                const newAvatarId = defaultAvatarForUid(fbUser.uid);
                const newUser: User = {
                  uid: fbUser.uid,
                  name: safeNewName || "Citizen",
                  email: fbUser.email || "",
                  role: "citizen",
                  avatarId: newAvatarId,
                  displayMode: "full_name",
                  publicName: safeNewName,
                  profileSetup: "complete",
                  publicUsername: "",
                  isPublicProfile: true,
                  showActivityPublic: true,
                  createdAt: new Date(),
                };
                if (safeNewName && fbUser.displayName !== safeNewName) {
                  updateProfile(fbUser, { displayName: safeNewName }).catch(() => {});
                }
                await setDoc(userDocRef, newUser).catch(() => {});
                useUIStore.getState().setPublicProfileSettings({
                  displayMode: "full_name",
                  publicName: safeNewName,
                  profileSetup: "complete",
                  publicUsername: "",
                  isPublicProfile: true,
                  showActivityPublic: true,
                });
                useUIStore.getState().setAvatar(newAvatarId, fbUser.uid);
                setUser(newUser);
                fbUser
                  .getIdToken()
                  .then((token) =>
                    fetch(
                      `/api/recognition/profile?uid=${encodeURIComponent(fbUser.uid)}&healPublic=1&avatarId=${encodeURIComponent(newAvatarId)}`,
                      {
                        headers: { Authorization: `Bearer ${token}` },
                        cache: "no-store",
                      }
                    )
                  )
                  .then((res) => {
                    if (res?.ok && !cancelled) emitRecognitionRefresh();
                  })
                  .catch(() => {});
              }
            } else {
              const fallbackName =
                deriveEmailDefaultName(fbUser.email) ||
                sanitizePublicNameCandidate(fbUser.displayName) ||
                "Citizen";
              setUser({
                uid: fbUser.uid,
                name: fallbackName,
                publicName: fallbackName === "Citizen" ? "" : fallbackName,
                email: fbUser.email || "",
                role: "citizen",
                createdAt: new Date(),
              });
            }
          } catch {
            const fallbackName =
              deriveEmailDefaultName(fbUser.email) ||
              sanitizePublicNameCandidate(fbUser.displayName) ||
              "Citizen";
            setUser({
              uid: fbUser.uid,
              name: fallbackName,
              publicName: fallbackName === "Citizen" ? "" : fallbackName,
              email: fbUser.email || "",
              role: "citizen",
              createdAt: new Date(),
            });
          }
        } else {
          // If in demo mode, fallback to demo citizen
          if (isDemoMode()) {
            setUser(DEMO_USER);
          } else {
            setFirebaseUser(null);
            setUser(null);
          }
        }
        setLoading(false);
      },
      (authError) => {
        console.warn("Auth state change error:", authError);
        if (isDemoMode()) {
          setUser(DEMO_USER);
          setIsDemo(true);
        } else {
          setFirebaseUser(null);
          setUser(null);
          setIsDemo(false);
          setError("Authentication state could not be verified.");
        }
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setError(null);
    if (isDemoMode() || !auth || !auth.app) {
      signInAsDemo("citizen");
      return;
    }

    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });

    try {
      await signInWithPopup(auth, provider);
    } catch (err: unknown) {
      const authErr = err as { code?: string; message?: string };
      const code = authErr?.code || "";
      if (
        code === "auth/popup-closed-by-user" ||
        code === "auth/cancelled-popup-request"
      ) {
        return;
      }
      if (
        code === "auth/popup-blocked" ||
        code === "auth/operation-not-supported-in-this-environment"
      ) {
        try {
          await signInWithRedirect(auth, provider);
          return;
        } catch (redirectErr: unknown) {
          setError(formatFirebaseAuthError(redirectErr, "google"));
          return;
        }
      }
      if (isDemoMode()) {
        signInAsDemo("citizen");
        setError("Switched to Demo Mode (sandbox fallback active)");
        return;
      }
      setError(formatFirebaseAuthError(err, "google"));
    }
  }, [signInAsDemo]);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    setError(null);
    const normalized = email.trim().toLowerCase();
    if (isDemoMode() || !auth || !auth.app) {
      if (!isDemoMode()) {
        throw new Error("Authentication service is unavailable.");
      }
      const role = normalized === "mp@vizag.gov.in" ? "mp" : "citizen";
      signInAsDemo(role);
      return;
    }

    try {
      await signInWithEmailAndPassword(auth, normalized, password);
    } catch (err: unknown) {
      // Demo credential fallback is strictly restricted to NEXT_PUBLIC_DEMO_MODE=true
      if (isDemoMode() && (normalized === "mp@vizag.gov.in" || normalized === "demo@vizag.gov.in")) {
        const role = normalized === "mp@vizag.gov.in" ? "mp" : "citizen";
        signInAsDemo(role);
        return;
      }
      const message = formatFirebaseAuthError(err, "email");
      setError(message);
      throw new Error(message);
    }
  }, [signInAsDemo]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleProfilePatch = (ev: Event) => {
      const detail = (ev as CustomEvent<Partial<User>>).detail;
      if (!detail) return;
      setUser((prev) => (prev ? { ...prev, ...detail } : prev));
    };
    window.addEventListener("janvoice-user-profile-sync", handleProfilePatch);
    return () => window.removeEventListener("janvoice-user-profile-sync", handleProfilePatch);
  }, []);

  const logout = useCallback(async () => {
    setError(null);
    if (typeof window !== "undefined") {
      localStorage.removeItem("janvoice_demo_logged_in_user");
    }
    if (auth && typeof auth.signOut === "function") {
      try {
        await signOut(auth);
      } catch {}
    }
    useUIStore.getState().setPublicProfileSettings({
      displayMode: "full_name",
      publicName: "",
      profileSetup: "complete",
      publicUsername: "",
      isPublicProfile: true,
      showActivityPublic: true,
    });
    useUIStore.getState().setAvatar("game-avatar-01", "");
    setUser(null);
    setFirebaseUser(null);
    emitRecognitionRefresh();
  }, []);

  const updateName = useCallback(
    async (newName: string) => {
      if (!user) {
        throw new Error("Sign in to update your profile name.");
      }
      const clean = sanitizeDisplayText(newName, 48);
      if (clean.length < 2) {
        throw new Error("Profile name must be at least 2 characters.");
      }
      if (isSensitiveIdentityText(clean)) {
        throw new Error(
          "Enter a display name without email addresses, phone numbers, or generic placeholders."
        );
      }

      const demoUid =
        isDemo || user.uid.startsWith("demo_") ? user.uid : undefined;

      if (typeof window !== "undefined" && demoUid) {
        const updated = {
          ...user,
          name: clean,
          publicName: clean,
        };
        localStorage.setItem(
          "janvoice_demo_logged_in_user",
          JSON.stringify(updated)
        );
      }

      if (firebaseUser) {
        await patchProfilePreferencesClient({
          patch: {
            displayName: clean,
            publicName: clean,
          },
          firebaseUser,
        });
        await updateProfile(firebaseUser, { displayName: clean }).catch(
          () => {}
        );
        if (db && typeof db.type === "string") {
          await setDoc(
            doc(db, "users", firebaseUser.uid),
            { name: clean, publicName: clean },
            { merge: true }
          ).catch(() => {});
        }
      } else if (demoUid) {
        await patchProfilePreferencesClient({
          patch: {
            displayName: clean,
            publicName: clean,
          },
          demoUid,
        }).catch(() => {});
      }

      setUser((prev) =>
        prev
          ? {
              ...prev,
              name: clean,
              publicName: clean,
            }
          : prev
      );
      useUIStore.getState().setPublicProfileSettings({
        displayMode: "full_name",
        publicName: clean,
        profileSetup: "complete",
        publicUsername: "",
        isPublicProfile: true,
        showActivityPublic: user.showActivityPublic !== false,
      });
      emitRecognitionRefresh();
    },
    [firebaseUser, isDemo, user]
  );

  const updateAvatar = useCallback(
    async (avatarId: string) => {
      if (!user) return;
      setUser((prev) => (prev ? { ...prev, avatarId } : prev));
      if (typeof window !== "undefined" && isDemoMode()) {
        const updated = { ...user, avatarId };
        localStorage.setItem("janvoice_demo_logged_in_user", JSON.stringify(updated));
      }
      if (auth?.currentUser && db && typeof db.type === "string") {
        try {
          const userDocRef = doc(db, "users", auth.currentUser.uid);
          await setDoc(userDocRef, { avatarId }, { merge: true }).catch(() => {});
        } catch {}
      }
    },
    [user]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        firebaseUser,
        loading,
        error,
        isDemo,
        signInWithGoogle,
        signInWithEmail,
        signInAsDemo,
        logout,
        updateName,
        updateAvatar,
        clearError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
