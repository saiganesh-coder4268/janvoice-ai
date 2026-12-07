import * as THREE from "three";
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
 * Builds living neighborhood street traffic and pedestrians shared across Ch 00–02
 * and Ch 07–09: iconic green-and-yellow stylized Indian auto-rickshaws cruising
 * gently along lanes, an urban scooter commuter, and sidewalk pedestrians walking
 * at unhurried neighborhood speed so streets feel alive rather than frozen.
 */
export function createAnimeTrafficSystem(
  atmosphere: AnimeAtmosphereUniforms
): AnimeTrafficSystem {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const inkMat = createDelicateInkOutlineMaterial(0.005, "#231e33");
  mats.push(inkMat);

  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };

  const cel = (color: string, rim = 0.4, spec = 0.25, emissive = "#000000", emStrength = 0) => {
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

  const greenBodyMat = cel("#1e5b43", 0.45, 0.22);
  const yellowTopMat = cel("#e8a828", 0.45, 0.28);
  const cabinRoofMat = cel("#252d3c", 0.35, 0.1);
  const glassMat = cel("#8bb6d9", 0.55, 0.45);
  const tireMat = cel("#181c26", 0.15, 0.08);
  const headlightMat = cel("#fff0c2", 0.2, 0.1, "#ffdfa0", 1.15);
  const taillightMat = cel("#ef4444", 0.2, 0.1, "#f87171", 0.85);
  const scooterMat = cel("#3f608d", 0.45, 0.28);

  const buildAutoRickshaw = (facingZ: number) => {
    const rick = new THREE.Group();

    // Rounded lower fuselage
    const chassisGeo = track(new THREE.BoxGeometry(0.92, 0.46, 1.48));
    const chassis = new THREE.Mesh(chassisGeo, greenBodyMat);
    chassis.position.set(0, 0.34, 0);
    chassis.castShadow = true;
    chassis.add(new THREE.Mesh(chassisGeo, inkMat));
    rick.add(chassis);

    // Classic yellow front cowl apron
    const cowlGeo = track(new THREE.BoxGeometry(0.86, 0.36, 0.44));
    const cowl = new THREE.Mesh(cowlGeo, yellowTopMat);
    cowl.position.set(0, 0.35, 0.72);
    cowl.rotation.x = -0.18;
    cowl.add(new THREE.Mesh(cowlGeo, inkMat));
    rick.add(cowl);

    // Arched canvas canopy hood
    const hoodGeo = track(new THREE.CylinderGeometry(0.46, 0.48, 1.32, 12, 1, false, 0, Math.PI));
    hoodGeo.rotateZ(Math.PI / 2);
    hoodGeo.rotateY(Math.PI / 2);
    const hood = new THREE.Mesh(hoodGeo, cabinRoofMat);
    hood.position.set(0, 0.82, -0.05);
    hood.castShadow = true;
    rick.add(hood);

    // Clear front windshield panel
    const winGeo = track(new THREE.PlaneGeometry(0.76, 0.36));
    const win = new THREE.Mesh(winGeo, glassMat);
    win.position.set(0, 0.76, 0.62);
    win.rotation.x = -0.25;
    rick.add(win);

    // Glowing headlamp & dual tail lights
    const lampGeo = track(new THREE.SphereGeometry(0.065, 10, 8));
    const headLamp = new THREE.Mesh(lampGeo, headlightMat);
    headLamp.position.set(0, 0.38, 0.94);
    rick.add(headLamp);

    for (const side of [-0.34, 0.34]) {
      const tail = new THREE.Mesh(track(new THREE.SphereGeometry(0.04, 8, 8)), taillightMat);
      tail.position.set(side, 0.36, -0.75);
      rick.add(tail);
    }

    // Three wheels (1 front steerable, 2 rear)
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

  // Auto #1 travels Northbound (-Z) on East lane (+1.28); Auto #2 travels Southbound (+Z) slowly on far lane (+0.95)
  const autoNorth = buildAutoRickshaw(-1);
  autoNorth.position.set(1.22, 0, 4.0);

  // Commuter Urban Two-Wheeler cruising Northbound (-Z) in gentle twilight flow
  const scooter = new THREE.Group();
  const sBodyGeo = track(new THREE.CapsuleGeometry(0.14, 0.85, 6, 12));
  sBodyGeo.rotateX(Math.PI / 2);
  const sBody = new THREE.Mesh(sBodyGeo, scooterMat);
  sBody.position.set(0, 0.34, 0);
  sBody.castShadow = true;
  scooter.add(sBody);
  const sShieldGeo = track(new THREE.BoxGeometry(0.24, 0.44, 0.12));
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

  // Quiet Neighborhood Sidewalk Pedestrians (walking slowly along opposite/far footpaths)
  const ped1: AnimeCharacterRig = createAnimeCharacterRig(atmosphere, null, "pedestrian", "#546a7b");
  const ped2: AnimeCharacterRig = createAnimeCharacterRig(atmosphere, null, "pedestrian", "#915d55");
  ped1.root.position.set(3.2, 0.14, -4.0);
  ped2.root.position.set(-3.1, 0.14, -10.0);
  ped1.root.rotation.y = Math.PI; // strolling toward distant avenue end
  ped2.root.rotation.y = 0; // strolling quietly forward
  group.add(ped1.root, ped2.root);

  return {
    group,
    update: (elapsed, progress) => {
      // Vehicles glide along east lane cleanly out of Aarav/Pothole focal line on west curb
      const loopLen = 28;
      const nPosZ = 8 - ((elapsed * 2.4 + 6) % loopLen);
      autoNorth.position.set(1.22, Math.sin(elapsed * 16) * 0.008, nPosZ);

      const sPosZ = 10 - ((elapsed * 3.1 + 17) % loopLen);
      scooter.position.set(0.75, Math.sin(elapsed * 14) * 0.006, sPosZ);

      // Gentle pedestrian stroll loops on opposite footpaths
      const p1Z = 5 - ((elapsed * 0.65) % 20);
      ped1.root.position.z = p1Z;
      ped1.update(elapsed, {
        walkCycle: elapsed * 3.8,
        walkBlend: 1,
        opacity: 0.92,
      });

      const p2Z = -15 + ((elapsed * 0.58 + 5) % 20);
      ped2.root.position.z = p2Z;
      ped2.update(elapsed, {
        walkCycle: elapsed * 3.4,
        walkBlend: 1,
        opacity: 0.92,
      });

      // Keep vehicles subtle & unobstructed when inspecting repair work or sunrise finale
      group.visible = !(progress > 0.34 && progress < 0.68);
    },
    dispose: () => {
      ped1.dispose();
      ped2.dispose();
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
