"use client";

import * as THREE from "three";
import {
  loadNormalizedEnvAsset,
  loadPbrTexture,
  loadMixamoActor,
  MixamoActorRig,
} from "./mixamoAssetLoader";
import type { StoryCanvasScreensRig } from "./storyCanvasScreens";

export interface OfficeEnvironmentRig {
  root: THREE.Group;
  monitorAnchorWorldPos: THREE.Vector3;
  officer: MixamoActorRig | null;
  loadOfficeAsync: () => Promise<void>;
  update: (scene04T: number, interiorActivity: number, elapsed: number) => void;
  dispose: () => void;
}

/**
 * Scene 04 Municipal Oversight Office:
 * Located physically in the 2nd-floor panoramic corner suite overlooking the dusk street corridor
 * (`x = 18.8 .. 27.6, y = 4.0 .. 7.35, z = -38.5 .. -29.5`), built completely from Poly Haven CC0
 * furniture + Mixamo `authority_leonard.glb` + high-DPI JanVoice Monitor hardware.
 */
export function createOfficeEnvironment(
  maxAnisotropy: number,
  screens: StoryCanvasScreensRig
): OfficeEnvironmentRig {
  const root = new THREE.Group();
  const origin = new THREE.Vector3(22.4, 4.0, -34.0);
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  // Signal endpoint directly inside the monitor bezel (`target for the continuous street telemetry spline`)
  const monitorAnchorWorldPos = new THREE.Vector3(22.02, 5.14, -34.02);

  // 1. ARCHITECTURAL SHELL (`floor, warm acoustic walls, ceiling, street-facing panoramic mullions`)
  const floorMat = track(
    new THREE.MeshStandardMaterial({
      color: "#c8b39a",
      roughness: 0.62,
      metalness: 0.04,
      envMapIntensity: 0.85,
    })
  );
  const wallMat = track(
    new THREE.MeshStandardMaterial({
      color: "#d4dae2",
      roughness: 0.88,
      metalness: 0.02,
      envMapIntensity: 0.55,
    })
  );
  const woodAccentMat = track(
    new THREE.MeshStandardMaterial({
      color: "#6b503b",
      roughness: 0.72,
      metalness: 0.05,
    })
  );
  const mullionMat = track(
    new THREE.MeshStandardMaterial({
      color: "#1e2632",
      roughness: 0.42,
      metalness: 0.72,
    })
  );
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: "#bfd8f2",
      roughness: 0.06,
      metalness: 0.1,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );

  // Exterior building shell skirt below 2nd floor (`x = 18.8..27.6, y = 0..4.0`) so office floats physically on a real block!
  const lowerBuilding = new THREE.Mesh(
    track(new THREE.BoxGeometry(8.8, 4.0, 9.0)),
    track(new THREE.MeshStandardMaterial({ color: "#4e5c6b", roughness: 0.88 }))
  );
  lowerBuilding.position.set(23.2, 2.0, -34.0);
  lowerBuilding.castShadow = true;
  lowerBuilding.receiveShadow = true;
  root.add(lowerBuilding);

  const floorMesh = new THREE.Mesh(track(new THREE.BoxGeometry(8.8, 0.18, 9.0)), floorMat);
  floorMesh.position.set(23.2, 3.91, -34.0);
  floorMesh.receiveShadow = true;
  root.add(floorMesh);

  const ceilingMesh = new THREE.Mesh(track(new THREE.BoxGeometry(8.8, 0.22, 9.0)), wallMat);
  ceilingMesh.position.set(23.2, 7.46, -34.0);
  root.add(ceilingMesh);

  // Back wall (`+X = 27.55`), North wall (`-Z = -38.45`), South wall (`+Z = -29.55`)
  const backWall = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 3.4, 9.0)), wallMat);
  backWall.position.set(27.55, 5.7, -34.0);
  backWall.receiveShadow = true;
  const northWall = new THREE.Mesh(track(new THREE.BoxGeometry(8.8, 3.4, 0.18)), woodAccentMat);
  northWall.position.set(23.2, 5.7, -38.45);
  northWall.receiveShadow = true;
  const southWall = new THREE.Mesh(track(new THREE.BoxGeometry(8.8, 3.4, 0.18)), wallMat);
  southWall.position.set(23.2, 5.7, -29.55);
  southWall.receiveShadow = true;
  root.add(backWall, northWall, southWall);

  // Panoramic window mullions (`x = 18.85` facing dusk avenue) + low parapet (`y = 4.0..4.55`)
  const parapet = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.56, 9.0)), mullionMat);
  parapet.position.set(18.85, 4.28, -34.0);
  const headerBeam = new THREE.Mesh(track(new THREE.BoxGeometry(0.26, 0.28, 9.0)), mullionMat);
  headerBeam.position.set(18.85, 7.22, -34.0);
  root.add(parapet, headerBeam);

  for (const mz of [-38.35, -35.65, -32.35, -29.65]) {
    const mullion = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 2.7, 0.16)), mullionMat);
    mullion.position.set(18.85, 5.85, mz);
    root.add(mullion);
  }
  const leftWinPane = new THREE.Mesh(track(new THREE.PlaneGeometry(2.55, 2.55)), glassMat);
  leftWinPane.rotation.y = Math.PI / 2;
  leftWinPane.position.set(18.85, 5.82, -37.0);
  const rightWinPane = new THREE.Mesh(track(new THREE.PlaneGeometry(2.55, 2.55)), glassMat);
  rightWinPane.rotation.y = Math.PI / 2;
  rightWinPane.position.set(18.85, 5.82, -31.0);
  // Center bay (`-35.65 .. -32.35`) subtly glazed on top strip only so camera enters unobstructed
  root.add(leftWinPane, rightWinPane);

  // 2. MODELED 27" WIDESCREEN MONITOR + KEYBOARD (`anchored neatly atop the desk`)
  const monitorGroup = new THREE.Group();
  monitorGroup.position.set(22.02, 4.76, -34.02);
  // Faces +X (toward seated Leonard) angled slightly toward +Z so both Leonard & OTS camera read the screen crystal-clearly
  monitorGroup.rotation.y = Math.PI * 0.54;
  root.add(monitorGroup);

  const standBase = new THREE.Mesh(track(new THREE.BoxGeometry(0.26, 0.02, 0.2)), mullionMat);
  standBase.position.y = 0.01;
  const standNeck = new THREE.Mesh(track(new THREE.BoxGeometry(0.05, 0.24, 0.05)), mullionMat);
  standNeck.position.set(0, 0.13, -0.05);
  const bezel = new THREE.Mesh(track(new THREE.BoxGeometry(0.76, 0.44, 0.032)), mullionMat);
  bezel.position.set(0, 0.38, 0);
  bezel.castShadow = true;

  const screenMesh = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.72, 0.405)),
    track(
      new THREE.MeshBasicMaterial({
        map: screens.monitorTexture,
      })
    )
  );
  screenMesh.position.set(0, 0.38, 0.019);
  monitorGroup.add(standBase, standNeck, bezel, screenMesh);

  const keyboard = new THREE.Mesh(track(new THREE.BoxGeometry(0.38, 0.018, 0.14)), mullionMat);
  keyboard.position.set(22.46, 4.77, -34.0);
  keyboard.rotation.y = Math.PI / 2;
  root.add(keyboard);

  // 3. WARM INTERIOR LIGHTING (`task lamp warm amber + controlled ceiling fill preventing tabletop washout`)
  const deskLampLight = new THREE.PointLight("#ffc88a", 4.2, 6.5, 1.6);
  deskLampLight.position.set(22.25, 5.45, -34.68);
  root.add(deskLampLight);

  const ceilingOfficeLight = new THREE.PointLight("#f2f6ff", 4.6, 12.0, 1.35);
  ceilingOfficeLight.position.set(22.8, 6.9, -33.8);
  root.add(ceilingOfficeLight);

  const monitorGlowLight = new THREE.PointLight("#3b82f6", 1.1, 2.2, 2.0);
  monitorGlowLight.position.set(22.35, 5.15, -34.0);
  root.add(monitorGlowLight);

  let officer: MixamoActorRig | null = null;

  const loadOfficeAsync = async () => {
    const [fDiff, fNor, fRough, fAo] = await Promise.all([
      loadPbrTexture("/story/assets/textures/office_floor_diff.webp", { isColor: true, repeatX: 4, repeatY: 4, maxAnisotropy }),
      loadPbrTexture("/story/assets/textures/office_floor_nor.webp", { repeatX: 4, repeatY: 4, maxAnisotropy }),
      loadPbrTexture("/story/assets/textures/office_floor_rough.webp", { repeatX: 4, repeatY: 4, maxAnisotropy }),
      loadPbrTexture("/story/assets/textures/office_floor_ao.webp", { repeatX: 4, repeatY: 4, maxAnisotropy }),
    ]);

    floorMat.map = fDiff;
    floorMat.normalMap = fNor;
    floorMat.normalScale.set(0.85, 0.85);
    floorMat.roughnessMap = fRough;
    floorMat.aoMap = fAo;
    floorMat.color.set("#ffffff");
    floorMat.needsUpdate = true;

    const [
      deskAsset,
      chairAsset,
      lampAsset,
      cabinetAsset,
      drawerAsset,
      booksAsset,
      binderAsset,
      plantAsset,
      ceilingAsset,
      clockAsset,
      leonardRig,
    ] = await Promise.all([
      loadNormalizedEnvAsset("/story/assets/env/office_desk.glb", { targetHeightMeters: 0.76, maxAnisotropy }),
      loadNormalizedEnvAsset("/story/assets/env/office_chair.glb", { targetHeightMeters: 0.94, maxAnisotropy }),
      loadNormalizedEnvAsset("/story/assets/env/desk_lamp.glb", { targetHeightMeters: 0.46, maxAnisotropy }),
      loadNormalizedEnvAsset("/story/assets/env/wood_cabinet.glb", { targetHeightMeters: 1.52, maxAnisotropy }),
      loadNormalizedEnvAsset("/story/assets/env/drawer_cabinet.glb", { targetHeightMeters: 0.7, maxAnisotropy }),
      loadNormalizedEnvAsset("/story/assets/env/books_set.glb", { targetHeightMeters: 0.28, maxAnisotropy }),
      loadNormalizedEnvAsset("/story/assets/env/binder_notebook.glb", { targetHeightMeters: 0.055, maxAnisotropy }),
      loadNormalizedEnvAsset("/story/assets/env/potted_plant.glb", { targetHeightMeters: 1.38, maxAnisotropy }),
      loadNormalizedEnvAsset("/story/assets/env/ceiling_lamp.glb", { targetHeightMeters: 0.34, maxAnisotropy }),
      loadNormalizedEnvAsset("/story/assets/env/wall_clock.glb", { targetHeightMeters: 0.38, maxAnisotropy }),
      loadMixamoActor("/story/assets/characters/authority_leonard.glb", 1.76),
    ]);

    // Desk rotated cleanly so wide side faces window (-X); tone down bright white laminate hotspot
    deskAsset.group.traverse((obj) => {
      const m = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (m?.color) {
        m.color.multiplyScalar(0.62);
        m.roughness = Math.max(m.roughness ?? 0.6, 0.84);
        m.envMapIntensity = 0.25;
        m.needsUpdate = true;
      }
    });
    deskAsset.group.position.set(origin.x, origin.y, origin.z);
    deskAsset.group.rotation.y = -Math.PI / 2;
    root.add(deskAsset.group);

    chairAsset.group.position.set(origin.x + 0.72, origin.y, origin.z);
    chairAsset.group.rotation.y = -Math.PI / 2;
    root.add(chairAsset.group);

    lampAsset.group.position.set(22.12, 4.76, -34.58);
    lampAsset.group.rotation.y = Math.PI * 0.32;
    root.add(lampAsset.group);

    binderAsset.group.position.set(22.38, 4.76, -34.48);
    binderAsset.group.rotation.y = 0.28;
    root.add(binderAsset.group);

    booksAsset.group.position.set(24.95, 5.52, -37.25);
    root.add(booksAsset.group);

    cabinetAsset.group.position.set(25.1, 4.0, -37.25);
    cabinetAsset.group.rotation.y = 0;
    root.add(cabinetAsset.group);

    drawerAsset.group.position.set(22.45, 4.0, -35.65);
    drawerAsset.group.rotation.y = -Math.PI / 2;
    root.add(drawerAsset.group);

    plantAsset.group.position.set(20.1, 4.0, -37.05);
    root.add(plantAsset.group);

    ceilingAsset.group.position.set(22.8, 7.01, -33.8);
    root.add(ceilingAsset.group);

    clockAsset.group.position.set(25.2, 6.08, -38.34);
    root.add(clockAsset.group);

    await Promise.all([
      leonardRig.loadClip("sitting_idle", "/story/assets/clips/sitting_idle.json"),
      leonardRig.loadClip("typing", "/story/assets/clips/typing.json"),
      leonardRig.loadClip("sitting_talking", "/story/assets/clips/sitting_talking.json"),
      leonardRig.loadClip("head_nod", "/story/assets/clips/head_nod.json"),
    ]);

    // Elevate root +0.24m so seated pelvis aligns cleanly onto armchair cushion & forearms rest atop desktop
    leonardRig.root.position.set(origin.x + 0.74, origin.y + 0.24, origin.z);
    leonardRig.root.rotation.y = -Math.PI / 2;
    root.add(leonardRig.root);
    officer = leonardRig;
  };

  return {
    root,
    monitorAnchorWorldPos,
    get officer() {
      return officer;
    },
    loadOfficeAsync,
    update: (scene04T, interiorActivity, elapsed) => {
      deskLampLight.intensity = 1.6 + interiorActivity * 3.8;
      ceilingOfficeLight.intensity = 2.0 + interiorActivity * 3.8;
      monitorGlowLight.intensity = 0.4 + interiorActivity * 1.1;

      if (officer) {
        const smooth = (e0: number, e1: number, x: number) => {
          const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
          return t * t * (3 - 2 * t);
        };
        const p = Math.max(0, Math.min(1, scene04T));
        const wIdle = 1 - smooth(0.18, 0.42, p);
        const wType = smooth(0.16, 0.38, p) * (1 - smooth(0.62, 0.86, p));
        const wNod = smooth(0.58, 0.85, p);
        const sumW = Math.max(0.001, wIdle + wType + wNod);
        officer.blendWeights(
          {
            sitting_idle: wIdle / sumW,
            typing: wType / sumW,
            head_nod: wNod / sumW,
          },
          {
            sitting_idle: elapsed * 0.7,
            typing: elapsed * 0.85,
            head_nod: smooth(0.58, 1.0, p) * 2.2,
          }
        );
      }
    },
    dispose: () => {
      officer?.dispose();
      disposables.forEach((d) => d.dispose());
    },
  };
}
