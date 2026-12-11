import TopBar, { Tab } from "@/components/layout/TopBar";
import { MPRouteGuard } from "@/components/auth/MPRouteGuard";

const mpTabs: Tab[] = [
  { name: "Dashboard", href: "/mp", i18nKey: "dashboard" },
  { name: "Map", href: "/mp/map", i18nKey: "map" },
  { name: "Issues", href: "/mp/issues", i18nKey: "issues" },
  { name: "Insights", href: "/mp/insights", i18nKey: "insights" },
  { name: "Reports", href: "/mp/reports", i18nKey: "reports" },
];

export default function MPLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col h-screen bg-muted overflow-hidden">
      <TopBar tabs={mpTabs} />
      <main className="flex-1 flex overflow-hidden">
        <MPRouteGuard>{children}</MPRouteGuard>
      </main>
    </div>
  );
}
