"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth/AuthContext";
import { Button } from "@/components/ui/button";
import { ShieldCheck, Loader2 } from "lucide-react";
import { useI18n } from "@/lib/i18n/I18nContext";

export default function MPLoginPage() {
  const { t } = useI18n();
  const [email, setEmail] = useState("mp@vizag.gov.in");
  const [password, setPassword] = useState("demo123");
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
      console.warn("Sign-in fallback to demo login:", err);
      signInAsDemo("mp");
      router.push("/mp");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOneClickDemo = () => {
    signInAsDemo("mp");
    router.push("/mp");
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-muted p-4">
      <div className="bg-card p-8 rounded-2xl shadow-xl border border-border max-w-md w-full">
        <div className="flex flex-col items-center mb-8">
          <div className="h-16 w-16 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mb-4">
            <ShieldCheck className="h-8 w-8" />
          </div>
          <h1 className="text-2xl font-bold text-foreground">{t.mp.login.title}</h1>
          <p className="text-muted-foreground mt-2 text-center text-sm">
            {t.mp.login.subtitle}
          </p>
        </div>

        {/* Quick Demo Login Option */}
        <div className="mb-6 p-4 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/20 text-center">
          <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 mb-2">
            {t.mp.login.quickAccessTitle}
          </p>
          <Button
            type="button"
            onClick={handleOneClickDemo}
            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm shadow-sm gap-2"
          >
            <ShieldCheck className="h-4 w-4" /> {t.mp.login.enterDemo}
          </Button>
        </div>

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
