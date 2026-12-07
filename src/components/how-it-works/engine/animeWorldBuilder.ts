import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {
  AnimeAtmosphereUniforms,
  AnimeWorldTextures,
  createAnimeCelMaterial,
  createDelicateInkOutlineMaterial,
  createSeaHorizonMaterial,
  createWetAsphaltSheenMaterial,
  createWetPuddleMaterial,
} from "./animeShadersAndTextures";
import { createAnimeCharacterRig, AnimeCharacterRig } from "./animeCharactersBuilder";
import { createAnimeTrafficSystem, AnimeTrafficSystem } from "./animeTrafficBuilder";
import { createVoiceRibbonSystem, VoiceRibbonRig } from "./voiceRibbonBuilder";
import {
  getPriorityColorForScore,
  SceneBarProjection,
  WardBarInput,
} from "../storyTypes";

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(e0: number, e1: number, x: number) {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

/**
 * Kailasagiri multi-ridge coastal headland silhouette framing the Bay of Bengal horizon.
 */
function createCoastalHeadlandGeo(
  width: number,
  baseHeight: number,
  seed: number
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const half = width * 0.5;
  shape.moveTo(-half, -1);

  const steps = 48;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = -half + t * width;
    const env = Math.sin(t * Math.PI);
    const ridge =
      Math.sin(t * 6.4 + seed) * 0.44 +
      Math.sin(t * 13.8 + seed * 1.7) * 0.24 +
      Math.cos(t * 21.0 + seed * 0.6) * 0.1;
    const y = Math.max(0.15, env * baseHeight * (0.58 + ridge * 0.42));
    shape.lineTo(x, y);
  }

  shape.lineTo(half, -1);
  shape.closePath();
  return new THREE.ShapeGeometry(shape, 18);
}

export interface AnimeStoryWorldRig {
  root: THREE.Group;
  update: (progress: number, elapsed: number) => void;
  projectWardBars: (camera: THREE.Camera) => SceneBarProjection[];
  dispose: () => void;
}

/**
 * Cohesive stylized Visakhapatnam civic diorama linking:
 * - Main Road school-zone street, Telugu shop signage, swaying coastal palms & Gulmohar canopies
 * - Flooded school-gate pothole, swerving auto-rickshaws, pre-dawn road crew & asphalt roller
 * - Floor 2 Municipal Civic Studio with oak drafting table, progressive Ch 04 tags,
 *   real-data Ch 05 priority grid bars, and re-blocked Ch 06 over-the-shoulder console
 * - Continuous 3D Voice Ribbon weaving sequentially across all 9 chapters
 */
export function createAnimeStoryWorld(
  atmosphere: AnimeAtmosphereUniforms,
  textures: AnimeWorldTextures,
  wardBarsData: WardBarInput[] = []
): AnimeStoryWorldRig {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const inkMat = createDelicateInkOutlineMaterial(0.0038, "#172536");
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
  // 1. MULTI-SKY ATMOSPHERE, CLOUDS, BAY OF BENGAL HORIZON & KAILASAGIRI RIDGE
  // =========================================================================
  const skyGeo = track(new THREE.SphereGeometry(72, 32, 24));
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
    [4, 12.2, -46, 1.65],
    [14, 9.4, -34, 1.2],
  ]) {
    const cm = new THREE.Mesh(cloudPlaneGeo, cloudPlaneMat);
    cm.position.set(cx, cy, cz);
    cm.scale.setScalar(sc);
    root.add(cm);
    cloudSprites.push(cm);
  }

  // Coastal Bay of Bengal horizon strip beyond avenue end
  const seaMat = createSeaHorizonMaterial(atmosphere);
  disposables.push(seaMat);
  const seaPlane = new THREE.Mesh(track(new THREE.PlaneGeometry(110, 42)), seaMat);
  seaPlane.rotation.x = -Math.PI / 2;
  seaPlane.position.set(4, -0.35, -45);
  root.add(seaPlane);

  // Kailasagiri headland ridges + distant lighthouse beacon
  const farRidgeMat = cel("#2e445e", { rim: 0.18 });
  const nearRidgeMat = cel("#243952", { rim: 0.22 });
  const farRidge = new THREE.Mesh(track(createCoastalHeadlandGeo(54, 6.2, 1.3)), farRidgeMat);
  farRidge.position.set(10, -0.35, -38);
  root.add(farRidge);

  const nearRidge = new THREE.Mesh(track(createCoastalHeadlandGeo(36, 4.1, 3.6)), nearRidgeMat);
  nearRidge.position.set(-12, -0.35, -31);
  root.add(nearRidge);

  // =========================================================================
  // 2. ROADWAY, WET ASPHALT SHEEN, SCHOOL ARCHWAY & TELUGU STOREFRONTS
  // =========================================================================
  const districtGroup = new THREE.Group();
  root.add(districtGroup);

  const apronGeo = track(new THREE.PlaneGeometry(140, 120));
  const apronMat = cel("#1d2a3d", { rim: 0.1, spec: 0.03 });
  const apron = new THREE.Mesh(apronGeo, apronMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(0, -0.02, -14);
  districtGroup.add(apron);

  const roadGeo = track(new THREE.PlaneGeometry(5.2, 36));
  const roadMat = cel("#ffffff", { map: textures.roadPainterlyMap, rim: 0.14, spec: 0.16 });
  const road = addOutlined(roadGeo, roadMat, districtGroup, false, true, false);
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.002, -8.0);

  const wetSheenMat = createWetAsphaltSheenMaterial(atmosphere);
  disposables.push(wetSheenMat);
  const wetSheen = new THREE.Mesh(track(new THREE.PlaneGeometry(4.8, 34)), wetSheenMat);
  wetSheen.rotation.x = -Math.PI / 2;
  wetSheen.position.set(0, 0.006, -8.0);
  districtGroup.add(wetSheen);

  const pavMat = cel("#ffffff", { map: textures.pavingStoneMap, rim: 0.2, spec: 0.04 });
  const kerbYellowMat = cel("#e5a93c", { rim: 0.28, spec: 0.08 });
  const kerbDarkMat = cel("#233145", { rim: 0.18, spec: 0.04 });
  const sidewalkGeo = track(new RoundedBoxGeometry(3.4, 0.14, 36, 2, 0.03));
  const kerbBlockGeo = track(new RoundedBoxGeometry(0.19, 0.17, 0.96, 2, 0.03));

  for (const side of [-1, 1]) {
    const pav = addOutlined(sidewalkGeo, pavMat, districtGroup, false, true, true);
    pav.position.set(side * 4.3, 0.07, -8.0);

    for (let kz = -22; kz <= 9; kz += 1.0) {
      const kMat = Math.abs(Math.round(kz)) % 2 === 0 ? kerbYellowMat : kerbDarkMat;
      const kerb = addOutlined(kerbBlockGeo, kMat, districtGroup, true, true, false);
      kerb.position.set(side * 2.68, 0.085, kz);
    }
  }

  // Neighborhood Beveled Mid-Poly Townhouses + Telugu Storefront Signage
  const facadeMats = [
    cel("#ffffff", { map: textures.facadeWarmPlasterMap, rim: 0.3 }),
    cel("#ffffff", { map: textures.facadeTerracottaMap, rim: 0.3 }),
    cel("#ffffff", { map: textures.facadeMintPlasterMap, rim: 0.3 }),
  ];
  const concreteTrimMat = cel("#c2b3a0", { rim: 0.25 });
  const ironGrillMat = cel("#1d2b3e", { rim: 0.22, spec: 0.18 });
  const terracottaTileMat = cel("#8f4635", { rim: 0.3 });
  const roofMat = cel("#3d455c", { rim: 0.22 });
  const awningMats = [cel("#29614e"), cel("#a34739"), cel("#2a5a75")];
  const tankMat = cel("#1d2c3f", { rim: 0.25, spec: 0.2 });

  const shopSignMat = new THREE.MeshBasicMaterial({ map: textures.shopSignMap });
  const schoolSignMat = new THREE.MeshBasicMaterial({ map: textures.schoolSignMap });
  const officeSignMat = new THREE.MeshBasicMaterial({ map: textures.officeSignMap });
  disposables.push(shopSignMat, schoolSignMat, officeSignMat);

  const leftSpecs = [
    { z: 3.6, h: 3.1, w: 2.3, d: 3.0, pitched: false, sign: "school" as const },
    { z: -0.2, h: 4.1, w: 2.4, d: 3.2, pitched: true, sign: "shop" as const },
    { z: -4.2, h: 3.4, w: 2.3, d: 3.1, pitched: false, sign: null },
    { z: -8.2, h: 4.5, w: 2.5, d: 3.2, pitched: true, sign: null },
    { z: -12.4, h: 3.6, w: 2.4, d: 3.2, pitched: false, sign: "shop" as const },
    { z: -16.6, h: 4.2, w: 2.4, d: 3.2, pitched: true, sign: null },
  ];

  const rightSpecs = [
    { z: 3.8, h: 3.3, w: 2.3, d: 3.0, pitched: true, sign: "shop" as const },
    { z: -6.8, h: 4.2, w: 2.5, d: 3.2, pitched: false, sign: null },
    { z: -11.0, h: 3.7, w: 2.4, d: 3.1, pitched: true, sign: null },
    { z: -15.2, h: 4.4, w: 2.4, d: 3.2, pitched: false, sign: null },
  ];

  const buildArchitecture = (
    side: -1 | 1,
    b: { z: number; h: number; w: number; d: number; pitched: boolean; sign: "school" | "shop" | null },
    idx: number
  ) => {
    const bx = side * 4.85;
    const facingX = bx - side * (b.w * 0.5);
    const fm = facadeMats[(idx + (side > 0 ? 1 : 0)) % facadeMats.length];

    const body = addOutlined(track(new RoundedBoxGeometry(b.w, b.h, b.d, 2, 0.05)), fm, districtGroup);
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
        track(new RoundedBoxGeometry(b.w + 0.22, 0.22, b.d + 0.22, 2, 0.04)),
        roofMat,
        districtGroup
      );
      parapet.position.set(bx, b.h + 0.25, b.z);
      const tank = addOutlined(track(new THREE.CylinderGeometry(0.28, 0.28, 0.55, 12)), tankMat, districtGroup);
      tank.position.set(bx + side * 0.35, b.h + 0.62, b.z - 0.5);
    }

    const awning = addOutlined(
      track(new RoundedBoxGeometry(0.64, 0.055, b.d * 0.8, 2, 0.02)),
      awningMats[idx % awningMats.length],
      districtGroup
    );
    awning.position.set(facingX - side * 0.28, 1.24, b.z);
    awning.rotation.z = side * 0.32;

    if (b.sign) {
      const signBoard = new THREE.Mesh(
        track(new THREE.PlaneGeometry(b.d * 0.68, 0.38)),
        b.sign === "school" ? schoolSignMat : shopSignMat
      );
      signBoard.position.set(facingX - side * 0.07, 1.62, b.z);
      signBoard.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      districtGroup.add(signBoard);
    }

    const balc = addOutlined(track(new RoundedBoxGeometry(0.54, 0.1, b.d * 0.62, 2, 0.03)), concreteTrimMat, districtGroup);
    balc.position.set(facingX - side * 0.24, 2.15, b.z);

    const rail = addOutlined(track(new THREE.BoxGeometry(0.045, 0.32, b.d * 0.6)), ironGrillMat, districtGroup);
    rail.position.set(facingX - side * 0.48, 2.35, b.z);
  };

  leftSpecs.forEach((b, i) => buildArchitecture(-1, b, i));
  rightSpecs.forEach((b, i) => buildArchitecture(1, b, i));

  // School Gate Archway on West Sidewalk right by Pothole Hero
  const gatePillarGeo = track(new RoundedBoxGeometry(0.28, 2.4, 0.28, 2, 0.04));
  const pillarMat = cel("#d9ccb8", { rim: 0.26 });
  for (const gz of [1.9, 3.4]) {
    const gp = addOutlined(gatePillarGeo, pillarMat, districtGroup);
    gp.position.set(-2.95, 1.34, gz);
  }
  const gateSignBanner = new THREE.Mesh(track(new THREE.PlaneGeometry(1.7, 0.48)), schoolSignMat);
  gateSignBanner.position.set(-2.95, 2.52, 2.65);
  gateSignBanner.rotation.y = Math.PI / 2;
  districtGroup.add(gateSignBanner);

  // =========================================================================
  // 3. FLOOR 2 CIVIC OFFICE (OPEN SPACE + RE-BLOCKED OTS WORKSPACE CH 04-06)
  // =========================================================================
  const groundCivicShop = addOutlined(
    track(new RoundedBoxGeometry(2.6, 2.32, 3.8, 2, 0.05)),
    facadeMats[2],
    districtGroup
  );
  groundCivicShop.position.set(5.0, 1.3, -2.1);

  const officeBanner = new THREE.Mesh(track(new THREE.PlaneGeometry(2.2, 0.46)), officeSignMat);
  officeBanner.position.set(3.64, 1.72, -2.1);
  officeBanner.rotation.y = -Math.PI / 2;
  districtGroup.add(officeBanner);

  const civicOfficeGroup = new THREE.Group();
  civicOfficeGroup.position.set(4.95, 2.48, -2.1);
  districtGroup.add(civicOfficeGroup);

  // Warm illuminated interior wood floor & slate-teal plastered walls (never pure dark!)
  const officeFloorMat = cel("#7a5842", { rim: 0.25, spec: 0.1, emissive: "#4f3828", emStrength: 0.35 });
  const officeWallMat = cel("#3f5978", { rim: 0.3, emissive: "#b5d2eb", emStrength: 0.28, doubleSided: true });
  const walnutBeamMat = cel("#4c372d", { rim: 0.22, emissive: "#302119", emStrength: 0.18 });

  const offFloor = addOutlined(track(new RoundedBoxGeometry(4.4, 0.16, 4.6, 2, 0.03)), officeFloorMat, civicOfficeGroup);
  offFloor.position.set(0.25, -0.08, 0);

  // Pushed East wall cleanly behind Camera 06 (x = +2.35 -> zero collision!)
  const offEastWall = addOutlined(track(new THREE.BoxGeometry(0.18, 2.7, 4.6)), officeWallMat, civicOfficeGroup);
  offEastWall.position.set(2.35, 1.35, 0);

  const offNorthWall = addOutlined(track(new THREE.BoxGeometry(4.4, 2.7, 0.18)), officeWallMat, civicOfficeGroup);
  offNorthWall.position.set(0.25, 1.35, -2.2);

  const wallBoard = addOutlined(
    track(new RoundedBoxGeometry(1.4, 0.88, 0.05, 2, 0.02)),
    cel("#cbd5e1", { emissive: "#64748b", emStrength: 0.2 }),
    civicOfficeGroup,
    false,
    false,
    true
  );
  wallBoard.position.set(-0.2, 1.56, -2.08);

  // Open skylight perimeter eaves (no low flat ceiling slab cutting through Ch 05 orbital camera!)
  const offEaveN = addOutlined(track(new THREE.BoxGeometry(4.6, 0.2, 0.45)), roofMat, civicOfficeGroup);
  offEaveN.position.set(0.25, 2.74, -2.15);
  const offEaveE = addOutlined(track(new THREE.BoxGeometry(0.45, 0.2, 4.6)), roofMat, civicOfficeGroup);
  offEaveE.position.set(2.25, 2.74, 0);

  // Wide Open West Window Gallery looking directly over Visakhapatnam Main Road
  const baySill = addOutlined(track(new RoundedBoxGeometry(0.22, 0.28, 4.4, 2, 0.03)), walnutBeamMat, civicOfficeGroup);
  baySill.position.set(-1.62, 0.14, 0);

  // Oak Civic Drafting Table (`Ch 04` AI Tags & `Ch 05` Ward Priority Bars)
  const oakTableMat = cel("#8c654a", { rim: 0.3, spec: 0.12, emissive: "#422d1e", emStrength: 0.2 });
  const mapTableTop = addOutlined(track(new RoundedBoxGeometry(1.58, 0.1, 1.75, 2, 0.03)), oakTableMat, civicOfficeGroup);
  mapTableTop.position.set(-0.42, 0.74, 0.1);

  const tableBase = addOutlined(track(new RoundedBoxGeometry(1.18, 0.72, 1.35, 2, 0.03)), cel("#3e2c23"), civicOfficeGroup);
  tableBase.position.set(-0.42, 0.35, 0.1);

  const blueprintSurface = new THREE.Mesh(
    track(new THREE.PlaneGeometry(1.38, 1.52)),
    new THREE.MeshBasicMaterial({ map: textures.wardMapTableTex, transparent: true, opacity: 0.98 })
  );
  blueprintSurface.rotation.x = -Math.PI / 2;
  blueprintSurface.position.set(-0.42, 0.802, 0.1);
  civicOfficeGroup.add(blueprintSurface);

  // Ch 04: 4 Tactile Beveled 3D Structured Tag Plaques arranged in clean 2x2 perpendicular grid facing Camera 04
  const tagSpecs: Array<[string, number, number, number]> = [
    ["#38BDF8", -0.86, 1.34, -0.26],
    ["#FF003C", -0.28, 1.34, 0.2],
    ["#34D399", -0.86, 1.02, -0.26],
    ["#FF9D00", -0.28, 1.02, 0.2],
  ];
  const aiTagMeshes: Array<{
    mesh: THREE.Mesh;
    mat: THREE.ShaderMaterial;
    faceMat: THREE.MeshBasicMaterial;
    baseY: number;
    idx: number;
  }> = [];
  tagSpecs.forEach(([col, x, y, z], idx) => {
    const mat = cel(col, { emissive: col, emStrength: 0.35, opacity: 0, rim: 0.45 });
    const mesh = addOutlined(track(new RoundedBoxGeometry(0.5, 0.2, 0.036, 2, 0.02)), mat, civicOfficeGroup, false, false, false);
    const faceMat = new THREE.MeshBasicMaterial({
      map: textures.aiTagTextures[idx] ?? null,
      transparent: true,
      opacity: 0,
    });
    disposables.push(faceMat);
    const face = new THREE.Mesh(track(new THREE.PlaneGeometry(0.46, 0.18)), faceMat);
    face.position.set(0, 0, 0.02);
    mesh.add(face);
    mesh.position.set(x, y, z);
    mesh.rotation.set(-0.14, -0.68, 0);
    aiTagMeshes.push({ mesh, mat, faceMat, baseY: y, idx });
  });

  // Ch 05: Real-Data Ward Priority Bars using staggered non-colliding footprint
  const effectiveWards: WardBarInput[] =
    wardBarsData.length > 0
      ? wardBarsData.slice(0, 5)
      : [
          { wardNumber: "1", wardName: "Kondapeta", densityTier: "Medium", score: 54 },
          { wardNumber: "2", wardName: "Madhurawada", densityTier: "Medium", score: 88, isFollowed: true },
          { wardNumber: "3", wardName: "Marikavalasa", densityTier: "Medium", score: 62 },
          { wardNumber: "14", wardName: "Gajuwaka", densityTier: "High", score: 74 },
          { wardNumber: "98", wardName: "Bheemili", densityTier: "Low", score: 34 },
        ];

  const barOffsets: Array<[number, number]> = [
    [-0.86, -0.32],
    [-0.18, -0.26],
    [-0.78, 0.18],
    [-0.04, 0.22],
    [-0.44, 0.56],
  ];

  const barBaseGeo = track(new RoundedBoxGeometry(0.18, 1.0, 0.18, 2, 0.03));
  interface WardBarRig {
    mesh: THREE.Mesh;
    mat: THREE.ShaderMaterial;
    halo: THREE.Mesh;
    haloMat: THREE.MeshBasicMaterial;
    targetH: number;
    data: WardBarInput;
    color: string;
  }
  const wardBarRigs: WardBarRig[] = [];

  effectiveWards.forEach((wd, i) => {
    const color = getPriorityColorForScore(wd.score, wd.status);
    const mat = cel(color, {
      emissive: color,
      emStrength: wd.isFollowed ? 0.65 : 0.32,
      opacity: 0,
      rim: 0.45,
    });
    const [lx, lz] = barOffsets[i] ?? [-0.42 + (i % 3) * 0.35, -0.2 + Math.floor(i / 3) * 0.4];
    const targetH = Math.max(0.24, (wd.score / 100) * 0.88);

    const bar = addOutlined(barBaseGeo, mat, civicOfficeGroup, true, true, true);
    bar.position.set(lx, 0.8, lz);
    bar.scale.set(1, 0.01, 1);

    const haloMat = new THREE.MeshBasicMaterial({
      color: "#FF003C",
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    });
    disposables.push(haloMat);
    const halo = new THREE.Mesh(track(new THREE.RingGeometry(0.13, 0.17, 24)), haloMat);
    halo.rotation.x = -Math.PI / 2;
    halo.position.set(lx, 0.82, lz);
    civicOfficeGroup.add(halo);

    wardBarRigs.push({ mesh: bar, mat, halo, haloMat, targetH, data: wd, color });
  });

  // Ch 06: Re-blocked Widescreen `/mp` Console + Meera Seated Clearly in OTS Angle
  // Placed at local (0.15, 1.08, -0.62) rotated +0.85 rad so +Z monitor screen faces east-southeast directly toward OTS camera!
  // Desk lamp tucked cleanly to far-left back corner clear of monitor screen!
  const deskLampBase = addOutlined(track(new THREE.CylinderGeometry(0.03, 0.04, 0.42, 10)), cel("#eab308"), civicOfficeGroup);
  deskLampBase.position.set(-0.78, 0.99, -0.78);
  const deskShade = addOutlined(track(new THREE.ConeGeometry(0.15, 0.14, 14)), cel("#2563EB", { emissive: "#ffd599", emStrength: 0.35 }), civicOfficeGroup);
  deskShade.position.set(-0.72, 1.2, -0.72);
  deskShade.rotation.z = -0.45;

  const consoleFrame = addOutlined(track(new RoundedBoxGeometry(0.86, 0.48, 0.045, 2, 0.02)), cel("#1d2d44"), civicOfficeGroup);
  consoleFrame.position.set(-0.08, 1.08, -0.68);
  consoleFrame.rotation.set(-0.08, 0.9, 0);

  const consoleStand = addOutlined(track(new THREE.CylinderGeometry(0.03, 0.06, 0.24, 10)), cel("#334155"), civicOfficeGroup);
  consoleStand.position.set(-0.14, 0.9, -0.74);

  const consoleScreenFace = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.81, 0.44)),
    new THREE.MeshBasicMaterial({ map: textures.mpMonitorTex })
  );
  consoleScreenFace.position.set(0, 0, 0.026);
  consoleFrame.add(consoleScreenFace);

  const authorityRig: AnimeCharacterRig = createAnimeCharacterRig(
    atmosphere,
    textures.authorityFaceTex,
    "authority"
  );
  // Seated directly opposite consoleFrame facing north-west (-X/-Z)
  authorityRig.root.position.set(0.68, 0.02, -0.18);
  authorityRig.root.rotation.y = 2.42;
  civicOfficeGroup.add(authorityRig.root);

  const chairSeat = addOutlined(track(new RoundedBoxGeometry(0.44, 0.07, 0.44, 2, 0.02)), cel("#3b2e28"), civicOfficeGroup);
  chairSeat.position.set(0.68, 0.48, -0.18);

  // =========================================================================
  // 4. VISAKHAPATNAM COCONUT PALMS, GULMOHAR TREES, CREW & ISSUE PROPS
  // =========================================================================
  const poleMat = cel("#29384d", { rim: 0.24 });
  const lampGlowMat = new THREE.MeshBasicMaterial({ color: "#ffe3a8", transparent: true, opacity: 1 });
  disposables.push(lampGlowMat);
  const bulbGeo = track(new THREE.SphereGeometry(0.08, 12, 10));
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
      addOutlined(track(new THREE.TubeGeometry(curve, 14, 0.03, 8, false)), poleMat, districtGroup, true, false, false);

      const bulb = new THREE.Mesh(bulbGeo, lampGlowMat);
      bulb.position.set(xP - side * 0.5, 2.4, zPos);
      districtGroup.add(bulb);
      lampBulbs.push(bulb);
    }
  }

  const wireMat = new THREE.MeshBasicMaterial({ color: "#1d2b3e", transparent: true, opacity: 0.65 });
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

  // Coastal Coconut Palm Trees
  const palmTrunkMat = cel("#6e5340", { rim: 0.24 });
  const palmFrondMat = cel("#ffffff", {
    map: textures.palmFrondMap,
    alphaTest: 0.22,
    doubleSided: true,
    rim: 0.4,
  });
  const frondGeo = track(new THREE.PlaneGeometry(1.5, 1.5));
  const palmCrowns: THREE.Group[] = [];

  for (const [px, pz, height] of [
    [-3.15, -2.5, 3.6],
    [3.15, 5.2, 3.8],
    [-3.15, -9.8, 4.0],
    [3.15, -13.2, 3.7],
    [-3.15, -18.5, 3.9],
    [3.15, -19.2, 3.8],
  ]) {
    const pCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(px, 0.14, pz),
      new THREE.Vector3(px + (px < 0 ? 0.18 : -0.18), height * 0.52, pz - 0.12),
      new THREE.Vector3(px + (px < 0 ? 0.3 : -0.3), height, pz + 0.08),
    ]);
    addOutlined(track(new THREE.TubeGeometry(pCurve, 12, 0.08, 8, false)), palmTrunkMat, districtGroup);

    const crown = new THREE.Group();
    crown.position.set(px + (px < 0 ? 0.3 : -0.3), height, pz + 0.08);
    districtGroup.add(crown);
    palmCrowns.push(crown);

    for (let k = 0; k < 6; k++) {
      const ang = (k / 6) * Math.PI * 2;
      const fg = new THREE.Mesh(frondGeo, palmFrondMat);
      fg.rotation.set(-0.55, ang, 0.35);
      fg.position.set(Math.cos(ang) * 0.48, 0.15, Math.sin(ang) * 0.48);
      crown.add(fg);
    }
  }

  // Branching Gulmohar Trees
  const trunkMat = cel("#543d30", { rim: 0.22 });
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
    [-3.18, 1.2],
    [3.18, 4.6],
    [-3.18, -6.4],
    [3.18, -8.5],
  ]) {
    const mainCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(tx, 0.14, tz),
      new THREE.Vector3(tx + 0.04, 0.95, tz + 0.04),
      new THREE.Vector3(tx - 0.05, 1.75, tz - 0.03),
    ]);
    addOutlined(track(new THREE.TubeGeometry(mainCurve, 10, 0.075, 8, false)), trunkMat, districtGroup);

    const cg = new THREE.Group();
    cg.position.set(tx, 1.98, tz);
    districtGroup.add(cg);
    canopyGroups.push(cg);

    for (const [ox, oy, oz, ry, sc] of [
      [0, 0.12, 0, 0.2, 1.15],
      [0.24, 0.26, 0.18, 1.1, 0.92],
      [-0.25, 0.18, -0.14, -0.8, 0.96],
    ]) {
      const sp = new THREE.Mesh(sprigGeo, sprigMat);
      sp.position.set(ox, oy, oz);
      sp.rotation.y = ry;
      sp.scale.setScalar(sc);
      sp.castShadow = true;
      cg.add(sp);
    }
  }

  // Pothole + Reflective Ripple Puddle + Ch 07 Repair Barriers & Crew
  const puddleMat = createWetPuddleMaterial(atmosphere);
  disposables.push(puddleMat);
  const potholeRimMat = cel("#1e293b", { rim: 0.22, spec: 0.14 });
  const potholeRim = addOutlined(
    track(new THREE.CylinderGeometry(0.58, 0.48, 0.04, 24)),
    potholeRimMat,
    districtGroup,
    false,
    true,
    false
  );
  potholeRim.position.set(-0.35, 0.015, 1.35);
  potholeRim.scale.set(1.28, 1, 0.86);

  const puddle = new THREE.Mesh(track(new THREE.CircleGeometry(0.52, 24)), puddleMat);
  puddle.rotation.x = -Math.PI / 2;
  puddle.position.set(-0.35, 0.038, 1.35);
  puddle.scale.set(1.22, 0.82, 1);
  districtGroup.add(puddle);

  const coneMat = cel("#ea580c", { opacity: 0, rim: 0.4, emissive: "#c2410c", emStrength: 0.22 });
  const barrierMat = cel("#FF9D00", { opacity: 0, rim: 0.35, emissive: "#d97706", emStrength: 0.25 });
  const coneGeo = track(new THREE.ConeGeometry(0.13, 0.42, 12));
  const repairCones: THREE.Mesh[] = [];
  for (const [cx, cz] of [
    [-1.08, 1.95],
    [0.32, 1.95],
    [-1.08, 0.75],
    [0.32, 0.75],
  ]) {
    const cn = addOutlined(coneGeo, coneMat, districtGroup);
    cn.position.set(cx, 0.22, cz);
    repairCones.push(cn);
  }

  const barrierGroup = new THREE.Group();
  const barBeam = addOutlined(track(new RoundedBoxGeometry(1.25, 0.14, 0.08, 2, 0.02)), barrierMat, barrierGroup);
  barBeam.position.set(-0.38, 0.46, 2.02);
  districtGroup.add(barrierGroup);

  // Ch 07 Field Engineers (high-vis vest + hardhat)
  const crewRig1: AnimeCharacterRig = createAnimeCharacterRig(atmosphere, textures.characterFaceTex, "crew");
  crewRig1.root.position.set(-1.32, 0.14, 1.05);
  crewRig1.root.rotation.y = 1.45;
  districtGroup.add(crewRig1.root);

  // =========================================================================
  // 5. CITIZEN HERO ("AARAV"), LIVING TRAFFIC & CONTINUOUS 3D VOICE RIBBON
  // =========================================================================
  const citizenRig: AnimeCharacterRig = createAnimeCharacterRig(
    atmosphere,
    textures.characterFaceTex,
    "citizen",
    undefined,
    textures.phoneScreenTex
  );
  // Facing north-east (Math.PI - 0.42) straight toward the flooded school gate pothole
  citizenRig.root.position.set(-1.18, 0.14, 2.25);
  citizenRig.root.rotation.y = Math.PI - 0.42;
  districtGroup.add(citizenRig.root);

  const traffic: AnimeTrafficSystem = createAnimeTrafficSystem(atmosphere);
  districtGroup.add(traffic.group);

  const voiceRibbon: VoiceRibbonRig = createVoiceRibbonSystem();
  root.add(voiceRibbon.mesh);

  // Morning Gulmohar petals drifting softly across clean golden avenue (`Ch 09`)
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
    pm.position.set(Math.sin(i * 2.1) * 3.8, 0.6 + (i % 6) * 0.5, 4.0 - i * 0.42);
    districtGroup.add(pm);
    petals.push(pm);
  }

  const tmpProjVec = new THREE.Vector3();

  return {
    root,
    projectWardBars: (camera: THREE.Camera): SceneBarProjection[] => {
      return wardBarRigs.map((rig) => {
        rig.mesh.updateWorldMatrix(true, false);
        tmpProjVec.setFromMatrixPosition(rig.mesh.matrixWorld);
        tmpProjVec.y += rig.mesh.scale.y * 0.5 + 0.18;
        tmpProjVec.project(camera);
        const visible = rig.mesh.visible && tmpProjVec.z < 1 && tmpProjVec.z > -1;
        return {
          wardNumber: rig.data.wardNumber,
          wardName: rig.data.wardName,
          densityTier: rig.data.densityTier,
          score: rig.data.score,
          color: rig.color,
          x: (tmpProjVec.x + 1) * 0.5,
          y: (1 - tmpProjVec.y) * 0.5,
          visible,
          isFollowed: Boolean(rig.data.isFollowed),
        };
      });
    },
    update: (progress, elapsed) => {
      const p = clamp01(progress);

      const twilightWeight = smoothstep(0.22, 0.36, p) * (1 - smoothstep(0.66, 0.78, p));
      const morningWeight = smoothstep(0.68, 0.85, p);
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

      puddleMat.uniforms.uTime.value = elapsed;
      wetSheenMat.uniforms.uTime.value = elapsed;
      seaMat.uniforms.uTime.value = elapsed;

      const windGust = 0.85 + Math.sin(elapsed * 0.85) * 0.35;
      canopyGroups.forEach((cg, idx) => {
        cg.rotation.z = Math.sin(elapsed * 1.45 + idx) * 0.04 * windGust;
        cg.rotation.x = Math.cos(elapsed * 1.15 + idx) * 0.025 * windGust;
      });
      palmCrowns.forEach((pc, idx) => {
        pc.rotation.z = Math.sin(elapsed * 1.2 + idx * 1.4) * 0.05 * windGust;
      });

      // Ch 07 pre-dawn repair props + field crew visible cleanly around p = 0.67..0.84
      const repairIn = smoothstep(0.66, 0.73, p);
      const resolvedClean = smoothstep(0.82, 0.9, p);
      const conesVis = repairIn * (1 - resolvedClean);
      coneMat.uniforms.uOpacity.value = conesVis;
      barrierMat.uniforms.uOpacity.value = conesVis;
      repairCones.forEach((c) => {
        c.visible = conesVis > 0.02;
      });
      barrierGroup.visible = conesVis > 0.02;
      crewRig1.update(elapsed, {
        inspectLean: 0.25,
        headTurn: Math.sin(elapsed * 0.8) * 0.2,
        opacity: conesVis,
      });

      // Pothole disappears seamlessly as Ch 07->08 completes
      potholeRimMat.uniforms.uOpacity.value = 1 - resolvedClean;
      puddleMat.uniforms.uOpacity.value = 0.94 * (1 - repairIn);
      potholeRim.visible = potholeRimMat.uniforms.uOpacity.value > 0.02;
      puddle.visible = puddleMat.uniforms.uOpacity.value > 0.02;

      const flicker = p < 0.22 ? 0.78 + Math.sin(elapsed * 11) * 0.22 : 1.0;
      lampBulbs.forEach((lb, idx) => {
        lb.scale.setScalar(idx === 0 ? flicker : 1.0);
      });

      // Citizen Aarav: Ch 01 notice -> Ch 02 raise phone cleanly -> Ch 09 serene morning
      const inspectBlend = smoothstep(0.0, 0.08, p) * (1 - smoothstep(0.11, 0.16, p));
      const phoneBlend = smoothstep(0.08, 0.13, p) * (1 - smoothstep(0.28, 0.36, p));
      const hideCitizenMiddle = smoothstep(0.35, 0.42, p) * (1 - smoothstep(0.84, 0.92, p));

      citizenRig.update(elapsed, {
        walkCycle: elapsed * 3.8,
        walkBlend: p > 0.88 ? 0.55 : 0,
        inspectLean: inspectBlend,
        phoneRaise: phoneBlend,
        windStrength: windGust,
        opacity: 1 - hideCitizenMiddle,
      });

      traffic.update(elapsed, p);
      voiceRibbon.update(p, elapsed);

      // Ch 04: 4 Tactile 3D AI Tags resolve sequentially 1-by-1 and complete cleanly by p = 0.365
      const tagsMasterOut = 1 - smoothstep(0.44, 0.49, p);
      aiTagMeshes.forEach((item) => {
        const stepIn = smoothstep(0.30 + item.idx * 0.015, 0.32 + item.idx * 0.015, p);
        const vis = stepIn * tagsMasterOut;
        item.mat.uniforms.uOpacity.value = vis;
        item.faceMat.opacity = vis;
        item.mesh.visible = vis > 0.02;
        if (item.mesh.visible) {
          item.mesh.position.y = item.baseY + (1 - stepIn) * 0.12 + Math.sin(elapsed * 1.8 + item.idx) * 0.012;
        }
      });

      // Ch 05: Real-Data Ward Bars rise cleanly inside [0.45 .. 0.58]
      const barsVis = smoothstep(0.44, 0.49, p) * (1 - smoothstep(0.57, 0.62, p));
      const riseT = smoothstep(0.46, 0.53, p);
      wardBarRigs.forEach((rig) => {
        rig.mat.uniforms.uOpacity.value = barsVis;
        rig.mat.depthWrite = barsVis > 0.72;
        rig.mesh.visible = barsVis > 0.02;
        if (rig.mesh.visible) {
          const h = Math.max(0.02, rig.targetH * riseT);
          rig.mesh.scale.y = h;
          rig.mesh.position.y = 0.8 + h * 0.5;
        }
        const isFollowPulse = Boolean(rig.data.isFollowed) && barsVis > 0.25;
        rig.halo.visible = isFollowPulse;
        if (isFollowPulse) {
          const pulse = (elapsed * 1.4) % 1;
          rig.halo.scale.setScalar(1 + pulse * 1.15);
          rig.haloMat.opacity = (1 - pulse) * barsVis * 0.85;
        }
      });

      authorityRig.update(elapsed, {
        seated: 1.0,
        headTurn: smoothstep(0.56, 0.66, p) * 0.18,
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
      crewRig1.dispose();
      traffic.dispose();
      voiceRibbon.dispose();
      disposables.forEach((d) => d.dispose());
    },
  };
}
