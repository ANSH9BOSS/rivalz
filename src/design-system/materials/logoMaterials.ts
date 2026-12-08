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
  purpleBorderMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

/**
 * Clean, physically plausible RIVALZ front surface (sRGB).
 * No artificial diagonal white stripes or excessive gloss — deep purple
 * vertical tone calibrated to the official logo with natural metallic satin shading.
 */
function createRivalzSurfaceTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0.0, '#A855F7');
    grad.addColorStop(0.28, '#8B32E8');
    grad.addColorStop(0.72, '#6219B5');
    grad.addColorStop(1.0, '#3D1073');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Authentic SMP front surface (sRGB):
 * Crisp off-white upper surface transitioning cleanly into brand purple lower face.
 */
function createSmpSurfaceTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0.0, '#F5F4F7');
    grad.addColorStop(0.46, '#EAE6F2');
    grad.addColorStop(0.58, '#A96DF0');
    grad.addColorStop(0.8, '#7A27D1');
    grad.addColorStop(1.0, '#49128A');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Subtle brushed stone/metal linear roughness map (NoColorSpace).
 */
function createMicroRoughnessMap(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#6A6A6A';
    ctx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 2) {
      for (let x = 0; x < 128; x += 2) {
        const v = 96 + ((x * 13 + y * 29) % 24);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 2, 2);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function createRivalzLogoMaterials(
  quality: QualityLevel,
  maxAnisotropy = 4,
): RivalzLogoMaterialSet {
  const isLightweight = quality === 'low' || quality === 'minimal';

  const rivalzTexture = createRivalzSurfaceTexture();
  rivalzTexture.anisotropy = Math.min(maxAnisotropy, 4);

  const smpTexture = createSmpSurfaceTexture();
  smpTexture.anisotropy = Math.min(maxAnisotropy, 4);

  const roughnessMap = createMicroRoughnessMap();

  // Satin anodized violet-metal front (no mirror clearcoat, no artificial white stripes)
  const rivalzFront = new THREE.MeshStandardMaterial({
    map: rivalzTexture,
    roughnessMap: isLightweight ? null : roughnessMap,
    roughness: 0.44,
    metalness: 0.24,
    emissive: new THREE.Color('#230942'),
    emissiveIntensity: 0.14,
    envMapIntensity: 0.48,
  });

  // Deep obsidian-violet forged sides (real shadow contrast, zero neon glow)
  const rivalzSide = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#260C47'),
    roughness: 0.56,
    metalness: 0.34,
    emissive: new THREE.Color('#140529'),
    emissiveIntensity: 0.12,
    envMapIntensity: 0.52,
  });

  // Subtle chamfered edge catchlight
  const rivalzBevel = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#9F54F2'),
    roughness: 0.34,
    metalness: 0.32,
    emissive: new THREE.Color('#2E0B57'),
    emissiveIntensity: 0.12,
    envMapIntensity: 0.6,
  });

  const smpFront = new THREE.MeshStandardMaterial({
    map: smpTexture,
    roughnessMap: isLightweight ? null : roughnessMap,
    roughness: 0.4,
    metalness: 0.18,
    emissive: new THREE.Color('#140924'),
    emissiveIntensity: 0.08,
    envMapIntensity: 0.45,
  });

  const smpSide = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#230B42'),
    roughness: 0.56,
    metalness: 0.3,
    emissive: new THREE.Color('#110424'),
    emissiveIntensity: 0.1,
    envMapIntensity: 0.5,
  });

  const smpBevel = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#D5C8EB'),
    roughness: 0.36,
    metalness: 0.22,
    envMapIntensity: 0.52,
  });

  // Crisp matte obsidian outline
  const blackOutline = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#09090D'),
    roughness: 0.88,
    metalness: 0.06,
    envMapIntensity: 0.2,
  });

  // Restrained deep violet outer border (no neon outline bloom)
  const purpleBorderMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#5A19A6'),
    roughness: 0.5,
    metalness: 0.24,
    emissive: new THREE.Color('#2B0954'),
    emissiveIntensity: 0.16,
    envMapIntensity: 0.45,
  });

  return {
    rivalzTriplet: [rivalzFront, rivalzSide, rivalzBevel],
    smpTriplet: [smpFront, smpSide, smpBevel],
    blackOutline,
    purpleBorder: purpleBorderMat,
    rivalzFront,
    rivalzSide,
    rivalzBevel,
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
    },
  };
}
