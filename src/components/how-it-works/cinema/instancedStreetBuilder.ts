"use client";

import * as THREE from "three";
import { loadNormalizedEnvAsset, loadPbrTexture } from "./mixamoAssetLoader";
import type { StoryCanvasScreensRig } from "./storyCanvasScreens";

function createRepairedPatchMaps() {
  const size = 256;
  const colC = document.createElement("canvas");
  const alphaC = document.createElement("canvas");
  colC.width = alphaC.width = size;
  colC.height = alphaC.height = size;
  const cCtx = colC.getContext("2d")!;
  const aCtx = alphaC.getContext("2d")!;
  const cImg = cCtx.createImageData(size, size);
  const aImg = aCtx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = Math.abs(x / size - 0.5) * 2;
      const ny = Math.abs(y / size - 0.5) * 2;
      const grain = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
      const edge = Math.max(nx, ny) + (grain - 0.5) * 0.06;
      const alpha = edge < 0.72 ? 0.94 : edge > 0.94 ? 0 : (1 - (edge - 0.72) / 0.22) * 0.94;
      const shade = 44 + Math.round(grain * 18);
      const idx = (y * size + x) * 4;
      cImg.data[idx] = shade;
      cImg.data[idx + 1] = shade + 3;
      cImg.data[idx + 2] = shade + 8;
      cImg.data[idx + 3] = 255;
      const av = Math.round(Math.max(0, Math.min(1, alpha)) * 255);
      aImg.data[idx] = aImg.data[idx + 1] = aImg.data[idx + 2] = av;
      aImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  aCtx.putImageData(aImg, 0, 0);
  const map = new THREE.CanvasTexture(colC);
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, alphaMap: new THREE.CanvasTexture(alphaC) };
}

function createCorrugatedShutterTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#4b5563";
  ctx.fillRect(0, 0, 256, 512);
  for (let y = 44; y < 488; y += 14) {
    ctx.fillStyle = y % 28 === 0 ? "#374151" : "#64748b";
    ctx.fillRect(8, y, 240, 4);
    ctx.fillStyle = "#525d6d";
    ctx.fillRect(8, y + 4, 240, 9);
  }
  ctx.fillStyle = "#1f2937";
  ctx.fillRect(0, 0, 256, 44);
  ctx.fillStyle = "#334155";
  ctx.fillRect(0, 488, 256, 24);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createShopInteriorTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d")!;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, "#3a2515");
  grad.addColorStop(0.35, "#a66d3f");
  grad.addColorStop(0.75, "#e6ad70");
  grad.addColorStop(1, "#2a1e18");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);
  for (const px of [128, 256, 384]) {
    const g = ctx.createRadialGradient(px, 130, 8, px, 130, 120);
    g.addColorStop(0, "rgba(255,236,195,0.92)");
    g.addColorStop(0.45, "rgba(244,180,104,0.38)");
    g.addColorStop(1, "rgba(60,36,20,0)");
    ctx.fillStyle = g;
    ctx.fillRect(px - 120, 10, 240, 240);
  }
  ctx.fillStyle = "rgba(24,18,16,0.52)";
  ctx.fillRect(0, 340, 512, 16);
  ctx.fillRect(0, 415, 512, 97);
  ctx.fillStyle = "#18202c";
  ctx.fillRect(166, 0, 12, 512);
  ctx.fillRect(334, 0, 12, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates an `InstancedMesh` pool from a normalized Poly Haven static prop GLB.
 */
async function createInstancedProp(
  url: string,
  targetHeightMeters: number,
  transforms: THREE.Matrix4[],
  maxAnisotropy: number,
  track: <T extends { dispose: () => void }>(d: T) => T,
  opts: { includePattern?: RegExp; excludePattern?: RegExp; castShadow?: boolean } = {}
): Promise<THREE.Group> {
  const { group: model } = await loadNormalizedEnvAsset(url, {
    targetHeightMeters,
    includePattern: opts.includePattern,
    excludePattern: opts.excludePattern,
    maxAnisotropy,
  });
  model.updateWorldMatrix(true, true);

  const out = new THREE.Group();
  const combined = new THREE.Matrix4();
  model.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const geo = track(mesh.geometry);
    const srcMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const mat = track((srcMat as THREE.MeshStandardMaterial).clone());
    if (mat.map) mat.map.anisotropy = maxAnisotropy;

    const inst = new THREE.InstancedMesh(geo, mat, transforms.length);
    transforms.forEach((m, i) => {
      combined.multiplyMatrices(m, mesh.matrixWorld);
      inst.setMatrixAt(i, combined);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.castShadow = opts.castShadow ?? false;
    inst.receiveShadow = true;
    out.add(inst);
  });
  return out;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  g.addColorStop(0, "rgba(6, 10, 16, 0.72)");
  g.addColorStop(0.52, "rgba(8, 12, 20, 0.35)");
  g.addColorStop(1, "rgba(8, 12, 20, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWaterRippleNormalMap(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const img = ctx.createImageData(size, size);
    const data = img.data;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = (x / size) * Math.PI * 2;
        const v = (y / size) * Math.PI * 2;
        const r = Math.hypot(x / size - 0.5, y / size - 0.5);
        const ripple = Math.sin(r * 42.0) * Math.exp(-r * 3.8) * 0.42;
        const dx =
          Math.cos(u * 3 + Math.sin(v * 2)) * 0.16 +
          Math.cos(v * 5 - u * 2) * 0.09 +
          ((x / size - 0.5) / Math.max(0.05, r)) * ripple;
        const dy =
          Math.sin(v * 3 + Math.cos(u * 2)) * 0.16 +
          Math.sin(u * 4 + v * 3) * 0.09 +
          ((y / size - 0.5) / Math.max(0.05, r)) * ripple;
        const len = Math.hypot(dx, dy, 1.0);
        const idx = (y * size + x) * 4;
        data[idx] = Math.round(((dx / len) * 0.5 + 0.5) * 255);
        data[idx + 1] = Math.round(((dy / len) * 0.5 + 0.5) * 255);
        data[idx + 2] = Math.round(((1.0 / len) * 0.5 + 0.5) * 255);
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createPotholeDecalMaps() {
  const size = 512;
  const colC = document.createElement("canvas");
  const alphaC = document.createElement("canvas");
  const bumpC = document.createElement("canvas");
  colC.width = alphaC.width = bumpC.width = size;
  colC.height = alphaC.height = bumpC.height = size;
  const cCtx = colC.getContext("2d")!;
  const aCtx = alphaC.getContext("2d")!;
  const bCtx = bumpC.getContext("2d")!;
  const cImg = cCtx.createImageData(size, size);
  const aImg = aCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x / size - 0.5) * 2.0;
      const ny = (y / size - 0.5) * 2.0;
      const angle = Math.atan2(ny, nx);
      const r = Math.hypot(nx * 0.92, ny * 1.18);
      const roughNoise =
        Math.sin(angle * 3 + 0.4) * 0.09 +
        Math.cos(angle * 7 - 0.8) * 0.045 +
        Math.sin(angle * 13 + 1.2) * 0.022;
      const grain = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
      const micro = Math.abs(Math.sin(x * 0.37 + y * 0.51)) * 0.5 + grain * 0.5;
      const effR = r + roughNoise + (micro - 0.5) * 0.04;
      const idx = (y * size + x) * 4;
      const alpha = effR < 0.78 ? 1 : effR > 0.94 ? 0 : 1 - (effR - 0.78) / 0.16;

      let rC = 40;
      let gC = 43;
      let bC = 48;
      let bump = 128;
      if (effR < 0.54) {
        rC = 18 + Math.round(grain * 12);
        gC = 20 + Math.round(grain * 11);
        bC = 24 + Math.round(grain * 12);
        bump = 64 + Math.round(grain * 48);
      } else if (effR < 0.76) {
        const gravel = grain > 0.48 ? 1 : 0;
        rC = gravel ? 56 + Math.round(micro * 18) : 30;
        gC = gravel ? 50 + Math.round(micro * 16) : 31;
        bC = gravel ? 45 + Math.round(micro * 14) : 34;
        bump = gravel ? 210 : 90;
      } else {
        rC = 28 + Math.round(grain * 10);
        gC = 30 + Math.round(grain * 10);
        bC = 34 + Math.round(grain * 11);
        bump = 132 + Math.round(grain * 24);
      }
      cImg.data[idx] = rC;
      cImg.data[idx + 1] = gC;
      cImg.data[idx + 2] = bC;
      cImg.data[idx + 3] = 255;

      const av = Math.round(Math.max(0, Math.min(1, alpha)) * 255);
      aImg.data[idx] = aImg.data[idx + 1] = aImg.data[idx + 2] = av;
      aImg.data[idx + 3] = 255;
      bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bump;
      bImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const map = new THREE.CanvasTexture(colC);
  map.colorSpace = THREE.SRGBColorSpace;
  return {
    map,
    alphaMap: new THREE.CanvasTexture(alphaC),
    bumpMap: new THREE.CanvasTexture(bumpC),
  };
}

function createDrainageGrateTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#2b3036";
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = "#0e1217";
  for (let x = 14; x <= 104; x += 22) {
    ctx.fillRect(x, 12, 12, 46);
    ctx.fillRect(x, 70, 12, 46);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface InstancedStreetWorld {
  root: THREE.Group;
  puddlePos: THREE.Vector3;
  citizenContactShadow: THREE.Mesh;
  heroLampLight: THREE.SpotLight;
  setShaderWarmup: (active: boolean) => void;
  prebuildAllAsync: (maxAnisotropy: number) => Promise<void>;
  updateTrafficAndAtmosphere: (tGlobal: number, dawnFactor: number, elapsed: number) => void;
  dispose: () => void;
}

/**
 * Low-draw-call Instanced Poly Haven Urban World:
 * Preloads & batches all repeated curbs, lane stripes, drain grates, 3-story storefronts,
 * streetlamps, trees, shrubs, ground-mounted civic kiosks, and vehicles upfront.
 */
export function createInstancedStreetWorld(
  screens?: StoryCanvasScreensRig,
  officeMonitorTarget = new THREE.Vector3(22.02, 5.14, -34.02)
): InstancedStreetWorld {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  const puddlePos = new THREE.Vector3(-2.32, 0.011, 0.85);
  const contactTex = track(createContactShadowTexture());
  const contactMat = track(
    new THREE.MeshBasicMaterial({
      map: contactTex,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );

  // Dynamic contact shadow following Kate directly on pavement
  const citizenContactShadow = new THREE.Mesh(track(new THREE.PlaneGeometry(0.92, 0.92)), contactMat);
  citizenContactShadow.rotation.x = -Math.PI / 2;
  citizenContactShadow.position.set(-3.92, 0.166, 5.4);
  root.add(citizenContactShadow);

  // 1. CONTINUOUS ROADWAY + INSTANCED CURBS + STORM DRAIN GRATES + CROSSWALK
  const roadMat = track(
    new THREE.MeshStandardMaterial({
      color: "#4a5058",
      roughness: 0.72,
      metalness: 0.05,
      envMapIntensity: 0.95,
    })
  );
  const roadMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(6.8, 92, 8, 24)), roadMat);
  roadMesh.rotation.x = -Math.PI / 2;
  roadMesh.position.set(0, 0, -24);
  roadMesh.receiveShadow = true;
  root.add(roadMesh);

  const sidewalkMat = track(
    new THREE.MeshStandardMaterial({
      color: "#c8c2b8",
      roughness: 0.88,
      metalness: 0.02,
      envMapIntensity: 0.65,
    })
  );
  const swGeo = track(new THREE.BoxGeometry(5.6, 0.16, 92));
  const swLeft = new THREE.Mesh(swGeo, sidewalkMat);
  swLeft.position.set(-6.2, 0.08, -24);
  swLeft.receiveShadow = true;
  const swRight = new THREE.Mesh(swGeo, sidewalkMat);
  swRight.position.set(6.2, 0.08, -24);
  swRight.receiveShadow = true;
  root.add(swLeft, swRight);

  // Instanced concrete curbs (`1 draw call`)
  const curbMat = track(new THREE.MeshStandardMaterial({ color: "#807e78", roughness: 0.9 }));
  const curbGeo = track(new THREE.BoxGeometry(0.24, 0.18, 1.46));
  const curbTransforms: THREE.Matrix4[] = [];
  const tmpM = new THREE.Matrix4();
  for (let cz = -66; cz <= 18; cz += 1.5) {
    curbTransforms.push(tmpM.makeTranslation(-3.4, 0.09, cz).clone());
    curbTransforms.push(tmpM.makeTranslation(3.4, 0.09, cz).clone());
  }
  const curbInst = new THREE.InstancedMesh(curbGeo, curbMat, curbTransforms.length);
  curbTransforms.forEach((m, i) => curbInst.setMatrixAt(i, m));
  curbInst.instanceMatrix.needsUpdate = true;
  curbInst.receiveShadow = true;
  root.add(curbInst);

  // Instanced cast-iron drainage grates set into asphalt curb gutter (`1 draw call`)
  const grateMat = track(
    new THREE.MeshStandardMaterial({
      map: track(createDrainageGrateTexture()),
      roughness: 0.55,
      metalness: 0.45,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  const grateGeo = track(new THREE.PlaneGeometry(0.45, 0.72));
  const grateInst = new THREE.InstancedMesh(grateGeo, grateMat, 6);
  [-1, 1].forEach((side, sIdx) => {
    [6.4, -5.0, -16.5].forEach((gz, idx) => {
      const m = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
      m.setPosition(side * 3.04, 0.006, gz);
      grateInst.setMatrixAt(sIdx * 3 + idx, m);
    });
  });
  grateInst.instanceMatrix.needsUpdate = true;
  root.add(grateInst);

  // Instanced crosswalk + center dashes (`2 draw calls`)
  const stripeMat = track(
    new THREE.MeshStandardMaterial({
      color: "#d4d0c7",
      roughness: 0.8,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  const zebraGeo = track(new THREE.PlaneGeometry(0.46, 2.2));
  const zebraInst = new THREE.InstancedMesh(zebraGeo, stripeMat, 6);
  for (let idx = 0; idx < 6; idx++) {
    const zx = -2.4 + idx * 0.96;
    const m = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
    m.setPosition(zx, 0.007, 3.35);
    zebraInst.setMatrixAt(idx, m);
  }
  zebraInst.instanceMatrix.needsUpdate = true;
  zebraInst.receiveShadow = true;
  root.add(zebraInst);

  const dashMat = track(
    new THREE.MeshStandardMaterial({
      color: "#c99c3c",
      roughness: 0.8,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  const dashGeo = track(new THREE.PlaneGeometry(0.11, 1.7));
  const dashZs: number[] = [];
  for (let dz = -66; dz <= 18; dz += 3.6) {
    if (dz > 1.2 && dz < 5.2) continue;
    dashZs.push(dz);
  }
  const dashInst = new THREE.InstancedMesh(dashGeo, dashMat, dashZs.length);
  dashZs.forEach((dz, idx) => {
    const m = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
    m.setPosition(0, 0.007, dz);
    dashInst.setMatrixAt(idx, m);
  });
  dashInst.instanceMatrix.needsUpdate = true;
  dashInst.receiveShadow = true;
  root.add(dashInst);

  // 2. FEATHERED WET ROAD BREAK + NORMAL-RIPPLED PUDDLE
  const potholeMaps = createPotholeDecalMaps();
  track(potholeMaps.map);
  track(potholeMaps.alphaMap);
  track(potholeMaps.bumpMap);
  const craterMat = track(
    new THREE.MeshStandardMaterial({
      map: potholeMaps.map,
      alphaMap: potholeMaps.alphaMap,
      bumpMap: potholeMaps.bumpMap,
      bumpScale: 0.04,
      roughness: 0.44,
      metalness: 0.04,
      envMapIntensity: 1.1,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  const craterMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(1.75, 1.38)), craterMat);
  craterMesh.rotation.x = -Math.PI / 2;
  craterMesh.position.set(puddlePos.x, 0.006, puddlePos.z);
  craterMesh.receiveShadow = true;
  root.add(craterMesh);

  const rippleNormalTex = track(createWaterRippleNormalMap());
  rippleNormalTex.repeat.set(1.4, 1.4);
  const puddleWaterMat = track(
    new THREE.MeshPhysicalMaterial({
      color: "#0c1722",
      roughness: 0.025,
      metalness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      normalMap: rippleNormalTex,
      normalScale: new THREE.Vector2(0.24, 0.24),
      envMapIntensity: 2.8,
      transparent: true,
      opacity: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );
  const puddleGeo = track(new THREE.CircleGeometry(0.45, 36));
  const pAttr = puddleGeo.attributes.position;
  for (let i = 0; i < pAttr.count; i++) {
    const x = pAttr.getX(i);
    const y = pAttr.getY(i);
    const a = Math.atan2(y, x);
    const w = 1 + Math.sin(a * 3.0) * 0.11 + Math.cos(a * 6.0) * 0.055;
    pAttr.setXY(i, x * w * 1.16, y * w * 0.84);
  }
  puddleGeo.computeVertexNormals();
  const puddleMesh = new THREE.Mesh(puddleGeo, puddleWaterMat);
  puddleMesh.rotation.x = -Math.PI / 2;
  puddleMesh.position.copy(puddlePos);
  puddleMesh.receiveShadow = true;
  root.add(puddleMesh);

  // Feathered morning fresh-asphalt patch (`heals broken pothole cleanly during Scenes 05-06`)
  const patchMaps = createRepairedPatchMaps();
  track(patchMaps.map);
  track(patchMaps.alphaMap);
  const patchMat = track(
    new THREE.MeshStandardMaterial({
      map: patchMaps.map,
      alphaMap: patchMaps.alphaMap,
      roughness: 0.78,
      metalness: 0.03,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    })
  );
  const repairedPatchMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(1.78, 1.38)), patchMat);
  repairedPatchMesh.rotation.x = -Math.PI / 2;
  repairedPatchMesh.position.set(puddlePos.x, 0.014, puddlePos.z);
  repairedPatchMesh.receiveShadow = true;
  root.add(repairedPatchMesh);

  // =========================================================================
  // 2B. GROUND-MOUNTED ARCHITECTURAL TELEMETRY SPLINE + CIVIC KIOSKS (NO FLOATING PLANES!)
  // =========================================================================
  const pulseCanvas = document.createElement("canvas");
  pulseCanvas.width = 512;
  pulseCanvas.height = 64;
  const pCtx = pulseCanvas.getContext("2d")!;
  const pg = pCtx.createLinearGradient(0, 0, 512, 0);
  pg.addColorStop(0, "rgba(37,99,235,0.16)");
  pg.addColorStop(0.45, "rgba(59,130,246,0.95)");
  pg.addColorStop(0.55, "rgba(191,219,254,1)");
  pg.addColorStop(0.65, "rgba(59,130,246,0.9)");
  pg.addColorStop(1, "rgba(37,99,235,0.16)");
  pCtx.fillStyle = pg;
  pCtx.fillRect(0, 0, 512, 64);
  const pulseTex = track(new THREE.CanvasTexture(pulseCanvas));
  pulseTex.wrapS = THREE.RepeatWrapping;
  pulseTex.wrapT = THREE.ClampToEdgeWrapping;
  pulseTex.repeat.set(6, 1);

  const signalCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-3.84, 1.44, 1.4),
    new THREE.Vector3(-2.1, 3.1, -4.5),
    new THREE.Vector3(3.85, 2.35, -13.6),
    new THREE.Vector3(9.5, 4.9, -25.8),
    new THREE.Vector3(18.2, 5.28, -33.2),
    officeMonitorTarget.clone(),
  ]);
  const signalMat = track(
    new THREE.MeshBasicMaterial({
      map: pulseTex,
      color: "#93c5fd",
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const signalTube = new THREE.Mesh(track(new THREE.TubeGeometry(signalCurve, 84, 0.038, 8, false)), signalMat);
  signalTube.visible = false;
  root.add(signalTube);

  const kioskSteelMat = track(new THREE.MeshStandardMaterial({ color: "#1e2530", roughness: 0.4, metalness: 0.72 }));

  // Scene 03 Physical Grounded Street Kiosk (`east sidewalk plinth at (4.55, 0.16, -13.6)`, contact shadowed!)
  const ch3KioskGroup = new THREE.Group();
  ch3KioskGroup.position.set(4.55, 0.16, -13.6);
  ch3KioskGroup.rotation.y = -0.58;
  const k3Plinth = new THREE.Mesh(track(new THREE.BoxGeometry(2.35, 0.12, 0.42)), kioskSteelMat);
  k3Plinth.position.y = 0.06;
  const k3PostL = new THREE.Mesh(track(new THREE.BoxGeometry(0.1, 2.25, 0.12)), kioskSteelMat);
  k3PostL.position.set(-1.08, 1.15, 0);
  const k3PostR = new THREE.Mesh(track(new THREE.BoxGeometry(0.1, 2.25, 0.12)), kioskSteelMat);
  k3PostR.position.set(1.08, 1.15, 0);
  const k3Bezel = new THREE.Mesh(track(new THREE.BoxGeometry(2.3, 1.44, 0.08)), kioskSteelMat);
  k3Bezel.position.set(0, 1.62, 0);
  const k3Screen = new THREE.Mesh(
    track(new THREE.PlaneGeometry(2.14, 1.32)),
    track(
      new THREE.MeshBasicMaterial({
        map: screens?.understandingTexture || null,
      })
    )
  );
  k3Screen.position.set(0, 1.62, 0.045);
  const k3Shadow = new THREE.Mesh(track(new THREE.PlaneGeometry(2.7, 0.9)), contactMat);
  k3Shadow.rotation.x = -Math.PI / 2;
  k3Shadow.position.y = 0.005;
  ch3KioskGroup.add(k3Plinth, k3PostL, k3PostR, k3Bezel, k3Screen, k3Shadow);
  root.add(ch3KioskGroup);

  // Scene 05 Grounded Municipal Accountability Stand (`down-avenue sidewalk edge so Ch6A phone closeup stays completely clear`)
  const ch5BoardGroup = new THREE.Group();
  ch5BoardGroup.position.set(-3.92, 0.16, -3.15);
  ch5BoardGroup.rotation.y = 0.28;
  const b5Plinth = new THREE.Mesh(track(new THREE.BoxGeometry(1.95, 0.1, 0.36)), kioskSteelMat);
  b5Plinth.position.y = 0.05;
  const b5PostL = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 1.85, 0.09)), kioskSteelMat);
  b5PostL.position.set(-0.9, 0.95, 0);
  const b5PostR = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 1.85, 0.09)), kioskSteelMat);
  b5PostR.position.set(0.9, 0.95, 0);
  const b5Bezel = new THREE.Mesh(track(new THREE.BoxGeometry(1.92, 1.1, 0.07)), kioskSteelMat);
  b5Bezel.position.set(0, 1.36, 0);
  const b5Screen = new THREE.Mesh(
    track(new THREE.PlaneGeometry(1.78, 1.0)),
    track(
      new THREE.MeshBasicMaterial({
        map: screens?.resolutionTexture || null,
      })
    )
  );
  b5Screen.position.set(0, 1.36, 0.04);
  const b5Shadow = new THREE.Mesh(track(new THREE.PlaneGeometry(2.2, 0.8)), contactMat);
  b5Shadow.rotation.x = -Math.PI / 2;
  b5Shadow.position.y = 0.005;
  ch5BoardGroup.add(b5Plinth, b5PostL, b5PostR, b5Bezel, b5Screen, b5Shadow);
  ch5BoardGroup.visible = false; // Appears smoothly as Scene 05 dawn opens
  root.add(ch5BoardGroup);
  const wallColors = ["#8f6b5c", "#74838a", "#9c8570", "#6c7682"];
  const wallMats = wallColors.map((col) =>
    track(
      new THREE.MeshStandardMaterial({
        color: col,
        roughness: 0.86,
        metalness: 0.03,
        envMapIntensity: 0.72,
      })
    )
  );
  const trimMat = track(new THREE.MeshStandardMaterial({ color: "#2c3440", roughness: 0.72, metalness: 0.15 }));
  const windowDarkMat = track(
    new THREE.MeshPhysicalMaterial({ color: "#1c2836", roughness: 0.14, metalness: 0.25, envMapIntensity: 1.6 })
  );
  const roomLitMat = track(
    new THREE.MeshStandardMaterial({ color: "#ffcf87", emissive: "#ffb35c", emissiveIntensity: 1.2, roughness: 0.35 })
  );
  const shopTex = track(createShopInteriorTexture());
  const shopGlassMat = track(
    new THREE.MeshStandardMaterial({
      map: shopTex,
      color: "#ffd8a8",
      emissive: "#ffb366",
      emissiveMap: shopTex,
      emissiveIntensity: 0.85,
      roughness: 0.24,
    })
  );
  const shutterTex = track(createCorrugatedShutterTexture());
  const shutterMat = track(new THREE.MeshStandardMaterial({ map: shutterTex, roughness: 0.56, metalness: 0.48 }));

  const frameTransforms: THREE.Matrix4[] = [];
  const darkPaneTransforms: THREE.Matrix4[] = [];
  const litPaneTransforms: THREE.Matrix4[] = [];
  const shopGlassTransforms: THREE.Matrix4[] = [];
  const shutterTransforms: THREE.Matrix4[] = [];
  const corniceTransforms: THREE.Matrix4[] = [];
  const hoodTransforms: THREE.Matrix4[] = [];
  const wallBuckets: THREE.Matrix4[][] = [[], [], [], []];

  // Build 11 pairs of architectural 3-story blocks cleanly recessed at x = ±9.15 (wall face at ±6.15m)
  for (let idx = 0; idx < 11; idx++) {
    const zPos = 10.5 - idx * 7.6;
    for (const side of [-1, 1]) {
      const h = 8.4 + ((idx * 1.9 + (side > 0 ? 1.2 : 0)) % 3.4);
      const bx = side * 9.15;
      const wallM = new THREE.Matrix4().makeScale(6.0, h, 7.2).setPosition(bx, 0.16 + h * 0.5, zPos);
      wallBuckets[(idx + (side > 0 ? 1 : 0)) % 4].push(wallM);

      corniceTransforms.push(
        new THREE.Matrix4().makeScale(6.2, 0.32, 7.36).setPosition(bx, 0.16 + h + 0.12, zPos)
      );

      const faceX = bx - side * 3.01;
      const rotY = side < 0 ? Math.PI / 2 : -Math.PI / 2;

      // Ground-floor active lit storefront OR closed shutter per block
      const isOpenShop = (idx + (side > 0 ? 1 : 0)) % 2 === 0;
      const bayZList = [zPos - 1.85, zPos + 1.85];
      bayZList.forEach((bz, bIdx) => {
        const portalM = new THREE.Matrix4().makeScale(0.18, 2.6, 2.9).setPosition(side * 6.08, 1.46, bz);
        frameTransforms.push(portalM);
        const hoodM = new THREE.Matrix4().makeScale(0.38, 0.24, 3.08).setPosition(side * 5.95, 2.86, bz);
        hoodTransforms.push(hoodM);

        if (isOpenShop || bIdx === 1) {
          const gM = new THREE.Matrix4().makeRotationY(rotY).setPosition(side * 5.97, 1.46, bz);
          shopGlassTransforms.push(gM);
        } else {
          const sM = new THREE.Matrix4().makeRotationY(rotY).setPosition(side * 5.97, 1.44, bz);
          shutterTransforms.push(sM);
        }
      });

      // Upper 2F & 3F recessed window mullions + glowing panes
      for (const floorY of [4.2, 6.8]) {
        if (floorY + 1.1 > h) continue;
        for (const wzOffset of [-2.1, 0, 2.1]) {
          const isLit = (idx + Math.abs(Math.round(wzOffset)) + (side > 0 ? 1 : 0)) % 4 === 0;
          frameTransforms.push(new THREE.Matrix4().makeScale(0.12, 1.5, 1.1).setPosition(faceX, 0.16 + floorY, zPos + wzOffset));
          const pM = new THREE.Matrix4().makeRotationY(rotY).setPosition(faceX - side * 0.07, 0.16 + floorY, zPos + wzOffset);
          if (isLit) litPaneTransforms.push(pM);
          else darkPaneTransforms.push(pM);
        }
      }
    }
  }

  const unitBoxGeo = track(new THREE.BoxGeometry(1, 1, 1));
  wallBuckets.forEach((list, bIdx) => {
    const inst = new THREE.InstancedMesh(unitBoxGeo, wallMats[bIdx], list.length);
    list.forEach((m, i) => inst.setMatrixAt(i, m));
    inst.instanceMatrix.needsUpdate = true;
    inst.receiveShadow = true;
    root.add(inst);
  });
  const corniceInst = new THREE.InstancedMesh(unitBoxGeo, trimMat, corniceTransforms.length);
  corniceTransforms.forEach((m, i) => corniceInst.setMatrixAt(i, m));
  corniceInst.instanceMatrix.needsUpdate = true;
  const frameInst = new THREE.InstancedMesh(unitBoxGeo, trimMat, frameTransforms.length);
  frameTransforms.forEach((m, i) => frameInst.setMatrixAt(i, m));
  frameInst.instanceMatrix.needsUpdate = true;
  const hoodInst = new THREE.InstancedMesh(unitBoxGeo, trimMat, hoodTransforms.length);
  hoodTransforms.forEach((m, i) => hoodInst.setMatrixAt(i, m));
  hoodInst.instanceMatrix.needsUpdate = true;
  root.add(corniceInst, frameInst, hoodInst);

  const upperPaneGeo = track(new THREE.PlaneGeometry(0.92, 1.32));
  const darkPaneInst = new THREE.InstancedMesh(upperPaneGeo, windowDarkMat, darkPaneTransforms.length);
  darkPaneTransforms.forEach((m, i) => darkPaneInst.setMatrixAt(i, m));
  darkPaneInst.instanceMatrix.needsUpdate = true;
  const litPaneInst = new THREE.InstancedMesh(upperPaneGeo, roomLitMat, litPaneTransforms.length);
  litPaneTransforms.forEach((m, i) => litPaneInst.setMatrixAt(i, m));
  litPaneInst.instanceMatrix.needsUpdate = true;
  root.add(darkPaneInst, litPaneInst);

  const shopPlaneGeo = track(new THREE.PlaneGeometry(2.55, 2.25));
  const shopInst = new THREE.InstancedMesh(shopPlaneGeo, shopGlassMat, shopGlassTransforms.length);
  shopGlassTransforms.forEach((m, i) => shopInst.setMatrixAt(i, m));
  shopInst.instanceMatrix.needsUpdate = true;
  const shutterInst = new THREE.InstancedMesh(shopPlaneGeo, shutterMat, shutterTransforms.length);
  shutterTransforms.forEach((m, i) => shutterInst.setMatrixAt(i, m));
  shutterInst.instanceMatrix.needsUpdate = true;
  root.add(shopInst, shutterInst);

  // Far avenue horizon skyline closure (`z = -74`)
  const horizonMat = track(new THREE.MeshStandardMaterial({ color: "#1d2736", roughness: 0.9 }));
  for (const [hx, hw, hh, hz] of [
    [-7, 11, 20, -76],
    [4, 12, 16, -79],
    [-16, 10, 24, -81],
    [15, 10, 22, -78],
  ]) {
    const hb = new THREE.Mesh(track(new THREE.BoxGeometry(hw, hh, 6)), horizonMat);
    hb.position.set(hx, hh * 0.5, hz);
    root.add(hb);
  }

  // Hero Overhead Practical Lighting
  const heroLampLight = new THREE.SpotLight("#ffc078", 24, 18, Math.PI * 0.42, 0.65, 1.35);
  heroLampLight.position.set(-2.95, 4.55, 2.4);
  heroLampLight.target.position.set(-2.45, 0.0, 1.0);
  heroLampLight.castShadow = true;
  heroLampLight.shadow.mapSize.set(1024, 1024);
  heroLampLight.shadow.bias = -0.0008;
  heroLampLight.shadow.normalBias = 0.02;
  root.add(heroLampLight, heroLampLight.target);

  const midLampLight = new THREE.PointLight("#ffc078", 11, 18, 1.5);
  midLampLight.position.set(-2.9, 4.35, -6.8);
  const eastLampLight = new THREE.PointLight("#ffd6a1", 9, 18, 1.55);
  eastLampLight.position.set(2.9, 4.35, 2.5);
  root.add(midLampLight, eastLampLight);

  let tukTuk: THREE.Group | null = null;
  let sedan: THREE.Group | null = null;

  const prebuildAllAsync = async (maxAnisotropy: number) => {
    // Load Poly Haven plaster PBR maps cleanly onto instanced architectural bays
    const [aDiff, aNor, aRough, aAo, sDiff, sNor, sRough, sAo, pDiff, pNor, pRough, pAo] = await Promise.all([
      loadPbrTexture("/story/assets/textures/asphalt_diff.webp", { isColor: true, repeatX: 2.2, repeatY: 28, maxAnisotropy }),
      loadPbrTexture("/story/assets/textures/asphalt_nor.webp", { repeatX: 2.2, repeatY: 28, maxAnisotropy }),
      loadPbrTexture("/story/assets/textures/asphalt_rough.webp", { repeatX: 2.2, repeatY: 28, maxAnisotropy }),
      loadPbrTexture("/story/assets/textures/asphalt_ao.webp", { repeatX: 2.2, repeatY: 28, maxAnisotropy }),
      loadPbrTexture("/story/assets/textures/sidewalk_diff.webp", { isColor: true, repeatX: 2.4, repeatY: 36, maxAnisotropy }),
      loadPbrTexture("/story/assets/textures/sidewalk_nor.webp", { repeatX: 2.4, repeatY: 36, maxAnisotropy }),
      loadPbrTexture("/story/assets/textures/sidewalk_rough.webp", { repeatX: 2.4, repeatY: 36, maxAnisotropy }),
      loadPbrTexture("/story/assets/textures/sidewalk_ao.webp", { repeatX: 2.4, repeatY: 36, maxAnisotropy }),
      loadPbrTexture("/story/assets/textures/plaster_diff.webp", { isColor: true, repeatX: 2, repeatY: 2, maxAnisotropy }),
      loadPbrTexture("/story/assets/textures/plaster_nor.webp", { repeatX: 2, repeatY: 2, maxAnisotropy }),
      loadPbrTexture("/story/assets/textures/plaster_rough.webp", { repeatX: 2, repeatY: 2, maxAnisotropy }),
      loadPbrTexture("/story/assets/textures/plaster_ao.webp", { repeatX: 2, repeatY: 2, maxAnisotropy }),
    ]);

    roadMat.map = aDiff;
    roadMat.normalMap = aNor;
    roadMat.normalScale.set(1.15, 1.15);
    roadMat.roughnessMap = aRough;
    roadMat.aoMap = aAo;
    roadMat.color.set("#ffffff");
    roadMat.needsUpdate = true;

    sidewalkMat.map = sDiff;
    sidewalkMat.normalMap = sNor;
    sidewalkMat.normalScale.set(0.95, 0.95);
    sidewalkMat.roughnessMap = sRough;
    sidewalkMat.aoMap = sAo;
    sidewalkMat.color.set("#dcd6cc");
    sidewalkMat.needsUpdate = true;

    wallMats.forEach((wm) => {
      wm.map = pDiff;
      wm.normalMap = pNor;
      wm.normalScale.set(0.85, 0.85);
      wm.roughnessMap = pRough;
      wm.aoMap = pAo;
      wm.needsUpdate = true;
    });

    const lampMatrices: THREE.Matrix4[] = [];
    const bulbPositions: Array<[number, number, number]> = [
      [-3.6, 0.16, 11.4],
      [-3.6, 0.16, -6.8],
      [-3.6, 0.16, -13.0],
      [3.6, 0.16, 2.5],
      [3.6, 0.16, -8.5],
    ];
    bulbPositions.forEach(([lx, ly, lz]) => {
      const m = new THREE.Matrix4().makeRotationY(lx < 0 ? Math.PI / 2 : -Math.PI / 2);
      m.setPosition(lx, ly, lz);
      lampMatrices.push(m);
    });

    const treeMatrices: THREE.Matrix4[] = [
      [-5.1, 8.2, 0.4],
      [-5.1, -6.4, -0.7],
      [5.1, -1.2, 1.2],
      [5.1, -14.5, -0.5],
    ].map(([tx, tz, ry]) => new THREE.Matrix4().makeRotationY(ry).setPosition(tx, 0.16, tz));

    const shrubMatrices: THREE.Matrix4[] = [
      [-5.55, 6.2, 0.4],
      [-5.55, -1.2, 1.3],
      [5.55, 4.5, -0.5],
      [5.55, -5.8, 0.8],
    ].map(([sx, sz, ry]) => new THREE.Matrix4().makeRotationY(ry).setPosition(sx, 0.16, sz));

    const [lampGroup, treeGroup, shrubGroup, hydrant, trash, tukAsset, sedanAsset, parkedCar] =
      await Promise.all([
        createInstancedProp("/story/assets/env/street_lamp_01.glb", 4.85, lampMatrices, maxAnisotropy, track, { castShadow: true }),
        createInstancedProp("/story/assets/env/tree_small_02.glb", 5.0, treeMatrices, maxAnisotropy, track, { castShadow: true }),
        createInstancedProp("/story/assets/env/shrub_01.glb", 0.68, shrubMatrices, maxAnisotropy, track, { includePattern: /shrub_01_a/i }),
        loadNormalizedEnvAsset("/story/assets/env/fire_hydrant.glb", { targetHeightMeters: 0.72, includePattern: /_aged$/i, maxAnisotropy }),
        loadNormalizedEnvAsset("/story/assets/env/metal_trash_can.glb", { targetHeightMeters: 0.84, includePattern: /^metal_trash_can(_handle|$)/i, excludePattern: /rust|lid/i, maxAnisotropy }),
        loadNormalizedEnvAsset("/story/assets/env/tuk-tuk.glb", { targetHeightMeters: 1.78, maxAnisotropy }),
        loadNormalizedEnvAsset("/story/assets/env/sedan.glb", { targetHeightMeters: 1.48, maxAnisotropy }),
        loadNormalizedEnvAsset("/story/assets/env/covered_car.glb", { targetHeightMeters: 1.45, maxAnisotropy }),
      ]);

    root.add(lampGroup, treeGroup, shrubGroup);

    // Streetlamp glowing filaments (`1 instanced draw call`)
    const bulbGeo = track(new THREE.SphereGeometry(0.11, 8, 6));
    const bulbMat = track(new THREE.MeshBasicMaterial({ color: "#ffe4b5" }));
    const bulbInst = new THREE.InstancedMesh(bulbGeo, bulbMat, bulbPositions.length);
    bulbPositions.forEach(([lx, ly, lz], i) => {
      bulbInst.setMatrixAt(i, new THREE.Matrix4().makeTranslation(lx, ly + 4.45, lz));
    });
    bulbInst.instanceMatrix.needsUpdate = true;
    root.add(bulbInst);

    // Hydrant cleanly seated curb-side (`z = -2.2`), zero visual overlap with walking path
    hydrant.group.position.set(-3.6, 0.16, -2.2);
    trash.group.position.set(-4.72, 0.16, -1.4);
    root.add(hydrant.group, trash.group);

    // Contact shadows under fixed tree trunks, hydrant, trash can & streetlamps (`1 instanced batch`)
    const shadowPosList: Array<[number, number, number, number]> = [
      [-3.6, 0.165, -2.2, 0.75],
      [-4.72, 0.165, -1.4, 0.95],
      [-5.1, 0.165, 8.2, 1.4],
      [-5.1, 0.165, -6.4, 1.4],
      [5.1, 0.165, -1.2, 1.4],
      [5.1, 0.165, -14.5, 1.4],
    ];
    const csGeo = track(new THREE.PlaneGeometry(1, 1));
    const csInst = new THREE.InstancedMesh(csGeo, contactMat, shadowPosList.length);
    shadowPosList.forEach(([x, y, z, s], i) => {
      const m = new THREE.Matrix4().makeRotationX(-Math.PI / 2).scale(new THREE.Vector3(s, s, 1));
      m.setPosition(x, y, z);
      csInst.setMatrixAt(i, m);
    });
    csInst.instanceMatrix.needsUpdate = true;
    root.add(csInst);

    // Mute toy sedan palette cleanly + add vehicle shadow plates
    sedanAsset.group.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (!m.isMesh) return;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      mats.forEach((mt) => {
        const std = mt as THREE.MeshStandardMaterial;
        if (std?.name === "atlas_colors") {
          std.color.set("#525e6d");
          std.roughness = 0.44;
          std.metalness = 0.25;
        }
      });
    });

    parkedCar.group.position.set(2.38, 0, -19.5);
    const carShadow = new THREE.Mesh(track(new THREE.PlaneGeometry(2.3, 4.3)), contactMat);
    carShadow.rotation.x = -Math.PI / 2;
    carShadow.position.set(2.38, 0.008, -19.5);
    root.add(parkedCar.group, carShadow);

    tukTuk = tukAsset.group;
    tukTuk.position.set(1.22, 0, 8.5);
    tukTuk.rotation.y = Math.PI;
    const tukShadow = new THREE.Mesh(track(new THREE.PlaneGeometry(1.5, 2.5)), contactMat);
    tukShadow.rotation.x = -Math.PI / 2;
    tukShadow.position.y = 0.009;
    tukTuk.add(tukShadow);
    root.add(tukTuk);

    sedan = sedanAsset.group;
    sedan.position.set(1.65, 0, -28);
    const sedanShadow = new THREE.Mesh(track(new THREE.PlaneGeometry(2.2, 4.4)), contactMat);
    sedanShadow.rotation.x = -Math.PI / 2;
    sedanShadow.position.y = 0.009;
    sedan.add(sedanShadow);
    root.add(sedan);
  };

  return {
    root,
    puddlePos,
    citizenContactShadow,
    heroLampLight,
    setShaderWarmup: (active) => {
      signalTube.visible = active;
      ch3KioskGroup.visible = active;
      ch5BoardGroup.visible = active;
    },
    prebuildAllAsync,
    updateTrafficAndAtmosphere: (tGlobal, dawnFactor, elapsed) => {
      const smooth = (e0: number, e1: number, x: number) => {
        const u = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
        return u * u * (3 - 2 * u);
      };
      rippleNormalTex.offset.set(elapsed * 0.025, elapsed * 0.018);
      pulseTex.offset.x = -elapsed * 0.9;

      const dusk = 1 - dawnFactor;
      heroLampLight.intensity = 24 * dusk + 2.5 * dawnFactor;
      midLampLight.intensity = 11 * dusk + 1.0 * dawnFactor;
      eastLampLight.intensity = 9 * dusk + 1.0 * dawnFactor;
      roomLitMat.emissiveIntensity = 1.2 * dusk + 0.1 * dawnFactor;
      shopGlassMat.emissiveIntensity = 0.85 * dusk + 0.1 * dawnFactor;

      // Scene 05 Feathered Asphalt Repair Reveal (`p = 0.68..0.78`)
      const repairFade = smooth(0.68, 0.78, tGlobal);
      patchMat.opacity = repairFade;
      puddleWaterMat.opacity = 0.9 * (1 - repairFade);
      craterMat.opacity = 1 - repairFade;

      // Grounded telemetry signal (`Scenes 02-04`)
      const beamVis = smooth(0.28, 0.34, tGlobal) * (1 - smooth(0.46, 0.52, tGlobal));
      signalMat.opacity = beamVis * 0.9;
      signalTube.visible = beamVis > 0.02;

      ch3KioskGroup.visible = true;
      ch5BoardGroup.visible = tGlobal >= 0.66;
      if (screens) {
        screens.updateUnderstandingProgress(smooth(0.34, 0.48, tGlobal));
        if (ch5BoardGroup.visible) {
          screens.updateResolutionProgress(smooth(0.7, 0.84, tGlobal));
        }
      }

      if (tukTuk) {
        // Auto-rickshaw sweeps past crossing during Ch1-Ch2 and cruises clear past Ch3 kiosk
        const rawT = tGlobal * 38.0 + elapsed * 1.45;
        const tz = 11.0 - (rawT % 18.0);
        const keepClearOfKiosk = smooth(0.32, 0.38, tGlobal);
        const parkedOrClearZ = tz * (1 - keepClearOfKiosk) + -36.0 * keepClearOfKiosk;
        const swerveX = 1.15 + Math.exp(-Math.pow((parkedOrClearZ - puddlePos.z) / 2.2, 2)) * 0.44 * dusk;
        tukTuk.position.set(swerveX, 0, parkedOrClearZ);
        tukTuk.rotation.y =
          Math.PI +
          Math.exp(-Math.pow((parkedOrClearZ - puddlePos.z) / 2.2, 2)) * 0.12 * dusk * Math.sign(parkedOrClearZ - puddlePos.z);
      }

      if (sedan) {
        const sz = -46.0 + ((tGlobal * 18.0 + elapsed * 2.2) % 30);
        sedan.position.set(1.65, 0, sz);
      }
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
