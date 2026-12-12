"use client";

import * as THREE from "three";
import { loadNormalizedEnvAsset, loadPbrTexture } from "../cinema/mixamoAssetLoader";
import { createInstancedCityBatch, PlacementSpec } from "./livingCityAssets";

import type { StoryCanvasScreensRig } from "../cinema/storyCanvasScreens";
import type { InterpolatedLightingState } from "./storyMotionConfig";

export interface LivingCityDistrictRig {
  root: THREE.Group;
  puddlePos: THREE.Vector3;
  citizenContactShadow: THREE.Mesh;
  seaMesh: THREE.Mesh;
  setShaderWarmup: (active: boolean) => void;
  setForceAllVisible: (active: boolean) => void;
  prebuildStage1Async: (maxAnisotropy: number) => Promise<void>;
  prebuildStage2CriticalAsync: (maxAnisotropy: number, startHidden?: boolean) => Promise<THREE.Object3D[]>;
  prebuildStage2WavesAsync: (
    maxAnisotropy: number,
    onWaveReady?: (nodes: THREE.Object3D[]) => Promise<void>
  ) => Promise<void>;
  prebuildStage2Async: (maxAnisotropy: number) => Promise<void>;
  prebuildAllAsync: (maxAnisotropy: number) => Promise<void>;
  updateAtmosphereAndTraffic: (
    globalP: number,
    morningT: number,
    elapsed: number,
    lightingState?: InterpolatedLightingState
  ) => void;
  dispose: () => void;
}

function createSoftContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, "rgba(7, 11, 20, 0.68)");
  g.addColorStop(0.55, "rgba(10, 14, 24, 0.28)");
  g.addColorStop(1, "rgba(10, 14, 24, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function createPotholeAndRippleMaps() {
  const size = 384;
  const colC = document.createElement("canvas");
  const alphaC = document.createElement("canvas");
  const puddleAlphaC = document.createElement("canvas");
  const bumpC = document.createElement("canvas");
  const ripC = document.createElement("canvas");
  colC.width = alphaC.width = puddleAlphaC.width = bumpC.width = size;
  colC.height = alphaC.height = puddleAlphaC.height = bumpC.height = size;
  ripC.width = ripC.height = 192;

  const cCtx = colC.getContext("2d")!;
  const aCtx = alphaC.getContext("2d")!;
  const paCtx = puddleAlphaC.getContext("2d")!;
  const bCtx = bumpC.getContext("2d")!;
  const cImg = cCtx.createImageData(size, size);
  const aImg = aCtx.createImageData(size, size);
  const paImg = paCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const ny = (y / size) * 2 - 1;
    for (let x = 0; x < size; x++) {
      const nx = (x / size) * 2 - 1;
      const ang = Math.atan2(ny, nx);
      const wobble =
        0.11 * Math.sin(ang * 3 + 0.5) +
        0.065 * Math.cos(ang * 5 - 1.0) +
        0.038 * Math.sin(ang * 9 + 0.4);
      const r = Math.hypot(nx * 0.94, ny * 1.16) + wobble;
      const grain = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;

      const idx = (y * size + x) * 4;
      let alpha = 0;
      let pAlpha = 0;
      let colR = 30;
      let colG = 32;
      let colB = 38;
      let bump = 128;

      if (r < 0.56) {
        // Inner dark wet asphalt pit & recessed rainwater basin
        const bowl = Math.max(0, 1 - r / 0.56);
        alpha = 0.98;
        pAlpha = r < 0.5 ? 0.94 : Math.max(0, (0.56 - r) / 0.06) * 0.94;
        colR = Math.round(32 - bowl * 16 + grain * 10);
        colG = Math.round(30 - bowl * 14 + grain * 9);
        colB = Math.round(28 - bowl * 10 + grain * 8);
        bump = Math.round(78 - bowl * 52 + grain * 18);
      } else if (r < 0.68) {
        // Steep darkened undercut rim wall framing the pothole cavity
        const wallT = (r - 0.56) / 0.12;
        alpha = 0.96;
        colR = Math.round(36 + wallT * 24 + grain * 14);
        colG = Math.round(35 + wallT * 22 + grain * 13);
        colB = Math.round(34 + wallT * 20 + grain * 12);
        bump = Math.round(92 + wallT * 78 + grain * 24);
      } else if (r < 0.84) {
        // Crisp fractured crushed-aggregate asphalt shoulder lip
        const rimT = (r - 0.68) / 0.16;
        alpha = rimT < 0.65 ? 0.94 : Math.max(0, (1 - (rimT - 0.65) / 0.35) * 0.92);
        colR = Math.round(88 + grain * 34 - rimT * 18);
        colG = Math.round(85 + grain * 32 - rimT * 18);
        colB = Math.round(86 + grain * 28 - rimT * 16);
        bump = Math.round(205 - rimT * 42 + grain * 30);
      }

      cImg.data[idx] = colR;
      cImg.data[idx + 1] = colG;
      cImg.data[idx + 2] = colB;
      cImg.data[idx + 3] = 255;

      const av = Math.round(alpha * 255);
      aImg.data[idx] = av;
      aImg.data[idx + 1] = av;
      aImg.data[idx + 2] = av;
      aImg.data[idx + 3] = 255;

      const pav = Math.round(pAlpha * 255);
      paImg.data[idx] = pav;
      paImg.data[idx + 1] = pav;
      paImg.data[idx + 2] = pav;
      paImg.data[idx + 3] = 255;

      bImg.data[idx] = bump;
      bImg.data[idx + 1] = bump;
      bImg.data[idx + 2] = bump;
      bImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  aCtx.putImageData(aImg, 0, 0);
  paCtx.putImageData(paImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  // Restrained radiating hairline asphalt cracks extending modestly from the broken lip
  const cx = size * 0.5;
  const cy = size * 0.5;
  const crackAngles = [0.22, 0.95, 1.75, 2.48, 3.25, 4.18, 5.15];
  for (let i = 0; i < crackAngles.length; i++) {
    const a = crackAngles[i];
    const startR = size * 0.34;
    const midR = size * (0.41 + (i % 2) * 0.03);
    const endR = size * (0.47 + (i % 3) * 0.015);
    const x0 = cx + Math.cos(a) * startR;
    const y0 = cy + Math.sin(a) * startR * 0.86;
    const x1 = cx + Math.cos(a + 0.09) * midR;
    const y1 = cy + Math.sin(a + 0.09) * midR * 0.86;
    const x2 = cx + Math.cos(a - 0.05) * endR;
    const y2 = cy + Math.sin(a - 0.05) * endR * 0.86;

    for (const [ctx, stroke, w] of [
      [cCtx, "rgba(18, 20, 24, 0.86)", 2.2],
      [aCtx, "rgba(210, 210, 210, 0.85)", 2.4],
      [bCtx, "rgba(42, 42, 42, 0.9)", 2.6],
    ] as const) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = w;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
  }

  const map = new THREE.CanvasTexture(colC);
  map.colorSpace = THREE.SRGBColorSpace;
  const alphaMap = new THREE.CanvasTexture(alphaC);
  const puddleAlphaMap = new THREE.CanvasTexture(puddleAlphaC);
  const bumpMap = new THREE.CanvasTexture(bumpC);

  const rCtx = ripC.getContext("2d")!;
  const rImg = rCtx.createImageData(192, 192);
  for (let y = 0; y < 192; y++) {
    for (let x = 0; x < 192; x++) {
      const dx = (x / 192 - 0.5) * 6.283;
      const dy = (y / 192 - 0.5) * 6.283;
      const vx = Math.cos(dx * 2 + dy) * 0.45 + Math.cos(Math.hypot(dx, dy) * 4) * 0.55;
      const vy = Math.sin(dy * 2 - dx) * 0.45 + Math.sin(Math.hypot(dx, dy) * 4) * 0.55;
      const i = (y * 192 + x) * 4;
      rImg.data[i] = Math.round(128 + vx * 20);
      rImg.data[i + 1] = Math.round(128 + vy * 20);
      rImg.data[i + 2] = 252;
      rImg.data[i + 3] = 255;
    }
  }
  rCtx.putImageData(rImg, 0, 0);
  const rippleNormalTex = new THREE.CanvasTexture(ripC);
  rippleNormalTex.wrapS = THREE.RepeatWrapping;
  rippleNormalTex.wrapT = THREE.RepeatWrapping;
  rippleNormalTex.repeat.set(3, 3);

  return { map, alphaMap, puddleAlphaMap, bumpMap, rippleNormalTex };
}

function createDrainageGrateTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#1f242c";
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = "#525a67";
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 120, 120);
  ctx.fillStyle = "#0b0e14";
  for (let y = 16; y <= 104; y += 16) {
    ctx.fillRect(14, y, 42, 7);
    ctx.fillRect(72, y, 42, 7);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Constructs one coherent coastal Indian urban district (`Phase B Prototype`):
 * - Cross-intersection road network (`main Z avenue + E-W cross street at z = -23`)
 * - 4 distinct modular Poly Haven 4-story architectural kits + solid PBR brick/terracotta structures
 * - Mounted exterior AC units, rollershutter commercial shops, security practicals, overhead poles & catenary wires
 * - Flowering Jacaranda avenue trees, street benches, corner CoffeeCart vendor kiosk, manhole covers, bikes & vehicles
 * - Coastal rocky seawall + sky-reflecting ocean horizon (`z < -58`)
 */
function createRepairedAsphaltMaps() {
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
      const g = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
      const e = Math.max(nx, ny) + (g - 0.5) * 0.06;
      const a = e < 0.72 ? 0.94 : e > 0.94 ? 0 : (1 - (e - 0.72) / 0.22) * 0.94;
      const s = 44 + Math.round(g * 18);
      const idx = (y * size + x) * 4;
      cImg.data[idx] = s;
      cImg.data[idx + 1] = s + 3;
      cImg.data[idx + 2] = s + 8;
      cImg.data[idx + 3] = 255;
      const av = Math.round(Math.max(0, Math.min(1, a)) * 255);
      aImg.data[idx] = av;
      aImg.data[idx + 1] = av;
      aImg.data[idx + 2] = av;
      aImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  aCtx.putImageData(aImg, 0, 0);
  const map = new THREE.CanvasTexture(colC);
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, alphaMap: new THREE.CanvasTexture(alphaC) };
}

export function buildLivingCityDistrict(
  screens?: StoryCanvasScreensRig,
  officeMonitorPos: THREE.Vector3 = new THREE.Vector3(22.02, 5.14, -34.02)
): LivingCityDistrictRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends THREE.Object3D | THREE.BufferGeometry | THREE.Material | THREE.Texture>(o: T): T => {
    if ("dispose" in o && typeof (o as { dispose?: () => void }).dispose === "function") {
      disposables.push(o as unknown as { dispose: () => void });
    }
    return o;
  };

  const root = new THREE.Group();
  const southBlockGroup = new THREE.Group();
  const northBlockGroup = new THREE.Group();
  const avenuePropsGroup = new THREE.Group();
  const coastHorizonGroup = new THREE.Group();
  root.add(southBlockGroup, northBlockGroup, avenuePropsGroup, coastHorizonGroup);
  const puddlePos = new THREE.Vector3(-2.25, 0, 0.88);
  const contactTex = track(createSoftContactShadowTexture());
  const contactMat = track(
    new THREE.MeshBasicMaterial({
      map: contactTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );

  // Ground contact shadow disc following primary citizen character
  const citizenContactShadow = new THREE.Mesh(track(new THREE.PlaneGeometry(0.95, 0.95)), contactMat);
  citizenContactShadow.rotation.x = -Math.PI / 2;
  citizenContactShadow.position.set(-4.35, 0.166, 6.2);
  root.add(citizenContactShadow);

  // 1. ROAD NETWORK (`Main Avenue + Cross-Street Intersection at z = -23 + Seawall Promenade`)
  const roadMat = track(
    new THREE.MeshStandardMaterial({
      color: "#6b7078",
      roughness: 0.72,
      metalness: 0.05,
      envMapIntensity: 0.95,
    })
  );
  const crossRoadMat = track(
    new THREE.MeshStandardMaterial({
      color: "#6b7078",
      roughness: 0.72,
      metalness: 0.05,
      envMapIntensity: 0.95,
    })
  );
  const mainRoad = new THREE.Mesh(track(new THREE.PlaneGeometry(7.2, 86)), roadMat);
  mainRoad.rotation.x = -Math.PI / 2;
  mainRoad.position.set(0, 0, -17);
  mainRoad.receiveShadow = true;

  const crossRoad = new THREE.Mesh(track(new THREE.PlaneGeometry(92, 7.2)), crossRoadMat);
  crossRoad.rotation.x = -Math.PI / 2;
  crossRoad.position.set(0, 0.002, -23.0);
  crossRoad.receiveShadow = true;

  const promRoad = new THREE.Mesh(track(new THREE.PlaneGeometry(92, 8.0)), crossRoadMat);
  promRoad.rotation.x = -Math.PI / 2;
  promRoad.position.set(0, 0.003, -55.0);
  promRoad.receiveShadow = true;
  root.add(mainRoad, crossRoad, promRoad);

  // Sidewalk Quad Blocks (framing 4 city blocks cleanly around cross-intersection `z = -26.6..-19.4`)
  const sidewalkMat = track(
    new THREE.MeshStandardMaterial({
      color: "#cfc9be",
      roughness: 0.88,
      metalness: 0.02,
      envMapIntensity: 0.65,
    })
  );
  const swSpecs: Array<[number, number, number, number]> = [
    [-16.0, 4.0, 24.8, 46.8],  // SW block (`x = -3.6..-28.4`, `z = -19.4..+27.4`)
    [16.0, 4.0, 24.8, 46.8],   // SE block
    [-16.0, -39.0, 24.8, 24.8], // NW block (`z = -26.6..-51.4`)
    [16.0, -39.0, 24.8, 24.8],  // NE block (houses 2F Oversight Wing!)
    [0, -59.5, 92.0, 3.8],      // Seaside Promenade Esplanade
  ];
  swSpecs.forEach(([sx, sz, swWidth, sd]) => {
    const swMesh = new THREE.Mesh(track(new THREE.BoxGeometry(swWidth, 0.16, sd)), sidewalkMat);
    swMesh.position.set(sx, 0.08, sz);
    swMesh.receiveShadow = true;
    root.add(swMesh);
  });

  // Instanced Granite Curbs (`Main avenue + cross-street corners`)
  const curbMat = track(new THREE.MeshStandardMaterial({ color: "#8c8982", roughness: 0.86 }));
  const curbGeo = track(new THREE.BoxGeometry(0.26, 0.175, 1.48));
  const curbList: THREE.Matrix4[] = [];
  const tmpM = new THREE.Matrix4();
  for (let cz = -50.5; cz <= 25.5; cz += 1.5) {
    if (cz > -26.8 && cz < -19.2) continue; // Keep intersection opening clean
    curbList.push(tmpM.makeTranslation(-3.55, 0.088, cz).clone());
    curbList.push(tmpM.makeTranslation(3.55, 0.088, cz).clone());
  }
  const crossCurbRot = new THREE.Matrix4().makeRotationY(Math.PI / 2);
  for (let cx = -34.0; cx <= 34.0; cx += 1.5) {
    if (Math.abs(cx) < 3.6) continue;
    curbList.push(crossCurbRot.clone().setPosition(cx, 0.088, -19.35));
    curbList.push(crossCurbRot.clone().setPosition(cx, 0.088, -26.65));
  }
  const curbInst = new THREE.InstancedMesh(curbGeo, curbMat, curbList.length);
  curbList.forEach((m, i) => curbInst.setMatrixAt(i, m));
  curbInst.instanceMatrix.needsUpdate = true;
  curbInst.receiveShadow = true;
  root.add(curbInst);

  // Zebra Crosswalks (`South crosswalk z=+3.5 + Intersection crosswalks at z=-18.4, z=-27.6, x=±4.6`)
  const stripeMat = track(new THREE.MeshStandardMaterial({ color: "#dcd8cf", roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -1 }));
  const zebraGeo = track(new THREE.PlaneGeometry(0.46, 2.2));
  const zebraMatrices: THREE.Matrix4[] = [];
  [-18.3, 3.55, -27.7].forEach((zz) => {
    for (let i = 0; i < 6; i++) {
      zebraMatrices.push(new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(-2.45 + i * 0.98, 0.008, zz));
    }
  });
  const zebraInst = new THREE.InstancedMesh(zebraGeo, stripeMat, zebraMatrices.length);
  zebraMatrices.forEach((m, i) => zebraInst.setMatrixAt(i, m));
  zebraInst.instanceMatrix.needsUpdate = true;
  root.add(zebraInst);

  const dashMat = track(new THREE.MeshStandardMaterial({ color: "#d1a33f", roughness: 0.78, polygonOffset: true, polygonOffsetFactor: -1 }));
  const dashGeo = track(new THREE.PlaneGeometry(0.11, 1.75));
  const dashList: THREE.Matrix4[] = [];
  for (let dz = -52; dz <= 24; dz += 3.6) {
    if ((dz > 1.3 && dz < 5.6) || (dz > -29.2 && dz < -16.8)) continue;
    dashList.push(new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, 0.008, dz));
  }
  const dashInst = new THREE.InstancedMesh(dashGeo, dashMat, dashList.length);
  dashList.forEach((m, i) => dashInst.setMatrixAt(i, m));
  dashInst.instanceMatrix.needsUpdate = true;
  root.add(dashInst);

  // Storm Drainage Grates along curb gutters
  const grateMat = track(
    new THREE.MeshStandardMaterial({
      map: track(createDrainageGrateTexture()),
      roughness: 0.52,
      metalness: 0.45,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  const grateInst = new THREE.InstancedMesh(track(new THREE.PlaneGeometry(0.45, 0.72)), grateMat, 6);
  [-3.12, 3.12].forEach((gx, sIdx) => {
    [1.95, -9.5, -34.0].forEach((gz, i) => {
      grateInst.setMatrixAt(sIdx * 3 + i, new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(gx, 0.007, gz));
    });
  });
  grateInst.instanceMatrix.needsUpdate = true;
  root.add(grateInst);

  // 2. HERO CIVIC ISSUE: Subtly recessed broken asphalt hazard + crisp radiating cracks + inner rainwater puddle
  const potholeMaps = createPotholeAndRippleMaps();
  track(potholeMaps.map);
  track(potholeMaps.alphaMap);
  track(potholeMaps.puddleAlphaMap);
  track(potholeMaps.bumpMap);
  track(potholeMaps.rippleNormalTex);

  const craterMat = track(
    new THREE.MeshStandardMaterial({
      map: potholeMaps.map,
      alphaMap: potholeMaps.alphaMap,
      bumpMap: potholeMaps.bumpMap,
      bumpScale: 0.08,
      roughness: 0.84,
      metalness: 0.03,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  const craterGeo = track(new THREE.PlaneGeometry(1.98, 1.56, 20, 20));
  const cPos = craterGeo.attributes.position;
  for (let i = 0; i < cPos.count; i++) {
    const px = cPos.getX(i) / 0.99;
    const py = cPos.getY(i) / 0.78;
    const dist = Math.hypot(px, py);
    if (dist < 0.78) {
      const dip = Math.pow(Math.max(0, 1 - dist / 0.78), 1.4) * 0.034;
      cPos.setZ(i, -dip);
    }
  }
  craterGeo.computeVertexNormals();
  const craterMesh = new THREE.Mesh(craterGeo, craterMat);
  craterMesh.rotation.x = -Math.PI / 2;
  craterMesh.position.set(puddlePos.x, 0.011, puddlePos.z);
  craterMesh.receiveShadow = true;
  root.add(craterMesh);

  const puddleMat = track(
    new THREE.MeshStandardMaterial({
      color: "#1a2b3d",
      roughness: 0.06,
      metalness: 0.14,
      envMapIntensity: 1.55,
      normalMap: potholeMaps.rippleNormalTex,
      normalScale: new THREE.Vector2(0.065, 0.065),
      alphaMap: potholeMaps.puddleAlphaMap,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );
  const puddleMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(1.16, 0.94)), puddleMat);
  puddleMesh.rotation.x = -Math.PI / 2;
  puddleMesh.position.set(puddlePos.x, 0.008, puddlePos.z);
  root.add(puddleMesh);

  // Morning fresh asphalt repair patch (`fades smoothly over road break in Scene 05`)
  const repMaps = createRepairedAsphaltMaps();
  track(repMaps.map);
  track(repMaps.alphaMap);
  const patchMat = track(
    new THREE.MeshStandardMaterial({
      map: repMaps.map,
      alphaMap: repMaps.alphaMap,
      roughness: 0.7,
      metalness: 0.04,
      transparent: true,
      opacity: 0,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    })
  );
  const patchMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(2.15, 1.72)), patchMat);
  patchMesh.rotation.x = -Math.PI / 2;
  patchMesh.position.set(puddlePos.x, 0.014, puddlePos.z);
  patchMesh.receiveShadow = true;
  root.add(patchMesh);

  // Tapered Brand-Blue Architectural Telemetry Arc (`Kate Phone -> Ch3 AI Kiosk -> 2F Oversight Monitor`)
  const arcCanvas = document.createElement("canvas");
  arcCanvas.width = 512;
  arcCanvas.height = 64;
  const actx = arcCanvas.getContext("2d")!;
  const grad = actx.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0, "rgba(37,99,235,0.14)");
  grad.addColorStop(0.45, "rgba(59,130,246,0.92)");
  grad.addColorStop(0.55, "rgba(191,219,254,1)");
  grad.addColorStop(0.65, "rgba(59,130,246,0.92)");
  grad.addColorStop(1, "rgba(37,99,235,0.14)");
  actx.fillStyle = grad;
  actx.fillRect(0, 0, 512, 64);
  const pulseTex = track(new THREE.CanvasTexture(arcCanvas));
  pulseTex.wrapS = THREE.RepeatWrapping;
  pulseTex.wrapT = THREE.ClampToEdgeWrapping;
  pulseTex.repeat.set(6, 1);

  const signalCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-3.96, 1.48, 1.24),
    new THREE.Vector3(-1.2, 3.3, -4.2),
    new THREE.Vector3(4.65, 2.72, -13.2),
    new THREE.Vector3(10.2, 5.4, -24.5),
    new THREE.Vector3(17.2, 5.35, -34.0),
    officeMonitorPos.clone(),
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
  const signalTube = new THREE.Mesh(track(new THREE.TubeGeometry(signalCurve, 84, 0.022, 8, false)), signalMat);
  signalTube.visible = false;
  root.add(signalTube);

  // Motivated Ch4 -> Ch5 Work-Order Dispatch Signal Ribbon (`2F Monitor Window -> Intersection -> Pre-Dawn JCB Workzone`)
  const dispatchCurve = new THREE.CatmullRomCurve3([
    officeMonitorPos.clone(),
    new THREE.Vector3(18.6, 5.2, -33.2),
    new THREE.Vector3(5.6, 4.35, -23.8),
    new THREE.Vector3(1.6, 2.85, -10.0),
    new THREE.Vector3(-1.45, 1.42, -1.1),
  ]);
  const dispatchMat = track(
    new THREE.MeshBasicMaterial({
      map: pulseTex,
      color: "#38bdf8",
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const dispatchTube = new THREE.Mesh(track(new THREE.TubeGeometry(dispatchCurve, 88, 0.024, 8, false)), dispatchMat);
  dispatchTube.visible = false;
  root.add(dispatchTube);

  // Sleek Architectural Civic Extraction Totem (`Scene 03`: slender chamfered glass-and-steel hub beside corner plaza)
  const steelMat = track(new THREE.MeshStandardMaterial({ color: "#1d2430", roughness: 0.35, metalness: 0.78 }));

  const ch3Kiosk = new THREE.Group();
  ch3Kiosk.position.set(4.75, 0.16, -13.2);
  ch3Kiosk.rotation.y = -0.58;
  const k3Plinth = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 0.08, 0.38)), steelMat);
  k3Plinth.position.y = 0.04;
  const k3Stem = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 1.38, 0.1)), steelMat);
  k3Stem.position.set(0, 0.72, -0.02);
  const k3Bezel = new THREE.Mesh(track(new THREE.BoxGeometry(1.62, 1.04, 0.055)), steelMat);
  k3Bezel.position.set(0, 1.56, 0);
  const k3Screen = new THREE.Mesh(
    track(new THREE.PlaneGeometry(1.52, 0.94)),
    track(new THREE.MeshBasicMaterial({ map: screens?.understandingTexture || null }))
  );
  k3Screen.position.set(0, 1.56, 0.032);
  const k3Shadow = new THREE.Mesh(track(new THREE.PlaneGeometry(1.5, 0.65)), contactMat);
  k3Shadow.rotation.x = -Math.PI / 2;
  k3Shadow.position.y = 0.005;
  ch3Kiosk.add(k3Plinth, k3Stem, k3Bezel, k3Screen, k3Shadow);
  root.add(ch3Kiosk);

  // Compact Scene 05 Curbside Accountability Marker + Dawn Safety Barricades (`fades on cleanly in Scene 05`)
  const ch5Board = new THREE.Group();
  ch5Board.position.set(-4.35, 0.16, -2.9);
  ch5Board.rotation.y = 0.32;
  const b5Plinth = new THREE.Mesh(track(new THREE.BoxGeometry(0.85, 0.07, 0.34)), steelMat);
  b5Plinth.position.y = 0.035;
  const b5Stem = new THREE.Mesh(track(new THREE.BoxGeometry(0.2, 1.08, 0.08)), steelMat);
  b5Stem.position.set(0, 0.56, -0.015);
  const b5Bezel = new THREE.Mesh(track(new THREE.BoxGeometry(1.48, 0.86, 0.05)), steelMat);
  b5Bezel.position.set(0, 1.32, 0);
  const b5Screen = new THREE.Mesh(
    track(new THREE.PlaneGeometry(1.38, 0.78)),
    track(new THREE.MeshBasicMaterial({ map: screens?.resolutionTexture || null }))
  );
  b5Screen.position.set(0, 1.32, 0.03);
  const b5Shadow = new THREE.Mesh(track(new THREE.PlaneGeometry(1.4, 0.58)), contactMat);
  b5Shadow.rotation.x = -Math.PI / 2;
  b5Shadow.position.y = 0.005;
  ch5Board.add(b5Plinth, b5Stem, b5Bezel, b5Screen, b5Shadow);
  ch5Board.visible = false;
  root.add(ch5Board);

  const ch5BarriersGroup = new THREE.Group();
  ch5BarriersGroup.visible = false;
  root.add(ch5BarriersGroup);

  // Scene 05 Active Municipal Repair Zone: Articulated Yellow JCB Backhoe Loader + Safety Cones + Road Work Sign
  const jcbYellowMat = track(new THREE.MeshStandardMaterial({ color: "#eab308", roughness: 0.42, metalness: 0.25 }));
  const jcbSteelMat = track(new THREE.MeshStandardMaterial({ color: "#1e2530", roughness: 0.48, metalness: 0.65 }));
  const jcbTireMat = track(new THREE.MeshStandardMaterial({ color: "#14171c", roughness: 0.88, metalness: 0.05 }));
  const jcbCabGlassMat = track(new THREE.MeshStandardMaterial({ color: "#8cb8de", roughness: 0.16, metalness: 0.55, transparent: true, opacity: 0.68 }));
  const coneOrangeMat = track(new THREE.MeshStandardMaterial({ color: "#ea580c", roughness: 0.58, metalness: 0.05 }));
  const coneWhiteMat = track(new THREE.MeshStandardMaterial({ color: "#f8fafc", roughness: 0.42, metalness: 0.05 }));
  const jcbBeaconMat = track(new THREE.MeshStandardMaterial({ color: "#f59e0b", emissive: "#f59e0b", emissiveIntensity: 1.4, roughness: 0.2 }));

  const jcbGroup = new THREE.Group();
  // Positioned cleanly in road work lane (`x = -0.75, z = -1.72`) angled cleanly toward road patch (-2.25, 0, 0.88) without barrier overlap
  jcbGroup.position.set(-0.72, 0, -1.72);
  jcbGroup.rotation.y = 2.74;

  // Heavy lower chassis & 4 industrial rubber wheels grounded on y = 0
  const jcbChassis = new THREE.Mesh(track(new THREE.BoxGeometry(1.14, 0.44, 2.34)), jcbSteelMat);
  jcbChassis.position.set(0, 0.56, 0);
  const jcbEngineHood = new THREE.Mesh(track(new THREE.BoxGeometry(0.92, 0.54, 1.06)), jcbYellowMat);
  jcbEngineHood.position.set(0, 1.02, 0.6);
  const jcbNoseCap = new THREE.Mesh(track(new THREE.BoxGeometry(0.9, 0.36, 0.32)), jcbYellowMat);
  jcbNoseCap.position.set(0, 0.94, 1.16);
  jcbNoseCap.rotation.x = 0.24;
  const jcbExhaust = new THREE.Mesh(track(new THREE.CylinderGeometry(0.038, 0.045, 0.52, 8)), jcbSteelMat);
  jcbExhaust.position.set(0.28, 1.48, 0.52);
  const jcbGrill = new THREE.Mesh(track(new THREE.BoxGeometry(0.8, 0.4, 0.06)), jcbSteelMat);
  jcbGrill.position.set(0, 0.94, 1.32);

  const jcbCabFrame = new THREE.Mesh(track(new THREE.BoxGeometry(1.06, 1.02, 1.02)), jcbCabGlassMat);
  jcbCabFrame.position.set(0, 1.36, -0.32);
  const jcbCabPillars = [
    [-0.5, 1.36, 0.16], [0.5, 1.36, 0.16],
    [-0.5, 1.36, -0.8], [0.5, 1.36, -0.8],
  ].map(([px, py, pz]) => {
    const pil = new THREE.Mesh(track(new THREE.BoxGeometry(0.07, 1.04, 0.07)), jcbSteelMat);
    pil.position.set(px, py, pz);
    return pil;
  });
  const jcbCabRoof = new THREE.Mesh(track(new THREE.BoxGeometry(1.16, 0.1, 1.12)), jcbYellowMat);
  jcbCabRoof.position.set(0, 1.92, -0.32);
  const jcbBeacon = new THREE.Mesh(track(new THREE.CylinderGeometry(0.055, 0.065, 0.14, 10)), jcbBeaconMat);
  jcbBeacon.position.set(0, 2.04, -0.22);

  // Wheel pairs (Front radius 0.36, Rear heavy tractor radius 0.5 cleanly seated y=0) + lug hub caps
  const fTireGeo = track(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 18));
  const fRimGeo = track(new THREE.CylinderGeometry(0.2, 0.2, 0.28, 12));
  const hubCapGeo = track(new THREE.CylinderGeometry(0.09, 0.09, 0.31, 10));
  const rTireGeo = track(new THREE.CylinderGeometry(0.5, 0.5, 0.34, 20));
  const rRimGeo = track(new THREE.CylinderGeometry(0.27, 0.27, 0.36, 12));
  const rHubGeo = track(new THREE.CylinderGeometry(0.12, 0.12, 0.39, 10));
  [[-0.62, 0.84], [0.62, 0.84]].forEach(([wx, wz]) => {
    const t = new THREE.Mesh(fTireGeo, jcbTireMat);
    t.rotation.z = Math.PI / 2;
    t.position.set(wx, 0.36, wz);
    const r = new THREE.Mesh(fRimGeo, jcbYellowMat);
    r.rotation.z = Math.PI / 2;
    r.position.set(wx, 0.36, wz);
    const h = new THREE.Mesh(hubCapGeo, jcbSteelMat);
    h.rotation.z = Math.PI / 2;
    h.position.set(wx, 0.36, wz);
    jcbGroup.add(t, r, h);
  });
  [[-0.66, -0.68], [0.66, -0.68]].forEach(([wx, wz]) => {
    const t = new THREE.Mesh(rTireGeo, jcbTireMat);
    t.rotation.z = Math.PI / 2;
    t.position.set(wx, 0.5, wz);
    const r = new THREE.Mesh(rRimGeo, jcbYellowMat);
    r.rotation.z = Math.PI / 2;
    r.position.set(wx, 0.5, wz);
    const h = new THREE.Mesh(rHubGeo, jcbSteelMat);
    h.rotation.z = Math.PI / 2;
    h.position.set(wx, 0.5, wz);
    jcbGroup.add(t, r, h);
  });

  // Interior operator cab seat & steering wheel silhouette inside glass cab
  const jcbSeat = new THREE.Mesh(track(new THREE.BoxGeometry(0.38, 0.44, 0.32)), jcbTireMat);
  jcbSeat.position.set(0, 1.15, -0.34);
  const jcbWheelStem = new THREE.Mesh(track(new THREE.CylinderGeometry(0.025, 0.03, 0.34, 8)), jcbSteelMat);
  jcbWheelStem.position.set(0, 1.24, -0.04);
  jcbWheelStem.rotation.x = 0.45;
  const jcbSteerRim = new THREE.Mesh(track(new THREE.TorusGeometry(0.11, 0.018, 6, 12)), jcbTireMat);
  jcbSteerRim.position.set(0, 1.38, 0.04);
  jcbSteerRim.rotation.x = Math.PI / 2 - 0.45;
  jcbGroup.add(jcbSeat, jcbWheelStem, jcbSteerRim);

  // Grounded rear hydraulic stabilizer outriggers
  [-0.76, 0.76].forEach((ox) => {
    const leg = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.72, 0.13)), jcbSteelMat);
    leg.position.set(ox, 0.38, -1.16);
    leg.rotation.z = ox < 0 ? 0.24 : -0.24;
    const pad = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.05, 0.24)), jcbSteelMat);
    pad.position.set(ox * 1.1, 0.025, -1.16);
    jcbGroup.add(leg, pad);
  });

  // Front Loader Shovel Assembly + Dual Chrome Hydraulic Rams
  const frontShovelArm = new THREE.Mesh(track(new THREE.BoxGeometry(0.94, 0.12, 0.86)), jcbYellowMat);
  frontShovelArm.position.set(0, 0.58, 1.38);
  frontShovelArm.rotation.x = 0.25;
  const frontLoaderCyl = new THREE.Mesh(track(new THREE.CylinderGeometry(0.035, 0.04, 0.76, 8)), coneWhiteMat);
  frontLoaderCyl.position.set(0, 0.74, 1.36);
  frontLoaderCyl.rotation.x = 0.68;
  const frontShovelBucket = new THREE.Mesh(track(new THREE.BoxGeometry(1.34, 0.38, 0.5)), jcbSteelMat);
  frontShovelBucket.position.set(0, 0.24, 1.86);
  jcbGroup.add(frontShovelArm, frontLoaderCyl, frontShovelBucket);

  // Rear Articulated Backhoe Excavator Arm (`boom -> dipper -> toothed steel bucket + hydraulic cylinder`)
  const jcbHitchPivot = new THREE.Group();
  jcbHitchPivot.position.set(0, 0.7, -1.22);
  const boomArm = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 1.42, 0.2)), jcbYellowMat);
  boomArm.position.set(0, 0.64, -0.34);
  boomArm.rotation.x = -0.46;
  const boomCylinder = new THREE.Mesh(track(new THREE.CylinderGeometry(0.045, 0.055, 0.88, 8)), coneWhiteMat);
  boomCylinder.position.set(0, 0.48, -0.18);
  boomCylinder.rotation.x = -0.35;
  jcbHitchPivot.add(boomArm, boomCylinder);

  const dipperPivot = new THREE.Group();
  dipperPivot.position.set(0, 1.2, -0.68);
  const dipperStick = new THREE.Mesh(track(new THREE.BoxGeometry(0.15, 1.32, 0.17)), jcbSteelMat);
  dipperStick.position.set(0, -0.56, -0.44);
  dipperStick.rotation.x = 0.66;
  const dipperCyl = new THREE.Mesh(track(new THREE.CylinderGeometry(0.038, 0.045, 0.78, 8)), coneWhiteMat);
  dipperCyl.position.set(0, -0.32, -0.16);
  dipperCyl.rotation.x = 0.62;
  const scoopBucket = new THREE.Mesh(track(new THREE.BoxGeometry(0.44, 0.34, 0.46)), jcbSteelMat);
  scoopBucket.position.set(0, -1.14, -0.8);
  scoopBucket.rotation.x = 0.35;
  [-0.16, -0.055, 0.055, 0.16].forEach((tx) => {
    const tooth = new THREE.Mesh(track(new THREE.BoxGeometry(0.05, 0.06, 0.14)), coneWhiteMat);
    tooth.position.set(tx, -1.26, -1.04);
    tooth.rotation.x = 0.45;
    dipperPivot.add(tooth);
  });
  dipperPivot.add(dipperStick, dipperCyl, scoopBucket);
  jcbHitchPivot.add(dipperPivot);
  jcbGroup.add(
    jcbHitchPivot,
    jcbChassis,
    jcbEngineHood,
    jcbNoseCap,
    jcbExhaust,
    jcbGrill,
    jcbCabFrame,
    jcbCabRoof,
    jcbBeacon,
    ...jcbCabPillars
  );

  const jcbShadow = new THREE.Mesh(track(new THREE.PlaneGeometry(2.3, 4.0)), contactMat);
  jcbShadow.rotation.x = -Math.PI / 2;
  jcbShadow.position.set(0, 0.012, -0.15);
  jcbGroup.add(jcbShadow);
  ch5BarriersGroup.add(jcbGroup);

  // Instanced Reflective Road Safety Cones framing perimeter cleanly clear of workers and JCB wheels
  const conePositions: Array<[number, number]> = [
    [-3.18, 2.55],
    [-1.4, 2.55],
    [-0.1, 1.35],
    [-0.1, -0.2],
    [-2.45, -2.85],
    [-3.25, -2.85],
  ];
  const coneBaseInst = new THREE.InstancedMesh(track(new THREE.BoxGeometry(0.36, 0.04, 0.36)), jcbSteelMat, conePositions.length);
  const coneBodyInst = new THREE.InstancedMesh(track(new THREE.ConeGeometry(0.15, 0.56, 12)), coneOrangeMat, conePositions.length);
  const coneBandInst = new THREE.InstancedMesh(track(new THREE.CylinderGeometry(0.085, 0.115, 0.14, 12)), coneWhiteMat, conePositions.length);
  conePositions.forEach(([cx, cz], i) => {
    coneBaseInst.setMatrixAt(i, new THREE.Matrix4().makeTranslation(cx, 0.02, cz));
    coneBodyInst.setMatrixAt(i, new THREE.Matrix4().makeTranslation(cx, 0.3, cz));
    coneBandInst.setMatrixAt(i, new THREE.Matrix4().makeTranslation(cx, 0.34, cz));
  });
  coneBaseInst.instanceMatrix.needsUpdate = true;
  coneBodyInst.instanceMatrix.needsUpdate = true;
  coneBandInst.instanceMatrix.needsUpdate = true;
  ch5BarriersGroup.add(coneBaseInst, coneBodyInst, coneBandInst);

  // 3. ARCHITECTURAL BACKING MASSES + RECESSED WARM INTERIOR WINDOWS + BRICK/SLATE ROOFS
  const brickCoreMat = track(
    new THREE.MeshStandardMaterial({
      color: "#8e7967",
      roughness: 0.9,
      metalness: 0.02,
      envMapIntensity: 0.48,
    })
  );
  const concreteRoofMat = track(
    new THREE.MeshStandardMaterial({
      color: "#3d4654",
      roughness: 0.88,
      metalness: 0.04,
      envMapIntensity: 0.42,
    })
  );
  // Warm subtle recessed interior room illumination visible behind real glazed window sashes
  const warmRoomBackMat = track(
    new THREE.MeshStandardMaterial({
      color: "#3d2b1d",
      emissive: "#ffb05c",
      emissiveIntensity: 0.85,
      roughness: 0.88,
    })
  );
  const coolRoomBackMat = track(
    new THREE.MeshStandardMaterial({
      color: "#1b2433",
      emissive: "#486588",
      emissiveIntensity: 0.24,
      roughness: 0.9,
    })
  );

  // Solid masonry volumes set 0.55m cleanly behind facade planes (`NE opens at z=-29..-39 so 2F Office sees live intersection!`)
  const buildingCores: Array<[number, number, number, number, number, number]> = [
    [-16.8, 0.16, 0.2, 18.8, 33.4, 15.8],   // SW district block
    [16.8, 0.16, 0.2, 18.8, 33.4, 15.8],    // SE district block
    [-16.8, 0.16, -40.2, 18.8, 21.6, 15.8], // NW block
    [12.8, 0.16, -45.5, 10.8, 11.0, 15.8],  // NE rear tall apartment block (`z = -40..-51`)
    [12.8, 0.16, -34.5, 10.8, 10.2, 3.8],   // NE low 1F commercial plinth (`leaves 2F Office panoramic west view open!`)
  ];
  buildingCores.forEach(([bx, by, bz, bw, bd, bh]) => {
    const body = new THREE.Mesh(track(new THREE.BoxGeometry(bw, bh, bd)), brickCoreMat);
    body.position.set(bx, by + bh * 0.5, bz);
    body.castShadow = bh > 6;
    body.receiveShadow = true;

    const roofCap = new THREE.Mesh(track(new THREE.BoxGeometry(bw + 0.4, 0.35, bd + 0.4)), concreteRoofMat);
    roofCap.position.set(bx, by + bh + 0.18, bz);
    roofCap.receiveShadow = true;
    root.add(body, roofCap);

    if (bh > 8) {
      const penthouse = new THREE.Mesh(track(new THREE.BoxGeometry(bw * 0.32, 2.3, bd * 0.24)), brickCoreMat);
      penthouse.position.set(bx, by + bh + 1.15, bz);
      root.add(penthouse);
    }
  });

  // Recessed interior room planes (`strictly bounded inside brick cores behind 3D window sashes`)
  const warmIntGeo = track(new THREE.PlaneGeometry(2.1, 2.3));
  const warmIntList: THREE.Matrix4[] = [];
  const coolIntList: THREE.Matrix4[] = [];
  for (const side of [-1, 1] as const) {
    const rx = side * 7.2;
    const ryRot = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    for (let z = 14.0; z >= -48.5; z -= 3.0) {
      if (z > -29.6 && z < -16.4) continue;
      [2.1, 6.2, 10.2, 14.2].forEach((floorY, fIdx) => {
        const isWarm = (Math.abs(Math.round(z)) + fIdx + (side > 0 ? 1 : 0)) % 3 === 0 || floorY < 3;
        const m = new THREE.Matrix4().makeRotationY(ryRot).setPosition(rx, 0.16 + floorY, z);
        if (isWarm) warmIntList.push(m);
        else coolIntList.push(m);
      });
    }
    // Cross-street window interiors (`z = -16.75` both sides; `z = -29.25` NW side ONLY so NE open window approach stays unobstructed!)
    for (const cx of [8.5, 11.5, 14.5, 17.5, 20.5, 23.5]) {
      [2.1, 6.2, 10.2, 14.2].forEach((floorY, fIdx) => {
        const isWarm = (cx + fIdx) % 3 === 0 || floorY < 3;
        const mA = new THREE.Matrix4().makeRotationY(Math.PI).setPosition(side * cx, 0.16 + floorY, -16.75);
        if (isWarm) warmIntList.push(mA);
        else coolIntList.push(mA);
        if (side < 0) {
          const mB = new THREE.Matrix4().makeRotationY(0).setPosition(-cx, 0.16 + floorY, -29.25);
          if (isWarm) warmIntList.push(mB);
          else coolIntList.push(mB);
        }
      });
    }
  }
  const warmIntInst = new THREE.InstancedMesh(warmIntGeo, warmRoomBackMat, warmIntList.length);
  warmIntList.forEach((m, i) => warmIntInst.setMatrixAt(i, m));
  warmIntInst.instanceMatrix.needsUpdate = true;
  const coolIntInst = new THREE.InstancedMesh(warmIntGeo, coolRoomBackMat, coolIntList.length);
  coolIntList.forEach((m, i) => coolIntInst.setMatrixAt(i, m));
  coolIntInst.instanceMatrix.needsUpdate = true;
  root.add(warmIntInst, coolIntInst);

  // 4. COASTAL OCEAN HORIZON + HEADLANDS (`z < -61`)
  const seaMat = track(
    new THREE.MeshStandardMaterial({
      color: "#163854",
      roughness: 0.15,
      metalness: 0.18,
      envMapIntensity: 1.35,
      normalMap: potholeMaps.rippleNormalTex,
      normalScale: new THREE.Vector2(0.05, 0.05),
    })
  );
  const seaMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(420, 220)), seaMat);
  seaMesh.rotation.x = -Math.PI / 2;
  seaMesh.position.set(0, -0.35, -172);
  coastHorizonGroup.add(seaMesh);

  // Coastal basalt seawall concrete parapet along promenade (`z = -61.3`)
  const parapet = new THREE.Mesh(track(new THREE.BoxGeometry(92, 0.78, 0.36)), sidewalkMat);
  parapet.position.set(0, 0.55, -61.3);
  parapet.receiveShadow = true;
  coastHorizonGroup.add(parapet);
  // Coastal headland silhouette across bay (`calm horizon closure`)
  const headlandMat = track(new THREE.MeshStandardMaterial({ color: "#27374b", roughness: 0.95 }));
  const hillA = new THREE.Mesh(track(new THREE.ConeGeometry(42, 18, 9)), headlandMat);
  hillA.scale.set(2.2, 1, 1.1);
  hillA.position.set(-55, 6.5, -210);
  const hillB = new THREE.Mesh(track(new THREE.ConeGeometry(54, 22, 9)), headlandMat);
  hillB.scale.set(2.5, 1, 1.2);
  hillB.position.set(68, 8.2, -225);
  coastHorizonGroup.add(hillA, hillB);

  // Overhead Practical Streetlights & Dusk-Dawn Lights (`single shadow map architecture -> 60 FPS`)
  const heroLampLight = new THREE.SpotLight("#ffbe76", 26, 22, Math.PI * 0.44, 0.65, 1.3);
  heroLampLight.position.set(-3.1, 4.9, 2.5);
  heroLampLight.target.position.set(-2.25, 0.0, 0.88);
  heroLampLight.castShadow = false;
  root.add(heroLampLight, heroLampLight.target);

  const cornerLampLight = new THREE.PointLight("#ffc784", 18, 28, 1.35);
  cornerLampLight.position.set(3.1, 4.7, -18.5);
  root.add(cornerLampLight);

  // Overhead Utility Cables (`smooth catenary sag across utility poles`)
  const wireMat = track(new THREE.MeshBasicMaterial({ color: "#151a24" }));
  const poleTopCoords: Array<[THREE.Vector3, THREE.Vector3]> = [
    [new THREE.Vector3(-4.0, 5.75, 11.0), new THREE.Vector3(-4.0, 5.75, -16.5)],
    [new THREE.Vector3(-4.0, 5.75, -16.5), new THREE.Vector3(4.0, 5.75, -16.5)],
    [new THREE.Vector3(4.0, 5.75, 8.0), new THREE.Vector3(4.0, 5.75, -16.5)],
    [new THREE.Vector3(-4.0, 5.75, -29.0), new THREE.Vector3(-4.0, 5.75, -51.0)],
  ];
  poleTopCoords.forEach(([a, b]) => {
    for (const sagOffset of [0.35, 0.58]) {
      const mid = a.clone().lerp(b, 0.5);
      mid.y -= sagOffset;
      const curve = new THREE.CatmullRomCurve3([a, mid, b]);
      const wire = new THREE.Mesh(track(new THREE.TubeGeometry(curve, 16, 0.014, 5, false)), wireMat);
      root.add(wire);
    }
  });

  let tukTuk: THREE.Group | null = null;
  let sedan: THREE.Group | null = null;

  const commSouthList: PlacementSpec[] = [];
  const commNorthList: PlacementSpec[] = [];
  const aptSouthList: PlacementSpec[] = [];
  const aptNorthList: PlacementSpec[] = [];
  const corniceSouthList: PlacementSpec[] = [];
  const corniceNorthList: PlacementSpec[] = [];
  const airconList: PlacementSpec[] = [];
  const secLightList: PlacementSpec[] = [];

  for (const side of [-1, 1] as const) {
    const fx = side * 6.82;
    const rotY = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    const zSlots = [
      9.5, 6.5, 3.5, 0.5, -2.5, -5.5, -8.5, -11.5, -14.5,
      -31.0, -34.0, -37.0, -40.0, -43.0, -46.0, -49.0,
    ];
    zSlots.forEach((bz, idx) => {
      if (side > 0 && bz <= -30.5 && bz >= -38.5) return;
      const pattern = (idx + (side > 0 ? 1 : 0)) % 2;
      const spec: PlacementSpec = { x: fx, y: 1.0, z: bz, rotY };
      const isSouth = bz > -18;
      if (pattern === 0) {
        if (isSouth) commSouthList.push(spec);
        else commNorthList.push(spec);
      } else {
        if (isSouth) aptSouthList.push(spec);
        else aptNorthList.push(spec);
      }

      const cSpec = { x: fx + side * 0.04, y: 16.0, z: bz, rotY };
      if (isSouth) corniceSouthList.push(cSpec);
      else corniceNorthList.push(cSpec);

      if (idx % 4 === 0 && bz >= -34 && bz <= 7) {
        airconList.push({ x: fx - side * 0.25, y: 4.35, z: bz + 0.85, rotY });
      }
      if (pattern === 0 && idx % 4 === 0 && bz >= -34 && bz <= 7) {
        secLightList.push({ x: fx - side * 0.18, y: 3.35, z: bz, rotY });
      }
    });
  }

  for (const cx of [-14.5, -11.5, -8.5, 8.5, 11.5]) {
    aptNorthList.push({ x: cx, y: 1.0, z: -17.1, rotY: Math.PI });
    corniceNorthList.push({ x: cx, y: 16.0, z: -17.1, rotY: Math.PI });
    if (cx < 0) {
      commNorthList.push({ x: cx, y: 1.0, z: -28.9, rotY: 0 });
      corniceNorthList.push({ x: cx, y: 16.0, z: -28.9, rotY: 0 });
    }
  }

  const poleList: PlacementSpec[] = [
    { x: -4.0, y: 0.16, z: 11.0, rotY: Math.PI / 2 },
    { x: -4.0, y: 0.16, z: -16.5, rotY: Math.PI / 2 },
    { x: 4.0, y: 0.16, z: -16.5, rotY: -Math.PI / 2 },
    { x: 4.0, y: 0.16, z: 8.0, rotY: -Math.PI / 2 },
    { x: -4.0, y: 0.16, z: -29.0, rotY: Math.PI / 2 },
    { x: -4.0, y: 0.16, z: -51.0, rotY: Math.PI / 2 },
  ];

  const lamp1List: PlacementSpec[] = [
    { x: -3.75, y: 0.16, z: 7.4, rotY: Math.PI / 2 },
    { x: -3.75, y: 0.16, z: -10.5, rotY: Math.PI / 2 },
    { x: 3.75, y: 0.16, z: 5.5, rotY: -Math.PI / 2 },
    { x: 3.75, y: 0.16, z: -8.5, rotY: -Math.PI / 2 },
    { x: 3.75, y: 0.16, z: -32.0, rotY: -Math.PI / 2 },
  ];

  const lamp2List: PlacementSpec[] = [
    { x: -12.0, y: 0.16, z: -58.2, rotY: 0 },
    { x: -4.2, y: 0.16, z: -58.2, rotY: 0 },
    { x: 4.2, y: 0.16, z: -58.2, rotY: 0 },
    { x: 12.0, y: 0.16, z: -58.2, rotY: 0 },
  ];

  const benchList: PlacementSpec[] = [
    { x: -5.3, y: 0.16, z: -8.2, rotY: Math.PI / 2 },
    { x: 5.3, y: 0.16, z: -11.5, rotY: -Math.PI / 2 },
    { x: -5.5, y: 0.16, z: -58.2, rotY: Math.PI },
    { x: 6.5, y: 0.16, z: -58.2, rotY: Math.PI },
  ];

  const jacarandaList: PlacementSpec[] = [
    { x: -5.4, y: 0.16, z: -13.5, rotY: -0.9 },
    { x: 5.4, y: 0.16, z: -3.8, rotY: 1.2 },
  ];

  const manholeList: PlacementSpec[] = [
    { x: 0.95, y: 0.008, z: 2.4 },
    { x: -1.1, y: 0.008, z: -13.0 },
    { x: 0.4, y: 0.008, z: -23.0 },
  ];

  const planterList: PlacementSpec[] = [
    { x: -5.9, y: 0.16, z: 1.8, rotY: Math.PI / 2 },
    { x: 5.9, y: 0.16, z: -6.5, rotY: -Math.PI / 2 },
    { x: -5.9, y: 0.16, z: -32.0, rotY: Math.PI / 2 },
  ];

  const powerBoxList: PlacementSpec[] = [
    { x: -4.25, y: 0.16, z: -15.8, rotY: Math.PI / 2 },
    { x: 4.25, y: 0.16, z: -29.6, rotY: -Math.PI / 2 },
  ];

  const boulderList: PlacementSpec[] = [];
  for (let bx = -22.5; bx <= 22.5; bx += 7.5) {
    boulderList.push({
      x: bx + Math.sin(bx) * 0.6,
      y: -0.35,
      z: -63.0 - Math.abs(Math.cos(bx)) * 1.2,
      rotY: bx * 0.7,
      scale: 1.45 + Math.abs(Math.sin(bx * 1.3)) * 0.75,
    });
  }

  let stage1Done = false;
  let stage2CriticalDone = false;
  let stage2Done = false;

  const prebuildStage1Async = async (maxAnisotropy: number) => {
    if (stage1Done) return;
    stage1Done = true;

    const [
      aDiff, aNor, aRough,
      sDiff, sNor, sRough,
      commSouthB, commNorthB, aptSouthB, aptNorthB, lamp1B, tukAsset,
    ] = await Promise.all([
      loadPbrTexture("/story/assets/textures/asphalt_diff.webp", { isColor: true, repeatX: 2.5, repeatY: 28, maxAnisotropy }),
      loadPbrTexture("/story/assets/textures/asphalt_nor.webp", { repeatX: 2.5, repeatY: 28, maxAnisotropy }),
      loadPbrTexture("/story/assets/textures/asphalt_rough.webp", { repeatX: 2.5, repeatY: 28, maxAnisotropy }),
      loadPbrTexture("/story/assets/textures/sidewalk_diff.webp", { isColor: true, repeatX: 4, repeatY: 26, maxAnisotropy }),
      loadPbrTexture("/story/assets/textures/sidewalk_nor.webp", { repeatX: 4, repeatY: 26, maxAnisotropy }),
      loadPbrTexture("/story/assets/textures/sidewalk_rough.webp", { repeatX: 4, repeatY: 26, maxAnisotropy }),
      createInstancedCityBatch("/story/assets/city/bld_commercial_01.glb", 15.0, commSouthList, maxAnisotropy, track, { castShadow: false }),
      createInstancedCityBatch("/story/assets/city/bld_commercial_01.glb", 15.0, commNorthList, maxAnisotropy, track, { castShadow: false }),
      createInstancedCityBatch("/story/assets/city/bld_apartment_01.glb", 15.0, aptSouthList, maxAnisotropy, track, { castShadow: false }),
      createInstancedCityBatch("/story/assets/city/bld_apartment_01.glb", 15.0, aptNorthList, maxAnisotropy, track, { castShadow: false }),
      createInstancedCityBatch("/story/assets/env/street_lamp_01.glb", 4.9, lamp1List, maxAnisotropy, track, { castShadow: false }),
      loadNormalizedEnvAsset("/story/assets/env/tuk-tuk.glb", { targetHeightMeters: 1.78, maxAnisotropy, castShadow: false }),
    ]);

    const caDiff = track(aDiff.clone());
    caDiff.repeat.set(32, 2.6);
    caDiff.needsUpdate = true;
    const caNor = track(aNor.clone());
    caNor.repeat.set(32, 2.6);
    caNor.needsUpdate = true;
    const caRough = track(aRough.clone());
    caRough.repeat.set(32, 2.6);
    caRough.needsUpdate = true;

    roadMat.map = aDiff;
    roadMat.normalMap = aNor;
    roadMat.normalScale.set(1.15, 1.15);
    roadMat.roughnessMap = aRough;
    roadMat.color.set("#b8bec7");
    roadMat.needsUpdate = true;

    crossRoadMat.map = caDiff;
    crossRoadMat.normalMap = caNor;
    crossRoadMat.normalScale.set(1.15, 1.15);
    crossRoadMat.roughnessMap = caRough;
    crossRoadMat.color.set("#b8bec7");
    crossRoadMat.needsUpdate = true;

    sidewalkMat.map = sDiff;
    sidewalkMat.normalMap = sNor;
    sidewalkMat.normalScale.set(0.95, 0.95);
    sidewalkMat.roughnessMap = sRough;
    sidewalkMat.color.set("#b0aba2");
    sidewalkMat.needsUpdate = true;

    southBlockGroup.add(commSouthB.group, aptSouthB.group);
    northBlockGroup.add(commNorthB.group, aptNorthB.group);
    root.add(lamp1B.group);

    tukTuk = tukAsset.group;
    tukTuk.position.set(1.25, 0, 12.0);
    tukTuk.rotation.y = Math.PI;
    const tukShadow = new THREE.Mesh(track(new THREE.PlaneGeometry(1.5, 2.5)), contactMat);
    tukShadow.rotation.x = -Math.PI / 2;
    tukShadow.position.y = 0.009;
    tukTuk.add(tukShadow);
    avenuePropsGroup.add(tukTuk);
  };

  // Wave 2A: skyline trim, barriers & trees in one fast parallel batch returning new nodes
  const prebuildStage2CriticalAsync = async (
    maxAnisotropy: number,
    startHidden = false
  ): Promise<THREE.Object3D[]> => {
    if (stage2CriticalDone) return [];
    stage2CriticalDone = true;

    const [corniceSouthB, corniceNorthB, jacB, barrierB] = await Promise.all([
      createInstancedCityBatch("/story/assets/city/bld_cornice_cap.glb", 1.35, corniceSouthList, maxAnisotropy, track, { castShadow: false, simplifyPbr: true }),
      createInstancedCityBatch("/story/assets/city/bld_cornice_cap.glb", 1.35, corniceNorthList, maxAnisotropy, track, { castShadow: false, simplifyPbr: true }),
      createInstancedCityBatch("/story/assets/city/jacaranda_tree.glb", 7.8, jacarandaList, maxAnisotropy, track, { castShadow: false, simplifyPbr: true }),
      createInstancedCityBatch("/story/assets/env/concrete_barrier.glb", 0.72, [
        { x: -2.25, y: 0, z: 2.35, rotY: Math.PI / 2 },
        { x: -3.1, y: 0, z: 0.85, rotY: 0.05 },
      ], maxAnisotropy, track, { castShadow: false, simplifyPbr: true }),
    ]);
    const critNodes = [corniceSouthB.group, corniceNorthB.group, jacB.group, barrierB.group];
    if (startHidden) {
      critNodes.forEach((n) => {
        n.visible = false;
      });
    }
    northBlockGroup.add(corniceNorthB.group);
    southBlockGroup.add(corniceSouthB.group);
    avenuePropsGroup.add(jacB.group);
    ch5BarriersGroup.add(barrierB.group);
    return critNodes;
  };

  // Wave 2B: secondary neighborhood props split into 3 tiny yielded sub-waves so main thread stays below frame budget
  const prebuildStage2WavesAsync = async (
    maxAnisotropy: number,
    onWaveReady?: (nodes: THREE.Object3D[]) => Promise<void>
  ) => {
    if (stage2Done) return;
    stage2Done = true;
    const yieldFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
    const prepNodes = (nodes: THREE.Object3D[]) => {
      if (onWaveReady) {
        nodes.forEach((n) => {
          n.visible = false;
        });
      }
      return nodes;
    };

    const [poleB, benchB, manholeB, pboxB] = await Promise.all([
      createInstancedCityBatch("/story/assets/city/modular_electricity_poles.glb", 6.2, poleList, maxAnisotropy, track, { castShadow: false, simplifyPbr: true }),
      createInstancedCityBatch("/story/assets/city/modular_street_seating.glb", 0.85, benchList, maxAnisotropy, track, { castShadow: false, simplifyPbr: true }),
      createInstancedCityBatch("/story/assets/city/water_manhole_cover.glb", 0.06, manholeList, maxAnisotropy, track, { castShadow: false, simplifyPbr: true }),
      createInstancedCityBatch("/story/assets/city/power_box_01.glb", 0.78, powerBoxList, maxAnisotropy, track, { castShadow: false, simplifyPbr: true }),
    ]);
    const w1 = prepNodes([poleB.group, benchB.group, manholeB.group, pboxB.group]);
    avenuePropsGroup.add(poleB.group, benchB.group, manholeB.group, pboxB.group);
    await onWaveReady?.(w1);
    await yieldFrame();

    const [hydrant, trashCan, trashBag, airconB, secLightB, planterB, pachiraB] = await Promise.all([
      loadNormalizedEnvAsset("/story/assets/env/fire_hydrant.glb", { targetHeightMeters: 0.72, includePattern: /_aged$/i, maxAnisotropy, castShadow: false, simplifyPbr: true }),
      loadNormalizedEnvAsset("/story/assets/env/metal_trash_can.glb", { targetHeightMeters: 0.84, includePattern: /^metal_trash_can(_handle|$)/i, excludePattern: /rust|lid/i, maxAnisotropy, castShadow: false, simplifyPbr: true }),
      loadNormalizedEnvAsset("/story/assets/city/trashbag.glb", { targetHeightMeters: 0.56, maxAnisotropy, castShadow: false, simplifyPbr: true }),
      createInstancedCityBatch("/story/assets/city/exterior_aircon_unit.glb", 0.72, airconList, maxAnisotropy, track, { castShadow: false, simplifyPbr: true }),
      createInstancedCityBatch("/story/assets/city/security_light.glb", 0.45, secLightList, maxAnisotropy, track, { castShadow: false, simplifyPbr: true, emissiveBoost: "#ffd296", emissiveIntensity: 1.2 }),
      createInstancedCityBatch("/story/assets/city/planter_box_01.glb", 0.44, planterList, maxAnisotropy, track, { castShadow: false, simplifyPbr: true }),
      createInstancedCityBatch("/story/assets/city/pachira_aquatica_01.glb", 0.72, planterList.map((p) => ({ ...p, y: 0.44 })), maxAnisotropy, track, { castShadow: false, simplifyPbr: true }),
    ]);

    hydrant.group.position.set(-3.75, 0.16, -1.8);
    trashCan.group.position.set(-5.05, 0.16, -2.2);
    trashBag.group.position.set(-4.52, 0.16, -2.35);

    const shadowSpots: Array<[number, number, number, number]> = [
      [-3.75, 0.165, -1.8, 0.72],
      [-5.05, 0.165, -2.5, 0.95],
      [5.15, 0.165, -15.8, 2.1],
      [-5.2, 0.165, 10.5, 1.85],
      [5.2, 0.165, -3.8, 1.85],
      [-5.3, 0.165, -13.5, 1.85],
    ];
    const csInst = new THREE.InstancedMesh(track(new THREE.PlaneGeometry(1, 1)), contactMat, shadowSpots.length);
    shadowSpots.forEach(([x, y, z, s], i) => {
      csInst.setMatrixAt(i, new THREE.Matrix4().makeRotationX(-Math.PI / 2).scale(new THREE.Vector3(s, s, 1)).setPosition(x, y, z));
    });
    csInst.instanceMatrix.needsUpdate = true;
    const w2 = prepNodes([hydrant.group, trashCan.group, trashBag.group, csInst, airconB.group, secLightB.group, planterB.group, pachiraB.group]);
    avenuePropsGroup.add(hydrant.group, trashCan.group, trashBag.group, csInst, airconB.group, secLightB.group, planterB.group, pachiraB.group);
    await onWaveReady?.(w2);
    await yieldFrame();

    const [lamp2B, coffeeCart, sedanAsset, parkedCar] = await Promise.all([
      createInstancedCityBatch("/story/assets/city/street_lamp_02.glb", 3.6, lamp2List, maxAnisotropy, track, { castShadow: false, simplifyPbr: true }),
      loadNormalizedEnvAsset("/story/assets/city/CoffeeCart_01.glb", { targetHeightMeters: 1.85, maxAnisotropy, castShadow: false, simplifyPbr: true }),
      loadNormalizedEnvAsset("/story/assets/env/sedan.glb", { targetHeightMeters: 1.48, maxAnisotropy, castShadow: false, simplifyPbr: true }),
      loadNormalizedEnvAsset("/story/assets/env/covered_car.glb", { targetHeightMeters: 1.45, maxAnisotropy, castShadow: false, simplifyPbr: true }),
    ]);

    const rockGeo = track(new THREE.IcosahedronGeometry(1.15, 1));
    const rockMat = track(new THREE.MeshStandardMaterial({ color: "#363c44", roughness: 0.94, metalness: 0.04 }));
    const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, boulderList.length);
    boulderList.forEach((b, idx) => {
      const m = new THREE.Matrix4()
        .makeRotationY(b.rotY ?? 0)
        .scale(new THREE.Vector3(b.scale ?? 1.5, (b.scale ?? 1.5) * 0.68, (b.scale ?? 1.5) * 0.85))
        .setPosition(b.x, b.y ?? -0.35, b.z);
      rockInst.setMatrixAt(idx, m);
    });
    rockInst.instanceMatrix.needsUpdate = true;
    rockInst.matrixAutoUpdate = false;
    rockInst.updateMatrix();
    track(rockInst);

    coffeeCart.group.position.set(5.45, 0.16, -16.8);
    coffeeCart.group.rotation.y = -Math.PI * 0.44;

    sedanAsset.group.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (!m.isMesh) return;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      mats.forEach((mt) => {
        const std = mt as THREE.MeshStandardMaterial;
        if (std?.name === "atlas_colors") {
          std.color.set("#4c596a");
          std.roughness = 0.36;
          std.metalness = 0.35;
        }
      });
    });

    parkedCar.group.position.set(2.35, 0, -34.5);
    const carShadow = new THREE.Mesh(track(new THREE.PlaneGeometry(2.3, 4.3)), contactMat);
    carShadow.rotation.x = -Math.PI / 2;
    carShadow.position.set(2.35, 0.009, -34.5);

    sedan = sedanAsset.group;
    sedan.position.set(-14.0, 0, -24.5);
    sedan.rotation.y = Math.PI / 2;
    const sedanShadow = new THREE.Mesh(track(new THREE.PlaneGeometry(2.2, 4.4)), contactMat);
    sedanShadow.rotation.x = -Math.PI / 2;
    sedanShadow.position.y = 0.009;
    sedan.add(sedanShadow);

    const w3 = prepNodes([lamp2B.group, rockInst, coffeeCart.group, parkedCar.group, carShadow, sedan]);
    coastHorizonGroup.add(lamp2B.group, rockInst);
    avenuePropsGroup.add(coffeeCart.group);
    coastHorizonGroup.add(parkedCar.group, carShadow);
    root.add(sedan);
    await onWaveReady?.(w3);
  };

  const prebuildStage2Async = async (maxAnisotropy: number) => {
    await prebuildStage2WavesAsync(maxAnisotropy);
  };

  const prebuildAllAsync = async (maxAnisotropy: number) => {
    await prebuildStage1Async(maxAnisotropy);
    await prebuildStage2CriticalAsync(maxAnisotropy);
    await prebuildStage2Async(maxAnisotropy);
  };

  return {
    root,
    puddlePos,
    citizenContactShadow,
    seaMesh,
    setShaderWarmup: (active) => {
      signalTube.visible = active;
      dispatchTube.visible = active;
      ch3Kiosk.visible = active;
      ch5Board.visible = active;
      ch5BarriersGroup.visible = active;
    },
    setForceAllVisible: (active) => {
      southBlockGroup.visible = active;
      northBlockGroup.visible = active;
      avenuePropsGroup.visible = active;
      coastHorizonGroup.visible = active;
    },
    prebuildStage1Async,
    prebuildStage2CriticalAsync,
    prebuildStage2WavesAsync,
    prebuildStage2Async,
    prebuildAllAsync,
    updateAtmosphereAndTraffic: (globalP, morningT, elapsed, lightingState) => {
      const smooth = (e0: number, e1: number, x: number) => {
        const u = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
        return u * u * (3 - 2 * u);
      };
      // Smooth interior culling bounds: only hide behind-wall geometry while camera is strictly inside the office
      const inOfficeInterior = globalP >= 0.53 && globalP <= 0.625;
      southBlockGroup.visible = !inOfficeInterior;
      northBlockGroup.visible = globalP >= 0.24 && !inOfficeInterior;
      avenuePropsGroup.visible = !inOfficeInterior;
      coastHorizonGroup.visible = globalP >= 0.34 && !inOfficeInterior;
      potholeMaps.rippleNormalTex.offset.set(elapsed * 0.022, elapsed * 0.016);
      pulseTex.offset.x = -elapsed * 0.9;

      const dusk = 1 - morningT;
      heroLampLight.intensity = lightingState
        ? lightingState.heroLampIntensity
        : 28 * dusk + 3.0 * morningT;
      cornerLampLight.intensity = lightingState
        ? lightingState.cornerLampIntensity
        : 18 * dusk + 2.0 * morningT;
      warmRoomBackMat.emissiveIntensity = lightingState
        ? lightingState.warmRoomEmissive
        : 0.78 * dusk + 0.08 * morningT;

      // Scene 05 Feathered Asphalt Repair Reveal (`p = 0.68..0.78`)
      const repairFade = smooth(0.68, 0.78, globalP);
      patchMat.opacity = repairFade;
      puddleMat.opacity = 0.92 * (1 - repairFade);
      craterMat.opacity = 1 - repairFade;

      // Grounded telemetry signal (`launches directly from confirmed green Upload phone at p=0.29 -> fades neatly before window`)
      const beamVis = smooth(0.288, 0.315, globalP) * (1 - smooth(0.43, 0.46, globalP));
      signalMat.opacity = beamVis * 0.94;
      signalTube.visible = beamVis > 0.02;

      // Dispatch ribbon connects Office Priority Queue directly down avenue to JCB repair site (`p=0.615..0.765`)
      const dispatchVis = smooth(0.615, 0.642, globalP) * (1 - smooth(0.735, 0.768, globalP));
      dispatchMat.opacity = dispatchVis * 0.92;
      dispatchTube.visible = dispatchVis > 0.02;

      ch3Kiosk.visible = globalP >= 0.325 && globalP <= 0.46;
      const inRepairWorkzone = globalP >= 0.665 && globalP <= 0.855;
      ch5Board.visible = inRepairWorkzone;
      ch5BarriersGroup.visible = inRepairWorkzone;
      if (inRepairWorkzone) {
        const repairAct = smooth(0.68, 0.82, globalP);
        // Subtle deterministic articulated boom movement over repair patch + gentle amber caution pulse
        jcbHitchPivot.rotation.x = -0.06 + Math.sin(repairAct * Math.PI) * 0.14;
        dipperPivot.rotation.x = 0.05 - Math.sin(repairAct * Math.PI) * 0.18;
        jcbBeaconMat.emissiveIntensity = 1.0 + 0.9 * (0.5 + 0.5 * Math.sin(elapsed * 5.2));
      }
      if (screens) {
        screens.updateUnderstandingProgress(smooth(0.34, 0.48, globalP));
        if (ch5Board.visible) {
          screens.updateResolutionProgress(smooth(0.7, 0.84, globalP));
        }
      }

      if (tukTuk) {
        // Auto-rickshaw sweeps crossing in Ch1-Ch2 and cruises clear down cross/north road before Ch3 kiosk
        const rawT = globalP * 38.0 + elapsed * 1.45;
        const tz = 15.0 - (rawT % 20.0);
        const keepClear = smooth(0.15, 0.22, globalP);
        const finalZ = tz * (1 - keepClear) + -42.0 * keepClear;
        const swerveX = 1.25 + Math.exp(-Math.pow((finalZ - puddlePos.z) / 2.2, 2)) * 0.42 * dusk;
        tukTuk.position.set(swerveX, 0, finalZ);
        tukTuk.rotation.y =
          Math.PI + Math.exp(-Math.pow((finalZ - puddlePos.z) / 2.2, 2)) * 0.11 * dusk * Math.sign(finalZ - puddlePos.z);
      }

      if (sedan) {
        const sx = -32.0 + ((elapsed * 3.1 + globalP * 20.0) % 64.0);
        sedan.position.set(sx, 0, -24.5);
      }
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
