import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { WeaponsSmpEntry } from '../../data/weaponsSmpRegistry';

export interface McmetaAnimationSpec {
  frametime?: number; // ticks per frame (20 TPS), default 1
  interpolate?: boolean;
  width?: number;
  height?: number;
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

export interface WeaponInstanceHandle {
  id: string;
  group: THREE.Group;
  textureAnimations: AnimatedTextureBinding[];
  vfxLayers: AnimatedVfxLayerBinding[];
  updateAnimation: (elapsedSec: number, tick: number, fxColorHex?: string) => void;
  dispose: () => void;
}

interface CachedMasterModel {
  id: string;
  modelPath: string;
  masterGroup: THREE.Group;
  textures: THREE.Texture[];
  lastUsedAt: number;
}

const MAX_CACHED_MASTERS = 14;
const SHARED_GLTF_LOADER = new GLTFLoader();
const SCRATCH_COLOR = new THREE.Color();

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

class WeaponsGlbCacheManager {
  private readonly cache = new Map<string, CachedMasterModel>();
  private readonly inFlight = new Map<string, Promise<CachedMasterModel | null>>();
  private readonly optionalMcmeta = new Map<string, McmetaAnimationSpec>();

  public registerMcmetaSpec(textureKey: string, spec: McmetaAnimationSpec): void {
    this.optionalMcmeta.set(textureKey, spec);
  }

  public isCached(id: string): boolean {
    return this.cache.has(id);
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
    entry: Pick<WeaponsSmpEntry, 'id' | 'modelPath'>,
  ): Promise<CachedMasterModel | null> {
    const existing = this.cache.get(entry.id);
    if (existing) {
      existing.lastUsedAt = performance.now();
      return existing;
    }

    const pending = this.inFlight.get(entry.id);
    if (pending) return pending;

    const task = (async (): Promise<CachedMasterModel | null> => {
      try {
        const res = await fetch(entry.modelPath, { cache: 'force-cache' });
        if (!res.ok) return null;

        const buffer = await res.arrayBuffer();
        if (buffer.byteLength < 12) return null;

        const view = new DataView(buffer);
        // Validate little-endian 'glTF' magic header (0x46546C67)
        if (view.getUint32(0, true) !== 0x46546c67) {
          return null;
        }

        const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
          SHARED_GLTF_LOADER.parse(buffer, '', (parsed) => resolve(parsed), reject);
        });

        const masterGroup = new THREE.Group();
        masterGroup.name = `weapon_master_${entry.id}`;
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

              // Preserve alpha mode: BLEND stays transparent; MASK stays cutout
              const isBlend = std.transparent === true && std.alphaTest === 0;
              if (isBlend) {
                std.transparent = true;
                std.depthWrite = false;
                std.alphaTest = 0.01;
              } else {
                std.transparent = false;
                std.alphaTest = Math.max(std.alphaTest || 0.5, 0.45);
              }

              // Keep studio PBR response crisp on voxel blades
              if ('roughness' in std) {
                std.roughness = THREE.MathUtils.clamp(std.roughness ?? 0.42, 0.22, 0.85);
              }
              if ('metalness' in std) {
                std.metalness = THREE.MathUtils.clamp(std.metalness ?? 0.28, 0.04, 0.82);
              }
              std.side = THREE.DoubleSide;
              std.needsUpdate = true;
            }
          }
        });

        if (meshCount === 0) return null;

        normalizeCenterAndHeight(masterGroup, 1.65);

        const cached: CachedMasterModel = {
          id: entry.id,
          modelPath: entry.modelPath,
          masterGroup,
          textures: texturesFound,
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

  /**
   * Instantiates an isolated Three.js Group clone with per-instance material clones
   * so emissive pulses, hurt flashes, or sprite-sheet frame updates never mutate shared masters.
   */
  public async createInstance(
    entry: WeaponsSmpEntry,
  ): Promise<WeaponInstanceHandle | null> {
    const master = await this.loadMaster(entry);
    if (!master) return null;

    master.lastUsedAt = performance.now();
    const instanceRoot = master.masterGroup.clone(true);
    instanceRoot.name = `weapon_instance_${entry.id}`;

    const clonedMaterials: THREE.Material[] = [];
    const clonedTextures: THREE.Texture[] = [];
    const textureAnimations: AnimatedTextureBinding[] = [];
    const vfxLayers: AnimatedVfxLayerBinding[] = [];
    let layerIndex = 0;

    instanceRoot.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      obj.castShadow = true;
      obj.receiveShadow = false;

      const origMats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const nextMats = origMats.map((origMat) => {
        const clonedMat = origMat.clone();
        clonedMaterials.push(clonedMat);

        if (clonedMat instanceof THREE.MeshStandardMaterial) {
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

          // Detect vertical Minecraft sprite sheets (height is exact N * width where N >= 2)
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

    const updateAnimation = (elapsedSec: number, tick: number, fxColorHex?: string) => {
      // 1. Update sprite-sheet animations cleanly at integer Minecraft tick resolution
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

      // 2. Subtle pixel-crisp emissive pulse on GLB _vfx / _anim / energy layers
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
      // Only dispose cloned materials & runtime sheet canvases; shared GLB geometries live on the master unless evicted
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
      textureAnimations,
      vfxLayers,
      updateAnimation,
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

export const weaponsModelCache = new WeaponsGlbCacheManager();
