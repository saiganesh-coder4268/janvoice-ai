"use client";

import * as THREE from "three";
import type { MixamoActorRig } from "./mixamoAssetLoader";

function smoothstep(e0: number, e1: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - e0) / Math.max(0.0001, e1 - e0)));
  return t * t * (3 - 2 * t);
}

/**
 * Computes two-bone analytic IK in world space (`Shoulder -> Elbow -> Wrist`)
 * and blends onto Mixamo skeleton cleanly regardless of glTF armature parent rotations.
 */
function applyTwoBoneIk(
  upperBone: THREE.Bone,
  lowerBone: THREE.Bone,
  handBone: THREE.Bone,
  targetWorldPos: THREE.Vector3,
  poleWorldPos: THREE.Vector3,
  weight: number
) {
  if (weight <= 0.001) return;

  upperBone.updateWorldMatrix(true, true);
  const pUpper = new THREE.Vector3();
  const pLower = new THREE.Vector3();
  const pHand = new THREE.Vector3();
  upperBone.getWorldPosition(pUpper);
  lowerBone.getWorldPosition(pLower);
  handBone.getWorldPosition(pHand);

  const l1 = Math.max(0.05, pUpper.distanceTo(pLower));
  const l2 = Math.max(0.05, pLower.distanceTo(pHand));

  const toTarget = new THREE.Vector3().subVectors(targetWorldPos, pUpper);
  const dist = Math.min(l1 + l2 - 0.006, Math.max(Math.abs(l1 - l2) + 0.015, toTarget.length()));
  const dir = toTarget.clone().normalize();

  // Law of cosines for shoulder angle away from dir toward pole vector
  const cosA = Math.max(-0.999, Math.min(0.999, (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)));
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

  const toPole = new THREE.Vector3().subVectors(poleWorldPos, pUpper);
  // Orthonormalize pole direction perpendicular to target vector
  toPole.addScaledVector(dir, -toPole.dot(dir));
  if (toPole.lengthSq() < 1e-6) toPole.set(1, 0, 0);
  toPole.normalize();

  const desiredElbowWorld = pUpper
    .clone()
    .addScaledVector(dir, l1 * cosA)
    .addScaledVector(toPole, l1 * sinA);

  // Save unblended local quaternions
  const savedUpperQ = upperBone.quaternion.clone();
  const savedLowerQ = lowerBone.quaternion.clone();

  // 1. Align Upper Arm bone vector (pUpper -> pLower) -> (pUpper -> desiredElbowWorld)
  const curUpperDir = new THREE.Vector3().subVectors(pLower, pUpper).normalize();
  const desUpperDir = new THREE.Vector3().subVectors(desiredElbowWorld, pUpper).normalize();
  const worldUpperDelta = new THREE.Quaternion().setFromUnitVectors(curUpperDir, desUpperDir);

  const upperParentQ = new THREE.Quaternion();
  if (upperBone.parent) upperBone.parent.getWorldQuaternion(upperParentQ);
  const upperWorldQ = new THREE.Quaternion();
  upperBone.getWorldQuaternion(upperWorldQ);
  const targetUpperWorldQ = worldUpperDelta.clone().multiply(upperWorldQ);
  const ikUpperLocalQ = upperParentQ.clone().invert().multiply(targetUpperWorldQ);

  upperBone.quaternion.copy(savedUpperQ).slerp(ikUpperLocalQ, weight);
  upperBone.updateWorldMatrix(true, true);

  // 2. Align Forearm bone vector (elbow -> hand) -> (elbow -> targetWorldPos)
  lowerBone.getWorldPosition(pLower);
  handBone.getWorldPosition(pHand);
  const curLowerDir = new THREE.Vector3().subVectors(pHand, pLower).normalize();
  const desLowerDir = new THREE.Vector3().subVectors(targetWorldPos, pLower).normalize();
  const worldLowerDelta = new THREE.Quaternion().setFromUnitVectors(curLowerDir, desLowerDir);

  const lowerParentQ = new THREE.Quaternion();
  if (lowerBone.parent) lowerBone.parent.getWorldQuaternion(lowerParentQ);
  const lowerWorldQ = new THREE.Quaternion();
  lowerBone.getWorldQuaternion(lowerWorldQ);
  const targetLowerWorldQ = worldLowerDelta.clone().multiply(lowerWorldQ);
  const ikLowerLocalQ = lowerParentQ.clone().invert().multiply(targetLowerWorldQ);

  lowerBone.quaternion.copy(savedLowerQ).slerp(ikLowerLocalQ, weight);
  lowerBone.updateWorldMatrix(true, true);
}

export interface HumanoidPhoneRig {
  phoneGroup: THREE.Group;
  phoneScreenMat: THREE.MeshBasicMaterial;
  screenFillLight: THREE.PointLight;
  updatePhoneSequence: (
    seqT: number,
    waveStrength: number,
    elapsed: number,
    options?: {
      pocketPos?: THREE.Vector3;
      holdChestPos?: THREE.Vector3;
      rightPoleLocal?: THREE.Vector3;
      headYawRad?: number;
      tapEnabled?: boolean;
      overrideHoldLookW?: number;
      overridePhoneVisible?: boolean;
    }
  ) => {
    phaseLabel: string;
    phoneVisible: boolean;
    gripWeight: number;
    screenPosWorld: THREE.Vector3;
  };
  dispose: () => void;
}

/**
 * Physical Smartphone Grip & Two-Bone IK Controller for Kate (`citizen_kate.glb`):
 * Attaches an anatomically proportioned aluminum smartphone cleanly inside `mixamorig_RightHand`,
 * curls all five Mixamo fingers cleanly around the chassis without palm clipping,
 * and drives `reach -> grip -> raise -> interact -> lower` seamlessly above live animation clips.
 */
export function attachHumanoidPhoneRig(
  actor: MixamoActorRig,
  phoneTexture: THREE.Texture
): HumanoidPhoneRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  // Lookup key Mixamo bones by stripped name
  const bones = new Map<string, THREE.Bone>();
  actor.model.traverse((o) => {
    if ((o as THREE.Bone).isBone && o.name) {
      bones.set(o.name.replace(/^mixamorig[_:\-.]?/i, "").toLowerCase(), o as THREE.Bone);
    }
  });

  const rightArm = bones.get("rightarm");
  const rightForeArm = bones.get("rightforearm");
  const rightHand = bones.get("righthand");
  const leftArm = bones.get("leftarm");
  const leftForeArm = bones.get("leftforearm");
  const leftHand = bones.get("lefthand");
  const headBone = bones.get("head");
  const neckBone = bones.get("neck");

  const fingerBones = [
    bones.get("righthandindex1"),
    bones.get("righthandindex2"),
    bones.get("righthandindex3"),
    bones.get("righthandmiddle1"),
    bones.get("righthandmiddle2"),
    bones.get("righthandmiddle3"),
    bones.get("righthandring1"),
    bones.get("righthandring2"),
    bones.get("righthandring3"),
    bones.get("righthandpinky1"),
    bones.get("righthandpinky2"),
    bones.get("righthandpinky3"),
  ];
  const thumb1 = bones.get("righthandthumb1");
  const thumb2 = bones.get("righthandthumb2");

  // Physical Smartphone Prop (`Mixamo RightHand space: 1 unit ≈ 1 cm -> 7.5cm wide x 15.1cm tall x 0.85cm thick`)
  const phoneGroup = new THREE.Group();
  const chassisMat = track(
    new THREE.MeshStandardMaterial({
      color: "#1b2432",
      roughness: 0.28,
      metalness: 0.82,
    })
  );
  const cameraIslandMat = track(
    new THREE.MeshStandardMaterial({
      color: "#0e131b",
      roughness: 0.2,
      metalness: 0.65,
    })
  );
  const lensMat = track(
    new THREE.MeshStandardMaterial({
      color: "#070b12",
      roughness: 0.08,
      metalness: 0.9,
    })
  );
  const phoneScreenMat = track(
    new THREE.MeshBasicMaterial({
      map: phoneTexture,
    })
  );

  // Chassis + screen recessed cleanly along palm cradle (`+Z_palm = +1.55cm`, zero palm clipping)
  const chassis = new THREE.Mesh(track(new THREE.BoxGeometry(7.5, 15.1, 0.82)), chassisMat);
  chassis.castShadow = true;

  const displayGlass = new THREE.Mesh(track(new THREE.PlaneGeometry(6.85, 14.2)), phoneScreenMat);
  displayGlass.position.set(0, 0, 0.44);

  const cameraBump = new THREE.Mesh(track(new THREE.BoxGeometry(2.6, 3.0, 0.25)), cameraIslandMat);
  cameraBump.position.set(1.85, 5.2, -0.46);
  const lensA = new THREE.Mesh(track(new THREE.CylinderGeometry(0.45, 0.45, 0.16, 12)), lensMat);
  lensA.rotation.x = Math.PI / 2;
  lensA.position.set(1.85, 5.85, -0.58);
  const lensB = new THREE.Mesh(track(new THREE.CylinderGeometry(0.45, 0.45, 0.16, 12)), lensMat);
  lensB.rotation.x = Math.PI / 2;
  lensB.position.set(1.85, 4.65, -0.58);

  phoneGroup.add(chassis, displayGlass, cameraBump, lensA, lensB);
  // Seated clearly above palm & fingertips (`+Z = +2.92cm`) so curled fingers brace cleanly BEHIND chassis without clipping OLED screen
  phoneGroup.position.set(0.12, 7.5, 2.92);
  phoneGroup.rotation.set(0.02, 0.0, -0.02);
  phoneGroup.visible = false;

  if (rightHand) {
    rightHand.add(phoneGroup);
  } else {
    actor.root.add(phoneGroup);
  }

  const screenFillLight = new THREE.PointLight("#7cc0ff", 0, 1.8, 2.0);
  actor.root.add(screenFillLight);

  // Mixamo anatomical local axes: Right side = -X, Left side = +X, Front = +Z, Up = +Y
  const localTarget = new THREE.Vector3();
  const worldTarget = new THREE.Vector3();
  const localPole = new THREE.Vector3();
  const worldPole = new THREE.Vector3();
  const pocketPos = new THREE.Vector3(-0.22, 0.88, 0.05);
  const liftMidPos = new THREE.Vector3(-0.2, 1.08, 0.25);
  const holdChestPos = new THREE.Vector3(-0.17, 1.24, 0.35);
  const lowerEndPos = new THREE.Vector3(-0.21, 0.87, 0.1);

  const leftIdlePos = new THREE.Vector3(0.22, 0.92, 0.08);
  const leftPoleLocal = new THREE.Vector3(0.36, 1.02, -0.18);
  const rightPoleLocal = new THREE.Vector3(-0.34, 1.06, 0.06);

  const handAimTargetLocal = new THREE.Vector3(-0.24, 1.56, 0.18); // Toward Kate's gaze + Right-OTS camera bisector
  const handWorldPos = new THREE.Vector3();
  const gazeWorldPos = new THREE.Vector3();
  const dummyObj = new THREE.Object3D();
  const handParentQ = new THREE.Quaternion();
  const targetHandLocalQ = new THREE.Quaternion();
  const savedHandQ = new THREE.Quaternion();
  const eulerDelta = new THREE.Quaternion();
  const flatBackQ0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.18, 0, 0));
  const flatBackQ1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.08, 0, 0));
  const thumbRestQ1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.26, -0.22, -0.34));
  const thumbRestQ2 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.22, 0, -0.18));
  const headAxis = new THREE.Vector3(1, 0, 0);
  const rollAxis = new THREE.Vector3(0, 0, 1);
  const screenPosWorld = new THREE.Vector3();

  return {
    phoneGroup,
    phoneScreenMat,
    screenFillLight,
    updatePhoneSequence: (seqT, waveStrength, elapsed, options = {}) => {
      // Normalized timeline stages (`seqT ∈ [0, 1]`):
      // 0.00..0.40: Walk -> Stop -> Notice pothole (hands relaxed)
      // 0.40..0.52: Reach smoothly to right pocket/hip
      // 0.52..0.58: Establish firm 5-finger grip on phone
      // 0.58..0.68: Raise phone cleanly to chest reading position
      // 0.68..0.88: Hold & interact (left hand subtle screen gesture + head gaze)
      // 0.88..1.00: Lower phone naturally back down beside thigh
      const reachW = smoothstep(0.4, 0.49, seqT) * (1 - smoothstep(0.92, 1.0, seqT));
      const phoneVisible = options.overridePhoneVisible ?? seqT >= 0.5;
      const gripW = smoothstep(0.5, 0.56, seqT) * (1 - smoothstep(0.94, 1.0, seqT));
      const liftT = smoothstep(0.56, 0.68, seqT);
      const lowerT = smoothstep(0.87, 0.99, seqT);
      const holdLookW = options.overrideHoldLookW ?? smoothstep(0.58, 0.68, seqT) * (1 - smoothstep(0.87, 0.96, seqT));
      const tapW =
        options.tapEnabled === false ? 0 : smoothstep(0.68, 0.75, seqT) * (1 - smoothstep(0.84, 0.9, seqT));

      let phaseLabel = "Street Approach";
      if (seqT >= 0.24 && seqT < 0.4) phaseLabel = "Stop & Notice";
      else if (seqT >= 0.4 && seqT < 0.52) phaseLabel = "Reach";
      else if (seqT >= 0.52 && seqT < 0.62) phaseLabel = "Grip & Lift";
      else if (seqT >= 0.62 && seqT < 0.88) phaseLabel = "Hold & Interact";
      else if (seqT >= 0.88) phaseLabel = "Lower Phone";

      phoneGroup.visible = phoneVisible;

      const activeHoldPos = options.holdChestPos || holdChestPos;
      // Compute right hand target trajectory in Kate-local coordinates
      if (seqT < 0.56) {
        const u = smoothstep(0.4, 0.52, seqT);
        localTarget.copy(options.pocketPos || pocketPos).lerp(liftMidPos, smoothstep(0.52, 0.56, seqT) * u);
      } else if (seqT < 0.87) {
        const microHover = Math.sin(elapsed * 1.9) * 0.004 * holdLookW;
        localTarget.copy(liftMidPos).lerp(activeHoldPos, liftT);
        localTarget.y += microHover;
      } else {
        localTarget.copy(activeHoldPos).lerp(lowerEndPos, lowerT);
      }

      actor.root.updateWorldMatrix(true, true);

      if (reachW > 0.01 && rightArm && rightForeArm && rightHand) {
        worldTarget.copy(localTarget).applyMatrix4(actor.root.matrixWorld);
        localPole.copy(options.rightPoleLocal || rightPoleLocal);
        worldPole.copy(localPole).applyMatrix4(actor.root.matrixWorld);

        applyTwoBoneIk(rightArm, rightForeArm, rightHand, worldTarget, worldPole, reachW);

        // Aim right hand palm (`+Z` local display) smoothly toward Kate's gaze/camera (`0.68..0.88`)
        if (holdLookW > 0.01 && rightHand.parent) {
          savedHandQ.copy(rightHand.quaternion);
          rightHand.getWorldPosition(handWorldPos);
          gazeWorldPos.copy(handAimTargetLocal).applyMatrix4(actor.root.matrixWorld);

          // Three.js lookAt aligns +Z_palm (the phone glass!) directly toward gazeWorldPos & +Y along forearm/up
          dummyObj.position.copy(handWorldPos);
          dummyObj.up.set(0, 1, 0);
          dummyObj.lookAt(gazeWorldPos);
          // Subtle anatomical ergonomic forearm-to-hand roll (`no backward hyperextension!`)
          eulerDelta.setFromAxisAngle(rollAxis, 0.24);
          dummyObj.quaternion.multiply(eulerDelta);

          rightHand.parent.getWorldQuaternion(handParentQ);
          targetHandLocalQ.copy(handParentQ).invert().multiply(dummyObj.quaternion);
          rightHand.quaternion.copy(savedHandQ).slerp(targetHandLocalQ, holdLookW);
          rightHand.updateWorldMatrix(true, true);
        }
      }

      // SLERP every finger joint smoothly toward a clean flat-back cradle behind chassis (`phone sits cleanly at Z=+2.92cm`)
      // Overriding base-clip curl ensures fingertips support the back aluminum housing and NEVER clip through the OLED face.
      if (gripW > 0.01) {
        fingerBones.forEach((fb, idx) => {
          if (!fb) return;
          const joint = idx % 3;
          fb.quaternion.slerp(joint === 0 ? flatBackQ0 : flatBackQ1, gripW);
        });
        if (thumb1) {
          thumb1.quaternion.slerp(thumbRestQ1, gripW);
        }
        if (thumb2) {
          thumb2.quaternion.slerp(thumbRestQ2, gripW);
        }
      }

      // Gentle Left-Hand Screen Interaction tucked neatly under lower chin (`clear of sidewalk props`) during `0.68..0.86`
      if (tapW > 0.01 && leftArm && leftForeArm && leftHand) {
        const tapOsc = Math.sin(elapsed * 4.2) * 0.008;
        localTarget
          .copy(leftIdlePos)
          .lerp(new THREE.Vector3(-0.02, 1.13, 0.31), tapW)
          .add(new THREE.Vector3(0, tapOsc, tapOsc * 0.5));
        worldTarget.copy(localTarget).applyMatrix4(actor.root.matrixWorld);
        worldPole.copy(leftPoleLocal).applyMatrix4(actor.root.matrixWorld);
        applyTwoBoneIk(leftArm, leftForeArm, leftHand, worldTarget, worldPole, tapW * 0.8);
      }

      // Subtle downward + slight inward head & neck gaze onto phone display while reading
      if (holdLookW > 0.01) {
        if (neckBone) {
          eulerDelta.setFromAxisAngle(headAxis, 0.14 * holdLookW);
          neckBone.quaternion.multiply(eulerDelta);
        }
        if (headBone) {
          const headY = options.headYawRad ?? -0.22;
          eulerDelta.setFromEuler(new THREE.Euler(0.22 * holdLookW, headY * holdLookW, 0));
          headBone.quaternion.multiply(eulerDelta);
        }
      }

      phoneGroup.updateWorldMatrix(true, true);
      phoneGroup.getWorldPosition(screenPosWorld);
      screenFillLight.position.copy(screenPosWorld).sub(actor.root.position).add(new THREE.Vector3(0, 0.08, 0.06));
      screenFillLight.intensity = phoneVisible ? 0.55 + 0.55 * holdLookW * waveStrength : 0;

      return {
        phaseLabel,
        phoneVisible,
        gripWeight: gripW,
        screenPosWorld: screenPosWorld.clone(),
      };
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
