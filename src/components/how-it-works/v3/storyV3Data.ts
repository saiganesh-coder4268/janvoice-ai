export interface SceneV3Config {
  id: string;
  num: string;
  folder: string;
  polarity: "dark" | "light";
  /** Horizontal alignment of main editorial text block to preserve clear negative space over the illustration */
  layout: "left-top" | "left-mid" | "right-mid" | "left-bottom";
  /** Layer parallax multipliers relative to continuous scene travel (-1..1) */
  parallax: {
    sky: number;
    far: number;
    mid: number;
    fore: number;
  };
  /** Smooth atmospheric color bridging transition edges */
  atmosphereBg: string;
  scrimClass: string;
}

export const STORY_V3_SCENES: SceneV3Config[] = [
  {
    id: "chapter-1",
    num: "01",
    folder: "/story/scene-01",
    polarity: "dark",
    layout: "left-top",
    parallax: { sky: 8, far: 22, mid: 44, fore: 86 },
    atmosphereBg: "#121b30",
    scrimClass:
      "bg-gradient-to-r from-[#0b1222]/86 via-[#0b1222]/45 to-transparent",
  },
  {
    id: "chapter-2",
    num: "02",
    folder: "/story/scene-02",
    polarity: "dark",
    layout: "left-mid",
    parallax: { sky: 10, far: 26, mid: 48, fore: 92 },
    atmosphereBg: "#10182b",
    scrimClass:
      "bg-gradient-to-r from-[#0a1020]/88 via-[#0a1020]/52 to-transparent",
  },
  {
    id: "chapter-3",
    num: "03",
    folder: "/story/scene-03",
    polarity: "dark",
    layout: "left-top",
    parallax: { sky: 10, far: 28, mid: 52, fore: 96 },
    atmosphereBg: "#0e1628",
    scrimClass:
      "bg-gradient-to-r from-[#0a1020]/88 via-[#0a1020]/48 to-transparent",
  },
  {
    id: "chapter-4",
    num: "04",
    folder: "/story/scene-04",
    polarity: "dark",
    layout: "left-top",
    parallax: { sky: 6, far: 20, mid: 40, fore: 78 },
    atmosphereBg: "#18151b",
    scrimClass:
      "bg-gradient-to-r from-[#131117]/86 via-[#131117]/48 to-transparent",
  },
  {
    id: "chapter-5",
    num: "05",
    folder: "/story/scene-05",
    polarity: "dark",
    layout: "left-top",
    parallax: { sky: 10, far: 26, mid: 48, fore: 90 },
    atmosphereBg: "#26334c",
    scrimClass:
      "bg-gradient-to-r from-[#151e30]/82 via-[#151e30]/42 to-transparent",
  },
  {
    id: "chapter-6",
    num: "06",
    folder: "/story/scene-06",
    polarity: "light",
    layout: "left-top",
    parallax: { sky: 6, far: 18, mid: 34, fore: 64 },
    atmosphereBg: "#e9f3fb",
    scrimClass:
      "bg-[linear-gradient(to_bottom,rgba(239,246,252,0.92)_0%,rgba(233,243,251,0.72)_46%,transparent_76%)]",
  },
];

export const STORY_V3_CHAPTER_COUNT = STORY_V3_SCENES.length;

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
