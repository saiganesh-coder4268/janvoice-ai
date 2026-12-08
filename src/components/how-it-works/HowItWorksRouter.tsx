"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { IllustratedStoryExperience } from "./v3/IllustratedStoryExperience";
import { HowItWorksExperience } from "./HowItWorksExperience";

function StoryModeSwitchInner() {
  const searchParams = useSearchParams();
  const mode = searchParams.get("story");

  if (mode === "illustrated") {
    return <IllustratedStoryExperience />;
  }
  return <HowItWorksExperience />;
}

/**
 * The stylized 3D story is the primary JanVoice experience. The illustrated
 * exploration remains available for comparison at `?story=illustrated`.
 */
export function HowItWorksRouter() {
  return (
    <Suspense fallback={<HowItWorksExperience />}>
      <StoryModeSwitchInner />
    </Suspense>
  );
}
