import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  ARSENAL_PROFILES_BY_ID,
  type ArsenalWeaponProfile,
} from '../../data/arsenalProfilesRegistry';
import type { WeaponsSmpEntry } from '../../data/weaponsSmpRegistry';
import {
  attachArsenalSurfaceShader,
  createWeaponPresentationUniforms,
  SHADER_KIND_INDEX,
  type WeaponPresentationUniforms,
} from './WeaponShaderLibrary';

export const MAX_SURFACE_SAMPLES = 11000;
const MAX_CACHED_MASTERS = 14;
const SHARED_GLTF_LOADER = new GLTFLoader();
const SCRATCH_COLOR = new THREE.Color();

export interface SurfaceFragmentCloud {
  count: number;
  positions: Float32Array; // count * 3
  normals: Float32Array; // count * 3
  colors: Float32Array; // count * 3 (linear RGB)
  seeds: Float32Array; // count * 4 (rx, ry, rz, phase)
}

export interface ExplodablePartHandle {
  name: string;
  object: THREE.Object3D;
  explodeDir: THREE.Vector3;
  explodeRot: THREE.Euler;
}

export interface McmetaAnimationSpec {
  frametime?: number;
  interpolate?: boolean;
  frames?: Array<number | { index: number; time?: number }>;
}

interface NormalizedFrameStep {
  index: number;
  durationTicks: number;
}

interface AnimatedTextureBinding {
  texture: THREE.Texture;
  frameCount: number;
  steps: NormalizedFrameStep[];
  totalTicks: number;
  interpolate: boolean;
  canvas?: HTMLCanvasElement;
  ctx?: CanvasRenderingContext2D;
  sourceImage?: CanvasImageSource;
  frameWidth: number;
  frameHeight: number;
  lastKey: string;
}

interface AnimatedVfxLayerBinding {
  material: THREE.MeshStandardMaterial;
  baseEmissiveIntensity: number;
  phaseOffset: number;
  isSubtleEnergy: boolean;
}

export interface ArsenalWeaponInstance {
  id: string;
  group: THREE.Group;
  parts: ExplodablePartHandle[];
  uniforms: WeaponPresentationUniforms;
  surfaceCloud: SurfaceFragmentCloud;
  updateAnimation: (elapsedSec: number, tick: number, fxColorHex?: string) => void;
  setExplosion: (amount: number, maxOffset?: number) => void;
  dispose: () => void;
}

interface CachedMasterWeapon {
  id: string;
  modelPath: string;
  masterGroup: THREE.Group;
  textures: THREE.Texture[];
  surfaceCloud: SurfaceFragmentCloud;
  lastUsedAt: number;
}

function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function deterministicHash(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function extractTexturePixelBuffer(tex: THREE.Texture | null | undefined): {
  data: Uint8ClampedArray;
  width: number;
  height: number;
} | null {
  if (!tex || !tex.image || typeof document === 'undefined') return null;
  const img = tex.image as {
    width?: number;
    height?: number;
    naturalWidth?: number;
    naturalHeight?: number;
  };
  const width = Math.max(1, img.naturalWidth ?? img.width ?? 16);
  const height = Math.max(1, img.naturalHeight ?? img.height ?? 16);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(tex.image as CanvasImageSource, 0, 0, width, height);
    const imgData = ctx.getImageData(0, 0, width, height);
    return { data: imgData.data, width, height };
  } catch {
    return null;
  }
}

/**
 * Samples up to `MAX_SURFACE_SAMPLES` points weighted by triangle surface area
 * from the real normalized GLB geometry, reading real diffuse pixel RGBA values.
 */
export function sampleSurfaceFragmentCloud(
  root: THREE.Group,
  fallbackHex: string,
  targetSamples = MAX_SURFACE_SAMPLES,
): SurfaceFragmentCloud {
  root.updateMatrixWorld(true);

  interface WeightedTri {
    ax: number;
    ay: number;
    az: number;
    bx: number;
    by: number;
    bz: number;
    cx: number;
    cy: number;
    cz: number;
    nx: number;
    ny: number;
    nz: number;
    au: number;
    av: number;
    bu: number;
    bv: number;
    cu: number;
    cv: number;
    area: number;
    pxBuf: { data: Uint8ClampedArray; width: number; height: number } | null;
    baseColorR: number;
    baseColorG: number;
    baseColorB: number;
    vRepeat: number;
  }

  const tris: WeightedTri[] = [];
  let totalArea = 0;

  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const pC = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const cross = new THREE.Vector3();
  const fallbackCol = new THREE.Color(fallbackHex);

  const pxCache = new WeakMap<
    THREE.Texture,
    { data: Uint8ClampedArray; width: number; height: number } | null
  >();

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
    const geo = obj.geometry as THREE.BufferGeometry;
    const pos = geo.attributes.position;
    if (!pos) return;
    const uv = geo.attributes.uv;
    const idx = geo.index;

    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    const std = mat as THREE.MeshStandardMaterial | undefined;
    let pxBuf: { data: Uint8ClampedArray; width: number; height: number } | null = null;
    let vRepeat = 1;
    if (std?.map) {
      if (!pxCache.has(std.map)) {
        pxCache.set(std.map, extractTexturePixelBuffer(std.map));
      }
      pxBuf = pxCache.get(std.map) ?? null;
      if (pxBuf && pxBuf.width >= 16 && pxBuf.height >= pxBuf.width * 2 && pxBuf.height % pxBuf.width === 0) {
        vRepeat = pxBuf.width / pxBuf.height;
      }
    }

    const baseCol = std?.color ?? fallbackCol;
    const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);

    for (let t = 0; t < triCount; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3;
      const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;

      pA.fromBufferAttribute(pos, i0).applyMatrix4(obj.matrixWorld);
      pB.fromBufferAttribute(pos, i1).applyMatrix4(obj.matrixWorld);
      pC.fromBufferAttribute(pos, i2).applyMatrix4(obj.matrixWorld);

      ab.subVectors(pB, pA);
      ac.subVectors(pC, pA);
      cross.crossVectors(ab, ac);
      const area = cross.length() * 0.5;
      if (area <= 1e-7) continue;

      cross.normalize();
      totalArea += area;

      tris.push({
        ax: pA.x,
        ay: pA.y,
        az: pA.z,
        bx: pB.x,
        by: pB.y,
        bz: pB.z,
        cx: pC.x,
        cy: pC.y,
        cz: pC.z,
        nx: cross.x,
        ny: cross.y,
        nz: cross.z,
        au: uv ? uv.getX(i0) : 0.5,
        av: uv ? uv.getY(i0) : 0.5,
        bu: uv ? uv.getX(i1) : 0.5,
        bv: uv ? uv.getY(i1) : 0.5,
        cu: uv ? uv.getX(i2) : 0.5,
        cv: uv ? uv.getY(i2) : 0.5,
        area,
        pxBuf,
        baseColorR: baseCol.r,
        baseColorG: baseCol.g,
        baseColorB: baseCol.b,
        vRepeat,
      });
    }
  });

  const positions = new Float32Array(targetSamples * 3);
  const normals = new Float32Array(targetSamples * 3);
  const colors = new Float32Array(targetSamples * 3);
  const seeds = new Float32Array(targetSamples * 4);

  if (tris.length === 0 || totalArea <= 0) {
    // Minimal clean fallback distribution along sword spine
    for (let i = 0; i < targetSamples; i++) {
      const h = (i / Math.max(1, targetSamples - 1)) * 1.5 - 0.75;
      const r1 = deterministicHash(i * 1.37) - 0.5;
      const r2 = deterministicHash(i * 2.91) - 0.5;
      positions[i * 3] = r1 * 0.16;
      positions[i * 3 + 1] = h;
      positions[i * 3 + 2] = r2 * 0.08;
      normals[i * 3] = 0;
      normals[i * 3 + 1] = 0;
      normals[i * 3 + 2] = 1;
      colors[i * 3] = fallbackCol.r;
      colors[i * 3 + 1] = fallbackCol.g;
      colors[i * 3 + 2] = fallbackCol.b;
      seeds[i * 4] = deterministicHash(i * 3.1 + 1);
      seeds[i * 4 + 1] = deterministicHash(i * 5.7 + 2);
      seeds[i * 4 + 2] = deterministicHash(i * 7.3 + 3);
      seeds[i * 4 + 3] = deterministicHash(i * 11.9 + 4);
    }
    return { count: targetSamples, positions, normals, colors, seeds };
  }

  // Build cumulative area table
  const cdf = new Float64Array(tris.length);
  let accum = 0;
  for (let i = 0; i < tris.length; i++) {
    accum += tris[i].area;
    cdf[i] = accum / totalArea;
  }

  let sampleIdx = 0;
  let attempt = 0;
  const maxAttempts = targetSamples * 5;

  while (sampleIdx < targetSamples && attempt < maxAttempts) {
    attempt += 1;
    const uPick = deterministicHash(attempt * 1.73205);
    // Binary search in CDF
    let lo = 0;
    let hi = cdf.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cdf[mid] < uPick) lo = mid + 1;
      else hi = mid;
    }
    const tri = tris[lo];

    // Uniform barycentric point in triangle
    const r1 = Math.sqrt(deterministicHash(attempt * 2.23607 + 13));
    const r2 = deterministicHash(attempt * 3.14159 + 29);
    const w0 = 1 - r1;
    const w1 = r1 * (1 - r2);
    const w2 = r1 * r2;

    const u = tri.au * w0 + tri.bu * w1 + tri.cu * w2;
    const v = tri.av * w0 + tri.bv * w1 + tri.cv * w2;

    let cr = tri.baseColorR;
    let cg = tri.baseColorG;
    let cb = tri.baseColorB;

    if (tri.pxBuf) {
      const wrappedU = ((u % 1) + 1) % 1;
      const wrappedV = ((v * tri.vRepeat % 1) + 1) % 1;
      const px = Math.min(tri.pxBuf.width - 1, Math.floor(wrappedU * tri.pxBuf.width));
      const py = Math.min(tri.pxBuf.height - 1, Math.floor(wrappedV * tri.pxBuf.height));
      const offset = (py * tri.pxBuf.width + px) * 4;
      const alpha = tri.pxBuf.data[offset + 3];
      if (alpha < 28 && attempt < maxAttempts - (targetSamples - sampleIdx)) {
        // Skip transparent texels so sampled pixels follow real blade silhouettes
        continue;
      }
      cr = srgbToLinear(tri.pxBuf.data[offset] / 255);
      cg = srgbToLinear(tri.pxBuf.data[offset + 1] / 255);
      cb = srgbToLinear(tri.pxBuf.data[offset + 2] / 255);
    }

    const i3 = sampleIdx * 3;
    positions[i3] = tri.ax * w0 + tri.bx * w1 + tri.cx * w2;
    positions[i3 + 1] = tri.ay * w0 + tri.by * w1 + tri.cy * w2;
    positions[i3 + 2] = tri.az * w0 + tri.bz * w1 + tri.cz * w2;

    normals[i3] = tri.nx;
    normals[i3 + 1] = tri.ny;
    normals[i3 + 2] = tri.nz;

    colors[i3] = cr;
    colors[i3 + 1] = cg;
    colors[i3 + 2] = cb;

    const i4 = sampleIdx * 4;
    seeds[i4] = deterministicHash(attempt * 4.71 + 7);
    seeds[i4 + 1] = deterministicHash(attempt * 6.19 + 11);
    seeds[i4 + 2] = deterministicHash(attempt * 8.43 + 17);
    seeds[i4 + 3] = deterministicHash(attempt * 9.97 + 23);

    sampleIdx += 1;
  }

  return {
    count: sampleIdx,
    positions,
    normals,
    colors,
    seeds,
  };
}

/**
 * Splits a single merged GLB BufferGeometry purely along structural axis bands
 * into 4 coherent mesh parts without inventing fake geometry. Zero offset at explosion=0.
 */
function partitionSingleMeshGeometry(
  sourceMesh: THREE.Mesh,
  axisMode: 'y' | 'radial' | 'hybrid',
  createdGeosToDispose: THREE.BufferGeometry[],
): ExplodablePartHandle[] {
  const geo = sourceMesh.geometry as THREE.BufferGeometry;
  const pos = geo.attributes.position;
  if (!pos) {
    return [
      {
        name: sourceMesh.name || 'weapon_body',
        object: sourceMesh,
        explodeDir: new THREE.Vector3(0, 0.35, 0),
        explodeRot: new THREE.Euler(0, 0, 0),
      },
    ];
  }

  geo.computeBoundingBox();
  const bbox = geo.boundingBox ?? new THREE.Box3();
  const minY = bbox.min.y;
  const maxY = bbox.max.y;
  const spanY = Math.max(0.001, maxY - minY);
  const center = bbox.getCenter(new THREE.Vector3());

  const idx = geo.index;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);

  const buckets: Array<{
    pos: number[];
    norm: number[];
    uv: number[];
    cx: number;
    cy: number;
    cz: number;
    count: number;
  }> = [
    { pos: [], norm: [], uv: [], cx: 0, cy: 0, cz: 0, count: 0 }, // 0: Pommel / Grip
    { pos: [], norm: [], uv: [], cx: 0, cy: 0, cz: 0, count: 0 }, // 1: Crossguard / Collar
    { pos: [], norm: [], uv: [], cx: 0, cy: 0, cz: 0, count: 0 }, // 2: Core Spine / Shaft
    { pos: [], norm: [], uv: [], cx: 0, cy: 0, cz: 0, count: 0 }, // 3: Edge / Crown / Tip
  ];

  const p0 = new THREE.Vector3();
  const p1 = new THREE.Vector3();
  const p2 = new THREE.Vector3();

  for (let t = 0; t < triCount; t++) {
    const i0 = idx ? idx.getX(t * 3) : t * 3;
    const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;

    p0.fromBufferAttribute(pos, i0);
    p1.fromBufferAttribute(pos, i1);
    p2.fromBufferAttribute(pos, i2);

    const cy = (p0.y + p1.y + p2.y) / 3;
    const cx = (p0.x + p1.x + p2.x) / 3;
    const cz = (p0.z + p1.z + p2.z) / 3;

    let bucketIdx = 2;
    const normY = (cy - minY) / spanY;
    const radialDist = Math.hypot(cx - center.x, cz - center.z);

    if (axisMode === 'radial') {
      const maxR = Math.max(0.001, Math.max(bbox.max.x - center.x, bbox.max.z - center.z));
      const rNorm = radialDist / maxR;
      if (rNorm < 0.35) bucketIdx = 0;
      else if (rNorm < 0.6) bucketIdx = 1;
      else if (normY < 0.5) bucketIdx = 2;
      else bucketIdx = 3;
    } else if (axisMode === 'hybrid') {
      if (normY < 0.28) bucketIdx = 0;
      else if (normY < 0.56) bucketIdx = 1;
      else if (radialDist > 0.14) bucketIdx = 3;
      else bucketIdx = 2;
    } else {
      if (normY < 0.24) bucketIdx = 0;
      else if (normY < 0.44) bucketIdx = 1;
      else if (normY < 0.72) bucketIdx = 2;
      else bucketIdx = 3;
    }

    const b = buckets[bucketIdx];
    b.pos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
    if (norm) {
      b.norm.push(
        norm.getX(i0),
        norm.getY(i0),
        norm.getZ(i0),
        norm.getX(i1),
        norm.getY(i1),
        norm.getZ(i1),
        norm.getX(i2),
        norm.getY(i2),
        norm.getZ(i2),
      );
    }
    if (uv) {
      b.uv.push(
        uv.getX(i0),
        uv.getY(i0),
        uv.getX(i1),
        uv.getY(i1),
        uv.getX(i2),
        uv.getY(i2),
      );
    }
    b.cx += cx;
    b.cy += cy;
    b.cz += cz;
    b.count += 1;
  }

  const parent = sourceMesh.parent;
  if (!parent) return [];

  const partGroup = new THREE.Group();
  partGroup.name = `${sourceMesh.name || 'weapon'}_exploded_parts`;
  partGroup.position.copy(sourceMesh.position);
  partGroup.rotation.copy(sourceMesh.rotation);
  partGroup.scale.copy(sourceMesh.scale);
  parent.add(partGroup);
  parent.remove(sourceMesh);

  const partNames = ['Pommel & Grip', 'Guard & Collar', 'Core Spine', 'Blade & Crest'];
  const partDirs: THREE.Vector3[] =
    axisMode === 'radial'
      ? [
          new THREE.Vector3(0, -0.35, -0.45),
          new THREE.Vector3(-0.55, 0.12, 0.28),
          new THREE.Vector3(0.55, -0.1, 0.35),
          new THREE.Vector3(0, 0.62, 0.18),
        ]
      : axisMode === 'hybrid'
        ? [
            new THREE.Vector3(0, -0.68, 0),
            new THREE.Vector3(-0.32, -0.14, 0.24),
            new THREE.Vector3(0.18, 0.24, -0.18),
            new THREE.Vector3(0.45, 0.72, 0.22),
          ]
        : [
            new THREE.Vector3(0, -0.78, 0),
            new THREE.Vector3(0, -0.26, 0.22),
            new THREE.Vector3(0, 0.28, -0.16),
            new THREE.Vector3(0, 0.85, 0.1),
          ];

  const partRots: THREE.Euler[] = [
    new THREE.Euler(0.08, -0.12, -0.05),
    new THREE.Euler(-0.06, 0.16, 0.06),
    new THREE.Euler(0.04, -0.08, 0.04),
    new THREE.Euler(-0.08, 0.12, -0.04),
  ];

  const handles: ExplodablePartHandle[] = [];

  for (let bIdx = 0; bIdx < buckets.length; bIdx++) {
    const b = buckets[bIdx];
    if (b.count === 0) continue;

    const subGeo = new THREE.BufferGeometry();
    subGeo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    if (b.norm.length === b.pos.length) {
      subGeo.setAttribute('normal', new THREE.Float32BufferAttribute(b.norm, 3));
    } else {
      subGeo.computeVertexNormals();
    }
    if (b.uv.length > 0) {
      subGeo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    }
    createdGeosToDispose.push(subGeo);

    const mesh = new THREE.Mesh(subGeo, sourceMesh.material);
    mesh.name = partNames[bIdx];
    mesh.castShadow = sourceMesh.castShadow;
    mesh.receiveShadow = sourceMesh.receiveShadow;
    partGroup.add(mesh);

    handles.push({
      name: partNames[bIdx],
      object: mesh,
      explodeDir: partDirs[bIdx].clone(),
      explodeRot: partRots[bIdx].clone(),
    });
  }

  return handles;
}

function normalizeFrameSteps(
  frameCount: number,
  mcmeta?: McmetaAnimationSpec,
): { steps: NormalizedFrameStep[]; totalTicks: number } {
  const defaultFrametime = Math.max(1, mcmeta?.frametime ?? 2);
  const rawFrames = mcmeta?.frames;
  const steps: NormalizedFrameStep[] = [];

  if (Array.isArray(rawFrames) && rawFrames.length > 0) {
    for (const item of rawFrames) {
      if (typeof item === 'number') {
        steps.push({
          index: ((item % frameCount) + frameCount) % frameCount,
          durationTicks: defaultFrametime,
        });
      } else if (item && typeof item.index === 'number') {
        steps.push({
          index: ((item.index % frameCount) + frameCount) % frameCount,
          durationTicks: Math.max(1, item.time ?? defaultFrametime),
        });
      }
    }
  } else {
    for (let i = 0; i < frameCount; i++) {
      steps.push({ index: i, durationTicks: defaultFrametime });
    }
  }

  let totalTicks = 0;
  for (let i = 0; i < steps.length; i++) {
    totalTicks += steps[i].durationTicks;
  }

  return { steps, totalTicks: Math.max(1, totalTicks) };
}

function getTexturePixelDimensions(tex: THREE.Texture): { width: number; height: number } {
  const img = tex.image as
    | { width?: number; height?: number; naturalWidth?: number; naturalHeight?: number }
    | undefined;
  if (!img) return { width: 16, height: 16 };
  const width = img.naturalWidth ?? img.width ?? 16;
  const height = img.naturalHeight ?? img.height ?? 16;
  return { width: Math.max(1, width), height: Math.max(1, height) };
}

function configurePixelTexture(tex: THREE.Texture): void {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
}

function normalizeCenterAndHeight(group: THREE.Group, targetHeight = 1.65): void {
  const box = new THREE.Box3().setFromObject(group);
  if (box.isEmpty()) return;

  const size = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const scaleFactor = targetHeight / maxDim;
  const center = box.getCenter(new THREE.Vector3());

  const holder = new THREE.Group();
  const children = [...group.children];
  for (const child of children) {
    child.position.sub(center);
    holder.add(child);
  }
  holder.scale.setScalar(scaleFactor);
  group.add(holder);
}

function disposeGroupResources(group: THREE.Group, disposeTextures: boolean): void {
  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();
  const disposedTex = new Set<THREE.Texture>();

  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj.geometry && !disposedGeos.has(obj.geometry)) {
        disposedGeos.add(obj.geometry);
        obj.geometry.dispose();
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m || disposedMats.has(m)) continue;
        disposedMats.add(m);
        if (disposeTextures) {
          const std = m as THREE.MeshStandardMaterial;
          const maps = [std.map, std.emissiveMap, std.alphaMap, std.roughnessMap];
          for (const tex of maps) {
            if (tex && !disposedTex.has(tex)) {
              disposedTex.add(tex);
              tex.dispose();
            }
          }
        }
        m.dispose();
      }
    }
  });
}

class WeaponAssetManagerClass {
  private readonly cache = new Map<string, CachedMasterWeapon>();
  private readonly inFlight = new Map<string, Promise<CachedMasterWeapon | null>>();
  private readonly optionalMcmeta = new Map<string, McmetaAnimationSpec>();

  public isCached(id: string): boolean {
    return this.cache.has(id);
  }

  public getCachedCloud(id: string): SurfaceFragmentCloud | null {
    return this.cache.get(id)?.surfaceCloud ?? null;
  }

  private evictIfNeeded(protectedIds: Set<string>): void {
    if (this.cache.size <= MAX_CACHED_MASTERS) return;

    const entries = Array.from(this.cache.values()).sort(
      (a, b) => a.lastUsedAt - b.lastUsedAt,
    );
    for (const item of entries) {
      if (this.cache.size <= MAX_CACHED_MASTERS) break;
      if (protectedIds.has(item.id)) continue;
      this.cache.delete(item.id);
      disposeGroupResources(item.masterGroup, true);
      for (const t of item.textures) {
        t.dispose();
      }
    }
  }

  public async loadMaster(
    entry: Pick<WeaponsSmpEntry, 'id' | 'modelPath' | 'visualFx'>,
  ): Promise<CachedMasterWeapon | null> {
    const existing = this.cache.get(entry.id);
    if (existing) {
      existing.lastUsedAt = performance.now();
      return existing;
    }

    const pending = this.inFlight.get(entry.id);
    if (pending) return pending;

    const task = (async (): Promise<CachedMasterWeapon | null> => {
      try {
        const res = await fetch(entry.modelPath, { cache: 'force-cache' });
        if (!res.ok) return null;

        const buffer = await res.arrayBuffer();
        if (buffer.byteLength < 12) return null;

        const view = new DataView(buffer);
        if (view.getUint32(0, true) !== 0x46546c67) {
          return null;
        }

        const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
          SHARED_GLTF_LOADER.parse(buffer, '', (parsed) => resolve(parsed), reject);
        });

        const masterGroup = new THREE.Group();
        masterGroup.name = `arsenal_master_${entry.id}`;
        masterGroup.add(gltf.scene);

        const texturesFound: THREE.Texture[] = [];
        let meshCount = 0;

        masterGroup.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            meshCount += 1;
            obj.castShadow = true;
            obj.receiveShadow = false;

            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const mat of mats) {
              if (!mat) continue;
              const std = mat as THREE.MeshStandardMaterial;

              if (std.map instanceof THREE.Texture) {
                configurePixelTexture(std.map);
                texturesFound.push(std.map);
              }
              if (std.emissiveMap instanceof THREE.Texture) {
                configurePixelTexture(std.emissiveMap);
                texturesFound.push(std.emissiveMap);
              }

              const isBlend = std.transparent === true && std.alphaTest === 0;
              if (isBlend) {
                std.transparent = true;
                std.depthWrite = false;
                std.alphaTest = 0.01;
              } else {
                std.transparent = false;
                std.alphaTest = Math.max(std.alphaTest || 0.5, 0.45);
              }

              if ('roughness' in std) {
                std.roughness = THREE.MathUtils.clamp(std.roughness ?? 0.42, 0.2, 0.85);
              }
              if ('metalness' in std) {
                std.metalness = THREE.MathUtils.clamp(std.metalness ?? 0.3, 0.05, 0.85);
              }
              std.side = THREE.DoubleSide;
              std.needsUpdate = true;
            }
          }
        });

        if (meshCount === 0) return null;

        normalizeCenterAndHeight(masterGroup, 1.65);

        const surfaceCloud = sampleSurfaceFragmentCloud(
          masterGroup,
          entry.visualFx.primaryHex,
          MAX_SURFACE_SAMPLES,
        );

        const cached: CachedMasterWeapon = {
          id: entry.id,
          modelPath: entry.modelPath,
          masterGroup,
          textures: texturesFound,
          surfaceCloud,
          lastUsedAt: performance.now(),
        };

        this.cache.set(entry.id, cached);
        this.evictIfNeeded(new Set([entry.id]));
        return cached;
      } catch {
        return null;
      } finally {
        this.inFlight.delete(entry.id);
      }
    })();

    this.inFlight.set(entry.id, task);
    return task;
  }

  public async createInstance(
    entry: WeaponsSmpEntry,
    options: { enableExplodableParts?: boolean; attachShader?: boolean } = {},
  ): Promise<ArsenalWeaponInstance | null> {
    const master = await this.loadMaster(entry);
    if (!master) return null;

    master.lastUsedAt = performance.now();
    const instanceRoot = master.masterGroup.clone(true);
    instanceRoot.name = `arsenal_instance_${entry.id}`;

    const profile: ArsenalWeaponProfile | undefined =
      ARSENAL_PROFILES_BY_ID[entry.id];
    const uniforms = createWeaponPresentationUniforms(entry.visualFx.primaryHex);
    if (profile) {
      uniforms.uShaderKind.value = SHADER_KIND_INDEX[profile.shader.effectKind];
      uniforms.uShaderIntensity.value = profile.shader.intensity;
      uniforms.uShaderSpeed.value = profile.shader.speed;
    }

    const clonedMaterials: THREE.Material[] = [];
    const clonedTextures: THREE.Texture[] = [];
    const createdPartGeometries: THREE.BufferGeometry[] = [];
    const textureAnimations: AnimatedTextureBinding[] = [];
    const vfxLayers: AnimatedVfxLayerBinding[] = [];
    const meshesFound: THREE.Mesh[] = [];
    let layerIndex = 0;

    instanceRoot.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      meshesFound.push(obj);
      obj.castShadow = true;
      obj.receiveShadow = false;

      const origMats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const nextMats = origMats.map((origMat) => {
        const clonedMat = origMat.clone();
        clonedMaterials.push(clonedMat);

        if (clonedMat instanceof THREE.MeshStandardMaterial) {
          if (options.attachShader !== false) {
            attachArsenalSurfaceShader(clonedMat, uniforms);
          }

          const matName = (clonedMat.name || obj.name || '').toLowerCase();
          const mapName = (clonedMat.map?.name || '').toLowerCase();
          const isAnimLayer =
            matName.includes('anim') ||
            matName.includes('vfx') ||
            matName.includes('energy') ||
            matName.includes('glow') ||
            mapName.includes('anim') ||
            mapName.includes('vfx') ||
            clonedMat.transparent === true;

          if (isAnimLayer) {
            vfxLayers.push({
              material: clonedMat,
              baseEmissiveIntensity: clonedMat.emissiveIntensity || 0.25,
              phaseOffset: layerIndex * 1.15,
              isSubtleEnergy:
                matName.includes('vfx') ||
                matName.includes('energy') ||
                matName.includes('anim') ||
                clonedMat.transparent === true,
            });
            layerIndex += 1;
          }

          if (clonedMat.map instanceof THREE.Texture) {
            const { width, height } = getTexturePixelDimensions(clonedMat.map);
            const looksLikeSpriteSheet =
              width >= 16 && height >= width * 2 && height % width === 0;

            if (looksLikeSpriteSheet && typeof document !== 'undefined') {
              const frameCount = Math.floor(height / width);
              const mcmeta =
                this.optionalMcmeta.get(entry.id) ??
                this.optionalMcmeta.get(clonedMat.map.name);

              const { steps, totalTicks } = normalizeFrameSteps(frameCount, mcmeta);
              const canvas = document.createElement('canvas');
              canvas.width = width;
              canvas.height = width;
              const ctx = canvas.getContext('2d');
              const sourceImg = clonedMat.map.image as CanvasImageSource;

              if (ctx && sourceImg) {
                ctx.imageSmoothingEnabled = false;
                ctx.drawImage(sourceImg, 0, 0, width, width, 0, 0, width, width);
                const sheetTex = new THREE.CanvasTexture(canvas);
                configurePixelTexture(sheetTex);
                clonedMat.map = sheetTex;
                clonedMat.needsUpdate = true;
                clonedTextures.push(sheetTex);

                textureAnimations.push({
                  texture: sheetTex,
                  frameCount,
                  steps,
                  totalTicks,
                  interpolate: Boolean(mcmeta?.interpolate),
                  canvas,
                  ctx,
                  sourceImage: sourceImg,
                  frameWidth: width,
                  frameHeight: width,
                  lastKey: '0',
                });
              }
            }
          }
        }

        return clonedMat;
      });

      obj.material = Array.isArray(obj.material) ? nextMats : nextMats[0];
    });

    // Prepare Geometry-Aware Explodable Parts when requested (Centerpiece / Inspection)
    let parts: ExplodablePartHandle[] = [];
    if (options.enableExplodableParts) {
      const axisMode = profile?.explodeAxis ?? 'y';
      if (meshesFound.length >= 2) {
        instanceRoot.updateMatrixWorld(true);
        const overallCenter = new THREE.Box3()
          .setFromObject(instanceRoot)
          .getCenter(new THREE.Vector3());

        parts = meshesFound.map((mesh, idx) => {
          const wrapper = new THREE.Group();
          wrapper.name = mesh.name || `part_${idx}`;
          const parent = mesh.parent!;
          parent.add(wrapper);
          wrapper.add(mesh);

          const mBox = new THREE.Box3().setFromObject(mesh);
          const mCenter = mBox.getCenter(new THREE.Vector3());
          const dir = mCenter.clone().sub(overallCenter);
          if (dir.lengthSq() < 0.002) {
            const angle = (idx / Math.max(1, meshesFound.length)) * Math.PI * 2;
            dir.set(Math.cos(angle) * 0.45, (idx % 2 === 0 ? 1 : -1) * 0.45, Math.sin(angle) * 0.35);
          } else {
            dir.normalize();
          }

          return {
            name: wrapper.name,
            object: wrapper,
            explodeDir: dir,
            explodeRot: new THREE.Euler(
              (idx % 2 === 0 ? 1 : -1) * 0.06,
              ((idx % 3) - 1) * 0.12,
              0,
            ),
          };
        });
      } else if (meshesFound.length === 1) {
        parts = partitionSingleMeshGeometry(
          meshesFound[0],
          axisMode,
          createdPartGeometries,
        );
      }
    }

    const setExplosion = (amount: number, maxOffset = profile?.explodeMaxOffset ?? 0.9) => {
      const clamped = Math.min(1, Math.max(0, amount));
      if (clamped <= 0.0005) {
        for (let i = 0; i < parts.length; i++) {
          const p = parts[i];
          p.object.position.set(0, 0, 0);
          p.object.rotation.set(0, 0, 0);
        }
        return;
      }
      const dist = clamped * maxOffset;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        p.object.position.set(
          p.explodeDir.x * dist,
          p.explodeDir.y * dist,
          p.explodeDir.z * dist,
        );
        p.object.rotation.set(
          p.explodeRot.x * clamped,
          p.explodeRot.y * clamped,
          p.explodeRot.z * clamped,
        );
      }
    };

    const updateAnimation = (
      elapsedSec: number,
      tick: number,
      fxColorHex?: string,
    ) => {
      uniforms.uTime.value = elapsedSec;

      for (let i = 0; i < textureAnimations.length; i++) {
        const anim = textureAnimations[i];
        if (!anim.ctx || !anim.sourceImage) continue;

        const modTick = ((tick % anim.totalTicks) + anim.totalTicks) % anim.totalTicks;
        let accum = 0;
        let currentIdx = 0;
        let nextIdx = 0;
        let localRatio = 0;

        for (let s = 0; s < anim.steps.length; s++) {
          const step = anim.steps[s];
          if (modTick < accum + step.durationTicks) {
            currentIdx = step.index;
            nextIdx = anim.steps[(s + 1) % anim.steps.length].index;
            localRatio = (modTick - accum) / step.durationTicks;
            break;
          }
          accum += step.durationTicks;
        }

        const key = anim.interpolate
          ? `${currentIdx}:${nextIdx}:${Math.round(localRatio * 4)}`
          : `${currentIdx}`;
        if (key === anim.lastKey) continue;
        anim.lastKey = key;

        const w = anim.frameWidth;
        const h = anim.frameHeight;
        anim.ctx.clearRect(0, 0, w, h);
        anim.ctx.globalAlpha = 1;
        anim.ctx.drawImage(
          anim.sourceImage,
          0,
          currentIdx * h,
          w,
          h,
          0,
          0,
          w,
          h,
        );
        if (anim.interpolate && localRatio > 0.05 && currentIdx !== nextIdx) {
          anim.ctx.globalAlpha = localRatio;
          anim.ctx.drawImage(
            anim.sourceImage,
            0,
            nextIdx * h,
            w,
            h,
            0,
            0,
            w,
            h,
          );
          anim.ctx.globalAlpha = 1;
        }
        anim.texture.needsUpdate = true;
      }

      if (vfxLayers.length > 0 && fxColorHex) {
        SCRATCH_COLOR.set(fxColorHex);
        for (let i = 0; i < vfxLayers.length; i++) {
          const layer = vfxLayers[i];
          if (!layer.isSubtleEnergy) continue;
          const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 3.1 + layer.phaseOffset);
          layer.material.emissive.copy(SCRATCH_COLOR);
          layer.material.emissiveIntensity =
            layer.baseEmissiveIntensity * 0.45 + pulse * 0.42;
        }
      }
    };

    const dispose = () => {
      for (const geo of createdPartGeometries) {
        geo.dispose();
      }
      for (const tex of clonedTextures) {
        tex.dispose();
      }
      for (const mat of clonedMaterials) {
        mat.dispose();
      }
    };

    return {
      id: entry.id,
      group: instanceRoot,
      parts,
      uniforms,
      surfaceCloud: master.surfaceCloud,
      updateAnimation,
      setExplosion,
      dispose,
    };
  }

  public preloadNearbyWeapons(
    centerIndexZeroBased: number,
    registry: WeaponsSmpEntry[],
    radius = 3,
  ): void {
    const count = registry.length;
    if (count === 0) return;

    const protectedIds = new Set<string>();
    const targets: WeaponsSmpEntry[] = [];

    for (let offset = -radius; offset <= radius; offset++) {
      const idx = ((centerIndexZeroBased + offset) % count + count) % count;
      const entry = registry[idx];
      if (entry) {
        protectedIds.add(entry.id);
        if (!this.cache.has(entry.id)) {
          targets.push(entry);
        }
      }
    }

    this.evictIfNeeded(protectedIds);

    for (const target of targets) {
      void this.loadMaster(target);
    }
  }

  public disposeAll(): void {
    for (const master of this.cache.values()) {
      disposeGroupResources(master.masterGroup, true);
      for (const t of master.textures) {
        t.dispose();
      }
    }
    this.cache.clear();
  }
}

export const weaponAssetManager = new WeaponAssetManagerClass();
