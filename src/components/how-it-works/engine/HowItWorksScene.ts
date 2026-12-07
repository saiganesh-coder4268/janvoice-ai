"use client";

import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import {
  AnimeAtmosphereUniforms,
  AnimeWorldTextures,
  CinematographerPostShader,
  createAnimeWorldTextures,
  createSharedAtmosphereUniforms,
} from "./animeShadersAndTextures";
import { AnimeStoryWorldRig, createAnimeStoryWorld } from "./animeWorldBuilder";
import type { HowItWorksSceneOptions, ScenePerfSample } from "../storyTypes";

interface AtmosphereKeyframe {
  t: number;
  fov: number;
  dof: number;
  sunDir: THREE.Vector3;
  sunColor: THREE.Color;
  shadowTint: THREE.Color;
  shadowFloor: THREE.Color;
  rimColor: THREE.Color;
  fogColor: THREE.Color;
  ambient: number;
  hemiIntensity: number;
}

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}

/**
 * Orchestrates the 9-shot Visakhapatnam story spline, continuous AgX color script,
 * EffectComposer post stack (subtle bloom, optical DOF, edge aberration, teal vignette,
 * filmic grain), projected Ch 05 bar labels, and Adaptive Quality Monitor.
 */
export class HowItWorksScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private cinePass: ShaderPass | null = null;

  private atmosphere: AnimeAtmosphereUniforms;
  private textures: AnimeWorldTextures;
  private worldRig: AnimeStoryWorldRig;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private officeLampLight: THREE.PointLight;

  private camPosSpline: THREE.CatmullRomCurve3;
  private camLookSpline: THREE.CatmullRomCurve3;
  private keyframes: AtmosphereKeyframe[];

  private targetProgress = 0;
  private smoothProgress = 0;
  private pointerX = 0;
  private pointerY = 0;
  private smoothPX = 0;
  private smoothPY = 0;
  private reducedMotion = false;
  private maxDpr = 2;

  private qualityTier: "high" | "medium" | "low" = "high";
  private emaFrameMs = 16.6;
  private perfFrameCount = 0;
  private onBarsProjected?: HowItWorksSceneOptions["onBarsProjected"];
  private onPerfSample?: HowItWorksSceneOptions["onPerfSample"];
  private onContextLost?: HowItWorksSceneOptions["onContextLost"];
  private onFirstFrame?: HowItWorksSceneOptions["onFirstFrame"];
  private lastProjectionEmit = 0;

  private clock = new THREE.Clock();
  private simElapsed = 0;
  private rafId: number | null = null;
  private disposed = false;

  private tmpPos = new THREE.Vector3();
  private tmpLook = new THREE.Vector3();
  private tmpSunDir = new THREE.Vector3();

  constructor(
    container: HTMLElement,
    reducedMotion = false,
    options?: HowItWorksSceneOptions
  ) {
    this.container = container;
    this.reducedMotion = reducedMotion;
    this.maxDpr = options?.maxDpr ?? 2;
    this.onBarsProjected = options?.onBarsProjected;
    this.onPerfSample = options?.onPerfSample;
    this.onContextLost = options?.onContextLost;
    this.onFirstFrame = options?.onFirstFrame;

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    const isMobile = width < 768;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !isMobile,
      alpha: false,
      powerPreference: "high-performance",
    });

    const glCtx = this.renderer.getContext();
    const dbgExt = glCtx.getExtension("WEBGL_debug_renderer_info");
    const unmaskedRenderer = dbgExt
      ? String(glCtx.getParameter(dbgExt.UNMASKED_RENDERER_WEBGL) || "")
      : "";
    const isSoftwareGl = /swiftshader|llvmpipe|basic render/i.test(unmaskedRenderer);

    if (isSoftwareGl) {
      this.qualityTier = "low";
    } else if (isMobile) {
      this.qualityTier = "medium";
    }

    const dpr = this.getActiveDpr();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !isSoftwareGl && !isMobile;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 140);

    this.hemiLight = new THREE.HemisphereLight("#bfe2ff", "#1c3652", 1.05);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight("#ffd199", 1.9);
    this.sunLight.position.set(6, 10, -8);
    this.sunLight.castShadow = !isSoftwareGl && !isMobile;
    this.sunLight.shadow.mapSize.set(isMobile ? 512 : 2048, isMobile ? 512 : 2048);
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 42;
    this.sunLight.shadow.camera.left = -10;
    this.sunLight.shadow.camera.right = 10;
    this.sunLight.shadow.camera.top = 10;
    this.sunLight.shadow.camera.bottom = -10;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);

    // Warm desk practical key illuminating Ch 04-06 office interior cleanly
    this.officeLampLight = new THREE.PointLight("#ffd6a1", 2.4, 9.5, 1.5);
    this.officeLampLight.position.set(5.15, 4.15, -2.05);
    this.scene.add(this.officeLampLight);

    this.atmosphere = createSharedAtmosphereUniforms();
    this.textures = createAnimeWorldTextures();
    this.worldRig = createAnimeStoryWorld(
      this.atmosphere,
      this.textures,
      options?.wardBarsData
    );
    this.scene.add(this.worldRig.root);

    // 9 Rule-of-Thirds Shot List Control Points (`t = 0/8 .. 8/8` matching Chapters 01..09)
    this.camPosSpline = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-2.35, 1.48, 4.95),  // Ch 01 (0.000) Low 35mm puddled pothole + swerving auto
        new THREE.Vector3(-0.6, 1.56, 2.52),   // Ch 02 (0.125) Clean OTS framing phone + hair profile
        new THREE.Vector3(-2.1, 3.65, 2.65),   // Ch 03 (0.250) Rooftop magenta dusk crane into office
        new THREE.Vector3(2.48, 3.92, -0.32),  // Ch 04 (0.375) Navy night studio AI structured tags
        new THREE.Vector3(2.85, 4.95, 0.25),   // Ch 05 (0.500) Top-down city grid orbit (clear below skylight!)
        new THREE.Vector3(6.08, 3.86, -1.28),  // Ch 06 (0.625) Re-blocked OTS behind Meera onto /mp screen
        new THREE.Vector3(-2.55, 2.22, 4.95),  // Ch 07 (0.750) Wide pre-dawn repair crew & road roller
        new THREE.Vector3(-1.65, 2.25, 5.2),   // Ch 08 (0.875) Sunrise road backing letterbox wipe
        new THREE.Vector3(-2.1, 3.15, 7.6),    // Ch 09 (1.000) Golden morning crane over coastal street
      ],
      false,
      "catmullrom",
      0.48
    );

    this.camLookSpline = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-1.35, 0.92, 0.55),  // Ch 01 frames puddle/Aarav/auto cleanly in right 2/3
        new THREE.Vector3(-1.26, 1.44, 1.48),  // Ch 02 frames glowing phone UI cleanly right
        new THREE.Vector3(1.85, 3.25, -1.85),  // Ch 03 frames dusk street/office right
        new THREE.Vector3(4.02, 3.55, -2.25),  // Ch 04 centers all 4 spaced AI tag plaques right
        new THREE.Vector3(4.18, 3.35, -2.02),  // Ch 05 frames extruded ward grid right
        new THREE.Vector3(4.58, 3.48, -2.55),  // Ch 06 frames Meera + /mp monitor + skyline right
        new THREE.Vector3(-0.75, 0.95, 0.75),  // Ch 07 frames crew + roller right
        new THREE.Vector3(-0.25, 1.25, -1.5),  // Ch 08
        new THREE.Vector3(0.4, 1.85, -15.0),   // Ch 09 frames avenue toward Bay of Bengal & Kailasagiri
      ],
      false,
      "catmullrom",
      0.48
    );

    // Continuous 9-stop Colour Script (Blue hour -> Magenta dusk -> Navy night -> Pre-dawn teal -> Sunrise -> Golden morning)
    this.keyframes = [
      {
        t: 0.0,
        fov: 44,
        dof: 0.22,
        sunDir: new THREE.Vector3(0.4, 0.44, -0.78).normalize(),
        sunColor: new THREE.Color("#ffc994"),
        shadowTint: new THREE.Color("#1f3d61"),
        shadowFloor: new THREE.Color("#0b2033"),
        rimColor: new THREE.Color("#ffbe88"),
        fogColor: new THREE.Color("#294a6e"),
        ambient: 0.5,
        hemiIntensity: 1.05,
      },
      {
        t: 0.125,
        fov: 34,
        dof: 0.65,
        sunDir: new THREE.Vector3(0.32, 0.4, -0.82).normalize(),
        sunColor: new THREE.Color("#ffd4a8"),
        shadowTint: new THREE.Color("#1d3b5c"),
        shadowFloor: new THREE.Color("#0c2236"),
        rimColor: new THREE.Color("#7dd3fc"),
        fogColor: new THREE.Color("#264469"),
        ambient: 0.52,
        hemiIntensity: 1.08,
      },
      {
        t: 0.25,
        fov: 40,
        dof: 0.24,
        sunDir: new THREE.Vector3(0.28, 0.36, -0.85).normalize(),
        sunColor: new THREE.Color("#ffae7a"),
        shadowTint: new THREE.Color("#332954"),
        shadowFloor: new THREE.Color("#151a33"),
        rimColor: new THREE.Color("#f4976c"),
        fogColor: new THREE.Color("#52365e"),
        ambient: 0.48,
        hemiIntensity: 0.98,
      },
      {
        t: 0.375,
        fov: 36,
        dof: 0.52,
        sunDir: new THREE.Vector3(-0.32, 0.58, 0.42).normalize(),
        sunColor: new THREE.Color("#dbeafe"),
        shadowTint: new THREE.Color("#183254"),
        shadowFloor: new THREE.Color("#0b1d33"),
        rimColor: new THREE.Color("#7dd3fc"),
        fogColor: new THREE.Color("#162d4f"),
        ambient: 0.58,
        hemiIntensity: 1.15,
      },
      {
        t: 0.5,
        fov: 38,
        dof: 0.28,
        sunDir: new THREE.Vector3(-0.28, 0.68, 0.36).normalize(),
        sunColor: new THREE.Color("#e0f2fe"),
        shadowTint: new THREE.Color("#162c4d"),
        shadowFloor: new THREE.Color("#0a192d"),
        rimColor: new THREE.Color("#93c5fd"),
        fogColor: new THREE.Color("#142847"),
        ambient: 0.56,
        hemiIntensity: 1.12,
      },
      {
        t: 0.625,
        fov: 38,
        dof: 0.34,
        sunDir: new THREE.Vector3(-0.38, 0.56, 0.34).normalize(),
        sunColor: new THREE.Color("#ffe1ba"),
        shadowTint: new THREE.Color("#1d3c59"),
        shadowFloor: new THREE.Color("#0d2438"),
        rimColor: new THREE.Color("#fdba74"),
        fogColor: new THREE.Color("#1c3852"),
        ambient: 0.62,
        hemiIntensity: 1.24,
      },
      {
        t: 0.75,
        fov: 40,
        dof: 0.18,
        sunDir: new THREE.Vector3(0.45, 0.5, -0.7).normalize(),
        sunColor: new THREE.Color("#ffe4bd"),
        shadowTint: new THREE.Color("#1c4d5e"),
        shadowFloor: new THREE.Color("#0d2836"),
        rimColor: new THREE.Color("#fde68a"),
        fogColor: new THREE.Color("#1e5263"),
        ambient: 0.6,
        hemiIntensity: 1.18,
      },
      {
        t: 0.875,
        fov: 42,
        dof: 0.16,
        sunDir: new THREE.Vector3(0.48, 0.64, -0.58).normalize(),
        sunColor: new THREE.Color("#ffdfb0"),
        shadowTint: new THREE.Color("#3c5675"),
        shadowFloor: new THREE.Color("#152c42"),
        rimColor: new THREE.Color("#fde68a"),
        fogColor: new THREE.Color("#916354"),
        ambient: 0.64,
        hemiIntensity: 1.22,
      },
      {
        t: 1.0,
        fov: 44,
        dof: 0.12,
        sunDir: new THREE.Vector3(0.36, 0.82, -0.44).normalize(),
        sunColor: new THREE.Color("#fff7e2"),
        shadowTint: new THREE.Color("#446c91"),
        shadowFloor: new THREE.Color("#17344f"),
        rimColor: new THREE.Color("#ffffff"),
        fogColor: new THREE.Color("#9dc6e3"),
        ambient: 0.72,
        hemiIntensity: 1.32,
      },
    ];

    // Setup Post-Processing Stack on hardware GPU paths (skip multi-target allocations on software WebGL)
    if (!isSoftwareGl) {
      const composer = new EffectComposer(this.renderer);
      composer.addPass(new RenderPass(this.scene, this.camera));

      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.26,
        0.42,
        0.9
      );
      bloomPass.enabled = this.qualityTier === "high";
      composer.addPass(bloomPass);

      const cinePass = new ShaderPass(CinematographerPostShader);
      cinePass.uniforms.uResolution.value.set(width * dpr, height * dpr);
      composer.addPass(cinePass);
      composer.addPass(new OutputPass());

      this.composer = composer;
      this.bloomPass = bloomPass;
      this.cinePass = cinePass;
    }

    this.bindEvents();
  }

  public async startAsync() {
    if (this.disposed) return;
    this.updateFrame(0, 0.016);
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    if (this.disposed) return;
    try {
      await this.renderer.compileAsync(this.scene, this.camera);
    } catch {
      // Fall back gracefully to direct compile if browser lacks parallel shader compile
    }
    if (this.disposed) return;

    const renderStart = performance.now();
    this.renderFrame();
    const firstRenderMs = performance.now() - renderStart;
    if (firstRenderMs > 28 && this.qualityTier !== "low") {
      this.qualityTier = "low";
      this.renderer.shadowMap.enabled = false;
      if (this.bloomPass) this.bloomPass.enabled = false;
      this.handleResize();
    }
    this.onFirstFrame?.();
    this.animate();
  }

  private bindEvents() {
    window.addEventListener("resize", this.handleResize);
    window.addEventListener("pointermove", this.handlePointerMove, { passive: true });
    document.addEventListener("visibilitychange", this.handleVisibilityChange);
    this.renderer.domElement.addEventListener("webglcontextlost", this.handleContextLost);
  }

  private handleVisibilityChange = () => {
    if (document.hidden && this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    } else if (!document.hidden && this.rafId === null && !this.disposed) {
      this.clock.getDelta();
      this.animate();
    }
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.onContextLost?.();
  };

  private handleResize = () => {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    const dpr = this.getActiveDpr();

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height);
    if (this.composer && this.bloomPass && this.cinePass) {
      this.composer.setSize(width, height);
      this.composer.setPixelRatio(dpr);
      this.bloomPass.resolution.set(width, height);
      this.cinePass.uniforms.uResolution.value.set(width * dpr, height * dpr);
    }
  };

  private getActiveDpr(): number {
    const raw = window.devicePixelRatio || 1;
    if (this.qualityTier === "low") return 1.0;
    if (this.qualityTier === "medium") return Math.min(raw, Math.min(this.maxDpr, 1.25));
    return Math.min(raw, this.maxDpr);
  }

  private handlePointerMove = (e: PointerEvent) => {
    this.pointerX = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
    this.pointerY = (e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1;
  };

  public setTargetProgress(p: number) {
    this.targetProgress = clamp01(p);
  }

  public setReducedMotion(rm: boolean) {
    this.reducedMotion = rm;
  }

  private stepAdaptiveQuality(frameMs: number) {
    this.emaFrameMs = this.emaFrameMs * 0.88 + frameMs * 0.12;
    this.perfFrameCount++;
    if (this.perfFrameCount % 8 !== 0) return;

    if (this.emaFrameMs > 24 && this.qualityTier !== "low") {
      this.qualityTier = "low";
      this.renderer.shadowMap.enabled = false;
      if (this.bloomPass) this.bloomPass.enabled = false;
      this.handleResize();
    } else if (this.emaFrameMs > 20 && this.qualityTier === "high") {
      this.qualityTier = "medium";
      if (this.bloomPass) this.bloomPass.enabled = false;
      this.handleResize();
    }

    if (this.onPerfSample) {
      const sample: ScenePerfSample = {
        avgFrameMs: Math.round(this.emaFrameMs * 10) / 10,
        fps: Math.round(1000 / Math.max(this.emaFrameMs, 1)),
        qualityTier: this.qualityTier,
      };
      this.onPerfSample(sample);
    }
  }

  private sampleAtmosphere(p: number) {
    const kfs = this.keyframes;
    let i = 0;
    while (i < kfs.length - 2 && p > kfs[i + 1].t) {
      i++;
    }
    const a = kfs[i];
    const b = kfs[i + 1];
    const span = Math.max(b.t - a.t, 0.0001);
    const rawT = clamp01((p - a.t) / span);
    const smoothT = rawT * rawT * (3 - 2 * rawT);

    const fov = a.fov + (b.fov - a.fov) * smoothT;
    const dof = a.dof + (b.dof - a.dof) * smoothT;

    this.tmpSunDir.lerpVectors(a.sunDir, b.sunDir, smoothT).normalize();
    this.atmosphere.uSunDir.value.copy(this.tmpSunDir);
    this.atmosphere.uSunColor.value.copy(a.sunColor).lerp(b.sunColor, smoothT);
    this.atmosphere.uShadowTint.value.copy(a.shadowTint).lerp(b.shadowTint, smoothT);
    this.atmosphere.uShadowFloor.value.copy(a.shadowFloor).lerp(b.shadowFloor, smoothT);
    this.atmosphere.uRimColor.value.copy(a.rimColor).lerp(b.rimColor, smoothT);
    this.atmosphere.uFogColor.value.copy(a.fogColor).lerp(b.fogColor, smoothT);
    this.atmosphere.uAmbientStrength.value = a.ambient + (b.ambient - a.ambient) * smoothT;
    this.hemiLight.intensity = a.hemiIntensity + (b.hemiIntensity - a.hemiIntensity) * smoothT;

    return { fov, dof };
  }

  private updateFrame(elapsed: number, dt: number) {
    if (this.reducedMotion) {
      this.smoothProgress = this.targetProgress;
      this.smoothPX = 0;
      this.smoothPY = 0;
    } else {
      const pDamp = 1 - Math.exp(-9.0 * dt);
      const ptrDamp = 1 - Math.exp(-4.5 * dt);
      this.smoothProgress += (this.targetProgress - this.smoothProgress) * pDamp;
      this.smoothPX += (this.pointerX - this.smoothPX) * ptrDamp;
      this.smoothPY += (this.pointerY - this.smoothPY) * ptrDamp;
    }

    const p = this.smoothProgress;
    this.camPosSpline.getPoint(p, this.tmpPos);
    this.camLookSpline.getPoint(p, this.tmpLook);
    const { fov, dof } = this.sampleAtmosphere(p);

    if (Math.abs(this.camera.fov - fov) > 0.02) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }

    this.sunLight.position.copy(this.tmpSunDir).multiplyScalar(18);
    this.sunLight.color.copy(this.atmosphere.uSunColor.value);

    // Subtle pointer parallax scaled gently on macro close-ups so UI alignment holds
    const ptrScale = p > 0.08 && p < 0.7 ? 0.04 : 0.11;
    this.camera.position.set(
      this.tmpPos.x + this.smoothPX * ptrScale,
      this.tmpPos.y - this.smoothPY * ptrScale * 0.5,
      this.tmpPos.z
    );
    this.camera.lookAt(
      this.tmpLook.x + this.smoothPX * ptrScale * 0.35,
      this.tmpLook.y,
      this.tmpLook.z
    );
    this.camera.updateMatrixWorld();

    if (this.cinePass) {
      this.cinePass.uniforms.uDofAmount.value = this.qualityTier === "low" ? 0 : dof;
      this.cinePass.uniforms.uGrainTime.value = elapsed;
    }

    this.worldRig.update(p, elapsed);

    // Emit crisp 3D->2D ward bar screen coordinates during Chapter 05 window (~40fps throttle)
    if (this.onBarsProjected && p >= 0.42 && p <= 0.62) {
      const now = performance.now();
      if (now - this.lastProjectionEmit > 24) {
        this.lastProjectionEmit = now;
        this.onBarsProjected(this.worldRig.projectWardBars(this.camera));
      }
    }
  }

  private renderFrame() {
    if (this.qualityTier === "low" || !this.composer) {
      this.renderer.render(this.scene, this.camera);
    } else {
      this.composer.render();
    }
  }

  private animate = () => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);
    const t0 = performance.now();
    const dt = Math.min(this.clock.getDelta(), 0.05) || 0.016;
    if (!this.reducedMotion) {
      this.simElapsed += dt;
    }
    this.updateFrame(this.simElapsed, dt);
    this.renderFrame();
    const frameMs = performance.now() - t0;
    this.stepAdaptiveQuality(Math.max(frameMs, dt * 1000));
  };

  public dispose() {
    this.disposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    window.removeEventListener("resize", this.handleResize);
    window.removeEventListener("pointermove", this.handlePointerMove);
    document.removeEventListener("visibilitychange", this.handleVisibilityChange);
    this.renderer.domElement.removeEventListener("webglcontextlost", this.handleContextLost);

    this.worldRig.dispose();
    this.textures.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
