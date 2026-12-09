"use client";

import * as THREE from "three";
import type { TranslationDictionary } from "@/lib/i18n/types";
import { loadHdriEnvironment, loadMixamoActor, loadNormalizedEnvAsset, MixamoActorRig } from "../cinema/mixamoAssetLoader";
import { createStoryCanvasScreens, StoryCanvasScreensRig } from "../cinema/storyCanvasScreens";
import { attachLivingCityPhoneRig, LivingCityPhoneRig } from "./livingCityPhoneRig";
import { createOfficeEnvironment, OfficeEnvironmentRig } from "../cinema/officeEnvironmentBuilder";
import { registerKtx2Support, tuneHumanRealismMaterials } from "./livingCityAssets";
import { buildLivingCityDistrict, LivingCityDistrictRig } from "./livingCityDistrictBuilder";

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

  // Corridor boundary guard (`buildings sit at |x| >= 6.82` along main street except intersection & Ch4 wing `0.43..0.72`)
  if (p < 0.43 || p > 0.72) {
    outPos.x = Math.max(-5.6, Math.min(5.6, outPos.x));
  }
  outPos.y = Math.max(0.45, outPos.y);

  const su = u2 * (3 - 2 * rawU);
  return {
    fov: k1.fov + (k2.fov - k1.fov) * su,
    label: rawU > 0.5 ? k2.label : k1.label,
  };
}

/**
 * Complete 6-Scene Coastal Living City Cinema Director:
 * - Zero-hitch upfront loading & `compileAsync` shader pre-warming
 * - Continuous color progression: Blue Hour -> Dusk -> Evening -> Interior Office -> Pre-Dawn -> Golden Coastal Morning
 * - Coherent multi-street coastal Indian district (`buildings, utilities, trees, intersection, promenade, sea horizon`)
 * - Physical Two-Bone IK Five-Finger Phone Grip (`Scenes 02 & 06`) + Grounded Civic Kiosks + Inhabited Oversight Office
 */
export class LivingCityDirector {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;

  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;

  private screens: StoryCanvasScreensRig;
  private district: LivingCityDistrictRig;
  private officeRig: OfficeEnvironmentRig;
  private citizen: MixamoActorRig | null = null;
  private pedestrian: MixamoActorRig | null = null;
  private phoneRig: LivingCityPhoneRig | null = null;
  private lastShadowUpdateP = -1;

  private duskEnv: { envTexture: THREE.Texture; rawEquirect: THREE.DataTexture; dispose: () => void } | null = null;
  private dawnEnv: { envTexture: THREE.Texture; rawEquirect: THREE.DataTexture; dispose: () => void } | null = null;

  private duskBg = new THREE.Color("#142133");
  private dawnBg = new THREE.Color("#c6dff5");
  private duskFog = new THREE.Color("#172538");
  private dawnFog = new THREE.Color("#cbe1f5");
  private tmpColor = new THREE.Color();

  private duskHemiSky = new THREE.Color("#82a9d4");
  private dawnHemiSky = new THREE.Color("#b5daf7");
  private duskHemiGround = new THREE.Color("#2e3138");
  private dawnHemiGround = new THREE.Color("#736b5f");
  private duskKeyColor = new THREE.Color("#ffbe82");
  private dawnKeyColor = new THREE.Color("#ffe7c2");

  private targetProgress = 0;
  private smoothProgress = 0;
  private autoPlay = false;
  private reducedMotion = false;
  private qualityTier: "high" | "medium" | "low" = "high";
  private emaMs = 16.6;
  private frameCounter = 0;

  private lastNowMs = 0;
  private simElapsed = 0;
  private rafId: number | null = null;
  private disposed = false;

  private tmpPos = new THREE.Vector3();
  private tmpLook = new THREE.Vector3();

  private shots: ShotKeyframe[] = [
    // Scene 01 — Aerial Coastal District Descent & Citizen Notices (`0.00 -> 0.16`)
    { t: 0.0, label: "1A Aerial Coastal District", fov: 44, pos: new THREE.Vector3(0.6, 22.8, 22.0), look: new THREE.Vector3(0.0, 2.5, -28.0) },
    { t: 0.08, label: "1B Track Sidewalk Walk", fov: 37, pos: new THREE.Vector3(-1.5, 1.72, 6.8), look: new THREE.Vector3(-4.1, 1.15, 2.2) },
    { t: 0.14, label: "1C Notice Broken Road", fov: 35, pos: new THREE.Vector3(-1.45, 1.56, 4.6), look: new THREE.Vector3(-3.4, 0.72, 1.15) },

    // Scene 02 — Front-3/4 Over-Sidewalk Phone Screen & Expressive Face/Hands (`0.16 -> 0.36`, dotCam 0.97)
    { t: 0.2, label: "2A Reach & Natural Cradle", fov: 35, pos: new THREE.Vector3(-4.65, 1.62, 1.05), look: new THREE.Vector3(-4.2, 1.32, 1.68) },
    { t: 0.28, label: "2B Held Voice UI OTS", fov: 27, pos: new THREE.Vector3(-4.82, 1.58, 1.18), look: new THREE.Vector3(-4.1, 1.33, 1.72) },
    { t: 0.35, label: "2C Lower & Transmit", fov: 36, pos: new THREE.Vector3(-3.35, 1.78, 3.05), look: new THREE.Vector3(-3.55, 1.38, -2.5) },

    // Scene 03 — Structured Intelligence & Cross-Street Corner (`0.36 -> 0.50`)
    { t: 0.42, label: "3A AI Extraction Kiosk", fov: 33, pos: new THREE.Vector3(2.25, 1.92, -9.2), look: new THREE.Vector3(4.65, 1.72, -13.2) },
    { t: 0.48, label: "3B Oversight Window Approach", fov: 36, pos: new THREE.Vector3(12.5, 5.4, -27.0), look: new THREE.Vector3(21.6, 5.15, -34.0) },

    // Scene 04 — Civic Oversight Office (`0.50 -> 0.68`)
    { t: 0.54, label: "4A Oversight Office", fov: 40, pos: new THREE.Vector3(24.55, 5.62, -31.15), look: new THREE.Vector3(21.85, 5.02, -34.45) },
    { t: 0.62, label: "4B Monitor Priority Queue", fov: 32, pos: new THREE.Vector3(24.08, 5.38, -32.16), look: new THREE.Vector3(22.02, 5.1, -34.02) },
    { t: 0.67, label: "4C Window Exit", fov: 37, pos: new THREE.Vector3(16.5, 5.5, -28.0), look: new THREE.Vector3(3.2, 3.1, -18.0) },

    // Scene 05 — Pre-Dawn Accountability & Field Verification (`0.68 -> 0.83`)
    { t: 0.73, label: "5A Pre-Dawn Transition", fov: 39, pos: new THREE.Vector3(6.5, 4.6, -15.5), look: new THREE.Vector3(-2.6, 1.25, -1.5) },
    { t: 0.8, label: "5B Accountability & Field Audit", fov: 35, pos: new THREE.Vector3(1.05, 1.78, 4.15), look: new THREE.Vector3(-3.25, 1.05, -0.35) },

    // Scene 06 — Resolved Notification & Golden Morning Coast (`0.83 -> 1.00`)
    { t: 0.88, label: "6A Resolved Held Phone OTS", fov: 27, pos: new THREE.Vector3(-4.82, 1.58, 1.18), look: new THREE.Vector3(-4.1, 1.33, 1.72) },
    { t: 0.94, label: "6B Morning Walk Release", fov: 37, pos: new THREE.Vector3(-2.1, 2.05, 5.8), look: new THREE.Vector3(-1.8, 1.5, -12.0) },
    { t: 1.0, label: "6C Golden Coastal 1d28a1d Finale", fov: 44, pos: new THREE.Vector3(-1.05, 4.35, 8.8), look: new THREE.Vector3(-0.2, 2.2, -55.0) },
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

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.setPixelRatio(this.getActiveDpr());
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.renderer.domElement.addEventListener("webglcontextlost", this.handleContextLost, false);
    container.appendChild(this.renderer.domElement);

    registerKtx2Support(this.renderer);

    this.scene = new THREE.Scene();
    this.scene.background = this.duskBg.clone();
    this.scene.fog = new THREE.FogExp2(this.duskFog.getHex(), 0.0068);

    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.12, 340);

    this.hemiLight = new THREE.HemisphereLight(this.duskHemiSky, this.duskHemiGround, 0.9);
    this.sunLight = new THREE.DirectionalLight(this.duskKeyColor, 1.9);
    this.sunLight.position.set(16, 22, 18);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 72;
    this.sunLight.shadow.camera.left = -20;
    this.sunLight.shadow.camera.right = 20;
    this.sunLight.shadow.camera.top = 20;
    this.sunLight.shadow.camera.bottom = -20;
    this.sunLight.shadow.bias = -0.0008;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.hemiLight, this.sunLight);

    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.screens = createStoryCanvasScreens(initialCopy);
    this.officeRig = createOfficeEnvironment(maxAniso, this.screens);
    this.district = buildLivingCityDistrict(this.screens, this.officeRig.monitorAnchorWorldPos);
    this.scene.add(this.district.root, this.officeRig.root);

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

    const [duskHdri, dawnHdri, kateRig, remyRig, laptopAsset, clipboardAsset] = await Promise.all([
      loadHdriEnvironment(this.renderer, "/story/assets/hdri/kiara_9_dusk_1k.hdr"),
      loadHdriEnvironment(this.renderer, "/story/assets/hdri/blouberg_sunrise_1_1k.hdr"),
      loadMixamoActor("/story/assets/characters/citizen_kate.glb", 1.66),
      loadMixamoActor("/story/assets/characters/pedestrian_remy.glb", 1.76),
      loadNormalizedEnvAsset("/story/assets/city/classic_laptop.glb", { targetHeightMeters: 0.34, maxAnisotropy: maxAniso }),
      loadNormalizedEnvAsset("/story/assets/city/clipboard.glb", { targetHeightMeters: 0.035, maxAnisotropy: maxAniso }),
      this.district.prebuildAllAsync(maxAniso),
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

    // Ground Poly Haven laptop & clipboard cleanly onto Oversight Desk (`x = 22.4, y = 4.74, z = -34.0`)
    laptopAsset.group.position.set(22.15, 4.74, -34.72);
    laptopAsset.group.rotation.y = 0.55;
    clipboardAsset.group.position.set(22.65, 4.74, -33.42);
    clipboardAsset.group.rotation.y = -0.35;
    this.officeRig.root.add(laptopAsset.group, clipboardAsset.group);

    await Promise.all([
      kateRig.loadClip("walk", "/story/assets/clips/female_walk.json", { stripRootMotion: true }),
      kateRig.loadClip("stop", "/story/assets/clips/female_stop.json", { stripRootMotion: true }),
      kateRig.loadClip("idle", "/story/assets/clips/idle.json"),
      kateRig.loadClip("looking_down", "/story/assets/clips/looking_down.json"),
      kateRig.loadClip("texting", "/story/assets/clips/texting_standing.json", { stripRootMotion: true }),
      kateRig.loadClip("happy_idle", "/story/assets/clips/happy_idle.json"),
      remyRig.loadClip("walk", "/story/assets/clips/walking.json", { stripRootMotion: true }),
      remyRig.loadClip("idle", "/story/assets/clips/idle.json"),
      remyRig.loadClip("looking_down", "/story/assets/clips/looking_down.json"),
    ]);
    if (this.disposed) return;
    this.onProgressLoad?.(88);

    tuneHumanRealismMaterials(kateRig);
    tuneHumanRealismMaterials(remyRig);

    kateRig.root.position.set(-4.35, 0.16, 5.6);
    kateRig.root.rotation.y = Math.PI;
    this.scene.add(kateRig.root);
    this.citizen = kateRig;

    remyRig.root.position.set(4.55, 0.16, -6.5);
    remyRig.root.rotation.y = Math.PI;
    this.scene.add(remyRig.root);
    this.pedestrian = remyRig;

    this.phoneRig = attachLivingCityPhoneRig(kateRig, this.screens.phoneTexture);

    // Pre-compile ALL shaders across Dusk, Held Phone, Interior Office, Field Repair, and Dawn Coast (`0 post-ready hitches`)
    this.phoneRig.phoneGroup.visible = true;
    this.district.setShaderWarmup(true);
    this.officeRig.root.visible = true;
    for (const [warmEnv, warmP] of [
      [this.duskEnv.envTexture, 0.0],
      [this.duskEnv.envTexture, 0.28],
      [this.dawnEnv.envTexture, 0.54],
      [this.dawnEnv.envTexture, 0.8],
      [this.dawnEnv.envTexture, 0.995],
    ] as const) {
      this.scene.environment = warmEnv;
      this.applySceneFrame(warmP, 0);
      await this.renderer.compileAsync(this.scene, this.camera);
      this.renderer.render(this.scene, this.camera);
    }

    this.scene.environment = this.duskEnv.envTexture;
    this.phoneRig.phoneGroup.visible = false;
    this.district.setShaderWarmup(false);
    this.applySceneFrame(0, 0);
    this.renderer.render(this.scene, this.camera);
    this.onProgressLoad?.(100);

    this.lastNowMs = performance.now();
    this.onReady?.();
    this.startLoop();
  }

  private getActiveDpr() {
    const raw = window.devicePixelRatio || 1;
    const isMobile = typeof window !== "undefined" && window.innerWidth < 768;
    if (this.qualityTier === "low") return Math.min(raw, 1.0);
    if (this.qualityTier === "medium") return Math.min(raw, isMobile ? 1.0 : 1.25);
    return Math.min(raw, isMobile ? 1.25 : 1.5);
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

      const nowMs = performance.now();
      const dt = Math.min(0.05, Math.max(0.0001, (nowMs - this.lastNowMs) * 0.001));
      this.lastNowMs = nowMs;
      this.simElapsed += dt;

      const ms = dt * 1000;
      this.emaMs = this.emaMs * 0.92 + ms * 0.08;
      this.frameCounter++;
      if (this.frameCounter % 30 === 0) this.checkQualityGovernor();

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
      if (
        this.renderer.shadowMap.enabled &&
        (this.frameCounter % 3 === 0 || Math.abs(this.smoothProgress - this.lastShadowUpdateP) > 0.002)
      ) {
        this.renderer.shadowMap.needsUpdate = true;
        this.lastShadowUpdateP = this.smoothProgress;
      }
      this.renderer.render(this.scene, this.camera);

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
    if (this.emaMs > 22 && this.qualityTier === "high") {
      this.qualityTier = "medium";
      this.renderer.setPixelRatio(this.getActiveDpr());
    } else if (this.emaMs > 30 && this.qualityTier === "medium") {
      this.qualityTier = "low";
      this.renderer.shadowMap.enabled = false;
      this.renderer.setPixelRatio(this.getActiveDpr());
    }
  }

  private applySceneFrame(p: number, elapsed: number): string {
    const clampedP = clamp01(p);
    const morningT = smoothstep(0.68, 0.85, clampedP);
    const interiorT = smoothstep(0.47, 0.54, clampedP) * (1 - smoothstep(0.65, 0.71, clampedP));

    this.tmpColor.copy(this.duskBg).lerp(this.dawnBg, morningT);
    (this.scene.background as THREE.Color).copy(this.tmpColor);

    if (this.scene.fog instanceof THREE.FogExp2) {
      this.tmpColor.copy(this.duskFog).lerp(this.dawnFog, morningT);
      this.scene.fog.color.copy(this.tmpColor);
      const extDensity = THREE.MathUtils.lerp(0.0068, 0.0042, morningT);
      this.scene.fog.density = THREE.MathUtils.lerp(extDensity, 0.0012, interiorT);
    }

    this.hemiLight.color.copy(this.duskHemiSky).lerp(this.dawnHemiSky, morningT);
    this.hemiLight.groundColor.copy(this.duskHemiGround).lerp(this.dawnHemiGround, morningT);
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.92, 1.25, morningT);

    this.sunLight.color.copy(this.duskKeyColor).lerp(this.dawnKeyColor, morningT);
    this.sunLight.intensity = THREE.MathUtils.lerp(1.9, 2.7, morningT);
    this.sunLight.position.set(
      THREE.MathUtils.lerp(16, 18, morningT),
      THREE.MathUtils.lerp(22, 24, morningT),
      THREE.MathUtils.lerp(18, 12, morningT)
    );

    if (this.dawnEnv && morningT > 0.45 && this.scene.environment !== this.dawnEnv.envTexture) {
      this.scene.environment = this.dawnEnv.envTexture;
      this.scene.environmentIntensity = 1.05;
    } else if (this.duskEnv && morningT <= 0.45 && this.scene.environment !== this.duskEnv.envTexture) {
      this.scene.environment = this.duskEnv.envTexture;
      this.scene.environmentIntensity = 0.88;
    }

    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(1.06, 1.14, morningT);

    this.district.updateAtmosphereAndTraffic(clampedP, morningT, elapsed);
    const showOffice = clampedP >= 0.45 && clampedP <= 0.72;
    this.officeRig.root.visible = showOffice;
    const scene04T = clamp01((clampedP - 0.5) / 0.17);
    if (showOffice) {
      this.officeRig.update(scene04T, Math.max(0.25, interiorT), elapsed);
      if (interiorT > 0.05) {
        this.screens.updateMonitorScroll(scene04T);
      }
    }

    // Hero Citizen (`Kate`): sidewalk walk -> stop -> notice puddle -> real Mixamo texting mocap grip
    if (this.citizen) {
      const walkU = Math.min(1, clampedP / 0.1);
      const stopU = smoothstep(0.1, 0.14, clampedP);
      const morningWalkU = smoothstep(0.92, 0.99, clampedP);
      const posZ = 5.6 - walkU * 3.35 - stopU * 0.45 - morningWalkU * 2.1;

      this.citizen.root.position.set(-4.35, 0.16, posZ);
      this.district.citizenContactShadow.position.set(-4.35, 0.166, posZ);

      const s1Yaw = THREE.MathUtils.lerp(Math.PI, Math.PI - 0.56, smoothstep(0.11, 0.16, clampedP));
      const morningYaw = THREE.MathUtils.lerp(s1Yaw, Math.PI, smoothstep(0.91, 0.96, clampedP));
      this.citizen.root.rotation.y = clampedP < 0.91 ? s1Yaw : morningYaw;

      const phoneHoldCh2 = smoothstep(0.17, 0.23, clampedP) * (1 - smoothstep(0.32, 0.365, clampedP));
      const phoneHoldCh6 = smoothstep(0.83, 0.865, clampedP) * (1 - smoothstep(0.91, 0.945, clampedP));
      const phoneHoldW = Math.max(phoneHoldCh2, phoneHoldCh6);

      const wMorningWalk = smoothstep(0.92, 0.94, clampedP) * (1 - smoothstep(0.975, 0.992, clampedP));
      const wWalk = Math.max(clampedP < 0.1 ? 1 : 1 - smoothstep(0.085, 0.115, clampedP), wMorningWalk);
      const wStop = smoothstep(0.085, 0.105, clampedP) * (1 - smoothstep(0.135, 0.16, clampedP));
      const wLook = smoothstep(0.125, 0.15, clampedP) * (1 - smoothstep(0.17, 0.21, clampedP));
      const wTexting = phoneHoldW;
      const wHappy = smoothstep(0.975, 0.995, clampedP);
      const wIdle = Math.max(0.04, 1 - Math.min(1, wWalk + wStop + wLook + wTexting + wHappy));
      const sumW = Math.max(0.001, wWalk + wStop + wLook + wTexting + wHappy + wIdle);

      const textProgress = clampedP < 0.5 ? clamp01((clampedP - 0.17) / 0.18) : clamp01((clampedP - 0.83) / 0.1);
      this.citizen.blendWeights(
        {
          walk: wWalk / sumW,
          stop: wStop / sumW,
          looking_down: wLook / sumW,
          texting: wTexting / sumW,
          happy_idle: wHappy / sumW,
          idle: wIdle / sumW,
        },
        {
          walk: ((walkU * 3.35 + morningWalkU * 2.1) / 1.425) * 1.17,
          stop: stopU * 1.15,
          looking_down: 0.45 + smoothstep(0.12, 0.16, clampedP) * 1.8,
          texting: 0.4 + textProgress * 3.6 + (elapsed * 0.28) % 1.4,
          happy_idle: (elapsed * 0.8) % 2.9,
          idle: elapsed * 0.65,
        }
      );

      if (this.phoneRig) {
        if (clampedP <= 0.37) {
          const wave = smoothstep(0.21, 0.27, clampedP) * (1 - smoothstep(0.32, 0.36, clampedP));
          this.screens.updatePhoneMode("voice", elapsed, wave);
          this.phoneRig.update(phoneHoldCh2, wave);
        } else if (clampedP >= 0.82) {
          const toastW = smoothstep(0.84, 0.875, clampedP) * (1 - smoothstep(0.915, 0.955, clampedP));
          this.screens.updatePhoneMode("resolved", elapsed, toastW);
          this.phoneRig.update(phoneHoldCh6, toastW);
        } else {
          this.phoneRig.update(0, 0);
        }
      }
    }

    // Pedestrian (`Remy`): calm opposite-sidewalk stroll -> Scene 05 field verification beside cleared drain
    if (this.pedestrian) {
      const inFieldAudit = clampedP >= 0.62 && clampedP <= 0.86;
      if (inFieldAudit) {
        this.pedestrian.root.position.set(-3.45, 0.16, 1.15);
        this.pedestrian.root.rotation.y = 2.05;
        const lookPhase = 0.5 + 0.5 * Math.sin(elapsed * 0.85);
        this.pedestrian.blendWeights(
          { walk: 0, idle: 0.45 + 0.25 * (1 - lookPhase), looking_down: 0.3 + 0.35 * lookPhase },
          { walk: 0, idle: elapsed * 0.65, looking_down: 1.1 + 0.45 * Math.sin(elapsed * 0.7) }
        );
      } else {
        const strideDur = 1.4;
        const cycleDist = 1.501;
        const travel = (elapsed + clampedP * 28.0) * (cycleDist / strideDur);
        this.pedestrian.root.position.set(4.55, 0.16, -2.0 - (travel % 28));
        this.pedestrian.root.rotation.y = Math.PI;
        this.pedestrian.blendWeights(
          { walk: 1, idle: 0, looking_down: 0 },
          { walk: ((travel / cycleDist) * strideDur) % strideDur, idle: 0, looking_down: 0 }
        );
      }
    }

    const { fov, label } = sampleCamera(this.shots, clampedP, this.tmpPos, this.tmpLook);
    const aspectBoost = this.camera.aspect < 1.1 ? (1.15 - Math.max(0.45, this.camera.aspect)) * 24 : 0;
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
    this.district.dispose();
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
