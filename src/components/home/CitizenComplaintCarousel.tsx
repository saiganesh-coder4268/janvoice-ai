"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from "react";
import Image from "next/image";
import Link from "next/link";
import { motion, useScroll, useTransform, type PanInfo } from "framer-motion";
import { Complaint, ComplaintCategory, ComplaintStatus } from "@/types";
import { useI18n } from "@/lib/i18n/I18nContext";
import { getJanVoiceMarkerStyle } from "./LiveHeroMap";
import { curateHomepageComplaints } from "./complaintPresentation";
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

function formatEditorialDate(raw: unknown): string | null {
  const ms = extractCreatedAtMs(raw);
  if (!ms) return null;
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
    }).format(new Date(ms));
  } catch {
    return null;
  }
}

function getStatusDotTone(status: ComplaintStatus): string {
  switch (status) {
    case "resolved":
      return "bg-emerald-400";
    case "assigned":
      return "bg-indigo-400";
    case "under_review":
      return "bg-blue-400";
    default:
      return "bg-amber-400";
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
  const carouselRootRef = useRef<HTMLDivElement>(null);

  const isMobileScrollMotion = isMounted && viewportWidth < 1024 && !prefersReducedMotion;
  const { scrollYProgress: band2ScrollProgress } = useScroll({
    target: carouselRootRef,
    offset: ["start end", "center center"],
  });
  const mobHeaderY = useTransform(band2ScrollProgress, [0, 1], [24, 0]);
  const mobStageY = useTransform(band2ScrollProgress, [0, 1], [42, 0]);
  const mobStageScale = useTransform(band2ScrollProgress, [0, 1], [0.92, 1]);
  const mobStageOpacity = useTransform(band2ScrollProgress, [0, 0.35], [0.55, 1]);

  useEffect(() => {
    const id = requestAnimationFrame(() => setIsMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const curatedAll = useMemo(
    () => curateHomepageComplaints(complaints, "all", t.common.ward, brokenUrls),
    [complaints, t.common.ward, brokenUrls]
  );

  const categories = useMemo(() => {
    const present = new Set(curatedAll.map((item) => item.complaint.category));
    const ordered = ORDERED_PRIORITY_CATEGORIES.filter((cat) => present.has(cat));
    return ["all", ...ordered];
  }, [curatedAll]);

  const filteredSlides = useMemo(() => {
    if (selectedCategory === "all") return curatedAll;
    return curateHomepageComplaints(complaints, selectedCategory, t.common.ward, brokenUrls);
  }, [curatedAll, complaints, selectedCategory, t.common.ward, brokenUrls]);

  const totalSlides = filteredSlides.length;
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

  useEffect(() => {
    if (
      prefersReducedMotion ||
      isAutoPaused ||
      isHoveringOrFocused ||
      totalSlides <= 1
    ) {
      return;
    }
    const timer = window.setInterval(stepNext, 4200);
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

  const showOuterWings = viewportWidth >= 768 && totalSlides >= 5;
  const showInnerWings = totalSlides >= 2;
  const xStepInner =
    viewportWidth >= 1280
      ? 236
      : viewportWidth >= 768
      ? 182
      : viewportWidth >= 640
      ? 148
      : Math.round(Math.min(264, Math.max(232, viewportWidth * 0.62)));
  const xStepOuter = viewportWidth >= 1280 ? 410 : 324;

  return (
    <div ref={carouselRootRef} className="space-y-9 sm:space-y-11">
      {/* Editorial Section Heading & Controlled Category Filters */}
      <motion.div
        style={isMobileScrollMotion ? { y: mobHeaderY } : undefined}
        className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 text-center space-y-5"
      >
        <div className="space-y-3 max-w-2xl mx-auto">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            {t.home.spotlight.eyebrow}
          </p>

          <h2 className="text-3xl sm:text-5xl lg:text-[52px] font-semibold tracking-[-0.032em] leading-[1.06] text-foreground">
            {t.home.spotlight.titleStart}{" "}
            <span className="font-editorial italic font-normal text-blue-600 dark:text-blue-400">
              {t.home.spotlight.titleEmphasis}
            </span>
          </h2>

          <p className="text-sm sm:text-base text-muted-foreground leading-relaxed max-w-lg mx-auto">
            {t.home.spotlight.subtitle}
          </p>
        </div>

        {/* Category Filter Tabs + Citizen Feed Link */}
        <div
          className="flex flex-nowrap sm:flex-wrap items-center justify-start sm:justify-center gap-2 pt-1 overflow-x-auto sm:overflow-visible -mx-5 px-5 sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
          role="tablist"
          aria-label={t.common.category}
        >
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            const label =
              cat === "all"
                ? `${t.home.spotlight.allSignals} (${
                    curatedAll.length === complaints.length
                      ? curatedAll.length
                      : `${curatedAll.length} / ${complaints.length}`
                  })`
                : `${t.categoryLabels[cat as ComplaintCategory] || cat}`;

            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSelectCategory(cat)}
                className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? "bg-foreground text-background border-foreground"
                    : "bg-card text-foreground/80 border-border hover:border-foreground/45 hover:text-foreground"
                }`}
              >
                {label}
              </button>
            );
          })}

          <Link
            href="/citizen"
            className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border border-blue-600/30 bg-blue-600/8 text-blue-700 dark:text-blue-400 hover:bg-blue-600/15 transition-colors whitespace-nowrap"
          >
            <span>{t.home.spotlight.viewFeed}</span>
            <CivicArrowRightGlyph className="w-3.5 h-3.5" />
          </Link>
        </div>
      </motion.div>

      {/* Photography-Led Coverflow Showcase */}
      <motion.div
        style={
          isMobileScrollMotion
            ? { y: mobStageY, scale: mobStageScale, opacity: mobStageOpacity }
            : undefined
        }
        className="relative max-w-[1440px] mx-auto px-0 sm:px-4"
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
        <div className="relative w-full h-[402px] sm:h-[472px] lg:h-[498px] flex items-center justify-center overflow-hidden">
          {filteredSlides.map((slide, idx) => {
            const { complaint, id, cleanTitle, cleanLocality, media } = slide;
            const diff = getSignedCircularOffset(idx, activeIdx, totalSlides);
            const absDiff = Math.abs(diff);

            const isVisibleLayer =
              diff === 0 ||
              (absDiff === 1 && showInnerWings) ||
              (absDiff === 2 && showOuterWings && totalSlides >= 5);

            if (!isVisibleLayer && absDiff > 2) return null;

            const marker = getJanVoiceMarkerStyle(
              complaint.priorityScore,
              complaint.status
            );
            const categoryLabel =
              t.categoryLabels[complaint.category as ComplaintCategory] ||
              complaint.category;
            const statusLabel =
              t.statusLabels[complaint.status] ||
              String(complaint.status || "").replace("_", " ");
            const formattedDate = isMounted
              ? formatEditorialDate(complaint.createdAt)
              : null;
            const isResolved = complaint.status === "resolved";
            const evidenceBadge = media.isCitizenSubmitted
              ? t.home.spotlight.citizenEvidenceBadge
              : t.home.spotlight.categoryImageBadge;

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
              scale = viewportWidth < 640 ? 0.88 : 0.85;
              zIndex = 20;
              opacity = showInnerWings ? (viewportWidth < 640 ? 0.72 : 0.94) : 0;
              pointerEvents = showInnerWings ? "auto" : "none";
            } else if (absDiff === 2 && showOuterWings && totalSlides >= 5) {
              xPx = diff * (xStepOuter / 2);
              scale = 0.72;
              zIndex = 10;
              opacity = 0.82;
            } else {
              xPx = diff * xStepOuter;
              scale = 0.6;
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
                  y: isCentered ? 0 : absDiff === 1 ? 8 : 16,
                  scale,
                  opacity,
                }}
                transition={{
                  type: "spring",
                  stiffness: 280,
                  damping: 32,
                  mass: 0.9,
                }}
                style={{ zIndex, pointerEvents }}
                drag={isCentered && totalSlides > 1 ? "x" : false}
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.18}
                onDragEnd={isCentered ? handleDragEnd : undefined}
                onClick={() => {
                  if (!isCentered) {
                    setRawIndex(idx);
                  }
                }}
                className={`absolute w-[274px] sm:w-[336px] lg:w-[372px] h-[372px] sm:h-[440px] lg:h-[464px] rounded-2xl overflow-hidden border transition-shadow duration-300 bg-neutral-900 ${
                  isCentered
                    ? "border-black/15 dark:border-white/20 shadow-[0_26px_60px_-18px_rgba(0,0,0,0.48)] cursor-grab active:cursor-grabbing"
                    : "border-black/10 dark:border-white/10 shadow-[0_14px_34px_-14px_rgba(0,0,0,0.3)] cursor-pointer"
                }`}
              >
                {/* Dominant Documentary Photograph */}
                <Image
                  src={media.src}
                  alt={cleanTitle}
                  fill
                  loading={isCentered ? "eager" : "lazy"}
                  decoding="async"
                  unoptimized={media.isRemote}
                  sizes="(max-width: 640px) 290px, 372px"
                  onError={() => {
                    if (media.isCitizenSubmitted) {
                      setBrokenUrls((prev) => ({ ...prev, [id]: true }));
                    }
                  }}
                  className="object-cover select-none pointer-events-none"
                />

                {/* Subtle separation tint on background wings so active card leads visually */}
                {!isCentered && (
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-black/28 transition-opacity duration-300 hover:bg-black/12"
                  />
                )}

                {/* Controlled Lower Scrim & Delicate Top Contrast Edge */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background:
                      "linear-gradient(180deg, rgba(8,12,20,0.42) 0%, rgba(8,12,20,0.0) 26%, rgba(8,12,20,0.18) 54%, rgba(8,12,20,0.88) 100%)",
                  }}
                />

                {/* Minimal Card Composition: Photograph + Category + Evidence Transparency + Title + Locality */}
                <div className="relative z-10 h-full p-5 flex flex-col justify-between text-white">
                  {/* Top Row: Category Label & Honest Source Transparency Label */}
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-black/72 border border-white/15 px-2.5 py-1 text-[11px] font-medium text-white/95">
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: marker.bg }}
                        aria-hidden="true"
                      />
                      <span>{categoryLabel}</span>
                    </span>

                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-medium border ${
                        media.isCitizenSubmitted
                          ? "bg-blue-950/85 text-blue-100 border-blue-400/30"
                          : "bg-black/68 text-white/82 border-white/15"
                      }`}
                    >
                      {evidenceBadge}
                    </span>
                  </div>

                  {/* Bottom Narrative: Status + Concise Title + Genuine Locality */}
                  <div className="space-y-2.5">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-white/85">
                      {isResolved ? (
                        <CivicVerifiedSeal className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : (
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${getStatusDotTone(
                            complaint.status
                          )}`}
                          aria-hidden="true"
                        />
                      )}
                      <span>{statusLabel}</span>
                      {formattedDate && (
                        <>
                          <span aria-hidden="true" className="text-white/40">
                            ·
                          </span>
                          <span className="text-white/65">{formattedDate}</span>
                        </>
                      )}
                    </div>

                    <h3
                      className={`font-semibold tracking-[-0.02em] leading-[1.22] text-white ${
                        isCentered
                          ? "text-lg sm:text-[21px] line-clamp-2"
                          : "text-base line-clamp-2"
                      }`}
                    >
                      {cleanTitle}
                    </h3>

                    {(cleanLocality || isCentered) && (
                      <div className="pt-2 border-t border-white/12 flex items-center justify-between gap-2 min-h-[30px]">
                        {cleanLocality ? (
                          <div className="min-w-0 flex items-center gap-1.5 text-xs text-white/82">
                            <CivicPinGlyph className="w-3.5 h-3.5 shrink-0 text-blue-400" />
                            <span className="truncate">{cleanLocality}</span>
                          </div>
                        ) : (
                          <span />
                        )}

                        {isCentered && (
                          <Link
                            href={`/citizen?issue=${encodeURIComponent(id)}`}
                            onClick={(e) => e.stopPropagation()}
                            aria-label={`${t.home.spotlight.inspectReport}: ${cleanTitle}`}
                            className="shrink-0 w-8 h-8 rounded-full bg-white/95 text-slate-950 hover:bg-blue-600 hover:text-white flex items-center justify-center transition-colors"
                          >
                            <CivicArrowRightGlyph className="w-3.5 h-3.5" />
                          </Link>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* Restrained Carousel Navigation Controls */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={stepPrev}
            aria-label={t.home.spotlight.prevTrack}
            className="w-9 h-9 rounded-full border border-border bg-card hover:bg-muted text-foreground flex items-center justify-center transition-colors cursor-pointer"
          >
            <CivicChevronLeftGlyph className="w-4 h-4" />
          </button>

          <span className="text-xs font-medium text-muted-foreground tabular-nums px-1.5">
            <strong className="text-foreground font-semibold">{activeIdx + 1}</strong>{" "}
            {t.home.spotlight.slideOfLabel} {totalSlides}
          </span>

          <button
            type="button"
            onClick={stepNext}
            aria-label={t.home.spotlight.nextTrack}
            className="w-9 h-9 rounded-full border border-border bg-card hover:bg-muted text-foreground flex items-center justify-center transition-colors cursor-pointer"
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
                <CivicPlayGlyph className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              ) : (
                <CivicPauseGlyph className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              )}
              <span>
                {isAutoPaused
                  ? t.home.spotlight.resumeStream
                  : t.home.spotlight.pauseStream}
              </span>
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
}
