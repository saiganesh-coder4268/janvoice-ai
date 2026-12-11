"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth/AuthContext";
import { Button } from "@/components/ui/button";
import { ShieldCheck, Loader2 } from "lucide-react";
import { useI18n } from "@/lib/i18n/I18nContext";
import { isDemoMode } from "@/lib/demo/demoData";

export default function MPLoginPage() {
  const { t } = useI18n();
  const demoEnabled = isDemoMode();
  const [email, setEmail] = useState(demoEnabled ? "mp@vizag.gov.in" : "");
  const [password, setPassword] = useState(demoEnabled ? "demo123" : "");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { signInWithEmail, signInAsDemo } = useAuth();
  const router = useRouter();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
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

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <div className="bg-card p-8 rounded-2xl shadow-md border border-border max-w-md w-full">
        <div className="flex flex-col items-center mb-8">
          <div className="h-14 w-14 bg-blue-500/12 border border-blue-500/25 text-blue-600 dark:text-blue-400 rounded-2xl flex items-center justify-center mb-4">
            <ShieldCheck className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t.mp.login.title}</h1>
          <p className="text-muted-foreground mt-2 text-center text-sm">
            {t.mp.login.subtitle}
          </p>
        </div>

        {/* Quick Demo Login Option — strictly visible when NEXT_PUBLIC_DEMO_MODE=true */}
        {demoEnabled && (
          <div className="mb-6 p-4 rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-center">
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

        <form onSubmit={handleLogin} className="space-y-5">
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
          
          {error && <p className="text-red-500 text-sm font-medium">{error}</p>}
          
          <Button 
            type="submit" 
            disabled={isSubmitting} 
            className="w-full h-12 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold text-base transition-colors"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-5 w-5 animate-spin" />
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
