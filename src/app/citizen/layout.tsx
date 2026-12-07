import TopBar, { Tab } from "@/components/layout/TopBar";

const citizenTabs: Tab[] = [
  { name: "Public Complaints", href: "/citizen", i18nKey: "publicComplaints" },
  { name: "Report Issue", href: "/citizen/new", i18nKey: "reportIssue" },
];

export default function CitizenLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col min-h-screen bg-background">
      <TopBar tabs={citizenTabs} />
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 py-8 md:py-10">
        {children}
      </main>
    </div>
  );
}
