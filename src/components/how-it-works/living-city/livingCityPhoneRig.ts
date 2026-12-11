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
 * Natural Minimal Smartphone Hold (`citizen_josh`, 1.80m / 5'11"):
 * Seats the sleek 1:1 smartphone comfortably in Josh's open palm well clear of his jacket cuff,
 * applying gentle bounded deltas ONLY relative to freshly evaluated clip frames (zero cumulative
 * spinning when scrolling stops) and keeping thumb touch minimal along the lower-right CTA.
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

  // Realistic slim smartphone nested cleanly forward of wrist & clear of suit sleeve
  const phoneGroup = new THREE.Group();
  const chassisMat = track(
    new THREE.MeshStandardMaterial({
      color: "#18202c",
      roughness: 0.32,
      metalness: 0.72,
    })
  );
  const bumpMat = track(
    new THREE.MeshStandardMaterial({
      color: "#0b0f17",
      roughness: 0.25,
      metalness: 0.55,
    })
  );
  const screenMat = track(
    new THREE.MeshBasicMaterial({
      map: phoneTexture,
    })
  );

  const chassis = new THREE.Mesh(track(new THREE.BoxGeometry(6.8, 14.2, 0.74)), chassisMat);
  chassis.castShadow = false;
  const display = new THREE.Mesh(track(new THREE.PlaneGeometry(6.3, 13.4)), screenMat);
  display.position.set(0, 0, 0.4);

  const camBump = new THREE.Mesh(track(new THREE.BoxGeometry(2.3, 2.7, 0.2)), bumpMat);
  camBump.position.set(1.55, 4.8, -0.41);

  phoneGroup.add(chassis, display, camBump);

  // Snug, natural palm seating inside curled right hand (well within wrist/palm bounds)
  phoneGroup.position.set(0.08, 8.75, 2.75);
  phoneGroup.rotation.set(0.08, 0.04, -0.02);
  phoneGroup.visible = false;

  if (rightHand) {
    rightHand.add(phoneGroup);
  } else {
    actor.root.add(phoneGroup);
  }

  const screenFillLight = new THREE.PointLight("#9ac8ff", 0, 0.85, 1.0);

  // Relax deep Mixamo texting fist slightly only to fit the chassis cleanly without backward hyperextension
  const palmCradleBones = [
    "righthandindex1",
    "righthandmiddle1",
    "righthandring1",
  ].map(getBone);

  const distalCurlBones = [
    "righthandindex2",
    "righthandindex3",
    "righthandmiddle2",
    "righthandmiddle3",
    "righthandring2",
    "righthandring3",
  ].map(getBone);

  // Natural real-world smartphone documentation reach:
  // extends right upper arm & forearm forward, angles wrist stably toward road hazard
  // while keeping head/neck comfortably angled (not buried into chest).
  const armReachDeltaQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.34, 0.14, 0.06));
  const forearmExtendDeltaQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.18, 0.05, -0.14));
  const handOrientDeltaQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.22, 0.1, 0.08));
  const neckSteadyDeltaQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.14, 0.04, 0));
  const headSteadyDeltaQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.1, 0, 0));

  const gentleCradleQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.04, 0, 0));
  const snugBackGripQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.18, 0, 0));

  const tmpQ = new THREE.Quaternion();
  const phoneWorld = new THREE.Vector3();

  return {
    phoneGroup,
    screenFillLight,
    update: (phoneActiveW, waveStrength, tapProgress = 0, forceVisible = false) => {
      const show = forceVisible || phoneActiveW > 0.14;
      phoneGroup.visible = show;
      void tapProgress;

      const scaleFade = forceVisible ? 1 : smoothstep(0.14, 0.25, phoneActiveW);
      const s = Math.max(0.001, scaleFade);
      phoneGroup.scale.set(s, s, s);

      if (show && phoneActiveW > 0.14) {
        const w = clamp01((phoneActiveW - 0.14) / 0.56);

        // Clean single-frame relative adjustments applied on top of restored pure clip pose
        if (rightArm) {
          tmpQ.copy(rightArm.quaternion).multiply(armReachDeltaQ);
          rightArm.quaternion.slerp(tmpQ, w);
        }
        if (rightForeArm) {
          tmpQ.copy(rightForeArm.quaternion).multiply(forearmExtendDeltaQ);
          rightForeArm.quaternion.slerp(tmpQ, w);
        }
        if (rightHand) {
          tmpQ.copy(rightHand.quaternion).multiply(handOrientDeltaQ);
          rightHand.quaternion.slerp(tmpQ, w);
        }
        if (actor.neckBone) {
          tmpQ.copy(actor.neckBone.quaternion).multiply(neckSteadyDeltaQ);
          actor.neckBone.quaternion.slerp(tmpQ, w);
        }
        if (actor.headBone) {
          tmpQ.copy(actor.headBone.quaternion).multiply(headSteadyDeltaQ);
          actor.headBone.quaternion.slerp(tmpQ, w);
        }

        palmCradleBones.forEach((fb) => {
          if (!fb) return;
          tmpQ.copy(fb.quaternion).multiply(gentleCradleQ);
          fb.quaternion.slerp(tmpQ, w);
        });

        distalCurlBones.forEach((fb) => {
          if (!fb) return;
          tmpQ.copy(fb.quaternion).multiply(snugBackGripQ);
          fb.quaternion.slerp(tmpQ, w);
        });
      }

      phoneGroup.updateWorldMatrix(true, true);
      phoneGroup.getWorldPosition(phoneWorld);
      const yaw = actor.root.rotation.y;
      screenFillLight.position
        .copy(phoneWorld)
        .sub(actor.root.position)
        .add(new THREE.Vector3(-Math.sin(yaw) * 0.14, 0.2, -Math.cos(yaw) * 0.14));
      screenFillLight.intensity = show ? (0.05 + 0.06 * waveStrength) * scaleFade : 0;
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
