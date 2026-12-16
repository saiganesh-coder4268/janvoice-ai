"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type MutableRefObject } from "react";
import Link from "next/link";
import { Map, AdvancedMarker, MapCameraChangedEvent, useMap } from "@vis.gl/react-google-maps";
import { ArrowUpRight, Info } from "lucide-react";
import { Complaint } from "@/types";
import { useI18n } from "@/lib/i18n/I18nContext";
import { MapErrorBoundary, useDisposableMapTheme, useResolvedTheme } from "@/store/useUIStore";
import { MapComplaintCard } from "@/components/maps/MapComplaintCard";
import { getJanVoiceMarkerStyle } from "@/components/maps/markerStyle";
import { InteractiveFallbackMap } from "@/components/maps/InteractiveFallbackMap";
import {
  getGoogleMapId,
  getGoogleMapsApiKey,
  useGoogleMapsFailureGuard,
} from "@/lib/maps/config";

const DEFAULT_CENTER = { lat: 17.6868, lng: 83.2185 };

function HeroMapController({
  complaints,
  source,
  fullBleed,
  fittedKeyRef,
  onZoomChange,
  selectedPosition,
  selectedPinKey,
  lastPannedPinKeyRef,
}: {
  complaints: Complaint[];
  source: "firestore" | "demo";
  fullBleed: boolean;
  fittedKeyRef: MutableRefObject<string | null>;
  onZoomChange: (z: number) => void;
  selectedPosition: { lat: number; lng: number } | null;
  selectedPinKey: string | null;
  lastPannedPinKeyRef: MutableRefObject<string | null>;
}) {
  const map = useMap();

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
  }, [map, complaints, source, fullBleed, fittedKeyRef]);

  // Ease the map center so the selected pin sits clearly beside the detail card (skip if already panned before theme remount)
  useEffect(() => {
    if (!map || !selectedPosition || !window.google?.maps) return;
    if (selectedPinKey && lastPannedPinKeyRef.current === selectedPinKey) {
      return;
    }
    lastPannedPinKeyRef.current = selectedPinKey;
    const div = map.getDiv();
    const w = div?.clientWidth || (typeof window !== "undefined" ? window.innerWidth : 1200);
    const h = div?.clientHeight || (typeof window !== "undefined" ? window.innerHeight : 700);
    const isDesktop = (typeof window !== "undefined" ? window.innerWidth : w) >= 768;

    const dxPx = isDesktop ? (fullBleed ? 95 : 175) : 0;
    const dyPx = isDesktop ? 0 : Math.round(Math.min(h * 0.22, 160));

    const proj = map.getProjection();
    const zoom = map.getZoom();
    let target: google.maps.LatLngLiteral | google.maps.LatLng = selectedPosition;

    if (proj && typeof zoom === "number") {
      const scale = Math.pow(2, zoom);
      const worldPoint = proj.fromLatLngToPoint(
        new window.google.maps.LatLng(selectedPosition.lat, selectedPosition.lng)
      );
      if (worldPoint) {
        const shifted = proj.fromPointToLatLng(
          new window.google.maps.Point(worldPoint.x + dxPx / scale, worldPoint.y + dyPx / scale)
        );
        if (shifted) {
          target = shifted;
        }
      }
    }

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) {
      map.setCenter(target);
    } else {
      map.panTo(target);
    }
  }, [map, selectedPosition, fullBleed, selectedPinKey, lastPannedPinKeyRef]);

  return null;
}

export { getJanVoiceMarkerStyle };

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

  // Never mount two Google Maps failure guards or map instances simultaneously on `/`
  if (isDesktop === null || (fullBleed ? !isDesktop : isDesktop)) {
    return null;
  }

  return (
    <LiveHeroMapInner
      complaints={complaints}
      source={source}
      fullBleed={fullBleed}
    />
  );
}

function LiveHeroMapInner({
  complaints,
  source,
  fullBleed = false,
}: {
  complaints: Complaint[];
  source: "firestore" | "demo";
  fullBleed?: boolean;
}) {
  const { t } = useI18n();
  const resolvedTheme = useResolvedTheme();
  const [activeComplaint, setActiveComplaint] = useState<Complaint | null>(null);
  const [globalZoom, setGlobalZoom] = useState(13);
  const [mountCamera, setMountCamera] = useState<{
    center: { lat: number; lng: number };
    zoom: number;
  }>({ center: DEFAULT_CENTER, zoom: 13 });
  const cameraRef = useRef<{ center: { lat: number; lng: number }; zoom: number }>({
    center: DEFAULT_CENTER,
    zoom: 13,
  });
  const fittedKeyRef = useRef<string | null>(null);
  const lastPannedPinKeyRef = useRef<string | null>(null);
  const pinRefs = useRef<globalThis.Map<string, HTMLButtonElement>>(new globalThis.Map());
  const mapHostRef = useRef<HTMLDivElement>(null);
  const lastPinClickMsRef = useRef(0);
  const lastSelectedPinKeyRef = useRef<string | null>(null);
  const apiKey = getGoogleMapsApiKey();

  const handleBeforeRemount = useCallback(() => {
    setMountCamera(cameraRef.current);
  }, []);
  const mountedTheme = useDisposableMapTheme(resolvedTheme, handleBeforeRemount);
  const {
    failedReason,
    markRuntimeFailure,
    readyToken,
    markTilesLoaded,
    retryPrimary,
    attempt,
  } = useGoogleMapsFailureGuard(mapHostRef, "home-hero-map", Boolean(mountedTheme));

  const selectComplaint = useCallback((complaint: Complaint) => {
    lastPinClickMsRef.current = performance.now();
    lastSelectedPinKeyRef.current = complaint.id || complaint.title;
    setActiveComplaint(complaint);
  }, []);

  const handleCloseCard = useCallback((restoreFocus = false) => {
    const targetKey = restoreFocus ? lastSelectedPinKeyRef.current : null;
    lastPannedPinKeyRef.current = null;
    setActiveComplaint(null);
    if (targetKey) {
      const restore = () => {
        const el = pinRefs.current.get(targetKey);
        if (!el) return;
        const host = el.closest("gmp-advanced-marker") as HTMLElement | null;
        if (host && typeof host.focus === "function" && host.tabIndex >= 0) {
          host.focus({ preventScroll: true });
        } else {
          el.focus({ preventScroll: true });
        }
      };
      window.requestAnimationFrame(restore);
      window.setTimeout(restore, 60);
    }
  }, []);

  const selectedPosition = useMemo(() => {
    if (!activeComplaint) return null;
    const hash = (activeComplaint.id || "").split("").reduce((a, b) => a + b.charCodeAt(0), 0);
    const latJitter = ((hash % 100) - 50) * 0.00005;
    const lngJitter = (((hash * 7) % 100) - 50) * 0.00005;
    const lat = Number(activeComplaint.location?.lat);
    const lng = Number(activeComplaint.location?.lng);
    if (isNaN(lat) || isNaN(lng)) return null;
    return { lat: lat + latJitter, lng: lng + lngJitter };
  }, [activeComplaint]);

  const sortedComplaints = [...complaints].sort((a, b) => {
    if (a.status === "resolved" && b.status !== "resolved") return 1;
    if (b.status === "resolved" && a.status !== "resolved") return -1;
    return (Number(a.priorityScore) || 0) - (Number(b.priorityScore) || 0);
  });

  const isDarkMap = mountedTheme === "dark";
  const targetIsDark = resolvedTheme === "dark";
  const activeMapId = getGoogleMapId(isDarkMap);
  const activePinKey = activeComplaint ? activeComplaint.id || activeComplaint.title : null;

  const fallbackElement = (
    <InteractiveFallbackMap
      complaints={sortedComplaints}
      selectedComplaint={activeComplaint}
      onSelectComplaint={selectComplaint}
      onBackgroundClick={() => {
        if (activeComplaint) handleCloseCard(true);
      }}
      isDark={targetIsDark}
      initialCenter={DEFAULT_CENTER}
      initialZoom={12}
      fullBleed={fullBleed}
      failureReason={failedReason}
      onRetryPrimary={retryPrimary}
    />
  );

  return (
    <div
      ref={mapHostRef}
      className={`${
        fullBleed
          ? "relative w-full h-full min-h-[540px] overflow-hidden"
          : "relative w-full h-[238px] sm:h-[360px] overflow-hidden"
      } ${targetIsDark ? "bg-[#1a232e]" : "bg-[#eaeef3]"}`}
    >
      {/* Preserved Interactive JanVoice Google Map with Seamless Overlay Fallback on Referrer/Key Failure */}
      {apiKey && (
        <MapErrorBoundary key={attempt} fallback={null} onError={markRuntimeFailure}>
            <div
              className={
                failedReason
                  ? "absolute inset-0 invisible pointer-events-none select-none overflow-hidden"
                  : "w-full h-full"
              }
              aria-hidden={Boolean(failedReason)}
            >
              {mountedTheme ? (
              <Map
                id="home-hero-map"
                key={`${mountedTheme}:${attempt}`}
                defaultCenter={mountCamera.center}
                defaultZoom={mountCamera.zoom}
                mapId={activeMapId}
                colorScheme={isDarkMap ? "DARK" : "LIGHT"}
                reuseMaps={false}
                disableDefaultUI={false}
                mapTypeControl={false}
                streetViewControl={false}
                fullscreenControl={false}
                zoomControl={true}
                gestureHandling="cooperative"
                className="w-full h-full"
                onTilesLoaded={() => markTilesLoaded(mountedTheme)}
                onCameraChanged={(ev: MapCameraChangedEvent) => {
                  cameraRef.current = { center: ev.detail.center, zoom: ev.detail.zoom };
                  setGlobalZoom(Math.round(ev.detail.zoom));
                }}
                onClick={() => {
                  if (performance.now() - lastPinClickMsRef.current < 150) return;
                  if (activeComplaint) handleCloseCard(true);
                }}
              >
                {readyToken === mountedTheme && (
                <>
                <HeroMapController
                  complaints={sortedComplaints}
                  source={source}
                  fullBleed={fullBleed}
                  fittedKeyRef={fittedKeyRef}
                  onZoomChange={setGlobalZoom}
                  selectedPosition={selectedPosition}
                  selectedPinKey={activePinKey}
                  lastPannedPinKeyRef={lastPannedPinKeyRef}
                />
                {sortedComplaints.map((complaint) => {
                  const style = getJanVoiceMarkerStyle(complaint.priorityScore, complaint.status);
                  const markerSize =
                    globalZoom > 13
                      ? "w-6 h-6 border-2"
                      : globalZoom > 11
                      ? "w-4 h-4 border-[1.5px]"
                      : "w-3 h-3 border-[1px]";

                  const hash = (complaint.id || "").split("").reduce((a, b) => a + b.charCodeAt(0), 0);
                  const latJitter = ((hash % 100) - 50) * 0.00005;
                  const lngJitter = (((hash * 7) % 100) - 50) * 0.00005;

                  const lat = Number(complaint.location?.lat);
                  const lng = Number(complaint.location?.lng);
                  if (isNaN(lat) || isNaN(lng)) return null;

                  const pinKey = complaint.id || complaint.title;
                  const isSelected = Boolean(activeComplaint && (activeComplaint.id || activeComplaint.title) === pinKey);

                  return (
                    <AdvancedMarker
                      key={pinKey}
                      position={{ lat: lat + latJitter, lng: lng + lngJitter }}
                      title={complaint.title}
                      zIndex={isSelected ? 50 : undefined}
                      onClick={() => selectComplaint(complaint)}
                    >
                      <button
                        ref={(el) => {
                          if (el) pinRefs.current.set(pinKey, el);
                          else pinRefs.current.delete(pinKey);
                        }}
                        type="button"
                        aria-label={`${complaint.title} · ${complaint.priorityScore}`}
                        aria-expanded={isSelected}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            selectComplaint(complaint);
                          }
                        }}
                        className={`${markerSize} rounded-full border-white shadow-lg cursor-pointer transition-transform duration-150 relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 ${
                          isSelected
                            ? "scale-125 ring-2 ring-white ring-offset-2 ring-offset-slate-900/55"
                            : isDarkMap
                            ? "ring-[1.5px] ring-white/95 hover:scale-110"
                            : "hover:scale-110"
                        }`}
                        style={{
                          backgroundColor: style.bg,
                          boxShadow: style.glow,
                        }}
                      />
                    </AdvancedMarker>
                  );
                })}
                </>
                )}
              </Map>
            ) : (
              <div
                aria-hidden="true"
                className={`w-full h-full ${targetIsDark ? "bg-[#1a232e]" : "bg-[#eaeef3]"}`}
              />
            )}
          </div>
        </MapErrorBoundary>
      )}
      {(!apiKey || failedReason) && (
        <div className="absolute inset-0 z-[5]">
          {fallbackElement}
        </div>
      )}

      {/* Top Architectural Map Telemetry Bar */}
      <div
        className={`absolute z-20 pointer-events-auto ${
          fullBleed ? "right-4 top-20 lg:top-24" : "right-2.5 top-2.5 sm:right-4 sm:top-4"
        }`}
      >
        <div className="flex items-center gap-2 sm:gap-2.5 bg-card/95 border border-border px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg shadow-xs">
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0"
          />
          <span className="text-[11px] sm:text-[12px] font-medium text-foreground tabular-nums">
            {complaints.length} {source === "firestore" ? t.home.hero.liveSignals : t.home.hero.activeSignals}
          </span>
          <Link
            href="/map"
            prefetch={true}
            className="inline-flex items-center gap-1 text-[11px] sm:text-[12px] font-semibold text-blue-600 dark:text-blue-400 hover:underline border-l border-border pl-2 sm:pl-2.5"
          >
            <span>{t.home.hero.fullMap}</span>
            <ArrowUpRight className="w-3 h-3" />
          </Link>
        </div>
      </div>

      {/* Preserved Priority Score Legend (Positioned cleanly right-side when full-bleed on desktop) */}
      <div
        className={`absolute z-20 pointer-events-auto ${
          fullBleed ? "bottom-5 right-14" : "bottom-5 left-2.5 sm:bottom-4 sm:left-4"
        }`}
      >
        <div
          className={`bg-card/95 rounded-md shadow-sm border border-border ${
            fullBleed ? "px-3 py-2.5" : "px-2 py-1.5 sm:px-3 sm:py-2.5"
          }`}
        >
          <div className="flex items-center justify-between gap-3 mb-1 sm:mb-2">
            <h4 className="font-mono text-[9px] sm:text-[10px] font-semibold text-foreground uppercase tracking-wider">
              {t.legend.title}
            </h4>
            <div className="relative group hidden sm:block">
              <Info className="w-3.5 h-3.5 text-muted-foreground cursor-help hover:text-foreground transition-colors" />
              <div className="absolute bottom-full left-0 mb-2 w-52 p-2.5 bg-card border border-border text-foreground text-[11px] rounded-md shadow-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all pointer-events-none z-30">
                {t.legend.tooltip}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-1 gap-x-2.5 gap-y-0.5 sm:gap-y-1 text-[9.5px] sm:text-[11px] text-foreground/80">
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

      {/* Shared Accessible Map Complaint Card / Mobile Bottom Sheet */}
      <MapComplaintCard
        complaint={activeComplaint}
        onClose={handleCloseCard}
        desktopPositionClass={fullBleed ? "md:top-[142px] md:right-4" : "md:top-[64px] md:right-4"}
      />
    </div>
  );
}
