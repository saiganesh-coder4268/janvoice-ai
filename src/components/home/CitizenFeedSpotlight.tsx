"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { ArrowUpRight, MapPin } from "lucide-react";
import { Complaint, ComplaintCategory } from "@/types";
import { useI18n } from "@/lib/i18n/I18nContext";
import { ComplaintTranslator } from "@/components/i18n/ComplaintTranslator";
import { CategorySymbol } from "./CivicSignalAssets";
import { getJanVoiceMarkerStyle } from "./LiveHeroMap";

export function CitizenFeedSpotlight({ complaints }: { complaints: Complaint[] }) {
  const { t } = useI18n();
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [activeIndex, setActiveIndex] = useState(0);

  const categories = useMemo(() => {
    const present = Array.from(new Set(complaints.map((c) => c.category)));
    return ["all", ...present];
  }, [complaints]);

  const filtered = useMemo(() => {
    const base =
      selectedCategory === "all"
        ? complaints
        : complaints.filter((c) => c.category === selectedCategory);
    return [...base].sort((a, b) => (Number(b.priorityScore) || 0) - (Number(a.priorityScore) || 0));
  }, [complaints, selectedCategory]);

  const safeIdx = filtered.length > 0 ? activeIndex % filtered.length : 0;
  const active = filtered[safeIdx];

  const handleSelectCategory = (cat: string) => {
    setSelectedCategory(cat);
    setActiveIndex(0);
  };

  const getCategoryLabel = (cat: string) => {
    if (cat === "all") return `${t.home.spotlight.allSignals} (${complaints.length})`;
    return t.categoryLabels[cat as ComplaintCategory] || cat;
  };

  const totalCount = complaints.length;
  const urgentCount = complaints.filter(
    (c) => c.status !== "resolved" && Number(c.priorityScore) >= 70
  ).length;
  const uniqueWards = new Set(complaints.map((c) => c.location?.ward).filter(Boolean)).size;
  const resolvedCount = complaints.filter((c) => c.status === "resolved").length;

  return (
    <div className="space-y-12 lg:space-y-16">
      {/* Left-Aligned Swiss Editorial Header + Underline Filter Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-border pb-6">
        <div className="space-y-3 max-w-2xl">
          <div className="flex items-center gap-2.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            <span aria-hidden="true" className="h-px w-4 bg-blue-600/80 inline-block" />
            <span>{t.home.spotlight.eyebrow}</span>
          </div>
          <h2 className="text-3xl sm:text-4xl lg:text-[44px] font-semibold tracking-[-0.03em] leading-[1.08] text-foreground">
            {t.home.spotlight.titleStart}{" "}
            <span className="font-editorial italic font-normal text-foreground">
              {t.home.spotlight.titleEmphasis}
            </span>
          </h2>
          <p className="text-sm sm:text-base text-foreground/75 leading-relaxed max-w-xl">
            {t.home.spotlight.subtitle}
          </p>
        </div>

        {/* Clean Underline Filter Tabs */}
        <div className="flex flex-wrap items-center gap-5 border-t lg:border-t-0 pt-4 lg:pt-0 border-border">
          {categories.map((cat) => {
            const isSelected = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => handleSelectCategory(cat)}
                className={`pb-2 text-xs font-semibold tracking-wide border-b-2 transition-colors cursor-pointer ${
                  isSelected
                    ? "border-blue-600 text-foreground font-semibold"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                {cat === "all"
                  ? `${t.home.spotlight.allSignals} (${complaints.length})`
                  : getCategoryLabel(cat)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Tabular Civic Telemetry Ledger (Zero Boxes) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-border border-y border-border">
        <div className="py-5 sm:px-6 first:pl-0">
          <span className="block font-mono text-3xl sm:text-4xl font-semibold tracking-tight text-foreground tabular-nums">
            {totalCount}
          </span>
          <span className="mt-1.5 block text-xs text-muted-foreground">
            {t.home.spotlight.metricLogged}
          </span>
        </div>
        <div className="py-5 sm:px-6">
          <span className="block font-mono text-3xl sm:text-4xl font-semibold tracking-tight text-foreground tabular-nums">
            {urgentCount}
          </span>
          <span className="mt-1.5 block text-xs text-muted-foreground">
            {t.home.spotlight.metricUrgent}
          </span>
        </div>
        <div className="py-5 sm:px-6">
          <span className="block font-mono text-3xl sm:text-4xl font-semibold tracking-tight text-foreground tabular-nums">
            {uniqueWards}
          </span>
          <span className="mt-1.5 block text-xs text-muted-foreground">
            {t.home.spotlight.metricWards}
          </span>
        </div>
        <div className="py-5 sm:px-6 last:pr-0">
          <span className="block font-mono text-3xl sm:text-4xl font-semibold tracking-tight text-foreground tabular-nums">
            {resolvedCount}
          </span>
          <span className="mt-1.5 block text-xs text-muted-foreground">
            {t.home.spotlight.metricFixed}
          </span>
        </div>
      </div>

      {/* Asymmetrical Newspaper Dispatch & Live Ledger */}
      {active && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* Left 7 cols: Full-Bleed Architectural Field Dispatch */}
          <div className="lg:col-span-7 space-y-6">
            <div className="relative aspect-[16/10] bg-muted rounded-md overflow-hidden border border-border">
              {active.imageURLs?.[0] ? (
                <img
                  src={active.imageURLs[0]}
                  alt={active.title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full civic-architectural-grid flex flex-col items-center justify-center gap-3 p-6">
                  <div className="w-14 h-14 rounded-md bg-card border border-border flex items-center justify-center text-blue-600">
                    <CategorySymbol category={active.category} className="w-7 h-7" />
                  </div>
                  <span className="font-mono text-xs text-muted-foreground tabular-nums">
                    {Number(active.location?.lat).toFixed(4)}° N,{" "}
                    {Number(active.location?.lng).toFixed(4)}° E
                  </span>
                </div>
              )}

              {/* Crisp Dark Metadata Footer Scrim Inside Frame */}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/45 to-transparent px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-white">
                <span className="font-mono text-[11px] uppercase tracking-wider">
                  {t.common.ward} {active.location?.ward || "—"} ·{" "}
                  {t.categoryLabels[active.category] || active.category}
                </span>
                <span className="font-mono text-[11px] inline-flex items-center gap-2 tabular-nums">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{
                      backgroundColor: getJanVoiceMarkerStyle(active.priorityScore, active.status).bg,
                    }}
                  />
                  {t.common.priority} {active.priorityScore}/100
                </span>
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-mono text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  {active.location?.address}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-sm font-semibold uppercase tracking-wider ${
                    active.status === "resolved"
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "bg-blue-500/15 text-blue-700 dark:text-blue-300"
                  }`}
                >
                  {t.home.spotlight.statusPrefix}:{" "}
                  {t.statusLabels[active.status] || active.status.replace("_", " ")}
                </span>
              </div>

              <h3 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground leading-snug">
                {active.title}
              </h3>
              <p className="text-sm sm:text-base text-foreground/80 leading-relaxed">
                {active.description}
              </p>

              {/* Non-Destructive Complaint Description Translation */}
              <ComplaintTranslator
                complaintId={active.id}
                title={active.title}
                description={active.description}
              />

              <div className="pt-4 border-t border-border flex flex-wrap items-center gap-5">
                <Link
                  href="/citizen/new"
                  className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-4 py-2.5 rounded-md transition-colors"
                >
                  <span>{t.home.spotlight.reportSimilar}</span>
                </Link>
                <Link
                  href="/citizen"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground hover:text-blue-600 transition-colors"
                >
                  <span>{t.home.spotlight.viewFeed}</span>
                  <ArrowUpRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>

          {/* Right 5 cols: Hairline Live Issue Ledger */}
          <div className="lg:col-span-5 lg:border-l lg:pl-8 border-border space-y-4">
            <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-muted-foreground pb-2 border-b border-border">
              <span>{t.home.howItWorks.prioritizeTag}</span>
              <Link href="/citizen" className="text-blue-600 hover:underline">
                {t.home.spotlight.browseAllPrefix} {totalCount} {t.home.spotlight.browseAllSuffix}
              </Link>
            </div>

            <div className="divide-y divide-border border-b border-border">
              {filtered.slice(0, 6).map((item, idx) => {
                const isSelected = idx === safeIdx;
                const marker = getJanVoiceMarkerStyle(item.priorityScore, item.status);
                return (
                  <button
                    key={item.id || idx}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    className={`w-full text-left py-4 pl-3 pr-2 transition-colors flex items-start justify-between gap-4 border-l-2 cursor-pointer ${
                      isSelected
                        ? "border-blue-600 bg-muted/40"
                        : "border-transparent hover:bg-muted/25"
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: marker.bg }}
                        />
                        <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                          {t.common.ward} {item.location?.ward || "—"} ·{" "}
                          {t.categoryLabels[item.category] || item.category}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-foreground line-clamp-1">
                        {item.title}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {item.location?.address}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="block font-mono text-base font-semibold text-foreground tabular-nums">
                        {item.priorityScore}
                      </span>
                      <span className="block font-mono text-[10px] uppercase text-muted-foreground">
                        {t.common.score}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
