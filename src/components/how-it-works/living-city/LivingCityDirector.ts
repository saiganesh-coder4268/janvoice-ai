"use client";

import * as THREE from "three";
import type { TranslationDictionary } from "@/lib/i18n/types";
import { loadMixamoActor, loadNormalizedEnvAsset, MixamoActorRig } from "../cinema/mixamoAssetLoader";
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

  // Centripetal Catmull-Rom (Barry-Goldman alpha=0.5): C1 continuous, zero cusps/overshoots, zero turnaround halts
  const evalCentripetal = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, out: THREE.Vector3) => {
    const p0 = k0 === k1 ? a.clone().multiplyScalar(2).sub(c) : a;
    const p3 = k2 === k3 ? c.clone().multiplyScalar(2).sub(b) : d;
    const d01 = Math.max(0.01, Math.sqrt(p0.distanceTo(b)));
    const d12 = Math.max(0.01, Math.sqrt(b.distanceTo(c)));
    const d23 = Math.max(0.01, Math.sqrt(c.distanceTo(p3)));
    const t0 = 0;
    const t1 = d01;
    const t2 = t1 + d12;
    const t3 = t2 + d23;
    const t = t1 + rawU * d12;

    const lerpPt = (v0: THREE.Vector3, v1: THREE.Vector3, s0: number, s1: number, dst: THREE.Vector3) => {
      const w = (t - s0) / Math.max(0.0001, s1 - s0);
      dst.lerpVectors(v0, v1, w);
    };
    const a1 = new THREE.Vector3();
    const a2 = new THREE.Vector3();
    const a3 = new THREE.Vector3();
    const b1 = new THREE.Vector3();
    const b2 = new THREE.Vector3();
    lerpPt(p0, b, t0, t1, a1);
    lerpPt(b, c, t1, t2, a2);
    lerpPt(c, p3, t2, t3, a3);
    lerpPt(a1, a2, t0, t2, b1);
    lerpPt(a2, a3, t1, t3, b2);
    lerpPt(b1, b2, t1, t2, out);
  };

  evalCentripetal(k0.pos, k1.pos, k2.pos, k3.pos, outPos);
  evalCentripetal(k0.look, k1.look, k2.look, k3.look, outLook);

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
function attachSafetyGear(
  actor: MixamoActorRig,
  hatColor: string,
  vestColor: string
): THREE.Group {
  const gearGroup = new THREE.Group();

  let headBone: THREE.Bone | null = null;
  let spineBone: THREE.Bone | null = null;
  actor.model.traverse((obj) => {
    if ((obj as THREE.Bone).isBone && obj.name) {
      const n = obj.name.toLowerCase();
      if (n.endsWith("head")) headBone = obj as THREE.Bone;
      if (n.endsWith("spine2")) spineBone = obj as THREE.Bone;
    }
  });

  // Compute TRUE world scale on bone itself (Armature node holds 0.01/0.0044 scale, not actor.model!)
  actor.root.updateMatrixWorld(true);
  const worldScaleVec = new THREE.Vector3(1, 1, 1);
  if (headBone) {
    (headBone as THREE.Bone).getWorldScale(worldScaleVec);
  } else if (spineBone) {
    (spineBone as THREE.Bone).getWorldScale(worldScaleVec);
  } else {
    actor.model.getWorldScale(worldScaleVec);
  }
  const meterToBone = 1 / Math.max(0.0005, worldScaleVec.x);

  const hatGroup = new THREE.Group();
  const hatMat = new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.35, metalness: 0.1 });
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.125 * meterToBone, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
    hatMat
  );
  dome.position.set(0, 0.115 * meterToBone, -0.006 * meterToBone);
  const brim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.142 * meterToBone, 0.146 * meterToBone, 0.015 * meterToBone, 14),
    hatMat
  );
  brim.position.set(0, 0.113 * meterToBone, 0.018 * meterToBone);
  hatGroup.add(dome, brim);
  if (headBone) {
    (headBone as THREE.Bone).add(hatGroup);
  }

  const vestMat = new THREE.MeshStandardMaterial({ color: vestColor, roughness: 0.62, metalness: 0.05 });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: "#f1f5f9",
    emissive: "#e2e8f0",
    emissiveIntensity: 0.25,
    roughness: 0.35,
  });
  const vestGroup = new THREE.Group();
  const vestShell = new THREE.Mesh(
    new THREE.CylinderGeometry(0.175 * meterToBone, 0.165 * meterToBone, 0.36 * meterToBone, 12),
    vestMat
  );
  vestShell.scale.set(1.06, 1.0, 0.74);
  vestShell.position.set(0, -0.06 * meterToBone, 0.005 * meterToBone);
  const stripA = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18 * meterToBone, 0.178 * meterToBone, 0.034 * meterToBone, 12),
    stripeMat
  );
  stripA.scale.set(1.06, 1.0, 0.75);
  stripA.position.set(0, -0.14 * meterToBone, 0.005 * meterToBone);
  const stripB = stripA.clone();
  stripB.position.set(0, -0.035 * meterToBone, 0.005 * meterToBone);
  vestGroup.add(vestShell, stripA, stripB);
  if (spineBone) {
    (spineBone as THREE.Bone).add(vestGroup);
  }

  const setVisible = (v: boolean) => {
    hatGroup.visible = v;
    vestGroup.visible = v;
  };
  setVisible(false);

  return Object.assign(gearGroup, { setGearVisible: setVisible });
}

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
  private repairWorker: MixamoActorRig | null = null;
  private remyGear: { setGearVisible: (v: boolean) => void } | null = null;
  private phoneRig: LivingCityPhoneRig | null = null;
  private lastShadowUpdateP = -1;
  private lastPoseP = -1;
  private lastIdleRenderMs = 0;
  private lastActiveScrollMs = 0;
  private officeReady = false;
  private warmedTextures = new WeakSet<THREE.Texture>();
  private precompiledKeys = new Set<string>();

  private duskBg = new THREE.Color("#0f1b2e");
  private dawnBg = new THREE.Color("#c4ddf4");
  private duskFog = new THREE.Color("#142238");
  private dawnFog = new THREE.Color("#cae0f5");
  private tmpColor = new THREE.Color();

  private duskHemiSky = new THREE.Color("#6d96c4");
  private dawnHemiSky = new THREE.Color("#b5daf7");
  private duskHemiGround = new THREE.Color("#242934");
  private dawnHemiGround = new THREE.Color("#736b5f");
  private duskKeyColor = new THREE.Color("#ffba78");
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
    // Scene 01 — Coastal Street Descent & Citizen Notices (`0.00 -> 0.16`, immediate street life right at Frame 0)
    { t: 0.0, label: "1A Evening Street Entrance", fov: 42, pos: new THREE.Vector3(-0.7, 5.2, 12.2), look: new THREE.Vector3(-2.6, 1.35, 1.2) },
    { t: 0.085, label: "1B Track Sidewalk Walk", fov: 37, pos: new THREE.Vector3(-0.95, 1.88, 7.6), look: new THREE.Vector3(-3.85, 1.15, 2.2) },
    { t: 0.145, label: "1C Notice Broken Road", fov: 37, pos: new THREE.Vector3(-2.15, 1.68, 4.35), look: new THREE.Vector3(-3.45, 0.96, 1.15) },

    // Scene 02 — Pothole-Facing OTS Grip, Voice, Photo Evidence, Upload & Beam Launch (`0.16 -> 0.36`)
    { t: 0.195, label: "2A Turn & Raise Phone", fov: 39, pos: new THREE.Vector3(-4.68, 1.8, 3.02), look: new THREE.Vector3(-3.55, 1.12, 0.85) },
    { t: 0.258, label: "2B Reporting Pothole OTS", fov: 39, pos: new THREE.Vector3(-4.46, 1.82, 2.54), look: new THREE.Vector3(-3.48, 1.12, 0.42) },
    { t: 0.312, label: "2C Upload Confirmed & Launch", fov: 39, pos: new THREE.Vector3(-4.3, 1.84, 2.7), look: new THREE.Vector3(-3.18, 1.24, -0.35) },
    { t: 0.36, label: "2D Follow Telemetry Arc", fov: 37, pos: new THREE.Vector3(-1.35, 2.02, -2.6), look: new THREE.Vector3(3.8, 1.72, -12.8) },

    // Scene 03 — Structured Intelligence & Elevated Intersection Crane into Open Window (`0.36 -> 0.50`)
    { t: 0.415, label: "3A AI Extraction Kiosk", fov: 35, pos: new THREE.Vector3(1.85, 1.92, -9.0), look: new THREE.Vector3(4.35, 1.66, -13.2) },
    { t: 0.458, label: "3A Intersection Crane", fov: 38, pos: new THREE.Vector3(3.8, 5.55, -24.2), look: new THREE.Vector3(16.5, 5.15, -32.8) },
    { t: 0.49, label: "3B Oversight Window Approach", fov: 36, pos: new THREE.Vector3(14.2, 5.56, -33.0), look: new THREE.Vector3(22.3, 5.08, -33.95) },

    // Scene 04 — Civic Oversight Office (`0.50 -> 0.68`, flies cleanly +Z side of monitor so monitor back NEVER covers Leonard!)
    { t: 0.545, label: "4A Oversight Office", fov: 40, pos: new THREE.Vector3(23.85, 5.58, -31.8), look: new THREE.Vector3(22.02, 5.04, -34.02) },
    { t: 0.62, label: "4B Monitor Priority Queue", fov: 32, pos: new THREE.Vector3(24.08, 5.38, -32.16), look: new THREE.Vector3(22.02, 5.1, -34.02) },
    { t: 0.67, label: "4C Window Exit", fov: 37, pos: new THREE.Vector3(14.2, 5.5, -33.2), look: new THREE.Vector3(2.4, 2.8, -14.0) },

    // Scene 05 — Pre-Dawn Accountability & Active Road Repair Workzone with JCB + Crew (`0.68 -> 0.83`)
    { t: 0.73, label: "5A Pre-Dawn Workzone Approach", fov: 40, pos: new THREE.Vector3(4.5, 3.45, 6.2), look: new THREE.Vector3(-1.65, 1.05, -0.35) },
    { t: 0.8, label: "5B Crew, JCB & Asphalt Fix", fov: 38, pos: new THREE.Vector3(3.35, 2.55, 5.95), look: new THREE.Vector3(-1.85, 1.0, -0.15) },

    // Scene 06 — Resolved Notification & Golden Morning Coast (`0.83 -> 1.00`)
    { t: 0.88, label: "6A Resolved Street OTS", fov: 40, pos: new THREE.Vector3(-4.38, 1.72, 2.26), look: new THREE.Vector3(-3.82, 1.32, 1.05) },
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
    this.renderer.debug.checkShaderErrors = false;
    let isSoftwareGl = false;
    try {
      const gl = this.renderer.getContext();
      const dbg = gl.getExtension("WEBGL_debug_renderer_info");
      if (dbg) {
        const ren = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || "");
        isSoftwareGl = /swiftshader|llvmpipe|softpipe|mesa/i.test(ren);
      }
    } catch {}
    if (isSoftwareGl) {
      this.qualityTier = "low";
    }
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = !isSoftwareGl;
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

    this.hemiLight = new THREE.HemisphereLight(this.duskHemiSky, this.duskHemiGround, 1.05);
    this.sunLight = new THREE.DirectionalLight(this.duskKeyColor, 2.05);
    this.sunLight.position.set(16, 22, 18);
    this.sunLight.castShadow = true;
    const isMobile = typeof window !== "undefined" && window.innerWidth < 768;
    const shadowRes = isMobile ? 256 : 512;
    this.sunLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 72;
    this.sunLight.shadow.camera.left = -15;
    this.sunLight.shadow.camera.right = 15;
    this.sunLight.shadow.camera.top = 15;
    this.sunLight.shadow.camera.bottom = -15;
    this.sunLight.shadow.bias = -0.0008;
    this.sunLight.shadow.normalBias = 0.025;
    // Cool twilight sky bounce fill replaces heavy 85KB PMREM cubemap shaders while keeping crisp wet/metal shading
    const skyFillLight = new THREE.DirectionalLight("#8fb8ea", 0.58);
    skyFillLight.position.set(-14, 16, -16);
    this.scene.add(this.hemiLight, this.sunLight, skyFillLight);

    const maxAniso = Math.min(isMobile ? 2 : 4, this.renderer.capabilities.getMaxAnisotropy());
    this.screens = createStoryCanvasScreens(initialCopy);
    this.officeRig = createOfficeEnvironment(maxAniso, this.screens);
    this.officeRig.root.visible = false;
    this.district = buildLivingCityDistrict(this.screens, this.officeRig.monitorAnchorWorldPos);
    this.scene.add(this.district.root, this.officeRig.root, this.officeRig.lightsGroup);

    window.addEventListener("resize", this.handleResize);
  }

  public setCopy(copy: TranslationDictionary["howItWorksV3"]) {
    this.screens.setCopy(copy);
  }

  public setTargetProgress(p: number, immediate = false) {
    this.autoPlay = false;
    this.targetProgress = clamp01(p);
    if (this.reducedMotion || immediate) {
      this.smoothProgress = this.targetProgress;
    }
  }

  public setAutoPlay(enabled: boolean) {
    this.autoPlay = enabled;
    if (enabled && this.smoothProgress >= 0.99) {
      this.targetProgress = 0;
      this.smoothProgress = 0;
    }
  }

  public isAutoPlaying() {
    return this.autoPlay;
  }

  public async startAsync() {
    if (this.disposed) return;
    this.onProgressLoad?.(20);
    const isMobile = typeof window !== "undefined" && window.innerWidth < 768;
    const maxAniso = Math.min(isMobile ? 2 : 4, this.renderer.capabilities.getMaxAnisotropy());

    // Stage 1 — Fast First-Frame Opening (Street + full road PBR + Citizen Josh & ALL 4 clips + Phone rig) -> instant Ch1+Ch2 readiness
    const [joshRig] = await Promise.all([
      loadMixamoActor("/story/assets/characters/citizen_josh.glb", 1.8),
      this.district.prebuildStage1Async(maxAniso),
    ]);
    if (this.disposed) {
      joshRig.dispose();
      return;
    }
    this.onProgressLoad?.(65);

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
    this.district.setShaderWarmup(true);
    this.district.setForceAllVisible(false);
    this.phoneRig.phoneGroup.visible = true;
    this.applySceneFrame(this.smoothProgress, 0, true);
    await this.renderer.compileAsync(this.scene, this.camera);
    if (this.disposed) return;

    this.renderer.initTexture(this.screens.phoneTexture);
    this.renderer.initTexture(this.screens.understandingTexture);
    this.renderer.initTexture(this.screens.monitorTexture);
    this.renderer.initTexture(this.screens.resolutionTexture);

    // Warm main-swapchain WebGLUniforms (`onFirstUse`) cleanly via 1x1 scissor without creating duplicate Linear RT shaders
    await new Promise<void>((r) => setTimeout(r, 60));
    if (this.disposed) return;
    this.renderer.setScissorTest(true);
    this.renderer.setScissor(0, 0, 1, 1);
    this.renderer.render(this.scene, this.camera);
    this.renderer.setScissorTest(false);
    if (this.disposed) return;

    this.district.setShaderWarmup(false);
    this.phoneRig.phoneGroup.visible = false;
    this.applySceneFrame(this.smoothProgress, 0, true);
    this.renderer.render(this.scene, this.camera);
    this.markSceneTexturesWarmed(this.scene);
    this.recordCompiledObjects(this.scene);

    this.onProgressLoad?.(100);
    this.lastNowMs = performance.now();
    if (typeof window !== "undefined") {
      (window as unknown as { __STORY_METRICS__?: Record<string, string | number | boolean> }).__STORY_METRICS__ = {
        ready: true,
        ch: 1,
        fin: false,
        fps: 60,
        frameMs: "16.6",
        calls: this.renderer.info.render.calls,
        tris: this.renderer.info.render.triangles,
        shot: this.lastShotLabel || "1A Evening Street Entrance",
        p: this.smoothProgress.toFixed(3),
      };
    }
    this.onReady?.();
    this.startLoop();

    // Stage 2 — Yield one frame so curtain opens cleanly, then hydrate & compile Ch3–Ch6 in tiny micro-slices
    requestAnimationFrame(() => {
      if (this.disposed) return;
      void this.loadStage2Async(maxAniso).catch((err) => {
        if (!this.disposed) {
          console.warn("[LivingCityDirector] Background stage-2 hydration warning:", err);
        }
      });
    });
  }

  private getObjectMaterialKeys(obj: THREE.Object3D): string[] {
    const m = (obj as THREE.Mesh).material;
    if (!m) return [];
    const mats = Array.isArray(m) ? m : [m];
    const isInst = (obj as THREE.InstancedMesh).isInstancedMesh ? 1 : 0;
    const isSkinned = (obj as THREE.SkinnedMesh).isSkinnedMesh ? 1 : 0;
    const recv = obj.receiveShadow ? 1 : 0;
    return mats.map((mat) => `${mat.uuid}:${recv}:${isInst}:${isSkinned}`);
  }

  private markSceneTexturesWarmed(rootObj: THREE.Object3D) {
    rootObj.traverse((obj) => {
      const m = (obj as THREE.Mesh).material;
      if (!m) return;
      const mats = Array.isArray(m) ? m : [m];
      for (const mat of mats) {
        const std = mat as THREE.MeshStandardMaterial;
        for (const t of [
          std.map,
          std.normalMap,
          std.roughnessMap,
          std.aoMap,
          std.bumpMap,
          std.emissiveMap,
        ]) {
          if (t) this.warmedTextures.add(t);
        }
      }
    });
  }

  private recordCompiledObjects(rootObj: THREE.Object3D) {
    rootObj.traverse((obj) => {
      const m = (obj as THREE.Mesh).material;
      if (!m) return;
      for (const key of this.getObjectMaterialKeys(obj)) {
        this.precompiledKeys.add(key);
      }
    });
  }

  private async warmGroupTexturesAsync(rootObjs: THREE.Object3D | THREE.Object3D[]) {
    const roots = Array.isArray(rootObjs) ? rootObjs : [rootObjs];
    const yieldFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    const toUpload: THREE.Texture[] = [];

    for (const rootObj of roots) {
      rootObj.traverse((obj) => {
        const m = (obj as THREE.Mesh).material;
        if (!m) return;
        const mats = Array.isArray(m) ? m : [m];
        for (const mat of mats) {
          const std = mat as THREE.MeshStandardMaterial;
          for (const t of [
            std.map,
            std.normalMap,
            std.roughnessMap,
            std.aoMap,
            std.bumpMap,
            std.emissiveMap,
          ]) {
            if (t && !this.warmedTextures.has(t)) {
              this.warmedTextures.add(t);
              toUpload.push(t);
            }
          }
        }
      });
    }

    for (let i = 0; i < toUpload.length; i++) {
      if (this.disposed) return;
      this.renderer.initTexture(toUpload[i]);
      if (i + 1 < toUpload.length) await yieldFrame();
    }
  }

  private async compileAndScissorSliceAsync(
    targets: THREE.Object3D[],
    options: {
      enableOffice?: boolean;
      enableDistrictWarmup?: boolean;
      revealOnComplete?: boolean;
      settleMs?: number;
    } = {}
  ) {
    if (this.disposed || targets.length === 0) return;
    const yieldFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

    const allRenderables: THREE.Object3D[] = [];
    const uncompiledReps: THREE.Object3D[] = [];

    for (const rootObj of targets) {
      rootObj.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (!(m.isMesh || (m as unknown as THREE.Points).isPoints || (m as unknown as THREE.Sprite).isSprite)) {
          return;
        }
        allRenderables.push(obj);
        const keys = this.getObjectMaterialKeys(obj);
        const needsCompile = keys.some((k) => !this.precompiledKeys.has(k));
        if (needsCompile) {
          for (const k of keys) this.precompiledKeys.add(k);
          uncompiledReps.push(obj);
        }
      });
    }

    if (uncompiledReps.length === 0) {
      if (options.revealOnComplete) {
        targets.forEach((t) => {
          t.visible = true;
        });
      }
      return;
    }

    // Compile 1 distinct shader per rAF, wait for ANGLE/D3D11 DXBC settle cleanly off-frame,
    // then invoke 1x1 scissor `onFirstUse` on 1 shader at a time with all un-warmed sibling nodes kept hidden!
    const batchSize = 1;
    const waitMs = options.settleMs ?? 175;

    for (let start = 0; start < uncompiledReps.length; start += batchSize) {
      if (this.disposed) return;
      const batch = uncompiledReps.slice(start, start + batchSize);

      for (let j = 0; j < batch.length; j++) {
        if (this.disposed) return;
        await this.renderer.compileAsync(batch[j], this.camera, this.scene);
        await yieldFrame();
      }
      if (this.disposed) return;

      if (waitMs > 0) {
        await new Promise<void>((resolve) => setTimeout(resolve, waitMs));
      }
      if (this.disposed) return;

      const remainingKeys = new Set<string>();
      for (let r = start + batchSize; r < uncompiledReps.length; r++) {
        for (const k of this.getObjectMaterialKeys(uncompiledReps[r])) {
          remainingKeys.add(k);
        }
      }

      const prevTargetVis = targets.map((t) => t.visible);
      const hiddenLater: Array<{ obj: THREE.Object3D; vis: boolean }> = [];
      const restoredCull: THREE.Object3D[] = [];

      targets.forEach((t) => {
        t.visible = true;
      });

      for (const obj of allRenderables) {
        const keys = this.getObjectMaterialKeys(obj);
        const usesPending = keys.some((k) => remainingKeys.has(k));
        if (usesPending) {
          hiddenLater.push({ obj, vis: obj.visible });
          obj.visible = false;
        } else if (obj.frustumCulled) {
          obj.frustumCulled = false;
          restoredCull.push(obj);
        }
      }

      if (options.enableDistrictWarmup) {
        this.district.setShaderWarmup(true);
        this.district.setForceAllVisible(true);
      }
      if (options.enableOffice) {
        this.officeRig.root.visible = true;
      }

      this.renderer.setScissorTest(true);
      this.renderer.setScissor(0, 0, 1, 1);
      this.renderer.render(this.scene, this.camera);
      this.renderer.setScissorTest(false);

      for (const obj of restoredCull) obj.frustumCulled = true;
      for (const entry of hiddenLater) entry.obj.visible = entry.vis;
      targets.forEach((t, idx) => {
        t.visible = prevTargetVis[idx];
      });
      this.district.setShaderWarmup(false);
      this.applySceneFrame(this.smoothProgress, this.simElapsed, true);

      if (start + batchSize < uncompiledReps.length) {
        await yieldFrame();
      }
    }

    if (options.revealOnComplete) {
      targets.forEach((t) => {
        t.visible = true;
      });
    }
  }

  private async loadStage2Async(maxAniso: number) {
    if (this.disposed) return;
    const yieldFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

    // Wave 1: Ch3 skyline cornices, trees & Ch5 road barriers (startHidden = true so `tick()` NEVER renders uncompiled nodes!)
    const criticalNodes = await this.district.prebuildStage2CriticalAsync(maxAniso, true);
    if (this.disposed) return;
    await this.warmGroupTexturesAsync(criticalNodes);
    await this.compileAndScissorSliceAsync(criticalNodes, { enableDistrictWarmup: true, revealOnComplete: true, settleMs: 155 });
    if (this.disposed) return;
    await yieldFrame();

    // Wave 2: Ch4 authority office + Leonard + laptop + clipboard
    await this.officeRig.loadOfficeAsync();
    if (this.disposed) return;
    const [laptopAsset, clipboardAsset] = await Promise.all([
      loadNormalizedEnvAsset("/story/assets/city/classic_laptop.glb", { targetHeightMeters: 0.26, maxAnisotropy: maxAniso, castShadow: false, simplifyPbr: true }),
      loadNormalizedEnvAsset("/story/assets/city/clipboard.glb", { targetHeightMeters: 0.025, maxAnisotropy: maxAniso, castShadow: false, simplifyPbr: true }),
    ]);
    if (this.disposed) return;

    laptopAsset.group.position.set(22.24, 4.76, -34.56);
    laptopAsset.group.rotation.y = 0.98;
    clipboardAsset.group.position.set(22.58, 4.76, -33.24);
    clipboardAsset.group.rotation.y = -0.32;
    this.officeRig.root.visible = false;
    this.officeRig.root.add(laptopAsset.group, clipboardAsset.group);

    await this.warmGroupTexturesAsync(this.officeRig.root);
    await this.compileAndScissorSliceAsync([this.officeRig.root], { enableOffice: true, settleMs: 155 });
    if (this.disposed) return;
    this.officeReady = true;
    await yieldFrame();

    // Wave 3A: Pedestrian Remy + clips (`visible = false` + `this.pedestrian = null` until completely warmed!)
    const remyRig = await loadMixamoActor("/story/assets/characters/pedestrian_remy.glb", 1.76);
    if (this.disposed) {
      remyRig.dispose();
      return;
    }
    await Promise.all([
      remyRig.loadClip("walk", "/story/assets/clips/walking.json", { stripRootMotion: true, loop: true }),
      remyRig.loadClip("walk_stop", "/story/assets/clips/walk_stop.json", { stripRootMotion: true, loop: false }),
    ]);
    if (this.disposed) {
      remyRig.dispose();
      return;
    }
    tuneHumanRealismMaterials(remyRig);
    remyRig.model.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = false;
    });
    const remySafety = attachSafetyGear(remyRig, "#facc15", "#ea580c") as unknown as {
      setGearVisible: (v: boolean) => void;
    };
    this.remyGear = remySafety;
    remyRig.root.position.set(4.55, 0.16, -2.0);
    remyRig.root.rotation.y = Math.PI;
    remyRig.root.visible = false;
    this.scene.add(remyRig.root);

    await this.warmGroupTexturesAsync(remyRig.root);
    await this.compileAndScissorSliceAsync([remyRig.root], { settleMs: 155 });
    if (this.disposed) {
      remyRig.dispose();
      return;
    }
    this.pedestrian = remyRig;
    await yieldFrame();

    // Wave 3B: Ch5 crew supervisor Leonard + idle clip (`visible = false` + `this.repairWorker = null` until completely warmed!)
    const crewRig = await loadMixamoActor("/story/assets/characters/authority_leonard.glb", 1.78);
    if (this.disposed) {
      crewRig.dispose();
      return;
    }
    await crewRig.loadClip("idle", "/story/assets/clips/idle.json", { stripRootMotion: true, loop: false });
    if (this.disposed) {
      crewRig.dispose();
      return;
    }
    tuneHumanRealismMaterials(crewRig);
    crewRig.model.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = false;
    });
    const crewSafety = attachSafetyGear(crewRig, "#ffffff", "#f59e0b") as unknown as {
      setGearVisible: (v: boolean) => void;
    };
    crewSafety.setGearVisible(true);
    crewRig.root.position.set(-0.22, 0.0, 2.08);
    crewRig.root.rotation.y = -2.42;
    crewRig.root.visible = false;
    this.scene.add(crewRig.root);

    await this.warmGroupTexturesAsync(crewRig.root);
    await this.compileAndScissorSliceAsync([crewRig.root], { settleMs: 155 });
    if (this.disposed) {
      crewRig.dispose();
      return;
    }
    this.repairWorker = crewRig;
    await yieldFrame();

    // Wave 4: Secondary neighborhood props interleaved in 3 micro-waves (`visible = false` until each wave finishes!)
    await this.district.prebuildStage2WavesAsync(maxAniso, async (waveNodes) => {
      if (this.disposed) return;
      await this.warmGroupTexturesAsync(waveNodes);
      await this.compileAndScissorSliceAsync(waveNodes, { enableDistrictWarmup: true, revealOnComplete: true, settleMs: 155 });
    });
    if (this.disposed) return;

    this.applySceneFrame(this.smoothProgress, this.simElapsed, true);
    if (typeof window !== "undefined") {
      (window as unknown as { __STORY_STAGE2_DONE__?: boolean }).__STORY_STAGE2_DONE__ = true;
    }
  }

  private getActiveDpr() {
    const raw = window.devicePixelRatio || 1;
    const isMobile = typeof window !== "undefined" && window.innerWidth < 768;
    if (this.qualityTier === "low") return Math.min(raw, 0.72);
    if (this.qualityTier === "medium") return Math.min(raw, isMobile ? 0.95 : 1.05);
    return Math.min(raw, isMobile ? 1.0 : 1.25);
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
      const rawDt = Math.max(0.0001, (nowMs - this.lastNowMs) * 0.001);
      const dt = Math.min(0.05, rawDt);
      this.lastNowMs = nowMs;
      this.simElapsed += dt;

      // Measure REAL wall-clock frame time (never clamped dt) so sluggish/software GPUs downgrade immediately
      const ms = Math.min(1200, rawDt * 1000);
      this.emaMs = this.emaMs * 0.84 + ms * 0.16;
      this.frameCounter++;
      if (this.frameCounter === 2 || this.frameCounter === 5 || this.frameCounter % 16 === 0) {
        this.checkQualityGovernor();
      }

      if (this.autoPlay) {
        this.targetProgress = Math.min(1, this.targetProgress + dt / 42.0);
        this.smoothProgress = this.targetProgress;
        this.onAutoProgress?.(this.smoothProgress);
        if (this.targetProgress >= 1) this.autoPlay = false;
      } else {
        const followDt = Math.min(0.25, rawDt);
        const follow = this.reducedMotion ? 1 : 1 - Math.exp(-13.5 * followDt);
        this.smoothProgress += (this.targetProgress - this.smoothProgress) * follow;
      }

      const followChanged = Math.abs(this.targetProgress - this.smoothProgress) > 0.00012;
      if (this.autoPlay || followChanged) {
        this.lastActiveScrollMs = nowMs;
      }

      const shotLabel = this.applySceneFrame(this.smoothProgress, this.simElapsed, false);
      const isScrollingNow = this.autoPlay || followChanged || nowMs - this.lastActiveScrollMs < 240;
      const settledFinale = this.lastFinale && !isScrollingNow;

      if (!settledFinale && (isScrollingNow || nowMs - this.lastIdleRenderMs >= 28)) {
        this.lastIdleRenderMs = nowMs;
        if (
          this.renderer.shadowMap.enabled &&
          (this.smoothProgress < 0.51 || this.smoothProgress > 0.66) &&
          Math.abs(this.smoothProgress - this.lastShadowUpdateP) > 0.025
        ) {
          this.renderer.shadowMap.needsUpdate = true;
          this.lastShadowUpdateP = this.smoothProgress;
        }
        this.renderer.render(this.scene, this.camera);
      }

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
          ready: true,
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
    if (this.emaMs > 80 && this.qualityTier !== "low") {
      this.qualityTier = "low";
      this.renderer.shadowMap.enabled = false;
      this.renderer.setPixelRatio(this.getActiveDpr());
    } else if (this.emaMs > 28 && this.qualityTier === "high") {
      this.qualityTier = "medium";
      this.renderer.setPixelRatio(this.getActiveDpr());
    } else if (this.emaMs > 38 && this.qualityTier === "medium") {
      this.qualityTier = "low";
      this.renderer.shadowMap.enabled = false;
      this.renderer.setPixelRatio(this.getActiveDpr());
    }
  }

  private applySceneFrame(p: number, elapsed: number, forcePoseUpdate = false): string {
    const clampedP = clamp01(p);
    const poseDirty = forcePoseUpdate || Math.abs(clampedP - this.lastPoseP) > 0.0001;
    const morningT = smoothstep(0.68, 0.85, clampedP);
    const interiorT = smoothstep(0.47, 0.54, clampedP) * (1 - smoothstep(0.65, 0.71, clampedP));

    this.district.updateAtmosphereAndTraffic(clampedP, morningT, elapsed);

    if (!poseDirty) {
      return this.lastShotLabel || "1A Evening Street Entrance";
    }
    this.lastPoseP = clampedP;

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
    this.hemiLight.intensity = THREE.MathUtils.lerp(1.05, 1.32, morningT);

    this.sunLight.color.copy(this.duskKeyColor).lerp(this.dawnKeyColor, morningT);
    this.sunLight.intensity = THREE.MathUtils.lerp(2.05, 2.75, morningT);
    this.sunLight.position.set(
      THREE.MathUtils.lerp(16, 18, morningT),
      THREE.MathUtils.lerp(22, 24, morningT),
      THREE.MathUtils.lerp(18, 12, morningT)
    );

    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(1.06, 1.15, morningT);

    const showOffice = this.officeReady && clampedP >= 0.45 && clampedP <= 0.72;
    this.officeRig.root.visible = showOffice;
    const scene04T = clamp01((clampedP - 0.5) / 0.17);
    this.officeRig.update(scene04T, showOffice ? Math.max(0.25, interiorT) : 0, elapsed);
    if (showOffice && interiorT > 0.05) {
      this.screens.updateMonitorScroll(scene04T);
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

      this.citizen.root.visible = citizenInFrame;
      this.district.citizenContactShadow.visible = citizenInFrame;
      this.citizen.root.position.set(-4.35, 0.16, activeZ);
      this.district.citizenContactShadow.position.set(-4.35, 0.166, activeZ);

      const s1Yaw = THREE.MathUtils.lerp(Math.PI, 1.918, smoothstep(0.105, 0.155, clampedP));
      const morningYaw = THREE.MathUtils.lerp(1.918, Math.PI, smoothstep(0.925, 0.955, clampedP));
      this.citizen.root.rotation.y = clampedP < 0.925 ? s1Yaw : morningYaw;

      const phoneHoldCh2 =
        smoothstep(0.165, 0.22, clampedP) * (1 - smoothstep(0.335, 0.375, clampedP));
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
        smoothstep(0.115, 0.145, clampedP) * (1 - smoothstep(0.175, 0.21, clampedP)) * 0.78;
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

      // Calm steady texting hold window (`1.35 -> 1.72s`) without jittery arm swings
      let textingTime = 1.38;
      if (clampedP < 0.5) {
        if (clampedP <= 0.225) {
          textingTime = smoothstep(0.165, 0.225, clampedP) * 1.35;
        } else if (clampedP <= 0.335) {
          textingTime = 1.35 + ((clampedP - 0.225) / 0.11) * 0.42;
        } else {
          textingTime = (1 - smoothstep(0.335, 0.375, clampedP)) * 1.77;
        }
      } else {
        if (clampedP <= 0.865) {
          textingTime = smoothstep(0.83, 0.865, clampedP) * 1.35;
        } else if (clampedP <= 0.905) {
          textingTime = 1.35 + ((clampedP - 0.865) / 0.04) * 0.32;
        } else {
          textingTime = (1 - smoothstep(0.905, 0.938, clampedP)) * 1.67;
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
          looking_down: 0.72,
          texting: textingTime,
          walk_stop: walkStopTime,
        }
      );

      if (this.phoneRig) {
        if (phoneHoldCh2 > 0.05) {
          const uploadProgress = clamp01((clampedP - 0.19) / 0.115);
          const wave = smoothstep(0.185, 0.22, clampedP) * (1 - smoothstep(0.25, 0.285, clampedP));
          const tapProgress = smoothstep(0.245, 0.295, clampedP);
          this.screens.updatePhoneMode("voice", uploadProgress, wave, tapProgress);
          this.phoneRig.update(phoneHoldCh2, wave, tapProgress);
        } else if (phoneHoldCh6 > 0.05) {
          const toastW = smoothstep(0.84, 0.875, clampedP) * (1 - smoothstep(0.905, 0.94, clampedP));
          this.screens.updatePhoneMode("resolved", toastW, toastW, 0);
          this.phoneRig.update(phoneHoldCh6, toastW, 0);
        } else {
          this.phoneRig.update(0, 0, 0);
        }
      }
    }

    // Pedestrian / Scene 05 Municipal Repair Crew (`Remy` + `Worker 2`): calm grounded inspection beside JCB & cones
    const inWorkzone = clampedP >= 0.665 && clampedP <= 0.855;
    if (this.remyGear) {
      this.remyGear.setGearVisible(inWorkzone);
    }
    if (this.repairWorker) {
      this.repairWorker.root.visible = inWorkzone;
      if (inWorkzone) {
        this.repairWorker.root.position.set(-0.22, 0.0, 2.08);
        this.repairWorker.root.rotation.y = -2.42;
        this.repairWorker.blendWeights({ idle: 1 }, { idle: 0.4 + smoothstep(0.68, 0.82, clampedP) * 0.5 });
      }
    }
    if (this.pedestrian) {
      const pedVisibleNow = clampedP < 0.89 && !(clampedP >= 0.525 && clampedP <= 0.66);
      this.pedestrian.root.visible = pedVisibleNow;
      const strideDur = 1.4;
      const cycleDist = 1.501;
      if (clampedP < 0.56) {
        // East sidewalk stroll driven cleanly by scroll (zero sudden elapsed teleportation)
        const travel = clampedP * 22.0;
        this.pedestrian.root.position.set(4.55, 0.16, -2.0 - travel);
        this.pedestrian.root.rotation.y = Math.PI;
        this.pedestrian.blendWeights(
          { walk: 1, walk_stop: 0 },
          { walk: ((travel / cycleDist) * strideDur) % strideDur }
        );
      } else if (clampedP <= 0.815) {
        // Worker 1 positioned cleanly behind front-left barriers facing JCB backhoe & asphalt patch (clear of bucket!)
        this.pedestrian.root.position.set(-2.72, 0.0, 1.65);
        this.pedestrian.root.rotation.y = 2.05;
        this.pedestrian.blendWeights(
          { walk: 0, walk_stop: 1 },
          { walk_stop: 1.667 }
        );
      } else {
        // Smooth exit walk north along street (`0.815 -> 0.88`) so forward & backward scroll never pop
        const exitTurn = smoothstep(0.815, 0.835, clampedP);
        const exitDist = smoothstep(0.822, 0.878, clampedP) * 7.5;
        this.pedestrian.root.position.set(-2.72 - smoothstep(0.822, 0.85, clampedP) * 0.8, 0.0, 1.65 - exitDist);
        this.pedestrian.root.rotation.y = THREE.MathUtils.lerp(2.05, Math.PI, exitTurn);
        this.pedestrian.blendWeights(
          { walk: exitDist > 0.05 ? 1 : 0, walk_stop: exitDist > 0.05 ? 0 : 1 },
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

  public prepareExit() {
    this.disposed = true;
    this.autoPlay = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.renderer.setAnimationLoop(null);
    this.renderer.domElement.style.display = "none";
  }

  public dispose() {
    this.prepareExit();
    window.removeEventListener("resize", this.handleResize);
    this.renderer.domElement.removeEventListener("webglcontextlost", this.handleContextLost);
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
    if (typeof window !== "undefined") {
      (window as unknown as { __STORY_STAGE2_DONE__?: boolean }).__STORY_STAGE2_DONE__ = false;
    }
    // Chunk WebGL teardown comfortably after Home route commits so navigation back is instantaneous
    setTimeout(() => {
      this.phoneRig?.dispose();
      this.citizen?.dispose();
      this.pedestrian?.dispose();
      this.repairWorker?.dispose();
      requestAnimationFrame(() => {
        this.district.dispose();
        this.officeRig.dispose();
        this.screens.dispose();
        this.renderer.dispose();
      });
    }, 650);
  }
}
