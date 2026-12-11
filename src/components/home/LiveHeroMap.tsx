"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { APIProvider, Map, AdvancedMarker, useMap } from "@vis.gl/react-google-maps";
import { ArrowUpRight, Info, MapPin, X } from "lucide-react";
import { Complaint } from "@/types";
import { useI18n } from "@/lib/i18n/I18nContext";
import { ComplaintTranslator } from "@/components/i18n/ComplaintTranslator";

const DEFAULT_CENTER = { lat: 17.6868, lng: 83.2185 };

function HeroMapController({
  complaints,
  source,
  fullBleed,
  onZoomChange,
}: {
  complaints: Complaint[];
  source: "firestore" | "demo";
  fullBleed: boolean;
  onZoomChange: (z: number) => void;
}) {
  const map = useMap();
  const fittedKeyRef = useRef<string | null>(null);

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
    const key = `${source}:${complaints.length}`;
    if (!map || fittedKeyRef.current === key || complaints.length === 0 || !window.google?.maps) {
      return;
    }

    const bounds = new window.google.maps.LatLngBounds();
    let count = 0;

    complaints.forEach((c) => {
      const lat = Number(c.location?.lat);
      const lng = Number(c.location?.lng);
      if (!isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0) {
        bounds.extend({ lat, lng });
        count += 1;
      }
    });

    if (count > 0) {
      const isDesktop = typeof window !== "undefined" && window.innerWidth >= 1024;
      const padding =
        fullBleed && isDesktop
          ? { top: 88, right: 64, bottom: 88, left: 520 }
          : { top: 56, right: 40, bottom: 72, left: 40 };
      map.fitBounds(bounds, padding);
      fittedKeyRef.current = key;
    }
  }, [map, complaints, source, fullBleed]);

  return null;
}

/**
 * Preserves the exact JanVoice marker palette, zoom-scaling, deterministic
 * overlap jitter, and Google Map geographic styling (`mapId="DEMO_PUBLIC_MAP_ID"`).
 */
export function getJanVoiceMarkerStyle(score: number | string, status: string) {
  const priorityScore = Number(score) || 0;
  if (status === "resolved") {
    return { bg: "#00FF40", glow: "0 0 8px rgba(0,255,64,0.6)", blink: true };
  }
  if (priorityScore >= 70) {
    return { bg: "#FF003C", glow: "0 0 10px rgba(255,0,60,0.8)", blink: true };
  }
  if (priorityScore >= 45) {
    return { bg: "#FF9D00", glow: "0 0 8px rgba(255,157,0,0.6)", blink: true };
  }
  return { bg: "#A855F7", glow: "0 0 6px rgba(168,85,247,0.5)", blink: true };
}

const subscribeDesktopViewport = (cb: () => void) => {
  const mq = window.matchMedia("(min-width: 1024px)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};
const getDesktopViewportSnapshot = () => window.matchMedia("(min-width: 1024px)").matches;
const getDesktopViewportServerSnapshot = (): boolean | null => null;

export function LiveHeroMap({
  complaints,
  source,
  fullBleed = false,
}: {
  complaints: Complaint[];
  source: "firestore" | "demo";
  fullBleed?: boolean;
}) {
  const isDesktop = useSyncExternalStore(
    subscribeDesktopViewport,
    getDesktopViewportSnapshot,
    getDesktopViewportServerSnapshot
  );
  const { t } = useI18n();
  const [activeComplaint, setActiveComplaint] = useState<Complaint | null>(null);
  const [globalZoom, setGlobalZoom] = useState(13);
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "";

  // Never mount two hidden/visible Google Maps instances simultaneously on `/`
  if (isDesktop === null || (fullBleed ? !isDesktop : isDesktop)) {
    return null;
  }

  const sortedComplaints = [...complaints].sort((a, b) => {
    if (a.status === "resolved" && b.status !== "resolved") return 1;
    if (b.status === "resolved" && a.status !== "resolved") return -1;
    return (Number(a.priorityScore) || 0) - (Number(b.priorityScore) || 0);
  });

  const getStatusText = (status: Complaint["status"]) =>
    t.statusLabels[status] || status.replace("_", " ");
  const getCategoryText = (cat: Complaint["category"]) =>
    t.categoryLabels[cat] || cat;

  return (
    <div
      className={
        fullBleed
          ? "relative w-full h-full min-h-[540px] bg-muted/65 civic-architectural-grid overflow-hidden"
          : "relative w-full h-[420px] bg-muted/65 civic-architectural-grid overflow-hidden"
      }
    >
      {/* Preserved Interactive JanVoice Google Map (Exact Geography, Colors & Markers) */}
      {apiKey ? (
        <APIProvider apiKey={apiKey}>
          <Map
            defaultCenter={DEFAULT_CENTER}
            defaultZoom={13}
            mapId="DEMO_PUBLIC_MAP_ID"
            disableDefaultUI={false}
            mapTypeControl={false}
            streetViewControl={false}
            fullscreenControl={false}
            zoomControl={true}
            gestureHandling="cooperative"
            className="w-full h-full"
          >
            <HeroMapController
              complaints={sortedComplaints}
              source={source}
              fullBleed={fullBleed}
              onZoomChange={setGlobalZoom}
            />
            {sortedComplaints.map((complaint, idx) => {
              const style = getJanVoiceMarkerStyle(complaint.priorityScore, complaint.status);
              const markerSize =
                globalZoom > 13
                  ? "w-6 h-6 border-2"
                  : globalZoom > 11
                  ? "w-4 h-4 border-[1.5px]"
                  : "w-3 h-3 border-[1px]";

              const lat = Number(complaint.location?.lat);
              const lng = Number(complaint.location?.lng);
              if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) return null;

              const isSelected = activeComplaint?.id === complaint.id;

              return (
                <AdvancedMarker
                  key={complaint.id || `hero-pin-${idx}`}
                  position={{ lat, lng }}
                  zIndex={isSelected ? 999 : complaint.status === "resolved" ? 10 : Math.round(Number(complaint.priorityScore) || 50)}
                  title={complaint.title}
                  onClick={() => setActiveComplaint(complaint)}
                >
                  <div
                    className={`${markerSize} rounded-full border-white shadow-lg cursor-pointer transition-transform duration-150 relative ${
                      isSelected ? "scale-125 ring-4 ring-blue-500/45" : "hover:scale-110"
                    }`}
                    style={{
                      backgroundColor: style.bg,
                      boxShadow: style.glow,
                    }}
                  />
                </AdvancedMarker>
              );
            })}
          </Map>
        </APIProvider>
      ) : (
        <div className="w-full h-full flex items-center justify-center p-8 text-center text-sm text-muted-foreground">
          {t.home.hero.missingKeyPrefix}{" "}
          <code className="mx-1 font-mono">NEXT_PUBLIC_GOOGLE_MAPS_API_KEY</code>{" "}
          {t.home.hero.missingKeySuffix}
        </div>
      )}

      {/* Top Architectural Map Telemetry Bar */}
      <div
        className={`absolute right-4 z-20 pointer-events-auto ${
          fullBleed ? "top-20 lg:top-24" : "top-4"
        }`}
      >
        <div className="flex items-center gap-2.5 bg-card/95 border border-border px-3 py-1.5 rounded-lg shadow-xs">
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0"
          />
          <span className="text-[12px] font-medium text-foreground tabular-nums">
            {complaints.length} {source === "firestore" ? t.home.hero.liveSignals : t.home.hero.activeSignals}
          </span>
          <Link
            href="/map"
            prefetch={true}
            className="inline-flex items-center gap-1 text-[12px] font-semibold text-blue-600 dark:text-blue-400 hover:underline border-l border-border pl-2.5"
          >
            <span>{t.home.hero.fullMap}</span>
            <ArrowUpRight className="w-3 h-3" />
          </Link>
        </div>
      </div>

      {/* Preserved Priority Score Legend (Positioned cleanly right-side when full-bleed on desktop) */}
      <div
        className={`absolute z-20 pointer-events-auto ${
          fullBleed ? "bottom-5 right-14" : "bottom-4 left-4"
        }`}
      >
        <div className="bg-card px-3 py-2.5 rounded-md shadow-sm border border-border">
          <div className="flex items-center justify-between gap-3 mb-2">
            <h4 className="font-mono text-[10px] font-semibold text-foreground uppercase tracking-wider">
              {t.legend.title}
            </h4>
            <div className="relative group">
              <Info className="w-3.5 h-3.5 text-muted-foreground cursor-help hover:text-foreground transition-colors" />
              <div className="absolute bottom-full left-0 mb-2 w-52 p-2.5 bg-card border border-border text-foreground text-[11px] rounded-md shadow-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all pointer-events-none z-30">
                {t.legend.tooltip}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-1 gap-x-4 gap-y-1 text-[11px] text-foreground/80">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: "#FF003C" }} />
              <span>{t.legend.high}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: "#FF9D00" }} />
              <span>{t.legend.medium}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: "#A855F7" }} />
              <span>{t.legend.low}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: "#00FF40" }} />
              <span>{t.legend.resolved}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Sharp Architectural Issue Inspector Panel */}
      {activeComplaint && (
        <div className="absolute top-14 right-4 w-80 max-w-[calc(100%-2rem)] max-h-[68vh] overflow-y-auto bg-card p-4 rounded-md shadow-xl border border-border z-30">
          <button
            onClick={() => setActiveComplaint(null)}
            aria-label={t.common.close}
            className="absolute top-3 right-3 p-1 bg-muted hover:bg-secondary text-muted-foreground rounded-sm transition-colors cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>

          <div className="mb-3 pr-7">
            <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              {t.common.ward} {activeComplaint.location?.ward || "—"} · {getCategoryText(activeComplaint.category)}
            </span>
            <h3 className="font-semibold text-foreground text-base leading-snug mt-0.5">
              {activeComplaint.title}
            </h3>
            <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
              <MapPin className="h-3 w-3 shrink-0 text-blue-600" />
              <span className="truncate">{activeComplaint.location?.address}</span>
            </p>
          </div>

          {activeComplaint.imageURLs && activeComplaint.imageURLs.length > 0 && (
            <div className="relative w-full mb-3 bg-muted rounded-sm overflow-hidden max-h-36 flex justify-center items-center border border-border">
              <img
                src={activeComplaint.imageURLs[0]}
                alt={activeComplaint.title}
                className="w-full h-36 object-cover"
              />
            </div>
          )}

          <p className="text-xs text-foreground/85 mb-3 leading-relaxed">
            {activeComplaint.description}
          </p>

          <div className="mb-3">
            <ComplaintTranslator
              complaintId={activeComplaint.id}
              title={activeComplaint.title}
              description={activeComplaint.description}
              compact
            />
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-border">
            <span
              className={`px-2 py-0.5 rounded-sm text-[11px] font-mono font-semibold uppercase tracking-wide ${
                activeComplaint.status === "resolved"
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "bg-blue-500/15 text-blue-700 dark:text-blue-300"
              }`}
            >
              {getStatusText(activeComplaint.status)}
            </span>
            <Link
              href="/citizen"
              className="text-xs font-mono font-semibold text-blue-600 hover:underline inline-flex items-center gap-1"
            >
              <span>
                {t.common.score} {activeComplaint.priorityScore}
              </span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
