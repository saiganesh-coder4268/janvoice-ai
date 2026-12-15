"use client";

import {
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type TouchEvent as ReactTouchEvent,
} from "react";
import Image from "next/image";
import Link from "next/link";
import TopBar from "@/components/layout/TopBar";
import { MoveHorizontal } from "lucide-react";
import { useI18n } from "@/lib/i18n/I18nContext";
import { useLiveComplaints } from "@/lib/hooks/useLiveComplaints";
import { isDemoMode } from "@/lib/demo/demoData";
import {
  CivicArrowRightGlyph,
  CivicCategoryArtwork,
  CivicGalleryGlyph,
  CivicPinGlyph,
  CivicReportGlyph,
  CivicVerifiedSeal,
} from "@/components/icons/CivicIcons";
import type { ComplaintCategory } from "@/types";

interface ResolutionCaseCardProps {
  title: string;
  summary: string;
  before: string;
  after: string;
  ward: string;
  category: ComplaintCategory;
  beforeLabel: string;
  afterLabel: string;
  verifiedLabel: string;
  wardLabel: string;
  dragHint: string;
}

function InteractiveResolutionPair({
  title,
  summary,
  before,
  after,
  ward,
  category,
  beforeLabel,
  afterLabel,
  verifiedLabel,
  wardLabel,
  dragHint,
}: ResolutionCaseCardProps) {
  const [sliderPos, setSliderPos] = useState(52);
  const [dragging, setDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stop = () => setDragging(false);
    window.addEventListener("mouseup", stop);
    window.addEventListener("touchend", stop);
    return () => {
      window.removeEventListener("mouseup", stop);
      window.removeEventListener("touchend", stop);
    };
  }, []);

  const updatePos = (clientX: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(clientX - rect.left, rect.width));
    setSliderPos(Math.round((x / Math.max(1, rect.width)) * 100));
  };

  const handleMouseMove = (e: ReactMouseEvent) => {
    if (dragging) updatePos(e.clientX);
  };

  const handleTouchMove = (e: ReactTouchEvent) => {
    if (dragging && e.touches[0]) updatePos(e.touches[0].clientX);
  };

  return (
    <article className="bg-card rounded-[24px] border border-border shadow-[0_20px_50px_-24px_rgba(15,23,42,0.12)] dark:shadow-[0_24px_56px_-24px_rgba(0,0,0,0.65)] overflow-hidden flex flex-col">
      <div className="p-6 sm:p-7 border-b border-border/80 flex items-start justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <span className="w-11 h-11 rounded-2xl border border-border bg-muted/45 flex items-center justify-center shrink-0 text-blue-600 dark:text-blue-400">
            <CivicCategoryArtwork category={category} className="w-6 h-6" />
          </span>
          <div className="space-y-1 min-w-0">
            <h2 className="text-lg sm:text-xl font-semibold tracking-tight text-foreground">
              {title}
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed line-clamp-2">
              {summary}
            </p>
            <div className="inline-flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground pt-1">
              <CivicPinGlyph className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>
                {wardLabel} {ward}
              </span>
            </div>
          </div>
        </div>

        <div className="inline-flex items-center gap-1.5 bg-emerald-500/12 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 px-3 py-1 rounded-full text-xs font-mono font-semibold shrink-0">
          <CivicVerifiedSeal className="w-3.5 h-3.5" />
          <span>{verifiedLabel}</span>
        </div>
      </div>

      <div className="p-4 sm:p-6 bg-muted/20 space-y-2.5">
        <div
          ref={containerRef}
          role="slider"
          tabIndex={0}
          aria-label={dragHint}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={sliderPos}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") setSliderPos((p) => Math.max(0, p - 5));
            if (e.key === "ArrowRight") setSliderPos((p) => Math.min(100, p + 5));
          }}
          onMouseDown={(e) => {
            setDragging(true);
            updatePos(e.clientX);
          }}
          onTouchStart={(e) => {
            if (!e.touches[0]) return;
            setDragging(true);
            updatePos(e.touches[0].clientX);
          }}
          onMouseMove={handleMouseMove}
          onTouchMove={handleTouchMove}
          className="relative w-full aspect-[16/10] rounded-2xl overflow-hidden border border-border cursor-ew-resize select-none bg-muted"
        >
          <Image
            src={after}
            alt={`${title} — ${afterLabel}`}
            fill
            className="object-cover"
            draggable={false}
            sizes="(max-width: 1024px) 100vw, 560px"
          />
          <div className="absolute bottom-3 right-3 z-10 bg-black/80 text-white px-2.5 py-1 rounded-md border border-white/15 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span className="font-mono text-[10px] uppercase tracking-wider">{afterLabel}</span>
          </div>

          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              clipPath: `polygon(0 0, ${sliderPos}% 0, ${sliderPos}% 100%, 0 100%)`,
            }}
          >
            <Image
              src={before}
              alt={`${title} — ${beforeLabel}`}
              fill
              className="object-cover"
              draggable={false}
              sizes="(max-width: 1024px) 100vw, 560px"
            />
            <div className="absolute bottom-3 left-3 z-10 bg-black/80 text-white px-2.5 py-1 rounded-md border border-white/15 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-rose-500" />
              <span className="font-mono text-[10px] uppercase tracking-wider">{beforeLabel}</span>
            </div>
          </div>

          <div
            className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_12px_rgba(0,0,0,0.65)] z-20 pointer-events-none"
            style={{ left: `${sliderPos}%`, transform: "translateX(-50%)" }}
          >
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-card border border-border shadow-md flex items-center justify-center text-foreground">
              <MoveHorizontal className="w-3.5 h-3.5" />
            </div>
          </div>
        </div>

        <p className="text-right font-mono text-[11px] text-muted-foreground tabular-nums">
          {dragHint} ({sliderPos}%)
        </p>
      </div>
    </article>
  );
}

export default function GalleryPage() {
  const { t } = useI18n();
  const { complaints, source, loading } = useLiveComplaints();

  const livePairedResolutions = complaints
    .filter(
      (c) =>
        c.status === "resolved" &&
        Boolean(c.imageURLs?.[0]) &&
        Boolean(c.resolvedImageURLs?.[0])
    )
    .map((c, idx) => ({
      id: c.id || `resolved-${idx}`,
      category: c.category,
      title: c.title,
      summary: c.description,
      before: c.imageURLs[0],
      after: c.resolvedImageURLs![0],
      ward: c.location?.ward || "—",
    }));

  const showDemoPairs = isDemoMode() && source === "demo" && livePairedResolutions.length === 0;
  const verifiedResolutions = showDemoPairs
    ? [
        {
          id: "demo-1",
          category: "roads" as ComplaintCategory,
          title: t.home.proof.cases[0]?.title || "Arterial Road Resurfacing",
          summary:
            t.home.proof.cases[0]?.summary ||
            "Illustrative before/after comparison for Demo Mode preview.",
          before: "/before-pothole.jpg",
          after: "/after-pothole.jpg",
          ward: "2 · Demo Corridor",
        },
        {
          id: "demo-2",
          category: "sanitation" as ComplaintCategory,
          title: t.home.proof.cases[1]?.title || "Market Street Waste Clearance",
          summary:
            t.home.proof.cases[1]?.summary ||
            "Illustrative before/after comparison for Demo Mode preview.",
          before: "/before-garbage.jpg",
          after: "/after-garbage.jpg",
          ward: "1 · Demo Corridor",
        },
      ]
    : livePairedResolutions;

  return (
    <div className="flex flex-col min-h-screen bg-background text-foreground">
      <TopBar />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-5 sm:px-8 lg:px-12 pt-8 pb-28 sm:py-12 lg:py-16 space-y-10 sm:space-y-12">
        {/* Editorial Header Unified with Homepage */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end border-b border-border/80 pb-8">
          <div className="lg:col-span-7 space-y-3">
            <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
              <CivicGalleryGlyph className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>{t.home.proof.eyebrow}</span>
            </div>
            <h1 className="text-3xl sm:text-5xl font-semibold tracking-[-0.03em] leading-[1.06] text-foreground">
              {t.gallery.title}
            </h1>
            <p className="text-base sm:text-lg text-muted-foreground leading-relaxed max-w-2xl">
              {t.gallery.subtitle}
            </p>
          </div>

          <div className="lg:col-span-5 flex flex-wrap lg:justify-end gap-3">
            <Link
              href="/citizen/new"
              className="inline-flex items-center gap-2 px-4.5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-xs transition-colors"
            >
              <CivicReportGlyph className="w-4 h-4" />
              <span>{t.home.hero.ctaReport}</span>
              <CivicArrowRightGlyph className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Interactive Before & After Verification Cases */}
        {loading ? (
          <div className="flex justify-center py-16">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
          </div>
        ) : verifiedResolutions.length > 0 ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {verifiedResolutions.map((res) => (
              <InteractiveResolutionPair
                key={res.id}
                title={res.title}
                summary={res.summary}
                before={res.before}
                after={res.after}
                ward={res.ward}
                category={res.category}
                beforeLabel={t.gallery.before}
                afterLabel={t.gallery.after}
                verifiedLabel={t.gallery.verified}
                wardLabel={t.common.ward}
                dragHint={t.home.proof.dragHint}
              />
            ))}
          </div>
        ) : (
          <div className="bg-card rounded-2xl border border-border border-dashed p-12 text-center space-y-3">
            <CivicGalleryGlyph className="w-8 h-8 mx-auto text-muted-foreground/70" />
            <h2 className="text-lg font-semibold text-foreground">
              No verified before/after photo pairs yet
            </h2>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              Completed civic complaints with both citizen-submitted problem photos and official post-repair photographs will appear here automatically.
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
