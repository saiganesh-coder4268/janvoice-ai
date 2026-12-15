"use client";

import Link from "next/link";
import { Award, ChevronRight, FileText, Trophy } from "lucide-react";
import { useUIStore } from "@/store/useUIStore";
import { useI18n } from "@/lib/i18n/I18nContext";

interface NavItem {
  icon: typeof FileText;
  label: string;
  href: string;
  subtitle?: string;
  desktopOnly?: boolean;
}

export default function ProfileNavList() {
  const closeProfilePanel = useUIStore((state) => state.closeProfilePanel);
  const { t } = useI18n();

  const navItems: NavItem[] = [
    {
      icon: Award,
      label: t.recognition.civicProfileBadges,
      href: "/profile",
      subtitle: "Medals, points & privacy",
    },
    {
      icon: Trophy,
      label: t.recognition.communityLeaderboard,
      href: "/community",
      subtitle: "Podium & contributor activity",
      desktopOnly: true,
    },
    {
      icon: FileText,
      label: t.profile.myComplaints,
      href: "/my-complaints",
    },
  ];

  return (
    <div className="px-3 py-3 space-y-1">
      {navItems.map((item) => {
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => closeProfilePanel()}
            className={`${
              item.desktopOnly ? "hidden lg:flex" : "flex"
            } items-center justify-between px-3 py-2.5 rounded-xl text-foreground/85 hover:text-foreground hover:bg-muted/70 transition-colors group`}
          >
            <span className="flex items-center gap-3 min-w-0">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-background text-muted-foreground group-hover:text-blue-600 dark:group-hover:text-blue-400 group-hover:border-blue-600/30 transition-colors">
                <Icon className="w-4 h-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-[13.5px] font-medium truncate">
                  {item.label}
                </span>
                {item.subtitle && (
                  <span className="block text-[11px] text-muted-foreground truncate">
                    {item.subtitle}
                  </span>
                )}
              </span>
            </span>
            <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-foreground transition-colors shrink-0" />
          </Link>
        );
      })}
    </div>
  );
}
