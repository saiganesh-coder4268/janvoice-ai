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
  update: (phoneActiveW: number, waveStrength: number, forceVisible?: boolean) => void;
  dispose: () => void;
}

/**
 * Natural Mocap-Aligned Smartphone Prop Rig for The Living City:
 * Relies on real Mixamo `texting_standing.json` upper-body, elbow, neck, and finger mocap
 * rather than synthetic sideways tray IK—guaranteeing relaxed human posture and OTS readability.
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

  const rightHand =
    actor.rightHandBone ||
    Array.from(bones.entries()).find(([k]) => k.endsWith("righthand"))?.[1] ||
    null;

  // Compact ergonomic smartphone (`7.4cm x 15.0cm x 0.8cm` in Mixamo RightHand local cm units)
  const phoneGroup = new THREE.Group();
  const chassisMat = track(
    new THREE.MeshStandardMaterial({
      color: "#1a2230",
      roughness: 0.28,
      metalness: 0.8,
    })
  );
  const bumpMat = track(
    new THREE.MeshStandardMaterial({
      color: "#0e131b",
      roughness: 0.2,
      metalness: 0.65,
    })
  );
  const screenMat = track(
    new THREE.MeshBasicMaterial({
      map: phoneTexture,
    })
  );

  const chassis = new THREE.Mesh(track(new THREE.BoxGeometry(7.4, 15.0, 0.8)), chassisMat);
  chassis.castShadow = false;
  const display = new THREE.Mesh(track(new THREE.PlaneGeometry(6.8, 14.1)), screenMat);
  display.position.set(0, 0, 0.43);

  const camBump = new THREE.Mesh(track(new THREE.BoxGeometry(2.5, 2.9, 0.22)), bumpMat);
  camBump.position.set(1.8, 5.1, -0.45);

  phoneGroup.add(chassis, display, camBump);

  // Align phone +Y (15cm tall) vertically on RightHand palm bed (`y=6.45` keeps chest clear; `z=3.95` seats back shell flush against fingers)
  phoneGroup.position.set(1.25, 6.45, 3.95);
  phoneGroup.rotation.set(-0.78, 0.12, -1.52);
  phoneGroup.visible = false;

  if (rightHand) {
    rightHand.add(phoneGroup);
  } else {
    actor.root.add(phoneGroup);
  }

  const screenFillLight = new THREE.PointLight("#a8d4ff", 0, 0.85, 1.0);
  actor.root.add(screenFillLight);

  // Gentle flat-back palm finger polish so fingers cradle behind back shell without piercing OLED display
  const fingerBones = [
    "righthandindex1", "righthandindex2", "righthandindex3",
    "righthandmiddle1", "righthandmiddle2", "righthandmiddle3",
    "righthandring1", "righthandring2", "righthandring3",
    "righthandpinky1", "righthandpinky2", "righthandpinky3",
  ].map((k) => Array.from(bones.entries()).find(([bn]) => bn.endsWith(k))?.[1] || null);
  const thumbBones = ["righthandthumb1", "righthandthumb2", "righthandthumb3"].map(
    (k) => Array.from(bones.entries()).find(([bn]) => bn.endsWith(k))?.[1] || null
  );
  const leftForeArm =
    Array.from(bones.entries()).find(([bn]) => bn.endsWith("leftforearm"))?.[1] || null;
  const leftRestRelaxQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -0.3));
  const tmpLeftTargetQ = new THREE.Quaternion();
  // Gentle palm cradle behind the phone's back shell (`-0.06` prevents finger over-curl piercing the OLED)
  const backCradleQ0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.06, 0, 0));
  const backCradleQ1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.02, 0, 0));
  const thumbRestQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.12, 0.1, -0.14));
  const phoneWorld = new THREE.Vector3();

  return {
    phoneGroup,
    screenFillLight,
    update: (phoneActiveW, waveStrength, forceVisible = false) => {
      const show = forceVisible || phoneActiveW > 0.35;
      phoneGroup.visible = show;

      const scaleFade = forceVisible ? 1 : smoothstep(0.32, 0.55, phoneActiveW);
      const s = Math.max(0.001, scaleFade);
      phoneGroup.scale.set(s, s, s);

      if (show && phoneActiveW > 0.25) {
        const w = clamp01((phoneActiveW - 0.25) / 0.5);
        fingerBones.forEach((fb, idx) => {
          if (!fb) return;
          fb.quaternion.slerp(idx % 3 === 0 ? backCradleQ0 : backCradleQ1, w * 0.78);
        });
        thumbBones.forEach((tb) => {
          if (!tb) return;
          tb.quaternion.slerp(thumbRestQ, w * 0.72);
        });
        if (leftForeArm) {
          tmpLeftTargetQ.copy(leftForeArm.quaternion).multiply(leftRestRelaxQ);
          leftForeArm.quaternion.slerp(tmpLeftTargetQ, w);
        }
      }

      phoneGroup.updateWorldMatrix(true, true);
      phoneGroup.getWorldPosition(phoneWorld);
      const yaw = actor.root.rotation.y;
      screenFillLight.position
        .copy(phoneWorld)
        .sub(actor.root.position)
        .add(new THREE.Vector3(-Math.sin(yaw) * 0.14, 0.18, -Math.cos(yaw) * 0.14));
      screenFillLight.intensity = show ? (0.08 + 0.1 * waveStrength) * scaleFade : 0;
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
