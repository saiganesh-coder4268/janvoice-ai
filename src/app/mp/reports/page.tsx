"use client";

import { useMemo, useState } from "react";
import { FileDown, Printer, Filter, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/I18nContext";
import { useLiveComplaints } from "@/lib/hooks/useLiveComplaints";
import { resolveComplaintReporterName, useMPReporterNames, ResolvedReporterInfo } from "@/lib/hooks/useMPReporterNames";
import { Complaint } from "@/types";

function escapeCsv(val: unknown): string {
  const s = String(val ?? "").replace(/"/g, '""');
  return `"${s}"`;
}

function downloadComplaintsCsv(
  rows: Complaint[],
  filename: string,
  reportersByUid: Record<string, ResolvedReporterInfo>
) {
  const header = ["ID", "Title", "Reporter", "Category", "Severity", "Priority Score", "Status", "Ward", "Address", "Created At"];
  const lines = [
    header.join(","),
    ...rows.map((c) => {
      const maybeDoc = c.createdAt as unknown as { toDate?: () => Date };
      const dt = maybeDoc?.toDate ? maybeDoc.toDate() : new Date(c.createdAt);
      const reporter = resolveComplaintReporterName(c, reportersByUid) || "";
      return [
        escapeCsv(c.id || ""),
        escapeCsv(c.title),
        escapeCsv(reporter),
        escapeCsv(c.category),
        escapeCsv(c.severity),
        escapeCsv(c.priorityScore),
        escapeCsv(c.status),
        escapeCsv(c.location?.ward || ""),
        escapeCsv(c.location?.address || ""),
        escapeCsv(isNaN(dt.getTime()) ? "" : dt.toISOString()),
      ].join(",");
    }),
  ];

  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const CATEGORY_KEYS = ["all", "roads", "sanitation", "electricity", "water"] as const;

export default function ReportsPage() {
  const { t } = useI18n();
  const { complaints } = useLiveComplaints();
  const reportersByUid = useMPReporterNames(complaints);
  const [dateFilterIdx, setDateFilterIdx] = useState(1); // Last 30 Days
  const [wardFilter, setWardFilter] = useState("all");
  const [catFilterIdx, setCatFilterIdx] = useState(0); // All Categories
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [referenceNow] = useState(() => Date.now());

  const uniqueWards = useMemo(
    () =>
      Array.from(new Set(complaints.map((c) => c.location?.ward).filter(Boolean))).sort(
        (a, b) => Number(a) - Number(b)
      ),
    [complaints]
  );

  const filtered = useMemo(() => {
    const daysMap = [7, 30, 90, 365];
    const cutoff = referenceNow - (daysMap[dateFilterIdx] || 30) * 86400000;
    const catKey = CATEGORY_KEYS[catFilterIdx] || "all";

    return complaints.filter((c) => {
      if (wardFilter !== "all" && c.location?.ward !== wardFilter) return false;
      if (catKey !== "all" && c.category !== catKey) return false;
      const maybeDoc = c.createdAt as unknown as { toDate?: () => Date };
      const dt = maybeDoc?.toDate ? maybeDoc.toDate().getTime() : new Date(c.createdAt).getTime();
      if (!isNaN(dt) && dt < cutoff) return false;
      return true;
    });
  }, [complaints, dateFilterIdx, wardFilter, catFilterIdx, referenceNow]);

  const handleExport = (rows: Complaint[], filename: string) => {
    downloadComplaintsCsv(rows, filename, reportersByUid);
    setExportNotice(`${t.mp.reports.exportedPrefix} ${rows.length} ${t.mp.reports.exportedRowsSuffix}`);
    setTimeout(() => setExportNotice(null), 4000);
  };

  const handlePrint = () => {
    window.print();
  };

  const criticalRows = complaints.filter((c) => Number(c.priorityScore) >= 70);

  return (
    <div className="w-full h-full overflow-y-auto bg-background p-6 md:p-8 relative">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
          <div>
            <h1 className="text-3xl sm:text-4xl font-semibold text-foreground tracking-[-0.028em]">{t.mp.reports.title}</h1>
            <p className="text-muted-foreground mt-1">{t.mp.reports.subtitle}</p>
          </div>
          {exportNotice && (
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-xs font-semibold border border-emerald-500/25">
              <CheckCircle2 className="w-4 h-4" />
              <span>{exportNotice}</span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 no-print">
          {/* Standard Reports */}
          <div className="md:col-span-2 bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
            <div className="p-6 border-b border-border bg-muted/50">
              <h2 className="text-xl font-bold text-foreground">{t.mp.reports.standardReports}</h2>
            </div>
            <div className="p-6 space-y-4">
              <div className="flex items-center justify-between p-4 border border-border rounded-lg hover:border-blue-300 transition-colors gap-4">
                <div>
                  <h3 className="font-semibold text-foreground">{t.mp.reports.monthlyTitle}</h3>
                  <p className="text-sm text-muted-foreground mt-1">{t.mp.reports.monthlyDesc}</p>
                </div>
                <Button onClick={handlePrint} variant="outline" className="gap-2 shrink-0">
                  <Printer className="h-4 w-4" /> {t.mp.reports.exportPdf}
                </Button>
              </div>
              <div className="flex items-center justify-between p-4 border border-border rounded-lg hover:border-blue-300 transition-colors gap-4">
                <div>
                  <h3 className="font-semibold text-foreground">{t.mp.reports.criticalTitle}</h3>
                  <p className="text-sm text-muted-foreground mt-1">
                    {t.mp.reports.criticalDesc} ({criticalRows.length})
                  </p>
                </div>
                <Button
                  onClick={() => handleExport(criticalRows, "janvoice-critical-risks.csv")}
                  variant="outline"
                  className="gap-2 shrink-0"
                >
                  <FileDown className="h-4 w-4" /> {t.mp.reports.downloadCsv}
                </Button>
              </div>
              <div className="flex items-center justify-between p-4 border border-border rounded-lg hover:border-blue-300 transition-colors gap-4">
                <div>
                  <h3 className="font-semibold text-foreground">{t.mp.reports.rawCsvTitle}</h3>
                  <p className="text-sm text-muted-foreground mt-1">
                    {t.mp.reports.rawCsvDesc} ({complaints.length})
                  </p>
                </div>
                <Button
                  onClick={() => handleExport(complaints, "janvoice-all-issues.csv")}
                  variant="outline"
                  className="gap-2 shrink-0"
                >
                  <FileDown className="h-4 w-4" /> {t.mp.reports.downloadCsv}
                </Button>
              </div>
            </div>
          </div>

          {/* Custom Report Builder */}
          <div className="bg-card border border-border rounded-2xl shadow-sm overflow-hidden h-fit">
            <div className="p-6 border-b border-border bg-muted/50">
              <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
                <Filter className="h-5 w-5" /> {t.mp.reports.customReport}
              </h2>
            </div>
            <div className="p-6 space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-medium text-muted-foreground">{t.mp.reports.dateRange}</label>
                <select
                  value={dateFilterIdx}
                  onChange={(e) => setDateFilterIdx(Number(e.target.value))}
                  className="w-full p-2 border border-border rounded-md text-sm outline-none bg-background text-foreground"
                >
                  {t.mp.reports.dateOptions.map((opt, idx) => (
                    <option key={opt} value={idx}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-muted-foreground">{t.mp.reports.specificWard}</label>
                <select
                  value={wardFilter}
                  onChange={(e) => setWardFilter(e.target.value)}
                  className="w-full p-2 border border-border rounded-md text-sm outline-none bg-background text-foreground"
                >
                  <option value="all">{t.mp.reports.allWards}</option>
                  {uniqueWards.map((w) => (
                    <option key={w} value={w}>
                      {t.common.ward} {w}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-muted-foreground">{t.mp.reports.category}</label>
                <select
                  value={catFilterIdx}
                  onChange={(e) => setCatFilterIdx(Number(e.target.value))}
                  className="w-full p-2 border border-border rounded-md text-sm outline-none bg-background text-foreground"
                >
                  {t.mp.reports.categoryOptions.map((cat, idx) => (
                    <option key={cat} value={idx}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div className="pt-4 flex gap-2">
                <Button
                  onClick={() => handleExport(filtered, "janvoice-custom-report.csv")}
                  className="flex-1 bg-blue-600 hover:bg-blue-700 text-primary-foreground"
                >
                  {t.mp.reports.generate} ({filtered.length})
                </Button>
                <Button onClick={handlePrint} variant="outline" size="icon" title={t.mp.reports.printReport}>
                  <Printer className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Printable Live Filtered Table */}
        <div className="bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-border bg-muted/40 flex items-center justify-between">
            <h3 className="font-semibold text-foreground">{t.mp.reports.livePreviewTitle}</h3>
            <span className="font-mono text-xs text-muted-foreground">
              {filtered.length} {t.mp.reports.exportedRowsSuffix}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-muted-foreground">
              <thead className="bg-muted/60 uppercase font-semibold border-b border-border">
                <tr>
                  <th className="px-5 py-3">{t.mp.issues.colDetails}</th>
                  <th className="px-5 py-3">Reporter</th>
                  <th className="px-5 py-3">{t.common.ward}</th>
                  <th className="px-5 py-3">{t.common.category}</th>
                  <th className="px-5 py-3 text-center">{t.common.score}</th>
                  <th className="px-5 py-3">{t.common.status}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((item) => (
                  <tr key={item.id}>
                    <td className="px-5 py-3 font-medium text-foreground">{item.title}</td>
                    <td className="px-5 py-3">{resolveComplaintReporterName(item, reportersByUid) || "—"}</td>
                    <td className="px-5 py-3 font-mono">{item.location?.ward || "—"}</td>
                    <td className="px-5 py-3">{t.categoryLabels[item.category] || item.category}</td>
                    <td className="px-5 py-3 text-center font-mono font-bold text-foreground">
                      {item.priorityScore}
                    </td>
                    <td className="px-5 py-3">{t.statusLabels[item.status] || item.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
