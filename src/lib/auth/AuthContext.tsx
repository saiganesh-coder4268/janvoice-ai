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

function derivePublicNameForMode(
  mode: User["displayMode"],
  fullName: string,
  explicitPublicName?: string
): string {
  if (!mode || mode === "private") return "";
  if (mode === "nickname") return (explicitPublicName || "").trim().slice(0, 48);
  const cleaned = fullName.trim().slice(0, 48);
  if (!cleaned) return "";
  if (mode === "first_initial") {
    const parts = cleaned.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
    }
    return parts[0] || "";
  }
  return cleaned;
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
                // Automatically publish real user display names on leaderboard without blocking consent modals
                const resolvedName =
                  (existing.name && existing.name.trim()) ||
                  fbUser.displayName?.trim() ||
                  fbUser.email?.split("@")[0] ||
                  "Citizen";
                const resolvedDisplayMode: NonNullable<User["displayMode"]> =
                  existing.displayMode === "nickname" || existing.displayMode === "first_initial"
                    ? existing.displayMode
                    : "full_name";
                const resolvedProfileSetup = "complete" as const;
                const resolvedPublicName =
                  derivePublicNameForMode(resolvedDisplayMode, resolvedName, existing.publicName) ||
                  resolvedName;
                const resolvedIsPublic = true;

                const needsIdentityUpgrade =
                  existing.profileSetup !== "complete" ||
                  existing.displayMode === "private" ||
                  !existing.displayMode ||
                  !existing.publicName ||
                  existing.isPublicProfile !== true ||
                  existing.showActivityPublic === undefined ||
                  !existing.name;

                if (needsIdentityUpgrade) {
                  await setDoc(
                    userDocRef,
                    {
                      name: resolvedName,
                      profileSetup: resolvedProfileSetup,
                      displayMode: resolvedDisplayMode,
                      publicName: resolvedPublicName,
                      isPublicProfile: resolvedIsPublic,
                      showActivityPublic: existing.showActivityPublic ?? true,
                    },
                    { merge: true }
                  ).catch(() => {});

                  // Mirror to server recognition store & publicProfiles cleanly
                  fbUser
                    .getIdToken()
                    .then((token) =>
                      fetch("/api/recognition/profile", {
                        method: "PATCH",
                        headers: {
                          "Content-Type": "application/json",
                          Authorization: `Bearer ${token}`,
                        },
                        body: JSON.stringify({
                          displayName: resolvedName,
                          displayMode: resolvedDisplayMode,
                          ...(resolvedDisplayMode === "nickname"
                            ? { nickname: resolvedPublicName, publicName: resolvedPublicName }
                            : { publicName: resolvedPublicName }),
                          profileSetup: "complete",
                          isPublicProfile: true,
                          showActivityPublic: existing.showActivityPublic ?? true,
                        }),
                      })
                    )
                    .catch(() => {});
                }

                const resolvedUser: User = {
                  ...existing,
                  name: resolvedName,
                  profileSetup: resolvedProfileSetup,
                  displayMode: resolvedDisplayMode,
                  publicName: resolvedPublicName,
                  isPublicProfile: resolvedIsPublic,
                  showActivityPublic: existing.showActivityPublic ?? true,
                };
                setUser(resolvedUser);
                useUIStore.getState().setPublicProfileSettings({
                  displayMode: resolvedDisplayMode,
                  publicName: resolvedPublicName,
                  profileSetup: resolvedProfileSetup,
                  publicUsername: existing.publicUsername || "",
                  isPublicProfile: resolvedIsPublic,
                  showActivityPublic: existing.showActivityPublic ?? true,
                });
                if (existing.avatarId) {
                  useUIStore.getState().setAvatar(existing.avatarId);
                }
              } else {
                const resolvedNewName =
                  fbUser.displayName?.trim() || fbUser.email?.split("@")[0] || "Citizen";
                const newUser: User = {
                  uid: fbUser.uid,
                  name: resolvedNewName,
                  email: fbUser.email || "",
                  role: "citizen",
                  displayMode: "full_name",
                  publicName: resolvedNewName,
                  profileSetup: "complete",
                  isPublicProfile: true,
                  showActivityPublic: true,
                  createdAt: new Date(),
                };
                await setDoc(userDocRef, newUser).catch(() => {});
                fbUser
                  .getIdToken()
                  .then((token) =>
                    fetch("/api/recognition/profile", {
                      method: "PATCH",
                      headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`,
                      },
                      body: JSON.stringify({
                        displayName: resolvedNewName,
                        displayMode: "full_name",
                        publicName: resolvedNewName,
                        profileSetup: "complete",
                        isPublicProfile: true,
                        showActivityPublic: true,
                      }),
                    })
                  )
                  .catch(() => {});
                useUIStore.getState().setPublicProfileSettings({
                  displayMode: "full_name",
                  publicName: resolvedNewName,
                  profileSetup: "complete",
                  isPublicProfile: true,
                  showActivityPublic: true,
                });
                setUser(newUser);
              }
            } else {
              setUser({
                uid: fbUser.uid,
                name: fbUser.displayName || "Citizen",
                email: fbUser.email || "",
                role: "citizen",
                createdAt: new Date(),
              });
            }
          } catch {
            setUser({
              uid: fbUser.uid,
              name: fbUser.displayName || "Citizen",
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
    setUser(null);
    setFirebaseUser(null);
  }, []);

  const updateName = useCallback(
    async (newName: string) => {
      if (!user) return;
      const trimmed = newName.trim();
      if (!trimmed) return;
      const nextPublicName =
        user.displayMode === "full_name" || user.displayMode === "first_initial"
          ? derivePublicNameForMode(user.displayMode, trimmed, user.publicName)
          : user.publicName;
      setUser((prev) =>
        prev
          ? {
              ...prev,
              name: trimmed,
              ...(nextPublicName !== undefined ? { publicName: nextPublicName } : {}),
            }
          : prev
      );
      if (nextPublicName !== undefined) {
        useUIStore.getState().setPublicProfileSettings({ publicName: nextPublicName });
      }
      if (typeof window !== "undefined" && isDemoMode()) {
        const updated = {
          ...user,
          name: trimmed,
          ...(nextPublicName !== undefined ? { publicName: nextPublicName } : {}),
        };
        localStorage.setItem("janvoice_demo_logged_in_user", JSON.stringify(updated));
      }
      if (auth?.currentUser) {
        try {
          await updateProfile(auth.currentUser, { displayName: trimmed }).catch(() => {});
          if (db && typeof db.type === "string") {
            const userDocRef = doc(db, "users", auth.currentUser.uid);
            await setDoc(
              userDocRef,
              {
                name: trimmed,
                ...(nextPublicName !== undefined ? { publicName: nextPublicName } : {}),
              },
              { merge: true }
            ).catch(() => {});
          }
          if (
            user.profileSetup === "complete" &&
            (user.displayMode === "full_name" || user.displayMode === "first_initial")
          ) {
            const token = await auth.currentUser.getIdToken().catch(() => null);
            if (token) {
              await fetch("/api/recognition/profile", {
                method: "PATCH",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                  displayMode: user.displayMode,
                  publicName: nextPublicName || trimmed,
                }),
              }).catch(() => {});
            }
          }
        } catch {}
      }
    },
    [user]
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
