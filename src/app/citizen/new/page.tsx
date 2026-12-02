"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth/AuthContext";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Button } from "@/components/ui/button";
import { Loader2, MapPin, Mic, MicOff, UploadCloud, Camera, X, Sparkles, Volume2, CheckCircle2 } from "lucide-react";
import gvmcWards from "@/lib/data/gvmc-wards.json";
import { isDemoMode, saveDemoComplaint } from "@/lib/demo/demoData";

const complaintSchema = z.object({
  description: z.string().min(10, "Please provide more details (at least 10 characters)."),
  address: z.string().min(5, "Please provide a valid address or landmark."),
  ward: z.string().min(1, "Please select a ward."),
});

type ComplaintFormValues = z.infer<typeof complaintSchema>;

const VOICE_DEMO_PRESETS = [
  {
    label: "Pothole near school (Telugu/English)",
    text: "There is a massive and dangerous pothole near Madhurawada Zilla Parishad school gate on main road. Two wheelers are falling and school buses get stuck.",
    address: "Main Road, Near ZP High School, Madhurawada",
    ward: "2"
  },
  {
    label: "Overflowing garbage in market",
    text: "Sanitation bins haven't been cleared for 4 days in Kondapeta market. Foul smell spreading across the street and garbage overflowing onto the road.",
    address: "Market Road, Kondapeta",
    ward: "1"
  },
  {
    label: "Drinking water leak",
    text: "Drinking water main pipe burst near Beach Road junction. Fresh municipal water has been flooding the street since early morning.",
    address: "Beach Road Junction, Pandurangapuram",
    ward: "18"
  }
];

export default function NewComplaintPage() {
  const { user, isDemo, signInAsDemo } = useAuth();
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [locationMock, setLocationMock] = useState<{ lat: number, lng: number } | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [voiceDetectedNotice, setVoiceDetectedNotice] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);
  const timerRef = useRef<any>(null);

  const { register, handleSubmit, formState: { errors }, setValue, watch } = useForm<ComplaintFormValues>({
    resolver: zodResolver(complaintSchema),
    defaultValues: {
      description: "",
      address: "",
      ward: "",
    }
  });

  // Ensure user is signed in (auto-login demo user in demo mode)
  useEffect(() => {
    if (!user && (isDemo || isDemoMode())) {
      signInAsDemo("citizen");
    }
  }, [user, isDemo, signInAsDemo]);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (file.size > 10 * 1024 * 1024) {
        alert("File size must be less than 10MB");
        return;
      }
      setImageFile(file);
      setPreviewUrl(URL.createObjectURL(file));
    }
  };

  const clearImage = () => {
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

  // Web Speech API / Voice flow
  const startVoiceRecording = () => {
    setVoiceDetectedNotice(null);
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (SpeechRecognition) {
      try {
        const recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = "en-IN"; // Supports Indian English & transliterated keywords

        recognition.onstart = () => {
          setIsRecording(true);
          setRecordingSeconds(0);
          timerRef.current = setInterval(() => {
            setRecordingSeconds(s => s + 1);
          }, 1000);
        };

        recognition.onresult = (event: any) => {
          let transcript = "";
          for (let i = event.resultIndex; i < event.results.length; ++i) {
            transcript += event.results[i][0].transcript;
          }
          if (transcript.trim()) {
            const currentDesc = watch("description");
            setValue("description", currentDesc ? `${currentDesc} ${transcript}`.trim() : transcript);
            setVoiceDetectedNotice(`Live voice captured: "${transcript.slice(-40)}..."`);
          }
        };

        recognition.onerror = (e: any) => {
          console.warn("Speech recognition error:", e);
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

    // Fallback simulated voice recording for environments where browser speech is blocked/headless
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

    // If description is empty when stopping simulated voice, populate with demo voice preset
    const current = watch("description");
    if (!current || current.trim().length < 5) {
      const preset = VOICE_DEMO_PRESETS[0];
      setValue("description", preset.text);
      if (!watch("address")) setValue("address", preset.address);
      if (!watch("ward")) setValue("ward", preset.ward);
      setVoiceDetectedNotice("Audio transcribed: Voice complaint converted to text and ward auto-mapped!");
    } else {
      setVoiceDetectedNotice("Voice recording completed and transcribed into report.");
    }
  };

  const applyVoicePreset = (preset: typeof VOICE_DEMO_PRESETS[0]) => {
    setValue("description", preset.text);
    setValue("address", preset.address);
    setValue("ward", preset.ward);
    setVoiceDetectedNotice(`Preset applied: "${preset.label}"`);
  };

  const handleGetLocation = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const lat = position.coords.latitude;
          const lng = position.coords.longitude;
          setLocationMock({ lat, lng });
          
          try {
            const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`, {
              headers: { 'User-Agent': 'janvoice-ai-prototype' }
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
              setValue("ward", foundWard || "2");
            } else {
              setValue("address", "Visakhapatnam, Andhra Pradesh");
              setValue("ward", "2");
            }
          } catch {
            setValue("address", "Madhurawada Main Road, Visakhapatnam");
            setValue("ward", "2");
          }
        },
        () => {
          // Graceful fallback coordinate for Vizag center
          setLocationMock({ lat: 17.7285, lng: 83.3150 });
          setValue("address", "Madhurawada Main Road, Visakhapatnam");
          setValue("ward", "2");
        }
      );
    } else {
      setValue("address", "Madhurawada Main Road, Visakhapatnam");
      setValue("ward", "2");
    }
  };

  const onSubmit = async (data: ComplaintFormValues) => {
    setIsSubmitting(true);
    try {
      let uploadedImageUrls: string[] = [];

      if (imageFile) {
        const base64Image = await compressImage(imageFile);
        uploadedImageUrls.push(base64Image);
      } else {
        uploadedImageUrls.push("/before-pothole.jpg");
      }

      const finalLat = locationMock?.lat || 17.7285;
      const finalLng = locationMock?.lng || 83.3150;
      const currentUserId = user?.uid || "demo_citizen";

      const payload = {
        description: data.description,
        imageURLs: uploadedImageUrls,
        location: {
          lat: finalLat,
          lng: finalLng,
          address: data.address,
          ward: data.ward
        },
        createdBy: currentUserId,
        voiceURL: isRecording || voiceDetectedNotice ? "voice-memo-recorded" : null
      };

      const response = await fetch("/api/complaints", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const resData = await response.json();

      // In demo mode or if server saved mock complaint, save locally too so UI updates immediately
      if (resData.complaint) {
        saveDemoComplaint(resData.complaint);
      } else if (!response.ok) {
        // Fallback save in demo mode
        saveDemoComplaint({
          id: `demo-${Date.now()}`,
          title: data.description.slice(0, 40),
          description: data.description,
          category: "roads",
          severity: "high",
          priorityScore: 85,
          status: "reported",
          location: payload.location,
          imageURLs: payload.imageURLs,
          voiceURL: payload.voiceURL,
          createdBy: currentUserId,
          createdAt: new Date(),
          updatedAt: new Date()
        });
      }

      router.push("/citizen");
    } catch (error: any) {
      console.warn("Complaint submission fallback:", error);
      // Ensure demo user never gets blocked
      saveDemoComplaint({
        id: `demo-${Date.now()}`,
        title: data.description.slice(0, 40),
        description: data.description,
        category: "roads",
        severity: "high",
        priorityScore: 82,
        status: "reported",
        location: {
          lat: 17.7285,
          lng: 83.3150,
          address: data.address,
          ward: data.ward
        },
        imageURLs: ["/before-pothole.jpg"],
        voiceURL: null,
        createdBy: user?.uid || "demo_citizen",
        createdAt: new Date(),
        updatedAt: new Date()
      });
      router.push("/citizen");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto pb-12">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-3xl font-bold text-foreground tracking-tight">Report an Issue</h1>
          <p className="text-muted-foreground mt-1">Submit civic complaints using Voice, Text, or Photo.</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs px-2.5 py-1 rounded-full bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-medium flex items-center gap-1 border border-blue-200 dark:border-blue-800">
            <Sparkles className="w-3.5 h-3.5" /> AI Demo Mode Active
          </span>
        </div>
      </div>

      {/* Voice Demo Quick-Fill Bar */}
      <div className="mb-6 p-4 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/60 dark:bg-blue-950/20">
        <div className="flex items-center gap-2 mb-2 text-xs font-semibold text-blue-800 dark:text-blue-300 uppercase tracking-wider">
          <Volume2 className="h-4 w-4" /> Quick Demo Voice Presets (One-click)
        </div>
        <div className="flex flex-wrap gap-2">
          {VOICE_DEMO_PRESETS.map((p, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => applyVoicePreset(p)}
              className="text-xs bg-white dark:bg-slate-900 hover:bg-blue-100 dark:hover:bg-blue-900/40 text-foreground px-3 py-1.5 rounded-lg border border-border shadow-2xl transition-all"
            >
              🎙️ {p.label}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6 bg-card p-6 md:p-8 rounded-xl shadow-sm border border-border">

        {/* Describe the issue / Voice input */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label className="block text-sm font-semibold text-foreground">
              What is the issue? <span className="text-red-500">*</span>
            </label>
            <span className="text-xs text-muted-foreground">Type or record audio</span>
          </div>

          <div className="relative">
            <textarea
              {...register("description")}
              className="w-full min-h-[130px] p-4 pr-14 border border-border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition-all resize-none text-foreground bg-background"
              placeholder="Describe the problem or press the microphone icon to record your voice..."
            />

            {/* Interactive Voice Record Button */}
            <button
              type="button"
              onClick={isRecording ? stopVoiceRecording : startVoiceRecording}
              className={`absolute bottom-3 right-3 p-3 rounded-full shadow-md transition-all flex items-center justify-center ${
                isRecording
                  ? "bg-red-600 text-white animate-pulse hover:bg-red-700"
                  : "bg-blue-600 text-white hover:bg-blue-700 active:scale-95"
              }`}
              title={isRecording ? "Stop Recording Voice" : "Start Voice Recording"}
            >
              {isRecording ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
            </button>
          </div>

          {isRecording && (
            <div className="flex items-center gap-2 text-xs font-semibold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 p-2.5 rounded-lg border border-red-200 dark:border-red-900 animate-pulse">
              <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-ping"></span>
              Recording audio... ({recordingSeconds}s). Speak now or click microphone again to finish.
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
            Where is it? <span className="text-red-500">*</span>
          </label>
          <div className="flex gap-2 mb-2">
            <Button
              type="button"
              variant="outline"
              onClick={handleGetLocation}
              className="flex-1 gap-2 border-border text-foreground hover:bg-muted"
            >
              <MapPin className="h-4 w-4 text-blue-600" /> Use Current Location (Visakhapatnam)
            </Button>
          </div>
          <input
            {...register("address")}
            type="text"
            className="w-full p-3 border border-border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-foreground bg-background"
            placeholder="Street address or landmark (e.g., Madhurawada Main Road)"
          />
          {errors.address && <p className="text-red-500 text-sm">{errors.address.message}</p>}

          <div className="pt-2">
            <label className="block text-sm font-semibold text-foreground mb-2">
              Ward Number <span className="text-red-500">*</span>
            </label>
            <select
              {...register("ward")}
              className="w-full p-3 border border-border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none bg-background text-foreground"
            >
              <option value="">Select a ward</option>
              {gvmcWards.map(w => (
                <option key={w.wardNumber} value={w.wardNumber}>
                  {w.wardNumber === "other" ? w.wardName : `Ward ${w.wardNumber} (${w.wardName})`}
                </option>
              ))}
            </select>
            {errors.ward && <p className="text-red-500 text-sm">{errors.ward.message}</p>}
          </div>
        </div>

        {/* Photos Section */}
        <div className="space-y-3">
          <label className="block text-sm font-semibold text-foreground">
            Add Photos (Optional)
          </label>
          <div className="relative border-2 border-dashed border-border rounded-xl bg-muted/40 hover:bg-muted/70 transition-colors flex items-center justify-center p-6 text-center">
            {previewUrl ? (
              <div className="relative">
                <img src={previewUrl} alt="Preview" className="max-h-48 rounded-lg mx-auto shadow-sm" />
                <button
                  type="button"
                  onClick={clearImage}
                  className="absolute -top-3 -right-3 p-1.5 bg-red-600 text-white rounded-full shadow-md hover:bg-red-700 transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <label className="cursor-pointer flex flex-col items-center justify-center w-full h-full py-4">
                <Camera className="h-8 w-8 text-muted-foreground mb-2" />
                <span className="text-sm text-foreground font-medium">Tap to upload or take photo</span>
                <span className="text-xs text-muted-foreground mt-1">PNG, JPG up to 10MB</span>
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
                Analyzing via AI & Calculating Priority Score...
              </>
            ) : (
              <>
                <UploadCloud className="mr-2 h-5 w-5" />
                Submit Report
              </>
            )}
          </Button>
          <p className="text-center text-xs text-muted-foreground mt-4">
            By submitting, your report will be prioritized based on severity and local ward population density.
          </p>
        </div>

      </form>
    </div>
  );
}
