"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/auth/AuthContext";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Button } from "@/components/ui/button";
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Loader2,
  MicOff,
  RotateCcw,
  Sparkles,
  Square,
  UploadCloud,
  X,
} from "lucide-react";
import gvmcWards from "@/lib/data/gvmc-wards.json";
import { isDemoMode, saveDemoComplaint } from "@/lib/demo/demoData";
import { emitRecognitionRefresh } from "@/lib/recognition/client";
import { injectComplaintIntoLiveCache } from "@/lib/hooks/useLiveComplaints";
import { useUIStore } from "@/store/useUIStore";
import { useI18n } from "@/lib/i18n/I18nContext";
import {
  LocationPicker,
  SelectedLocationState,
} from "@/components/maps/LocationPicker";
import {
  Complaint,
  ComplaintCategory,
  ComplaintSeverity,
} from "@/types";
import {
  CivicCameraGlyph,
  CivicVoiceGlyph,
} from "@/components/icons/CivicIcons";

interface ComplaintFormValues {
  description: string;
  address: string;
  ward: string;
}

interface StructuredPreview {
  detectedLanguage: string;
  translatedText: string;
  title: string;
  summary: string;
  keywords: string[];
  category: ComplaintCategory;
  severity: ComplaintSeverity;
  uncertainDetails: string[];
  modelUsed: string;
  isFallback: boolean;
}

const MAX_RECORDING_SECONDS = 90;

function pickBestAudioMimeType(): string {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return "audio/webm";
  }
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/ogg;codecs=opus",
    "audio/mp4",
  ];
  return candidates.find((c) => MediaRecorder.isTypeSupported(c)) || "audio/webm";
}

function generateIdKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID().replace(/-/g, "").slice(0, 24);
  }
  return `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function NewComplaintContent() {
  const { user, firebaseUser, isDemo, error: authError, signInWithGoogle, signInAsDemo } = useAuth();
  const { selectedAvatarId, publicUsername, isPublicProfile, displayMode, publicName, profileSetup } =
    useUIStore();
  const { locale, t } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialDraft = searchParams?.get("draft") || "";

  // Voice capture & transcription state (`RECORD -> TRANSCRIBE -> REVIEW -> STRUCTURE -> CONFIRM -> SUBMIT`)
  const [voiceStage, setVoiceStage] = useState<
    "idle" | "recording" | "transcribing" | "review" | "error"
  >("idle");
  const [voiceLangHint, setVoiceLangHint] = useState<"auto" | "te" | "hi" | "en">("auto");
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceStatusNote, setVoiceStatusNote] = useState<string | null>(null);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);
  const [attachVoiceAudio, setAttachVoiceAudio] = useState(false);
  const [originalTranscript, setOriginalTranscript] = useState<string | undefined>(undefined);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cancelledRef = useRef(false);
  const activeSessionIdRef = useRef<string>("");

  // Structure & confirmation state
  const [structuring, setStructuring] = useState(false);
  const [structuredPreview, setStructuredPreview] = useState<StructuredPreview | null>(null);
  const [confirmedCategory, setConfirmedCategory] = useState<ComplaintCategory | "">("");
  const [confirmedSeverity, setConfirmedSeverity] = useState<ComplaintSeverity | "">("");
  const [userConfirmedDetails, setUserConfirmedDetails] = useState(false);

  // Location accuracy state
  const [locationState, setLocationState] = useState<SelectedLocationState>({
    lat: null,
    lng: null,
    locationSource: "manual",
    locationConfirmed: false,
  });

  // Photo evidence & submit state
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formNotice, setFormNotice] = useState<string | null>(null);
  const idempotencyKeyRef = useRef<string>(generateIdKey());

  const complaintSchema = useMemo(
    () =>
      z.object({
        description: z.string().min(10, t.citizen.newForm.validationDescription),
        address: z.string().min(5, t.citizen.newForm.validationAddress),
        ward: z.string().min(1, t.citizen.newForm.validationWard),
      }),
    [
      t.citizen.newForm.validationDescription,
      t.citizen.newForm.validationAddress,
      t.citizen.newForm.validationWard,
    ]
  );

  const {
    register,
    handleSubmit,
    formState: { errors },
    setValue,
    getValues,
    watch,
  } = useForm<ComplaintFormValues>({
    resolver: zodResolver(complaintSchema),
    defaultValues: {
      description: initialDraft,
      address: "",
      ward: "",
    },
  });

  const watchedDescription = watch("description");
  const watchedAddress = watch("address");
  const watchedWard = watch("ward");

  useEffect(() => {
    if (!user && (isDemo || isDemoMode())) {
      signInAsDemo("citizen");
    }
  }, [user, isDemo, signInAsDemo]);

  const stopTracksAndTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((tr) => tr.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopTracksAndTimer();
      if (recordedAudioUrl) URL.revokeObjectURL(recordedAudioUrl);
    };
  }, [stopTracksAndTimer, recordedAudioUrl]);

  const getBearerHeader = useCallback(async (): Promise<Record<string, string>> => {
    if (firebaseUser) {
      const token = await firebaseUser.getIdToken();
      return { Authorization: `Bearer ${token}` };
    }
    return {};
  }, [firebaseUser]);

  const runTranscribe = useCallback(
    async (blob: Blob, sessionId: string) => {
      setVoiceStage("transcribing");
      setVoiceError(null);
      setVoiceStatusNote("Transcribing speech cleanly with Gemini...");

      try {
        const fd = new FormData();
        const ext = blob.type.includes("ogg")
          ? "ogg"
          : blob.type.includes("mp4")
            ? "m4a"
            : "webm";
        fd.append("audio", blob, `voice-${sessionId}.${ext}`);
        fd.append("sessionId", sessionId);
        fd.append(
          "languageHint",
          voiceLangHint === "auto"
            ? locale === "te"
              ? "te"
              : locale === "hi"
                ? "hi"
                : "auto"
            : voiceLangHint
        );
        if (user?.uid) fd.append("demoUid", user.uid);

        const authHeaders = await getBearerHeader();
        const res = await fetch("/api/transcribe", {
          method: "POST",
          headers: authHeaders,
          body: fd,
        });

        // Ignore stale out-of-order response from an earlier recording session
        if (activeSessionIdRef.current !== sessionId) return;

        const data = (await res.json()) as {
          sessionId?: string;
          transcript?: string;
          uncertain?: boolean;
          message?: string;
          error?: string;
        };

        if (!res.ok) {
          throw new Error(data.error || `Transcription failed (HTTP ${res.status})`);
        }

        const verbatim = (data.transcript || "").trim();
        if (!verbatim) {
          setVoiceStage("error");
          setVoiceError(
            data.message ||
              "No clear speech detected in this recording. Please re-record or type your complaint."
          );
          setVoiceStatusNote(null);
          return;
        }

        // Preserve original verbatim transcript separately, and cleanly replace session text (never duplicate/append!)
        setOriginalTranscript(verbatim);
        setValue("description", verbatim, { shouldValidate: true });
        setStructuredPreview(null);
        setUserConfirmedDetails(false);
        setVoiceStage("review");
        setVoiceStatusNote(
          data.uncertain
            ? "Transcription completed with some uncertainty. Please check and edit any words below."
            : "Transcription complete. Review your original words below before structuring."
        );
      } catch (err) {
        if (activeSessionIdRef.current !== sessionId) return;
        setVoiceStage("error");
        setVoiceStatusNote(null);
        setVoiceError(
          err instanceof Error
            ? err.message
            : "Could not transcribe recording. Please retry or type manually."
        );
      }
    },
    [getBearerHeader, locale, setValue, user?.uid, voiceLangHint]
  );

  const startRecording = async () => {
    setVoiceError(null);
    setVoiceStatusNote(null);
    cancelledRef.current = false;

    if (!user) {
      setVoiceError("Please sign in first to record and transcribe voice complaints.");
      return;
    }

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== "function" ||
      typeof MediaRecorder === "undefined"
    ) {
      setVoiceError(
        "Audio recording is unavailable in this browser. Please type your complaint directly below."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const mimeType = pickBestAudioMimeType();
      const recorder = new MediaRecorder(stream, { mimeType });
      const sessionId = generateIdKey();
      activeSessionIdRef.current = sessionId;
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        stopTracksAndTimer();
        if (cancelledRef.current) return;
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || mimeType });
        if (blob.size < 256) {
          setVoiceStage("error");
          setVoiceError("Recording was too short. Hold and speak clearly before stopping.");
          return;
        }
        if (recordedAudioUrl) URL.revokeObjectURL(recordedAudioUrl);
        setRecordedBlob(blob);
        setRecordedAudioUrl(URL.createObjectURL(blob));
        void runTranscribe(blob, sessionId);
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setRecordingSeconds(0);
      setVoiceStage("recording");

      timerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => {
          const next = prev + 1;
          if (next >= MAX_RECORDING_SECONDS) {
            if (mediaRecorderRef.current?.state === "recording") {
              mediaRecorderRef.current.stop();
            }
          }
          return next;
        });
      }, 1000);
    } catch (err) {
      stopTracksAndTimer();
      setVoiceStage("error");
      const msg = err instanceof Error ? err.message : "";
      if (/denied|notallowed|permission/i.test(msg)) {
        setVoiceError(
          "Microphone permission was denied. Enable microphone access in browser settings or type below."
        );
      } else {
        setVoiceError("Could not start microphone capture. Check your mic or type below.");
      }
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      mediaRecorderRef.current.stop();
    }
  };

  const cancelRecording = () => {
    cancelledRef.current = true;
    activeSessionIdRef.current = "";
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      try {
        mediaRecorderRef.current.stop();
      } catch {}
    }
    stopTracksAndTimer();
    setVoiceStage("idle");
    setRecordingSeconds(0);
    setVoiceError(null);
    setVoiceStatusNote(null);
  };

  const handleStructurePreview = async () => {
    const desc = getValues("description").trim();
    if (desc.length < 10) {
      setFormNotice(t.citizen.newForm.validationDescription);
      return;
    }
    if (!user) {
      setFormNotice("Please sign in to analyze and submit your report.");
      return;
    }
    setFormNotice(null);
    setStructuring(true);
    try {
      const authHeaders = await getBearerHeader();
      const res = await fetch("/api/complaints/structure", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body: JSON.stringify({
          transcript: desc,
          ward: getValues("ward") || undefined,
          address: getValues("address") || undefined,
          demoUid: user.uid,
        }),
      });
      const json = (await res.json()) as {
        structured?: Omit<StructuredPreview, "modelUsed" | "isFallback">;
        modelUsed?: string;
        isFallback?: boolean;
        error?: string;
      };
      if (!res.ok || !json.structured) {
        throw new Error(json.error || "Could not structure report text.");
      }
      setStructuredPreview({
        ...json.structured,
        modelUsed: json.modelUsed || "gemini",
        isFallback: Boolean(json.isFallback),
      });
      setConfirmedCategory(json.structured.category);
      setConfirmedSeverity(json.structured.severity);
      setUserConfirmedDetails(false);
    } catch (err) {
      setFormNotice(err instanceof Error ? err.message : "Failed to extract structured preview.");
    } finally {
      setStructuring(false);
    }
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (file.size > 5 * 1024 * 1024) {
        setFormNotice(t.citizen.newForm.fileSizeAlert);
        return;
      }
      setFormNotice(null);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setImageFile(file);
      setPreviewUrl(URL.createObjectURL(file));
    }
  };

  const clearImage = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setImageFile(null);
    setPreviewUrl(null);
  };

  const onSubmit = async (data: ComplaintFormValues) => {
    setFormNotice(null);
    if (!user) {
      setFormNotice("Please sign in before submitting a civic report.");
      return;
    }
    if (
      locationState.lat === null ||
      locationState.lng === null ||
      (locationState.lat === 0 && locationState.lng === 0)
    ) {
      setFormNotice(
        "Please set the issue location first (GPS detect, search landmark, click map pin, or manual coordinates)."
      );
      return;
    }
    if (!locationState.locationConfirmed) {
      setFormNotice("Please click 'Confirm Location' after verifying the map pin and address.");
      return;
    }
    if (!userConfirmedDetails) {
      setFormNotice(
        "Please check the confirmation box below to verify your transcript, category, and location before submitting."
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const authHeaders = await getBearerHeader();
      const uploadedImageUrls: string[] = [];

      if (imageFile) {
        const uploadData = new FormData();
        uploadData.append("file", imageFile);
        uploadData.append("demoUid", user.uid);
        const uploadRes = await fetch("/api/upload", {
          method: "POST",
          headers: authHeaders,
          body: uploadData,
        });
        if (!uploadRes.ok) {
          const errJson = (await uploadRes.json().catch(() => ({}))) as { error?: string };
          throw new Error(errJson.error || "Photo upload failed. Please retry or remove photo.");
        }
        const uploadedJson = (await uploadRes.json()) as { url?: string };
        if (uploadedJson.url) uploadedImageUrls.push(uploadedJson.url);
      }

      let uploadedVoiceUrl: string | null = null;
      if (attachVoiceAudio && recordedBlob) {
        const audioData = new FormData();
        audioData.append("file", recordedBlob, `voice-${idempotencyKeyRef.current}.webm`);
        audioData.append("demoUid", user.uid);
        const vRes = await fetch("/api/upload", {
          method: "POST",
          headers: authHeaders,
          body: audioData,
        });
        if (vRes.ok) {
          const vJson = (await vRes.json()) as { url?: string };
          if (vJson.url) uploadedVoiceUrl = vJson.url;
        }
      }

      const effectiveSetup = user.profileSetup || profileSetup;
      const effectiveMode = user.displayMode || displayMode;
      const effectiveIsPublic =
        effectiveSetup === "complete" &&
        effectiveMode !== "private" &&
        (user.isPublicProfile ?? isPublicProfile);

      const consentedAuthorName = (() => {
        if (!effectiveIsPublic) return "";
        const stored = (user.publicName || publicName || "").trim();
        if (effectiveMode === "nickname") return stored;
        if (stored && stored.length >= 2) return stored;
        const full = (user.name || "").trim();
        if (!full || full.includes("@")) return "";
        if (effectiveMode === "first_initial") {
          const parts = full.split(/\s+/).filter(Boolean);
          return parts.length >= 2
            ? `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`
            : parts[0] || "";
        }
        return full;
      })();

      const payload = {
        description: data.description.trim(),
        ...(originalTranscript ? { originalTranscript } : {}),
        ...(structuredPreview?.title ? { titleOverride: structuredPreview.title } : {}),
        ...(confirmedCategory ? { categoryOverride: confirmedCategory } : {}),
        ...(confirmedSeverity ? { severityOverride: confirmedSeverity } : {}),
        imageURLs: uploadedImageUrls,
        voiceURL: uploadedVoiceUrl,
        location: {
          lat: locationState.lat,
          lng: locationState.lng,
          address: data.address.trim(),
          ward: data.ward,
          ...(locationState.accuracyMeters !== undefined
            ? { accuracyMeters: locationState.accuracyMeters }
            : {}),
          locationSource: locationState.locationSource,
          locationConfirmed: true,
        },
        idempotencyKey: idempotencyKeyRef.current,
        createdBy: user.uid,
        ...(consentedAuthorName.length >= 2
          ? {
              authorName: consentedAuthorName,
              authorAvatarId: selectedAvatarId,
              ...(publicUsername ? { authorPublicUsername: publicUsername } : {}),
            }
          : {}),
      };

      const response = await fetch("/api/complaints", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body: JSON.stringify(payload),
      });

      const resData = (await response.json()) as {
        complaint?: Complaint;
        error?: string;
        demoMode?: boolean;
      };
      if (!response.ok || !resData.complaint) {
        throw new Error(resData.error || `Submission failed (HTTP ${response.status})`);
      }

      if (resData.demoMode || isDemoMode()) {
        saveDemoComplaint(resData.complaint);
      }
      injectComplaintIntoLiveCache(resData.complaint);
      idempotencyKeyRef.current = generateIdKey();
      emitRecognitionRefresh();
      router.push("/citizen");
    } catch (err) {
      setFormNotice(
        err instanceof Error
          ? err.message
          : "Could not submit complaint. Please review your details and retry."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto pb-12">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-3xl sm:text-4xl font-semibold text-foreground tracking-[-0.028em]">
            {t.citizen.newForm.title}
          </h1>
          <p className="text-muted-foreground mt-1">{t.citizen.newForm.subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs px-2.5 py-1 rounded-md bg-blue-500/10 text-blue-700 dark:text-blue-300 font-mono font-medium flex items-center gap-1.5 border border-blue-500/25">
            <Cpu className="w-3.5 h-3.5" /> Gemini 3.5 Transcribe
          </span>
        </div>
      </div>

      {!user && (
        <div className="mb-6 rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-amber-900 dark:text-amber-200">
              Sign in with your account to record voice audio, upload evidence, and submit verified reports.
            </p>
            <Button type="button" size="sm" onClick={() => void signInWithGoogle()}>
              {t.common.signIn}
            </Button>
          </div>
          {authError && (
            <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-300">
              {authError}
            </p>
          )}
        </div>
      )}

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="space-y-6 bg-card p-6 md:p-8 rounded-2xl shadow-sm border border-border"
      >
        {/* Step 1-3: Record -> Transcribe -> Review */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="block text-sm font-semibold text-foreground">
              1. {t.citizen.newForm.whatIsIssue} <span className="text-red-500">*</span>
            </label>
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-muted-foreground">Speech language:</span>
              <select
                value={voiceLangHint}
                onChange={(e) =>
                  setVoiceLangHint(e.target.value as "auto" | "te" | "hi" | "en")
                }
                aria-label="Speech transcription language hint"
                className="text-xs rounded-md border border-border bg-background px-2 py-1 text-foreground"
              >
                <option value="auto">Auto (TE / HI / EN mix)</option>
                <option value="te">Telugu (తెలుగు)</option>
                <option value="hi">Hindi (हिन्दी)</option>
                <option value="en">Indian English</option>
              </select>
            </div>
          </div>

          {/* Explicit Record / Stop / Cancel / Re-record Controls */}
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-muted/35 p-3">
            {voiceStage === "recording" ? (
              <>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={stopRecording}
                  className="gap-1.5"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>Stop & Transcribe ({recordingSeconds}s / {MAX_RECORDING_SECONDS}s)</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={cancelRecording}
                  className="gap-1.5"
                >
                  <MicOff className="w-3.5 h-3.5" />
                  <span>Cancel</span>
                </Button>
              </>
            ) : voiceStage === "transcribing" ? (
              <div className="inline-flex items-center gap-2 text-xs font-medium text-blue-600 dark:text-blue-400">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Processing audio with Gemini 3.5 Transcribe...</span>
              </div>
            ) : (
              <>
                <Button
                  type="button"
                  variant="default"
                  size="sm"
                  onClick={() => void startRecording()}
                  className="gap-1.5 bg-blue-600 hover:bg-blue-700 text-white"
                >
                  {recordedBlob ? (
                    <RotateCcw className="w-3.5 h-3.5" />
                  ) : (
                    <CivicVoiceGlyph className="w-3.5 h-3.5" />
                  )}
                  <span>{recordedBlob ? "Re-record Voice" : "Record Voice Complaint"}</span>
                </Button>
                {recordedBlob && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const sid = generateIdKey();
                      activeSessionIdRef.current = sid;
                      void runTranscribe(recordedBlob, sid);
                    }}
                  >
                    Retry Transcription
                  </Button>
                )}
              </>
            )}
          </div>

          {recordedAudioUrl && (
            <div className="rounded-lg border border-border bg-muted/20 p-2.5 space-y-2">
              <audio controls src={recordedAudioUrl} className="w-full h-8" />
              <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={attachVoiceAudio}
                  onChange={(e) => setAttachVoiceAudio(e.target.checked)}
                />
                <span>Attach my audio clip as complaint evidence (uploads only when submitted)</span>
              </label>
            </div>
          )}

          {voiceError && (
            <div className="flex items-start gap-2 text-xs text-red-700 dark:text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg p-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{voiceError}</span>
            </div>
          )}

          {voiceStatusNote && (
            <div className="flex items-start gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 p-2.5 rounded-lg border border-emerald-500/25">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{voiceStatusNote}</span>
            </div>
          )}

          <textarea
            {...register("description", {
              onChange: () => setUserConfirmedDetails(false),
            })}
            className="w-full min-h-[125px] p-4 border border-border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition-all resize-y text-foreground bg-background"
            placeholder={t.citizen.newForm.placeholderDescription}
          />
          {errors.description && (
            <p className="text-red-500 text-sm">{errors.description.message}</p>
          )}

          {originalTranscript && (
            <div className="rounded-lg border border-border bg-muted/35 p-3 space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Preserved Original Voice Transcript (read-only audit copy)
              </div>
              <p className="text-xs text-foreground/85 whitespace-pre-wrap">
                {originalTranscript}
              </p>
            </div>
          )}

          {/* Step 4: Structure Preview before User Confirmation */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={structuring || (watchedDescription || "").trim().length < 10}
              onClick={() => void handleStructurePreview()}
              className="gap-1.5"
            >
              {structuring ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-blue-600" />
              )}
              <span>{structuring ? "Structuring..." : "2. Extract & Review Fields"}</span>
            </Button>
            <span className="text-[11px] text-muted-foreground">
              Review AI-extracted category and severity before submitting
            </span>
          </div>

          {structuredPreview && (
            <div className="rounded-xl border border-blue-500/30 bg-blue-500/5 p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-foreground">
                  Structured Complaint Preview ({structuredPreview.isFallback ? "Rule-based fallback" : structuredPreview.modelUsed})
                </span>
                <span className="font-mono text-[11px] uppercase text-muted-foreground">
                  Lang: {structuredPreview.detectedLanguage}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground">Title: </span>
                <span className="font-medium text-foreground">{structuredPreview.title}</span>
              </div>
              <div>
                <span className="text-muted-foreground">Summary: </span>
                <span className="text-foreground">{structuredPreview.summary}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-[11px] font-medium text-muted-foreground mb-1">
                    Confirmed Category
                  </label>
                  <select
                    value={confirmedCategory}
                    onChange={(e) => {
                      setConfirmedCategory(e.target.value as ComplaintCategory);
                      setUserConfirmedDetails(false);
                    }}
                    className="w-full p-2 rounded-md border border-border bg-background text-foreground text-xs"
                  >
                    <option value="roads">Roads</option>
                    <option value="water">Water</option>
                    <option value="sanitation">Sanitation</option>
                    <option value="electricity">Electricity</option>
                    <option value="health">Health</option>
                    <option value="safety">Safety</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-muted-foreground mb-1">
                    Confirmed Severity
                  </label>
                  <select
                    value={confirmedSeverity}
                    onChange={(e) => {
                      setConfirmedSeverity(e.target.value as ComplaintSeverity);
                      setUserConfirmedDetails(false);
                    }}
                    className="w-full p-2 rounded-md border border-border bg-background text-foreground text-xs"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>
              </div>
              {structuredPreview.uncertainDetails.length > 0 && (
                <div className="text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg p-2.5">
                  Unclear details flagged for your review:{" "}
                  {structuredPreview.uncertainDetails.join(" · ")}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Step 5: Accurate Geolocation, Interactive Pin & Address */}
        <div className="space-y-3">
          <label className="block text-sm font-semibold text-foreground">
            3. {t.citizen.newForm.whereIsIt} <span className="text-red-500">*</span>
          </label>

          <LocationPicker
            value={locationState}
            address={watchedAddress || ""}
            ward={watchedWard || ""}
            onLocationChange={(next) => {
              setLocationState(next);
              if (!next.locationConfirmed) setUserConfirmedDetails(false);
            }}
            onAddressDetected={(formatted) => {
              setValue("address", formatted, { shouldValidate: true });
            }}
            onWardSuggested={(wardNum) => {
              setValue("ward", wardNum, { shouldValidate: true });
            }}
            labels={{
              useCurrentLocation: t.citizen.newForm.useCurrentLocation,
            }}
          />

          <input
            {...register("address", {
              onChange: () => {
                setLocationState((prev) => ({ ...prev, locationConfirmed: false }));
                setUserConfirmedDetails(false);
              },
            })}
            type="text"
            className="w-full p-3 border border-border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-foreground bg-background"
            placeholder={t.citizen.newForm.addressPlaceholder}
          />
          {errors.address && <p className="text-red-500 text-sm">{errors.address.message}</p>}

          <div className="pt-1">
            <label className="block text-sm font-semibold text-foreground mb-2">
              {t.citizen.newForm.wardLabel} <span className="text-red-500">*</span>
            </label>
            <select
              {...register("ward", {
                onChange: () => {
                  setLocationState((prev) => ({ ...prev, locationConfirmed: false }));
                  setUserConfirmedDetails(false);
                },
              })}
              className="w-full p-3 border border-border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none bg-background text-foreground"
            >
              <option value="">{t.citizen.newForm.selectWard}</option>
              {gvmcWards.map((w) => (
                <option key={w.wardNumber} value={w.wardNumber}>
                  {w.wardNumber === "other"
                    ? w.wardName
                    : `${t.common.ward} ${w.wardNumber} (${w.wardName})`}
                </option>
              ))}
            </select>
            {errors.ward && <p className="text-red-500 text-sm">{errors.ward.message}</p>}
          </div>
        </div>

        {/* Optional Photo Evidence */}
        <div className="space-y-3">
          <label className="block text-sm font-semibold text-foreground">
            4. {t.citizen.newForm.addPhotos} (PNG / JPG / WebP, max 5MB)
          </label>
          <div className="relative border-2 border-dashed border-border rounded-xl bg-muted/40 hover:bg-muted/70 transition-colors flex items-center justify-center p-6 text-center">
            {previewUrl ? (
              <div className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewUrl}
                  alt="Evidence preview"
                  className="max-h-48 rounded-lg mx-auto shadow-sm"
                />
                <button
                  type="button"
                  onClick={clearImage}
                  aria-label="Remove photo"
                  className="absolute -top-3 -right-3 p-1.5 bg-red-600 text-white rounded-full shadow-md hover:bg-red-700 transition-colors cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <label className="cursor-pointer flex flex-col items-center justify-center w-full h-full py-4">
                <CivicCameraGlyph className="h-8 w-8 text-blue-600/80 mb-2" />
                <span className="text-sm text-foreground font-medium">
                  {t.citizen.newForm.tapUpload}
                </span>
                <span className="text-xs text-muted-foreground mt-1">
                  Up to 5MB real issue photo
                </span>
                <input
                  type="file"
                  accept="image/png, image/jpeg, image/jpg, image/webp"
                  className="hidden"
                  onChange={handleImageChange}
                />
              </label>
            )}
          </div>
        </div>

        {/* User Confirmation Gate before Submit */}
        <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-2">
          <label className="flex items-start gap-2.5 text-xs sm:text-sm text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={userConfirmedDetails}
              onChange={(e) => setUserConfirmedDetails(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              I have reviewed the description/transcript, category, and exact map pin above and confirm they reflect a genuine civic issue at this location.
            </span>
          </label>
        </div>

        {formNotice && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs font-medium text-red-700 dark:text-red-300">
            {formNotice}
          </div>
        )}

        <div className="pt-2 border-t border-border">
          <Button
            type="submit"
            disabled={isSubmitting || !user}
            className="w-full h-12 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-base shadow-md transition-all"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                {t.citizen.newForm.submittingBtn}
              </>
            ) : (
              <>
                <UploadCloud className="mr-2 h-5 w-5" />
                {t.citizen.newForm.submitBtn}
              </>
            )}
          </Button>
          <p className="text-center text-xs text-muted-foreground mt-4">
            {t.citizen.newForm.footerNote}
          </p>
        </div>
      </form>
    </div>
  );
}

export default function NewComplaintPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-3xl mx-auto p-12 flex justify-center">
          <div className="h-8 w-8 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
        </div>
      }
    >
      <NewComplaintContent />
    </Suspense>
  );
}
