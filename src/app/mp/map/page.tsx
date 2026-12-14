"use client";

import { useState, useEffect, useRef } from "react";
import { APIProvider, Map, AdvancedMarker, Pin, useMap } from "@vis.gl/react-google-maps";
import { Complaint } from "@/types";
import { AlertCircle, X, MapPin, Maximize2, Minimize2, Clock } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useI18n } from "@/lib/i18n/I18nContext";
import { ComplaintTranslator } from "@/components/i18n/ComplaintTranslator";
import { useLiveComplaints } from "@/lib/hooks/useLiveComplaints";
import { useResolvedTheme, MapErrorBoundary } from "@/store/useUIStore";
import { InteractiveFallbackMap } from "@/components/maps/InteractiveFallbackMap";
import { getGoogleMapsApiKey, useGoogleMapsFailureGuard } from "@/lib/maps/config";

const VIZAG_CENTER = { lat: 17.6868, lng: 83.2185 };

function MapBoundsFitter({ complaints }: { complaints: Complaint[] }) {
  const map = useMap();
  const fittedRef = useRef(false);

  useEffect(() => {
    if (map && !fittedRef.current && complaints && complaints.length > 0 && window.google?.maps) {
      const bounds = new window.google.maps.LatLngBounds();
      let hasValidPoints = false;

      complaints.forEach((c) => {
        const lat = Number(c.location?.lat);
        const lng = Number(c.location?.lng);
        if (!isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0) {
          bounds.extend({ lat, lng });
          hasValidPoints = true;
        }
      });

      if (hasValidPoints) {
        map.fitBounds(bounds, 50);
        fittedRef.current = true;
      }
    }
  }, [map, complaints]);

  return null;
}

export default function FullMapPage() {
  const { t } = useI18n();
  const { complaints, loading } = useLiveComplaints();
  const [activeComplaint, setActiveComplaint] = useState<Complaint | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const resolvedTheme = useResolvedTheme();
  const isDark = resolvedTheme === "dark";
  const mpFullMapRef = useRef<HTMLDivElement>(null);
  const apiKey = getGoogleMapsApiKey();
  const { failedReason, markRuntimeFailure, readyToken, markTilesLoaded } = useGoogleMapsFailureGuard(mpFullMapRef, "mp-full-map");

  const getPriorityColor = (priorityScore: number, status: string) => {
    if (status === "resolved") return "#00FF40";
    if (priorityScore >= 70) return "#FF003C";
    if (priorityScore >= 45) return "#FF9D00";
    return "#A855F7";
  };

  const formatTime = (timestamp: unknown) => {
    if (!timestamp) return t.severityLabels.unknown;
    try {
      const maybeDoc = timestamp as { toDate?: () => Date };
      const date = maybeDoc.toDate ? maybeDoc.toDate() : new Date(timestamp as string | number | Date);
      return date.toLocaleString();
    } catch {
      return t.severityLabels.unknown;
    }
  };

  const fallbackMap = (
    <InteractiveFallbackMap
      complaints={complaints}
      selectedComplaint={activeComplaint}
      onSelectComplaint={(c) => {
        setIsExpanded(false);
        setActiveComplaint(c);
      }}
      onBackgroundClick={() => setActiveComplaint(null)}
      isDark={isDark}
      initialCenter={VIZAG_CENTER}
      initialZoom={13}
      failureReason={failedReason}
    />
  );

  return (
    <div ref={mpFullMapRef} className="flex-1 relative bg-muted h-full w-full overflow-hidden">
      {apiKey && (
        <MapErrorBoundary fallback={null} onError={markRuntimeFailure}>
          <div
            className={
              failedReason
                ? "absolute inset-0 invisible pointer-events-none select-none overflow-hidden"
                : "w-full h-full"
            }
            aria-hidden={Boolean(failedReason)}
          >
          <APIProvider apiKey={apiKey}>
            <Map
              defaultCenter={VIZAG_CENTER}
              defaultZoom={13}
              mapId="DEMO_FULL_MAP_ID"
              colorScheme={isDark ? "DARK" : "LIGHT"}
              disableDefaultUI={false}
              onTilesLoaded={() => markTilesLoaded("mp-full")}
            >
          {readyToken === "mp-full" && (
          <>
          <MapBoundsFitter complaints={complaints} />
          {complaints.map((complaint) => {
            const hash = (complaint.id || "").split("").reduce((a, b) => a + b.charCodeAt(0), 0);
            const latJitter = ((hash % 100) - 50) * 0.00005;
            const lngJitter = (((hash * 7) % 100) - 50) * 0.00005;

            return (
              <AdvancedMarker
                key={complaint.id}
                position={{
                  lat: Number(complaint.location.lat) + latJitter,
                  lng: Number(complaint.location.lng) + lngJitter,
                }}
                title={complaint.title}
                onClick={() => {
                  setIsExpanded(false);
                  setActiveComplaint(complaint);
                }}
              >
                <Pin
                  background={getPriorityColor(complaint.priorityScore, complaint.status)}
                  borderColor={getPriorityColor(complaint.priorityScore, complaint.status)}
                  glyphColor="#fff"
                />
              </AdvancedMarker>
            );
          })}
          </>
          )}
        </Map>
          </APIProvider>
          </div>
        </MapErrorBoundary>
      )}
      {(!apiKey || failedReason) && (
        <div className="absolute inset-0 z-[5]">
          {fallbackMap}
        </div>
      )}

      {/* Slide-out Issue Panel */}
      <AnimatePresence>
        {activeComplaint && (
          <motion.div
            initial={{ opacity: 0, x: "100%" }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: "100%" }}
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
            className={`absolute top-0 right-0 h-full bg-card shadow-[-10px_0_30px_rgba(0,0,0,0.1)] z-50 flex flex-col overflow-hidden transition-all duration-300 ease-in-out ${
              isExpanded ? "w-full md:w-[600px] lg:w-[800px]" : "w-full max-w-sm sm:w-96"
            }`}
          >
            <div className="p-4 border-b border-border flex items-center justify-between sticky top-0 bg-card/90 backdrop-blur-md z-10">
              <h2 className="font-bold text-lg text-foreground line-clamp-1 pr-2">{activeComplaint.title}</h2>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={() => setIsExpanded(!isExpanded)}
                  className="p-2 hover:bg-muted rounded-full text-muted-foreground transition-colors cursor-pointer"
                  title={isExpanded ? t.mapPage.collapseView : t.mapPage.expandView}
                >
                  {isExpanded ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
                </button>
                <button
                  onClick={() => setActiveComplaint(null)}
                  aria-label={t.common.close}
                  className="p-2 hover:bg-red-50 text-red-500 rounded-full transition-colors cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-6 custom-scrollbar">
              {activeComplaint.imageURLs && activeComplaint.imageURLs.length > 0 && (
                <div className="relative w-full rounded-2xl overflow-hidden shadow-sm bg-muted/50 flex justify-center items-center transition-all duration-300">
                  <img
                    src={activeComplaint.imageURLs[0]}
                    alt={activeComplaint.title}
                    className={`w-full h-auto object-contain transition-all duration-700 ${
                      isExpanded ? "max-h-[500px]" : "max-h-[250px]"
                    }`}
                  />
                </div>
              )}

              <div className={`grid gap-4 text-sm ${isExpanded ? "grid-cols-2 lg:grid-cols-4" : "grid-cols-1 sm:grid-cols-2"}`}>
                <div className="bg-muted p-3 rounded-xl border border-border">
                  <p className="text-muted-foreground text-xs mb-1 flex items-center gap-1.5">
                    <Clock size={14} /> {t.common.reportedAt}
                  </p>
                  <p className="font-medium text-foreground">{formatTime(activeComplaint.createdAt)}</p>
                </div>
                <div className={`bg-muted p-3 rounded-xl border border-border ${isExpanded ? "lg:col-span-3" : "col-span-1 sm:col-span-1"}`}>
                  <p className="text-muted-foreground text-xs mb-1 flex items-center gap-1.5">
                    <MapPin size={14} /> {t.common.location}
                  </p>
                  <p className="font-medium text-foreground line-clamp-2" title={activeComplaint.location.address}>
                    {activeComplaint.location.address}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-border">
                <span className="px-3 py-1.5 bg-blue-500/15 text-blue-700 dark:text-blue-300 rounded-full text-xs font-semibold border border-blue-500/20">
                  {t.categoryLabels[activeComplaint.category] || activeComplaint.category}
                </span>
                <span
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${
                    activeComplaint.status === "resolved"
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/20"
                      : activeComplaint.status === "under_review"
                      ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/20"
                      : "bg-muted text-muted-foreground border-border"
                  }`}
                >
                  {t.statusLabels[activeComplaint.status] || activeComplaint.status.replace("_", " ")}
                </span>
                <span
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border flex items-center gap-1 ${
                    activeComplaint.priorityScore >= 70
                      ? "bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/20"
                      : activeComplaint.priorityScore >= 45
                      ? "bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/20"
                      : "bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/20"
                  }`}
                >
                  {t.common.priority}: {activeComplaint.priorityScore}
                </span>
              </div>

              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-foreground">{t.common.description}</h3>
                <p className="text-muted-foreground text-sm leading-relaxed whitespace-pre-wrap bg-muted/50 p-4 rounded-xl border border-border">
                  {activeComplaint.description}
                </p>
                <ComplaintTranslator
                  complaintId={activeComplaint.id}
                  title={activeComplaint.title}
                  description={activeComplaint.description}
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Legend */}
      <div className="absolute bottom-6 left-6 bg-card p-3 sm:p-4 rounded-xl shadow-lg border border-border z-10 hidden sm:block">
        <h4 className="text-[10px] sm:text-xs font-bold text-foreground uppercase tracking-wider mb-2 sm:mb-3">{t.legend.title}</h4>
        <div className="flex flex-col gap-1.5 sm:gap-2">
          <div className="flex items-center gap-2 text-xs sm:text-sm text-muted-foreground">
            <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full shadow-[0_0_8px_rgba(255,0,60,0.8)]" style={{ backgroundColor: "#FF003C" }} />{" "}
            {t.legend.high}
          </div>
          <div className="flex items-center gap-2 text-xs sm:text-sm text-muted-foreground">
            <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full shadow-[0_0_8px_rgba(255,157,0,0.8)]" style={{ backgroundColor: "#FF9D00" }} />{" "}
            {t.legend.medium}
          </div>
          <div className="flex items-center gap-2 text-xs sm:text-sm text-muted-foreground">
            <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full shadow-[0_0_8px_rgba(168,85,247,0.8)]" style={{ backgroundColor: "#A855F7" }} />{" "}
            {t.legend.low}
          </div>
          <div className="flex items-center gap-2 text-xs sm:text-sm text-muted-foreground">
            <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full shadow-[0_0_8px_rgba(0,255,64,0.8)]" style={{ backgroundColor: "#00FF40" }} />{" "}
            {t.legend.resolved}
          </div>
        </div>
      </div>

      {!loading && complaints.length === 0 && (
        <div className="absolute top-6 left-1/2 -translate-x-1/2 bg-card px-6 py-3 rounded-full shadow-lg border border-orange-200 flex items-center gap-2 z-10 text-orange-700 font-medium text-sm">
          <AlertCircle className="h-5 w-5" />
          {t.mapPage.noIssues}
        </div>
      )}
    </div>
  );
}
