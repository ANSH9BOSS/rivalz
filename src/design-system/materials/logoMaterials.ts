import * as THREE from 'three';
import type { QualityLevel } from '../../types/brand';

export interface RivalzLogoMaterialSet {
  rivalzTriplet: [THREE.Material, THREE.Material, THREE.Material];
  smpTriplet: [THREE.Material, THREE.Material, THREE.Material];
  blackOutline: THREE.Material;
  purpleBorder: THREE.Material;
  rivalzFront: THREE.MeshPhysicalMaterial;
  rivalzSide: THREE.MeshStandardMaterial;
  rivalzBevel: THREE.MeshPhysicalMaterial;
  smpFront: THREE.MeshPhysicalMaterial;
  purpleBorderMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 48271) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Ultra-HD (4096x2048 on Ultra) RIVALZ front surface (sRGB).
 * Reproduces the authentic official logo's vibrant electric purple & magenta depth
 * with sharp crystalline facet specular bands — never flat grey or pastel pink.
 */
function createRivalzSurfaceTexture(
  width: number,
  height: number,
  anisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Rich saturated royal-violet -> electric-purple -> deep amethyst body
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0.0, '#D46EFF');
    grad.addColorStop(0.16, '#AD3BFF');
    grad.addColorStop(0.44, '#8824F0');
    grad.addColorStop(0.72, '#6214C7');
    grad.addColorStop(1.0, '#360978');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Subtle magenta radiance across lower-mid crystalline shoulder
    const magentaGlow = ctx.createLinearGradient(0, height * 0.45, 0, height * 0.92);
    magentaGlow.addColorStop(0.0, 'rgba(224, 64, 251, 0.0)');
    magentaGlow.addColorStop(0.45, 'rgba(218, 62, 248, 0.28)');
    magentaGlow.addColorStop(1.0, 'rgba(54, 9, 120, 0.0)');
    ctx.fillStyle = magentaGlow;
    ctx.fillRect(0, height * 0.45, width, height * 0.47);

    // Crisp angular crystalline specular sheen facets matching official Rivalz artwork
    const drawCrystalBeam = (
      xTop: number,
      wTop: number,
      slant: number,
      alphaPeak: number,
    ) => {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(xTop * width, 0);
      ctx.lineTo((xTop + wTop) * width, 0);
      ctx.lineTo((xTop + wTop + slant) * width, height);
      ctx.lineTo((xTop + slant) * width, height);
      ctx.closePath();

      const sheen = ctx.createLinearGradient(0, 0, 0, height);
      sheen.addColorStop(0.0, `rgba(255, 246, 255, ${alphaPeak})`);
      sheen.addColorStop(0.32, `rgba(242, 202, 255, ${alphaPeak * 0.68})`);
      sheen.addColorStop(0.65, `rgba(214, 130, 255, ${alphaPeak * 0.25})`);
      sheen.addColorStop(1.0, 'rgba(136, 36, 240, 0.0)');
      ctx.fillStyle = sheen;
      ctx.fill();
      ctx.restore();
    };

    drawCrystalBeam(0.06, 0.085, 0.14, 0.48);
    drawCrystalBeam(0.28, 0.095, 0.15, 0.44);
    drawCrystalBeam(0.54, 0.11, 0.16, 0.46);
    drawCrystalBeam(0.8, 0.08, 0.13, 0.42);

    // Crisp top bevel rim illumination
    const topRim = ctx.createLinearGradient(0, 0, 0, height * 0.14);
    topRim.addColorStop(0.0, 'rgba(255, 250, 255, 0.44)');
    topRim.addColorStop(1.0, 'rgba(255, 250, 255, 0.0)');
    ctx.fillStyle = topRim;
    ctx.fillRect(0, 0, width, height * 0.14);

    // Subtle crystalline micro-grain (no blurry pixel blocks)
    const rand = seededRand(71043);
    const step = Math.max(4, Math.floor(width / 384));
    for (let y = 0; y < height; y += step * 2) {
      for (let x = 0; x < width; x += step * 2) {
        const n = rand();
        if (n > 0.74) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.022)';
          ctx.fillRect(x, y, step, step);
        } else if (n < 0.22) {
          ctx.fillStyle = 'rgba(24, 6, 48, 0.035)';
          ctx.fillRect(x, y, step, step);
        }
      }
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}

/**
 * High-resolution SMP front surface (sRGB):
 * Crisp luminous alabaster white upper half transitioning cleanly into saturated violet below.
 */
function createSmpSurfaceTexture(
  width: number,
  height: number,
  anisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0.0, '#FFFFFF');
    grad.addColorStop(0.46, '#F4EEFF');
    grad.addColorStop(0.56, '#CC92FF');
    grad.addColorStop(0.76, '#8623ED');
    grad.addColorStop(1.0, '#410D84');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Subtle crisp angular white crystal sheen across SMP
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(width * 0.22, 0);
    ctx.lineTo(width * 0.36, 0);
    ctx.lineTo(width * 0.52, height);
    ctx.lineTo(width * 0.38, height);
    ctx.closePath();
    const sheen = ctx.createLinearGradient(0, 0, 0, height);
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0.38)');
    sheen.addColorStop(1, 'rgba(216, 160, 255, 0.08)');
    ctx.fillStyle = sheen;
    ctx.fill();
    ctx.restore();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Crisp mineral amethyst roughness & Sobel tangent-space normal maps (linear NoColorSpace).
 */
function createMineralDetailMaps(
  size: number,
  anisotropy: number,
): { roughnessMap: THREE.CanvasTexture; normalMap: THREE.CanvasTexture } {
  const rand = seededRand(51923);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const wave =
        Math.sin((x / size) * Math.PI * 18 + (y / size) * Math.PI * 8) * 0.25;
      const micro = (rand() - 0.5) * 0.32;
      const h = 0.5 + wave * 0.35 + micro;
      heights[y * size + x] = h;

      const idx = (y * size + x) * 4;
      const rVal = Math.max(40, Math.min(180, Math.round(78 + h * 48)));
      rImg.data[idx] = rVal;
      rImg.data[idx + 1] = rVal;
      rImg.data[idx + 2] = rVal;
      rImg.data[idx + 3] = 255;
    }
  }
  rCtx.putImageData(rImg, 0, 0);

  const normCanvas = document.createElement('canvas');
  normCanvas.width = size;
  normCanvas.height = size;
  const nCtx = normCanvas.getContext('2d')!;
  const nImg = nCtx.createImageData(size, size);

  const at = (x: number, y: number) =>
    heights[((y % size) + size) % size * size + (((x % size) + size) % size)];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dX = at(x + 1, y) - at(x - 1, y);
      const dY = at(x, y + 1) - at(x, y - 1);
      let nx = -dX * 1.1;
      let ny = -dY * 1.1;
      let nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
      nx *= inv;
      ny *= inv;
      nz *= inv;

      const idx = (y * size + x) * 4;
      nImg.data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.generateMipmaps = true;
  roughnessMap.minFilter = THREE.LinearMipmapLinearFilter;
  roughnessMap.anisotropy = anisotropy;

  const normalMap = new THREE.CanvasTexture(normCanvas);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.generateMipmaps = true;
  normalMap.minFilter = THREE.LinearMipmapLinearFilter;
  normalMap.anisotropy = anisotropy;

  return { roughnessMap, normalMap };
}

export function createRivalzLogoMaterials(
  quality: QualityLevel,
  maxAnisotropy = 8,
): RivalzLogoMaterialSet {
  const isUltra = quality === 'ultra';
  const isHigh = quality === 'high';
  const isLightweight = quality === 'low' || quality === 'minimal';

  const aniso = Math.min(maxAnisotropy, isUltra ? 16 : isHigh ? 8 : 4);
  const frontW = isUltra ? 4096 : isHigh ? 2048 : isLightweight ? 1024 : 2048;
  const frontH = Math.floor(frontW / 2);
  const smpW = isUltra ? 2048 : isHigh ? 1024 : 512;
  const smpH = Math.floor(smpW / 2);
  const detailSize = isUltra ? 512 : 256;

  const rivalzTexture = createRivalzSurfaceTexture(frontW, frontH, aniso);
  const smpTexture = createSmpSurfaceTexture(smpW, smpH, aniso);
  const { roughnessMap, normalMap } = createMineralDetailMaps(detailSize, aniso);

  // High-gloss anodized amethyst physical crystal finish with anisotropic bevel shimmer
  const rivalzFront = new THREE.MeshPhysicalMaterial({
    map: rivalzTexture,
    roughnessMap: isLightweight ? null : roughnessMap,
    normalMap: isLightweight ? null : normalMap,
    normalScale: new THREE.Vector2(0.18, 0.18),
    roughness: 0.24,
    metalness: 0.22,
    clearcoat: 0.92,
    clearcoatRoughness: 0.08,
    anisotropy: isLightweight ? 0 : 0.45,
    ior: 1.55,
    emissive: new THREE.Color('#340A6E'),
    emissiveIntensity: 0.22,
    envMapIntensity: 1.05,
  });

  // Rich deep violet extruded sides (zero grey wash-out)
  const rivalzSide = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#2B075C'),
    roughnessMap: isLightweight ? null : roughnessMap,
    normalMap: isLightweight ? null : normalMap,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughness: 0.36,
    metalness: 0.36,
    emissive: new THREE.Color('#1B043D'),
    emissiveIntensity: 0.22,
    envMapIntensity: 0.92,
  });

  // Crisp luminous chamfered bevel catchlights
  const rivalzBevel = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#CB7BFF'),
    roughness: 0.16,
    metalness: 0.42,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    emissive: new THREE.Color('#4B128C'),
    emissiveIntensity: 0.2,
    envMapIntensity: 1.25,
  });

  const smpFront = new THREE.MeshPhysicalMaterial({
    map: smpTexture,
    roughnessMap: isLightweight ? null : roughnessMap,
    normalMap: isLightweight ? null : normalMap,
    normalScale: new THREE.Vector2(0.14, 0.14),
    roughness: 0.22,
    metalness: 0.18,
    clearcoat: 0.88,
    clearcoatRoughness: 0.09,
    emissive: new THREE.Color('#250B4A'),
    emissiveIntensity: 0.14,
    envMapIntensity: 0.96,
  });

  const smpSide = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#280756'),
    roughnessMap: isLightweight ? null : roughnessMap,
    roughness: 0.38,
    metalness: 0.34,
    emissive: new THREE.Color('#180338'),
    emissiveIntensity: 0.18,
    envMapIntensity: 0.85,
  });

  const smpBevel = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#F5EEFF'),
    roughness: 0.18,
    metalness: 0.26,
    clearcoat: 0.85,
    envMapIntensity: 1.15,
  });

  const blackOutline = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#08070B'),
    roughness: 0.78,
    metalness: 0.1,
    envMapIntensity: 0.36,
  });

  const purpleBorderMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#7B1CE6'),
    roughness: 0.32,
    metalness: 0.28,
    emissive: new THREE.Color('#42117A'),
    emissiveIntensity: 0.26,
    envMapIntensity: 0.85,
  });

  return {
    rivalzTriplet: [rivalzFront, rivalzSide, rivalzBevel],
    smpTriplet: [smpFront, smpSide, smpBevel],
    blackOutline,
    purpleBorder: purpleBorderMat,
    rivalzFront,
    rivalzSide,
    rivalzBevel,
    smpFront,
    purpleBorderMat,
    dispose: () => {
      rivalzFront.dispose();
      rivalzSide.dispose();
      rivalzBevel.dispose();
      smpFront.dispose();
      smpSide.dispose();
      smpBevel.dispose();
      blackOutline.dispose();
      purpleBorderMat.dispose();
      rivalzTexture.dispose();
      smpTexture.dispose();
      roughnessMap.dispose();
      normalMap.dispose();
    },
  };
}
