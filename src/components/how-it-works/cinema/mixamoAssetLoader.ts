"use client";

import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { clone as cloneSkinnedScene } from "three/examples/jsm/utils/SkeletonUtils.js";

export interface CompactClipTrackData {
  name: string;
  type: "vector" | "quaternion";
  times: number[];
  values: number[];
}

export interface CompactClipPayload {
  name: string;
  duration: number;
  hipDeltaZCm: number;
  tracks: CompactClipTrackData[];
}

export interface NormalizedAssetResult {
  group: THREE.Group;
  size: THREE.Vector3;
}

export interface LoadedMixamoClip {
  clip: THREE.AnimationClip;
  action: THREE.AnimationAction;
  duration: number;
  hipDeltaZCm: number;
  loop: boolean;
}

export interface MixamoActorRig {
  root: THREE.Group;
  model: THREE.Group;
  mixer: THREE.AnimationMixer;
  rightHandBone: THREE.Bone | null;
  headBone: THREE.Bone | null;
  neckBone: THREE.Bone | null;
  heightMeters: number;
  clips: Map<string, LoadedMixamoClip>;
  loadClip: (key: string, jsonUrl: string, opts?: { stripRootMotion?: boolean; loop?: boolean }) => Promise<LoadedMixamoClip>;
  blendWeights: (weights: Record<string, number>, times?: Record<string, number>) => void;
  dispose: () => void;
}

/**
 * Prevents Three.js multi-pass transmission & heavy 86KB `MeshPhysicalMaterial` GLSL shader bloat
 * by downgrading GLTF physical extensions (`transmission`, `ior`, `specular`) into unified fast `MeshStandardMaterial`.
 */
export function sanitizeSinglePassMaterial(
  material: THREE.Material | null | undefined,
  simplifyPbr = false
): THREE.Material | null | undefined {
  if (!material) return material;
  let result: THREE.Material = material;
  const phys = material as THREE.MeshPhysicalMaterial;
  if (phys.isMeshPhysicalMaterial) {
    const isGlass =
      (typeof phys.transmission === "number" && phys.transmission > 0) ||
      Boolean(phys.transparent);
    const stdMat = new THREE.MeshStandardMaterial({
      name: phys.name,
      color: phys.color.clone(),
      emissive: phys.emissive.clone(),
      emissiveIntensity: phys.emissiveIntensity,
      map: phys.map,
      normalMap: phys.normalMap,
      normalScale: phys.normalScale?.clone(),
      roughnessMap: phys.roughnessMap,
      metalnessMap: phys.metalnessMap,
      aoMap: phys.aoMap,
      emissiveMap: phys.emissiveMap,
      alphaMap: phys.alphaMap,
      roughness: isGlass ? Math.max(0.08, phys.roughness ?? 0.14) : phys.roughness,
      metalness: phys.metalness,
      transparent: phys.transparent || (typeof phys.transmission === "number" && phys.transmission > 0),
      opacity:
        typeof phys.transmission === "number" && phys.transmission > 0
          ? Math.min(typeof phys.opacity === "number" ? phys.opacity : 1, 0.36)
          : phys.opacity,
      alphaTest: phys.alphaTest,
      side: phys.side,
    });
    phys.dispose();
    result = stdMat;
  }
  const std = result as THREE.MeshStandardMaterial;
  if (std && simplifyPbr) {
    std.normalMap = null;
    std.roughnessMap = null;
    std.metalnessMap = null;
    std.aoMap = null;
    std.bumpMap = null;
  }
  if (std) {
    std.envMapIntensity = 0;
    std.needsUpdate = true;
  }
  return result;
}

const rawMixamoActorCache = new Map<string, Promise<THREE.Group>>();

let sharedDraco: DRACOLoader | null = null;
let sharedGltfLoader: GLTFLoader | null = null;
let sharedHdrLoader: HDRLoader | null = null;
let sharedTexLoader: THREE.TextureLoader | null = null;

export function getGltfLoader(): GLTFLoader {
  if (!sharedDraco) {
    sharedDraco = new DRACOLoader();
    sharedDraco.setDecoderPath("/story/draco/");
  }
  if (!sharedGltfLoader) {
    sharedGltfLoader = new GLTFLoader();
    sharedGltfLoader.setDRACOLoader(sharedDraco);
  }
  return sharedGltfLoader;
}

const hdrRawCache = new Map<string, Promise<THREE.DataTexture>>();
const pbrTextureCache = new Map<string, Promise<THREE.Texture>>();
const rawClipJsonCache = new Map<string, Promise<CompactClipPayload>>();

export async function loadHdriEnvironment(
  renderer: THREE.WebGLRenderer,
  url: string
): Promise<{ envTexture: THREE.Texture; rawEquirect: THREE.DataTexture; dispose: () => void }> {
  if (!sharedHdrLoader) {
    sharedHdrLoader = new HDRLoader();
  }
  let texPromise = hdrRawCache.get(url);
  if (!texPromise) {
    texPromise = sharedHdrLoader.loadAsync(url).then((tex) => {
      tex.mapping = THREE.EquirectangularReflectionMapping;
      return tex;
    });
    hdrRawCache.set(url, texPromise);
  }
  const tex = await texPromise;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const rt = pmrem.fromEquirectangular(tex);
  pmrem.dispose();

  return {
    envTexture: rt.texture,
    rawEquirect: tex,
    dispose: () => {
      // Only dispose per-renderer WebGL PMREM render target; raw CPU HDR DataTexture remains cached for fast re-entry
      rt.dispose();
    },
  };
}

/**
 * Instant zero-network procedural twilight PMREM cubemap (~25ms vs 2.5s HDR float blur):
 * provides rich cool zenith + warm amber horizon highlights on wet asphalt, skin, and vehicles immediately.
 */
export function createFastCityEnvMap(
  renderer: THREE.WebGLRenderer
): { envTexture: THREE.Texture; dispose: () => void } {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color("#223452");

  const skyMat = new THREE.MeshBasicMaterial({ color: "#4d76ad", side: THREE.BackSide });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(18, 16, 10), skyMat);

  const warmHorizonMat = new THREE.MeshBasicMaterial({ color: "#f6be7e" });
  const warmPanel = new THREE.Mesh(new THREE.PlaneGeometry(14, 5), warmHorizonMat);
  warmPanel.position.set(10, 4, 8);
  warmPanel.lookAt(0, 0, 0);

  const coolFillMat = new THREE.MeshBasicMaterial({ color: "#70a6e0" });
  const coolPanel = new THREE.Mesh(new THREE.PlaneGeometry(16, 6), coolFillMat);
  coolPanel.position.set(-10, 6, -6);
  coolPanel.lookAt(0, 0, 0);

  const groundMat = new THREE.MeshBasicMaterial({ color: "#272d3a" });
  const groundPlane = new THREE.Mesh(new THREE.PlaneGeometry(36, 36), groundMat);
  groundPlane.rotation.x = -Math.PI / 2;
  groundPlane.position.y = -4;

  envScene.add(skyDome, warmPanel, coolPanel, groundPlane);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(envScene, 0.04, 0.1, 40);
  pmrem.dispose();

  skyDome.geometry.dispose();
  skyMat.dispose();
  warmPanel.geometry.dispose();
  warmHorizonMat.dispose();
  coolPanel.geometry.dispose();
  coolFillMat.dispose();
  groundPlane.geometry.dispose();
  groundMat.dispose();

  return {
    envTexture: rt.texture,
    dispose: () => rt.dispose(),
  };
}

export async function loadPbrTexture(
  url: string,
  opts: { isColor?: boolean; repeatX?: number; repeatY?: number; maxAnisotropy?: number } = {}
): Promise<THREE.Texture> {
  if (!sharedTexLoader) {
    sharedTexLoader = new THREE.TextureLoader();
  }
  const key = `${url}|${opts.isColor ? 1 : 0}|${opts.repeatX ?? 1}|${opts.repeatY ?? 1}|${opts.maxAnisotropy ?? 0}`;
  let cached = pbrTextureCache.get(key);
  if (!cached) {
    cached = sharedTexLoader.loadAsync(url).then((tex) => {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.colorSpace = opts.isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      if (opts.repeatX && opts.repeatY) {
        tex.repeat.set(opts.repeatX, opts.repeatY);
      }
      if (opts.maxAnisotropy) {
        tex.anisotropy = opts.maxAnisotropy;
      }
      return tex;
    });
    pbrTextureCache.set(key, cached);
  }
  return await cached;
}

const rawGltfCache = new Map<string, Promise<THREE.Group>>();

async function loadGltfSceneOnce(url: string, skinned = false): Promise<THREE.Group> {
  let p = rawGltfCache.get(url);
  if (!p) {
    p = getGltfLoader()
      .loadAsync(url)
      .then((gltf) => gltf.scene);
    rawGltfCache.set(url, p);
  }
  const src = await p;
  let hasSkinnedMesh = skinned;
  if (!hasSkinnedMesh) {
    src.traverse((obj) => {
      if ((obj as THREE.SkinnedMesh).isSkinnedMesh) hasSkinnedMesh = true;
    });
  }
  return (hasSkinnedMesh ? cloneSkinnedScene(src) : src.clone(true)) as THREE.Group;
}

/**
 * Loads a GLB prop/building/vehicle, clones it cleanly, normalizes its physical stature
 * to `targetHeightMeters` (when specified), grounds bottom `min.y` flush on `y = 0`,
 * and configures shadows and PBR reflections.
 */
export async function loadNormalizedEnvAsset(
  url: string,
  opts: {
    targetHeightMeters?: number;
    targetWidthMeters?: number;
    maxExtentMeters?: number;
    includePattern?: RegExp;
    excludePattern?: RegExp;
    castShadow?: boolean;
    receiveShadow?: boolean;
    envMapIntensity?: number;
    maxAnisotropy?: number;
    simplifyPbr?: boolean;
  } = {}
): Promise<NormalizedAssetResult> {
  const model = await loadGltfSceneOnce(url);

  if (opts.includePattern || opts.excludePattern) {
    model.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      let matchInc = !opts.includePattern;
      let matchExc = false;
      let cur: THREE.Object3D | null = mesh;
      while (cur) {
        if (cur.name) {
          if (opts.includePattern && opts.includePattern.test(cur.name)) matchInc = true;
          if (opts.excludePattern && opts.excludePattern.test(cur.name)) matchExc = true;
        }
        cur = cur.parent;
      }
      mesh.visible = matchInc && !matchExc;
    });
  }

  model.updateMatrixWorld(true);
  const initialBox = new THREE.Box3();
  model.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh.visible) initialBox.expandByObject(mesh);
  });
  if (initialBox.isEmpty()) initialBox.setFromObject(model);

  const initialSize = new THREE.Vector3();
  initialBox.getSize(initialSize);

  let scaleFactor = 1;
  if (opts.targetHeightMeters && initialSize.y > 0.001) {
    scaleFactor = opts.targetHeightMeters / initialSize.y;
  } else if (opts.targetWidthMeters && initialSize.x > 0.001) {
    scaleFactor = opts.targetWidthMeters / initialSize.x;
  }
  if (opts.maxExtentMeters) {
    const maxDim = Math.max(initialSize.x, initialSize.y, initialSize.z);
    if (maxDim * scaleFactor > opts.maxExtentMeters) {
      scaleFactor = opts.maxExtentMeters / maxDim;
    }
  }

  model.scale.multiplyScalar(scaleFactor);
  model.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3();
  model.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh.visible) scaledBox.expandByObject(mesh);
  });
  if (scaledBox.isEmpty()) scaledBox.setFromObject(model);

  const center = new THREE.Vector3();
  scaledBox.getCenter(center);

  model.position.x -= center.x;
  model.position.z -= center.z;
  model.position.y -= scaledBox.min.y;

  const group = new THREE.Group();
  group.add(model);
  group.updateMatrixWorld(true);

  const finalSize = new THREE.Vector3();
  scaledBox.getSize(finalSize);

  const castShadow = opts.castShadow ?? true;
  const receiveShadow = opts.receiveShadow ?? !opts.simplifyPbr;

  model.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.visible) return;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map((m) => {
        const nextMat = sanitizeSinglePassMaterial(m, opts.simplifyPbr) || m;
        const std = nextMat as THREE.MeshStandardMaterial;
        if (std && typeof std.envMapIntensity === "number" && opts.envMapIntensity !== undefined) {
          std.envMapIntensity = opts.envMapIntensity;
        }
        if (opts.maxAnisotropy && std?.map) {
          std.map.anisotropy = opts.maxAnisotropy;
        }
        return nextMat;
      });
    } else if (mesh.material) {
      const nextMat = sanitizeSinglePassMaterial(mesh.material, opts.simplifyPbr) || mesh.material;
      mesh.material = nextMat;
      const std = nextMat as THREE.MeshStandardMaterial;
      if (std && typeof std.envMapIntensity === "number" && opts.envMapIntensity !== undefined) {
        std.envMapIntensity = opts.envMapIntensity;
      }
      if (opts.maxAnisotropy && std?.map) {
        std.map.anisotropy = opts.maxAnisotropy;
      }
    }
  });

  return { group, size: finalSize };
}

/**
 * Loads a realistic rigged Mixamo character (`mixamorig:*` skeleton) and prepares
 * root-motion-synced Mixamo clip loading & smooth skeletal weight blending.
 */
export async function loadMixamoActor(
  url: string,
  targetHeightMeters = 1.66
): Promise<MixamoActorRig> {
  const model = await loadGltfSceneOnce(url, true);
  model.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(model);
  const rawH = Math.max(0.01, box.max.y - box.min.y);
  const normScale = targetHeightMeters / rawH;
  model.scale.multiplyScalar(normScale);
  model.updateMatrixWorld(true);

  const grounded = new THREE.Box3().setFromObject(model);
  model.position.y -= grounded.min.y;

  const root = new THREE.Group();
  root.add(model);

  let rightHandBone: THREE.Bone | null = null;
  let headBone: THREE.Bone | null = null;
  let neckBone: THREE.Bone | null = null;
  let hipsBone: THREE.Bone | null = null;
  const allSkeletonBones: THREE.Bone[] = [];
  const pureClipQuaternions = new Map<THREE.Bone, THREE.Quaternion>();
  const boneLookup = new Map<string, string>();
  const normBoneKey = (s: string) =>
    s.replace(/^mixamorig\d*[:._-]?/i, "").replace(/[^a-z0-9]/gi, "").toLowerCase();

  model.traverse((obj) => {
    // Strip colons/dots/spaces from runtime node names so Three.js PropertyBinding never treats ":" as an object path
    if (obj.name && /[:.\s]/.test(obj.name)) {
      obj.name = obj.name.replace(/[:.\s]/g, "_");
    }
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = false;
      mesh.frustumCulled = false;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const nextMats = mats.map((m) => {
        const nextMat = sanitizeSinglePassMaterial(m) || m;
        const std = nextMat as THREE.MeshStandardMaterial;
        if (std) {
          // Strip plastic-shine baked cloth roughness maps & unnecessary detail maps on eyelashes so shaders unify & compile fast
          if (/eyelash|lash/i.test(std.name || mesh.name || "")) {
            std.normalMap = null;
            std.roughnessMap = null;
            std.bumpMap = null;
            std.aoMap = null;
            mesh.castShadow = false;
          } else if (std.roughnessMap && !/eye|glass|metal|zip|shoe/i.test(std.name)) {
            std.roughnessMap = null;
          }
          std.envMapIntensity = 0.0;
          std.roughness = 0.88;
          std.metalness = 0.0;
          std.needsUpdate = true;
        }
        return nextMat;
      });
      mesh.material = Array.isArray(mesh.material) ? nextMats : nextMats[0];
    }
    if ((obj as THREE.Bone).isBone && obj.name) {
      const bone = obj as THREE.Bone;
      allSkeletonBones.push(bone);
      boneLookup.set(normBoneKey(obj.name), obj.name);
      if (/RightHand$/i.test(obj.name)) rightHandBone = bone;
      if (/Head$/i.test(obj.name)) headBone = bone;
      if (/Neck$/i.test(obj.name)) neckBone = bone;
      if (normBoneKey(obj.name) === "hips") hipsBone = bone;
    }
  });

  // Compensate Mixamo-to-glTF Armature `+90deg X` parent transform & armature height scale on `Hips` tracks
  const hipsParentInvQ = new THREE.Quaternion();
  let hipsHeightScale = 1;
  const foundHips = hipsBone as THREE.Bone | null;
  if (foundHips) {
    if (foundHips.parent) {
      hipsParentInvQ.copy(foundHips.parent.quaternion).invert();
    }
    const restLen = foundHips.position.length();
    if (restLen > 1) {
      hipsHeightScale = restLen / 95.2;
    }
  }

  const mixer = new THREE.AnimationMixer(model);
  const clips = new Map<string, LoadedMixamoClip>();

  const loadClip = async (
    key: string,
    jsonUrl: string,
    opts: { stripRootMotion?: boolean; loop?: boolean } = {}
  ): Promise<LoadedMixamoClip> => {
    const existing = clips.get(key);
    if (existing) return existing;

    let payloadPromise = rawClipJsonCache.get(jsonUrl);
    if (!payloadPromise) {
      payloadPromise = fetch(jsonUrl).then((r) => r.json() as Promise<CompactClipPayload>);
      rawClipJsonCache.set(jsonUrl, payloadPromise);
    }
    const payload = await payloadPromise;
    const keyframes: THREE.KeyframeTrack[] = [];
    const tmpQ = new THREE.Quaternion();
    const tmpV = new THREE.Vector3();

    for (const tr of payload.tracks) {
      const [rawBone, prop] = tr.name.split(".");
      const isHips = normBoneKey(rawBone) === "hips";
      const resolvedBone = boneLookup.get(normBoneKey(rawBone));
      if (!resolvedBone || !prop) continue;
      const cleanTrackName = `${resolvedBone}.${prop}`;

      const vals = [...tr.values];
      if (isHips && tr.type === "vector" && prop === "position") {
        const x0 = vals[0];
        const z0 = vals[2];
        for (let i = 0; i < vals.length; i += 3) {
          const px = opts.stripRootMotion ? 0 : vals[i] - x0;
          const py = vals[i + 1];
          const pz = opts.stripRootMotion ? 0 : vals[i + 2] - z0;
          tmpV.set(px * hipsHeightScale, py * hipsHeightScale, pz * hipsHeightScale);
          tmpV.applyQuaternion(hipsParentInvQ);
          vals[i] = tmpV.x;
          vals[i + 1] = tmpV.y;
          vals[i + 2] = tmpV.z;
        }
      } else if (isHips && tr.type === "quaternion" && prop === "quaternion") {
        for (let i = 0; i < vals.length; i += 4) {
          tmpQ.set(vals[i], vals[i + 1], vals[i + 2], vals[i + 3]).premultiply(hipsParentInvQ);
          vals[i] = tmpQ.x;
          vals[i + 1] = tmpQ.y;
          vals[i + 2] = tmpQ.z;
          vals[i + 3] = tmpQ.w;
        }
      }

      if (tr.type === "quaternion") {
        keyframes.push(new THREE.QuaternionKeyframeTrack(cleanTrackName, tr.times, vals));
      } else {
        keyframes.push(new THREE.VectorKeyframeTrack(cleanTrackName, tr.times, vals));
      }
    }

    const clip = new THREE.AnimationClip(key, payload.duration, keyframes);
    const action = mixer.clipAction(clip);
    action.loop = opts.loop ? THREE.LoopRepeat : THREE.LoopOnce;
    action.clampWhenFinished = true;
    action.paused = true;
    action.play();
    action.setEffectiveWeight(0);

    const record: LoadedMixamoClip = {
      clip,
      action,
      duration: payload.duration,
      hipDeltaZCm: payload.hipDeltaZCm,
      loop: opts.loop ?? true,
    };
    clips.set(key, record);
    return record;
  };

  const blendWeights = (
    weights: Record<string, number>,
    times: Record<string, number> = {}
  ) => {
    // Restore previous pure clip quaternions BEFORE mixer.update(0) so Three.js PropertyMixer
    // cache skips (when clip time holds constant) never leave prior procedural deltas accumulating.
    if (pureClipQuaternions.size > 0) {
      for (const [bone, savedQ] of pureClipQuaternions) {
        bone.quaternion.copy(savedQ);
      }
    }

    for (const [k, rec] of clips.entries()) {
      const w = Math.max(0, Math.min(1, weights[k] ?? 0));
      rec.action.setEffectiveWeight(w);
      if (w > 0.001 && times[k] !== undefined) {
        const dur = Math.max(0.01, rec.duration);
        const t = times[k];
        // Clamp non-looping clips cleanly below duration so final frame never wraps back to t=0
        rec.action.time = rec.loop ? ((t % dur) + dur) % dur : Math.max(0, Math.min(dur - 0.004, t));
      }
    }
    mixer.update(0);

    // Snapshot pure evaluated clip pose for next frame's restoration
    for (const bone of allSkeletonBones) {
      const existing = pureClipQuaternions.get(bone);
      if (existing) {
        existing.copy(bone.quaternion);
      } else {
        pureClipQuaternions.set(bone, bone.quaternion.clone());
      }
    }
  };

  // Prevent dead unused cache warning while allowing clean actor cloning via loadGltfSceneOnce
  void rawMixamoActorCache;

  return {
    root,
    model,
    mixer,
    rightHandBone,
    headBone,
    neckBone,
    heightMeters: targetHeightMeters,
    clips,
    loadClip,
    blendWeights,
    dispose: () => {
      pureClipQuaternions.clear();
      mixer.stopAllAction();
    },
  };
}
