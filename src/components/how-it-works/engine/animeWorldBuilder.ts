import * as THREE from "three";
import {
  AnimeAtmosphereUniforms,
  AnimeWorldTextures,
  createAnimeCelMaterial,
  createDelicateInkOutlineMaterial,
  createWetPuddleMaterial,
} from "./animeShadersAndTextures";
import { createAnimeCharacterRig, AnimeCharacterRig } from "./animeCharactersBuilder";
import { createAnimeTrafficSystem, AnimeTrafficSystem } from "./animeTrafficBuilder";

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function smoothstep(e0: number, e1: number, x: number) {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

/**
 * Generates an organic multi-ridge curved horizon mountain range silhouette
 * using Shape/Extrude ribbon instead of simplistic single-triangle cone peaks.
 */
function createOrganicHorizonRidgeGeo(
  width: number,
  baseHeight: number,
  seed: number
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const half = width * 0.5;
  shape.moveTo(-half, -1);

  const steps = 40;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = -half + t * width;
    const edgeEnv = Math.sin(t * Math.PI);
    const wave =
      Math.sin(t * 7.2 + seed) * 0.42 +
      Math.sin(t * 14.5 + seed * 1.9) * 0.22 +
      Math.cos(t * 23.0 + seed * 0.7) * 0.1;
    const y = Math.max(0.2, edgeEnv * baseHeight * (0.62 + wave * 0.38));
    shape.lineTo(x, y);
  }

  shape.lineTo(half, -1);
  shape.closePath();

  const geo = new THREE.ShapeGeometry(shape, 16);
  return geo;
}

export interface AnimeStoryWorldRig {
  root: THREE.Group;
  update: (progress: number, elapsed: number) => void;
  dispose: () => void;
}

/**
 * Unified, art-directed Indian coastal ward environment uniting the street canyon
 * (flagstone pavements, downpipes, balconies, pitched roofs, branching sprig trees,
 * organic mountain ridges, moving auto-rickshaws/pedestrians) and the second-floor
 * Municipal Civic Kendra overlooking that very street through an open glass gallery.
 */
export function createAnimeStoryWorld(
  atmosphere: AnimeAtmosphereUniforms,
  textures: AnimeWorldTextures
): AnimeStoryWorldRig {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const inkMat = createDelicateInkOutlineMaterial(0.0042, "#241e32");
  disposables.push(inkMat);

  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };

  const cel = (
    color: string,
    opts: {
      map?: THREE.Texture | null;
      emissive?: string;
      emStrength?: number;
      rim?: number;
      spec?: number;
      opacity?: number;
      doubleSided?: boolean;
      alphaTest?: number;
    } = {}
  ) => {
    const m = createAnimeCelMaterial(atmosphere, {
      color,
      map: opts.map,
      emissiveColor: opts.emissive,
      emissiveStrength: opts.emStrength,
      rimStrength: opts.rim ?? 0.3,
      specularStrength: opts.spec ?? 0.06,
      opacity: opts.opacity ?? 1,
      doubleSided: opts.doubleSided,
      alphaTest: opts.alphaTest,
    });
    disposables.push(m);
    return m;
  };

  const addOutlined = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    parent: THREE.Object3D,
    cast = true,
    receive = true,
    outline = true
  ) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    if (outline) {
      mesh.add(new THREE.Mesh(geo, inkMat));
    }
    parent.add(mesh);
    return mesh;
  };

  // =========================================================================
  // 1. MULTI-SKY ATMOSPHERE + DRIFTING PARALLAX CLOUDS + CREPUSCULAR RAYS
  // =========================================================================
  const skyGeo = track(new THREE.SphereGeometry(68, 32, 24));
  const skyDuskMat = new THREE.MeshBasicMaterial({
    map: textures.skyDuskMap,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    transparent: true,
    opacity: 1,
  });
  const skyTwilightMat = new THREE.MeshBasicMaterial({
    map: textures.skyTwilightMap,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    transparent: true,
    opacity: 0,
  });
  const skyMorningMat = new THREE.MeshBasicMaterial({
    map: textures.skyMorningMap,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    transparent: true,
    opacity: 0,
  });
  disposables.push(skyDuskMat, skyTwilightMat, skyMorningMat);

  const skyDusk = new THREE.Mesh(skyGeo, skyDuskMat);
  const skyTwilight = new THREE.Mesh(skyGeo, skyTwilightMat);
  const skyMorning = new THREE.Mesh(skyGeo, skyMorningMat);
  root.add(skyDusk, skyTwilight, skyMorning);

  const cloudPlaneGeo = track(new THREE.PlaneGeometry(18, 9));
  const cloudPlaneMat = new THREE.MeshBasicMaterial({
    map: textures.cloudLayerMap,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    fog: false,
  });
  disposables.push(cloudPlaneMat);
  const cloudSprites: THREE.Mesh[] = [];
  for (const [cx, cy, cz, sc] of [
    [-11, 10.5, -38, 1.35],
    [3, 11.8, -46, 1.65],
    [14, 9.2, -34, 1.2],
  ]) {
    const cm = new THREE.Mesh(cloudPlaneGeo, cloudPlaneMat);
    cm.position.set(cx, cy, cz);
    cm.scale.setScalar(sc);
    root.add(cm);
    cloudSprites.push(cm);
  }

  const beamGeo = track(new THREE.PlaneGeometry(3.4, 15));
  const beamMat = new THREE.MeshBasicMaterial({
    color: "#ffd9a0",
    transparent: true,
    opacity: 0.075,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  disposables.push(beamMat);
  const sunBeams: THREE.Mesh[] = [];
  for (const [bx, bz] of [
    [-0.9, 0.4],
    [1.2, -5.8],
  ]) {
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(bx, 5.4, bz);
    beam.rotation.set(0.15, 0.35, -0.34);
    root.add(beam);
    sunBeams.push(beam);
  }

  // =========================================================================
  // 2. PAVEMENT, FLAGSTONE FOOTPATHS, CURBS & ARCHITECTURAL TOWN BUILDINGS
  // =========================================================================
  const districtGroup = new THREE.Group();
  root.add(districtGroup);

  const apronGeo = track(new THREE.PlaneGeometry(140, 140));
  const apronMat = cel("#292c3b", { rim: 0.08, spec: 0.02 });
  const apron = new THREE.Mesh(apronGeo, apronMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.02;
  districtGroup.add(apron);

  const roadGeo = track(new THREE.PlaneGeometry(5.2, 34));
  const roadMat = cel("#ffffff", { map: textures.roadPainterlyMap, rim: 0.14, spec: 0.14 });
  const road = addOutlined(roadGeo, roadMat, districtGroup, false, true, false);
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.002, -6.5);

  const pavMat = cel("#ffffff", { map: textures.pavingStoneMap, rim: 0.2, spec: 0.03 });
  const kerbYellowMat = cel("#de9d28", { rim: 0.28, spec: 0.06 });
  const kerbDarkMat = cel("#232836", { rim: 0.18, spec: 0.04 });
  const sidewalkGeo = track(new THREE.BoxGeometry(3.4, 0.14, 34));
  const kerbBlockGeo = track(new THREE.BoxGeometry(0.19, 0.17, 0.96));

  for (const side of [-1, 1]) {
    const pav = addOutlined(sidewalkGeo, pavMat, districtGroup, false, true, true);
    pav.position.set(side * 4.3, 0.07, -6.5);

    for (let kz = -20; kz <= 9; kz += 1.0) {
      const kMat = Math.abs(Math.round(kz)) % 2 === 0 ? kerbYellowMat : kerbDarkMat;
      const kerb = addOutlined(kerbBlockGeo, kMat, districtGroup, true, true, false);
      kerb.position.set(side * 2.68, 0.085, kz);
    }
  }

  // Detailed Neighborhood Townhouse Facades (pitched eaves, downpipes, pillars, awnings, terraces)
  const facadeMats = [
    cel("#ffffff", { map: textures.facadeWarmPlasterMap, rim: 0.3 }),
    cel("#ffffff", { map: textures.facadeTerracottaMap, rim: 0.3 }),
    cel("#ffffff", { map: textures.facadeMintPlasterMap, rim: 0.3 }),
  ];
  const concreteTrimMat = cel("#c2b3a0", { rim: 0.25 });
  const ironGrillMat = cel("#1f2636", { rim: 0.22, spec: 0.18 });
  const terracottaTileMat = cel("#8f4635", { rim: 0.3 });
  const roofMat = cel("#44425a", { rim: 0.22 });
  const pipeMat = cel("#3b4252", { rim: 0.25 });
  const awningMats = [cel("#29614e"), cel("#a34739"), cel("#2a5a75")];
  const warmSignMat = cel("#ffe29a", { emissive: "#ffb347", emStrength: 0.65 });
  const tankMat = cel("#1e293b", { rim: 0.25, spec: 0.2 });

  const leftSpecs = [
    { z: 4.0, h: 3.1, w: 2.3, d: 3.0, pitched: false },
    { z: 0.4, h: 4.1, w: 2.4, d: 3.2, pitched: true },
    { z: -3.4, h: 3.4, w: 2.3, d: 3.1, pitched: false },
    { z: -7.2, h: 4.5, w: 2.5, d: 3.2, pitched: true },
    { z: -11.2, h: 3.6, w: 2.4, d: 3.2, pitched: false },
    { z: -15.2, h: 4.2, w: 2.4, d: 3.2, pitched: true },
  ];

  const rightSpecs = [
    { z: 4.0, h: 3.3, w: 2.3, d: 3.0, pitched: true },
    { z: -6.8, h: 4.2, w: 2.5, d: 3.2, pitched: false },
    { z: -10.8, h: 3.7, w: 2.4, d: 3.1, pitched: true },
    { z: -14.8, h: 4.4, w: 2.4, d: 3.2, pitched: false },
  ];

  const buildArchitecture = (
    side: -1 | 1,
    b: { z: number; h: number; w: number; d: number; pitched: boolean },
    idx: number
  ) => {
    const bx = side * 4.85;
    const facingX = bx - side * (b.w * 0.5);
    const fm = facadeMats[(idx + (side > 0 ? 1 : 0)) % facadeMats.length];

    const body = addOutlined(track(new THREE.BoxGeometry(b.w, b.h, b.d)), fm, districtGroup);
    body.position.set(bx, b.h * 0.5 + 0.14, b.z);

    if (b.pitched) {
      const slope = addOutlined(
        track(new THREE.ConeGeometry(b.w * 0.86, 0.95, 4)),
        terracottaTileMat,
        districtGroup
      );
      slope.rotation.y = Math.PI / 4;
      slope.position.set(bx, b.h + 0.62, b.z);
    } else {
      const parapet = addOutlined(
        track(new THREE.BoxGeometry(b.w + 0.22, 0.22, b.d + 0.22)),
        roofMat,
        districtGroup
      );
      parapet.position.set(bx, b.h + 0.25, b.z);
      const tank = addOutlined(track(new THREE.CylinderGeometry(0.28, 0.28, 0.55, 12)), tankMat, districtGroup);
      tank.position.set(bx + side * 0.35, b.h + 0.62, b.z - 0.5);
    }

    // Ground storefront wooden veranda columns & sloped awning
    for (const pz of [-b.d * 0.36, b.d * 0.36]) {
      const col = addOutlined(track(new THREE.CylinderGeometry(0.055, 0.065, 1.12, 8)), concreteTrimMat, districtGroup);
      col.position.set(facingX - side * 0.45, 0.7, b.z + pz);
    }

    const downPipe = addOutlined(track(new THREE.CylinderGeometry(0.032, 0.032, b.h, 8)), pipeMat, districtGroup);
    downPipe.position.set(facingX - side * 0.03, b.h * 0.5 + 0.14, b.z + b.d * 0.46);

    const awning = addOutlined(
      track(new THREE.BoxGeometry(0.64, 0.055, b.d * 0.8)),
      awningMats[idx % awningMats.length],
      districtGroup
    );
    awning.position.set(facingX - side * 0.28, 1.24, b.z);
    awning.rotation.z = side * 0.32;

    const sign = addOutlined(
      track(new THREE.BoxGeometry(0.07, 0.24, b.d * 0.44)),
      warmSignMat,
      districtGroup,
      false,
      false,
      true
    );
    sign.position.set(facingX - side * 0.06, 1.56, b.z);

    // First-Floor Balcony Slab + Railing + Flower Box
    const balc = addOutlined(track(new THREE.BoxGeometry(0.54, 0.1, b.d * 0.62)), concreteTrimMat, districtGroup);
    balc.position.set(facingX - side * 0.24, 2.15, b.z);

    const rail = addOutlined(track(new THREE.BoxGeometry(0.045, 0.32, b.d * 0.6)), ironGrillMat, districtGroup);
    rail.position.set(facingX - side * 0.48, 2.35, b.z);

    if (b.h >= 3.4) {
      const chajja = addOutlined(track(new THREE.BoxGeometry(0.36, 0.07, b.d * 0.68)), concreteTrimMat, districtGroup);
      chajja.position.set(facingX - side * 0.16, 3.12, b.z);
    }
  };

  leftSpecs.forEach((b, i) => buildArchitecture(-1, b, i));
  rightSpecs.forEach((b, i) => buildArchitecture(1, b, i));

  // =========================================================================
  // 3. FLOOR 2 CIVIC OFFICE OVERLOOKING STREET (OPEN PANORAMIC STUDIO)
  // =========================================================================
  const groundCivicShop = addOutlined(track(new THREE.BoxGeometry(2.6, 2.32, 3.8)), facadeMats[2], districtGroup);
  groundCivicShop.position.set(5.0, 1.3, -2.1);

  const groundShopAwning = addOutlined(track(new THREE.BoxGeometry(0.65, 0.07, 3.1)), awningMats[0], districtGroup);
  groundShopAwning.position.set(3.45, 1.25, -2.1);
  groundShopAwning.rotation.z = 0.32;

  const civicOfficeGroup = new THREE.Group();
  civicOfficeGroup.position.set(4.95, 2.48, -2.1);
  districtGroup.add(civicOfficeGroup);

  const officeFloorMat = cel("#6b4c39", { rim: 0.2, spec: 0.08, emissive: "#3b2a20", emStrength: 0.22 });
  const officeWallMat = cel("#3f4c70", { rim: 0.26, emissive: "#ffe4b8", emStrength: 0.24, doubleSided: true });
  const walnutBeamMat = cel("#3f2e26", { rim: 0.22 });

  const offFloor = addOutlined(track(new THREE.BoxGeometry(3.4, 0.16, 4.1)), officeFloorMat, civicOfficeGroup);
  offFloor.position.set(0, -0.08, 0);

  const offEastWall = addOutlined(track(new THREE.BoxGeometry(0.18, 2.55, 4.1)), officeWallMat, civicOfficeGroup);
  offEastWall.position.set(1.62, 1.27, 0);

  const offNorthWall = addOutlined(track(new THREE.BoxGeometry(3.4, 2.55, 0.18)), officeWallMat, civicOfficeGroup);
  offNorthWall.position.set(0, 1.27, -1.96);

  // Warm Wooden Bookshelf & Illuminated Wall Notice Board inside Studio
  const shelfFrame = addOutlined(track(new THREE.BoxGeometry(0.28, 1.8, 1.15)), walnutBeamMat, civicOfficeGroup);
  shelfFrame.position.set(1.42, 0.9, -1.25);

  const wallBoard = addOutlined(
    track(new THREE.BoxGeometry(0.04, 0.84, 1.35)),
    cel("#b8a386", { emissive: "#524332", emStrength: 0.1 }),
    civicOfficeGroup,
    false,
    false,
    true
  );
  wallBoard.position.set(1.48, 1.48, -0.2);

  const offRoof = addOutlined(track(new THREE.BoxGeometry(3.75, 0.22, 4.35)), roofMat, civicOfficeGroup);
  offRoof.position.set(0.05, 2.62, 0);

  const baySill = addOutlined(track(new THREE.BoxGeometry(0.24, 0.32, 4.0)), walnutBeamMat, civicOfficeGroup);
  baySill.position.set(-1.58, 0.16, 0);

  const mullionGeo = track(new THREE.BoxGeometry(0.11, 2.55, 0.11));
  const rearCornerMullion = addOutlined(mullionGeo, walnutBeamMat, civicOfficeGroup);
  rearCornerMullion.position.set(-1.58, 1.27, -1.92);

  // Oak Civic Map Drafting Table inside studio
  const oakTableMat = cel("#7c5840", { rim: 0.28, spec: 0.1 });
  const mapTableTop = addOutlined(track(new THREE.BoxGeometry(1.58, 0.1, 1.75)), oakTableMat, civicOfficeGroup);
  mapTableTop.position.set(-0.32, 0.74, 0.05);

  const tableBase = addOutlined(track(new THREE.BoxGeometry(1.18, 0.72, 1.35)), cel("#3e2c23"), civicOfficeGroup);
  tableBase.position.set(-0.32, 0.35, 0.05);

  const blueprintSurface = new THREE.Mesh(
    track(new THREE.PlaneGeometry(1.36, 1.48)),
    new THREE.MeshBasicMaterial({ map: textures.wardMapTableTex, transparent: true, opacity: 0.96 })
  );
  blueprintSurface.rotation.x = -Math.PI / 2;
  blueprintSurface.position.set(-0.32, 0.802, 0.05);
  civicOfficeGroup.add(blueprintSurface);

  // Ch 04 Live CanvasTexture AI Transformation Projection Sheet directly above Table Map
  const aiSheetMat = new THREE.MeshBasicMaterial({
    map: textures.aiAnalysisSheetTex,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
  });
  disposables.push(aiSheetMat);
  const aiSheetMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(1.36, 0.68)), aiSheetMat);
  aiSheetMesh.position.set(-0.34, 1.15, 0.05);
  aiSheetMesh.rotation.set(-0.18, -0.78, 0);
  civicOfficeGroup.add(aiSheetMesh);

  // Ch 05 Extruded 3D Ward Cluster Relief Bars rising from Map Blueprint
  const reliefGeo = track(new THREE.BoxGeometry(0.18, 1, 0.18));
  const wardHeights = [0.22, 0.68, 0.31, 0.54, 0.18, 0.78, 0.28, 0.44, 0.62];
  const wardReliefBars: THREE.Mesh[] = [];
  wardHeights.forEach((h, i) => {
    const isHot = h > 0.6;
    const isMed = h > 0.45 && h <= 0.6;
    const mat = cel(isHot ? "#f59e0b" : isMed ? "#60a5fa" : "#64748b", {
      emissive: isHot ? "#d97706" : isMed ? "#2563eb" : "#000000",
      emStrength: isHot ? 0.55 : isMed ? 0.28 : 0,
      opacity: 0,
    });
    const col = i % 3;
    const row = Math.floor(i / 3);
    const bar = addOutlined(reliefGeo, mat, civicOfficeGroup, true, true, true);
    bar.userData = { targetH: h, mat };
    bar.position.set(-0.68 + col * 0.36, 0.8, -0.32 + row * 0.36);
    bar.scale.set(1, 0.01, 1);
    wardReliefBars.push(bar);
  });

  // Architect Lamp & Real `/mp` Widescreen Console beside Meera (`Ch 06`)
  const deskLampBase = addOutlined(track(new THREE.CylinderGeometry(0.025, 0.035, 0.38, 10)), cel("#d97706"), civicOfficeGroup);
  deskLampBase.position.set(0.28, 0.96, -0.62);
  const deskShade = addOutlined(track(new THREE.ConeGeometry(0.14, 0.14, 14)), cel("#1e3a5f"), civicOfficeGroup);
  deskShade.position.set(0.18, 1.15, -0.56);
  deskShade.rotation.z = 0.45;

  const consoleFrame = addOutlined(track(new THREE.BoxGeometry(0.74, 0.42, 0.035)), cel("#1e293b"), civicOfficeGroup);
  consoleFrame.position.set(0.18, 1.07, 0.52);
  consoleFrame.rotation.set(-0.28, -0.82, 0);

  const consoleStand = addOutlined(track(new THREE.CylinderGeometry(0.025, 0.055, 0.24, 10)), cel("#334155"), civicOfficeGroup);
  consoleStand.position.set(0.18, 0.91, 0.54);

  const consoleScreenFace = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.71, 0.39)),
    new THREE.MeshBasicMaterial({ map: textures.mpMonitorTex })
  );
  consoleScreenFace.position.set(0, 0, 0.023);
  consoleFrame.add(consoleScreenFace);

  const authorityRig: AnimeCharacterRig = createAnimeCharacterRig(
    atmosphere,
    textures.authorityFaceTex,
    "authority"
  );
  authorityRig.root.position.set(0.7, 0.02, 0.05);
  authorityRig.root.rotation.y = -1.42;
  civicOfficeGroup.add(authorityRig.root);

  const chairSeat = addOutlined(track(new THREE.BoxGeometry(0.42, 0.07, 0.42)), cel("#362b26"), civicOfficeGroup);
  chairSeat.position.set(0.78, 0.48, 0.07);
  const chairBack = addOutlined(track(new THREE.BoxGeometry(0.07, 0.52, 0.42)), cel("#362b26"), civicOfficeGroup);
  chairBack.position.set(0.96, 0.76, 0.07);

  // =========================================================================
  // 4. ORGANIC BRANCHING SPRIG TREES, SWEEPING COASTAL HILLS & ISSUE PROPS
  // =========================================================================
  const poleMat = cel("#293044", { rim: 0.22 });
  const lampGlowMat = new THREE.MeshBasicMaterial({ color: "#ffe3a8", transparent: true, opacity: 1 });
  disposables.push(lampGlowMat);
  const bulbGeo = track(new THREE.SphereGeometry(0.075, 12, 10));
  const lampBulbs: THREE.Mesh[] = [];

  for (const zPos of [3.5, -1.8, -7.0, -12.2]) {
    for (const side of [-1, 1]) {
      const xP = side * 2.82;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(xP, 0.14, zPos),
        new THREE.Vector3(xP, 2.05, zPos),
        new THREE.Vector3(xP - side * 0.14, 2.46, zPos),
        new THREE.Vector3(xP - side * 0.5, 2.48, zPos),
      ]);
      const pGeo = track(new THREE.TubeGeometry(curve, 14, 0.03, 8, false));
      addOutlined(pGeo, poleMat, districtGroup, true, false, false);

      const bulb = new THREE.Mesh(bulbGeo, lampGlowMat);
      bulb.position.set(xP - side * 0.5, 2.4, zPos);
      districtGroup.add(bulb);
      lampBulbs.push(bulb);
    }
  }

  const wireMat = new THREE.MeshBasicMaterial({ color: "#1d2136", transparent: true, opacity: 0.68 });
  disposables.push(wireMat);
  const uPoleGeo = track(new THREE.CylinderGeometry(0.042, 0.062, 4.6, 8));
  const crossGeo = track(new THREE.BoxGeometry(0.7, 0.055, 0.055));

  for (const wz of [2.5, -4.6, -11.8]) {
    const lp = addOutlined(uPoleGeo, poleMat, districtGroup, true, false, false);
    lp.position.set(-3.28, 2.3, wz);
    const lc = addOutlined(crossGeo, poleMat, districtGroup, false, false, false);
    lc.position.set(-3.28, 4.35, wz);

    const cat = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2.98, 4.32, wz),
      new THREE.Vector3(0.0, 3.72, wz - 0.35),
      new THREE.Vector3(3.15, 4.38, wz - 0.75),
    ]);
    districtGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(cat, 20, 0.011, 4, false)), wireMat));
  }

  // Organic Forked Trunk + Painted Alpha Botanical Leaf Sprig Foliage Canopies
  const trunkMat = cel("#543d30", { rim: 0.2 });
  const sprigMat = cel("#ffffff", {
    map: textures.foliageSprigMap,
    alphaTest: 0.25,
    doubleSided: true,
    rim: 0.38,
    spec: 0.02,
  });
  const sprigGeo = track(new THREE.PlaneGeometry(1.18, 1.18));
  const canopyGroups: THREE.Group[] = [];

  for (const [tx, tz] of [
    [-3.18, 1.5],
    [3.18, 1.2],
    [-3.18, -5.2],
    [3.18, -8.5],
    [-3.18, -12.6],
  ]) {
    // Gnarled curved main trunk + 2 forked upper boughs
    const mainCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(tx, 0.14, tz),
      new THREE.Vector3(tx + 0.04, 0.95, tz + 0.04),
      new THREE.Vector3(tx - 0.05, 1.75, tz - 0.03),
    ]);
    addOutlined(track(new THREE.TubeGeometry(mainCurve, 10, 0.075, 8, false)), trunkMat, districtGroup);

    const branchB = new THREE.CatmullRomCurve3([
      new THREE.Vector3(tx + 0.02, 1.25, tz),
      new THREE.Vector3(tx + (tx < 0 ? 0.38 : -0.38), 1.85, tz + 0.16),
    ]);
    addOutlined(track(new THREE.TubeGeometry(branchB, 6, 0.04, 6, false)), trunkMat, districtGroup);

    const cg = new THREE.Group();
    cg.position.set(tx, 1.98, tz);
    districtGroup.add(cg);
    canopyGroups.push(cg);

    for (const [ox, oy, oz, ry, sc] of [
      [0, 0.12, 0, 0.2, 1.15],
      [0.24, 0.26, 0.18, 1.1, 0.92],
      [-0.25, 0.18, -0.14, -0.8, 0.96],
      [0.05, 0.38, -0.12, 2.2, 0.85],
    ]) {
      const sp = new THREE.Mesh(sprigGeo, sprigMat);
      sp.position.set(ox, oy, oz);
      sp.rotation.y = ry;
      sp.scale.setScalar(sc);
      sp.castShadow = true;
      cg.add(sp);
    }
  }

  // Sweeping Multi-Peak Coastal Ridges (replaces boxy triangular cones!)
  const farRidgeMat = cel("#484269", { rim: 0.14 });
  const nearRidgeMat = cel("#373556", { rim: 0.18 });
  const farRidge = new THREE.Mesh(track(createOrganicHorizonRidgeGeo(48, 5.6, 1.4)), farRidgeMat);
  farRidge.position.set(0, -0.3, -32);
  districtGroup.add(farRidge);

  const nearRidge = new THREE.Mesh(track(createOrganicHorizonRidgeGeo(36, 3.8, 3.8)), nearRidgeMat);
  nearRidge.position.set(-2, -0.3, -25);
  districtGroup.add(nearRidge);

  // Pothole + Reflective Ripple Puddle + Bin + Active Dawn Roadwork Barrier & Safety Cones
  const puddleMat = createWetPuddleMaterial(atmosphere);
  disposables.push(puddleMat);
  const potholeRimMat = cel("#1d212e", { rim: 0.2, spec: 0.12 });
  const potholeRim = addOutlined(track(new THREE.CylinderGeometry(0.55, 0.46, 0.035, 22)), potholeRimMat, districtGroup, false, true, false);
  potholeRim.position.set(-0.68, 0.015, 1.3);
  potholeRim.scale.set(1.28, 1, 0.86);

  const puddle = new THREE.Mesh(track(new THREE.CircleGeometry(0.49, 24)), puddleMat);
  puddle.rotation.x = -Math.PI / 2;
  puddle.position.set(-0.68, 0.036, 1.3);
  puddle.scale.set(1.22, 0.82, 1);
  districtGroup.add(puddle);

  const bin = addOutlined(track(new THREE.CylinderGeometry(0.21, 0.18, 0.56, 14)), cel("#276a4d"), districtGroup);
  bin.position.set(2.34, 0.42, 0.4);

  const bagGeo = track(new THREE.DodecahedronGeometry(0.14, 0));
  const litterMeshes: THREE.Mesh[] = [];
  for (const [lx, lz, sc] of [
    [2.02, 0.62, 1.0],
    [1.86, 0.34, 0.85],
    [2.15, 0.12, 0.78],
  ]) {
    const lm = addOutlined(bagGeo, cel(litterMeshes.length % 2 === 0 ? "#d7cab2" : "#3f4556"), districtGroup);
    lm.position.set(lx, 0.11, lz);
    lm.scale.set(sc, sc * 0.65, sc);
    litterMeshes.push(lm);
  }

  // Active Dawn Repair Props (`Ch 07`): Safety Cones + Striped Municipal Barrier Sawhorse
  const coneMat = cel("#ea580c", { opacity: 0, rim: 0.4 });
  const barrierMat = cel("#f59e0b", { opacity: 0, rim: 0.35 });
  const coneGeo = track(new THREE.ConeGeometry(0.13, 0.42, 12));
  const repairCones: THREE.Mesh[] = [];
  for (const [cx, cz] of [
    [-1.28, 1.78],
    [-0.08, 1.78],
    [-1.28, 0.82],
  ]) {
    const cn = addOutlined(coneGeo, coneMat, districtGroup);
    cn.position.set(cx, 0.22, cz);
    repairCones.push(cn);
  }

  const barrierGroup = new THREE.Group();
  const barBeam = addOutlined(track(new THREE.BoxGeometry(1.15, 0.14, 0.08)), barrierMat, barrierGroup);
  barBeam.position.set(-0.68, 0.46, 1.85);
  districtGroup.add(barrierGroup);

  // =========================================================================
  // 5. CITIZEN HERO ("AARAV"), LIVING TRAFFIC & SIGNAL STREAM TO CIVIC WINDOW
  // =========================================================================
  const citizenRig: AnimeCharacterRig = createAnimeCharacterRig(
    atmosphere,
    textures.characterFaceTex,
    "citizen"
  );
  citizenRig.root.position.set(-1.62, 0.14, 2.75);
  citizenRig.root.rotation.y = 0.78;
  districtGroup.add(citizenRig.root);

  const traffic: AnimeTrafficSystem = createAnimeTrafficSystem(atmosphere);
  districtGroup.add(traffic.group);

  const dispatchCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.42, 1.38, 1.85),
    new THREE.Vector3(0.45, 2.55, 0.65),
    new THREE.Vector3(2.85, 3.45, -1.35),
    new THREE.Vector3(4.62, 3.42, -2.05),
  ]);
  const wireStreamMat = new THREE.MeshBasicMaterial({ color: "#7dd3fc", transparent: true, opacity: 0 });
  disposables.push(wireStreamMat);
  const streamTube = new THREE.Mesh(track(new THREE.TubeGeometry(dispatchCurve, 56, 0.016, 6, false)), wireStreamMat);
  root.add(streamTube);

  const signalSlipMat = new THREE.MeshBasicMaterial({ color: "#fef3c7", transparent: true, opacity: 0 });
  disposables.push(signalSlipMat);
  const signalSlip = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.025, 0.34)), signalSlipMat);
  root.add(signalSlip);

  // Morning Gulmohar Petals drifting peacefully across restored avenue (`Ch 08–09`)
  const petalGeo = track(new THREE.PlaneGeometry(0.06, 0.036));
  const petalMat = new THREE.MeshBasicMaterial({
    color: "#fde68a",
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0,
  });
  disposables.push(petalMat);
  const petals: THREE.Mesh[] = [];
  for (let i = 0; i < 28; i++) {
    const pm = new THREE.Mesh(petalGeo, petalMat);
    pm.position.set(Math.sin(i * 2.1) * 3.8, 0.6 + (i % 6) * 0.5, 4.0 - i * 0.36);
    districtGroup.add(pm);
    petals.push(pm);
  }

  return {
    root,
    update: (progress, elapsed) => {
      const p = clamp01(progress);

      const twilightWeight = smoothstep(0.24, 0.38, p) * (1 - smoothstep(0.66, 0.78, p));
      const morningWeight = smoothstep(0.66, 0.8, p);
      const duskWeight = Math.max(0, 1 - twilightWeight - morningWeight);

      skyDuskMat.opacity = duskWeight;
      skyTwilightMat.opacity = twilightWeight;
      skyMorningMat.opacity = morningWeight;
      skyDusk.visible = duskWeight > 0.01;
      skyTwilight.visible = twilightWeight > 0.01;
      skyMorning.visible = morningWeight > 0.01;

      cloudSprites.forEach((cs, idx) => {
        cs.position.x = -12 + ((idx * 10 + elapsed * 0.14) % 28);
      });
      beamMat.opacity = lerp(0.075, 0.125, morningWeight) * (1 - twilightWeight * 0.7);
      sunBeams.forEach((sb, idx) => {
        sb.visible = beamMat.opacity > 0.01;
        sb.rotation.z = -0.34 + Math.sin(elapsed * 0.25 + idx) * 0.02;
      });

      puddleMat.uniforms.uTime.value = elapsed;
      const windGust = 0.85 + Math.sin(elapsed * 0.85) * 0.35;
      canopyGroups.forEach((cg, idx) => {
        cg.rotation.z = Math.sin(elapsed * 1.45 + idx) * 0.042 * windGust;
        cg.rotation.x = Math.cos(elapsed * 1.15 + idx) * 0.028 * windGust;
      });

      const repairPhase = smoothstep(0.7, 0.8, p);
      const resolvedClean = smoothstep(0.81, 0.89, p);
      const conesVis = repairPhase * (1 - resolvedClean);
      coneMat.uniforms.uOpacity.value = conesVis;
      barrierMat.uniforms.uOpacity.value = conesVis;
      repairCones.forEach((c) => {
        c.visible = conesVis > 0.02;
      });
      barrierGroup.visible = conesVis > 0.02;

      const wasteVis = 1 - smoothstep(0.72, 0.8, p);
      litterMeshes.forEach((lm) => {
        lm.visible = wasteVis > 0.02;
        lm.scale.setScalar(wasteVis);
      });

      potholeRimMat.uniforms.uOpacity.value = 1 - resolvedClean;
      puddleMat.uniforms.uOpacity.value = 0.92 * (1 - repairPhase);
      potholeRim.visible = potholeRimMat.uniforms.uOpacity.value > 0.02;
      puddle.visible = puddleMat.uniforms.uOpacity.value > 0.02;

      const flicker = p < 0.24 ? 0.75 + Math.sin(elapsed * 11) * 0.25 : 1.0;
      lampBulbs.forEach((lb, idx) => {
        lb.scale.setScalar(idx === 0 ? flicker : 1.0);
      });

      // Continuous Character Walk -> Inspect -> Report -> Walk Morning Transition
      const introWalkEnd = smoothstep(0.0, 0.09, p);
      const inspectBlend = smoothstep(0.07, 0.12, p) * (1 - smoothstep(0.17, 0.21, p));
      const phoneBlend = smoothstep(0.16, 0.21, p) * (1 - smoothstep(0.32, 0.4, p));
      const finaleWalk = smoothstep(0.72, 0.98, p);

      const walkZ = lerp(3.35, 1.95, introWalkEnd) - finaleWalk * 1.65;
      citizenRig.root.position.set(-1.62, 0.14, walkZ);
      citizenRig.root.rotation.y = lerp(0.78, -0.22, smoothstep(0.74, 0.94, p));

      citizenRig.update(elapsed, {
        walkCycle: elapsed * 4.0,
        walkBlend: Math.max((1 - introWalkEnd) * 0.9, finaleWalk * (p < 0.97 ? 0.75 : 0.15)),
        inspectLean: inspectBlend,
        phoneRaise: phoneBlend,
        windStrength: windGust,
        opacity: 1,
      });

      traffic.update(elapsed, p);

      // Signal trajectory across street into Floor 2 Office
      const streamVis = smoothstep(0.23, 0.3, p) * (1 - smoothstep(0.42, 0.49, p));
      wireStreamMat.opacity = streamVis * 0.58;
      streamTube.visible = streamVis > 0.01;
      const flyT = smoothstep(0.25, 0.41, p);
      signalSlipMat.opacity = streamVis;
      signalSlip.visible = streamVis > 0.01;
      if (signalSlip.visible) {
        const pos = dispatchCurve.getPointAt(flyT);
        signalSlip.position.copy(pos);
        signalSlip.rotation.set(Math.sin(elapsed * 2.5) * 0.2, elapsed * 1.4, Math.cos(elapsed * 2) * 0.15);
      }

      // Ch 04 Live Blueprint AI Extraction Board fading cleanly out before Ch 05 Prioritization
      const sheetVis = smoothstep(0.38, 0.43, p) * (1 - smoothstep(0.47, 0.52, p));
      aiSheetMat.opacity = sheetVis * 0.96;
      aiSheetMesh.visible = sheetVis > 0.02;
      aiSheetMesh.position.y = 1.22 + Math.sin(elapsed * 1.5) * 0.02;

      // Ch 05 Extruded Ward Cluster Bars rising cleanly before Ch 06 Meera close-up
      const barsVis = smoothstep(0.49, 0.54, p) * (1 - smoothstep(0.59, 0.64, p));
      wardReliefBars.forEach((bar) => {
        const uMat = bar.userData.mat as THREE.ShaderMaterial;
        const targetH = bar.userData.targetH as number;
        uMat.uniforms.uOpacity.value = barsVis;
        uMat.depthWrite = barsVis > 0.75;
        bar.visible = barsVis > 0.01;
        if (bar.visible) {
          const h = Math.max(0.02, targetH * 0.72 * smoothstep(0.51, 0.57, p));
          bar.scale.y = h;
          bar.position.y = 0.8 + h * 0.5;
        }
      });

      authorityRig.update(elapsed, {
        seated: 1.0,
        headTurn: smoothstep(0.62, 0.72, p) * 0.28,
        windStrength: 0.15,
        opacity: 1,
      });

      petalMat.opacity = resolvedClean * 0.88;
      petals.forEach((pm, idx) => {
        pm.visible = resolvedClean > 0.04;
        if (pm.visible) {
          pm.position.y = 0.55 + ((idx * 0.35 + elapsed * 0.19) % 2.6);
          pm.position.x = Math.sin(elapsed * 0.85 + idx) * 3.1;
          pm.rotation.set(elapsed * 1.4 + idx, elapsed * 0.9, idx);
        }
      });
    },
    dispose: () => {
      citizenRig.dispose();
      authorityRig.dispose();
      traffic.dispose();
      disposables.forEach((d) => d.dispose());
    },
  };
}
