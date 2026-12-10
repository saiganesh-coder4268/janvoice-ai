"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from "react";
import Image from "next/image";
import Link from "next/link";
import { motion, type PanInfo } from "framer-motion";
import { Complaint, ComplaintCategory, ComplaintStatus } from "@/types";
import { useI18n } from "@/lib/i18n/I18nContext";
import { isDemoMode } from "@/lib/demo/demoData";
import { getJanVoiceMarkerStyle } from "./LiveHeroMap";
import { CivicCardGraphic } from "./CivicCardGraphic";
import {
  CivicArrowRightGlyph,
  CivicChevronLeftGlyph,
  CivicChevronRightGlyph,
  CivicPauseGlyph,
  CivicPinGlyph,
  CivicPlayGlyph,
  CivicVerifiedSeal,
} from "@/components/icons/CivicIcons";

const ORDERED_PRIORITY_CATEGORIES: ComplaintCategory[] = [
  "sanitation",
  "roads",
  "water",
  "electricity",
  "health",
  "safety",
  "other",
];

function subscribeReducedMotion(cb: () => void) {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function getReducedMotionSnapshot() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function getReducedMotionServerSnapshot() {
  return false;
}

function subscribeViewport(cb: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("resize", cb, { passive: true });
  return () => window.removeEventListener("resize", cb);
}

function getViewportSnapshot() {
  if (typeof window === "undefined") return 1440;
  return window.innerWidth;
}

function getViewportServerSnapshot() {
  return 1440;
}

function extractCreatedAtMs(raw: unknown): number | null {
  if (!raw) return null;
  if (raw instanceof Date) return raw.getTime();
  if (typeof raw === "number") return raw;
  if (typeof raw === "string") {
    const parsed = Date.parse(raw);
    return Number.isNaN(parsed) ? null : parsed;
  }
  const maybeDoc = raw as { toDate?: () => Date; seconds?: number };
  if (typeof maybeDoc.toDate === "function") return maybeDoc.toDate().getTime();
  if (typeof maybeDoc.seconds === "number") return maybeDoc.seconds * 1000;
  return null;
}

function formatEditorialDate(raw: unknown, fallbackLabel: string): string {
  const ms = extractCreatedAtMs(raw);
  if (!ms) return fallbackLabel;
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(new Date(ms));
  } catch {
    return fallbackLabel;
  }
}

function formatGeneralLocation(
  address: string | undefined,
  ward: string | undefined,
  wardLabel: string
): string {
  const cleanArea = (address || "")
    .split(",")[0]
    ?.replace(/^\d+[\w/-]*\s+/, "")
    .trim();
  const wardText = ward && ward !== "other" ? `${wardLabel} ${ward}` : "";
  if (wardText && cleanArea) return `${wardText} · ${cleanArea}`;
  return wardText || cleanArea || "Public Community Area";
}

function getStatusPillTone(status: ComplaintStatus): string {
  switch (status) {
    case "resolved":
      return "bg-emerald-500/85 text-white border-emerald-300/40";
    case "assigned":
      return "bg-indigo-500/85 text-white border-indigo-300/40";
    case "under_review":
      return "bg-blue-600/85 text-white border-blue-300/40";
    default:
      return "bg-black/55 text-white/95 border-white/20";
  }
}

function getSignedCircularOffset(idx: number, active: number, total: number): number {
  if (total <= 1) return 0;
  let diff = idx - active;
  if (total > 2) {
    if (diff > total / 2) diff -= total;
    if (diff < -total / 2) diff += total;
  }
  return diff;
}

export function CitizenComplaintCarousel({ complaints }: { complaints: Complaint[] }) {
  const { t } = useI18n();
  const prefersReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot
  );
  const viewportWidth = useSyncExternalStore(
    subscribeViewport,
    getViewportSnapshot,
    getViewportServerSnapshot
  );

  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [rawIndex, setRawIndex] = useState(0);
  const [isAutoPaused, setIsAutoPaused] = useState(false);
  const [isHoveringOrFocused, setIsHoveringOrFocused] = useState(false);
  const [brokenUrls, setBrokenUrls] = useState<Record<string, boolean>>({});
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => setIsMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const categories = useMemo(() => {
    const present = new Set(complaints.map((c) => c.category));
    const ordered = ORDERED_PRIORITY_CATEGORIES.filter((cat) => present.has(cat));
    return ["all", ...ordered];
  }, [complaints]);

  const filteredComplaints = useMemo(() => {
    const base =
      selectedCategory === "all"
        ? complaints
        : complaints.filter((c) => c.category === selectedCategory);
    const sorted = [...base].sort((a, b) => {
      const aHasPhoto = a.imageURLs?.[0] ? 1 : 0;
      const bHasPhoto = b.imageURLs?.[0] ? 1 : 0;
      if (aHasPhoto !== bHasPhoto) return bHasPhoto - aHasPhoto;
      return (Number(b.priorityScore) || 0) - (Number(a.priorityScore) || 0);
    });
    // Interleave adjacent identical categories so carousel never shows consecutive duplicates
    if (selectedCategory !== "all" || sorted.length <= 2) return sorted;
    const result: Complaint[] = [];
    const pool = [...sorted];
    while (pool.length > 0) {
      const prevCat = result[result.length - 1]?.category;
      const nextIdx = pool.findIndex((item) => item.category !== prevCat);
      result.push(pool.splice(nextIdx >= 0 ? nextIdx : 0, 1)[0]);
    }
    return result;
  }, [complaints, selectedCategory]);

  const totalSlides = filteredComplaints.length;
  const activeIdx =
    totalSlides > 0 ? ((rawIndex % totalSlides) + totalSlides) % totalSlides : 0;

  const stepNext = useCallback(() => {
    if (totalSlides <= 1) return;
    setRawIndex((i) => (i + 1) % totalSlides);
  }, [totalSlides]);

  const stepPrev = useCallback(() => {
    if (totalSlides <= 1) return;
    setRawIndex((i) => (i - 1 + totalSlides) % totalSlides);
  }, [totalSlides]);

  // Smooth automatic slide advancement (pauses gracefully on hover, focus, reduced motion, or toggle)
  useEffect(() => {
    if (
      prefersReducedMotion ||
      isAutoPaused ||
      isHoveringOrFocused ||
      totalSlides <= 1
    ) {
      return;
    }
    const timer = window.setInterval(stepNext, 3800);
    return () => window.clearInterval(timer);
  }, [prefersReducedMotion, isAutoPaused, isHoveringOrFocused, totalSlides, stepNext]);

  const handleSelectCategory = (cat: string) => {
    setSelectedCategory(cat);
    setRawIndex(0);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      stepPrev();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      stepNext();
    }
  };

  const handleDragEnd = (
    _: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    if (info.offset.x < -45 || info.velocity.x < -300) {
      stepNext();
    } else if (info.offset.x > 45 || info.velocity.x > 300) {
      stepPrev();
    }
  };

  // Responsive spacing replicating Pinterest 5-card overlapped pyramid cleanly on desktop/tablet & focused card on mobile
  const showOuterWings = viewportWidth >= 768 && totalSlides >= 5;
  const showInnerWings = viewportWidth >= 480 && totalSlides >= 2;
  const xStepInner = viewportWidth >= 1280 ? 228 : viewportWidth >= 768 ? 176 : 112;
  const xStepOuter = viewportWidth >= 1280 ? 396 : 316;

  return (
    <div className="space-y-8 sm:space-y-10">
      {/* Centered Pinterest-Inspired Editorial Header + Filter Cluster */}
      <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 text-center space-y-5">
        <div className="space-y-3 max-w-2xl mx-auto">
          <p className="font-mono text-[11px] uppercase tracking-[0.24em] text-muted-foreground">
            {t.home.spotlight.eyebrow}
          </p>

          <h2 className="text-3xl sm:text-5xl lg:text-[54px] font-semibold tracking-[-0.032em] leading-[1.06] text-foreground">
            {t.home.spotlight.titleStart}{" "}
            <span className="font-editorial italic font-normal text-blue-600 dark:text-blue-400">
              {t.home.spotlight.titleEmphasis}
            </span>
          </h2>

          <p className="text-sm sm:text-base text-muted-foreground leading-relaxed max-w-lg mx-auto">
            {t.home.spotlight.subtitle}
          </p>
        </div>

        {/* Crisp Centered Pill Filter Row (Matches Pinterest visual balance + View More action) */}
        <div
          className="flex flex-wrap items-center justify-center gap-2 pt-1"
          role="tablist"
          aria-label={t.common.category}
        >
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            const count =
              cat === "all"
                ? complaints.length
                : complaints.filter((c) => c.category === cat).length;
            const label =
              cat === "all"
                ? `${t.home.spotlight.allSignals} (${count})`
                : `${t.categoryLabels[cat as ComplaintCategory] || cat}`;

            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSelectCategory(cat)}
                className={`px-4 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer ${
                  active
                    ? "bg-foreground text-background border-foreground shadow-xs"
                    : "bg-card text-foreground/80 border-border hover:border-foreground/45 hover:text-foreground"
                }`}
              >
                {label}
              </button>
            );
          })}

          <Link
            href="/citizen"
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold border border-foreground/25 bg-card hover:bg-muted text-foreground transition-colors"
          >
            <span>
              {t.home.spotlight.viewFeed} ({complaints.length})
            </span>
            <CivicArrowRightGlyph className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Overlapping 5-Card Layered Fanned Coverflow Stage */}
      <div
        className="relative max-w-[1440px] mx-auto px-4"
        onMouseEnter={() => setIsHoveringOrFocused(true)}
        onMouseLeave={() => setIsHoveringOrFocused(false)}
        onFocusCapture={() => setIsHoveringOrFocused(true)}
        onBlurCapture={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            setIsHoveringOrFocused(false);
          }
        }}
        onKeyDown={handleKeyDown}
        role="region"
        aria-roledescription="carousel"
        aria-label={t.home.spotlight.titleStart}
      >
        <div className="relative w-full h-[450px] sm:h-[490px] lg:h-[515px] flex items-center justify-center overflow-hidden">
          {filteredComplaints.map((complaint, idx) => {
            const diff = getSignedCircularOffset(idx, activeIdx, totalSlides);
            const absDiff = Math.abs(diff);

            const isVisibleLayer =
              diff === 0 ||
              (absDiff === 1 && showInnerWings) ||
              (absDiff === 2 && showOuterWings && totalSlides >= 5);

            if (!isVisibleLayer && absDiff > 2) return null;

            const id = complaint.id || complaint.title;
            const uploadedImg = complaint.imageURLs?.[0];
            const hasRealPhoto = Boolean(uploadedImg && !brokenUrls[id]);
            const isRemote = hasRealPhoto && uploadedImg!.startsWith("http");

            const marker = getJanVoiceMarkerStyle(
              complaint.priorityScore,
              complaint.status
            );
            const categoryLabel =
              t.categoryLabels[complaint.category as ComplaintCategory] ||
              complaint.category;
            const statusLabel =
              t.statusLabels[complaint.status] ||
              complaint.status.replace("_", " ");
            const locationText = formatGeneralLocation(
              complaint.location?.address,
              complaint.location?.ward,
              t.common.ward
            );
            const formattedDate = isMounted
              ? formatEditorialDate(
                  complaint.createdAt,
                  t.home.spotlight.justNow
                )
              : "";
            const isResolved = complaint.status === "resolved";
            const isSample = isDemoMode() || id.startsWith("demo-");

            let xPx = 0;
            let scale = 1;
            let zIndex = 30;
            let opacity = 1;
            let pointerEvents: "auto" | "none" = "auto";

            if (diff === 0) {
              xPx = 0;
              scale = 1;
              zIndex = 30;
              opacity = 1;
            } else if (absDiff === 1) {
              xPx = diff * xStepInner;
              scale = 0.84;
              zIndex = 20;
              opacity = showInnerWings ? 0.96 : 0;
              pointerEvents = showInnerWings ? "auto" : "none";
            } else if (absDiff === 2 && showOuterWings && totalSlides >= 5) {
              xPx = diff * (xStepOuter / 2);
              scale = 0.69;
              zIndex = 10;
              opacity = 0.9;
            } else {
              xPx = diff * xStepOuter;
              scale = 0.56;
              zIndex = 5;
              opacity = 0;
              pointerEvents = "none";
            }

            const isCentered = diff === 0;

            return (
              <motion.div
                key={`${id}-${idx}`}
                initial={false}
                animate={{
                  x: xPx,
                  y: isCentered ? 0 : absDiff === 1 ? 8 : 14,
                  scale,
                  opacity,
                }}
                transition={{
                  type: "spring",
                  stiffness: 290,
                  damping: 30,
                  mass: 0.85,
                }}
                style={{ zIndex, pointerEvents }}
                drag={isCentered && totalSlides > 1 ? "x" : false}
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.22}
                onDragEnd={isCentered ? handleDragEnd : undefined}
                onClick={() => {
                  if (!isCentered) {
                    setRawIndex(idx);
                  }
                }}
                className={`absolute w-[290px] sm:w-[335px] lg:w-[368px] h-[410px] sm:h-[452px] lg:h-[476px] rounded-[24px] overflow-hidden border transition-shadow duration-500 ${
                  isCentered
                    ? "border-white/20 shadow-[0_30px_70px_-16px_rgba(15,23,42,0.45)] cursor-grab active:cursor-grabbing"
                    : "border-white/15 shadow-[0_18px_42px_-14px_rgba(15,23,42,0.3)] cursor-pointer"
                }`}
              >
                {/* Authentic Citizen Photo or Restrained Architectural Category Backing */}
                {hasRealPhoto ? (
                  <Image
                    src={uploadedImg!}
                    alt={complaint.title}
                    fill
                    unoptimized={isRemote}
                    sizes="(max-width: 640px) 290px, 370px"
                    onError={() => {
                      setBrokenUrls((prev) => ({ ...prev, [id]: true }));
                    }}
                    className="object-cover select-none pointer-events-none"
                  />
                ) : (
                  <CivicCardGraphic
                    category={complaint.category as ComplaintCategory}
                    markerColor={marker.bg}
                    ward={complaint.location?.ward}
                  />
                )}

                {/* Dimming veil subtly separates background wing cards from featured center */}
                {!isCentered && (
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-slate-950/30 transition-opacity duration-300 hover:bg-slate-950/15"
                  />
                )}

                {/* Deep Atmospheric Readability Gradient */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background:
                      "linear-gradient(180deg, rgba(7,11,22,0.52) 0%, rgba(7,11,22,0.06) 36%, rgba(7,11,22,0.58) 64%, rgba(7,11,22,0.94) 100%)",
                  }}
                />

                {/* Card Foreground Overlay Typography */}
                <div className="relative z-10 h-full p-5 sm:p-6 flex flex-col justify-between text-white">
                  {/* Top Meta Row */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="inline-flex items-center gap-2 rounded-full bg-black/45 backdrop-blur-md border border-white/15 px-3 py-1">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: marker.bg }}
                        aria-hidden="true"
                      />
                      <span className="font-mono text-[10px] uppercase tracking-[0.15em] text-white/95">
                        {categoryLabel}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {Number(complaint.priorityScore) > 0 && (
                        <span className="font-mono text-[10px] font-semibold px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-md border border-white/15 tabular-nums">
                          {complaint.priorityScore}
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center gap-1 font-mono text-[10px] font-medium px-2.5 py-1 rounded-full border backdrop-blur-md ${getStatusPillTone(
                          complaint.status
                        )}`}
                      >
                        {isResolved && <CivicVerifiedSeal className="w-3 h-3" />}
                        <span>{statusLabel}</span>
                      </span>
                    </div>
                  </div>

                  {/* Bottom Narrative & Inspection Trigger */}
                  <div className="space-y-3.5">
                    {isSample && (
                      <span className="inline-block font-mono text-[9px] uppercase tracking-[0.18em] text-white/70">
                        {t.home.spotlight.sampleLabel}
                      </span>
                    )}

                    <h3
                      className={`font-semibold tracking-[-0.02em] leading-[1.2] text-white drop-shadow-sm ${
                        isCentered
                          ? "text-xl sm:text-2xl line-clamp-3"
                          : "text-base sm:text-lg line-clamp-2"
                      }`}
                    >
                      {complaint.title}
                    </h3>

                    {isCentered && (
                      <p className="text-xs sm:text-[13px] text-white/80 leading-relaxed line-clamp-2">
                        {complaint.description}
                      </p>
                    )}

                    <div className="pt-3 border-t border-white/15 flex items-center justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-1.5 text-[11px] font-medium text-white/90">
                          <CivicPinGlyph className="w-3.5 h-3.5 shrink-0 text-blue-400" />
                          <span className="truncate">{locationText}</span>
                        </div>
                        {formattedDate && (
                          <div className="font-mono text-[10px] text-white/65 pl-5">
                            {formattedDate}
                          </div>
                        )}
                      </div>

                      {isCentered && (
                        <Link
                          href={`/citizen?issue=${encodeURIComponent(id)}`}
                          onClick={(e) => e.stopPropagation()}
                          aria-label={`${t.home.spotlight.inspectReport}: ${complaint.title}`}
                          className="shrink-0 w-9 h-9 rounded-full bg-white text-slate-950 hover:bg-blue-500 hover:text-white flex items-center justify-center shadow-md transition-colors"
                        >
                          <CivicArrowRightGlyph className="w-4 h-4" />
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* Centered Circular Controls (Directly matching Pinterest arrow placement beneath center frame) */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={stepPrev}
            aria-label={t.home.spotlight.prevTrack}
            className="w-10 h-10 rounded-full border border-border bg-card hover:bg-muted text-foreground flex items-center justify-center shadow-xs transition-colors cursor-pointer"
          >
            <CivicChevronLeftGlyph className="w-4 h-4" />
          </button>

          <span className="font-mono text-xs text-muted-foreground tabular-nums px-1.5">
            <strong className="text-foreground font-semibold">{activeIdx + 1}</strong>{" "}
            {t.home.spotlight.slideOfLabel} {totalSlides}
          </span>

          <button
            type="button"
            onClick={stepNext}
            aria-label={t.home.spotlight.nextTrack}
            className="w-10 h-10 rounded-full border border-border bg-card hover:bg-muted text-foreground flex items-center justify-center shadow-xs transition-colors cursor-pointer"
          >
            <CivicChevronRightGlyph className="w-4 h-4" />
          </button>

          {!prefersReducedMotion && totalSlides > 1 && (
            <button
              type="button"
              onClick={() => setIsAutoPaused((p) => !p)}
              aria-pressed={isAutoPaused}
              aria-label={
                isAutoPaused
                  ? t.home.spotlight.resumeStream
                  : t.home.spotlight.pauseStream
              }
              className="ml-1 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-border bg-card hover:bg-muted text-xs font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              {isAutoPaused ? (
                <CivicPlayGlyph className="w-3.5 h-3.5 text-blue-600" />
              ) : (
                <CivicPauseGlyph className="w-3.5 h-3.5 text-blue-600" />
              )}
              <span>
                {isAutoPaused
                  ? t.home.spotlight.resumeStream
                  : t.home.spotlight.pauseStream}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
