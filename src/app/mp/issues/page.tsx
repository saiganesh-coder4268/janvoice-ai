"use client";

import { useState, useEffect } from "react";
import { collection, query, getDocs, doc, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase/config";
import { Complaint } from "@/types";
import { MapPin, Search, Clock, FileText, CheckCircle, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getDemoComplaints, isDemoMode, updateDemoComplaintStatus } from "@/lib/demo/demoData";

export default function IssuesPage() {
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);

  const handleResolve = async (id: string) => {
    try {
      if (db && typeof db.type === "string" && !isDemoMode()) {
        const complaintRef = doc(db, "complaints", id);
        await updateDoc(complaintRef, { status: "resolved" });
      }
    } catch {}
    updateDemoComplaintStatus(id, "resolved");
    setComplaints(prev => prev.map(c => c.id === id ? { ...c, status: "resolved" } : c));
  };

  const loadComplaints = async () => {
    try {
      if (db && typeof db.type === "string" && !isDemoMode()) {
        const q = query(collection(db, "complaints"));
        const snapshot = await getDocs(q);
        const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Complaint));
        if (data.length > 0) {
          data.sort((a, b) => (Number(b.priorityScore) || 0) - (Number(a.priorityScore) || 0));
          setComplaints(data);
          return;
        }
      }
    } catch {}
    const demo = getDemoComplaints();
    demo.sort((a, b) => (Number(b.priorityScore) || 0) - (Number(a.priorityScore) || 0));
    setComplaints(demo);
  };

  useEffect(() => {
    loadComplaints().finally(() => setLoading(false));

    const onStorageChange = () => {
      loadComplaints();
    };
    if (typeof window !== "undefined") {
      window.addEventListener("janvoice-demo-storage", onStorageChange);
      return () => window.removeEventListener("janvoice-demo-storage", onStorageChange);
    }
  }, []);

  const getSeverityBadge = (severity: string, status: string) => {
    if (status === 'resolved') {
      return <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-green-100 text-green-700 dark:bg-green-950/40 dark:text-green-300 border border-green-200 flex items-center gap-1 w-fit"><CheckCircle className="h-3 w-3" /> Resolved</span>;
    }
    switch (severity) {
      case 'critical': return <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300 border border-red-200">Critical</span>;
      case 'high': return <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-orange-100 text-orange-700 dark:bg-orange-950/40 dark:text-orange-300 border border-orange-200">High</span>;
      case 'medium': return <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-yellow-100 text-yellow-700 dark:bg-yellow-950/40 dark:text-yellow-300 border border-yellow-200">Medium</span>;
      case 'low': return <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-muted text-muted-foreground border border-border">Low</span>;
      default: return <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-blue-100 text-blue-700 border border-blue-200">Unknown</span>;
    }
  };

  return (
    <div className="w-full h-full overflow-y-auto bg-muted p-6 md:p-8">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-3xl font-bold text-foreground tracking-tight">All Issues</h1>
              {isDemoMode() && (
                <span className="text-xs bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 font-medium px-2 py-0.5 rounded-full border border-blue-200">
                  Demo Data Active
                </span>
              )}
            </div>
            <p className="text-muted-foreground mt-1">Review and manage civic complaints prioritised by AI across Visakhapatnam.</p>
          </div>
          <div className="relative w-full md:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input 
              type="text" 
              placeholder="Search issues..." 
              className="w-full pl-10 pr-4 py-2 border border-border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm bg-background text-foreground"
            />
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl shadow-sm overflow-hidden">
          {loading ? (
            <div className="p-8 flex flex-col space-y-4">
              {[1, 2, 3, 4, 5].map(i => (
                <div key={i} className="animate-pulse flex gap-4 border-b border-border pb-4">
                  <div className="w-12 h-12 bg-secondary rounded-lg"></div>
                  <div className="flex-1 space-y-2">
                    <div className="h-4 bg-secondary rounded w-1/4"></div>
                    <div className="h-3 bg-secondary rounded w-1/2"></div>
                  </div>
                </div>
              ))}
            </div>
          ) : complaints.length === 0 ? (
            <div className="p-12 text-center flex flex-col items-center">
              <FileText className="h-12 w-12 text-muted-foreground mb-3" />
              <h3 className="text-lg font-semibold text-foreground mb-1">No issues found</h3>
              <p className="text-muted-foreground">There are currently no civic complaints reported.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-muted-foreground">
                <thead className="bg-muted text-xs uppercase font-semibold text-muted-foreground border-b border-border">
                  <tr>
                    <th className="px-6 py-4">Issue Details</th>
                    <th className="px-6 py-4">Location & Ward</th>
                    <th className="px-6 py-4 text-center">Priority Score</th>
                    <th className="px-6 py-4">Status</th>
                    <th className="px-6 py-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {complaints.map((complaint) => (
                    <tr key={complaint.id} className="hover:bg-muted/50 transition-colors">
                      <td className="px-6 py-4">
                        <p className="font-bold text-foreground text-base mb-1">{complaint.title}</p>
                        <p className="text-muted-foreground line-clamp-1 max-w-md">{complaint.description}</p>
                        <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
                          <Clock className="h-3.5 w-3.5" />
                          <span>Reported {new Date(complaint.createdAt).toLocaleDateString()}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-1.5 font-medium text-foreground">
                          <MapPin className="h-4 w-4 text-blue-600 shrink-0" />
                          <span className="truncate max-w-[200px]">{complaint.location.address}</span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1 ml-5">Ward {complaint.location.ward}</p>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span className="text-lg font-bold text-foreground">{complaint.priorityScore}</span>
                        <span className="text-xs text-muted-foreground block mt-0.5">/ 100</span>
                      </td>
                      <td className="px-6 py-4">
                        {getSeverityBadge(complaint.severity, complaint.status)}
                      </td>
                      <td className="px-6 py-4 text-right">
                        {complaint.status !== 'resolved' ? (
                          <Button 
                            variant="default" 
                            size="sm" 
                            className="bg-green-600 hover:bg-green-700 text-white"
                            onClick={() => handleResolve(complaint.id!)}
                          >
                            Resolve
                          </Button>
                        ) : (
                          <span className="text-xs text-green-600 font-semibold">Completed</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
