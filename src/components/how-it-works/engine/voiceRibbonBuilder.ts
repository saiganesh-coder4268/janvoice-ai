import * as THREE from "three";

export interface VoiceRibbonRig {
  mesh: THREE.Mesh;
  update: (progress: number, elapsed: number) => void;
  dispose: () => void;
}

/**
 * Continuous stylized 3D Voice Ribbon weaving across ALL 9 chapters:
 * - Ch 01: gentle signal from the flooded puddle toward citizen
 * - Ch 02: emerges right out of the smartphone mic as undulating Telugu acoustic strip
 * - Ch 03: arcs over Visakhapatnam rooftops & lines into Floor 2 civic window
 * - Ch 04: flows onto the oak drafting table alongside 3D structured tags
 * - Ch 05: rises vertically into the highlighted Ward 2 priority bar
 * - Ch 06: threads directly across desk onto the active /mp console row
 * - Ch 07: glides outside as a continuous street-repair progress line beside the roller
 * - Ch 08-09: settles downstream along clean morning asphalt toward the coastal horizon
 */
export function createVoiceRibbonSystem(): VoiceRibbonRig {
  const waypoints = [
    new THREE.Vector3(-0.35, 0.09, 1.35),   // Ch 01 Puddle sonar origin
    new THREE.Vector3(-1.12, 1.34, 2.28),   // Ch 02 Citizen raised smartphone mic
    new THREE.Vector3(0.05, 2.35, 1.15),    // Ch 03 Rising over avenue
    new THREE.Vector3(1.85, 3.68, -0.55),   // Ch 03 Clearing rooftop & cables
    new THREE.Vector3(3.38, 3.44, -1.85),   // Ch 03 Entering Floor 2 window gallery
    new THREE.Vector3(4.18, 3.35, -1.78),   // Ch 04 Drafting table structured tags
    new THREE.Vector3(4.56, 3.88, -1.96),   // Ch 05 Ward 2 bar vertical beacon height
    new THREE.Vector3(4.82, 3.55, -2.18),   // Ch 06 Meera's /mp screen console row
    new THREE.Vector3(2.9, 2.85, -1.1),     // Transition back outside street
    new THREE.Vector3(0.42, 0.65, 0.95),    // Ch 07 Dropping into repair shoulder
    new THREE.Vector3(-0.18, 0.14, 1.75),   // Ch 07 Tracing graded repair strip
    new THREE.Vector3(0.0, 0.14, -1.2),     // Ch 08 Transition along lane stripe
    new THREE.Vector3(0.0, 0.14, -9.5),     // Ch 09 Settling down sunlit coastal avenue
    new THREE.Vector3(0.0, 0.16, -21.0),    // Ch 09 Horizon continuation toward Bay of Bengal
  ];

  const curve = new THREE.CatmullRomCurve3(waypoints, false, "catmullrom", 0.45);
  const SEGMENTS = 360;
  const HALF_WIDTH = 0.048;

  const positions = new Float32Array((SEGMENTS + 1) * 2 * 3);
  const uvs = new Float32Array((SEGMENTS + 1) * 2 * 2);
  const indices: number[] = [];

  const up = new THREE.Vector3(0, 1, 0);
  const sideFallback = new THREE.Vector3(1, 0, 0);
  const tangent = new THREE.Vector3();
  const binormal = new THREE.Vector3();

  for (let i = 0; i <= SEGMENTS; i++) {
    const t = i / SEGMENTS;
    const p = curve.getPointAt(t);
    curve.getTangentAt(t, tangent).normalize();

    binormal.crossVectors(tangent, up);
    if (binormal.lengthSq() < 0.001) {
      binormal.crossVectors(tangent, sideFallback);
    }
    binormal.normalize();

    // Subtle upward tilt so ribbon remains visible from both horizontal & elevated cameras
    const lx = p.x - binormal.x * HALF_WIDTH;
    const ly = p.y + 0.015 - binormal.y * HALF_WIDTH;
    const lz = p.z - binormal.z * HALF_WIDTH;

    const rx = p.x + binormal.x * HALF_WIDTH;
    const ry = p.y - 0.015 + binormal.y * HALF_WIDTH;
    const rz = p.z + binormal.z * HALF_WIDTH;

    const base = i * 6;
    positions[base] = lx;
    positions[base + 1] = ly;
    positions[base + 2] = lz;
    positions[base + 3] = rx;
    positions[base + 4] = ry;
    positions[base + 5] = rz;

    const uBase = i * 4;
    uvs[uBase] = t;
    uvs[uBase + 1] = 0;
    uvs[uBase + 2] = t;
    uvs[uBase + 3] = 1;

    if (i < SEGMENTS) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uProgress: { value: 0 },
      uTime: { value: 0 },
    },
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float uProgress;
      uniform float uTime;
      varying vec2 vUv;

      void main() {
        vUv = uv;
        vec3 pos = position;
        float waveAmp = mix(0.036, 0.01, smoothstep(0.55, 0.9, uv.x));
        float distFromHead = abs(uv.x - clamp(uProgress * 0.92 + 0.04, 0.04, 0.98));
        float activePulse = smoothstep(0.18, 0.0, distFromHead);
        float harmonic = sin(uv.x * 84.0 - uTime * 5.2) * (0.01 + waveAmp * activePulse);
        pos.y += harmonic;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uProgress;
      uniform float uTime;
      varying vec2 vUv;

      void main() {
        float head = clamp(uProgress * 0.92 + 0.04, 0.04, 0.99);
        float trailMask = smoothstep(head + 0.04, head - 0.01, vUv.x);
        float windowTrail = smoothstep(head - 0.34, head - 0.04, vUv.x);

        // Edge-feathered ribbon width + energetic center core
        float edge = 1.0 - abs(vUv.y * 2.0 - 1.0);
        float core = pow(edge, 1.6);

        vec3 tealCyan = vec3(0.22, 0.78, 0.98);
        vec3 cobalt = vec3(0.16, 0.42, 0.96);
        vec3 dawnGold = vec3(0.98, 0.78, 0.34);

        vec3 baseCol = mix(cobalt, tealCyan, sin(vUv.x * 20.0 - uTime * 2.5) * 0.5 + 0.5);
        vec3 col = mix(baseCol, dawnGold, smoothstep(0.68, 0.88, vUv.x));

        float headSpark = smoothstep(0.06, 0.0, abs(vUv.x - head)) * 0.65;
        col += vec3(0.8, 0.95, 1.0) * headSpark;

        float visibility = max(trailMask * 0.35, windowTrail * 0.92);
        float alpha = core * visibility * 0.9;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;

  return {
    mesh,
    update: (progress, elapsed) => {
      mat.uniforms.uProgress.value = progress;
      mat.uniforms.uTime.value = elapsed;
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}
