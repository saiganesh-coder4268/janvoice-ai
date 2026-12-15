import * as THREE from "three";
import { StoryPerfTracker } from "@/lib/perf/storyPerfTracker";
import {
  createWasteTextureBundle,
  warmWasteSurfaceMapsAsync,
  WasteTextureBundle,
} from "./wasteTextures";
import {
  createEarthAndStreetTextures,
  warmEarthAndStreetTexturesAsync,
  EarthAndStreetTextures,
} from "./earthAndStreetTextures";
import { createStreetDiorama, StreetDioramaRig } from "./streetDioramaBuilder";
import { createEarthAndCloudsRig, EarthAndCloudsRig } from "./earthAndCloudsBuilder";
import {
  createBentCardboardGeometry,
  createCrumpledPaperWadGeometry,
  createCrushedCanGeometry,
  createDentedBottleGeometry,
  createFoldedPaperGeometry,
  createFoilPouchGeometry,
  createPaperCupGeometry,
  createPlasticBottleGeometry,
  mulberry32,
} from "./wasteGeometries";

interface WasteActor {
  group: THREE.Group;
  materials: THREE.Material[];
  baseOpacities: number[];
  baseColors: THREE.Color[];
  baseMetalnesses: number[];
  earthTint: THREE.Color;
  startPos: THREE.Vector3;
  startRot: THREE.Euler;
  spherePos: THREE.Vector3;
  surfacePos: THREE.Vector3;
  sphereRot: THREE.Euler;
  tangentQuat: THREE.Quaternion;
  liftDelay: number;
  arcSide: number;
  baseScale: number;
}

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(e0: number, e1: number, x: number) {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

/**
 * Unified 5-Stage WebGL Experience:
 * 1. Miniature illustrated urban street with scattered realistic 3D waste
 * 2. Convergence into an irregular interconnected spherical waste mass
 * 3. Multi-axis rotation & smooth transformation into 3D Mother Earth
 * 4. Two soft naturally animated clouds orbiting around Mother Earth
 * 5. Smooth dissolve into reorganization particles & central quote as street fades away
 */
export class CivicRenewalScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;

  private wasteTextures: WasteTextureBundle | null = null;
  private worldTextures: EarthAndStreetTextures | null = null;
  private streetDiorama: StreetDioramaRig | null = null;
  private earthRig: EarthAndCloudsRig | null = null;
  private initialized = false;
  private pendingDark: boolean;

  private assemblyPivot: THREE.Group;
  private wasteActors: WasteActor[] = [];

  private shadowPlaneMat: THREE.ShadowMaterial;
  private keyLight: THREE.DirectionalLight;
  private fillLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;

  private targetProgress = 0;
  private smoothProgress = 0;
  private pointerX = 0;
  private pointerY = 0;
  private smoothPointerX = 0;
  private smoothPointerY = 0;

  private rafId: number | null = null;
  private clock = new THREE.Clock();
  private disposed = false;
  private isVisible = true;
  private onProgressSync?: (p: number) => void;
  private lastSyncedProgress = -1;
  private lastShadowProgress = -1;
  private activeDpr = 1;
  private slowFrameCount = 0;
  private lastRafTime = 0;
  private perf = new StoryPerfTracker("band4");
  private resizeObserver: ResizeObserver | null = null;
  private lastCssWidth = 0;
  private lastCssHeight = 0;

  private disposables: Array<{ dispose: () => void }> = [];

  constructor(
    container: HTMLElement,
    initialDark: boolean,
    onProgressSync?: (p: number) => void
  ) {
    this.container = container;
    this.pendingDark = initialDark;
    this.onProgressSync = onProgressSync;

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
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
    this.activeDpr = isSoftwareGl ? 0.72 : Math.min(window.devicePixelRatio || 1, 1.4);
    this.renderer.setPixelRatio(this.activeDpr);
    this.lastCssWidth = Math.round(width);
    this.lastCssHeight = Math.round(height);
    this.renderer.setSize(this.lastCssWidth, this.lastCssHeight, false);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = !isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.renderer.domElement.style.opacity = "0";
    this.renderer.domElement.style.transition = "opacity 200ms ease-out";
    this.renderer.domElement.addEventListener("webglcontextlost", this.handleContextLost, false);
    this.renderer.domElement.addEventListener("webglcontextrestored", this.handleContextRestored, false);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(initialDark ? "#0f0f0f" : "#ffffff", 7.8, 17.5);

    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 60);
    this.camera.position.set(0, 2.55, 7.85);
    this.camera.lookAt(0, 0.72, -0.4);

    this.fillLight = new THREE.HemisphereLight("#f8fafc", "#5b6470", initialDark ? 0.92 : 0.78);
    this.scene.add(this.fillLight);

    this.keyLight = new THREE.DirectionalLight("#fffaf0", initialDark ? 2.15 : 1.95);
    this.keyLight.position.set(5.2, 8.6, 5.8);
    this.keyLight.castShadow = !isSoftwareGl;
    this.keyLight.shadow.mapSize.set(512, 512);
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 26;
    this.keyLight.shadow.camera.left = -6.5;
    this.keyLight.shadow.camera.right = 6.5;
    this.keyLight.shadow.camera.top = 6.5;
    this.keyLight.shadow.camera.bottom = -6.5;
    this.keyLight.shadow.bias = -0.0005;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight("#b8d7f5", 0.95);
    this.rimLight.position.set(-5.4, 4.2, -4.6);
    this.scene.add(this.rimLight);

    // Crisp architectural specular fill replaces heavy PMREM cubemap shaders while preserving metallic/Earth highlights
    const specularFillLight = new THREE.DirectionalLight("#e6f2ff", 0.62);
    specularFillLight.position.set(-3.8, 6.2, 5.4);
    this.scene.add(specularFillLight);

    // Subtle ground contact shadow layer aligned cleanly at road height
    const shadowGeo = new THREE.PlaneGeometry(24, 24);
    this.shadowPlaneMat = new THREE.ShadowMaterial({
      opacity: initialDark ? 0.34 : 0.16,
    });
    const shadowPlane = new THREE.Mesh(shadowGeo, this.shadowPlaneMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.004;
    shadowPlane.receiveShadow = true;
    this.scene.add(shadowPlane);
    this.disposables.push(shadowGeo, this.shadowPlaneMat);

    // Pivot for interconnected spherical waste mass + multi-axis rotation
    this.assemblyPivot = new THREE.Group();
    this.assemblyPivot.position.set(0, 1.78, 0);
    this.scene.add(this.assemblyPivot);

    this.bindEvents();
  }

  /**
   * Builds high-res diorama + waste + Earth assets and pre-warms ALL shaders and GPU uniforms
   * ahead of viewport entry so scrolling through Band 4 runs with zero compilation stalls.
   */
  public async initAsync() {
    if (this.disposed) return;

    await Promise.all([warmWasteSurfaceMapsAsync(), warmEarthAndStreetTexturesAsync()]);
    if (this.disposed) return;

    this.wasteTextures = createWasteTextureBundle();
    this.worldTextures = createEarthAndStreetTextures();
    this.streetDiorama = createStreetDiorama(this.worldTextures, this.pendingDark);
    this.scene.add(this.streetDiorama.group);

    this.earthRig = createEarthAndCloudsRig(this.worldTextures);
    this.scene.add(this.earthRig.earthGroup);
    this.earthRig.clouds.forEach((c) => this.scene.add(c.group));
    this.scene.add(this.earthRig.dissolvePoints);

    this.buildScatteredWasteActors();

    this.initialized = true;
    this.setDarkTheme(this.pendingDark);

    // Make ALL stages visible briefly so compileAsync prepares GPU shaders asynchronously in the worker thread
    this.earthRig.earthGroup.visible = true;
    this.earthRig.dissolvePoints.visible = true;
    this.earthRig.clouds.forEach((c) => {
      c.group.visible = true;
    });
    for (let i = 0; i < this.wasteActors.length; i++) {
      this.wasteActors[i].group.visible = true;
    }

    try {
      await this.renderer.compileAsync(this.scene, this.camera);
    } catch {}
    if (this.disposed) return;

    // Brief yield lets ANGLE D3D11 worker finalize before populating WebGLUniforms (`onFirstUse`)
    // directly on the main swapchain (1x1 scissor, NOT an offscreen RenderTarget which compiles duplicate non-ACES shaders!)
    await new Promise<void>((r) => setTimeout(r, 165));
    if (this.disposed) return;

    const restoredCull: THREE.Object3D[] = [];
    this.scene.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if ((m.isMesh || (m as unknown as THREE.Points).isPoints || (m as unknown as THREE.Sprite).isSprite) && m.frustumCulled) {
        m.frustumCulled = false;
        restoredCull.push(m);
      }
    });
    this.renderer.setScissorTest(true);
    this.renderer.setScissor(0, 0, 1, 1);
    this.renderer.render(this.scene, this.camera);
    this.renderer.setScissorTest(false);
    for (const m of restoredCull) m.frustumCulled = true;
    if (this.disposed) return;

    // Reset to exact current scroll state and paint live main canvas cleanly
    this.smoothProgress = this.targetProgress;
    this.updateFrame(0, 0.016);
    if (this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.renderer.render(this.scene, this.camera);
    this.renderer.domElement.style.opacity = "1";
    this.perf.markBaseline(
      this.renderer.info.programs?.length ?? 0,
      this.renderer.info.memory.textures,
      this.renderer.info.memory.geometries
    );

    this.clock.start();
    this.lastRafTime = performance.now();
    if (this.isVisible && this.rafId === null) {
      this.rafId = requestAnimationFrame(this.animate);
    }
  }

  public setDarkTheme(isDark: boolean) {
    this.pendingDark = isDark;
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.set(isDark ? "#0f0f0f" : "#ffffff");
    }
    this.shadowPlaneMat.opacity = isDark ? 0.34 : 0.16;
    this.fillLight.intensity = isDark ? 0.92 : 0.78;
    this.keyLight.intensity = isDark ? 2.15 : 1.95;
    this.streetDiorama?.setTheme(isDark);
  }

  private cloneMaterialWithFade(mat: THREE.Material, baseOpacity = 1) {
    const cloned = mat.clone();
    cloned.transparent = true;
    const baseColor =
      "color" in cloned && cloned.color instanceof THREE.Color
        ? cloned.color.clone()
        : new THREE.Color("#ffffff");
    const baseMetalness =
      "metalness" in cloned && typeof cloned.metalness === "number" ? cloned.metalness : 0.05;
    return { mat: cloned, baseOpacity, baseColor, baseMetalness };
  }

  private buildScatteredWasteActors() {
    const wt = this.wasteTextures;
    if (!wt) return;
    const rand = mulberry32(2026);

    const bottleGeo = createPlasticBottleGeometry();
    const dentedBottleGeo = createDentedBottleGeometry(2.1);
    const bottleCapGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.032, 16);
    const bottleLabelGeo = new THREE.CylinderGeometry(0.094, 0.094, 0.105, 22, 1, true);
    const canGeos = [createCrushedCanGeometry(1.4), createCrushedCanGeometry(3.8), createCrushedCanGeometry(5.1)];
    const paperSheetGeos = [createFoldedPaperGeometry(0.56, 0.42, 5), createFoldedPaperGeometry(0.46, 0.52, 17)];
    const paperWadGeos = [createCrumpledPaperWadGeometry(0.18, 9), createCrumpledPaperWadGeometry(0.21, 21)];
    const cardboardGeos = [
      createBentCardboardGeometry(0.62, 0.42, 0.024, 2),
      createBentCardboardGeometry(0.5, 0.52, 0.022, 5),
    ];
    const cupGeo = createPaperCupGeometry();
    const cupLidGeo = new THREE.CylinderGeometry(0.102, 0.108, 0.028, 22);
    const foilGeos = [createFoilPouchGeometry(0.32, 0.42, 6), createFoilPouchGeometry(0.27, 0.36, 14)];

    this.disposables.push(
      bottleGeo,
      dentedBottleGeo,
      bottleCapGeo,
      bottleLabelGeo,
      ...canGeos,
      ...paperSheetGeos,
      ...paperWadGeos,
      ...cardboardGeos,
      cupGeo,
      cupLidGeo,
      ...foilGeos
    );

    const baseBottleMat = new THREE.MeshStandardMaterial({
      color: "#d4e8f4",
      roughness: 0.14,
      metalness: 0.08,
      transparent: true,
      opacity: 0.68,
      envMapIntensity: 1.65,
    });
    const baseCapMat = new THREE.MeshStandardMaterial({ color: "#1d5b8f", roughness: 0.36 });
    const baseLabelMat = new THREE.MeshStandardMaterial({
      map: wt.bottleLabelMap,
      roughness: 0.42,
      side: THREE.DoubleSide,
    });
    const baseCanMats = wt.canMaps.map(
      (map) =>
        new THREE.MeshStandardMaterial({
          map,
          roughnessMap: wt.canRoughness,
          roughness: 0.28,
          metalness: 0.9,
          envMapIntensity: 1.6,
        })
    );
    const baseNewsMat = new THREE.MeshStandardMaterial({
      map: wt.newsprintMap,
      bumpMap: wt.newsprintBump,
      bumpScale: 0.015,
      roughness: 0.92,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const baseKraftMat = new THREE.MeshStandardMaterial({
      map: wt.kraftMap,
      bumpMap: wt.kraftBump,
      bumpScale: 0.022,
      roughness: 0.88,
      metalness: 0.02,
    });
    const baseCupMat = new THREE.MeshStandardMaterial({
      map: wt.cupSleeveMap,
      roughness: 0.78,
      metalness: 0.03,
      side: THREE.DoubleSide,
    });
    const baseLidMat = new THREE.MeshStandardMaterial({ color: "#f3f1ec", roughness: 0.32 });
    const baseFoilMat = new THREE.MeshStandardMaterial({
      map: wt.foilMap,
      roughness: 0.26,
      metalness: 0.82,
      envMapIntensity: 1.5,
    });

    this.disposables.push(
      baseBottleMat,
      baseCapMat,
      baseLabelMat,
      ...baseCanMats,
      baseNewsMat,
      baseKraftMat,
      baseCupMat,
      baseLidMat,
      baseFoilMat
    );

    const count = 22;
    const kinds = [
      "bottle",
      "can",
      "cardboard",
      "paperSheet",
      "cup",
      "foil",
      "bottleDented",
      "paperWad",
      "can",
      "cardboard",
      "paperSheet",
      "bottle",
      "foil",
      "can",
      "paperWad",
      "cup",
      "cardboard",
      "bottleDented",
      "can",
      "paperSheet",
      "cardboard",
      "foil",
      "can",
      "paperWad",
      "bottle",
      "cup",
      "cardboard",
      "paperSheet",
      "bottleDented",
      "can",
      "paperWad",
      "foil",
      "paperSheet",
      "bottle",
    ];

    for (let i = 0; i < count; i++) {
      const kind = kinds[i % kinds.length];
      const actorGroup = new THREE.Group();
      const materials: THREE.Material[] = [];
      const baseOpacities: number[] = [];
      const baseColors: THREE.Color[] = [];
      const baseMetalnesses: number[] = [];

      const reg = (m: THREE.Material, op = 1) => {
        const res = this.cloneMaterialWithFade(m, op);
        materials.push(res.mat);
        baseOpacities.push(res.baseOpacity);
        baseColors.push(res.baseColor);
        baseMetalnesses.push(res.baseMetalness);
        this.disposables.push(res.mat);
        return res.mat;
      };

      if (kind === "bottle" || kind === "bottleDented") {
        const bMat = reg(baseBottleMat, 0.64);
        const cMat = reg(baseCapMat, 1);
        const lMat = reg(baseLabelMat, 1);
        const body = new THREE.Mesh(kind === "bottle" ? bottleGeo : dentedBottleGeo, bMat);
        body.castShadow = i % 2 === 0;
        const cap = new THREE.Mesh(bottleCapGeo, cMat);
        cap.position.y = 0.51;
        const lbl = new THREE.Mesh(bottleLabelGeo, lMat);
        lbl.position.y = 0.22;
        actorGroup.add(body, cap, lbl);
      } else if (kind === "can") {
        const canMat = reg(baseCanMats[i % baseCanMats.length], 1);
        const mesh = new THREE.Mesh(canGeos[i % canGeos.length], canMat);
        mesh.castShadow = i % 2 === 0;
        actorGroup.add(mesh);
      } else if (kind === "cardboard") {
        const kMat = reg(baseKraftMat, 1);
        const mesh = new THREE.Mesh(cardboardGeos[i % cardboardGeos.length], kMat);
        mesh.castShadow = i % 2 === 0;
        actorGroup.add(mesh);
      } else if (kind === "paperSheet") {
        const pMat = reg(baseNewsMat, 1);
        const mesh = new THREE.Mesh(paperSheetGeos[i % paperSheetGeos.length], pMat);
        actorGroup.add(mesh);
      } else if (kind === "paperWad") {
        const pMat = reg(baseNewsMat, 1);
        const mesh = new THREE.Mesh(paperWadGeos[i % paperWadGeos.length], pMat);
        actorGroup.add(mesh);
      } else if (kind === "cup") {
        const cupMat = reg(baseCupMat, 1);
        const lidMat = reg(baseLidMat, 1);
        const cup = new THREE.Mesh(cupGeo, cupMat);
        const lid = new THREE.Mesh(cupLidGeo, lidMat);
        lid.position.y = 0.312;
        actorGroup.add(cup, lid);
      } else {
        const fMat = reg(baseFoilMat, 1);
        const mesh = new THREE.Mesh(foilGeos[i % foilGeos.length], fMat);
        actorGroup.add(mesh);
      }

      const baseScale = 0.8 + rand() * 0.36;
      actorGroup.scale.setScalar(baseScale);

      // Scatter onto road, gutter, and raised sidewalks (between x = ±2.8, z = -3.8..+4.2)
      const onSidewalk = i % 5 === 0;
      const sx = onSidewalk
        ? (i % 2 === 0 ? -1 : 1) * (2.35 + rand() * 0.55)
        : (rand() - 0.5) * 3.7;
      const sz = lerp(-3.6, 3.8, rand());
      const sy = (onSidewalk ? 0.12 : 0.01) + (kind === "paperSheet" || kind === "foil" ? 0.05 : 0.08);

      const startPos = new THREE.Vector3(sx, sy, sz);
      const startRot = new THREE.Euler(
        kind === "paperSheet"
          ? -Math.PI / 2 + (rand() - 0.5) * 0.25
          : kind.includes("bottle") || kind === "can" || kind === "cup"
          ? Math.PI / 2 + (rand() - 0.5) * 0.25
          : (rand() - 0.5) * 0.3,
        rand() * Math.PI * 2,
        (rand() - 0.5) * 0.4
      );

      // Irregular interconnected waste mass (0.48..1.04) coalescing smoothly onto Earth's 1.18 crust
      const phi = Math.acos(1 - (2 * (i + 0.5)) / count);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const unitDir = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta),
        Math.cos(phi) * 0.96,
        Math.sin(phi) * Math.sin(theta)
      ).normalize();
      const irregularR = (i % 4 === 0 ? 0.34 : 0.68) + rand() * 0.36;
      const spherePos = unitDir.clone().multiplyScalar(irregularR);
      const surfacePos = unitDir.clone().multiplyScalar(1.182);

      // Tangent quaternion aligns each flattened waste piece smoothly along Earth's outer sphere normal
      const tangentQuat = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        unitDir
      );

      // Assign continuous Earth biome palette (emerald forests, olive savanna, warm highlands, sapphire seas)
      const biomeSelector = Math.sin(theta * 1.9 + phi * 2.2) + Math.cos(phi * 3.1) * 0.45;
      const earthTint = new THREE.Color(
        biomeSelector > 0.32
          ? "#2d6f40"
          : biomeSelector > -0.05
          ? "#53864b"
          : biomeSelector > -0.3
          ? "#8e7b4b"
          : "#1b558b"
      );

      // Align object obliquely around the interconnected waste sphere prior to morphing
      const sphereRot = new THREE.Euler(
        phi + (rand() - 0.5) * 0.9,
        theta + (rand() - 0.5) * 1.1,
        (rand() - 0.5) * 1.2
      );

      actorGroup.position.copy(startPos);
      actorGroup.rotation.copy(startRot);
      this.assemblyPivot.add(actorGroup);

      this.wasteActors.push({
        group: actorGroup,
        materials,
        baseOpacities,
        baseColors,
        baseMetalnesses,
        earthTint,
        startPos,
        startRot,
        spherePos,
        surfacePos,
        sphereRot,
        tangentQuat,
        liftDelay: rand() * 0.14,
        arcSide: (rand() > 0.5 ? 1 : -1) * (0.4 + rand() * 0.45),
        baseScale,
      });
    }
  }

  private bindEvents() {
    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }
    window.addEventListener("pointermove", this.handlePointerMove, { passive: true });
  }

  private handleContextLost = (ev: Event) => {
    ev.preventDefault();
    this.perf.logEvent("contextLost", 1, this.smoothProgress, "webglcontextlost");
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  };

  private handleContextRestored = () => {
    if (this.disposed) return;
    this.perf.logEvent("contextRestored", 1, this.smoothProgress, "webglcontextrestored");
    this.updateFrame(this.simElapsed, 0.016);
    this.renderer.render(this.scene, this.camera);
    if (this.isVisible && this.rafId === null) {
      this.lastRafTime = performance.now();
      this.clock.getDelta();
      this.rafId = requestAnimationFrame(this.animate);
    }
  };

  private handleResize = () => {
    if (this.disposed) return;
    const width = Math.round(Math.max(this.container.clientWidth, 1));
    const height = Math.round(Math.max(this.container.clientHeight, 1));
    if (width === this.lastCssWidth && height === this.lastCssHeight) {
      return;
    }
    this.lastCssWidth = width;
    this.lastCssHeight = height;
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.activeDpr);
    this.renderer.setSize(width, height, false);
    if (this.initialized) {
      this.updateFrame(this.simElapsed, 0.016);
      this.renderer.render(this.scene, this.camera);
    }
    this.perf.logEvent("resize", 1, this.smoothProgress, `${width}x${height}`);
  };

  private handlePointerMove = (e: PointerEvent) => {
    this.pointerX = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
    this.pointerY = (e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1;
    if (this.initialized && this.isVisible && this.rafId === null && !this.disposed) {
      this.lastRafTime = performance.now();
      this.clock.getDelta();
      this.rafId = requestAnimationFrame(this.animate);
    }
  };

  public setTargetProgress(p: number) {
    this.targetProgress = clamp01(p);
    if (this.initialized && this.isVisible && this.rafId === null && !this.disposed) {
      this.lastRafTime = performance.now();
      this.clock.getDelta();
      this.rafId = requestAnimationFrame(this.animate);
    }
  }

  public setVisible(visible: boolean) {
    this.isVisible = visible;
    if (!visible && this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
      return;
    }
    if (this.initialized && visible && this.rafId === null && !this.disposed) {
      this.lastRafTime = performance.now();
      this.clock.getDelta();
      this.rafId = requestAnimationFrame(this.animate);
    }
  }

  private simElapsed = 0;
  private tmpQuatStart = new THREE.Quaternion();
  private tmpQuatSphere = new THREE.Quaternion();
  private tmpEuler = new THREE.Euler();

  private updateFrame(elapsed: number, dt: number) {
    if (!this.initialized || !this.streetDiorama || !this.earthRig) return;
    const progressDamp = 1 - Math.exp(-9.0 * dt);
    const pointerDamp = 1 - Math.exp(-6.0 * dt);
    this.smoothProgress += (this.targetProgress - this.smoothProgress) * progressDamp;
    this.smoothPointerX += (this.pointerX - this.smoothPointerX) * pointerDamp;
    this.smoothPointerY += (this.pointerY - this.smoothPointerY) * pointerDamp;

    const p = this.smoothProgress;

    // 1. Sophisticated Unbroken Camera Dolly (portrait phones frame street + upward spiral + Earth centered without black top void)
    const aspect = this.camera.aspect || 1;
    const portraitFactor = aspect < 1.0 ? clamp01((1.0 - aspect) / 0.58) : 0;
    const targetFov = 40 + portraitFactor * 12;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }

    const camY =
      lerp(2.55, 2.0, smoothstep(0.08, 0.45, p)) -
      smoothstep(0.74, 0.98, p) * 0.15 +
      portraitFactor * 0.16;
    const camZ =
      lerp(7.9, 6.25, smoothstep(0.1, 0.48, p)) +
      smoothstep(0.72, 1.0, p) * 0.85 +
      portraitFactor * 2.55;
    const lookY =
      lerp(0.68, 1.78, smoothstep(0.1, 0.45, p)) +
      portraitFactor * lerp(0.12, 0.0, smoothstep(0.1, 0.45, p));
    const lookZ = lerp(-0.45, 0.0, smoothstep(0.1, 0.45, p));

    this.camera.position.set(
      this.smoothPointerX * 0.24,
      camY - this.smoothPointerY * 0.12,
      camZ
    );
    this.camera.lookAt(this.smoothPointerX * 0.08, lookY, lookZ);

    // 2. Miniature Indian Urban Street Diorama remains solid through Stage 4 then fades smoothly in Stage 5 (0.73 -> 0.85)
    const streetOpacity = 1 - smoothstep(0.73, 0.85, p);
    this.streetDiorama.setOpacity(streetOpacity);
    this.shadowPlaneMat.opacity =
      (this.scene.fog instanceof THREE.Fog && this.scene.fog.color.r < 0.2 ? 0.34 : 0.16) *
      streetOpacity;

    // 3. Stage 1 -> 2 -> 3: Street Clutter Lifts Away & Clears Outward (Never Becoming Earth)
    const liftGlobal = smoothstep(0.08, 0.46, p);
    const rotBlend = smoothstep(0.14, 0.46, p);
    this.assemblyPivot.position.set(0, lerp(0.0, 2.35, liftGlobal), lerp(0, -1.2, liftGlobal));
    this.assemblyPivot.rotation.y = rotBlend * 1.35 + elapsed * 0.04 * smoothstep(0.12, 0.36, p);
    this.assemblyPivot.rotation.x = 0;
    this.assemblyPivot.rotation.z = 0;

    // Clutter clears upward & dissipates cleanly into light air by p = 0.48 before Earth rises cleanly
    const swirlProgress = smoothstep(0.14, 0.44, p);
    const wasteClearAway = smoothstep(0.32, 0.48, p);
    const lightClarify = new THREE.Color("#e8f4ed");

    for (let i = 0; i < this.wasteActors.length; i++) {
      const a = this.wasteActors[i];
      const convergeT = smoothstep(0.06 + a.liftDelay * 0.38, 0.38 + a.liftDelay * 0.16, p);

      const localStartY = a.startPos.y - this.assemblyPivot.position.y;
      const midArcLift = Math.sin(convergeT * Math.PI) * 0.65;
      const expandOut = 1 + wasteClearAway * 1.75;

      // Litter lifts cleanly off road/curbs into an ascending dissipation column above & outward
      const ringAngle = Math.atan2(a.spherePos.z, a.spherePos.x) + swirlProgress * 2.2;
      const ringRadius = (1.15 + Math.abs(a.spherePos.y) * 0.6) * expandOut;
      const clearX = Math.cos(ringAngle) * ringRadius;
      const clearY = a.spherePos.y * 0.7 + 0.55 + wasteClearAway * 1.45;
      const clearZ = Math.sin(ringAngle) * ringRadius;

      const x = lerp(a.startPos.x, clearX, convergeT) + a.arcSide * Math.sin(convergeT * Math.PI) * 0.3;
      const y = lerp(localStartY, clearY, convergeT) + midArcLift;
      const z = lerp(a.startPos.z, clearZ, convergeT);

      this.tmpQuatStart.setFromEuler(a.startRot);
      this.tmpQuatSphere.setFromEuler(a.sphereRot);
      this.tmpQuatStart.slerp(this.tmpQuatSphere, convergeT);

      const groundFlutter = (1 - convergeT) * Math.sin(elapsed * 1.4 + i) * 0.008;
      a.group.position.set(x, y + Math.abs(groundFlutter), z);
      a.group.quaternion.copy(this.tmpQuatStart);
      if (groundFlutter !== 0) {
        a.group.rotation.y += groundFlutter;
      }

      const vis = 1 - wasteClearAway;
      a.group.visible = vis > 0.015;
      if (a.group.visible) {
        const shrink = 1 - wasteClearAway * 0.68;
        a.group.scale.setScalar(a.baseScale * shrink);
        for (let m = 0; m < a.materials.length; m++) {
          const mat = a.materials[m];
          mat.opacity = a.baseOpacities[m] * vis;
          if ("color" in mat && mat.color instanceof THREE.Color) {
            mat.color.copy(a.baseColors[m]).lerp(lightClarify, wasteClearAway * 0.85);
          }
          if ("metalness" in mat && typeof mat.metalness === "number") {
            mat.metalness = lerp(a.baseMetalnesses[m], 0.02, wasteClearAway);
          }
        }
      }
    }

    // 4. Stage 3 -> 5: After Waste Clears Completely, Clean Living Earth Emerges Calmly Above Spotless Street (0.44 -> 0.85)
    const earthAppear = smoothstep(0.44, 0.58, p);
    const earthDissolve = smoothstep(0.75, 0.87, p);
    const earthYaw = smoothstep(0.45, 0.85, p) * 1.45;
    this.earthRig.earthGroup.position.set(0, lerp(1.42, 1.82, earthAppear), lerp(-0.65, 0, earthAppear));
    this.earthRig.setEarthProgress(earthAppear, earthDissolve, elapsed, earthYaw);

    // 5. Stage 4 -> 5: Soft Clouds Glide Across Healthy Earth & Dissolve With Quote
    const cloudArrive = smoothstep(0.57, 0.70, p);
    const cloudTravel = smoothstep(0.64, 0.81, p);
    const cloudDissolve = smoothstep(0.78, 0.92, p);
    this.earthRig.setCloudsProgress(cloudArrive, cloudTravel, cloudDissolve, elapsed);

    if (this.onProgressSync && Math.abs(p - this.lastSyncedProgress) >= 0.004) {
      this.lastSyncedProgress = p;
      this.onProgressSync(p);
    }

    // Re-rasterize shadows only during diorama/waste movement phases and significant scroll delta
    if (
      this.renderer.shadowMap.enabled &&
      p < 0.62 &&
      (this.lastShadowProgress < 0 || Math.abs(p - this.lastShadowProgress) >= 0.035)
    ) {
      this.lastShadowProgress = p;
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  private animate = () => {
    this.rafId = null;
    if (this.disposed || !this.isVisible) return;
    const now = performance.now();
    const rawDelta = now - this.lastRafTime;
    this.lastRafTime = now;

    // Step DPR gently without disabling shadowMap mid-scroll (avoids full-scene shader recompile stall)
    let didDprAdjust = false;
    if (rawDelta > 48) {
      this.slowFrameCount++;
      if (this.slowFrameCount >= 4) {
        if (this.activeDpr > 0.72) {
          this.activeDpr = Math.max(0.72, this.activeDpr * 0.78);
          this.renderer.setPixelRatio(this.activeDpr);
          didDprAdjust = true;
        }
        this.slowFrameCount = 0;
      }
    } else if (rawDelta < 28) {
      this.slowFrameCount = Math.max(0, this.slowFrameCount - 1);
    }

    const dt = Math.min(this.clock.getDelta(), 0.05) || 0.016;
    const isQuoteSettled =
      this.smoothProgress >= 0.94 &&
      Math.abs(this.targetProgress - this.smoothProgress) < 0.0004 &&
      Math.abs(this.pointerX - this.smoothPointerX) < 0.004;
    if (isQuoteSettled && !didDprAdjust) {
      return;
    }

    this.simElapsed += dt;
    this.updateFrame(this.simElapsed, dt);
    this.renderer.render(this.scene, this.camera);

    const p = this.smoothProgress;
    const stage = p < 0.13 ? 1 : p < 0.36 ? 2 : p < 0.56 ? 3 : p < 0.78 ? 4 : 5;
    this.perf.recordFrame({
      chapter: stage,
      p,
      ms: Math.min(1200, rawDelta),
      isScrolling: Math.abs(this.targetProgress - this.smoothProgress) > 0.0004,
      programs: this.renderer.info.programs?.length ?? 0,
      textures: this.renderer.info.memory.textures,
      geometries: this.renderer.info.memory.geometries,
      gl: this.perf.perfHud ? this.renderer.getContext() : null,
    });

    this.rafId = requestAnimationFrame(this.animate);
  };

  public dispose() {
    this.disposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.renderer.domElement.removeEventListener("webglcontextlost", this.handleContextLost);
    this.renderer.domElement.removeEventListener("webglcontextrestored", this.handleContextRestored);
    window.removeEventListener("pointermove", this.handlePointerMove);
    this.perf.dispose();

    this.streetDiorama?.dispose();
    this.earthRig?.dispose();
    this.disposables.forEach((d) => d.dispose());
    this.wasteTextures?.dispose();
    this.worldTextures?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
