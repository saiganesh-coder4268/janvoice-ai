import * as THREE from "three";

function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

/**
 * Shared dynamic atmosphere uniforms synchronized per frame across all anime cel materials
 * so sunlight, shadow coloration, silhouette rims, and horizon haze transform cohesively.
 */
export interface AnimeAtmosphereUniforms {
  uSunDir: { value: THREE.Vector3 };
  uSunColor: { value: THREE.Color };
  uShadowTint: { value: THREE.Color };
  uRimColor: { value: THREE.Color };
  uFogColor: { value: THREE.Color };
  uFogNear: { value: number };
  uFogFar: { value: number };
  uAmbientStrength: { value: number };
}

export function createSharedAtmosphereUniforms(): AnimeAtmosphereUniforms {
  return {
    uSunDir: { value: new THREE.Vector3(0.45, 0.52, -0.72).normalize() },
    uSunColor: { value: new THREE.Color("#ffd099") },
    uShadowTint: { value: new THREE.Color("#363b66") },
    uRimColor: { value: new THREE.Color("#ffb685") },
    uFogColor: { value: new THREE.Color("#8d5d7a") },
    uFogNear: { value: 20 },
    uFogFar: { value: 72 },
    uAmbientStrength: { value: 0.45 },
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
 * Custom GLSL anime cel-shading shader featuring warm sunlight highlights,
 * cool violet/indigo shadow shifts, subtle Fresnel atmospheric rim glow,
 * vertical bounce darkening near pavement, and alpha-cutout support for
 * painted botanical tree leaves.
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
      uSpecularStrength: { value: opts.specularStrength ?? 0.06 },
      uOpacity: { value: opts.opacity ?? 1.0 },
      uUseFog: { value: opts.useFog === false ? 0.0 : 1.0 },
      uAlphaTest: { value: opts.alphaTest ?? 0.0 },
    },
    side: opts.doubleSided ? THREE.DoubleSide : (opts.side ?? THREE.FrontSide),
    transparent: (opts.opacity ?? 1.0) < 0.999 || (opts.alphaTest ?? 0) > 0,
    depthWrite: opts.depthWrite ?? ((opts.opacity ?? 1.0) >= 0.999),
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
        float litMid = smoothstep(-0.2, 0.08, ndotl);
        float litHigh = smoothstep(0.32, 0.54, ndotl);
        float bounceAO = clamp(0.72 + 0.28 * smoothstep(-0.2, 2.2, vWorldPos.y), 0.58, 1.0);

        vec3 shadowCol = albedo * mix(uShadowTint * 1.42, vec3(1.0), uAmbientStrength) * bounceAO;
        vec3 midCol = albedo * mix(vec3(0.88, 0.87, 0.94), uSunColor, 0.34);
        vec3 highCol = albedo * mix(vec3(1.0), uSunColor, 0.56) * 1.05;

        vec3 celColor = mix(shadowCol, midCol, litMid);
        celColor = mix(celColor, highCol, litHigh * 0.82);

        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);
        float rimMask = smoothstep(-0.1, 0.7, ndotl * 0.5 + 0.5);
        celColor += uRimColor * fresnel * rimMask * uRimStrength;

        if (uSpecularStrength > 0.001) {
          vec3 H = normalize(L + V);
          float spec = smoothstep(0.86, 0.92, max(dot(N, H), 0.0));
          celColor += uSunColor * spec * uSpecularStrength;
        }

        vec3 emVal = uEmissiveColor * uEmissiveStrength;
        if (uHasEmissiveMap > 0.5) {
          emVal *= texture2D(uEmissiveMap, vUv).rgb;
        }
        celColor += emVal;

        if (uUseFog > 0.5) {
          float dist = length(cameraPosition - vWorldPos);
          float fogFactor = clamp((dist - uFogNear) / max(uFogFar - uFogNear, 0.001), 0.0, 0.86);
          celColor = mix(celColor, uFogColor, fogFactor);
        }

        gl_FragColor = vec4(celColor, texSample.a * uOpacity);
      }
    `,
  });
}

/**
 * Ultra-subtle warm charcoal-sepia contour extrusion tuned purely for architectural edges
 * and vehicle profiles so characters stay painterly without heavy cartoon borders.
 */
export function createDelicateInkOutlineMaterial(
  thickness = 0.0042,
  colorHex = "#241e32"
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uThickness: { value: thickness },
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: 0.65 },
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
 * Rainwater puddle shader reflecting twilight & morning skies with slow realistic ripples.
 */
export function createWetPuddleMaterial(atmosphere: AnimeAtmosphereUniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.92 },
      uSkyTop: { value: new THREE.Color("#4e6499") },
      uSkyHorizon: { value: new THREE.Color("#f3a97d") },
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

        float wave = sin(r * 22.0 - uTime * 2.1) * 0.035 * (1.0 - r);
        float reflectMix = clamp(vUv.y + wave * 3.0, 0.0, 1.0);
        vec3 col = mix(uSkyTop * 0.62, uSkyHorizon, reflectMix * 0.85);

        float ring = smoothstep(0.02, 0.0, abs(fract(r * 1.3 - uTime * 0.28) - 0.5));
        col += uRimColor * ring * 0.32 * (1.0 - r);

        float edgeAlpha = smoothstep(1.0, 0.72, r);
        gl_FragColor = vec4(col, edgeAlpha * uOpacity);
      }
    `,
  });
}

export interface AnimeWorldTextures {
  skyDuskMap: THREE.CanvasTexture;
  skyTwilightMap: THREE.CanvasTexture;
  skyMorningMap: THREE.CanvasTexture;
  cloudLayerMap: THREE.CanvasTexture;
  foliageSprigMap: THREE.CanvasTexture;
  roadPainterlyMap: THREE.CanvasTexture;
  pavingStoneMap: THREE.CanvasTexture;
  facadeWarmPlasterMap: THREE.CanvasTexture;
  facadeTerracottaMap: THREE.CanvasTexture;
  facadeMintPlasterMap: THREE.CanvasTexture;
  wardMapTableTex: THREE.CanvasTexture;
  aiAnalysisSheetTex: THREE.CanvasTexture;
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
  const W = 1280;
  const H = 640;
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
      10,
      sunGlow.x * W,
      sunGlow.y * H,
      W * 0.34
    );
    rad.addColorStop(0, sunGlow.color);
    rad.addColorStop(1, "rgba(255, 200, 140, 0)");
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, W, H);
  }

  if (starsAlpha > 0) {
    for (let i = 0; i < 240; i++) {
      const x = hash2(i, 3) * W;
      const y = hash2(i, 9) * H * 0.36;
      const r = 0.6 + hash2(i, 17) * 1.4;
      ctx.fillStyle = `rgba(240, 245, 255, ${(0.22 + hash2(i, 21) * 0.7) * starsAlpha})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  for (let i = 0; i < 30; i++) {
    const cx = (hash2(i, 11) * 0.94 + 0.03) * W;
    const cy = (0.2 + hash2(i, 23) * 0.25) * H;
    const rw = 85 + hash2(i, 31) * 190;
    const rh = 16 + hash2(i, 41) * 32;

    const cGrad = ctx.createLinearGradient(cx, cy - rh * 1.2, cx, cy + rh);
    cGrad.addColorStop(0, cloudRim);
    cGrad.addColorStop(0.55, cloudCore);
    cGrad.addColorStop(1, "rgba(95, 78, 116, 0.14)");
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
  g.addColorStop(0, "rgba(255, 252, 246, 0.94)");
  g.addColorStop(0.65, "rgba(248, 224, 214, 0.65)");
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

/**
 * Painted painterly leaf cluster sprig with clean alpha edge so trees read like
 * Studio Ghibli foliage tufts rather than blocky low-poly spheres/icosahedrons.
 */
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

function paintDetailedAsphaltRoad(): THREE.CanvasTexture {
  const W = 512;
  const H = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#313745";
  ctx.fillRect(0, 0, W, H);

  for (const [cx, cw] of [
    [160, 120],
    [352, 120],
  ]) {
    const tg = ctx.createLinearGradient(cx - cw * 0.5, 0, cx + cw * 0.5, 0);
    tg.addColorStop(0, "rgba(24,28,38,0)");
    tg.addColorStop(0.5, "rgba(18,22,31,0.34)");
    tg.addColorStop(1, "rgba(24,28,38,0)");
    ctx.fillStyle = tg;
    ctx.fillRect(cx - cw * 0.5, 0, cw, H);
  }

  for (let i = 0; i < 750; i++) {
    const x = hash2(i, 1) * W;
    const y = hash2(i, 2) * H;
    const w = 8 + hash2(i, 3) * 28;
    const h = 2 + hash2(i, 4) * 5;
    ctx.fillStyle = i % 2 === 0 ? "rgba(255, 244, 224, 0.04)" : "rgba(15, 18, 28, 0.075)";
    ctx.fillRect(x, y, w, h);
  }

  // Subtle asphalt crack veins near foreground curb
  ctx.strokeStyle = "rgba(15, 18, 28, 0.45)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(85, 620);
  ctx.lineTo(135, 650);
  ctx.lineTo(118, 695);
  ctx.stroke();

  ctx.fillStyle = "rgba(18, 22, 34, 0.38)";
  ctx.fillRect(0, 0, 22, H);
  ctx.fillRect(W - 22, 0, 22, H);

  ctx.fillStyle = "rgba(242, 190, 74, 0.85)";
  for (let y = 36; y < H; y += 94) {
    ctx.fillRect(250, y, 12, 48);
  }

  ctx.fillStyle = "rgba(242, 238, 230, 0.82)";
  for (let x = 44; x < W - 44; x += 58) {
    ctx.fillRect(x, 686, 34, 88);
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

  ctx.fillStyle = "#cfc3b2";
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = "rgba(74, 62, 54, 0.25)";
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

  for (let i = 0; i < 120; i++) {
    ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.06)" : "rgba(65,55,48,0.06)";
    ctx.fillRect(hash2(i, 2) * W, hash2(i, 9) * H, 12, 6);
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
  g.addColorStop(1, "#9b8d80");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  for (let i = 0; i < 280; i++) {
    ctx.fillStyle = i % 3 === 0 ? "rgba(255,255,255,0.05)" : "rgba(42,32,48,0.06)";
    ctx.fillRect(hash2(i, 5) * W, hash2(i, 11) * H, 4 + hash2(i, 19) * 16, 12 + hash2(i, 29) * 60);
  }

  ctx.fillStyle = bandCol;
  ctx.fillRect(0, 310, W, 14);
  ctx.fillRect(0, 646, W, 16);

  const paintWindow = (x: number, y: number, lit: boolean) => {
    ctx.fillStyle = "#222638";
    ctx.fillRect(x - 6, y - 6, 108, 146);
    if (lit && warmLitWindows) {
      const wg = ctx.createLinearGradient(x, y, x, y + 134);
      wg.addColorStop(0, "#ffe8b3");
      wg.addColorStop(1, "#e89c5e");
      ctx.fillStyle = wg;
    } else {
      ctx.fillStyle = "#627799";
    }
    ctx.fillRect(x, y, 96, 134);
    ctx.fillStyle = "#222638";
    ctx.fillRect(x + 45, y, 6, 134);
    ctx.fillRect(x, y + 64, 96, 6);
  };

  paintWindow(68, 106, true);
  paintWindow(348, 106, false);
  paintWindow(68, 424, false);
  paintWindow(348, 424, true);

  ctx.fillStyle = shutterCol;
  ctx.fillRect(48, 760, 416, 264);
  ctx.fillStyle = "rgba(18, 22, 36, 0.25)";
  for (let sy = 776; sy < 1024; sy += 16) {
    ctx.fillRect(48, sy, 416, 4);
  }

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

  ctx.fillStyle = "#142244";
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = "rgba(96, 165, 250, 0.22)";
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

  ctx.strokeStyle = "rgba(147, 197, 253, 0.65)";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(80, 60);
  ctx.bezierCurveTo(210, 180, 280, 320, 440, 450);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(70, 400);
  ctx.lineTo(430, 130);
  ctx.stroke();

  for (const [cx, cy, rad, col] of [
    [245, 250, 46, "rgba(245, 158, 11, 0.5)"],
    [340, 190, 30, "rgba(59, 130, 246, 0.42)"],
    [175, 325, 28, "rgba(16, 185, 129, 0.38)"],
  ] as Array<[number, number, number, string]>) {
    const gr = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
    gr.addColorStop(0, col);
    gr.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Crisp 3D optical analysis sheet showing raw voice/text transforming visibly into
 * structured civic metadata right inside the Ch 04 drafting table scene!
 */
function paintAIAnalysisSheet(): THREE.CanvasTexture {
  const W = 768;
  const H = 384;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#0e1936";
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = 3;
  ctx.strokeRect(8, 8, W - 16, H - 16);

  // Left: Raw spoken input & voice waveform bars
  ctx.fillStyle = "#93c5fd";
  ctx.font = "bold 16px monospace";
  ctx.fillText("VOICE / TEXT INPUT", 32, 48);

  ctx.fillStyle = "#e2e8f0";
  ctx.font = "19px sans-serif";
  ctx.fillText('"Large pothole near school gate..."', 32, 92);

  for (let i = 0; i < 18; i++) {
    const bh = 16 + Math.abs(Math.sin(i * 0.7)) * 42;
    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(32 + i * 14, 155 - bh * 0.5, 8, bh);
  }

  // Flow arrow
  ctx.strokeStyle = "#fbbf24";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(320, 180);
  ctx.lineTo(395, 180);
  ctx.lineTo(380, 168);
  ctx.moveTo(395, 180);
  ctx.lineTo(380, 192);
  ctx.stroke();

  // Right: Structured classification output tiles
  const tags = [
    ["CATEGORY", "Roads & Infrastructure", "#38bdf8"],
    ["LOCATION", "Main Road · Ward 2", "#34d399"],
    ["SEVERITY", "High · School Zone", "#fbbf24"],
    ["PRIORITY", "88 / 100", "#c084fc"],
  ] as const;

  tags.forEach(([k, v, c], idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = 425 + col * 162;
    const y = 44 + row * 148;
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    ctx.fillRect(x, y, 150, 128);
    ctx.strokeStyle = c;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, 150, 128);

    ctx.fillStyle = c;
    ctx.font = "bold 13px monospace";
    ctx.fillText(k, x + 12, y + 28);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 15px sans-serif";
    ctx.fillText(v.slice(0, 17), x + 12, y + 66);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Crisp `/mp` Authority Representative screen texture rendered right onto Meera's 3D
 * widescreen office monitor in Ch 06 so she visually interacts with JanVoice's UI!
 */
function paintMPDashboardScreen(): THREE.CanvasTexture {
  const W = 768;
  const H = 432;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#0b1224";
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "#162447";
  ctx.fillRect(0, 0, W, 48);
  ctx.fillStyle = "#60a5fa";
  ctx.font = "bold 18px monospace";
  ctx.fillText("JanVoice /mp · WARD PRIORITY QUEUE", 24, 30);

  const rows = [
    ["School Gate Monsoon Pothole", "Ward 2", "92", "#f59e0b"],
    ["Drainage Overflow · Clinic Rd", "Ward 2", "84", "#38bdf8"],
    ["Market Street Bin Collection", "Ward 5", "76", "#34d399"],
  ] as const;

  rows.forEach(([title, ward, score, color], idx) => {
    const y = 78 + idx * 105;
    ctx.fillStyle = "rgba(255,255,255,0.05)";
    ctx.fillRect(24, y, W - 48, 86);
    ctx.fillStyle = color;
    ctx.fillRect(24, y, 6, 86);

    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 20px sans-serif";
    ctx.fillText(title, 48, y + 36);

    ctx.fillStyle = "#94a3b8";
    ctx.font = "15px monospace";
    ctx.fillText(`${ward} · ASSIGNED CREW DISPATCH READY`, 48, y + 64);

    ctx.fillStyle = color;
    ctx.font = "bold 24px monospace";
    ctx.fillText(score, W - 92, y + 52);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Painted almond anime eyes & serene facial contours projected seamlessly onto curved
 * anime head geometry — replaces primitive geometric circle eyes with organic artistry.
 */
function paintExpressiveAnimeFace(isAuthority: boolean): THREE.CanvasTexture {
  const W = 512;
  const H = 512;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  // Smooth warm matte peach skin base
  ctx.fillStyle = isAuthority ? "#ecc0a4" : "#f0c6ab";
  ctx.fillRect(0, 0, W, H);

  // Subtle cheekbone warmth gradient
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

    // Subtle upper shadow eyelid fold
    ctx.strokeStyle = "rgba(120, 74, 58, 0.45)";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-26, -16);
    ctx.quadraticCurveTo(0, -25, 24, -14);
    ctx.stroke();

    // Almond eye white clipped interior
    ctx.fillStyle = "#fcfdfe";
    ctx.beginPath();
    ctx.ellipse(0, 0, 22, 13, flip * -0.05, 0, Math.PI * 2);
    ctx.fill();

    // Soft indigo-espresso iris gradient
    const ig = ctx.createLinearGradient(0, -12, 0, 12);
    ig.addColorStop(0, isAuthority ? "#293954" : "#1e2e58");
    ig.addColorStop(0.65, isAuthority ? "#4a5d82" : "#3a5a9c");
    ig.addColorStop(1, "#7298cf");
    ctx.fillStyle = ig;
    ctx.beginPath();
    ctx.ellipse(flip * -1.5, 0, 11.5, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Deep pupil & dual luminous anime catchlights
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

    // Graceful sweeping dark ink upper eyelash arch
    ctx.strokeStyle = "#1c182a";
    ctx.lineWidth = 4.6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-24, -2);
    ctx.quadraticCurveTo(0, -17, 23, -3);
    ctx.stroke();

    // Delicate expressive eyebrow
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

  // Subtle nose bridge line & gentle warm neutral mouth curve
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

export function createAnimeWorldTextures(): AnimeWorldTextures {
  const skyDuskMap = paintSkySphere(
    [
      [0.0, "#151a36"],
      [0.24, "#3b4275"],
      [0.39, "#955b7f"],
      [0.47, "#e88a6d"],
      [0.52, "#ffd18b"],
      [1.0, "#3b2c44"],
    ],
    "rgba(255, 224, 188, 0.68)",
    "rgba(165, 102, 138, 0.42)",
    0.52,
    { x: 0.5, y: 0.49, color: "rgba(255, 212, 145, 0.45)" }
  );

  const skyTwilightMap = paintSkySphere(
    [
      [0.0, "#0a0f24"],
      [0.28, "#162145"],
      [0.45, "#283a70"],
      [0.54, "#40548e"],
      [1.0, "#141b36"],
    ],
    "rgba(136, 164, 232, 0.3)",
    "rgba(36, 48, 92, 0.25)",
    0.96
  );

  const skyMorningMap = paintSkySphere(
    [
      [0.0, "#1d54a4"],
      [0.26, "#4d8ed9"],
      [0.43, "#9ad0f2"],
      [0.51, "#fff1cf"],
      [1.0, "#c8dfef"],
    ],
    "rgba(255, 255, 255, 0.88)",
    "rgba(196, 224, 246, 0.5)",
    0,
    { x: 0.54, y: 0.46, color: "rgba(255, 246, 214, 0.52)" }
  );

  const cloudLayerMap = paintParallaxCloudSprite();
  const foliageSprigMap = paintBotanicalFoliageSprig();
  const roadPainterlyMap = paintDetailedAsphaltRoad();
  const pavingStoneMap = paintFlagstonePavement();
  const facadeWarmPlasterMap = paintRichPlasterFacade("#eed2ae", "#d1a97f", "#a67953", "#2d5f54", true);
  const facadeTerracottaMap = paintRichPlasterFacade("#e8bfb4", "#cb998f", "#9e6860", "#3a4f70", true);
  const facadeMintPlasterMap = paintRichPlasterFacade("#cedecf", "#adc4b2", "#75927c", "#7c473b", false);
  const wardMapTableTex = paintWardMapBlueprint();
  const aiAnalysisSheetTex = paintAIAnalysisSheet();
  const mpMonitorTex = paintMPDashboardScreen();
  const characterFaceTex = paintExpressiveAnimeFace(false);
  const authorityFaceTex = paintExpressiveAnimeFace(true);

  return {
    skyDuskMap,
    skyTwilightMap,
    skyMorningMap,
    cloudLayerMap,
    foliageSprigMap,
    roadPainterlyMap,
    pavingStoneMap,
    facadeWarmPlasterMap,
    facadeTerracottaMap,
    facadeMintPlasterMap,
    wardMapTableTex,
    aiAnalysisSheetTex,
    mpMonitorTex,
    characterFaceTex,
    authorityFaceTex,
    dispose: () => {
      skyDuskMap.dispose();
      skyTwilightMap.dispose();
      skyMorningMap.dispose();
      cloudLayerMap.dispose();
      foliageSprigMap.dispose();
      roadPainterlyMap.dispose();
      pavingStoneMap.dispose();
      facadeWarmPlasterMap.dispose();
      facadeTerracottaMap.dispose();
      facadeMintPlasterMap.dispose();
      wardMapTableTex.dispose();
      aiAnalysisSheetTex.dispose();
      mpMonitorTex.dispose();
      characterFaceTex.dispose();
      authorityFaceTex.dispose();
    },
  };
}
