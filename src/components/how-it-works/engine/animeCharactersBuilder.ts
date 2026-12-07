import * as THREE from "three";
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

/**
 * Creates an anatomically refined anime head geometry (~0.118m radius) with a gentle
 * jawline chin taper and frontal cylindrical-spherical UV mapping so painted almond eyes,
 * lashes, irises, and soft mouth render crisply directly onto the curved facial plane.
 */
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

    // Map front-facing facial hemisphere directly onto expressive face texture
    if (z > 0.008) {
      const ang = Math.atan2(x, z);
      const u = Math.max(0.03, Math.min(0.97, 0.5 + ang / 2.2));
      const v = Math.max(0.03, Math.min(0.97, 0.5 + (y / 0.125) * 0.34));
      uv.setXY(i, u, v);
    } else {
      // Sample clean warm skin tone from upper edge for back/scalp under hair
      uv.setXY(i, 0.04, 0.96);
    }
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Original stylized anime citizen ("Aarav"), authority representative ("Meera"), and
 * background commuters sculpted at realistic feature-anime proportions (~1:6.2 head:body),
 * featuring tailored open-collar overshirt coats, matte cel skin, frontal painted almond eyes,
 * multi-strand swept hair framing, and natural articulated motion blending.
 */
export function createAnimeCharacterRig(
  atmosphere: AnimeAtmosphereUniforms,
  faceTexture: THREE.Texture | null,
  variant: "citizen" | "authority" | "pedestrian",
  tintCoat?: string
): AnimeCharacterRig {
  const root = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const isCitizen = variant === "citizen";
  const isAuthority = variant === "authority";
  const isPedestrian = variant === "pedestrian";

  const cel = (color: string, rim = 0.25, spec = 0.04, map?: THREE.Texture | null) => {
    const m = createAnimeCelMaterial(atmosphere, {
      color,
      map,
      rimStrength: rim,
      specularStrength: spec,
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
  const hairMat = cel(isCitizen ? "#1b2136" : isAuthority ? "#261f33" : "#22273a", 0.34, 0.1);
  const coatMat = cel(tintCoat ?? (isCitizen ? "#27477a" : isAuthority ? "#87473f" : "#44526e"), 0.32, 0.05);
  const collarTrimMat = cel(isCitizen ? "#3c4a6b" : "#d98f66", 0.25, 0.04);
  const trouserMat = cel("#1f2536", 0.2, 0.03);
  const shoeMat = cel("#151923", 0.16, 0.1);
  const bagMat = cel("#967854", 0.26, 0.04);

  // Proportional heroic stance height (~1.66m total): pelvis at y = 0.86
  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.set(0, 0.86, 0);
  root.add(pelvisGroup);

  // Slender Tapered Legs & Contoured Shoes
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

  // Tailored Sculpted Torso / Jacket Coat with Clean Collared Neckline (no white polygon bib)
  const spinePivot = new THREE.Group();
  spinePivot.position.set(0, 0.02, 0);
  pelvisGroup.add(spinePivot);

  const coatProfile = [
    new THREE.Vector2(0.168, -0.2), // flared open coat tail
    new THREE.Vector2(0.138, -0.02),
    new THREE.Vector2(0.114, 0.15), // natural slim waist
    new THREE.Vector2(0.146, 0.36), // upper chest
    new THREE.Vector2(0.154, 0.48), // shoulder slope
    new THREE.Vector2(0.068, 0.54), // tailored coat collar base
  ];
  const coatGeo = track(new THREE.LatheGeometry(coatProfile, 22));
  const coatMesh = addPart(coatGeo, coatMat, spinePivot);
  coatMesh.scale.set(1.06, 1.0, 0.72);

  // Clean high-collar turtleneck trim tucked flush along neck seam
  const collarTrimGeo = track(new THREE.CylinderGeometry(0.056, 0.066, 0.048, 14));
  const collarTrim = addPart(collarTrimGeo, collarTrimMat, spinePivot, false);
  collarTrim.position.set(0, 0.538, 0.0);

  if (isCitizen) {
    const strapGeo = track(new THREE.TorusGeometry(0.162, 0.011, 8, 24));
    const strap = addPart(strapGeo, bagMat, spinePivot, false);
    strap.position.set(0, 0.28, 0);
    strap.rotation.set(0.32, 0.26, 0.56);

    const satchelGeo = track(new THREE.CapsuleGeometry(0.056, 0.1, 6, 12));
    const satchel = addPart(satchelGeo, bagMat, spinePivot);
    satchel.position.set(-0.175, 0.02, -0.025);
    satchel.rotation.z = 0.22;
  }

  // Natural Rounded Shoulders + 2-Segment Arms + Hands
  const shoulderCapGeo = track(new THREE.SphereGeometry(0.046, 12, 10));
  const upperArmGeo = track(new THREE.CylinderGeometry(0.04, 0.033, 0.24, 12));
  upperArmGeo.translate(0, -0.12, 0);
  const foreArmGeo = track(new THREE.CylinderGeometry(0.032, 0.026, 0.22, 12));
  foreArmGeo.translate(0, -0.11, 0);
  const handGeo = track(new THREE.SphereGeometry(0.029, 10, 10));

  const leftShoulder = new THREE.Group();
  leftShoulder.position.set(-0.158, 0.465, 0);
  spinePivot.add(leftShoulder);
  addPart(shoulderCapGeo, coatMat, leftShoulder);
  addPart(upperArmGeo, coatMat, leftShoulder);
  const leftElbow = new THREE.Group();
  leftElbow.position.set(0, -0.235, 0);
  leftShoulder.add(leftElbow);
  addPart(foreArmGeo, coatMat, leftElbow);
  const leftHand = addPart(handGeo, plainSkinMat, leftElbow, false);
  leftHand.position.set(0, -0.225, 0);
  leftHand.scale.set(0.85, 1.15, 0.72);

  const rightShoulder = new THREE.Group();
  rightShoulder.position.set(0.158, 0.465, 0);
  spinePivot.add(rightShoulder);
  addPart(shoulderCapGeo, coatMat, rightShoulder);
  addPart(upperArmGeo, coatMat, rightShoulder);
  const rightElbow = new THREE.Group();
  rightElbow.position.set(0, -0.235, 0);
  rightShoulder.add(rightElbow);
  addPart(foreArmGeo, coatMat, rightElbow);
  const rightHand = addPart(handGeo, plainSkinMat, rightElbow, false);
  rightHand.position.set(0, -0.225, 0);
  rightHand.scale.set(0.85, 1.15, 0.72);

  // Smartphone held upright by Citizen hero
  let phoneScreenMat: THREE.MeshBasicMaterial | null = null;
  if (isCitizen) {
    const phoneGeo = track(new THREE.BoxGeometry(0.064, 0.115, 0.009));
    const phoneBody = cel("#141926", 0.4, 0.25);
    const phoneMesh = addPart(phoneGeo, phoneBody, rightElbow, false);
    phoneMesh.position.set(-0.014, -0.235, 0.042);
    phoneMesh.rotation.set(-1.12, 0.12, 0);

    const screenGeo = track(new THREE.PlaneGeometry(0.054, 0.098));
    phoneScreenMat = new THREE.MeshBasicMaterial({
      color: "#7dd3fc",
      transparent: true,
      opacity: 0.94,
    });
    mats.push(phoneScreenMat);
    const screen = new THREE.Mesh(screenGeo, phoneScreenMat);
    screen.position.set(0, 0, 0.006);
    phoneMesh.add(screen);
  }

  // Head + Expressive UV-Mapped Almond Eyes + Swept Hair Crown & Temples
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.56, 0);
  spinePivot.add(headPivot);

  const neckGeo = track(new THREE.CylinderGeometry(0.037, 0.044, 0.095, 12));
  const neck = addPart(neckGeo, plainSkinMat, headPivot, false);
  neck.position.set(0, 0.01, 0);

  const headGeo = track(createAnimeFaceHeadGeo());
  const headMesh = addPart(headGeo, faceTexture ? skinMat : plainSkinMat, headPivot, false);
  headMesh.position.set(0, 0.138, 0);

  // Multi-strand curved hair crown + temple side sweeps (zero rigid helmet shadow!)
  const crownGeo = track(new THREE.SphereGeometry(0.126, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.45));
  const crown = addPart(crownGeo, hairMat, headPivot, false);
  crown.position.set(0, 0.155, -0.018);
  crown.rotation.x = 0.34;

  const rearSweepGeo = track(new THREE.ConeGeometry(0.122, 0.21, 14));
  const rearSweep = addPart(rearSweepGeo, hairMat, headPivot, false);
  rearSweep.position.set(0, 0.105, -0.095);
  rearSweep.rotation.x = -2.65;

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
    const bunGeo = track(new THREE.SphereGeometry(0.062, 16, 12));
    const bun = addPart(bunGeo, hairMat, headPivot, false);
    bun.position.set(0, 0.205, -0.14);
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

      spinePivot.rotation.x = inspect * 0.38 + seated * 0.14 + Math.sin(elapsed * 1.6) * 0.012;
      spinePivot.rotation.y = Math.sin(walkCycle) * 0.05 * walk;

      headPivot.rotation.x = inspect * 0.28 + Math.sin(elapsed * 1.2) * 0.022;
      headPivot.rotation.y = (opts.headTurn ?? 0) + Math.sin(elapsed * 0.7) * 0.05;

      const armWalkL = Math.sin(walkCycle + Math.PI) * 0.35 * walk;
      const armWalkR = Math.sin(walkCycle) * 0.35 * walk;

      rightShoulder.rotation.x = armWalkR - phone * 1.15 - seated * 0.52 + Math.sin(elapsed * 1.5) * 0.02;
      rightShoulder.rotation.z = phone * 0.2 - 0.08;
      rightElbow.rotation.x = -phone * 1.14 - seated * 0.58 - 0.16;

      leftShoulder.rotation.x = armWalkL - phone * 0.52 - seated * 0.48 + Math.sin(elapsed * 1.5 + 1.2) * 0.02;
      leftShoulder.rotation.z = 0.08 - phone * 0.16;
      leftElbow.rotation.x = -phone * 0.85 - seated * 0.55 - 0.16;

      const gust = Math.sin(elapsed * 2.9) * 0.055 * wind + Math.cos(elapsed * 4.5) * 0.022 * wind;
      flutterStrands.forEach((fs, idx) => {
        fs.mesh.rotation.z = fs.baseZ + gust * (0.7 + idx * 0.15);
      });

      if (phoneScreenMat) {
        phoneScreenMat.opacity = vis * (0.28 + phone * 0.72);
      }
    },
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
