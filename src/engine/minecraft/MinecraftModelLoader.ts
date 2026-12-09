import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  normalizeModelPublicUrl,
  resolveUploadedTextureUrl,
} from '../../data/weaponArsenalRegistry';

export type MinecraftFaceDirection =
  | 'north'
  | 'south'
  | 'east'
  | 'west'
  | 'up'
  | 'down';

export interface MinecraftFaceSpec {
  uv?: [number, number, number, number];
  texture: string;
  rotation?: 0 | 90 | 180 | 270;
  cullface?: MinecraftFaceDirection;
  tintindex?: number;
}

export interface MinecraftModelRotation {
  origin: [number, number, number];
  axis: 'x' | 'y' | 'z';
  angle: number;
  rescale?: boolean;
}

export interface MinecraftModelElement {
  from: [number, number, number];
  to: [number, number, number];
  rotation?: MinecraftModelRotation;
  shade?: boolean;
  faces: Partial<Record<MinecraftFaceDirection, MinecraftFaceSpec>>;
}

export interface MinecraftDisplayTransform {
  rotation?: [number, number, number];
  translation?: [number, number, number];
  scale?: [number, number, number];
}

export interface MinecraftModelJson {
  parent?: string;
  texture_size?: [number, number];
  textures?: Record<string, string>;
  elements?: MinecraftModelElement[];
  display?: Record<string, MinecraftDisplayTransform>;
}

export type WeaponModelLoadResult =
  | {
      status: 'loaded';
      source: 'glb' | 'minecraft-json';
      group: THREE.Group;
      elementCount: number;
      textureKeysUsed: string[];
      display: Record<string, MinecraftDisplayTransform>;
      textureSize: [number, number];
    }
  | {
      status: 'missing-json';
      modelPath: string;
      reason: string;
    }
  | {
      status: 'error';
      modelPath: string;
      reason: string;
    };

const MC_UNIT = 1 / 16;

const SHARED_TEXTURE_PROMISE_CACHE = new Map<string, Promise<THREE.Texture>>();

const FACE_NORMALS: Record<MinecraftFaceDirection, [number, number, number]> = {
  north: [0, 0, -1],
  south: [0, 0, 1],
  east: [1, 0, 0],
  west: [-1, 0, 0],
  up: [0, 1, 0],
  down: [0, -1, 0],
};

function getFaceCorners(
  dir: MinecraftFaceDirection,
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
): [
  [number, number, number],
  [number, number, number],
  [number, number, number],
  [number, number, number],
] {
  switch (dir) {
    case 'north':
      return [
        [x2, y2, z1],
        [x1, y2, z1],
        [x1, y1, z1],
        [x2, y1, z1],
      ];
    case 'south':
      return [
        [x1, y2, z2],
        [x2, y2, z2],
        [x2, y1, z2],
        [x1, y1, z2],
      ];
    case 'east':
      return [
        [x2, y2, z2],
        [x2, y2, z1],
        [x2, y1, z1],
        [x2, y1, z2],
      ];
    case 'west':
      return [
        [x1, y2, z1],
        [x1, y2, z2],
        [x1, y1, z2],
        [x1, y1, z1],
      ];
    case 'up':
      return [
        [x1, y2, z1],
        [x2, y2, z1],
        [x2, y2, z2],
        [x1, y2, z2],
      ];
    case 'down':
      return [
        [x1, y1, z2],
        [x2, y1, z2],
        [x2, y1, z1],
        [x1, y1, z1],
      ];
  }
}

export function resolveTextureVariable(
  token: string,
  textures: Record<string, string> = {},
): string {
  let current = token.trim();
  let guard = 0;
  while (current.startsWith('#') && guard < 12) {
    const key = current.slice(1);
    const next = textures[key];
    if (!next) return key;
    current = next.trim();
    guard += 1;
  }
  return current.replace(/^#/, '');
}

/** Normalize any loaded 3D weapon group around true Box3 origin/center at uniform target height. */
export function normalizeWeaponGroupToHeight(
  group: THREE.Group,
  targetHeight = 1.65,
): void {
  const box = new THREE.Box3().setFromObject(group);
  if (box.isEmpty()) return;

  const size = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const scaleFactor = targetHeight / maxDim;

  const holder = new THREE.Group();
  const children = [...group.children];
  const center = box.getCenter(new THREE.Vector3());

  for (const child of children) {
    child.position.sub(center);
    holder.add(child);
  }
  holder.scale.setScalar(scaleFactor);
  group.add(holder);
}

/** Resolves parent model inheritance chain safely (avoiding infinite loops). */
export async function resolveMinecraftModelHierarchy(
  modelUrlOrId: string,
  visited = new Set<string>(),
): Promise<
  | { ok: true; merged: MinecraftModelJson; resolvedUrl: string }
  | { ok: false; missingUrl: string; reason: string }
> {
  const url = normalizeModelPublicUrl(modelUrlOrId);
  if (visited.has(url)) {
    return {
      ok: false,
      missingUrl: url,
      reason: `Cyclic parent reference at ${url}.`,
    };
  }
  visited.add(url);

  let response: Response;
  try {
    response = await fetch(url, { headers: { Accept: 'application/json' } });
  } catch {
    return {
      ok: false,
      missingUrl: url,
      reason: `Model file unavailable at ${url}.`,
    };
  }

  if (!response.ok) {
    return {
      ok: false,
      missingUrl: url,
      reason: `Model file not found at ${url} (HTTP ${response.status}).`,
    };
  }

  let parsed: MinecraftModelJson;
  try {
    const text = await response.text();
    parsed = JSON.parse(text) as MinecraftModelJson;
  } catch {
    return {
      ok: false,
      missingUrl: url,
      reason: `Non-JSON payload returned for ${url}.`,
    };
  }

  if (!parsed || typeof parsed !== 'object') {
    return {
      ok: false,
      missingUrl: url,
      reason: `Empty model payload at ${url}.`,
    };
  }

  if (!parsed.parent) {
    return { ok: true, merged: parsed, resolvedUrl: url };
  }

  if (
    parsed.parent === 'minecraft:item/handheld' ||
    parsed.parent === 'item/handheld' ||
    parsed.parent === 'minecraft:item/generated' ||
    parsed.parent === 'item/generated' ||
    parsed.parent === 'builtin/generated'
  ) {
    return { ok: true, merged: parsed, resolvedUrl: url };
  }

  const parentResult = await resolveMinecraftModelHierarchy(parsed.parent, visited);
  if (!parentResult.ok) {
    return parentResult;
  }

  const parentJson = parentResult.merged;
  const merged: MinecraftModelJson = {
    texture_size: parsed.texture_size ?? parentJson.texture_size,
    textures: {
      ...(parentJson.textures ?? {}),
      ...(parsed.textures ?? {}),
    },
    elements:
      parsed.elements && parsed.elements.length > 0
        ? parsed.elements
        : parentJson.elements,
    display: {
      ...(parentJson.display ?? {}),
      ...(parsed.display ?? {}),
    },
  };

  return { ok: true, merged, resolvedUrl: url };
}

/**
 * Pure Minecraft JSON model builder constructing exact elements, non-clamped coordinates
 * (supports out-of-0..16 bounds such as Heavy Mace), Blockbench 90/180/270 UV rotations,
 * inverted mirror UVs (u1 > u2 or v1 > v2), element-pivot rotations (with rescale),
 * and Box3 centered origin.
 */
export function buildMinecraftModelGroup(
  json: MinecraftModelJson,
  materialsByTexture: Record<string, THREE.Material>,
  fallbackMaterial: THREE.Material,
  fallbackTextureSize: [number, number] = [16, 16],
): { group: THREE.Group; elementCount: number; textureKeysUsed: string[] } {
  const root = new THREE.Group();
  const elements = Array.isArray(json.elements) ? json.elements : [];
  const textureKeys = new Set<string>();
  const declaredTexSize = json.texture_size ?? fallbackTextureSize;

  for (const element of elements) {
    const [fx, fy, fz] = element.from;
    const [tx, ty, tz] = element.to;

    // Preserve exact out-of-0..16 coordinate spans cleanly without clamping
    const x1 = (fx - 8) * MC_UNIT;
    const y1 = (fy - 8) * MC_UNIT;
    const z1 = (fz - 8) * MC_UNIT;
    const x2 = (tx - 8) * MC_UNIT;
    const y2 = (ty - 8) * MC_UNIT;
    const z2 = (tz - 8) * MC_UNIT;

    const elementPivot = new THREE.Group();
    const faceEntries = Object.entries(element.faces) as Array<
      [MinecraftFaceDirection, MinecraftFaceSpec | undefined]
    >;

    for (const [dir, face] of faceEntries) {
      if (!face) continue;

      const corners = getFaceCorners(dir, x1, y1, z1, x2, y2, z2);
      const normal = FACE_NORMALS[dir];
      const [u1Raw, v1Raw, u2Raw, v2Raw] = face.uv ?? [0, 0, 16, 16];

      const maxUvVal = Math.max(
        Math.abs(u1Raw),
        Math.abs(v1Raw),
        Math.abs(u2Raw),
        Math.abs(v2Raw),
      );
      const uvNormX = maxUvVal > 16 ? Math.max(1, declaredTexSize[0]) : 16;
      const uvNormY = maxUvVal > 16 ? Math.max(1, declaredTexSize[1]) : 16;

      // Support inverted/flipped UVs cleanly (u1Raw > u2Raw or v1Raw > v2Raw)
      const u1 = u1Raw / uvNormX;
      const u2 = u2Raw / uvNormX;
      const v1 = 1 - v1Raw / uvNormY;
      const v2 = 1 - v2Raw / uvNormY;

      let uvCoords: [number, number][] = [
        [u1, v1],
        [u2, v1],
        [u2, v2],
        [u1, v2],
      ];

      const rawRot = face.rotation ?? 0;
      const rotSteps = (((Math.round(rawRot / 90) % 4) + 4) % 4);
      if (rotSteps > 0) {
        const shifted: [number, number][] = [];
        for (let i = 0; i < 4; i++) {
          shifted.push(uvCoords[(i + (4 - rotSteps)) % 4]);
        }
        uvCoords = shifted;
      }

      const positions = new Float32Array([
        ...corners[0],
        ...corners[1],
        ...corners[2],
        ...corners[0],
        ...corners[2],
        ...corners[3],
      ]);

      const normals = new Float32Array([
        ...normal,
        ...normal,
        ...normal,
        ...normal,
        ...normal,
        ...normal,
      ]);

      const uvs = new Float32Array([
        ...uvCoords[0],
        ...uvCoords[1],
        ...uvCoords[2],
        ...uvCoords[0],
        ...uvCoords[2],
        ...uvCoords[3],
      ]);

      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geom.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
      geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));

      const rawKey = face.texture.replace(/^#/, '');
      const resolvedKey = resolveTextureVariable(face.texture, json.textures);
      const bareKey = resolvedKey
        .replace(/^minecraft:/, '')
        .replace(/^item\//, '')
        .replace(/^custom\//, '');
      const uploadedCandidate = resolveUploadedTextureUrl(resolvedKey);
      textureKeys.add(resolvedKey);

      const mat =
        materialsByTexture[rawKey] ??
        materialsByTexture[resolvedKey] ??
        materialsByTexture[bareKey] ??
        (uploadedCandidate ? materialsByTexture[uploadedCandidate] : undefined) ??
        materialsByTexture['2'] ??
        materialsByTexture['0'] ??
        materialsByTexture['layer0'] ??
        fallbackMaterial;

      const mesh = new THREE.Mesh(geom, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      elementPivot.add(mesh);
    }

    if (element.rotation) {
      const [ox, oy, oz] = element.rotation.origin;
      const pivotPos = new THREE.Vector3(
        (ox - 8) * MC_UNIT,
        (oy - 8) * MC_UNIT,
        (oz - 8) * MC_UNIT,
      );
      elementPivot.position.copy(pivotPos);
      elementPivot.children.forEach((child) => {
        child.position.sub(pivotPos);
      });

      const rad = THREE.MathUtils.degToRad(element.rotation.angle);
      if (element.rotation.axis === 'x') elementPivot.rotation.x = rad;
      if (element.rotation.axis === 'y') elementPivot.rotation.y = rad;
      if (element.rotation.axis === 'z') elementPivot.rotation.z = rad;

      if (element.rotation.rescale && element.rotation.angle !== 0) {
        const scaleFactor =
          1 / Math.max(0.001, Math.cos(Math.abs(rad)));
        if (element.rotation.axis === 'x') {
          elementPivot.scale.set(1, scaleFactor, scaleFactor);
        } else if (element.rotation.axis === 'y') {
          elementPivot.scale.set(scaleFactor, 1, scaleFactor);
        } else {
          elementPivot.scale.set(scaleFactor, scaleFactor, 1);
        }
      }
    }

    root.add(elementPivot);
  }

  normalizeWeaponGroupToHeight(root, 1.65);

  return {
    group: root,
    elementCount: elements.length,
    textureKeysUsed: Array.from(textureKeys),
  };
}

export function loadCachedPixelTexture(
  textureUrl: string,
  loader = new THREE.TextureLoader(),
): Promise<THREE.Texture> {
  const existing = SHARED_TEXTURE_PROMISE_CACHE.get(textureUrl);
  if (existing) return existing;

  const promise = new Promise<THREE.Texture>((resolve, reject) => {
    loader.load(
      textureUrl,
      (tex) => {
        tex.magFilter = THREE.NearestFilter;
        tex.minFilter = THREE.NearestFilter;
        tex.generateMipmaps = false;
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.needsUpdate = true;
        resolve(tex);
      },
      undefined,
      reject,
    );
  });

  SHARED_TEXTURE_PROMISE_CACHE.set(textureUrl, promise);
  return promise;
}

export async function createPixelTextureMaterial(
  textureUrl: string,
  loader = new THREE.TextureLoader(),
): Promise<THREE.MeshStandardMaterial> {
  const texture = await loadCachedPixelTexture(textureUrl, loader);
  return new THREE.MeshStandardMaterial({
    map: texture,
    alphaTest: 0.1,
    transparent: true,
    roughness: 0.34,
    metalness: 0.32,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
    side: THREE.DoubleSide,
  });
}

export function applyMinecraftDisplayTransform(
  group: THREE.Group,
  display?: Record<string, MinecraftDisplayTransform>,
  slot = 'ground',
): void {
  const spec = display?.[slot] ?? display?.['gui'];
  if (!spec) return;
  if (spec.rotation) {
    group.rotation.set(
      THREE.MathUtils.degToRad(spec.rotation[0]),
      THREE.MathUtils.degToRad(spec.rotation[1]),
      THREE.MathUtils.degToRad(spec.rotation[2]),
    );
  }
  if (spec.scale) {
    group.scale.set(spec.scale[0], spec.scale[1], spec.scale[2]);
  }
}

/**
 * Checks whether an exported GLB model binary exists at `glbPath` (validating glTF magic bytes
 * so Vite SPA HTML fallbacks are never mistaken for binaries) and parses it cleanly.
 */
async function tryLoadGlbWeaponModel(
  glbPath: string,
): Promise<WeaponModelLoadResult | null> {
  try {
    const res = await fetch(glbPath);
    if (!res.ok) return null;
    const buffer = await res.arrayBuffer();
    if (buffer.byteLength < 12) return null;

    // Validate little-endian 'glTF' magic header (0x46546C67)
    const view = new DataView(buffer);
    if (view.getUint32(0, true) !== 0x46546c67) {
      return null;
    }

    const loader = new GLTFLoader();
    const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
      loader.parse(buffer, '', (parsed) => resolve(parsed), reject);
    });

    const root = new THREE.Group();
    root.add(gltf.scene);

    let meshCount = 0;
    const textureKeys: string[] = [];
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        meshCount += 1;
        obj.castShadow = true;
        obj.receiveShadow = false;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m && 'map' in m && m.map instanceof THREE.Texture) {
            m.map.colorSpace = THREE.SRGBColorSpace;
            m.map.magFilter = THREE.NearestFilter;
            m.map.minFilter = THREE.NearestFilter;
            m.map.generateMipmaps = false;
            m.map.needsUpdate = true;
            textureKeys.push(m.map.name || 'glb_diffuse');
          }
        }
      }
    });

    root.userData.ownsTextures = true;

    if (meshCount === 0) return null;
    normalizeWeaponGroupToHeight(root, 1.65);

    return {
      status: 'loaded',
      source: 'glb',
      group: root,
      elementCount: meshCount,
      textureKeysUsed: Array.from(new Set(textureKeys)),
      display: {},
      textureSize: [32, 32],
    };
  } catch {
    return null;
  }
}

export async function loadMinecraftWeaponModel(
  modelPath: string,
  textureUrls: Record<string, string>,
  defaultTextureSize: [number, number] | null = [16, 16],
  glbPath?: string,
): Promise<WeaponModelLoadResult> {
  if (glbPath) {
    const glbResult = await tryLoadGlbWeaponModel(glbPath);
    if (glbResult && glbResult.status === 'loaded') {
      return glbResult;
    }
  }

  const resolved = await resolveMinecraftModelHierarchy(modelPath);
  if (!resolved.ok) {
    return {
      status: 'missing-json',
      modelPath: resolved.missingUrl,
      reason: resolved.reason,
    };
  }

  const json = resolved.merged;
  if (!json.elements || json.elements.length === 0) {
    return {
      status: 'error',
      modelPath: resolved.resolvedUrl,
      reason: 'Parsed Minecraft JSON model contains zero cube elements.',
    };
  }

  const loader = new THREE.TextureLoader();
  const materialsByTexture: Record<string, THREE.Material> = {};

  const combinedTextureTargets: Record<string, string> = { ...textureUrls };
  if (json.textures) {
    for (const [slot, ref] of Object.entries(json.textures)) {
      const maybeUrl = resolveUploadedTextureUrl(ref);
      if (maybeUrl) {
        combinedTextureTargets[slot] = maybeUrl;
        combinedTextureTargets[ref] = maybeUrl;
        combinedTextureTargets[maybeUrl] = maybeUrl;
      }
    }
  }

  for (const [key, url] of Object.entries(combinedTextureTargets)) {
    try {
      materialsByTexture[key] = await createPixelTextureMaterial(url, loader);
    } catch {
      // Unmapped slots fall back gracefully
    }
  }

  const fallbackMat = new THREE.MeshStandardMaterial({
    color: 0x1a1822,
    roughness: 0.45,
    metalness: 0.3,
  });

  const texSize = json.texture_size ?? defaultTextureSize ?? [16, 16];
  const built = buildMinecraftModelGroup(
    json,
    materialsByTexture,
    fallbackMat,
    texSize,
  );

  return {
    status: 'loaded',
    source: 'minecraft-json',
    group: built.group,
    elementCount: built.elementCount,
    textureKeysUsed: built.textureKeysUsed,
    display: json.display ?? {},
    textureSize: texSize,
  };
}

export function disposeWeaponModelGroup(group: THREE.Group | null): void {
  if (!group) return;
  const disposeTextures = Boolean(group.userData?.ownsTextures);
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      const mat = obj.material;
      const mats = Array.isArray(mat) ? mat : mat ? [mat] : [];
      for (const m of mats) {
        if (disposeTextures && 'map' in m && m.map instanceof THREE.Texture) {
          m.map.dispose();
        }
        m.dispose();
      }
    }
  });
}
