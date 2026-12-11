"use client";

import { createContext, useContext, useEffect, useState, useCallback } from "react";
import {
  onAuthStateChanged,
  User as FirebaseUser,
  signInWithPopup,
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
                if (existing.isPublicProfile === undefined || existing.showActivityPublic === undefined) {
                  await setDoc(
                    userDocRef,
                    {
                      isPublicProfile: existing.isPublicProfile ?? true,
                      showActivityPublic: existing.showActivityPublic ?? true,
                    },
                    { merge: true }
                  ).catch(() => {});
                }
                const publicProfileRef = doc(db, "publicProfiles", fbUser.uid);
                await setDoc(
                  publicProfileRef,
                  {
                    uid: fbUser.uid,
                    displayName: existing.name || fbUser.displayName || "Citizen",
                    avatarId: existing.avatarId || null,
                    publicUsername: existing.publicUsername || null,
                    isPublicProfile: existing.isPublicProfile ?? true,
                    showActivityPublic: existing.showActivityPublic ?? true,
                    updatedAt: new Date(),
                  },
                  { merge: true }
                ).catch(() => {});
                setUser({
                  ...existing,
                  isPublicProfile: existing.isPublicProfile ?? true,
                  showActivityPublic: existing.showActivityPublic ?? true,
                });
              } else {
                const newUser: User = {
                  uid: fbUser.uid,
                  name: fbUser.displayName || "Citizen",
                  email: fbUser.email || "",
                  role: "citizen",
                  isPublicProfile: true,
                  showActivityPublic: true,
                  createdAt: new Date(),
                };
                await setDoc(userDocRef, newUser).catch(() => {});
                const publicProfileRef = doc(db, "publicProfiles", fbUser.uid);
                await setDoc(
                  publicProfileRef,
                  {
                    uid: fbUser.uid,
                    displayName: newUser.name,
                    avatarId: null,
                    publicUsername: null,
                    isPublicProfile: true,
                    showActivityPublic: true,
                    updatedAt: new Date(),
                  },
                  { merge: true }
                ).catch(() => {});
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
      if (authErr?.code === "auth/popup-closed-by-user") return;
      if (isDemoMode()) {
        signInAsDemo("citizen");
        setError("Switched to Demo Mode (sandbox fallback active)");
        return;
      }
      const message = authErr?.message || "Google sign-in failed. Please try again.";
      setError(message);
      throw new Error(message);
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
      const authErr = err as { code?: string; message?: string };
      // Demo credential fallback is strictly restricted to NEXT_PUBLIC_DEMO_MODE=true
      if (isDemoMode() && (normalized === "mp@vizag.gov.in" || normalized === "demo@vizag.gov.in")) {
        const role = normalized === "mp@vizag.gov.in" ? "mp" : "citizen";
        signInAsDemo(role);
        return;
      }
      const message = authErr?.message || "Invalid email or password.";
      setError(message);
      throw new Error(message);
    }
  }, [signInAsDemo]);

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
      setUser((prev) => (prev ? { ...prev, name: newName } : prev));
      if (typeof window !== "undefined" && isDemoMode()) {
        const updated = { ...user, name: newName };
        localStorage.setItem("janvoice_demo_logged_in_user", JSON.stringify(updated));
      }
      if (auth?.currentUser) {
        try {
          await updateProfile(auth.currentUser, { displayName: newName });
          if (db && typeof db.type === "string") {
            const userDocRef = doc(db, "users", auth.currentUser.uid);
            await setDoc(userDocRef, { name: newName }, { merge: true });
            const publicRef = doc(db, "publicProfiles", auth.currentUser.uid);
            await setDoc(
              publicRef,
              { uid: auth.currentUser.uid, displayName: newName, updatedAt: new Date() },
              { merge: true }
            ).catch(() => {});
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
          await setDoc(userDocRef, { avatarId }, { merge: true });
          const publicRef = doc(db, "publicProfiles", auth.currentUser.uid);
          await setDoc(
            publicRef,
            { uid: auth.currentUser.uid, avatarId, updatedAt: new Date() },
            { merge: true }
          ).catch(() => {});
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
