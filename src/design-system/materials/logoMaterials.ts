import * as THREE from 'three';
import type { QualityLevel } from '../../types/brand';

export interface RivalzLogoMaterialSet {
  rivalzTriplet: [THREE.Material, THREE.Material, THREE.Material];
  smpTriplet: [THREE.Material, THREE.Material, THREE.Material];
  blackOutline: THREE.Material;
  purpleBorder: THREE.Material;
  rivalzFront: THREE.MeshStandardMaterial;
  rivalzSide: THREE.MeshStandardMaterial;
  rivalzBevel: THREE.MeshStandardMaterial;
  smpFront: THREE.MeshStandardMaterial;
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
 * High-resolution (up to 4096x2048) RIVALZ front surface (sRGB).
 * Saturated electric purple to deep amethyst vertical depth with subtle
 * mineral tonal variation — zero cheap pastel pink or artificial diagonal stripes.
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
    // Rich saturated electric purple gradient aligned to the original artwork
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0.0, '#C56BFF');
    grad.addColorStop(0.14, '#A83EF9');
    grad.addColorStop(0.42, '#8429E8');
    grad.addColorStop(0.76, '#5D15B8');
    grad.addColorStop(1.0, '#35105E');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Subtle crisp architectural band luminance across upper-middle crest
    const crestGrad = ctx.createLinearGradient(0, 0, 0, height * 0.55);
    crestGrad.addColorStop(0.0, 'rgba(244, 232, 255, 0.20)');
    crestGrad.addColorStop(0.45, 'rgba(186, 112, 255, 0.08)');
    crestGrad.addColorStop(1.0, 'rgba(53, 16, 94, 0)');
    ctx.fillStyle = crestGrad;
    ctx.fillRect(0, 0, width, height * 0.55);

    // Subtle mineral micro-variation (crisp, zero blurry noise)
    const rand = seededRand(71043);
    const step = Math.max(4, Math.floor(width / 256));
    for (let y = 0; y < height; y += step * 2) {
      for (let x = 0; x < width; x += step * 2) {
        const n = rand();
        if (n > 0.72) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
          ctx.fillRect(x, y, step, step);
        } else if (n < 0.24) {
          ctx.fillStyle = 'rgba(18, 8, 34, 0.04)';
          ctx.fillRect(x, y, step, step);
        }
      }
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}

/**
 * High-resolution SMP front surface (sRGB):
 * Crisp off-white / alabaster upper face transitioning into saturated violet lower face,
 * matching the original Rivalz SMP emblem proportions.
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
    grad.addColorStop(0.0, '#FBF9FF');
    grad.addColorStop(0.42, '#F4F2F7');
    grad.addColorStop(0.52, '#C796FA');
    grad.addColorStop(0.72, '#8429E8');
    grad.addColorStop(1.0, '#3D0F73');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    const rand = seededRand(88319);
    const step = Math.max(3, Math.floor(width / 256));
    for (let y = 0; y < height; y += step * 2) {
      for (let x = 0; x < width; x += step * 2) {
        if (rand() > 0.76) {
          ctx.fillStyle = 'rgba(53, 16, 94, 0.024)';
          ctx.fillRect(x, y, step, step);
        }
      }
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Fine mineral amethyst/obsidian roughness & micro-bump maps (linear NoColorSpace).
 */
function createMineralDetailMaps(
  size: number,
  anisotropy: number,
): { roughnessMap: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const rand = seededRand(51923);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  if (rCtx && bCtx) {
    rCtx.fillStyle = 'rgb(112, 112, 112)';
    rCtx.fillRect(0, 0, size, size);

    bCtx.fillStyle = 'rgb(128, 128, 128)';
    bCtx.fillRect(0, 0, size, size);

    const cell = Math.max(2, Math.floor(size / 128));
    for (let y = 0; y < size; y += cell) {
      for (let x = 0; x < size; x += cell) {
        const n = rand();
        const rVal = Math.floor(88 + n * 48);
        rCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
        rCtx.fillRect(x, y, cell, cell);

        const bVal = Math.floor(114 + n * 28);
        bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
        bCtx.fillRect(x, y, cell, cell);
      }
    }

    // Fine directional mineral striations
    for (let i = 0; i < 64; i++) {
      const y = rand() * size;
      rCtx.fillStyle =
        rand() > 0.5 ? 'rgba(145, 145, 145, 0.14)' : 'rgba(72, 72, 72, 0.14)';
      rCtx.fillRect(0, y, size, 1.5);
    }
  }

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = anisotropy;

  return { roughnessMap, bumpMap };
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
  const detailSize = isUltra ? 1024 : isHigh ? 512 : 256;

  const rivalzTexture = createRivalzSurfaceTexture(frontW, frontH, aniso);
  const smpTexture = createSmpSurfaceTexture(smpW, smpH, aniso);
  const { roughnessMap, bumpMap } = createMineralDetailMaps(detailSize, aniso);

  // Satin mineral-anodized amethyst front surfaces (crisp, non-plastic)
  const rivalzFront = new THREE.MeshStandardMaterial({
    map: rivalzTexture,
    roughnessMap: isLightweight ? null : roughnessMap,
    bumpMap: isLightweight ? null : bumpMap,
    bumpScale: 0.008,
    roughness: 0.42,
    metalness: 0.26,
    emissive: new THREE.Color('#27084E'),
    emissiveIntensity: 0.16,
    envMapIntensity: 0.65,
  });

  // Rich deep violet extruded sides (never grey or washed-out)
  const rivalzSide = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#2A0B52'),
    roughnessMap: isLightweight ? null : roughnessMap,
    bumpMap: isLightweight ? null : bumpMap,
    bumpScale: 0.012,
    roughness: 0.48,
    metalness: 0.34,
    emissive: new THREE.Color('#180433'),
    emissiveIntensity: 0.15,
    envMapIntensity: 0.62,
  });

  // Controlled chamfered bevel catchlights
  const rivalzBevel = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#AE5CF7'),
    roughness: 0.28,
    metalness: 0.38,
    emissive: new THREE.Color('#35105E'),
    emissiveIntensity: 0.14,
    envMapIntensity: 0.78,
  });

  const smpFront = new THREE.MeshStandardMaterial({
    map: smpTexture,
    roughnessMap: isLightweight ? null : roughnessMap,
    bumpMap: isLightweight ? null : bumpMap,
    bumpScale: 0.006,
    roughness: 0.38,
    metalness: 0.2,
    emissive: new THREE.Color('#190930'),
    emissiveIntensity: 0.09,
    envMapIntensity: 0.58,
  });

  const smpSide = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#270A4D'),
    roughnessMap: isLightweight ? null : roughnessMap,
    roughness: 0.5,
    metalness: 0.32,
    emissive: new THREE.Color('#14042B'),
    emissiveIntensity: 0.12,
    envMapIntensity: 0.56,
  });

  const smpBevel = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#E3DAF2'),
    roughness: 0.3,
    metalness: 0.28,
    envMapIntensity: 0.7,
  });

  // Crisp matte dark obsidian inner outline
  const blackOutline = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#09080D'),
    roughness: 0.86,
    metalness: 0.06,
    envMapIntensity: 0.24,
  });

  // Rich deep-purple outer contour border matching official logo artwork
  const purpleBorderMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#6917C9'),
    roughness: 0.44,
    metalness: 0.28,
    emissive: new THREE.Color('#310961'),
    emissiveIntensity: 0.18,
    envMapIntensity: 0.55,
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
      bumpMap.dispose();
    },
  };
}
