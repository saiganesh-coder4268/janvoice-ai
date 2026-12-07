"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Clock,
  FileText,
  Layers,
  MapPin,
  Mic,
  ShieldCheck,
} from "lucide-react";
import { Complaint, ComplaintStatus } from "@/types";
import { useI18n } from "@/lib/i18n/I18nContext";
import gvmcWards from "@/lib/data/gvmc-wards.json";
import { BeforeAfterEvidence } from "@/components/home/BeforeAfterEvidence";

/**
 * Chapter 02 — Compact Viewfinder-Style Capture Switcher (Audio / Camera / Text)
 * echoing Citizen Aarav's raised smartphone without bulky box styling.
 */
export function ReportingWorkbench({ liveComplaints }: { liveComplaints: Complaint[] }) {
  const { t } = useI18n();
  const [channel, setChannel] = useState<"voice" | "photo" | "text">("voice");
  const sample = liveComplaints[0];

  return (
    <div className="w-full max-w-[400px] border-l-2 border-sky-400/75 bg-[#080d1a]/78 pl-4 pr-4 py-3.5 rounded-r-[12px] text-slate-100 shadow-2xl space-y-2.5">
      <div className="flex items-center justify-between text-[10px] font-mono">
        <span className="uppercase tracking-[0.16em] text-sky-300">/citizen/new</span>
        <span className="text-emerald-300 inline-flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          <span>{t.citizen.newForm.useCurrentLocation}</span>
        </span>
      </div>

      <div className="flex gap-1 border-b border-white/10 pb-2">
        {(
          [
            { id: "voice", icon: Mic, label: t.howItWorksPage.channels.voice },
            { id: "photo", icon: Camera, label: t.howItWorksPage.channels.photo },
            { id: "text", icon: FileText, label: t.howItWorksPage.channels.text },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = channel === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setChannel(tab.id)}
              className={`flex-1 flex items-center justify-center gap-1 py-1 px-1.5 rounded-[6px] text-[10px] font-medium transition-colors cursor-pointer ${
                active ? "bg-blue-600 text-white" : "text-slate-300 hover:bg-white/10"
              }`}
            >
              <Icon className="h-3 w-3 shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        {channel === "voice" && (
          <motion.div
            key="voice"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="space-y-2"
          >
            <div className="flex items-center gap-1 h-4">
              {[38, 68, 92, 54, 80, 96, 62, 44, 78, 88, 52, 70].map((h, i) => (
                <span key={i} className="flex-1 rounded-full bg-sky-400/75" style={{ height: `${h}%` }} />
              ))}
            </div>
            <p className="text-xs text-slate-200 leading-relaxed italic line-clamp-2">
              &ldquo;{sample?.description || t.howItWorksPage.aiFields.sampleQuote}&rdquo;
            </p>
          </motion.div>
        )}

        {channel === "photo" && (
          <motion.div
            key="photo"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="flex items-center gap-2.5"
          >
            <div className="relative h-14 w-16 shrink-0 overflow-hidden rounded-[6px] border border-white/15">
              <Image
                src="/before-pothole.jpg"
                alt={t.gallery.before}
                fill
                priority
                unoptimized
                className="object-cover"
              />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-white line-clamp-1">
                {sample?.title || t.howItWorksPage.aiFields.sampleLocation}
              </p>
              <p className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                <MapPin className="h-3 w-3 shrink-0" />
                <span className="truncate">{sample?.location?.address || t.howItWorksPage.aiFields.sampleLocation}</span>
              </p>
            </div>
          </motion.div>
        )}

        {channel === "text" && (
          <motion.div
            key="text"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="space-y-1"
          >
            <p className="text-xs text-slate-100 leading-relaxed line-clamp-2">
              {t.howItWorksPage.aiFields.sampleQuote}
            </p>
            <div className="text-[10px] text-slate-400 font-mono flex justify-between">
              <span>{t.common.ward} {sample?.location?.ward || "2"}</span>
              <span>17.7285, 83.3150</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex items-center justify-between pt-1.5 border-t border-white/10 text-[10px]">
        <span className="text-slate-400 font-mono">{t.howItWorksPage.illustrativeTag}</span>
        <Link
          href="/citizen/new"
          className="inline-flex items-center gap-1 font-semibold text-sky-300 hover:text-white"
        >
          <span>{t.nav.reportIssue}</span>
          <ArrowRight className="h-3 w-3" />
        </Link>
      </div>
    </div>
  );
}

/**
 * Chapter 04 — Frameless Inline Key-Value Extraction Strip complementing 3D Office Blueprint
 */
export function AIStructuredDecomposition() {
  const { t } = useI18n();
  const [structured, setStructured] = useState(true);

  const items = [
    { k: t.howItWorksPage.aiFields.categoryLabel, v: t.howItWorksPage.aiFields.sampleCategory, c: "text-sky-300" },
    { k: t.howItWorksPage.aiFields.severityLabel, v: t.howItWorksPage.aiFields.sampleSeverity, c: "text-amber-300" },
    { k: t.howItWorksPage.aiFields.locationLabel, v: t.howItWorksPage.aiFields.sampleLocation, c: "text-emerald-300" },
    { k: t.howItWorksPage.aiFields.scoreLabel, v: "88 / 100", c: "text-indigo-200" },
  ];

  return (
    <div className="max-w-[440px] space-y-3 bg-[#080d1a]/74 border-l-2 border-amber-400/75 pl-4 pr-4 py-3.5 rounded-r-[12px] text-slate-100">
      <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
        <span className="uppercase tracking-[0.16em] text-amber-200">{t.howItWorksPage.illustrativeTag}</span>
        <button
          type="button"
          onClick={() => setStructured((prev) => !prev)}
          className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-white cursor-pointer"
        >
          {structured ? "Structured" : "Raw Input"}
        </button>
      </div>

      <p className="text-xs text-slate-200 italic">
        &ldquo;{t.howItWorksPage.aiFields.sampleQuote}&rdquo;
      </p>

      <AnimatePresence mode="wait">
        {structured && (
          <motion.div
            key="struct"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-white/10 pt-2.5"
          >
            {items.map((it) => (
              <div key={it.k}>
                <span className="block font-mono text-[9px] uppercase tracking-wider text-slate-400">
                  {it.k}
                </span>
                <span className={`block text-xs font-semibold ${it.c}`}>{it.v}</span>
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * Chapter 05 — Slim Live Architectural Ward Index Strip
 */
export function PrioritizationPanel({ liveComplaints }: { liveComplaints: Complaint[] }) {
  const { t } = useI18n();
  const ranked = useMemo(
    () =>
      [...liveComplaints]
        .sort((a, b) => (Number(b.priorityScore) || 0) - (Number(a.priorityScore) || 0))
        .slice(0, 3),
    [liveComplaints]
  );

  return (
    <div className="max-w-[440px] bg-[#080d1a]/76 border-l-2 border-amber-400/75 pl-4 pr-4 py-3.5 rounded-r-[12px] text-slate-100 space-y-2">
      <div className="flex items-center justify-between text-[10px] font-mono text-amber-300">
        <span className="uppercase tracking-[0.16em]">{t.howItWorksPage.livePlatformTag}</span>
        <span className="text-slate-400">0–100 Index</span>
      </div>

      <div className="divide-y divide-white/10">
        {ranked.map((c) => {
          const wardInfo = gvmcWards.find((w) => w.wardNumber === String(c.location?.ward));
          const score = Number(c.priorityScore) || 50;
          return (
            <div key={c.id || c.title} className="py-1.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-white truncate">{c.title}</p>
                <p className="text-[10px] text-slate-400 font-mono">
                  {t.common.ward} {c.location?.ward || "—"}
                  {wardInfo ? ` · ${wardInfo.densityTier}` : ""}
                </p>
              </div>
              <span className="font-mono text-xs font-bold text-amber-300 shrink-0">{score}</span>
            </div>
          );
        })}
      </div>

      <p className="text-[10px] text-slate-300/85 pt-1 border-t border-white/10 leading-snug">
        {t.howItWorksPage.humanSupportsNote}
      </p>
    </div>
  );
}

/**
 * Chapter 06 — Representative Queue Digest Pairing with Meera's Real /mp 3D Console
 */
export function AuthorityQueuePreview({ liveComplaints }: { liveComplaints: Complaint[] }) {
  const { t } = useI18n();
  const topQueue = useMemo(() => liveComplaints.slice(0, 3), [liveComplaints]);

  return (
    <div className="max-w-[430px] bg-[#080d1a]/78 border-l-2 border-sky-400/75 pl-4 pr-4 py-3.5 rounded-r-[12px] text-slate-100 space-y-2.5">
      <div className="flex items-center justify-between text-[10px] font-mono">
        <span className="uppercase tracking-[0.16em] text-sky-300">/mp · /mp/issues</span>
        <Link
          href="/mp"
          className="inline-flex items-center gap-1 text-sky-300 hover:text-white font-semibold"
        >
          <span>{t.nav.dashboard}</span>
          <ArrowRight className="h-3 w-3" />
        </Link>
      </div>

      <div className="divide-y divide-white/10">
        {topQueue.map((item) => (
          <div key={item.id || item.title} className="py-1.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-white truncate">{item.title}</p>
              <p className="text-[10px] text-slate-400 font-mono">
                {t.categoryLabels[item.category] || item.category} · {t.common.ward}{" "}
                {item.location?.ward || "—"}
              </p>
            </div>
            <span className="px-1.5 py-0.5 rounded font-mono text-[9px] uppercase bg-sky-500/20 text-sky-200 border border-sky-400/25 shrink-0">
              {t.statusLabels[item.status] || item.status}
            </span>
          </div>
        ))}
      </div>

      <p className="text-[10px] text-slate-400 pt-1 border-t border-white/10 leading-snug">
        {t.howItWorksPage.workflowDisclaimer}
      </p>
    </div>
  );
}

/**
 * Chapter 07 — Clean Floating Dawn Workflow Timeline Pill (Zero Milky Overlay!)
 */
export function StatusLifecycleTracker() {
  const { t } = useI18n();
  const [activeIdx, setActiveIdx] = useState(2);

  const statuses: Array<{ key: ComplaintStatus; icon: typeof Clock }> = [
    { key: "reported", icon: AlertTriangle },
    { key: "under_review", icon: Clock },
    { key: "assigned", icon: Layers },
    { key: "resolved", icon: CheckCircle2 },
  ];

  return (
    <div className="w-full max-w-[490px] rounded-[12px] border border-white/20 bg-[#0b1224]/86 p-3.5 text-slate-100 shadow-2xl space-y-2.5">
      <div className="flex items-center justify-between text-[10px] font-mono">
        <span className="uppercase tracking-[0.18em] text-amber-300">
          {t.common.status} Workflow
        </span>
        <span className="text-slate-400">ComplaintStatus</span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
        {statuses.map((st, idx) => {
          const Icon = st.icon;
          const completed = idx <= activeIdx;
          const active = idx === activeIdx;
          return (
            <button
              key={st.key}
              type="button"
              onClick={() => setActiveIdx(idx)}
              className={`flex items-center gap-1.5 rounded-[8px] border px-2.5 py-1.5 text-left transition-all cursor-pointer ${
                active
                  ? "border-blue-400 bg-blue-600 text-white font-semibold"
                  : completed
                  ? "border-emerald-400/45 bg-emerald-500/20 text-emerald-200"
                  : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="text-[11px] truncate">{t.statusLabels[st.key]}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Chapter 08 — Clean Editorial Proof Folio Integrating Real `<BeforeAfterEvidence />`
 */
export function ProofShowcaseSection() {
  const { t } = useI18n();
  return (
    <div className="rounded-[16px] border border-slate-300/80 bg-white/95 p-5 sm:p-7 text-slate-900 shadow-2xl space-y-5">
      <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-emerald-700 font-semibold">
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>{t.gallery.title}</span>
        </span>
        <Link
          href="/gallery"
          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
        >
          <span>{t.home.proof.openGallery}</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      <BeforeAfterEvidence />
    </div>
  );
}
