"use client";

import { useEffect, useRef, useState, MouseEvent as ReactMouseEvent, TouchEvent as ReactTouchEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, CheckCircle2, MoveHorizontal } from "lucide-react";
import { useI18n } from "@/lib/i18n/I18nContext";

const CASE_IMAGES: Record<string, { before: string; after: string }> = {
  "pothole-road": {
    before: "/before-pothole.jpg",
    after: "/after-pothole.jpg",
  },
  "market-sanitation": {
    before: "/before-garbage.jpg",
    after: "/after-garbage.jpg",
  },
};

export function BeforeAfterEvidence() {
  const { t } = useI18n();
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [sliderPosition, setSliderPosition] = useState(52);
  const [isDragging, setIsDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const cases = t.home.proof.cases;
  const activeCase = cases[selectedIdx] || cases[0];
  const images = CASE_IMAGES[activeCase.id] || CASE_IMAGES["pothole-road"];

  const updatePosition = (clientX: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(clientX - rect.left, rect.width));
    setSliderPosition(Math.round((x / rect.width) * 100));
  };

  const handleMouseMove = (e: ReactMouseEvent) => {
    if (!isDragging) return;
    updatePosition(e.clientX);
  };

  const handleTouchMove = (e: ReactTouchEvent) => {
    if (!isDragging) return;
    updatePosition(e.touches[0].clientX);
  };

  useEffect(() => {
    const stop = () => setIsDragging(false);
    window.addEventListener("mouseup", stop);
    window.addEventListener("touchend", stop);
    return () => {
      window.removeEventListener("mouseup", stop);
      window.removeEventListener("touchend", stop);
    };
  }, []);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-center">
      {/* Left: Editorial Narrative & Hairline Case Switcher */}
      <div className="lg:col-span-5 space-y-7">
        <div className="space-y-3">
          <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
            <span className="h-1.5 w-1.5 bg-blue-600 inline-block" />
            <span>{t.home.proof.eyebrow}</span>
          </div>
          <h2 className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] leading-[1.08] text-foreground">
            {t.home.proof.titleStart}{" "}
            <span className="font-editorial italic font-normal text-foreground">
              {t.home.proof.titleEmphasis}
            </span>
          </h2>
          <p className="text-sm sm:text-base text-foreground/75 leading-relaxed">
            {t.home.proof.subtitle}
          </p>
        </div>

        {/* Clean Border-Separated Case Switcher */}
        <div className="divide-y divide-border border-y border-border">
          {cases.map((item, idx) => {
            const active = idx === selectedIdx;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSelectedIdx(idx);
                  setSliderPosition(52);
                }}
                className={`w-full text-left py-4 pl-3 pr-1 border-l-2 transition-colors cursor-pointer ${
                  active ? "border-blue-600 opacity-100" : "border-transparent opacity-60 hover:opacity-90"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-foreground">{item.title}</span>
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {item.confidence}
                    {t.home.proof.verifiedSuffix}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mt-1">{item.summary}</p>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between">
          <span className="font-mono text-xs text-muted-foreground">{activeCase.ward}</span>
          <Link
            href="/gallery"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:underline"
          >
            <span>{t.home.proof.openGallery}</span>
            <ArrowUpRight className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {/* Right: Sharp Architectural Field Photography Comparison */}
      <div className="lg:col-span-7">
        <div
          ref={containerRef}
          role="slider"
          tabIndex={0}
          aria-label={t.home.proof.dragHint}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={sliderPosition}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") setSliderPosition((p) => Math.max(0, p - 5));
            if (e.key === "ArrowRight") setSliderPosition((p) => Math.min(100, p + 5));
          }}
          onMouseDown={(e) => {
            setIsDragging(true);
            updatePosition(e.clientX);
          }}
          onTouchStart={(e) => {
            setIsDragging(true);
            updatePosition(e.touches[0].clientX);
          }}
          onMouseMove={handleMouseMove}
          onTouchMove={handleTouchMove}
          className="relative w-full aspect-[16/10] rounded-md overflow-hidden border border-border cursor-ew-resize select-none group bg-muted"
        >
          <Image
            src={images.after}
            alt={`${activeCase.title} — ${t.home.proof.afterLabel}`}
            fill
            className="object-cover"
            draggable={false}
            sizes="(max-width: 1024px) 100vw, 58vw"
          />
          <div className="absolute bottom-3 right-3 z-10 bg-black/80 text-white px-2.5 py-1 rounded-sm border border-white/15 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: "#00FF40" }} />
            <span className="font-mono text-[10px] uppercase tracking-widest">
              {t.home.proof.afterLabel}
            </span>
          </div>

          <div
            className="absolute inset-0 pointer-events-none"
            style={{ clipPath: `polygon(0 0, ${sliderPosition}% 0, ${sliderPosition}% 100%, 0 100%)` }}
          >
            <Image
              src={images.before}
              alt={`${activeCase.title} — ${t.home.proof.beforeLabel}`}
              fill
              className="object-cover"
              draggable={false}
              sizes="(max-width: 1024px) 100vw, 58vw"
            />
            <div className="absolute bottom-3 left-3 z-10 bg-black/80 text-white px-2.5 py-1 rounded-sm border border-white/15 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: "#FF003C" }} />
              <span className="font-mono text-[10px] uppercase tracking-widest">
                {t.home.proof.beforeLabel}
              </span>
            </div>
          </div>

          <div
            className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_12px_rgba(0,0,0,0.65)] z-20 pointer-events-none"
            style={{ left: `${sliderPosition}%`, transform: "translateX(-50%)" }}
          >
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-9 h-9 rounded-sm bg-card border border-border shadow-md flex items-center justify-center text-foreground">
              <MoveHorizontal className="w-4 h-4" />
            </div>
          </div>
        </div>
        <p className="mt-2.5 text-right font-mono text-[11px] text-muted-foreground tabular-nums">
          {t.home.proof.dragHint} ({sliderPosition}%)
        </p>
      </div>
    </div>
  );
}
