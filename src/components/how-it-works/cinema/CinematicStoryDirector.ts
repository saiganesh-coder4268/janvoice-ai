"use client";

import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import type { TranslationDictionary } from "@/lib/i18n/types";
import { loadHdriEnvironment } from "./mixamoAssetLoader";
import { createStoryCanvasScreens, StoryCanvasScreensRig } from "./storyCanvasScreens";
import { createUrbanEnvironment, UrbanEnvironmentRig } from "./urbanEnvironmentBuilder";
import { createOfficeEnvironment, OfficeEnvironmentRig } from "./officeEnvironmentBuilder";

interface ShotKeyframe {
  t: number;
  label: string;
  fov: number;
  pos: THREE.Vector3;
  look: THREE.Vector3;
}

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(e0: number, e1: number, x: number) {
  const t = clamp01((x - e0) / Math.max(0.0001, e1 - e0));
  return t * t * (3 - 2 * t);
}

function sampleCamera(stops: ShotKeyframe[], p: number, outPos: THREE.Vector3, outLook: THREE.Vector3): { fov: number; label: string } {
  if (p <= stops[0].t) {
    outPos.copy(stops[0].pos);
    outLook.copy(stops[0].look);
    return { fov: stops[0].fov, label: stops[0].label };
  }
  const last = stops.length - 1;
  if (p >= stops[last].t) {
    outPos.copy(stops[last].pos);
    outLook.copy(stops[last].look);
    return { fov: stops[last].fov, label: stops[last].label };
  }

  let i = 0;
  while (i < last - 1 && p > stops[i + 1].t) i++;
  const k0 = stops[Math.max(0, i - 1)];
  const k1 = stops[i];
  const k2 = stops[i + 1];
  const k3 = stops[Math.min(last, i + 2)];

  const span = Math.max(0.0001, k2.t - k1.t);
  const rawU = clamp01((p - k1.t) / span);
  const u = rawU;
  const u2 = u * u;
  const u3 = u2 * u;

  const h00 = 2 * u3 - 3 * u2 + 1;
  const h10 = u3 - 2 * u2 + u;
  const h01 = -2 * u3 + 3 * u2;
  const h11 = u3 - u2;

  const evalVec = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, out: THREE.Vector3) => {
    out.set(
      h00 * b.x + h10 * 0.5 * (c.x - a.x) + h01 * c.x + h11 * 0.5 * (d.x - b.x),
      h00 * b.y + h10 * 0.5 * (c.y - a.y) + h01 * c.y + h11 * 0.5 * (d.y - b.y),
      h00 * b.z + h10 * 0.5 * (c.z - a.z) + h01 * c.z + h11 * 0.5 * (d.z - b.z)
    );
  };

  evalVec(k0.pos, k1.pos, k2.pos, k3.pos, outPos);
  evalVec(k0.look, k1.look, k2.look, k3.look, outLook);
  const smoothU = rawU * rawU * (3 - 2 * rawU);
  return {
    fov: k1.fov + (k2.fov - k1.fov) * smoothU,
    label: rawU > 0.5 ? k2.label : k1.label,
  };
}

export interface CinematicPerfStats {
  fps: number;
  avgFrameMs: number;
  tier: "high" | "medium" | "low";
  shot: string;
}

/**
 * Full 6-Scene Continuous WebGL Director (`0.00 -> 1.00`):
 * Orchestrates dusk-to-sunrise HDRI environment lighting, Poly Haven CC0 street & office worlds,
 * Mixamo root-motion-matched characters (`Kate`, `Remy`, `Leonard`), live in-world product hardware,
 * Catmull-Rom 15-stop shot choreography, and adaptive WebGL performance scaling.
 */
export class CinematicStoryDirector {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;

  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;

  private screens: StoryCanvasScreensRig;
  private urbanRig: UrbanEnvironmentRig;
  private officeRig: OfficeEnvironmentRig;

  private duskEnv: { envTexture: THREE.Texture; rawEquirect: THREE.DataTexture; dispose: () => void } | null = null;
  private dawnEnv: { envTexture: THREE.Texture; rawEquirect: THREE.DataTexture; dispose: () => void } | null = null;

  private duskBg = new THREE.Color("#142130");
  private dawnBg = new THREE.Color("#cbe1f6");
  private duskFog = new THREE.Color("#172536");
  private dawnFog = new THREE.Color("#cfe4f7");
  private tmpColor = new THREE.Color();

  private duskHemiSky = new THREE.Color("#7fa6d1");
  private dawnHemiSky = new THREE.Color("#a8d4f7");
  private duskHemiGround = new THREE.Color("#2b3038");
  private dawnHemiGround = new THREE.Color("#736b5f");
  private duskKeyColor = new THREE.Color("#ffbc7d");
  private dawnKeyColor = new THREE.Color("#ffe5bd");

  private targetProgress = 0;
  private smoothProgress = 0;
  private pointerX = 0;
  private pointerY = 0;
  private smoothPX = 0;
  private smoothPY = 0;

  private reducedMotion = false;
  private qualityTier: "high" | "medium" | "low" = "high";
  private emaMs = 16.6;
  private frameCounter = 0;

  private clock = new THREE.Clock();
  private simElapsed = 0;
  private rafId: number | null = null;
  private disposed = false;

  private tmpPos = new THREE.Vector3();
  private tmpLook = new THREE.Vector3();

  private shots: ShotKeyframe[] = [
    // Scene 01 — Citizen Notices (`0.00 -> 0.17`)
    { t: 0.0, label: "1A Establishing", fov: 40, pos: new THREE.Vector3(-0.75, 1.84, 10.6), look: new THREE.Vector3(-3.2, 1.24, 3.0) },
    { t: 0.07, label: "1B Tracking", fov: 36, pos: new THREE.Vector3(-1.85, 1.54, 5.85), look: new THREE.Vector3(-3.65, 1.22, 2.25) },
    { t: 0.12, label: "1C Crossing Stop", fov: 35, pos: new THREE.Vector3(-3.08, 1.56, 3.45), look: new THREE.Vector3(-2.82, 1.05, 1.2) },
    { t: 0.17, label: "1D Puddle Reveal", fov: 35, pos: new THREE.Vector3(-4.22, 1.58, 2.42), look: new THREE.Vector3(-2.12, 0.34, 0.62) },

    // Scene 02 — Voice Capture (`0.17 -> 0.34`: Full head margin below header + palm-adjacent phone over lit dusk avenue)
    { t: 0.22, label: "2A Raises Phone", fov: 39, pos: new THREE.Vector3(-4.46, 1.58, 3.12), look: new THREE.Vector3(-3.45, 1.26, 1.22) },
    { t: 0.3, label: "2B Voice UI Focus", fov: 38, pos: new THREE.Vector3(-4.52, 1.56, 3.24), look: new THREE.Vector3(-3.48, 1.26, 1.26) },

    // Scene 03 — Structured AI Extraction (`0.34 -> 0.50`)
    { t: 0.39, label: "3A Signal Extraction", fov: 36, pos: new THREE.Vector3(-1.1, 4.35, -8.5), look: new THREE.Vector3(1.15, 4.55, -13.6) },
    { t: 0.47, label: "3B Window Approach", fov: 35, pos: new THREE.Vector3(14.5, 5.65, -33.2), look: new THREE.Vector3(21.6, 5.15, -34.0) },

    // Scene 04 — Civic Oversight Desk (`0.50 -> 0.68`: 3/4 room reveal showing Leonard + front screen cleanly, NEVER back bezel!)
    { t: 0.54, label: "4A Oversight Office", fov: 40, pos: new THREE.Vector3(24.55, 5.62, -31.15), look: new THREE.Vector3(21.85, 5.02, -34.45) },
    { t: 0.62, label: "4B Monitor Priority Queue", fov: 31, pos: new THREE.Vector3(23.75, 5.34, -32.62), look: new THREE.Vector3(22.02, 5.12, -34.02) },
    { t: 0.67, label: "4C Window Exit", fov: 36, pos: new THREE.Vector3(19.8, 5.62, -33.35), look: new THREE.Vector3(6.0, 3.8, -22.0) },

    // Scene 05 — Sunrise Tracking & Verified Repair (`0.68 -> 0.84`)
    { t: 0.72, label: "5A Dawn Transition", fov: 40, pos: new THREE.Vector3(11.5, 5.2, -23.0), look: new THREE.Vector3(-1.8, 1.6, -2.0) },
    { t: 0.81, label: "5B Repaired Crossing", fov: 36, pos: new THREE.Vector3(-3.1, 1.72, 3.35), look: new THREE.Vector3(-0.7, 1.24, -0.3) },

    // Scene 06 — Resolved Notification & 1d28a1d Open-Sky Finale (`0.84 -> 1.00`: full head breathing room + street behind)
    { t: 0.89, label: "6A Morning Relief", fov: 38, pos: new THREE.Vector3(-4.52, 1.58, 3.24), look: new THREE.Vector3(-3.26, 1.22, 1.05) },
    { t: 1.0, label: "6B Sunlit Finale", fov: 42, pos: new THREE.Vector3(-1.65, 3.35, 10.2), look: new THREE.Vector3(-0.4, 2.25, -14.0) },
  ];

  private onFirstFrame?: () => void;
  private onStats?: (s: CinematicPerfStats) => void;
  private onContextLost?: () => void;

  constructor(
    container: HTMLElement,
    initialCopy: TranslationDictionary["howItWorksV3"],
    opts: {
      reducedMotion?: boolean;
      onFirstFrame?: () => void;
      onStats?: (s: CinematicPerfStats) => void;
      onContextLost?: () => void;
    } = {}
  ) {
    this.container = container;
    this.reducedMotion = Boolean(opts.reducedMotion);
    this.onFirstFrame = opts.onFirstFrame;
    this.onStats = opts.onStats;
    this.onContextLost = opts.onContextLost;

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    const isMobile = width < 768;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !isMobile,
      powerPreference: "high-performance",
    });

    const gl = this.renderer.getContext();
    const dbgExt = gl.getExtension("WEBGL_debug_renderer_info");
    const rendererStr = dbgExt ? String(gl.getParameter(dbgExt.UNMASKED_RENDERER_WEBGL) || "") : "";
    const isSwGl = /swiftshader|llvmpipe|basic render/i.test(rendererStr);

    if (isSwGl) this.qualityTier = "low";
    else if (isMobile) this.qualityTier = "medium";

    this.renderer.setPixelRatio(this.getActiveDpr());
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !isMobile;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.domElement.style.position = "absolute";
    this.renderer.domElement.style.inset = "0";
    this.renderer.domElement.addEventListener("webglcontextlost", this.handleContextLost);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = this.duskBg.clone();
    this.scene.fog = new THREE.FogExp2(this.duskFog.getHex(), 0.0115);

    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 175);

    this.hemiLight = new THREE.HemisphereLight("#7fa6d1", "#2b3038", 0.78);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight("#ffbc7d", 1.85);
    this.sunLight.position.set(12, 14, 16);
    this.sunLight.castShadow = !isMobile;
    this.sunLight.shadow.mapSize.set(isMobile ? 512 : 2048, isMobile ? 512 : 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 56;
    this.sunLight.shadow.camera.left = -16;
    this.sunLight.shadow.camera.right = 16;
    this.sunLight.shadow.camera.top = 16;
    this.sunLight.shadow.camera.bottom = -16;
    this.sunLight.shadow.bias = -0.0012;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);

    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.screens = createStoryCanvasScreens(initialCopy);
    this.officeRig = createOfficeEnvironment(maxAniso, this.screens);
    this.urbanRig = createUrbanEnvironment(maxAniso, this.screens, this.officeRig.monitorAnchorWorldPos);
    this.scene.add(this.urbanRig.root, this.officeRig.root);

    if (!isSwGl) {
      const composer = new EffectComposer(this.renderer);
      composer.addPass(new RenderPass(this.scene, this.camera));
      const bloom = new UnrealBloomPass(new THREE.Vector2(width, height), 0.16, 0.34, 0.95);
      bloom.enabled = this.qualityTier === "high";
      composer.addPass(bloom);
      composer.addPass(new OutputPass());
      this.composer = composer;
      this.bloomPass = bloom;
    }

    window.addEventListener("resize", this.handleResize);
    window.addEventListener("pointermove", this.handlePointer, { passive: true });
  }

  public setCopy(copy: TranslationDictionary["howItWorksV3"]) {
    this.screens.setCopy(copy);
  }

  public async startAsync() {
    if (this.disposed) return;

    const hdri = await loadHdriEnvironment(
      this.renderer,
      "/story/assets/hdri/kiara_9_dusk_1k.hdr"
    );
    if (this.disposed) {
      hdri.dispose();
      return;
    }
    this.duskEnv = hdri;
    this.scene.environment = hdri.envTexture;
    this.scene.environmentIntensity = 0.88;

    await this.urbanRig.loadCoreStreetAsync();
    if (this.disposed) return;

    this.applySceneFrame(0, 0);
    this.renderFrame();
    this.onFirstFrame?.();
    this.startLoop();

    // Deferred background streaming for street vehicles/foliage, Scene 04 office props & sunrise HDRI
    void Promise.allSettled([
      this.urbanRig.loadSecondaryPropsAsync(),
      this.officeRig.loadOfficeAsync(),
      loadHdriEnvironment(this.renderer, "/story/assets/hdri/blouberg_sunrise_1_1k.hdr").then((env) => {
        if (this.disposed) env.dispose();
        else this.dawnEnv = env;
      }),
    ]);
  }

  public setTargetProgress(p: number) {
    this.targetProgress = clamp01(p);
    if (this.reducedMotion) {
      this.smoothProgress = this.targetProgress;
    }
  }

  private getActiveDpr() {
    const rawDpr = window.devicePixelRatio || 1;
    if (this.qualityTier === "low") return Math.min(rawDpr, 1.0);
    if (this.qualityTier === "medium") return Math.min(rawDpr, 1.25);
    return Math.min(rawDpr, 1.75);
  }

  private handleContextLost = (ev: Event) => {
    ev.preventDefault();
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.onContextLost?.();
  };

  private handleResize = () => {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.getActiveDpr());
    this.renderer.setSize(width, height);
    this.composer?.setSize(width, height);
    this.bloomPass?.setSize(width, height);
  };

  private handlePointer = (ev: PointerEvent) => {
    const nx = (ev.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
    const ny = (ev.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    this.pointerX = Math.max(-1, Math.min(1, nx));
    this.pointerY = Math.max(-1, Math.min(1, ny));
  };

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(tick);

      const dt = Math.min(0.05, this.clock.getDelta());
      this.simElapsed += dt;

      if (dt > 0.0001) {
        const ms = dt * 1000;
        this.emaMs = this.emaMs * 0.92 + ms * 0.08;
        this.frameCounter++;
        if (this.frameCounter % 24 === 0) {
          this.checkQualityGovernor();
        }
      }

      const follow = this.reducedMotion ? 1 : 1 - Math.exp(-12.5 * dt);
      this.smoothProgress += (this.targetProgress - this.smoothProgress) * follow;
      this.smoothPX += (this.pointerX - this.smoothPX) * follow * 0.5;
      this.smoothPY += (this.pointerY - this.smoothPY) * follow * 0.5;

      const label = this.applySceneFrame(this.smoothProgress, this.simElapsed);
      this.renderFrame();

      if (this.onStats && this.frameCounter % 6 === 0) {
        this.onStats({
          fps: Math.max(1, Math.round(1000 / Math.max(1, this.emaMs))),
          avgFrameMs: Number(this.emaMs.toFixed(1)),
          tier: this.qualityTier,
          shot: label,
        });
      }
    };

    this.rafId = requestAnimationFrame(tick);
  }

  private checkQualityGovernor() {
    if (this.emaMs > 28 && this.qualityTier === "high") {
      this.qualityTier = "medium";
      if (this.bloomPass) this.bloomPass.enabled = false;
      this.renderer.setPixelRatio(this.getActiveDpr());
    } else if (this.emaMs > 36 && this.qualityTier === "medium") {
      this.qualityTier = "low";
      this.renderer.shadowMap.enabled = false;
      this.renderer.setPixelRatio(this.getActiveDpr());
    }
  }

  private applySceneFrame(p: number, elapsed: number): string {
    const clampedP = clamp01(p);
    // Morning lighting progression begins as camera exits office window (`0.68 -> 0.85`)
    const morningT = smoothstep(0.68, 0.85, clampedP);
    const interiorT = smoothstep(0.47, 0.54, clampedP) * (1 - smoothstep(0.65, 0.71, clampedP));

    // Continuous Sky / Fog / Sun / IBL transition across Dusk -> Sunrise
    this.tmpColor.copy(this.duskBg).lerp(this.dawnBg, morningT);
    (this.scene.background as THREE.Color).copy(this.tmpColor);

    if (this.scene.fog instanceof THREE.FogExp2) {
      this.tmpColor.copy(this.duskFog).lerp(this.dawnFog, morningT);
      this.scene.fog.color.copy(this.tmpColor);
      const exteriorDensity = THREE.MathUtils.lerp(0.0115, 0.0068, morningT);
      // Drop interior fog density cleanly in Scene 04 so desk wood/contrast stays razor sharp
      this.scene.fog.density = THREE.MathUtils.lerp(exteriorDensity, 0.0012, interiorT);
    }

    this.hemiLight.color.copy(this.duskHemiSky).lerp(this.dawnHemiSky, morningT);
    this.hemiLight.groundColor.copy(this.duskHemiGround).lerp(this.dawnHemiGround, morningT);
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.78, 1.18, morningT);

    this.sunLight.color.copy(this.duskKeyColor).lerp(this.dawnKeyColor, morningT);
    this.sunLight.intensity = THREE.MathUtils.lerp(1.85, 2.55, morningT);
    this.sunLight.position.set(
      THREE.MathUtils.lerp(12, 16, morningT),
      THREE.MathUtils.lerp(14, 22, morningT),
      THREE.MathUtils.lerp(16, 12, morningT)
    );

    if (this.dawnEnv && morningT > 0.45 && this.scene.environment !== this.dawnEnv.envTexture) {
      this.scene.environment = this.dawnEnv.envTexture;
      this.scene.environmentIntensity = 1.05;
    } else if (this.duskEnv && morningT <= 0.45 && this.scene.environment !== this.duskEnv.envTexture) {
      this.scene.environment = this.duskEnv.envTexture;
      this.scene.environmentIntensity = 0.88;
    }

    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(1.06, 1.16, morningT);

    // Update both connected worlds + live CanvasTextures
    this.urbanRig.update(clampedP, morningT, elapsed);
    const scene04LocalT = clamp01((clampedP - 0.50) / 0.17);
    this.officeRig.update(scene04LocalT, Math.max(0.25, interiorT), elapsed);
    if (interiorT > 0.05) {
      this.screens.updateMonitorScroll(scene04LocalT);
    }

    const { fov, label } = sampleCamera(this.shots, clampedP, this.tmpPos, this.tmpLook);
    // Widen horizontal framing gently on tall portrait phones (`390x844`) so 3D monitors & cards never clip horizontally
    const aspectBoost = this.camera.aspect < 1.1 ? (1.15 - Math.max(0.45, this.camera.aspect)) * 18 : 0;
    this.camera.fov = fov + aspectBoost;
    this.camera.updateProjectionMatrix();

    const swayAmp = this.reducedMotion ? 0 : 0.025;
    const handheldY = this.reducedMotion ? 0 : Math.sin(elapsed * 0.72) * 0.008;
    this.camera.position.set(
      this.tmpPos.x + this.smoothPX * swayAmp,
      this.tmpPos.y - this.smoothPY * swayAmp * 0.55 + handheldY,
      this.tmpPos.z
    );
    this.camera.lookAt(
      this.tmpLook.x + this.smoothPX * swayAmp * 0.25,
      this.tmpLook.y - this.smoothPY * swayAmp * 0.2,
      this.tmpLook.z
    );

    return label;
  }

  private renderFrame() {
    if (this.composer && this.qualityTier !== "low") {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  public dispose() {
    this.disposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    window.removeEventListener("resize", this.handleResize);
    window.removeEventListener("pointermove", this.handlePointer);
    this.renderer.domElement.removeEventListener("webglcontextlost", this.handleContextLost);
    this.urbanRig.dispose();
    this.officeRig.dispose();
    this.screens.dispose();
    this.duskEnv?.dispose();
    this.dawnEnv?.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
