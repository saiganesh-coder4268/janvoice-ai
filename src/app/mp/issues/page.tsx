"use client";

import { useState } from "react";
import { Complaint } from "@/types";
import { Search, Clock, FileText, User as UserIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isDemoMode } from "@/lib/demo/demoData";
import { useI18n } from "@/lib/i18n/I18nContext";
import { ComplaintTranslator } from "@/components/i18n/ComplaintTranslator";
import { useLiveComplaints } from "@/lib/hooks/useLiveComplaints";
import { resolveComplaintReporterName, useMPReporterNames } from "@/lib/hooks/useMPReporterNames";
import {
  CivicCategoryArtwork,
  CivicPinGlyph,
  CivicVerifiedSeal,
} from "@/components/icons/CivicIcons";

export default function IssuesPage() {
  const { t } = useI18n();
  const { complaints, loading, updateStatus } = useLiveComplaints();
  const reportersByUid = useMPReporterNames(complaints);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusError, setStatusError] = useState<string | null>(null);

  const handleStatusChange = async (id: string, status: Complaint["status"]) => {
    setStatusError(null);
    const res = await updateStatus(id, status);
    if (res && !res.ok && res.error) {
      setStatusError(res.error);
    }
  };

  const sortedComplaints = [...complaints].sort(
    (a, b) => (Number(b.priorityScore) || 0) - (Number(a.priorityScore) || 0)
  );

  const filteredComplaints = sortedComplaints.filter((c) => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    return (
      c.title?.toLowerCase().includes(q) ||
      c.description?.toLowerCase().includes(q) ||
      c.location?.address?.toLowerCase().includes(q) ||
      String(c.location?.ward || "").toLowerCase().includes(q)
    );
  });

  const getSeverityBadge = (severity: string, status: string) => {
    if (status === "resolved") {
      return (
        <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 flex items-center gap-1 w-fit">
          <CivicVerifiedSeal className="h-3.5 w-3.5" /> {t.statusLabels.resolved}
        </span>
      );
    }
    switch (severity) {
      case "critical":
        return (
          <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-red-500/12 text-red-700 dark:text-red-300 border border-red-500/25">
            {t.severityLabels.critical}
          </span>
        );
      case "high":
        return (
          <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-orange-500/12 text-orange-700 dark:text-orange-300 border border-orange-500/25">
            {t.severityLabels.high}
          </span>
        );
      case "medium":
        return (
          <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/25">
            {t.severityLabels.medium}
          </span>
        );
      case "low":
        return (
          <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-muted text-muted-foreground border border-border">
            {t.severityLabels.low}
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-blue-500/12 text-blue-700 dark:text-blue-300 border border-blue-500/25">
            {t.severityLabels.unknown}
          </span>
        );
    }
  };

  return (
    <div className="w-full h-full overflow-y-auto bg-background p-6 md:p-8">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-3xl sm:text-4xl font-semibold text-foreground tracking-[-0.028em]">{t.mp.issues.title}</h1>
              {isDemoMode() && (
                <span className="text-xs bg-blue-500/15 text-blue-700 dark:text-blue-300 font-mono font-medium px-2 py-0.5 rounded-sm border border-blue-500/25">
                  {t.mp.issues.demoActive}
                </span>
              )}
            </div>
            <p className="text-muted-foreground mt-1">{t.mp.issues.subtitle}</p>
          </div>
          <div className="relative w-full md:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={t.mp.issues.searchPlaceholder}
              className="w-full pl-10 pr-4 py-2 border border-border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm bg-background text-foreground"
            />
          </div>
        </div>

        {statusError && (
          <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300">
            {statusError}
          </div>
        )}

        <div className="bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
          {loading ? (
            <div className="p-8 flex flex-col space-y-4">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="animate-pulse flex gap-4 border-b border-border pb-4">
                  <div className="w-12 h-12 bg-secondary rounded-lg" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 bg-secondary rounded w-1/4" />
                    <div className="h-3 bg-secondary rounded w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredComplaints.length === 0 ? (
            <div className="p-12 text-center flex flex-col items-center">
              <FileText className="h-12 w-12 text-muted-foreground mb-3" />
              <h3 className="text-lg font-semibold text-foreground mb-1">{t.mp.issues.noIssuesTitle}</h3>
              <p className="text-muted-foreground">{t.mp.issues.noIssuesDesc}</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-muted-foreground">
                <thead className="bg-muted text-xs uppercase font-semibold text-muted-foreground border-b border-border">
                  <tr>
                    <th className="px-6 py-4">{t.mp.issues.colDetails}</th>
                    <th className="px-6 py-4">{t.mp.issues.colLocation}</th>
                    <th className="px-6 py-4 text-center">{t.mp.issues.colScore}</th>
                    <th className="px-6 py-4">{t.mp.issues.colStatus}</th>
                    <th className="px-6 py-4 text-right">{t.mp.issues.colActions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredComplaints.map((complaint) => {
                    const maybeDoc = complaint.createdAt as unknown as { toDate?: () => Date };
                    const dateStr = maybeDoc?.toDate
                      ? maybeDoc.toDate().toLocaleDateString()
                      : new Date(complaint.createdAt).toLocaleDateString();

                    return (
                      <tr key={complaint.id} className="hover:bg-muted/50 transition-colors">
                        <td className="px-6 py-4">
                          <div className="flex items-start gap-2.5 mb-1">
                            <span className="w-6 h-6 rounded-md bg-muted text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 mt-0.5">
                              <CivicCategoryArtwork category={complaint.category} className="w-4 h-4" />
                            </span>
                            <p className="font-bold text-foreground text-base">{complaint.title}</p>
                          </div>
                          <p className="text-muted-foreground max-w-md mb-2">{complaint.description}</p>
                          <div className="mb-2">
                            <ComplaintTranslator
                              complaintId={complaint.id}
                              title={complaint.title}
                              description={complaint.description}
                              compact
                            />
                          </div>
                          <div className="flex flex-wrap items-center gap-3 mt-2 text-xs text-muted-foreground">
                            <span className="inline-flex items-center gap-1.5">
                              <Clock className="h-3.5 w-3.5" />
                              <span>
                                {t.mp.issues.reportedOn} {dateStr}
                              </span>
                            </span>
                            {(() => {
                              const reporter = resolveComplaintReporterName(complaint, reportersByUid);
                              return reporter ? (
                                <span className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/50 px-2 py-0.5 text-[11px] font-medium text-foreground">
                                  <UserIcon className="h-3 w-3 text-blue-600 dark:text-blue-400" />
                                  <span>{reporter}</span>
                                </span>
                              ) : null;
                            })()}
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-1.5 font-medium text-foreground">
                            <CivicPinGlyph className="h-4 w-4 text-blue-600 shrink-0" />
                            <span className="truncate max-w-[200px]">{complaint.location.address}</span>
                          </div>
                          <p className="text-xs text-muted-foreground mt-1 ml-5">
                            {t.common.ward} {complaint.location.ward}
                          </p>
                        </td>
                        <td className="px-6 py-4 text-center">
                          <span className="text-lg font-bold text-foreground">{complaint.priorityScore}</span>
                          <span className="text-xs text-muted-foreground block mt-0.5">/ 100</span>
                        </td>
                        <td className="px-6 py-4">{getSeverityBadge(complaint.severity, complaint.status)}</td>
                        <td className="px-6 py-4 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            <select
                              value={complaint.status}
                              onChange={(e) =>
                                complaint.id && void handleStatusChange(complaint.id, e.target.value as Complaint["status"])
                              }
                              aria-label={t.common.status}
                              className="px-2 py-1.5 rounded-md border border-border bg-background text-xs text-foreground outline-none"
                            >
                              <option value="reported">{t.statusLabels.reported}</option>
                              <option value="under_review">{t.statusLabels.under_review}</option>
                              <option value="assigned">{t.statusLabels.assigned}</option>
                              <option value="resolved">{t.statusLabels.resolved}</option>
                              <option value="flagged">Flagged / Invalid</option>
                            </select>

                            {complaint.status !== "resolved" ? (
                              <Button
                                variant="default"
                                size="sm"
                                className="bg-green-600 hover:bg-green-700 text-white"
                                onClick={() => complaint.id && void handleStatusChange(complaint.id, "resolved")}
                              >
                                {t.mp.issues.resolveBtn}
                              </Button>
                            ) : (
                              <span className="text-xs text-green-600 font-semibold">
                                {t.mp.issues.completedText}
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
