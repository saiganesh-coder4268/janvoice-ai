"use client";

import * as THREE from "three";
import { MixamoActorRig } from "../cinema/mixamoAssetLoader";

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(e0: number, e1: number, x: number) {
  const t = clamp01((x - e0) / Math.max(0.0001, e1 - e0));
  return t * t * (3 - 2 * t);
}

export interface LivingCityPhoneRig {
  phoneGroup: THREE.Group;
  screenFillLight: THREE.PointLight;
  update: (phoneActiveW: number, waveStrength: number, tapProgress?: number, forceVisible?: boolean) => void;
  dispose: () => void;
}

/**
 * Natural Supinated OTS Smartphone Rig (`citizen_josh`, 1.80m / 5'11"):
 * Gently raises & supinates Josh's right arm/forearm out from Mixamo `male_texting.json` so
 * his 4 fingers wrap snugly behind the phone back shell, his thumb presses `"Submit Report"`,
 * and both his live phone screen and the pothole ahead read cleanly from Over-Right-Shoulder.
 */
export function attachLivingCityPhoneRig(
  actor: MixamoActorRig,
  phoneTexture: THREE.Texture
): LivingCityPhoneRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  const bones = new Map<string, THREE.Bone>();
  actor.model.traverse((obj) => {
    if ((obj as THREE.Bone).isBone && obj.name) {
      bones.set(obj.name.toLowerCase(), obj as THREE.Bone);
    }
  });

  const getBone = (suffix: string) =>
    Array.from(bones.entries()).find(([bn]) => bn.endsWith(suffix))?.[1] || null;

  const rightArm = getBone("rightarm");
  const rightForeArm = getBone("rightforearm");
  const rightHand = actor.rightHandBone || getBone("righthand");

  // Realistic slim smartphone (`7.0cm x 14.6cm x 0.78cm`) nested flush inside palm bed
  const phoneGroup = new THREE.Group();
  const chassisMat = track(
    new THREE.MeshStandardMaterial({
      color: "#18202c",
      roughness: 0.3,
      metalness: 0.75,
    })
  );
  const bumpMat = track(
    new THREE.MeshStandardMaterial({
      color: "#0b0f17",
      roughness: 0.22,
      metalness: 0.6,
    })
  );
  const screenMat = track(
    new THREE.MeshBasicMaterial({
      map: phoneTexture,
    })
  );

  const chassis = new THREE.Mesh(track(new THREE.BoxGeometry(7.0, 14.6, 0.78)), chassisMat);
  chassis.castShadow = false;
  const display = new THREE.Mesh(track(new THREE.PlaneGeometry(6.5, 13.8)), screenMat);
  display.position.set(0, 0, 0.42);

  const camBump = new THREE.Mesh(track(new THREE.BoxGeometry(2.4, 2.8, 0.2)), bumpMat);
  camBump.position.set(1.65, 5.0, -0.44);

  phoneGroup.add(chassis, display, camBump);

  // Verified flush seating (`y = 6.5` keeps wrist cuff clear; `z = +3.25` avoids fingertip glass pierce)
  phoneGroup.position.set(0.2, 6.5, 3.25);
  phoneGroup.rotation.set(0.28, 0.05, 0.0);
  phoneGroup.visible = false;

  if (rightHand) {
    rightHand.add(phoneGroup);
  } else {
    actor.root.add(phoneGroup);
  }

  // Omit extra scene PointLight so PBR shader light count stays minimal & fast-compiling
  const screenFillLight = new THREE.PointLight("#9ac8ff", 0, 0.85, 1.0);

  const midDistalBones = [
    "righthandindex2", "righthandindex3",
    "righthandmiddle2", "righthandmiddle3",
    "righthandring2", "righthandring3",
    "righthandpinky2", "righthandpinky3",
  ].map(getBone);

  const thumb1 = getBone("righthandthumb1");
  const thumb2 = getBone("righthandthumb2");
  const thumb3 = getBone("righthandthumb3");

  // Verified Test 1 OTS natural human hold: relaxed elbow low, chest-forward arm, supinated forearm toward face & OTS lens
  const armReachDeltaQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.45, -0.08, -0.08));
  const forearmSupinateDeltaQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.46, -0.15));
  const handOrientDeltaQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.25, 0.25, 0));
  const backRailDeltaQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.62, 0, 0));

  // Real thumb tap motion onto `"Submit Report"` near bottom-right of screen
  const thumbTap1Q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.18, -0.24, 0.24));
  const thumbTap2Q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.12, -0.12, 0.14));

  const tmpQ = new THREE.Quaternion();
  const phoneWorld = new THREE.Vector3();

  return {
    phoneGroup,
    screenFillLight,
    update: (phoneActiveW, waveStrength, tapProgress = 0, forceVisible = false) => {
      const show = forceVisible || phoneActiveW > 0.14;
      phoneGroup.visible = show;

      // Full 1:1 physical smartphone once lifted out of jacket pocket (`avoid balloon-inflating in open palm`)
      const scaleFade = forceVisible ? 1 : smoothstep(0.12, 0.24, phoneActiveW);
      const s = Math.max(0.001, scaleFade);
      phoneGroup.scale.set(s, s, s);

      if (show && phoneActiveW > 0.12) {
        const w = clamp01((phoneActiveW - 0.14) / 0.56);

        if (rightArm) {
          tmpQ.copy(rightArm.quaternion).multiply(armReachDeltaQ);
          rightArm.quaternion.slerp(tmpQ, w);
        }
        if (rightForeArm) {
          tmpQ.copy(rightForeArm.quaternion).multiply(forearmSupinateDeltaQ);
          rightForeArm.quaternion.slerp(tmpQ, w);
        }
        if (rightHand) {
          tmpQ.copy(rightHand.quaternion).multiply(handOrientDeltaQ);
          rightHand.quaternion.slerp(tmpQ, w);
        }

        midDistalBones.forEach((fb) => {
          if (!fb) return;
          tmpQ.copy(fb.quaternion).multiply(backRailDeltaQ);
          fb.quaternion.slerp(tmpQ, w);
        });

        const pressPulse =
          tapProgress <= 0 ? 0 : Math.sin(clamp01((tapProgress - 0.08) / 0.58) * Math.PI);

        if (thumb1 && pressPulse > 0.01) {
          tmpQ.copy(thumb1.quaternion).multiply(thumbTap1Q);
          thumb1.quaternion.slerp(tmpQ, w * pressPulse * 0.9);
        }
        if (thumb2 && pressPulse > 0.01) {
          tmpQ.copy(thumb2.quaternion).multiply(thumbTap2Q);
          thumb2.quaternion.slerp(tmpQ, w * pressPulse * 0.85);
        }
        if (thumb3 && pressPulse > 0.01) {
          tmpQ.copy(thumb3.quaternion).multiply(thumbTap2Q);
          thumb3.quaternion.slerp(tmpQ, w * pressPulse * 0.55);
        }
      }

      phoneGroup.updateWorldMatrix(true, true);
      phoneGroup.getWorldPosition(phoneWorld);
      const yaw = actor.root.rotation.y;
      screenFillLight.position
        .copy(phoneWorld)
        .sub(actor.root.position)
        .add(new THREE.Vector3(-Math.sin(yaw) * 0.14, 0.2, -Math.cos(yaw) * 0.14));
      screenFillLight.intensity = show ? (0.06 + 0.08 * waveStrength) * scaleFade : 0;
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
