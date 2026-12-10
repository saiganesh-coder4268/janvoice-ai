"use client";

import { Suspense, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { LivingCityView } from "./living-city/LivingCityView";

const CinematicStoryView = dynamic(
  () => import("./cinema/CinematicStoryView").then((m) => m.CinematicStoryView),
  { ssr: false }
);

const IllustratedStoryExperience = dynamic(
  () => import("./v3/IllustratedStoryExperience").then((m) => m.IllustratedStoryExperience),
  { ssr: false }
);

const LivingCityPrototypeView = dynamic(
  () => import("./living-city/LivingCityPrototypeView").then((m) => m.LivingCityPrototypeView),
  { ssr: false }
);

function StoryModeWatcher({ onMode }: { onMode: (mode: string | null) => void }) {
  const searchParams = useSearchParams();
  const mode = searchParams.get("story");

  useEffect(() => {
    onMode(mode);
  }, [mode, onMode]);

  return null;
}

/**
 * Primary route entry for `/how-it-works`:
 * - Default & `?story=city`: The Living City 6-scene coastal urban story (`LivingCityView`, zero-remount direct render)
 * - `?story=3d`: Preserved V5.1 continuous 3D world (`CinematicStoryView`)
 * - `?story=illustrated`: Preserved V3 parallax illustrated fallback (`IllustratedStoryExperience`)
 */
export function HowItWorksRouter() {
  const [mode, setMode] = useState<string | null>(null);

  return (
    <>
      <Suspense fallback={null}>
        <StoryModeWatcher onMode={setMode} />
      </Suspense>
      {mode === "illustrated" ? (
        <IllustratedStoryExperience />
      ) : mode === "3d" ? (
        <CinematicStoryView />
      ) : mode === "gate" ? (
        <LivingCityPrototypeView />
      ) : (
        <LivingCityView />
      )}
    </>
  );
}
