"use client";

import Image from "next/image";
import Link from "next/link";
import { useI18n } from "@/lib/i18n/I18nContext";
import { CivicArrowRightGlyph, CivicPinGlyph } from "@/components/icons/CivicIcons";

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
  const cases = t.home.proof.cases;

  return (
    <div className="space-y-10 lg:space-y-12">
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="max-w-2xl space-y-3">
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-muted-foreground">
            {t.home.proof.eyebrow}
          </p>

          <h2 className="text-3xl sm:text-4xl lg:text-[44px] font-semibold tracking-[-0.03em] leading-[1.08] text-foreground">
            {t.home.proof.titleStart}{" "}
            <span className="font-editorial italic font-normal text-blue-600 dark:text-blue-400">
              {t.home.proof.titleEmphasis}
            </span>
          </h2>

          <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
            {t.home.proof.subtitle}
          </p>
        </div>

        <Link
          href="/gallery"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 dark:text-blue-400 hover:underline shrink-0"
        >
          <span>{t.home.proof.openGallery}</span>
          <CivicArrowRightGlyph className="w-4 h-4" />
        </Link>
      </div>

      {/* Both Before and After States Visible Simultaneously Side-by-Side */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {cases.map((item) => {
          const images = CASE_IMAGES[item.id] || CASE_IMAGES["pothole-road"];

          return (
            <article
              key={item.id}
              className="rounded-2xl border border-border bg-card overflow-hidden flex flex-col justify-between"
            >
              {/* Case Header */}
              <div className="p-5 sm:p-6 pb-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-blue-600 dark:text-blue-400">
                    {item.category}
                  </span>
                  <span className="rounded-full border border-border bg-muted/45 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                    {t.home.proof.illustrativeBadge}
                  </span>
                </div>

                <h3 className="text-xl font-semibold tracking-[-0.02em] text-foreground">
                  {item.title}
                </h3>

                <p className="text-sm text-muted-foreground leading-relaxed">
                  {item.summary}
                </p>
              </div>

              {/* Side-by-Side Unclipped Before & After Diptych */}
              <div className="px-4 sm:px-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="relative aspect-[4/3] rounded-xl overflow-hidden border border-border bg-muted">
                  <Image
                    src={images.before}
                    alt={`${item.title} — ${t.home.proof.beforeLabel}`}
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 320px"
                    className="object-cover"
                  />
                  <span className="absolute bottom-2.5 left-2.5 rounded-md bg-black/75 backdrop-blur-xs border border-white/15 px-2.5 py-1 text-[11px] font-medium text-white">
                    {t.home.proof.beforeLabel}
                  </span>
                </div>

                <div className="relative aspect-[4/3] rounded-xl overflow-hidden border border-border bg-muted">
                  <Image
                    src={images.after}
                    alt={`${item.title} — ${t.home.proof.afterLabel}`}
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 320px"
                    className="object-cover"
                  />
                  <span className="absolute bottom-2.5 left-2.5 rounded-md bg-emerald-950/85 backdrop-blur-xs border border-emerald-400/30 px-2.5 py-1 text-[11px] font-medium text-emerald-100">
                    {t.home.proof.afterLabel}
                  </span>
                </div>
              </div>

              {/* Clean Ward Metadata Footer */}
              <div className="px-5 sm:px-6 py-4 mt-4 border-t border-border/75 bg-muted/25 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <CivicPinGlyph className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span>{item.ward}</span>
                </span>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
