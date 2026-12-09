import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { loadPixelExtrudedGeometry } from '../../engine/minecraft/PixelArtExtruder';
import { normalizeWeaponGroupToHeight } from '../../engine/minecraft/MinecraftModelLoader';
import {
  DIAMOND_SPEAR_SPEC,
  DRAGON_EGG_SPEC,
  HIERARCHY_HAMMER_SPEC,
  RANK_DROP_ITEM_SPEC,
  type RankTierSpec,
} from '../../data/rankedSmpRegistry';

export interface RankedAssetLoadReport {
  id:
    | 'hierarchy_hammer'
    | 'diamond_spear'
    | 'diamond_spear_in_hand'
    | 'dragon_egg'
    | 'debris_cobblestone'
    | 'debris_stone'
    | 'debris_dirt'
    | 'rank_drop_item';
  source: 'glb' | 'vanilla-texture-extrusion' | 'procedural-fallback';
  attemptedPaths: readonly string[];
  note: string;
}

const GLB_CACHE = new Map<string, Promise<THREE.Group | null>>();

function configureGlbGroup(
  root: THREE.Group,
  targetHeight: number,
  materialTweaks?: { roughness?: number; metalness?: number; envMapIntensity?: number },
): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m && 'map' in m && m.map instanceof THREE.Texture) {
          m.map.colorSpace = THREE.SRGBColorSpace;
          m.map.magFilter = THREE.NearestFilter;
          m.map.minFilter = THREE.NearestFilter;
          m.map.generateMipmaps = false;
          m.map.needsUpdate = true;
        }
        if (m instanceof THREE.MeshStandardMaterial) {
          if (materialTweaks?.roughness !== undefined) m.roughness = materialTweaks.roughness;
          if (materialTweaks?.metalness !== undefined) m.metalness = materialTweaks.metalness;
          if (materialTweaks?.envMapIntensity !== undefined) {
            m.envMapIntensity = materialTweaks.envMapIntensity;
          }
        }
      }
    }
  });
  normalizeWeaponGroupToHeight(root, targetHeight);
}

async function tryFetchValidGlb(
  paths: readonly string[],
  targetHeight = 1.55,
  materialTweaks?: { roughness?: number; metalness?: number; envMapIntensity?: number },
): Promise<THREE.Group | null> {
  const loader = new GLTFLoader();
  for (const url of paths) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const buf = await res.arrayBuffer();
      if (buf.byteLength < 12) continue;
      const view = new DataView(buf);
      if (view.getUint32(0, true) !== 0x46546c67) continue;

      const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
        loader.parse(buf, '', (parsed) => resolve(parsed), reject);
      });

      const root = new THREE.Group();
      root.add(gltf.scene);
      let meshCount = 0;
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) meshCount += 1;
      });
      if (meshCount === 0) continue;

      configureGlbGroup(root, targetHeight, materialTweaks);
      return root;
    } catch (err) {
      console.warn(`[RankedSMP] GLB check skipped for ${url}:`, err);
    }
  }
  return null;
}

export function loadCachedGlbOrNull(
  key: string,
  paths: readonly string[],
  targetHeight = 1.55,
  materialTweaks?: { roughness?: number; metalness?: number; envMapIntensity?: number },
): Promise<THREE.Group | null> {
  const cached = GLB_CACHE.get(key);
  if (cached) return cached.then((g) => (g ? g.clone(true) : null));
  const p = tryFetchValidGlb(paths, targetHeight, materialTweaks);
  GLB_CACHE.set(key, p);
  return p.then((g) => (g ? g.clone(true) : null));
}

/**
 * Loads authentic Hierarchy Hammer GLB (`hierarchy_hammer.glb`),
 * with vanilla Minecraft `mace.png` voxel extrusion fallback only if absent.
 */
export async function loadHierarchyHammer3D(): Promise<{
  group: THREE.Group;
  report: RankedAssetLoadReport;
}> {
  const glb = await loadCachedGlbOrNull(
    'hierarchy_hammer',
    HIERARCHY_HAMMER_SPEC.glbPaths,
    1.62,
    { roughness: 0.28, metalness: 0.52, envMapIntensity: 1.25 },
  );
  if (glb) {
    return {
      group: glb,
      report: {
        id: 'hierarchy_hammer',
        source: 'glb',
        attemptedPaths: HIERARCHY_HAMMER_SPEC.glbPaths,
        note: 'Loaded hierarchy_hammer.glb.',
      },
    };
  }

  const extruded = await loadPixelExtrudedGeometry(
    HIERARCHY_HAMMER_SPEC.fallbackTexturePath,
    1.56,
  );
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    map: extruded.texture,
    emissiveMap: extruded.emissiveTexture,
    emissive: new THREE.Color('#F2BC45'),
    emissiveIntensity: 0.22,
    vertexColors: true,
    roughness: 0.28,
    metalness: 0.65,
  });
  const mesh = new THREE.Mesh(extruded.geometry, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.rotation.z = -0.18;
  group.add(mesh);

  return {
    group,
    report: {
      id: 'hierarchy_hammer',
      source: 'vanilla-texture-extrusion',
      attemptedPaths: HIERARCHY_HAMMER_SPEC.glbPaths,
      note: 'Using vanilla mace texture voxel fallback.',
    },
  };
}

/**
 * Loads authentic Diamond Spear GLB (`diamond_spear.glb` / `diamond_spear_in_hand.glb`).
 */
export async function loadDiamondSpear3D(
  inHand = false,
): Promise<{ group: THREE.Group; report: RankedAssetLoadReport }> {
  const paths = inHand
    ? DIAMOND_SPEAR_SPEC.inHandGlbPaths
    : DIAMOND_SPEAR_SPEC.glbPaths;
  const glb = await loadCachedGlbOrNull(
    inHand ? 'diamond_spear_in_hand' : 'diamond_spear',
    paths,
    1.72,
    { roughness: 0.24, metalness: 0.56, envMapIntensity: 1.2 },
  );
  if (glb) {
    return {
      group: glb,
      report: {
        id: inHand ? 'diamond_spear_in_hand' : 'diamond_spear',
        source: 'glb',
        attemptedPaths: paths,
        note: `Loaded ${inHand ? 'diamond_spear_in_hand.glb' : 'diamond_spear.glb'}.`,
      },
    };
  }

  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: '#4AEDD9',
    roughness: 0.24,
    metalness: 0.6,
  });
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.5, 6), mat);
  group.add(mesh);

  return {
    group,
    report: {
      id: inHand ? 'diamond_spear_in_hand' : 'diamond_spear',
      source: 'procedural-fallback',
      attemptedPaths: paths,
      note: 'Diamond Spear fallback.',
    },
  };
}

/**
 * Loads authentic Dragon Egg GLB (`dragon_egg.glb`).
 */
export async function loadDragonEgg3D(): Promise<{
  group: THREE.Group;
  report: RankedAssetLoadReport;
}> {
  const glb = await loadCachedGlbOrNull(
    'dragon_egg',
    DRAGON_EGG_SPEC.glbPaths,
    1.28,
    { roughness: 0.72, metalness: 0.06, envMapIntensity: 0.95 },
  );
  if (glb) {
    return {
      group: glb,
      report: {
        id: 'dragon_egg',
        source: 'glb',
        attemptedPaths: DRAGON_EGG_SPEC.glbPaths,
        note: 'Loaded dragon_egg.glb.',
      },
    };
  }

  const group = new THREE.Group();
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.85, 1.0, 0.85),
    new THREE.MeshStandardMaterial({ color: '#1B0D26', roughness: 0.4 }),
  );
  group.add(mesh);

  return {
    group,
    report: {
      id: 'dragon_egg',
      source: 'procedural-fallback',
      attemptedPaths: DRAGON_EGG_SPEC.glbPaths,
      note: 'Dragon Egg fallback.',
    },
  };
}

/**
 * Loads authentic `rank_drop_item.glb` for Rank Reveal accent when present.
 */
export async function loadRankDropItem3D(): Promise<THREE.Group | null> {
  return loadCachedGlbOrNull(
    'rank_drop_item',
    RANK_DROP_ITEM_SPEC.glbPaths,
    0.72,
    { roughness: 0.25, metalness: 0.65, envMapIntensity: 1.2 },
  );
}

/**
 * Extracts normalized geometry + textured material from each authentic debris GLB
 * (`debris_cobblestone.glb`, `debris_stone.glb`, `debris_dirt.glb`) for GPU instancing.
 */
export async function loadDebrisVariantMeshData(): Promise<{
  cobblestone: { geometry: THREE.BufferGeometry; material: THREE.Material };
  stone: { geometry: THREE.BufferGeometry; material: THREE.Material };
  dirt: { geometry: THREE.BufferGeometry; material: THREE.Material };
}> {
  const variants = ['cobblestone', 'stone', 'dirt'] as const;
  const result = {} as {
    cobblestone: { geometry: THREE.BufferGeometry; material: THREE.Material };
    stone: { geometry: THREE.BufferGeometry; material: THREE.Material };
    dirt: { geometry: THREE.BufferGeometry; material: THREE.Material };
  };

  for (const v of variants) {
    const grp = await loadCachedGlbOrNull(
      `debris_${v}`,
      HIERARCHY_HAMMER_SPEC.verdict.debrisGlbPaths[v],
      1.0,
      { roughness: 0.82, metalness: 0.12 },
    );
    let extractedGeo: THREE.BufferGeometry | null = null;
    let extractedMat: THREE.Material | null = null;
    if (grp) {
      grp.traverse((obj) => {
        if (!extractedGeo && obj instanceof THREE.Mesh) {
          extractedGeo = obj.geometry.clone();
          const m = Array.isArray(obj.material) ? obj.material[0] : obj.material;
          if (m) extractedMat = m.clone();
        }
      });
    }
    result[v] = {
      geometry: extractedGeo ?? new THREE.BoxGeometry(1, 1, 1),
      material:
        extractedMat ??
        new THREE.MeshStandardMaterial({
          color: v === 'cobblestone' ? '#6D717B' : v === 'stone' ? '#8B909C' : '#6A4B34',
          roughness: 0.85,
          metalness: 0.1,
        }),
    };
  }

  return result;
}

export async function checkOptionalAssetStatus(
  id: RankedAssetLoadReport['id'],
  paths: readonly string[],
): Promise<RankedAssetLoadReport> {
  const glb = await loadCachedGlbOrNull(id, paths);
  if (glb) {
    return {
      id,
      source: 'glb',
      attemptedPaths: paths,
      note: `Loaded ${id}.glb`,
    };
  }
  return {
    id,
    source: 'procedural-fallback',
    attemptedPaths: paths,
    note: 'Fallback active.',
  };
}

export async function auditAllRankedAssets(): Promise<RankedAssetLoadReport[]> {
  return Promise.all([
    loadHierarchyHammer3D().then((r) => r.report),
    loadDiamondSpear3D(false).then((r) => r.report),
    loadDiamondSpear3D(true).then((r) => r.report),
    loadDragonEgg3D().then((r) => r.report),
    checkOptionalAssetStatus(
      'debris_cobblestone',
      HIERARCHY_HAMMER_SPEC.verdict.debrisGlbPaths.cobblestone,
    ),
    checkOptionalAssetStatus(
      'debris_stone',
      HIERARCHY_HAMMER_SPEC.verdict.debrisGlbPaths.stone,
    ),
    checkOptionalAssetStatus(
      'debris_dirt',
      HIERARCHY_HAMMER_SPEC.verdict.debrisGlbPaths.dirt,
    ),
    checkOptionalAssetStatus('rank_drop_item', RANK_DROP_ITEM_SPEC.glbPaths),
  ]);
}

// ---------------------------------------------------------------------------
// 3D Sculpted Opening Shield/Crown Emblem & Physical Sculptural Rank Numerals
// ---------------------------------------------------------------------------

export function createRankedShieldCrownEmblem(): {
  group: THREE.Group;
  bezelMat: THREE.MeshStandardMaterial;
  crownMat: THREE.MeshStandardMaterial;
  shieldMat: THREE.MeshStandardMaterial;
  spineMat: THREE.MeshStandardMaterial;
  bezelMesh: THREE.Mesh;
  crownMesh: THREE.Mesh;
  spineMesh: THREE.Mesh;
} {
  const group = new THREE.Group();

  const shieldShape = new THREE.Shape();
  shieldShape.moveTo(-0.76, 0.84);
  shieldShape.lineTo(0.76, 0.84);
  shieldShape.lineTo(0.68, -0.22);
  shieldShape.lineTo(0.0, -0.96);
  shieldShape.lineTo(-0.68, -0.22);
  shieldShape.closePath();

  const shieldGeo = new THREE.ExtrudeGeometry(shieldShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.025,
    bevelThickness: 0.025,
  });
  shieldGeo.center();

  const shieldMat = new THREE.MeshStandardMaterial({
    color: '#11141C',
    roughness: 0.24,
    metalness: 0.92,
  });
  const shieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
  shieldMesh.castShadow = true;
  shieldMesh.receiveShadow = true;
  group.add(shieldMesh);

  const bezelShape = new THREE.Shape();
  bezelShape.moveTo(-0.78, 0.86);
  bezelShape.lineTo(0.78, 0.86);
  bezelShape.lineTo(0.7, -0.22);
  bezelShape.lineTo(0.0, -0.99);
  bezelShape.lineTo(-0.7, -0.22);
  bezelShape.closePath();

  const bezelHole = new THREE.Path();
  bezelHole.moveTo(-0.64, 0.72);
  bezelHole.lineTo(0.64, 0.72);
  bezelHole.lineTo(0.57, -0.18);
  bezelHole.lineTo(0.0, -0.82);
  bezelHole.lineTo(-0.57, -0.18);
  bezelHole.closePath();
  bezelShape.holes.push(bezelHole);

  const bezelGeo = new THREE.ExtrudeGeometry(bezelShape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.012,
    bevelThickness: 0.012,
  });
  bezelGeo.center();
  const bezelMat = new THREE.MeshStandardMaterial({
    color: '#E2E6EF',
    roughness: 0.16,
    metalness: 0.96,
    transparent: true,
    opacity: 1,
  });
  const bezelMesh = new THREE.Mesh(bezelGeo, bezelMat);
  bezelMesh.position.z = 0.08;
  group.add(bezelMesh);

  const crownShape = new THREE.Shape();
  crownShape.moveTo(-0.4, -0.05);
  crownShape.lineTo(-0.44, 0.32);
  crownShape.lineTo(-0.2, 0.1);
  crownShape.lineTo(0.0, 0.38);
  crownShape.lineTo(0.2, 0.1);
  crownShape.lineTo(0.44, 0.32);
  crownShape.lineTo(0.4, -0.05);
  crownShape.closePath();

  const crownGeo = new THREE.ExtrudeGeometry(crownShape, {
    depth: 0.05,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.01,
    bevelThickness: 0.01,
  });
  crownGeo.center();
  const crownMat = new THREE.MeshStandardMaterial({
    color: '#F2BC45',
    emissive: '#F2BC45',
    emissiveIntensity: 0.24,
    roughness: 0.18,
    metalness: 0.94,
    transparent: true,
    opacity: 1,
  });
  const crownMesh = new THREE.Mesh(crownGeo, crownMat);
  crownMesh.position.set(0, 0.16, 0.1);
  group.add(crownMesh);

  const spineMat = new THREE.MeshStandardMaterial({
    color: '#E2E6EF',
    roughness: 0.18,
    metalness: 0.95,
    transparent: true,
    opacity: 1,
  });
  const spineMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.045, 0.62, 0.05),
    spineMat,
  );
  spineMesh.position.set(0, -0.34, 0.1);
  group.add(spineMesh);

  return {
    group,
    bezelMat,
    crownMat,
    shieldMat,
    spineMat,
    bezelMesh,
    crownMesh,
    spineMesh,
  };
}

/**
 * Generates crisp physical-relief sculptural rank typography texture with subtle depth shadow
 * and specular highlight edge — zero containers or cards.
 */
export function createPureRankNumeralTexture(spec: RankTierSpec): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 512, 512);
    const text =
      spec.rank === 0 ? '0' : spec.rank === -1 ? '-1' : `#${spec.rank}`;
    const fontSize = text.length >= 3 ? 214 : text.length === 2 ? 258 : 298;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${fontSize}px "Inter Tight", "Manrope", sans-serif`;

    // Sculpted back-bevel offset for physical depth
    ctx.fillStyle = 'rgba(5, 6, 9, 0.94)';
    ctx.fillText(text, 263, 253);

    const grad = ctx.createLinearGradient(75, 115, 435, 375);
    grad.addColorStop(0, spec.gradient.from);
    grad.addColorStop(1, spec.gradient.to);
    ctx.fillStyle = grad;
    ctx.fillText(text, 256, 244);

    // Top-left sculptural edge catchlight
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.strokeText(text, 256, 244);

    if (spec.rank <= 0) {
      ctx.font = '600 30px "IBM Plex Mono", monospace';
      ctx.fillStyle = spec.gradient.from;
      ctx.fillText(spec.label, 256, 412);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------------------
// Crisp Pixel-Art Texture Builders (NearestFilter + SRGBColorSpace)
// ---------------------------------------------------------------------------

export function createPixelBlockTexture(grid: string[][]): THREE.CanvasTexture {
  const h = grid.length;
  const w = grid[0]?.length ?? 1;
  const canvas = document.createElement('canvas');
  canvas.width = w * 4;
  canvas.height = h * 4;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        ctx.fillStyle = grid[y][x];
        ctx.fillRect(x * 4, y * 4, 4, 4);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds an articulated Minecraft player character rig (Head, Body, Right/Left Arms, Right/Left Legs)
 * with head tracking target, pixel-art armor shading, and right-hand weapon mount.
 */
export function createMinecraftPlayerRig(options: {
  primaryHex: string;
  secondaryHex: string;
  visorHex: string;
  skinHex?: string;
}): {
  root: THREE.Group;
  headPivot: THREE.Group;
  body: THREE.Mesh;
  rightArmPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  handMount: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
} {
  const root = new THREE.Group();

  const skinTex = createPixelBlockTexture([
    [options.skinHex ?? '#D2A684', '#C69775', options.skinHex ?? '#D2A684', '#BE8E6C'],
    ['#C69775', options.visorHex, options.visorHex, '#BE8E6C'],
    [options.skinHex ?? '#D2A684', '#B98562', '#B98562', options.skinHex ?? '#D2A684'],
    ['#B68464', '#9A694A', '#9A694A', '#B68464'],
  ]);

  const armorTex = createPixelBlockTexture([
    [options.primaryHex, options.secondaryHex, options.primaryHex, options.secondaryHex],
    [options.secondaryHex, '#1B1F2A', '#1B1F2A', options.primaryHex],
    [options.primaryHex, options.primaryHex, options.secondaryHex, '#11141C'],
    ['#1B1F2A', options.secondaryHex, options.primaryHex, '#1B1F2A'],
  ]);

  const headMat = new THREE.MeshStandardMaterial({
    map: skinTex,
    roughness: 0.52,
    metalness: 0.16,
  });
  const bodyMat = new THREE.MeshStandardMaterial({
    map: armorTex,
    roughness: 0.34,
    metalness: 0.66,
  });
  const limbMat = new THREE.MeshStandardMaterial({
    color: options.secondaryHex,
    roughness: 0.48,
    metalness: 0.42,
  });

  const legGeo = new THREE.BoxGeometry(0.22, 0.68, 0.22);
  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.12, 0.68, 0);
  const rightLeg = new THREE.Mesh(legGeo, limbMat);
  rightLeg.position.y = -0.34;
  rightLeg.castShadow = true;
  rightLegPivot.add(rightLeg);
  root.add(rightLegPivot);

  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.12, 0.68, 0);
  const leftLeg = new THREE.Mesh(legGeo, limbMat);
  leftLeg.position.y = -0.34;
  leftLeg.castShadow = true;
  leftLegPivot.add(leftLeg);
  root.add(leftLegPivot);

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.68, 0.24), bodyMat);
  body.position.set(0, 1.02, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  root.add(body);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.36, 0);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), headMat);
  head.position.set(0, 0.21, 0);
  head.castShadow = true;
  headPivot.add(head);
  root.add(headPivot);

  const armGeo = new THREE.BoxGeometry(0.2, 0.64, 0.2);
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.34, 1.32, 0);
  const rightArm = new THREE.Mesh(armGeo, bodyMat);
  rightArm.position.y = -0.28;
  rightArm.castShadow = true;
  rightArmPivot.add(rightArm);

  const handMount = new THREE.Group();
  handMount.position.set(0, -0.58, 0.14);
  rightArmPivot.add(handMount);
  root.add(rightArmPivot);

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.34, 1.32, 0);
  const leftArm = new THREE.Mesh(armGeo, bodyMat);
  leftArm.position.y = -0.28;
  leftArm.castShadow = true;
  leftArmPivot.add(leftArm);
  root.add(leftArmPivot);

  return {
    root,
    headPivot,
    body,
    rightArmPivot,
    leftArmPivot,
    rightLegPivot,
    leftLegPivot,
    handMount,
    materials: [headMat, bodyMat, limbMat],
  };
}
