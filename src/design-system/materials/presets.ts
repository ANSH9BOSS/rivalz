import * as THREE from 'three';
import type { ConceptId, QualityLevel } from '../../types/brand';

export interface RivalzMaterialSet {
  matteObsidian: THREE.Material;
  blackChrome: THREE.Material;
  purpleCrystal: THREE.Material;
  conceptAccent: THREE.Material;
  wireframeGrid: THREE.Material;
  dispose: () => void;
}

function createMicroRoughnessTexture(size = 128, contrast = 0.18): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  let seed = 4219;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < size * size; i++) {
    const base = 180 + Math.floor((nextRand() - 0.5) * 255 * contrast);
    const val = Math.max(0, Math.min(255, base));
    const idx = i * 4;
    data[idx] = val;
    data[idx + 1] = val;
    data[idx + 2] = val;
    data[idx + 3] = 255;
  }

  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 3);
  texture.colorSpace = THREE.NoColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function createBrushedMetalTexture(size = 128): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  let seed = 9187;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let y = 0; y < size; y++) {
    const streak = 140 + Math.floor(nextRand() * 65);
    for (let x = 0; x < size; x++) {
      const jitter = Math.floor((nextRand() - 0.5) * 18);
      const val = Math.max(0, Math.min(255, streak + jitter));
      const idx = (y * size + x) * 4;
      data[idx] = val;
      data[idx + 1] = val;
      data[idx + 2] = val;
      data[idx + 3] = 255;
    }
  }

  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2);
  texture.colorSpace = THREE.NoColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createRivalzMaterialSet(options: {
  quality: QualityLevel;
  useTransmission: boolean;
  concept?: ConceptId;
}): RivalzMaterialSet {
  const isLightweight = options.quality === 'low' || options.quality === 'minimal';
  const textures: THREE.Texture[] = [];
  const materials: THREE.Material[] = [];

  const obsidianRoughness = isLightweight ? null : createMicroRoughnessTexture(128, 0.22);
  const brushedRoughness = isLightweight ? null : createBrushedMetalTexture(128);
  if (obsidianRoughness) textures.push(obsidianRoughness);
  if (brushedRoughness) textures.push(brushedRoughness);

  // 1. Matte Obsidian
  const matteObsidian = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#0c0c10'),
    roughness: 0.78,
    metalness: 0.18,
    roughnessMap: obsidianRoughness,
    envMapIntensity: 0.75,
  });

  // 2. Black Chrome
  const blackChrome = isLightweight
    ? new THREE.MeshStandardMaterial({
        color: new THREE.Color('#191922'),
        roughness: 0.18,
        metalness: 0.92,
        envMapIntensity: 1.45,
      })
    : new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#14141a'),
        roughness: 0.14,
        metalness: 0.96,
        roughnessMap: brushedRoughness,
        clearcoat: 0.85,
        clearcoatRoughness: 0.1,
        anisotropy: 0.75,
        anisotropyRotation: Math.PI * 0.25,
        envMapIntensity: 1.55,
      });

  // 3. Purple Crystal (adapts to concept if supplied)
  const crystalColor =
    options.concept === 'ranked'
      ? '#ebe2cc'
      : options.concept === 'weapons'
        ? '#d94136'
        : '#b13cff';
  const crystalAttenuation =
    options.concept === 'ranked'
      ? '#d4b872'
      : options.concept === 'weapons'
        ? '#6e1a14'
        : '#9b1df5';
  const crystalEmissive =
    options.concept === 'ranked'
      ? '#4d4124'
      : options.concept === 'weapons'
        ? '#52110d'
        : '#4b0875';

  const purpleCrystal = isLightweight
    ? new THREE.MeshStandardMaterial({
        color: new THREE.Color(crystalColor),
        roughness: 0.15,
        metalness: 0.25,
        emissive: new THREE.Color(crystalEmissive),
        emissiveIntensity: 0.55,
        transparent: true,
        opacity: 0.78,
      })
    : new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(crystalColor),
        roughness: 0.08,
        metalness: 0.05,
        transmission: options.useTransmission ? 0.88 : 0,
        transparent: true,
        opacity: options.useTransmission ? 1 : 0.74,
        ior: 1.9,
        thickness: 1.4,
        attenuationColor: new THREE.Color(crystalAttenuation),
        attenuationDistance: 1.25,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        emissive: new THREE.Color(crystalEmissive),
        emissiveIntensity: options.useTransmission ? 0.22 : 0.48,
        envMapIntensity: 1.65,
      });

  // 4. Concept Accent Metallic
  const accentHex =
    options.concept === 'ranked'
      ? '#d4b872'
      : options.concept === 'weapons'
        ? '#b83228'
        : '#853cff';

  const conceptAccent = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentHex),
    roughness: 0.28,
    metalness: 0.85,
    emissive: new THREE.Color(crystalEmissive),
    emissiveIntensity: 0.22,
    envMapIntensity: 1.35,
  });

  // 5. Hairline Architectural Wireframe
  const wireframeGrid = new THREE.LineBasicMaterial({
    color: new THREE.Color('#f5f5f5'),
    transparent: true,
    opacity: 0.14,
  });

  materials.push(
    matteObsidian,
    blackChrome,
    purpleCrystal,
    conceptAccent,
    wireframeGrid,
  );

  return {
    matteObsidian,
    blackChrome,
    purpleCrystal,
    conceptAccent,
    wireframeGrid,
    dispose: () => {
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
