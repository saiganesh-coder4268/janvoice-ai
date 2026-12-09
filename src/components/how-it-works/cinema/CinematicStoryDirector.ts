"use client";

import * as THREE from "three";
import type { TranslationDictionary } from "@/lib/i18n/types";
import { loadHdriEnvironment, loadMixamoActor, MixamoActorRig } from "./mixamoAssetLoader";
import { createStoryCanvasScreens, StoryCanvasScreensRig } from "./storyCanvasScreens";
import { attachHumanoidPhoneRig, HumanoidPhoneRig } from "./humanoidPhoneRig";
import { createInstancedStreetWorld, InstancedStreetWorld } from "./instancedStreetBuilder";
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

function sampleCamera(
  stops: ShotKeyframe[],
  p: number,
  outPos: THREE.Vector3,
  outLook: THREE.Vector3
): { fov: number; label: string } {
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
  const u2 = rawU * rawU;
  const u3 = u2 * rawU;

  const h00 = 2 * u3 - 3 * u2 + 1;
  const h10 = u3 - 2 * u2 + rawU;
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

  // Guard exterior camera corridor (`buildings at |x| >= 6.1`) except when approaching/inside office wing (`0.43..0.72`)
  if (p < 0.43 || p > 0.72) {
    outPos.x = Math.max(-5.55, Math.min(5.55, outPos.x));
  }
  outPos.y = Math.max(0.38, outPos.y);

  const su = u2 * (3 - 2 * rawU);
  return {
    fov: k1.fov + (k2.fov - k1.fov) * su,
    label: rawU > 0.5 ? k2.label : k1.label,
  };
}

/**
 * Full 6-Scene Continuous Real-Time Cinema Director (`Zero-Hitch Architecture`):
 * - Preloads & compiles ALL textures, both HDRIs, instanced Poly Haven street bays,
 *   grounded civic kiosks, oversight office suite, characters & clips upfront via `compileAsync`.
 * - Drives physical Two-Bone IK + Five-Finger Smartphone Grip (`Chapter 02` & `Chapter 06`).
 * - Eliminates Composer/Bloom passes & DOM mutation loops for consistent 60 FPS desktop / 30+ FPS mobile.
 */
export class CinematicStoryDirector {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;

  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;

  private screens: StoryCanvasScreensRig;
  private streetWorld: InstancedStreetWorld;
  private officeRig: OfficeEnvironmentRig;
  private citizen: MixamoActorRig | null = null;
  private pedestrian: MixamoActorRig | null = null;
  private phoneRig: HumanoidPhoneRig | null = null;

  private duskEnv: { envTexture: THREE.Texture; rawEquirect: THREE.DataTexture; dispose: () => void } | null = null;
  private dawnEnv: { envTexture: THREE.Texture; rawEquirect: THREE.DataTexture; dispose: () => void } | null = null;

  private duskBg = new THREE.Color("#142130");
  private dawnBg = new THREE.Color("#cbe1f6");
  private duskFog = new THREE.Color("#172536");
  private dawnFog = new THREE.Color("#cfe4f7");
  private tmpColor = new THREE.Color();

  private duskHemiSky = new THREE.Color("#7ea6d1");
  private dawnHemiSky = new THREE.Color("#a8d4f7");
  private duskHemiGround = new THREE.Color("#2c323b");
  private dawnHemiGround = new THREE.Color("#736b5f");
  private duskKeyColor = new THREE.Color("#ffc184");
  private dawnKeyColor = new THREE.Color("#ffe5bd");

  private targetProgress = 0;
  private smoothProgress = 0;
  private autoPlay = false;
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
    // Scene 01 — Citizen Notices (`0.00 -> 0.16`)
    { t: 0.0, label: "1A Establish Street", fov: 40, pos: new THREE.Vector3(-0.85, 1.84, 9.6), look: new THREE.Vector3(-3.1, 1.24, 2.8) },
    { t: 0.08, label: "1B Track Stop", fov: 36, pos: new THREE.Vector3(-2.05, 1.54, 4.95), look: new THREE.Vector3(-3.62, 1.18, 1.85) },
    { t: 0.14, label: "1C Notice Road Break", fov: 35, pos: new THREE.Vector3(-4.18, 1.56, 2.55), look: new THREE.Vector3(-2.35, 0.36, 0.82) },

    // Scene 02 — Physical Smartphone Reach, Grip & Voice UI (`0.16 -> 0.36`)
    { t: 0.2, label: "2A Reach & Grip", fov: 34, pos: new THREE.Vector3(-3.44, 1.32, 2.55), look: new THREE.Vector3(-3.92, 1.0, 1.58) },
    { t: 0.28, label: "2B Held Voice UI OTS", fov: 29, pos: new THREE.Vector3(-3.32, 1.56, 2.2), look: new THREE.Vector3(-3.84, 1.36, 1.4) },
    { t: 0.35, label: "2C Lower & Transmit", fov: 35, pos: new THREE.Vector3(-3.45, 1.52, 3.05), look: new THREE.Vector3(-3.88, 1.24, 1.55) },

    // Scene 03 — Grounded Sidewalk Kiosk & Structured Telemetry (`0.36 -> 0.50`)
    { t: 0.42, label: "3A AI Extraction Kiosk", fov: 33, pos: new THREE.Vector3(2.25, 1.88, -9.85), look: new THREE.Vector3(4.55, 1.66, -13.6) },
    { t: 0.48, label: "3B Oversight Window Approach", fov: 35, pos: new THREE.Vector3(14.5, 5.65, -33.2), look: new THREE.Vector3(21.6, 5.15, -34.0) },

    // Scene 04 — Civic Oversight Office (`0.50 -> 0.68`)
    { t: 0.54, label: "4A Oversight Office", fov: 40, pos: new THREE.Vector3(24.55, 5.62, -31.15), look: new THREE.Vector3(21.85, 5.02, -34.45) },
    { t: 0.62, label: "4B Monitor Priority Queue", fov: 31, pos: new THREE.Vector3(23.88, 5.34, -32.38), look: new THREE.Vector3(22.02, 5.12, -34.02) },
    { t: 0.67, label: "4C Window Exit", fov: 36, pos: new THREE.Vector3(19.8, 5.62, -33.35), look: new THREE.Vector3(6.0, 3.8, -22.0) },

    // Scene 05 — Dawn Accountability & Verified Repair (`0.68 -> 0.83`)
    { t: 0.73, label: "5A Dawn Transition", fov: 39, pos: new THREE.Vector3(10.8, 4.9, -20.5), look: new THREE.Vector3(-2.1, 1.35, -1.2) },
    { t: 0.8, label: "5B Accountability & Repair", fov: 35, pos: new THREE.Vector3(-0.55, 1.82, 2.95), look: new THREE.Vector3(-3.45, 1.18, -1.55) },

    // Scene 06 — Resolved Notification Hold & 1d28a1d Open-Sky Finale (`0.83 -> 1.00`)
    { t: 0.88, label: "6A Resolved Held Phone", fov: 29, pos: new THREE.Vector3(-3.28, 1.57, 2.22), look: new THREE.Vector3(-3.84, 1.36, 1.42) },
    { t: 0.94, label: "6B Calm Release", fov: 36, pos: new THREE.Vector3(-3.2, 1.64, 4.2), look: new THREE.Vector3(-3.7, 1.32, 1.5) },
    { t: 1.0, label: "6C Sunlit 1d28a1d Finale", fov: 42, pos: new THREE.Vector3(-1.35, 3.65, 10.6), look: new THREE.Vector3(-0.4, 2.15, -14.0) },
  ];

  private onReady?: () => void;
  private onProgressLoad?: (pct: number) => void;
  private onChapterChange?: (chIdx: number) => void;
  private onLightSurfaceChange?: (isLight: boolean) => void;
  private onFinaleChange?: (isFinale: boolean) => void;
  private onAutoProgress?: (p: number) => void;
  private onContextLost?: () => void;

  private lastChapterIdx = 0;
  private lastLight = false;
  private lastFinale = false;
  private lastShotLabel = "";

  constructor(
    container: HTMLElement,
    initialCopy: TranslationDictionary["howItWorksV3"],
    opts: {
      reducedMotion?: boolean;
      onReady?: () => void;
      onProgressLoad?: (pct: number) => void;
      onChapterChange?: (chIdx: number) => void;
      onLightSurfaceChange?: (isLight: boolean) => void;
      onFinaleChange?: (isFinale: boolean) => void;
      onAutoProgress?: (p: number) => void;
      onContextLost?: () => void;
    } = {}
  ) {
    this.container = container;
    this.reducedMotion = Boolean(opts.reducedMotion);
    this.onReady = opts.onReady;
    this.onProgressLoad = opts.onProgressLoad;
    this.onChapterChange = opts.onChapterChange;
    this.onLightSurfaceChange = opts.onLightSurfaceChange;
    this.onFinaleChange = opts.onFinaleChange;
    this.onAutoProgress = opts.onAutoProgress;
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
    this.scene.fog = new THREE.FogExp2(this.duskFog.getHex(), 0.0112);

    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 175);

    this.hemiLight = new THREE.HemisphereLight("#7ea6d1", "#2c323b", 0.82);
    this.sunLight = new THREE.DirectionalLight("#ffc184", 1.85);
    this.sunLight.position.set(12, 15, 16);
    this.sunLight.castShadow = !isMobile;
    this.sunLight.shadow.mapSize.set(isSwGl ? 512 : 1024, isSwGl ? 512 : 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 52;
    this.sunLight.shadow.camera.left = -14;
    this.sunLight.shadow.camera.right = 14;
    this.sunLight.shadow.camera.top = 14;
    this.sunLight.shadow.camera.bottom = -14;
    this.sunLight.shadow.bias = -0.001;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.hemiLight, this.sunLight);

    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.screens = createStoryCanvasScreens(initialCopy);
    this.officeRig = createOfficeEnvironment(maxAniso, this.screens);
    this.streetWorld = createInstancedStreetWorld(this.screens, this.officeRig.monitorAnchorWorldPos);
    this.scene.add(this.streetWorld.root, this.officeRig.root);

    window.addEventListener("resize", this.handleResize);
  }

  public setCopy(copy: TranslationDictionary["howItWorksV3"]) {
    this.screens.setCopy(copy);
  }

  public setTargetProgress(p: number) {
    this.autoPlay = false;
    this.targetProgress = clamp01(p);
    if (this.reducedMotion) this.smoothProgress = this.targetProgress;
  }

  public setAutoPlay(enabled: boolean) {
    this.autoPlay = enabled;
    if (enabled && this.smoothProgress >= 0.99) {
      this.targetProgress = 0;
      this.smoothProgress = 0;
    }
  }

  public async startAsync() {
    if (this.disposed) return;
    this.onProgressLoad?.(15);

    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    // Preload ALL 6 scenes upfront cleanly (`0 mid-scroll pops, 0 mid-scroll shader freezes`)
    const [duskHdri, dawnHdri, kateRig, remyRig] = await Promise.all([
      loadHdriEnvironment(this.renderer, "/story/assets/hdri/kiara_9_dusk_1k.hdr"),
      loadHdriEnvironment(this.renderer, "/story/assets/hdri/blouberg_sunrise_1_1k.hdr"),
      loadMixamoActor("/story/assets/characters/citizen_kate.glb", 1.66),
      loadMixamoActor("/story/assets/characters/pedestrian_remy.glb", 1.76),
      this.streetWorld.prebuildAllAsync(maxAniso),
      this.officeRig.loadOfficeAsync(),
    ]);
    if (this.disposed) {
      duskHdri.dispose();
      dawnHdri.dispose();
      kateRig.dispose();
      remyRig.dispose();
      return;
    }
    this.onProgressLoad?.(70);

    this.duskEnv = duskHdri;
    this.dawnEnv = dawnHdri;
    this.scene.environment = duskHdri.envTexture;
    this.scene.environmentIntensity = 0.88;

    await Promise.all([
      kateRig.loadClip("walk", "/story/assets/clips/female_walk.json", { stripRootMotion: true }),
      kateRig.loadClip("stop", "/story/assets/clips/female_stop.json", { stripRootMotion: true }),
      kateRig.loadClip("idle", "/story/assets/clips/idle.json"),
      kateRig.loadClip("looking_down", "/story/assets/clips/looking_down.json"),
      kateRig.loadClip("happy_idle", "/story/assets/clips/happy_idle.json"),
      remyRig.loadClip("walk", "/story/assets/clips/walking.json", { stripRootMotion: true }),
    ]);
    if (this.disposed) return;
    this.onProgressLoad?.(88);

    kateRig.root.position.set(-4.12, 0.16, 4.65);
    kateRig.root.rotation.y = Math.PI;
    this.scene.add(kateRig.root);
    this.citizen = kateRig;

    remyRig.root.position.set(4.35, 0.16, -6.5);
    remyRig.root.rotation.y = 0;
    this.scene.add(remyRig.root);
    this.pedestrian = remyRig;

    this.phoneRig = attachHumanoidPhoneRig(kateRig, this.screens.phoneTexture);

    // Pre-compile ALL shaders & HDRI permutations upfront (`phone + kiosks + office + dawnEnv`)
    this.phoneRig.phoneGroup.visible = true;
    this.streetWorld.setShaderWarmup(true);
    this.scene.environment = this.dawnEnv.envTexture;
    this.applySceneFrame(0.54, 0);
    await this.renderer.compileAsync(this.scene, this.camera);
    this.renderer.render(this.scene, this.camera);

    this.scene.environment = this.duskEnv.envTexture;
    this.phoneRig.phoneGroup.visible = false;
    this.streetWorld.setShaderWarmup(false);
    this.applySceneFrame(0, 0);
    this.renderer.render(this.scene, this.camera);
    this.onProgressLoad?.(100);

    this.onReady?.();
    this.startLoop();
  }

  private getActiveDpr() {
    const raw = window.devicePixelRatio || 1;
    if (this.qualityTier === "low") return Math.min(raw, 1.0);
    if (this.qualityTier === "medium") return Math.min(raw, 1.25);
    return Math.min(raw, 1.75);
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
        if (this.frameCounter % 30 === 0) this.checkQualityGovernor();
      }

      if (this.autoPlay) {
        this.targetProgress = Math.min(1, this.targetProgress + dt / 42.0);
        this.smoothProgress = this.targetProgress;
        this.onAutoProgress?.(this.smoothProgress);
        if (this.targetProgress >= 1) this.autoPlay = false;
      } else {
        const follow = this.reducedMotion ? 1 : 1 - Math.exp(-18.0 * dt);
        this.smoothProgress += (this.targetProgress - this.smoothProgress) * follow;
      }

      const shotLabel = this.applySceneFrame(this.smoothProgress, this.simElapsed);
      this.renderer.render(this.scene, this.camera);

      // Zero-churn React boundary transitions ONLY on threshold cross
      let nextCh = 0;
      if (this.smoothProgress >= 0.83) nextCh = 5;
      else if (this.smoothProgress >= 0.68) nextCh = 4;
      else if (this.smoothProgress >= 0.5) nextCh = 3;
      else if (this.smoothProgress >= 0.36) nextCh = 2;
      else if (this.smoothProgress >= 0.16) nextCh = 1;

      if (nextCh !== this.lastChapterIdx) {
        this.lastChapterIdx = nextCh;
        this.onChapterChange?.(nextCh);
      }

      const isLight = this.smoothProgress >= 0.77;
      if (isLight !== this.lastLight) {
        this.lastLight = isLight;
        this.onLightSurfaceChange?.(isLight);
      }

      const isFinale = this.smoothProgress >= 0.94;
      if (isFinale !== this.lastFinale) {
        this.lastFinale = isFinale;
        this.onFinaleChange?.(isFinale);
      }

      if (this.frameCounter % 6 === 0 || shotLabel !== this.lastShotLabel) {
        this.lastShotLabel = shotLabel;
        (window as unknown as { __STORY_METRICS__?: Record<string, string | number | boolean> }).__STORY_METRICS__ = {
          ch: nextCh + 1,
          fin: isFinale,
          fps: Math.max(1, Math.round(1000 / Math.max(1, this.emaMs))),
          frameMs: this.emaMs.toFixed(1),
          calls: this.renderer.info.render.calls,
          tris: this.renderer.info.render.triangles,
          shot: shotLabel,
          p: this.smoothProgress.toFixed(3),
        };
      }
    };

    this.rafId = requestAnimationFrame(tick);
  }

  private checkQualityGovernor() {
    if (this.emaMs > 28 && this.qualityTier === "high") {
      this.qualityTier = "medium";
      this.renderer.setPixelRatio(this.getActiveDpr());
    } else if (this.emaMs > 36 && this.qualityTier === "medium") {
      this.qualityTier = "low";
      this.renderer.shadowMap.enabled = false;
      this.renderer.setPixelRatio(this.getActiveDpr());
    }
  }

  private applySceneFrame(p: number, elapsed: number): string {
    const clampedP = clamp01(p);
    const morningT = smoothstep(0.68, 0.85, clampedP);
    const interiorT = smoothstep(0.47, 0.54, clampedP) * (1 - smoothstep(0.65, 0.71, clampedP));

    // Continuous Sky / Fog / Sun / Pre-warmed HDRI Transition (`zero pop`)
    this.tmpColor.copy(this.duskBg).lerp(this.dawnBg, morningT);
    (this.scene.background as THREE.Color).copy(this.tmpColor);

    if (this.scene.fog instanceof THREE.FogExp2) {
      this.tmpColor.copy(this.duskFog).lerp(this.dawnFog, morningT);
      this.scene.fog.color.copy(this.tmpColor);
      const extDensity = THREE.MathUtils.lerp(0.0112, 0.0068, morningT);
      this.scene.fog.density = THREE.MathUtils.lerp(extDensity, 0.0012, interiorT);
    }

    this.hemiLight.color.copy(this.duskHemiSky).lerp(this.dawnHemiSky, morningT);
    this.hemiLight.groundColor.copy(this.duskHemiGround).lerp(this.dawnHemiGround, morningT);
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.82, 1.18, morningT);

    this.sunLight.color.copy(this.duskKeyColor).lerp(this.dawnKeyColor, morningT);
    this.sunLight.intensity = THREE.MathUtils.lerp(1.85, 2.5, morningT);
    this.sunLight.position.set(
      THREE.MathUtils.lerp(12, 16, morningT),
      THREE.MathUtils.lerp(15, 22, morningT),
      THREE.MathUtils.lerp(16, 12, morningT)
    );

    if (this.dawnEnv && morningT > 0.45 && this.scene.environment !== this.dawnEnv.envTexture) {
      this.scene.environment = this.dawnEnv.envTexture;
      this.scene.environmentIntensity = 1.04;
    } else if (this.duskEnv && morningT <= 0.45 && this.scene.environment !== this.duskEnv.envTexture) {
      this.scene.environment = this.duskEnv.envTexture;
      this.scene.environmentIntensity = 0.88;
    }

    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(1.06, 1.14, morningT);

    // Update urban street world, grounded kiosks, patched road, and office world
    this.streetWorld.updateTrafficAndAtmosphere(clampedP, morningT, elapsed);
    const scene04T = clamp01((clampedP - 0.5) / 0.17);
    this.officeRig.update(scene04T, Math.max(0.25, interiorT), elapsed);
    if (interiorT > 0.05) {
      this.screens.updateMonitorScroll(scene04T);
    }

    // Hero Citizen (`Kate`) continuous foot-locked locomotion + physical Two-Bone IK Smartphone Grip
    if (this.citizen) {
      // Scene 01 walk (`0..0.11`) + stop (`0.11..0.14`)
      const walkU = Math.min(1, clampedP / 0.1);
      const stopU = smoothstep(0.1, 0.14, clampedP);
      const walkDist = walkU * 2.55;
      const stopDist = stopU * 0.45;
      const posZ = 4.65 - walkDist - stopDist;

      this.citizen.root.position.set(-4.12, 0.16, posZ);
      this.streetWorld.citizenContactShadow.position.set(-4.12, 0.166, posZ);

      const s1Yaw = THREE.MathUtils.lerp(Math.PI, Math.PI - 0.68, smoothstep(0.11, 0.15, clampedP));
      const morningYaw = THREE.MathUtils.lerp(s1Yaw, Math.PI - 0.25, smoothstep(0.91, 0.98, clampedP));
      this.citizen.root.rotation.y = clampedP < 0.91 ? s1Yaw : morningYaw;

      const wWalk = clampedP < 0.1 ? 1 : 1 - smoothstep(0.085, 0.115, clampedP);
      const wStop = smoothstep(0.085, 0.105, clampedP) * (1 - smoothstep(0.135, 0.16, clampedP));
      const wLook = smoothstep(0.125, 0.15, clampedP) * (1 - smoothstep(0.17, 0.21, clampedP));
      const wHappy = smoothstep(0.92, 0.97, clampedP);
      const wIdle = Math.max(0.06, 1 - Math.min(1, wWalk + wStop + wLook + wHappy));
      const sumW = Math.max(0.001, wWalk + wStop + wLook + wHappy + wIdle);

      this.citizen.blendWeights(
        {
          walk: wWalk / sumW,
          stop: wStop / sumW,
          looking_down: wLook / sumW,
          happy_idle: wHappy / sumW,
          idle: wIdle / sumW,
        },
        {
          walk: (walkDist / 1.425) * 1.17,
          stop: stopU * 1.1,
          looking_down: 0.45 + smoothstep(0.12, 0.16, clampedP) * 1.8,
          happy_idle: (elapsed * 0.8) % 2.9,
          idle: elapsed * 0.65,
        }
      );

      // Map global scroll seamlessly into phone interaction lifecycle for Ch 02 & Ch 06
      if (this.phoneRig) {
        if (clampedP <= 0.37) {
          const ch2T = clamp01((clampedP - 0.16) / 0.2) * 0.6 + 0.4; // [0.40..1.00] Reach->Grip->Voice->Lower
          const wave = smoothstep(0.22, 0.28, clampedP) * (1 - smoothstep(0.32, 0.36, clampedP));
          this.screens.updatePhoneMode("voice", elapsed, wave);
          this.phoneRig.updatePhoneSequence(clampedP < 0.16 ? 0 : ch2T, wave, elapsed);
        } else if (clampedP >= 0.82) {
          const ch6T = clamp01((clampedP - 0.82) / 0.105) * 0.6 + 0.4; // [0.40..1.00] full wrist aim at p=0.88
          const toastW = smoothstep(0.84, 0.875, clampedP) * (1 - smoothstep(0.92, 0.96, clampedP));
          this.screens.updatePhoneMode("resolved", elapsed, toastW);
          this.phoneRig.updatePhoneSequence(ch6T, toastW, elapsed, { tapEnabled: false });
        } else {
          this.phoneRig.updatePhoneSequence(0, 0, elapsed, { overridePhoneVisible: false, overrideHoldLookW: 0 });
        }
      }
    }

    if (this.pedestrian) {
      const strideDur = 1.4;
      const cycleDist = 1.501;
      const travel = (elapsed + clampedP * 28.0) * (cycleDist / strideDur);
      this.pedestrian.root.position.set(4.35, 0.16, -12 + (travel % 28));
      this.pedestrian.blendWeights(
        { walk: 1 },
        { walk: ((travel / cycleDist) * strideDur) % strideDur }
      );
    }

    const { fov, label } = sampleCamera(this.shots, clampedP, this.tmpPos, this.tmpLook);
    const aspectBoost = this.camera.aspect < 1.1 ? (1.15 - Math.max(0.45, this.camera.aspect)) * 24 : 0;
    // On narrow portrait mobile viewports during Ch4 office, pull back slightly & bias look toward desk monitor
    if (this.camera.aspect < 0.85 && clampedP >= 0.5 && clampedP <= 0.67) {
      this.tmpPos.x += 0.35;
      this.tmpPos.z += 0.55;
      this.tmpLook.x -= 0.55;
    }
    this.camera.fov = fov + aspectBoost;
    this.camera.updateProjectionMatrix();
    this.camera.position.copy(this.tmpPos);
    this.camera.lookAt(this.tmpLook);

    return label;
  }

  public dispose() {
    this.disposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    window.removeEventListener("resize", this.handleResize);
    this.renderer.domElement.removeEventListener("webglcontextlost", this.handleContextLost);
    this.phoneRig?.dispose();
    this.citizen?.dispose();
    this.pedestrian?.dispose();
    this.streetWorld.dispose();
    this.officeRig.dispose();
    this.screens.dispose();
    this.duskEnv?.dispose();
    this.dawnEnv?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
