"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type MouseEvent as ReactMouseEvent,
  type TouchEvent as ReactTouchEvent,
} from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import { MicOff, MoveHorizontal, UploadCloud } from "lucide-react";
import gvmcWards from "@/lib/data/gvmc-wards.json";
import {
  Complaint,
  ComplaintCategory,
  ComplaintSeverity,
  ComplaintStatus,
} from "@/types";
import { useI18n } from "@/lib/i18n/I18nContext";
import { VoiceWaveformSVG } from "./CivicSignalAssets";
import { getJanVoiceMarkerStyle } from "./LiveHeroMap";
import {
  CivicArrowRightGlyph,
  CivicCameraGlyph,
  CivicDashboardGlyph,
  CivicGalleryGlyph,
  CivicPinGlyph,
  CivicReportGlyph,
  CivicTextGlyph,
  CivicVerifiedSeal,
  CivicVoiceGlyph,
} from "@/components/icons/CivicIcons";

type StageId = "report" | "understand" | "action";
type InputMode = "voice" | "photo" | "text";
type VoiceLang = "en" | "te" | "hi";

type EnrichedComplaint = Complaint & {
  summary?: string;
  keywords?: string[];
  priorityReasoning?: string;
  isLiveDraft?: boolean;
};

interface SpeechRecognitionResultLike {
  0: { transcript: string };
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

interface WindowWithSpeech extends Window {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

const SPEECH_LANG_MAP: Record<VoiceLang, string> = {
  en: "en-IN",
  te: "te-IN",
  hi: "hi-IN",
};

const CATEGORY_ARTWORK_PATHS: Record<ComplaintCategory, string> = {
  roads: "/category-art/roads.jpg",
  water: "/category-art/water.jpg",
  sanitation: "/category-art/sanitation.jpg",
  electricity: "/category-art/electricity.jpg",
  health: "/category-art/health.jpg",
  safety: "/category-art/safety.jpg",
  other: "/category-art/other.jpg",
};

const RESOLUTION_PAIR_IMAGES: Record<string, { before: string; after: string }> = {
  "pothole-road": {
    before: "/before-pothole.jpg",
    after: "/after-pothole.jpg",
  },
  "market-sanitation": {
    before: "/before-garbage.jpg",
    after: "/after-garbage.jpg",
  },
};

function getReadablePriorityColor(score: number | string, status: ComplaintStatus): string {
  if (status === "resolved") return "#059669";
  const num = Number(score) || 0;
  if (num >= 70) return "#E11D48";
  if (num >= 45) return "#D97706";
  return "#2563EB";
}

function classifyLiveInput(
  text: string,
  mode: InputMode,
  wardNumber: string
): {
  category: ComplaintCategory;
  severity: ComplaintSeverity;
  score: number;
  keywords: string[];
  summary: string;
  reasoning: string;
} {
  const lower = text.toLowerCase();
  let category: ComplaintCategory = mode === "photo" ? "roads" : "water";
  let severity: ComplaintSeverity = "high";
  let score = mode === "photo" ? 86 : 78;

  if (
    lower.includes("pothole") ||
    lower.includes("road") ||
    lower.includes("crater") ||
    lower.includes("traffic")
  ) {
    category = "roads";
    severity =
      lower.includes("deep") || lower.includes("accident") || lower.includes("school")
        ? "high"
        : "medium";
    score = severity === "high" ? 86 : 68;
  } else if (
    lower.includes("garbage") ||
    lower.includes("trash") ||
    lower.includes("drain") ||
    lower.includes("waste") ||
    lower.includes("smell")
  ) {
    category = "sanitation";
    severity =
      lower.includes("overflow") || lower.includes("days") || lower.includes("clinic")
        ? "high"
        : "medium";
    score = severity === "high" ? 79 : 64;
  } else if (
    lower.includes("light") ||
    lower.includes("dark") ||
    lower.includes("power") ||
    lower.includes("wire") ||
    lower.includes("pole")
  ) {
    category = "electricity";
    severity =
      lower.includes("dark") || lower.includes("unsafe") || lower.includes("wire")
        ? "high"
        : "medium";
    score = severity === "high" ? 80 : 62;
  } else if (
    lower.includes("hospital") ||
    lower.includes("fever") ||
    lower.includes("clinic") ||
    lower.includes("mosquito")
  ) {
    category = "health";
    severity = "high";
    score = 84;
  } else if (
    lower.includes("safety") ||
    lower.includes("crime") ||
    lower.includes("harass") ||
    lower.includes("crossing")
  ) {
    category = "safety";
    severity = "critical";
    score = 92;
  } else if (
    lower.includes("water") ||
    lower.includes("pipe") ||
    lower.includes("leak") ||
    lower.includes("drinking")
  ) {
    category = "water";
    severity =
      lower.includes("drinking") || lower.includes("main") || lower.includes("burst")
        ? "critical"
        : "high";
    score = severity === "critical" ? 91 : 77;
  }

  const wardInfo = gvmcWards.find((w) => w.wardNumber === String(wardNumber));
  const density = wardInfo?.densityTier || "High";
  if (density === "High") {
    score = Math.min(99, score + 5);
  }

  const cleanWords = text
    .trim()
    .split(/\s+/)
    .slice(0, 10)
    .join(" ");
  const summary =
    cleanWords.length > 10
      ? cleanWords.charAt(0).toUpperCase() + cleanWords.slice(1)
      : "Priority Neighborhood Civic Hazard";

  return {
    category,
    severity,
    score,
    keywords: [category, `Ward ${wardNumber}`, density + " Density"],
    summary,
    reasoning: `Severity (${severity}) weighted by Ward ${wardNumber} (${density} population tier) and nearby civic corridor sensitivity.`,
  };
}

export function VoiceToVisibleAction({ complaints }: { complaints: Complaint[] }) {
  const { t } = useI18n();
  const journey = t.home.howItWorks.journey;

  const [activeStage, setActiveStage] = useState<StageId>("report");

  // Stage 01 — Real Interactive Input Capture
  const [inputMode, setInputMode] = useState<InputMode>("voice");
  const [voiceLang, setVoiceLang] = useState<VoiceLang>("en");
  const [selectedWard, setSelectedWard] = useState<string>("2");
  const [draftText, setDraftText] = useState<string>("");
  const [uploadedPreview, setUploadedPreview] = useState<string | null>(null);
  const [samplePhotoKey, setSamplePhotoKey] = useState<"pothole" | "garbage">("pothole");
  const [isRecording, setIsRecording] = useState(false);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  // Stage 02 — Switching between Live User Draft OR Community Records
  const [inspectIdx, setInspectIdx] = useState<number>(0);

  // Stage 03 — Authority Priority Queue & Proof Verification
  const proofCases = t.home.proof.cases;
  const [proofIdx, setProofIdx] = useState(0);
  const [sliderPosition, setSliderPosition] = useState(52);
  const [isDraggingSlider, setIsDraggingSlider] = useState(false);
  const [activeLifecycleStep, setActiveLifecycleStep] = useState<number>(2);
  const sliderContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stop = () => setIsDraggingSlider(false);
    window.addEventListener("mouseup", stop);
    window.addEventListener("touchend", stop);
    return () => {
      window.removeEventListener("mouseup", stop);
      window.removeEventListener("touchend", stop);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {}
      }
    };
  }, []);

  const voiceQuote =
    voiceLang === "te"
      ? journey.voiceSampleQuoteTe
      : voiceLang === "hi"
      ? journey.voiceSampleQuoteHi
      : journey.voiceSampleQuoteEn;

  const effectiveDraftDescription = useMemo(() => {
    if (draftText.trim().length > 0) return draftText.trim();
    if (inputMode === "photo") {
      return samplePhotoKey === "garbage"
        ? "Overflowing waste heap blocking sidewalk near central market corridor."
        : journey.photoCaption;
    }
    if (inputMode === "voice") return voiceQuote;
    return journey.voiceSampleQuoteEn;
  }, [draftText, inputMode, samplePhotoKey, voiceQuote, journey]);

  const liveDraftPrediction = useMemo(
    () => classifyLiveInput(effectiveDraftDescription, inputMode, selectedWard),
    [effectiveDraftDescription, inputMode, selectedWard]
  );

  const syntheticDraftComplaint: EnrichedComplaint = useMemo(
    () => ({
      id: "your-live-draft",
      title: liveDraftPrediction.summary,
      summary: liveDraftPrediction.summary,
      description: effectiveDraftDescription,
      category: liveDraftPrediction.category,
      severity: liveDraftPrediction.severity,
      priorityScore: liveDraftPrediction.score,
      priorityReasoning: liveDraftPrediction.reasoning,
      keywords: liveDraftPrediction.keywords,
      status: "reported",
      location: {
        lat: 17.7285,
        lng: 83.315,
        address: `Ward ${selectedWard} Corridor`,
        ward: selectedWard,
      },
      imageURLs:
        inputMode === "photo"
          ? [
              uploadedPreview ||
                (samplePhotoKey === "garbage" ? "/before-garbage.jpg" : "/before-pothole.jpg"),
            ]
          : [],
      voiceURL: null,
      createdBy: "citizen-preview",
      createdAt: new Date(0),
      updatedAt: new Date(0),
      isLiveDraft: true,
    }),
    [
      liveDraftPrediction,
      effectiveDraftDescription,
      selectedWard,
      inputMode,
      uploadedPreview,
      samplePhotoKey,
    ]
  );

  const inspectPool = useMemo(() => {
    const sorted = [...complaints]
      .sort((a, b) => (Number(b.priorityScore) || 0) - (Number(a.priorityScore) || 0))
      .slice(0, 2) as EnrichedComplaint[];
    return [syntheticDraftComplaint, ...sorted];
  }, [syntheticDraftComplaint, complaints]);

  const activeIssue = inspectPool[inspectIdx % Math.max(1, inspectPool.length)];

  const matchingClusterCount = useMemo(() => {
    if (!activeIssue) return 0;
    return complaints.filter(
      (c) => c.category === activeIssue.category && c.status !== "resolved"
    ).length;
  }, [complaints, activeIssue]);

  const rankedQueue = useMemo(() => {
    const merged = [syntheticDraftComplaint, ...complaints.slice(0, 6)];
    return [...merged]
      .sort((a, b) => (Number(b.priorityScore) || 0) - (Number(a.priorityScore) || 0))
      .slice(0, 4);
  }, [syntheticDraftComplaint, complaints]);

  const handleToggleMic = () => {
    setSpeechNotice(null);
    if (isRecording && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      setIsRecording(false);
      return;
    }

    const speechWindow = window as WindowWithSpeech;
    const SpeechRec = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;

    if (!SpeechRec) {
      setDraftText(voiceQuote);
      setSpeechNotice("Live mic requires Chrome/Edge; loaded regional voice preset instead.");
      return;
    }

    try {
      const recognition = new SpeechRec();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = SPEECH_LANG_MAP[voiceLang] || "en-IN";
      recognition.onstart = () => setIsRecording(true);
      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let transcript = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        if (transcript.trim()) {
          setDraftText(transcript.trim());
        }
      };
      recognition.onerror = () => {
        setIsRecording(false);
        setDraftText((prev) => prev || voiceQuote);
      };
      recognition.onend = () => setIsRecording(false);
      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsRecording(false);
      setDraftText(voiceQuote);
    }
  };

  const handleFileSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (uploadedPreview) URL.revokeObjectURL(uploadedPreview);
    setUploadedPreview(URL.createObjectURL(file));
    setInputMode("photo");
  };

  const activeProof = proofCases[proofIdx % Math.max(1, proofCases.length)];
  const activePair =
    RESOLUTION_PAIR_IMAGES[activeProof?.id || "pothole-road"] ||
    RESOLUTION_PAIR_IMAGES["pothole-road"];

  const updateSlider = (clientX: number) => {
    if (!sliderContainerRef.current) return;
    const rect = sliderContainerRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(clientX - rect.left, rect.width));
    setSliderPosition(Math.round((x / Math.max(1, rect.width)) * 100));
  };

  const handleSliderMouseMove = (e: ReactMouseEvent) => {
    if (isDraggingSlider) updateSlider(e.clientX);
  };

  const handleSliderTouchMove = (e: ReactTouchEvent) => {
    if (isDraggingSlider && e.touches[0]) updateSlider(e.touches[0].clientX);
  };

  const stages = [
    {
      id: "report" as StageId,
      number: "01",
      label: journey.stepReportLabel,
      title: journey.stepReportTitle,
      description: journey.stepReportDesc,
    },
    {
      id: "understand" as StageId,
      number: "02",
      label: journey.stepUnderstandLabel,
      title: journey.stepUnderstandTitle,
      description: journey.stepUnderstandDesc,
    },
    {
      id: "action" as StageId,
      number: "03",
      label: journey.stepActionLabel,
      title: journey.stepActionTitle,
      description: journey.stepActionDesc,
    },
  ];

  const currentStage = stages.find((s) => s.id === activeStage) || stages[0];

  const lifecycleSteps: { key: ComplaintStatus; label: string }[] = [
    { key: "reported", label: journey.statusReported },
    { key: "under_review", label: journey.statusReview },
    { key: "assigned", label: journey.statusAssigned },
    { key: "resolved", label: journey.statusResolved },
  ];

  const draftHref = `/citizen/new?draft=${encodeURIComponent(effectiveDraftDescription)}`;

  const activeIssueArtwork =
    activeIssue?.imageURLs?.[0] ||
    CATEGORY_ARTWORK_PATHS[activeIssue?.category || "other"] ||
    CATEGORY_ARTWORK_PATHS.other;

  return (
    <div className="space-y-10 lg:space-y-12">
      {/* Unified Editorial Header */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-end border-b border-border/80 pb-8">
        <div className="lg:col-span-7 space-y-3.5">
          <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-blue-600 inline-block" />
            <span>{t.home.howItWorks.eyebrow}</span>
          </div>
          <h2 className="text-3xl sm:text-5xl lg:text-[50px] font-semibold tracking-[-0.032em] leading-[1.06] text-foreground">
            {t.home.howItWorks.titleStart}{" "}
            <span className="font-editorial italic font-normal text-blue-600 dark:text-blue-400">
              {t.home.howItWorks.titleEmphasis}
            </span>
          </h2>
        </div>

        <div className="lg:col-span-5 lg:pb-1">
          <p className="text-base sm:text-lg text-muted-foreground leading-relaxed">
            {t.home.howItWorks.subtitle}
          </p>
        </div>
      </div>

      {/* Compact Stage Navigation Bar + Active Stage Context */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <LayoutGroup id="workflow-stage-bar">
          <div
            className="w-full sm:w-auto grid grid-cols-3 sm:inline-flex items-center gap-1 sm:gap-1.5 p-1 sm:p-1.5 rounded-2xl border border-border bg-card shadow-xs self-start"
            role="tablist"
            aria-label={t.home.howItWorks.eyebrow}
          >
            {stages.map((stage) => {
              const active = activeStage === stage.id;
              return (
                <button
                  key={stage.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveStage(stage.id)}
                  className={`relative z-10 inline-flex items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-4 py-2 rounded-xl text-[11px] sm:text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? "text-background font-semibold"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="workflow-stage-pill"
                      transition={{ type: "spring", stiffness: 460, damping: 35 }}
                      className="absolute inset-0 -z-10 rounded-xl bg-foreground"
                    />
                  )}
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      active ? "text-blue-400 dark:text-blue-600" : "text-muted-foreground"
                    }`}
                  >
                    {stage.number}
                  </span>
                  <span>{stage.label}</span>
                </button>
              );
            })}
          </div>
        </LayoutGroup>

        <AnimatePresence mode="wait">
          <motion.div
            key={currentStage.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            className="max-w-xl space-y-1"
          >
            <h3 className="text-base sm:text-lg font-semibold text-foreground">
              {currentStage.title}
            </h3>
            <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
              {currentStage.description}
            </p>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Interactive Live Product Studio Surface */}
      <div className="rounded-3xl border border-border bg-card shadow-[0_24px_70px_-28px_rgba(15,23,42,0.14)] dark:shadow-[0_28px_72px_-28px_rgba(0,0,0,0.65)] overflow-hidden">
        {/* Flat Workspace Header Bar */}
        <div className="px-5 sm:px-8 py-3.5 border-b border-border/80 bg-muted/30 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
            <span className="h-2 w-2 rounded-full bg-blue-600 animate-pulse" />
            <span>
              {currentStage.number} · {currentStage.label}
            </span>
          </div>

          <div className="flex items-center gap-3 text-[11px] font-mono text-muted-foreground">
            {activeStage === "report" && (
              <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                <CivicPinGlyph className="w-3.5 h-3.5" />
                <span>{journey.photoGpsTag}</span>
              </span>
            )}
            {activeStage === "understand" && (
              <span>{t.home.howItWorks.prioritizeStatus}</span>
            )}
            {activeStage === "action" && (
              <span className="text-emerald-700 dark:text-emerald-400">
                {t.home.howItWorks.verifyStatus}
              </span>
            )}
          </div>
        </div>

        <AnimatePresence mode="wait">
          {/* ==============================================================
              STAGE 01 — LIVE MULTIMODAL REPORTER WORKSPACE
             ============================================================== */}
          {activeStage === "report" && (
            <motion.div
              key="workspace-report"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.24 }}
              className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-border/80"
            >
              {/* Left Input Studio: Live Voice Dictation / Real Photo Upload / Editable Text */}
              <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex items-center gap-1 p-1 rounded-xl border border-border bg-muted/40">
                    {(
                      [
                        { id: "voice", label: journey.modeVoice, Icon: CivicVoiceGlyph },
                        { id: "photo", label: journey.modePhoto, Icon: CivicCameraGlyph },
                        { id: "text", label: journey.modeText, Icon: CivicTextGlyph },
                      ] as const
                    ).map(({ id, label, Icon }) => {
                      const active = inputMode === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setInputMode(id)}
                          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                            active
                              ? "bg-card text-foreground shadow-xs border border-border/70"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          <Icon className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Ward Selector for Real Localization */}
                  <select
                    aria-label={t.common.ward}
                    value={selectedWard}
                    onChange={(e) => setSelectedWard(e.target.value)}
                    className="px-3 py-1.5 rounded-lg border border-border bg-background text-xs font-medium text-foreground outline-none"
                  >
                    {gvmcWards.slice(0, 12).map((w) => (
                      <option key={w.wardNumber} value={w.wardNumber}>
                        {w.wardNumber === "other"
                          ? w.wardName
                          : `${t.common.ward} ${w.wardNumber} (${w.wardName})`}
                      </option>
                    ))}
                  </select>
                </div>

                {inputMode === "voice" && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="inline-flex items-center gap-1 rounded-lg border border-border bg-background p-0.5">
                        {(
                          [
                            { id: "en", label: "EN-IN" },
                            { id: "te", label: "తెలుగు" },
                            { id: "hi", label: "हिन्दी" },
                          ] as const
                        ).map((lang) => (
                          <button
                            key={lang.id}
                            type="button"
                            onClick={() => {
                              setVoiceLang(lang.id);
                              setDraftText("");
                            }}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                              voiceLang === lang.id
                                ? "bg-blue-600 text-white"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            {lang.label}
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={handleToggleMic}
                        className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                          isRecording
                            ? "bg-red-600 text-white animate-pulse"
                            : "bg-blue-600/12 text-blue-700 dark:text-blue-300 border border-blue-500/30 hover:bg-blue-600 hover:text-white"
                        }`}
                      >
                        {isRecording ? (
                          <MicOff className="w-3.5 h-3.5" />
                        ) : (
                          <CivicVoiceGlyph className="w-3.5 h-3.5" />
                        )}
                        <span>{isRecording ? "Stop Listening" : "Speak Live"}</span>
                      </button>
                    </div>

                    <div className="text-blue-600 dark:text-blue-400">
                      <VoiceWaveformSVG active={true} />
                    </div>

                    {speechNotice && (
                      <p className="text-[11px] font-mono text-muted-foreground">{speechNotice}</p>
                    )}

                    <p className="font-editorial italic text-xl sm:text-2xl leading-relaxed text-foreground">
                      &ldquo;{effectiveDraftDescription}&rdquo;
                    </p>
                  </div>
                )}

                {inputMode === "photo" && (
                  <div className="space-y-4">
                    <div className="relative w-full aspect-[16/9] rounded-2xl overflow-hidden bg-muted border border-border">
                      <Image
                        src={
                          uploadedPreview ||
                          (samplePhotoKey === "garbage"
                            ? "/before-garbage.jpg"
                            : "/before-pothole.jpg")
                        }
                        alt={journey.photoCaption}
                        fill
                        unoptimized
                        className="object-cover"
                        sizes="(max-width: 1024px) 100vw, 640px"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setUploadedPreview(null);
                            setSamplePhotoKey("pothole");
                          }}
                          className={`px-3 py-1 rounded-md text-xs font-medium border cursor-pointer ${
                            !uploadedPreview && samplePhotoKey === "pothole"
                              ? "bg-foreground text-background border-foreground"
                              : "bg-card text-muted-foreground border-border"
                          }`}
                        >
                          Road Hazard Sample
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setUploadedPreview(null);
                            setSamplePhotoKey("garbage");
                          }}
                          className={`px-3 py-1 rounded-md text-xs font-medium border cursor-pointer ${
                            !uploadedPreview && samplePhotoKey === "garbage"
                              ? "bg-foreground text-background border-foreground"
                              : "bg-card text-muted-foreground border-border"
                          }`}
                        >
                          Sanitation Sample
                        </button>
                      </div>

                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-background hover:bg-muted text-xs font-semibold cursor-pointer">
                        <UploadCloud className="w-3.5 h-3.5 text-blue-600" />
                        <span>Upload Your Photo</span>
                        <input
                          type="file"
                          accept="image/png, image/jpeg, image/jpg"
                          onChange={handleFileSelect}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                )}

                {inputMode === "text" && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="home-preview-reporter-text"
                        className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground"
                      >
                        {journey.textFieldLabel}
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setDraftText(
                            "Overflowing garbage blocking the street near primary school gate for 4 days"
                          )
                        }
                        className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        Try Sample Report
                      </button>
                    </div>
                    <textarea
                      id="home-preview-reporter-text"
                      rows={4}
                      value={draftText}
                      onChange={(e) => setDraftText(e.target.value)}
                      placeholder={journey.voiceSampleQuoteEn}
                      className="w-full rounded-xl border border-border bg-background p-4 text-sm text-foreground leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-600/40"
                    />
                  </div>
                )}
              </div>

              {/* Right Live Intelligence Preview + Immediate Continue Action */}
              <div className="lg:col-span-5 p-6 sm:p-8 lg:p-10 bg-muted/15 flex flex-col justify-between gap-6">
                <div className="space-y-5">
                  <div className="flex items-center justify-between border-b border-border/70 pb-3">
                    <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                      {t.home.howItWorks.voiceTag}
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                      LIVE ANALYSIS READY
                    </span>
                  </div>

                  {/* Symbolic Category Artwork Preview Thumbnail + Metadata */}
                  <div className="flex items-center gap-4">
                    <div className="relative w-16 h-16 rounded-xl overflow-hidden shrink-0 border border-border">
                      <Image
                        src={
                          inputMode === "photo"
                            ? uploadedPreview ||
                              (samplePhotoKey === "garbage"
                                ? "/before-garbage.jpg"
                                : "/before-pothole.jpg")
                            : CATEGORY_ARTWORK_PATHS[liveDraftPrediction.category]
                        }
                        alt={t.categoryLabels[liveDraftPrediction.category]}
                        fill
                        unoptimized
                        className="object-cover"
                      />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground block">
                        {t.categoryLabels[liveDraftPrediction.category]}
                      </span>
                      <p className="text-sm font-semibold text-foreground line-clamp-2">
                        {liveDraftPrediction.summary}
                      </p>
                    </div>
                  </div>

                  <dl className="space-y-3 text-sm pt-2 border-t border-border/60">
                    <div className="flex items-center justify-between gap-4">
                      <dt className="text-muted-foreground">{journey.scoreLabel}</dt>
                      <dd className="font-mono text-xs font-semibold tabular-nums">
                        {liveDraftPrediction.score}/100 ·{" "}
                        <span
                          style={{
                            color: getReadablePriorityColor(
                              liveDraftPrediction.score,
                              "reported"
                            ),
                          }}
                        >
                          {t.severityLabels[liveDraftPrediction.severity]}
                        </span>
                      </dd>
                    </div>

                    <div className="flex items-center justify-between gap-4">
                      <dt className="text-muted-foreground">{t.common.location}</dt>
                      <dd className="font-medium text-foreground">
                        {t.common.ward} {selectedWard}
                      </dd>
                    </div>

                    <div className="flex items-center justify-between gap-4">
                      <dt className="text-muted-foreground">Similar Open Reports</dt>
                      <dd className="font-mono text-xs text-blue-600 dark:text-blue-400 font-semibold">
                        {
                          complaints.filter(
                            (c) =>
                              c.category === liveDraftPrediction.category &&
                              c.status !== "resolved"
                          ).length
                        }{" "}
                        active matches
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="space-y-2.5 pt-4 border-t border-border/70">
                  <button
                    type="button"
                    onClick={() => {
                      setInspectIdx(0);
                      setActiveStage("understand");
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-foreground hover:opacity-90 text-background text-sm font-semibold transition-opacity cursor-pointer"
                  >
                    <span>Inspect AI Analysis &amp; Matches</span>
                    <CivicArrowRightGlyph className="w-4 h-4" />
                  </button>

                  <Link
                    href={draftHref}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
                  >
                    <CivicReportGlyph className="w-3.5 h-3.5" />
                    <span>{journey.openReporterCta}</span>
                  </Link>
                </div>
              </div>
            </motion.div>
          )}

          {/* ==============================================================
              STAGE 02 — LIVE INTELLIGENCE & NEIGHBORHOOD CLUSTER MATCH
             ============================================================== */}
          {activeStage === "understand" && (
            <motion.div
              key="workspace-understand"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.24 }}
              className="divide-y divide-border/80"
            >
              {/* Record Switcher: Your Draft vs Live Civic Records */}
              <div className="px-6 sm:px-8 lg:px-10 py-4 bg-muted/15 flex flex-wrap items-center justify-between gap-3">
                <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                  {journey.selectSampleHint}
                </span>
                <div className="flex flex-wrap gap-2">
                  {inspectPool.map((item, idx) => {
                    const selected = idx === inspectIdx % inspectPool.length;
                    const marker = getJanVoiceMarkerStyle(item.priorityScore, item.status);
                    return (
                      <button
                        key={item.id || idx}
                        type="button"
                        onClick={() => setInspectIdx(idx)}
                        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium transition-all cursor-pointer max-w-[260px] ${
                          selected
                            ? "bg-foreground text-background border-foreground"
                            : "bg-card text-muted-foreground border-border hover:text-foreground"
                        }`}
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: marker.bg }}
                        />
                        <span className="truncate">
                          {item.isLiveDraft ? `Your Draft: ${item.title}` : item.title}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {activeIssue && (
                <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-border/80">
                  <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 space-y-6">
                    <div className="flex items-start gap-4">
                      <div className="relative w-20 h-24 rounded-2xl overflow-hidden shrink-0 border border-border shadow-xs">
                        <Image
                          src={activeIssueArtwork}
                          alt={activeIssue.title}
                          fill
                          unoptimized
                          className="object-cover"
                        />
                      </div>

                      <div className="space-y-2 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-blue-600 dark:text-blue-400 font-semibold">
                            {journey.summaryLabel}
                          </span>
                          <span className="font-mono text-[11px] text-muted-foreground">
                            · {t.categoryLabels[activeIssue.category as ComplaintCategory]}
                          </span>
                        </div>

                        <h4 className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground leading-snug">
                          {activeIssue.summary || activeIssue.title}
                        </h4>
                      </div>
                    </div>

                    <p className="text-sm text-muted-foreground leading-relaxed">
                      {activeIssue.description}
                    </p>

                    <div className="pt-2 space-y-2.5">
                      <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground block">
                        {journey.keywordsLabel} &amp; Pattern Match
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        {(
                          activeIssue.keywords || [
                            t.categoryLabels[activeIssue.category],
                            `${t.common.ward} ${activeIssue.location?.ward || "2"}`,
                            t.severityLabels[activeIssue.severity],
                          ]
                        ).map((kw, i) => (
                          <span
                            key={`${kw}-${i}`}
                            className="font-mono text-xs px-3 py-1 rounded-lg border border-border bg-muted/40 text-foreground"
                          >
                            {kw}
                          </span>
                        ))}

                        <span className="font-mono text-xs px-3 py-1 rounded-lg border border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300 font-semibold">
                          Cluster Match: {matchingClusterCount} open reports
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="lg:col-span-5 p-6 sm:p-8 lg:p-10 bg-muted/15 flex flex-col justify-between gap-6">
                    <div className="space-y-5">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground block">
                            {journey.scoreLabel}
                          </span>
                          <div className="text-5xl font-semibold tracking-tight text-foreground tabular-nums mt-1.5">
                            {activeIssue.priorityScore}
                            <span className="text-lg font-normal text-muted-foreground">/100</span>
                          </div>
                        </div>

                        <span
                          className="px-3 py-1 rounded-full font-mono text-xs font-semibold uppercase"
                          style={{
                            backgroundColor: `${getReadablePriorityColor(
                              activeIssue.priorityScore,
                              activeIssue.status
                            )}1F`,
                            color: getReadablePriorityColor(
                              activeIssue.priorityScore,
                              activeIssue.status
                            ),
                          }}
                        >
                          {t.severityLabels[activeIssue.severity] || activeIssue.severity}
                        </span>
                      </div>

                      <div className="h-2.5 rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full rounded-full bg-blue-600 transition-all duration-500"
                          style={{
                            width: `${Math.min(100, Math.max(8, activeIssue.priorityScore))}%`,
                          }}
                        />
                      </div>

                      <div className="pt-3 border-t border-border/70 space-y-2">
                        <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground block">
                          {journey.reasoningLabel}
                        </span>
                        <p className="text-sm text-foreground/85 leading-relaxed">
                          {activeIssue.priorityReasoning ||
                            `Weighted dynamically by ${t.severityLabels[activeIssue.severity]} impact and Ward ${activeIssue.location?.ward || "2"} population tier.`}
                        </p>
                      </div>
                    </div>

                    <div className="pt-4 border-t border-border/70 flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => setActiveStage("action")}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-foreground hover:opacity-90 text-background text-xs sm:text-sm font-semibold transition-opacity cursor-pointer"
                      >
                        <span>View Authority Queue &amp; Proof</span>
                        <CivicArrowRightGlyph className="w-3.5 h-3.5" />
                      </button>

                      <Link
                        href={draftHref}
                        className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        {journey.openReporterCta}
                      </Link>
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          )}

          {/* ==============================================================
              STAGE 03 — RANKED AUTHORITY QUEUE & STREET VERIFICATION PROOF
             ============================================================== */}
          {activeStage === "action" && (
            <motion.div
              key="workspace-action"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.24 }}
              className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-border/80"
            >
              {/* Left Column: Ranked Live Queue (including user's analyzed draft!) + Status Stepper */}
              <div className="lg:col-span-5 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-6">
                <div className="space-y-5">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                        {journey.queueLabel}
                      </span>
                      <span className="font-mono text-[10px] text-blue-600 dark:text-blue-400 font-semibold">
                        RANKED BY IMPACT
                      </span>
                    </div>

                    <div className="divide-y divide-border/75 border-y border-border/75">
                      {rankedQueue.map((item, idx) => {
                        const marker = getJanVoiceMarkerStyle(item.priorityScore, item.status);
                        const isDraft = (item as EnrichedComplaint).isLiveDraft;
                        return (
                          <div
                            key={`${item.id || idx}-${idx}`}
                            className={`py-3 px-2.5 flex items-center justify-between gap-3 ${
                              isDraft ? "bg-blue-600/[0.06] border-l-2 border-blue-600" : ""
                            }`}
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-[11px] font-bold text-muted-foreground">
                                  #{idx + 1}
                                </span>
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: marker.bg }}
                                />
                                <p className="text-xs sm:text-sm font-semibold text-foreground truncate">
                                  {isDraft ? `Your Draft: ${item.title}` : item.title}
                                </p>
                              </div>
                              <p className="font-mono text-[10px] text-muted-foreground pl-5">
                                {t.common.ward} {item.location?.ward || "2"} ·{" "}
                                {isDraft
                                  ? lifecycleSteps[activeLifecycleStep]?.label
                                  : t.statusLabels[item.status] || item.status}
                              </p>
                            </div>

                            <span className="font-mono text-xs font-bold tabular-nums text-foreground shrink-0">
                              {item.priorityScore}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Interactive Resolution Stage Pipeline */}
                  <div className="space-y-2.5">
                    <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground block">
                      {journey.statusPipelineLabel}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {lifecycleSteps.map((step, i) => {
                        const reached = i <= activeLifecycleStep;
                        return (
                          <button
                            key={step.key}
                            type="button"
                            onClick={() => setActiveLifecycleStep(i)}
                            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                              reached
                                ? i === 3
                                  ? "border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                                  : "border-blue-500/35 bg-blue-500/10 text-blue-700 dark:text-blue-300"
                                : "border-border bg-background text-muted-foreground"
                            }`}
                          >
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                reached
                                  ? i === 3
                                    ? "bg-emerald-500"
                                    : "bg-blue-600"
                                  : "bg-muted-foreground/30"
                              }`}
                            />
                            <span className="whitespace-nowrap">{step.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-border/70 flex flex-wrap items-center justify-between gap-3">
                  <Link
                    href="/gallery"
                    className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-foreground hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                  >
                    <CivicGalleryGlyph className="w-4 h-4 text-blue-600" />
                    <span>{journey.openGalleryCta}</span>
                  </Link>

                  <Link
                    href="/mp"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-foreground hover:opacity-90 text-background text-xs sm:text-sm font-semibold transition-opacity"
                  >
                    <CivicDashboardGlyph className="w-4 h-4" />
                    <span>{journey.openDashboardCta}</span>
                    <CivicArrowRightGlyph className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>

              {/* Right Column: Before & After Proof Comparison with Case Selector */}
              <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 bg-muted/15 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-2">
                    {proofCases.map((item, idx) => {
                      const selected = idx === proofIdx % proofCases.length;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setProofIdx(idx);
                            setSliderPosition(52);
                          }}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                            selected
                              ? "bg-card text-foreground border-blue-600/60 shadow-xs"
                              : "bg-transparent text-muted-foreground border-border/80 hover:text-foreground"
                          }`}
                        >
                          <CivicVerifiedSeal className="w-3.5 h-3.5 text-emerald-600" />
                          <span>{item.title}</span>
                        </button>
                      );
                    })}
                  </div>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {activeProof?.ward}
                  </span>
                </div>

                <div
                  ref={sliderContainerRef}
                  role="slider"
                  tabIndex={0}
                  aria-label={journey.beforeAfterSliderLabel}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={sliderPosition}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowLeft") setSliderPosition((p) => Math.max(0, p - 5));
                    if (e.key === "ArrowRight") setSliderPosition((p) => Math.min(100, p + 5));
                  }}
                  onMouseDown={(e) => {
                    setIsDraggingSlider(true);
                    updateSlider(e.clientX);
                  }}
                  onTouchStart={(e) => {
                    if (!e.touches[0]) return;
                    setIsDraggingSlider(true);
                    updateSlider(e.touches[0].clientX);
                  }}
                  onMouseMove={handleSliderMouseMove}
                  onTouchMove={handleSliderTouchMove}
                  className="relative w-full aspect-[16/10] rounded-2xl overflow-hidden border border-border cursor-ew-resize select-none bg-muted"
                >
                  <Image
                    src={activePair.after}
                    alt={`${activeProof?.title} — ${t.home.proof.afterLabel}`}
                    fill
                    className="object-cover"
                    draggable={false}
                    sizes="(max-width: 1024px) 100vw, 720px"
                  />

                  <div className="absolute bottom-3 right-3 z-10 bg-black/80 text-white px-2.5 py-1 rounded-md border border-white/15 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    <span className="font-mono text-[10px] uppercase tracking-wider">
                      {t.home.proof.afterLabel}
                    </span>
                  </div>

                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      clipPath: `polygon(0 0, ${sliderPosition}% 0, ${sliderPosition}% 100%, 0 100%)`,
                    }}
                  >
                    <Image
                      src={activePair.before}
                      alt={`${activeProof?.title} — ${t.home.proof.beforeLabel}`}
                      fill
                      className="object-cover"
                      draggable={false}
                      sizes="(max-width: 1024px) 100vw, 720px"
                    />
                    <div className="absolute bottom-3 left-3 z-10 bg-black/80 text-white px-2.5 py-1 rounded-md border border-white/15 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-rose-500" />
                      <span className="font-mono text-[10px] uppercase tracking-wider">
                        {t.home.proof.beforeLabel}
                      </span>
                    </div>
                  </div>

                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_12px_rgba(0,0,0,0.65)] z-20 pointer-events-none"
                    style={{ left: `${sliderPosition}%`, transform: "translateX(-50%)" }}
                  >
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-card border border-border shadow-md flex items-center justify-center text-foreground">
                      <MoveHorizontal className="w-3.5 h-3.5" />
                    </div>
                  </div>
                </div>

                <p className="text-right font-mono text-[11px] text-muted-foreground tabular-nums">
                  {t.home.proof.dragHint} ({sliderPosition}%)
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
