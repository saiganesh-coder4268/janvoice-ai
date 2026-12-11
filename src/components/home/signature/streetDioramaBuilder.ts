import * as THREE from "three";
import { EarthAndStreetTextures } from "./earthAndStreetTextures";
import { mulberry32 } from "./wasteGeometries";

export interface StreetDioramaRig {
  group: THREE.Group;
  setTheme: (isDark: boolean) => void;
  setOpacity: (opacity: number) => void;
  dispose: () => void;
}

/**
 * Realistic miniature urban street diorama rendered with subtle architectural ink contours
 * so roads, kerbs, pavements, townhouses, crosswalk markings, and streetlights harmonize
 * naturally with both the website's light paper canvas and dark obsidian slate canvas.
 */
export function createStreetDiorama(
  textures: EarthAndStreetTextures,
  initialDark: boolean
): StreetDioramaRig {
  const group = new THREE.Group();
  const materials: Array<{ mat: THREE.Material; baseOpacity: number }> = [];
  const edgeLineMats: Array<{ mat: THREE.LineBasicMaterial; baseOpacity: number }> = [];
  const geometries: THREE.BufferGeometry[] = [];

  const trackMat = <T extends THREE.Material>(m: T, baseOpacity = 1): T => {
    m.transparent = true;
    m.opacity = baseOpacity;
    materials.push({ mat: m, baseOpacity });
    return m;
  };

  const addOutlinedBox = (
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    edgeOpacity = 0.28,
    castShadow = true,
    receiveShadow = true
  ) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    geometries.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;

    const edgeGeo = new THREE.EdgesGeometry(geo, 15);
    geometries.push(edgeGeo);
    const edgeMat = new THREE.LineBasicMaterial({
      color: initialDark ? "#94a3b8" : "#2d3748",
      transparent: true,
      opacity: edgeOpacity,
    });
    edgeLineMats.push({ mat: edgeMat, baseOpacity: edgeOpacity });
    const lines = new THREE.LineSegments(edgeGeo, edgeMat);
    mesh.add(lines);

    group.add(mesh);
    return mesh;
  };

  // 1. Roadway surface with crosswalk markings & dashed lane lines
  const roadGeo = new THREE.PlaneGeometry(4.4, 15.6);
  geometries.push(roadGeo);
  const roadMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.roadAlbedoMap,
      roughness: 0.86,
      metalness: 0.04,
    }),
    1
  );
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.rotation.x = -Math.PI / 2;
  roadMesh.position.set(0, 0.002, -1.6);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  // 2. Raised Pavements & Bevelled Sidewalk Kerbs (Left & Right)
  const pavMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.pavementAlbedoMap,
      color: initialDark ? "#333c4a" : "#e5e0d6",
      roughness: 0.88,
      metalness: 0.02,
    }),
    1
  );
  const kerbMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.kerbAlbedoMap,
      color: initialDark ? "#9aa5b5" : "#ffffff",
      roughness: 0.84,
      metalness: 0.03,
    }),
    1
  );

  for (const side of [-1, 1]) {
    // Sidewalk deck
    addOutlinedBox(2.4, 0.12, 15.4, pavMat, side * 3.45, 0.06, -1.6, 0.24, false, true);
    // Individual raised kerb stone edge bordering asphalt
    addOutlinedBox(0.18, 0.15, 15.4, kerbMat, side * 2.24, 0.075, -1.6, 0.34, false, true);
  }

  // Storm drain grates tucked neatly along road gutter
  const drainMat = trackMat(
    new THREE.MeshStandardMaterial({ color: "#2b3038", roughness: 0.55, metalness: 0.65 }),
    1
  );
  for (const zPos of [-1.2, 2.6]) {
    addOutlinedBox(0.28, 0.02, 0.48, drainMat, -1.96, 0.012, zPos, 0.4, false, true);
    addOutlinedBox(0.28, 0.02, 0.48, drainMat, 1.96, 0.012, zPos, 0.4, false, true);
  }

  // 3. Miniature Indian Mixed-Use Shophouses & Civic Terrace Homes Lining Both Sidewalks
  const facadeMats = textures.facadeMaps.map((facadeMap) =>
    trackMat(
      new THREE.MeshStandardMaterial({
        map: facadeMap,
        color: initialDark ? "#8b98a8" : "#ffffff",
        emissive: "#ffcf8c",
        emissiveMap: facadeMap,
        emissiveIntensity: initialDark ? 0.34 : 0.08,
        roughness: 0.86,
      }),
      1
    )
  );
  const roofMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: initialDark ? "#2a3342" : "#786e65",
      roughness: 0.88,
    }),
    1
  );
  const chajjaMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: initialDark ? "#475569" : "#c8bdb0",
      roughness: 0.88,
    }),
    1
  );
  const awningMats = [
    trackMat(new THREE.MeshStandardMaterial({ color: "#2d6a53", roughness: 0.72 }), 1),
    trackMat(new THREE.MeshStandardMaterial({ color: "#a84c3d", roughness: 0.72 }), 1),
    trackMat(new THREE.MeshStandardMaterial({ color: "#2d5f73", roughness: 0.72 }), 1),
  ];
  const tankMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: initialDark ? "#334155" : "#1f3a52",
      roughness: 0.45,
      metalness: 0.15,
    }),
    1
  );
  const bollardMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.kerbAlbedoMap,
      roughness: 0.72,
    }),
    1
  );

  const rand = mulberry32(555);
  const buildingSpecs = [
    { z: 3.1, h: 2.35, w: 1.78, d: 2.2 },
    { z: 0.45, h: 3.1, w: 1.86, d: 2.4 },
    { z: -2.4, h: 2.7, w: 1.82, d: 2.5 },
    { z: -5.3, h: 3.45, w: 1.95, d: 2.6 },
  ];

  const tankGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.3, 14);
  const bollardGeo = new THREE.CylinderGeometry(0.045, 0.055, 0.36, 10);
  geometries.push(tankGeo, bollardGeo);

  buildingSpecs.forEach((spec, bIdx) => {
    for (const side of [-1, 1]) {
      const fIdx = (bIdx + (side > 0 ? 1 : 0)) % facadeMats.length;
      const xCenter = side * 3.92;
      const roadFacingX = xCenter - side * (spec.w * 0.5);
      const h = spec.h * (0.9 + rand() * 0.2);

      // Main mixed-use structure
      addOutlinedBox(spec.w, h, spec.d, facadeMats[fIdx], xCenter, h * 0.5 + 0.12, spec.z, 0.32, true, true);

      // Stepped Indian terrace parapet rim
      addOutlinedBox(
        spec.w + 0.1,
        0.16,
        spec.d + 0.1,
        roofMat,
        xCenter,
        h + 0.2,
        spec.z,
        0.34,
        false,
        true
      );

      // Concrete chajja window-hood ledge mid-facade overlooking street (clean solid box without extra draw-call outline)
      const chajjaGeo = new THREE.BoxGeometry(0.24, 0.06, spec.d * 0.78);
      geometries.push(chajjaGeo);
      const chajjaMesh = new THREE.Mesh(chajjaGeo, chajjaMat);
      chajjaMesh.position.set(roadFacingX - side * 0.11, h * 0.62 + 0.12, spec.z);
      chajjaMesh.castShadow = false;
      chajjaMesh.receiveShadow = true;
      group.add(chajjaMesh);

      // Ground-floor tilted corrugated storefront awning over shop shutter
      const awningGeo = new THREE.BoxGeometry(0.46, 0.045, spec.d * 0.84);
      geometries.push(awningGeo);
      const awningMesh = new THREE.Mesh(awningGeo, awningMats[fIdx % awningMats.length]);
      awningMesh.position.set(roadFacingX - side * 0.2, 0.92, spec.z);
      awningMesh.rotation.z = side * 0.28;
      awningMesh.castShadow = false;
      awningMesh.receiveShadow = true;
      group.add(awningMesh);

      // Characteristic rooftop overhead cylindrical water tank on alternate buildings
      if ((bIdx + (side > 0 ? 0 : 1)) % 2 === 0) {
        const tank = new THREE.Mesh(tankGeo, tankMat);
        tank.position.set(xCenter + side * 0.22, h + 0.42, spec.z - 0.35);
        tank.castShadow = false;
        group.add(tank);
      }
    }
  });

  // Municipal painted yellow-and-black roadside bollards bordering pedestrian kerb
  for (const zPos of [1.85, -1.85]) {
    for (const side of [-1, 1]) {
      const bollard = new THREE.Mesh(bollardGeo, bollardMat);
      bollard.position.set(side * 2.24, 0.32, zPos);
      bollard.castShadow = false;
      group.add(bollard);
    }
  }

  // 4. Graceful Curved Miniature Streetlights Along Curbs
  const lampMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: initialDark ? "#64748b" : "#334155",
      roughness: 0.42,
      metalness: 0.72,
    }),
    1
  );
  const lampBulbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#fff6dc",
      emissive: "#ffe0a3",
      emissiveIntensity: initialDark ? 1.25 : 0.45,
      roughness: 0.2,
    }),
    1
  );

  const lampBulbGeo = new THREE.SphereGeometry(0.055, 12, 10);
  const lampBaseGeo = new THREE.CylinderGeometry(0.055, 0.075, 0.18, 12);
  geometries.push(lampBulbGeo, lampBaseGeo);

  for (const zPos of [2.9, -0.5, -4.0]) {
    for (const side of [-1, 1]) {
      const xPole = side * 2.45;
      const armCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(xPole, 0.12, zPos),
        new THREE.Vector3(xPole, 1.55, zPos),
        new THREE.Vector3(xPole - side * 0.08, 1.88, zPos),
        new THREE.Vector3(xPole - side * 0.38, 1.92, zPos),
      ]);
      const poleGeo = new THREE.TubeGeometry(armCurve, 18, 0.024, 8, false);
      geometries.push(poleGeo);
      const pole = new THREE.Mesh(poleGeo, lampMetalMat);
      pole.castShadow = false;
      group.add(pole);

      const base = new THREE.Mesh(lampBaseGeo, lampMetalMat);
      base.position.set(xPole, 0.21, zPos);
      base.castShadow = false;
      group.add(base);

      const bulb = new THREE.Mesh(lampBulbGeo, lampBulbMat);
      bulb.position.set(xPole - side * 0.38, 1.87, zPos);
      group.add(bulb);
    }
  }

  return {
    group,
    setTheme: (isDark: boolean) => {
      pavMat.color.set(isDark ? "#3f434a" : "#e5ddd1");
      kerbMat.color.set(isDark ? "#8b9098" : "#ffffff");
      facadeMats.forEach((fm) => {
        fm.color.set(isDark ? "#878c94" : "#ffffff");
        fm.emissiveIntensity = isDark ? 0.32 : 0.08;
      });
      roofMat.color.set(isDark ? "#282b30" : "#786e65");
      chajjaMat.color.set(isDark ? "#454950" : "#c8bdb0");
      tankMat.color.set(isDark ? "#34383f" : "#1f3a52");
      lampMetalMat.color.set(isDark ? "#5d626a" : "#334155");
      lampBulbMat.emissiveIntensity = isDark ? 1.25 : 0.45;
      for (const e of edgeLineMats) {
        e.mat.color.set(isDark ? "#80858e" : "#2d3748");
      }
    },
    setOpacity: (opacity: number) => {
      const op = Math.max(0, Math.min(1, opacity));
      group.visible = op > 0.01;
      for (const item of materials) {
        item.mat.opacity = item.baseOpacity * op;
        item.mat.depthWrite = item.mat.opacity > 0.78;
      }
      for (const edge of edgeLineMats) {
        edge.mat.opacity = edge.baseOpacity * op;
      }
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.mat.dispose());
      edgeLineMats.forEach((e) => e.mat.dispose());
    },
  };
}
