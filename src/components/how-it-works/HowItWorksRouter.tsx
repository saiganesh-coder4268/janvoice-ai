"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { IllustratedStoryExperience } from "./v3/IllustratedStoryExperience";
import { CinematicStoryView } from "./cinema/CinematicStoryView";

function StoryModeSwitchInner() {
  const searchParams = useSearchParams();
  const mode = searchParams.get("story");

  if (mode === "illustrated") {
    return <IllustratedStoryExperience />;
  }
  return <CinematicStoryView />;
}

/**
 * Primary route entry for `/how-it-works`:
 * Real-time continuous 6-scene WebGL cinema story (`?story=illustrated` keeps the V3 illustrated fallback).
 */
export function HowItWorksRouter() {
  return (
    <Suspense fallback={<CinematicStoryView />}>
      <StoryModeSwitchInner />
    </Suspense>
  );
}
