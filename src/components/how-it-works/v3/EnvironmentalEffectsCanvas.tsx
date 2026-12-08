"use client";

import { useEffect, useRef } from "react";

interface EnvironmentalEffectsCanvasProps {
  activeChapter: number;
  progress: number;
  disabled: boolean;
}

interface Drop {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
}

interface Mote {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  alpha: number;
  phase: number;
}

/**
 * Restrained atmospheric overlay (rain & puddle ripples in Scenes 01-02,
 * warm interior motes in Scene 04, morning sunlit motes in Scenes 05-06).
 * Disabled cleanly when `prefers-reduced-motion`, Save-Data, or mobile viewport is active.
 */
export function EnvironmentalEffectsCanvas({
  activeChapter,
  progress,
  disabled,
}: EnvironmentalEffectsCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef({ activeChapter, progress });

  useEffect(() => {
    stateRef.current = { activeChapter, progress };
  }, [activeChapter, progress]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || disabled) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let hidden = document.hidden;
    let width = 0;
    let height = 0;

    const drops: Drop[] = Array.from({ length: 58 }, (_, i) => ({
      x: ((i * 73) % 100) / 100,
      y: ((i * 41) % 100) / 100,
      len: 14 + (i % 5) * 5,
      speed: 0.55 + (i % 4) * 0.14,
      alpha: 0.08 + (i % 3) * 0.04,
    }));

    const motes: Mote[] = Array.from({ length: 28 }, (_, i) => ({
      x: ((i * 59) % 100) / 100,
      y: ((i * 37) % 100) / 100,
      r: 1.4 + (i % 3) * 0.9,
      vx: ((i % 2 === 0 ? 1 : -1) * (0.008 + (i % 4) * 0.004)),
      vy: -(0.012 + (i % 3) * 0.006),
      alpha: 0.18 + (i % 4) * 0.07,
      phase: i * 0.7,
    }));

    let ripplePhase = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = canvas.clientWidth || window.innerWidth;
      height = canvas.clientHeight || window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const onVisibility = () => {
      hidden = document.hidden;
    };

    resize();
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", onVisibility);

    let last = performance.now();
    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      if (hidden || width === 0 || height === 0) {
        last = now;
        return;
      }
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;

      ctx.clearRect(0, 0, width, height);
      const { activeChapter: ch } = stateRef.current;

      // Rain & gentle puddle ripple rings on opening dusk scenes (Ch 01 & Ch 02)
      if (ch === 0 || ch === 1) {
        const rainFade = ch === 0 ? 1 : 0.48;
        ctx.strokeStyle = `rgba(186, 210, 245, ${0.24 * rainFade})`;
        ctx.lineWidth = 1;
        for (const d of drops) {
          d.y += d.speed * dt;
          d.x -= d.speed * 0.14 * dt;
          if (d.y > 1.05) {
            d.y = -0.05;
            d.x = Math.random();
          }
          if (d.x < -0.05) d.x += 1.1;
          const px = d.x * width;
          const py = d.y * height;
          ctx.globalAlpha = d.alpha * rainFade;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px - d.len * 0.14, py + d.len);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;

        if (ch === 0) {
          ripplePhase = (ripplePhase + dt * 0.55) % 1;
          const r1 = ripplePhase;
          const r2 = (ripplePhase + 0.5) % 1;
          const cx = width * 0.525;
          const cy = height * 0.826;
          for (const rr of [r1, r2]) {
            ctx.strokeStyle = `rgba(218, 232, 250, ${(1 - rr) * 0.34})`;
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.ellipse(cx, cy, 12 + rr * 44, 3 + rr * 11, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      } else {
        // Suspended twilight/lamp/morning atmospheric motes for Scenes 03–06
        const warmTint =
          ch === 3
            ? "246, 206, 138"
            : ch === 5
            ? "255, 246, 210"
            : ch === 4
            ? "244, 198, 152"
            : "178, 206, 248";
        for (const m of motes) {
          m.x = (m.x + m.vx * dt + 1) % 1;
          m.y = (m.y + m.vy * dt + 1) % 1;
          const pulse = 0.65 + 0.35 * Math.sin(now * 0.0016 + m.phase);
          ctx.fillStyle = `rgba(${warmTint}, ${m.alpha * pulse})`;
          ctx.beginPath();
          ctx.arc(m.x * width, m.y * height, m.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [disabled]);

  if (disabled) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-10 h-full w-full"
    />
  );
}
