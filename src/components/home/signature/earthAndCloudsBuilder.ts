import * as THREE from "three";
import { EarthAndStreetTextures } from "./earthAndStreetTextures";
import { mulberry32 } from "./wasteGeometries";

export interface EarthAndCloudsRig {
  earthGroup: THREE.Group;
  earthSpinGroup: THREE.Group;
  haloMesh: THREE.Mesh;
  cloudLayerMesh: THREE.Mesh;
  clouds: Array<{
    group: THREE.Group;
    puffs: Array<{ mesh: THREE.Mesh; basePos: THREE.Vector3; baseScale: number; phase: number }>;
    sprites: Array<{ sprite: THREE.Sprite; baseScale: number; phase: number; baseOpacity: number }>;
    materials: THREE.MeshStandardMaterial[];
  }>;
  dissolvePoints: THREE.Points;
  setEarthProgress: (appear: number, dissolve: number, elapsed: number, rotYawOffset: number) => void;
  setCloudsProgress: (
    arriveProgress: number,
    travelProgress: number,
    dissolveProgress: number,
    elapsed: number
  ) => void;
  dispose: () => void;
}

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function buildSoftCloudCluster(seed: number, puffTex: THREE.CanvasTexture) {
  const rand = mulberry32(seed);
  const group = new THREE.Group();
  const puffs: Array<{ mesh: THREE.Mesh; basePos: THREE.Vector3; baseScale: number; phase: number }> = [];
  const sprites: Array<{ sprite: THREE.Sprite; baseScale: number; phase: number; baseOpacity: number }> = [];
  const materials: THREE.MeshStandardMaterial[] = [];
  const spriteMaterials: THREE.SpriteMaterial[] = [];

  // Subtle translucent inner 3D lit cloud puffs
  const geo = new THREE.SphereGeometry(0.16, 12, 8);
  const count = 6;
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1) - 0.5;
    const mat = new THREE.MeshStandardMaterial({
      color: "#edf3f9",
      roughness: 0.96,
      metalness: 0.0,
      emissive: "#b8cbe0",
      emissiveIntensity: 0.24,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    const basePos = new THREE.Vector3(
      t * 0.84 + (rand() - 0.5) * 0.1,
      Math.cos(t * Math.PI) * 0.08 + (rand() - 0.5) * 0.04,
      (rand() - 0.5) * 0.1
    );
    const baseScale = (0.68 + Math.cos(t * Math.PI) * 0.52) * (0.85 + rand() * 0.22);
    mesh.position.copy(basePos);
    mesh.scale.set(baseScale * 1.4, baseScale * 0.62, baseScale * 0.78);
    group.add(mesh);

    materials.push(mat);
    puffs.push({ mesh, basePos, baseScale, phase: rand() * Math.PI * 2 });
  }

  // Feathered soft atmospheric cloud-vapor sprites wrapping the sculpted puffs evenly without heavy center smog
  const spriteCount = 6;
  for (let i = 0; i < spriteCount; i++) {
    const t = i / (spriteCount - 1) - 0.5;
    const sMat = new THREE.SpriteMaterial({
      map: puffTex,
      color: i % 3 === 0 ? "#dfe9f4" : "#f8fbff",
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(sMat);
    const sScale = (0.52 + Math.cos(t * Math.PI) * 0.36) * (0.88 + rand() * 0.22);
    sprite.position.set(
      t * 0.95 + (rand() - 0.5) * 0.12,
      Math.cos(t * Math.PI) * 0.06 + (rand() - 0.5) * 0.06,
      0.05 + (rand() - 0.5) * 0.08
    );
    sprite.scale.set(sScale * 1.48, sScale * 0.68, 1);
    group.add(sprite);

    spriteMaterials.push(sMat);
    sprites.push({
      sprite,
      baseScale: sScale,
      phase: rand() * Math.PI * 2,
      baseOpacity: 0.3 + rand() * 0.14,
    });
  }

  return { group, puffs, sprites, materials, spriteMaterials, sharedGeo: geo };
}

export function createEarthAndCloudsRig(textures: EarthAndStreetTextures): EarthAndCloudsRig {
  const disposables: Array<{ dispose: () => void }> = [];

  const earthGroup = new THREE.Group();
  earthGroup.position.set(0, 1.78, 0);
  // Natural axial Earth obliquity (~23.4 deg)
  earthGroup.rotation.z = THREE.MathUtils.degToRad(21);

  const earthSpinGroup = new THREE.Group();
  earthGroup.add(earthSpinGroup);

  const globeGeo = new THREE.SphereGeometry(1.18, 44, 30);
  const globeMat = new THREE.MeshStandardMaterial({
    map: textures.earthColorMap,
    roughnessMap: textures.earthRoughnessMap,
    bumpMap: textures.earthBumpMap,
    bumpScale: 0.042,
    roughness: 0.92,
    metalness: 0.05,
    envMapIntensity: 1.35,
    transparent: true,
    opacity: 0,
  });
  const globeMesh = new THREE.Mesh(globeGeo, globeMat);
  globeMesh.castShadow = false;
  globeMesh.receiveShadow = false;
  earthSpinGroup.add(globeMesh);
  disposables.push(globeGeo, globeMat);

  // Faint atmospheric cloud-veil shell rotating gently ahead of continents
  const cloudShellGeo = new THREE.SphereGeometry(1.208, 32, 22);
  const cloudShellMat = new THREE.MeshStandardMaterial({
    map: textures.earthHaloCloudsMap,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    roughness: 1.0,
  });
  const cloudLayerMesh = new THREE.Mesh(cloudShellGeo, cloudShellMat);
  earthSpinGroup.add(cloudLayerMesh);
  disposables.push(cloudShellGeo, cloudShellMat);

  // Subtle Fresnel Optical Atmospheric Rim Halo (zero artificial neon)
  const haloGeo = new THREE.SphereGeometry(1.26, 32, 22);
  const haloMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uOpacity: { value: 0 },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewPos = -mvPos.xyz;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        float edgeDepth = clamp(dot(normalize(vNormal), normalize(vViewPos)), 0.0, 1.0);
        float outerFade = smoothstep(0.0, 0.56, edgeDepth);
        float rim = pow(outerFade, 2.4);
        gl_FragColor = vec4(0.45, 0.72, 0.96, rim * 0.34 * uOpacity);
      }
    `,
  });
  const haloMesh = new THREE.Mesh(haloGeo, haloMat);
  earthGroup.add(haloMesh);
  disposables.push(haloGeo, haloMat);

  // Two sculpted soft clouds gliding inward from left & right sides to cover Earth evenly
  const c1 = buildSoftCloudCluster(101, textures.cloudPuffSprite);
  const c2 = buildSoftCloudCluster(202, textures.cloudPuffSprite);
  disposables.push(
    c1.sharedGeo,
    c2.sharedGeo,
    ...c1.materials,
    ...c2.materials,
    ...c1.spriteMaterials,
    ...c2.spriteMaterials
  );

  // Reorganization mist specks sampled on spherical shells for Stage 5 dissolve into central quote
  const rand = mulberry32(990);
  const pCount = 200;
  const pInit = new Float32Array(pCount * 3);
  const pTarget = new Float32Array(pCount * 3);
  const pLive = new Float32Array(pCount * 3);

  for (let i = 0; i < pCount; i++) {
    const u = rand();
    const v = rand();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const rad = 0.85 + rand() * 0.55;
    pInit[i * 3] = Math.sin(phi) * Math.cos(theta) * rad;
    pInit[i * 3 + 1] = Math.cos(phi) * rad;
    pInit[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * rad;

    // Gentle widening dispersion forming a serene horizontal ribbon where the quote rises
    pTarget[i * 3] = (rand() - 0.5) * 7.6;
    pTarget[i * 3 + 1] = (rand() - 0.5) * 2.2 + 0.15;
    pTarget[i * 3 + 2] = (rand() - 0.5) * 2.5 - 0.6;
  }

  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute("position", new THREE.BufferAttribute(pLive, 3));
  const pMat = new THREE.PointsMaterial({
    size: 0.055,
    map: textures.softMistSprite,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const dissolvePoints = new THREE.Points(pGeo, pMat);
  dissolvePoints.position.set(0, 1.78, 0);
  disposables.push(pGeo, pMat);

  return {
    earthGroup,
    earthSpinGroup,
    haloMesh,
    cloudLayerMesh,
    clouds: [
      { group: c1.group, puffs: c1.puffs, sprites: c1.sprites, materials: c1.materials },
      { group: c2.group, puffs: c2.puffs, sprites: c2.sprites, materials: c2.materials },
    ],
    dissolvePoints,
    setEarthProgress: (appear: number, dissolve: number, elapsed: number, rotYawOffset: number) => {
      const a = clamp01(appear);
      const d = clamp01(dissolve);
      const op = a * (1 - d);

      earthGroup.visible = op > 0.01;
      const scale = lerp(0.95, 1.0, a) * (1 - d * 0.1);
      earthGroup.scale.setScalar(Math.max(0.01, scale));

      // Calm poised planetary spin (continents centered & sweeping gracefully)
      earthSpinGroup.rotation.y = -2.35 + rotYawOffset * 0.42 + elapsed * 0.045;
      earthGroup.rotation.x = Math.sin(rotYawOffset * 0.5 + elapsed * 0.1) * 0.11;
      cloudLayerMesh.rotation.y = elapsed * 0.025;

      globeMat.opacity = op;
      globeMat.depthWrite = op > 0.55;
      cloudShellMat.opacity = op * 0.55;
      haloMat.uniforms.uOpacity.value = op;

      // Stage 5 gentle particle dissolve out of the sphere surface
      const mistOpacity = d < 0.05 ? 0 : Math.sin(d * Math.PI) * 0.82;
      dissolvePoints.visible = mistOpacity > 0.01;
      if (dissolvePoints.visible) {
        pMat.opacity = mistOpacity;
        const pos = pGeo.attributes.position as THREE.BufferAttribute;
        const arr = pos.array as Float32Array;
        const easeD = d * d * (3 - 2 * d);
        for (let i = 0; i < pCount; i++) {
          const ix = i * 3;
          arr[ix] = lerp(pInit[ix], pTarget[ix], easeD) + Math.sin(elapsed * 0.6 + i) * 0.05 * d;
          arr[ix + 1] = lerp(pInit[ix + 1], pTarget[ix + 1], easeD) + Math.cos(elapsed * 0.5 + i) * 0.04 * d;
          arr[ix + 2] = lerp(pInit[ix + 2], pTarget[ix + 2], easeD);
        }
        pos.needsUpdate = true;
      }
    },
    setCloudsProgress: (
      arriveProgress: number,
      travelProgress: number,
      dissolveProgress: number,
      elapsed: number
    ) => {
      const arrive = clamp01(arriveProgress);
      const travel = clamp01(travelProgress);
      const dissolve = clamp01(dissolveProgress);
      const opBase = arrive * (1 - dissolve);
      const cloudsArr = [c1, c2];

      cloudsArr.forEach((cloud, idx) => {
        cloud.group.visible = opBase > 0.01;
        if (!cloud.group.visible) return;

        // Left cloud approaches from -4.5 -> glides over upper-left/mid Earth leaving continents & ocean clear in middle
        // Right cloud approaches from +4.5 -> glides over lower-right/mid Earth equally balancing left & right coverage
        const sideSign = idx === 0 ? -1 : 1;
        const enterX = lerp(sideSign * 4.5, sideSign * 0.62, arrive);
        const sweepX = enterX - sideSign * lerp(0, 0.54, travel) + sideSign * dissolve * 1.45;
        const yOff =
          idx === 0
            ? lerp(0.54, 0.44, arrive) - travel * 0.06 + dissolve * 0.34
            : lerp(-0.5, -0.4, arrive) + travel * 0.05 - dissolve * 0.34;
        const curveZ = lerp(0.7, 1.38, arrive) + Math.cos(sweepX * 1.1) * 0.12;

        cloud.group.position.set(
          sweepX,
          1.78 + yOff + Math.sin(elapsed * 0.55 + idx * 2.1) * 0.025,
          curveZ
        );
        cloud.group.scale.setScalar(lerp(0.84, 1.02, travel) * (1 + dissolve * 0.2));
        cloud.group.rotation.y = -sweepX * 0.2;

        cloud.materials.forEach((mat) => {
          mat.opacity = opBase * 0.36;
        });

        cloud.sprites.forEach((sp) => {
          sp.sprite.material.opacity = opBase * sp.baseOpacity;
          const breathe = 1 + Math.sin(elapsed * 0.6 + sp.phase) * 0.04;
          sp.sprite.scale.set(
            sp.baseScale * 1.48 * breathe,
            sp.baseScale * 0.68 * breathe,
            1
          );
        });

        cloud.puffs.forEach((pf) => {
          const breathe = 1 + Math.sin(elapsed * 0.65 + pf.phase) * 0.04;
          pf.mesh.scale.set(
            pf.baseScale * 1.4 * breathe,
            pf.baseScale * 0.62 * breathe,
            pf.baseScale * 0.78 * breathe
          );
        });
      });
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
