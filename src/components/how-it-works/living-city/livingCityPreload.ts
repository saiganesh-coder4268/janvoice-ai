"use client";

let prewarmed = false;

/**
 * Silently warms the Stage-1 Living City module chunk and critical street/character
 * assets into the browser HTTP cache upon nav hover/focus or idle arrival so
 * tapping `/how-it-works` opens immediately without a waiting screen.
 */
export function prewarmLivingCityStory(): void {
  if (prewarmed || typeof window === "undefined") return;
  prewarmed = true;

  void import("./LivingCityDirector").catch(() => {});

  const stage1Urls = [
    "/how-it-works/city-opening-frame.webp",
    "/story/assets/characters/citizen_josh.glb",
    "/story/assets/clips/male_walk.json",
    "/story/assets/clips/walk_stop.json",
    "/story/assets/clips/looking_down.json",
    "/story/assets/clips/texting_focused.json",
    "/story/assets/city/bld_commercial_01.glb",
    "/story/assets/city/bld_apartment_01.glb",
  ];

  for (const url of stage1Urls) {
    fetch(url, { priority: "low" } as RequestInit).catch(() => {});
  }
}
