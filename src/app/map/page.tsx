"use client";

import { Suspense, useState, useEffect, useRef, useCallback, useMemo, type MutableRefObject } from "react";
import { useSearchParams } from "next/navigation";
import { Map, AdvancedMarker, MapCameraChangedEvent, useMap } from "@vis.gl/react-google-maps";
import { Complaint } from "@/types";
import TopBar from "@/components/layout/TopBar";
import { Info } from "lucide-react";
import { useI18n } from "@/lib/i18n/I18nContext";
import { useLiveComplaints } from "@/lib/hooks/useLiveComplaints";
import { MapErrorBoundary, useDisposableMapTheme, useResolvedTheme } from "@/store/useUIStore";
import { MapComplaintCard } from "@/components/maps/MapComplaintCard";
import { getJanVoiceMarkerStyle } from "@/components/maps/markerStyle";
import { InteractiveFallbackMap } from "@/components/maps/InteractiveFallbackMap";
import {
  getGoogleMapId,
  getGoogleMapsApiKey,
  useGoogleMapsFailureGuard,
} from "@/lib/maps/config";

const VIZAG_CENTER = { lat: 17.6868, lng: 83.2185 };

function MapController({
  complaints,
  fittedRef,
  onZoomChange,
  selectedPosition,
  selectedPinKey,
  lastPannedPinKeyRef,
}: {
  complaints: Complaint[];
  fittedRef: MutableRefObject<boolean>;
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
    if (!map || fittedRef.current || selectedPosition || complaints.length === 0 || !window.google?.maps) return;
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
      map.fitBounds(bounds, 56);
      fittedRef.current = true;
    }
  }, [map, complaints, fittedRef]);

  // Ease the map center & street zoom gently so the selected pin stays visible alongside the card
  useEffect(() => {
    if (!map || !selectedPosition || !window.google?.maps) return;
    if (selectedPinKey && lastPannedPinKeyRef.current === selectedPinKey) {
      return;
    }
    lastPannedPinKeyRef.current = selectedPinKey;
    const div = map.getDiv();
    const w = div?.clientWidth || (typeof window !== "undefined" ? window.innerWidth : 1200);
    const h = div?.clientHeight || (typeof window !== "undefined" ? window.innerHeight : 800);
    const isDesktop = (typeof window !== "undefined" ? window.innerWidth : w) >= 768;

    const currentZoom = map.getZoom();
    const targetZoom = typeof currentZoom === "number" && currentZoom >= 15 ? currentZoom : 15;
    if (typeof currentZoom !== "number" || currentZoom < 15) {
      map.setZoom(targetZoom);
    }

    const dxPx = isDesktop ? 185 : 0;
    const dyPx = isDesktop ? 0 : Math.round(Math.min(h * 0.32, 235));

    const proj = map.getProjection();
    let target: google.maps.LatLngLiteral | google.maps.LatLng = selectedPosition;

    if (proj) {
      const scale = Math.pow(2, targetZoom);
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
  }, [map, selectedPosition, selectedPinKey, lastPannedPinKeyRef]);

  return null;
}

function PublicMapPageContent() {
  const { t } = useI18n();
  const searchParams = useSearchParams();
  const focusedIssueParam = searchParams.get("issue");
  const { complaints } = useLiveComplaints();
  const resolvedTheme = useResolvedTheme();
  const [pickedComplaint, setPickedComplaint] = useState<{
    paramKey: string | null;
    complaint: Complaint | null;
  } | null>(null);
  const [globalZoom, setGlobalZoom] = useState(13);
  const [mountCamera, setMountCamera] = useState<{
    center: { lat: number; lng: number };
    zoom: number;
  }>({ center: VIZAG_CENTER, zoom: 13 });
  const cameraRef = useRef<{ center: { lat: number; lng: number }; zoom: number }>({
    center: VIZAG_CENTER,
    zoom: 13,
  });
  const fittedRef = useRef(false);
  const lastPannedPinKeyRef = useRef<string | null>(null);

  const [showLegend, setShowLegend] = useState(true);
  const legendTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const pinRefs = useRef<Map<string, HTMLButtonElement>>(new globalThis.Map());
  const mapHostRef = useRef<HTMLElement>(null);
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
  } = useGoogleMapsFailureGuard(mapHostRef, "public-map-page", Boolean(mountedTheme));

  const urlMatchedComplaint = useMemo(() => {
    if (!focusedIssueParam || complaints.length === 0) return null;
    return (
      complaints.find(
        (c) => c.id === focusedIssueParam || c.title === focusedIssueParam
      ) ?? null
    );
  }, [focusedIssueParam, complaints]);

  const activeComplaint =
    pickedComplaint && pickedComplaint.paramKey === focusedIssueParam
      ? pickedComplaint.complaint
      : urlMatchedComplaint;

  const selectComplaint = useCallback(
    (complaint: Complaint) => {
      lastPinClickMsRef.current = performance.now();
      lastSelectedPinKeyRef.current = complaint.id || complaint.title;
      setPickedComplaint({ paramKey: focusedIssueParam, complaint });
    },
    [focusedIssueParam]
  );

  const handleCloseCard = useCallback(
    (restoreFocus = false) => {
      const targetKey = restoreFocus ? lastSelectedPinKeyRef.current : null;
      lastPannedPinKeyRef.current = null;
      setPickedComplaint({ paramKey: focusedIssueParam, complaint: null });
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
    },
    [focusedIssueParam]
  );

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

  const isDarkMap = mountedTheme === "dark";
  const targetIsDark = resolvedTheme === "dark";
  const activeMapId = getGoogleMapId(isDarkMap);
  const activePinKey = activeComplaint ? activeComplaint.id || activeComplaint.title : null;

  const fallbackElement = (
    <InteractiveFallbackMap
      complaints={complaints}
      selectedComplaint={activeComplaint}
      onSelectComplaint={selectComplaint}
      onBackgroundClick={() => {
        if (activeComplaint) handleCloseCard(true);
      }}
      isDark={targetIsDark}
      initialCenter={selectedPosition || VIZAG_CENTER}
      initialZoom={selectedPosition ? 15 : 13}
      wheelZoomMode="greedy"
      failureReason={failedReason}
      onRetryPrimary={retryPrimary}
    />
  );

  return (
    <div
      className={`flex flex-col h-[100dvh] lg:h-screen overflow-hidden ${
        targetIsDark ? "bg-[#1a232e]" : "bg-[#eaeef3]"
      }`}
    >
      <TopBar />

      <main
        ref={mapHostRef}
        className={`flex-1 mb-[78px] lg:mb-0 relative ${targetIsDark ? "bg-[#1a232e]" : "bg-[#eaeef3]"}`}
        onMouseMove={resetLegendTimeout}
        onMouseLeave={() => setShowLegend(false)}
      >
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
              id="public-full-map"
              key={`${mountedTheme}:${attempt}`}
              defaultCenter={selectedPosition || mountCamera.center}
              defaultZoom={selectedPosition ? 15 : mountCamera.zoom}
              mapId={activeMapId}
              colorScheme={isDarkMap ? "DARK" : "LIGHT"}
              reuseMaps={false}
              disableDefaultUI={false}
              mapTypeControl={true}
              fullscreenControl={true}
              zoomControl={true}
              gestureHandling="greedy"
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
              <MapController
                complaints={complaints}
                fittedRef={fittedRef}
                onZoomChange={setGlobalZoom}
                selectedPosition={selectedPosition}
                selectedPinKey={activePinKey}
                lastPannedPinKeyRef={lastPannedPinKeyRef}
              />
              {[...complaints]
                .sort((a, b) => {
                  if (a.status === "resolved" && b.status !== "resolved") return 1;
                  if (b.status === "resolved" && a.status !== "resolved") return -1;
                  return (Number(a.priorityScore) || 0) - (Number(b.priorityScore) || 0);
                })
                .map((complaint) => {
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
                      >
                        {style.blink && (
                          <div
                            className="pointer-events-none absolute inset-0 rounded-full animate-ping opacity-30"
                            style={{ backgroundColor: style.bg, animationDuration: "2s" }}
                          />
                        )}
                      </button>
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

        {/* Accessible Map Issue Dialog / Mobile Bottom Sheet */}
        <MapComplaintCard
          complaint={activeComplaint}
          onClose={handleCloseCard}
          desktopPositionClass="md:top-[68px] md:right-4"
        />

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

export default function PublicMapPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <PublicMapPageContent />
    </Suspense>
  );
}
