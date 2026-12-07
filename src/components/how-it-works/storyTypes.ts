export const STORY_CHAPTER_COUNT = 9;

export const PRIORITY_PALETTE = {
  criticalHigh: "#FF003C",
  medium: "#FF9D00",
  low: "#A855F7",
  resolved: "#00FF40",
} as const;

export interface WardBarInput {
  wardNumber: string;
  wardName: string;
  densityTier: string;
  score: number;
  status?: string;
  isFollowed?: boolean;
}

export interface SceneBarProjection {
  wardNumber: string;
  wardName: string;
  densityTier: string;
  score: number;
  color: string;
  x: number;
  y: number;
  visible: boolean;
  isFollowed: boolean;
}

export interface ScenePerfSample {
  avgFrameMs: number;
  fps: number;
  qualityTier: "high" | "medium" | "low";
}

export interface HowItWorksSceneOptions {
  maxDpr?: number;
  wardBarsData?: WardBarInput[];
  onFirstFrame?: () => void;
  onContextLost?: () => void;
  onBarsProjected?: (bars: SceneBarProjection[]) => void;
  onPerfSample?: (sample: ScenePerfSample) => void;
}

/**
 * Scroll-interpolated atmospheric backdrop tones matching the 9-chapter colour script:
 * 01–02 Blue Hour Dusk -> 03 Magenta Dusk -> 04–05 Navy Night -> 06 Office Teal ->
 * 07 Pre-Dawn Teal -> 08 Sunrise Orange -> 09 Golden Morning.
 * Uses deep teal/navy shadow floors (#07141f .. #0b1c2d) — never pure black (#000000).
 */
export const CHAPTER_COLOR_SCRIPT: readonly string[] = [
  "linear-gradient(180deg, #0c2238 0%, #193e61 52%, #07141f 100%)",
  "linear-gradient(180deg, #0d2740 0%, #1c476e 52%, #07141f 100%)",
  "linear-gradient(180deg, #1b1738 0%, #522e54 54%, #0d1629 100%)",
  "linear-gradient(180deg, #09182e 0%, #122a4d 56%, #07141f 100%)",
  "linear-gradient(180deg, #081529 0%, #112848 56%, #07141f 100%)",
  "linear-gradient(180deg, #0e2438 0%, #1b3d59 54%, #091726 100%)",
  "linear-gradient(180deg, #0c3342 0%, #185869 54%, #081d26 100%)",
  "linear-gradient(180deg, #3b2626 0%, #9c563a 52%, #121c29 100%)",
  "linear-gradient(180deg, #2d5d8c 0%, #6fa8d6 50%, #f0c994 100%)",
];

export function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export function getPriorityColorForScore(score: number, status?: string): string {
  if (status === "resolved") return PRIORITY_PALETTE.resolved;
  if (score >= 70) return PRIORITY_PALETTE.criticalHigh;
  if (score >= 45) return PRIORITY_PALETTE.medium;
  return PRIORITY_PALETTE.low;
}

/**
 * Hysteresis-stabilized chapter state machine mapping continuous scroll progress [0..1]
 * to strictly ONE active chapter index [0..count-1]. Prevents rapid boundary flicker.
 */
export function resolveActiveChapterWithHysteresis(
  progress: number,
  currentIdx: number,
  count: number = STORY_CHAPTER_COUNT
): number {
  const safeCount = Math.max(2, count);
  const clampedCur = Math.max(0, Math.min(safeCount - 1, currentIdx));
  const chapterFloat = clamp01(progress) * (safeCount - 1);
  const hysteresisBand = 0.14;

  let nextIdx = clampedCur;
  while (nextIdx < safeCount - 1 && chapterFloat > nextIdx + 0.5 + hysteresisBand) {
    nextIdx++;
  }
  while (nextIdx > 0 && chapterFloat < nextIdx - 0.5 - hysteresisBand) {
    nextIdx--;
  }
  return nextIdx;
}
