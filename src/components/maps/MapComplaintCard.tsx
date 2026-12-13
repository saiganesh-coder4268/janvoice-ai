"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  ArrowUpRight,
  ChevronDown,
  Loader2,
  MapPin,
  RotateCcw,
  ThumbsUp,
  X,
} from "lucide-react";
import { Complaint } from "@/types";
import { Locale, TranslationDictionary } from "@/lib/i18n/types";
import { useI18n } from "@/lib/i18n/I18nContext";
import { useAuth } from "@/lib/auth/AuthContext";
import { useCommunityVotes } from "@/lib/hooks/useLiveComplaints";
import { ComplaintTranslator } from "@/components/i18n/ComplaintTranslator";
import { getJanVoiceMarkerStyle } from "@/components/maps/markerStyle";
import {
  PriorityBreakdownFactors,
  useComplaintBreakdown,
} from "@/components/maps/useComplaintBreakdown";

interface MapComplaintCardProps {
  complaint: Complaint | null;
  onClose: (restoreFocus?: boolean) => void;
  /** Desktop vertical offset utility classes so card sits cleanly below map controls */
  desktopPositionClass?: string;
}

const INTL_LOCALE: Record<Locale, string> = {
  en: "en-IN",
  te: "te-IN",
  hi: "hi-IN",
};

function toValidDate(raw: unknown): Date | null {
  if (!raw) return null;
  if (raw instanceof Date) {
    return Number.isNaN(raw.getTime()) ? null : raw;
  }
  if (typeof raw === "object") {
    const obj = raw as {
      toDate?: () => Date;
      seconds?: number;
      _seconds?: number;
    };
    if (typeof obj.toDate === "function") {
      const d = obj.toDate();
      return d instanceof Date && !Number.isNaN(d.getTime()) ? d : null;
    }
    const secs = obj.seconds ?? obj._seconds;
    if (typeof secs === "number" && Number.isFinite(secs)) {
      const d = new Date(secs * 1000);
      return Number.isNaN(d.getTime()) ? null : d;
    }
  }
  if (typeof raw === "string" || typeof raw === "number") {
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

function formatPastRelative(
  targetDate: Date,
  nowMs: number,
  intlLocale: string
): string {
  const rtf = new Intl.RelativeTimeFormat(intlLocale, { numeric: "auto" });
  const diffSec = Math.round((targetDate.getTime() - nowMs) / 1000);
  const absSec = Math.abs(diffSec);

  if (absSec < 60) {
    return rtf.format(diffSec === 0 ? 0 : Math.sign(diffSec), "minute");
  }
  const diffMin = Math.round(diffSec / 60);
  if (Math.abs(diffMin) < 60) {
    return rtf.format(diffMin, "minute");
  }
  const diffHour = Math.round(diffSec / 3600);
  if (Math.abs(diffHour) < 24) {
    return rtf.format(diffHour, "hour");
  }
  const diffDay = Math.round(diffSec / 86_400);
  if (Math.abs(diffDay) < 30) {
    return rtf.format(diffDay, "day");
  }
  const diffMonth = Math.round(diffDay / 30);
  if (Math.abs(diffMonth) < 12) {
    return rtf.format(diffMonth, "month");
  }
  const diffYear = Math.round(diffDay / 365);
  return rtf.format(diffYear, "year");
}

function formatResolutionDuration(
  createdDate: Date | null,
  resolvedDate: Date,
  intlLocale: string
): string {
  const rtfAlways = new Intl.RelativeTimeFormat(intlLocale, { numeric: "always" });
  if (!createdDate) {
    return rtfAlways.format(0, "day");
  }
  const elapsedMs = Math.max(0, resolvedDate.getTime() - createdDate.getTime());
  const days = Math.round(elapsedMs / 86_400_000);
  if (days >= 1) {
    return rtfAlways.format(days, "day");
  }
  const hours = Math.round(elapsedMs / 3_600_000);
  if (hours >= 1) {
    return rtfAlways.format(hours, "hour");
  }
  return rtfAlways.format(0, "day");
}

function formatDateLine(
  complaint: Complaint,
  locale: Locale,
  t: TranslationDictionary
): string | null {
  const intlLocale = INTL_LOCALE[locale] || "en-IN";
  const createdDate = toValidDate(complaint.createdAt);
  const updatedDate = toValidDate(complaint.updatedAt);

  const dateFmt = new Intl.DateTimeFormat(intlLocale, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  if (complaint.status === "resolved") {
    const resolvedDate = updatedDate ?? createdDate;
    if (!resolvedDate) return null;
    const dateStr = dateFmt.format(resolvedDate);
    const durationStr = formatResolutionDuration(createdDate, resolvedDate, intlLocale);
    return `${t.mapCard.resolvedPrefix} ${dateStr} · ${durationStr}`;
  }

  const reportedDate = createdDate ?? updatedDate;
  if (!reportedDate) return null;
  const dateStr = dateFmt.format(reportedDate);
  const relativeStr = formatPastRelative(reportedDate, Date.now(), intlLocale);
  return `${t.mapCard.reportedPrefix} ${dateStr} · ${relativeStr}`;
}

function getPriorityBandLabel(
  score: number,
  status: Complaint["status"],
  t: TranslationDictionary
): string {
  if (status === "resolved") return t.statusLabels.resolved;
  if (score >= 70) return t.severityLabels.high;
  if (score >= 45) return t.severityLabels.medium;
  return t.severityLabels.low;
}

const BREAKDOWN_FACTORS: Array<{
  key: keyof PriorityBreakdownFactors;
  labelKey: keyof TranslationDictionary["mapCard"];
  nominalMax: number;
}> = [
  { key: "frequency", labelKey: "factorFrequency", nominalMax: 25 },
  { key: "severity", labelKey: "factorSeverity", nominalMax: 30 },
  { key: "infrastructure", labelKey: "factorInfrastructure", nominalMax: 20 },
  { key: "wardPopulationTier", labelKey: "factorWardTier", nominalMax: 15 },
  { key: "recurrence", labelKey: "factorRecurrence", nominalMax: 10 },
];

export function MapComplaintCard({
  complaint,
  onClose,
  desktopPositionClass = "md:top-[68px] md:right-4",
}: MapComplaintCardProps) {
  return (
    <AnimatePresence>
      {complaint && (
        <MapComplaintCardPanel
          key={complaint.id || complaint.title}
          complaint={complaint}
          onClose={onClose}
          desktopPositionClass={desktopPositionClass}
        />
      )}
    </AnimatePresence>
  );
}

function MapComplaintCardPanel({
  complaint,
  onClose,
  desktopPositionClass,
}: {
  complaint: Complaint;
  onClose: (restoreFocus?: boolean) => void;
  desktopPositionClass: string;
}) {
  const { locale, t } = useI18n();
  const { user, error: authError, signInWithGoogle } = useAuth();
  const { votedIds, voteCounts, pendingIds, toggleVote } = useCommunityVotes();
  const prefersReduced = useReducedMotion();

  const titleId = useId();
  const whyPanelId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const dragStartYRef = useRef<number | null>(null);

  const [whyOpen, setWhyOpen] = useState(false);
  const [imgHidden, setImgHidden] = useState(false);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [supportFeedback, setSupportFeedback] = useState<{
    message: string;
    needsAuth?: boolean;
  } | null>(null);

  const complaintId = complaint.id || "";
  const score = Number(complaint.priorityScore) || 0;
  const breakdownState = useComplaintBreakdown(complaintId || undefined, score);

  // Move focus cleanly into dialog on open or complaint switch
  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      dialogRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  // Close non-modal dialog on Escape and return focus to selected pin
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handleSupportClick = async () => {
    if (!complaintId) return;
    setSupportFeedback(null);

    if (!user) {
      setSupportFeedback({
        message: t.mapCard.supportSignInPrompt,
        needsAuth: true,
      });
      return;
    }

    const res = await toggleVote(complaintId);
    if (!res.ok) {
      setSupportFeedback({
        message: res.error || "Could not record support.",
        needsAuth: Boolean(res.error && /sign in/i.test(res.error)),
      });
    }
  };

  const handleDragPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStartYRef.current = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleDragPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null) return;
    const dy = Math.max(0, e.clientY - dragStartYRef.current);
    setDragOffsetY(dy);
  };

  const handleDragPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null) return;
    const dy = Math.max(0, e.clientY - dragStartYRef.current);
    dragStartYRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Pointer capture already released
    }
    if (dy > 80) {
      setDragOffsetY(0);
      onClose(true);
    } else {
      setDragOffsetY(0);
    }
  };

  const isVoted = complaintId ? votedIds.includes(complaintId) : false;
  const isSupportPending = complaintId ? pendingIds.includes(complaintId) : false;
  const supportCount = complaintId ? voteCounts[complaintId] || 0 : 0;

  return (
        <motion.div
          ref={dialogRef}
          role="dialog"
          aria-modal="false"
          aria-labelledby={titleId}
          tabIndex={-1}
          initial={{ opacity: 0, y: prefersReduced ? 0 : 8 }}
          animate={{ opacity: 1, y: dragOffsetY }}
          exit={{ opacity: 0, y: prefersReduced ? 0 : 8 }}
          transition={{
            duration: prefersReduced ? 0 : 0.2,
            ease: [0, 0, 0.2, 1],
          }}
          className={`fixed inset-x-0 bottom-0 z-[60] w-full md:inset-x-auto md:bottom-auto md:absolute md:z-40 md:w-[376px] md:max-w-[calc(100%-2rem)] max-h-[70vh] overflow-y-auto bg-card/95 backdrop-blur-md text-card-foreground border border-border rounded-t-2xl md:rounded-xl shadow-2xl px-4 pb-5 pt-2 md:p-5 focus:outline-none ${desktopPositionClass}`}
        >
          {(() => {
            const markerStyle = getJanVoiceMarkerStyle(
              complaint.priorityScore,
              complaint.status
            );
            const bandLabel = getPriorityBandLabel(
              score,
              complaint.status,
              t
            );
            const dateLine = formatDateLine(complaint, locale, t);
            const addressText =
              complaint.location?.address != null
                ? String(complaint.location.address).trim()
                : "";
            const wardText =
              complaint.location?.ward != null
                ? String(complaint.location.ward).trim()
                : "";
            const hasAddress = Boolean(addressText);
            const hasWard = Boolean(wardText);
            const statusText =
              t.statusLabels[complaint.status] ||
              String(complaint.status || "").replace("_", " ");
            const whyLabel = `${t.mapCard.whyPrefix ? `${t.mapCard.whyPrefix} ` : ""}${score}${t.mapCard.whySuffix}`;
            const showWhyButton =
              breakdownState.status === "ready" && Boolean(breakdownState.breakdown);
            const imageSrc =
              !imgHidden && Array.isArray(complaint.imageURLs)
                ? complaint.imageURLs[0]
                : undefined;

            return (
              <>
                {/* Mobile Bottom-Sheet Drag Handle (< 768px) */}
                <div
                  role="button"
                  tabIndex={-1}
                  aria-label={t.mapCard.dragToClose}
                  onPointerDown={handleDragPointerDown}
                  onPointerMove={handleDragPointerMove}
                  onPointerUp={handleDragPointerEnd}
                  onPointerCancel={handleDragPointerEnd}
                  className="md:hidden flex items-center justify-center py-2 -mt-1 mb-1 touch-none cursor-grab active:cursor-grabbing"
                >
                  <span className="w-10 h-1.5 rounded-full bg-muted-foreground/35" />
                </div>

                {/* 1. Priority Chip & Close Button */}
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full border border-border bg-muted/70 text-xs font-semibold text-foreground tabular-nums">
                    <span
                      aria-hidden="true"
                      className="w-2.5 h-2.5 rounded-full shrink-0 ring-1 ring-black/15"
                      style={{ backgroundColor: markerStyle.bg }}
                    />
                    <span>
                      {bandLabel} · {score}
                    </span>
                  </span>

                  <button
                    type="button"
                    onClick={() => onClose(true)}
                    aria-label={t.common.close}
                    className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] md:min-h-[32px] md:min-w-[32px] -mr-2 md:mr-0 rounded-full bg-muted/70 hover:bg-muted text-foreground/80 hover:text-foreground transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* 2. Title */}
                <h3
                  id={titleId}
                  className="font-semibold text-foreground text-base sm:text-[17px] leading-snug tracking-tight"
                >
                  {complaint.title}
                </h3>

                {/* 3. Place & Ward */}
                {(hasAddress || hasWard) && (
                  <p className="text-xs text-muted-foreground mt-1.5 flex items-start gap-1.5 leading-snug">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400 mt-0.5" />
                    <span className="min-w-0">
                      {hasAddress ? addressText : ""}
                      {hasAddress && hasWard ? " · " : ""}
                      {hasWard ? `${t.common.ward} ${wardText}` : ""}
                    </span>
                  </p>
                )}

                {/* 4. Date (Intl.DateTimeFormat + Intl.RelativeTimeFormat) */}
                {dateLine && (
                  <p className="text-xs text-muted-foreground mt-1 tabular-nums">
                    {dateLine}
                  </p>
                )}

                {/* 5. Description (3-line clamp with ellipsis) */}
                <div className="mt-3 space-y-3">
                  <p className="text-sm text-foreground/85 leading-relaxed line-clamp-3">
                    {complaint.description}
                  </p>

                  {imageSrc && (
                    <div className="relative w-full rounded-lg overflow-hidden border border-border bg-muted/40">
                      <img
                        src={imageSrc}
                        alt={complaint.title}
                        onError={() => setImgHidden(true)}
                        className="w-full h-28 object-cover"
                      />
                    </div>
                  )}

                  {/* Compact Translate Dropdown Control */}
                  <ComplaintTranslator
                    key={complaint.id || complaint.title}
                    complaintId={complaint.id}
                    title={complaint.title}
                    description={complaint.description}
                    variant="dropdown"
                  />
                </div>

                {/* 6. Status Chip & "Why {score}?" Link */}
                <div className="mt-3.5 pt-3 border-t border-border space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${
                        complaint.status === "resolved"
                          ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30"
                          : "bg-blue-500/15 text-blue-800 dark:text-blue-300 border-blue-500/25"
                      }`}
                    >
                      {statusText}
                    </span>

                    {showWhyButton ? (
                      <button
                        type="button"
                        onClick={() => setWhyOpen((prev) => !prev)}
                        aria-expanded={whyOpen}
                        aria-controls={whyPanelId}
                        className="inline-flex items-center gap-1 min-h-[44px] md:min-h-[32px] px-2.5 py-1 rounded-md text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-500/10 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1"
                      >
                        <span>{whyLabel}</span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 transition-transform duration-150 ${
                            whyOpen ? "rotate-180" : ""
                          }`}
                        />
                      </button>
                    ) : breakdownState.status === "error" ? (
                      <button
                        type="button"
                        onClick={breakdownState.retry}
                        className="inline-flex items-center gap-1 min-h-[44px] md:min-h-[32px] px-2 py-1 rounded-md text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                        title={breakdownState.errorMessage || t.mapCard.breakdownUnavailable}
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>{t.mapCard.retry}</span>
                      </button>
                    ) : null}
                  </div>

                  {whyOpen && breakdownState.breakdown && (
                    <div
                      id={whyPanelId}
                      className="rounded-lg border border-border bg-muted/50 p-3 space-y-2"
                    >
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        {t.mapCard.breakdownTitle}
                      </div>
                      <div className="space-y-1.5">
                        {BREAKDOWN_FACTORS.map(({ key, labelKey, nominalMax }) => {
                          const val = breakdownState.breakdown?.[key] ?? 0;
                          const denom = Math.max(nominalMax, val, 1);
                          const pct = Math.min(100, Math.round((val / denom) * 100));
                          return (
                            <div key={key} className="space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <span className="text-foreground/85">{t.mapCard[labelKey]}</span>
                                <span className="font-semibold tabular-nums text-foreground">
                                  {val} {t.mapCard.breakdownPointsUnit}
                                </span>
                              </div>
                              <div className="h-1.5 w-full rounded-full bg-border/80 overflow-hidden">
                                <div
                                  className="h-full rounded-full transition-all duration-200"
                                  style={{
                                    width: `${pct}%`,
                                    backgroundColor: markerStyle.bg,
                                  }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* 7. Actions Row (Primary "View details" + Secondary "I see this too") */}
                <div className="mt-3.5 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/citizen?issue=${encodeURIComponent(
                        complaint.id || complaint.title
                      )}`}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[44px] md:min-h-[38px] px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                    >
                      <span>{t.mapCard.viewDetails}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                    </Link>

                    <button
                      type="button"
                      disabled={isSupportPending || !complaintId}
                      onClick={() => void handleSupportClick()}
                      className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] md:min-h-[38px] px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 ${
                        isVoted
                          ? "bg-blue-600/12 border-blue-600 text-blue-700 dark:text-blue-300"
                          : "bg-muted/60 border-border text-foreground hover:bg-muted"
                      }`}
                    >
                      {isSupportPending ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      ) : (
                        <ThumbsUp className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>
                        {isVoted ? t.mapCard.supportedAction : t.mapCard.supportAction}
                      </span>
                      <span className="tabular-nums text-[11px] opacity-85">
                        ({supportCount})
                      </span>
                    </button>
                  </div>

                  {supportFeedback && (
                    <div
                      role="status"
                      className="flex flex-col gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-200"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>{supportFeedback.message}</span>
                        {supportFeedback.needsAuth ? (
                          <button
                            type="button"
                            onClick={() => {
                              setSupportFeedback(null);
                              void signInWithGoogle();
                            }}
                            className="min-h-[44px] md:min-h-[28px] px-2.5 py-1 rounded-md bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                          >
                            {t.common.signIn}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleSupportClick()}
                            className="inline-flex items-center gap-1 min-h-[44px] md:min-h-[28px] px-2 py-1 rounded-md border border-amber-600/30 bg-card hover:bg-muted font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>{t.mapCard.retry}</span>
                          </button>
                        )}
                      </div>
                      {authError && supportFeedback.needsAuth && (
                        <p className="text-[11px] font-medium text-red-700 dark:text-red-300">
                          {authError}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </>
            );
          })()}
        </motion.div>
  );
}
