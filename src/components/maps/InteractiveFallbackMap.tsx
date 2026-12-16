"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import { Minus, Plus, Crosshair } from "lucide-react";
import { Complaint } from "@/types";
import { getJanVoiceMarkerStyle } from "@/components/maps/markerStyle";
import { MapFailureReason } from "@/lib/maps/config";

const TILE_SIZE = 256;
const MIN_ZOOM = 8;
const MAX_ZOOM = 18;
const DEFAULT_CENTER = { lat: 17.6868, lng: 83.2185 };

function clampLat(lat: number): number {
  return Math.max(-85, Math.min(85, lat));
}

function clampZoom(z: number): number {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));
}

function latLngToWorldPx(lat: number, lng: number, zoom: number): { x: number; y: number } {
  const sinLat = Math.sin((clampLat(lat) * Math.PI) / 180);
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const x = ((lng + 180) / 360) * scale;
  const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale;
  return { x, y };
}

function worldPxToLatLng(x: number, y: number, zoom: number): { lat: number; lng: number } {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const lng = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return { lat: clampLat(lat), lng };
}

type ActiveGesture =
  | {
      mode: "pan";
      startX: number;
      startY: number;
      startCenter: { lat: number; lng: number };
      startZoom: number;
      moved: boolean;
    }
  | {
      mode: "pinch";
      startDist: number;
      startZoom: number;
      anchorLatLng: { lat: number; lng: number };
      moved: boolean;
    };

export interface InteractiveFallbackMapProps {
  complaints?: Complaint[];
  selectedComplaint?: Complaint | null;
  onSelectComplaint?: (complaint: Complaint) => void;
  onBackgroundClick?: () => void;
  isDark?: boolean;
  initialCenter?: { lat: number; lng: number };
  initialZoom?: number;
  fullBleed?: boolean;
  wheelZoomMode?: "greedy" | "ctrl";
  pickMode?: boolean;
  pickedPosition?: { lat: number; lng: number } | null;
  onPickPosition?: (lat: number, lng: number) => void;
  failureReason?: MapFailureReason;
  onRetryPrimary?: () => void;
  className?: string;
}

export function InteractiveFallbackMap({
  complaints = [],
  selectedComplaint = null,
  onSelectComplaint,
  onBackgroundClick,
  isDark = false,
  initialCenter = DEFAULT_CENTER,
  initialZoom = 12,
  fullBleed = false,
  wheelZoomMode = "ctrl",
  pickMode = false,
  pickedPosition = null,
  onPickPosition,
  failureReason = null,
  onRetryPrimary,
  className = "",
}: InteractiveFallbackMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(() =>
    typeof window !== "undefined"
      ? { w: window.innerWidth, h: Math.max(320, window.innerHeight - 150) }
      : { w: 960, h: 600 }
  );
  const [center, setCenter] = useState(initialCenter);
  const [zoom, setZoom] = useState(() => clampZoom(Math.round(initialZoom)));
  const fittedRef = useRef(false);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const gestureRef = useRef<ActiveGesture | null>(null);
  const viewRef = useRef({ center, zoom, size });
  useEffect(() => {
    viewRef.current = { center, zoom, size };
  }, [center, zoom, size]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize({ w: rect.width, h: rect.height });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Fit bounds once to valid complaints when no specific complaint is pre-focused
  useEffect(() => {
    if (pickMode || fittedRef.current || selectedComplaint || complaints.length === 0) return;
    const valid = complaints
      .map((c) => ({ lat: Number(c.location?.lat), lng: Number(c.location?.lng) }))
      .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng) && (p.lat !== 0 || p.lng !== 0));
    if (valid.length === 0) return;

    const minLat = Math.min(...valid.map((p) => p.lat));
    const maxLat = Math.max(...valid.map((p) => p.lat));
    const minLng = Math.min(...valid.map((p) => p.lng));
    const maxLng = Math.max(...valid.map((p) => p.lng));

    const desktopFullBleed = fullBleed && size.w >= 1024;
    const availW = Math.max(240, size.w - (desktopFullBleed ? 580 : 96));
    const availH = Math.max(240, size.h - 140);

    let fitZoom = 12;
    if (minLat !== maxLat || minLng !== maxLng) {
      for (let z = 15; z >= 8; z--) {
        const sw = latLngToWorldPx(minLat, minLng, z);
        const ne = latLngToWorldPx(maxLat, maxLng, z);
        const spanW = Math.abs(ne.x - sw.x);
        const spanH = Math.abs(sw.y - ne.y);
        if (spanW <= availW && spanH <= availH) {
          fitZoom = z;
          break;
        }
        fitZoom = z;
      }
    }

    const midLat = (minLat + maxLat) / 2;
    const midLng = (minLng + maxLng) / 2;
    const centerPt = latLngToWorldPx(midLat, midLng, fitZoom);
    const shiftX = desktopFullBleed ? -Math.round(size.w * 0.18) : 0;
    const adjusted = worldPxToLatLng(centerPt.x + shiftX, centerPt.y, fitZoom);

    Promise.resolve().then(() => {
      setZoom(fitZoom);
      setCenter(adjusted);
      fittedRef.current = true;
    });
  }, [complaints, fullBleed, pickMode, selectedComplaint, size.h, size.w]);

  const lastFocusedPinRef = useRef<string | null>(null);
  useEffect(() => {
    if (!selectedComplaint) {
      lastFocusedPinRef.current = null;
      return;
    }
    const key = selectedComplaint.id || selectedComplaint.title;
    const isDesktop = size.w >= 768;
    const focusKey = `${key}:${isDesktop ? "d" : "m"}:${Math.round(size.h / 40)}`;
    if (lastFocusedPinRef.current === focusKey) return;
    const lat = Number(selectedComplaint.location?.lat);
    const lng = Number(selectedComplaint.location?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) return;
    lastFocusedPinRef.current = focusKey;
    fittedRef.current = true;

    const targetZoom = 15;
    const dxPx = isDesktop ? (fullBleed ? 95 : 185) : 0;
    const dyPx = isDesktop ? 0 : Math.round(Math.min(size.h * 0.34, 240));
    const worldPt = latLngToWorldPx(lat, lng, targetZoom);
    const shifted = worldPxToLatLng(worldPt.x + dxPx, worldPt.y + dyPx, targetZoom);

    Promise.resolve().then(() => {
      setZoom(targetZoom);
      setCenter(shifted);
    });
  }, [selectedComplaint, fullBleed, size.w, size.h]);

  const handleRecenter = useCallback(() => {
    setCenter(pickedPosition || initialCenter);
    setZoom(pickMode ? 14 : 12);
  }, [initialCenter, pickMode, pickedPosition]);

  const zoomAtPoint = useCallback((clientX: number, clientY: number, nextZoomRaw: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;
    const { center: curCenter, zoom: curZoom, size: curSize } = viewRef.current;
    const nextZoom = clampZoom(nextZoomRaw);
    if (Math.abs(nextZoom - curZoom) < 0.001) return;

    const curCenterPx = latLngToWorldPx(curCenter.lat, curCenter.lng, curZoom);
    const anchorWorldX = curCenterPx.x - curSize.w / 2 + localX;
    const anchorWorldY = curCenterPx.y - curSize.h / 2 + localY;
    const anchorLatLng = worldPxToLatLng(anchorWorldX, anchorWorldY, curZoom);

    const anchorNextPx = latLngToWorldPx(anchorLatLng.lat, anchorLatLng.lng, nextZoom);
    const nextCenterPxX = anchorNextPx.x - (localX - curSize.w / 2);
    const nextCenterPxY = anchorNextPx.y - (localY - curSize.h / 2);
    const nextCenter = worldPxToLatLng(nextCenterPxX, nextCenterPxY, nextZoom);

    setZoom(nextZoom);
    setCenter(nextCenter);
  }, []);

  // Non-passive wheel listener for responsive desktop zoom without page-scroll trapping on Hero
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      if (wheelZoomMode === "ctrl" && !e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const delta = -Math.sign(e.deltaY) * Math.min(0.85, Math.max(0.25, Math.abs(e.deltaY) * 0.004));
      zoomAtPoint(e.clientX, e.clientY, viewRef.current.zoom + delta);
    };
    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, [wheelZoomMode, zoomAtPoint]);

  const tileZoom = clampZoom(Math.floor(zoom + 0.35));
  const tileScale = Math.pow(2, zoom - tileZoom);
  const scaledTilePx = TILE_SIZE * tileScale;

  const centerWorld = useMemo(
    () => latLngToWorldPx(center.lat, center.lng, zoom),
    [center.lat, center.lng, zoom]
  );

  // Visible slippy tiles aligned continuously to fractional zoom
  const tiles = useMemo(() => {
    const halfW = size.w / 2;
    const halfH = size.h / 2;
    const minTileX = Math.floor((centerWorld.x - halfW) / scaledTilePx);
    const maxTileX = Math.floor((centerWorld.x + halfW) / scaledTilePx);
    const minTileY = Math.floor((centerWorld.y - halfH) / scaledTilePx);
    const maxTileY = Math.floor((centerWorld.y + halfH) / scaledTilePx);
    const maxIndex = Math.pow(2, tileZoom);
    const list: Array<{ x: number; y: number; left: number; top: number; src: string }> = [];

    for (let tx = minTileX; tx <= maxTileX; tx++) {
      for (let ty = minTileY; ty <= maxTileY; ty++) {
        if (ty < 0 || ty >= maxIndex) continue;
        const wrappedX = ((tx % maxIndex) + maxIndex) % maxIndex;
        list.push({
          x: tx,
          y: ty,
          left: tx * scaledTilePx - (centerWorld.x - halfW),
          top: ty * scaledTilePx - (centerWorld.y - halfH),
          src: `https://tile.openstreetmap.org/${tileZoom}/${wrappedX}/${ty}.png`,
        });
      }
    }
    return list;
  }, [centerWorld.x, centerWorld.y, scaledTilePx, size.h, size.w, tileZoom]);

  const startPinchFromPointers = (mapEl: HTMLDivElement) => {
    const pts = Array.from(pointersRef.current.values());
    if (pts.length < 2) return;
    const rect = mapEl.getBoundingClientRect();
    const p1 = pts[0];
    const p2 = pts[1];
    const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const midX = (p1.x + p2.x) / 2 - rect.left;
    const midY = (p1.y + p2.y) / 2 - rect.top;
    const { center: curCenter, zoom: curZoom, size: curSize } = viewRef.current;
    const curCenterPx = latLngToWorldPx(curCenter.lat, curCenter.lng, curZoom);
    const anchorLatLng = worldPxToLatLng(
      curCenterPx.x - curSize.w / 2 + midX,
      curCenterPx.y - curSize.h / 2 + midY,
      curZoom
    );
    gestureRef.current = {
      mode: "pinch",
      startDist: Math.max(12, dist),
      startZoom: curZoom,
      anchorLatLng,
      moved: true,
    };
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement)?.closest("button")) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}

    if (pointersRef.current.size >= 2) {
      startPinchFromPointers(e.currentTarget);
      return;
    }

    gestureRef.current = {
      mode: "pan",
      startX: e.clientX,
      startY: e.clientY,
      startCenter: viewRef.current.center,
      startZoom: viewRef.current.zoom,
      moved: false,
    };
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gestureRef.current;
    if (!g) return;

    if (g.mode === "pinch" && pointersRef.current.size >= 2 && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const pts = Array.from(pointersRef.current.values());
      const p1 = pts[0];
      const p2 = pts[1];
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const midX = (p1.x + p2.x) / 2 - rect.left;
      const midY = (p1.y + p2.y) / 2 - rect.top;
      if (dist > 8) {
        const nextZoom = clampZoom(g.startZoom + Math.log2(dist / g.startDist));
        const anchorPx = latLngToWorldPx(g.anchorLatLng.lat, g.anchorLatLng.lng, nextZoom);
        const curSize = viewRef.current.size;
        const nextCenter = worldPxToLatLng(
          anchorPx.x - (midX - curSize.w / 2),
          anchorPx.y - (midY - curSize.h / 2),
          nextZoom
        );
        setZoom(nextZoom);
        setCenter(nextCenter);
      }
      return;
    }

    if (g.mode === "pan") {
      const dx = e.clientX - g.startX;
      const dy = e.clientY - g.startY;
      if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
        g.moved = true;
      }
      if (!g.moved) return;
      const base = latLngToWorldPx(g.startCenter.lat, g.startCenter.lng, g.startZoom);
      const next = worldPxToLatLng(base.x - dx, base.y - dy, g.startZoom);
      setCenter(next);
    }
  };

  const endPointer = (e: PointerEvent<HTMLDivElement>, cancelled = false) => {
    const hadPointer = pointersRef.current.delete(e.pointerId);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}
    if (!hadPointer) return;

    const g = gestureRef.current;
    if (pointersRef.current.size === 1) {
      // Smooth handoff when lifting second pinch finger while keeping first finger down
      const remaining = Array.from(pointersRef.current.values())[0];
      gestureRef.current = {
        mode: "pan",
        startX: remaining.x,
        startY: remaining.y,
        startCenter: viewRef.current.center,
        startZoom: viewRef.current.zoom,
        moved: true,
      };
      return;
    }

    if (pointersRef.current.size === 0) {
      gestureRef.current = null;
      if (!cancelled && g && g.mode === "pan" && !g.moved) {
        if (pickMode && onPickPosition && containerRef.current) {
          const rect = containerRef.current.getBoundingClientRect();
          const curCenterPx = latLngToWorldPx(
            viewRef.current.center.lat,
            viewRef.current.center.lng,
            viewRef.current.zoom
          );
          const clickWorldX = curCenterPx.x - viewRef.current.size.w / 2 + (e.clientX - rect.left);
          const clickWorldY = curCenterPx.y - viewRef.current.size.h / 2 + (e.clientY - rect.top);
          const picked = worldPxToLatLng(clickWorldX, clickWorldY, viewRef.current.zoom);
          onPickPosition(picked.lat, picked.lng);
        } else {
          onBackgroundClick?.();
        }
      }
    }
  };

  const handleDoubleClick = (e: MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement)?.closest("button")) return;
    zoomAtPoint(e.clientX, e.clientY, zoom + 1);
  };

  const activePinKey = selectedComplaint ? selectedComplaint.id || selectedComplaint.title : null;
  const tileFilterStyle = isDark
    ? { filter: "invert(92%) hue-rotate(180deg) saturate(0.38) brightness(0.92) contrast(1.05)" }
    : { filter: "saturate(0.36) contrast(0.95) brightness(1.04)" };

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => endPointer(e, false)}
      onPointerCancel={(e) => endPointer(e, true)}
      onDoubleClick={handleDoubleClick}
      role="region"
      aria-label="Interactive civic issue map"
      data-map-fallback={failureReason || undefined}
      className={`relative w-full h-full overflow-hidden select-none touch-none cursor-grab active:cursor-grabbing ${
        isDark ? "bg-[#1a232e]" : "bg-[#eaeef3]"
      } ${className}`}
    >
      {/* Subtle coordinate grid backdrop if tiles are slow to stream */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none opacity-30"
        style={{
          backgroundImage: isDark
            ? "linear-gradient(to right, rgba(148,163,184,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.12) 1px, transparent 1px)"
            : "linear-gradient(to right, rgba(15,23,42,0.07) 1px, transparent 1px), linear-gradient(to bottom, rgba(15,23,42,0.07) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      />

      {/* Slippy raster basemap layer aligned smoothly to pinch/wheel zoom */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        {tiles.map((tile) => (
          <div
            key={`${tileZoom}:${tile.x}:${tile.y}`}
            style={{
              position: "absolute",
              left: `${tile.left}px`,
              top: `${tile.top}px`,
              width: `${scaledTilePx + 0.6}px`,
              height: `${scaledTilePx + 0.6}px`,
            }}
          >
            <img
              src={tile.src}
              alt=""
              draggable={false}
              className="w-full h-full block"
              style={tileFilterStyle}
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.opacity = "0";
              }}
            />
          </div>
        ))}
      </div>

      {/* Interactive Complaint Markers with 44x44px touch targets */}
      {complaints.map((complaint) => {
        const lat = Number(complaint.location?.lat);
        const lng = Number(complaint.location?.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
          return null;
        }
        const hash = (complaint.id || "").split("").reduce((a, b) => a + b.charCodeAt(0), 0);
        const latJitter = ((hash % 100) - 50) * 0.00005;
        const lngJitter = (((hash * 7) % 100) - 50) * 0.00005;
        const pt = latLngToWorldPx(lat + latJitter, lng + lngJitter, zoom);
        const left = pt.x - (centerWorld.x - size.w / 2);
        const top = pt.y - (centerWorld.y - size.h / 2);
        if (left < -44 || left > size.w + 44 || top < -44 || top > size.h + 44) return null;

        const style = getJanVoiceMarkerStyle(complaint.priorityScore, complaint.status);
        const pinKey = complaint.id || complaint.title;
        const isSelected = Boolean(activePinKey && activePinKey === pinKey);
        const sizeCls =
          zoom > 13.5
            ? "w-6 h-6 border-2"
            : zoom > 11.5
              ? "w-4 h-4 border-[1.5px]"
              : "w-3.5 h-3.5 border-[1px]";

        return (
          <button
            key={pinKey}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectComplaint?.(complaint);
            }}
            aria-label={`${complaint.title} · ${complaint.priorityScore}`}
            aria-expanded={isSelected}
            style={{
              position: "absolute",
              left: `${left}px`,
              top: `${top}px`,
              transform: "translate(-50%, -50%)",
              zIndex: isSelected ? 40 : 20,
            }}
            className="w-11 h-11 flex items-center justify-center rounded-full bg-transparent border-0 p-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <span
              style={{
                backgroundColor: style.bg,
                boxShadow: style.glow,
              }}
              className={`${sizeCls} block rounded-full border-white shadow-lg transition-transform duration-150 ${
                isSelected
                  ? "scale-125 ring-2 ring-white ring-offset-2 ring-offset-slate-900/55"
                  : isDark
                    ? "ring-[1.5px] ring-white/95 hover:scale-110"
                    : "hover:scale-110"
              }`}
            />
          </button>
        );
      })}

      {/* Location Picker Drop Pin */}
      {pickMode && pickedPosition && (() => {
        const pt = latLngToWorldPx(pickedPosition.lat, pickedPosition.lng, zoom);
        const left = pt.x - (centerWorld.x - size.w / 2);
        const top = pt.y - (centerWorld.y - size.h / 2);
        return (
          <div
            style={{
              position: "absolute",
              left: `${left}px`,
              top: `${top}px`,
              transform: "translate(-50%, -50%)",
            }}
            className="w-6 h-6 rounded-full bg-blue-600 border-2 border-white shadow-lg flex items-center justify-center pointer-events-none z-30"
          >
            <span className="w-2 h-2 rounded-full bg-white" />
          </div>
        );
      })()}

      {/* Zoom & Recenter Controls */}
      <div className="absolute bottom-5 right-4 z-30 flex flex-col gap-1 bg-card/95 backdrop-blur-sm border border-border rounded-xl p-1 shadow-md">
        <button
          type="button"
          onClick={() => setZoom((z) => clampZoom(Math.round(z) + 1))}
          aria-label="Zoom in"
          className="h-9 w-9 sm:h-8 sm:w-8 flex items-center justify-center rounded-lg text-foreground hover:bg-muted active:bg-muted/80 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => clampZoom(Math.round(z) - 1))}
          aria-label="Zoom out"
          className="h-9 w-9 sm:h-8 sm:w-8 flex items-center justify-center rounded-lg text-foreground hover:bg-muted active:bg-muted/80 cursor-pointer"
        >
          <Minus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={handleRecenter}
          aria-label="Recenter map"
          className="h-9 w-9 sm:h-8 sm:w-8 flex items-center justify-center rounded-lg text-foreground hover:bg-muted active:bg-muted/80 cursor-pointer"
        >
          <Crosshair className="h-4 w-4" />
        </button>
      </div>

      {/* Honest Provider Attribution & Retry Control */}
      <div className="absolute bottom-1.5 left-2 z-20 flex items-center gap-1.5 px-2 py-0.5 rounded bg-card/85 backdrop-blur-sm border border-border/60 text-[10px] text-muted-foreground">
        <span className="pointer-events-none">© OpenStreetMap contributors</span>
        {failureReason === "auth_failure" ||
        failureReason === "error_overlay" ||
        failureReason === "runtime_error" ? (
          <span className="opacity-85 pointer-events-none">· Fallback active</span>
        ) : null}
        {onRetryPrimary && (failureReason === "runtime_error" || failureReason === "error_overlay") ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRetryPrimary();
            }}
            className="ml-1 font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
          >
            Retry
          </button>
        ) : null}
      </div>
    </div>
  );
}
