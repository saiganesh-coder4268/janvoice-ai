"use client";

import { Suspense, useState, useEffect, useMemo, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/auth/AuthContext";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Button } from "@/components/ui/button";
import { Loader2, MicOff, UploadCloud, X, Cpu, Volume2, CheckCircle2 } from "lucide-react";
import gvmcWards from "@/lib/data/gvmc-wards.json";
import { isDemoMode, saveDemoComplaint } from "@/lib/demo/demoData";
import { emitRecognitionRefresh } from "@/lib/recognition/client";
import { useUIStore } from "@/store/useUIStore";
import { useI18n } from "@/lib/i18n/I18nContext";
import { Complaint } from "@/types";
import {
  CivicCameraGlyph,
  CivicPinGlyph,
  CivicVoiceGlyph,
} from "@/components/icons/CivicIcons";

function buildFallbackComplaint(params: {
  description: string;
  location: { lat: number; lng: number; address: string; ward: string };
  imageURLs: string[];
  voiceURL: string | null;
  createdBy: string;
  priorityScore?: number;
}): Complaint {
  const now = new Date();
  return {
    id: `demo-${now.getTime()}`,
    title: params.description.slice(0, 40),
    description: params.description,
    category: "roads",
    severity: "high",
    priorityScore: params.priorityScore ?? 85,
    status: "reported",
    location: params.location,
    imageURLs: params.imageURLs,
    voiceURL: params.voiceURL,
    createdBy: params.createdBy,
    createdAt: now,
    updatedAt: now,
  };
}

interface ComplaintFormValues {
  description: string;
  address: string;
  ward: string;
}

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

const SPEECH_LANG_MAP = {
  en: "en-IN",
  te: "te-IN",
  hi: "hi-IN",
} as const;

function NewComplaintContent() {
  const { user, isDemo, signInAsDemo } = useAuth();
  const { selectedAvatarId, publicUsername, isPublicProfile } = useUIStore();
  const { locale, t } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialDraft = searchParams?.get("draft") || "";
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formNotice, setFormNotice] = useState<string | null>(null);
  const [locationCoords, setLocationCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [voiceDetectedNotice, setVoiceDetectedNotice] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const complaintSchema = useMemo(
    () =>
      z.object({
        description: z.string().min(10, t.citizen.newForm.validationDescription),
        address: z.string().min(5, t.citizen.newForm.validationAddress),
        ward: z.string().min(1, t.citizen.newForm.validationWard),
      }),
    [t.citizen.newForm.validationDescription, t.citizen.newForm.validationAddress, t.citizen.newForm.validationWard]
  );

  const voicePresets = useMemo(
    () => [
      {
        label: t.citizen.newForm.preset1Label,
        text: "There is a massive and dangerous pothole near the Public High School gate on Main Road. Two wheelers are falling and school buses get stuck.",
        address: "Main Road, Near Public High School Gate",
        ward: "2",
      },
      {
        label: t.citizen.newForm.preset2Label,
        text: "Sanitation bins haven't been cleared for 4 days in the central market corridor. Foul smell spreading across the street and garbage overflowing onto the road.",
        address: "Central Market Corridor, Block B",
        ward: "1",
      },
      {
        label: t.citizen.newForm.preset3Label,
        text: "Drinking water main pipe burst near the arterial junction. Fresh municipal water has been flooding the street since early morning.",
        address: "Arterial Junction, Lakeview Road",
        ward: "18",
      },
    ],
    [t.citizen.newForm.preset1Label, t.citizen.newForm.preset2Label, t.citizen.newForm.preset3Label]
  );

  const { register, handleSubmit, formState: { errors }, setValue, getValues } = useForm<ComplaintFormValues>({
    resolver: zodResolver(complaintSchema),
    defaultValues: {
      description: initialDraft,
      address: "",
      ward: "",
    },
  });

  useEffect(() => {
    if (!user && (isDemo || isDemoMode())) {
      signInAsDemo("citizen");
    }
  }, [user, isDemo, signInAsDemo]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {}
      }
    };
  }, []);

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

  const compressImage = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        const img = new Image();
        img.src = event.target?.result as string;
        img.onload = () => {
          const canvas = document.createElement("canvas");
          const MAX_WIDTH = 1200;
          const MAX_HEIGHT = 1200;
          let width = img.width;
          let height = img.height;

          if (width > height) {
            if (width > MAX_WIDTH) {
              height *= MAX_WIDTH / width;
              width = MAX_WIDTH;
            }
          } else {
            if (height > MAX_HEIGHT) {
              width *= MAX_HEIGHT / height;
              height = MAX_HEIGHT;
            }
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          ctx?.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL("image/jpeg", 0.6);
          resolve(dataUrl);
        };
        img.onerror = (err) => reject(err);
      };
      reader.onerror = (err) => reject(err);
    });
  };

  const startVoiceRecording = () => {
    setVoiceDetectedNotice(null);
    const speechWindow = window as WindowWithSpeech;
    const SpeechRecognition = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;

    if (SpeechRecognition) {
      try {
        const recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = SPEECH_LANG_MAP[locale] || "en-IN";

        recognition.onstart = () => {
          setIsRecording(true);
          setRecordingSeconds(0);
          timerRef.current = setInterval(() => {
            setRecordingSeconds(s => s + 1);
          }, 1000);
        };

        recognition.onresult = (event: SpeechRecognitionEventLike) => {
          let transcript = "";
          for (let i = event.resultIndex; i < event.results.length; ++i) {
            transcript += event.results[i][0].transcript;
          }
          if (transcript.trim()) {
            const currentDesc = getValues("description");
            setValue("description", currentDesc ? `${currentDesc} ${transcript}`.trim() : transcript);
            setVoiceDetectedNotice(`${t.citizen.newForm.liveVoicePrefix}: "${transcript.slice(-40)}..."`);
          }
        };

        recognition.onerror = () => {
          stopVoiceRecording();
        };

        recognition.onend = () => {
          stopVoiceRecording();
        };

        recognition.start();
        recognitionRef.current = recognition;
        return;
      } catch (err) {
        console.warn("Could not start Web Speech Recognition:", err);
      }
    }

    setIsRecording(true);
    setRecordingSeconds(0);
    timerRef.current = setInterval(() => {
      setRecordingSeconds(s => s + 1);
    }, 1000);
  };

  const stopVoiceRecording = () => {
    setIsRecording(false);
    if (timerRef.current) clearInterval(timerRef.current);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;
    }

    const current = getValues("description");
    if (!current || current.trim().length < 5) {
      const preset = voicePresets[0];
      setValue("description", preset.text);
      if (!getValues("address")) setValue("address", preset.address);
      if (!getValues("ward")) setValue("ward", preset.ward);
      setVoiceDetectedNotice(t.citizen.newForm.transcribedDefault);
    } else {
      setVoiceDetectedNotice(t.citizen.newForm.transcribedDone);
    }
  };

  const applyVoicePreset = (preset: typeof voicePresets[0]) => {
    setValue("description", preset.text);
    setValue("address", preset.address);
    setValue("ward", preset.ward);
    setVoiceDetectedNotice(`${t.citizen.newForm.presetAppliedPrefix}: "${preset.label}"`);
  };

  const handleGetLocation = () => {
    setFormNotice(null);
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const lat = position.coords.latitude;
          const lng = position.coords.longitude;
          setLocationCoords({ lat, lng });

          try {
            const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`, {
              headers: { 'User-Agent': 'janvoice-ai-civic-platform' }
            });
            const data = await res.json();

            if (data && data.display_name) {
              const formattedAddress = data.display_name;
              setValue("address", formattedAddress);

              let foundWard = "";
              for (const ward of gvmcWards) {
                for (const locality of ward.localities) {
                  if (formattedAddress.toLowerCase().includes(locality.toLowerCase())) {
                    foundWard = ward.wardNumber;
                    break;
                  }
                }
                if (foundWard) break;
              }
              setValue("ward", foundWard || getValues("ward") || "other");
            } else {
              if (!getValues("address")) setValue("address", `${lat.toFixed(5)}, ${lng.toFixed(5)}`);
              if (!getValues("ward")) setValue("ward", "other");
            }
          } catch {
            if (!getValues("address")) setValue("address", `${lat.toFixed(5)}, ${lng.toFixed(5)}`);
            if (!getValues("ward")) setValue("ward", "other");
          }
        },
        () => {
          setLocationCoords({ lat: 17.7285, lng: 83.3150 });
          if (!getValues("address")) setValue("address", "Main Road Civic Corridor");
          if (!getValues("ward")) setValue("ward", "2");
        }
      );
    } else {
      setLocationCoords({ lat: 17.7285, lng: 83.3150 });
      if (!getValues("address")) setValue("address", "Main Road Civic Corridor");
      if (!getValues("ward")) setValue("ward", "2");
    }
  };

  const onSubmit = async (data: ComplaintFormValues) => {
    setIsSubmitting(true);
    setFormNotice(null);
    try {
      const uploadedImageUrls: string[] = [];

      if (imageFile) {
        try {
          const uploadData = new FormData();
          uploadData.append("file", imageFile);
          const uploadRes = await fetch("/api/upload", {
            method: "POST",
            body: uploadData,
          });
          if (uploadRes.ok) {
            const uploadedJson = await uploadRes.json();
            if (uploadedJson?.url) {
              uploadedImageUrls.push(uploadedJson.url);
            }
          }
        } catch {
          // Fall back to local compressed image preview if local upload endpoint is read-only
        }
        if (uploadedImageUrls.length === 0) {
          const base64Image = await compressImage(imageFile);
          uploadedImageUrls.push(base64Image);
        }
      } else {
        uploadedImageUrls.push("/before-pothole.jpg");
      }

      const finalLat = locationCoords?.lat || 17.7285;
      const finalLng = locationCoords?.lng || 83.3150;
      const currentUserId = user?.uid || "demo_citizen";

      const payload = {
        description: data.description,
        imageURLs: uploadedImageUrls,
        location: {
          lat: finalLat,
          lng: finalLng,
          address: data.address,
          ward: data.ward,
        },
        createdBy: currentUserId,
        ...(isPublicProfile && user?.name && user.name.trim().length >= 2
          ? {
              authorName: user.name.trim(),
              authorAvatarId: selectedAvatarId,
              ...(publicUsername ? { authorPublicUsername: publicUsername } : {}),
            }
          : {}),
        voiceURL: isRecording || voiceDetectedNotice ? "voice-memo-recorded" : null,
      };

      const response = await fetch("/api/complaints", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const resData = await response.json();

      if (resData.complaint) {
        saveDemoComplaint(resData.complaint);
      } else if (!response.ok) {
        saveDemoComplaint(
          buildFallbackComplaint({
            description: data.description,
            location: payload.location,
            imageURLs: payload.imageURLs,
            voiceURL: payload.voiceURL,
            createdBy: currentUserId,
            priorityScore: 85,
          })
        );
      }
      emitRecognitionRefresh();

      router.push("/citizen");
    } catch {
      saveDemoComplaint(
        buildFallbackComplaint({
          description: data.description,
          location: {
            lat: locationCoords?.lat || 17.7285,
            lng: locationCoords?.lng || 83.3150,
            address: data.address,
            ward: data.ward,
          },
          imageURLs: ["/before-pothole.jpg"],
          voiceURL: null,
          createdBy: user?.uid || "demo_citizen",
          priorityScore: 82,
        })
      );
      router.push("/citizen");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto pb-12">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-3xl sm:text-4xl font-semibold text-foreground tracking-[-0.028em]">{t.citizen.newForm.title}</h1>
          <p className="text-muted-foreground mt-1">{t.citizen.newForm.subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs px-2.5 py-1 rounded-md bg-blue-500/10 text-blue-700 dark:text-blue-300 font-mono font-medium flex items-center gap-1.5 border border-blue-500/25">
            <Cpu className="w-3.5 h-3.5" /> {t.citizen.newForm.aiDemoBadge}
          </span>
        </div>
      </div>

      {/* Voice Demo Quick-Fill Bar */}
      <div className="mb-6 p-4 rounded-2xl border border-border bg-muted/45">
        <div className="flex items-center gap-2 mb-2.5 text-xs font-semibold text-blue-600 dark:text-blue-400 tracking-wide">
          <Volume2 className="h-4 w-4" /> {t.citizen.newForm.quickPresetsTitle}
        </div>
        <div className="flex flex-wrap gap-2">
          {voicePresets.map((p, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => applyVoicePreset(p)}
              className="text-xs font-medium bg-card hover:bg-muted text-foreground px-3.5 py-2 rounded-xl border border-border shadow-xs transition-colors cursor-pointer"
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6 bg-card p-6 md:p-8 rounded-2xl shadow-sm border border-border">
        {/* Describe the issue / Voice input */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label className="block text-sm font-semibold text-foreground">
              {t.citizen.newForm.whatIsIssue} <span className="text-red-500">*</span>
            </label>
            <span className="text-xs text-muted-foreground">{t.citizen.newForm.typeOrRecord}</span>
          </div>

          <div className="relative">
            <textarea
              {...register("description")}
              className="w-full min-h-[130px] p-4 pr-14 border border-border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition-all resize-none text-foreground bg-background"
              placeholder={t.citizen.newForm.placeholderDescription}
            />

            <button
              type="button"
              onClick={isRecording ? stopVoiceRecording : startVoiceRecording}
              className={`absolute bottom-3 right-3 p-3 rounded-full shadow-md transition-all flex items-center justify-center cursor-pointer ${
                isRecording
                  ? "bg-red-600 text-white animate-pulse hover:bg-red-700"
                  : "bg-blue-600 text-white hover:bg-blue-700 active:scale-95"
              }`}
              title={t.citizen.newForm.typeOrRecord}
            >
              {isRecording ? <MicOff className="h-5 w-5" /> : <CivicVoiceGlyph className="h-5 w-5" />}
            </button>
          </div>

          {isRecording && (
            <div className="flex items-center gap-2 text-xs font-semibold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 p-2.5 rounded-lg border border-red-200 dark:border-red-900 animate-pulse">
              <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-ping"></span>
              {t.citizen.newForm.recordingNotice} ({recordingSeconds}s)
            </div>
          )}

          {voiceDetectedNotice && (
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 p-2.5 rounded-lg border border-emerald-200 dark:border-emerald-900">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{voiceDetectedNotice}</span>
            </div>
          )}

          {errors.description && <p className="text-red-500 text-sm">{errors.description.message}</p>}
        </div>

        {/* Location Section */}
        <div className="space-y-3">
          <label className="block text-sm font-semibold text-foreground">
            {t.citizen.newForm.whereIsIt} <span className="text-red-500">*</span>
          </label>
          <div className="flex gap-2 mb-2">
            <Button
              type="button"
              variant="outline"
              onClick={handleGetLocation}
              className="flex-1 gap-2 border-border text-foreground hover:bg-muted"
            >
              <CivicPinGlyph className="h-4 w-4 text-blue-600" /> {t.citizen.newForm.useCurrentLocation}
            </Button>
          </div>
          <input
            {...register("address")}
            type="text"
            className="w-full p-3 border border-border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-foreground bg-background"
            placeholder={t.citizen.newForm.addressPlaceholder}
          />
          {errors.address && <p className="text-red-500 text-sm">{errors.address.message}</p>}

          <div className="pt-2">
            <label className="block text-sm font-semibold text-foreground mb-2">
              {t.citizen.newForm.wardLabel} <span className="text-red-500">*</span>
            </label>
            <select
              {...register("ward")}
              className="w-full p-3 border border-border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none bg-background text-foreground"
            >
              <option value="">{t.citizen.newForm.selectWard}</option>
              {gvmcWards.map(w => (
                <option key={w.wardNumber} value={w.wardNumber}>
                  {w.wardNumber === "other" ? w.wardName : `${t.common.ward} ${w.wardNumber} (${w.wardName})`}
                </option>
              ))}
            </select>
            {errors.ward && <p className="text-red-500 text-sm">{errors.ward.message}</p>}
          </div>
        </div>

        {/* Photos Section */}
        <div className="space-y-3">
          <label className="block text-sm font-semibold text-foreground">
            {t.citizen.newForm.addPhotos}
          </label>
          {formNotice && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs font-medium text-red-600 dark:text-red-400">
              {formNotice}
            </div>
          )}

          <div className="relative border-2 border-dashed border-border rounded-xl bg-muted/40 hover:bg-muted/70 transition-colors flex items-center justify-center p-6 text-center">
            {previewUrl ? (
              <div className="relative">
                <img src={previewUrl} alt="Preview" className="max-h-48 rounded-lg mx-auto shadow-sm" />
                <button
                  type="button"
                  onClick={clearImage}
                  className="absolute -top-3 -right-3 p-1.5 bg-red-600 text-white rounded-full shadow-md hover:bg-red-700 transition-colors cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <label className="cursor-pointer flex flex-col items-center justify-center w-full h-full py-4">
                <CivicCameraGlyph className="h-8 w-8 text-blue-600/80 mb-2" />
                <span className="text-sm text-foreground font-medium">{t.citizen.newForm.tapUpload}</span>
                <span className="text-xs text-muted-foreground mt-1">{t.citizen.newForm.photoLimitHint}</span>
                <input
                  type="file"
                  accept="image/png, image/jpeg, image/jpg"
                  className="hidden"
                  onChange={handleImageChange}
                />
              </label>
            )}
          </div>
        </div>

        {/* Submit */}
        <div className="pt-4 border-t border-border">
          <Button
            type="submit"
            disabled={isSubmitting}
            className="w-full h-12 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-lg shadow-md transition-all"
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
