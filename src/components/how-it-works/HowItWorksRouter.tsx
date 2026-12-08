"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { IllustratedStoryExperience } from "./v3/IllustratedStoryExperience";
import { HowItWorksExperience } from "./HowItWorksExperience";

function StoryModeSwitchInner() {
  const searchParams = useSearchParams();
  const mode = searchParams.get("story");

  if (mode === "3d") {
    return <HowItWorksExperience />;
  }
  return <IllustratedStoryExperience />;
}

/**
 * Preserves the legacy 3D How It Works experience behind `?story=3d`
 * while defaulting `/how-it-works` to Illustrated Story V3.
 */
export function HowItWorksRouter() {
  return (
    <Suspense fallback={<IllustratedStoryExperience />}>
      <StoryModeSwitchInner />
    </Suspense>
  );
}
