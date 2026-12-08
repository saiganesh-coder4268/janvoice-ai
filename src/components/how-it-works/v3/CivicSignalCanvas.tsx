"use client";

import { useEffect, useRef } from "react";

interface CivicSignalCanvasProps {
  activeChapter: number;
  progress: number;
  disabled: boolean;
}

const PALETTES = [
  [9, 19, 37, 37, 68, 95],
  [11, 26, 51, 21, 58, 90],
  [19, 25, 53, 39, 55, 94],
  [31, 28, 48, 77, 53, 61],
  [29, 43, 67, 117, 73, 62],
  [32, 56, 76, 245, 183, 104],
];

function mix(a: number, b: number, t: number) {
  return Math.round(a + (b - a) * t);
}

/**
 * A purpose-built canvas film. It does not illustrate a fictional city; it
 * visualizes the actual transformations the product performs as the visitor
 * moves through the story: observation, voice, structure, priority, progress.
 */
export function CivicSignalCanvas({ activeChapter, progress, disabled }: CivicSignalCanvasProps) {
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

    let width = 0;
    let height = 0;
    let raf = 0;
    let hidden = document.hidden;
    const particles = Array.from({ length: 86 }, (_, index) => ({
      x: ((index * 47) % 101) / 100,
      y: ((index * 71) % 101) / 100,
      s: 0.18 + (index % 7) * 0.055,
      p: index * 0.37,
    }));

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const visibility = () => { hidden = document.hidden; };
    resize();
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", visibility);

    const paint = (time: number) => {
      raf = requestAnimationFrame(paint);
      if (hidden || !width || !height) return;
      const { activeChapter: chapter, progress: storyProgress } = stateRef.current;
      const from = PALETTES[Math.max(0, chapter - 1)] ?? PALETTES[0];
      const to = PALETTES[chapter] ?? from;
      const phase = (storyProgress * 6) % 1;
      const top = `rgb(${mix(from[0], to[0], phase)}, ${mix(from[1], to[1], phase)}, ${mix(from[2], to[2], phase)})`;
      const bottom = `rgb(${mix(from[3], to[3], phase)}, ${mix(from[4], to[4], phase)}, ${mix(from[5], to[5], phase)})`;
      const gradient = ctx.createLinearGradient(0, 0, width, height);
      gradient.addColorStop(0, top);
      gradient.addColorStop(1, bottom);
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);

      // Fine texture and a slow camera drift keep the frame tactile, not static.
      ctx.fillStyle = "rgba(255,255,255,.045)";
      for (const particle of particles) {
        const px = (particle.x * width + Math.sin(time * .00015 + particle.p) * 18 + width) % width;
        const py = (particle.y * height + Math.cos(time * .00012 + particle.p) * 12 + height) % height;
        ctx.fillRect(px, py, particle.s, particle.s);
      }

      ctx.save();
      if (chapter <= 1) {
        // Rain is a real condition affecting the citizen's observation.
        ctx.strokeStyle = "rgba(202,224,255,.22)";
        ctx.lineWidth = 1;
        for (let i = 0; i < 52; i++) {
          const x = ((i * 97 + time * .08) % (width + 120)) - 60;
          const y = ((i * 131 + time * .24) % (height + 90)) - 45;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 11, y + 38); ctx.stroke();
        }
        const ripple = (time * .00034) % 1;
        ctx.strokeStyle = `rgba(217,237,255,${.32 * (1 - ripple)})`;
        ctx.beginPath(); ctx.ellipse(width * .63, height * .78, 18 + ripple * 86, 5 + ripple * 21, 0, 0, Math.PI * 2); ctx.stroke();
      }

      if (chapter === 1) {
        // Voice is visibly alive: it has rhythm and direction, rather than a decorative glow.
        const baseX = width * .67;
        const baseY = height * .54;
        ctx.strokeStyle = "rgba(164,211,255,.82)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < 96; i++) {
          const x = baseX + i * 3.2;
          const amp = 18 + 43 * Math.abs(Math.sin(i * .22 + time * .004));
          const y = baseY + Math.sin(i * .41 + time * .006) * amp;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      if (chapter === 2) {
        // Spoken signal resolves into legible fields; the order emerges in time.
        const x = width * .66;
        const y = height * .34;
        for (let i = 0; i < 4; i++) {
          const reveal = Math.max(0, Math.min(1, phase * 2.4 - i * .22));
          ctx.fillStyle = `rgba(182,218,255,${.16 + reveal * .42})`;
          ctx.fillRect(x, y + i * 63, 230 * reveal, 1.4);
          ctx.fillStyle = `rgba(230,241,255,${reveal * .8})`;
          ctx.fillRect(x, y + 14 + i * 63, (126 - i * 13) * reveal, 5);
        }
      }

      if (chapter === 3) {
        // Reports converge into one priority cluster, mirroring queue deduplication.
        const cx = width * .72; const cy = height * .49;
        for (let i = 0; i < 18; i++) {
          const angle = i * 0.91 + time * .00025;
          const radius = 165 - ((time * .018 + i * 13) % 130);
          const x = cx + Math.cos(angle) * radius;
          const y = cy + Math.sin(angle) * radius * .58;
          ctx.strokeStyle = "rgba(151,196,255,.26)";
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(cx, cy); ctx.stroke();
          ctx.fillStyle = "rgba(202,226,255,.72)";
          ctx.beginPath(); ctx.arc(x, y, 2.4, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = "rgba(77,143,255,.95)";
        ctx.beginPath(); ctx.arc(cx, cy, 14 + Math.sin(time * .004) * 2, 0, Math.PI * 2); ctx.fill();
      }

      if (chapter === 4) {
        // A route of accountability advances without pretending JanVoice performs field work.
        const x = width * .60; const y = height * .60;
        ctx.strokeStyle = "rgba(222,230,241,.35)"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 310, y); ctx.stroke();
        for (let i = 0; i < 4; i++) {
          const complete = i / 3 <= phase;
          ctx.fillStyle = complete ? "rgba(116,202,168,.95)" : "rgba(222,230,241,.46)";
          ctx.beginPath(); ctx.arc(x + i * 103, y, complete ? 9 : 6, 0, Math.PI * 2); ctx.fill();
        }
      }

      if (chapter === 5) {
        // Morning opens gradually rather than arriving as a visual effect.
        const bloom = ctx.createRadialGradient(width * .77, height * .28, 5, width * .77, height * .28, width * .58);
        bloom.addColorStop(0, "rgba(255,247,205,.58)"); bloom.addColorStop(1, "rgba(255,247,205,0)");
        ctx.fillStyle = bloom; ctx.fillRect(0, 0, width, height);
      }
      ctx.restore();
    };
    raf = requestAnimationFrame(paint);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", resize); document.removeEventListener("visibilitychange", visibility); };
  }, [disabled]);

  if (disabled) return null;
  return <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none fixed inset-0 z-[2]" />;
}
