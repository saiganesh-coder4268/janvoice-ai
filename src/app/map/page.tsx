"use client";

import { useState, useEffect, useRef } from "react";
import { APIProvider, Map, AdvancedMarker, useMap } from "@vis.gl/react-google-maps";
import { Complaint } from "@/types";
import TopBar from "@/components/layout/TopBar";
import { MapPin, X, Info } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useI18n } from "@/lib/i18n/I18nContext";
import { ComplaintTranslator } from "@/components/i18n/ComplaintTranslator";
import { useLiveComplaints } from "@/lib/hooks/useLiveComplaints";

const VIZAG_CENTER = { lat: 17.6868, lng: 83.2185 };

function MapController({
  complaints,
  source,
  activeComplaint,
  onZoomChange,
}: {
  complaints: Complaint[];
  source: "firestore" | "demo";
  activeComplaint: Complaint | null;
  onZoomChange: (z: number) => void;
}) {
  const map = useMap();
  const fitKeyRef = useRef<string>("");

  useEffect(() => {
    if (!map) return;
    const listener = map.addListener("zoom_changed", () => {
      onZoomChange(map.getZoom() || 13);
    });
    return () => {
      if (window.google?.maps) {
        window.google.maps.event.removeListener(listener);
      }
    };
  }, [map, onZoomChange]);

  useEffect(() => {
    if (!map || complaints.length === 0 || !window.google?.maps) return;
    const key = `${source}:${complaints.length}:${complaints[0]?.id || ""}`;
    if (fitKeyRef.current === key) return;

    const bounds = new window.google.maps.LatLngBounds();
    let hasValidPoints = false;

    complaints.forEach((c) => {
      const lat = Number(c.location?.lat);
      const lng = Number(c.location?.lng);
      if (Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0)) {
        bounds.extend({ lat, lng });
        hasValidPoints = true;
      }
    });

    if (hasValidPoints) {
      map.fitBounds(bounds, 56);
      fitKeyRef.current = key;
    }
  }, [map, complaints, source]);

  useEffect(() => {
    if (!map || !activeComplaint) return;
    const lat = Number(activeComplaint.location?.lat);
    const lng = Number(activeComplaint.location?.lng);
    if (Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0)) {
      map.panTo({ lat, lng });
    }
  }, [map, activeComplaint]);

  return null;
}

export default function PublicMapPage() {
  const { t } = useI18n();
  const { complaints, source } = useLiveComplaints();
  const [activeComplaint, setActiveComplaint] = useState<Complaint | null>(null);
  const [globalZoom, setGlobalZoom] = useState(13);
  const mapsApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "";

  const [showLegend, setShowLegend] = useState(true);
  const legendTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const resetLegendTimeout = () => {
    setShowLegend(true);
    if (legendTimeoutRef.current) clearTimeout(legendTimeoutRef.current);
    legendTimeoutRef.current = setTimeout(() => {
      setShowLegend(false);
    }, 5000);
  };

  useEffect(() => {
    legendTimeoutRef.current = setTimeout(() => {
      setShowLegend(false);
    }, 5000);
    return () => {
      if (legendTimeoutRef.current) clearTimeout(legendTimeoutRef.current);
    };
  }, []);

  const getMarkerStyle = (score: number | string, status: string) => {
    const priorityScore = Number(score) || 0;
    if (status === "resolved") {
      return { bg: "#00FF40", glow: "0 0 8px rgba(0,255,64,0.6)", blink: true };
    }
    if (priorityScore >= 70) {
      return { bg: "#FF003C", glow: "0 0 10px rgba(255,0,60,0.8)", blink: true };
    } else if (priorityScore >= 45) {
      return { bg: "#FF9D00", glow: "0 0 8px rgba(255,157,0,0.6)", blink: true };
    } else {
      return { bg: "#A855F7", glow: "0 0 6px rgba(168,85,247,0.5)", blink: true };
    }
  };

  return (
    <div className="flex flex-col h-screen bg-muted overflow-hidden">
      <TopBar />

      <main
        className="flex-1 relative bg-muted"
        onMouseMove={resetLegendTimeout}
        onMouseLeave={() => setShowLegend(false)}
      >
        {mapsApiKey ? (
        <APIProvider apiKey={mapsApiKey}>
          <Map
            defaultCenter={VIZAG_CENTER}
            defaultZoom={13}
            mapId="DEMO_MAP_ID"
            disableDefaultUI={false}
            onClick={() => setActiveComplaint(null)}
          >
            <MapController
              complaints={complaints}
              source={source}
              activeComplaint={activeComplaint}
              onZoomChange={setGlobalZoom}
            />
            {[...complaints]
              .sort((a, b) => {
                if (a.status === "resolved" && b.status !== "resolved") return -1;
                if (b.status === "resolved" && a.status !== "resolved") return 1;
                return (Number(a.priorityScore) || 0) - (Number(b.priorityScore) || 0);
              })
              .map((complaint, idx) => {
                const style = getMarkerStyle(complaint.priorityScore, complaint.status);
                const markerSize =
                  globalZoom > 13
                    ? "w-6 h-6 border-2"
                    : globalZoom > 11
                    ? "w-4 h-4 border-[1.5px]"
                    : "w-3 h-3 border-[1px]";

                const lat = Number(complaint.location?.lat);
                const lng = Number(complaint.location?.lng);
                if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
                  return null;
                }
                const isSelected = activeComplaint?.id === complaint.id;

                return (
                  <AdvancedMarker
                    key={complaint.id || `pub-pin-${idx}`}
                    position={{ lat, lng }}
                    zIndex={
                      isSelected
                        ? 999
                        : complaint.status === "resolved"
                        ? 10
                        : Math.round(Number(complaint.priorityScore) || 50)
                    }
                    title={complaint.title}
                    onClick={() => setActiveComplaint(complaint)}
                  >
                    <div
                      className={`relative ${markerSize} rounded-full border-white shadow-lg cursor-pointer transition-transform ${
                        isSelected ? "scale-125 ring-4 ring-blue-500/50" : "hover:scale-110"
                      }`}
                      style={{
                        backgroundColor: style.bg,
                        boxShadow: style.glow,
                      }}
                    >
                      {style.blink && complaint.status !== "resolved" && (
                        <div
                          className="pointer-events-none absolute inset-0 rounded-full animate-ping opacity-25"
                          style={{ backgroundColor: style.bg, animationDuration: "2.4s" }}
                        />
                      )}
                    </div>
                  </AdvancedMarker>
                );
              })}
          </Map>
        </APIProvider>
        ) : (
          <div className="w-full h-full flex items-center justify-center p-8 text-center text-sm text-muted-foreground">
            Google Maps API key (<code className="mx-1 font-mono">NEXT_PUBLIC_GOOGLE_MAPS_API_KEY</code>) is missing.
          </div>
        )}

        {/* Animated Issue Card Overlay */}
        <AnimatePresence>
          {activeComplaint && (
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.95 }}
              transition={{ type: "spring", stiffness: 300, damping: 25 }}
              className="absolute top-6 right-6 w-80 max-h-[82vh] overflow-y-auto bg-card/95 backdrop-blur-xl p-5 rounded-2xl shadow-2xl border border-border z-50"
            >
              <button
                onClick={() => setActiveComplaint(null)}
                aria-label={t.common.close}
                className="absolute top-3 right-3 p-1.5 bg-muted hover:bg-secondary text-muted-foreground rounded-full transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>

              <div className="mb-3 pr-6">
                <h3 className="font-bold text-foreground text-lg leading-tight">{activeComplaint.title}</h3>
                <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                  <MapPin className="h-3 w-3 shrink-0" /> {activeComplaint.location?.address || "—"}
                </p>
              </div>

              {activeComplaint.imageURLs && activeComplaint.imageURLs.length > 0 && (
                <div className="relative w-full mb-3 bg-muted/50 rounded-xl overflow-hidden shadow-inner flex justify-center items-center">
                  <img
                    src={activeComplaint.imageURLs[0]}
                    alt={activeComplaint.title}
                    className="w-full h-auto max-h-[260px] object-contain"
                  />
                </div>
              )}

              <p className="text-sm text-muted-foreground mb-3">{activeComplaint.description}</p>

              <div className="mb-4">
                <ComplaintTranslator
                  complaintId={activeComplaint.id}
                  title={activeComplaint.title}
                  description={activeComplaint.description}
                  compact
                />
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-border">
                <span
                  className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                    activeComplaint.status === "resolved"
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "bg-blue-500/15 text-blue-700 dark:text-blue-300"
                  }`}
                >
                  {t.statusLabels[activeComplaint.status] || activeComplaint.status}
                </span>
                <span className="text-xs font-medium text-muted-foreground">
                  {t.common.priority}: <span className="text-foreground font-bold">{activeComplaint.priorityScore}</span>
                </span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div
          className={`absolute bottom-6 left-6 bg-card p-3 sm:p-4 rounded-xl shadow-lg border border-border z-10 hidden sm:block transition-opacity duration-700 ${
            showLegend ? "opacity-100" : "opacity-0 pointer-events-none"
          }`}
        >
          <div className="flex justify-between items-center mb-2 sm:mb-3">
            <h4 className="text-[10px] sm:text-xs font-bold text-foreground uppercase tracking-wider">{t.legend.title}</h4>
            <div className="relative group ml-4">
              <Info className="w-4 h-4 text-muted-foreground cursor-help hover:text-primary transition-colors" />
              <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-48 p-3 bg-popover border text-popover-foreground text-xs rounded-md shadow-xl opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all pointer-events-none z-20">
                {t.legend.tooltip}
              </div>
            </div>
          </div>
          <div className="flex flex-col gap-1.5 sm:gap-2">
            <div className="flex items-center gap-2 text-xs sm:text-sm text-muted-foreground">
              <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full animate-pulse shadow-[0_0_8px_rgba(255,0,60,0.8)]" style={{ backgroundColor: "#FF003C" }} />{" "}
              {t.legend.high}
            </div>
            <div className="flex items-center gap-2 text-xs sm:text-sm text-muted-foreground">
              <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full animate-pulse shadow-[0_0_8px_rgba(255,157,0,0.8)]" style={{ backgroundColor: "#FF9D00" }} />{" "}
              {t.legend.medium}
            </div>
            <div className="flex items-center gap-2 text-xs sm:text-sm text-muted-foreground">
              <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full animate-pulse shadow-[0_0_8px_rgba(168,85,247,0.8)]" style={{ backgroundColor: "#A855F7" }} />{" "}
              {t.legend.low}
            </div>
            <div className="flex items-center gap-2 text-xs sm:text-sm text-muted-foreground">
              <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full shadow-[0_0_8px_rgba(0,255,64,0.8)]" style={{ backgroundColor: "#00FF40" }} />{" "}
              {t.legend.resolved}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
