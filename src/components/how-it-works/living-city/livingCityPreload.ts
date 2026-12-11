"use client";

let prewarmed = false;

/**
 * Silently warms Stage-1 Living City module chunks, Draco WASM decoder, character clips,
 * and Stage-1 road/building assets into HTTP cache so `/how-it-works` starts promptly.
 */
export function prewarmLivingCityStory(): void {
  if (prewarmed || typeof window === "undefined") return;
  prewarmed = true;

  void import("./LivingCityDirector").catch(() => {});

  const stage1Urls = [
    "/how-it-works/city-opening-frame.webp",
    "/story/draco/draco_decoder.wasm",
    "/story/draco/draco_wasm_wrapper.js",
    "/story/assets/characters/citizen_josh.glb",
    "/story/assets/clips/male_walk.json",
    "/story/assets/clips/walk_stop.json",
    "/story/assets/clips/looking_down.json",
    "/story/assets/clips/texting_focused.json",
    "/story/assets/textures/asphalt_diff.webp",
    "/story/assets/textures/asphalt_nor.webp",
    "/story/assets/textures/asphalt_rough.webp",
    "/story/assets/textures/sidewalk_diff.webp",
    "/story/assets/textures/sidewalk_nor.webp",
    "/story/assets/textures/sidewalk_rough.webp",
    "/story/assets/city/bld_commercial_01.glb",
    "/story/assets/city/bld_apartment_01.glb",
    "/story/assets/env/street_lamp_01.glb",
    "/story/assets/env/tuk-tuk.glb",
    "/story/assets/characters/authority_leonard.glb",
    "/story/assets/characters/pedestrian_remy.glb",
    "/story/assets/clips/typing.json",
    "/story/assets/clips/walking.json",
    "/story/assets/clips/idle.json",
    "/story/assets/env/office_desk.glb",
    "/story/assets/env/office_chair.glb",
  ];

  for (const url of stage1Urls) {
    fetch(url, { priority: "low" } as RequestInit).catch(() => {});
  }
}
