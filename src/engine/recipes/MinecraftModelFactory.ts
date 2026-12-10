import * as THREE from 'three';
import {
  ITEMS_BY_ID,
  type VanillaItemId,
} from '../../data/recipes.data';
import { buildPixelExtrusionGeometryFromRgba } from '../minecraft/PixelArtExtruder';
import {
  vanillaTextureManager,
  type PixelSamplePoint,
} from './VanillaTextureManager';

export interface BuiltItemModel {
  group: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
  samples: PixelSamplePoint[];
  lidPivot?: THREE.Group;
  shulkerLidPivot?: THREE.Group;
  dispose: () => void;
}

type FaceName = 'north' | 'south' | 'east' | 'west' | 'up' | 'down';

interface FaceUvDef {
  uv: [number, number, number, number]; // [u0, v0, u1, v1] in texels (0..texW, 0..texH, y top-down)
  rotation?: 0 | 90 | 180 | 270;
  texWidth?: number;
  texHeight?: number;
}

function buildTexturedCuboid(
  from: [number, number, number],
  to: [number, number, number],
  faces: Partial<Record<FaceName, { materialIndex: number; spec: FaceUvDef }>>,
  centerOffset: [number, number, number] = [-8, -8, -8],
  scale = 1 / 16,
): THREE.BufferGeometry {
  const x0 = (from[0] + centerOffset[0]) * scale;
  const x1 = (to[0] + centerOffset[0]) * scale;
  const y0 = (from[1] + centerOffset[1]) * scale;
  const y1 = (to[1] + centerOffset[1]) * scale;
  const z0 = (from[2] + centerOffset[2]) * scale;
  const z1 = (to[2] + centerOffset[2]) * scale;

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const geo = new THREE.BufferGeometry();

  // Note: In Three.js right-handed coordinates (+Z toward viewer = south, -Z = north):
  // Let's map Mojang north (-Z), south (+Z), east (+X), west (-X), up (+Y), down (-Y) cleanly.
  const quadCorners: Record<
    FaceName,
    {
      pts: [
        [number, number, number],
        [number, number, number],
        [number, number, number],
        [number, number, number],
      ];
      n: [number, number, number];
    }
  > = {
    south: {
      pts: [
        [x0, y0, z1],
        [x1, y0, z1],
        [x1, y1, z1],
        [x0, y1, z1],
      ],
      n: [0, 0, 1],
    },
    north: {
      pts: [
        [x1, y0, z0],
        [x0, y0, z0],
        [x0, y1, z0],
        [x1, y1, z0],
      ],
      n: [0, 0, -1],
    },
    east: {
      pts: [
        [x1, y0, z1],
        [x1, y0, z0],
        [x1, y1, z0],
        [x1, y1, z1],
      ],
      n: [1, 0, 0],
    },
    west: {
      pts: [
        [x0, y0, z0],
        [x0, y0, z1],
        [x0, y1, z1],
        [x0, y1, z0],
      ],
      n: [-1, 0, 0],
    },
    up: {
      pts: [
        [x0, y1, z1],
        [x1, y1, z1],
        [x1, y1, z0],
        [x0, y1, z0],
      ],
      n: [0, 1, 0],
    },
    down: {
      pts: [
        [x0, y0, z0],
        [x1, y0, z0],
        [x1, y0, z1],
        [x0, y0, z1],
      ],
      n: [0, -1, 0],
    },
  };

  let vertexCursor = 0;

  (Object.keys(quadCorners) as FaceName[]).forEach((faceName) => {
    const def = faces[faceName];
    if (!def) return;
    const { pts, n } = quadCorners[faceName];
    const [uA, vA, uB, vB] = def.spec.uv;
    const tw = def.spec.texWidth ?? 16;
    const th = def.spec.texHeight ?? 16;

    // Slight half-percent texel inset to eradicate atlas border bleed cleanly
    const epsU = (uB >= uA ? 1 : -1) * (0.04 / tw);
    const epsV = (vB >= vA ? 1 : -1) * (0.04 / th);

    const uLeft = (uA + epsU) / tw;
    const uRight = (uB - epsU) / tw;
    const vTop = 1 - (vA + epsV) / th;
    const vBot = 1 - (vB - epsV) / th;

    // Order corresponds to pts: BL, BR, TR, TL
    let quadUvs: Array<[number, number]> = [
      [uLeft, vBot],
      [uRight, vBot],
      [uRight, vTop],
      [uLeft, vTop],
    ];

    const rotSteps = ((def.spec.rotation ?? 0) / 90) % 4;
    for (let r = 0; r < rotSteps; r++) {
      quadUvs = [quadUvs[3], quadUvs[0], quadUvs[1], quadUvs[2]];
    }

    const p0 = pts[0];
    const p1 = pts[1];
    const p2 = pts[2];
    const p3 = pts[3];

    positions.push(...p0, ...p1, ...p2, ...p0, ...p2, ...p3);
    for (let i = 0; i < 6; i++) normals.push(...n);
    uvs.push(
      ...quadUvs[0],
      ...quadUvs[1],
      ...quadUvs[2],
      ...quadUvs[0],
      ...quadUvs[2],
      ...quadUvs[3],
    );

    geo.addGroup(vertexCursor, 6, def.materialIndex);
    vertexCursor += 6;
  });

  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeBoundingSphere();
  return geo;
}

function makeBlockMaterial(
  tex: THREE.Texture,
  opts?: {
    roughness?: number;
    metalness?: number;
    transparent?: boolean;
    opacity?: number;
    alphaTest?: number;
    depthWrite?: boolean;
    emissiveMap?: THREE.Texture | null;
    emissiveHex?: string;
    emissiveIntensity?: number;
    side?: THREE.Side;
  },
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    map: tex,
    roughness: opts?.roughness ?? 0.66,
    metalness: opts?.metalness ?? 0.08,
    transparent: opts?.transparent ?? false,
    opacity: opts?.opacity ?? 1,
    alphaTest: opts?.alphaTest ?? 0.1,
    depthWrite: opts?.depthWrite ?? true,
    emissive: opts?.emissiveHex
      ? new THREE.Color(opts.emissiveHex)
      : opts?.emissiveMap
        ? new THREE.Color('#ffffff')
        : new THREE.Color('#000000'),
    emissiveMap: opts?.emissiveMap ?? null,
    emissiveIntensity: opts?.emissiveIntensity ?? 0,
    side: opts?.side ?? THREE.FrontSide,
  });
}

export async function buildCraftingTableMesh(): Promise<BuiltItemModel> {
  const [topTex, frontTex, sideTex, planksTex] = await Promise.all([
    vanillaTextureManager.loadTexture('/assets/minecraft/textures/block/crafting_table_top.png'),
    vanillaTextureManager.loadTexture('/assets/minecraft/textures/block/crafting_table_front.png'),
    vanillaTextureManager.loadTexture('/assets/minecraft/textures/block/crafting_table_side.png'),
    vanillaTextureManager.loadTexture('/assets/minecraft/textures/block/oak_planks.png'),
  ]);

  const materials = [
    makeBlockMaterial(topTex.texture, { roughness: 0.62, metalness: 0.06 }),
    makeBlockMaterial(planksTex.texture, { roughness: 0.78, metalness: 0.04 }),
    makeBlockMaterial(frontTex.texture, { roughness: 0.68, metalness: 0.08 }),
    makeBlockMaterial(sideTex.texture, { roughness: 0.7, metalness: 0.06 }),
  ];

  // Exact mapping from vanilla models/block/crafting_table.json (oriented cleanly with crafted tools facing camera +Z & +X)
  const fullUv: FaceUvDef = { uv: [0, 0, 16, 16] };
  const geo = buildTexturedCuboid(
    [0, 0, 0],
    [16, 16, 16],
    {
      up: { materialIndex: 0, spec: fullUv },
      down: { materialIndex: 1, spec: fullUv },
      south: { materialIndex: 2, spec: fullUv }, // front tools face viewer
      west: { materialIndex: 2, spec: fullUv },
      north: { materialIndex: 3, spec: fullUv },
      east: { materialIndex: 3, spec: fullUv },
    },
    [-8, -8, -8],
    1 / 16,
  );

  const mesh = new THREE.Mesh(geo, materials);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const group = new THREE.Group();
  group.name = 'CraftingTableBlock';
  group.add(mesh);

  return {
    group,
    materials,
    samples: topTex.samples,
    dispose: () => {
      geo.dispose();
      materials.forEach((m) => m.dispose());
    },
  };
}

export async function buildVanillaItemModel(
  itemId: VanillaItemId,
  targetSize = 0.56,
): Promise<BuiltItemModel> {
  const spec = ITEMS_BY_ID[itemId];
  const group = new THREE.Group();
  group.name = `ItemModel:${itemId}`;
  const disposables: THREE.BufferGeometry[] = [];
  const materials: THREE.MeshStandardMaterial[] = [];
  let samples: PixelSamplePoint[] = [];
  let lidPivot: THREE.Group | undefined;
  let shulkerLidPivot: THREE.Group | undefined;

  if (spec.modelKind === 'extruded-item') {
    const texData = await vanillaTextureManager.loadTexture(
      spec.texturePath,
      spec.animatedMcmetaPath,
    );
    samples = texData.samples;
    const { geometry } = buildPixelExtrusionGeometryFromRgba(
      texData.rgba,
      texData.width,
      texData.frameHeight,
      targetSize,
      0.092,
    );
    disposables.push(geometry);

    const isGoldenApple = itemId === 'minecraft:golden_apple';
    const isShinyGem =
      itemId === 'minecraft:emerald' ||
      itemId === 'minecraft:gold_ingot' ||
      itemId === 'minecraft:gold_nugget' ||
      itemId === 'minecraft:copper_ingot' ||
      itemId === 'minecraft:iron_ingot' ||
      itemId === 'minecraft:ender_eye' ||
      itemId === 'minecraft:ender_pearl';

    const mat = new THREE.MeshStandardMaterial({
      map: texData.texture,
      vertexColors: true,
      roughness: isShinyGem ? 0.34 : isGoldenApple ? 0.36 : 0.64,
      metalness: isShinyGem ? 0.38 : isGoldenApple ? 0.32 : 0.08,
      emissive: new THREE.Color(spec.accentHex),
      emissiveIntensity:
        itemId === 'minecraft:blaze_rod' ||
        itemId === 'minecraft:glowstone_dust' ||
        itemId === 'minecraft:breeze_rod' ||
        itemId === 'minecraft:redstone'
          ? 0.24
          : 0.04,
      alphaTest: 0.2,
    });
    materials.push(mat);

    const mesh = new THREE.Mesh(geometry, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  } else if (spec.modelKind === 'block-cube' || spec.modelKind === 'magma-block') {
    const texData = await vanillaTextureManager.loadTexture(
      spec.texturePath,
      spec.animatedMcmetaPath,
    );
    samples = texData.samples;
    const isMagma = spec.modelKind === 'magma-block';
    const mat = makeBlockMaterial(texData.texture, {
      roughness: isMagma ? 0.62 : 0.85,
      metalness: 0.05,
      emissiveMap: isMagma ? texData.texture : null,
      emissiveHex: isMagma ? '#FF6A14' : undefined,
      emissiveIntensity: isMagma ? 0.72 : 0,
    });
    materials.push(mat);

    const fullUv: FaceUvDef = { uv: [0, 0, 16, 16] };
    const geo = buildTexturedCuboid(
      [0, 0, 0],
      [16, 16, 16],
      {
        up: { materialIndex: 0, spec: fullUv },
        down: { materialIndex: 0, spec: fullUv },
        north: { materialIndex: 0, spec: fullUv },
        south: { materialIndex: 0, spec: fullUv },
        east: { materialIndex: 0, spec: fullUv },
        west: { materialIndex: 0, spec: fullUv },
      },
      [-8, -8, -8],
      targetSize / 16,
    );
    disposables.push(geo);
    const mesh = new THREE.Mesh(geo, [mat]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  } else if (spec.modelKind === 'observer') {
    const [front, back, top, side] = await Promise.all([
      vanillaTextureManager.loadTexture('/assets/minecraft/textures/block/observer_front.png'),
      vanillaTextureManager.loadTexture('/assets/minecraft/textures/block/observer_back.png'),
      vanillaTextureManager.loadTexture('/assets/minecraft/textures/block/observer_top.png'),
      vanillaTextureManager.loadTexture('/assets/minecraft/textures/block/observer_side.png'),
    ]);
    samples = front.samples;
    materials.push(
      makeBlockMaterial(front.texture, { roughness: 0.76 }),
      makeBlockMaterial(back.texture, { roughness: 0.76, emissiveMap: back.texture, emissiveHex: '#FF2A1A', emissiveIntensity: 0.3 }),
      makeBlockMaterial(top.texture, { roughness: 0.78 }),
      makeBlockMaterial(side.texture, { roughness: 0.78 }),
    );
    const fullUv: FaceUvDef = { uv: [0, 0, 16, 16] };
    const geo = buildTexturedCuboid(
      [0, 0, 0],
      [16, 16, 16],
      {
        south: { materialIndex: 0, spec: fullUv }, // observer face toward camera
        north: { materialIndex: 1, spec: fullUv }, // redstone output dot on back
        up: { materialIndex: 2, spec: fullUv },
        down: { materialIndex: 2, spec: fullUv },
        east: { materialIndex: 3, spec: fullUv },
        west: { materialIndex: 3, spec: fullUv },
      },
      [-8, -8, -8],
      targetSize / 16,
    );
    disposables.push(geo);
    const mesh = new THREE.Mesh(geo, materials);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  } else if (spec.modelKind === 'honey-block') {
    const [top, side, bottom] = await Promise.all([
      vanillaTextureManager.loadTexture('/assets/minecraft/textures/block/honey_block_top.png'),
      vanillaTextureManager.loadTexture('/assets/minecraft/textures/block/honey_block_side.png'),
      vanillaTextureManager.loadTexture('/assets/minecraft/textures/block/honey_block_bottom.png'),
    ]);
    samples = side.samples;
    // Vanilla honey_block.json: inner opaque-ish core [1..15] + outer translucent sticky coat [0..16]
    const innerTop = makeBlockMaterial(top.texture, { roughness: 0.25, metalness: 0.05 });
    const innerSide = makeBlockMaterial(side.texture, { roughness: 0.25, metalness: 0.05 });
    const innerBottom = makeBlockMaterial(bottom.texture, { roughness: 0.25, metalness: 0.05 });
    const outerCoat = makeBlockMaterial(bottom.texture, {
      roughness: 0.14,
      metalness: 0.04,
      transparent: true,
      opacity: 0.62,
      alphaTest: 0.02,
      depthWrite: false,
      emissiveHex: '#F59E0B',
      emissiveIntensity: 0.14,
    });
    materials.push(innerTop, innerSide, innerBottom, outerCoat);

    const s = targetSize / 16;
    const innerUv: FaceUvDef = { uv: [1, 1, 15, 15] };
    const innerGeo = buildTexturedCuboid(
      [1, 1, 1],
      [15, 15, 15],
      {
        up: { materialIndex: 0, spec: innerUv },
        down: { materialIndex: 2, spec: innerUv },
        north: { materialIndex: 1, spec: innerUv },
        south: { materialIndex: 1, spec: innerUv },
        east: { materialIndex: 1, spec: innerUv },
        west: { materialIndex: 1, spec: innerUv },
      },
      [-8, -8, -8],
      s,
    );
    const fullUv: FaceUvDef = { uv: [0, 0, 16, 16] };
    const outerGeo = buildTexturedCuboid(
      [0, 0, 0],
      [16, 16, 16],
      {
        up: { materialIndex: 3, spec: fullUv },
        down: { materialIndex: 3, spec: fullUv },
        north: { materialIndex: 3, spec: fullUv },
        south: { materialIndex: 3, spec: fullUv },
        east: { materialIndex: 3, spec: fullUv },
        west: { materialIndex: 3, spec: fullUv },
      },
      [-8, -8, -8],
      s,
    );
    disposables.push(innerGeo, outerGeo);
    const innerMesh = new THREE.Mesh(innerGeo, materials);
    const outerMesh = new THREE.Mesh(outerGeo, materials);
    outerMesh.renderOrder = 2;
    group.add(innerMesh, outerMesh);
  } else if (spec.modelKind === 'anvil') {
    const [bodyTex, topTex] = await Promise.all([
      vanillaTextureManager.loadTexture('/assets/minecraft/textures/block/anvil.png'),
      vanillaTextureManager.loadTexture('/assets/minecraft/textures/block/anvil_top.png'),
    ]);
    samples = bodyTex.samples;
    const bodyMat = makeBlockMaterial(bodyTex.texture, { roughness: 0.48, metalness: 0.72 });
    const topMat = makeBlockMaterial(topTex.texture, { roughness: 0.42, metalness: 0.76 });
    materials.push(bodyMat, topMat);

    // Exact 4 cuboids & exact Mojang UVs from models/block/template_anvil.json
    const s = targetSize / 16;
    const baseGeo = buildTexturedCuboid(
      [2, 0, 2],
      [14, 4, 14],
      {
        down: { materialIndex: 0, spec: { uv: [2, 2, 14, 14], rotation: 180 } },
        up: { materialIndex: 0, spec: { uv: [2, 2, 14, 14], rotation: 180 } },
        north: { materialIndex: 0, spec: { uv: [2, 12, 14, 16] } },
        south: { materialIndex: 0, spec: { uv: [2, 12, 14, 16] } },
        west: { materialIndex: 0, spec: { uv: [0, 2, 4, 14], rotation: 90 } },
        east: { materialIndex: 0, spec: { uv: [4, 2, 0, 14], rotation: 270 } },
      },
      [-8, -8, -8],
      s,
    );
    const stepGeo = buildTexturedCuboid(
      [4, 4, 3],
      [12, 5, 13],
      {
        up: { materialIndex: 0, spec: { uv: [4, 3, 12, 13], rotation: 180 } },
        north: { materialIndex: 0, spec: { uv: [4, 11, 12, 12] } },
        south: { materialIndex: 0, spec: { uv: [4, 11, 12, 12] } },
        west: { materialIndex: 0, spec: { uv: [4, 3, 5, 13], rotation: 90 } },
        east: { materialIndex: 0, spec: { uv: [5, 3, 4, 13], rotation: 270 } },
      },
      [-8, -8, -8],
      s,
    );
    const waistGeo = buildTexturedCuboid(
      [6, 5, 4],
      [10, 10, 12],
      {
        north: { materialIndex: 0, spec: { uv: [6, 6, 10, 11] } },
        south: { materialIndex: 0, spec: { uv: [6, 6, 10, 11] } },
        west: { materialIndex: 0, spec: { uv: [5, 4, 10, 12], rotation: 90 } },
        east: { materialIndex: 0, spec: { uv: [10, 4, 5, 12], rotation: 270 } },
      },
      [-8, -8, -8],
      s,
    );
    const headGeo = buildTexturedCuboid(
      [3, 10, 0],
      [13, 16, 16],
      {
        down: { materialIndex: 0, spec: { uv: [3, 0, 13, 16], rotation: 180 } },
        up: { materialIndex: 1, spec: { uv: [3, 0, 13, 16], rotation: 180 } },
        north: { materialIndex: 0, spec: { uv: [3, 0, 13, 6] } },
        south: { materialIndex: 0, spec: { uv: [3, 0, 13, 6] } },
        west: { materialIndex: 0, spec: { uv: [10, 0, 16, 16], rotation: 90 } },
        east: { materialIndex: 0, spec: { uv: [16, 0, 10, 16], rotation: 270 } },
      },
      [-8, -8, -8],
      s,
    );
    disposables.push(baseGeo, stepGeo, waistGeo, headGeo);
    for (const g of [baseGeo, stepGeo, waistGeo, headGeo]) {
      const m = new THREE.Mesh(g, materials);
      m.castShadow = true;
      m.receiveShadow = true;
      group.add(m);
    }
  } else if (spec.modelKind === 'chest' || spec.modelKind === 'ender-chest') {
    const texData = await vanillaTextureManager.loadTexture(spec.texturePath);
    samples = texData.samples;
    const isEnder = spec.modelKind === 'ender-chest';
    const chestMat = makeBlockMaterial(texData.texture, {
      roughness: isEnder ? 0.56 : 0.72,
      metalness: isEnder ? 0.18 : 0.08,
      emissiveHex: isEnder ? '#8429E8' : '#000000',
      emissiveIntensity: isEnder ? 0.12 : 0,
    });
    materials.push(chestMat);

    const s = targetSize / 16;
    // Base body [1, 0, 1] -> [15, 10, 15] mapped directly to 64x64 Mojang entity chest atlas
    const baseGeo = buildTexturedCuboid(
      [1, 0, 1],
      [15, 10, 15],
      {
        up: { materialIndex: 0, spec: { uv: [14, 19, 28, 33], texWidth: 64, texHeight: 64 } },
        down: { materialIndex: 0, spec: { uv: [28, 19, 42, 33], texWidth: 64, texHeight: 64 } },
        west: { materialIndex: 0, spec: { uv: [0, 33, 14, 43], texWidth: 64, texHeight: 64 } },
        north: { materialIndex: 0, spec: { uv: [14, 33, 28, 43], texWidth: 64, texHeight: 64 } },
        east: { materialIndex: 0, spec: { uv: [28, 33, 42, 43], texWidth: 64, texHeight: 64 } },
        south: { materialIndex: 0, spec: { uv: [42, 33, 56, 43], texWidth: 64, texHeight: 64 } },
      },
      [-8, -7, -8],
      s,
    );
    disposables.push(baseGeo);
    const baseMesh = new THREE.Mesh(baseGeo, materials);
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    group.add(baseMesh);

    // Hinged lid [1, 9.5, 1] -> [15, 14.5, 15] + front latch knob pivoting cleanly around rear hinge z=1
    lidPivot = new THREE.Group();
    lidPivot.position.set(0, (9.5 - 7) * s, (1 - 8) * s);

    const lidGeo = buildTexturedCuboid(
      [1, 9.5, 1],
      [15, 14.5, 15],
      {
        up: { materialIndex: 0, spec: { uv: [14, 0, 28, 14], texWidth: 64, texHeight: 64 } },
        down: { materialIndex: 0, spec: { uv: [28, 0, 42, 14], texWidth: 64, texHeight: 64 } },
        west: { materialIndex: 0, spec: { uv: [0, 14, 14, 19], texWidth: 64, texHeight: 64 } },
        north: { materialIndex: 0, spec: { uv: [14, 14, 28, 19], texWidth: 64, texHeight: 64 } },
        east: { materialIndex: 0, spec: { uv: [28, 14, 42, 19], texWidth: 64, texHeight: 64 } },
        south: { materialIndex: 0, spec: { uv: [42, 14, 56, 19], texWidth: 64, texHeight: 64 } },
      },
      [-8, -9.5, -1],
      s,
    );
    const latchGeo = buildTexturedCuboid(
      [7, 7, 15],
      [9, 11, 16],
      {
        up: { materialIndex: 0, spec: { uv: [1, 0, 3, 1], texWidth: 64, texHeight: 64 } },
        down: { materialIndex: 0, spec: { uv: [3, 0, 5, 1], texWidth: 64, texHeight: 64 } },
        west: { materialIndex: 0, spec: { uv: [0, 1, 1, 5], texWidth: 64, texHeight: 64 } },
        south: { materialIndex: 0, spec: { uv: [1, 1, 3, 5], texWidth: 64, texHeight: 64 } },
        east: { materialIndex: 0, spec: { uv: [3, 1, 4, 5], texWidth: 64, texHeight: 64 } },
        north: { materialIndex: 0, spec: { uv: [4, 1, 6, 5], texWidth: 64, texHeight: 64 } },
      },
      [-8, -9.5, -1],
      s,
    );
    disposables.push(lidGeo, latchGeo);
    const lidMesh = new THREE.Mesh(lidGeo, materials);
    const latchMesh = new THREE.Mesh(latchGeo, materials);
    lidMesh.castShadow = true;
    latchMesh.castShadow = true;
    lidPivot.add(lidMesh, latchMesh);
    group.add(lidPivot);
  } else if (spec.modelKind === 'shulker-box') {
    const texData = await vanillaTextureManager.loadTexture(spec.texturePath);
    samples = texData.samples;
    const shellMat = makeBlockMaterial(texData.texture, {
      roughness: 0.56,
      metalness: 0.08,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
    });
    const coreMat = makeBlockMaterial(texData.texture, {
      roughness: 0.86,
      metalness: 0.04,
      emissiveHex: '#181022',
      emissiveIntensity: 0.15,
    });
    materials.push(shellMat, coreMat);

    const s = targetSize / 16;
    // Vanilla Shulker Base [0,0,0] -> [16,8,16] with notched side teeth at [44..52]
    const baseGeo = buildTexturedCuboid(
      [0, 0, 0],
      [16, 8, 16],
      {
        up: { materialIndex: 0, spec: { uv: [32, 28, 48, 44], texWidth: 64, texHeight: 64 } },
        down: { materialIndex: 0, spec: { uv: [16, 28, 32, 44], texWidth: 64, texHeight: 64 } },
        west: { materialIndex: 0, spec: { uv: [0, 44, 16, 52], texWidth: 64, texHeight: 64 } },
        north: { materialIndex: 0, spec: { uv: [16, 44, 32, 52], texWidth: 64, texHeight: 64 } },
        east: { materialIndex: 0, spec: { uv: [32, 44, 48, 52], texWidth: 64, texHeight: 64 } },
        south: { materialIndex: 0, spec: { uv: [48, 44, 64, 52], texWidth: 64, texHeight: 64 } },
      },
      [-8, -8, -8],
      s,
    );
    // Subtle recessed inner floor core visible when shulker opens
    const innerCoreGeo = buildTexturedCuboid(
      [1.2, 0.8, 1.2],
      [14.8, 5.2, 14.8],
      {
        up: { materialIndex: 1, spec: { uv: [18, 30, 30, 42], texWidth: 64, texHeight: 64 } },
        north: { materialIndex: 1, spec: { uv: [18, 30, 30, 42], texWidth: 64, texHeight: 64 } },
        south: { materialIndex: 1, spec: { uv: [18, 30, 30, 42], texWidth: 64, texHeight: 64 } },
        east: { materialIndex: 1, spec: { uv: [18, 30, 30, 42], texWidth: 64, texHeight: 64 } },
        west: { materialIndex: 1, spec: { uv: [18, 30, 30, 42], texWidth: 64, texHeight: 64 } },
      },
      [-8, -8, -8],
      s,
    );
    disposables.push(baseGeo, innerCoreGeo);
    const baseMesh = new THREE.Mesh(baseGeo, materials);
    const coreMesh = new THREE.Mesh(innerCoreGeo, materials);
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    coreMesh.receiveShadow = true;
    group.add(baseMesh, coreMesh);

    // Vanilla Shulker Lid [0,4,0] -> [16,16,16] pivoting/lifting cleanly along +Y
    shulkerLidPivot = new THREE.Group();
    const lidGeo = buildTexturedCuboid(
      [0, 4, 0],
      [16, 16, 16],
      {
        up: { materialIndex: 0, spec: { uv: [16, 0, 32, 16], texWidth: 64, texHeight: 64 } },
        down: { materialIndex: 0, spec: { uv: [32, 0, 48, 16], texWidth: 64, texHeight: 64 } },
        west: { materialIndex: 0, spec: { uv: [0, 16, 16, 28], texWidth: 64, texHeight: 64 } },
        north: { materialIndex: 0, spec: { uv: [16, 16, 32, 28], texWidth: 64, texHeight: 64 } },
        east: { materialIndex: 0, spec: { uv: [32, 16, 48, 28], texWidth: 64, texHeight: 64 } },
        south: { materialIndex: 0, spec: { uv: [48, 16, 64, 28], texWidth: 64, texHeight: 64 } },
      },
      [-8, -8, -8],
      s,
    );
    disposables.push(lidGeo);
    const lidMesh = new THREE.Mesh(lidGeo, materials);
    lidMesh.castShadow = true;
    lidMesh.receiveShadow = true;
    shulkerLidPivot.add(lidMesh);
    group.add(shulkerLidPivot);
  } else if (spec.modelKind === 'white-bed') {
    const texData = await vanillaTextureManager.loadTexture(spec.texturePath);
    samples = texData.samples;
    const bedMat = makeBlockMaterial(texData.texture, { roughness: 0.78, metalness: 0.04 });
    materials.push(bedMat);

    // 32px-long full miniature bed centered smoothly inside slot/inspector bounding sphere
    const s = targetSize / 26;
    const headGeo = buildTexturedCuboid(
      [0, 3, -8],
      [16, 9, 8],
      {
        up: { materialIndex: 0, spec: { uv: [6, 6, 22, 22], texWidth: 64, texHeight: 64 } },
        down: { materialIndex: 0, spec: { uv: [22, 6, 38, 22], texWidth: 64, texHeight: 64 } },
        west: { materialIndex: 0, spec: { uv: [0, 6, 6, 22], rotation: 90, texWidth: 64, texHeight: 64 } },
        east: { materialIndex: 0, spec: { uv: [38, 6, 44, 22], rotation: 270, texWidth: 64, texHeight: 64 } },
        north: { materialIndex: 0, spec: { uv: [6, 0, 22, 6], texWidth: 64, texHeight: 64 } },
        south: { materialIndex: 0, spec: { uv: [6, 21, 22, 22], texWidth: 64, texHeight: 64 } },
      },
      [-8, -4.5, -8],
      s,
    );
    const footGeo = buildTexturedCuboid(
      [0, 3, 8],
      [16, 9, 24],
      {
        up: { materialIndex: 0, spec: { uv: [6, 28, 22, 44], texWidth: 64, texHeight: 64 } },
        down: { materialIndex: 0, spec: { uv: [22, 28, 38, 44], texWidth: 64, texHeight: 64 } },
        west: { materialIndex: 0, spec: { uv: [0, 28, 6, 44], rotation: 90, texWidth: 64, texHeight: 64 } },
        east: { materialIndex: 0, spec: { uv: [38, 28, 44, 44], rotation: 270, texWidth: 64, texHeight: 64 } },
        south: { materialIndex: 0, spec: { uv: [22, 22, 38, 28], texWidth: 64, texHeight: 64 } },
        north: { materialIndex: 0, spec: { uv: [6, 28, 22, 29], texWidth: 64, texHeight: 64 } },
      },
      [-8, -4.5, -8],
      s,
    );
    const legSpecs: Array<[number, number, number]> = [
      [0, 0, -8],
      [13, 0, -8],
      [0, 0, 21],
      [13, 0, 21],
    ];
    const legGeos = legSpecs.map(([lx, ly, lz]) =>
      buildTexturedCuboid(
        [lx, ly, lz],
        [lx + 3, ly + 3, lz + 3],
        {
          up: { materialIndex: 0, spec: { uv: [53, 0, 56, 3], texWidth: 64, texHeight: 64 } },
          down: { materialIndex: 0, spec: { uv: [56, 0, 59, 3], texWidth: 64, texHeight: 64 } },
          north: { materialIndex: 0, spec: { uv: [50, 3, 53, 6], texWidth: 64, texHeight: 64 } },
          south: { materialIndex: 0, spec: { uv: [56, 3, 59, 6], texWidth: 64, texHeight: 64 } },
          west: { materialIndex: 0, spec: { uv: [53, 3, 56, 6], texWidth: 64, texHeight: 64 } },
          east: { materialIndex: 0, spec: { uv: [59, 3, 62, 6], texWidth: 64, texHeight: 64 } },
        },
        [-8, -4.5, -8],
        s,
      ),
    );
    disposables.push(headGeo, footGeo, ...legGeos);
    for (const g of [headGeo, footGeo, ...legGeos]) {
      const m = new THREE.Mesh(g, materials);
      m.castShadow = true;
      m.receiveShadow = true;
      group.add(m);
    }
    group.rotation.y = Math.PI * 0.25;
  }

  return {
    group,
    materials,
    samples,
    lidPivot,
    shulkerLidPivot,
    dispose: () => {
      disposables.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
