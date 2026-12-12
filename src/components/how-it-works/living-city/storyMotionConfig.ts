/**
 * Single source of truth for `/how-it-works` Living City timing, easings,
 * camera velocity budgets, actor scale & blend timings, and per-chapter color script.
 * Keep pure TypeScript syntax (no `THREE` import) so `scripts/check-story.mjs`
 * can import and enforce invariants directly in Node v24+.
 */

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface ShotKeyframeConfig {
  t: number;
  label: string;
  fov: number;
  pos: Vec3Tuple;
  look: Vec3Tuple;
}

export interface ChapterLightingKeyframe {
  t: number;
  chapterIndex: number;
  name: string;
  bgColor: string;
  fogColor: string;
  fogDensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  keyColor: string;
  keyIntensity: number;
  sunPos: [number, number, number];
  exposure: number;
  heroLampIntensity: number;
  cornerLampIntensity: number;
  warmRoomEmissive: number;
  officeLightIntensity: number;
}

export interface ChapterTimingConfig {
  index: number;
  num: string;
  id: "notice" | "voice" | "structure" | "priority" | "action" | "resolution";
  tStart: number;
  tEnd: number;
  targetT: number;
  headlineRevealDelayMs: number;
  headlineFadeMs: number;
}

export const STORY_EASINGS = {
  clamp01(v: number): number {
    return Math.max(0, Math.min(1, v));
  },
  smoothstep(edge0: number, edge1: number, x: number): number {
    const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(0.0001, edge1 - edge0)));
    return t * t * (3 - 2 * t);
  },
  smootherstep(edge0: number, edge1: number, x: number): number {
    const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(0.0001, edge1 - edge0)));
    return t * t * t * (t * (t * 6 - 15) + 10);
  },
  /** Exponential damping coefficient for scroll tracking */
  cameraDampRate: 13.5,
  /** Duration of automated "Play Story" pass across t = 0..1 */
  autoplayDurationSeconds: 42.0,
  /** Canvas fade-in once first WebGL frame is painted */
  canvasFadeInMs: 200,
  /** Headline entrance fade once canvas first frame is ready */
  headlineFadeMs: 200,
} as const;

export const LIGHT_SURFACE_START_T = 0.77;
export const FINALE_OPEN_START_T = 0.94;

export const STORY_CHAPTERS: readonly ChapterTimingConfig[] = [
  {
    index: 0,
    num: "01",
    id: "notice",
    tStart: 0.0,
    tEnd: 0.16,
    targetT: 0.02,
    headlineRevealDelayMs: 0,
    headlineFadeMs: 200,
  },
  {
    index: 1,
    num: "02",
    id: "voice",
    tStart: 0.16,
    tEnd: 0.36,
    targetT: 0.28,
    headlineRevealDelayMs: 40,
    headlineFadeMs: 200,
  },
  {
    index: 2,
    num: "03",
    id: "structure",
    tStart: 0.36,
    tEnd: 0.5,
    targetT: 0.42,
    headlineRevealDelayMs: 40,
    headlineFadeMs: 200,
  },
  {
    index: 3,
    num: "04",
    id: "priority",
    tStart: 0.5,
    tEnd: 0.68,
    targetT: 0.61,
    headlineRevealDelayMs: 40,
    headlineFadeMs: 200,
  },
  {
    index: 4,
    num: "05",
    id: "action",
    tStart: 0.68,
    tEnd: 0.83,
    targetT: 0.79,
    headlineRevealDelayMs: 40,
    headlineFadeMs: 200,
  },
  {
    index: 5,
    num: "06",
    id: "resolution",
    tStart: 0.83,
    tEnd: 1.0,
    targetT: 0.995,
    headlineRevealDelayMs: 40,
    headlineFadeMs: 240,
  },
] as const;

export const ACTOR_MOTION_CONFIG = {
  sharedHeightScale: 1.0,
  heights: {
    citizen: 1.8, // ~5'11" adult citizen
    officer: 1.76,
    pedestrian: 1.78,
    worker: 1.78,
  },
  walkBlendSec: 0.28,
  idleBlendSec: 0.36,
  /** Explicitly desynchronized idle phase offsets (radians) across sibling characters */
  idlePhaseOffsets: {
    citizen: 0.0,
    pedestrian: 1.42,
    officer: 2.74,
    worker1: 0.91,
    worker2: 3.85,
  },
} as const;

export const CAMERA_MOTION_CAPS = {
  /** Maximum normalized camera travel velocity (world meters per 1.0 scroll progress) */
  maxLinearSpeedPerT: 400,
  /** Maximum normalized look-vector swing velocity (degrees per 1.0 scroll progress) */
  maxAngularSpeedDegPerT: 1450,
  minSegmentDt: 0.025,
} as const;

export const STORY_SHOT_KEYFRAMES: readonly ShotKeyframeConfig[] = [
  // Scene 01 — Coastal Street Descent & Citizen Notices (0.00 -> 0.16)
  { t: 0.0, label: "1A Evening Street Entrance", fov: 42, pos: { x: -0.7, y: 5.2, z: 12.2 }, look: { x: -2.6, y: 1.35, z: 1.2 } },
  { t: 0.085, label: "1B Track Sidewalk Walk", fov: 37, pos: { x: -0.95, y: 1.88, z: 7.6 }, look: { x: -3.85, y: 1.15, z: 2.2 } },
  { t: 0.145, label: "1C Notice Broken Road", fov: 37, pos: { x: -2.15, y: 1.68, z: 4.35 }, look: { x: -3.45, y: 0.96, z: 1.15 } },

  // Scene 02 — Pothole-Facing OTS Grip, Voice, Photo Evidence, Upload & Beam Launch (0.16 -> 0.36)
  { t: 0.195, label: "2A Turn & Raise Phone", fov: 39, pos: { x: -4.68, y: 1.8, z: 3.02 }, look: { x: -3.55, y: 1.12, z: 0.85 } },
  { t: 0.258, label: "2B Reporting Pothole OTS", fov: 39, pos: { x: -4.46, y: 1.82, z: 2.54 }, look: { x: -3.48, y: 1.12, z: 0.42 } },
  { t: 0.312, label: "2C Upload Confirmed & Launch", fov: 39, pos: { x: -4.3, y: 1.84, z: 2.7 }, look: { x: -3.18, y: 1.24, z: -0.35 } },
  { t: 0.36, label: "2D Follow Telemetry Arc", fov: 37, pos: { x: -1.35, y: 2.02, z: -2.6 }, look: { x: 3.8, y: 1.72, z: -12.8 } },

  // Scene 03 — Structured Intelligence & Clear Intersection Crane toward 2F Window (0.36 -> 0.50)
  { t: 0.405, label: "3A AI Extraction Kiosk", fov: 36, pos: { x: 1.75, y: 1.98, z: -9.2 }, look: { x: 4.35, y: 1.68, z: -13.2 } },
  { t: 0.450, label: "3B Intersection Crane", fov: 38, pos: { x: 2.2, y: 4.95, z: -23.2 }, look: { x: 15.5, y: 5.2, z: -32.6 } },
  { t: 0.495, label: "3C Oversight Window Entry", fov: 37, pos: { x: 14.5, y: 5.65, z: -32.5 }, look: { x: 22.2, y: 5.15, z: -33.9 } },

  // Scene 04 — Civic Oversight Office & Smooth Dispatch Exit (0.50 -> 0.68)
  { t: 0.545, label: "4A Oversight Office Orbit", fov: 39, pos: { x: 21.8, y: 5.65, z: -31.7 }, look: { x: 22.1, y: 5.1, z: -34.0 } },
  { t: 0.595, label: "4B Monitor Priority Queue", fov: 33, pos: { x: 24.08, y: 5.42, z: -32.16 }, look: { x: 22.02, y: 5.1, z: -34.02 } },
  { t: 0.638, label: "4C Window Dispatch Pull-Back", fov: 38, pos: { x: 17.6, y: 6.38, z: -31.8 }, look: { x: 8.2, y: 3.7, z: -29.6 } },
  { t: 0.68, label: "4D Intersection Dispatch Pivot", fov: 39, pos: { x: 4.8, y: 5.15, z: -23.6 }, look: { x: -0.2, y: 2.35, z: -10.5 } },

  // Scene 05 — Pre-Dawn Accountability & Active Road Repair Workzone along Clear Avenue (0.68 -> 0.83)
  { t: 0.72, label: "5A Avenue Workzone Descent", fov: 40, pos: { x: 2.4, y: 3.35, z: -10.5 }, look: { x: -1.1, y: 1.25, z: -0.6 } },
  { t: 0.76, label: "5B Pre-Dawn Curb Orbit", fov: 40, pos: { x: 2.85, y: 2.95, z: -1.8 }, look: { x: -1.55, y: 1.08, z: -0.35 } },
  { t: 0.795, label: "5C Pre-Dawn Workzone Approach", fov: 39, pos: { x: 3.45, y: 2.75, z: 3.1 }, look: { x: -1.75, y: 1.02, z: -0.2 } },
  { t: 0.83, label: "5D Crew, JCB & Asphalt Fix", fov: 38, pos: { x: 3.35, y: 2.55, z: 5.95 }, look: { x: -1.85, y: 1.0, z: -0.15 } },

  // Scene 06 — Resolved Notification & Golden Morning Coast (0.83 -> 1.00)
  { t: 0.88, label: "6A Resolved Street OTS", fov: 40, pos: { x: -4.38, y: 1.72, z: 2.26 }, look: { x: -3.82, y: 1.32, z: 1.05 } },
  { t: 0.94, label: "6B Morning Walk Release", fov: 37, pos: { x: -2.1, y: 2.05, z: 5.8 }, look: { x: -1.8, y: 1.5, z: -12.0 } },
  { t: 1.0, label: "6C Golden Coastal 1d28a1d Finale", fov: 44, pos: { x: -1.05, y: 4.35, z: 8.8 }, look: { x: -0.2, y: 2.2, z: -55.0 } },
];

export const CHAPTER_LIGHTING_SCRIPT: readonly ChapterLightingKeyframe[] = [
  {
    t: 0.0,
    chapterIndex: 0,
    name: "Blue Hour Street Arrival",
    bgColor: "#0f1b2e",
    fogColor: "#142238",
    fogDensity: 0.0068,
    hemiSky: "#6d96c4",
    hemiGround: "#242934",
    hemiIntensity: 1.05,
    keyColor: "#ffba78",
    keyIntensity: 2.05,
    sunPos: [16, 22, 18],
    exposure: 1.06,
    heroLampIntensity: 28,
    cornerLampIntensity: 18,
    warmRoomEmissive: 0.78,
    officeLightIntensity: 2.2,
  },
  {
    t: 0.25,
    chapterIndex: 1,
    name: "Twilight Voice Evidence",
    bgColor: "#0e192c",
    fogColor: "#132136",
    fogDensity: 0.0066,
    hemiSky: "#648fc0",
    hemiGround: "#222733",
    hemiIntensity: 1.04,
    keyColor: "#ffb46e",
    keyIntensity: 2.05,
    sunPos: [15.5, 21.5, 17.5],
    exposure: 1.07,
    heroLampIntensity: 30,
    cornerLampIntensity: 18.5,
    warmRoomEmissive: 0.8,
    officeLightIntensity: 2.8,
  },
  {
    t: 0.43,
    chapterIndex: 2,
    name: "Intersection Civic Blue",
    bgColor: "#101e34",
    fogColor: "#162640",
    fogDensity: 0.0056,
    hemiSky: "#719fd3",
    hemiGround: "#272e3b",
    hemiIntensity: 1.1,
    keyColor: "#ffc488",
    keyIntensity: 2.12,
    sunPos: [15.5, 21.0, 15.0],
    exposure: 1.08,
    heroLampIntensity: 25,
    cornerLampIntensity: 20,
    warmRoomEmissive: 0.82,
    officeLightIntensity: 5.2,
  },
  {
    t: 0.58,
    chapterIndex: 3,
    name: "Oversight Office Interior",
    bgColor: "#0f1c30",
    fogColor: "#152339",
    fogDensity: 0.0014,
    hemiSky: "#90b7e0",
    hemiGround: "#3b352f",
    hemiIntensity: 1.18,
    keyColor: "#ffd2a6",
    keyIntensity: 2.18,
    sunPos: [14.5, 20.0, 12.0],
    exposure: 1.12,
    heroLampIntensity: 18,
    cornerLampIntensity: 14,
    warmRoomEmissive: 0.86,
    officeLightIntensity: 7.8,
  },
  {
    t: 0.74,
    chapterIndex: 4,
    name: "Pre-Dawn Repair Workzone",
    bgColor: "#466389",
    fogColor: "#4d6b91",
    fogDensity: 0.0052,
    hemiSky: "#96bde6",
    hemiGround: "#47433c",
    hemiIntensity: 1.21,
    keyColor: "#ffd49e",
    keyIntensity: 2.38,
    sunPos: [17.0, 22.8, 14.5],
    exposure: 1.12,
    heroLampIntensity: 14,
    cornerLampIntensity: 10,
    warmRoomEmissive: 0.42,
    officeLightIntensity: 3.4,
  },
  {
    t: 0.88,
    chapterIndex: 5,
    name: "Golden Coastal Morning",
    bgColor: "#c4ddf4",
    fogColor: "#cae0f5",
    fogDensity: 0.0042,
    hemiSky: "#b5daf7",
    hemiGround: "#736b5f",
    hemiIntensity: 1.32,
    keyColor: "#ffe7c2",
    keyIntensity: 2.75,
    sunPos: [18.0, 24.0, 12.0],
    exposure: 1.15,
    heroLampIntensity: 3.0,
    cornerLampIntensity: 2.0,
    warmRoomEmissive: 0.08,
    officeLightIntensity: 1.4,
  },
] as const;

export interface InterpolatedLightingState {
  bgR: number;
  bgG: number;
  bgB: number;
  fogR: number;
  fogG: number;
  fogB: number;
  fogDensity: number;
  hemiSkyR: number;
  hemiSkyG: number;
  hemiSkyB: number;
  hemiGndR: number;
  hemiGndG: number;
  hemiGndB: number;
  hemiIntensity: number;
  keyR: number;
  keyG: number;
  keyB: number;
  keyIntensity: number;
  sunX: number;
  sunY: number;
  sunZ: number;
  exposure: number;
  heroLampIntensity: number;
  cornerLampIntensity: number;
  warmRoomEmissive: number;
  officeLightIntensity: number;
}

function parseHexLinearRGB(hex: string): [number, number, number] {
  const clean = hex.startsWith("#") ? hex.slice(1) : hex;
  const n = parseInt(clean, 16);
  const srgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => c / 255);
  // Standard sRGB -> Linear matching THREE.Color.set(hex)
  return srgb.map((c) =>
    c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  ) as [number, number, number];
}

const PARSED_LIGHT_FRAMES = CHAPTER_LIGHTING_SCRIPT.map((k) => ({
  t: k.t,
  bg: parseHexLinearRGB(k.bgColor),
  fog: parseHexLinearRGB(k.fogColor),
  fogDensity: k.fogDensity,
  hemiSky: parseHexLinearRGB(k.hemiSky),
  hemiGnd: parseHexLinearRGB(k.hemiGround),
  hemiIntensity: k.hemiIntensity,
  key: parseHexLinearRGB(k.keyColor),
  keyIntensity: k.keyIntensity,
  sunPos: k.sunPos,
  exposure: k.exposure,
  heroLampIntensity: k.heroLampIntensity,
  cornerLampIntensity: k.cornerLampIntensity,
  warmRoomEmissive: k.warmRoomEmissive,
  officeLightIntensity: k.officeLightIntensity,
}));

export function createInterpolatedLightingState(): InterpolatedLightingState {
  return {
    bgR: 0,
    bgG: 0,
    bgB: 0,
    fogR: 0,
    fogG: 0,
    fogB: 0,
    fogDensity: 0.0068,
    hemiSkyR: 0,
    hemiSkyG: 0,
    hemiSkyB: 0,
    hemiGndR: 0,
    hemiGndG: 0,
    hemiGndB: 0,
    hemiIntensity: 1.05,
    keyR: 0,
    keyG: 0,
    keyB: 0,
    keyIntensity: 2.05,
    sunX: 16,
    sunY: 22,
    sunZ: 18,
    exposure: 1.06,
    heroLampIntensity: 28,
    cornerLampIntensity: 18,
    warmRoomEmissive: 0.78,
    officeLightIntensity: 2.2,
  };
}

export function sampleLightingScript(
  p: number,
  out: InterpolatedLightingState
): InterpolatedLightingState {
  const frames = PARSED_LIGHT_FRAMES;
  const clamped = STORY_EASINGS.clamp01(p);
  let i = 0;
  while (i < frames.length - 2 && clamped > frames[i + 1].t) i++;
  const a = frames[i];
  const b = frames[Math.min(frames.length - 1, i + 1)];
  const w =
    a === b
      ? 0
      : STORY_EASINGS.smoothstep(a.t, b.t, clamped);

  const lrp = (x: number, y: number) => x + (y - x) * w;

  out.bgR = lrp(a.bg[0], b.bg[0]);
  out.bgG = lrp(a.bg[1], b.bg[1]);
  out.bgB = lrp(a.bg[2], b.bg[2]);

  out.fogR = lrp(a.fog[0], b.fog[0]);
  out.fogG = lrp(a.fog[1], b.fog[1]);
  out.fogB = lrp(a.fog[2], b.fog[2]);
  out.fogDensity = lrp(a.fogDensity, b.fogDensity);

  out.hemiSkyR = lrp(a.hemiSky[0], b.hemiSky[0]);
  out.hemiSkyG = lrp(a.hemiSky[1], b.hemiSky[1]);
  out.hemiSkyB = lrp(a.hemiSky[2], b.hemiSky[2]);

  out.hemiGndR = lrp(a.hemiGnd[0], b.hemiGnd[0]);
  out.hemiGndG = lrp(a.hemiGnd[1], b.hemiGnd[1]);
  out.hemiGndB = lrp(a.hemiGnd[2], b.hemiGnd[2]);
  out.hemiIntensity = lrp(a.hemiIntensity, b.hemiIntensity);

  out.keyR = lrp(a.key[0], b.key[0]);
  out.keyG = lrp(a.key[1], b.key[1]);
  out.keyB = lrp(a.key[2], b.key[2]);
  out.keyIntensity = lrp(a.keyIntensity, b.keyIntensity);

  out.sunX = lrp(a.sunPos[0], b.sunPos[0]);
  out.sunY = lrp(a.sunPos[1], b.sunPos[1]);
  out.sunZ = lrp(a.sunPos[2], b.sunPos[2]);

  out.exposure = lrp(a.exposure, b.exposure);
  out.heroLampIntensity = lrp(a.heroLampIntensity, b.heroLampIntensity);
  out.cornerLampIntensity = lrp(a.cornerLampIntensity, b.cornerLampIntensity);
  out.warmRoomEmissive = lrp(a.warmRoomEmissive, b.warmRoomEmissive);
  out.officeLightIntensity = lrp(a.officeLightIntensity, b.officeLightIntensity);

  return out;
}

export function resolveChapterIndex(p: number): number {
  for (let i = STORY_CHAPTERS.length - 1; i >= 0; i--) {
    if (p >= STORY_CHAPTERS[i].tStart) return i;
  }
  return 0;
}
