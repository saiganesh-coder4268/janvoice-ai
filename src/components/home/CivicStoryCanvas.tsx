"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, CheckCircle2, MapPin } from "lucide-react";
import { Complaint } from "@/types";
import { useI18n } from "@/lib/i18n/I18nContext";
import { getJanVoiceMarkerStyle } from "./LiveHeroMap";

function StageVisual({
  stageId,
  complaints,
}: {
  stageId: string;
  complaints: Complaint[];
}) {
  const { t } = useI18n();

  const topThree = useMemo(
    () =>
      [...complaints]
        .sort((a, b) => (Number(b.priorityScore) || 0) - (Number(a.priorityScore) || 0))
        .slice(0, 4),
    [complaints]
  );

  const wardClusters = useMemo(() => {
    const map = new Map<string, { ward: string; count: number; maxScore: number; topCategory: string }>();
    complaints.forEach((c) => {
      const ward = c.location?.ward || "General";
      const prev = map.get(ward);
      const score = Number(c.priorityScore) || 0;
      if (!prev) {
        map.set(ward, { ward, count: 1, maxScore: score, topCategory: c.category });
      } else {
        prev.count += 1;
        if (score > prev.maxScore) {
          prev.maxScore = score;
          prev.topCategory = c.category;
        }
      }
    });
    return Array.from(map.values())
      .sort((a, b) => b.count - a.count || b.maxScore - a.maxScore)
      .slice(0, 4);
  }, [complaints]);

  const sampleVoiceReport = topThree[0];

  if (stageId === "voice") {
    return (
      <div className="w-full h-full min-h-[360px] flex flex-col justify-between p-6 sm:p-8 bg-card border border-border rounded-md">
        <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground border-b border-border pb-3">
          <span>{t.home.howItWorks.voiceTag}</span>
          <span className="text-blue-600 font-semibold">{t.home.howItWorks.voiceStatus}</span>
        </div>

        <div className="my-6 space-y-5">
          <div className="p-4 bg-muted/50 border border-border rounded-sm space-y-2">
            <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              {t.citizen.newForm.whatIsIssue}
            </span>
            <p className="text-sm sm:text-base font-medium text-foreground leading-relaxed">
              &ldquo;{sampleVoiceReport?.description || t.citizen.newForm.placeholderDescription}&rdquo;
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 text-xs">
            <div className="p-3 border border-border rounded-sm">
              <span className="block font-mono text-[10px] uppercase text-muted-foreground">
                {t.common.category}
              </span>
              <span className="mt-1 block font-semibold text-foreground capitalize">
                {sampleVoiceReport
                  ? t.categoryLabels[sampleVoiceReport.category] || sampleVoiceReport.category
                  : "—"}
              </span>
            </div>
            <div className="p-3 border border-border rounded-sm">
              <span className="block font-mono text-[10px] uppercase text-muted-foreground">
                {t.common.ward}
              </span>
              <span className="mt-1 block font-mono font-semibold text-foreground tabular-nums">
                {sampleVoiceReport?.location?.ward || "—"}
              </span>
            </div>
            <div className="p-3 border border-border rounded-sm">
              <span className="block font-mono text-[10px] uppercase text-muted-foreground">
                {t.common.priorityScore}
              </span>
              <span className="mt-1 block font-mono font-semibold text-blue-600 tabular-nums">
                {sampleVoiceReport?.priorityScore ?? "—"}/100
              </span>
            </div>
          </div>
        </div>

        <p className="text-xs text-muted-foreground leading-relaxed border-t border-border pt-3">
          {t.home.howItWorks.voiceCaption}
        </p>
      </div>
    );
  }

  if (stageId === "converge") {
    const maxCount = Math.max(...wardClusters.map((w) => w.count), 1);
    return (
      <div className="w-full h-full min-h-[360px] flex flex-col justify-between p-6 sm:p-8 bg-card border border-border rounded-md">
        <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground border-b border-border pb-3">
          <span>{t.home.howItWorks.convergeTag}</span>
          <span className="text-amber-600 dark:text-amber-400 font-semibold">
            {t.home.howItWorks.convergeStatus}
          </span>
        </div>

        <div className="my-6 space-y-4">
          {wardClusters.map((cluster) => {
            const pct = Math.max(14, Math.round((cluster.count / maxCount) * 100));
            return (
              <div key={cluster.ward} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-foreground">
                    {t.common.ward} {cluster.ward} ·{" "}
                    <span className="font-normal text-muted-foreground capitalize">
                      {t.categoryLabels[cluster.topCategory as Complaint["category"]] || cluster.topCategory}
                    </span>
                  </span>
                  <span className="font-mono text-xs text-foreground tabular-nums">
                    {cluster.count} {t.nav.issues.toLowerCase()} · {t.common.score} {cluster.maxScore}
                  </span>
                </div>
                <div className="w-full h-2 bg-muted rounded-sm overflow-hidden">
                  <div
                    className="h-full bg-blue-600 transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <p className="text-xs text-muted-foreground leading-relaxed border-t border-border pt-3">
          {t.home.howItWorks.convergeCaption}
        </p>
      </div>
    );
  }

  if (stageId === "prioritize") {
    return (
      <div className="w-full h-full min-h-[360px] flex flex-col justify-between p-6 sm:p-8 bg-card border border-border rounded-md">
        <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground border-b border-border pb-3">
          <span>{t.home.howItWorks.prioritizeTag}</span>
          <span className="text-blue-600 font-semibold">{t.home.howItWorks.prioritizeStatus}</span>
        </div>

        <div className="my-4 divide-y divide-border">
          {topThree.map((c) => {
            const marker = getJanVoiceMarkerStyle(c.priorityScore, c.status);
            return (
              <div key={c.id} className="py-3.5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: marker.bg }}
                    />
                    <p className="text-sm font-semibold text-foreground truncate">{c.title}</p>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1 truncate">
                    <MapPin className="w-3 h-3 shrink-0 text-blue-600" />
                    <span className="truncate">{c.location?.address}</span>
                    <span>
                      · {t.common.ward} {c.location?.ward}
                    </span>
                  </p>
                </div>
                <span className="font-mono text-base font-semibold text-foreground tabular-nums shrink-0">
                  {c.priorityScore}
                </span>
              </div>
            );
          })}
        </div>

        <p className="text-xs text-muted-foreground border-t border-border pt-3">
          {t.home.howItWorks.prioritizeCaption}
        </p>
      </div>
    );
  }

  return (
    <div className="w-full h-full min-h-[360px] flex flex-col justify-between p-6 sm:p-8 bg-card border border-border rounded-md overflow-hidden">
      <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground border-b border-border pb-3">
        <span>{t.home.howItWorks.verifyTag}</span>
        <span className="text-emerald-600 dark:text-emerald-400 font-semibold inline-flex items-center gap-1">
          <CheckCircle2 className="w-3.5 h-3.5" /> {t.home.howItWorks.verifyStatus}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-4 my-5">
        <div className="relative aspect-[4/3] rounded-sm overflow-hidden bg-muted border border-border">
          <Image
            src="/before-pothole.jpg"
            alt={t.home.howItWorks.beforeBadge}
            fill
            className="object-cover"
            sizes="(max-width: 1024px) 50vw, 25vw"
          />
          <span className="absolute bottom-2 left-2 bg-black/80 text-white text-[10px] font-mono uppercase px-2 py-0.5 rounded-sm">
            {t.home.howItWorks.beforeBadge}
          </span>
        </div>
        <div className="relative aspect-[4/3] rounded-sm overflow-hidden bg-muted border border-border">
          <Image
            src="/after-pothole.jpg"
            alt={t.home.howItWorks.afterFixedBadge}
            fill
            className="object-cover"
            sizes="(max-width: 1024px) 50vw, 25vw"
          />
          <span className="absolute bottom-2 left-2 bg-emerald-950/90 text-emerald-300 text-[10px] font-mono uppercase px-2 py-0.5 rounded-sm">
            {t.home.howItWorks.afterFixedBadge}
          </span>
        </div>
      </div>

      <p className="text-xs text-muted-foreground border-t border-border pt-3">
        {t.home.howItWorks.verifyCaption}
      </p>
    </div>
  );
}

export function CivicStoryCanvas({ complaints }: { complaints: Complaint[] }) {
  const { t } = useI18n();
  const [activeId, setActiveId] = useState<string>("voice");
  const stages = t.home.howItWorks.stages;
  const activeStage = stages.find((s) => s.id === activeId) || stages[0];

  return (
    <div className="space-y-10">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-border pb-6">
        <div className="max-w-2xl space-y-2">
          <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
            <span className="h-1.5 w-1.5 bg-blue-600 inline-block" />
            <span>{t.home.howItWorks.eyebrow}</span>
          </div>
          <h2 className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] leading-[1.08] text-foreground">
            {t.home.howItWorks.titleStart}{" "}
            <span className="font-editorial italic font-normal text-foreground">
              {t.home.howItWorks.titleEmphasis}
            </span>
          </h2>
        </div>

        <p className="text-sm sm:text-base text-foreground/75 max-w-md leading-relaxed">
          {t.home.howItWorks.subtitle}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
        <div className="lg:col-span-5 flex flex-col divide-y divide-border border-y border-border">
          {stages.map((stage) => {
            const isActive = stage.id === activeId;
            return (
              <button
                key={stage.id}
                type="button"
                onClick={() => setActiveId(stage.id)}
                className={`w-full text-left py-5 pl-4 pr-2 border-l-2 transition-colors flex items-start gap-4 cursor-pointer ${
                  isActive
                    ? "border-blue-600 bg-background"
                    : "border-transparent hover:bg-background/60 opacity-70 hover:opacity-100"
                }`}
              >
                <span
                  className={`font-mono text-xs font-semibold mt-1 tabular-nums ${
                    isActive ? "text-blue-600" : "text-muted-foreground"
                  }`}
                >
                  {stage.number}
                </span>
                <div className="flex-1 space-y-1.5">
                  <h3 className="text-lg font-semibold tracking-tight text-foreground">
                    {stage.label}
                  </h3>
                  {isActive && (
                    <div className="space-y-2.5 pt-1">
                      <p className="text-sm font-medium text-foreground">{stage.headline}</p>
                      <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                        {stage.explanation}
                      </p>
                      <Link
                        href={stage.actionHref}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:underline pt-0.5"
                      >
                        <span>{stage.actionLabel}</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-7">
          <StageVisual stageId={activeStage.id} complaints={complaints} />
        </div>
      </div>
    </div>
  );
}
