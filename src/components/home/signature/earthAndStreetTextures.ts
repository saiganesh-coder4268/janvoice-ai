import * as THREE from "three";

function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise2D(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function fbm2D(x: number, y: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise2D(x * freq, y * freq);
    freq *= 2.04;
    amp *= 0.5;
  }
  return sum;
}

export interface EarthAndStreetTextures {
  earthColorMap: THREE.CanvasTexture;
  earthRoughnessMap: THREE.CanvasTexture;
  earthBumpMap: THREE.CanvasTexture;
  earthHaloCloudsMap: THREE.CanvasTexture;
  roadAlbedoMap: THREE.CanvasTexture;
  kerbAlbedoMap: THREE.CanvasTexture;
  pavementAlbedoMap: THREE.CanvasTexture;
  facadeMaps: THREE.CanvasTexture[];
  softMistSprite: THREE.CanvasTexture;
  cloudPuffSprite: THREE.CanvasTexture;
  dispose: () => void;
}

// Accurate simplified geographic continent outlines [lon, lat] for crisp recognizable Mother Earth
const CONTINENT_POLYGONS: Array<Array<[number, number]>> = [
  // North & Central America
  [
    [-168, 66], [-162, 71], [-140, 70], [-125, 71], [-95, 74], [-78, 72], [-64, 62],
    [-55, 52], [-66, 44], [-75, 36], [-81, 26], [-88, 29], [-97, 26], [-96, 19],
    [-87, 21], [-83, 14], [-79, 8], [-85, 11], [-94, 15], [-105, 20], [-112, 28],
    [-117, 32], [-124, 41], [-125, 49], [-136, 58], [-152, 60], [-164, 59],
  ],
  // Greenland
  [[-56, 76], [-32, 82], [-18, 76], [-24, 70], [-44, 60], [-53, 66]],
  // South America
  [
    [-79, 9], [-72, 12], [-62, 10], [-50, 1], [-35, -6], [-38, -14], [-41, -22],
    [-48, -28], [-54, -34], [-63, -41], [-68, -54], [-74, -52], [-73, -40],
    [-71, -30], [-70, -18], [-77, -12], [-81, -5], [-78, 3],
  ],
  // Africa & Madagascar highlight
  [
    [-17, 15], [-13, 28], [-6, 36], [10, 37], [12, 33], [25, 32], [33, 31],
    [43, 12], [51, 12], [41, -2], [40, -11], [35, -24], [28, -33], [18, -35],
    [14, -22], [12, -12], [9, 4], [2, 6], [-8, 4], [-15, 11],
  ],
  [[44, -25], [47, -25], [50, -15], [47, -13]], // Madagascar
  // Europe + Eurasia + India + SE Asia
  [
    [-9, 37], [-9, 43], [-2, 44], [-5, 48], [2, 51], [8, 54], [9, 59],
    [16, 68], [28, 71], [44, 68], [68, 70], [105, 76], [140, 73], [176, 66],
    [162, 56], [141, 52], [132, 43], [127, 35], [122, 39], [120, 31], [114, 22],
    [108, 16], [104, 10], [103, 2], [98, 8], [95, 16], [90, 22], [82, 16],
    [77, 8], [72, 19], [68, 24], [61, 25], [56, 26], [48, 29], [42, 16],
    [35, 29], [33, 36], [26, 40], [22, 37], [16, 40], [13, 44], [8, 44], [3, 42], [-5, 36],
  ],
  // UK + Japan + Borneo/Indonesia silhouettes
  [[-6, 50], [1, 51], [0, 58], [-6, 57]],
  [[130, 31], [136, 34], [141, 41], [145, 44], [141, 45], [137, 38], [131, 34]],
  [[109, -3], [118, -3], [118, 5], [113, 6], [109, 2]],
  // Australia
  [
    [114, -22], [122, -16], [131, -12], [136, -15], [142, -11], [146, -18],
    [153, -27], [150, -37], [141, -38], [132, -32], [122, -34], [115, -34],
  ],
  // Antarctica subtle polar continent strip
  [[-180, -72], [-120, -73], [-60, -64], [0, -70], [60, -68], [120, -67], [180, -72], [180, -90], [-180, -90]],
];

async function buildMotherEarthMapsAsync() {
  const W = 512;
  const H = 256;
  const yieldRow = () => new Promise<void>((r) => setTimeout(r, 0));

  // Step 1: Rasterize clean land silhouette mask using geographic coordinates
  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = W;
  maskCanvas.height = H;
  const mCtx = maskCanvas.getContext("2d")!;
  mCtx.fillStyle = "#000000";
  mCtx.fillRect(0, 0, W, H);
  mCtx.fillStyle = "#ffffff";

  for (const poly of CONTINENT_POLYGONS) {
    mCtx.beginPath();
    poly.forEach(([lon, lat], idx) => {
      const x = ((lon + 180) / 360) * W;
      const y = ((90 - lat) / 180) * H;
      if (idx === 0) mCtx.moveTo(x, y);
      else mCtx.lineTo(x, y);
    });
    mCtx.closePath();
    mCtx.fill();
  }

  const blurCanvas = document.createElement("canvas");
  blurCanvas.width = W;
  blurCanvas.height = H;
  const blurCtx = blurCanvas.getContext("2d");
  let maskData: Uint8ClampedArray;
  if (blurCtx) {
    blurCtx.filter = "blur(3px)";
    blurCtx.drawImage(maskCanvas, 0, 0);
    maskData = blurCtx.getImageData(0, 0, W, H).data;
  } else {
    maskData = mCtx.getImageData(0, 0, W, H).data;
  }

  // Step 2: Colorize oceans & continents in 32-row yielded slices (crisp 512x256 with ZERO >20ms main-thread block)
  const diffCanvas = document.createElement("canvas");
  const roughCanvas = document.createElement("canvas");
  const bumpCanvas = document.createElement("canvas");
  diffCanvas.width = roughCanvas.width = bumpCanvas.width = W;
  diffCanvas.height = roughCanvas.height = bumpCanvas.height = H;

  const dCtx = diffCanvas.getContext("2d")!;
  const rCtx = roughCanvas.getContext("2d")!;
  const bCtx = bumpCanvas.getContext("2d")!;
  const dImg = dCtx.createImageData(W, H);
  const rImg = rCtx.createImageData(W, H);
  const bImg = bCtx.createImageData(W, H);

  for (let y = 0; y < H; y++) {
    const ny = y / H;
    const lat = Math.abs(0.5 - ny) * 2;
    for (let x = 0; x < W; x++) {
      const nx = x / W;
      const idx = (y * W + x) * 4;
      const lonRad = nx * Math.PI * 2;
      const lonCos = Math.cos(lonRad);
      const lonSin = Math.sin(lonRad);

      const rawMask = maskData[idx] / 255;
      const coastWarp =
        rawMask > 0.01 || lat > 0.78
          ? fbm2D(lonCos * 3.8 + lonSin * 1.9 + 5.1, ny * 8 + lonSin * 2.2, 3) * 0.085 - 0.042
          : 0;
      const sampleX = (Math.round(x + coastWarp * 46) + W) % W;
      const sampleY = Math.max(0, Math.min(H - 1, Math.round(y + coastWarp * 28)));
      const landMask = maskData[(sampleY * W + sampleX) * 4] / 255;

      let r = 0;
      let g = 0;
      let b = 0;
      let rough = 180;
      let bump = 30;

      const isPolarIce = lat + coastWarp * 0.3 > 0.84;
      const bathy = fbm2D(lonCos * 4.0 + 2.2, ny * 7.5 + lonSin * 3.8 + 5.1, 2);
      const shelfMix = Math.max(0, Math.min(1, landMask * 1.45));
      const oceanR = 16 + bathy * 12 + shelfMix * 14;
      const oceanG = 54 + bathy * 19 + shelfMix * 26;
      const oceanB = 100 + bathy * 26 + shelfMix * 28;
      const oceanRough = 128;

      if (isPolarIce && (landMask > 0.34 || lat > 0.89)) {
        r = 228;
        g = 236;
        b = 242;
        rough = 192;
        bump = 138;
      } else if (landMask > 0.38) {
        const elevation = fbm2D(lonCos * 5.2 + 4.1, ny * 10 + lonSin * 4.7 + 1.9, 3);
        const moisture = fbm2D(lonCos * 3.1 + 9.4, ny * 6.5 + lonSin * 3.1 + 3.7, 2);
        const arid = Math.max(0, 1 - moisture * 1.65) * Math.exp(-Math.pow((lat - 0.28) / 0.24, 2));
        const highPeak = Math.max(0, (elevation - 0.58) / 0.3);

        let lr = 44 + moisture * 22 + elevation * 34;
        let lg = 96 + moisture * 28 + elevation * 24;
        let lb = 52 + elevation * 16;

        lr = lr * (1 - arid) + 172 * arid;
        lg = lg * (1 - arid) + 144 * arid;
        lb = lb * (1 - arid) + 98 * arid;

        lr = lr * (1 - highPeak * 0.88) + 230 * (highPeak * 0.88);
        lg = lg * (1 - highPeak * 0.88) + 234 * (highPeak * 0.88);
        lb = lb * (1 - highPeak * 0.88) + 238 * (highPeak * 0.88);

        const t = Math.max(0, Math.min(1, (landMask - 0.38) / 0.18));
        const shoreBlend = t * t * (3 - 2 * t);
        r = oceanR * (1 - shoreBlend) + lr * shoreBlend;
        g = oceanG * (1 - shoreBlend) + lg * shoreBlend;
        b = oceanB * (1 - shoreBlend) + lb * shoreBlend;
        rough = Math.round(oceanRough * (1 - shoreBlend) + 216 * shoreBlend);
        bump = Math.round(30 * (1 - shoreBlend) + (115 + elevation * 130) * shoreBlend);
      } else {
        r = oceanR;
        g = oceanG;
        b = oceanB;
        rough = oceanRough;
        bump = 16;
      }

      dImg.data[idx] = Math.max(0, Math.min(255, Math.round(r)));
      dImg.data[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      dImg.data[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      dImg.data[idx + 3] = 255;

      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;

      bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bump;
      bImg.data[idx + 3] = 255;
    }
    if (y % 24 === 23) await yieldRow();
  }

  dCtx.putImageData(dImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  await yieldRow();

  // Wispy faint high-altitude cloud shimmer texture (320x160 in yielded slices)
  const CW = 320;
  const CH = 160;
  const cloudCanvas = document.createElement("canvas");
  cloudCanvas.width = CW;
  cloudCanvas.height = CH;
  const cCtx = cloudCanvas.getContext("2d")!;
  const cImg = cCtx.createImageData(CW, CH);
  for (let y = 0; y < CH; y++) {
    const cNy = y / CH;
    for (let x = 0; x < CW; x++) {
      const idx = (y * CW + x) * 4;
      const cLon = (x / CW) * Math.PI * 2;
      const wisp = fbm2D(
        Math.cos(cLon) * 4.1 + Math.sin(cLon) * 1.7 + 1.3,
        cNy * 7.2 + Math.sin(cLon) * 3.1 + 2.1,
        3
      );
      const alpha = Math.max(0, (wisp - 0.56) / 0.26) * 125;
      cImg.data[idx] = 250;
      cImg.data[idx + 1] = 252;
      cImg.data[idx + 2] = 255;
      cImg.data[idx + 3] = Math.min(255, Math.round(alpha));
    }
    if (y % 40 === 39) await yieldRow();
  }
  cCtx.putImageData(cImg, 0, 0);

  const earthColorMap = new THREE.CanvasTexture(diffCanvas);
  earthColorMap.colorSpace = THREE.SRGBColorSpace;
  earthColorMap.wrapS = THREE.RepeatWrapping;
  const earthRoughnessMap = new THREE.CanvasTexture(roughCanvas);
  earthRoughnessMap.wrapS = THREE.RepeatWrapping;
  const earthBumpMap = new THREE.CanvasTexture(bumpCanvas);
  earthBumpMap.wrapS = THREE.RepeatWrapping;
  const earthHaloCloudsMap = new THREE.CanvasTexture(cloudCanvas);
  earthHaloCloudsMap.colorSpace = THREE.SRGBColorSpace;
  earthHaloCloudsMap.wrapS = THREE.RepeatWrapping;

  return { earthColorMap, earthRoughnessMap, earthBumpMap, earthHaloCloudsMap };
}

function buildMotherEarthMaps() {
  const W = 256;
  const H = 128;
  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = W;
  maskCanvas.height = H;
  const mCtx = maskCanvas.getContext("2d")!;
  mCtx.fillStyle = "#000000";
  mCtx.fillRect(0, 0, W, H);
  mCtx.fillStyle = "#ffffff";
  for (const poly of CONTINENT_POLYGONS) {
    mCtx.beginPath();
    poly.forEach(([lon, lat], idx) => {
      const x = ((lon + 180) / 360) * W;
      const y = ((90 - lat) / 180) * H;
      if (idx === 0) mCtx.moveTo(x, y);
      else mCtx.lineTo(x, y);
    });
    mCtx.closePath();
    mCtx.fill();
  }
  const maskData = mCtx.getImageData(0, 0, W, H).data;
  const diffCanvas = document.createElement("canvas");
  const roughCanvas = document.createElement("canvas");
  const bumpCanvas = document.createElement("canvas");
  diffCanvas.width = roughCanvas.width = bumpCanvas.width = W;
  diffCanvas.height = roughCanvas.height = bumpCanvas.height = H;
  const dCtx = diffCanvas.getContext("2d")!;
  const rCtx = roughCanvas.getContext("2d")!;
  const bCtx = bumpCanvas.getContext("2d")!;
  const dImg = dCtx.createImageData(W, H);
  const rImg = rCtx.createImageData(W, H);
  const bImg = bCtx.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    const ny = y / H;
    const lat = Math.abs(0.5 - ny) * 2;
    for (let x = 0; x < W; x++) {
      const idx = (y * W + x) * 4;
      const landMask = maskData[idx] / 255;
      let r = 18;
      let g = 58;
      let b = 104;
      let rough = 128;
      let bump = 16;
      if (lat > 0.86) {
        r = 228; g = 236; b = 242; rough = 192; bump = 138;
      } else if (landMask > 0.4) {
        r = 58; g = 112; b = 62; rough = 216; bump = 140;
      }
      dImg.data[idx] = r; dImg.data[idx + 1] = g; dImg.data[idx + 2] = b; dImg.data[idx + 3] = 255;
      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rough; rImg.data[idx + 3] = 255;
      bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bump; bImg.data[idx + 3] = 255;
    }
  }
  dCtx.putImageData(dImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  const cloudCanvas = document.createElement("canvas");
  cloudCanvas.width = 64;
  cloudCanvas.height = 32;
  const earthColorMap = new THREE.CanvasTexture(diffCanvas);
  earthColorMap.colorSpace = THREE.SRGBColorSpace;
  earthColorMap.wrapS = THREE.RepeatWrapping;
  const earthRoughnessMap = new THREE.CanvasTexture(roughCanvas);
  earthRoughnessMap.wrapS = THREE.RepeatWrapping;
  const earthBumpMap = new THREE.CanvasTexture(bumpCanvas);
  earthBumpMap.wrapS = THREE.RepeatWrapping;
  const earthHaloCloudsMap = new THREE.CanvasTexture(cloudCanvas);
  earthHaloCloudsMap.colorSpace = THREE.SRGBColorSpace;
  earthHaloCloudsMap.wrapS = THREE.RepeatWrapping;
  return { earthColorMap, earthRoughnessMap, earthBumpMap, earthHaloCloudsMap };
}

function buildDioramaSurfaceMaps() {
  // 1. Indian urban neighborhood tarmac with central yellow lane dashes, curb sweep dust, & crosswalk (crisp 512x1024)
  const roadCanvas = document.createElement("canvas");
  roadCanvas.width = 512;
  roadCanvas.height = 1024;
  const rCtx = roadCanvas.getContext("2d")!;

  rCtx.fillStyle = "#484d55";
  rCtx.fillRect(0, 0, 512, 1024);

  // Fine stone aggregate & monsoon-worn road texture
  for (let i = 0; i < 2400; i++) {
    rCtx.fillStyle = i % 3 === 0 ? "rgba(255,255,255,0.04)" : "rgba(18,22,28,0.065)";
    rCtx.fillRect(hash2(i, 1) * 512, hash2(i, 2) * 1024, 2, 2);
  }

  // Subtle dusty sandstone edge shoulders along gutters
  const leftGrad = rCtx.createLinearGradient(0, 0, 54, 0);
  leftGrad.addColorStop(0, "rgba(155, 138, 114, 0.34)");
  leftGrad.addColorStop(1, "rgba(155, 138, 114, 0)");
  rCtx.fillStyle = leftGrad;
  rCtx.fillRect(0, 0, 54, 1024);

  const rightGrad = rCtx.createLinearGradient(512, 0, 458, 0);
  rightGrad.addColorStop(0, "rgba(155, 138, 114, 0.34)");
  rightGrad.addColorStop(1, "rgba(155, 138, 114, 0)");
  rCtx.fillStyle = rightGrad;
  rCtx.fillRect(458, 0, 54, 1024);

  // Edge curb gutter shadow
  rCtx.fillStyle = "#343942";
  rCtx.fillRect(0, 0, 20, 1024);
  rCtx.fillRect(492, 0, 20, 1024);

  // Subtle outer white shoulder line + iconic warm Indian yellow broken central divider
  rCtx.fillStyle = "rgba(241, 240, 232, 0.62)";
  rCtx.fillRect(26, 0, 4, 1024);
  rCtx.fillRect(482, 0, 4, 1024);

  rCtx.fillStyle = "rgba(235, 178, 56, 0.88)";
  for (let y = 24; y < 1024; y += 88) {
    rCtx.fillRect(250, y, 12, 46);
  }

  // Crisp Zebra pedestrian crossing in foreground mid-street
  rCtx.fillStyle = "rgba(242, 240, 234, 0.80)";
  for (let x = 52; x < 460; x += 58) {
    rCtx.fillRect(x, 680, 34, 96);
  }

  const roadAlbedoMap = new THREE.CanvasTexture(roadCanvas);
  roadAlbedoMap.colorSpace = THREE.SRGBColorSpace;

  // 2. Iconic Indian municipal painted black-and-ochre kerbstone blocks
  const kerbCanvas = document.createElement("canvas");
  kerbCanvas.width = 128;
  kerbCanvas.height = 512;
  const kCtx = kerbCanvas.getContext("2d")!;
  for (let i = 0; i < 8; i++) {
    const isYellow = i % 2 === 0;
    kCtx.fillStyle = isYellow ? "#d9a232" : "#2f343d";
    kCtx.fillRect(0, i * 64, 128, 62);
    kCtx.fillStyle = "rgba(20, 24, 30, 0.25)";
    kCtx.fillRect(0, i * 64 + 62, 128, 2);
  }
  const kerbAlbedoMap = new THREE.CanvasTexture(kerbCanvas);
  kerbAlbedoMap.colorSpace = THREE.SRGBColorSpace;
  kerbAlbedoMap.wrapS = kerbAlbedoMap.wrapT = THREE.RepeatWrapping;
  kerbAlbedoMap.repeat.set(1, 5);

  // 3. Interlocking Indian sandstone-grey sidewalk paver blocks
  const pavCanvas = document.createElement("canvas");
  pavCanvas.width = 256;
  pavCanvas.height = 512;
  const pCtx = pavCanvas.getContext("2d")!;
  pCtx.fillStyle = "#d9d0c3";
  pCtx.fillRect(0, 0, 256, 512);
  pCtx.strokeStyle = "rgba(82, 74, 68, 0.24)";
  pCtx.lineWidth = 2;
  for (let y = 0; y < 512; y += 32) {
    pCtx.beginPath();
    pCtx.moveTo(0, y);
    pCtx.lineTo(256, y);
    pCtx.stroke();
    const rowShift = ((y / 32) % 2) * 32;
    for (let x = rowShift; x < 256; x += 64) {
      pCtx.beginPath();
      pCtx.moveTo(x, y);
      pCtx.lineTo(x, y + 32);
      pCtx.stroke();
    }
  }
  const pavementAlbedoMap = new THREE.CanvasTexture(pavCanvas);
  pavementAlbedoMap.colorSpace = THREE.SRGBColorSpace;
  pavementAlbedoMap.wrapS = pavementAlbedoMap.wrapT = THREE.RepeatWrapping;
  pavementAlbedoMap.repeat.set(1, 3);

  // 4. Three authentic Indian neighborhood mixed-use facades (pastel plaster + balcony grilles + shop shutters)
  const buildIndianFacade = (
    wallHex: string,
    trimHex: string,
    shutterHex: string,
    signHex: string,
    archedTop: boolean
  ) => {
    const fCanvas = document.createElement("canvas");
    fCanvas.width = 256;
    fCanvas.height = 512;
    const fCtx = fCanvas.getContext("2d")!;

    fCtx.fillStyle = wallHex;
    fCtx.fillRect(0, 0, 256, 512);

    // Subtle lime-plaster weathering & floor divider cornices
    fCtx.fillStyle = "rgba(60, 52, 46, 0.10)";
    for (let y = 16; y < 512; y += 132) {
      fCtx.fillRect(0, y, 256, 4);
    }

    const drawWindowBay = (x: number, y: number, warmLit: boolean) => {
      // Concrete chajja shade shadow underneath sill & hood
      fCtx.fillStyle = trimHex;
      fCtx.fillRect(x - 8, y - 10, 68, 7);
      fCtx.fillStyle = "rgba(40, 46, 54, 0.85)";
      if (archedTop) {
        fCtx.beginPath();
        fCtx.arc(x + 26, y + 18, 26, Math.PI, 0);
        fCtx.fillRect(x, y + 18, 52, 56);
        fCtx.fill();
      } else {
        fCtx.fillRect(x - 3, y - 3, 58, 78);
      }
      fCtx.fillStyle = warmLit ? "#f5cf87" : "#7e95ab";
      fCtx.fillRect(x + 2, y + 4, 48, 66);
      // Traditional window safety grille bars
      fCtx.fillStyle = "#363c46";
      for (let gx = x + 12; gx < x + 48; gx += 12) {
        fCtx.fillRect(gx, y + 4, 2, 66);
      }
      fCtx.fillRect(x + 2, y + 36, 48, 3);
    };

    drawWindowBay(30, 74, true);
    drawWindowBay(170, 74, false);
    drawWindowBay(30, 206, false);
    drawWindowBay(170, 206, true);

    // Ground floor mixed-use shop signboard band + corrugated rolling metal shutter
    fCtx.fillStyle = signHex;
    fCtx.fillRect(20, 366, 216, 26);
    fCtx.fillStyle = "rgba(255,255,255,0.65)";
    fCtx.fillRect(34, 376, 86, 6);
    fCtx.fillRect(136, 376, 64, 6);

    // Rolling shutter ribs
    fCtx.fillStyle = shutterHex;
    fCtx.fillRect(24, 398, 208, 114);
    fCtx.fillStyle = "rgba(20, 26, 32, 0.26)";
    for (let sy = 406; sy < 512; sy += 9) {
      fCtx.fillRect(24, sy, 208, 2);
    }

    const tex = new THREE.CanvasTexture(fCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  const facadeMaps = [
    buildIndianFacade("#e5c4a1", "#b88a63", "#4b7f6c", "#2d6a53", false),
    buildIndianFacade("#e6c0b8", "#c2867d", "#516c88", "#9e4d3e", true),
    buildIndianFacade("#cfdcd1", "#93ab97", "#7d8892", "#2d5f73", false),
  ];

  // 5. Soft feathered radial mist speck sprite for Stage 5 dissipation
  const sCanvas = document.createElement("canvas");
  sCanvas.width = 64;
  sCanvas.height = 64;
  const sCtx = sCanvas.getContext("2d")!;
  const grad = sCtx.createRadialGradient(32, 32, 1, 32, 32, 30);
  grad.addColorStop(0, "rgba(235, 242, 248, 0.95)");
  grad.addColorStop(0.45, "rgba(182, 208, 224, 0.5)");
  grad.addColorStop(1, "rgba(182, 208, 224, 0)");
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 64, 64);
  const softMistSprite = new THREE.CanvasTexture(sCanvas);
  softMistSprite.colorSpace = THREE.SRGBColorSpace;

  // 6. Feathered multi-lobe cloud puff sprite for airy, sunlit-and-shaded atmospheric clouds
  const cpCanvas = document.createElement("canvas");
  cpCanvas.width = 160;
  cpCanvas.height = 160;
  const cpCtx = cpCanvas.getContext("2d")!;
  const cpGrad = cpCtx.createRadialGradient(78, 70, 8, 80, 82, 74);
  cpGrad.addColorStop(0, "rgba(255, 255, 255, 0.92)");
  cpGrad.addColorStop(0.38, "rgba(234, 242, 250, 0.72)");
  cpGrad.addColorStop(0.72, "rgba(190, 208, 226, 0.28)");
  cpGrad.addColorStop(1, "rgba(190, 208, 226, 0)");
  cpCtx.fillStyle = cpGrad;
  cpCtx.fillRect(0, 0, 160, 160);
  const cloudPuffSprite = new THREE.CanvasTexture(cpCanvas);
  cloudPuffSprite.colorSpace = THREE.SRGBColorSpace;

  return {
    roadAlbedoMap,
    kerbAlbedoMap,
    pavementAlbedoMap,
    facadeMaps,
    softMistSprite,
    cloudPuffSprite,
  };
}

let cachedWorldBundle: EarthAndStreetTextures | null = null;
let worldWarmPromise: Promise<void> | null = null;

/**
 * Generates or returns module-cached 2D canvas textures for Section 4 Earth & street diorama.
 * Keeping CPU-backed CanvasTextures cached ensures SPA return to `/` is instant (~0ms).
 */
export function warmEarthAndStreetTextures(): void {
  if (typeof document === "undefined" || cachedWorldBundle) return;
  createEarthAndStreetTextures();
}

export function warmEarthAndStreetTexturesAsync(): Promise<void> {
  if (typeof document === "undefined" || cachedWorldBundle) return Promise.resolve();
  if (!worldWarmPromise) {
    worldWarmPromise = (async () => {
      const earth = await buildMotherEarthMapsAsync();
      if (cachedWorldBundle) return;
      const street = buildDioramaSurfaceMaps();
      cachedWorldBundle = {
        ...earth,
        ...street,
        dispose: () => {},
      };
    })();
  }
  return worldWarmPromise;
}

export function createEarthAndStreetTextures(): EarthAndStreetTextures {
  if (cachedWorldBundle) return cachedWorldBundle;
  const earth = buildMotherEarthMaps();
  const street = buildDioramaSurfaceMaps();

  cachedWorldBundle = {
    ...earth,
    ...street,
    // Intentionally retain cached CanvasTexture backing across SPA navigations
    dispose: () => {},
  };
  return cachedWorldBundle;
}
