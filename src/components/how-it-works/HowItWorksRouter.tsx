"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { IllustratedStoryExperience } from "./v3/IllustratedStoryExperience";
import { CinematicStoryView } from "./cinema/CinematicStoryView";
import { LivingCityPrototypeView } from "./living-city/LivingCityPrototypeView";
import { LivingCityView } from "./living-city/LivingCityView";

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
    <Suspense fallback={<LivingCityView />}>
      <StoryModeSwitchInner />
    </Suspense>
  );
}
