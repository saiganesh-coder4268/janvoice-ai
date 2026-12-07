"use client";

import * as THREE from "three";
import {
  AnimeAtmosphereUniforms,
  AnimeWorldTextures,
  createAnimeWorldTextures,
  createSharedAtmosphereUniforms,
} from "./animeShadersAndTextures";
import { AnimeStoryWorldRig, createAnimeStoryWorld } from "./animeWorldBuilder";
import type { HowItWorksSceneOptions } from "../storyTypes";

interface AtmosphereKeyframe {
  t: number;
  fov: number;
  sunDir: THREE.Vector3;
  sunColor: THREE.Color;
  shadowTint: THREE.Color;
  rimColor: THREE.Color;
  fogColor: THREE.Color;
  ambient: number;
}

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}

/**
 * Smooth Catmull-Rom cinema camera spline conductor driving 20 finely spaced spatial
 * waypoints & matching atmospheric palette interpolation across Ch 00 through Ch 09.
 */
export class HowItWorksScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;

  private atmosphere: AnimeAtmosphereUniforms;
  private textures: AnimeWorldTextures;
  private worldRig: AnimeStoryWorldRig;
  private sunLight: THREE.DirectionalLight;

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

  private clock = new THREE.Clock();
  private simElapsed = 0;
  private rafId: number | null = null;
  private disposed = false;

  private tmpPos = new THREE.Vector3();
  private tmpLook = new THREE.Vector3();
  private tmpSunDir = new THREE.Vector3();

  constructor(container: HTMLElement, reducedMotion = false, options?: HowItWorksSceneOptions) {
    this.container = container;
    this.reducedMotion = reducedMotion;
    const maxDpr = options?.maxDpr ?? 1.6;

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 130);

    const hemi = new THREE.HemisphereLight("#ffe4c4", "#363b63", 0.78);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight("#ffd199", 1.85);
    this.sunLight.position.set(6, 10, -8);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 42;
    this.sunLight.shadow.camera.left = -10;
    this.sunLight.shadow.camera.right = 10;
    this.sunLight.shadow.camera.top = 10;
    this.sunLight.shadow.camera.bottom = -10;
    this.sunLight.shadow.bias = -0.0008;
    this.scene.add(this.sunLight);

    this.atmosphere = createSharedAtmosphereUniforms();
    this.textures = createAnimeWorldTextures();
    this.worldRig = createAnimeStoryWorld(this.atmosphere, this.textures);
    this.scene.add(this.worldRig.root);

    // 10 Uniformly-Spaced Cinema Control Points (`t = 0/9 .. 9/9`) synced 1:1 to Ch 00..Ch 09!
    this.camPosSpline = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0.32, 2.38, 7.8),   // Ch 00 (0.000) Establishing avenue dusk shot
        new THREE.Vector3(0.22, 1.62, 4.45),  // Ch 01 (0.111) Close by puddle & inspecting Aarav
        new THREE.Vector3(0.42, 1.76, 4.25),  // Ch 02 (0.222) Generous headroom above Aarav's head & raised phone
        new THREE.Vector3(-0.22, 2.75, 2.85), // Ch 03 (0.333) Tracking report trajectory toward Floor 2 window
        new THREE.Vector3(2.25, 3.88, -0.45), // Ch 04 (0.444) Looking straight at AI Extraction Sheet over map table
        new THREE.Vector3(2.75, 4.35, -0.35), // Ch 05 (0.556) Orbit higher over extruded Ward clusters
        new THREE.Vector3(3.05, 3.92, -0.68), // Ch 06 (0.667) Close across desk to Meera & live /mp screen!
        new THREE.Vector3(0.95, 2.08, 4.75),  // Ch 07 (0.778) Seamless dawn return & street repair barriers
        new THREE.Vector3(-0.55, 1.88, 4.75), // Ch 08 (0.889) Sunlit restored street next to Before/After folio
        new THREE.Vector3(0.05, 3.55, 8.2),   // Ch 09 (1.000) Elevated serene finale panorama & sky
      ],
      false,
      "catmullrom",
      0.5
    );

    this.camLookSpline = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-0.08, 1.48, -4.5), // Ch 00
        new THREE.Vector3(-0.92, 0.88, 1.42), // Ch 01
        new THREE.Vector3(-0.78, 1.4, 1.82),  // Ch 02 (Generous headroom framing Aarav + smartphone)
        new THREE.Vector3(1.85, 3.02, -1.75), // Ch 03
        new THREE.Vector3(4.52, 3.56, -2.02), // Ch 04
        new THREE.Vector3(4.55, 3.52, -2.02), // Ch 05
        new THREE.Vector3(5.32, 3.56, -2.06), // Ch 06
        new THREE.Vector3(-0.52, 0.85, 1.25), // Ch 07
        new THREE.Vector3(0.65, 1.15, 0.15),  // Ch 08
        new THREE.Vector3(0.0, 2.85, -4.5),   // Ch 09
      ],
      false,
      "catmullrom",
      0.5
    );

    this.keyframes = [
      {
        t: 0.0,
        fov: 42,
        sunDir: new THREE.Vector3(0.38, 0.46, -0.78).normalize(),
        sunColor: new THREE.Color("#ffd099"),
        shadowTint: new THREE.Color("#3a3763"),
        rimColor: new THREE.Color("#ffb685"),
        fogColor: new THREE.Color("#8d5d7a"),
        ambient: 0.44,
      },
      {
        t: 0.22,
        fov: 38,
        sunDir: new THREE.Vector3(0.26, 0.36, -0.85).normalize(),
        sunColor: new THREE.Color("#ffb67a"),
        shadowTint: new THREE.Color("#2b325c"),
        rimColor: new THREE.Color("#93c5fd"),
        fogColor: new THREE.Color("#524875"),
        ambient: 0.4,
      },
      {
        t: 0.45,
        fov: 38,
        sunDir: new THREE.Vector3(-0.35, 0.6, 0.4).normalize(),
        sunColor: new THREE.Color("#dbeafe"),
        shadowTint: new THREE.Color("#1f2b52"),
        rimColor: new THREE.Color("#93c5fd"),
        fogColor: new THREE.Color("#21305c"),
        ambient: 0.5,
      },
      {
        t: 0.67,
        fov: 36,
        sunDir: new THREE.Vector3(-0.4, 0.55, 0.35).normalize(),
        sunColor: new THREE.Color("#fed7aa"),
        shadowTint: new THREE.Color("#293459"),
        rimColor: new THREE.Color("#fdba74"),
        fogColor: new THREE.Color("#324470"),
        ambient: 0.54,
      },
      {
        t: 0.82,
        fov: 40,
        sunDir: new THREE.Vector3(0.45, 0.66, -0.58).normalize(),
        sunColor: new THREE.Color("#ffe5bd"),
        shadowTint: new THREE.Color("#4e6591"),
        rimColor: new THREE.Color("#fde68a"),
        fogColor: new THREE.Color("#7397bd"),
        ambient: 0.6,
      },
      {
        t: 1.0,
        fov: 44,
        sunDir: new THREE.Vector3(0.35, 0.82, -0.42).normalize(),
        sunColor: new THREE.Color("#fff7e2"),
        shadowTint: new THREE.Color("#6380a8"),
        rimColor: new THREE.Color("#ffffff"),
        fogColor: new THREE.Color("#bad8ed"),
        ambient: 0.68,
      },
    ];

    this.bindEvents();
    this.updateFrame(0, 0.016);
    options?.onFirstFrame?.();
    this.animate();
  }

  private bindEvents() {
    window.addEventListener("resize", this.handleResize);
    window.addEventListener("pointermove", this.handlePointerMove, { passive: true });
  }

  private handleResize = () => {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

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
    this.tmpSunDir.lerpVectors(a.sunDir, b.sunDir, smoothT).normalize();
    this.atmosphere.uSunDir.value.copy(this.tmpSunDir);
    this.atmosphere.uSunColor.value.copy(a.sunColor).lerp(b.sunColor, smoothT);
    this.atmosphere.uShadowTint.value.copy(a.shadowTint).lerp(b.shadowTint, smoothT);
    this.atmosphere.uRimColor.value.copy(a.rimColor).lerp(b.rimColor, smoothT);
    this.atmosphere.uFogColor.value.copy(a.fogColor).lerp(b.fogColor, smoothT);
    this.atmosphere.uAmbientStrength.value = a.ambient + (b.ambient - a.ambient) * smoothT;

    return { fov };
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
    const { fov } = this.sampleAtmosphere(p);

    if (Math.abs(this.camera.fov - fov) > 0.02) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }

    this.sunLight.position.copy(this.tmpSunDir).multiplyScalar(18);
    this.sunLight.color.copy(this.atmosphere.uSunColor.value);

    this.camera.position.set(
      this.tmpPos.x + this.smoothPX * 0.14,
      this.tmpPos.y - this.smoothPY * 0.07,
      this.tmpPos.z
    );
    this.camera.lookAt(
      this.tmpLook.x + this.smoothPX * 0.05,
      this.tmpLook.y,
      this.tmpLook.z
    );

    this.worldRig.update(p, elapsed);
  }

  private animate = () => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.05) || 0.016;
    if (!this.reducedMotion) {
      this.simElapsed += dt;
    }
    this.updateFrame(this.simElapsed, dt);
    this.renderer.render(this.scene, this.camera);
  };

  public dispose() {
    this.disposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    window.removeEventListener("resize", this.handleResize);
    window.removeEventListener("pointermove", this.handlePointerMove);

    this.worldRig.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
