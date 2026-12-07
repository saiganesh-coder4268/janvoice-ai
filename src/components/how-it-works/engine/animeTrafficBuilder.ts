import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {
  AnimeAtmosphereUniforms,
  createAnimeCelMaterial,
  createDelicateInkOutlineMaterial,
} from "./animeShadersAndTextures";
import { createAnimeCharacterRig, AnimeCharacterRig } from "./animeCharactersBuilder";

export interface AnimeTrafficSystem {
  group: THREE.Group;
  update: (elapsed: number, progress: number) => void;
  dispose: () => void;
}

/**
 * Visakhapatnam street choreography:
 * - Ch 01: Yellow/green beveled auto-rickshaw visibly swerves wide past the flooded pothole
 * - Ch 07: Municipal road roller compacts fresh asphalt pre-dawn
 * - Ch 09: Calm sunlit flow across safe clean avenues
 */
export function createAnimeTrafficSystem(
  atmosphere: AnimeAtmosphereUniforms
): AnimeTrafficSystem {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const inkMat = createDelicateInkOutlineMaterial(0.0045, "#172536");
  mats.push(inkMat);

  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };

  const cel = (color: string, rim = 0.4, spec = 0.24, emissive = "#000000", emStrength = 0) => {
    const m = createAnimeCelMaterial(atmosphere, {
      color,
      rimStrength: rim,
      specularStrength: spec,
      emissiveColor: emissive,
      emissiveStrength: emStrength,
    });
    mats.push(m);
    return m;
  };

  const greenBodyMat = cel("#1e5e46", 0.45, 0.22);
  const yellowTopMat = cel("#eab308", 0.45, 0.28);
  const cabinRoofMat = cel("#222d3d", 0.35, 0.1);
  const glassMat = cel("#8bb6d9", 0.55, 0.45);
  const tireMat = cel("#172130", 0.18, 0.08);
  const headlightMat = cel("#fff0c2", 0.2, 0.1, "#ffdfa0", 1.2);
  const taillightMat = cel("#FF003C", 0.2, 0.1, "#FF003C", 0.9);
  const scooterMat = cel("#3f608d", 0.45, 0.28);
  const rollerOrangeMat = cel("#ea580c", 0.42, 0.24);
  const steelDrumMat = cel("#64748b", 0.45, 0.35);
  const amberStrobeMat = cel("#FF9D00", 0.2, 0.1, "#FF9D00", 1.25);

  const buildAutoRickshaw = (facingZ: number) => {
    const rick = new THREE.Group();

    const chassisGeo = track(new RoundedBoxGeometry(0.92, 0.46, 1.48, 3, 0.08));
    const chassis = new THREE.Mesh(chassisGeo, greenBodyMat);
    chassis.position.set(0, 0.34, 0);
    chassis.castShadow = true;
    chassis.add(new THREE.Mesh(chassisGeo, inkMat));
    rick.add(chassis);

    const cowlGeo = track(new RoundedBoxGeometry(0.84, 0.36, 0.44, 2, 0.06));
    const cowl = new THREE.Mesh(cowlGeo, yellowTopMat);
    cowl.position.set(0, 0.36, 0.72);
    cowl.rotation.x = -0.18;
    cowl.add(new THREE.Mesh(cowlGeo, inkMat));
    rick.add(cowl);

    const hoodGeo = track(new THREE.CylinderGeometry(0.45, 0.47, 1.34, 14, 1, false, 0, Math.PI));
    hoodGeo.rotateZ(Math.PI / 2);
    hoodGeo.rotateY(Math.PI / 2);
    const hood = new THREE.Mesh(hoodGeo, cabinRoofMat);
    hood.position.set(0, 0.66, -0.06);
    hood.castShadow = true;
    rick.add(hood);

    // 4 vertical steel roof support pillars & rear canvas back connecting canopy solidly to chassis
    const pillarGeo = track(new THREE.CylinderGeometry(0.024, 0.024, 0.38, 6));
    for (const [px, pz] of [
      [-0.4, 0.48],
      [0.4, 0.48],
      [-0.42, -0.64],
      [0.42, -0.64],
    ]) {
      const pil = new THREE.Mesh(pillarGeo, tireMat);
      pil.position.set(px, 0.58, pz);
      rick.add(pil);
    }
    const backFlap = new THREE.Mesh(track(new RoundedBoxGeometry(0.84, 0.34, 0.06, 2, 0.02)), greenBodyMat);
    backFlap.position.set(0, 0.62, -0.7);
    rick.add(backFlap);

    const winGeo = track(new THREE.PlaneGeometry(0.76, 0.36));
    const win = new THREE.Mesh(winGeo, glassMat);
    win.position.set(0, 0.68, 0.6);
    win.rotation.x = -0.25;
    rick.add(win);

    const headLamp = new THREE.Mesh(track(new THREE.SphereGeometry(0.068, 10, 8)), headlightMat);
    headLamp.position.set(0, 0.38, 0.94);
    rick.add(headLamp);

    for (const side of [-0.34, 0.34]) {
      const tail = new THREE.Mesh(track(new THREE.SphereGeometry(0.042, 8, 8)), taillightMat);
      tail.position.set(side, 0.36, -0.75);
      rick.add(tail);
    }

    const wheelGeo = track(new THREE.CylinderGeometry(0.16, 0.16, 0.11, 14));
    wheelGeo.rotateZ(Math.PI / 2);
    const frontWheel = new THREE.Mesh(wheelGeo, tireMat);
    frontWheel.position.set(0, 0.16, 0.72);
    const backL = new THREE.Mesh(wheelGeo, tireMat);
    backL.position.set(-0.44, 0.16, -0.48);
    const backR = new THREE.Mesh(wheelGeo, tireMat);
    backR.position.set(0.44, 0.16, -0.48);
    rick.add(frontWheel, backL, backR);

    rick.rotation.y = facingZ > 0 ? 0 : Math.PI;
    rick.scale.setScalar(0.88);
    group.add(rick);
    return rick;
  };

  const autoNorth = buildAutoRickshaw(-1);
  autoNorth.position.set(0.65, 0, 4.0);

  // Commuter Two-Wheeler
  const scooter = new THREE.Group();
  const sBodyGeo = track(new THREE.CapsuleGeometry(0.14, 0.85, 6, 12));
  sBodyGeo.rotateX(Math.PI / 2);
  const sBody = new THREE.Mesh(sBodyGeo, scooterMat);
  sBody.position.set(0, 0.34, 0);
  sBody.castShadow = true;
  scooter.add(sBody);
  const sShieldGeo = track(new RoundedBoxGeometry(0.24, 0.44, 0.12, 2, 0.03));
  const sShield = new THREE.Mesh(sShieldGeo, yellowTopMat);
  sShield.position.set(0, 0.56, 0.42);
  sShield.rotation.x = -0.2;
  scooter.add(sShield);
  const sWheelGeo = track(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 12));
  sWheelGeo.rotateZ(Math.PI / 2);
  for (const wz of [-0.42, 0.46]) {
    const sw = new THREE.Mesh(sWheelGeo, tireMat);
    sw.position.set(0, 0.16, wz);
    scooter.add(sw);
  }
  const sLamp = new THREE.Mesh(track(new THREE.SphereGeometry(0.055, 8, 8)), headlightMat);
  sLamp.position.set(0, 0.64, 0.49);
  scooter.add(sLamp);
  scooter.rotation.y = Math.PI;
  group.add(scooter);

  // Chapter 07 Pre-Dawn Road Roller Vehicle
  const rollerGroup = new THREE.Group();
  const rollerBody = new THREE.Mesh(track(new RoundedBoxGeometry(0.82, 0.52, 1.1, 3, 0.08)), rollerOrangeMat);
  rollerBody.position.set(0, 0.62, -0.35);
  rollerBody.castShadow = true;
  const rollerCab = new THREE.Mesh(track(new RoundedBoxGeometry(0.66, 0.58, 0.62, 2, 0.06)), cabinRoofMat);
  rollerCab.position.set(0, 1.12, -0.46);
  rollerCab.castShadow = true;
  const drumGeo = track(new THREE.CylinderGeometry(0.32, 0.32, 0.96, 18));
  drumGeo.rotateZ(Math.PI / 2);
  const frontDrum = new THREE.Mesh(drumGeo, steelDrumMat);
  frontDrum.position.set(0, 0.32, 0.45);
  frontDrum.castShadow = true;
  const rearTireGeo = track(new THREE.CylinderGeometry(0.28, 0.28, 0.22, 14));
  rearTireGeo.rotateZ(Math.PI / 2);
  for (const rx of [-0.44, 0.44]) {
    const rt = new THREE.Mesh(rearTireGeo, tireMat);
    rt.position.set(rx, 0.28, -0.66);
    rollerGroup.add(rt);
  }
  const beacon = new THREE.Mesh(track(new THREE.SphereGeometry(0.08, 10, 8)), amberStrobeMat);
  beacon.position.set(0, 1.46, -0.46);
  rollerGroup.add(rollerBody, rollerCab, frontDrum, beacon);
  rollerGroup.position.set(-0.48, 0, 1.35);
  rollerGroup.visible = false;
  group.add(rollerGroup);

  // Sidewalk Commuters
  const ped1: AnimeCharacterRig = createAnimeCharacterRig(atmosphere, null, "pedestrian", "#546a7b");
  const ped2: AnimeCharacterRig = createAnimeCharacterRig(atmosphere, null, "pedestrian", "#915d55");
  ped1.root.position.set(3.2, 0.14, -4.0);
  ped2.root.position.set(-3.1, 0.14, -10.0);
  ped1.root.rotation.y = Math.PI;
  ped2.root.rotation.y = 0;
  group.add(ped1.root, ped2.root);

  return {
    group,
    update: (elapsed, progress) => {
      const loopLen = 28;
      const nPosZ = 8 - ((elapsed * 2.4 + 6) % loopLen);
      const isPotholeActive = progress < 0.35;
      // Swerve clearly right around flooded pothole at z = 1.35 during Ch 01-02
      const swerveFactor = isPotholeActive
        ? Math.exp(-Math.pow((nPosZ - 1.35) / 1.9, 2))
        : 0;
      const autoX = 0.62 + swerveFactor * 0.85;
      autoNorth.position.set(autoX, Math.sin(elapsed * 16) * 0.008, nPosZ);
      autoNorth.rotation.y = Math.PI + swerveFactor * 0.24 * Math.sign(nPosZ - 1.35);

      const sPosZ = 10 - ((elapsed * 3.1 + 17) % loopLen);
      scooter.position.set(1.05, Math.sin(elapsed * 14) * 0.006, sPosZ);

      const rollerActive = progress >= 0.67 && progress <= 0.84;
      rollerGroup.visible = rollerActive;
      if (rollerActive) {
        rollerGroup.position.set(-0.48, 0, 1.25 + Math.sin(elapsed * 0.65) * 0.55);
        frontDrum.rotation.x = Math.sin(elapsed * 0.65) * 2.5;
        beacon.scale.setScalar(0.85 + Math.abs(Math.sin(elapsed * 6.5)) * 0.45);
      }

      const p1Z = 5 - ((elapsed * 0.65) % 20);
      ped1.root.position.z = p1Z;
      ped1.update(elapsed, { walkCycle: elapsed * 3.8, walkBlend: 1, opacity: 0.92 });

      const p2Z = -15 + ((elapsed * 0.58 + 5) % 20);
      ped2.root.position.z = p2Z;
      ped2.update(elapsed, { walkCycle: elapsed * 3.4, walkBlend: 1, opacity: 0.92 });

      // Hide street traffic only while inside office (Ch 04-06)
      const hideTraffic = progress > 0.34 && progress < 0.66;
      autoNorth.visible = !hideTraffic;
      scooter.visible = !hideTraffic;
      ped1.root.visible = !hideTraffic;
      ped2.root.visible = !hideTraffic;
    },
    dispose: () => {
      ped1.dispose();
      ped2.dispose();
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
