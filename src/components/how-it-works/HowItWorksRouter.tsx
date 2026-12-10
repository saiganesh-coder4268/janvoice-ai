"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";

const LivingCityView = dynamic(
  () => import("./living-city/LivingCityView").then((m) => m.LivingCityView)
);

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

function StoryModeSwitchInner() {
  const searchParams = useSearchParams();
  const mode = searchParams.get("story");

  if (mode === "illustrated") {
    return <IllustratedStoryExperience />;
  }
  if (mode === "3d") {
    return <CinematicStoryView />;
  }
  if (mode === "gate") {
    return <LivingCityPrototypeView />;
  }
  return <LivingCityView />;
}

/**
 * Primary route entry for `/how-it-works`:
 * - Default & `?story=city`: The Living City 6-scene coastal urban story (`LivingCityView`)
 * - `?story=3d`: Preserved V5.1 continuous 3D world (`CinematicStoryView`)
 * - `?story=illustrated`: Preserved V3 parallax illustrated fallback (`IllustratedStoryExperience`)
 */
export function HowItWorksRouter() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#142133]" />}>
      <StoryModeSwitchInner />
    </Suspense>
  );
}
