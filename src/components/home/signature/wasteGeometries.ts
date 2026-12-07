import * as THREE from "three";

export function mulberry32(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Folded, dog-eared crumpled civic paper sheet (distinct creases, natural silhouette).
 */
export function createFoldedPaperGeometry(
  width = 0.56,
  height = 0.44,
  seed = 13
): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, height, 10, 10);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const diag = x * 0.8 + y * 0.6;
    const creaseA = Math.abs(Math.sin(diag * 8.5 + seed)) * 0.068;
    const creaseB = Math.sin(x * 13 - seed * 0.7) * Math.cos(y * 11 + seed) * 0.042;
    const edgeCurl = Math.pow(Math.max(0, x / (width * 0.5)), 2) * 0.095;
    pos.setZ(i, creaseA + creaseB + edgeCurl);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Crumpled balled paper wad with faceted angular origami ridges.
 */
export function createCrumpledPaperWadGeometry(radius = 0.19, seed = 7): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const fold =
      1 +
      Math.sin(x * 19 + seed) * 0.22 +
      Math.cos(y * 23 - seed * 1.4) * 0.18 +
      Math.sin(z * 17 + seed * 0.6) * 0.16;
    // Slightly flatten bottom-to-top asymmetry
    pos.setXYZ(i, x * fold, y * fold * 0.82, z * fold);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Detailed PET bottle LatheGeometry (ribbed barrel, tapered neck, base petaloid curve).
 */
export function createPlasticBottleGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.088, 0.008),
    new THREE.Vector2(0.094, 0.042),
    new THREE.Vector2(0.084, 0.13),
    new THREE.Vector2(0.092, 0.175),
    new THREE.Vector2(0.083, 0.22),
    new THREE.Vector2(0.092, 0.265),
    new THREE.Vector2(0.086, 0.34),
    new THREE.Vector2(0.044, 0.42),
    new THREE.Vector2(0.033, 0.465),
    new THREE.Vector2(0.042, 0.478), // neck ring
    new THREE.Vector2(0.032, 0.49),
    new THREE.Vector2(0.0, 0.51),
  ];
  return new THREE.LatheGeometry(pts, 24);
}

/**
 * Squeeze-dented PET bottle variation (organic asymmetric indent).
 */
export function createDentedBottleGeometry(seed = 2.4): THREE.BufferGeometry {
  const geo = createPlasticBottleGeometry();
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (y > 0.08 && y < 0.36) {
      const a = Math.atan2(z, x);
      const mid = Math.sin(((y - 0.08) / 0.28) * Math.PI);
      const crush = Math.max(0, Math.cos(a - seed)) * mid * 0.36;
      const scale = Math.max(0.55, 1 - crush);
      pos.setX(i, x * scale);
      pos.setZ(i, z * (1 + crush * 0.18));
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Recognizable aluminum beverage can with neck taper, rim chime, and waist crush dent.
 */
export function createCrushedCanGeometry(seed = 1.7): THREE.BufferGeometry {
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.068, 0.0),
    new THREE.Vector2(0.082, 0.024),
    new THREE.Vector2(0.082, 0.265),
    new THREE.Vector2(0.069, 0.305),
    new THREE.Vector2(0.073, 0.318),
    new THREE.Vector2(0.064, 0.312),
    new THREE.Vector2(0.0, 0.308),
  ];
  const geo = new THREE.LatheGeometry(profile, 24);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (y > 0.03 && y < 0.265) {
      const angle = Math.atan2(z, x);
      const belly = Math.sin(((y - 0.03) / 0.235) * Math.PI);
      const primaryDent = Math.max(0, Math.cos(angle - seed)) * belly * 0.42;
      const crease = Math.sin(y * 34 + seed) * belly * 0.05;
      const pinch = Math.max(0.48, 1 - primaryDent + crease);
      pos.setX(i, x * pinch);
      pos.setZ(i, z * pinch);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Bent & torn corrugated cardboard carton flap piece.
 */
export function createBentCardboardGeometry(
  w = 0.62,
  h = 0.42,
  thickness = 0.024,
  seed = 3
): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(w, thickness, h, 8, 1, 6);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Sharp fold along x = 0.08
    if (x > 0.08) {
      const dist = x - 0.08;
      pos.setY(i, y + dist * (0.45 + (seed % 3) * 0.15));
      pos.setX(i, 0.08 + dist * 0.88);
    }
    // Slight uneven tear notch on far corner
    if (x < -w * 0.25 && z > h * 0.2) {
      pos.setZ(i, z - 0.07 * Math.sin(seed + x * 10));
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Tapered takeaway paper coffee cup with rolled rim lip.
 */
export function createPaperCupGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.068, 0.0),
    new THREE.Vector2(0.098, 0.29),
    new THREE.Vector2(0.105, 0.305),
    new THREE.Vector2(0.094, 0.31),
    new THREE.Vector2(0.092, 0.295),
    new THREE.Vector2(0.064, 0.015),
    new THREE.Vector2(0.0, 0.015),
  ];
  return new THREE.LatheGeometry(pts, 24);
}

/**
 * Crinkled flattened foil snack sachet pouch sealed at ends.
 */
export function createFoilPouchGeometry(w = 0.36, h = 0.46, seed = 9): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(w, 0.075, h, 8, 2, 10);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nz = Math.abs(z) / (h * 0.5);
    const pillow = Math.max(0.08, Math.cos(nz * Math.PI * 0.5));
    const crinkle = Math.sin(x * 24 + seed) * Math.cos(z * 18 - seed) * 0.018;
    pos.setY(i, y * pillow + crinkle);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted smooth curved leaf blade geometry used selectively on slender renewal branches.
 */
export function createSelectiveLeafGeometry(width = 0.12, length = 0.24): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, length, 6, 10);
  geo.translate(0, length * 0.5, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = y / length;
    const widthProfile = Math.sin(Math.pow(u, 0.55) * Math.PI) * (1 - u * 0.22);
    const nx = x * widthProfile;
    const midribFold = Math.abs(nx) * 0.26;
    const archDrop = -Math.pow(u, 1.9) * length * 0.28;
    pos.setX(i, nx);
    pos.setZ(i, archDrop + midribFold);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Delicate 5-petal cupped flower blossom for selective botanical branch tips.
 */
export function createSculptedBlossomGeometry(radius = 0.065): THREE.BufferGeometry {
  const positions: number[] = [];
  for (let p = 0; p < 5; p++) {
    const a0 = (p / 5) * Math.PI * 2;
    const aL = a0 - 0.34;
    const aR = a0 + 0.34;
    const c: [number, number, number] = [0, 0, 0];
    const l: [number, number, number] = [Math.cos(aL) * radius * 0.55, Math.sin(aL) * radius * 0.55, radius * 0.22];
    const r: [number, number, number] = [Math.cos(aR) * radius * 0.55, Math.sin(aR) * radius * 0.55, radius * 0.22];
    const tip: [number, number, number] = [Math.cos(a0) * radius, Math.sin(a0) * radius, radius * 0.34];
    positions.push(...c, ...l, ...tip, ...c, ...tip, ...r);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}
