"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Pause, Play, Volume2 } from "lucide-react";

interface StoryNarrationProps {
  chapterIndex: number;
  title: string;
  copy: string;
  locale: string;
  reducedMotion: boolean;
}

const VOICE_LOCALES: Record<string, string> = { en: "en-IN", te: "te-IN", hi: "hi-IN" };

/**
 * Visitor-initiated narration gives the 3D journey a film rhythm without
 * shipping a synthetic audio track or violating browser autoplay rules.
 */
export function StoryNarration({ chapterIndex, title, copy, locale, reducedMotion }: StoryNarrationProps) {
  const [playing, setPlaying] = useState(false);
  const available = useSyncExternalStore(
    () => () => {},
    () => typeof window !== "undefined" && "speechSynthesis" in window,
    () => false
  );

  useEffect(() => {
    if (!playing || reducedMotion || !available) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(`${title}. ${copy}`);
    utterance.lang = VOICE_LOCALES[locale] ?? "en-IN";
    utterance.rate = 0.92;
    utterance.pitch = 0.96;
    utterance.onend = () => setPlaying(false);
    utterance.onerror = () => setPlaying(false);
    window.speechSynthesis.speak(utterance);
    return () => window.speechSynthesis.cancel();
  }, [available, chapterIndex, copy, locale, playing, reducedMotion, title]);

  useEffect(() => () => {
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
  }, []);

  if (!available || reducedMotion) return null;

  const toggle = () => {
    if (playing) {
      window.speechSynthesis.cancel();
      setPlaying(false);
      return;
    }
    setPlaying(true);
  };

  return (
    <div className="fixed bottom-7 left-4 z-40 flex items-center gap-3 sm:left-8 lg:left-12">
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? "Pause story narration" : "Play story narration"}
        aria-pressed={playing}
        className="flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-[#07141f]/80 text-white shadow-lg backdrop-blur-sm transition-colors hover:bg-[#102a46] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
      >
        {playing ? <Pause className="h-4 w-4" fill="currentColor" /> : <Play className="h-4 w-4" fill="currentColor" />}
      </button>
      <div className="hidden border-l border-white/25 pl-3 text-white sm:block">
        <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[.15em] text-sky-200"><Volume2 className="h-3 w-3" /> Story narration</p>
        <p className="mt-0.5 max-w-[17rem] truncate text-xs text-white/80">{playing ? title : "Play this chapter"}</p>
      </div>
    </div>
  );
}
