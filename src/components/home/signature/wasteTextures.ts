import * as THREE from "three";

function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

export interface WasteTextureBundle {
  envMap: THREE.Texture;
  newsprintMap: THREE.CanvasTexture;
  newsprintBump: THREE.CanvasTexture;
  kraftMap: THREE.CanvasTexture;
  kraftBump: THREE.CanvasTexture;
  canMaps: THREE.CanvasTexture[];
  canRoughness: THREE.CanvasTexture;
  foilMap: THREE.CanvasTexture;
  cupSleeveMap: THREE.CanvasTexture;
  bottleLabelMap: THREE.CanvasTexture;
  leafMap: THREE.CanvasTexture;
  leafRoughness: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Neutral architectural daylight studio reflection map via PMREMGenerator so PET bottles,
 * brushed aluminum cans, crinkled foil wrappers, and ceramic/paper cups render authentic
 * specular highlights on both light and dark canvases.
 */
function buildStudioEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext("2d")!;

  const grad = ctx.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0.0, "#eef3f8");
  grad.addColorStop(0.45, "#f7f4ec");
  grad.addColorStop(0.55, "#c5ccd4");
  grad.addColorStop(1.0, "#505760");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 64);

  // Clean architectural softbox key specular highlights
  const softbox1 = ctx.createRadialGradient(37, 20, 2, 37, 20, 23);
  softbox1.addColorStop(0, "rgba(255, 255, 255, 0.98)");
  softbox1.addColorStop(0.45, "rgba(255, 252, 244, 0.45)");
  softbox1.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = softbox1;
  ctx.fillRect(0, 0, 128, 64);

  const softbox2 = ctx.createRadialGradient(97, 26, 1, 97, 26, 17);
  softbox2.addColorStop(0, "rgba(220, 236, 255, 0.85)");
  softbox2.addColorStop(1, "rgba(220, 236, 255, 0)");
  ctx.fillStyle = softbox2;
  ctx.fillRect(0, 0, 128, 64);

  const equirect = new THREE.CanvasTexture(c);
  equirect.mapping = THREE.EquirectangularReflectionMapping;
  equirect.colorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const target = pmrem.fromEquirectangular(equirect);
  equirect.dispose();
  pmrem.dispose();
  return target.texture;
}

function buildNewsprintSet() {
  const size = 256;
  const diff = document.createElement("canvas");
  const bump = document.createElement("canvas");
  diff.width = bump.width = size;
  diff.height = bump.height = size;

  const ctx = diff.getContext("2d")!;
  const bCtx = bump.getContext("2d")!;

  ctx.fillStyle = "#dfd9cb";
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#888888";
  bCtx.fillRect(0, 0, size, size);

  // Paper fiber speckles & subtle fold weathering
  for (let i = 0; i < 450; i++) {
    const x = hash2(i, 3) * size;
    const y = hash2(i, 7) * size;
    const w = 1 + hash2(i, 11) * 2;
    ctx.fillStyle = i % 3 === 0 ? "rgba(75, 68, 56, 0.08)" : "rgba(255, 252, 245, 0.14)";
    ctx.fillRect(x, y, w, 1);
    bCtx.fillStyle = i % 2 === 0 ? "rgba(220,220,220,0.22)" : "rgba(60,60,60,0.22)";
    bCtx.fillRect(x, y, w * 1.2, 1.5);
  }

  // Masthead bar & 3-column print layout (non-verbal abstract print rules)
  ctx.fillStyle = "#26282b";
  ctx.fillRect(14, 16, size - 28, 13);
  ctx.fillRect(14, 33, size - 28, 1);

  for (let col = 0; col < 3; col++) {
    const x0 = 14 + col * 79;
    ctx.fillStyle = col === 1 ? "rgba(44, 52, 62, 0.2)" : "rgba(38, 40, 44, 0.7)";
    if (col === 1) {
      ctx.fillRect(x0, 42, 71, 54);
    }
    const startRow = col === 1 ? 8 : 0;
    for (let r = startRow; r < 24; r++) {
      const y = 42 + r * 8;
      const lineW = 52 + hash2(col * 31 + r, 5) * 18;
      ctx.fillStyle = "rgba(38, 40, 44, 0.65)";
      ctx.fillRect(x0, y, lineW, 2.5);
    }
  }

  const newsprintMap = new THREE.CanvasTexture(diff);
  newsprintMap.colorSpace = THREE.SRGBColorSpace;
  const newsprintBump = new THREE.CanvasTexture(bump);
  return { newsprintMap, newsprintBump };
}

function buildKraftSet() {
  const size = 256;
  const diff = document.createElement("canvas");
  const bump = document.createElement("canvas");
  diff.width = bump.width = size;
  diff.height = bump.height = size;
  const ctx = diff.getContext("2d")!;
  const bCtx = bump.getContext("2d")!;

  ctx.fillStyle = "#a8835a";
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#808080";
  bCtx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 6) {
    ctx.fillStyle = y % 12 === 0 ? "rgba(68, 44, 22, 0.08)" : "rgba(226, 198, 162, 0.07)";
    ctx.fillRect(0, y, size, 3);
    bCtx.fillStyle = y % 12 === 0 ? "#686868" : "#9c9c9c";
    bCtx.fillRect(0, y, size, 3);
  }

  for (let i = 0; i < 320; i++) {
    ctx.fillStyle = i % 2 === 0 ? "rgba(56, 38, 22, 0.14)" : "rgba(224, 200, 170, 0.1)";
    ctx.fillRect(hash2(i, 13) * size, hash2(i, 19) * size, 1.5, 1.5);
  }

  ctx.strokeStyle = "rgba(38, 30, 22, 0.45)";
  ctx.lineWidth = 2;
  ctx.strokeRect(21, 23, 75, 46);
  ctx.fillStyle = "rgba(38, 30, 22, 0.5)";
  ctx.fillRect(30, 37, 57, 4);
  ctx.fillRect(30, 47, 39, 3);

  const kraftMap = new THREE.CanvasTexture(diff);
  kraftMap.colorSpace = THREE.SRGBColorSpace;
  const kraftBump = new THREE.CanvasTexture(bump);
  return { kraftMap, kraftBump };
}

function buildCanSet() {
  const variants = [
    { top: "#d0d5da", body: "#9c2b2e", stripe: "#e4e8ec", accent: "#c79a4b" },
    { top: "#d0d5da", body: "#1d466d", stripe: "#dce3ea", accent: "#6aa4d9" },
    { top: "#d4d8dd", body: "#b8bdc2", stripe: "#2c5f4e", accent: "#d89c46" },
  ];

  const canMaps = variants.map((v) => {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext("2d")!;

    ctx.fillStyle = v.top;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = v.body;
    ctx.fillRect(0, 31, 256, 194);
    ctx.fillStyle = v.stripe;
    ctx.fillRect(0, 78, 256, 24);
    ctx.fillStyle = v.accent;
    ctx.fillRect(0, 172, 256, 11);

    for (let y = 0; y < 256; y += 2) {
      ctx.fillStyle = y % 4 === 0 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.04)";
      ctx.fillRect(0, y, 256, 1);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });

  const rc = document.createElement("canvas");
  rc.width = 256;
  rc.height = 256;
  const rCtx = rc.getContext("2d")!;
  rCtx.fillStyle = "#565656";
  rCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 400; i++) {
    rCtx.fillStyle = i % 2 === 0 ? "#404040" : "#787878";
    rCtx.fillRect(0, hash2(i, 4) * 256, 256, 1.5);
  }
  const canRoughness = new THREE.CanvasTexture(rc);

  return { canMaps, canRoughness };
}

function buildFoilAndPackagingMaps() {
  // Crinkled metallized snack/candy pouch texture
  const fc = document.createElement("canvas");
  fc.width = 256;
  fc.height = 256;
  const fCtx = fc.getContext("2d")!;
  const fGrad = fCtx.createLinearGradient(0, 0, 256, 256);
  fGrad.addColorStop(0, "#314252");
  fGrad.addColorStop(0.45, "#9c3e2c");
  fGrad.addColorStop(0.55, "#e6b85c");
  fGrad.addColorStop(1, "#2a3540");
  fCtx.fillStyle = fGrad;
  fCtx.fillRect(0, 0, 256, 256);
  fCtx.fillStyle = "#d9dee3";
  fCtx.fillRect(0, 0, 256, 18);
  fCtx.fillRect(0, 238, 256, 18);
  const foilMap = new THREE.CanvasTexture(fc);
  foilMap.colorSpace = THREE.SRGBColorSpace;

  // Kraft takeaway cup & sleeve wrap
  const cc = document.createElement("canvas");
  cc.width = 256;
  cc.height = 256;
  const cCtx = cc.getContext("2d")!;
  cCtx.fillStyle = "#ede9df";
  cCtx.fillRect(0, 0, 256, 256);
  cCtx.fillStyle = "#a27d55";
  cCtx.fillRect(0, 84, 256, 98);
  cCtx.fillStyle = "rgba(44, 34, 26, 0.25)";
  cCtx.fillRect(0, 84, 256, 4);
  cCtx.fillRect(0, 178, 256, 4);
  const cupSleeveMap = new THREE.CanvasTexture(cc);
  cupSleeveMap.colorSpace = THREE.SRGBColorSpace;

  // Translucent PET bottle neck wrap label
  const bc = document.createElement("canvas");
  bc.width = 256;
  bc.height = 128;
  const bCtx = bc.getContext("2d")!;
  bCtx.fillStyle = "#1b6296";
  bCtx.fillRect(0, 0, 256, 128);
  bCtx.fillStyle = "#e6f2fa";
  bCtx.fillRect(0, 24, 256, 54);
  bCtx.fillStyle = "#2e84be";
  bCtx.fillRect(16, 42, 92, 10);
  const bottleLabelMap = new THREE.CanvasTexture(bc);
  bottleLabelMap.colorSpace = THREE.SRGBColorSpace;

  return { foilMap, cupSleeveMap, bottleLabelMap };
}

function buildSelectiveLeafSet() {
  const size = 256;
  const diff = document.createElement("canvas");
  const rough = document.createElement("canvas");
  diff.width = rough.width = size;
  diff.height = rough.height = size;
  const ctx = diff.getContext("2d")!;
  const rCtx = rough.getContext("2d")!;

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, "#2f4e37");
  grad.addColorStop(0.55, "#426a48");
  grad.addColorStop(1, "#5c8559");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  rCtx.fillStyle = "#6c6c6c";
  rCtx.fillRect(0, 0, size, size);

  ctx.strokeStyle = "rgba(202, 224, 176, 0.34)";
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(128, 256);
  ctx.quadraticCurveTo(132, 128, 128, 0);
  ctx.stroke();

  ctx.lineWidth = 1.2;
  rCtx.strokeStyle = "#949494";
  rCtx.lineWidth = 1.5;
  for (let i = 1; i <= 8; i++) {
    const y = (size * i) / 9;
    ctx.beginPath();
    ctx.moveTo(128, y);
    ctx.quadraticCurveTo(64, y - 10, 18, y - 22);
    ctx.moveTo(128, y);
    ctx.quadraticCurveTo(192, y - 10, 238, y - 22);
    ctx.stroke();

    rCtx.beginPath();
    rCtx.moveTo(128, y);
    rCtx.lineTo(22, y - 18);
    rCtx.moveTo(128, y);
    rCtx.lineTo(234, y - 18);
    rCtx.stroke();
  }

  const leafMap = new THREE.CanvasTexture(diff);
  leafMap.colorSpace = THREE.SRGBColorSpace;
  const leafRoughness = new THREE.CanvasTexture(rough);
  return { leafMap, leafRoughness };
}

let cachedWasteSurfaceMaps: Omit<WasteTextureBundle, "envMap" | "dispose"> | null = null;

function getWasteSurfaceMaps(): Omit<WasteTextureBundle, "envMap" | "dispose"> {
  if (cachedWasteSurfaceMaps) return cachedWasteSurfaceMaps;
  const news = buildNewsprintSet();
  const kraft = buildKraftSet();
  const cans = buildCanSet();
  const packaging = buildFoilAndPackagingMaps();
  const leaves = buildSelectiveLeafSet();
  cachedWasteSurfaceMaps = {
    ...news,
    ...kraft,
    ...cans,
    ...packaging,
    ...leaves,
  };
  return cachedWasteSurfaceMaps;
}

export function warmWasteSurfaceMaps(): void {
  if (typeof document === "undefined" || cachedWasteSurfaceMaps) return;
  getWasteSurfaceMaps();
}

export async function warmWasteSurfaceMapsAsync(): Promise<void> {
  if (typeof document === "undefined" || cachedWasteSurfaceMaps) return;
  const yieldSlice = () => new Promise<void>((r) => setTimeout(r, 0));
  const news = buildNewsprintSet();
  await yieldSlice();
  if (cachedWasteSurfaceMaps) return;
  const kraft = buildKraftSet();
  await yieldSlice();
  if (cachedWasteSurfaceMaps) return;
  const cans = buildCanSet();
  const packaging = buildFoilAndPackagingMaps();
  const leaves = buildSelectiveLeafSet();
  cachedWasteSurfaceMaps = {
    ...news,
    ...kraft,
    ...cans,
    ...packaging,
    ...leaves,
  };
}

export function createWasteTextureBundle(renderer: THREE.WebGLRenderer): WasteTextureBundle {
  const envMap = buildStudioEnvMap(renderer);
  const surfaces = getWasteSurfaceMaps();

  return {
    envMap,
    ...surfaces,
    // Dispose per-renderer PMREM envMap only; cached CanvasTextures persist cleanly across routes
    dispose: () => {
      envMap.dispose();
    },
  };
}
