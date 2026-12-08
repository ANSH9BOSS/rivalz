import * as THREE from 'three';
import type { QualityLevel } from '../../types/brand';

export interface RealmPbrAtlas {
  obsidianMap: THREE.CanvasTexture;
  obsidianNormal: THREE.CanvasTexture;
  obsidianRoughness: THREE.CanvasTexture;
  cryingEmissive: THREE.CanvasTexture;

  crystalNormal: THREE.CanvasTexture;
  crystalRoughness: THREE.CanvasTexture;

  castleStoneMap: THREE.CanvasTexture;
  castleStoneNormal: THREE.CanvasTexture;
  castleStoneRoughness: THREE.CanvasTexture;
  slateRoofMap: THREE.CanvasTexture;
  slateRoofNormal: THREE.CanvasTexture;
  lancetWindowMap: THREE.CanvasTexture;
  lancetWindowEmissive: THREE.CanvasTexture;

  basaltMap: THREE.CanvasTexture;
  basaltNormal: THREE.CanvasTexture;
  basaltRoughness: THREE.CanvasTexture;
  basaltEmissive: THREE.CanvasTexture;
  steelNormal: THREE.CanvasTexture;
  steelRoughness: THREE.CanvasTexture;

  wetFloorMap: THREE.CanvasTexture;
  wetFloorNormal: THREE.CanvasTexture;
  wetFloorRoughness: THREE.CanvasTexture;

  dispose: () => void;
}

function hash2d(x: number, y: number, seed: number): number {
  let n = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smoothNoise(x: number, y: number, period: number, seed: number): number {
  const x0 = ((Math.floor(x) % period) + period) % period;
  const y0 = ((Math.floor(y) % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y1 = (y0 + 1) % period;
  const tx = x - Math.floor(x);
  const ty = y - Math.floor(y);
  const ux = tx * tx * (3 - 2 * tx);
  const uy = ty * ty * (3 - 2 * ty);

  const a = hash2d(x0, y0, seed);
  const b = hash2d(x1, y0, seed);
  const c = hash2d(x0, y1, seed);
  const d = hash2d(x1, y1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function tileableFbm(
  u: number,
  v: number,
  basePeriod: number,
  octaves: number,
  seed: number,
): number {
  let val = 0;
  let amp = 0.5;
  let norm = 0;
  let period = basePeriod;
  for (let o = 0; o < octaves; o++) {
    val += amp * smoothNoise(u * period, v * period, period, seed + o * 97);
    norm += amp;
    amp *= 0.5;
    period *= 2;
  }
  return val / Math.max(0.0001, norm);
}

function configureTexture(
  canvas: HTMLCanvasElement,
  colorSpace: THREE.ColorSpace,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = colorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function bakeNormalFromHeight(
  heights: Float32Array,
  size: number,
  strength: number,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  const at = (x: number, y: number) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return heights[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = at(x - 1, y - 1);
      const t = at(x, y - 1);
      const tr = at(x + 1, y - 1);
      const l = at(x - 1, y);
      const r = at(x + 1, y);
      const bl = at(x - 1, y + 1);
      const b = at(x, y + 1);
      const br = at(x + 1, y + 1);

      const dX = tr + 2 * r + br - (tl + 2 * l + bl);
      const dY = bl + 2 * b + br - (tl + 2 * t + tr);

      let nx = -dX * strength;
      let ny = -dY * strength;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * size + x) * 4;
      data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return configureTexture(canvas, THREE.NoColorSpace, anisotropy, repeatX, repeatY);
}

function buildObsidianTextures(size: number, anisotropy: number) {
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d')!;
  const aImg = aCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const emissiveCanvas = document.createElement('canvas');
  emissiveCanvas.width = size;
  emissiveCanvas.height = size;
  const eCtx = emissiveCanvas.getContext('2d')!;
  const eImg = eCtx.createImageData(size, size);

  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n1 = tileableFbm(u, v, 6, 4, 101);
      const n2 = tileableFbm(u, v, 14, 3, 211);
      const ridge = 1 - Math.abs(n2 * 2 - 1);
      const fissure = Math.pow(Math.max(0, ridge), 5.5);

      // Subtle Minecraft-style blocky ashlar hint combined with volcanic glass ridges
      const gx = Math.abs(((u * 4) % 1) - 0.5) * 2;
      const gy = Math.abs(((v * 4) % 1) - 0.5) * 2;
      const bevel = Math.min(1, Math.min(1 - gx, 1 - gy) * 9.0);

      const h = (n1 * 0.55 + ridge * 0.35 - fissure * 0.45) * (0.7 + bevel * 0.3);
      heights[y * size + x] = h;

      const idx = (y * size + x) * 4;
      const baseR = Math.round(24 + n1 * 26 + ridge * 18);
      const baseG = Math.round(18 + n1 * 18 + ridge * 14);
      const baseB = Math.round(42 + n1 * 40 + ridge * 32);

      aImg.data[idx] = Math.min(255, baseR);
      aImg.data[idx + 1] = Math.min(255, baseG);
      aImg.data[idx + 2] = Math.min(255, baseB);
      aImg.data[idx + 3] = 255;

      const rough = Math.round(90 + (1 - ridge) * 100 - bevel * 20);
      rImg.data[idx] = rough;
      rImg.data[idx + 1] = rough;
      rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;

      // Purple crying-obsidian fissures
      const glow = Math.min(1, fissure * 1.45);
      eImg.data[idx] = Math.round(168 * glow);
      eImg.data[idx + 1] = Math.round(62 * glow);
      eImg.data[idx + 2] = Math.round(255 * glow);
      eImg.data[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  eCtx.putImageData(eImg, 0, 0);

  return {
    obsidianMap: configureTexture(albedoCanvas, THREE.SRGBColorSpace, anisotropy, 2, 2),
    obsidianNormal: bakeNormalFromHeight(heights, size, 3.2, anisotropy, 2, 2),
    obsidianRoughness: configureTexture(roughCanvas, THREE.NoColorSpace, anisotropy, 2, 2),
    cryingEmissive: configureTexture(emissiveCanvas, THREE.SRGBColorSpace, anisotropy, 2, 2),
  };
}

function buildCrystalTextures(size: number, anisotropy: number) {
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);
  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const streak = tileableFbm(u * 2.0, v * 0.5, 8, 3, 307);
      const band = 0.5 + 0.5 * Math.sin(v * Math.PI * 24 + streak * 3.0);
      heights[y * size + x] = streak * 0.65 + band * 0.35;

      const idx = (y * size + x) * 4;
      const rVal = Math.round(26 + streak * 44 + band * 16);
      rImg.data[idx] = rVal;
      rImg.data[idx + 1] = rVal;
      rImg.data[idx + 2] = rVal;
      rImg.data[idx + 3] = 255;
    }
  }
  rCtx.putImageData(rImg, 0, 0);

  return {
    crystalNormal: bakeNormalFromHeight(heights, size, 2.2, anisotropy, 1, 2),
    crystalRoughness: configureTexture(roughCanvas, THREE.NoColorSpace, anisotropy, 1, 2),
  };
}

function buildCastleTextures(size: number, anisotropy: number) {
  // White/silver carved ashlar blocks
  const stoneCanvas = document.createElement('canvas');
  stoneCanvas.width = size;
  stoneCanvas.height = size;
  const sCtx = stoneCanvas.getContext('2d')!;
  const sImg = sCtx.createImageData(size, size);

  const stoneRoughCanvas = document.createElement('canvas');
  stoneRoughCanvas.width = size;
  stoneRoughCanvas.height = size;
  const srCtx = stoneRoughCanvas.getContext('2d')!;
  const srImg = srCtx.createImageData(size, size);

  const stoneHeights = new Float32Array(size * size);

  const cols = 4;
  const rows = 8;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const rowIdx = Math.floor(v * rows);
    const localY = (v * rows) % 1;
    const rowShift = (rowIdx % 2) * 0.5;

    for (let x = 0; x < size; x++) {
      const u = x / size;
      const shiftedU = (u * cols + rowShift) % cols;
      const colIdx = Math.floor(shiftedU);
      const localX = shiftedU % 1;

      const blockTint = hash2d(colIdx, rowIdx, 401);
      const grain = tileableFbm(u, v, 8, 4, 419);

      const distEdgeX = Math.min(localX, 1 - localX);
      const distEdgeY = Math.min(localY, 1 - localY);
      const mortar = Math.min(1, Math.min(distEdgeX * 22, distEdgeY * 14));

      stoneHeights[y * size + x] = (grain * 0.45 + 0.55) * (0.25 + mortar * 0.75);

      const shade = 198 + blockTint * 24 + (grain - 0.5) * 28;
      const mortarFactor = 0.58 + mortar * 0.42;

      const idx = (y * size + x) * 4;
      sImg.data[idx] = Math.round(shade * mortarFactor * 0.96);
      sImg.data[idx + 1] = Math.round(shade * mortarFactor * 0.98);
      sImg.data[idx + 2] = Math.round(Math.min(255, shade * mortarFactor * 1.04));
      sImg.data[idx + 3] = 255;

      const rVal = Math.round(115 + (1 - mortar) * 90 + (grain - 0.5) * 40);
      srImg.data[idx] = rVal;
      srImg.data[idx + 1] = rVal;
      srImg.data[idx + 2] = rVal;
      srImg.data[idx + 3] = 255;
    }
  }
  sCtx.putImageData(sImg, 0, 0);
  srCtx.putImageData(srImg, 0, 0);

  // Dark slate roof shingles
  const slateCanvas = document.createElement('canvas');
  slateCanvas.width = size;
  slateCanvas.height = size;
  const slCtx = slateCanvas.getContext('2d')!;
  const slImg = slCtx.createImageData(size, size);
  const slateHeights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const rowIdx = Math.floor(v * 12);
    const localY = (v * 12) % 1;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const su = (u * 8 + (rowIdx % 2) * 0.5) % 8;
      const colIdx = Math.floor(su);
      const lx = su % 1;
      const tint = hash2d(colIdx, rowIdx, 509);
      const g = tileableFbm(u, v, 10, 3, 521);
      const seam = Math.min(1, Math.min(lx, 1 - lx) * 18) * Math.min(1, (1 - localY) * 10);

      slateHeights[y * size + x] = (localY * 0.55 + g * 0.45) * (0.35 + seam * 0.65);
      const idx = (y * size + x) * 4;
      const base = 36 + tint * 16 + g * 18;
      slImg.data[idx] = Math.round(base * (0.72 + seam * 0.28));
      slImg.data[idx + 1] = Math.round((base + 6) * (0.72 + seam * 0.28));
      slImg.data[idx + 2] = Math.round((base + 22) * (0.72 + seam * 0.28));
      slImg.data[idx + 3] = 255;
    }
  }
  slCtx.putImageData(slImg, 0, 0);

  // Warm ivory glowing gothic lancet windows
  const winW = Math.min(512, size);
  const winH = winW * 2;
  const winCanvas = document.createElement('canvas');
  winCanvas.width = winW;
  winCanvas.height = winH;
  const wCtx = winCanvas.getContext('2d')!;

  const winEmCanvas = document.createElement('canvas');
  winEmCanvas.width = winW;
  winEmCanvas.height = winH;
  const weCtx = winEmCanvas.getContext('2d')!;

  const drawWindow = (ctx: CanvasRenderingContext2D, darkFrame: boolean) => {
    ctx.fillStyle = darkFrame ? '#1E2233' : '#000000';
    ctx.fillRect(0, 0, winW, winH);

    const grad = ctx.createLinearGradient(0, 0, 0, winH);
    grad.addColorStop(0, '#FFF6DA');
    grad.addColorStop(0.55, '#FCD590');
    grad.addColorStop(1, '#E09A48');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(winW * 0.14, winH * 0.94);
    ctx.lineTo(winW * 0.14, winH * 0.34);
    ctx.quadraticCurveTo(winW * 0.16, winH * 0.12, winW * 0.5, winH * 0.05);
    ctx.quadraticCurveTo(winW * 0.84, winH * 0.12, winW * 0.86, winH * 0.34);
    ctx.lineTo(winW * 0.86, winH * 0.94);
    ctx.closePath();
    ctx.fill();

    // Gothic ironwork mullions & diamond lead lattice
    ctx.strokeStyle = darkFrame ? '#1B1E2B' : '#050508';
    ctx.lineWidth = Math.max(4, winW * 0.045);
    ctx.beginPath();
    ctx.moveTo(winW * 0.5, winH * 0.05);
    ctx.lineTo(winW * 0.5, winH * 0.94);
    ctx.moveTo(winW * 0.14, winH * 0.36);
    ctx.lineTo(winW * 0.86, winH * 0.36);
    ctx.moveTo(winW * 0.14, winH * 0.56);
    ctx.lineTo(winW * 0.86, winH * 0.56);
    ctx.moveTo(winW * 0.14, winH * 0.76);
    ctx.lineTo(winW * 0.86, winH * 0.76);
    ctx.stroke();
  };

  drawWindow(wCtx, true);
  drawWindow(weCtx, false);

  return {
    castleStoneMap: configureTexture(stoneCanvas, THREE.SRGBColorSpace, anisotropy, 2, 2),
    castleStoneNormal: bakeNormalFromHeight(stoneHeights, size, 2.8, anisotropy, 2, 2),
    castleStoneRoughness: configureTexture(stoneRoughCanvas, THREE.NoColorSpace, anisotropy, 2, 2),
    slateRoofMap: configureTexture(slateCanvas, THREE.SRGBColorSpace, anisotropy, 2, 2),
    slateRoofNormal: bakeNormalFromHeight(slateHeights, size, 2.4, anisotropy, 2, 2),
    lancetWindowMap: configureTexture(winCanvas, THREE.SRGBColorSpace, anisotropy, 1, 1),
    lancetWindowEmissive: configureTexture(winEmCanvas, THREE.SRGBColorSpace, anisotropy, 1, 1),
  };
}

function buildVolcanicAndSteelTextures(size: number, anisotropy: number) {
  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;
  const bImg = bCtx.createImageData(size, size);

  const brCanvas = document.createElement('canvas');
  brCanvas.width = size;
  brCanvas.height = size;
  const brCtx = brCanvas.getContext('2d')!;
  const brImg = brCtx.createImageData(size, size);

  const beCanvas = document.createElement('canvas');
  beCanvas.width = size;
  beCanvas.height = size;
  const beCtx = beCanvas.getContext('2d')!;
  const beImg = beCtx.createImageData(size, size);

  const bHeights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const rock = tileableFbm(u, v, 8, 4, 601);
      const cracks = tileableFbm(u, v, 10, 3, 617);
      const ridge = 1 - Math.abs(cracks * 2 - 1);
      const magmaLine = Math.pow(Math.max(0, ridge), 6.5);

      bHeights[y * size + x] = rock * 0.7 - magmaLine * 0.65;
      const idx = (y * size + x) * 4;

      const shade = 22 + rock * 28;
      bImg.data[idx] = Math.round(shade * 1.15);
      bImg.data[idx + 1] = Math.round(shade * 0.92);
      bImg.data[idx + 2] = Math.round(shade * 0.94);
      bImg.data[idx + 3] = 255;

      const rVal = Math.round(145 + rock * 85);
      brImg.data[idx] = rVal;
      brImg.data[idx + 1] = rVal;
      brImg.data[idx + 2] = rVal;
      brImg.data[idx + 3] = 255;

      const heat = Math.min(1, magmaLine * 1.6);
      beImg.data[idx] = Math.round(255 * heat);
      beImg.data[idx + 1] = Math.round(108 * Math.pow(heat, 1.3));
      beImg.data[idx + 2] = Math.round(20 * heat);
      beImg.data[idx + 3] = 255;
    }
  }
  bCtx.putImageData(bImg, 0, 0);
  brCtx.putImageData(brImg, 0, 0);
  beCtx.putImageData(beImg, 0, 0);

  // Forged brushed Damascus steel
  const stRoughCanvas = document.createElement('canvas');
  stRoughCanvas.width = size;
  stRoughCanvas.height = size;
  const stCtx = stRoughCanvas.getContext('2d')!;
  const stImg = stCtx.createImageData(size, size);
  const stHeights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const warp = tileableFbm(u, v, 5, 3, 701);
      const bands = 0.5 + 0.5 * Math.sin((u * 14 + warp * 4.5) * Math.PI * 2);
      const microBrush = hash2d(x, y >> 1, 719) * 0.15;
      stHeights[y * size + x] = bands * 0.75 + microBrush;

      const idx = (y * size + x) * 4;
      const r = Math.round(52 + bands * 54 + microBrush * 40);
      stImg.data[idx] = r;
      stImg.data[idx + 1] = r;
      stImg.data[idx + 2] = r;
      stImg.data[idx + 3] = 255;
    }
  }
  stCtx.putImageData(stImg, 0, 0);

  return {
    basaltMap: configureTexture(bCanvas, THREE.SRGBColorSpace, anisotropy, 2, 2),
    basaltNormal: bakeNormalFromHeight(bHeights, size, 3.4, anisotropy, 2, 2),
    basaltRoughness: configureTexture(brCanvas, THREE.NoColorSpace, anisotropy, 2, 2),
    basaltEmissive: configureTexture(beCanvas, THREE.SRGBColorSpace, anisotropy, 2, 2),
    steelNormal: bakeNormalFromHeight(stHeights, size, 1.5, anisotropy, 1, 2),
    steelRoughness: configureTexture(stRoughCanvas, THREE.NoColorSpace, anisotropy, 1, 2),
  };
}

function buildWetFloorTextures(size: number, anisotropy: number) {
  const fCanvas = document.createElement('canvas');
  fCanvas.width = size;
  fCanvas.height = size;
  const fCtx = fCanvas.getContext('2d')!;
  const fImg = fCtx.createImageData(size, size);

  const frCanvas = document.createElement('canvas');
  frCanvas.width = size;
  frCanvas.height = size;
  const frCtx = frCanvas.getContext('2d')!;
  const frImg = frCtx.createImageData(size, size);

  const fHeights = new Float32Array(size * size);
  const grid = 8;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const row = Math.floor(v * grid);
    const ly = (v * grid) % 1;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const col = Math.floor(u * grid);
      const lx = (u * grid) % 1;

      const stoneTone = hash2d(col, row, 809);
      const detail = tileableFbm(u, v, 10, 4, 823);
      const puddleNoise = tileableFbm(u, v, 3, 3, 839);
      const puddleMask = Math.max(0, Math.min(1, (puddleNoise - 0.44) / 0.24));

      const distX = Math.min(lx, 1 - lx);
      const distY = Math.min(ly, 1 - ly);
      const joint = Math.min(1, Math.min(distX * 22, distY * 22));

      // Wet puddles flatten surface height slightly for realistic glossy specular puddles
      const dryHeight = (detail * 0.55 + stoneTone * 0.25) * (0.35 + joint * 0.65);
      fHeights[y * size + x] = dryHeight * (1 - puddleMask * 0.88);

      const idx = (y * size + x) * 4;
      const cVal = Math.round((22 + stoneTone * 16 + detail * 20) * (0.55 + joint * 0.45));
      fImg.data[idx] = cVal;
      fImg.data[idx + 1] = cVal;
      fImg.data[idx + 2] = Math.round(cVal * 1.18);
      fImg.data[idx + 3] = 255;

      // Wet puddle basins: ultra-low roughness (~12), dry raised stone tiles (~195)
      const dryRough = 165 + detail * 55;
      const wetRough = 12;
      const rVal = Math.round(dryRough * (1 - puddleMask) + wetRough * puddleMask);
      frImg.data[idx] = rVal;
      frImg.data[idx + 1] = rVal;
      frImg.data[idx + 2] = rVal;
      frImg.data[idx + 3] = 255;
    }
  }

  fCtx.putImageData(fImg, 0, 0);
  frCtx.putImageData(frImg, 0, 0);

  return {
    wetFloorMap: configureTexture(fCanvas, THREE.SRGBColorSpace, anisotropy, 4, 3),
    wetFloorNormal: bakeNormalFromHeight(fHeights, size, 2.4, anisotropy, 4, 3),
    wetFloorRoughness: configureTexture(frCanvas, THREE.NoColorSpace, anisotropy, 4, 3),
  };
}

export function createRealmPbrAtlas(
  quality: QualityLevel,
  maxAnisotropy = 8,
): RealmPbrAtlas {
  const isUltra = quality === 'ultra';
  const isHigh = quality === 'high';
  const size = isUltra ? 1024 : isHigh ? 512 : 256;
  const floorSize = isUltra ? 1024 : isHigh ? 512 : 256;
  const aniso = Math.min(maxAnisotropy, isUltra ? 16 : isHigh ? 8 : 4);

  const obsidian = buildObsidianTextures(size, aniso);
  const crystal = buildCrystalTextures(Math.min(512, size), aniso);
  const castle = buildCastleTextures(size, aniso);
  const volcanic = buildVolcanicAndSteelTextures(size, aniso);
  const floor = buildWetFloorTextures(floorSize, aniso);

  const allTextures: THREE.Texture[] = [
    obsidian.obsidianMap,
    obsidian.obsidianNormal,
    obsidian.obsidianRoughness,
    obsidian.cryingEmissive,
    crystal.crystalNormal,
    crystal.crystalRoughness,
    castle.castleStoneMap,
    castle.castleStoneNormal,
    castle.castleStoneRoughness,
    castle.slateRoofMap,
    castle.slateRoofNormal,
    castle.lancetWindowMap,
    castle.lancetWindowEmissive,
    volcanic.basaltMap,
    volcanic.basaltNormal,
    volcanic.basaltRoughness,
    volcanic.basaltEmissive,
    volcanic.steelNormal,
    volcanic.steelRoughness,
    floor.wetFloorMap,
    floor.wetFloorNormal,
    floor.wetFloorRoughness,
  ];

  return {
    ...obsidian,
    ...crystal,
    ...castle,
    ...volcanic,
    ...floor,
    dispose: () => {
      allTextures.forEach((t) => t.dispose());
    },
  };
}
