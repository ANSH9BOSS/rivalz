import * as THREE from 'three';
import type { CorruptionChoreographyKind } from '../../data/corruptionRegistry';
import { loadPixelExtrudedGeometry } from '../minecraft/PixelArtExtruder';
import { vanillaTextureManager } from '../recipes/VanillaTextureManager';
import {
  createDarknessVeilMaterial,
  createEnderRiftMaterial,
  createFireShimmerMaterial,
  createOceanCausticMaterial,
  createSlipstreamGlitchMaterial,
  createWindStreamlineMaterial,
} from './CorruptionShaderLibrary';
import type { WattDampedRuntime } from './WattTransformationEngine';

export const CORRUPTION_PEDESTAL_TOP_Y = -0.82;

export interface InteractivePropEntry {
  object: THREE.Object3D;
  basePosition: THREE.Vector3;
  baseRotation: THREE.Euler;
  baseScale: THREE.Vector3;
  phase: number;
  hoverAmount: number;
  clickRecoil: number;
  floating: boolean;
  kind:
    | 'card'
    | 'monolith'
    | 'pillar'
    | 'pearl'
    | 'wind_charge'
    | 'heart'
    | 'bastion'
    | 'coral'
    | 'trident'
    | 'shard';
}

export interface CorruptionEnvironmentInstance {
  kind: CorruptionChoreographyKind;
  group: THREE.Group;
  interactiveProps: InteractivePropEntry[];
  shaderMaterials: THREE.ShaderMaterial[];
  update: (opts: {
    elapsed: number;
    dt: number;
    pointerNdc: { x: number; y: number };
    pointerVelocity: { x: number; y: number };
    watt: WattDampedRuntime;
    hoveredObject: THREE.Object3D | null;
    transitionAlpha: number;
    transitionKind: 'enter' | 'exit' | 'idle';
    chamberExit: number;
    reducedMotion: boolean;
  }) => void;
  triggerPropReaction: (obj: THREE.Object3D) => void;
  dispose: () => void;
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

/**
 * Builds a single crisp Minecraft block or slab geometry where UVs are cropped cleanly
 * proportional to actual dimensions relative to `unit` (never stretching pixels 4:1
 * and never mutating shared Texture.repeat instances).
 */
function createMinecraftUnitBox(
  w: number,
  h: number,
  d: number,
  unit = 0.54,
): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const norm = geo.attributes.normal as THREE.BufferAttribute;
  const rx = Math.min(1, w / unit);
  const ry = Math.min(1, h / unit);
  const rz = Math.min(1, d / unit);

  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    let u = uv.getX(i);
    let v = uv.getY(i);

    if (nx > 0.5) {
      u *= rz;
      v *= ry;
    } else if (ny > 0.5) {
      u *= rx;
      v *= rz;
    } else {
      u *= rx;
      v *= ry;
    }
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
  return geo;
}

function createPixelPlayingCardTexture(variant: 0 | 1 | 2 | 3): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 24;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  ctx.fillStyle = '#0F0D14';
  ctx.fillRect(0, 0, 24, 32);
  ctx.fillStyle = variant === 3 ? '#1A1125' : '#F4F1EA';
  ctx.fillRect(2, 2, 20, 28);

  ctx.fillStyle =
    variant === 0 ? '#E11D48' : variant === 1 ? '#9333EA' : variant === 2 ? '#DC2626' : '#EAB308';
  ctx.fillRect(3, 3, 18, 1);
  ctx.fillRect(3, 28, 18, 1);

  if (variant === 0 || variant === 2) {
    const emblem = ['  X  ', ' XXX ', 'XXXXX', 'XXXXX', ' XXX ', '  X  '];
    ctx.fillStyle = '#E11D48';
    emblem.forEach((row, ry) => {
      for (let rx = 0; rx < row.length; rx++) {
        if (row[rx] === 'X') ctx.fillRect(9 + rx, 13 + ry, 1, 1);
      }
    });
  } else if (variant === 1) {
    ctx.fillStyle = '#7E22CE';
    for (let i = 0; i < 6; i++) {
      ctx.fillRect(9 + i, 13 + i, 1, 1);
      ctx.fillRect(14 - i, 13 + i, 1, 1);
    }
  } else {
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(7, 17, 10, 2);
    ctx.fillRect(7, 14, 2, 3);
    ctx.fillRect(11, 13, 2, 4);
    ctx.fillRect(15, 14, 2, 3);
    ctx.fillStyle = '#FF3647';
    ctx.fillRect(11, 15, 2, 1);
  }

  ctx.fillRect(4, 5, 2, 2);
  ctx.fillRect(18, 25, 2, 2);

  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeStandardBlockMat(
  color = '#FFFFFF',
  roughness = 0.72,
  metalness = 0.08,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    envMapIntensity: 0.78,
  });
}

function attachVanillaBlockTexture(
  mat: THREE.MeshStandardMaterial,
  textureUrl: string,
  mcmetaUrl: string | undefined,
  isAlive: () => boolean,
): void {
  void vanillaTextureManager
    .loadTexture(textureUrl, mcmetaUrl)
    .then((loaded) => {
      if (!isAlive()) return;
      mat.map = loaded.texture;
      mat.color.set('#FFFFFF');
      mat.needsUpdate = true;
    })
    .catch(() => {
      // Retain solid fallback tint cleanly
    });
}

export function createCorruptionEnvironment(
  kind: CorruptionChoreographyKind,
): CorruptionEnvironmentInstance {
  const group = new THREE.Group();
  group.name = `env-${kind}`;

  // Ground-level pedestal & architectural framing live in `architectureGroup` (grounded),
  // while floating props register into `interactiveProps` cleanly.
  const architectureGroup = new THREE.Group();
  group.add(architectureGroup);

  const interactiveProps: InteractivePropEntry[] = [];
  const shaderMaterials: THREE.ShaderMaterial[] = [];
  const ownedGeometries: THREE.BufferGeometry[] = [];
  const ownedMaterials: THREE.Material[] = [];
  const ownedTextures: THREE.Texture[] = [];

  let alive = true;
  const isAlive = () => alive;

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownedMaterials.push(m);
    return m;
  };

  const UNIT = 0.54;
  const fullCubeGeo = trackGeo(createMinecraftUnitBox(UNIT, UNIT, UNIT, UNIT));
  const halfSlabGeo = trackGeo(createMinecraftUnitBox(UNIT, UNIT * 0.5, UNIT, UNIT));

  const placePedestalBlock = (
    gx: number,
    gyTop: number,
    gz: number,
    mat: THREE.Material,
    slab = false,
  ): THREE.Mesh => {
    const h = slab ? UNIT * 0.5 : UNIT;
    const mesh = new THREE.Mesh(slab ? halfSlabGeo : fullCubeGeo, mat);
    mesh.position.set(gx * UNIT, gyTop - h * 0.5, gz * UNIT);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    architectureGroup.add(mesh);
    return mesh;
  };

  /**
   * Builds a grounded 3x3 cross stepped Minecraft pedestal centered at x=0, z=0
   * whose exact top plane rests at CORRUPTION_PEDESTAL_TOP_Y (-0.82).
   */
  const buildStandardPedestal = (
    topMat: THREE.Material,
    baseMat: THREE.Material,
    trimMat: THREE.Material,
  ) => {
    const topY = CORRUPTION_PEDESTAL_TOP_Y; // -0.82
    const midY = topY - UNIT * 0.5; // -1.09

    // Upper central dais (cross shape: center + 4 cardinals)
    placePedestalBlock(0, topY, 0, topMat, true);
    placePedestalBlock(-1, topY, 0, trimMat, true);
    placePedestalBlock(1, topY, 0, trimMat, true);
    placePedestalBlock(0, topY, -1, trimMat, true);
    placePedestalBlock(0, topY, 1, trimMat, true);

    // Lower 3x3 plinth course (full cubic blocks underneath with crisp step)
    for (let x = -1; x <= 1; x++) {
      for (let z = -1; z <= 1; z++) {
        const isCorner = Math.abs(x) === 1 && Math.abs(z) === 1;
        placePedestalBlock(x, midY, z, isCorner ? baseMat : trimMat, isCorner);
      }
    }
  };

  /**
   * Stacks non-stretched cubic blocks vertically to construct true Minecraft columns.
   */
  const buildStackedColumn = (
    x: number,
    baseY: number,
    z: number,
    blocks: THREE.Material[],
    capSlabMat?: THREE.Material,
    registerKind?: InteractivePropEntry['kind'],
    phase = 0,
  ) => {
    const colGroup = new THREE.Group();
    colGroup.position.set(x, baseY, z);
    blocks.forEach((mat, i) => {
      const m = new THREE.Mesh(fullCubeGeo, mat);
      m.position.set(0, UNIT * 0.5 + i * UNIT, 0);
      m.castShadow = true;
      m.receiveShadow = true;
      colGroup.add(m);
    });
    if (capSlabMat) {
      const cap = new THREE.Mesh(halfSlabGeo, capSlabMat);
      cap.position.set(0, blocks.length * UNIT + UNIT * 0.25, 0);
      cap.castShadow = true;
      cap.receiveShadow = true;
      colGroup.add(cap);
    }
    group.add(colGroup);
    if (registerKind) {
      registerProp(colGroup, registerKind, phase, false);
    }
    return colGroup;
  };

  const registerProp = (
    obj: THREE.Object3D,
    propKind: InteractivePropEntry['kind'],
    phase: number,
    floating = true,
  ): InteractivePropEntry => {
    obj.traverse((child) => {
      child.userData = {
        ...child.userData,
        interactiveRole: 'env-prop',
        propOwner: obj,
      };
    });
    const entry: InteractivePropEntry = {
      object: obj,
      basePosition: obj.position.clone(),
      baseRotation: obj.rotation.clone(),
      baseScale: obj.scale.clone(),
      phase,
      hoverAmount: 0,
      clickRecoil: 0,
      floating,
      kind: propKind,
    };
    interactiveProps.push(entry);
    return entry;
  };

  let instancedVoxels: THREE.InstancedMesh | null = null;
  let voxelCount = 0;
  let voxelSeeds: Float32Array = new Float32Array(0);
  let customUpdater:
    | ((
        elapsed: number,
        dt: number,
        watt: WattDampedRuntime,
        reducedMotion: boolean,
        pVel: { x: number; y: number },
      ) => void)
    | null = null;

  // =========================================================================
  // 1. CLOWN — Checkered Red/Purple Pedestal, Theatrical Arches, Playing Cards
  // =========================================================================
  if (kind === 'clown') {
    const glitchMat = createSlipstreamGlitchMaterial('#FF3647', '#C718FF', true);
    shaderMaterials.push(glitchMat);
    trackMat(glitchMat);
    const veilMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(7.2, 3.8)), glitchMat);
    veilMesh.position.set(0, 0.2, -2.2);
    group.add(veilMesh);

    const redMat = trackMat(makeStandardBlockMat('#991B1B', 0.65, 0.08));
    const purpMat = trackMat(makeStandardBlockMat('#581C87', 0.65, 0.08));
    const obsMat = trackMat(makeStandardBlockMat('#1B1524', 0.55, 0.2));
    attachVanillaBlockTexture(redMat, '/assets/minecraft/textures/block/red_concrete.png', undefined, isAlive);
    attachVanillaBlockTexture(purpMat, '/assets/minecraft/textures/block/purple_concrete.png', undefined, isAlive);
    attachVanillaBlockTexture(obsMat, '/assets/minecraft/textures/block/obsidian.png', undefined, isAlive);

    buildStandardPedestal(obsMat, purpMat, redMat);
    buildStackedColumn(-2.05, -1.4, -1.35, [obsMat, redMat, purpMat, redMat], obsMat, 'monolith', 0.4);
    buildStackedColumn(2.05, -1.4, -1.35, [obsMat, purpMat, redMat, purpMat], obsMat, 'monolith', 1.1);
    buildStackedColumn(-1.42, -1.4, -1.55, [redMat, obsMat], purpMat, 'monolith', 1.7);
    buildStackedColumn(1.42, -1.4, -1.55, [purpMat, obsMat], redMat, 'monolith', 2.3);

    const cardGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.6, 0.028));
    const cardCoords: Array<[number, number, number, number, number]> = [
      [-1.38, 0.72, 0.28, 0.22, 0.16],
      [1.34, 0.8, 0.22, -0.24, -0.14],
      [-1.68, -0.15, -0.2, 0.34, 0.22],
      [1.62, -0.1, -0.18, -0.32, -0.18],
    ];
    cardCoords.forEach(([x, y, z, ry, rz], i) => {
      const tex = createPixelPlayingCardTexture((i % 4) as 0 | 1 | 2 | 3);
      ownedTextures.push(tex);
      const cardMat = trackMat(
        new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.34,
          metalness: 0.12,
          emissive: new THREE.Color(i % 2 === 0 ? '#FF3647' : '#C718FF'),
          emissiveIntensity: 0.16,
        }),
      );
      const card = new THREE.Mesh(cardGeo, cardMat);
      card.position.set(x, y, z);
      card.rotation.set(0.06, ry, rz);
      group.add(card);
      registerProp(card, 'card', i * 1.15, true);
    });

    voxelCount = 24;
    const pGeo = trackGeo(new THREE.BoxGeometry(0.072, 0.072, 0.072));
    const pMat = trackMat(new THREE.MeshBasicMaterial({ color: '#FFFFFF' }));
    instancedVoxels = new THREE.InstancedMesh(pGeo, pMat, voxelCount);
    instancedVoxels.frustumCulled = false;
    voxelSeeds = new Float32Array(voxelCount * 3);
    for (let i = 0; i < voxelCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      voxelSeeds[i * 3] = side * (1.05 + Math.random() * 1.7);
      voxelSeeds[i * 3 + 1] = -0.8 + Math.random() * 2.4;
      voxelSeeds[i * 3 + 2] = -0.2 - Math.random() * 1.6;
      _color.set(i % 2 === 0 ? '#FF3647' : i % 3 === 0 ? '#C718FF' : '#F4F1EA');
      instancedVoxels.setColorAt(i, _color);
    }
    group.add(instancedVoxels);
  }

  // =========================================================================
  // 2. DARKNESS — Obsidian + Crying Obsidian Pedestal & Stepped Monoliths
  // =========================================================================
  else if (kind === 'darkness') {
    const veilMat = createDarknessVeilMaterial('#8E8899', '#23202A');
    shaderMaterials.push(veilMat);
    trackMat(veilMat);
    const veilPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(6.8, 4.4)), veilMat);
    veilPlane.position.set(0, 0.1, -1.65);
    group.add(veilPlane);

    const obsMat = trackMat(makeStandardBlockMat('#262230', 0.42, 0.25));
    const cryingMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#8E8899',
        emissive: new THREE.Color('#6D28D9'),
        emissiveIntensity: 0.52,
        roughness: 0.46,
        metalness: 0.22,
      }),
    );
    attachVanillaBlockTexture(obsMat, '/assets/minecraft/textures/block/obsidian.png', undefined, isAlive);
    attachVanillaBlockTexture(cryingMat, '/assets/minecraft/textures/block/crying_obsidian.png', undefined, isAlive);

    buildStandardPedestal(obsMat, obsMat, cryingMat);
    buildStackedColumn(-2.08, -1.45, -1.35, [obsMat, cryingMat, obsMat, cryingMat, obsMat], obsMat, 'monolith', 0.3);
    buildStackedColumn(2.08, -1.45, -1.35, [obsMat, obsMat, cryingMat, obsMat, obsMat], cryingMat, 'monolith', 1.0);
    buildStackedColumn(-1.38, -1.45, -1.65, [cryingMat, obsMat, obsMat], undefined, 'monolith', 1.8);
    buildStackedColumn(1.38, -1.45, -1.65, [obsMat, cryingMat, obsMat], undefined, 'monolith', 2.4);

    voxelCount = 22;
    const sGeo = trackGeo(new THREE.BoxGeometry(0.1, 0.1, 0.1));
    const sMat = trackMat(new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.55 }));
    instancedVoxels = new THREE.InstancedMesh(sGeo, sMat, voxelCount);
    instancedVoxels.frustumCulled = false;
    voxelSeeds = new Float32Array(voxelCount * 3);
    for (let i = 0; i < voxelCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      voxelSeeds[i * 3] = side * (1.1 + Math.random() * 1.75);
      voxelSeeds[i * 3 + 1] = -1.1 + Math.random() * 2.5;
      voxelSeeds[i * 3 + 2] = -0.3 - Math.random() * 1.6;
      _color.set(i % 4 === 0 ? '#7C3AED' : '#2C2736');
      instancedVoxels.setColorAt(i, _color);
    }
    group.add(instancedVoxels);
  }

  // =========================================================================
  // 3. ENDER — End Stone & Purpur Shrine Pedestal, End Pillars, Ender Pearls
  // =========================================================================
  else if (kind === 'ender') {
    const riftMat = createEnderRiftMaterial('#873CFF', '#43159E');
    shaderMaterials.push(riftMat);
    trackMat(riftMat);
    const riftPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(6.4, 3.8)), riftMat);
    riftPlane.position.set(0, 0.15, -1.95);
    group.add(riftPlane);

    const endStoneMat = trackMat(makeStandardBlockMat('#DDD6A8', 0.8, 0.04));
    const purpurMat = trackMat(makeStandardBlockMat('#A473A4', 0.56, 0.14));
    const obsMat = trackMat(makeStandardBlockMat('#1B1626', 0.45, 0.25));
    attachVanillaBlockTexture(endStoneMat, '/assets/minecraft/textures/block/end_stone.png', undefined, isAlive);
    attachVanillaBlockTexture(purpurMat, '/assets/minecraft/textures/block/purpur_block.png', undefined, isAlive);
    attachVanillaBlockTexture(obsMat, '/assets/minecraft/textures/block/obsidian.png', undefined, isAlive);

    buildStandardPedestal(purpurMat, endStoneMat, obsMat);
    buildStackedColumn(-2.0, -1.42, -1.25, [endStoneMat, obsMat, obsMat, purpurMat], obsMat, 'pillar', 0.2);
    buildStackedColumn(2.0, -1.42, -1.25, [endStoneMat, obsMat, purpurMat, obsMat], purpurMat, 'pillar', 1.1);
    buildStackedColumn(-1.35, -1.42, -1.65, [endStoneMat, purpurMat], undefined, 'pillar', 1.9);
    buildStackedColumn(1.35, -1.42, -1.65, [endStoneMat, obsMat], undefined, 'pillar', 2.5);

    void loadPixelExtrudedGeometry('/assets/minecraft/textures/item/ender_pearl.png', 0.52)
      .then((pearlRes) => {
        if (!isAlive()) return;
        const pearlMat = trackMat(
          new THREE.MeshStandardMaterial({
            map: pearlRes.texture,
            emissiveMap: pearlRes.emissiveTexture,
            emissive: new THREE.Color('#2DD4BF'),
            emissiveIntensity: 0.55,
            vertexColors: true,
            roughness: 0.28,
            metalness: 0.22,
          }),
        );
        const pearlPositions: Array<[number, number, number]> = [
          [-1.34, 0.45, 0.28],
          [1.32, 0.62, 0.18],
          [-1.12, -0.58, 0.4],
        ];
        pearlPositions.forEach(([x, y, z], idx) => {
          const pMesh = new THREE.Mesh(pearlRes.geometry, pearlMat);
          pMesh.position.set(x, y, z);
          group.add(pMesh);
          registerProp(pMesh, 'pearl', idx * 1.6, true);
        });
      })
      .catch(() => {});

    voxelCount = 22;
    const vGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.08, 0.08));
    const vMat = trackMat(new THREE.MeshBasicMaterial({ color: '#FFFFFF' }));
    instancedVoxels = new THREE.InstancedMesh(vGeo, vMat, voxelCount);
    instancedVoxels.frustumCulled = false;
    voxelSeeds = new Float32Array(voxelCount * 3);
    for (let i = 0; i < voxelCount; i++) {
      voxelSeeds[i * 3] = (Math.random() - 0.5) * 4.4;
      voxelSeeds[i * 3 + 1] = (Math.random() - 0.5) * 2.4;
      voxelSeeds[i * 3 + 2] = -0.3 - Math.random() * 1.5;
      _color.set(i % 2 === 0 ? '#A855F7' : '#2DD4BF');
      instancedVoxels.setColorAt(i, _color);
    }
    group.add(instancedVoxels);

    customUpdater = (elapsed, _dt, watt, reducedMotion) => {
      if (!instancedVoxels || reducedMotion) return;
      for (let i = 0; i < voxelCount; i++) {
        const stepBucket = Math.floor(elapsed * (0.65 + watt.normalizedEnergy * 0.85) + i * 0.37);
        const hopX = Math.sin(stepBucket * 12.9898 + i) * 2.2;
        const hopY = Math.cos(stepBucket * 78.233 + i * 2) * 1.3;
        const hopZ = -0.35 - (Math.sin(stepBucket * 43.12 + i) * 0.5 + 0.5) * 1.4;
        const safeX = Math.abs(hopX) < 1.05 ? (hopX >= 0 ? 1.15 : -1.15) : hopX;
        const blink = Math.abs(Math.sin(elapsed * 2.6 + i * 0.8));
        _dummy.position.set(safeX, hopY, hopZ);
        _dummy.scale.setScalar((0.6 + watt.environmentEnergy * 0.6) * blink);
        _dummy.rotation.set(elapsed + i, elapsed * 0.6, 0);
        _dummy.updateMatrix();
        instancedVoxels.setMatrixAt(i, _dummy.matrix);
      }
      instancedVoxels.instanceMatrix.needsUpdate = true;
    };
  }

  // =========================================================================
  // 4. WIND (breeze) — White Concrete + Iron Pedestal, Airflow Ribbons (ZERO rings!)
  // =========================================================================
  else if (kind === 'breeze') {
    const stoneMat = trackMat(makeStandardBlockMat('#CBD5E1', 0.62, 0.14));
    const ironMat = trackMat(makeStandardBlockMat('#94A3B8', 0.38, 0.48));
    attachVanillaBlockTexture(stoneMat, '/assets/minecraft/textures/block/white_concrete.png', undefined, isAlive);
    attachVanillaBlockTexture(ironMat, '/assets/minecraft/textures/block/iron_block.png', undefined, isAlive);

    buildStandardPedestal(ironMat, stoneMat, stoneMat);
    buildStackedColumn(-1.95, -1.42, -1.35, [stoneMat, ironMat, stoneMat], ironMat, 'monolith', 0.5);
    buildStackedColumn(1.95, -1.42, -1.35, [ironMat, stoneMat, ironMat], stoneMat, 'monolith', 1.3);

    const ribbonCoords: Array<[number, number, number, number]> = [
      [0, 0.92, -0.95, 0.08],
      [-0.2, 0.28, -1.3, -0.05],
      [0.15, -0.4, -1.05, 0.11],
      [0.3, 1.3, -1.5, 0.04],
    ];
    ribbonCoords.forEach(([x, y, z, rotZ], i) => {
      const rMat = createWindStreamlineMaterial('#5EEAD4', '#E2E8F0');
      rMat.uniforms.uTime.value = i * 1.7;
      shaderMaterials.push(rMat);
      trackMat(rMat);
      const ribbon = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(6.4, 0.44, 24, 1)), rMat);
      ribbon.position.set(x, y, z);
      ribbon.rotation.z = rotZ;
      ribbon.rotation.y = (i % 2 === 0 ? 1 : -1) * 0.12;
      group.add(ribbon);
    });

    void loadPixelExtrudedGeometry('/assets/minecraft/textures/item/wind_charge.png', 0.46)
      .then((wcRes) => {
        if (!isAlive()) return;
        const wcMat = trackMat(
          new THREE.MeshStandardMaterial({
            map: wcRes.texture,
            emissiveMap: wcRes.emissiveTexture,
            emissive: new THREE.Color('#5EEAD4'),
            emissiveIntensity: 0.65,
            vertexColors: true,
            roughness: 0.28,
          }),
        );
        const wcPos: Array<[number, number, number]> = [
          [-1.4, 0.52, 0.22],
          [1.42, -0.22, 0.28],
          [-1.18, -0.7, -0.25],
        ];
        wcPos.forEach(([x, y, z], idx) => {
          const m = new THREE.Mesh(wcRes.geometry, wcMat);
          m.position.set(x, y, z);
          group.add(m);
          registerProp(m, 'wind_charge', idx * 1.4, true);
        });
      })
      .catch(() => {});

    voxelCount = 24;
    const wGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.036, 0.036));
    const wMat = trackMat(new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.72 }));
    instancedVoxels = new THREE.InstancedMesh(wGeo, wMat, voxelCount);
    instancedVoxels.frustumCulled = false;
    voxelSeeds = new Float32Array(voxelCount * 3);
    for (let i = 0; i < voxelCount; i++) {
      voxelSeeds[i * 3] = (Math.random() - 0.5) * 5.6;
      voxelSeeds[i * 3 + 1] = -0.8 + Math.random() * 2.5;
      voxelSeeds[i * 3 + 2] = -0.35 - Math.random() * 1.4;
      _color.set(i % 2 === 0 ? '#99F6E4' : '#E2E8F0');
      instancedVoxels.setColorAt(i, _color);
    }
    group.add(instancedVoxels);

    customUpdater = (elapsed, _dt, watt, reducedMotion, pVel) => {
      if (!instancedVoxels || reducedMotion) return;
      const windSpeed = 1.5 + watt.normalizedEnergy * 2.2 + Math.min(2.0, Math.hypot(pVel.x, pVel.y) * 0.7);
      for (let i = 0; i < voxelCount; i++) {
        const bx = voxelSeeds[i * 3];
        const by = voxelSeeds[i * 3 + 1];
        const bz = voxelSeeds[i * 3 + 2];
        const span = 6.8;
        const x = (((bx + elapsed * windSpeed) % span) + span) % span - span * 0.5;
        const y = by + Math.sin(elapsed * 2.3 + i) * 0.12;
        _dummy.position.set(x, y, bz);
        _dummy.scale.set(0.75 + watt.normalizedEnergy * 0.65, 1, 1);
        _dummy.rotation.set(0, 0, 0.08);
        _dummy.updateMatrix();
        instancedVoxels.setMatrixAt(i, _dummy.matrix);
      }
      instancedVoxels.instanceMatrix.needsUpdate = true;
    };
  }

  // =========================================================================
  // 5. FIRE — Basalt, Blackstone, Magma & Lava Crucible Pedestal + Rising Embers
  // =========================================================================
  else if (kind === 'fire') {
    const shimmerMat = createFireShimmerMaterial('#FF6B1A', '#991B1B');
    shaderMaterials.push(shimmerMat);
    trackMat(shimmerMat);
    const shimmerPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(6.2, 4.2)), shimmerMat);
    shimmerPlane.position.set(0, 0.15, -1.75);
    group.add(shimmerPlane);

    const basaltMat = trackMat(makeStandardBlockMat('#3A373D', 0.78, 0.12));
    const blackstoneMat = trackMat(makeStandardBlockMat('#262228', 0.74, 0.14));
    const magmaMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        emissive: new THREE.Color('#FF5A1F'),
        emissiveIntensity: 0.72,
        roughness: 0.55,
      }),
    );
    const lavaMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        emissive: new THREE.Color('#FF6B1A'),
        emissiveIntensity: 1.0,
        roughness: 0.35,
      }),
    );

    attachVanillaBlockTexture(basaltMat, '/assets/minecraft/textures/block/basalt_side.png', undefined, isAlive);
    attachVanillaBlockTexture(blackstoneMat, '/assets/minecraft/textures/block/blackstone.png', undefined, isAlive);
    attachVanillaBlockTexture(
      magmaMat,
      '/assets/minecraft/textures/block/magma.png',
      '/assets/minecraft/textures/block/magma.png.mcmeta',
      isAlive,
    );
    attachVanillaBlockTexture(
      lavaMat,
      '/assets/minecraft/textures/block/lava_still.png',
      '/assets/minecraft/textures/block/lava_still.png.mcmeta',
      isAlive,
    );

    buildStandardPedestal(blackstoneMat, basaltMat, magmaMat);
    // Flanking stepped volcanic basalt/magma pillars + outer lava basins (strictly grid-separated)
    buildStackedColumn(-1.95, -1.42, -1.35, [basaltMat, magmaMat, basaltMat, blackstoneMat], magmaMat, 'pillar', 0.4);
    buildStackedColumn(1.95, -1.42, -1.35, [basaltMat, blackstoneMat, magmaMat, basaltMat], basaltMat, 'pillar', 1.2);
    placePedestalBlock(-2.4, CORRUPTION_PEDESTAL_TOP_Y - 0.3, -1.45, lavaMat, true);
    placePedestalBlock(2.4, CORRUPTION_PEDESTAL_TOP_Y - 0.3, -1.45, lavaMat, true);

    voxelCount = 30;
    const eGeo = trackGeo(new THREE.BoxGeometry(0.068, 0.068, 0.068));
    const eMat = trackMat(new THREE.MeshBasicMaterial({ color: '#FFFFFF' }));
    instancedVoxels = new THREE.InstancedMesh(eGeo, eMat, voxelCount);
    instancedVoxels.frustumCulled = false;
    voxelSeeds = new Float32Array(voxelCount * 3);
    for (let i = 0; i < voxelCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      voxelSeeds[i * 3] = side * (0.95 + Math.random() * 1.7);
      voxelSeeds[i * 3 + 1] = -1.2 + Math.random() * 2.8;
      voxelSeeds[i * 3 + 2] = -0.25 - Math.random() * 1.45;
      _color.set(i % 3 === 0 ? '#FDBA74' : i % 2 === 0 ? '#FF6B1A' : '#EF4444');
      instancedVoxels.setColorAt(i, _color);
    }
    group.add(instancedVoxels);

    customUpdater = (elapsed, _dt, watt, reducedMotion) => {
      if (!instancedVoxels || reducedMotion) return;
      const riseSpeed = 0.65 + watt.normalizedEnergy * 1.15;
      for (let i = 0; i < voxelCount; i++) {
        const bx = voxelSeeds[i * 3];
        const by = voxelSeeds[i * 3 + 1];
        const bz = voxelSeeds[i * 3 + 2];
        const span = 3.2;
        const y = (((by + elapsed * riseSpeed) % span) + span) % span - 1.35;
        const swayX = bx + Math.sin(elapsed * 2.2 + i) * 0.12;
        const fade = Math.max(0.15, 1 - (y + 1.35) / span);
        _dummy.position.set(swayX, y, bz);
        _dummy.scale.setScalar((0.72 + watt.normalizedEnergy * 0.6) * fade);
        _dummy.rotation.set(elapsed + i, elapsed * 0.7, 0);
        _dummy.updateMatrix();
        instancedVoxels.setMatrixAt(i, _dummy.matrix);
      }
      instancedVoxels.instanceMatrix.needsUpdate = true;
    };
  }

  // =========================================================================
  // 6. VELOCITY — Obsidian/Iron Runway Pedestal, Slipstream Planes & Chevron Wings
  // =========================================================================
  else if (kind === 'velocity') {
    const railMat = trackMat(makeStandardBlockMat('#475569', 0.34, 0.58));
    const obsMat = trackMat(makeStandardBlockMat('#1E293B', 0.45, 0.35));
    attachVanillaBlockTexture(railMat, '/assets/minecraft/textures/block/iron_block.png', undefined, isAlive);
    attachVanillaBlockTexture(obsMat, '/assets/minecraft/textures/block/obsidian.png', undefined, isAlive);

    buildStandardPedestal(railMat, obsMat, obsMat);

    for (let i = 0; i < 4; i++) {
      const sMat = createSlipstreamGlitchMaterial('#22D3EE', '#0F3C5C', false);
      sMat.uniforms.uTime.value = i * 0.8;
      shaderMaterials.push(sMat);
      trackMat(sMat);
      const plane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(6.4, 0.4)), sMat);
      plane.position.set(0, -0.7 + i * 0.58, -1.35 - (i % 2) * 0.45);
      plane.rotation.y = i % 2 === 0 ? 0.14 : -0.14;
      group.add(plane);
    }

    // Swept chevron voxel wings left/right built from crisp non-stretched cubes
    const buildWing = (sign: -1 | 1, yOffset: number, phase: number) => {
      const wing = new THREE.Group();
      wing.position.set(sign * 1.75, yOffset, -1.05);
      for (let step = 0; step < 3; step++) {
        const block = new THREE.Mesh(
          halfSlabGeo,
          step % 2 === 0 ? railMat : obsMat,
        );
        block.position.set(sign * step * 0.42, step * 0.18, -step * 0.28);
        wing.add(block);
      }
      group.add(wing);
      registerProp(wing, 'shard', phase, true);
    };
    buildWing(-1, 0.18, 0.4);
    buildWing(1, 0.18, 1.4);
    buildWing(-1, -0.58, 2.2);
    buildWing(1, -0.58, 3.0);

    voxelCount = 26;
    const kGeo = trackGeo(new THREE.BoxGeometry(0.038, 0.038, 0.3));
    const kMat = trackMat(new THREE.MeshBasicMaterial({ color: '#FFFFFF' }));
    instancedVoxels = new THREE.InstancedMesh(kGeo, kMat, voxelCount);
    instancedVoxels.frustumCulled = false;
    voxelSeeds = new Float32Array(voxelCount * 3);
    for (let i = 0; i < voxelCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      voxelSeeds[i * 3] = side * (1.05 + Math.random() * 1.75);
      voxelSeeds[i * 3 + 1] = -0.7 + Math.random() * 2.2;
      voxelSeeds[i * 3 + 2] = -2.8 + Math.random() * 3.8;
      _color.set(i % 3 === 0 ? '#A5F3FC' : i % 2 === 0 ? '#22D3EE' : '#38BDF8');
      instancedVoxels.setColorAt(i, _color);
    }
    group.add(instancedVoxels);

    customUpdater = (elapsed, _dt, watt, reducedMotion, pVel) => {
      if (!instancedVoxels || reducedMotion) return;
      const velBoost = Math.min(3.5, Math.hypot(pVel.x, pVel.y) * 1.2);
      const speed = 2.4 + watt.normalizedEnergy * 3.1 + velBoost;
      for (let i = 0; i < voxelCount; i++) {
        const bx = voxelSeeds[i * 3];
        const by = voxelSeeds[i * 3 + 1];
        const bz = voxelSeeds[i * 3 + 2];
        const span = 4.6;
        const z = (((bz + elapsed * speed) % span) + span) % span - 3.3;
        _dummy.position.set(bx, by, z);
        _dummy.scale.set(1, 1, 0.7 + watt.normalizedEnergy * 0.95 + velBoost * 0.22);
        _dummy.rotation.set(0, 0, 0);
        _dummy.updateMatrix();
        instancedVoxels.setMatrixAt(i, _dummy.matrix);
      }
      instancedVoxels.instanceMatrix.needsUpdate = true;
    };
  }

  // =========================================================================
  // 7. HEALTH — Non-Intersecting Obsidian/Crimson Altar + HUD Hearts (Zero Z-Fight!)
  // =========================================================================
  else if (kind === 'health') {
    const obsMat = trackMat(makeStandardBlockMat('#1B1622', 0.5, 0.22));
    const crimsonBlockMat = trackMat(makeStandardBlockMat('#991B1B', 0.58, 0.12));
    const corePulseMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#F43F5E',
        emissive: new THREE.Color('#F43F5E'),
        emissiveIntensity: 0.78,
        roughness: 0.32,
      }),
    );
    attachVanillaBlockTexture(obsMat, '/assets/minecraft/textures/block/obsidian.png', undefined, isAlive);
    attachVanillaBlockTexture(crimsonBlockMat, '/assets/minecraft/textures/block/red_concrete.png', undefined, isAlive);

    buildStandardPedestal(crimsonBlockMat, obsMat, obsMat);
    // Clean stacked columns with non-overlapping central crimson pulse block
    buildStackedColumn(-1.95, -1.42, -1.35, [obsMat, corePulseMat, obsMat], crimsonBlockMat, 'monolith', 0.5);
    buildStackedColumn(1.95, -1.42, -1.35, [obsMat, corePulseMat, obsMat], crimsonBlockMat, 'monolith', 1.5);

    void Promise.all([
      loadPixelExtrudedGeometry('/assets/minecraft/textures/gui/sprites/hud/heart/full.png', 0.48),
      loadPixelExtrudedGeometry('/assets/minecraft/textures/gui/sprites/hud/heart/container.png', 0.44),
    ])
      .then(([fullHeart, emptyHeart]) => {
        if (!isAlive()) return;
        const fullMat = trackMat(
          new THREE.MeshStandardMaterial({
            map: fullHeart.texture,
            emissiveMap: fullHeart.emissiveTexture,
            emissive: new THREE.Color('#F43F5E'),
            emissiveIntensity: 0.52,
            vertexColors: true,
            roughness: 0.25,
          }),
        );
        const containerMat = trackMat(
          new THREE.MeshStandardMaterial({
            map: emptyHeart.texture,
            vertexColors: true,
            roughness: 0.48,
          }),
        );

        const heartCoords: Array<[number, number, number, boolean]> = [
          [-1.34, 0.62, 0.22, true],
          [1.34, 0.62, 0.22, true],
          [-1.18, -0.45, 0.3, false],
          [1.18, -0.45, 0.3, true],
        ];
        heartCoords.forEach(([x, y, z, full], idx) => {
          const hMesh = new THREE.Mesh(
            full ? fullHeart.geometry : emptyHeart.geometry,
            full ? fullMat : containerMat,
          );
          hMesh.position.set(x, y, z);
          group.add(hMesh);
          registerProp(hMesh, 'heart', idx * 0.9, true);
        });
      })
      .catch(() => {});

    voxelCount = 20;
    const hGeo = trackGeo(new THREE.BoxGeometry(0.068, 0.068, 0.068));
    const hMat = trackMat(new THREE.MeshBasicMaterial({ color: '#FFFFFF' }));
    instancedVoxels = new THREE.InstancedMesh(hGeo, hMat, voxelCount);
    instancedVoxels.frustumCulled = false;
    voxelSeeds = new Float32Array(voxelCount * 3);
    for (let i = 0; i < voxelCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      voxelSeeds[i * 3] = side * (1.0 + Math.random() * 1.75);
      voxelSeeds[i * 3 + 1] = -0.9 + Math.random() * 2.2;
      voxelSeeds[i * 3 + 2] = -0.2 - Math.random() * 1.4;
      _color.set(i % 3 === 0 ? '#10B981' : '#F43F5E');
      instancedVoxels.setColorAt(i, _color);
    }
    group.add(instancedVoxels);

    customUpdater = (elapsed, _dt, watt, reducedMotion) => {
      const bpmFreq = 1.0 + watt.normalizedEnergy * 0.55;
      const phase = ((elapsed * bpmFreq) % 1 + 1) % 1;
      const pulse =
        Math.exp(-Math.pow((phase - 0.14) * 16, 2)) +
        0.65 * Math.exp(-Math.pow((phase - 0.32) * 18, 2));

      corePulseMat.emissiveIntensity = 0.45 + pulse * 0.95 + watt.normalizedEnergy * 0.4;
      corePulseMat.emissive.set(watt.negativeDistortion > 0.6 ? '#991B1B' : '#F43F5E');

      if (!reducedMotion) {
        for (const p of interactiveProps) {
          if (p.kind === 'heart') {
            p.object.scale.setScalar(1 + pulse * (0.12 + watt.normalizedEnergy * 0.08));
          }
        }
      }
    };
  }

  // =========================================================================
  // 8. INVINCIBILITY (invin) — Gold & Quartz Bastion Pedestal + Rear Towers (NO glass dome!)
  // =========================================================================
  else if (kind === 'invin') {
    const goldMat = trackMat(makeStandardBlockMat('#FACC15', 0.28, 0.72));
    const quartzMat = trackMat(makeStandardBlockMat('#F1F5F9', 0.38, 0.18));
    const ironMat = trackMat(makeStandardBlockMat('#CBD5E1', 0.34, 0.58));
    attachVanillaBlockTexture(goldMat, '/assets/minecraft/textures/block/gold_block.png', undefined, isAlive);
    attachVanillaBlockTexture(quartzMat, '/assets/minecraft/textures/block/quartz_block_side.png', undefined, isAlive);
    attachVanillaBlockTexture(ironMat, '/assets/minecraft/textures/block/iron_block.png', undefined, isAlive);

    buildStandardPedestal(goldMat, quartzMat, ironMat);
    // Flanking Gold & Quartz defensive parapet towers strictly behind/beside model
    buildStackedColumn(-2.05, -1.42, -1.55, [quartzMat, quartzMat, ironMat, goldMat], quartzMat, 'bastion', 0.3);
    buildStackedColumn(2.05, -1.42, -1.55, [quartzMat, quartzMat, ironMat, goldMat], quartzMat, 'bastion', 1.1);
    buildStackedColumn(-1.35, -1.42, -1.8, [ironMat, goldMat], quartzMat, 'bastion', 1.8);
    buildStackedColumn(1.35, -1.42, -1.8, [ironMat, goldMat], quartzMat, 'bastion', 2.4);

    voxelCount = 20;
    const bGeo = trackGeo(new THREE.BoxGeometry(0.1, 0.1, 0.1));
    const bMat = trackMat(new THREE.MeshBasicMaterial({ color: '#FFFFFF' }));
    instancedVoxels = new THREE.InstancedMesh(bGeo, bMat, voxelCount);
    instancedVoxels.frustumCulled = false;
    voxelSeeds = new Float32Array(voxelCount * 3);
    for (let i = 0; i < voxelCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      voxelSeeds[i * 3] = side * (1.2 + Math.random() * 1.45);
      voxelSeeds[i * 3 + 1] = -0.8 + Math.random() * 2.1;
      voxelSeeds[i * 3 + 2] = -1.0 - Math.random() * 0.9;
      _color.set(i % 3 === 0 ? '#FEF08A' : i % 2 === 0 ? '#EAB308' : '#E2E8F0');
      instancedVoxels.setColorAt(i, _color);
    }
    group.add(instancedVoxels);
  }

  // =========================================================================
  // 9. OCEAN — Prismarine Shrine Pedestal, Coral Blocks, 3D Trident & Caustics
  // =========================================================================
  else {
    const causticMat = createOceanCausticMaterial('#38BDF8', '#0F766E');
    shaderMaterials.push(causticMat);
    trackMat(causticMat);
    const causticFloor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(7.2, 4.8, 16, 16)), causticMat);
    causticFloor.rotation.x = -Math.PI / 2.25;
    causticFloor.position.set(0, -1.48, -0.5);
    group.add(causticFloor);

    const prismMat = trackMat(makeStandardBlockMat('#479A8F', 0.56, 0.14));
    const darkPrismMat = trackMat(makeStandardBlockMat('#1E4E4A', 0.52, 0.16));
    const brickMat = trackMat(makeStandardBlockMat('#5BB5A2', 0.54, 0.14));
    const tubeCoralMat = trackMat(makeStandardBlockMat('#3B82F6', 0.72, 0.05));
    const brainCoralMat = trackMat(makeStandardBlockMat('#EC4899', 0.72, 0.05));

    attachVanillaBlockTexture(
      prismMat,
      '/assets/minecraft/textures/block/prismarine.png',
      '/assets/minecraft/textures/block/prismarine.png.mcmeta',
      isAlive,
    );
    attachVanillaBlockTexture(darkPrismMat, '/assets/minecraft/textures/block/dark_prismarine.png', undefined, isAlive);
    attachVanillaBlockTexture(brickMat, '/assets/minecraft/textures/block/prismarine_bricks.png', undefined, isAlive);
    attachVanillaBlockTexture(tubeCoralMat, '/assets/minecraft/textures/block/tube_coral_block.png', undefined, isAlive);
    attachVanillaBlockTexture(brainCoralMat, '/assets/minecraft/textures/block/brain_coral_block.png', undefined, isAlive);

    buildStandardPedestal(brickMat, darkPrismMat, prismMat);
    buildStackedColumn(-2.05, -1.42, -1.35, [darkPrismMat, prismMat, brickMat, prismMat], darkPrismMat, 'coral', 0.4);
    buildStackedColumn(2.05, -1.42, -1.35, [darkPrismMat, brickMat, prismMat, darkPrismMat], prismMat, 'coral', 1.2);
    // Coral reefs cleanly positioned beside pedestal corners
    placePedestalBlock(-2.35, CORRUPTION_PEDESTAL_TOP_Y - 0.18, -0.75, tubeCoralMat, false);
    placePedestalBlock(2.35, CORRUPTION_PEDESTAL_TOP_Y - 0.18, -0.75, brainCoralMat, false);

    // Authentic 3D Vanilla Trident Relic seated above a prismarine left plinth
    void loadPixelExtrudedGeometry('/assets/minecraft/textures/item/trident.png', 1.65)
      .then((tridentRes) => {
        if (!isAlive()) return;
        const tridentMat = trackMat(
          new THREE.MeshStandardMaterial({
            map: tridentRes.texture,
            emissiveMap: tridentRes.emissiveTexture,
            emissive: new THREE.Color('#38BDF8'),
            emissiveIntensity: 0.45,
            vertexColors: true,
            roughness: 0.28,
            metalness: 0.42,
          }),
        );
        const tridentMesh = new THREE.Mesh(tridentRes.geometry, tridentMat);
        tridentMesh.position.set(-1.38, 0.22, -0.35);
        tridentMesh.rotation.set(0.05, 0.24, -0.2);
        group.add(tridentMesh);
        registerProp(tridentMesh, 'trident', 0.4, true);
      })
      .catch(() => {});

    voxelCount = 24;
    const bGeo = trackGeo(new THREE.BoxGeometry(0.062, 0.062, 0.062));
    const bMat = trackMat(new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.72 }));
    instancedVoxels = new THREE.InstancedMesh(bGeo, bMat, voxelCount);
    instancedVoxels.frustumCulled = false;
    voxelSeeds = new Float32Array(voxelCount * 3);
    for (let i = 0; i < voxelCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      voxelSeeds[i * 3] = side * (1.0 + Math.random() * 1.75);
      voxelSeeds[i * 3 + 1] = -1.35 + Math.random() * 2.8;
      voxelSeeds[i * 3 + 2] = -0.2 - Math.random() * 1.5;
      _color.set(i % 2 === 0 ? '#7DD3FC' : '#BAE6FD');
      instancedVoxels.setColorAt(i, _color);
    }
    group.add(instancedVoxels);

    customUpdater = (elapsed, _dt, watt, reducedMotion) => {
      if (!instancedVoxels || reducedMotion) return;
      const bubbleSpeed = 0.45 + watt.normalizedEnergy * 0.65;
      for (let i = 0; i < voxelCount; i++) {
        const bx = voxelSeeds[i * 3];
        const by = voxelSeeds[i * 3 + 1];
        const bz = voxelSeeds[i * 3 + 2];
        const span = 3.2;
        const y = (((by + elapsed * bubbleSpeed) % span) + span) % span - 1.4;
        const wobbleX = bx + Math.sin(elapsed * 2.1 + i) * 0.09;
        _dummy.position.set(wobbleX, y, bz);
        _dummy.scale.setScalar(0.75 + Math.sin(elapsed * 3 + i) * 0.22);
        _dummy.rotation.set(0, elapsed * 0.5, 0);
        _dummy.updateMatrix();
        instancedVoxels.setMatrixAt(i, _dummy.matrix);
      }
      instancedVoxels.instanceMatrix.needsUpdate = true;
    };
  }

  const update: CorruptionEnvironmentInstance['update'] = ({
    elapsed,
    dt,
    pointerNdc,
    pointerVelocity,
    watt,
    hoveredObject,
    transitionAlpha,
    transitionKind,
    chamberExit,
    reducedMotion,
  }) => {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    const visFactor = Math.max(0.001, transitionAlpha * (1 - chamberExit * 1.1));
    const shaderAlpha = Math.max(0, transitionAlpha * (1 - chamberExit * 1.15));

    // Step pedestal ground scale smoothly without sinking center sculpture
    architectureGroup.scale.setScalar(Math.max(0.001, transitionAlpha * (1 - chamberExit * 0.6)));

    for (const sMat of shaderMaterials) {
      sMat.uniforms.uTime.value = elapsed;
      sMat.uniforms.uIntensity.value = watt.environmentEnergy;
      sMat.uniforms.uOpacity.value = shaderAlpha;
      sMat.uniforms.uPointer.value.set(pointerNdc.x, pointerNdc.y);
    }

    const decay = Math.exp(-safeDt * 7.5);
    for (const prop of interactiveProps) {
      const isHovered =
        hoveredObject !== null &&
        (hoveredObject === prop.object || hoveredObject.userData?.propOwner === prop.object);

      prop.hoverAmount = THREE.MathUtils.lerp(
        prop.hoverAmount,
        isHovered ? 1 : 0,
        1 - Math.exp(-safeDt * 11),
      );
      prop.clickRecoil *= decay;

      const hoverBoost = prop.hoverAmount * 0.12 + prop.clickRecoil * 0.2;

      if (reducedMotion || !prop.floating) {
        prop.object.position.set(
          prop.basePosition.x,
          prop.basePosition.y + hoverBoost * 0.12,
          prop.basePosition.z,
        );
        prop.object.rotation.copy(prop.baseRotation);
        prop.object.scale.copy(prop.baseScale).multiplyScalar(visFactor);
        continue;
      }

      let floatY = Math.sin(elapsed * 1.3 + prop.phase) * 0.065;
      let floatX = 0;
      let rotBoostY = prop.hoverAmount * 0.28 + prop.clickRecoil * 0.45;
      let rotBoostX = 0;

      if (prop.kind === 'card') {
        floatY = Math.sin(elapsed * (1.6 + watt.normalizedEnergy * 1.2) + prop.phase) * 0.095;
        floatX = Math.cos(elapsed * 1.1 + prop.phase) * 0.035;
        rotBoostY += Math.sin(elapsed * 0.85 + prop.phase) * 0.2 + pointerNdc.x * 0.15;
        rotBoostX = pointerNdc.y * 0.12;
      } else if (prop.kind === 'wind_charge' || prop.kind === 'pearl') {
        floatY = Math.sin(elapsed * 2.0 + prop.phase) * 0.1;
        rotBoostY += elapsed * 0.42;
      } else if (prop.kind === 'trident') {
        floatY = Math.sin(elapsed * 1.2) * 0.055;
        rotBoostY += Math.sin(elapsed * 0.65) * 0.07 + pointerNdc.x * 0.1;
      }

      const scatterRatio =
        (transitionKind === 'idle' ? 0 : 1 - transitionAlpha) + chamberExit * 1.1;
      const dirX = prop.basePosition.x >= 0 ? 1 : -1;
      const scatterX = dirX * scatterRatio * 1.9;
      const scatterY = scatterRatio * 0.6;

      prop.object.position.set(
        prop.basePosition.x + floatX + scatterX + pointerNdc.x * 0.06,
        prop.basePosition.y + floatY + hoverBoost * 0.35 + scatterY - pointerNdc.y * 0.04,
        prop.basePosition.z + hoverBoost * 0.5,
      );
      prop.object.rotation.set(
        prop.baseRotation.x + rotBoostX,
        prop.baseRotation.y + rotBoostY,
        prop.baseRotation.z,
      );

      if (prop.kind !== 'heart') {
        prop.object.scale
          .copy(prop.baseScale)
          .multiplyScalar((1 + prop.hoverAmount * 0.08) * visFactor);
      }
    }

    if (customUpdater) {
      customUpdater(elapsed, safeDt, watt, reducedMotion, pointerVelocity);
    } else if (instancedVoxels && !reducedMotion) {
      for (let i = 0; i < voxelCount; i++) {
        const bx = voxelSeeds[i * 3];
        const by = voxelSeeds[i * 3 + 1];
        const bz = voxelSeeds[i * 3 + 2];
        const speed = 0.55 + watt.normalizedEnergy * 0.8;
        _dummy.position.set(
          bx + Math.sin(elapsed * speed + i) * 0.12,
          by + Math.cos(elapsed * speed * 0.8 + i) * 0.14,
          bz,
        );
        _dummy.scale.setScalar((0.72 + watt.normalizedEnergy * 0.45) * visFactor);
        _dummy.rotation.set(elapsed * 0.55 + i, elapsed * 0.38, 0);
        _dummy.updateMatrix();
        instancedVoxels.setMatrixAt(i, _dummy.matrix);
      }
      instancedVoxels.instanceMatrix.needsUpdate = true;
    }

    if (instancedVoxels) {
      instancedVoxels.visible = visFactor > 0.03;
    }
  };

  return {
    kind,
    group,
    interactiveProps,
    shaderMaterials,
    update,
    triggerPropReaction: (obj) => {
      const target = interactiveProps.find(
        (p) => p.object === obj || obj.userData?.propOwner === p.object,
      );
      if (target) {
        target.clickRecoil = 1.0;
      }
    },
    dispose: () => {
      alive = false;
      for (const g of ownedGeometries) g.dispose();
      for (const m of ownedMaterials) m.dispose();
      for (const t of ownedTextures) t.dispose();
    },
  };
}
