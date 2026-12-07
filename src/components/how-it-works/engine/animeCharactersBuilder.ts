import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {
  AnimeAtmosphereUniforms,
  createAnimeCelMaterial,
} from "./animeShadersAndTextures";

export interface AnimeCharacterRig {
  root: THREE.Group;
  update: (
    elapsed: number,
    options: {
      walkCycle?: number;
      walkBlend?: number;
      inspectLean?: number;
      phoneRaise?: number;
      seated?: number;
      headTurn?: number;
      windStrength?: number;
      opacity?: number;
    }
  ) => void;
  dispose: () => void;
}

function createAnimeFaceHeadGeo(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.118, 32, 26);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    if (y < 0) {
      const chinT = Math.min(1, Math.abs(y) / 0.118);
      x *= 1 - chinT * 0.34;
      z *= 1 - chinT * 0.22;
      y *= 1.15;
    } else {
      y *= 1.05;
      x *= 0.94;
      z *= 0.96;
    }
    pos.setXYZ(i, x, y, z);

    if (z > 0.008) {
      const ang = Math.atan2(x, z);
      const u = Math.max(0.03, Math.min(0.97, 0.5 + ang / 2.2));
      const v = Math.max(0.03, Math.min(0.97, 0.5 + (y / 0.125) * 0.34));
      uv.setXY(i, u, v);
    } else {
      uv.setXY(i, 0.04, 0.96);
    }
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Stylized feature-anime characters:
 * - "citizen" (Aarav): raises smartphone displaying crisp Telugu voice UI cleanly toward OTS camera
 * - "authority" (Meera): sits naturally at Floor 2 console with tailored terracotta blazer
 * - "crew": municipal road engineer in high-vis safety vest + hardhat in Ch 07 pre-dawn repair
 * - "pedestrian": neighborhood commuters
 */
export function createAnimeCharacterRig(
  atmosphere: AnimeAtmosphereUniforms,
  faceTexture: THREE.Texture | null,
  variant: "citizen" | "authority" | "crew" | "pedestrian",
  tintCoat?: string,
  phoneScreenTexture?: THREE.Texture | null
): AnimeCharacterRig {
  const root = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const isCitizen = variant === "citizen";
  const isAuthority = variant === "authority";
  const isCrew = variant === "crew";
  const isPedestrian = variant === "pedestrian";

  const cel = (
    color: string,
    rim = 0.28,
    spec = 0.05,
    map?: THREE.Texture | null,
    emissive?: string,
    emStrength = 0
  ) => {
    const m = createAnimeCelMaterial(atmosphere, {
      color,
      map,
      rimStrength: rim,
      specularStrength: spec,
      emissiveColor: emissive,
      emissiveStrength: emStrength,
      opacity: 1,
    });
    mats.push(m);
    return m;
  };

  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };

  const addPart = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    parent: THREE.Object3D,
    cast = !isPedestrian
  ) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const skinMat = cel("#ffffff", 0.16, 0.0, faceTexture);
  const plainSkinMat = cel(isAuthority ? "#ecc0a4" : "#f0c6ab", 0.16, 0.0);
  const hairMat = cel(isCitizen ? "#1b283f" : isAuthority ? "#282238" : "#222c42", 0.34, 0.1);
  const coatMat = cel(
    tintCoat ?? (isCitizen ? "#274d80" : isAuthority ? "#8f4a40" : isCrew ? "#ea580c" : "#445873"),
    0.34,
    0.06
  );
  const collarTrimMat = cel(isCitizen ? "#3c5070" : isCrew ? "#facc15" : "#d98f66", 0.28, 0.05);
  const trouserMat = cel("#1e2b3e", 0.22, 0.03);
  const shoeMat = cel("#17202e", 0.18, 0.1);
  const bagMat = cel("#967854", 0.26, 0.04);

  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.set(0, 0.86, 0);
  root.add(pelvisGroup);

  const thighGeo = track(new THREE.CylinderGeometry(0.058, 0.046, 0.43, 14));
  thighGeo.translate(0, -0.215, 0);
  const shinGeo = track(new THREE.CylinderGeometry(0.045, 0.036, 0.41, 14));
  shinGeo.translate(0, -0.205, 0);
  const shoeGeo = track(new THREE.CapsuleGeometry(0.038, 0.1, 8, 12));

  const leftHip = new THREE.Group();
  leftHip.position.set(-0.078, 0, 0);
  pelvisGroup.add(leftHip);
  addPart(thighGeo, trouserMat, leftHip);

  const leftKnee = new THREE.Group();
  leftKnee.position.set(0, -0.42, 0);
  leftHip.add(leftKnee);
  addPart(shinGeo, trouserMat, leftKnee);
  const leftShoe = addPart(shoeGeo, shoeMat, leftKnee);
  leftShoe.rotation.x = Math.PI / 2;
  leftShoe.position.set(0, -0.4, 0.032);

  const rightHip = new THREE.Group();
  rightHip.position.set(0.078, 0, 0);
  pelvisGroup.add(rightHip);
  addPart(thighGeo, trouserMat, rightHip);

  const rightKnee = new THREE.Group();
  rightKnee.position.set(0, -0.42, 0);
  rightHip.add(rightKnee);
  addPart(shinGeo, trouserMat, rightKnee);
  const rightShoe = addPart(shoeGeo, shoeMat, rightKnee);
  rightShoe.rotation.x = Math.PI / 2;
  rightShoe.position.set(0, -0.4, 0.032);

  const spinePivot = new THREE.Group();
  spinePivot.position.set(0, 0.02, 0);
  pelvisGroup.add(spinePivot);

  const coatProfile = [
    new THREE.Vector2(0.168, -0.2),
    new THREE.Vector2(0.138, -0.02),
    new THREE.Vector2(0.114, 0.15),
    new THREE.Vector2(0.146, 0.36),
    new THREE.Vector2(0.154, 0.48),
    new THREE.Vector2(0.068, 0.54),
  ];
  const coatGeo = track(new THREE.LatheGeometry(coatProfile, 22));
  const coatMesh = addPart(coatGeo, coatMat, spinePivot);
  coatMesh.scale.set(1.06, 1.0, 0.72);

  if (isCrew) {
    // High-vis reflective silver vest strip for road crew
    const stripeMat = cel("#f8fafc", 0.25, 0.2, null, "#e2e8f0", 0.35);
    const stripeGeo = track(new THREE.CylinderGeometry(0.15, 0.148, 0.045, 18));
    const stripeMesh = addPart(stripeGeo, stripeMat, spinePivot, false);
    stripeMesh.scale.set(1.05, 1, 0.72);
    stripeMesh.position.set(0, 0.22, 0);
  }

  const collarTrimGeo = track(new THREE.CylinderGeometry(0.056, 0.066, 0.048, 14));
  const collarTrim = addPart(collarTrimGeo, collarTrimMat, spinePivot, false);
  collarTrim.position.set(0, 0.538, 0.0);

  if (isCitizen) {
    const strapGeo = track(new THREE.TorusGeometry(0.148, 0.01, 8, 24));
    const strap = addPart(strapGeo, bagMat, spinePivot, false);
    strap.position.set(0, 0.28, 0);
    strap.scale.set(1.06, 1.0, 0.72);
    strap.rotation.set(0.32, 0.26, 0.56);

    const satchelGeo = track(new THREE.CapsuleGeometry(0.054, 0.1, 6, 12));
    const satchel = addPart(satchelGeo, bagMat, spinePivot);
    satchel.position.set(-0.17, 0.02, -0.02);
    satchel.rotation.z = 0.22;
  }

  // Articulated shoulders, forearms & sculpted stylized palms + thumbs
  const shoulderCapGeo = track(new THREE.SphereGeometry(0.046, 12, 10));
  const upperArmGeo = track(new THREE.CylinderGeometry(0.04, 0.033, 0.24, 12));
  upperArmGeo.translate(0, -0.12, 0);
  const foreArmGeo = track(new THREE.CylinderGeometry(0.032, 0.026, 0.22, 12));
  foreArmGeo.translate(0, -0.11, 0);
  const palmGeo = track(new RoundedBoxGeometry(0.046, 0.064, 0.024, 2, 0.008));
  const thumbGeo = track(new THREE.CapsuleGeometry(0.009, 0.022, 4, 6));

  const leftShoulder = new THREE.Group();
  leftShoulder.position.set(-0.158, 0.465, 0);
  spinePivot.add(leftShoulder);
  addPart(shoulderCapGeo, coatMat, leftShoulder);
  addPart(upperArmGeo, coatMat, leftShoulder);
  const leftElbow = new THREE.Group();
  leftElbow.position.set(0, -0.235, 0);
  leftShoulder.add(leftElbow);
  addPart(foreArmGeo, coatMat, leftElbow);
  const leftHand = addPart(palmGeo, plainSkinMat, leftElbow, false);
  leftHand.position.set(0, -0.235, 0.005);
  const leftThumb = addPart(thumbGeo, plainSkinMat, leftHand, false);
  leftThumb.position.set(0.024, 0.01, 0.01);
  leftThumb.rotation.z = -0.5;

  const rightShoulder = new THREE.Group();
  rightShoulder.position.set(0.158, 0.465, 0);
  spinePivot.add(rightShoulder);
  addPart(shoulderCapGeo, coatMat, rightShoulder);
  addPart(upperArmGeo, coatMat, rightShoulder);
  const rightElbow = new THREE.Group();
  rightElbow.position.set(0, -0.235, 0);
  rightShoulder.add(rightElbow);
  addPart(foreArmGeo, coatMat, rightElbow);
  const rightHand = addPart(palmGeo, plainSkinMat, rightElbow, false);
  rightHand.position.set(0, -0.235, 0.005);
  const rightThumb = addPart(thumbGeo, plainSkinMat, rightHand, false);
  rightThumb.position.set(-0.024, 0.01, 0.01);
  rightThumb.rotation.z = 0.5;

  // Raised Beveled Smartphone with crisp live Telugu transcript UI texture
  let phoneScreenMat: THREE.MeshBasicMaterial | null = null;
  if (isCitizen) {
    const phoneGeo = track(new RoundedBoxGeometry(0.145, 0.27, 0.016, 2, 0.006));
    const phoneBody = cel("#162336", 0.42, 0.3);
    const phoneMesh = addPart(phoneGeo, phoneBody, rightElbow, false);
    phoneMesh.position.set(-0.045, -0.26, 0.065);
    // Align local -Z normal toward character eyes and OTS camera with +Y upright
    phoneMesh.rotation.set(Math.PI - 0.14, -0.18, 0);

    const screenGeo = track(new THREE.PlaneGeometry(0.128, 0.246));
    phoneScreenMat = new THREE.MeshBasicMaterial({
      map: phoneScreenTexture ?? null,
      color: phoneScreenTexture ? "#ffffff" : "#7dd3fc",
      transparent: true,
      opacity: 0.99,
    });
    mats.push(phoneScreenMat);
    const screen = new THREE.Mesh(screenGeo, phoneScreenMat);
    screen.position.set(0, 0, -0.009);
    screen.rotation.y = Math.PI;
    phoneMesh.add(screen);
  }

  // Head + Expressive Faces + Hair + Optional Crew Hardhat
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.56, 0);
  spinePivot.add(headPivot);

  const neckGeo = track(new THREE.CylinderGeometry(0.037, 0.044, 0.095, 12));
  const neck = addPart(neckGeo, plainSkinMat, headPivot, false);
  neck.position.set(0, 0.01, 0);

  const headGeo = track(createAnimeFaceHeadGeo());
  const headMesh = addPart(headGeo, faceTexture ? skinMat : plainSkinMat, headPivot, false);
  headMesh.position.set(0, 0.138, 0);

  // Complete sculpted hair cap covering top & occipital back skull down to nape (no exposed peach back oval!)
  const topCrownGeo = track(new THREE.SphereGeometry(0.129, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.56));
  const crown = addPart(topCrownGeo, hairMat, headPivot, false);
  crown.position.set(0, 0.142, -0.01);
  crown.rotation.x = -0.18;

  // Rear occipital hair shell hugging back & temple sides of head down to neck hairline
  const backShellGeo = track(
    new THREE.SphereGeometry(0.132, 22, 16, Math.PI * 0.72, Math.PI * 1.56, Math.PI * 0.14, Math.PI * 0.74)
  );
  const backShell = addPart(backShellGeo, hairMat, headPivot, false);
  backShell.position.set(0, 0.136, -0.012);
  backShell.scale.set(0.99, 1.04, 1.0);

  const napeTaperGeo = track(new THREE.CylinderGeometry(0.078, 0.054, 0.085, 14, 1, false, Math.PI * 0.55, Math.PI * 0.9));
  const napeTaper = addPart(napeTaperGeo, hairMat, headPivot, false);
  napeTaper.position.set(0, 0.036, -0.042);

  const strandGeo = track(new THREE.ConeGeometry(0.025, 0.115, 8));
  strandGeo.translate(0, -0.055, 0);

  const flutterStrands: Array<{ mesh: THREE.Mesh; baseZ: number }> = [];
  for (const [sx, sy, sz, rx, rz] of [
    [-0.072, 0.23, 0.068, 0.14, 0.45],
    [-0.015, 0.242, 0.088, 0.2, 0.18],
    [0.048, 0.24, 0.082, 0.18, -0.24],
    [0.088, 0.222, 0.06, 0.12, -0.46],
  ]) {
    const st = addPart(strandGeo, hairMat, headPivot, false);
    st.position.set(sx, sy, sz);
    st.rotation.set(rx, 0, rz);
    flutterStrands.push({ mesh: st, baseZ: rz });
  }

  if (isAuthority) {
    const bunGeo = track(new THREE.SphereGeometry(0.066, 16, 12));
    const bun = addPart(bunGeo, hairMat, headPivot, false);
    bun.position.set(0, 0.195, -0.145);
  }

  if (isCrew) {
    const helmetMat = cel("#facc15", 0.4, 0.25);
    const domeGeo = track(new THREE.SphereGeometry(0.138, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52));
    const dome = addPart(domeGeo, helmetMat, headPivot, false);
    dome.position.set(0, 0.165, 0);
    const brimGeo = track(new THREE.CylinderGeometry(0.155, 0.155, 0.016, 16));
    const brim = addPart(brimGeo, helmetMat, headPivot, false);
    brim.position.set(0, 0.17, 0.02);
  }

  return {
    root,
    update: (elapsed, opts) => {
      const vis = Math.max(0, Math.min(1, opts.opacity ?? 1));
      root.visible = vis > 0.015;
      if (!root.visible) return;

      mats.forEach((m) => {
        if (m instanceof THREE.ShaderMaterial && m.uniforms?.uOpacity) {
          m.uniforms.uOpacity.value = vis;
        } else if ("opacity" in m) {
          (m as THREE.Material & { opacity: number }).opacity = vis;
        }
      });

      const walkCycle = opts.walkCycle ?? elapsed * 4.2;
      const walk = opts.walkBlend ?? 0;
      const inspect = opts.inspectLean ?? 0;
      const phone = opts.phoneRaise ?? 0;
      const seated = opts.seated ?? 0;
      const wind = opts.windStrength ?? 1.0;

      const breath = Math.sin(elapsed * 2.1) * 0.007;
      const walkBob = Math.abs(Math.sin(walkCycle)) * 0.028 * walk;
      pelvisGroup.position.y = 0.86 + breath + walkBob - seated * 0.28 - inspect * 0.08;

      const strideL = Math.sin(walkCycle) * 0.42 * walk;
      const strideR = Math.sin(walkCycle + Math.PI) * 0.42 * walk;

      leftHip.rotation.x = strideL - seated * 1.42 - inspect * 0.26;
      leftKnee.rotation.x = Math.max(0, -Math.sin(walkCycle - 0.5) * 0.52) * walk + seated * 1.45 + inspect * 0.36;

      rightHip.rotation.x = strideR - seated * 1.42 - inspect * 0.26;
      rightKnee.rotation.x = Math.max(0, -Math.sin(walkCycle + Math.PI - 0.5) * 0.52) * walk + seated * 1.45 + inspect * 0.36;

      spinePivot.rotation.x = inspect * 0.38 + seated * 0.12 + Math.sin(elapsed * 1.6) * 0.012;
      spinePivot.rotation.y = Math.sin(walkCycle) * 0.05 * walk;

      headPivot.rotation.x = inspect * 0.26 + Math.sin(elapsed * 1.2) * 0.02;
      headPivot.rotation.y = (opts.headTurn ?? 0) + Math.sin(elapsed * 0.7) * 0.04;

      const armWalkL = Math.sin(walkCycle + Math.PI) * 0.35 * walk;
      const armWalkR = Math.sin(walkCycle) * 0.35 * walk;

      rightShoulder.rotation.x = armWalkR - phone * 1.12 - seated * 0.56 + Math.sin(elapsed * 1.5) * 0.02;
      rightShoulder.rotation.z = phone * 0.18 - 0.08;
      rightElbow.rotation.x = -phone * 1.1 - seated * 0.52 - 0.16;

      leftShoulder.rotation.x = armWalkL - phone * 0.48 - seated * 0.5 + Math.sin(elapsed * 1.5 + 1.2) * 0.02;
      leftShoulder.rotation.z = 0.08 - phone * 0.14;
      leftElbow.rotation.x = -phone * 0.8 - seated * 0.48 - 0.16;

      const gust = Math.sin(elapsed * 2.9) * 0.055 * wind + Math.cos(elapsed * 4.5) * 0.022 * wind;
      flutterStrands.forEach((fs, idx) => {
        fs.mesh.rotation.z = fs.baseZ + gust * (0.7 + idx * 0.15);
      });

      if (phoneScreenMat) {
        phoneScreenMat.opacity = vis * (0.38 + phone * 0.62);
      }
    },
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
