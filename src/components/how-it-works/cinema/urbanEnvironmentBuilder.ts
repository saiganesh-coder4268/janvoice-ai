"use client";

import * as THREE from "three";
import {
  loadNormalizedEnvAsset,
  loadPbrTexture,
  loadMixamoActor,
  MixamoActorRig,
} from "./mixamoAssetLoader";

import type { StoryCanvasScreensRig } from "./storyCanvasScreens";

export interface UrbanEnvironmentRig {
  root: THREE.Group;
  citizen: MixamoActorRig | null;
  pedestrian: MixamoActorRig | null;
  puddlePos: THREE.Vector3;
  loadCoreStreetAsync: () => Promise<void>;
  loadSecondaryPropsAsync: () => Promise<void>;
  update: (globalProgress: number, morningT: number, elapsed: number) => void;
  dispose: () => void;
}

function createCorrugatedShutterTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#4b5563";
  ctx.fillRect(0, 0, 256, 512);
  // Subtle rolled steel slats + top valance + lock bar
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
  const alphaMap = new THREE.CanvasTexture(alphaC);
  return { map, alphaMap };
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
      // Smoothly feathers outer wet asphalt perimeter into real road surface (zero polygonal border!)
      const alpha = effR < 0.78 ? 1 : effR > 0.94 ? 0 : 1 - (effR - 0.78) / 0.16;

      // Crumbled sub-base gravel around rim (`0.54..0.78`), dark sunken basin inside (`< 0.54`)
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
        // Wet darkened asphalt apron seamlessly fading to 0 alpha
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
  return { map, alphaMap, bumpMap };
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
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

function createWeatheredStripeTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#d9d5cc";
    ctx.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 700; i++) {
      const rx = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1);
      const ry = Math.abs((Math.sin(i * 78.233) * 29431.11) % 1);
      ctx.fillStyle = i % 3 === 0 ? "rgba(38, 42, 48, 0.25)" : "rgba(70, 74, 80, 0.18)";
      ctx.fillRect(rx * 256, ry * 128, 3 + (i % 7), 2 + (i % 4));
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Scene 01 Visual Quality Gate Urban World:
 * - Extended PBR urban corridor (`z = -72..+22`) with distant dusk cityscape horizon
 * - Poly Haven CC0 asphalt, sidewalk flagstones, weathered plaster buildings, rollershutters, lamps & foliage
 * - Clean single-instance street hardware (no multi-variant twin props or sidewalk collisions)
 * - Realistic Citizen (`citizen_kate.glb`) with live bone-mapped Mixamo motion-capture animations
 */
export function createUrbanEnvironment(
  maxAnisotropy: number,
  screens?: StoryCanvasScreensRig,
  officeMonitorTarget = new THREE.Vector3(22.02, 5.14, -34.02)
): UrbanEnvironmentRig {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  // Flooded broken road edge situated cleanly ahead of the crosswalk bars (`no overlapping stripes`)
  const puddlePos = new THREE.Vector3(-2.32, 0.012, 0.85);

  // =========================================================================
  // 1. CONTINUOUS PBR ROADWAY, CONCRETE SIDEWALKS & DISTANT CITY HORIZON
  // =========================================================================
  const roadMat = track(
    new THREE.MeshStandardMaterial({
      color: "#4d535c",
      roughness: 0.72,
      metalness: 0.06,
      envMapIntensity: 1.0,
    })
  );
  const sidewalkMat = track(
    new THREE.MeshStandardMaterial({
      color: "#a49f96",
      roughness: 0.88,
      metalness: 0.02,
      envMapIntensity: 0.72,
    })
  );
  const curbMatA = track(new THREE.MeshStandardMaterial({ color: "#8c8982", roughness: 0.9 }));
  const curbMatB = track(new THREE.MeshStandardMaterial({ color: "#6e7177", roughness: 0.88 }));

  // 94m deep street corridor extending continuously to horizon silhouettes (`z = -72 .. +22`)
  const roadMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(6.8, 94, 16, 48)), roadMat);
  roadMesh.rotation.x = -Math.PI / 2;
  roadMesh.position.set(0, 0, -25);
  roadMesh.receiveShadow = true;
  root.add(roadMesh);

  const swGeo = track(new THREE.BoxGeometry(5.6, 0.16, 94));
  const leftSidewalk = new THREE.Mesh(swGeo, sidewalkMat);
  leftSidewalk.position.set(-6.2, 0.08, -25);
  leftSidewalk.receiveShadow = true;
  const rightSidewalk = new THREE.Mesh(swGeo, sidewalkMat);
  rightSidewalk.position.set(6.2, 0.08, -25);
  rightSidewalk.receiveShadow = true;
  root.add(leftSidewalk, rightSidewalk);

  const curbGeo = track(new THREE.BoxGeometry(0.24, 0.18, 1.45));
  for (let cz = -68; cz <= 18; cz += 1.5) {
    for (const side of [-1, 1]) {
      const m = Math.abs(Math.round(cz)) % 3 === 0 ? curbMatB : curbMatA;
      const curb = new THREE.Mesh(curbGeo, m);
      curb.position.set(side * 3.4, 0.09, cz);
      curb.castShadow = true;
      curb.receiveShadow = true;
      root.add(curb);
    }
  }

  // Painted crosswalk at z = 3.1 (safely north of puddle at z = 0.85) + lane divider
  const stripeTex = track(createWeatheredStripeTexture());
  const stripeMat = track(
    new THREE.MeshStandardMaterial({
      map: stripeTex,
      roughness: 0.78,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  const zebraGeo = track(new THREE.PlaneGeometry(0.46, 2.2));
  for (let zx = -2.4; zx <= 2.4; zx += 0.96) {
    const bar = new THREE.Mesh(zebraGeo, stripeMat);
    bar.rotation.x = -Math.PI / 2;
    bar.position.set(zx, 0.008, 3.35);
    bar.receiveShadow = true;
    root.add(bar);
  }
  const dashMat = track(
    new THREE.MeshStandardMaterial({
      color: "#cca042",
      roughness: 0.78,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  const dashGeo = track(new THREE.PlaneGeometry(0.11, 1.7));
  for (let dz = -68; dz <= 18; dz += 3.6) {
    if (dz > 1.2 && dz < 5.2) continue;
    const d = new THREE.Mesh(dashGeo, dashMat);
    d.rotation.x = -Math.PI / 2;
    d.position.set(0, 0.008, dz);
    d.receiveShadow = true;
    root.add(d);
  }

  // =========================================================================
  // 2. REALISTIC WEATHERED ASPHALT ROAD BREAK + HDRI PUDDLE REFLECTION
  // =========================================================================
  const potholeMaps = createPotholeDecalMaps();
  track(potholeMaps.map);
  track(potholeMaps.alphaMap);
  track(potholeMaps.bumpMap);

  // Feathered multi-map wet asphalt crater flush on road (`no raised grey octagon rim!`)
  const craterMat = track(
    new THREE.MeshStandardMaterial({
      map: potholeMaps.map,
      alphaMap: potholeMaps.alphaMap,
      bumpMap: potholeMaps.bumpMap,
      bumpScale: 0.04,
      roughness: 0.42,
      metalness: 0.04,
      envMapIntensity: 1.15,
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
      roughness: 0.03,
      metalness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.025,
      normalMap: rippleNormalTex,
      normalScale: new THREE.Vector2(0.24, 0.24),
      envMapIntensity: 2.9,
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
    const angle = Math.atan2(y, x);
    const warp = 1 + Math.sin(angle * 3.0) * 0.11 + Math.cos(angle * 6.0) * 0.055;
    pAttr.setXY(i, x * warp * 1.16, y * warp * 0.84);
  }
  puddleGeo.computeVertexNormals();
  const puddleMesh = new THREE.Mesh(puddleGeo, puddleWaterMat);
  puddleMesh.rotation.x = -Math.PI / 2;
  puddleMesh.position.set(puddlePos.x, 0.009, puddlePos.z);
  puddleMesh.receiveShadow = true;
  root.add(puddleMesh);

  // Feathered morning fresh-asphalt patch that cleanly heals broken edge without hard rectangle border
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
  const patchGeo = track(new THREE.PlaneGeometry(1.78, 1.38));
  const repairedPatchMesh = new THREE.Mesh(patchGeo, patchMat);
  repairedPatchMesh.rotation.x = -Math.PI / 2;
  repairedPatchMesh.position.set(puddlePos.x, 0.014, puddlePos.z);
  repairedPatchMesh.receiveShadow = true;
  root.add(repairedPatchMesh);

  // =========================================================================
  // 2B. BRAND-BLUE ARCHITECTURAL TELEMETRY SPLINE + DIEGETIC GLASS PLATES
  // =========================================================================
  const pulseCanvas = document.createElement("canvas");
  pulseCanvas.width = 512;
  pulseCanvas.height = 64;
  const pCtx = pulseCanvas.getContext("2d")!;
  const pg = pCtx.createLinearGradient(0, 0, 512, 0);
  pg.addColorStop(0, "rgba(37,99,235,0.18)");
  pg.addColorStop(0.45, "rgba(59,130,246,0.95)");
  pg.addColorStop(0.55, "rgba(191,219,254,1)");
  pg.addColorStop(0.65, "rgba(59,130,246,0.9)");
  pg.addColorStop(1, "rgba(37,99,235,0.18)");
  pCtx.fillStyle = pg;
  pCtx.fillRect(0, 0, 512, 64);
  const pulseTex = track(new THREE.CanvasTexture(pulseCanvas));
  pulseTex.wrapS = THREE.RepeatWrapping;
  pulseTex.wrapT = THREE.ClampToEdgeWrapping;
  pulseTex.repeat.set(6, 1);

  const signalCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-3.72, 1.44, 1.62),
    new THREE.Vector3(-2.1, 3.25, -4.5),
    new THREE.Vector3(0.45, 4.45, -14.2),
    new THREE.Vector3(8.5, 5.15, -26.5),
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
  const signalTube = new THREE.Mesh(track(new THREE.TubeGeometry(signalCurve, 84, 0.042, 8, false)), signalMat);
  root.add(signalTube);

  // Scene 03 Frosted Glass Extraction Plate anchored neatly along elevated signal path
  const underMat = track(
    new THREE.MeshBasicMaterial({
      map: screens?.understandingTexture || null,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    })
  );
  const underPlate = new THREE.Mesh(track(new THREE.PlaneGeometry(2.65, 1.66)), underMat);
  underPlate.position.set(1.15, 4.55, -13.6);
  underPlate.rotation.y = -0.34;
  root.add(underPlate);

  // Scene 05 Resolution & Accountability Evidence Plate anchored clearly beside repaired crossing
  const resMat = track(
    new THREE.MeshBasicMaterial({
      map: screens?.resolutionTexture || null,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    })
  );
  const resPlate = new THREE.Mesh(track(new THREE.PlaneGeometry(2.08, 1.17)), resMat);
  resPlate.position.set(-0.2, 1.56, -0.35);
  resPlate.rotation.y = -0.18;
  root.add(resPlate);

  // Warm ambient glow halo sprites attached to lampposts (`fading cleanly toward sunrise`)
  const haloCanvas = document.createElement("canvas");
  haloCanvas.width = 128;
  haloCanvas.height = 128;
  const hCtx = haloCanvas.getContext("2d")!;
  const hg = hCtx.createRadialGradient(64, 64, 4, 64, 64, 64);
  hg.addColorStop(0, "rgba(255,220,168,0.85)");
  hg.addColorStop(0.35, "rgba(255,180,102,0.34)");
  hg.addColorStop(1, "rgba(255,170,80,0)");
  hCtx.fillStyle = hg;
  hCtx.fillRect(0, 0, 128, 128);
  const haloTex = track(new THREE.CanvasTexture(haloCanvas));
  const haloMat = track(
    new THREE.SpriteMaterial({
      map: haloTex,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  // High-contrast hero smartphone display framed cleanly beside Kate during 2B & 6A without arm clipping
  const phoneChassisMat = track(new THREE.MeshStandardMaterial({ color: "#1e293b", roughness: 0.3, metalness: 0.75 }));
  const heroPhoneMat = track(
    new THREE.MeshBasicMaterial({
      map: screens?.phoneTexture || null,
      transparent: true,
      opacity: 0,
    })
  );
  const heroPhoneFrame = new THREE.Group();
  const hBezel = new THREE.Mesh(track(new THREE.BoxGeometry(0.155, 0.305, 0.015)), phoneChassisMat);
  const hGlass = new THREE.Mesh(track(new THREE.PlaneGeometry(0.142, 0.282)), heroPhoneMat);
  hGlass.position.z = 0.009;
  heroPhoneFrame.add(hBezel, hGlass);
  heroPhoneFrame.position.set(-3.56, 1.32, 1.48);
  heroPhoneFrame.rotation.set(-0.08, -0.58, 0);
  heroPhoneFrame.visible = false;
  root.add(heroPhoneFrame);

  const phoneOledLight = new THREE.PointLight("#60a5fa", 0, 2.2, 2.0);
  phoneOledLight.position.set(-3.36, 1.44, 1.62);
  root.add(phoneOledLight);

  // =========================================================================
  // 3. WEATHERED MASONRY BUILDINGS + STREETLAMPS + DISTANT HORIZON BLOCKS
  // =========================================================================
  const buildingBlocksGroup = new THREE.Group();
  root.add(buildingBlocksGroup);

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
  const darkTrimMat = track(new THREE.MeshStandardMaterial({ color: "#363e48", roughness: 0.75 }));
  const windowGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: "#1c2836",
      roughness: 0.14,
      metalness: 0.25,
      envMapIntensity: 1.8,
    })
  );
  const warmWindowMat = track(
    new THREE.MeshStandardMaterial({
      color: "#ffcf87",
      emissive: "#ffb35c",
      emissiveIntensity: 1.4,
      roughness: 0.35,
    })
  );

  // Ground-to-upper masonry buildings recessed cleanly at x = ±9.2 (`wall front sits cleanly at x = ±6.15m`)
  for (let idx = 0; idx < 11; idx++) {
    const zPos = 10.5 - idx * 7.6;
    for (const side of [-1, 1]) {
      const h = 7.4 + ((idx * 1.9 + (side > 0 ? 1.2 : 0)) % 4.6);
      const depthZ = 7.2;
      const bx = side * 9.15;
      const body = new THREE.Mesh(track(new THREE.BoxGeometry(6.0, h, depthZ)), wallMats[(idx + (side > 0 ? 1 : 0)) % wallMats.length]);
      body.position.set(bx, 0.16 + h * 0.5, zPos);
      body.castShadow = true;
      body.receiveShadow = true;
      buildingBlocksGroup.add(body);

      const cornice = new THREE.Mesh(track(new THREE.BoxGeometry(6.2, 0.32, depthZ + 0.16)), darkTrimMat);
      cornice.position.set(bx, 0.16 + h + 0.12, zPos);
      buildingBlocksGroup.add(cornice);

      const faceX = bx - side * 3.01;
      // Add modeled recessed multi-story windows along the street frontage
      for (const floorY of [3.9, 6.4]) {
        if (floorY + 1.1 > h) continue;
        for (const wzOffset of [-2.1, 0, 2.1]) {
          const isLit = (idx + Math.abs(Math.round(wzOffset)) + (side > 0 ? 1 : 0)) % 4 === 0;
          const frame = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 1.5, 1.1)), darkTrimMat);
          frame.position.set(faceX, 0.16 + floorY, zPos + wzOffset);
          const pane = new THREE.Mesh(
            track(new THREE.PlaneGeometry(0.92, 1.32)),
            isLit ? warmWindowMat : windowGlassMat
          );
          pane.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
          pane.position.set(faceX - side * 0.07, 0.16 + floorY, zPos + wzOffset);
          buildingBlocksGroup.add(frame, pane);
        }
      }
    }
  }

  // Distant horizon silhouette buildings with lit evening window grids so avenue recedes convincingly
  const horizonMat = track(
    new THREE.MeshStandardMaterial({ color: "#1d2736", roughness: 0.9, metalness: 0.05 })
  );
  const farWinGeo = track(new THREE.PlaneGeometry(0.45, 0.45));
  for (const [hx, hw, hh, hz] of [
    [-7, 11, 20, -76],
    [4, 12, 16, -79],
    [-16, 10, 24, -81],
    [15, 10, 22, -78],
  ]) {
    const hb = new THREE.Mesh(track(new THREE.BoxGeometry(hw, hh, 6)), horizonMat);
    hb.position.set(hx, hh * 0.5, hz);
    root.add(hb);
    for (let wy = 4.5; wy < hh - 2.0; wy += 2.6) {
      for (let wx = -hw * 0.32; wx <= hw * 0.32; wx += 1.65) {
        if ((Math.abs(Math.round(wy * 3 + wx * 7)) % 3) === 0) continue;
        const fw = new THREE.Mesh(farWinGeo, warmWindowMat);
        fw.position.set(hx + wx, wy, hz + 3.04);
        root.add(fw);
      }
    }
  }

  const lampGroup = new THREE.Group();
  root.add(lampGroup);
  // Placed cleanly outside establishing copy zone & OTS line of sight
  const lampPositions: Array<[number, number, number]> = [
    [-3.6, 0.16, 11.4],
    [-3.6, 0.16, -2.6],
    [-3.6, 0.16, -13.0],
    [3.6, 0.16, 2.5],
    [3.6, 0.16, -8.5],
  ];

  // Warm overhead amber key SpotLight casting clean rim/ground shadows onto Kate + puddle without pole in way
  const heroLampSpot = new THREE.SpotLight("#ffc078", 24, 18, Math.PI * 0.42, 0.65, 1.35);
  heroLampSpot.position.set(-2.95, 4.55, 2.4);
  heroLampSpot.target.position.set(-2.45, 0.0, 1.0);
  heroLampSpot.castShadow = true;
  heroLampSpot.shadow.mapSize.set(1024, 1024);
  heroLampSpot.shadow.bias = -0.0008;
  heroLampSpot.shadow.normalBias = 0.02;
  root.add(heroLampSpot, heroLampSpot.target);

  const midLampLight = new THREE.PointLight("#ffc078", 12, 18, 1.5);
  midLampLight.position.set(-2.9, 4.35, -2.6);
  root.add(midLampLight);

  const eastLampLight = new THREE.PointLight("#ffd6a1", 10, 18, 1.55);
  eastLampLight.position.set(2.9, 4.35, 2.5);
  root.add(eastLampLight);

  const bulbGlowGeo = track(new THREE.SphereGeometry(0.11, 10, 8));
  const bulbGlowMat = track(
    new THREE.MeshBasicMaterial({ color: "#ffe4b5" })
  );

  let citizen: MixamoActorRig | null = null;
  let pedestrian: MixamoActorRig | null = null;
  let tukTukGroup: THREE.Group | null = null;
  let sedanGroup: THREE.Group | null = null;
  let shopGlassMat: THREE.MeshStandardMaterial | null = null;

  const loadCoreStreetAsync = async () => {
    // A. Load 1K WebP PBR Textures (Asphalt + Clean Urban Concrete Sidewalk + Plaster Walls)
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

    // B. Load clean single-part Poly Haven architectural props + Kate Mixamo Hero + Auto-rickshaw
    const [lampAsset, heroRig, tukAsset] = await Promise.all([
      loadNormalizedEnvAsset("/story/assets/env/street_lamp_01.glb", { targetHeightMeters: 4.85, maxAnisotropy }),
      loadMixamoActor("/story/assets/characters/citizen_kate.glb", 1.66),
      loadNormalizedEnvAsset("/story/assets/env/tuk-tuk.glb", { targetHeightMeters: 1.78, maxAnisotropy }),
    ]);

    // Ground-floor mixed active storefronts & crisp corrugated rolled-steel shutter doors (`zero protruding white hood!`)
    const shopFrameMat = track(new THREE.MeshStandardMaterial({ color: "#28303b", roughness: 0.65, metalness: 0.25 }));
    const shutterTex = track(createCorrugatedShutterTexture());
    const shutterMat = track(
      new THREE.MeshStandardMaterial({
        map: shutterTex,
        roughness: 0.56,
        metalness: 0.48,
      })
    );
    const localShopGlassMat = track(
      new THREE.MeshStandardMaterial({
        map: screens?.shopInteriorTexture || null,
        color: "#ffd8a8",
        emissive: "#ffb366",
        emissiveMap: screens?.shopInteriorTexture || null,
        emissiveIntensity: 0.85,
        roughness: 0.22,
      })
    );
    shopGlassMat = localShopGlassMat;
    const shutterLocations = [7.2, 1.8, -4.4, -11.0, -18.2];
    shutterLocations.forEach((sz, idx) => {
      for (const side of [-1, 1]) {
        const useOpenShop = (idx + (side > 0 ? 1 : 0)) % 2 === 0;
        if (useOpenShop) {
          const portal = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 2.55, 2.9)), shopFrameMat);
          portal.position.set(side * 6.08, 1.44, sz);
          const glass = new THREE.Mesh(track(new THREE.PlaneGeometry(2.55, 2.2)), localShopGlassMat);
          glass.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
          glass.position.set(side * 5.97, 1.44, sz);
          const lintel = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.22, 3.15)), darkTrimMat);
          lintel.position.set(side * 5.94, 2.84, sz);
          root.add(portal, glass, lintel);
        } else {
          const recess = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 2.62, 2.85)), shopFrameMat);
          recess.position.set(side * 6.08, 1.47, sz);
          const shutterFace = new THREE.Mesh(track(new THREE.PlaneGeometry(2.55, 2.42)), shutterMat);
          shutterFace.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
          shutterFace.position.set(side * 5.98, 1.42, sz);
          const hood = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.26, 2.88)), darkTrimMat);
          hood.position.set(side * 5.98, 2.72, sz);
          root.add(recess, shutterFace, hood);
        }
      }
    });

    // Install cast-iron streetlamps cleanly onto curb edge + warm filament bulbs & ambient halo sprites
    for (const [lx, ly, lz] of lampPositions) {
      const l = lampAsset.group.clone(true);
      l.position.set(lx, ly, lz);
      l.rotation.y = lx < 0 ? Math.PI / 2 : -Math.PI / 2;
      lampGroup.add(l);

      const bulb = new THREE.Mesh(bulbGlowGeo, bulbGlowMat);
      bulb.position.set(lx, ly + 4.45, lz);
      const halo = new THREE.Sprite(haloMat);
      halo.position.set(lx, ly + 4.45, lz);
      halo.scale.set(2.4, 2.4, 1);
      lampGroup.add(bulb, halo);
    }

    // Load exact Mixamo motion-capture clips onto Kate (`colon-stripped boneLookup guarantees 100% live bind!`)
    await Promise.all([
      heroRig.loadClip("walking", "/story/assets/clips/walking.json", { stripRootMotion: true }),
      heroRig.loadClip("walk_stop", "/story/assets/clips/walk_stop.json", { stripRootMotion: true }),
      heroRig.loadClip("idle", "/story/assets/clips/idle.json"),
      heroRig.loadClip("looking_down", "/story/assets/clips/looking_down.json"),
    ]);
    heroRig.root.position.set(-3.95, 0.16, 5.4);
    heroRig.root.rotation.y = Math.PI;
    root.add(heroRig.root);
    citizen = heroRig;

    tukTukGroup = tukAsset.group;
    tukTukGroup.position.set(1.25, 0, 9.0);
    tukTukGroup.rotation.y = Math.PI;
    root.add(tukTukGroup);
  };

  const loadSecondaryPropsAsync = async () => {
    const [shrub, tree, trash, hydrant, sedan, parkedCar, remyRig] = await Promise.all([
      loadNormalizedEnvAsset("/story/assets/env/shrub_01.glb", {
        targetHeightMeters: 0.68,
        includePattern: /shrub_01_a/i,
        maxAnisotropy,
      }),
      loadNormalizedEnvAsset("/story/assets/env/tree_small_02.glb", { targetHeightMeters: 5.0, maxAnisotropy }),
      loadNormalizedEnvAsset("/story/assets/env/metal_trash_can.glb", {
        targetHeightMeters: 0.84,
        includePattern: /^metal_trash_can(_handle|$)/i,
        excludePattern: /rust|lid/i,
        maxAnisotropy,
      }),
      loadNormalizedEnvAsset("/story/assets/env/fire_hydrant.glb", {
        targetHeightMeters: 0.72,
        includePattern: /_aged$/i,
        maxAnisotropy,
      }),
      loadNormalizedEnvAsset("/story/assets/env/sedan.glb", { targetHeightMeters: 1.48, maxAnisotropy }),
      loadNormalizedEnvAsset("/story/assets/env/covered_car.glb", { targetHeightMeters: 1.45, maxAnisotropy }),
      loadMixamoActor("/story/assets/characters/pedestrian_remy.glb", 1.76),
    ]);

    // Mute bright toy atlas palette on 3DStreet sedan into understated charcoal-slate metallic
    sedan.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        const std = m as THREE.MeshStandardMaterial;
        if (std?.name === "atlas_colors") {
          std.color.set("#5e6978");
          std.roughness = 0.42;
          std.metalness = 0.28;
          std.needsUpdate = true;
        }
      });
    });

    // Foreground & midground street foliage placed strictly on concrete sidewalks (`x = ±5.1..5.6`)
    for (const [tx, tz, ry] of [
      [-5.1, 8.2, 0.4],
      [-5.1, -6.4, -0.7],
      [5.1, -1.2, 1.2],
      [5.1, -14.5, -0.5],
    ]) {
      const tr = tree.group.clone(true);
      tr.position.set(tx, 0.16, tz);
      tr.rotation.y = ry;
      root.add(tr);
    }

    // Compact shrubs nestled cleanly along building planter border (`never across road!`)
    for (const [sx, sz, rotY] of [
      [-5.4, 6.2, 0.4],
      [-5.4, -1.2, 1.3],
      [5.4, 4.5, -0.5],
      [5.4, -5.8, 0.8],
    ]) {
      const sh = shrub.group.clone(true);
      sh.position.set(sx, 0.16, sz);
      sh.rotation.y = rotY;
      root.add(sh);
    }

    hydrant.group.position.set(-3.82, 0.16, 4.4);
    trash.group.position.set(-4.65, 0.16, -1.4);
    root.add(hydrant.group, trash.group);

    parkedCar.group.position.set(2.38, 0, -19.5);
    root.add(parkedCar.group);

    sedanGroup = sedan.group;
    sedanGroup.position.set(1.65, 0, -28);
    root.add(sedanGroup);

    // Preload Scene 02 & Scene 06 Mixamo motion-capture clips cleanly in background
    if (citizen) {
      await Promise.all([
        citizen.loadClip("texting_standing", "/story/assets/clips/texting_standing.json"),
        citizen.loadClip("talking_phone", "/story/assets/clips/talking_phone.json"),
        citizen.loadClip("happy_idle", "/story/assets/clips/happy_idle.json"),
      ]);
    }

    await remyRig.loadClip("walking", "/story/assets/clips/walking.json", { stripRootMotion: true });
    remyRig.root.position.set(4.35, 0.16, -6.5);
    remyRig.root.rotation.y = 0;
    root.add(remyRig.root);
    pedestrian = remyRig;
  };

  return {
    root,
    get citizen() {
      return citizen;
    },
    get pedestrian() {
      return pedestrian;
    },
    puddlePos,
    loadCoreStreetAsync,
    loadSecondaryPropsAsync,
    update: (globalProgress, morningT, elapsed) => {
      const p = Math.max(0, Math.min(1, globalProgress));
      const smooth = (e0: number, e1: number, x: number) => {
        const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
        return t * t * (3 - 2 * t);
      };

      rippleNormalTex.offset.set(elapsed * 0.025, elapsed * 0.018);
      pulseTex.offset.x = -elapsed * 0.85;

      // Crossfade lighting & repaired road across dusk -> sunrise (`Scenes 05-06`)
      const duskWeight = 1 - morningT;
      heroLampSpot.intensity = 24 * duskWeight + 2.5 * morningT;
      midLampLight.intensity = 12 * duskWeight + 1.0 * morningT;
      eastLampLight.intensity = 10 * duskWeight + 1.0 * morningT;
      haloMat.opacity = 0.72 * duskWeight;
      bulbGlowMat.color.set(morningT > 0.5 ? "#d8dee9" : "#ffe4b5");
      if (shopGlassMat) {
        shopGlassMat.emissiveIntensity = 0.85 * duskWeight + 0.12 * morningT;
      }

      // Scene 05 Asphalt Repair Reveal (`p = 0.68..0.78`)
      const repairFade = smooth(0.68, 0.78, p);
      patchMat.opacity = repairFade;
      puddleWaterMat.opacity = 0.9 * (1 - repairFade);
      craterMat.opacity = 1 - repairFade;

      // Brand-blue spline (`Scenes 02-03: p = 0.26..0.48`, smoothly fades before entering office!)
      const beamVis = smooth(0.26, 0.34, p) * (1 - smooth(0.46, 0.52, p));
      signalMat.opacity = beamVis * 0.92;
      signalTube.visible = beamVis > 0.02;

      // Scene 03 Extraction Plate (`p = 0.34..0.50`)
      const underVis = smooth(0.34, 0.39, p) * (1 - smooth(0.47, 0.52, p));
      underMat.opacity = underVis;
      underPlate.visible = underVis > 0.02;
      if (screens && underPlate.visible) {
        screens.updateUnderstandingProgress(smooth(0.34, 0.48, p));
      }

      // Scene 05 Resolution Accountability Plate (`p = 0.72..0.86`)
      const resVis = smooth(0.72, 0.77, p) * (1 - smooth(0.83, 0.87, p));
      resMat.opacity = resVis;
      resPlate.visible = resVis > 0.02;
      if (screens && resPlate.visible) {
        screens.updateResolutionProgress(smooth(0.72, 0.85, p));
      }

      // Update Hero Smartphone Screen (`Voice UI in Scene 02 -> Resolved Notification in Scene 06`)
      const showPhoneVoice = smooth(0.18, 0.24, p) * (1 - smooth(0.33, 0.38, p));
      const showPhoneMorning = smooth(0.84, 0.87, p) * (1 - smooth(0.92, 0.96, p));
      const phoneVis = Math.max(showPhoneVoice, showPhoneMorning);
      heroPhoneFrame.visible = phoneVis > 0.05;
      heroPhoneMat.opacity = phoneVis;
      // In Ch2 align with Kate's raised gesture; in Ch6A offset cleanly beside relaxed shoulder
      heroPhoneFrame.position.set(p > 0.65 ? -3.3 : -3.54, 1.34, p > 0.65 ? 1.52 : 1.48);
      heroPhoneFrame.rotation.set(-0.08, p > 0.65 ? -0.48 : -0.58, 0);
      phoneOledLight.intensity = showPhoneVoice * 1.45;
      if (screens && heroPhoneFrame.visible) {
        screens.updatePhoneMode(
          p > 0.65 ? "resolved" : "voice",
          elapsed,
          showPhoneVoice
        );
      }

      // 1. HERO CITIZEN (`Kate`) CONTINUOUS ROOT-MOTION CHOREOGRAPHY ACROSS ALL 6 SCENES (`p = 0 .. 1`)
      if (citizen) {
        // Scene 01 mapped linearly inside `p = 0.00 .. 0.17`
        const s1T = Math.min(1, p / 0.17);
        const walkPhase = Math.min(1, s1T / 0.46);
        const stopPhase = smooth(0.46, 0.68, s1T);

        const posZ = 5.4 - walkPhase * 3.0 - stopPhase * 0.75;
        citizen.root.position.set(-3.92, 0.16, posZ);

        // Faces crossing gutter in Scene 01 -> angled cleanly along avenue for OTS smartphone & sunlit morning street
        const s1Yaw = THREE.MathUtils.lerp(Math.PI, Math.PI - 0.78, smooth(0.60, 0.88, s1T));
        const s6Yaw = THREE.MathUtils.lerp(s1Yaw, Math.PI - 0.55, smooth(0.80, 0.88, p));
        citizen.root.rotation.y = p < 0.80 ? s1Yaw : s6Yaw;

        const wWalk = s1T < 0.46 ? 1 : 1 - smooth(0.42, 0.50, s1T);
        const wStop = smooth(0.42, 0.48, s1T) * (1 - smooth(0.64, 0.72, s1T));
        const wLookDown = smooth(0.68, 0.84, s1T) * (1 - smooth(0.165, 0.21, p));
        // Hold raised smartphone arm in BOTH Voice Capture (Ch2) AND Morning Confirmation (Ch6A)
        const wSpeak = smooth(0.175, 0.23, p) * (1 - smooth(0.35, 0.42, p));
        const wMorningHold = smooth(0.83, 0.87, p) * (1 - smooth(0.92, 0.96, p)) * 0.62;
        const wHappy = smooth(0.83, 0.89, p);
        const wIdle = Math.max(0.08, 1 - Math.min(1, wWalk + wStop + wLookDown + wSpeak + wHappy));

        const weights: Record<string, number> = {
          walking: wWalk,
          walk_stop: wStop,
          looking_down: wLookDown,
          texting_standing: wSpeak * 0.72 + wMorningHold,
          talking_phone: wSpeak * 0.28,
          happy_idle: wHappy,
          idle: wIdle,
        };
        const sumW = Math.max(0.001, Object.values(weights).reduce((a, b) => a + b, 0));
        for (const k of Object.keys(weights)) weights[k] /= sumW;

        citizen.blendWeights(weights, {
          walking: walkPhase * 2.8,
          walk_stop: stopPhase * 1.55,
          idle: elapsed * 0.75,
          looking_down: 0.4 + smooth(0.68, 1.0, s1T) * 2.2 + elapsed * 0.15,
          texting_standing: (elapsed * 0.65) % 5.4,
          talking_phone: (elapsed * 0.65) % 5.4,
          happy_idle: (elapsed * 0.8) % 2.9,
        });
      }

      if (pedestrian) {
        const strideDur = 1.4;
        const cycleDist = 1.501;
        const speed = cycleDist / strideDur;
        const travel = (elapsed + p * 28.0) * speed;
        const rz = -12 + (travel % 28);
        pedestrian.root.position.set(4.35, 0.16, rz);
        pedestrian.blendWeights(
          { walking: 1 },
          { walking: ((travel / cycleDist) * strideDur) % strideDur }
        );
      }

      if (tukTukGroup) {
        const tTravel = p * 36.0 + elapsed * 1.6;
        const tz = 11.0 - (tTravel % 44);
        const swerveX = 1.05 + Math.exp(-Math.pow((tz - puddlePos.z) / 2.2, 2)) * 0.42 * duskWeight;
        tukTukGroup.position.set(swerveX, 0, tz);
        tukTukGroup.rotation.y =
          Math.PI + Math.exp(-Math.pow((tz - puddlePos.z) / 2.2, 2)) * 0.12 * duskWeight * Math.sign(tz - puddlePos.z);
      }

      if (sedanGroup) {
        // Safely loops mid-street behind crosswalk (`z = -46 .. -16`)
        const sTravel = p * 26.0 + elapsed * 2.2;
        const sz = -46.0 + (sTravel % 30);
        sedanGroup.position.set(1.65, 0, sz);
        sedanGroup.rotation.y = 0;
      }
    },
    dispose: () => {
      citizen?.dispose();
      pedestrian?.dispose();
      disposables.forEach((d) => d.dispose());
    },
  };
}
