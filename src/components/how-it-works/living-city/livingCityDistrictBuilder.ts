"use client";

import * as THREE from "three";
import { loadNormalizedEnvAsset, loadPbrTexture } from "../cinema/mixamoAssetLoader";
import { createInstancedCityBatch, PlacementSpec } from "./livingCityAssets";

import type { StoryCanvasScreensRig } from "../cinema/storyCanvasScreens";

export interface LivingCityDistrictRig {
  root: THREE.Group;
  puddlePos: THREE.Vector3;
  citizenContactShadow: THREE.Mesh;
  seaMesh: THREE.Mesh;
  setShaderWarmup: (active: boolean) => void;
  prebuildAllAsync: (maxAnisotropy: number) => Promise<void>;
  updateAtmosphereAndTraffic: (globalP: number, morningT: number, elapsed: number) => void;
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
  const size = 512;
  const colC = document.createElement("canvas");
  const alphaC = document.createElement("canvas");
  const bumpC = document.createElement("canvas");
  const ripC = document.createElement("canvas");
  colC.width = alphaC.width = bumpC.width = size;
  colC.height = alphaC.height = bumpC.height = size;
  ripC.width = ripC.height = 256;

  const cCtx = colC.getContext("2d")!;
  const aCtx = alphaC.getContext("2d")!;
  const bCtx = bumpC.getContext("2d")!;
  const cImg = cCtx.createImageData(size, size);
  const aImg = aCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x / size) * 2 - 1;
      const ny = (y / size) * 2 - 1;
      const ang = Math.atan2(ny, nx);
      const wobble = 0.14 * Math.sin(ang * 3 + 0.5) + 0.08 * Math.cos(ang * 5 - 1.0);
      const r = Math.hypot(nx * 0.92, ny * 1.15) + wobble;
      const grain = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;

      const idx = (y * size + x) * 4;
      let alpha = 0;
      let colR = 30;
      let colG = 32;
      let colB = 38;
      let bump = 128;

      if (r < 0.72) {
        const bowl = Math.max(0, 1 - r / 0.72);
        alpha = 0.95;
        colR = Math.round(44 - bowl * 22 + grain * 10);
        colG = Math.round(38 - bowl * 16 + grain * 8);
        colB = Math.round(33 - bowl * 10 + grain * 8);
        bump = Math.round(138 - bowl * 98 + grain * 18);
      } else if (r < 0.98) {
        const t = (r - 0.72) / 0.26;
        alpha = (1 - t) * 0.85;
        colR = Math.round(64 + grain * 24);
        colG = Math.round(62 + grain * 22);
        colB = Math.round(64 + grain * 20);
        bump = Math.round(168 - t * 38 + grain * 26);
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

      bImg.data[idx] = bump;
      bImg.data[idx + 1] = bump;
      bImg.data[idx + 2] = bump;
      bImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const map = new THREE.CanvasTexture(colC);
  map.colorSpace = THREE.SRGBColorSpace;
  const alphaMap = new THREE.CanvasTexture(alphaC);
  const bumpMap = new THREE.CanvasTexture(bumpC);

  const rCtx = ripC.getContext("2d")!;
  const rImg = rCtx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const dx = (x / 256 - 0.5) * 6.283;
      const dy = (y / 256 - 0.5) * 6.283;
      const vx = Math.cos(dx * 2 + dy) * 0.45 + Math.cos(Math.hypot(dx, dy) * 4) * 0.55;
      const vy = Math.sin(dy * 2 - dx) * 0.45 + Math.sin(Math.hypot(dx, dy) * 4) * 0.55;
      const i = (y * 256 + x) * 4;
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

  return { map, alphaMap, bumpMap, rippleNormalTex };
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

  // 2. HERO CIVIC ISSUE: Broken wet asphalt edge + reflective puddle ripples beside crossing
  const potholeMaps = createPotholeAndRippleMaps();
  track(potholeMaps.map);
  track(potholeMaps.alphaMap);
  track(potholeMaps.bumpMap);
  track(potholeMaps.rippleNormalTex);

  const craterMat = track(
    new THREE.MeshStandardMaterial({
      map: potholeMaps.map,
      alphaMap: potholeMaps.alphaMap,
      bumpMap: potholeMaps.bumpMap,
      bumpScale: 0.045,
      roughness: 0.42,
      metalness: 0.04,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  const craterMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(1.85, 1.48)), craterMat);
  craterMesh.rotation.x = -Math.PI / 2;
  craterMesh.position.set(puddlePos.x, 0.008, puddlePos.z);
  craterMesh.receiveShadow = true;
  root.add(craterMesh);

  const puddleMat = track(
    new THREE.MeshPhysicalMaterial({
      color: "#1a2b3d",
      roughness: 0.06,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      reflectivity: 0.92,
      envMapIntensity: 1.5,
      normalMap: potholeMaps.rippleNormalTex,
      normalScale: new THREE.Vector2(0.065, 0.065),
      alphaMap: potholeMaps.alphaMap,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );
  const puddleMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(1.18, 0.96)), puddleMat);
  puddleMesh.rotation.x = -Math.PI / 2;
  puddleMesh.position.set(puddlePos.x, 0.012, puddlePos.z);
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
    new THREE.Vector3(-3.95, 1.44, 1.5),
    new THREE.Vector3(-1.4, 3.3, -4.8),
    new THREE.Vector3(4.25, 2.35, -14.2),
    new THREE.Vector3(10.5, 4.9, -24.5),
    new THREE.Vector3(18.0, 5.25, -32.8),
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
  const signalTube = new THREE.Mesh(track(new THREE.TubeGeometry(signalCurve, 84, 0.036, 8, false)), signalMat);
  signalTube.visible = false;
  root.add(signalTube);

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

  // 3. ARCHITECTURAL BACKING MASSES + RECESSED WARM INTERIOR WINDOWS + BRICK/TERRACOTTA ROOFS
  const brickCoreMat = track(
    new THREE.MeshStandardMaterial({
      color: "#b89f87",
      roughness: 0.88,
      metalness: 0.02,
      envMapIntensity: 0.55,
    })
  );
  const concreteRoofMat = track(
    new THREE.MeshStandardMaterial({
      color: "#9e988e",
      roughness: 0.85,
      metalness: 0.02,
      envMapIntensity: 0.55,
    })
  );
  // Warm subtle recessed interior room illumination visible behind real glazed window sashes (`no giant orange slabs!`)
  const warmRoomBackMat = track(
    new THREE.MeshStandardMaterial({
      color: "#32261e",
      emissive: "#ffb366",
      emissiveIntensity: 0.65,
      roughness: 0.9,
    })
  );
  const coolRoomBackMat = track(
    new THREE.MeshStandardMaterial({
      color: "#1e2736",
      emissive: "#476080",
      emissiveIntensity: 0.18,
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
    // Cross-street window interiors (`z = -16.75` and `z = -29.25`)
    for (const cx of [8.5, 11.5, 14.5, 17.5, 20.5, 23.5]) {
      [2.1, 6.2, 10.2, 14.2].forEach((floorY, fIdx) => {
        const isWarm = (cx + fIdx) % 3 === 0 || floorY < 3;
        const mA = new THREE.Matrix4().makeRotationY(Math.PI).setPosition(side * cx, 0.16 + floorY, -16.75);
        const mB = new THREE.Matrix4().makeRotationY(0).setPosition(side * cx, 0.16 + floorY, -29.25);
        if (isWarm) warmIntList.push(mA, mB);
        else coolIntList.push(mA, mB);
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
    new THREE.MeshPhysicalMaterial({
      color: "#163854",
      roughness: 0.14,
      metalness: 0.12,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
      reflectivity: 0.9,
      envMapIntensity: 1.35,
      normalMap: potholeMaps.rippleNormalTex,
      normalScale: new THREE.Vector2(0.05, 0.05),
    })
  );
  const seaMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(420, 220)), seaMat);
  seaMesh.rotation.x = -Math.PI / 2;
  seaMesh.position.set(0, -0.35, -172);
  root.add(seaMesh);

  // Coastal basalt seawall concrete parapet along promenade (`z = -61.3`)
  const parapet = new THREE.Mesh(track(new THREE.BoxGeometry(92, 0.78, 0.36)), sidewalkMat);
  parapet.position.set(0, 0.55, -61.3);
  parapet.receiveShadow = true;
  root.add(parapet);
  // Coastal headland silhouette across bay (`calm horizon closure`)
  const headlandMat = track(new THREE.MeshStandardMaterial({ color: "#27374b", roughness: 0.95 }));
  const hillA = new THREE.Mesh(track(new THREE.ConeGeometry(42, 18, 9)), headlandMat);
  hillA.scale.set(2.2, 1, 1.1);
  hillA.position.set(-55, 6.5, -210);
  const hillB = new THREE.Mesh(track(new THREE.ConeGeometry(54, 22, 9)), headlandMat);
  hillB.scale.set(2.5, 1, 1.2);
  hillB.position.set(68, 8.2, -225);
  root.add(hillA, hillB);

  // Overhead Practical Streetlights & Dusk-Dawn Lights (`single shadow map architecture -> 60 FPS`)
  const heroLampLight = new THREE.SpotLight("#ffbe76", 26, 22, Math.PI * 0.44, 0.65, 1.3);
  heroLampLight.position.set(-3.1, 4.9, 2.5);
  heroLampLight.target.position.set(-2.25, 0.0, 0.88);
  heroLampLight.castShadow = false;
  root.add(heroLampLight, heroLampLight.target);

  const cornerLampLight = new THREE.PointLight("#ffc784", 16, 24, 1.45);
  cornerLampLight.position.set(3.1, 4.7, -18.5);
  const promLampLight = new THREE.PointLight("#ffd6a1", 12, 22, 1.45);
  promLampLight.position.set(-3.1, 4.6, -54.0);
  const shopFillLight = new THREE.PointLight("#ffb36b", 7.5, 12, 1.6);
  shopFillLight.position.set(-5.6, 2.8, -5.0);
  root.add(cornerLampLight, promLampLight, shopFillLight);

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

  const prebuildAllAsync = async (maxAnisotropy: number) => {
    const [
      aDiff, aNor, aRough, aAo,
      caDiff, caNor, caRough,
      sDiff, sNor, sRough, sAo,
      bDiff, bNor, bRough,
      rDiff, rNor, rRough,
    ] = await Promise.all([
      loadPbrTexture("/story/assets/textures/asphalt_diff.webp", { isColor: true, repeatX: 2.5, repeatY: 28, maxAnisotropy }),
      loadPbrTexture("/story/assets/textures/asphalt_nor.webp", { repeatX: 2.5, repeatY: 28, maxAnisotropy }),
      loadPbrTexture("/story/assets/textures/asphalt_rough.webp", { repeatX: 2.5, repeatY: 28, maxAnisotropy }),
      loadPbrTexture("/story/assets/textures/asphalt_ao.webp", { repeatX: 2.5, repeatY: 28, maxAnisotropy }),
      loadPbrTexture("/story/assets/textures/asphalt_diff.webp", { isColor: true, repeatX: 32, repeatY: 2.6, maxAnisotropy }),
      loadPbrTexture("/story/assets/textures/asphalt_nor.webp", { repeatX: 32, repeatY: 2.6, maxAnisotropy }),
      loadPbrTexture("/story/assets/textures/asphalt_rough.webp", { repeatX: 32, repeatY: 2.6, maxAnisotropy }),
      loadPbrTexture("/story/assets/textures/sidewalk_diff.webp", { isColor: true, repeatX: 4, repeatY: 26, maxAnisotropy }),
      loadPbrTexture("/story/assets/textures/sidewalk_nor.webp", { repeatX: 4, repeatY: 26, maxAnisotropy }),
      loadPbrTexture("/story/assets/textures/sidewalk_rough.webp", { repeatX: 4, repeatY: 26, maxAnisotropy }),
      loadPbrTexture("/story/assets/textures/sidewalk_ao.webp", { repeatX: 4, repeatY: 26, maxAnisotropy }),
      loadPbrTexture("/story/assets/textures/brick_diff.jpg", { isColor: true, repeatX: 4, repeatY: 3, maxAnisotropy }),
      loadPbrTexture("/story/assets/textures/brick_nor.jpg", { repeatX: 4, repeatY: 3, maxAnisotropy }),
      loadPbrTexture("/story/assets/textures/brick_rough.jpg", { repeatX: 4, repeatY: 3, maxAnisotropy }),
      loadPbrTexture("/story/assets/textures/roof_diff.jpg", { isColor: true, repeatX: 3, repeatY: 3, maxAnisotropy }),
      loadPbrTexture("/story/assets/textures/roof_nor.jpg", { repeatX: 3, repeatY: 3, maxAnisotropy }),
      loadPbrTexture("/story/assets/textures/roof_rough.jpg", { repeatX: 3, repeatY: 3, maxAnisotropy }),
    ]);

    track(aDiff); track(aNor); track(aRough); track(aAo);
    track(caDiff); track(caNor); track(caRough);
    track(sDiff); track(sNor); track(sRough); track(sAo);
    track(bDiff); track(bNor); track(bRough);
    track(rDiff); track(rNor); track(rRough);

    roadMat.map = aDiff;
    roadMat.normalMap = aNor;
    roadMat.normalScale.set(1.15, 1.15);
    roadMat.roughnessMap = aRough;
    roadMat.aoMap = aAo;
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
    sidewalkMat.aoMap = sAo;
    sidewalkMat.color.set("#b0aba2");
    sidewalkMat.needsUpdate = true;

    brickCoreMat.map = bDiff;
    brickCoreMat.normalMap = bNor;
    brickCoreMat.roughnessMap = bRough;
    brickCoreMat.needsUpdate = true;

    concreteRoofMat.map = rDiff;
    concreteRoofMat.normalMap = rNor;
    concreteRoofMat.roughnessMap = rRough;
    concreteRoofMat.needsUpdate = true;

    // Compose Building Elevation Placements (`distinct Poly Haven kits + cornices + exterior AC/lights`)
    const commList: PlacementSpec[] = [];
    const aptList: PlacementSpec[] = [];
    const corniceList: PlacementSpec[] = [];
    const airconList: PlacementSpec[] = [];
    const secLightList: PlacementSpec[] = [];

    for (const side of [-1, 1] as const) {
      const fx = side * 6.82;
      const rotY = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      const zSlots = [
        15.5, 12.5, 9.5, 6.5, 3.5, 0.5, -2.5, -5.5, -8.5, -11.5, -14.5,
        -31.0, -34.0, -37.0, -40.0, -43.0, -46.0, -49.0,
      ];
      zSlots.forEach((bz, idx) => {
        // Keep NE z = -31..-37 open above ground terrace so 2F Oversight Office looks straight over intersection!
        if (side > 0 && bz <= -30.5 && bz >= -38.5) return;
        const pattern = (idx + (side > 0 ? 1 : 0)) % 2;
        const spec: PlacementSpec = { x: fx, y: 1.0, z: bz, rotY };
        if (pattern === 0) commList.push(spec);
        else aptList.push(spec);

        corniceList.push({ x: fx + side * 0.04, y: 16.0, z: bz, rotY });

        if (idx % 2 === 0) {
          airconList.push({ x: fx - side * 0.25, y: 4.35, z: bz + 0.85, rotY });
        }
        if (pattern === 0) {
          secLightList.push({ x: fx - side * 0.18, y: 3.35, z: bz, rotY });
        }
      });
    }

    // Flush 90-degree corner wings framing the E-W intersection (`NE stops at 16.5 clear of Office Annex`)
    for (const cx of [-20.5, -17.5, -14.5, -11.5, -8.5, 8.5, 11.5, 14.5, 17.5]) {
      aptList.push({ x: cx, y: 1.0, z: -17.1, rotY: Math.PI });
      corniceList.push({ x: cx, y: 16.0, z: -17.1, rotY: Math.PI });
      if (cx < 0) {
        commList.push({ x: cx, y: 1.0, z: -28.9, rotY: 0 });
        corniceList.push({ x: cx, y: 16.0, z: -28.9, rotY: 0 });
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
      { x: -5.2, y: 0.16, z: 10.5, rotY: 0.4 },
      { x: -5.3, y: 0.16, z: -13.5, rotY: -0.9 },
      { x: 5.2, y: 0.16, z: -3.8, rotY: 1.2 },
      { x: 5.3, y: 0.16, z: -34.5, rotY: -0.5 },
      { x: -5.3, y: 0.16, z: -42.0, rotY: 0.8 },
    ];

    const treeSmallList: PlacementSpec[] = [
      { x: -12.5, y: 0.16, z: -18.2, rotY: 0.2 },
      { x: 14.5, y: 0.16, z: -18.2, rotY: 1.4 },
      { x: -10.5, y: 0.16, z: -58.0, rotY: -0.6 },
      { x: 11.5, y: 0.16, z: -58.0, rotY: 0.9 },
    ];

    const shrubList: PlacementSpec[] = [
      { x: -5.4, y: 0.16, z: 8.8, rotY: 0.3 },
      { x: -5.4, y: 0.16, z: -12.0, rotY: 1.1 },
      { x: 5.4, y: 0.16, z: 2.2, rotY: -0.4 },
      { x: 5.4, y: 0.16, z: -15.5, rotY: 0.9 },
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
    for (let bx = -24; bx <= 24; bx += 4.2) {
      boulderList.push({
        x: bx + (Math.sin(bx) * 0.6),
        y: -0.35,
        z: -63.0 - (Math.abs(Math.cos(bx)) * 1.2),
        rotY: bx * 0.7,
        scale: 1.4 + (Math.abs(Math.sin(bx * 1.3)) * 0.8),
      });
    }

    const [
      commB, aptB, corniceB, airconB, secLightB,
      poleB, lamp1B, lamp2B, benchB, jacB, smallTreeB, shrubB, manholeB, planterB, pboxB, pachiraB,
      boulderB, barrierB, hydrant, trashCan, trashBag, coffeeCart, tukAsset, sedanAsset, parkedCar,
    ] = await Promise.all([
      createInstancedCityBatch("/story/assets/city/bld_commercial_01.glb", 15.0, commList, maxAnisotropy, track),
      createInstancedCityBatch("/story/assets/city/bld_apartment_01.glb", 15.0, aptList, maxAnisotropy, track),
      createInstancedCityBatch("/story/assets/city/bld_cornice_cap.glb", 1.35, corniceList, maxAnisotropy, track),
      createInstancedCityBatch("/story/assets/city/exterior_aircon_unit.glb", 0.72, airconList, maxAnisotropy, track),
      createInstancedCityBatch("/story/assets/city/security_light.glb", 0.45, secLightList, maxAnisotropy, track, { emissiveBoost: "#ffd296", emissiveIntensity: 1.2 }),
      createInstancedCityBatch("/story/assets/city/modular_electricity_poles.glb", 6.2, poleList, maxAnisotropy, track),
      createInstancedCityBatch("/story/assets/env/street_lamp_01.glb", 4.9, lamp1List, maxAnisotropy, track, { castShadow: true }),
      createInstancedCityBatch("/story/assets/city/street_lamp_02.glb", 3.6, lamp2List, maxAnisotropy, track),
      createInstancedCityBatch("/story/assets/city/modular_street_seating.glb", 0.85, benchList, maxAnisotropy, track),
      createInstancedCityBatch("/story/assets/city/jacaranda_tree.glb", 7.8, jacarandaList, maxAnisotropy, track, { castShadow: true }),
      createInstancedCityBatch("/story/assets/env/tree_small_02.glb", 5.2, treeSmallList, maxAnisotropy, track),
      createInstancedCityBatch("/story/assets/env/shrub_01.glb", 0.72, shrubList, maxAnisotropy, track),
      createInstancedCityBatch("/story/assets/city/water_manhole_cover.glb", 0.06, manholeList, maxAnisotropy, track),
      createInstancedCityBatch("/story/assets/city/planter_box_01.glb", 0.44, planterList, maxAnisotropy, track),
      createInstancedCityBatch("/story/assets/city/power_box_01.glb", 0.78, powerBoxList, maxAnisotropy, track),
      createInstancedCityBatch("/story/assets/city/pachira_aquatica_01.glb", 0.72, planterList.map((p) => ({ ...p, y: 0.44 })), maxAnisotropy, track),
      createInstancedCityBatch("/story/assets/city/boulder_01.glb", 1.8, boulderList, maxAnisotropy, track),
      createInstancedCityBatch("/story/assets/env/concrete_barrier.glb", 0.76, [
        { x: -1.65, y: 0, z: -0.35, rotY: 0.15 },
        { x: -1.65, y: 0, z: 2.05, rotY: -0.15 },
      ], maxAnisotropy, track),
      loadNormalizedEnvAsset("/story/assets/env/fire_hydrant.glb", { targetHeightMeters: 0.72, includePattern: /_aged$/i, maxAnisotropy }),
      loadNormalizedEnvAsset("/story/assets/env/metal_trash_can.glb", { targetHeightMeters: 0.84, includePattern: /^metal_trash_can(_handle|$)/i, excludePattern: /rust|lid/i, maxAnisotropy }),
      loadNormalizedEnvAsset("/story/assets/city/trashbag.glb", { targetHeightMeters: 0.56, maxAnisotropy }),
      loadNormalizedEnvAsset("/story/assets/city/CoffeeCart_01.glb", { targetHeightMeters: 1.85, maxAnisotropy }),
      loadNormalizedEnvAsset("/story/assets/env/tuk-tuk.glb", { targetHeightMeters: 1.78, maxAnisotropy }),
      loadNormalizedEnvAsset("/story/assets/env/sedan.glb", { targetHeightMeters: 1.48, maxAnisotropy }),
      loadNormalizedEnvAsset("/story/assets/env/covered_car.glb", { targetHeightMeters: 1.45, maxAnisotropy }),
    ]);

    root.add(
      commB.group, aptB.group, corniceB.group,
      airconB.group, secLightB.group,
      poleB.group, lamp1B.group, lamp2B.group, benchB.group,
      jacB.group, smallTreeB.group, shrubB.group, manholeB.group,
      planterB.group, pboxB.group, pachiraB.group, boulderB.group
    );
    ch5BarriersGroup.add(barrierB.group);

    // Hero sidewalk furniture & vendor plaza (`hydrant + single clean bin + corner coffee cart`)
    hydrant.group.position.set(-3.75, 0.16, -1.8);
    trashCan.group.position.set(-5.05, 0.16, -2.2);
    trashBag.group.position.set(-4.52, 0.16, -2.35);
    coffeeCart.group.position.set(5.45, 0.16, -16.8);
    coffeeCart.group.rotation.y = -Math.PI * 0.44;
    root.add(hydrant.group, trashCan.group, trashBag.group, coffeeCart.group);

    // Soft contact shadows under key grounded objects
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
    root.add(csInst);

    // Tone sedan paint cleanly (`urban metallic slate blue`)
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
    root.add(parkedCar.group, carShadow);

    tukTuk = tukAsset.group;
    tukTuk.position.set(1.25, 0, 12.0);
    tukTuk.rotation.y = Math.PI;
    const tukShadow = new THREE.Mesh(track(new THREE.PlaneGeometry(1.5, 2.5)), contactMat);
    tukShadow.rotation.x = -Math.PI / 2;
    tukShadow.position.y = 0.009;
    tukTuk.add(tukShadow);
    root.add(tukTuk);

    sedan = sedanAsset.group;
    sedan.position.set(-14.0, 0, -24.5);
    sedan.rotation.y = Math.PI / 2;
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
    seaMesh,
    setShaderWarmup: (active) => {
      signalTube.visible = active;
      ch3Kiosk.visible = active;
      ch5Board.visible = active;
      ch5BarriersGroup.visible = active;
    },
    prebuildAllAsync,
    updateAtmosphereAndTraffic: (globalP, morningT, elapsed) => {
      const smooth = (e0: number, e1: number, x: number) => {
        const u = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
        return u * u * (3 - 2 * u);
      };
      potholeMaps.rippleNormalTex.offset.set(elapsed * 0.022, elapsed * 0.016);
      pulseTex.offset.x = -elapsed * 0.9;

      const dusk = 1 - morningT;
      heroLampLight.intensity = 28 * dusk + 3.0 * morningT;
      cornerLampLight.intensity = 16 * dusk + 1.5 * morningT;
      promLampLight.intensity = 12 * dusk + 1.5 * morningT;
      shopFillLight.intensity = 7.5 * dusk + 1.0 * morningT;
      warmRoomBackMat.emissiveIntensity = 0.72 * dusk + 0.08 * morningT;

      // Scene 05 Feathered Asphalt Repair Reveal (`p = 0.68..0.78`)
      const repairFade = smooth(0.68, 0.78, globalP);
      patchMat.opacity = repairFade;
      puddleMat.opacity = 0.92 * (1 - repairFade);
      craterMat.opacity = 1 - repairFade;

      // Grounded telemetry signal (`Scenes 02-04`)
      const beamVis = smooth(0.29, 0.35, globalP) * (1 - smooth(0.46, 0.52, globalP));
      signalMat.opacity = beamVis * 0.9;
      signalTube.visible = beamVis > 0.02;

      ch3Kiosk.visible = globalP >= 0.34 && globalP <= 0.67;
      ch5Board.visible = globalP >= 0.67 && globalP <= 0.855;
      ch5BarriersGroup.visible = globalP >= 0.67 && globalP <= 0.855;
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
