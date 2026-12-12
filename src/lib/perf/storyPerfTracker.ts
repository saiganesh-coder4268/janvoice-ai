export interface PerfFrameSample {
  chapter: number;
  p: number;
  ms: number;
  isScrolling: boolean;
}

export interface PerfSlowFrame {
  chapter: number;
  p: number;
  ms: number;
  isScrolling: boolean;
  t: number;
}

export interface PerfResourceDelta {
  chapter: number;
  p: number;
  kind: "programs" | "textures" | "geometries";
  prev: number;
  next: number;
  delta: number;
}

export interface PerfEventLog {
  kind: string;
  chapter: number;
  p: number;
  detail: string;
  t: number;
}

export interface PerfFlashEvent {
  chapter: number;
  p: number;
  prevLuma: number;
  luma: number;
  delta: number;
  reason: string;
}

export interface ChapterStatsSummary {
  chapter: number;
  frames: number;
  gt24Count: number;
  p50Ms: number;
  p95Ms: number;
  maxMs: number;
  avgMs: number;
}

export interface StoryPerfSummary {
  scene: "livingCity" | "band4";
  perfHud: boolean;
  ready: boolean;
  firstFrameMs: number | null;
  totalFrames: number;
  gt24Count: number;
  flashCount: number;
  resourceDeltaCount: number;
  perChapter: ChapterStatsSummary[];
  longFrames: PerfSlowFrame[];
  flashEvents: PerfFlashEvent[];
  resourceDeltas: PerfResourceDelta[];
  events: PerfEventLog[];
}

declare global {
  interface Window {
    __storyPerf?: {
      livingCity?: StoryPerfTracker;
      band4?: StoryPerfTracker;
      getSummary?: (scene?: "livingCity" | "band4") => StoryPerfSummary | null;
    };
  }
}

function percentile(sorted: number[], pct: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * pct)));
  return Number(sorted[idx].toFixed(2));
}

export function isPerfQueryEnabled(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return new URLSearchParams(window.location.search).get("perf") === "1";
  } catch {
    return false;
  }
}

export class StoryPerfTracker {
  public readonly sceneName: "livingCity" | "band4";
  public readonly perfHud: boolean;

  private createdMs: number;
  private firstFrameMs: number | null = null;
  private ready = false;
  private baselineSet = false;
  private lastPrograms = 0;
  private lastTextures = 0;
  private lastGeometries = 0;

  private totalFrames = 0;
  private chapterBuckets = new Map<number, number[]>();
  private longFrames: PerfSlowFrame[] = [];
  private resourceDeltas: PerfResourceDelta[] = [];
  private events: PerfEventLog[] = [];
  private flashEvents: PerfFlashEvent[] = [];

  private pixelBuf = new Uint8Array(8 * 8 * 4);
  private pbo: WebGLBuffer | null = null;
  private pboFence: WebGLSync | null = null;
  private pboGl: WebGL2RenderingContext | null = null;
  private pboMeta: { chapter: number; p: number } | null = null;
  private lastLuma: number | null = null;
  private lastSampleChapter = 1;
  private lastSampleP = 0;
  private hudEl: HTMLDivElement | null = null;
  private lastHudUpdateMs = 0;

  constructor(sceneName: "livingCity" | "band4") {
    this.sceneName = sceneName;
    this.perfHud = isPerfQueryEnabled();
    this.createdMs = typeof performance !== "undefined" ? performance.now() : 0;

    if (typeof window !== "undefined") {
      if (!window.__storyPerf) {
        window.__storyPerf = {
          getSummary: (scene?: "livingCity" | "band4") => {
            const target = scene
              ? window.__storyPerf?.[scene]
              : window.__storyPerf?.livingCity || window.__storyPerf?.band4;
            return target ? target.getSummary() : null;
          },
        };
      }
      window.__storyPerf[sceneName] = this;
      if (this.perfHud) {
        this.mountHud();
      }
    }
  }

  private mountHud() {
    if (typeof document === "undefined" || this.hudEl) return;
    const el = document.createElement("div");
    el.id = `story-perf-hud-${this.sceneName}`;
    el.style.cssText =
      "position:fixed;bottom:14px;right:14px;z-index:9999;pointer-events:none;background:rgba(9,14,28,0.88);color:#e2e8f0;border:1px solid rgba(96,165,250,0.45);border-radius:10px;padding:8px 11px;font:600 11px/1.45 ui-monospace,SFMono-Regular,Menlo,monospace;white-space:pre;min-width:240px;box-shadow:0 8px 24px rgba(0,0,0,0.45);";
    el.textContent = `[perf:${this.sceneName}] initializing...`;
    document.body.appendChild(el);
    this.hudEl = el;
  }

  public markBaseline(programs: number, textures: number, geometries: number) {
    this.baselineSet = true;
    this.lastPrograms = programs;
    this.lastTextures = textures;
    this.lastGeometries = geometries;
    if (!this.ready) {
      this.ready = true;
      this.firstFrameMs = Number((performance.now() - this.createdMs).toFixed(1));
      this.logEvent("ready", this.lastSampleChapter, this.lastSampleP, `firstFrameMs=${this.firstFrameMs}`);
    }
  }

  public logEvent(kind: string, chapter: number, p: number, detail: string) {
    const entry: PerfEventLog = {
      kind,
      chapter,
      p: Number(p.toFixed(4)),
      detail,
      t: Number((performance.now() - this.createdMs).toFixed(1)),
    };
    if (this.events.length < 300) {
      this.events.push(entry);
    }
    if (this.perfHud) {
      console.info(`[storyPerf:${this.sceneName}] ${kind} ch=${chapter} p=${entry.p} ${detail}`);
    }
  }

  public recordFrame(opts: {
    chapter: number;
    p: number;
    ms: number;
    isScrolling: boolean;
    programs: number;
    textures: number;
    geometries: number;
    gl?: WebGLRenderingContext | WebGL2RenderingContext | null;
    cssWidth?: number;
    cssHeight?: number;
  }) {
    const { chapter, p, ms, isScrolling, programs, textures, geometries, gl } = opts;
    this.totalFrames++;
    this.lastSampleChapter = chapter;
    this.lastSampleP = p;

    let bucket = this.chapterBuckets.get(chapter);
    if (!bucket) {
      bucket = [];
      this.chapterBuckets.set(chapter, bucket);
    }
    if (bucket.length < 1800) {
      bucket.push(ms);
    }

    if (ms > 24 && this.totalFrames > 2) {
      const slow: PerfSlowFrame = {
        chapter,
        p: Number(p.toFixed(4)),
        ms: Number(ms.toFixed(2)),
        isScrolling,
        t: Number((performance.now() - this.createdMs).toFixed(1)),
      };
      if (this.longFrames.length < 250) {
        this.longFrames.push(slow);
      }
      if (this.perfHud) {
        console.warn(`[storyPerf:${this.sceneName}] >24ms frame: ch=${chapter} p=${slow.p} ms=${slow.ms}`);
      }
    }

    if (this.baselineSet) {
      const checks: Array<["programs" | "textures" | "geometries", number, number]> = [
        ["programs", this.lastPrograms, programs],
        ["textures", this.lastTextures, textures],
        ["geometries", this.lastGeometries, geometries],
      ];
      for (const [kind, prev, next] of checks) {
        if (next !== prev) {
          const d: PerfResourceDelta = {
            chapter,
            p: Number(p.toFixed(4)),
            kind,
            prev,
            next,
            delta: next - prev,
          };
          if (this.resourceDeltas.length < 200) {
            this.resourceDeltas.push(d);
          }
          if (this.perfHud) {
            console.info(`[storyPerf:${this.sceneName}] info.${kind} ${prev} -> ${next} (${d.delta >= 0 ? "+" : ""}${d.delta}) ch=${chapter} p=${d.p}`);
          }
        }
      }
      this.lastPrograms = programs;
      this.lastTextures = textures;
      this.lastGeometries = geometries;
    }

    // Non-blocking WebGL2 async PBO luminance sampler (zero GPU stall / zero p95 impact under ?perf=1)
    if (this.perfHud && gl && typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext) {
      try {
        if (this.pbo && this.pboFence && this.pboMeta) {
          const wait = gl.clientWaitSync(this.pboFence, 0, 0);
          if (wait === gl.ALREADY_SIGNALED || wait === gl.CONDITION_SATISFIED) {
            gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo);
            gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, this.pixelBuf);
            gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
            gl.deleteSync(this.pboFence);
            this.pboFence = null;

            let sum = 0;
            let alphaSum = 0;
            const pxCount = this.pixelBuf.length / 4;
            for (let i = 0; i < this.pixelBuf.length; i += 4) {
              sum += 0.2126 * this.pixelBuf[i] + 0.7152 * this.pixelBuf[i + 1] + 0.0722 * this.pixelBuf[i + 2];
              alphaSum += this.pixelBuf[i + 3];
            }
            const luma = sum / pxCount;
            const alphaMean = alphaSum / pxCount;
            if (this.lastLuma !== null) {
              const delta = Math.abs(luma - this.lastLuma);
              const suddenDropToBlack = luma < 4 && this.lastLuma > 18 && alphaMean > 20;
              const transparentWipe = alphaMean < 5 && this.sceneName === "livingCity";
              if (suddenDropToBlack || transparentWipe || delta > 68) {
                const evt: PerfFlashEvent = {
                  chapter: this.pboMeta.chapter,
                  p: Number(this.pboMeta.p.toFixed(4)),
                  prevLuma: Number(this.lastLuma.toFixed(1)),
                  luma: Number(luma.toFixed(1)),
                  delta: Number(delta.toFixed(1)),
                  reason: transparentWipe
                    ? "transparent-buffer"
                    : suddenDropToBlack
                    ? "black-flash"
                    : "luma-spike",
                };
                if (this.flashEvents.length < 100) {
                  this.flashEvents.push(evt);
                }
              }
            }
            this.lastLuma = luma;
          }
        }

        if (!this.pboFence && this.totalFrames % 6 === 0) {
          if (!this.pbo) {
            this.pboGl = gl;
            this.pbo = gl.createBuffer();
            gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo);
            gl.bufferData(gl.PIXEL_PACK_BUFFER, this.pixelBuf.byteLength, gl.STREAM_READ);
            gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
          }
          const dw = gl.drawingBufferWidth || 8;
          const dh = gl.drawingBufferHeight || 8;
          const sx = Math.max(0, Math.floor(dw * 0.5) - 4);
          const sy = Math.max(0, Math.floor(dh * 0.5) - 4);
          gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo);
          gl.readPixels(sx, sy, 8, 8, gl.RGBA, gl.UNSIGNED_BYTE, 0);
          gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
          this.pboFence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          this.pboMeta = { chapter, p };
        }
      } catch {}
    }

    if (this.perfHud && this.hudEl) {
      const now = performance.now();
      if (now - this.lastHudUpdateMs >= 160) {
        this.lastHudUpdateMs = now;
        const chArr = (bucket || []).slice().sort((a, b) => a - b);
        const p50 = percentile(chArr, 0.5);
        const p95 = percentile(chArr, 0.95);
        const mx = chArr.length ? Number(chArr[chArr.length - 1].toFixed(1)) : 0;
        this.hudEl.textContent =
          `[${this.sceneName}] ch=${chapter} p=${p.toFixed(3)} ready=${this.firstFrameMs ?? "..."}ms\n` +
          `p50=${p50} p95=${p95} max=${mx}ms (>24:${this.longFrames.length})\n` +
          `prog=${programs} tex=${textures} geo=${geometries} flash=${this.flashEvents.length}`;
      }
    }
  }

  public getSummary(): StoryPerfSummary {
    const perChapter: ChapterStatsSummary[] = [];
    const sortedChapters = Array.from(this.chapterBuckets.keys()).sort((a, b) => a - b);
    for (const ch of sortedChapters) {
      const raw = this.chapterBuckets.get(ch) || [];
      const sorted = raw.slice().sort((a, b) => a - b);
      const sum = raw.reduce((acc, v) => acc + v, 0);
      perChapter.push({
        chapter: ch,
        frames: raw.length,
        gt24Count: raw.filter((x) => x > 24).length,
        p50Ms: percentile(sorted, 0.5),
        p95Ms: percentile(sorted, 0.95),
        maxMs: sorted.length ? Number(sorted[sorted.length - 1].toFixed(2)) : 0,
        avgMs: raw.length ? Number((sum / raw.length).toFixed(2)) : 0,
      });
    }

    return {
      scene: this.sceneName,
      perfHud: this.perfHud,
      ready: this.ready,
      firstFrameMs: this.firstFrameMs,
      totalFrames: this.totalFrames,
      gt24Count: this.longFrames.length,
      flashCount: this.flashEvents.length,
      resourceDeltaCount: this.resourceDeltas.length,
      perChapter,
      longFrames: this.longFrames,
      flashEvents: this.flashEvents,
      resourceDeltas: this.resourceDeltas,
      events: this.events,
    };
  }

  public dispose() {
    if (this.pboGl) {
      try {
        if (this.pboFence) this.pboGl.deleteSync(this.pboFence);
        if (this.pbo) this.pboGl.deleteBuffer(this.pbo);
      } catch {}
    }
    this.pboFence = null;
    this.pbo = null;
    this.pboGl = null;
    if (this.hudEl && this.hudEl.parentNode) {
      this.hudEl.parentNode.removeChild(this.hudEl);
    }
    this.hudEl = null;
    if (typeof window !== "undefined" && window.__storyPerf?.[this.sceneName] === this) {
      delete window.__storyPerf[this.sceneName];
    }
  }
}
