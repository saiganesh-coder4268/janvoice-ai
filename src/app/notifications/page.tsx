"use client";

import { useState } from "react";
import TopBar from "@/components/layout/TopBar";
import { Award, Bell, CheckCheck, CheckCircle2, Clock, Heart, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useI18n } from "@/lib/i18n/I18nContext";
import { useAuth } from "@/lib/auth/AuthContext";
import { useUserNotifications } from "@/lib/hooks/useLiveComplaints";
import { AppNotification } from "@/types";
import { CivicVerifiedSeal } from "@/components/icons/CivicIcons";

export default function NotificationsPage() {
  const { t } = useI18n();
  const { user, error: authError, signInWithGoogle } = useAuth();
  const { notifications, unreadCount, loading, markRead, markAllRead } = useUserNotifications();
  const [renderNowMs] = useState(() => Date.now());

  const formatDate = (timestamp: unknown) => {
    if (!timestamp) return t.notifications.recently;
    const maybeDoc = timestamp as { toDate?: () => Date };
    const date = maybeDoc.toDate ? maybeDoc.toDate() : new Date(timestamp as string | number | Date);
    if (isNaN(date.getTime())) return t.notifications.recently;
    const diffDays = Math.max(0, Math.floor((renderNowMs - date.getTime()) / (1000 * 3600 * 24)));
    if (diffDays === 0) return t.notifications.today;
    if (diffDays === 1) return t.notifications.yesterday;
    return `${diffDays} ${t.notifications.daysAgoSuffix}`;
  };

  const getTypeIcon = (type: AppNotification["type"]) => {
    switch (type) {
      case "appreciation":
        return <Heart className="h-4 w-4 text-rose-500" />;
      case "achievement":
        return <Award className="h-4 w-4 text-amber-500" />;
      case "authority_update":
        return <ShieldCheck className="h-4 w-4 text-blue-600 dark:text-blue-400" />;
      default:
        return <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />;
    }
  };

  const getTargetHref = (item: AppNotification) => {
    if (item.complaintId) return `/citizen?issue=${encodeURIComponent(item.complaintId)}`;
    if (item.type === "achievement" || item.type === "appreciation") return "/profile";
    return "/citizen";
  };

  return (
    <main className="min-h-screen bg-background flex flex-col">
      <TopBar />

      <div className="flex-1 max-w-4xl w-full mx-auto px-5 sm:px-8 pt-8 pb-28 md:py-14 lg:pb-14">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
          <div className="flex items-center gap-3.5">
            <div className="h-10 w-10 rounded-xl bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
              <Bell className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-3xl sm:text-4xl font-semibold text-foreground tracking-[-0.028em]">
                {t.notifications.title}
              </h1>
              <p className="text-sm text-muted-foreground mt-1">{t.notifications.subtitle}</p>
            </div>
          </div>

          {user && notifications.length > 0 && unreadCount > 0 && (
            <button
              type="button"
              onClick={() => void markAllRead()}
              className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-muted text-foreground transition-colors cursor-pointer"
            >
              <CheckCheck className="h-3.5 w-3.5 text-blue-600" />
              <span>Mark all read ({unreadCount})</span>
            </button>
          )}
        </div>

        {!user ? (
          <div className="bg-card rounded-xl border border-border p-10 text-center space-y-4">
            <div className="h-12 w-12 rounded-xl bg-muted flex items-center justify-center text-blue-600 mx-auto">
              <Bell className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-semibold text-foreground">
                Sign in to view your notifications
              </h2>
              <p className="text-sm text-muted-foreground max-w-md mx-auto">
                Real-time alerts appear here when your submitted reports change status, earn appreciation, or unlock civic badges.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors cursor-pointer"
            >
              {t.common.signIn}
            </button>
            {authError && (
              <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400 max-w-md mx-auto">
                {authError}
              </p>
            )}
          </div>
        ) : loading ? (
          <div className="flex justify-center py-20">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
          </div>
        ) : notifications.length > 0 ? (
          <div className="space-y-3">
            {notifications.map((item) => (
              <div
                key={item.id}
                className={`rounded-2xl border p-5 transition-colors ${
                  item.read
                    ? "bg-card border-border"
                    : "bg-card border-blue-500/35 shadow-xs"
                }`}
              >
                <div className="flex items-start gap-3.5">
                  <div className="h-9 w-9 rounded-lg bg-muted/60 border border-border flex items-center justify-center shrink-0 mt-0.5">
                    {getTypeIcon(item.type)}
                  </div>
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="font-semibold text-base text-foreground leading-snug">
                        {item.title}
                      </h3>
                      {!item.read && (
                        <button
                          type="button"
                          onClick={() => void markRead(item.id)}
                          className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline shrink-0 cursor-pointer"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground">{item.message}</p>
                    <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        {formatDate(item.createdAt)}
                      </span>
                      <Link
                        href={getTargetHref(item)}
                        onClick={() => {
                          if (!item.read) void markRead(item.id);
                        }}
                        className="font-medium text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        View details &rarr;
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="bg-card rounded-xl border border-border border-dashed p-12 text-center">
            <div className="h-12 w-12 rounded-xl bg-muted flex items-center justify-center text-emerald-600 mx-auto mb-4">
              <CivicVerifiedSeal className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-medium text-foreground mb-1">{t.notifications.emptyTitle}</h3>
            <p className="text-muted-foreground">{t.notifications.emptyDesc}</p>
          </div>
        )}
      </div>
    </main>
  );
}
