"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { Minus, Plus, Crosshair } from "lucide-react";
import { Complaint } from "@/types";
import { getJanVoiceMarkerStyle } from "@/components/maps/markerStyle";
import { MapFailureReason } from "@/lib/maps/config";

const TILE_SIZE = 256;
const DEFAULT_CENTER = { lat: 17.6868, lng: 83.2185 };

function clampLat(lat: number): number {
  return Math.max(-85, Math.min(85, lat));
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

export interface InteractiveFallbackMapProps {
  complaints?: Complaint[];
  selectedComplaint?: Complaint | null;
  onSelectComplaint?: (complaint: Complaint) => void;
  onBackgroundClick?: () => void;
  isDark?: boolean;
  initialCenter?: { lat: number; lng: number };
  initialZoom?: number;
  fullBleed?: boolean;
  pickMode?: boolean;
  pickedPosition?: { lat: number; lng: number } | null;
  onPickPosition?: (lat: number, lng: number) => void;
  failureReason?: MapFailureReason;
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
  pickMode = false,
  pickedPosition = null,
  onPickPosition,
  failureReason = null,
  className = "",
}: InteractiveFallbackMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(() =>
    typeof window !== "undefined"
      ? { w: window.innerWidth, h: Math.max(320, window.innerHeight - 150) }
      : { w: 960, h: 600 }
  );
  const [center, setCenter] = useState(initialCenter);
  const [zoom, setZoom] = useState(() => Math.max(9, Math.min(17, Math.round(initialZoom))));
  const fittedRef = useRef(false);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    startCenter: { lat: number; lng: number };
    moved: boolean;
  } | null>(null);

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
    // Offset center leftwards in desktop fullBleed mode so pins sit cleanly in the right 55% hero region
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

  const centerWorld = useMemo(
    () => latLngToWorldPx(center.lat, center.lng, zoom),
    [center.lat, center.lng, zoom]
  );

  // Compute visible slippy map tiles (OSM in light mode, ArcGIS Dark Gray Canvas + labels in dark mode)
  const tiles = useMemo(() => {
    const halfW = size.w / 2;
    const halfH = size.h / 2;
    const minTileX = Math.floor((centerWorld.x - halfW) / TILE_SIZE);
    const maxTileX = Math.floor((centerWorld.x + halfW) / TILE_SIZE);
    const minTileY = Math.floor((centerWorld.y - halfH) / TILE_SIZE);
    const maxTileY = Math.floor((centerWorld.y + halfH) / TILE_SIZE);
    const maxIndex = Math.pow(2, zoom);
    const list: Array<{ x: number; y: number; left: number; top: number; src: string; refSrc?: string }> = [];

    for (let tx = minTileX; tx <= maxTileX; tx++) {
      for (let ty = minTileY; ty <= maxTileY; ty++) {
        if (ty < 0 || ty >= maxIndex) continue;
        const wrappedX = ((tx % maxIndex) + maxIndex) % maxIndex;
        list.push({
          x: tx,
          y: ty,
          left: tx * TILE_SIZE - (centerWorld.x - halfW),
          top: ty * TILE_SIZE - (centerWorld.y - halfH),
          src: `https://tile.openstreetmap.org/${zoom}/${wrappedX}/${ty}.png`,
        });
      }
    }
    return list;
  }, [centerWorld.x, centerWorld.y, isDark, size.h, size.w, zoom]);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement)?.closest("button")) return;
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startCenter: center,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      dragRef.current.moved = true;
    }
    if (!dragRef.current.moved) return;
    const base = latLngToWorldPx(dragRef.current.startCenter.lat, dragRef.current.startCenter.lng, zoom);
    const next = worldPxToLatLng(base.x - dx, base.y - dy, zoom);
    setCenter(next);
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const wasMoved = dragRef.current.moved;
    dragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}

    if (!wasMoved) {
      if (pickMode && onPickPosition && containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        const clickWorldX = centerWorld.x - size.w / 2 + (e.clientX - rect.left);
        const clickWorldY = centerWorld.y - size.h / 2 + (e.clientY - rect.top);
        const picked = worldPxToLatLng(clickWorldX, clickWorldY, zoom);
        onPickPosition(picked.lat, picked.lng);
      } else {
        onBackgroundClick?.();
      }
    }
  };

  const activePinKey = selectedComplaint ? selectedComplaint.id || selectedComplaint.title : null;

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      role="region"
      aria-label="Interactive civic issue map"
      className={`relative w-full h-full overflow-hidden select-none touch-none cursor-grab active:cursor-grabbing ${
        isDark ? "bg-[#1a232e]" : "bg-[#eaeef3]"
      } ${className}`}
    >
      {/* Subtle coordinate grid backdrop if tiles are slow to stream */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none opacity-35"
        style={{
          backgroundImage: isDark
            ? "linear-gradient(to right, rgba(148,163,184,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.12) 1px, transparent 1px)"
            : "linear-gradient(to right, rgba(15,23,42,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(15,23,42,0.08) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      />

      {/* Slippy raster basemap layer */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        {tiles.map((tile) => (
          <div
            key={`${zoom}:${tile.x}:${tile.y}`}
            style={{
              position: "absolute",
              left: `${tile.left}px`,
              top: `${tile.top}px`,
              width: `${TILE_SIZE}px`,
              height: `${TILE_SIZE}px`,
            }}
          >
            <img
              src={tile.src}
              alt=""
              draggable={false}
              className="w-full h-full block"
              style={
                isDark
                  ? { filter: "invert(92%) hue-rotate(180deg) brightness(94%) contrast(94%)" }
                  : undefined
              }
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.opacity = "0";
              }}
            />
          </div>
        ))}
      </div>

      {/* Interactive Complaint Markers */}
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
        if (left < -40 || left > size.w + 40 || top < -40 || top > size.h + 40) return null;

        const style = getJanVoiceMarkerStyle(complaint.priorityScore, complaint.status);
        const pinKey = complaint.id || complaint.title;
        const isSelected = Boolean(activePinKey && activePinKey === pinKey);
        const sizeCls = zoom > 13 ? "w-6 h-6 border-2" : zoom > 11 ? "w-4 h-4 border-[1.5px]" : "w-3.5 h-3.5 border-[1px]";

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
              backgroundColor: style.bg,
              boxShadow: style.glow,
              zIndex: isSelected ? 40 : 20,
            }}
            className={`${sizeCls} rounded-full border-white shadow-lg cursor-pointer transition-transform duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
              isSelected
                ? "scale-125 ring-2 ring-white ring-offset-2 ring-offset-slate-900/55"
                : isDark
                  ? "ring-[1.5px] ring-white/95 hover:scale-110"
                  : "hover:scale-110"
            }`}
          />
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
      <div className="absolute bottom-5 right-4 z-30 flex flex-col gap-1 bg-card/95 border border-border rounded-lg p-1 shadow-sm">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(17, z + 1))}
          aria-label="Zoom in"
          className="h-7 w-7 flex items-center justify-center rounded text-foreground hover:bg-muted cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(9, z - 1))}
          aria-label="Zoom out"
          className="h-7 w-7 flex items-center justify-center rounded text-foreground hover:bg-muted cursor-pointer"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={handleRecenter}
          aria-label="Recenter map"
          className="h-7 w-7 flex items-center justify-center rounded text-foreground hover:bg-muted cursor-pointer"
        >
          <Crosshair className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Attribution + Key Status Hint */}
      <div className="absolute bottom-1.5 left-2 z-20 px-2 py-0.5 rounded bg-card/85 border border-border/60 text-[10px] text-muted-foreground pointer-events-none">
        <span>© OpenStreetMap contributors</span>
        {failureReason === "auth_failure" || failureReason === "error_overlay" ? (
          <span className="ml-1.5 opacity-85">· Fallback active</span>
        ) : null}
      </div>
    </div>
  );
}
