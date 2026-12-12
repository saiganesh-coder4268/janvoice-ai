#!/usr/bin/env node
/**
 * Validates `/how-it-works` Living City motion configuration invariants:
 * - Every chapter (0..5) exists cleanly with valid dwell and lighting state
 * - Camera linear & angular velocities between consecutive keyframes obey caps
 * Run via: npm run check:story
 */

import path from "node:path";
import { pathToFileURL } from "node:url";

const cfgUrl = pathToFileURL(
  path.resolve(process.cwd(), "src/components/how-it-works/living-city/storyMotionConfig.ts")
).href;

const cfg = await import(cfgUrl);

const errors = [];
const warnings = [];

// 1. Validate Chapter coverage 0..5 & lighting script presence
if (!Array.isArray(cfg.STORY_CHAPTERS) || cfg.STORY_CHAPTERS.length !== 6) {
  errors.push(`Expected 6 chapters in STORY_CHAPTERS, found ${cfg.STORY_CHAPTERS?.length}`);
} else {
  for (let i = 0; i < cfg.STORY_CHAPTERS.length; i++) {
    const ch = cfg.STORY_CHAPTERS[i];
    if (ch.index !== i) errors.push(`Chapter ${i} has mismatched index ${ch.index}`);
    if (!(ch.tEnd > ch.tStart)) {
      errors.push(`Chapter ${ch.num} (${ch.id}) invalid range [${ch.tStart}, ${ch.tEnd}]`);
    }
    const dwell = ch.tEnd - ch.tStart;
    if (dwell < 0.08) {
      warnings.push(`Chapter ${ch.num} (${ch.id}) narrow dwell span ${dwell.toFixed(3)}`);
    }
    const hasLight = cfg.CHAPTER_LIGHTING_SCRIPT.some((l) => l.chapterIndex === i);
    if (!hasLight) {
      errors.push(`Missing lighting keyframe for chapter ${ch.num} (${ch.id})`);
    }
  }
}

// 2. Validate actor desynchronized idle phase offsets
const phases = Object.values(cfg.ACTOR_MOTION_CONFIG?.idlePhaseOffsets || {});
const uniquePhases = new Set(phases.map((v) => Number(v).toFixed(2)));
if (uniquePhases.size !== phases.length) {
  errors.push("Duplicate actor idlePhaseOffsets found; characters must not sway in lockstep.");
}

// 3. Validate camera keyframe continuity, dt, linear speed, and angular speed
const shots = cfg.STORY_SHOT_KEYFRAMES;
const caps = cfg.CAMERA_MOTION_CAPS;

function dist3(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  return Math.hypot(dx, dy, dz);
}

function normDir(pos, look) {
  const dx = look.x - pos.x;
  const dy = look.y - pos.y;
  const dz = look.z - pos.z;
  const len = Math.max(1e-6, Math.hypot(dx, dy, dz));
  return { x: dx / len, y: dy / len, z: dz / len };
}

function angleDeg(v1, v2) {
  const dot = Math.max(-1, Math.min(1, v1.x * v2.x + v1.y * v2.y + v1.z * v2.z));
  return (Math.acos(dot) * 180) / Math.PI;
}

console.log(`Checking ${shots.length} keyframes against caps: linear <= ${caps.maxLinearSpeedPerT} m/unit, angular <= ${caps.maxAngularSpeedDegPerT} deg/unit`);

for (let i = 0; i < shots.length - 1; i++) {
  const a = shots[i];
  const b = shots[i + 1];
  const dt = b.t - a.t;
  if (dt <= 0) {
    errors.push(`Non-monotonic keyframe time at ${a.label} (${a.t}) -> ${b.label} (${b.t})`);
    continue;
  }
  if (dt < caps.minSegmentDt) {
    errors.push(`Segment ${a.label} -> ${b.label} dt=${dt.toFixed(4)} < minSegmentDt (${caps.minSegmentDt})`);
  }

  const linearDist = dist3(a.pos, b.pos);
  const linearSpeed = linearDist / dt;

  const dirA = normDir(a.pos, a.look);
  const dirB = normDir(b.pos, b.look);
  const lookAngleDeg = angleDeg(dirA, dirB);
  const angularSpeed = lookAngleDeg / dt;

  if (linearSpeed > caps.maxLinearSpeedPerT) {
    errors.push(
      `LINEAR SPEED EXCEEDED: "${a.label}" -> "${b.label}": ${linearDist.toFixed(2)}m in dt=${dt.toFixed(3)} = ${linearSpeed.toFixed(1)} m/unit > cap ${caps.maxLinearSpeedPerT}`
    );
  }
  if (angularSpeed > caps.maxAngularSpeedDegPerT) {
    errors.push(
      `ANGULAR SPEED EXCEEDED: "${a.label}" -> "${b.label}": ${lookAngleDeg.toFixed(1)}deg in dt=${dt.toFixed(3)} = ${angularSpeed.toFixed(1)} deg/unit > cap ${caps.maxAngularSpeedDegPerT}`
    );
  }
}

for (const w of warnings) {
  console.warn(`WARN: ${w}`);
}

if (errors.length > 0) {
  console.error(`\n[check-story] FAILED with ${errors.length} violation(s):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

console.log(`[check-story] OK: All ${cfg.STORY_CHAPTERS.length} chapters & ${shots.length} camera segments within caps.`);
