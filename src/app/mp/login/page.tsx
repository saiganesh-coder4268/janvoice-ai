"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth/AuthContext";
import { Button } from "@/components/ui/button";
import { ShieldCheck, Loader2, LogOut, AlertTriangle } from "lucide-react";
import { useI18n } from "@/lib/i18n/I18nContext";
import { isDemoMode } from "@/lib/demo/demoData";

const ALLOWED_AUTHORITY_ROLES = new Set(["mp", "authority", "admin"]);

export default function MPLoginPage() {
  const { t } = useI18n();
  const demoEnabled = isDemoMode();
  const [email, setEmail] = useState(demoEnabled ? "mp@vizag.gov.in" : "");
  const [password, setPassword] = useState(demoEnabled ? "demo123" : "");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const {
    user,
    firebaseUser,
    loading: authLoading,
    error: authError,
    signInWithGoogle,
    signInWithEmail,
    signInAsDemo,
    logout,
    clearError,
  } = useAuth();
  const router = useRouter();

  const hasAuthorityAccess =
    Boolean(user && ALLOWED_AUTHORITY_ROLES.has(user.role)) &&
    (Boolean(firebaseUser) || demoEnabled);

  useEffect(() => {
    if (!authLoading && hasAuthorityAccess) {
      router.replace("/mp");
    }
  }, [authLoading, hasAuthorityAccess, router]);

  const handleGoogleLogin = async () => {
    setError("");
    clearError();
    setIsGoogleLoading(true);
    try {
      await signInWithGoogle();
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    clearError();
    setIsSubmitting(true);

    try {
      await signInWithEmail(email, password);
      router.push("/mp");
    } catch (err: unknown) {
      if (demoEnabled) {
        signInAsDemo("mp");
        router.push("/mp");
        return;
      }
      setError(
        err instanceof Error
          ? err.message
          : "Authentication failed. Please check your MP/authority credentials."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOneClickDemo = () => {
    if (!demoEnabled) return;
    signInAsDemo("mp");
    router.push("/mp");
  };

  const activeError = error || authError || "";

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <div className="bg-card p-8 rounded-2xl shadow-md border border-border max-w-md w-full space-y-6">
        <div className="flex flex-col items-center">
          <div className="h-14 w-14 bg-blue-500/12 border border-blue-500/25 text-blue-600 dark:text-blue-400 rounded-2xl flex items-center justify-center mb-4">
            <ShieldCheck className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t.mp.login.title}</h1>
          <p className="text-muted-foreground mt-2 text-center text-sm">
            {t.mp.login.subtitle}
          </p>
        </div>

        {/* Signed in as non-authority notice */}
        {!authLoading && user && firebaseUser && !hasAuthorityAccess && (
          <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 space-y-2.5 text-sm">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1 min-w-0">
                <p className="font-semibold text-foreground">{t.mp.login.roleRequiredTitle}</p>
                <p className="text-xs text-muted-foreground break-words">
                  {t.mp.login.signedInAsLabel}{" "}
                  <strong className="text-foreground">{user.email || user.name}</strong> (role:{" "}
                  <code>{user.role}</code>)
                </p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {t.mp.login.roleRequiredDesc}
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void logout()}
              className="w-full gap-2 text-xs"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{t.mp.login.switchAccount}</span>
            </Button>
          </div>
        )}

        {/* Quick Demo Login Option — strictly visible when NEXT_PUBLIC_DEMO_MODE=true */}
        {demoEnabled && (
          <div className="p-4 rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-center">
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 mb-2">
              {t.mp.login.quickAccessTitle}
            </p>
            <Button
              type="button"
              onClick={handleOneClickDemo}
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm shadow-xs gap-2"
            >
              <ShieldCheck className="h-4 w-4" /> {t.mp.login.enterDemo}
            </Button>
          </div>
        )}

        {/* Primary Google Authority Sign-In */}
        <Button
          type="button"
          variant="outline"
          disabled={isGoogleLoading}
          onClick={() => void handleGoogleLogin()}
          className="w-full h-11 rounded-xl font-semibold text-sm gap-2.5 border-border hover:bg-muted/70"
        >
          {isGoogleLoading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
          )}
          <span>{t.mp.login.continueWithGoogle}</span>
        </Button>

        <div className="relative flex items-center gap-3 text-xs text-muted-foreground">
          <div className="h-px flex-1 bg-border" />
          <span>{t.mp.login.orCredentials}</span>
          <div className="h-px flex-1 bg-border" />
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-muted-foreground mb-1">{t.mp.login.officialEmail}</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full p-3 border border-border rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all bg-background text-foreground"
              placeholder="mp@vizag.gov.in"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-muted-foreground mb-1">{t.mp.login.password}</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full p-3 border border-border rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all bg-background text-foreground"
              placeholder="••••••••"
              required
            />
          </div>

          {activeError && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300"
            >
              {activeError}
            </div>
          )}

          <Button
            type="submit"
            disabled={isSubmitting}
            className="w-full h-11 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold text-sm transition-colors"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {t.mp.login.signingIn}
              </>
            ) : (
              t.mp.login.signInCredentials
            )}
          </Button>
        </form>
      </div>
    </div>
  );
}
