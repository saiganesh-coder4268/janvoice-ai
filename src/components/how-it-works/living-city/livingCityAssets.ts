"use client";

import * as THREE from "three";
import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import { getGltfLoader, MixamoActorRig, sanitizeSinglePassMaterial } from "../cinema/mixamoAssetLoader";

let sharedKtx2: KTX2Loader | null = null;

export function registerKtx2Support(renderer: THREE.WebGLRenderer) {
  if (!sharedKtx2) {
    sharedKtx2 = new KTX2Loader();
    sharedKtx2.setTranscoderPath("/story/basis/");
    sharedKtx2.detectSupport(renderer);
  }
  getGltfLoader().setKTX2Loader(sharedKtx2);
}

export interface PlacementSpec {
  x: number;
  y?: number;
  z: number;
  rotY?: number;
  rotX?: number;
  rotZ?: number;
  scale?: number;
}

const cachedCityGltf = new Map<string, Promise<THREE.Group>>();

export async function loadCityRawModel(url: string): Promise<THREE.Group> {
  let p = cachedCityGltf.get(url);
  if (!p) {
    p = getGltfLoader()
      .loadAsync(url)
      .then((g) => g.scene);
    cachedCityGltf.set(url, p);
  }
  return (await p).clone(true);
}

/**
 * Instantiates any multi-primitive GLB asset cleanly using shared geometries/materials
 * without mutating quantized `Int16` vertex attributes (`applyMatrix4` bug-free).
 */
export async function createInstancedCityBatch(
  url: string,
  targetHeightMeters: number,
  placements: PlacementSpec[],
  maxAnisotropy: number,
  track: <T extends THREE.Object3D | THREE.BufferGeometry | THREE.Material | THREE.Texture>(o: T) => T,
  opts: {
    castShadow?: boolean;
    receiveShadow?: boolean;
    envMapIntensity?: number;
    roughnessScale?: number;
    colorTint?: string;
    emissiveBoost?: string;
    emissiveIntensity?: number;
    preserveRelativeScale?: boolean;
    simplifyPbr?: boolean;
  } = {}
): Promise<{ group: THREE.Group; size: THREE.Vector3 }> {
  const model = await loadCityRawModel(url);
  model.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(model);
  const rawH = Math.max(0.01, rawBox.max.y - rawBox.min.y);
  const uniformScale = opts.preserveRelativeScale ? 1.0 : targetHeightMeters / rawH;

  model.scale.multiplyScalar(uniformScale);
  model.updateMatrixWorld(true);
  const normBox = new THREE.Box3().setFromObject(model);
  const normSize = new THREE.Vector3();
  normBox.getSize(normSize);

  const cx = (normBox.min.x + normBox.max.x) * 0.5;
  const cz = (normBox.min.z + normBox.max.z) * 0.5;
  model.position.set(-cx, -normBox.min.y, -cz);
  model.updateMatrixWorld(true);

  const group = new THREE.Group();
  const meshEntries: Array<{ geo: THREE.BufferGeometry; mat: THREE.Material | THREE.Material[]; localM: THREE.Matrix4 }> = [];

  model.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const processMat = (m: THREE.Material) => {
      const nextMat = sanitizeSinglePassMaterial(m, opts.simplifyPbr) || m;
      const std = nextMat as THREE.MeshStandardMaterial;
      if (!std) return nextMat;
      if (opts.envMapIntensity !== undefined) std.envMapIntensity = opts.envMapIntensity;
      if (opts.roughnessScale !== undefined && std.roughness !== undefined) {
        std.roughness = Math.min(1, Math.max(0.08, std.roughness * opts.roughnessScale));
      }
      if (opts.colorTint && std.color && !/glass|window|water/i.test(std.name || "")) {
        std.color.multiply(new THREE.Color(opts.colorTint));
      }
      if (opts.emissiveBoost && /glass|light|bulb|lamp/i.test(std.name || "")) {
        std.emissive = new THREE.Color(opts.emissiveBoost);
        std.emissiveIntensity = opts.emissiveIntensity ?? 0.6;
      }
      if (std.map) std.map.anisotropy = maxAnisotropy;
      if (std.normalMap) std.normalMap.anisotropy = maxAnisotropy;
      std.needsUpdate = true;
      return nextMat;
    };
    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map(processMat);
    } else if (mesh.material) {
      mesh.material = processMat(mesh.material);
    }

    meshEntries.push({
      geo: mesh.geometry,
      mat: mesh.material,
      localM: mesh.matrixWorld.clone(),
    });
  });

  const baseM = new THREE.Matrix4();
  const rotQ = new THREE.Quaternion();
  const rotE = new THREE.Euler();
  const scaleV = new THREE.Vector3();
  const posV = new THREE.Vector3();
  const combined = new THREE.Matrix4();

  for (const entry of meshEntries) {
    const inst = new THREE.InstancedMesh(entry.geo, entry.mat, placements.length);
    inst.castShadow = Boolean(opts.castShadow);
    inst.receiveShadow = opts.receiveShadow ?? !opts.simplifyPbr;

    placements.forEach((p, idx) => {
      posV.set(p.x, p.y ?? 0, p.z);
      rotE.set(p.rotX ?? 0, p.rotY ?? 0, p.rotZ ?? 0);
      rotQ.setFromEuler(rotE);
      const s = p.scale ?? 1;
      scaleV.set(s, s, s);
      baseM.compose(posV, rotQ, scaleV);
      combined.multiplyMatrices(baseM, entry.localM);
      inst.setMatrixAt(idx, combined);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.matrixAutoUpdate = false;
    inst.updateMatrix();
    group.add(track(inst));
  }

  return { group, size: normSize };
}

/**
 * Refines human Mixamo character PBR materials so skin/hair/eyes/denim respond
 * naturally under coastal twilight & morning lighting without plastic specular glare.
 */
export function tuneHumanRealismMaterials(actor: MixamoActorRig) {
  actor.model.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mats.forEach((m) => {
      sanitizeSinglePassMaterial(m);
      const std = m as THREE.MeshStandardMaterial;
      if (!std) return;
      const n = (std.name || mesh.name || "").toLowerCase();
      if (/hair|lash|brow/.test(n)) {
        mesh.castShadow = false;
        std.roughness = 0.72;
        std.metalness = 0.0;
        std.envMapIntensity = 0.35;
      } else if (/eye|cornea/.test(n)) {
        std.roughness = 0.14;
        std.metalness = 0.0;
        std.envMapIntensity = 0.85;
      } else if (/skin|head|face|body|hand|arm|leg/.test(n)) {
        std.roughness = 0.78;
        std.metalness = 0.0;
        std.envMapIntensity = 0.26;
        if (std.color) {
          std.color.multiply(new THREE.Color("#f7ebe3"));
        }
      } else {
        std.roughness = 0.88;
        std.metalness = 0.0;
        std.envMapIntensity = 0.28;
      }
      std.needsUpdate = true;
    });
  });
}
