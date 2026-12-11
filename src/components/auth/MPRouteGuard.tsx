"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Loader2, Lock, ShieldAlert } from "lucide-react";
import { useAuth } from "@/lib/auth/AuthContext";
import { isDemoMode } from "@/lib/demo/demoData";

const ALLOWED_AUTHORITY_ROLES = new Set(["mp", "authority", "admin"]);

export function MPRouteGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, firebaseUser, loading } = useAuth();

  // Login screen inside /mp must remain accessible to unauthenticated callers
  if (pathname === "/mp/login") {
    return <>{children}</>;
  }

  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-muted-foreground gap-3">
        <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
        <p className="text-sm font-medium">Verifying authority credentials...</p>
      </div>
    );
  }

  const demoAllowed = isDemoMode();
  const hasVerifiedSession = demoAllowed || Boolean(firebaseUser);
  const isAuthorizedRole = Boolean(user && ALLOWED_AUTHORITY_ROLES.has(user.role));

  if (!hasVerifiedSession || !isAuthorizedRole) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-border bg-card p-8 text-center space-y-4 shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400">
            {user ? <ShieldAlert className="h-6 w-6" /> : <Lock className="h-6 w-6" />}
          </div>
          <h1 className="font-serif text-2xl font-semibold text-foreground">
            Authority Access Required
          </h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            {user
              ? `Your current account (${user.role}) does not have MP or municipal authority privileges.`
              : "Sign in with an authorized MP or civic authority account to view executive operations and update issue statuses."}
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/mp/login"
              className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 transition-colors"
            >
              MP / Authority Sign In
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-border bg-background px-4 py-2 text-sm font-medium text-foreground hover:bg-muted transition-colors"
            >
              Back Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
