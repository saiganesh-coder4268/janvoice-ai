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

  const span01 = Math.max(0.0001, k1.t - k0.t);
  const span = Math.max(0.0001, k2.t - k1.t);
  const span23 = Math.max(0.0001, k3.t - k2.t);
  const rawU = clamp01((p - k1.t) / span);
  const u2 = rawU * rawU;
  const u3 = u2 * rawU;

  const h00 = 2 * u3 - 3 * u2 + 1;
  const h10 = u3 - 2 * u2 + rawU;
  const h01 = -2 * u3 + 3 * u2;
  const h11 = u3 - u2;

  // Monotone Fritsch-Carlson Hermite component prevents non-uniform keyframe overshoot through walls/cabinets
  const evalScalar = (a: number, b: number, c: number, d: number) => {
    const s01 = (b - a) / span01;
    const s12 = (c - b) / span;
    const s23 = (d - c) / span23;
    const m1 = k0 === k1 ? s12 * span : s01 * s12 <= 0 ? 0 : span * ((2 * s01 * s12) / (s01 + s12));
    const m2 = k2 === k3 ? s12 * span : s12 * s23 <= 0 ? 0 : span * ((2 * s12 * s23) / (s12 + s23));
    return h00 * b + h10 * m1 + h01 * c + h11 * m2;
  };

  const evalVec = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, out: THREE.Vector3) => {
    out.set(
      evalScalar(a.x, b.x, c.x, d.x),
      evalScalar(a.y, b.y, c.y, d.y),
      evalScalar(a.z, b.z, c.z, d.z)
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
    { t: 0.08, label: "1B Track Sidewalk Walk", fov: 37, pos: new THREE.Vector3(-1.5, 1.72, 6.8), look: new THREE.Vector3(-4.1, 1.18, 2.2) },
    { t: 0.14, label: "1C Notice Broken Road", fov: 36, pos: new THREE.Vector3(-1.35, 1.62, 4.75), look: new THREE.Vector3(-3.35, 0.86, 1.15) },

    // Scene 02 — Pothole-Facing Over-Right-Shoulder Grip & Submit Tap (`0.16 -> 0.36`, verified P2 Pothole OTS)
    { t: 0.2, label: "2A Turn & Raise Phone", fov: 39, pos: new THREE.Vector3(-4.52, 1.88, 2.66), look: new THREE.Vector3(-3.22, 0.9, -0.15) },
    { t: 0.28, label: "2B Reporting Pothole OTS", fov: 40, pos: new THREE.Vector3(-4.42, 1.82, 2.74), look: new THREE.Vector3(-3.14, 0.88, -0.18) },
    { t: 0.35, label: "2C Submit & Transmit", fov: 38, pos: new THREE.Vector3(-3.85, 1.82, 2.85), look: new THREE.Vector3(-2.85, 1.18, -2.5) },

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
    { t: 0.88, label: "6A Resolved Street OTS", fov: 40, pos: new THREE.Vector3(-4.42, 1.82, 2.74), look: new THREE.Vector3(-3.14, 0.88, -0.18) },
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
    const isMobile = typeof window !== "undefined" && window.innerWidth < 768;
    const shadowRes = isMobile ? 768 : 1024;
    this.sunLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 72;
    this.sunLight.shadow.camera.left = -15;
    this.sunLight.shadow.camera.right = 15;
    this.sunLight.shadow.camera.top = 15;
    this.sunLight.shadow.camera.bottom = -15;
    this.sunLight.shadow.bias = -0.0008;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.hemiLight, this.sunLight);

    const maxAniso = Math.min(isMobile ? 2 : 4, this.renderer.capabilities.getMaxAnisotropy());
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

  private stage2Done = false;

  public async startAsync() {
    if (this.disposed) return;
    this.onProgressLoad?.(20);
    const isMobile = typeof window !== "undefined" && window.innerWidth < 768;
    const maxAniso = Math.min(isMobile ? 2 : 4, this.renderer.capabilities.getMaxAnisotropy());

    // STAGE 1 — Fast interactive opening (`Scene 01/02 core world + dusk HDRI + hero Josh`): zero blocking wait for Scene 04/05/06 assets
    const [duskHdri, joshRig] = await Promise.all([
      loadHdriEnvironment(this.renderer, "/story/assets/hdri/kiara_9_dusk_1k.hdr"),
      loadMixamoActor("/story/assets/characters/citizen_josh.glb", 1.8),
      this.district.prebuildStage1Async(maxAniso),
    ]);
    if (this.disposed) {
      duskHdri.dispose();
      joshRig.dispose();
      return;
    }
    this.onProgressLoad?.(65);

    this.duskEnv = duskHdri;
    this.scene.environment = duskHdri.envTexture;
    this.scene.environmentIntensity = 0.88;

    await Promise.all([
      joshRig.loadClip("walk", "/story/assets/clips/male_walk.json", { stripRootMotion: true, loop: true }),
      joshRig.loadClip("walk_stop", "/story/assets/clips/walk_stop.json", { stripRootMotion: true, loop: false }),
      joshRig.loadClip("looking_down", "/story/assets/clips/looking_down.json", { loop: false }),
      joshRig.loadClip("texting", "/story/assets/clips/texting_focused.json", { stripRootMotion: true, loop: false }),
    ]);
    if (this.disposed) {
      joshRig.dispose();
      return;
    }

    tuneHumanRealismMaterials(joshRig);

    joshRig.root.position.set(-4.35, 0.16, 4.9);
    joshRig.root.rotation.y = Math.PI;
    this.scene.add(joshRig.root);
    this.citizen = joshRig;

    this.phoneRig = attachLivingCityPhoneRig(joshRig, this.screens.phoneTexture);
    this.phoneRig.phoneGroup.visible = true;

    this.applySceneFrame(this.smoothProgress, 0);
    await this.renderer.compileAsync(this.scene, this.camera);
    this.phoneRig.phoneGroup.visible = false;
    this.renderer.render(this.scene, this.camera);
    this.onProgressLoad?.(100);

    this.lastNowMs = performance.now();
    this.onReady?.();
    this.startLoop();

    // STAGE 2 — Progressive background streaming (`Office, Remy, Secondary Props, Dawn HDRI`) after Frame 1 paints cleanly
    setTimeout(() => {
      void this.runStage2Async(maxAniso);
    }, 45);
  }

  private async runStage2Async(maxAniso: number) {
    if (this.disposed || this.stage2Done) return;
    try {
      const [dawnHdri, remyRig, laptopAsset, clipboardAsset] = await Promise.all([
        loadHdriEnvironment(this.renderer, "/story/assets/hdri/blouberg_sunrise_1_1k.hdr"),
        loadMixamoActor("/story/assets/characters/pedestrian_remy.glb", 1.76),
        loadNormalizedEnvAsset("/story/assets/city/classic_laptop.glb", { targetHeightMeters: 0.26, maxAnisotropy: maxAniso }),
        loadNormalizedEnvAsset("/story/assets/city/clipboard.glb", { targetHeightMeters: 0.025, maxAnisotropy: maxAniso }),
        this.district.prebuildStage2Async(maxAniso),
        this.officeRig.loadOfficeAsync(),
      ]);
      if (this.disposed) {
        dawnHdri.dispose();
        remyRig.dispose();
        return;
      }

      this.dawnEnv = dawnHdri;
      laptopAsset.group.position.set(22.24, 4.76, -34.56);
      laptopAsset.group.rotation.y = 0.98;
      clipboardAsset.group.position.set(22.58, 4.76, -33.24);
      clipboardAsset.group.rotation.y = -0.32;
      this.officeRig.root.add(laptopAsset.group, clipboardAsset.group);

      await Promise.all([
        remyRig.loadClip("walk", "/story/assets/clips/walking.json", { stripRootMotion: true, loop: true }),
        remyRig.loadClip("walk_stop", "/story/assets/clips/walk_stop.json", { stripRootMotion: true, loop: false }),
        remyRig.loadClip("looking_down", "/story/assets/clips/looking_down.json", { loop: false }),
      ]);
      if (this.disposed) {
        remyRig.dispose();
        return;
      }

      tuneHumanRealismMaterials(remyRig);
      remyRig.root.position.set(4.55, 0.16, -2.0);
      remyRig.root.rotation.y = Math.PI;
      this.scene.add(remyRig.root);
      this.pedestrian = remyRig;
      this.stage2Done = true;

      // Light warm compile of newly revealed office/street shaders without overwriting current scroll progress
      const prevEnv = this.scene.environment;
      const prevOfficeVis = this.officeRig.root.visible;
      this.officeRig.root.visible = true;
      this.district.setShaderWarmup(true);
      await this.renderer.compileAsync(this.scene, this.camera);
      this.district.setShaderWarmup(false);
      this.officeRig.root.visible = prevOfficeVis;
      this.scene.environment = prevEnv;
      this.applySceneFrame(this.smoothProgress, this.simElapsed);
      if (typeof window !== "undefined") {
        (window as unknown as { __STORY_STAGE2_DONE__?: boolean }).__STORY_STAGE2_DONE__ = true;
      }
    } catch (err) {
      console.warn("[LivingCityDirector] Stage 2 background load warning:", err);
    }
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
        (this.frameCounter % 4 === 0 || Math.abs(this.smoothProgress - this.lastShadowUpdateP) > 0.015)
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

    // Hero Citizen (`Josh`, 5'11" / 1.80m): 100% scroll-deterministic walk -> physical deceleration -> pothole gaze -> pocket phone raise & tap -> calm return walk
    if (this.citizen) {
      const citizenInFrame = clampedP <= 0.44 || clampedP >= 0.81;

      // Scene 01 walk (`2` synced cycles = 2.574m) + physical `walk_stop` deceleration (`0.749m`) landing cleanly at `z = 1.577m`
      const walkU = clamp01(clampedP / 0.095);
      const stopU = clamp01((clampedP - 0.095) / 0.045);
      const stopGlide = smoothstep(0, 0.72, stopU);

      // Scene 06 morning release (`0.935 -> 0.995`): `1` synced stride (`1.287m`) + gentle `walk_stop` (`0.749m`)
      const mWalkU = clamp01((clampedP - 0.935) / 0.036);
      const mStopU = clamp01((clampedP - 0.971) / 0.024);
      const mStopGlide = smoothstep(0, 0.72, mStopU);

      const activeZ =
        4.9 -
        walkU * 2.574 -
        stopGlide * 0.749 -
        mWalkU * 1.287 -
        mStopGlide * 0.749;
      const posZ = citizenInFrame ? activeZ : -65.0;

      this.citizen.root.position.set(-4.35, 0.16, posZ);
      this.district.citizenContactShadow.position.set(-4.35, 0.166, posZ);

      const s1Yaw = THREE.MathUtils.lerp(Math.PI, 1.918, smoothstep(0.105, 0.155, clampedP));
      const morningYaw = THREE.MathUtils.lerp(1.918, Math.PI, smoothstep(0.925, 0.955, clampedP));
      this.citizen.root.rotation.y = clampedP < 0.925 ? s1Yaw : morningYaw;

      const phoneHoldCh2 =
        smoothstep(0.165, 0.225, clampedP) * (1 - smoothstep(0.315, 0.365, clampedP));
      const phoneHoldCh6 =
        smoothstep(0.83, 0.865, clampedP) * (1 - smoothstep(0.905, 0.938, clampedP));
      const phoneHoldW = Math.max(phoneHoldCh2, phoneHoldCh6);

      // Stride weights: exact handoff between `walk` (stride end) -> `walk_stop` (deceleration & calm grounded stance)
      const wS1Walk = clampedP < 0.095 ? 1 - smoothstep(0.088, 0.097, clampedP) : 0;
      const wMWalk =
        clampedP >= 0.932 && clampedP < 0.974
          ? smoothstep(0.932, 0.94, clampedP) * (1 - smoothstep(0.966, 0.974, clampedP))
          : 0;
      const wWalk = Math.max(wS1Walk, wMWalk);

      const wLook =
        smoothstep(0.125, 0.145, clampedP) * (1 - smoothstep(0.17, 0.195, clampedP)) * 0.42;
      const wTexting = phoneHoldW;
      const wStand = Math.max(0.001, 1 - Math.min(1, wWalk + wLook + wTexting));
      const sumW = Math.max(0.001, wWalk + wLook + wTexting + wStand);

      // Scrubbed clip timestamps (zero non-deterministic modulo jumps)
      const walkTime =
        clampedP < 0.5
          ? walkU * 2.0 * 1.233
          : 2.466 + mWalkU * 1.233;
      const walkStopTime =
        clampedP >= 0.968
          ? smoothstep(0.968, 0.996, clampedP) * 1.667
          : clampedP >= 0.092
            ? Math.min(1.667, clamp01((clampedP - 0.092) / 0.048) * 1.667)
            : 1.667;

      // Texting clip raises right arm from pocket (`t=0`) to viewing height (`t=1.35..2.65`) and reverses cleanly
      let textingTime = 0;
      if (clampedP < 0.5) {
        if (clampedP <= 0.23) {
          textingTime = smoothstep(0.165, 0.23, clampedP) * 1.35;
        } else if (clampedP <= 0.315) {
          textingTime = 1.35 + ((clampedP - 0.23) / 0.085) * 1.3;
        } else {
          textingTime = (1 - smoothstep(0.315, 0.365, clampedP)) * 2.65;
        }
      } else {
        if (clampedP <= 0.865) {
          textingTime = smoothstep(0.83, 0.865, clampedP) * 1.35;
        } else if (clampedP <= 0.905) {
          textingTime = 1.35 + ((clampedP - 0.865) / 0.04) * 0.95;
        } else {
          textingTime = (1 - smoothstep(0.905, 0.938, clampedP)) * 2.3;
        }
      }

      this.citizen.blendWeights(
        {
          walk: wWalk / sumW,
          looking_down: wLook / sumW,
          texting: wTexting / sumW,
          walk_stop: wStand / sumW,
        },
        {
          walk: walkTime,
          looking_down: 0.55 + smoothstep(0.13, 0.165, clampedP) * 0.55,
          texting: textingTime,
          walk_stop: walkStopTime,
        }
      );

      if (this.phoneRig) {
        if (clampedP <= 0.37) {
          const wave = smoothstep(0.205, 0.255, clampedP) * (1 - smoothstep(0.275, 0.32, clampedP));
          const tapProgress = smoothstep(0.245, 0.315, clampedP);
          this.screens.updatePhoneMode("voice", elapsed, wave, tapProgress);
          this.phoneRig.update(phoneHoldCh2, wave, tapProgress);
        } else if (clampedP >= 0.82) {
          const toastW = smoothstep(0.84, 0.875, clampedP) * (1 - smoothstep(0.905, 0.94, clampedP));
          this.screens.updatePhoneMode("resolved", elapsed, toastW, 0);
          this.phoneRig.update(phoneHoldCh6, toastW, 0);
        } else {
          this.phoneRig.update(0, 0, 0);
        }
      }
    }

    // Pedestrian / Field Auditor (`Remy`): 100% deterministic street stroll -> hidden office swap -> calm drain audit -> natural exit walk
    if (this.pedestrian) {
      const strideDur = 1.4;
      const cycleDist = 1.501;
      if (clampedP < 0.56) {
        // East sidewalk stroll driven cleanly by scroll (zero sudden elapsed teleportation)
        const travel = clampedP * 22.0;
        this.pedestrian.root.position.set(4.55, 0.16, -2.0 - travel);
        this.pedestrian.root.rotation.y = Math.PI;
        this.pedestrian.blendWeights(
          { walk: 1, walk_stop: 0, looking_down: 0 },
          { walk: ((travel / cycleDist) * strideDur) % strideDur }
        );
      } else if (clampedP <= 0.815) {
        // Calm, restrained post-repair inspection beside cleared road & drain (`grounded walk_stop end stance`)
        this.pedestrian.root.position.set(-3.45, 0.16, 1.15);
        this.pedestrian.root.rotation.y = 2.05;
        this.pedestrian.blendWeights(
          { walk: 0, walk_stop: 0.78, looking_down: 0.22 },
          { walk_stop: 1.667, looking_down: 0.7 + clamp01((clampedP - 0.68) / 0.13) * 0.45 }
        );
      } else {
        // Smooth exit walk north along street (`0.815 -> 0.88`) so forward & backward scroll never pop
        const exitTurn = smoothstep(0.815, 0.835, clampedP);
        const exitDist = smoothstep(0.822, 0.878, clampedP) * 7.5;
        this.pedestrian.root.position.set(-3.45 - smoothstep(0.822, 0.85, clampedP) * 0.9, 0.16, 1.15 - exitDist);
        this.pedestrian.root.rotation.y = THREE.MathUtils.lerp(2.05, Math.PI, exitTurn);
        this.pedestrian.blendWeights(
          { walk: exitDist > 0.05 ? 1 : 0, walk_stop: exitDist > 0.05 ? 0 : 1, looking_down: 0 },
          { walk: ((exitDist / cycleDist) * strideDur) % strideDur, walk_stop: 1.667 }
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
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener("resize", this.handleResize);
    this.renderer.domElement.removeEventListener("webglcontextlost", this.handleContextLost);
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
    if (typeof window !== "undefined") {
      (window as unknown as { __STORY_STAGE2_DONE__?: boolean }).__STORY_STAGE2_DONE__ = false;
    }
    // Defer heavy GPU buffer & PMREM release by one tick so SPA navigation back to '/' never hitches
    setTimeout(() => {
      this.phoneRig?.dispose();
      this.citizen?.dispose();
      this.pedestrian?.dispose();
      this.district.dispose();
      this.officeRig.dispose();
      this.screens.dispose();
      this.duskEnv?.dispose();
      this.dawnEnv?.dispose();
      this.renderer.dispose();
    }, 16);
  }
}
