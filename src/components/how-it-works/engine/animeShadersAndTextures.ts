import * as THREE from "three";

function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

/**
 * Shared dynamic atmosphere uniforms synchronized per frame across all anime cel materials
 * so sunlight, shadow coloration (always deep teal/navy — never pure black), rim glow,
 * and coastal atmospheric haze transform continuously across chapters 01..09.
 */
export interface AnimeAtmosphereUniforms {
  uSunDir: { value: THREE.Vector3 };
  uSunColor: { value: THREE.Color };
  uShadowTint: { value: THREE.Color };
  uShadowFloor: { value: THREE.Color };
  uRimColor: { value: THREE.Color };
  uFogColor: { value: THREE.Color };
  uFogNear: { value: number };
  uFogFar: { value: number };
  uAmbientStrength: { value: number };
}

export function createSharedAtmosphereUniforms(): AnimeAtmosphereUniforms {
  return {
    uSunDir: { value: new THREE.Vector3(0.42, 0.48, -0.76).normalize() },
    uSunColor: { value: new THREE.Color("#ffd099") },
    uShadowTint: { value: new THREE.Color("#1f3a59") },
    uShadowFloor: { value: new THREE.Color("#0d2236") },
    uRimColor: { value: new THREE.Color("#ffbe85") },
    uFogColor: { value: new THREE.Color("#3b5575") },
    uFogNear: { value: 18 },
    uFogFar: { value: 78 },
    uAmbientStrength: { value: 0.5 },
  };
}

export interface AnimeCelOptions {
  color: string;
  map?: THREE.Texture | null;
  emissiveColor?: string;
  emissiveStrength?: number;
  emissiveMap?: THREE.Texture | null;
  rimStrength?: number;
  specularStrength?: number;
  opacity?: number;
  side?: THREE.Side;
  useFog?: boolean;
  doubleSided?: boolean;
  depthWrite?: boolean;
  alphaTest?: number;
}

/**
 * Stylized cel-shaded GLSL material featuring warm key light bands, deep teal/navy
 * lifted shadows (never crushing to #000000), Fresnel rim highlights, vertical ground bounce,
 * and alpha-cutout support for botanical sprigs and palm fronds.
 */
export function createAnimeCelMaterial(
  atmosphere: AnimeAtmosphereUniforms,
  opts: AnimeCelOptions
): THREE.ShaderMaterial {
  const hasMap = Boolean(opts.map);
  const hasEmissiveMap = Boolean(opts.emissiveMap);

  return new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: atmosphere.uSunDir,
      uSunColor: atmosphere.uSunColor,
      uShadowTint: atmosphere.uShadowTint,
      uShadowFloor: atmosphere.uShadowFloor,
      uRimColor: atmosphere.uRimColor,
      uFogColor: atmosphere.uFogColor,
      uFogNear: atmosphere.uFogNear,
      uFogFar: atmosphere.uFogFar,
      uAmbientStrength: atmosphere.uAmbientStrength,
      uBaseColor: { value: new THREE.Color(opts.color) },
      uMap: { value: opts.map ?? null },
      uHasMap: { value: hasMap ? 1.0 : 0.0 },
      uEmissiveColor: { value: new THREE.Color(opts.emissiveColor ?? "#000000") },
      uEmissiveStrength: { value: opts.emissiveStrength ?? 0.0 },
      uEmissiveMap: { value: opts.emissiveMap ?? null },
      uHasEmissiveMap: { value: hasEmissiveMap ? 1.0 : 0.0 },
      uRimStrength: { value: opts.rimStrength ?? 0.32 },
      uSpecularStrength: { value: opts.specularStrength ?? 0.07 },
      uOpacity: { value: opts.opacity ?? 1.0 },
      uUseFog: { value: opts.useFog === false ? 0.0 : 1.0 },
      uAlphaTest: { value: opts.alphaTest ?? 0.0 },
    },
    side: opts.doubleSided ? THREE.DoubleSide : (opts.side ?? THREE.FrontSide),
    transparent: (opts.opacity ?? 1.0) < 0.999 || (opts.alphaTest ?? 0) > 0,
    depthWrite: opts.depthWrite ?? (opts.opacity ?? 1.0) >= 0.999,
    vertexShader: `
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec2 vUv;

      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uShadowTint;
      uniform vec3 uShadowFloor;
      uniform vec3 uRimColor;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform float uAmbientStrength;

      uniform vec3 uBaseColor;
      uniform sampler2D uMap;
      uniform float uHasMap;
      uniform vec3 uEmissiveColor;
      uniform float uEmissiveStrength;
      uniform sampler2D uEmissiveMap;
      uniform float uHasEmissiveMap;
      uniform float uRimStrength;
      uniform float uSpecularStrength;
      uniform float uOpacity;
      uniform float uUseFog;
      uniform float uAlphaTest;

      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec2 vUv;

      void main() {
        vec4 texSample = vec4(1.0);
        if (uHasMap > 0.5) {
          texSample = texture2D(uMap, vUv);
          if (uAlphaTest > 0.0 && texSample.a < uAlphaTest) {
            discard;
          }
        }

        vec3 N = normalize(vWorldNormal);
        vec3 L = normalize(uSunDir);
        vec3 V = normalize(cameraPosition - vWorldPos);

        vec3 albedo = uBaseColor * texSample.rgb;

        float ndotl = dot(N, L);
        float litMid = smoothstep(-0.24, 0.1, ndotl);
        float litHigh = smoothstep(0.32, 0.56, ndotl);
        float bounceAO = clamp(0.76 + 0.24 * smoothstep(-0.2, 2.2, vWorldPos.y), 0.65, 1.0);

        vec3 shadowCol = albedo * mix(uShadowTint * 1.48, vec3(1.0), uAmbientStrength) * bounceAO;
        shadowCol = max(shadowCol, uShadowFloor * (0.72 + 0.28 * bounceAO));
        vec3 midCol = albedo * mix(vec3(0.88, 0.9, 0.96), uSunColor, 0.36);
        vec3 highCol = albedo * mix(vec3(1.0), uSunColor, 0.58) * 1.06;

        vec3 celColor = mix(shadowCol, midCol, litMid);
        celColor = mix(celColor, highCol, litHigh * 0.85);

        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        float rimMask = smoothstep(-0.15, 0.72, ndotl * 0.5 + 0.5);
        celColor += uRimColor * fresnel * rimMask * uRimStrength;

        if (uSpecularStrength > 0.001) {
          vec3 H = normalize(L + V);
          float spec = smoothstep(0.84, 0.92, max(dot(N, H), 0.0));
          celColor += uSunColor * spec * uSpecularStrength;
        }

        vec3 emVal = uEmissiveColor * uEmissiveStrength;
        if (uHasEmissiveMap > 0.5) {
          emVal *= texture2D(uEmissiveMap, vUv).rgb;
        }
        celColor += emVal;

        if (uUseFog > 0.5) {
          float dist = length(cameraPosition - vWorldPos);
          float fogFactor = clamp((dist - uFogNear) / max(uFogFar - uFogNear, 0.001), 0.0, 0.84);
          celColor = mix(celColor, uFogColor, fogFactor);
        }

        gl_FragColor = vec4(celColor, texSample.a * uOpacity);
      }
    `,
  });
}

/**
 * Refined ink contour extrusion in deep midnight teal-indigo (never harsh #000000 black).
 */
export function createDelicateInkOutlineMaterial(
  thickness = 0.0038,
  colorHex = "#172536"
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uThickness: { value: thickness },
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: 0.58 },
    },
    transparent: true,
    vertexShader: `
      uniform float uThickness;
      void main() {
        vec3 displaced = position + normalize(normal) * uThickness;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      void main() {
        gl_FragColor = vec4(uColor, uOpacity);
      }
    `,
  });
}

/**
 * Rainwater puddle reflection shader mirroring dusk clouds & animated ripple rings.
 */
export function createWetPuddleMaterial(atmosphere: AnimeAtmosphereUniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.94 },
      uSkyTop: { value: new THREE.Color("#2b5682") },
      uSkyHorizon: { value: new THREE.Color("#f0a475") },
      uRimColor: atmosphere.uRimColor,
    },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uSkyTop;
      uniform vec3 uSkyHorizon;
      uniform vec3 uRimColor;
      varying vec2 vUv;

      void main() {
        vec2 c = vUv - 0.5;
        float r = length(c) * 2.0;
        if (r > 1.0) discard;

        float wave = sin(r * 24.0 - uTime * 2.4) * 0.04 * (1.0 - r);
        float reflectMix = clamp(vUv.y + wave * 3.2, 0.0, 1.0);
        vec3 col = mix(uSkyTop * 0.72, uSkyHorizon, reflectMix * 0.88);

        float ring = smoothstep(0.025, 0.0, abs(fract(r * 1.4 - uTime * 0.34) - 0.5));
        col += uRimColor * ring * 0.42 * (1.0 - r);

        float edgeAlpha = smoothstep(1.0, 0.68, r);
        gl_FragColor = vec4(col, edgeAlpha * uOpacity);
      }
    `,
  });
}

/**
 * Wet-road sheen overlay adding subtle blue-hour/morning skylight reflections along asphalt lanes.
 */
export function createWetAsphaltSheenMaterial(
  atmosphere: AnimeAtmosphereUniforms
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSkyColor: atmosphere.uRimColor,
      uFogColor: atmosphere.uFogColor,
      uSheenStrength: { value: 0.24 },
    },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSkyColor;
      uniform vec3 uFogColor;
      uniform float uSheenStrength;
      varying vec3 vWorldPos;
      varying vec2 vUv;

      void main() {
        float shimmer = sin(vWorldPos.z * 3.8 + sin(vWorldPos.x * 2.5) + uTime * 0.6) * 0.5 + 0.5;
        float trackMask = smoothstep(0.5, 0.14, abs(vUv.x - 0.5));
        float distFade = smoothstep(46.0, 6.0, length(cameraPosition - vWorldPos));
        vec3 col = mix(uFogColor, uSkyColor, 0.65);
        float alpha = shimmer * trackMask * distFade * uSheenStrength;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

/**
 * Bay of Bengal coastal ocean plane shimmer visible behind Visakhapatnam skyline in Ch 03 & Ch 09.
 */
export function createSeaHorizonMaterial(atmosphere: AnimeAtmosphereUniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSunColor: atmosphere.uSunColor,
      uFogColor: atmosphere.uFogColor,
    },
    transparent: true,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunColor;
      uniform vec3 uFogColor;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      void main() {
        float wave = sin(vWorldPos.z * 1.8 - uTime * 1.1 + sin(vWorldPos.x * 0.45)) * 0.5 + 0.5;
        vec3 deepWater = vec3(0.09, 0.27, 0.42);
        vec3 crest = mix(vec3(0.24, 0.55, 0.76), uSunColor, 0.35);
        vec3 col = mix(deepWater, crest, wave * 0.45);
        float haze = smoothstep(0.0, 0.7, vUv.y);
        col = mix(col, uFogColor, haze * 0.55);
        gl_FragColor = vec4(col, 0.96);
      }
    `,
  });
}

/**
 * Combined post-processing shader:
 * - Soft radial optical DOF blur controlled dynamically per shot (stronger on macro Ch 02 & 04)
 * - Gentle outer-edge chromatic falloff
 * - Deep teal vignette (never crushes to pure black)
 * - Subtle 4.5% animated film grain
 */
export const CinematographerPostShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uDofAmount: { value: 0.35 },
    uGrainTime: { value: 0 },
    uGrainStrength: { value: 0.044 },
    uAberration: { value: 0.0012 },
    uVignetteTint: { value: new THREE.Color("#07141f") },
    uVignetteStrength: { value: 0.24 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uDofAmount;
    uniform float uGrainTime;
    uniform float uGrainStrength;
    uniform float uAberration;
    uniform vec3 uVignetteTint;
    uniform float uVignetteStrength;
    varying vec2 vUv;

    float filmNoise(vec2 co, float t) {
      return fract(sin(dot(co + vec2(t * 0.13, t * 0.31), vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      // Focal center sits slightly right of frame to honor rule-of-thirds hero blocking
      vec2 focusCenter = vec2(0.64, 0.52);
      vec2 d = vUv - focusCenter;
      float radial = length(d * vec2(1.0, uResolution.y / max(uResolution.x, 1.0)));

      // Soft outer-edge chromatic falloff
      vec2 centerOffset = vUv - 0.5;
      float cornerR = dot(centerOffset, centerOffset);
      vec2 caShift = centerOffset * cornerR * uAberration;

      float blurRadius = smoothstep(0.24, 0.68, radial) * uDofAmount * 2.1;
      vec2 texel = blurRadius / max(uResolution, vec2(1.0));

      vec3 col = texture2D(tDiffuse, vUv).rgb;
      if (uDofAmount > 0.02 && radial > 0.22) {
        vec3 blur = vec3(0.0);
        blur += texture2D(tDiffuse, vUv + vec2(texel.x, texel.y)).rgb;
        blur += texture2D(tDiffuse, vUv + vec2(-texel.x, texel.y)).rgb;
        blur += texture2D(tDiffuse, vUv + vec2(texel.x, -texel.y)).rgb;
        blur += texture2D(tDiffuse, vUv + vec2(-texel.x, -texel.y)).rgb;
        col = mix(col, blur * 0.25, smoothstep(0.22, 0.62, radial) * 0.68);
      }

      if (uAberration > 0.0001 && cornerR > 0.06) {
        float rCh = texture2D(tDiffuse, vUv + caShift).r;
        float bCh = texture2D(tDiffuse, vUv - caShift).b;
        col.r = mix(col.r, rCh, 0.65);
        col.b = mix(col.b, bCh, 0.65);
      }

      // Soft deep-teal edge vignette (zero pure black crush)
      float vig = smoothstep(0.32, 1.15, length(centerOffset) * 1.42);
      col = mix(col, uVignetteTint, vig * uVignetteStrength);

      // Subtle 4.5% film grain
      float g = (filmNoise(vUv * 420.0, uGrainTime) - 0.5) * uGrainStrength;
      col += g;

      gl_FragColor = vec4(max(col, vec3(0.025, 0.06, 0.095)), 1.0);
    }
  `,
};

export interface AnimeWorldTextures {
  skyDuskMap: THREE.CanvasTexture;
  skyTwilightMap: THREE.CanvasTexture;
  skyMorningMap: THREE.CanvasTexture;
  cloudLayerMap: THREE.CanvasTexture;
  foliageSprigMap: THREE.CanvasTexture;
  palmFrondMap: THREE.CanvasTexture;
  roadPainterlyMap: THREE.CanvasTexture;
  pavingStoneMap: THREE.CanvasTexture;
  facadeWarmPlasterMap: THREE.CanvasTexture;
  facadeTerracottaMap: THREE.CanvasTexture;
  facadeMintPlasterMap: THREE.CanvasTexture;
  schoolSignMap: THREE.CanvasTexture;
  shopSignMap: THREE.CanvasTexture;
  officeSignMap: THREE.CanvasTexture;
  aiTagTextures: THREE.CanvasTexture[];
  phoneScreenTex: THREE.CanvasTexture;
  wardMapTableTex: THREE.CanvasTexture;
  mpMonitorTex: THREE.CanvasTexture;
  characterFaceTex: THREE.CanvasTexture;
  authorityFaceTex: THREE.CanvasTexture;
  dispose: () => void;
}

function paintSkySphere(
  stops: Array<[number, string]>,
  cloudRim: string,
  cloudCore: string,
  starsAlpha: number,
  sunGlow?: { x: number; y: number; color: string }
): THREE.CanvasTexture {
  const W = 640;
  const H = 320;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  const grad = ctx.createLinearGradient(0, 0, 0, H);
  for (const [pos, col] of stops) {
    grad.addColorStop(pos, col);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  if (sunGlow) {
    const rad = ctx.createRadialGradient(
      sunGlow.x * W,
      sunGlow.y * H,
      12,
      sunGlow.x * W,
      sunGlow.y * H,
      W * 0.36
    );
    rad.addColorStop(0, sunGlow.color);
    rad.addColorStop(1, "rgba(255, 200, 140, 0)");
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, W, H);
  }

  if (starsAlpha > 0) {
    for (let i = 0; i < 200; i++) {
      const x = hash2(i, 3) * W;
      const y = hash2(i, 9) * H * 0.36;
      const r = 0.6 + hash2(i, 17) * 1.4;
      ctx.fillStyle = `rgba(232, 244, 255, ${(0.22 + hash2(i, 21) * 0.7) * starsAlpha})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  for (let i = 0; i < 26; i++) {
    const cx = (hash2(i, 11) * 0.94 + 0.03) * W;
    const cy = (0.2 + hash2(i, 23) * 0.25) * H;
    const rw = 85 + hash2(i, 31) * 190;
    const rh = 16 + hash2(i, 41) * 32;

    const cGrad = ctx.createLinearGradient(cx, cy - rh * 1.2, cx, cy + rh);
    cGrad.addColorStop(0, cloudRim);
    cGrad.addColorStop(0.55, cloudCore);
    cGrad.addColorStop(1, "rgba(62, 84, 118, 0.14)");
    ctx.fillStyle = cGrad;

    ctx.beginPath();
    ctx.ellipse(cx, cy, rw, rh, 0, 0, Math.PI * 2);
    ctx.fill();

    for (let k = -2; k <= 2; k++) {
      ctx.beginPath();
      ctx.ellipse(
        cx + k * rw * 0.24,
        cy - rh * (0.35 + (2 - Math.abs(k)) * 0.18),
        rw * (0.28 + hash2(i + k, 13) * 0.15),
        rh * (0.55 + hash2(i + k, 29) * 0.32),
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

function paintParallaxCloudSprite(): THREE.CanvasTexture {
  const W = 512;
  const H = 256;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  const g = ctx.createLinearGradient(0, 40, 0, 210);
  g.addColorStop(0, "rgba(255, 252, 246, 0.92)");
  g.addColorStop(0.65, "rgba(248, 224, 214, 0.6)");
  g.addColorStop(1, "rgba(186, 174, 214, 0.0)");
  ctx.fillStyle = g;

  for (const [px, py, rx, ry] of [
    [130, 150, 82, 42],
    [210, 122, 95, 58],
    [295, 130, 88, 52],
    [370, 155, 76, 38],
    [255, 155, 165, 44],
  ]) {
    ctx.beginPath();
    ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function paintBotanicalFoliageSprig(): THREE.CanvasTexture {
  const W = 256;
  const H = 256;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, W, H);

  for (let i = 0; i < 42; i++) {
    const ang = hash2(i, 3) * Math.PI * 2;
    const rad = hash2(i, 7) * 74;
    const lx = 128 + Math.cos(ang) * rad;
    const ly = 128 + Math.sin(ang) * rad;
    const lw = 18 + hash2(i, 11) * 14;
    const lh = 9 + hash2(i, 19) * 8;
    const rot = ang + (hash2(i, 23) - 0.5) * 0.9;

    const shade = ly < 118 ? "#5fa166" : ly < 160 ? "#3c7c52" : "#25523b";
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rot);
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.ellipse(0, 0, lw, lh, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function paintCoconutPalmFrond(): THREE.CanvasTexture {
  const W = 256;
  const H = 256;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, W, H);

  // Curved spine
  ctx.strokeStyle = "#3f6e44";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(20, 236);
  ctx.quadraticCurveTo(130, 96, 236, 48);
  ctx.stroke();

  // Feathered leaflets radiating outward
  for (let i = 0; i < 22; i++) {
    const t = i / 21;
    const sx = (1 - t) * (1 - t) * 20 + 2 * (1 - t) * t * 130 + t * t * 236;
    const sy = (1 - t) * (1 - t) * 236 + 2 * (1 - t) * t * 96 + t * t * 48;
    const len = 34 + Math.sin(t * Math.PI) * 54;
    ctx.fillStyle = i % 2 === 0 ? "#438a52" : "#5aa864";
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(-0.6 + side * 0.72);
      ctx.beginPath();
      ctx.ellipse(side * len * 0.48, 0, len * 0.5, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function paintDetailedAsphaltRoad(): THREE.CanvasTexture {
  const W = 256;
  const H = 512;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#2b374a";
  ctx.fillRect(0, 0, W, H);

  for (const [cx, cw] of [
    [80, 60],
    [176, 60],
  ]) {
    const tg = ctx.createLinearGradient(cx - cw * 0.5, 0, cx + cw * 0.5, 0);
    tg.addColorStop(0, "rgba(20,30,44,0)");
    tg.addColorStop(0.5, "rgba(18,28,42,0.36)");
    tg.addColorStop(1, "rgba(20,30,44,0)");
    ctx.fillStyle = tg;
    ctx.fillRect(cx - cw * 0.5, 0, cw, H);
  }

  for (let i = 0; i < 240; i++) {
    const x = hash2(i, 1) * W;
    const y = hash2(i, 2) * H;
    const w = 4 + hash2(i, 3) * 14;
    const h = 1 + hash2(i, 4) * 3;
    ctx.fillStyle = i % 2 === 0 ? "rgba(255, 244, 224, 0.045)" : "rgba(16, 26, 40, 0.08)";
    ctx.fillRect(x, y, w, h);
  }

  ctx.fillStyle = "rgba(16, 26, 42, 0.42)";
  ctx.fillRect(0, 0, 11, H);
  ctx.fillRect(W - 11, 0, 11, H);

  ctx.fillStyle = "rgba(245, 194, 72, 0.88)";
  for (let y = 18; y < H; y += 47) {
    ctx.fillRect(125, y, 6, 24);
  }

  // Crisp pedestrian crosswalk outside school gate
  ctx.fillStyle = "rgba(244, 242, 236, 0.85)";
  for (let x = 22; x < W - 22; x += 29) {
    ctx.fillRect(x, 343, 17, 44);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function paintFlagstonePavement(): THREE.CanvasTexture {
  const W = 256;
  const H = 512;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#c8bea9";
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = "rgba(56, 62, 74, 0.28)";
  ctx.lineWidth = 2;
  for (let y = 0; y < H; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
    const offset = (y / 32) % 2 === 0 ? 0 : 32;
    for (let x = offset; x < W; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 32);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 5);
  return tex;
}

function paintRichPlasterFacade(
  topCol: string,
  botCol: string,
  bandCol: string,
  shutterCol: string,
  warmLitWindows: boolean
): THREE.CanvasTexture {
  const W = 512;
  const H = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, topCol);
  g.addColorStop(0.7, botCol);
  g.addColorStop(1, "#8d867e");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  for (let i = 0; i < 240; i++) {
    ctx.fillStyle = i % 3 === 0 ? "rgba(255,255,255,0.05)" : "rgba(24,34,54,0.06)";
    ctx.fillRect(hash2(i, 5) * W, hash2(i, 11) * H, 4 + hash2(i, 19) * 16, 12 + hash2(i, 29) * 60);
  }

  ctx.fillStyle = bandCol;
  ctx.fillRect(0, 310, W, 14);
  ctx.fillRect(0, 646, W, 16);

  const paintWindow = (x: number, y: number, lit: boolean) => {
    ctx.fillStyle = "#1c283b";
    ctx.fillRect(x - 6, y - 6, 108, 146);
    if (lit && warmLitWindows) {
      const wg = ctx.createLinearGradient(x, y, x, y + 134);
      wg.addColorStop(0, "#ffe8b3");
      wg.addColorStop(1, "#e89c5e");
      ctx.fillStyle = wg;
    } else {
      ctx.fillStyle = "#567294";
    }
    ctx.fillRect(x, y, 96, 134);
    ctx.fillStyle = "#1c283b";
    ctx.fillRect(x + 45, y, 6, 134);
    ctx.fillRect(x, y + 64, 96, 6);
  };

  paintWindow(68, 106, true);
  paintWindow(348, 106, false);
  paintWindow(68, 424, false);
  paintWindow(348, 424, true);

  ctx.fillStyle = shutterCol;
  ctx.fillRect(48, 760, 416, 264);
  ctx.fillStyle = "rgba(18, 28, 44, 0.25)";
  for (let sy = 776; sy < 1024; sy += 16) {
    ctx.fillRect(48, sy, 416, 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Bilingual Telugu + English Visakhapatnam civic/shop signage rendered crisply onto boards.
 */
function paintTeluguSignboard(
  teLine: string,
  enLine: string,
  bgHex: string,
  accentHex: string
): THREE.CanvasTexture {
  const W = 512;
  const H = 160;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, W - 16, H - 16);

  ctx.fillStyle = "#f8fafc";
  ctx.textAlign = "center";
  ctx.font = "bold 36px 'Noto Sans Telugu', sans-serif";
  ctx.fillText(teLine, W * 0.5, 72);

  ctx.fillStyle = accentHex;
  ctx.font = "bold 20px sans-serif";
  ctx.fillText(enLine, W * 0.5, 118);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * High-DPI Chapter 02 Smartphone Screen showing live Telugu voice recognition + GPS coordinates.
 */
function paintPhoneScreenUI(): THREE.CanvasTexture {
  const W = 512;
  const H = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#0a1f36");
  bg.addColorStop(1, "#0d2945");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "#123454";
  ctx.fillRect(0, 0, W, 118);
  ctx.fillStyle = "#7dd3fc";
  ctx.font = "bold 26px sans-serif";
  ctx.fillText("JanVoice · Voice Capture", 36, 74);

  // Pulsing mic halo
  const mg = ctx.createRadialGradient(256, 305, 12, 256, 305, 140);
  mg.addColorStop(0, "rgba(56, 189, 248, 0.72)");
  mg.addColorStop(0.55, "rgba(37, 99, 235, 0.28)");
  mg.addColorStop(1, "rgba(37, 99, 235, 0)");
  ctx.fillStyle = mg;
  ctx.beginPath();
  ctx.arc(256, 305, 140, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#2563EB";
  ctx.beginPath();
  ctx.arc(256, 305, 68, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(244, 272, 24, 52);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(256, 310, 34, 0, Math.PI);
  ctx.stroke();

  // Telugu speech transcript
  ctx.fillStyle = "#e0f2fe";
  ctx.font = "bold 28px 'Noto Sans Telugu', sans-serif";
  ctx.fillText("పాఠశాల గేటు దగ్గర", 38, 520);
  ctx.fillText("పెద్ద రోడ్డు గుంత ఉంది.", 38, 566);

  ctx.fillStyle = "#94a3b8";
  ctx.font = "20px sans-serif";
  ctx.fillText("Flooded pothole near gate", 38, 622);

  // Waveform bars
  for (let i = 0; i < 20; i++) {
    const bh = 22 + Math.abs(Math.sin(i * 0.65)) * 78;
    ctx.fillStyle = i % 3 === 0 ? "#38bdf8" : "#60a5fa";
    ctx.fillRect(38 + i * 22, 745 - bh * 0.5, 14, bh);
  }

  // GPS pill
  ctx.fillStyle = "rgba(0, 255, 64, 0.16)";
  ctx.fillRect(38, 860, W - 76, 86);
  ctx.strokeStyle = "#00FF40";
  ctx.lineWidth = 2.5;
  ctx.strokeRect(38, 860, W - 76, 86);
  ctx.fillStyle = "#a7f3d0";
  ctx.font = "bold 22px monospace";
  ctx.fillText("WARD 2 · 17.7285 N, 83.3150 E", 56, 912);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function paintWardMapBlueprint(): THREE.CanvasTexture {
  const W = 512;
  const H = 512;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#10243d";
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = "rgba(125, 211, 252, 0.22)";
  ctx.lineWidth = 1.5;
  for (let p = 32; p < W; p += 48) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, H);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(W, p);
    ctx.stroke();
  }

  // Main coastal road + corridor curves
  ctx.strokeStyle = "rgba(147, 197, 253, 0.7)";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(72, 54);
  ctx.bezierCurveTo(210, 175, 285, 325, 444, 456);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(64, 396);
  ctx.lineTo(444, 128);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * High-DPI `/mp` Authority Monitor screen rendered cleanly inside Ch 06 over-the-shoulder view.
 */
function paintMPDashboardScreen(): THREE.CanvasTexture {
  const W = 1024;
  const H = 576;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#0b1a2e";
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "#122b49";
  ctx.fillRect(0, 0, W, 68);
  ctx.fillStyle = "#7dd3fc";
  ctx.font = "bold 24px sans-serif";
  ctx.fillText("JanVoice /mp · Ward Priority Queue", 32, 43);

  const rows: Array<[string, string, string, string, boolean]> = [
    ["School Gate Monsoon Pothole", "Ward 2 · Roads", "88", "#FF003C", true],
    ["Main Road Drainage Overflow", "Ward 3 · Water", "64", "#FF9D00", false],
    ["Beach Prom Streetlight", "Ward 14 · Power", "41", "#A855F7", false],
    ["Market Corner Bin Cleared", "Ward 1 · Sanitation", "Resolved", "#00FF40", false],
  ];

  rows.forEach(([title, sub, val, col, highlight], idx) => {
    const y = 96 + idx * 112;
    ctx.fillStyle = highlight ? "rgba(255, 0, 60, 0.14)" : "rgba(255, 255, 255, 0.05)";
    ctx.fillRect(32, y, W - 64, 92);
    ctx.fillStyle = col;
    ctx.fillRect(32, y, 8, 92);

    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 24px sans-serif";
    ctx.fillText(title, 60, y + 40);

    ctx.fillStyle = "#94a3b8";
    ctx.font = "18px monospace";
    ctx.fillText(sub, 60, y + 72);

    ctx.fillStyle = col;
    ctx.font = "bold 26px monospace";
    ctx.textAlign = "right";
    ctx.fillText(val, W - 56, y + 54);
    ctx.textAlign = "left";
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function paintExpressiveAnimeFace(isAuthority: boolean): THREE.CanvasTexture {
  const W = 512;
  const H = 512;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = isAuthority ? "#ecc0a4" : "#f0c6ab";
  ctx.fillRect(0, 0, W, H);

  for (const bx of [190, 322]) {
    const cg = ctx.createRadialGradient(bx, 315, 2, bx, 315, 36);
    cg.addColorStop(0, "rgba(229, 138, 122, 0.25)");
    cg.addColorStop(1, "rgba(229, 138, 122, 0)");
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(bx, 315, 36, 0, Math.PI * 2);
    ctx.fill();
  }

  const drawEye = (cx: number, cy: number, flip: number) => {
    ctx.save();
    ctx.translate(cx, cy);

    ctx.strokeStyle = "rgba(120, 74, 58, 0.45)";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-26, -16);
    ctx.quadraticCurveTo(0, -25, 24, -14);
    ctx.stroke();

    ctx.fillStyle = "#fcfdfe";
    ctx.beginPath();
    ctx.ellipse(0, 0, 22, 13, flip * -0.05, 0, Math.PI * 2);
    ctx.fill();

    const ig = ctx.createLinearGradient(0, -12, 0, 12);
    ig.addColorStop(0, isAuthority ? "#293954" : "#1e2e58");
    ig.addColorStop(0.65, isAuthority ? "#4a5d82" : "#3a5a9c");
    ig.addColorStop(1, "#7298cf");
    ctx.fillStyle = ig;
    ctx.beginPath();
    ctx.ellipse(flip * -1.5, 0, 11.5, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#111626";
    ctx.beginPath();
    ctx.arc(flip * -1.5, 0, 5.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(-5, -4, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(3.5, 4.5, 1.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#1c182a";
    ctx.lineWidth = 4.6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-24, -2);
    ctx.quadraticCurveTo(0, -17, 23, -3);
    ctx.stroke();

    ctx.strokeStyle = "#1d192b";
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-22, -26);
    ctx.quadraticCurveTo(0, -32, 21, -24);
    ctx.stroke();

    ctx.restore();
  };

  drawEye(202, 272, -1);
  drawEye(310, 272, 1);

  ctx.strokeStyle = "rgba(135, 86, 70, 0.45)";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(256, 294);
  ctx.lineTo(254, 314);
  ctx.stroke();

  ctx.strokeStyle = "rgba(150, 82, 74, 0.72)";
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(240, 344);
  ctx.quadraticCurveTo(256, 351, 272, 344);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * High-DPI Chapter 04 3D Tag Plaque UI (crisp typography instead of flat blank tiles).
 */
function paintAITagPlaque(
  label: string,
  value: string,
  accentHex: string
): THREE.CanvasTexture {
  const W = 512;
  const H = 200;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#0b1e33";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 14, H);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, W - 8, H - 8);

  ctx.fillStyle = accentHex;
  ctx.font = "bold 24px monospace";
  ctx.fillText(label, 36, 62);

  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 38px sans-serif";
  ctx.fillText(value, 36, 134);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createAnimeWorldTextures(): AnimeWorldTextures {
  const skyDuskMap = paintSkySphere(
    [
      [0.0, "#102742"],
      [0.24, "#2c4c7a"],
      [0.39, "#784973"],
      [0.47, "#e28868"],
      [0.54, "#ffd18b"],
      [1.0, "#1e324a"],
    ],
    "rgba(255, 224, 188, 0.7)",
    "rgba(150, 96, 130, 0.42)",
    0.45,
    { x: 0.54, y: 0.49, color: "rgba(255, 212, 145, 0.45)" }
  );

  const skyTwilightMap = paintSkySphere(
    [
      [0.0, "#0b1c33"],
      [0.28, "#153257"],
      [0.46, "#274a7a"],
      [0.58, "#3e6294"],
      [1.0, "#0f2238"],
    ],
    "rgba(136, 178, 232, 0.34)",
    "rgba(36, 62, 108, 0.28)",
    0.85
  );

  const skyMorningMap = paintSkySphere(
    [
      [0.0, "#1d5ca8"],
      [0.26, "#4d94de"],
      [0.43, "#9ad0f2"],
      [0.52, "#fff1cf"],
      [1.0, "#c8dfef"],
    ],
    "rgba(255, 255, 255, 0.9)",
    "rgba(196, 224, 246, 0.52)",
    0,
    { x: 0.56, y: 0.46, color: "rgba(255, 246, 214, 0.55)" }
  );

  const cloudLayerMap = paintParallaxCloudSprite();
  const foliageSprigMap = paintBotanicalFoliageSprig();
  const palmFrondMap = paintCoconutPalmFrond();
  const roadPainterlyMap = paintDetailedAsphaltRoad();
  const pavingStoneMap = paintFlagstonePavement();
  const facadeWarmPlasterMap = paintRichPlasterFacade("#eed2ae", "#d1a97f", "#a67953", "#2d5f54", true);
  const facadeTerracottaMap = paintRichPlasterFacade("#e8bfb4", "#cb998f", "#9e6860", "#3a4f70", true);
  const facadeMintPlasterMap = paintRichPlasterFacade("#cedecf", "#adc4b2", "#75927c", "#7c473b", false);
  const schoolSignMap = paintTeluguSignboard("ప్రభుత్వ పాఠశాల", "GOVT SCHOOL ZONE", "#14304d", "#fbbf24");
  const shopSignMap = paintTeluguSignboard("శ్రీ బాలాజీ స్టోర్", "WARD 2 · MAIN ROAD", "#1a3b47", "#38bdf8");
  const officeSignMap = paintTeluguSignboard("పౌర సేవా కేంద్రం", "GVMC CIVIC DESK", "#162d47", "#7dd3fc");
  const aiTagTextures = [
    paintAITagPlaque("CATEGORY", "Roads & Infra", "#38BDF8"),
    paintAITagPlaque("SEVERITY", "High · School", "#FF003C"),
    paintAITagPlaque("WARD", "Ward 2 · Main Rd", "#34D399"),
    paintAITagPlaque("PRIORITY", "88 / 100", "#FF9D00"),
  ];
  const phoneScreenTex = paintPhoneScreenUI();
  const wardMapTableTex = paintWardMapBlueprint();
  const mpMonitorTex = paintMPDashboardScreen();
  const characterFaceTex = paintExpressiveAnimeFace(false);
  const authorityFaceTex = paintExpressiveAnimeFace(true);

  return {
    skyDuskMap,
    skyTwilightMap,
    skyMorningMap,
    cloudLayerMap,
    foliageSprigMap,
    palmFrondMap,
    roadPainterlyMap,
    pavingStoneMap,
    facadeWarmPlasterMap,
    facadeTerracottaMap,
    facadeMintPlasterMap,
    schoolSignMap,
    shopSignMap,
    officeSignMap,
    aiTagTextures,
    phoneScreenTex,
    wardMapTableTex,
    mpMonitorTex,
    characterFaceTex,
    authorityFaceTex,
    dispose: () => {
      skyDuskMap.dispose();
      skyTwilightMap.dispose();
      skyMorningMap.dispose();
      cloudLayerMap.dispose();
      foliageSprigMap.dispose();
      palmFrondMap.dispose();
      roadPainterlyMap.dispose();
      pavingStoneMap.dispose();
      facadeWarmPlasterMap.dispose();
      facadeTerracottaMap.dispose();
      facadeMintPlasterMap.dispose();
      schoolSignMap.dispose();
      shopSignMap.dispose();
      officeSignMap.dispose();
      aiTagTextures.forEach((tx) => tx.dispose());
      phoneScreenTex.dispose();
      wardMapTableTex.dispose();
      mpMonitorTex.dispose();
      characterFaceTex.dispose();
      authorityFaceTex.dispose();
    },
  };
}
